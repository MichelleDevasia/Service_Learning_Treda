from datetime import timedelta
from io import BytesIO
from random import SystemRandom
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field, StringConstraints, ValidationError, model_validator
from starlette.concurrency import run_in_threadpool
from sqlalchemy import delete, select

from app.api.deps import require_admin_csrf, require_role, require_role_csrf
from app.db.session import get_db
from app.models.certificate import Assignment, IssuedDesign
from app.services.certificate_design import personalize, save_pdf
from app.services.storage_service import get_storage_provider
from app.models.course import Course
from app.models.final_exam import CourseCertificate, FinalAttempt, FinalExam, FinalQuestionBank
from app.models.user import User, utc_now
from app.services.academic_service import log_lms_audit
from app.services.course_access import access_deadline, access_expired
from app.services.final_exam_service import (
    certificate_info, course_exams, exam_status, get_exam, issue_if_eligible,
    lock_course, passed_exams, pending_coursework,
)
from app.services.module_assessment_service import require_enrolment, retry_policy, utc
from app.services.question_extraction_service import (
    extract_text_from_document, parse_questions_from_text, read_question_bank_document,
)

router = APIRouter(tags=["Course final assessments and certificates"])
learner = require_role("student", "user")
writer = require_role_csrf("student", "user")
admin = require_role("admin")
path = "/courses/{course_id}/final-assessments"
admin_path = "/admin" + path
rng = SystemRandom()


ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]


class Question(BaseModel):
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    options: list[ShortText] = Field(min_length=2, max_length=8)
    correctIndex: int = Field(ge=0, le=7)

    @model_validator(mode="after")
    def validate_choices(self):
        if self.correctIndex >= len(self.options) or len({x.casefold() for x in self.options}) != len(self.options):
            raise ValueError("Provide distinct choices and one valid correct choice.")
        return self


