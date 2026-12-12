from typing import Optional, Tuple

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.auth import MessageResponse
from app.schemas.feedback_and_remarks import (
    AdminFeedbackAnalyticsResponse,
    FeedbackFormCreate,
    FeedbackFormResponse,
    FeedbackFormUpdate,
    FeedbackQuestionCreate,
    FeedbackQuestionReorderRequest,
    FeedbackQuestionResponse,
)
from app.services.feedback_and_remarks_service import (
    add_feedback_question,
    close_admin_feedback_form,
    create_admin_feedback_form,
    delete_feedback_question,
    get_admin_feedback_analytics,
    list_admin_feedback_forms,
    publish_admin_feedback_form,
    reorder_feedback_questions,
    update_admin_feedback_form,
    update_feedback_question,
)

router = APIRouter(prefix="/admin/feedback", tags=["Admin Course Feedback"])


@router.get("/forms", response_model=list[FeedbackFormResponse])
def admin_list_feedback_forms(
    courseId: Optional[str] = Query(default=None),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_feedback_forms(db, course_id=courseId)


@router.post("/forms", response_model=FeedbackFormResponse, status_code=status.HTTP_201_CREATED)
def admin_create_feedback_form(
    payload: FeedbackFormCreate,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, admin_user = session_and_user
    return create_admin_feedback_form(db, payload, admin_user)


@router.patch("/forms/{form_id}", response_model=FeedbackFormResponse)
def admin_update_feedback_form(
    form_id: str,
    payload: FeedbackFormUpdate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_admin_feedback_form(db, form_id, payload)


@router.post("/forms/{form_id}/publish", response_model=FeedbackFormResponse)
def admin_publish_feedback_form(
    form_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return publish_admin_feedback_form(db, form_id)


@router.post("/forms/{form_id}/close", response_model=FeedbackFormResponse)
def admin_close_feedback_form(
    form_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return close_admin_feedback_form(db, form_id)


@router.post("/forms/{form_id}/questions", response_model=FeedbackQuestionResponse, status_code=status.HTTP_201_CREATED)
def admin_add_feedback_question(
    form_id: str,
    payload: FeedbackQuestionCreate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return add_feedback_question(db, form_id, payload)


@router.patch("/questions/{question_id}", response_model=FeedbackQuestionResponse)
def admin_update_feedback_question(
    question_id: str,
    payload: FeedbackQuestionCreate,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return update_feedback_question(db, question_id, payload)


@router.delete("/questions/{question_id}", response_model=MessageResponse)
def admin_delete_feedback_question(
    question_id: str,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    delete_feedback_question(db, question_id)
    return MessageResponse(message="Feedback question deleted.")


@router.post("/forms/{form_id}/reorder", response_model=FeedbackFormResponse)
def admin_reorder_feedback_questions(
    form_id: str,
    payload: FeedbackQuestionReorderRequest,
    _: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    return reorder_feedback_questions(db, form_id, payload.questionIds)


@router.get("/forms/{form_id}/analytics", response_model=AdminFeedbackAnalyticsResponse)
def admin_feedback_analytics(
    form_id: str,
    rating: Optional[int] = Query(default=None, ge=1, le=5),
    questionId: Optional[str] = Query(default=None),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return get_admin_feedback_analytics(
        db, form_id, rating_filter=rating, question_id_filter=questionId
    )
