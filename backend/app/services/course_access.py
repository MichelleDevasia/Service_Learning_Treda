from datetime import timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models.course import Course, CourseEnrolment
from app.models.user import utc_now


def access_deadline(db, course: Course, user_id=None):
    if course.access_ends_at:
        return course.access_ends_at.astimezone(timezone.utc) if course.access_ends_at.tzinfo else course.access_ends_at.replace(tzinfo=timezone.utc)
    if course.access_days is None or user_id is None:
        return None
    first = db.scalar(select(func.min(CourseEnrolment.enrolled_at)).where(
        CourseEnrolment.course_id == course.id, CourseEnrolment.user_id == user_id,
    ))
    if first is None:
        return None
    return (first if first.tzinfo else first.replace(tzinfo=timezone.utc)) + timedelta(days=course.access_days)


def access_expired(deadline):
    return deadline is not None and utc_now() >= deadline


def require_course_access(db, course: Course, user_id):
    if access_expired(access_deadline(db, course, user_id)):
        raise HTTPException(403, "Your access period for this course has ended.")


def validate_access_period(ends_at, days):
    if ends_at is not None and days is not None:
        raise HTTPException(422, "Choose a fixed closing date or a duration from enrolment.")
