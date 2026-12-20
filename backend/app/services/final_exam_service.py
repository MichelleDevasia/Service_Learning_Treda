from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select

from app.models.assessment import AssessmentAssignment, AssessmentQuiz, AssignmentSubmission, QuizAttempt
from app.models.course import Course
from app.models.final_exam import CourseCertificate, FinalAttempt, FinalExam
from app.services.certificate_design import personalize
from app.services.academic_service import log_lms_audit
from app.services.module_assessment_service import attempts_for, course_rows, utc
from app.services.progress_service import evaluate_and_sync_course_progress


def course_exams(db, course_id, *, published=False):
    stmt = select(FinalExam).where(FinalExam.course_id == course_id).order_by(FinalExam.title, FinalExam.id)
    if published:
        stmt = stmt.where(FinalExam.published.is_(True))
    return db.scalars(stmt).all()


def get_exam(db, course_id, exam_id, *, published=False):
    exam = db.get(FinalExam, exam_id)
    if not exam or exam.course_id != course_id or (published and not exam.published):
        raise HTTPException(404, "Final assessment not found.")
    return exam


def lock_course(db, course_id):
    course = db.scalar(select(Course).where(Course.id == course_id, Course.deleted_at.is_(None)).with_for_update().execution_options(populate_existing=True))
    if not course:
        raise HTTPException(404, "Course not found.")
    return course


def get_certificate(db, course_id, user_id):
    return db.scalar(select(CourseCertificate).where(
        CourseCertificate.course_id == course_id, CourseCertificate.user_id == user_id,
    ))


def certificate_info(cert):
    return {"id": cert.id, "learnerName": cert.learner_name, "courseTitle": cert.course_title, "issuedAt": utc(cert.issued_at)}


def passed_exams(db, course_id, user_id):
    return set(db.scalars(select(FinalAttempt.exam_id).join(FinalExam).where(
        FinalExam.course_id == course_id, FinalAttempt.user_id == user_id, FinalAttempt.status == "passed",
    )).all())


def pending_coursework(db, course_id, user_id):
    progress = evaluate_and_sync_course_progress(db, course_id=course_id, user_id=user_id, commit=False)
    pending = []
    if not progress.modules:
        return ["The course has no published modules. Contact the course administrator."]
    for module in progress.modules:
        if not module.totalActivities:
            pending.append(f"{module.title}: no published required activities. Contact the course administrator.")
        for lesson in module.lessons:
            if not lesson.isCompleted:
                label = f"{module.title}: complete {lesson.title}"
                pending.append(f"{label} ({lesson.pendingReason})" if lesson.pendingReason else label)
        module_id = UUID(module.moduleId)
        for assignment in course_rows(db, AssessmentAssignment, course_id, module_id):
            if not assignment.is_required:
                continue
            submitted = db.scalar(select(AssignmentSubmission.submitted_at).where(
                AssignmentSubmission.assignment_id == assignment.id,
                AssignmentSubmission.student_id == user_id,
            ))
            if not submitted:
                pending.append(f"{module.title}: submit {assignment.title}")
        for quiz in course_rows(db, AssessmentQuiz, course_id, module_id):
            if not quiz.is_required:
                continue
            if not any(a.status == "submitted" and a.passed for a in attempts_for(db, user_id, quiz.id)):
                pending.append(f"{module.title}: pass {quiz.title}")
    return pending


def exam_status(db, course_id, user_id):
    exams = course_exams(db, course_id, published=True)
    passed = passed_exams(db, course_id, user_id)
    coursework = pending_coursework(db, course_id, user_id)
    pending = coursework + [f"Pass final assessment: {exam.title}" for exam in exams if exam.id not in passed]
    if not exams:
        pending.append("A final assessment has not been published for this course.")
    cert = get_certificate(db, course_id, user_id)
    return {
        "finals": [{"id": e.id, "title": e.title, "questionCount": e.question_count, "minutes": e.minutes,
                    "passingPercentage": e.passing_percentage, "passed": e.id in passed} for e in exams],
        "courseworkPending": coursework, "pending": pending,
        "certificate": certificate_info(cert) if cert else None,
    }


def issue_if_eligible(db, course, user):
    existing = get_certificate(db, course.id, user.id)
    if existing:
        return existing
    if exam_status(db, course.id, user.id)["pending"]:
        return None
    cert = CourseCertificate(course_id=course.id, user_id=user.id,
                             learner_name=user.full_name, course_title=course.title)
    db.add(cert)
    db.flush()
    personalize(db, cert)
    log_lms_audit(
        db, actor=user, action="COURSE_CERTIFICATE_ISSUED", entity_type="course_certificate",
        entity_id=cert.id, details="Issued course certificate after eligibility checks.",
        metadata_json={"courseId": str(course.id)},
    )
    return cert
