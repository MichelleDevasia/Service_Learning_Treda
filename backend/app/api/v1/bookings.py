from datetime import timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AnyHttpUrl, AwareDatetime, BaseModel, EmailStr, StringConstraints, field_validator
from sqlalchemy import func, or_, select

from app.api.deps import require_admin_csrf, require_role, require_role_csrf
from app.db.session import get_db
from app.models.booking import CourseBooking
from app.models.course import Course
from app.models.user import User, utc_now
from app.services.academic_service import log_lms_audit
from app.services.course_access import access_deadline
from app.services.module_assessment_service import require_enrolment, utc

router = APIRouter(tags=["Course consultations"])
learner = require_role("student", "user")
learner_write = require_role_csrf("student", "user")
admin = require_role("admin")
path = "/courses/{course_id}/bookings"
admin_path = "/admin/bookings"
duration = timedelta(minutes=30)
Status = Literal["pending", "proposed", "confirmed", "declined", "cancelled"]
Topic = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Offset = Annotated[int, Query(ge=0)]


class BookingRequest(BaseModel):
    topic: Topic
    details: Note = ""
    requestedStart: AwareDatetime


class Schedule(BaseModel):
    action: Literal["confirm", "propose"]
    start: AwareDatetime
    trainerName: Topic
    trainerEmail: EmailStr
    meetingUrl: AnyHttpUrl
    note: Note = ""

    @field_validator("meetingUrl")
    @classmethod
    def validate_meeting_url(cls, url):
        host = url.host or ""
        if (url.scheme != "https" or url.username is not None or url.password is not None
                or url.port not in (None, 443) or not url.path or url.path == "/"
                or not (host == "meet.google.com" or host == "zoom.us" or host.endswith(".zoom.us"))):
            raise ValueError("Use a valid HTTPS Google Meet or Zoom meeting link.")
        if len(str(url)) > 2048:
            raise ValueError("The meeting link is too long.")
        return url


class AdminDecision(BaseModel):
    action: Literal["decline", "cancel"]
    note: Note = ""


class LearnerDecision(BaseModel):
    action: Literal["accept", "decline_time", "cancel"]
    expectedProposal: AwareDatetime | None = None


def lock_schedule(db):
    # Serialize conflict checks and reservation updates across all courses on PostgreSQL.
    if db.get_bind().dialect.name == "postgresql":
        db.execute(select(func.pg_advisory_xact_lock(728614, 7)))


def future_start(value):
    start = value.astimezone(timezone.utc)
    if start <= utc_now():
        raise HTTPException(422, "Choose a future consultation time.")
    if start.second or start.microsecond:
        raise HTTPException(422, "Choose a time to the nearest minute.")
    return start


def booking_response(row, *, course_title, learner_name=None, moderator=False):
    return {
        "id": row.id, "courseId": row.course_id, "courseTitle": course_title, "topic": row.topic,
        "details": row.details, "status": row.status, "requestedStart": utc(row.requested_start),
        "scheduledStart": utc(row.scheduled_start), "scheduledEnd": utc(row.scheduled_end),
        "trainerName": row.trainer_name, "createdAt": utc(row.created_at), "history": row.history,
        "meetingUrl": row.meeting_url if moderator or row.status == "confirmed" else None,
        **({"learnerName": learner_name, "trainerEmail": row.trainer_email} if moderator else {}),
    }


def list_bookings(db, stmt, offset, *, moderator=False):
    rows = db.execute(
        stmt.order_by(CourseBooking.created_at.desc(), CourseBooking.id.desc()).offset(offset).limit(21)
    ).all()
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) if moderator else None
    return {"items": [
        booking_response(row[0], course_title=row[1], learner_name=row[2] if moderator else None, moderator=moderator)
        for row in rows[:20]
    ], "nextOffset": offset + 20 if len(rows) > 20 else None,
        **({"totalCount": total} if moderator else {})}


