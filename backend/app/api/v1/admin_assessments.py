from typing import Optional, Tuple

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.assessment import AssessmentAssignment, AssignmentSubmission, QuestionBank
from app.models.user import User, UserSession
from app.schemas.auth import MessageResponse
from app.schemas.assessment import (
    AdminQuizAttemptResponse,
    AssignmentCreate,
    AssignmentResponse,
    AssignmentSubmissionResponse,
    AssignmentSubmissionReview,
    AssignmentUpdate,
    QuestionBankCreate,
    QuestionBankQuestionCreate,
    QuestionBankQuestionResponse,
    QuestionBankResponse,
    QuestionBankUpdate,
    QuizCreate,
    QuizResponse,
    QuizUpdate,
)
from app.schemas.feedback_and_remarks import (
    FinalExamResultCreate,
    FinalExamResultResponse,
    TeacherRemarkUpsert,
)
from app.services.feedback_and_remarks_service import (
    create_admin_final_result,
    list_admin_final_results,
    upsert_teacher_remark,
)
from app.services.assessment_service import (
    _parse_uuid,
    add_question_to_bank,
    approve_admin_question_bank,
    create_admin_assignment,
    create_admin_question_bank,
    create_admin_quiz,
    delete_admin_assignment,
    delete_admin_quiz,
    delete_bank_question,
    list_admin_assignments,
    list_admin_question_banks,
    list_admin_quiz_attempts,
    list_admin_quizzes,
    list_admin_submissions,
    review_admin_submission,
    update_admin_assignment,
    update_admin_question_bank,
    update_admin_quiz,
    update_bank_question,
    upload_assignment_attachment,
    upload_question_bank_document,
)
from app.services.storage_service import get_storage_provider

router = APIRouter(prefix="/admin/assessments", tags=["Admin Assessments"])


