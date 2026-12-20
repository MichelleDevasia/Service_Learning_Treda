from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import require_role, require_role_csrf
from app.core.security import utc_now
from app.models.progress import AcademicVideoProgress
from app.schemas.progress import VideoProgressUpdateRequest
from app.services.academic_service import student_video
from app.services.video_policy_service import mandatory_watch, validate_interval, reached_end
from app.services.video_provider_service import probe_local_video_duration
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
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


def _snapshot(row):
    return {
        "lastPositionSeconds": row.last_position_seconds if row else 0,
        "maxWatchedSeconds": row.max_watched_seconds if row else 0,
        "isCompleted": bool(row and row.completed_at),
        "completedAt": row.completed_at if row else None,
    }


def _video_row(db, user_id, material_id, lock=False):
    mat = student_video(db, user_id, material_id)
    row = db.get(AcademicVideoProgress, (user_id, material_id, mat.content_version), with_for_update=lock)
    return mat, row


@router.get("/materials/{material_id}/video/progress")
def video_progress(material_id: uuid.UUID, auth=Depends(require_role("student")), db: Session = Depends(get_db)):
    _, row = _video_row(db, auth[1].id, material_id)
    return _snapshot(row)


@router.post("/materials/{material_id}/video/session/start")
def start_video(material_id: uuid.UUID, auth=Depends(require_role_csrf("student")), db: Session = Depends(get_db)):
    user = auth[1]
    mat, row = _video_row(db, user.id, material_id, True)
    if not row:
        row = AcademicVideoProgress(user_id=user.id, material_id=mat.id, content_version=mat.content_version)
        db.add(row)
        db.flush()
    if mat.storage_key and not mat.duration_seconds:
        mat.duration_seconds = probe_local_video_duration(mat.storage_key)
    row.active_session_id = uuid.uuid4()
    row.last_sequence = 0
    row.time_credit = 0
    row.playback_rate = 1
    row.last_heartbeat_at = utc_now()
    if mandatory_watch(db) and not row.completed_at:
        row.last_position_seconds = min(row.last_position_seconds, row.max_watched_seconds)
    db.commit()
    return {"sessionId": row.active_session_id, "progress": _snapshot(row),
            "playbackUrl": mat.file_url, "durationSeconds": mat.duration_seconds,
            "videoVersion": mat.content_version}


@router.post("/materials/{material_id}/video/session/{session_id}/progress")
def save_video(material_id: uuid.UUID, session_id: uuid.UUID, payload: VideoProgressUpdateRequest,
               auth=Depends(require_role_csrf("student")), db: Session = Depends(get_db)):
    mat, row = _video_row(db, auth[1].id, material_id, True)
    if not row or session_id != row.active_session_id:
        raise HTTPException(409, "Video session expired. Reopen this video.")
    if payload.sequence <= row.last_sequence:
        return _snapshot(row)
    now = utc_now()
    row.max_watched_seconds, rejected, _ = validate_interval(
        row, payload, now, row.max_watched_seconds, not row.completed_at and mandatory_watch(db)
    )
    if not rejected and not row.completed_at and reached_end(payload, row.max_watched_seconds, mat.duration_seconds):
        row.completed_at = now
    db.commit()
    return {**_snapshot(row), "seekRejected": rejected}


@router.post("/materials/{material_id}/video/session/{session_id}/end")
def end_video(material_id: uuid.UUID, session_id: uuid.UUID,
              auth=Depends(require_role_csrf("student")), db: Session = Depends(get_db)):
    _, row = _video_row(db, auth[1].id, material_id, True)
    if row and row.active_session_id == session_id:
        row.active_session_id = None
        db.commit()
    return _snapshot(row)
