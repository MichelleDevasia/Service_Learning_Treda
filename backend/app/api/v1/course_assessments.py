from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import require_role, require_role_csrf
from app.db.session import get_db
from app.models.assessment import AssessmentAssignment
from app.schemas.assessment import (
    AssignmentSubmissionResponse, StudentGeneratedQuizResponse, StudentQuizResultResponse,
    StudentQuizSubmitRequest,
)
from app.services.assessment_service import (
    generate_student_quiz, submit_student_assignment, submit_student_quiz_attempt,
)
from app.services.module_assessment_service import module_activities, require_activity
from app.services.storage_service import get_storage_provider

router = APIRouter(prefix="/courses/{course_id}", tags=["Module assessments"])
reader = require_role("student", "user")
writer = require_role_csrf("student", "user")


@router.get("/modules/{module_id}/assessments")
def list_activities(course_id: UUID, module_id: UUID, session=Depends(reader), db: Session = Depends(get_db)):
    return module_activities(db, session[1], course_id, module_id)


@router.get("/assignments/{assignment_id}/attachment")
def attachment(course_id: UUID, assignment_id: UUID, session=Depends(reader), db: Session = Depends(get_db)):
    row = db.get(AssessmentAssignment, assignment_id)
    require_activity(db, session[1], course_id, row, writing=False)
    if not row.attachment_storage_key:
        raise HTTPException(404, "No attachment found.")
    return FileResponse(
        get_storage_provider().resolve_local_path(storage_key=row.attachment_storage_key),
        filename=row.attachment_name, media_type="application/octet-stream",
    )


@router.post("/assignments/{assignment_id}/submit", response_model=AssignmentSubmissionResponse)
async def submit_assignment(
    course_id: UUID, assignment_id: UUID, submissionType: str = Form(...),
    textContent: str | None = Form(None), file: UploadFile | None = File(None),
    session=Depends(writer), db: Session = Depends(get_db),
):
    return await submit_student_assignment(
        db, session[1], str(assignment_id), submissionType, textContent, file, course_id=course_id,
    )


@router.post("/quizzes/{quiz_id}/generate", response_model=StudentGeneratedQuizResponse)
def start_attempt(course_id: UUID, quiz_id: UUID, session=Depends(writer), db: Session = Depends(get_db)):
    return generate_student_quiz(db, student=session[1], course_id=course_id, quiz_id=str(quiz_id))


@router.post("/attempts/{attempt_id}/submit", response_model=StudentQuizResultResponse)
def grade_attempt(
    course_id: UUID, attempt_id: UUID, payload: StudentQuizSubmitRequest,
    session=Depends(writer), db: Session = Depends(get_db),
):
    return submit_student_quiz_attempt(
        db, student=session[1], course_id=course_id, attempt_id=str(attempt_id), answers=payload.answers,
    )
