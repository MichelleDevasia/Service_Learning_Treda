"""Build the current inbox from authorised records. No messages leave TREDA."""
from datetime import timedelta
from hashlib import sha256

from fastapi import HTTPException
from sqlalchemy import select

from app.api.deps import access_role
from app.api.v1.academic_calendar import student_calendar, campus_time
from app.api.v1.academic_sessions import student_sessions
from app.api.v1.academic_exams import registrations
from app.api.v1 import faculty
from app.core.security import utc_now
from app.models.academic_calendar import ExamRegistration, AcademicCalendarEntry
from app.models.assessment import AssessmentAssignment as Assignment, AssignmentSubmission as Submission, AssessmentQuiz, QuizAttempt
from app.models.booking import CourseBooking
from app.models.class_session import ClassSession
from app.models.course import Course, CourseCategory, CourseEnrolment, CourseModule
from app.models.feedback_and_remarks import FinalExaminationResult as Result
from app.models.final_exam import CourseCertificate
from app.models.personal import Task
from app.models.user import FacultyGrant
from app.services.course_access import access_deadline
from app.services.course_service import _is_role_eligible
from app.services.module_assessment_service import utc, availability

PENDING = ("submitted", "late", "under_review")


def collect(db, session):
    user = session[1]
    uid, role = user.id, access_role(user)
    now = utc_now()
    today = now.astimezone(campus_time).date()
    messages = {}

    def add(source, message):
        key = sha256(f"{source}|{message}".encode()).hexdigest()
        messages[key] = message

    def remind(source, title, when):
        if not when:
            return
        at = utc(when).astimezone(campus_time)
        if now < at <= now + timedelta(days=7):
            prefix = "Within 24 hours" if at <= now + timedelta(days=1) else "Upcoming"
            add(source, f"{prefix} · {title} · {at:%d %b %Y, %H:%M} IST")

    if role == "admin":
        for row in db.scalars(select(CourseBooking).where(CourseBooking.status == "pending")):
            add(row.id, f"Booking awaiting review · {row.topic}")
        for rid, title in db.execute(select(ExamRegistration.id, AcademicCalendarEntry.title)
                .join(AcademicCalendarEntry, AcademicCalendarEntry.id == ExamRegistration.exam_id)
                .where(ExamRegistration.status == "pending", AcademicCalendarEntry.cancelled.is_(False))):
            add(rid, f"Exam registration awaiting approval · {title}")
        for row, title in db.execute(select(Submission, Assignment.title).join(Assignment)
                                     .where(Submission.status.in_(PENDING))):
            add((row.id, row.submitted_at), f"Grading pending · {title}")
        return messages

    if role == "faculty":
        for scope in faculty.grants(db, uid):
            grant = db.get(FacultyGrant, scope["id"])
            if "grade" in grant.permissions:
                mapping = db.get(faculty.Mapping, grant.mapping_id)
                for row, assignment, _ in db.execute(faculty.submissions((grant, mapping, session))
                                                     .where(Submission.status.in_(PENDING))):
                    add((row.id, row.submitted_at), f"Grading pending · {assignment.title} · {scope['label']}")
            if {"attendance", "schedule"}.intersection(grant.permissions):
                for row in db.scalars(select(ClassSession).where(ClassSession.mapping_id == grant.mapping_id,
                        ClassSession.academic_year_id == grant.academic_year_id, ClassSession.cancelled.is_(False),
                        ClassSession.starts_at > now)):
                    remind(row.id, f"Class · {row.title} · {scope['label']}", row.starts_at)
        return messages

    from app.services.live import visible, status
    lessons = visible(db, user)
    live_sessions = {lesson.session_id for lesson in lessons}
    for lesson in lessons:
        if lesson.state != "completed":
            add(lesson.id, f"{status(lesson).title()} - {lesson.title} - {utc(lesson.starts_at).astimezone(campus_time):%d %b %Y, %H:%M} IST")

    submitted = set()
    for row, title in db.execute(select(Submission, Assignment.title).join(Assignment)
                                 .where(Submission.student_id == uid)):
        submitted.add(str(row.assignment_id))
        if row.reviewed_at:
            add((row.id, row.reviewed_at), f"Assignment reviewed · {title} · {row.status}")
    passed = {str(x) for x in db.scalars(select(QuizAttempt.quiz_id).where(
        QuizAttempt.student_id == uid, QuizAttempt.passed.is_(True)))}

    if role == "student":
        for task in db.scalars(select(Task).where(Task.owner == uid, Task.completed.is_(False),
                                                 Task.due <= today + timedelta(days=7))):
            label = "Overdue" if task.due < today else "Due today" if task.due == today else "Upcoming"
            add(task.id, f"{label} · Personal task · {task.text} · {task.due:%d %b %Y}")
        try:
            events = student_calendar(session, db)
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
        else:
            exams = registrations(session, db)
            for event in events:
                key, kind, title = event["id"], event["kind"], event["title"]
                at = event.get("startsAt")
                if kind == "announcement":
                    add(key, f"Announcement · {title} · {event['details']}")
                elif kind == "assignment":
                    if key.removeprefix("assignment-") not in submitted:
                        remind(key, f"Assignment due · {title}", at)
                elif event.get("quizId"):
                    if not event["quizClosed"] and str(event["quizId"]) not in passed:
                        remind(key, f"Quiz opens · {title}", event["quizOpensAt"])
                        remind(key, f"Quiz closes · {title}", event["quizClosesAt"])
                elif kind == "exam":
                    info = exams.get(str(key))
                    if info and info["status"]:
                        add(key, f"Exam registration {info['status']} · {title}")
                    if at:
                        remind(key, f"Exam · {title}", at)
                    elif event["eventDate"] and today <= event["eventDate"] <= today + timedelta(days=7):
                        add(key, f"Exam · {title} · {event['eventDate']}")
            for row in student_sessions(session, db):
                if row["id"] in live_sessions:
                    continue
                remind(row["id"], "Class · " + row["title"], row["startsAt"])

    for result in db.scalars(select(Result).where(Result.student_id == uid, Result.released.is_(True))):
        add((result.id, result.marks_obtained, result.grade), f"Result available · {result.exam_name} · {result.subject_name}")
    for cert in db.scalars(select(CourseCertificate).where(CourseCertificate.user_id == uid)):
        add(cert.id, f"Certificate issued · {cert.course_title}")
    for booking in db.scalars(select(CourseBooking).where(CourseBooking.learner_id == uid)):
        add((booking.id, booking.scheduled_start), f"Booking {booking.status} · {booking.topic}")
        if booking.status == "confirmed":
            remind(booking.id, f"Session · {booking.topic}", booking.scheduled_start)

    courses = select(Course).join(CourseCategory).join(CourseEnrolment, CourseEnrolment.course_id == Course.id).where(
        CourseEnrolment.user_id == uid, CourseEnrolment.status == "active", Course.status == "published",
        Course.deleted_at.is_(None), CourseCategory.is_active.is_(True))
    for course in db.scalars(courses).unique():
        if not _is_role_eligible(course, user.role):
            continue
        end = access_deadline(db, course, uid)
        if end and end <= now:
            add((course.id, end), f"Course access expired · {course.title}")
            continue
        remind(course.id, "Course access ends · " + course.title, end)
        for model, done, label in ((Assignment, submitted, "Assignment due"), (AssessmentQuiz, passed, "Quiz closes")):
            for item in db.scalars(select(model).join(CourseModule, CourseModule.id == model.module_id)
                    .where(model.scope == "course", model.course_id == course.id, CourseModule.course_id == course.id,
                           CourseModule.is_published.is_(True), model.status.in_(("published", "scheduled")))):
                if str(item.id) not in done and availability(item) == "available":
                    deadline = item.deadline_at if model is Assignment else item.closing_at
                    remind(item.id, f"{label} · {item.title} · {course.title}", deadline)
    return messages
