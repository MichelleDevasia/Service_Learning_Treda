from datetime import timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models.course import Course, CourseEnrolment
from app.models.user import utc_now
from app.models.course import CourseLesson, CourseModule
from app.models.progress import VideoLessonCompletion
from app.services.video_policy_service import mandatory_watch


def locked_lessons(db, course_id, user_id):
    """Use the same published order as the course outline, including later non-video lessons."""
    if not mandatory_watch(db):
        return set()
    completed = select(VideoLessonCompletion.id).where(
        VideoLessonCompletion.user_id == user_id,
        VideoLessonCompletion.lesson_id == CourseLesson.id,
        VideoLessonCompletion.video_version == CourseLesson.video_version,
    ).exists()
    rows = db.execute(
        select(CourseLesson.id, CourseLesson.lesson_type, completed)
        .join(CourseModule, CourseModule.id == CourseLesson.module_id)
        .where(CourseModule.course_id == course_id, CourseModule.is_published, CourseLesson.is_published)
        .order_by(CourseModule.sequence_order, CourseModule.id, CourseLesson.sequence_order, CourseLesson.id)
    )
    blocked = False
    locked = set()
    for lesson_id, kind, done in rows:
        if blocked:
            locked.add(lesson_id)
        if kind == "video" and not done:
            blocked = True
    return locked


def require_lesson_access(db, course_id, lesson_id, user_id):
    if lesson_id in locked_lessons(db, course_id, user_id):
        raise HTTPException(403, "Finish the preceding learning video first.")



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
