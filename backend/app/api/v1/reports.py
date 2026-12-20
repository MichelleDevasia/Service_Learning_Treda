"""Read-only administrative activity reports, one row per recorded event."""
from datetime import date, datetime, time, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, literal, case

from app.api.deps import require_role
from app.api.v1.academic_calendar import campus_time
from app.db.session import get_db
from app.models.academic import StudentAcademicEnrolment as Enrol, ProgrammeSemesterSubject as Mapping, Subject, AcademicYear
from app.models.academic_calendar import AcademicCalendarEntry, ExamRegistration
from app.models.assessment import AssessmentAssignment, AssessmentQuiz, AssignmentSubmission, QuizAttempt
from app.models.class_session import ClassAttendance, ClassSession
from app.models.course import Course, CourseEnrolment
from app.models.feedback_and_remarks import FinalExaminationResult as Result
from app.models.final_exam import CourseCertificate, FinalAttempt, FinalExam
from app.models.user import User
from app.services.module_assessment_service import utc

router = APIRouter(tags=["Reports"])
Kind = Literal["Attendance", "Assignments", "Quizzes", "Exams", "Enrolments", "Finals", "Certificates"]


def report(kind):
    def rows(user, at, title, status, score=None, maximum=None, cohort=None):
        return select(at.label("at"), User.full_name, User.username, title, status,
                      score if score is not None else literal(None),
                      maximum if maximum is not None else literal(None),
                      cohort if cohort is not None else literal(None)).select_from(user.class_).join(User, User.id == user)

    if kind == "Attendance":
        return (rows(Enrol.student_user_id, ClassSession.starts_at, Subject.code + " · " + ClassSession.title,
                     ClassAttendance.status, cohort=AcademicYear.label)
                .join(ClassAttendance, ClassAttendance.enrolment_id == Enrol.id)
                .join(ClassSession, ClassSession.id == ClassAttendance.session_id)
                .join(Mapping, Mapping.id == ClassSession.mapping_id).join(Subject, Subject.id == Mapping.subject_id)
                .join(AcademicYear, AcademicYear.id == ClassSession.academic_year_id)
                .where(ClassSession.cancelled.is_(False)))
    if kind == "Assignments":
        a = AssignmentSubmission
        return (rows(a.student_id, a.submitted_at, AssessmentAssignment.title, a.status, a.marks,
                     AssessmentAssignment.max_marks, AcademicYear.label)
                .join(AssessmentAssignment, AssessmentAssignment.id == a.assignment_id)
                .outerjoin(AcademicYear, AcademicYear.id == a.academic_year_id))
    if kind == "Quizzes":
        q = QuizAttempt
        return (rows(q.student_id, q.submitted_at, AssessmentQuiz.title,
                     case((q.passed.is_(True), "passed"), (q.passed.is_(False), "failed"), else_=q.status),
                     q.score, q.max_score).join(AssessmentQuiz, AssessmentQuiz.id == q.quiz_id)
                .where(q.submitted_at.is_not(None)))
    if kind == "Exams":
        return (rows(Result.student_id, Result.created_at, Result.subject_code + " · " + Result.exam_name,
                     Result.result_status, Result.marks_obtained, Result.max_marks, AcademicYear.label)
                .outerjoin(ExamRegistration, ExamRegistration.id == Result.registration_id)
                .outerjoin(AcademicCalendarEntry, AcademicCalendarEntry.id == ExamRegistration.exam_id)
                .outerjoin(AcademicYear, AcademicYear.id == AcademicCalendarEntry.academic_year_id)
                .where(Result.released.is_(True)))
    if kind == "Enrolments":
        e = CourseEnrolment
        return rows(e.user_id, e.enrolled_at, Course.title, e.status).join(Course, Course.id == e.course_id)
    if kind == "Finals":
        f = FinalAttempt
        return (rows(f.user_id, f.created_at, Course.title + " · " + FinalExam.title, f.status, f.percentage, literal(100))
                .join(FinalExam, FinalExam.id == f.exam_id).join(Course, Course.id == FinalExam.course_id)
                .where(f.status.in_(("passed", "failed", "invalidated"))))
    c = CourseCertificate
    return rows(c.user_id, c.issued_at, c.course_title, literal("issued"))


@router.get("/admin/reports/{kind}")
def records(kind: Kind, start: date, end: date, session=Depends(require_role("admin")), db=Depends(get_db)):
    if end < start or (end - start).days > 365:
        raise HTTPException(422, "Choose a range of 1 to 366 days.")
    stmt = report(kind)
    at = stmt.selected_columns.at
    stmt = stmt.where(at >= datetime.combine(start, time.min, campus_time).astimezone(timezone.utc),
                      at <= datetime.combine(end, time.max, campus_time).astimezone(timezone.utc))
    return [dict(date=utc(dt).astimezone(campus_time).date(), name=name, username=username, item=title,
                 status=status, score=score, maximum=maximum, cohort=cohort)
            for dt, name, username, title, status, score, maximum, cohort in db.execute(stmt.order_by(at.desc(), User.username))]
