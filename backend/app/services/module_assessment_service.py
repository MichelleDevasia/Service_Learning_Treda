"""Course-specific rules shared by assessment management, delivery and progress."""
from datetime import timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select

from app.core.security import utc_now
from app.models.academic import ProgrammeSemesterSubject, Semester
from app.models.assessment import (
    AssessmentAssignment, AssessmentQuiz, AssignmentSubmission, QuestionBank, QuizAttempt,
)
from app.models.course import Course, CourseEnrolment, CourseModule
from app.schemas.assessment import StudentGeneratedQuizResponse
from app.services.course_access import require_course_access
from app.services.course_service import _get_published_eligible_course


def utc(dt):
    return dt.replace(tzinfo=timezone.utc) if dt and dt.tzinfo is None else dt


def valid_mcq(q, strict):
    options = q.options or []
    return (
        q.question_type == "mcq" and q.validation_status == "valid" and q.is_approved
        and q.correct_option_index is not None and 0 <= q.correct_option_index < len(options)
        and len(options) >= (3 if strict else 2)
        and all(isinstance(v, str) and v.strip() for v in options)
        and len({v.strip().casefold() for v in options}) == len(options)
    )


def has_work(db, row):
    if not row.id:
        return False
    column = (QuizAttempt.quiz_id if isinstance(row, AssessmentQuiz)
              else AssignmentSubmission.assignment_id)
    return db.scalar(select(column).where(column == row.id).limit(1)) is not None


def validate_academic_target(db, programme_id, semester_id, subject_id):
    if semester_id:
        semester = db.get(Semester, semester_id)
        if not semester or (programme_id and semester.programme_id != programme_id):
            raise HTTPException(400, "Choose a semester belonging to the selected programme.")
    if subject_id and (semester_id or programme_id):
        mapping = select(ProgrammeSemesterSubject.id).join(
            Semester, ProgrammeSemesterSubject.semester_id == Semester.id
        ).where(ProgrammeSemesterSubject.subject_id == subject_id)
        if semester_id:
            mapping = mapping.where(Semester.id == semester_id)
        if programme_id:
            mapping = mapping.where(Semester.programme_id == programme_id)
        if not db.scalar(mapping.limit(1)):
            raise HTTPException(400, "Choose a subject assigned to the selected programme and semester.")


def validate_target(db, row):
    quiz = isinstance(row, AssessmentQuiz)
    bank = db.get(QuestionBank, row.question_bank_id) if quiz else None
    if quiz and not bank:
        raise HTTPException(400, "Choose an existing question bank.")
    if row.scope != "course":
        if row.module_id or row.course_id or (bank and bank.course_id):
            raise HTTPException(400, "Academic assessments cannot reference a course.")
        if row.is_required or (quiz and row.three_question_mode):
            raise HTTPException(400, "Module settings require a course.")
        if row.status not in ("archived", "closed"):
            validate_academic_target(db, row.programme_id, row.semester_id, row.subject_id)
            if quiz and row.status in ("published", "scheduled"):
                if not row.subject_id:
                    raise HTTPException(400, "Select a subject before publishing an academic quiz.")
                if any(getattr(bank, field) and getattr(bank, field) != getattr(row, field)
                       for field in ("programme_id", "semester_id", "subject_id")):
                    raise HTTPException(400, "Select a general bank or one matching this programme, semester and subject.")
                if not bank.is_approved or not bank.is_published:
                    raise HTTPException(400, "Review and approve the question bank before publishing this quiz.")
                if sum(valid_mcq(q, False) for q in bank.questions) < row.questions_to_present:
                    raise HTTPException(400, "Not enough approved multiple-choice questions with valid answers.")
        return
    if row.programme_id or row.semester_id or row.subject_id:
        raise HTTPException(400, "A course activity cannot also target an academic subject.")
    mod = db.get(CourseModule, row.module_id) if row.module_id else None
    if not mod or mod.course_id != row.course_id or db.get(Course, mod.course_id).deleted_at:
        raise HTTPException(400, "Choose a module belonging to this course.")
    closing = row.closing_at if quiz else row.deadline_at
    if closing and row.publication_at and utc(closing) <= utc(row.publication_at):
        raise HTTPException(400, "The closing date must follow publication.")
    if not quiz:
        if not row.allowed_submission_types:
            raise HTTPException(400, "Choose at least one submission format.")
        return
    if bank.programme_id or bank.semester_id or bank.subject_id or bank.course_id not in (None, row.course_id):
        raise HTTPException(400, "Choose a general bank or a bank belonging to this course.")
    if row.three_question_mode and row.questions_to_present != 3:
        raise HTTPException(400, "Three-question mode requires exactly three questions.")
    if row.status not in ("draft", "archived", "closed"):
        if not bank.is_approved or not bank.is_published:
            raise HTTPException(400, "Approve and publish this question bank first.")
        if sum(valid_mcq(q, row.three_question_mode) for q in bank.questions) < row.questions_to_present:
            raise HTTPException(400, "Insufficient approved MCQs. Three-question mode needs three distinct options per question and one correct answer.")


def require_enrolment(db, user, course_id, *, lock=False, allow_expired=False):
    course = _get_published_eligible_course(db, course_id=course_id, current_user=user)
    stmt = select(CourseEnrolment).where(
        CourseEnrolment.course_id == course_id, CourseEnrolment.user_id == user.id,
        CourseEnrolment.status.in_(("active", "completed")),
    ).order_by(CourseEnrolment.enrolled_at.desc())
    if not db.scalar(stmt.with_for_update() if lock else stmt):
        raise HTTPException(403, "Enrol in this course first.")
    if not allow_expired:
        require_course_access(db, course, user.id)
    return course


