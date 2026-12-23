from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.academic import (
    StudentEnrolmentDetailResponse,
    StudentSubjectDetailResponse,
    StudentSubjectSummaryResponse,
)
from app.services.academic_service import (
    get_student_enrolment_detail,
    get_student_material_download,
    get_student_subject_detail,
    list_student_subjects,
)

router = APIRouter(prefix="/student/academic", tags=["Student Academic Portal"])


@router.get("/enrolment", response_model=StudentEnrolmentDetailResponse)
def student_get_enrolment(
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_student_enrolment_detail(db, student_user_id=current_user.id)


@router.get("/subjects", response_model=list[StudentSubjectSummaryResponse])
def student_list_subjects(
    semester_id: Optional[uuid.UUID] = Query(default=None),
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return list_student_subjects(db, student_user_id=current_user.id, semester_id=semester_id)


@router.get("/subjects/{subject_id}", response_model=StudentSubjectDetailResponse)
def student_get_subject_detail(
    subject_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_student_subject_detail(
        db, student_user_id=current_user.id, subject_id=subject_id
    )


@router.get("/materials/{material_id}/download")
def student_download_material(
    material_id: uuid.UUID,
    inline: bool = Query(default=False),
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    mat, file_path = get_student_material_download(
        db, student_user_id=current_user.id, material_id=material_id
    )
    return FileResponse(
        path=file_path,
        media_type=mat.mime_type or "application/octet-stream",
        filename=mat.original_filename or "document",
        content_disposition_type="inline" if inline or mat.material_type == "video" else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )
