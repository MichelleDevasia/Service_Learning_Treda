"""Staff access is granted for one programme/semester subject and cohort at a time."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api.deps import require_role_csrf, require_super_admin_csrf
from app.api.v1 import academic_exams as exams, academic_sessions as classes, discussions as forum
from app.api.v1.admin_assessments import admin_download_submission
from app.db.session import get_db
from app.models.academic import AcademicProgramme, AcademicYear, ProgrammeSemesterSubject as Mapping, Semester, Subject
from app.models.assessment import AssessmentAssignment as Assignment, AssignmentSubmission as Submission
from app.models.user import AdminProfile, FacultyGrant, User
from app.schemas.assessment import AssignmentSubmissionReview
from app.services.academic_service import log_lms_audit
from app.services.assessment_service import review_admin_submission
from app.services.auth_service import revoke_all_user_sessions

router = APIRouter(tags=["Faculty"])
manage = "/admin/users/{uid}/faculty"
work = "/faculty/classes/{grant_id}"
faculty = require_role_csrf("faculty")
Permission = Literal["schedule", "attendance", "grade", "discussions", "moderate", "examMarks"]


class Access(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mappingId: UUID
    yearId: UUID
    permissions: set[Permission]


def account(db, uid):
    profile = db.get(AdminProfile, uid, with_for_update=True)
    if not profile or profile.is_super_admin or db.get(User, uid).role != "admin":
        raise HTTPException(403, "Select a non-super administrator or faculty member.")
    return profile


def scope_query(active=True):
    query = (select(Mapping, Subject, Semester, AcademicProgramme)
            .join(Subject, Subject.id == Mapping.subject_id)
            .join(Semester, Semester.id == Mapping.semester_id)
            .join(AcademicProgramme, AcademicProgramme.id == Semester.programme_id)
            )
    if not active:
        return query
    return query.where(Subject.deleted_at.is_(None), Subject.is_active.is_(True), Semester.is_active.is_(True),
                       AcademicProgramme.is_active.is_(True), AcademicProgramme.deleted_at.is_(None))


def label(mapping, subject, semester, programme):
    return f"{programme.code} / Semester {semester.semester_number} / {subject.code} - {subject.name}"


def grants(db, uid, active=True):
    stmt = (scope_query(active).add_columns(FacultyGrant, AcademicYear)
            .join(FacultyGrant, FacultyGrant.mapping_id == Mapping.id)
            .join(AcademicYear, AcademicYear.id == FacultyGrant.academic_year_id)
            .where(FacultyGrant.faculty_id == uid))
    if active:
        stmt = stmt.where(AcademicYear.is_active.is_(True))
    return [{"id": g.id, "mappingId": m.id, "yearId": y.id, "label": label(m, s, sem, p) + " / " + y.label,
             "permissions": g.permissions} for m, s, sem, p, g, y in db.execute(stmt.order_by(AcademicProgramme.code, Subject.code))]


@router.get(manage)
def settings(uid: UUID, session=Depends(require_super_admin_csrf), db=Depends(get_db)):
    profile = account(db, uid)
    return {"isFaculty": profile.is_faculty, "grants": grants(db, uid, False),
            "subjects": [{"id": row[0].id, "label": label(*row)} for row in db.execute(scope_query())],
            "years": [{"id": y.id, "label": y.label} for y in db.scalars(select(AcademicYear).where(AcademicYear.is_active.is_(True)))]}


@router.post(manage + "/restrict")
def restrict(uid: UUID, session=Depends(require_super_admin_csrf), db=Depends(get_db)):
    profile = account(db, uid)
    if not profile.is_faculty:
        profile.is_faculty = True
        revoke_all_user_sessions(db, uid)
        log_lms_audit(db, actor=session[1], action="FACULTY_RESTRICTED", entity_type="user",
                      entity_id=uid, details="Removed general administrator privileges and revoked sessions.")
        db.commit()
    return {"isFaculty": True}


@router.put(manage)
def set_access(uid: UUID, payload: Access, session=Depends(require_super_admin_csrf), db=Depends(get_db)):
    if not account(db, uid).is_faculty:
        raise HTTPException(409, "Restrict this account to faculty first.")
    g = db.scalar(select(FacultyGrant).where(FacultyGrant.faculty_id == uid,
                  FacultyGrant.mapping_id == payload.mappingId, FacultyGrant.academic_year_id == payload.yearId).with_for_update())
    before = g.permissions if g else []
    if payload.permissions:
        year = db.get(AcademicYear, payload.yearId)
        if not year or not year.is_active or not db.scalar(scope_query().where(Mapping.id == payload.mappingId)):
            raise HTTPException(422, "Choose an active subject and cohort.")
        if not g:
            g = FacultyGrant(faculty_id=uid, mapping_id=payload.mappingId, academic_year_id=payload.yearId)
            db.add(g)
        g.permissions = sorted(payload.permissions)
    elif g:
        db.delete(g)
    else:
        raise HTTPException(404, "No permissions to remove.")
    log_lms_audit(db, actor=session[1], action="FACULTY_PERMISSIONS_UPDATED", entity_type="user",
                  entity_id=uid, details="Changed faculty class permissions.",
                  metadata_json={"mappingId": str(payload.mappingId), "yearId": str(payload.yearId),
                                 "before": before, "after": sorted(payload.permissions)})
    db.commit()
    return {"saved": True}


@router.get("/faculty/classes")
def my_classes(session=Depends(faculty), db=Depends(get_db)):
    return grants(db, session[1].id)


def access(*allowed):
    def check(grant_id: UUID, session=Depends(faculty), db=Depends(get_db)):
        g = db.get(FacultyGrant, grant_id, with_for_update=True)
        if not g or g.faculty_id != session[1].id or not set(allowed).intersection(g.permissions):
            raise HTTPException(403, "Permission denied for this class.")
        m = db.scalar(scope_query().where(Mapping.id == g.mapping_id))
        if not m or not db.get(AcademicYear, g.academic_year_id).is_active:
            raise HTTPException(403, "This class is inactive.")
        return g, m, session
    return check


sessions = access("schedule", "attendance")
attendance = access("attendance")
grading = access("grade")
marks = access("examMarks")
discussion = access("discussions", "moderate")


@router.get(work + "/sessions")
def timetable(ctx=Depends(sessions), db=Depends(get_db)):
    g, mapping, session = ctx
    return [item for item in classes.admin_sessions(mapping.semester_id, g.academic_year_id, session, db)
            if item["mappingId"] == mapping.id]


@router.post(work + "/sessions")
def schedule(payload: classes.SessionInput, ctx=Depends(access("schedule")), db=Depends(get_db)):
    g, m, session = ctx
    if payload.mappingId != m.id or payload.academicYearId != g.academic_year_id:
        raise HTTPException(403, "Wrong class.")
    return classes.save_session(db, session[1], payload)


def checked_session(db, ctx, sid):
    row = classes.get_session(db, sid, lock=True)
    if row.mapping_id != ctx[1].id or row.academic_year_id != ctx[0].academic_year_id:
        raise HTTPException(404, "Class session not found.")
    return row


@router.get(work + "/sessions/{sid}")
def roster(sid: UUID, ctx=Depends(attendance), db=Depends(get_db)):
    return classes.roster(db, checked_session(db, ctx, sid))


@router.put(work + "/sessions/{sid}")
def record(sid: UUID, payload: classes.AttendanceInput, ctx=Depends(attendance), db=Depends(get_db)):
    checked_session(db, ctx, sid)
    return classes.save_attendance(sid, payload, ctx[2], db)


def submissions(ctx):
    g, m, _ = ctx
    return (select(Submission, Assignment, User.full_name)
            .join(Assignment, Assignment.id == Submission.assignment_id).join(User, User.id == Submission.student_id)
            .where(Submission.academic_year_id == g.academic_year_id, Submission.semester_id == m.semester_id,
                   Assignment.subject_id == m.subject_id, Assignment.scope == "academic", User.role == "student"))


@router.get(work + "/submissions")
def inbox(ctx=Depends(grading), db=Depends(get_db)):
    return [{"id": s.id, "name": name, "title": a.title, "maximum": a.max_marks, "text": s.text_content,
             "file": s.file_name, "marks": s.marks, "feedback": s.feedback, "status": s.status}
            for s, a, name in db.execute(submissions(ctx).order_by(Submission.submitted_at.desc()))]


def checked_submission(db, ctx, sid):
    if not db.scalar(submissions(ctx).where(Submission.id == sid).with_for_update()):
        raise HTTPException(404, "Submission not found.")


@router.get(work + "/submissions/{sid}")
def download(sid: UUID, ctx=Depends(grading), db=Depends(get_db)):
    checked_submission(db, ctx, sid)
    return admin_download_submission(str(sid), ctx[2], db)


class Evaluation(BaseModel):
    marks: int = Field(ge=0, le=1000)
    feedback: str = Field(max_length=5000)


@router.put(work + "/submissions/{sid}")
def evaluate(sid: UUID, payload: Evaluation, ctx=Depends(grading), db=Depends(get_db)):
    checked_submission(db, ctx, sid)
    review = AssignmentSubmissionReview(status="evaluated", **payload.model_dump())
    if payload.marks > db.get(Submission, sid).assignment.max_marks:
        raise HTTPException(422, "Marks exceed the assignment maximum.")
    log_lms_audit(db, actor=ctx[2][1], action="FACULTY_GRADED", entity_type="submission",
                  entity_id=sid, details="Graded academic assignment.", metadata_json={"marks": payload.marks})
    review_admin_submission(db, str(sid), review, ctx[2][1])
    return {"saved": True}


def board(ctx):
    return forum.DiscussionScope(mapping_id=ctx[1].id, academic_year_id=ctx[0].academic_year_id)


@router.get(work + "/posts")
def posts(parentId: UUID | None = None, offset: forum.Offset = 0, ctx=Depends(discussion), db=Depends(get_db)):
    return forum.list_posts(db, board(ctx), ctx[2][1], parentId, offset, moderator="moderate" in ctx[0].permissions)


@router.post(work + "/posts/{pid}")
def reply(pid: UUID, payload: forum.ReplyInput, ctx=Depends(access("discussions")), db=Depends(get_db)):
    return forum.save_post(db, board(ctx), ctx[2][1], payload, pid)


@router.patch(work + "/posts/{pid}")
def moderate(pid: UUID, payload: forum.ModerationInput, ctx=Depends(access("moderate")), db=Depends(get_db)):
    return forum.change_visibility(db, board(ctx), ctx[2][1], pid, payload)


def candidates(ctx):
    g, m, _ = ctx
    e, r = exams.Exam, exams.Registration
    return (select(r, e, User.full_name, exams.Result.id)
            .join(e, e.id == r.exam_id).join(User, User.id == r.student_id)
            .outerjoin(exams.Result, exams.Result.registration_id == r.id)
            .where(e.exam_subject_id == m.subject_id, e.semester_id == m.semester_id,
                   e.academic_year_id == g.academic_year_id, e.cancelled.is_(False),
                   e.ends_at <= classes.utc_now(), r.status == "approved"))


@router.get(work + "/exams")
def papers(ctx=Depends(marks), db=Depends(get_db)):
    return [{"id": r.id, "title": e.title, "name": name, "maximum": e.exam_rules["maxMarks"]}
            for r, e, name, result_id in db.execute(candidates(ctx)) if not result_id]


@router.post(work + "/exams/{rid}")
def draft(rid: UUID, payload: exams.Marks, ctx=Depends(marks), db=Depends(get_db)):
    if not db.scalar(candidates(ctx).where(exams.Registration.id == rid)):
        raise HTTPException(404, "Exam registration not found.")
    return exams.enter_marks(rid, payload, ctx[2], db)
