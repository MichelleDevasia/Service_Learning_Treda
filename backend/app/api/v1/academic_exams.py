"""Written examination administration for semester calendar entries."""
from collections import defaultdict
from io import BytesIO
from textwrap import wrap
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from reportlab.pdfgen.canvas import Canvas
from sqlalchemy import select

from app.api.deps import require_admin_csrf, require_role, require_role_csrf
from app.api.v1.academic_calendar import campus_time, event_payload
from app.core.security import utc_now
from app.db.session import get_db
from app.models.academic import AcademicProgramme, AcademicYear, ProgrammeSemesterSubject, Semester, Subject
from app.models.academic_calendar import AcademicCalendarEntry as Exam, ExamRegistration as Registration
from app.models.feedback_and_remarks import FinalExaminationResult as Result
from app.models.user import User
from app.services.academic_service import _get_student_active_enrolment_row, log_lms_audit
from app.services.module_assessment_service import utc

router = APIRouter(tags=["Academic examinations"])
admin = "/admin/academic/exams"
student = "/student/academic/exams"


class Rules(BaseModel):
    subjectId: UUID
    maxMarks: int = Field(ge=1, le=1000)
    passPercent: int = Field(ge=1, le=100)
    grades: dict[int, str] = Field(default_factory=dict, max_length=20)
    supplementaryFor: UUID | None = None


class Marks(BaseModel):
    marks: int = Field(ge=0, le=1000)


class Correction(Marks):
    reason: str = Field(min_length=3, max_length=300)
    grade: str | None = Field(default=None, max_length=50)
    maximum: int | None = Field(default=None, ge=1, le=1000)


def audit(db, session, row, action, details, **extra):
    log_lms_audit(db, actor=session[1], entity_id=row.id, entity_type=row.__tablename__,
                  action=action, details=details, metadata_json=extra)
    db.commit()
    return {"success": True}


def exam_row(db, exam_id, lock=True):
    row = db.get(Exam, exam_id, with_for_update=lock)
    if not row or row.kind != "exam" or row.cancelled:
        raise HTTPException(404, "Exam not available.")
    return row


def subjects(db, exam):
    return db.scalars(select(Subject).join(ProgrammeSemesterSubject).where(
        ProgrammeSemesterSubject.semester_id == exam.semester_id,
        Subject.deleted_at.is_(None), Subject.is_active.is_(True))).all()


def term(db, exam):
    sem = db.get(Semester, exam.semester_id)
    return f"{db.get(AcademicProgramme, sem.programme_id).code} / {db.get(AcademicYear, exam.academic_year_id).label} / Semester {sem.semester_number}"


def eligible(db, exam, uid):
    if not exam.supplementary_for:
        return True
    original = db.scalar(select(Result).join(Registration).where(
        Registration.exam_id == exam.supplementary_for, Result.student_id == uid, Result.released.is_(True)))
    if not original or original.result_status != "Fail":
        return False
    passed = db.scalar(select(Result.id).join(Registration).join(Exam, Exam.id == Registration.exam_id).where(
        Exam.supplementary_for == exam.supplementary_for, Exam.id != exam.id,
        Result.student_id == uid, Result.released.is_(True), Result.result_status == "Pass"))
    return not passed


def check_student(db, exam, user):
    enrol = _get_student_active_enrolment_row(db, student_user_id=user.id)
    if (not exam.exam_rules or exam.academic_year_id != enrol.academic_year_id
            or exam.semester_id != enrol.current_semester_id or not eligible(db, exam, user.id)
            or exam.exam_subject_id not in {s.id for s in subjects(db, exam)}):
        raise HTTPException(403, "You are not eligible for this examination.")


@router.get(admin)
def exam_roster(session=Depends(require_role("admin")), db=Depends(get_db)):
    rows = []
    for exam in db.scalars(select(Exam).where(Exam.kind == "exam", Exam.cancelled.is_(False)).order_by(Exam.starts_at.desc())):
        candidates = db.execute(select(Registration, User, Result).join(User, User.id == Registration.student_id)
                                .outerjoin(Result, Result.registration_id == Registration.id)
                                .where(Registration.exam_id == exam.id).order_by(User.full_name))
        rows.append({**event_payload(exam), "term": term(db, exam), "yearId": exam.academic_year_id,
                     "subjects": [{"id": s.id, "name": f"{s.code} - {s.name}"} for s in subjects(db, exam)],
                     "rules": exam.exam_rules, "candidates": [
                         {"id": reg.id, "name": user.full_name, "studentId": user.student_profile.student_id,
                          "status": reg.status, "resultId": result.id if result else None}
                         for reg, user, result in candidates]})
    return rows


