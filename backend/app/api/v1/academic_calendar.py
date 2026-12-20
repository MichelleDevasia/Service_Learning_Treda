from datetime import date, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, StringConstraints, model_validator
from sqlalchemy import or_, select

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.academic import AcademicYear, ProgrammeSemesterSubject, Semester, Subject
from app.models.academic_calendar import AcademicCalendarEntry
from app.models.assessment import AssessmentAssignment, AssessmentQuiz
from app.models.user import utc_now
from app.services.academic_service import _get_student_active_enrolment_row, log_lms_audit
from app.services.module_assessment_service import utc

router = APIRouter(tags=["Academic calendar"])
admin = require_role("admin")
student = require_role("student")
path = "/admin/academic/calendar"
Kind = Literal["semester_start", "semester_end", "exam", "holiday", "announcement"]
milestones = ("semester_start", "semester_end")
campus_time = timezone(timedelta(hours=5, minutes=30))


class EventInput(BaseModel):
    kind: Kind
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    details: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] = ""
    eventDate: date | None = None
    publishOn: date | None = None
    startsAt: AwareDatetime | None = None
    endsAt: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_timing(self):
        if self.publishOn is not None and self.kind != "announcement":
            raise ValueError("Only announcements can have a separate publication date.")
        if self.kind == "exam":
            if not self.startsAt or not self.endsAt or self.eventDate or self.endsAt <= self.startsAt:
                raise ValueError("Enter an exam start and an end after it.")
        elif not self.eventDate or self.startsAt or self.endsAt:
            raise ValueError("Enter a calendar date for this entry.")
        return self


def scoped_entries(semester_id, year_id):
    return select(AcademicCalendarEntry).where(
        AcademicCalendarEntry.semester_id == semester_id,
        AcademicCalendarEntry.academic_year_id == year_id,
    )


def campus_today():
    return utc_now().astimezone(campus_time).date()


def event_payload(row):
    return {
        "id": row.id, "semesterId": row.semester_id, "kind": row.kind, "title": row.title, "details": row.details,
        "location": row.location, "eventDate": row.event_date, "startsAt": utc(row.starts_at),
        "endsAt": utc(row.ends_at), "cancelled": row.cancelled, "publishOn": row.publish_on,
        "published": row.kind != "announcement" or row.publish_on is None or row.publish_on <= campus_today(),
    }


def scope(db, semester_id, year_id):
    semester = db.get(Semester, semester_id, with_for_update=True)
    year = db.get(AcademicYear, year_id)
    if not semester or not year:
        raise HTTPException(404, "Semester or cohort not found.")
    return year


def find_entry(db, semester_id, year_id, entry_id):
    row = db.scalar(scoped_entries(semester_id, year_id).where(AcademicCalendarEntry.id == entry_id).with_for_update())
    if not row:
        raise HTTPException(404, "Calendar entry not found for this semester and cohort.")
    return row


def log_event(db, user, row, action):
    log_lms_audit(
        db, actor=user, action=action, entity_type="academic_calendar_entry", entity_id=row.id,
        details="Updated academic calendar entry " + row.title,
        metadata_json={"semesterId": str(row.semester_id), "academicYearId": str(row.academic_year_id), "kind": row.kind},
    )


def save_event(db, user, semester_id, year_id, payload, entry_id=None):
    year = scope(db, semester_id, year_id)
    if not year.is_active:
        raise HTTPException(409, "This cohort is inactive.")
    entry = find_entry(db, semester_id, year_id, entry_id) if entry_id else AcademicCalendarEntry(
        semester_id=semester_id, academic_year_id=year_id,
    )
    if entry.exam_rules and utc(entry.starts_at) <= utc_now():
        raise HTTPException(409, "A configured exam cannot be edited after it starts.")
    if entry.exam_rules and payload.kind != "exam":
        raise HTTPException(409, "An examination with registration cannot change category.")
    if entry.cancelled:
        raise HTTPException(409, "Removed calendar entries cannot be edited.")
    if payload.kind in milestones:
        peers = scoped_entries(semester_id, year_id).where(
            AcademicCalendarEntry.kind.in_(milestones), AcademicCalendarEntry.cancelled.is_(False),
        )
        if entry_id:
            peers = peers.where(AcademicCalendarEntry.id != entry_id)
        for peer in db.scalars(peers):
            if peer.kind == payload.kind:
                raise HTTPException(409, "This semester date is already set. Edit the existing entry.")
            start, end = (payload.eventDate, peer.event_date) if payload.kind == "semester_start" else (peer.event_date, payload.eventDate)
            if start > end:
                raise HTTPException(422, "The semester end cannot precede the semester start.")
    entry.kind, entry.title, entry.details, entry.location = payload.kind, payload.title, payload.details, payload.location
    entry.event_date, entry.starts_at, entry.ends_at = payload.eventDate, payload.startsAt, payload.endsAt
    if "publishOn" in payload.model_fields_set or payload.kind != "announcement":
        entry.publish_on = payload.publishOn
    db.add(entry)
    db.flush()
    log_event(db, user, entry, "ACADEMIC_CALENDAR_SAVED")
    result = event_payload(entry)
    db.commit()
    return result


