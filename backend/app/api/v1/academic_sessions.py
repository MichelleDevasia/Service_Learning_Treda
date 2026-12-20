from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import and_, func, or_, select

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.academic import AcademicYear, ProgrammeSemesterSubject, Semester, StudentAcademicEnrolment, Subject
from app.models.class_session import ClassAttendance, ClassSession
from app.models.user import User, utc_now
from app.services.academic_service import _get_student_active_enrolment_row, log_lms_audit
from app.services.module_assessment_service import utc

router = APIRouter(tags=["Academic calendar and attendance"])
admin = require_role("admin")
student = require_role("student")
ADMIN_PATH = "/admin/academic/class-sessions"
STUDENT_PATH = "/student/academic/class-sessions"
Mark = Literal["present", "absent", "excused"]


class SessionInput(BaseModel):
    mappingId: UUID
    academicYearId: UUID
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] = ""
    startsAt: AwareDatetime
    endsAt: AwareDatetime

    @model_validator(mode="after")
    def check_times(self):
        if self.endsAt <= self.startsAt:
            raise ValueError("The session end must be after its start.")
        return self


class AttendanceEntry(BaseModel):
    enrolmentId: UUID
    status: Mark | None


class AttendanceInput(BaseModel):
    entries: list[AttendanceEntry] = Field(min_length=1)

    @model_validator(mode="after")
    def check_duplicates(self):
        if len({entry.enrolmentId for entry in self.entries}) != len(self.entries):
            raise ValueError("Each enrolment can appear only once.")
        return self


def get_session(db, session_id, *, lock=False):
    stmt = select(ClassSession).where(ClassSession.id == session_id)
    row = db.scalar(stmt.with_for_update() if lock else stmt)
    if row is None:
        raise HTTPException(404, "Class session not found.")
    if lock:
        from app.models.live import LiveClass
        if db.scalar(select(LiveClass.id).where(LiveClass.session_id == row.id)):
            raise HTTPException(409, "Manage this session in Live Classes. Attendance is join-based.")
    return row


def session_payload(row, subject, marked, status=None):
    return {
        "id": row.id, "mappingId": row.mapping_id, "academicYearId": row.academic_year_id,
        "subjectId": subject.id, "subjectName": subject.name, "subjectCode": subject.code,
        "title": row.title, "location": row.location, "startsAt": utc(row.starts_at),
        "endsAt": utc(row.ends_at), "cancelled": row.cancelled, "markedCount": marked,
        "attendance": status,
    }


def session_query():
    return (
        select(ClassSession, Subject)
        .join(ProgrammeSemesterSubject, ProgrammeSemesterSubject.id == ClassSession.mapping_id)
        .join(Subject, Subject.id == ProgrammeSemesterSubject.subject_id)
    )


def has_marks(db, row):
    return db.scalar(select(ClassAttendance.enrolment_id).where(ClassAttendance.session_id == row.id).limit(1)) is not None


def audit(db, user, row, action, details, **metadata):
    log_lms_audit(
        db, actor=user, action=action, entity_type="academic_class_session", entity_id=row.id, details=details,
        metadata_json={"academicYearId": str(row.academic_year_id), **metadata},
    )


def save_session(db, user, payload, row=None):
    mapping = db.get(ProgrammeSemesterSubject, payload.mappingId)
    year = db.get(AcademicYear, payload.academicYearId)
    subject = db.get(Subject, mapping.subject_id) if mapping else None
    if not mapping or not year or not year.is_active or not subject or subject.deleted_at is not None:
        raise HTTPException(422, "Select an active cohort and an assigned subject.")
    if row and (row.cancelled or has_marks(db, row)):
        raise HTTPException(409, "Cancelled sessions and sessions with saved attendance cannot be rescheduled.")
    action = "CLASS_SESSION_UPDATED" if row else "CLASS_SESSION_CREATED"
    row = row or ClassSession()
    row.mapping_id = mapping.id
    row.academic_year_id = year.id
    row.title, row.location = payload.title, payload.location
    row.starts_at, row.ends_at = payload.startsAt, payload.endsAt
    db.add(row)
    db.flush()
    audit(db, user, row, action, "Saved schedule for " + row.title)
    result = session_payload(row, subject, 0)
    db.commit()
    return result