@router.put(admin + "/{exam_id}")
def configure(exam_id: UUID, payload: Rules, session=Depends(require_admin_csrf), db=Depends(get_db)):
    exam = exam_row(db, exam_id)
    if utc(exam.starts_at) <= utc_now() or db.scalar(select(Registration.id).where(Registration.exam_id == exam.id)):
        raise HTTPException(409, "Rules are locked after registration or exam start.")
    if payload.subjectId not in {s.id for s in subjects(db, exam)}:
        raise HTTPException(422, "Select a subject from this semester.")
    if any(k < payload.passPercent or k > 100 or not 1 <= len(v.strip()) <= 50 for k, v in payload.grades.items()):
        raise HTTPException(422, "Grade thresholds must run from the pass percentage to 100 with nonempty labels.")
    if payload.supplementaryFor:
        parent = exam_row(db, payload.supplementaryFor, False)
        if (parent.semester_id != exam.semester_id or parent.academic_year_id != exam.academic_year_id
                or parent.exam_subject_id != payload.subjectId or parent.supplementary_for
                or utc(parent.ends_at) > utc(exam.starts_at)):
            raise HTTPException(422, "Select an earlier regular exam for this subject and cohort.")
    exam.exam_rules = payload.model_dump(mode="json")
    exam.exam_subject_id = payload.subjectId
    exam.supplementary_for = payload.supplementaryFor
    return audit(db, session, exam, "EXAM_CONFIGURED", exam.title, rules=exam.exam_rules)


@router.get(student)
def registrations(session=Depends(require_role("student")), db=Depends(get_db)):
    uid = session[1].id
    enrol = _get_student_active_enrolment_row(db, student_user_id=uid)
    rows = db.execute(select(Exam, Registration, Subject).join(Subject, Subject.id == Exam.exam_subject_id)
                      .outerjoin(Registration, (Registration.exam_id == Exam.id) & (Registration.student_id == uid))
                      .where(Exam.semester_id == enrol.current_semester_id, Exam.academic_year_id == enrol.academic_year_id,
                             Exam.kind == "exam", Exam.cancelled.is_(False)))
    return {str(e.id): {"subject": s.name, "rules": e.exam_rules, "eligible": eligible(db, e, uid),
                        "status": r.status if r else None} for e, r, s in rows}


@router.post(student + "/{exam_id}/register")
def register(exam_id: UUID, session=Depends(require_role_csrf("student")), db=Depends(get_db)):
    e = exam_row(db, exam_id)
    check_student(db, e, session[1])
    if utc(e.starts_at) <= utc_now():
        raise HTTPException(409, "Registration has closed.")
    if db.scalar(select(Registration.id).where(Registration.exam_id == e.id, Registration.student_id == session[1].id)):
        raise HTTPException(409, "Already registered.")
    r = Registration(exam_id=e.id, student_id=session[1].id)
    db.add(r)
    db.flush()
    return audit(db, session, r, "EXAM_REGISTERED", e.title)


@router.post(admin + "/registrations/{rid}/{decision}")
def decide(rid: UUID, decision: Literal["approved", "rejected"], session=Depends(require_admin_csrf), db=Depends(get_db)):
    reg = db.get(Registration, rid, with_for_update=True)
    if not reg:
        raise HTTPException(404, "Registration not found.")
    e = exam_row(db, reg.exam_id)
    if utc(e.starts_at) <= utc_now():
        raise HTTPException(409, "The exam has started.")
    if decision == "approved":
        check_student(db, e, db.get(User, reg.student_id))
    reg.status = decision
    return audit(db, session, reg, "EXAM_DECISION", decision, exam=str(e.id))


def pdf(title, user, lines, filename):
    out = BytesIO()
    canvas = Canvas(out, pagesize=(595, 842))
    canvas.setTitle(title)
    y = 0
    for line in [user.full_name, user.student_profile.student_id, ""] + lines:
        for part in wrap(line, 82) or [""]:
            if y < 55:
                if y:
                    canvas.showPage()
                canvas.setFont("Helvetica-Bold", 16)
                canvas.drawString(42, 790, "TREDA  /  " + title)
                canvas.setFont("Helvetica", 11)
                y = 755
            canvas.drawString(42, y, part)
            y -= 18
    canvas.save()
    return Response(out.getvalue(), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}.pdf"', "Cache-Control": "no-store"})


@router.get(student + "/{exam_id}/ticket")
def ticket(exam_id: UUID, session=Depends(require_role("student")), db=Depends(get_db)):
    e = exam_row(db, exam_id, False)
    user = session[1]
    check_student(db, e, user)
    reg = db.scalar(select(Registration).where(Registration.exam_id == e.id, Registration.student_id == user.id))
    if not reg or reg.status != "approved" or utc(e.ends_at) <= utc_now():
        raise HTTPException(403, "A current approved registration is required.")
    subject = db.get(Subject, e.exam_subject_id)
    start, end = [utc(t).astimezone(campus_time) for t in (e.starts_at, e.ends_at)]
    return pdf("Hall ticket", user, [term(db, e), e.title, f"{subject.code} - {subject.name}",
               f"{start:%d %b %Y %H:%M} - {end:%d %b %Y %H:%M} IST", e.location or "Venue to be announced",
               e.details, f"Registration {reg.id}"], "hall-ticket")