@router.get(path)
def admin_calendar(semesterId: UUID, academicYearId: UUID, session=Depends(admin), db=Depends(get_db)):
    stmt = scoped_entries(semesterId, academicYearId).where(AcademicCalendarEntry.cancelled.is_(False))
    entries = db.scalars(stmt).all()
    return [event_payload(row) for row in sorted(entries, key=lambda entry: entry.event_date or utc(entry.starts_at).date())]


@router.post(path, status_code=201)
def create_event(semesterId: UUID, academicYearId: UUID, payload: EventInput,
                 session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_event(db, session[1], semesterId, academicYearId, payload)


@router.put(path + "/{entry_id}")
def edit_event(entry_id: UUID, semesterId: UUID, academicYearId: UUID, payload: EventInput,
               session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save_event(db, session[1], semesterId, academicYearId, payload, entry_id)


@router.post(path + "/{entry_id}/remove")
def remove_event(entry_id: UUID, semesterId: UUID, academicYearId: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    scope(db, semesterId, academicYearId)
    entry = find_entry(db, semesterId, academicYearId, entry_id)
    if entry.exam_rules and utc(entry.starts_at) <= utc_now():
        raise HTTPException(409, "A configured exam cannot be removed after it starts.")
    if not entry.cancelled:
        entry.cancelled = True
        log_event(db, session[1], entry, "ACADEMIC_CALENDAR_REMOVED")
        db.commit()
    return {"removed": True}


def assessment_events(db, enrolment):
    subject_ids = select(ProgrammeSemesterSubject.subject_id).where(
        ProgrammeSemesterSubject.semester_id == enrolment.current_semester_id,
    )
    schedule = []
    for model in (AssessmentAssignment, AssessmentQuiz):
        rows = db.execute(select(model, Subject).join(Subject, Subject.id == model.subject_id).where(
            model.subject_id.in_(subject_ids), Subject.deleted_at.is_(None), Subject.is_active.is_(True), model.scope == "academic",
            model.status.in_(("published", "scheduled", "closed")),
            or_(model.programme_id.is_(None), model.programme_id == enrolment.programme_id),
            or_(model.semester_id.is_(None), model.semester_id == enrolment.current_semester_id),
        ))
        for row, subject in rows:
            assignment = model is AssessmentAssignment
            if assignment and not row.deadline_at:
                continue
            if not assignment and not (row.publication_at or row.closing_at):
                continue
            when = row.deadline_at if assignment else row.publication_at or row.closing_at
            details = subject.name
            if not assignment and row.publication_at and row.closing_at:
                details += ". Quiz closes at " + utc(row.closing_at).astimezone(campus_time).strftime("%d %b %Y %H:%M IST")
            schedule.append({
                "id": ("assignment-" if assignment else "quiz-") + str(row.id),
                "title": row.title, "kind": "assignment" if assignment else "exam",
                "details": details, "subjectCode": subject.code, "startsAt": utc(when),
                "subjectId": subject.id,
                "quizId": None if assignment else row.id,
                "quizOpensAt": None if assignment else utc(row.publication_at),
                "quizClosesAt": None if assignment else utc(row.closing_at),
                "quizClosed": not assignment and row.status == "closed",
            })
    return schedule


@router.get("/student/academic/calendar")
def student_calendar(session=Depends(student), db=Depends(get_db)):
    enrolment = _get_student_active_enrolment_row(db, student_user_id=session[1].id)
    stmt = select(AcademicCalendarEntry, Semester.semester_number).join(
        Semester, Semester.id == AcademicCalendarEntry.semester_id,
    ).where(
        AcademicCalendarEntry.academic_year_id == enrolment.academic_year_id,
        Semester.programme_id == enrolment.programme_id,
        AcademicCalendarEntry.cancelled.is_(False),
        or_(AcademicCalendarEntry.semester_id == enrolment.current_semester_id, AcademicCalendarEntry.kind.in_(milestones)),
        or_(AcademicCalendarEntry.kind != "announcement", AcademicCalendarEntry.publish_on.is_(None),
            AcademicCalendarEntry.publish_on <= campus_today()),
    )
    return [
        {**event_payload(row), "semesterNumber": number}
        for row, number in db.execute(stmt)
    ] + assessment_events(db, enrolment)