@router.get(ADMIN_PATH)
def admin_sessions(semesterId: UUID, academicYearId: UUID, session=Depends(admin), db=Depends(get_db)):
    count = select(ClassAttendance.enrolment_id).where(ClassAttendance.session_id == ClassSession.id)
    from sqlalchemy import func

    marks = count.with_only_columns(func.count()).scalar_subquery()
    stmt = session_query().add_columns(marks).where(
        ProgrammeSemesterSubject.semester_id == semesterId, ClassSession.academic_year_id == academicYearId,
    ).order_by(ClassSession.starts_at.desc(), ClassSession.id)
    return [session_payload(row, subject, marked) for row, subject, marked in db.execute(stmt)]


@router.post(ADMIN_PATH, status_code=201)
def create_session(payload: SessionInput, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_session(db, session[1], payload)


@router.put(ADMIN_PATH + "/{session_id}")
def edit_session(session_id: UUID, payload: SessionInput, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_session(db, session[1], payload, get_session(db, session_id, lock=True))


@router.post(ADMIN_PATH + "/{session_id}/cancel")
def cancel_session(session_id: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    row = get_session(db, session_id, lock=True)
    if has_marks(db, row):
        raise HTTPException(409, "This session has saved attendance. Clear its marks before cancelling it.")
    if not row.cancelled:
        row.cancelled = True
        audit(db, session[1], row, "CLASS_SESSION_CANCELLED", "Cancelled " + row.title)
        db.commit()
    return {"cancelled": True}


def roster(db, row):
    mapping = db.get(ProgrammeSemesterSubject, row.mapping_id)
    semester = db.get(Semester, mapping.semester_id)
    enrolment = StudentAcademicEnrolment
    attendance = ClassAttendance
    stmt = (
        select(enrolment.id, User.full_name, attendance.status)
        .join(User, User.id == enrolment.student_user_id)
        .outerjoin(attendance, and_(attendance.enrolment_id == enrolment.id, attendance.session_id == row.id))
        .where(or_(attendance.session_id.is_not(None), and_(
            enrolment.academic_year_id == row.academic_year_id,
            enrolment.programme_id == semester.programme_id,
            enrolment.current_semester_id == semester.id,
            enrolment.status == "active", enrolment.enrolled_at <= row.ends_at, User.status == "active",
        )))
        .order_by(User.full_name, enrolment.id)
    )
    return [{"enrolmentId": key, "name": name, "status": mark} for key, name, mark in db.execute(stmt)]


@router.get(ADMIN_PATH + "/{session_id}/attendance")
def get_attendance(session_id: UUID, session=Depends(admin), db=Depends(get_db)):
    return roster(db, get_session(db, session_id))


@router.put(ADMIN_PATH + "/{session_id}/attendance")
def save_attendance(session_id: UUID, payload: AttendanceInput, session=Depends(require_admin_csrf), db=Depends(get_db)):
    row = get_session(db, session_id, lock=True)
    if row.cancelled or utc(row.starts_at) > utc_now():
        raise HTTPException(409, "Attendance can only be recorded once an uncancelled session has started.")
    allowed = {entry["enrolmentId"] for entry in roster(db, row)}
    if any(entry.enrolmentId not in allowed for entry in payload.entries):
        raise HTTPException(422, "An enrolment does not belong to this session's roster.")
    updated = 0
    for item in payload.entries:
        current = db.get(ClassAttendance, (row.id, item.enrolmentId))
        if current and item.status is None:
            db.delete(current)
        elif current and current.status != item.status:
            current.status = item.status
        elif not current and item.status is not None:
            db.add(ClassAttendance(session_id=row.id, enrolment_id=item.enrolmentId, status=item.status))
        else:
            continue
        updated += 1
    if updated:
        audit(db, session[1], row, "CLASS_ATTENDANCE_UPDATED", "Updated attendance for " + row.title, count=updated)
        db.commit()
    return roster(db, row)


@router.get(STUDENT_PATH)
def student_sessions(session=Depends(student), db=Depends(get_db)):
    enrolment = _get_student_active_enrolment_row(db, student_user_id=session[1].id)
    stmt = session_query().add_columns(ClassAttendance.status).outerjoin(ClassAttendance, and_(
        ClassAttendance.session_id == ClassSession.id, ClassAttendance.enrolment_id == enrolment.id,
    )).where(
        ClassSession.academic_year_id == enrolment.academic_year_id,
        ProgrammeSemesterSubject.semester_id == enrolment.current_semester_id,
        Subject.deleted_at.is_(None), ClassSession.cancelled.is_(False),
    ).order_by(ClassSession.starts_at, ClassSession.id)
    return [session_payload(row, subject, None, mark) for row, subject, mark in db.execute(stmt)]
