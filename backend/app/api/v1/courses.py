from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_role
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.course import (
    CourseCategoryResponse,
    CourseEnrolmentResponse,
    CourseResponse,
    LearnerCourseDetailResponse,
    LearnerLessonSummaryResponse,
)
from app.services.course_service import (
    cancel_learner_enrolment,
    enrol_learner_in_course,
    get_learner_course_detail,
    get_learner_lesson_detail,
    get_learner_lesson_material_download,
    list_categories,
    list_learner_courses,
    list_learner_enrolments,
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
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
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
    session_and_user: Tuple[UserSession, User] = Depends(require_role("student", "user")),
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
