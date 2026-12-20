"""Shared eligibility checks for listings, joins, the inbox and delivery."""
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import select

from app.api.deps import access_role
from app.api.v1 import faculty
from app.models.academic import AcademicYear, StudentAcademicEnrolment as Academic
from app.models.class_session import ClassSession, ClassAttendance
from app.models.course import Course, CourseCategory, CourseEnrolment, CourseInstructor, CourseModule
from app.models.live import LiveClass, Participation, Delivery
from app.models.user import User, FacultyGrant, utc_now
from app.services.course_access import access_deadline, access_expired
from app.services.course_service import _is_role_eligible
from app.services.module_assessment_service import utc

SOON = timedelta(minutes=15)


def status(row):
    if row.state == "scheduled" and utc(row.starts_at) - SOON <= utc_now() < utc(row.ends_at):
        return "starting soon"
    return row.state


def published():
    return select(Course).join(CourseCategory).where(CourseCategory.is_active.is_(True),
        Course.deleted_at.is_(None), Course.status == "published")


def options(db):
    staff = list(db.scalars(select(User).where(User.role == "admin", User.status == "active",
        User.is_email_verified.is_(True)).order_by(User.full_name)))
    def teachers(ids):
        return [dict(id=u.id, name=u.full_name) for u in staff if u.id in ids or access_role(u) == "admin"]

    result = []
    scopes = (faculty.scope_query().add_columns(AcademicYear)
              .join(AcademicYear, AcademicYear.is_active.is_(True)))
    grants = list(db.scalars(select(FacultyGrant)))
    for mapping, subject, semester, programme, year in db.execute(scopes):
        ids = {g.faculty_id for g in grants if g.mapping_id == mapping.id and g.academic_year_id == year.id
               and {"schedule", "attendance"} <= set(g.permissions)}
        result.append(dict(key=f"{mapping.id}/{year.id}", course=f"{programme.name} / {semester.name} / {year.label}",
            subject=subject.name, teachers=teachers(ids), modules=[]))
    for course in db.scalars(published().order_by(Course.title)):
        ids = linked(db, course.id)
        modules = db.scalars(select(CourseModule.title).where(CourseModule.course_id == course.id,
            CourseModule.is_published.is_(True)).order_by(CourseModule.sequence_order))
        result.append(dict(key=str(course.id), course=course.title, subject="", modules=list(modules),
            teachers=teachers(ids or {u.id for u in staff})))
    return result


def linked(db, cid):
    return set(db.scalars(select(CourseInstructor.instructor_user_id).where(
        CourseInstructor.course_id == cid, CourseInstructor.instructor_user_id.is_not(None))))


def authorized(db, row, user):
    if access_role(user) == "admin":
        return True
    if row.teacher_id != user.id or access_role(user) != "faculty":
        return False
    if row.course_id:
        ids = linked(db, row.course_id)
        return not ids or user.id in ids
    lesson = db.get(ClassSession, row.session_id)
    return any(g["mappingId"] == lesson.mapping_id and g["yearId"] == lesson.academic_year_id
               and {"schedule", "attendance"} <= set(g["permissions"]) for g in faculty.grants(db, user.id))


def roster(db, row, uid=None):
    """Map eligible user IDs to academic enrolment IDs or None for course learners."""
    people = select(User).where(User.status == "active")
    if uid:
        people = people.where(User.id == uid)
    if row.course_id:
        course = db.scalar(published().where(Course.id == row.course_id))
        if not course:
            return {}
        query = people.join(CourseEnrolment, CourseEnrolment.user_id == User.id).where(
            CourseEnrolment.course_id == course.id, CourseEnrolment.status == "active")
        return {u.id: None for u in db.scalars(query) if _is_role_eligible(course, u.role)
                and not access_expired(access_deadline(db, course, u.id))}
    lesson = db.get(ClassSession, row.session_id)
    scope = db.execute(faculty.scope_query().where(faculty.Mapping.id == lesson.mapping_id)).first()
    if not scope or not db.get(AcademicYear, lesson.academic_year_id).is_active:
        return {}
    semester = scope[2]
    return {u.id: eid for u, eid in db.execute(people.add_columns(Academic.id)
        .join(Academic, Academic.student_user_id == User.id).where(User.role == "student",
        Academic.academic_year_id == lesson.academic_year_id, Academic.current_semester_id == semester.id,
        Academic.programme_id == semester.programme_id, Academic.status == "active"))}


def visible(db, user):
    query = select(LiveClass).order_by(LiveClass.starts_at)
    role = access_role(user)
    if role == "faculty":
        query = query.where(LiveClass.teacher_id == user.id)
    if role in ("student", "user"):
        courses = select(CourseEnrolment.course_id).where(CourseEnrolment.user_id == user.id,
            CourseEnrolment.status == "active")
        sessions = (select(ClassSession.id).join(faculty.Mapping)
            .join(Academic, Academic.current_semester_id == faculty.Mapping.semester_id)
            .where(Academic.student_user_id == user.id, Academic.status == "active",
                   Academic.academic_year_id == ClassSession.academic_year_id))
        query = query.where(LiveClass.course_id.in_(courses) | LiveClass.session_id.in_(sessions))
        return [r for r in db.scalars(query) if roster(db, r, user.id)]
    return [r for r in db.scalars(query) if authorized(db, r, user)]


def queue(db, row, event):
    audience = roster(db, row)
    for uid in audience:
        db.add(Delivery(class_id=row.id, user_id=uid, version=row.version, event=event))
    return set(audience)


def mark(db, row, uid, eid, joined):
    attendance = db.get(Participation, (row.id, uid))
    if attendance:
        return
    db.add(Participation(class_id=row.id, user_id=uid, joined_at=utc_now() if joined else None))
    if eid:
        db.add(ClassAttendance(session_id=row.session_id, enrolment_id=eid,
                               status="present" if joined else "absent"))


def locked(db, key):
    row = db.get(LiveClass, key, with_for_update=True, populate_existing=True)
    if not row:
        raise HTTPException(404, "Class not found.")
    return row