def require_activity(db, user, course_id, row, *, writing=True):
    require_enrolment(db, user, course_id, lock=writing)
    mod = db.get(CourseModule, row.module_id) if row and row.module_id else None
    if (not mod or not mod.is_published or mod.course_id != course_id or row.scope != "course"
            or row.course_id != course_id or row.status in ("draft", "archived")):
        raise HTTPException(404, "Course activity not found.")
    if availability(row) != "available":
        raise HTTPException(400, "This activity is not open.")


def availability(row):
    from app.services.assessment_service import compute_assessment_availability

    return compute_assessment_availability(
        status_value=row.status, publication_at=row.publication_at,
        closing_at=row.closing_at if isinstance(row, AssessmentQuiz) else row.deadline_at,
    )


def course_rows(db, model, course_id, module_id):
    return db.scalars(select(model).where(
        model.scope == "course", model.course_id == course_id, model.module_id == module_id,
        model.status.in_(("published", "scheduled", "closed")),
    ).order_by(model.created_at, model.id)).all()


def attempts_for(db, user_id, quiz_id):
    return db.scalars(select(QuizAttempt).where(
        QuizAttempt.quiz_id == quiz_id, QuizAttempt.student_id == user_id,
    ).order_by(QuizAttempt.attempt_number.desc())).all()


def retry_policy(user, history, configured=None, closing=None, *, resumable=True):
    """A started attempt counts once, including a timeout. An open attempt may resume."""
    limit = configured
    deadline = utc(closing)
    if user.role == "student":
        limit = min(configured or 3, 3)
        if history:
            end = min(utc(a.created_at) for a in history) + timedelta(days=7)
            deadline = min(deadline, end) if deadline else end
    now = utc_now()
    current = history[0] if history and resumable else None
    resume = bool(current and current.status == "in_progress"
                  and (not current.expires_at or utc(current.expires_at) > now))
    reason = None
    if deadline and now >= deadline:
        reason = "The assessment window has expired."
    elif limit and len(history) >= limit and not resume:
        reason = "No attempts remaining."
    return dict(limit=limit, used=len(history), deadline=deadline, reason=reason,
                resume=resume and not reason)


def resume_attempt(quiz, attempt):
    return StudentGeneratedQuizResponse(
        attemptId=str(attempt.id), attemptNumber=attempt.attempt_number,
        quizId=str(quiz.id), questionBankId=str(attempt.question_bank_id), title=quiz.title,
        totalQuestions=attempt.total_questions, maxScore=attempt.max_score,
        passingPercentage=attempt.passing_percentage, timeLimitMinutes=attempt.time_limit_minutes,
        expiresAt=utc(attempt.expires_at).astimezone(timezone.utc) if attempt.expires_at else None,
        createdAt=utc(attempt.created_at).astimezone(timezone.utc),
        questions=[item["public"] for item in attempt.presented_questions],
    )


def module_activities(db, user, course_id, module_id):
    require_enrolment(db, user, course_id)
    mod = db.get(CourseModule, module_id)
    if not mod or not mod.is_published or mod.course_id != course_id:
        raise HTTPException(404, "Module not found.")
    assignments, quizzes = [], []
    for row in course_rows(db, AssessmentAssignment, course_id, module_id):
        sub = db.scalar(select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == row.id, AssignmentSubmission.student_id == user.id,
        ))
        assignments.append(dict(
            id=row.id, title=row.title, instructions=row.instructions, description=row.description,
            content=row.rich_text_content if availability(row) != "upcoming" else None,
            attachment=row.attachment_name if row.attachment_storage_key else None,
            isRequired=row.is_required, availability=availability(row), maxMarks=row.max_marks,
            publicationAt=utc(row.publication_at), deadlineAt=utc(row.deadline_at),
            formats=row.allowed_submission_types,
            submission=dict(status=sub.status, submittedAt=utc(sub.submitted_at),
                            fileName=sub.file_name, text=sub.text_content,
                            marks=sub.marks if sub.status == "evaluated" else None,
                            feedback=sub.feedback if sub.status == "evaluated" else None) if sub else None,
        ))
    for row in course_rows(db, AssessmentQuiz, course_id, module_id):
        history = attempts_for(db, user.id, row.id)
        retry = retry_policy(user, history, row.max_attempts, row.closing_at)
        quizzes.append(dict(
            id=row.id, title=row.title, instructions=row.instructions,
            isRequired=row.is_required, availability=availability(row),
            publicationAt=utc(row.publication_at), deadlineAt=utc(row.closing_at),
            count=row.questions_to_present, maxAttempts=retry["limit"], retry=retry, maxMarks=row.max_marks,
            passingPercentage=row.passing_percentage, minutes=row.time_limit_minutes,
            attempts=[dict(number=a.attempt_number, passed=a.passed, score=a.score,
                           maxScore=a.max_score, percentage=a.percentage, expiresAt=utc(a.expires_at),
                           status="expired" if a.status == "in_progress" and a.expires_at
                           and utc(a.expires_at) <= utc_now() else a.status) for a in history],
        ))
    return {"assignments": assignments, "quizzes": quizzes}


def sync_progress(db, user, course_id):
    from app.services.progress_service import evaluate_and_sync_course_progress

    db.flush()
    evaluate_and_sync_course_progress(db, course_id=course_id, user_id=user.id, commit=False)
