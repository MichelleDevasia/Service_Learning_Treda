from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AwareDatetime
from sqlalchemy import case, distinct, func, literal, or_, select, union_all

from app.api.deps import require_role
from app.db.session import get_db
from app.models.academic import AcademicProgramme, StudentAcademicEnrolment, Subject
from app.models.assessment import AssessmentAssignment, AssignmentSubmission
from app.models.audit import LmsAuditLog
from app.models.course import Course, CourseLesson, CourseModule
from app.models.user import AuthAuditLog, User
from app.services.module_assessment_service import utc

router = APIRouter(prefix="/admin", tags=["Admin operations"])
admin = require_role("admin")
Filter = Annotated[str, Query(max_length=160)]
ACADEMIC_EVENTS = (
    "academic_programme", "academic_year", "semester", "subject", "subject_chapter",
    "programme_semester_subject", "student_academic_enrolment", "academic_class_session", "academic_calendar_entry",
)
GRADING_EVENTS = ("course_final_exam", "course_certificate", "assignment", "quiz", "assignment_submission",
                  "document_knowledge_assessment", "learning_material")


def audit_query():
    lms = LmsAuditLog
    auth = AuthAuditLog
    category = case(
        (lms.entity_type.in_(ACADEMIC_EVENTS), "Academic LMS"),
        (lms.entity_type.in_(GRADING_EVENTS), "Grading"),
        (lms.entity_type == "course_booking", "Bookings"),
        (lms.entity_type == "course_discussion_post", "Discussions"),
        (lms.entity_type == "login_page_content", "CMS"),
        else_="Course LMS",
    )
    events = union_all(
        select(lms.id, lms.actor_user_id, lms.action, category.label("category"),
               lms.details, lms.created_at, literal("lms").label("source")),
        select(auth.id, auth.actor_user_id, auth.action, auth.category,
               auth.details, auth.created_at, literal("auth").label("source")),
    ).subquery()
    query = (
        select(events, User.full_name.label("actor_name"))
        .outerjoin(User, User.id == events.c.actor_user_id)
    )
    return events, query


def audit_payload(row):
    return {
        "id": f"{row.source}:{row.id}",
        "source": row.source, "action": row.action, "category": row.category,
        "details": row.details, "performedBy": row.actor_name or "System or unavailable account",
        "timestamp": utc(row.created_at),
    }


@router.get("/audit-logs")
def audit_logs(
    response: Response, source: Literal["lms", "auth"] | None = None,
    actor: Filter = "", action: Filter = "", search: Filter = "",
    start: AwareDatetime | None = None, end: AwareDatetime | None = None,
    offset: Annotated[int, Query(ge=0)] = 0, session=Depends(admin), db=Depends(get_db),
):
    if start and end and end <= start:
        raise HTTPException(422, "The end date must be after the start date.")
    response.headers["Cache-Control"] = "private, no-store"
    event, stmt = audit_query()
    if source:
        stmt = stmt.where(event.c.source == source)
    if actor.strip():
        stmt = stmt.where(or_(User.full_name.icontains(actor.strip(), autoescape=True),
                              User.username.icontains(actor.strip(), autoescape=True)))
    if action.strip():
        stmt = stmt.where(event.c.action.icontains(action.strip(), autoescape=True))
    if search.strip():
        stmt = stmt.where(event.c.details.icontains(search.strip(), autoescape=True))
    if start:
        stmt = stmt.where(event.c.created_at >= start)
    if end:
        stmt = stmt.where(event.c.created_at < end)
    rows = db.execute(stmt.order_by(event.c.created_at.desc(), event.c.id.desc(), event.c.source)
                      .offset(offset).limit(26)).all()
    return {"items": [audit_payload(row) for row in rows[:25]], "nextOffset": offset + 25 if len(rows) > 25 else None}


@router.get("/dashboard")
def dashboard(response: Response, session=Depends(admin), db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    user_counts = db.execute(
        select(User.role, func.count(), func.count().filter(User.status == "active"))
        .where(User.role.in_(("student", "user"))).group_by(User.role)
    ).all()
    counts = {role: (total, active) for role, total, active in user_counts}
    students, active_students = counts.get("student", (0, 0))
    community, active_community = counts.get("user", (0, 0))
    enrolled = db.scalar(select(func.count(distinct(StudentAcademicEnrolment.student_user_id))).where(
        StudentAcademicEnrolment.status == "active",
    ))
    review_needed = AssignmentSubmission.status.in_(("submitted", "late", "under_review"))
    submissions = db.execute(
        select(AssignmentSubmission.id, User.full_name, User.role, AssessmentAssignment.title,
               Course.title.label("course"), Subject.name.label("subject"))
        .join(User, User.id == AssignmentSubmission.student_id)
        .join(AssessmentAssignment, AssessmentAssignment.id == AssignmentSubmission.assignment_id)
        .outerjoin(Course, Course.id == AssessmentAssignment.course_id)
        .outerjoin(Subject, Subject.id == AssessmentAssignment.subject_id)
        .where(review_needed)
        .order_by(AssignmentSubmission.submitted_at.desc(), AssignmentSubmission.id.desc())
        .limit(5)
    ).all()
    event, recent = audit_query()
    recent = recent.where(User.role == "admin").order_by(event.c.created_at.desc(), event.c.id.desc(), event.c.source)
    return {
        "stats": {
            "totalStudents": students, "activeStudents": active_students, "enrolledStudents": enrolled,
            "totalUsers": community, "activeUsers": active_community,
            "totalPrograms": db.scalar(select(func.count()).select_from(AcademicProgramme).where(AcademicProgramme.deleted_at.is_(None))),
            "totalSubjects": db.scalar(select(func.count()).select_from(Subject).where(Subject.deleted_at.is_(None))),
            "totalCourses": db.scalar(select(func.count()).select_from(Course).where(Course.deleted_at.is_(None))),
            "totalVideos": db.scalar(select(func.count()).select_from(CourseLesson)
                .join(CourseModule, CourseModule.id == CourseLesson.module_id).join(Course, Course.id == CourseModule.course_id)
                .where(Course.deleted_at.is_(None), CourseLesson.lesson_type == "video", CourseLesson.video_active.is_(True))),
            "pendingEvaluations": db.scalar(select(func.count()).select_from(AssignmentSubmission).where(review_needed)),
        },
        "pendingSubmissions": [
            {"id": row.id, "studentName": row.full_name, "role": "Student" if row.role == "student" else "Community",
             "title": row.title, "courseOrSubject": row.course or row.subject or "Assessment"}
            for row in submissions
        ],
        "recentLogs": [audit_payload(row) for row in db.execute(recent.limit(5))],
    }
