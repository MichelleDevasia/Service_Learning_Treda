from typing import Tuple

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_role, require_role_csrf
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.feedback_and_remarks import (
    FeedbackSubmissionCreate,
    StudentFeedbackFormResponse,
    StudentFeedbackSubmissionSummary,
)
from app.services.feedback_and_remarks_service import (
    list_student_course_feedback_forms,
    submit_student_course_feedback,
)

router = APIRouter(tags=["Learner Course Feedback"])


@router.get("/courses/{course_id}/feedback-forms", response_model=list[StudentFeedbackFormResponse])
def learner_list_course_feedback_forms(
    course_id: str,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, user = session_and_user
    return list_student_course_feedback_forms(db, course_id, user)


@router.post("/feedback-forms/{form_id}/submit", response_model=StudentFeedbackSubmissionSummary)
def learner_submit_course_feedback(
    form_id: str,
    payload: FeedbackSubmissionCreate,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, user = session_and_user
    return submit_student_course_feedback(db, form_id, user, payload)
