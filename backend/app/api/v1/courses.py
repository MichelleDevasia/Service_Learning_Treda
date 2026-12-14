from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_role, require_role_csrf
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.course import (
    CourseCategoryResponse,
    CourseEnrolmentResponse,
    CourseResponse,
    DocumentViewResponse,
    LearnerCourseDetailResponse,
    LearnerLessonSummaryResponse,
    VideoPlaybackResponse,
)
from app.schemas.progress import (
    DocumentProgressResponse,
    DocumentProgressUpdateRequest,
    DocumentReadingSessionStartResponse,
    LearnerCourseProgressResponse,
    VideoPlaybackSessionStartResponse,
    VideoProgressResponse,
    VideoProgressUpdateRequest,
)
from app.schemas.document_assessment import (
    LearnerDocumentAssessmentAttemptResponse,
    LearnerDocumentAssessmentResponse,
    LearnerDocumentAssessmentSubmitRequest,
)
from app.services.document_assessment_service import (
    get_learner_document_assessment,
    submit_learner_document_assessment,
)
from app.services.course_service import (
    cancel_learner_enrolment,
    enrol_learner_in_course,
    get_learner_course_detail,
    get_learner_document_view,
    get_learner_lesson_detail,
    get_learner_lesson_material_download,
    get_learner_video_playback,
    get_learner_video_stream_path,
    list_categories,
    list_learner_courses,
    list_learner_enrolments,
)
from app.services.progress_service import (
    complete_document_material,
    complete_text_or_external_lesson,
    end_document_reading_session,
    end_video_playback_session,
    get_document_reading_progress,
    get_learner_course_progress,
    get_video_playback_progress,
    start_document_reading_session,
    start_video_playback_session,
    update_document_reading_progress,
    update_video_playback_progress,
)

router = APIRouter(prefix="/courses", tags=["Course Discovery & Learning"])


@router.get("/categories", response_model=list[CourseCategoryResponse])
def learner_list_categories(
    _: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    return list_categories(db, active_only=True)


@router.get("", response_model=list[CourseResponse])
def learner_discover_courses(
    category: Optional[str] = Query(default=None),
    level: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return list_learner_courses(
        db,
        current_user=current_user,
        category_slug=category,
        difficulty_level=level,
        language=language,
        search=search,
    )


@router.get("/enrolments/me", response_model=list[CourseEnrolmentResponse])
def learner_list_my_enrolments(
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return list_learner_enrolments(db, current_user=current_user)


@router.post("/enrolments/{enrolment_id}/cancel", response_model=CourseEnrolmentResponse)
def learner_cancel_my_enrolment(
    enrolment_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return cancel_learner_enrolment(
        db,
        enrolment_id=enrolment_id,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.get("/{course_id}", response_model=LearnerCourseDetailResponse)
def learner_get_course_detail(
    course_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_course_detail(db, course_id=course_id, current_user=current_user)


@router.post(
    "/{course_id}/enrol",
    response_model=CourseEnrolmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def learner_enrol_in_course(
    course_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return enrol_learner_in_course(
        db, course_id=course_id, current_user=current_user, ip_address=get_client_ip(request)
    )


@router.get("/{course_id}/lessons/{lesson_id}", response_model=LearnerLessonSummaryResponse)
def learner_get_lesson_detail(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_lesson_detail(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )


@router.get("/{course_id}/lessons/{lesson_id}/materials/{material_id}/download")
def learner_download_lesson_material(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    inline: bool = Query(default=False),
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    mat, file_path = get_learner_lesson_material_download(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )
    return FileResponse(
        path=file_path,
        media_type=mat.mime_type or "application/octet-stream",
        filename=mat.original_filename or "document",
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/view",
    response_model=DocumentViewResponse,
)
def learner_view_lesson_material(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_document_view(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )


@router.get(
    "/{course_id}/lessons/{lesson_id}/video/playback",
    response_model=VideoPlaybackResponse,
)
def learner_get_video_playback(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_video_playback(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        current_user=current_user,
    )


@router.get("/{course_id}/lessons/{lesson_id}/video/stream")
def learner_stream_local_video(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    lesson, file_path = get_learner_video_stream_path(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        current_user=current_user,
    )
    file_size = file_path.stat().st_size
    media_type = lesson.video_mime_type or "video/mp4"
    range_header = request.headers.get("range")

    if range_header and range_header.startswith("bytes="):
        try:
            range_spec = range_header.replace("bytes=", "", 1).split(",")[0].strip()
            start_str, end_str = range_spec.split("-", 1)
            start = int(start_str) if start_str else 0
            end = int(end_str) if end_str else file_size - 1
            if start < 0 or end >= file_size or start > end:
                raise ValueError("Invalid byte range")
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_416_RANGE_NOT_SATISFIABLE,
                detail="Invalid Range header.",
            )
        chunk_len = end - start + 1

        def _iter_range():
            with file_path.open("rb") as f:
                f.seek(start)
                remaining = chunk_len
                while remaining > 0:
                    data = f.read(min(65536, remaining))
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        return StreamingResponse(
            _iter_range(),
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type=media_type,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(chunk_len),
                "X-Content-Type-Options": "nosniff",
            },
        )

    return FileResponse(
        path=file_path,
        media_type=media_type,
        headers={
            "Accept-Ranges": "bytes",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ==================== STAGE 3B: PROGRESS TRACKING ====================


@router.get(
    "/{course_id}/lessons/{lesson_id}/video/progress",
    response_model=VideoProgressResponse,
)
def learner_get_video_progress(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_video_playback_progress(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/video/session/start",
    response_model=VideoPlaybackSessionStartResponse,
)
def learner_start_video_session(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return start_video_playback_session(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/video/session/{session_id}/progress",
    response_model=VideoProgressResponse,
)
def learner_update_video_progress(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_id: uuid.UUID,
    payload: VideoProgressUpdateRequest,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return update_video_playback_progress(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        session_id=session_id,
        payload=payload,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/video/session/{session_id}/end",
    response_model=VideoProgressResponse,
)
def learner_end_video_session(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return end_video_playback_session(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        session_id=session_id,
        current_user=current_user,
    )


@router.get(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/progress",
    response_model=DocumentProgressResponse,
)
def learner_get_doc_progress(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_document_reading_progress(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/start",
    response_model=DocumentReadingSessionStartResponse,
)
def learner_start_doc_session(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return start_document_reading_session(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/{session_id}/progress",
    response_model=DocumentProgressResponse,
)
def learner_update_doc_progress(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_id: uuid.UUID,
    payload: DocumentProgressUpdateRequest,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return update_document_reading_progress(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        session_id=session_id,
        payload=payload,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/{session_id}/end",
    response_model=DocumentProgressResponse,
)
def learner_end_doc_session(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return end_document_reading_session(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        session_id=session_id,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/complete",
    response_model=DocumentProgressResponse,
)
def learner_complete_doc_material(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return complete_document_material(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )


@router.get(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/assessment",
    response_model=LearnerDocumentAssessmentResponse,
)
def learner_get_doc_assessment(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_document_assessment(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )


@router.post(
    "/{course_id}/lessons/{lesson_id}/materials/{material_id}/assessment/submit",
    response_model=LearnerDocumentAssessmentAttemptResponse,
)
def learner_submit_doc_assessment(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    payload: LearnerDocumentAssessmentSubmitRequest,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return submit_learner_document_assessment(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        payload=payload,
        current_user=current_user,
    )


# ==================== STAGE 3D: COURSE & MODULE PROGRESS ====================


@router.get(
    "/{course_id}/progress",
    response_model=LearnerCourseProgressResponse,
)
def learner_get_course_progress(
    course_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return get_learner_course_progress(db, course_id=course_id, current_user=current_user)


@router.post(
    "/{course_id}/lessons/{lesson_id}/complete",
    response_model=LearnerCourseProgressResponse,
)
def learner_complete_text_or_external_lesson(
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_and_user: Tuple[UserSession, User] = Depends(require_role_csrf("student", "user")),
    db: Session = Depends(get_db),
):
    _, current_user = session_and_user
    return complete_text_or_external_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