@router.get("/assignments", response_model=list[AssignmentResponse])
def admin_list_assignments(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_assignments(db)


@router.post("/assignments", response_model=AssignmentResponse, status_code=status.HTTP_201_CREATED)
def admin_create_assignment(
    payload: AssignmentCreate,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return create_admin_assignment(db, payload, admin_user)


@router.patch("/assignments/{assignment_id}", response_model=AssignmentResponse)
def admin_update_assignment(
    assignment_id: str,
    payload: AssignmentUpdate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_admin_assignment(db, assignment_id, payload)


@router.delete("/assignments/{assignment_id}", response_model=MessageResponse)
def admin_delete_assignment(
    assignment_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    delete_admin_assignment(db, assignment_id)
    return MessageResponse(message="Assignment deleted.")


@router.post("/assignments/{assignment_id}/attachment", response_model=AssignmentResponse)
async def admin_upload_assignment_attachment(
    assignment_id: str,
    file: UploadFile = File(...),
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return await upload_assignment_attachment(db, assignment_id, file)


@router.get("/assignments/{assignment_id}/attachment")
def admin_download_assignment_attachment(
    assignment_id: str,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    aid = _parse_uuid(assignment_id, "assignment")
    row = db.get(AssessmentAssignment, aid)
    if not row or not row.attachment_storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")
    path = get_storage_provider().resolve_local_path(storage_key=row.attachment_storage_key)
    return FileResponse(
        path=path,
        filename=row.attachment_name or "assignment-attachment",
        media_type=row.attachment_mime_type or "application/octet-stream",
    )


@router.get("/question-banks", response_model=list[QuestionBankResponse])
def admin_list_question_banks(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_question_banks(db)


@router.post("/question-banks", response_model=QuestionBankResponse, status_code=status.HTTP_201_CREATED)
def admin_create_question_bank(
    payload: QuestionBankCreate,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return create_admin_question_bank(db, payload, admin_user)


@router.post("/question-banks/upload", response_model=QuestionBankResponse, status_code=status.HTTP_201_CREATED)
async def admin_upload_question_bank(
    file: UploadFile = File(...),
    title: str = Form(...),
    description: Optional[str] = Form(default=None),
    programmeId: Optional[str] = Form(default=None),
    semesterId: Optional[str] = Form(default=None),
    subjectId: Optional[str] = Form(default=None),
    courseId: Optional[str] = Form(default=None),
    category: str = Form(default="Core"),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return await upload_question_bank_document(
        db,
        admin_user=admin_user,
        file=file,
        title=title,
        description=description,
        programme_id=programmeId,
        semester_id=semesterId,
        subject_id=subjectId,
        course_id=courseId,
        category=category,
    )


@router.post("/question-banks/{bank_id}/approve", response_model=QuestionBankResponse)
def admin_approve_question_bank(
    bank_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return approve_admin_question_bank(db, bank_id)


@router.get("/question-banks/{bank_id}/source")
def admin_download_question_bank_source(
    bank_id: str,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    bid = _parse_uuid(bank_id, "question bank")
    bank = db.get(QuestionBank, bid)
    if not bank or not bank.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source document not found.")
    path = get_storage_provider().resolve_local_path(storage_key=bank.storage_key)
    return FileResponse(
        path=path,
        filename=bank.source_filename or "question-bank-source",
        media_type=bank.source_mime_type or "application/octet-stream",
    )


@router.patch("/question-banks/{bank_id}", response_model=QuestionBankResponse)
def admin_update_question_bank(
    bank_id: str,
    payload: QuestionBankUpdate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_admin_question_bank(db, bank_id, payload)


@router.post("/question-banks/{bank_id}/questions", response_model=QuestionBankQuestionResponse, status_code=status.HTTP_201_CREATED)
def admin_add_question(
    bank_id: str,
    payload: QuestionBankQuestionCreate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return add_question_to_bank(db, bank_id, payload)


@router.patch("/questions/{question_id}", response_model=QuestionBankQuestionResponse)
def admin_update_question(
    question_id: str,
    payload: QuestionBankQuestionCreate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_bank_question(db, question_id, payload)


@router.delete("/questions/{question_id}", response_model=MessageResponse)
def admin_delete_question(
    question_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    delete_bank_question(db, question_id)
    return MessageResponse(message="Question deleted.")


@router.get("/quizzes", response_model=list[QuizResponse])
def admin_list_quizzes(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_quizzes(db)


@router.post("/quizzes", response_model=QuizResponse, status_code=status.HTTP_201_CREATED)
def admin_create_quiz(
    payload: QuizCreate,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return create_admin_quiz(db, payload, admin_user)


@router.patch("/quizzes/{quiz_id}", response_model=QuizResponse)
def admin_update_quiz(
    quiz_id: str,
    payload: QuizUpdate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_admin_quiz(db, quiz_id, payload)


@router.delete("/quizzes/{quiz_id}", response_model=MessageResponse)
def admin_delete_quiz(
    quiz_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    delete_admin_quiz(db, quiz_id)
    return MessageResponse(message="Quiz deleted.")


@router.get("/submissions", response_model=list[AssignmentSubmissionResponse])
def admin_list_submissions(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_submissions(db)


@router.patch("/submissions/{submission_id}/review", response_model=AssignmentSubmissionResponse)
def admin_review_submission(
    submission_id: str,
    payload: AssignmentSubmissionReview,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return review_admin_submission(db, submission_id, payload, admin_user)


@router.get("/submissions/{submission_id}/download")
def admin_download_submission(
    submission_id: str,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    sid = _parse_uuid(submission_id, "submission")
    sub = db.get(AssignmentSubmission, sid)
    if not sub or not sub.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission file not found.")
    path = get_storage_provider().resolve_local_path(storage_key=sub.storage_key)
    return FileResponse(
        path=path,
        filename=sub.file_name or "submission-file",
        media_type=sub.mime_type or "application/octet-stream",
    )


@router.get("/attempts", response_model=list[AdminQuizAttemptResponse])
def admin_list_quiz_attempts(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_quiz_attempts(db)


@router.get("/final-results", response_model=list[FinalExamResultResponse])
def admin_list_final_exam_results(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_final_results(db)


@router.post("/final-results", response_model=FinalExamResultResponse, status_code=status.HTTP_201_CREATED)
def admin_create_final_exam_result(
    payload: FinalExamResultCreate,
    session: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return create_admin_final_result(db, payload, session[1])


@router.put("/final-results/{result_id}/remark", response_model=FinalExamResultResponse)
def admin_upsert_teacher_remark(
    result_id: str,
    payload: TeacherRemarkUpsert,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return upsert_teacher_remark(db, result_id, payload, admin_user)
