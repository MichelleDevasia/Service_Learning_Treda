from typing import Optional, Tuple
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_role, require_role_csrf
from app.db.session import get_db
from app.models.assessment import AssessmentAssignment, AssignmentSubmission, QuestionBank, QuestionBankQuestion
from app.models.user import User, UserSession
from app.schemas.assessment import (
    AssignmentSubmissionResponse,
    StudentAssignmentResponse,
    StudentGeneratedQuizResponse,
    StudentQuizResponse,
    StudentQuizResultResponse,
    StudentQuizSubmitRequest,
)
from app.schemas.feedback_and_remarks import FinalExamResultResponse
from app.services.feedback_and_remarks_service import list_student_final_results
from app.services.assessment_service import (
    _get_student_active_enrolment,
    _parse_uuid,
    _verify_subject_in_student_enrolment,
    generate_student_quiz, limited_quiz_bank, practice_policy,
    list_student_quiz_attempts,
    list_student_subject_assignments,
    list_student_subject_quizzes,
    submit_student_assignment,
    submit_student_quiz_attempt,
)
from app.services.storage_service import get_storage_provider

router = APIRouter(prefix="/student/assessments", tags=["Student Assessments"])


@router.get("/subjects/{subject_id}/assignments", response_model=list[StudentAssignmentResponse])
def student_list_subject_assignments(
    subject_id: str,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return list_student_subject_assignments(db, student, subject_id)


@router.post("/assignments/{assignment_id}/submit", response_model=AssignmentSubmissionResponse)
async def student_submit_assignment(
    assignment_id: str,
    submissionType: str = Form(...),
    textContent: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return await submit_student_assignment(
        db=db,
        student=student,
        assignment_id=assignment_id,
        submission_type=submissionType,
        text_content=textContent,
        file=file,
    )


@router.get("/assignments/{assignment_id}/attachment")
def student_download_assignment_attachment(
    assignment_id: str,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    enrolment = _get_student_active_enrolment(db, student.id)
    aid = _parse_uuid(assignment_id, "assignment")
    row = db.get(AssessmentAssignment, aid)
    if not row or row.scope != "academic" or row.status in ("draft", "archived") or not row.attachment_storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")
    if row.programme_id and row.programme_id != enrolment.programme_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    if row.subject_id:
        _verify_subject_in_student_enrolment(db, enrolment, row.subject_id)
    path = get_storage_provider().resolve_local_path(storage_key=row.attachment_storage_key)
    return FileResponse(
        path=path,
        filename=row.attachment_name or "assignment-attachment",
        media_type=row.attachment_mime_type or "application/octet-stream",
    )


@router.get("/submissions/{submission_id}/download")
def student_download_submission(
    submission_id: UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    submission = db.scalar(select(AssignmentSubmission).join(AssessmentAssignment).where(
        AssignmentSubmission.id == submission_id,
        AssignmentSubmission.student_id == student.id,
        AssessmentAssignment.scope == "academic",
    ))
    if submission is None or not submission.storage_key:
        raise HTTPException(404, "Submission file not found.")
    try:
        path = get_storage_provider().resolve_local_path(storage_key=submission.storage_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(404, "Submission file not found in storage.") from exc
    return FileResponse(path, filename=submission.file_name or "submission-file",
                        media_type=submission.mime_type or "application/octet-stream",
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})


@router.get("/subjects/{subject_id}/quizzes", response_model=list[StudentQuizResponse])
def student_list_subject_quizzes(
    subject_id: str,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return list_student_subject_quizzes(db, student, subject_id)


@router.get("/subjects/{subject_id}/question-banks")
def student_list_subject_question_banks(
    subject_id: str,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    """Return only approved & published bank metadata (no answer keys or source files)."""
    _, student = session_and_user
    enrolment = _get_student_active_enrolment(db, student.id)
    sid = _parse_uuid(subject_id, "subject")
    assert sid is not None
    _verify_subject_in_student_enrolment(db, enrolment, sid)
    banks = db.scalars(
        select(QuestionBank).where(
            QuestionBank.course_id.is_(None),
            QuestionBank.subject_id == sid,
            QuestionBank.is_approved.is_(True),
            QuestionBank.is_published.is_(True),
        )
    ).all()
    results = []
    for b in banks:
        if limited_quiz_bank(db, b.id):
            continue
        if b.programme_id and b.programme_id != enrolment.programme_id:
            continue
        if b.semester_id and b.semester_id != enrolment.current_semester_id:
            continue
        eligible_count = (
            db.scalar(
                select(func.count(QuestionBankQuestion.id)).where(
                    QuestionBankQuestion.bank_id == b.id,
                    QuestionBankQuestion.question_type == "mcq",
                    QuestionBankQuestion.validation_status == "valid",
                    QuestionBankQuestion.is_approved.is_(True),
                )
            )
            or 0
        )
        results.append(
            {
                "id": str(b.id),
                "title": b.title,
                "category": b.category,
                "eligibleQuestionCount": int(eligible_count),
                "retry": practice_policy(db, student, b.id),
            }
        )
    return results


@router.post("/quizzes/{quiz_id}/generate", response_model=StudentGeneratedQuizResponse)
def student_generate_quiz(
    quiz_id: str,
    questionCount: Optional[int] = Query(default=None, ge=1, le=100),
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return generate_student_quiz(
        db, student=student, quiz_id=quiz_id, question_count=questionCount
    )


@router.post("/question-banks/{bank_id}/generate", response_model=StudentGeneratedQuizResponse)
def student_generate_quiz_from_bank(
    bank_id: str,
    questionCount: int = Query(default=10, ge=1, le=100),
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return generate_student_quiz(
        db, student=student, question_bank_id=bank_id, question_count=questionCount
    )


@router.post("/attempts/{attempt_id}/submit", response_model=StudentQuizResultResponse)
def student_submit_quiz_attempt(
    attempt_id: str,
    payload: StudentQuizSubmitRequest,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return submit_student_quiz_attempt(
        db, student=student, attempt_id=attempt_id, answers=payload.answers
    )


@router.get("/attempts", response_model=list[StudentQuizResultResponse])
def student_list_my_attempts(
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return list_student_quiz_attempts(db, student)


@router.get("/final-results", response_model=list[FinalExamResultResponse])
def student_list_final_exam_results(
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, student = session_and_user
    return list_student_final_results(db, student)