def get_booking(db, booking_id, *, course_id=None, user_id=None):
    stmt = select(CourseBooking).where(CourseBooking.id == booking_id)
    if course_id is not None:
        stmt = stmt.where(CourseBooking.course_id == course_id, CourseBooking.learner_id == user_id)
    booking = db.scalar(stmt.with_for_update())
    if not booking:
        raise HTTPException(404, "Consultation booking not found.")
    return booking


def change_status(db, row, actor, status, action, note=""):
    row.status = status
    row.history = [*row.history, {
        "status": status, "action": action, "at": utc_now().isoformat(), "note": note,
        "start": utc(row.scheduled_start).isoformat() if row.scheduled_start else None,
        "trainerName": row.trainer_name,
    }]
    log_lms_audit(
        db, actor=actor, action="BOOKING_" + action.upper(), entity_type="course_booking", entity_id=row.id,
        details="Updated course consultation booking.",
        metadata_json={"courseId": str(row.course_id), "status": status},
    )
    db.commit()
    return booking_response(row, course_title=db.get(Course, row.course_id).title,
                            learner_name=db.get(User, row.learner_id).full_name if actor.role == "admin" else None,
                            moderator=actor.role == "admin")


def check_overlap(db, row, trainer_email, start, end):
    conflict = db.scalar(select(CourseBooking.id).where(
        CourseBooking.id != row.id,
        CourseBooking.status.in_(("confirmed", "proposed")),
        or_(CourseBooking.trainer_email == trainer_email, CourseBooking.learner_id == row.learner_id),
        CourseBooking.scheduled_start < end, CourseBooking.scheduled_end > start,
    ).limit(1))
    if conflict:
        raise HTTPException(409, "The trainer or learner already has a consultation at that time. Choose another time.")


def clear_reservation(row):
    row.scheduled_start = row.scheduled_end = None
    row.trainer_name = row.trainer_email = row.meeting_url = None


@router.get(path)
def my_bookings(course_id: UUID, offset: Offset = 0, session=Depends(learner), db=Depends(get_db)):
    user = session[1]
    require_enrolment(db, user, course_id, allow_expired=True)
    stmt = select(CourseBooking, Course.title).join(Course, Course.id == CourseBooking.course_id).where(
        CourseBooking.course_id == course_id, CourseBooking.learner_id == user.id,
    )
    return list_bookings(db, stmt, offset)


@router.post(path, status_code=201)
def request_booking(course_id: UUID, payload: BookingRequest, session=Depends(learner_write), db=Depends(get_db)):
    user = session[1]
    course = require_enrolment(db, user, course_id, lock=True)
    start = future_start(payload.requestedStart)
    deadline = access_deadline(db, course, user.id)
    if deadline and start >= deadline:
        raise HTTPException(422, "Choose a consultation time before your course access ends.")
    duplicate = db.scalar(select(CourseBooking.id).where(
        CourseBooking.course_id == course_id, CourseBooking.learner_id == user.id,
        CourseBooking.requested_start == start, CourseBooking.status.in_(("pending", "proposed", "confirmed")),
    ).limit(1))
    if duplicate:
        raise HTTPException(409, "You already have a request for this course at that time.")
    row = CourseBooking(course_id=course_id, learner_id=user.id, topic=payload.topic,
                        details=payload.details, requested_start=start, status="pending", history=[])
    db.add(row)
    db.flush()
    return change_status(db, row, user, "pending", "requested")