class ExamInput(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    questionCount: int = Field(ge=1, le=100)
    passingPercentage: int = Field(ge=1, le=100)
    minutes: int = Field(ge=1, le=240)
    published: bool
    questions: list[Question] = Field(min_length=1, max_length=300)

    @model_validator(mode="after")
    def validate_bank(self):
        if self.questionCount > len(self.questions):
            raise ValueError("The dedicated bank needs at least as many questions as the final presents.")
        if len({q.prompt.casefold() for q in self.questions}) != len(self.questions):
            raise ValueError("Question prompts must be distinct.")
        return self


class Incident(BaseModel):
    eventId: UUID
    kind: Literal["shortcut", "clipboard", "context_menu", "fullscreen_exit", "tab_hidden"]


class Answers(BaseModel):
    answers: dict[int, int] = Field(max_length=100)


def admin_response(db, exam):
    bank = db.get(FinalQuestionBank, exam.id)
    has_attempts = db.scalar(select(FinalAttempt.id).where(FinalAttempt.exam_id == exam.id).limit(1)) is not None
    return {"id": exam.id, "title": exam.title, "questionCount": exam.question_count,
            "hasAttempts": has_attempts,
            "passingPercentage": exam.passing_percentage, "minutes": exam.minutes,
            "published": exam.published, "questions": bank.questions}


@router.get(admin_path)
def list_admin_finals(course_id: UUID, session=Depends(admin), db=Depends(get_db)):
    return [admin_response(db, exam) for exam in course_exams(db, course_id)]


def save_exam(db, user, course_id, payload, exam_id=None):
    lock_course(db, course_id)
    exam = get_exam(db, course_id, exam_id) if exam_id else FinalExam(course_id=course_id)
    if exam_id and db.scalar(select(FinalAttempt.id).where(FinalAttempt.exam_id == exam.id).limit(1)):
        raise HTTPException(409, "This final has learner attempts. Its questions and settings are locked.")
    exam.title = payload.title
    exam.question_count = payload.questionCount
    exam.passing_percentage = payload.passingPercentage
    exam.minutes = payload.minutes
    exam.published = payload.published
    db.add(exam)
    db.flush()
    bank = db.get(FinalQuestionBank, exam.id) or FinalQuestionBank(exam_id=exam.id)
    bank.questions = [question.model_dump() for question in payload.questions]
    db.add(bank)
    log_lms_audit(db, actor=user, action="COURSE_FINAL_SAVED", entity_type="course_final_exam",
                  entity_id=exam.id, details="Saved course final and its dedicated bank.",
                  metadata_json={"courseId": str(course_id), "published": exam.published})
    db.commit()
    return admin_response(db, exam)


def extract_final_bank(content: bytes, extension: str):
    extraction = parse_questions_from_text(extract_text_from_document(content=content, extension=extension))
    if extraction.total_detected > 300:
        raise HTTPException(400, "The upload contains more than 300 detected questions. Split it into smaller files.")
    questions = []
    skipped = []
    for row in extraction.questions:
        if row.validation_status in ("duplicate", "malformed"):
            skipped.append({"number": row.number, "reason": row.validation_note})
            continue
        try:
            question = Question(
                prompt=row.question_text, options=row.options,
                correctIndex=row.correct_option_index if row.correct_option_index is not None else 0,
            ).model_dump()
        except ValidationError:
            skipped.append({"number": row.number, "reason": "The prompt or answer choices exceed final-bank limits, or the choices are repeated."})
            continue
        # Missing or ambiguous answers must be chosen explicitly by an administrator.
        question["correctIndex"] = row.correct_option_index
        questions.append(question)
    return {"detected": extraction.total_detected, "questions": questions, "skipped": skipped}


@router.post(admin_path + "/question-bank/import")
async def import_final_bank(
    course_id: UUID, file: UploadFile = File(...), session=Depends(require_admin_csrf), db=Depends(get_db),
):
    course = db.get(Course, course_id)
    if not course or course.deleted_at:
        raise HTTPException(404, "Course not found.")
    extension, content = await read_question_bank_document(file)
    return await run_in_threadpool(extract_final_bank, content, extension)


@router.post(admin_path, status_code=201)
def create_final(course_id: UUID, payload: ExamInput, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_exam(db, session[1], course_id, payload)


@router.put(admin_path + "/{exam_id}")
def update_final(course_id: UUID, exam_id: UUID, payload: ExamInput, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_exam(db, session[1], course_id, payload, exam_id)


@router.delete(admin_path + "/{exam_id}")
def delete_final(course_id: UUID, exam_id: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    lock_course(db, course_id)
    exam = get_exam(db, course_id, exam_id)
    if db.scalar(select(FinalAttempt.id).where(FinalAttempt.exam_id == exam.id).limit(1)):
        raise HTTPException(409, "This final has learner attempts. Refresh the list to archive it instead.")
    log_lms_audit(
        db, actor=session[1], action="COURSE_FINAL_DELETED", entity_type="course_final_exam",
        entity_id=exam.id, details="Deleted a final assessment and its dedicated bank.",
        metadata_json={"courseId": str(course_id), "title": exam.title},
    )
    db.execute(delete(FinalQuestionBank).where(FinalQuestionBank.exam_id == exam.id))
    db.delete(exam)
    db.commit()
    return {"deleted": True}


@router.post(admin_path + "/{exam_id}/archive")
def archive_final(course_id: UUID, exam_id: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    lock_course(db, course_id)
    exam = get_exam(db, course_id, exam_id)
    attempts = select(FinalAttempt.id).where(FinalAttempt.exam_id == exam.id)
    if not db.scalar(attempts.limit(1)):
        raise HTTPException(409, "This final has no attempts and can be deleted.")
    if db.scalar(attempts.where(
        FinalAttempt.status == "in_progress", FinalAttempt.expires_at > utc_now(),
    ).limit(1)):
        raise HTTPException(409, "A learner is still taking this final. Archive it after the attempt ends.")
    if exam.published:
        exam.published = False
        log_lms_audit(
            db, actor=session[1], action="COURSE_FINAL_ARCHIVED", entity_type="course_final_exam",
            entity_id=exam.id, details="Removed a final assessment from learner availability.",
            metadata_json={"courseId": str(course_id), "title": exam.title},
        )
    db.commit()
    return {"archived": True}


@router.get(admin_path + "/{exam_id}/attempts")
def final_attempts(course_id: UUID, exam_id: UUID, offset: Annotated[int, Query(ge=0)] = 0,
                   session=Depends(admin), db=Depends(get_db)):
    get_exam(db, course_id, exam_id)
    rows = db.execute(select(FinalAttempt, User.full_name).join(User, User.id == FinalAttempt.user_id)
                      .where(FinalAttempt.exam_id == exam_id).order_by(FinalAttempt.created_at.desc(), FinalAttempt.id)
                      .offset(offset).limit(51)).all()
    return {"items": [{"id": a.id, "name": name, "status": attempt_status(a), "percentage": a.percentage,
                       "createdAt": utc(a.created_at), "incidents": len(a.incidents)} for a, name in rows[:50]],
            "nextOffset": offset + 50 if len(rows) > 50 else None}


@router.get(path)
def final_status(course_id: UUID, session=Depends(learner), db=Depends(get_db)):
    user = session[1]
    course = require_enrolment(db, user, course_id, allow_expired=True)
    deadline = access_deadline(db, course, user.id)
    result = exam_status(db, course_id, user.id)
    now = utc_now()
    active = db.scalars(select(FinalAttempt).join(FinalExam).where(
        FinalExam.course_id == course_id, FinalAttempt.user_id == user.id,
        FinalAttempt.status == "in_progress", FinalAttempt.expires_at > now,
    )).all()
    resumable = {attempt.exam_id for attempt in active if deadline is None or utc(attempt.created_at) < deadline}
    expired = access_expired(deadline)
    history = {}
    if user.role == "student":
        for attempt in db.scalars(select(FinalAttempt).join(FinalExam).where(
                FinalExam.course_id == course_id, FinalAttempt.user_id == user.id)):
            history.setdefault(attempt.exam_id, []).append(attempt)
    for exam in result["finals"]:
        if user.role == "student":
            exam["retry"] = retry_policy(user, sorted(history.get(exam["id"], []), key=lambda a: a.created_at, reverse=True))
        exam["canResume"] = exam["id"] in resumable
    if expired and not result["certificate"] and result["pending"]:
        result["pending"].append("Course access has expired. Only a final started before expiry may be resumed within its timer.")
    return {**result, "accessExpired": expired, "accessDeadline": deadline}


def attempt_status(attempt):
    if attempt.status == "in_progress" and utc(attempt.expires_at) <= utc_now():
        return "expired"
    return attempt.status


def present(attempt, exam):
    return {"id": attempt.id, "title": exam.title, "expiresAt": utc(attempt.expires_at), "serverNow": utc_now(),
            "incidentCount": len(attempt.incidents),
            "questions": [{"prompt": q["prompt"], "options": q["options"]} for q in attempt.questions]}


@router.post(path + "/{exam_id}/start")
def start_final(course_id: UUID, exam_id: UUID, session=Depends(writer), db=Depends(get_db)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True, allow_expired=True)
    course = lock_course(db, course_id)
    deadline = access_deadline(db, course, user.id)
    exam = get_exam(db, course_id, exam_id, published=True)
    if exam.id in passed_exams(db, course_id, user.id):
        raise HTTPException(409, "You have already passed this final assessment.")
    attempts = db.scalars(select(FinalAttempt).where(
        FinalAttempt.exam_id == exam.id, FinalAttempt.user_id == user.id).order_by(FinalAttempt.created_at.desc())).all()
    policy = retry_policy(user, attempts)
    if policy["reason"]:
        raise HTTPException(409, policy["reason"])
    active = attempts[0] if policy["resume"] else None
    if active and (deadline is None or utc(active.created_at) < deadline):
        response = present(active, exam)
        db.commit()
        return response
    if access_expired(deadline):
        raise HTTPException(403, "Your course access has expired. You cannot start a new final assessment.")
    if pending_coursework(db, course_id, user.id):
        raise HTTPException(403, "Complete the pending coursework before starting this final.")
    bank = db.get(FinalQuestionBank, exam.id)
    selected = []
    for question in rng.sample(bank.questions, exam.question_count):
        order = rng.sample(range(len(question["options"])), k=len(question["options"]))
        selected.append({"prompt": question["prompt"], "options": [question["options"][i] for i in order],
                         "correctIndex": order.index(question["correctIndex"])})
    started_at = utc_now()
    if deadline is not None and started_at >= deadline:
        raise HTTPException(403, "Your course access has expired. You cannot start a new final assessment.")
    expires = started_at + timedelta(minutes=exam.minutes)
    if policy["deadline"]:
        expires = min(expires, policy["deadline"])
    attempt = FinalAttempt(exam_id=exam.id, user_id=user.id, questions=selected, created_at=started_at,
                           expires_at=expires)
    db.add(attempt)
    db.flush()
    response = present(attempt, exam)
    db.commit()
    return response


def own_attempt(db, user, course_id, attempt_id):
    attempt = db.scalar(select(FinalAttempt).join(FinalExam).where(
        FinalAttempt.id == attempt_id, FinalAttempt.user_id == user.id, FinalExam.course_id == course_id,
    ).with_for_update(of=FinalAttempt))
    if not attempt:
        raise HTTPException(404, "Final assessment attempt not found.")
    return attempt


def require_attempt_access(db, course, user, attempt):
    if user.role == "student":
        first = db.scalar(select(FinalAttempt.created_at).where(
            FinalAttempt.exam_id == attempt.exam_id, FinalAttempt.user_id == user.id
        ).order_by(FinalAttempt.created_at).limit(1))
        if utc_now() >= utc(first) + timedelta(days=7):
            raise HTTPException(403, "The assessment window has expired.")
    deadline = access_deadline(db, course, user.id)
    if access_expired(deadline) and utc(attempt.created_at) >= deadline:
        raise HTTPException(403, "This attempt did not start before your course access expired.")


@router.post(path + "/attempts/{attempt_id}/incidents")
def record_incident(course_id: UUID, attempt_id: UUID, payload: Incident, session=Depends(writer), db=Depends(get_db)):
    user = session[1]
    course = require_enrolment(db, user, course_id, lock=True, allow_expired=True)
    attempt = own_attempt(db, user, course_id, attempt_id)
    require_attempt_access(db, course, user, attempt)
    key = str(payload.eventId)
    if key not in attempt.incidents and attempt_status(attempt) == "in_progress":
        attempt.incidents = {**attempt.incidents, key: {"kind": payload.kind, "at": utc_now().isoformat()}}
        if len(attempt.incidents) >= 2:
            attempt.status = "invalidated"
        db.commit()
    return {"incidentCount": len(attempt.incidents), "status": attempt_status(attempt)}


@router.post(path + "/attempts/{attempt_id}/submit")
def submit_final(course_id: UUID, attempt_id: UUID, payload: Answers, session=Depends(writer), db=Depends(get_db)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True, allow_expired=True)
    course = lock_course(db, course_id)
    attempt = own_attempt(db, user, course_id, attempt_id)
    require_attempt_access(db, course, user, attempt)
    if attempt_status(attempt) != "in_progress":
        raise HTTPException(409, "This attempt has ended. Return to the final assessment to retake it if needed.")
    exam = get_exam(db, course_id, attempt.exam_id, published=True)
    if any(i < 0 or i >= len(attempt.questions) or a < 0 or a >= len(attempt.questions[i]["options"])
           for i, a in payload.answers.items()):
        raise HTTPException(422, "Answer selections do not match the exam questions.")
    correct = sum(payload.answers.get(i) == q["correctIndex"] for i, q in enumerate(attempt.questions))
    attempt.percentage = correct * 100 // len(attempt.questions)
    attempt.status = "passed" if attempt.percentage >= exam.passing_percentage else "failed"
    db.flush()
    cert = issue_if_eligible(db, course, user) if attempt.status == "passed" else None
    response = {"status": attempt.status, "percentage": attempt.percentage, "certificate": certificate_info(cert) if cert else None}
    db.commit()
    return response


@router.post("/courses/{course_id}/certificate")
def issue_certificate(course_id: UUID, session=Depends(writer), db=Depends(get_db)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True, allow_expired=True)
    cert = issue_if_eligible(db, lock_course(db, course_id), user)
    if not cert:
        raise HTTPException(409, "Complete every pending requirement to receive a certificate.")
    response = certificate_info(cert)
    db.commit()
    return response


@router.get("/certificates")
def learner_certificates(session=Depends(learner), db=Depends(get_db)):
    rows = db.execute(select(CourseCertificate, IssuedDesign.values, Assignment.version_id)
                      .outerjoin(IssuedDesign, IssuedDesign.certificate_id == CourseCertificate.id)
                      .outerjoin(Assignment, Assignment.course_id == CourseCertificate.course_id)
                      .where(CourseCertificate.user_id == session[1].id)
                      .order_by(CourseCertificate.issued_at.desc()))
    return [{**certificate_info(cert), "courseId": cert.course_id,
             "hasOriginal": bool(values.get("originalDefault") if values else assigned)}
            for cert, values, assigned in rows]


@router.get("/certificates/{code}/verify")
def verify_certificate(code: UUID, db=Depends(get_db)):
    cert = db.get(CourseCertificate, code)
    if not cert:
        raise HTTPException(404, "Certificate could not be verified.")
    return {"id": cert.id, "courseTitle": cert.course_title, "issuedAt": utc(cert.issued_at)}


@router.get("/courses/{course_id}/certificate/download")
def download_certificate(course_id: UUID, session=Depends(learner), db=Depends(get_db), original: bool = False):
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    from xml.sax.saxutils import escape

    # Lock the award itself, since a default award has no design row to lock.
    cert = db.scalar(select(CourseCertificate).where(
        CourseCertificate.course_id == course_id, CourseCertificate.user_id == session[1].id
    ).with_for_update())
    if not cert:
        raise HTTPException(404, "No certificate has been issued for this course.")
    design = db.get(IssuedDesign, cert.id)
    data = None
    try:
        if design is None and not original:
            # First preview/download after an admin assigned a template.
            data = personalize(db, cert, original_default=True)
            if data is not None:
                db.commit()
        elif design and not (original and design.values.get("originalDefault")):
            if design.pdf:
                data = get_storage_provider().resolve_local_path(storage_key=design.pdf).read_bytes()
            else:
                data = save_pdf(db, design)
                db.commit()
    except OSError as exc:
        raise HTTPException(503, "Certificate storage unavailable. Please retry.") from exc
    if data is not None:
        return Response(data, media_type="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="TREDA-{cert.id}.pdf"',
            "Cache-Control": "private, no-store",
        })
    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=landscape(A4), title="TREDA Certificate of Completion")
    fields = (
        ("TREDA Bangalore", 20), ("Certificate of Completion", 32),
        ("Awarded to", 14), (cert.learner_name, 24), ("For successfully completing", 14),
        (cert.course_title, 20), (utc(cert.issued_at).date().isoformat(), 14),
        (f"Certificate ID {cert.id}", 11),
    )
    flow = []
    for label, size in fields:
        style = ParagraphStyle("certificate", alignment=TA_CENTER, fontSize=size, leading=size + 5,
                               textColor=colors.HexColor("#132A24"))
        flow.extend([Paragraph(escape(label), style), Spacer(1, 13)])
    document.build(flow)
    return Response(output.getvalue(), media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="TREDA-{cert.id}.pdf"',
        "Cache-Control": "private, no-store",
    })
