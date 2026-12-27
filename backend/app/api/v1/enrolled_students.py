"""Admin directory and manual enrolment over the existing enrolment records."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import load_only

from app.api.deps import get_client_ip, require_admin_csrf
from app.schemas.academic import EnrolmentCreateRequest
from app.services import academic_service, course_service, live_events
from app.services.course_access import access_deadline, access_expired
from sqlalchemy import func, select

from app.api.deps import require_role
from app.db.session import get_db
from app.models.academic import (
    AcademicProgramme as Programme, AcademicYear, ProgrammeSemesterSubject as Mapping,
    Semester, StudentAcademicEnrolment as Academic, Subject,
)
from app.models.course import Course, CourseCategory, CourseEnrolment as Community, CourseModule
from app.models.user import CommunityUserProfile, StudentProfile, User
from app.services.module_assessment_service import utc

router = APIRouter(prefix="/admin/enrolled-students", tags=["Admin operations"],
                   dependencies=[Depends(require_role("admin"))])


def active_counts(db, model, key):
    return dict(db.execute(select(key, func.count()).where(model.status == "active")
                           .group_by(key)).all())


@router.get("")
def catalogue(response: Response, db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    programmes = active_counts(db, Academic, Academic.programme_id)
    semesters = active_counts(db, Academic, Academic.current_semester_id)
    courses = active_counts(db, Community, Community.course_id)
    subjects = {}
    query = (select(Semester, Mapping, Subject).select_from(Semester)
             .join(Mapping, Mapping.semester_id == Semester.id)
             .join(Subject, Subject.id == Mapping.subject_id)
             .where(Subject.deleted_at.is_(None)).order_by(Semester.semester_number, Subject.name))
    for semester, mapping, subject in db.execute(query):
        subjects.setdefault(semester.programme_id, []).append(dict(
            id=mapping.id, title=f"{semester.name} / {subject.name} ({subject.code})",
            count=semesters.get(semester.id, 0)))
    modules = {}
    for module in db.scalars(select(CourseModule).order_by(CourseModule.sequence_order)):
        modules.setdefault(module.course_id, []).append(dict(
            id=module.id, title=module.title, count=courses.get(module.course_id, 0)))
    return {
        "academic": [dict(id=p.id, title=p.name, code=p.code, count=programmes.get(p.id, 0),
                          children=subjects.get(p.id, [])) for p in db.scalars(
            select(Programme).where(Programme.deleted_at.is_(None)).order_by(Programme.name))],
        "community": [dict(id=c.id, title=c.title, code=c.course_code, count=courses.get(c.id, 0),
                           children=modules.get(c.id, [])) for c in db.execute(
            select(Course.id, Course.title, Course.course_code)
            .where(Course.deleted_at.is_(None)).order_by(Course.title))],
    }


@router.get("/all")
def registered_students(response: Response, db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    # Start from accounts. A missing profile or enrolment must never hide a learner.
    academic = select(Academic.id).where(
        Academic.student_user_id == User.id, Academic.status == "active").exists()
    community = select(Community.id).where(
        Community.user_id == User.id, Community.status == "active").exists()
    query = (select(User.id, User.full_name, User.username, User.email, User.mobile,
                    User.role, User.status, User.is_email_verified, User.created_at,
                    User.updated_at, User.terms_accepted_at, StudentProfile, CommunityUserProfile,
                    academic.label("academic"), community.label("community"))
             .select_from(User)
             .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
             .outerjoin(CommunityUserProfile, CommunityUserProfile.user_id == User.id)
             .where(User.role.in_(("student", "user")))
             .order_by(User.full_name, User.username))
    history = {}
    for enrolment, programme, semester, year in db.execute(
        select(Academic, Programme.name, Semester.name, AcademicYear.label)
        .join(Programme, Programme.id == Academic.programme_id)
        .join(Semester, Semester.id == Academic.current_semester_id)
        .join(AcademicYear, AcademicYear.id == Academic.academic_year_id)
        .order_by(Academic.enrolled_at.desc())
    ):
        history.setdefault(enrolment.student_user_id, []).append(dict(
            id=enrolment.id, kind="academic", target=enrolment.programme_id,
            title=f"{programme} / {semester} / {year}", status=enrolment.status,
            since=utc(enrolment.enrolled_at)))
    for entry, title in db.execute(select(Community, Course.title)
            .join(Course, Course.id == Community.course_id).order_by(Community.enrolled_at.desc())):
        history.setdefault(entry.user_id, []).append(dict(
            id=entry.id, kind="community", target=entry.course_id, title=title,
            status=entry.status, since=utc(entry.enrolled_at)))
    result = []
    for row in db.execute(query):
        student = row.StudentProfile if row.role == "student" else None
        learner = row.CommunityUserProfile if row.role == "user" else None
        profile = student or learner
        result.append(dict(
            id=row.id, name=row.full_name, username=row.username, email=row.email,
            mobile=row.mobile, role=row.role, status=row.status, verified=row.is_email_verified,
            registered=utc(row.created_at), updated=utc(row.updated_at), terms=utc(row.terms_accepted_at),
            studentId=student and student.student_id, programme=student and student.programme,
            year=student and student.academic_year, semester=student and student.current_semester,
            details=student and student.enrolled_details, department=profile and profile.department,
            birth=profile and profile.date_of_birth, address=profile and profile.address,
            qualification=learner and learner.qualification, avatar=learner and learner.avatar_url,
            academic=row.academic, community=row.community, enrolments=history.get(row.id, []),
        ))
    return result


class AcademicChoice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["academic"]
    programmeId: UUID
    semesterId: UUID
    yearId: UUID


class CommunityChoice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["community"]
    courseId: UUID


def learner(db, uid, lock=False):
    query = select(User).where(User.id == uid, User.role.in_(("student", "user")))
    user = db.scalar(query.with_for_update() if lock else query)
    if not user:
        raise HTTPException(404, "Learner account not found.")
    if user.status != "active":
        raise HTTPException(409, "Activate the account before enrolling this learner.")
    return user


@router.get("/all/{uid}/choices")
def choices(uid: UUID, response: Response, db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    user = learner(db, uid)
    academic, years, community = [], [], []
    if user.role == "student" and user.student_profile:
        years = [dict(id=y.id, label=y.label) for y in db.scalars(
            select(AcademicYear).where(AcademicYear.is_active.is_(True))
            .order_by(AcademicYear.is_current.desc(), AcademicYear.label.desc()))]
        subjects = {}
        for sid, title in db.execute(select(Mapping.semester_id, Subject.name)
                .join(Subject, Subject.id == Mapping.subject_id)
                .where(Subject.deleted_at.is_(None), Subject.is_active.is_(True)).order_by(Subject.name)):
            subjects.setdefault(sid, []).append(title)
        for programme, semester in db.execute(select(Programme, Semester)
                .join(Semester, Semester.programme_id == Programme.id)
                .where(Programme.deleted_at.is_(None), Programme.is_active.is_(True), Semester.is_active.is_(True))
                .order_by(Programme.name, Semester.semester_number)):
            academic.append(dict(id=semester.id, programmeId=programme.id,
                title=f"{programme.name} ({programme.code}) / {semester.name}",
                subjects=subjects.get(semester.id, [])))
    modules = {}
    for cid, title in db.execute(select(CourseModule.course_id, CourseModule.title)
            .where(CourseModule.is_published.is_(True)).order_by(CourseModule.sequence_order)):
        modules.setdefault(cid, []).append(title)
    for course in db.scalars(select(Course).options(load_only(
            Course.id, Course.title, Course.allow_students, Course.allow_community_users,
            Course.access_ends_at, Course.access_days,
    )).join(CourseCategory).where(
            Course.deleted_at.is_(None), Course.status == "published", CourseCategory.is_active.is_(True))
            .order_by(Course.title)):
        if course_service._is_role_eligible(course, user.role) and not access_expired(access_deadline(db, course, uid)):
            community.append(dict(id=course.id, title=course.title, subjects=modules.get(course.id, [])))
    return dict(academic=academic, years=years, community=community)


@router.post("/all/{uid}/enrol", status_code=201)
def enrol(uid: UUID, payload: AcademicChoice | CommunityChoice, request: Request,
          session=Depends(require_admin_csrf), db=Depends(get_db)):
    user = learner(db, uid, lock=True)
    actor, ip = session[1], get_client_ip(request)
    try:
        if isinstance(payload, AcademicChoice):
            if user.role != "student" or not user.student_profile:
                raise HTTPException(422, "Academic enrolment requires a student profile.")
            result = academic_service.create_enrolment(db, actor=actor, ip_address=ip,
                payload=EnrolmentCreateRequest(studentUserId=str(uid), programmeId=str(payload.programmeId),
                    academicYearId=str(payload.yearId), currentSemesterId=str(payload.semesterId)))
        else:
            result = course_service.enrol_learner_in_course(db, course_id=payload.courseId,
                current_user=user, ip_address=ip, actor=actor)
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505" or "UNIQUE constraint failed" in str(exc.orig):
            raise HTTPException(409, "This enrolment already exists.") from exc
        raise
    live_events.notify({uid}, event=payload.kind)
    return result


@router.get("/{kind}/{key}")
def roster(kind: Literal["academic", "subject", "community", "module"], key: UUID,
           response: Response, history: bool = False, db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    if kind in ("academic", "subject"):
        model = Academic
        query = (select(Academic, User, StudentProfile.student_id, Semester.name, AcademicYear.label)
                 .select_from(Academic).join(User, User.id == Academic.student_user_id)
                 .join(StudentProfile, StudentProfile.user_id == User.id)
                 .join(Semester, Semester.id == Academic.current_semester_id)
                 .join(AcademicYear, AcademicYear.id == Academic.academic_year_id))
        target = select(Programme.id).where(Programme.deleted_at.is_(None))
        if kind == "subject":
            target = (target.join(Semester, Semester.programme_id == Programme.id)
                      .join(Mapping, Mapping.semester_id == Semester.id)
                      .join(Subject, Subject.id == Mapping.subject_id)
                      .where(Mapping.id == key, Subject.deleted_at.is_(None)))
            query = query.join(Mapping, Mapping.semester_id == Semester.id).where(Mapping.id == key)
        else:
            target = target.where(Programme.id == key)
        column = Academic.programme_id
    else:
        model = Community
        query = (select(Community, User, StudentProfile.student_id).select_from(Community)
                 .join(User, User.id == Community.user_id)
                 .outerjoin(StudentProfile, StudentProfile.user_id == User.id))
        target = select(Course.id).where(Course.deleted_at.is_(None))
        if kind == "module":
            target = target.join(CourseModule, CourseModule.course_id == Course.id).where(CourseModule.id == key)
        else:
            target = target.where(Course.id == key)
        column = Community.course_id

    parent = db.scalar(target)
    if not parent:
        raise HTTPException(404, "Course or subject unavailable.")
    query = query.where(column == parent)
    if not history:
        query = query.where(model.status == "active")
    return [dict(id=e.id, name=u.full_name, studentId=sid, accountId=u.id, email=u.email,
                 enrolledAt=utc(e.enrolled_at), status=e.status, placement=" / ".join(details))
            for e, u, sid, *details in db.execute(query.order_by(User.full_name, model.enrolled_at.desc()))]