@router.post(path + "/{booking_id}/decision")
def learner_decision(course_id: UUID, booking_id: UUID, payload: LearnerDecision,
                     session=Depends(learner_write), db=Depends(get_db)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True, allow_expired=True)
    lock_schedule(db)
    row = get_booking(db, booking_id, course_id=course_id, user_id=user.id)
    if payload.action == "cancel":
        if row.status not in ("pending", "proposed", "confirmed") or (
            row.status == "confirmed" and utc(row.scheduled_start) <= utc_now()
        ):
            raise HTTPException(409, "This consultation can no longer be cancelled.")
        return change_status(db, row, user, "cancelled", "learner_cancelled")
    if row.status != "proposed":
        raise HTTPException(409, "There is no proposed time to respond to.")
    if not payload.expectedProposal or payload.expectedProposal.isoformat() != row.history[-1]["at"]:
        raise HTTPException(409, "The proposal has changed. Refresh the booking before responding.")
    if payload.action == "decline_time":
        clear_reservation(row)
        return change_status(db, row, user, "pending", "learner_declined_time")
    start = future_start(utc(row.scheduled_start))
    check_overlap(db, row, row.trainer_email, start, utc(row.scheduled_end))
    return change_status(db, row, user, "confirmed", "learner_accepted")


@router.get(admin_path)
def all_bookings(status: Status | None = None, offset: Offset = 0,
                 search: Annotated[str, Query(max_length=160)] = "", session=Depends(admin), db=Depends(get_db)):
    stmt = (select(CourseBooking, Course.title, User.full_name)
            .join(Course, Course.id == CourseBooking.course_id)
            .join(User, User.id == CourseBooking.learner_id))
    if status:
        stmt = stmt.where(CourseBooking.status == status)
    if search.strip():
        query = search.strip()
        stmt = stmt.where(or_(CourseBooking.topic.icontains(query, autoescape=True),
                              Course.title.icontains(query, autoescape=True),
                              User.full_name.icontains(query, autoescape=True)))
    return list_bookings(db, stmt, offset, moderator=True)


@router.post(admin_path + "/{booking_id}/schedule")
def admin_schedule(booking_id: UUID, payload: Schedule, session=Depends(require_admin_csrf), db=Depends(get_db)):
    lock_schedule(db)
    row = get_booking(db, booking_id)
    if row.status not in ("pending", "proposed", "confirmed") or (
        row.status == "confirmed" and utc(row.scheduled_start) <= utc_now()
    ):
        raise HTTPException(409, "This consultation can no longer be scheduled.")
    learner_user = db.get(User, row.learner_id)
    if learner_user.status != "active":
        raise HTTPException(409, "This learner cannot currently access the course.")
    course = require_enrolment(db, learner_user, row.course_id)
    start = future_start(payload.start)
    deadline = access_deadline(db, course, learner_user.id)
    if deadline and start >= deadline:
        raise HTTPException(422, "Choose a consultation time before the learner's course access ends.")
    if payload.action == "confirm" and (row.status != "pending" or start != utc(row.requested_start)):
        raise HTTPException(409, "Propose a different time for the learner to accept.")
    if payload.action == "propose" and row.status == "confirmed" and start == utc(row.scheduled_start):
        raise HTTPException(422, "Choose a different time for the rescheduling proposal.")
    end = start + duration
    email = str(payload.trainerEmail).casefold()
    check_overlap(db, row, email, start, end)
    row.scheduled_start, row.scheduled_end = start, end
    row.trainer_email = email
    row.trainer_name = payload.trainerName
    row.meeting_url = str(payload.meetingUrl)
    status = "confirmed" if payload.action == "confirm" else "proposed"
    return change_status(db, row, session[1], status, "admin_" + status, payload.note)


@router.post(admin_path + "/{booking_id}/decision")
def admin_decision(booking_id: UUID, payload: AdminDecision, session=Depends(require_admin_csrf), db=Depends(get_db)):
    lock_schedule(db)
    row = get_booking(db, booking_id)
    if payload.action == "decline" and row.status in ("pending", "proposed"):
        return change_status(db, row, session[1], "declined", "admin_declined", payload.note)
    if payload.action == "cancel" and row.status == "confirmed" and utc(row.scheduled_start) > utc_now():
        return change_status(db, row, session[1], "cancelled", "admin_cancelled", payload.note)
    raise HTTPException(409, "The consultation status has changed. Refresh and try again.")