def grade(row, e, marks):
    rules = e.exam_rules
    if marks > rules["maxMarks"]:
        raise HTTPException(422, "Marks exceed the exam maximum.")
    row.marks_obtained = marks
    row.max_marks = rules["maxMarks"]
    row.result_status = "Pass" if marks * 100 >= row.max_marks * rules["passPercent"] else "Fail"
    bands = sorted((int(k), v) for k, v in rules["grades"].items())
    row.grade = next((v for k, v in reversed(bands) if marks * 100 >= k * row.max_marks), row.result_status)


@router.post(admin + "/marks/{rid}")
def enter_marks(rid: UUID, payload: Marks, session=Depends(require_admin_csrf), db=Depends(get_db)):
    r = db.get(Registration, rid, with_for_update=True)
    if not r or r.status != "approved":
        raise HTTPException(409, "An approved registration is required.")
    e = exam_row(db, r.exam_id)
    if utc_now() < utc(e.ends_at) or not eligible(db, e, r.student_id):
        raise HTTPException(409, "Check exam end time and eligibility.")
    if db.scalar(select(Result.id).where(Result.registration_id == rid)):
        raise HTTPException(409, "A result exists. Use correction.")
    s = db.get(Subject, e.exam_subject_id)
    row = Result(registration_id=rid, released=False, student_id=r.student_id, exam_name=e.title,
                 subject_code=s.code, subject_name=s.name, programme_id=db.get(Semester, e.semester_id).programme_id,
                 evaluated_date=utc_now().strftime("%d %b %Y"))
    grade(row, e, payload.marks)
    db.add(row)
    db.flush()
    return audit(db, session, row, "RESULT_DRAFTED", e.title, marks=payload.marks)


@router.patch(admin + "/results/{result_id}")
def revise(result_id: UUID, payload: Correction, session=Depends(require_admin_csrf), db=Depends(get_db)):
    row = db.get(Result, result_id, with_for_update=True)
    if not row:
        raise HTTPException(404, "Result not found.")
    if len(payload.reason.strip()) < 3:
        raise HTTPException(422, "Explain the correction.")
    old = [row.marks_obtained, row.max_marks, row.grade, row.result_status]
    if row.registration_id:
        e = exam_row(db, db.get(Registration, row.registration_id).exam_id)
        grade(row, e, payload.marks)
    else:
        if not payload.maximum or payload.marks > payload.maximum or not (payload.grade or "").strip():
            raise HTTPException(422, "Provide valid marks, maximum and grade.")
        row.marks_obtained, row.max_marks, row.grade = payload.marks, payload.maximum, payload.grade.strip()
    row.released = False
    row.evaluated_date = utc_now().strftime("%d %b %Y")
    return audit(db, session, row, "RESULT_CORRECTED", payload.reason.strip(), previous=old,
                 revised=[row.marks_obtained, row.max_marks, row.grade, row.result_status])


@router.post(admin + "/results/{result_id}/release")
def release(result_id: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    row = db.get(Result, result_id, with_for_update=True)
    if not row or row.released:
        raise HTTPException(409, "Select an unreleased result.")
    if row.registration_id:
        e = exam_row(db, db.get(Registration, row.registration_id).exam_id)
        if not eligible(db, e, row.student_id):
            raise HTTPException(409, "Check supplementary eligibility.")
    row.released = True
    return audit(db, session, row, "RESULT_RELEASED", row.exam_name)


@router.get(student + "/transcript")
def transcript(session=Depends(require_role("student")), db=Depends(get_db)):
    user = session[1]
    results = db.execute(select(Result, Exam).outerjoin(Registration, Registration.id == Result.registration_id)
                         .outerjoin(Exam, Exam.id == Registration.exam_id)
                         .where(Result.student_id == user.id, Result.released.is_(True)).order_by(Exam.starts_at, Result.created_at))
    lines = []
    totals = defaultdict(dict)
    for row, e in results:
        label = term(db, e) if e else "Individual result (outside semester totals)"
        lines.extend([label, f"{row.exam_name} / {row.subject_code} {row.subject_name}",
                      f"{row.marks_obtained}/{row.max_marks}   {row.grade}   {row.result_status}", ""])
        if e:
            totals[label][e.supplementary_for or e.id] = (row.marks_obtained, row.max_marks)
    if not lines:
        raise HTTPException(404, "No released results.")
    if totals:
        lines.append("Released marks only. Latest supplementary sitting replaces its original in totals.")
        summaries = {key: list(group.values()) for key, group in totals.items()}
        summaries["Cumulative"] = [score for group in totals.values() for score in group.values()]
        for label, scores in summaries.items():
            earned, maximum = map(sum, zip(*scores))
            lines.append(f"{label}   {earned}/{maximum}   {earned / maximum:.2%}")
    return pdf("Academic transcript", user, lines, "transcript")
