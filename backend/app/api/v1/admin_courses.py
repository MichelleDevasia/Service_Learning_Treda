from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_admin_csrf, require_role
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.auth import MessageResponse
from app.schemas.document_assessment import (
    AdminDocumentAssessmentAttemptResponse,
    AdminDocumentAssessmentOverviewResponse,
    AdminDocumentAssessmentResponse,
    AdminDocumentAssessmentUpsertRequest,
    AdminLearnerDocumentHistoryResponse,
)
from app.schemas.progress import AdminCourseAnalyticsResponse
from app.services.progress_service import get_admin_course_analytics
from app.services.document_assessment_service import (
    admin_get_document_assessment_overview,
    admin_get_learner_document_history,
    admin_list_document_assessment_attempts,
    admin_set_document_assessment_published,
    admin_upsert_document_assessment,
)
from app.schemas.course import (
    CourseCategoryCreate,
    CourseCategoryResponse,
    CourseCategoryUpdate,
    CourseCreate,
    CourseDetailResponse,
    CourseEnrolmentResponse,
    CourseInstructorAssignRequest,
    CourseInstructorResponse,
    CourseLessonCreate,
    CourseLessonResponse,
    CourseLessonUpdate,
    CourseModuleCreate,
    CourseModuleResponse,
    CourseModuleUpdate,
    CourseResponse,
    CourseUpdate,
    LessonMaterialCreate,
    LessonMaterialResponse,
    LessonMaterialUpdate,
    PaginatedCoursesResponse,
    ReorderIdsRequest,
)
from app.services.course_service import (
    assign_course_instructor,
    create_category,
    create_course,
    create_lesson,
    create_lesson_material,
    create_module,
    delete_category,
    delete_lesson,
    delete_lesson_material,
    delete_module,
    get_admin_course_detail,
    get_admin_lesson_material_download,
    list_admin_course_enrolments,
    list_admin_courses,
    list_categories,
    remove_course_instructor,
    reorder_lessons,
    reorder_modules,
    set_course_status,
    soft_delete_course,
    update_category,
    update_course,
    update_lesson,
    update_lesson_material,
    update_module,
    replace_lesson_material,
    upload_lesson_material,
    upload_lesson_video,
    delete_lesson_video,
)
from app.services.storage_service import validate_academic_upload
from app.services.video_provider_service import validate_video_upload

router = APIRouter(prefix="/admin/courses", tags=["Admin Course Management"])


# ==================== CATEGORIES ====================


@router.get("/categories", response_model=list[CourseCategoryResponse])
def admin_list_categories(
    active_only: bool = Query(default=False),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_categories(db, active_only=active_only)


@router.post("/categories", response_model=CourseCategoryResponse, status_code=status.HTTP_201_CREATED)
def admin_create_category(
    payload: CourseCategoryCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_category(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.patch("/categories/{category_id}", response_model=CourseCategoryResponse)
def admin_update_category(
    category_id: uuid.UUID,
    payload: CourseCategoryUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_category(
        db, category_id=category_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/categories/{category_id}", response_model=MessageResponse)
def admin_delete_category(
    category_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    delete_category(db, category_id=category_id, actor=actor, ip_address=get_client_ip(request))
    return MessageResponse(message="Course category deleted.")


# ==================== COURSES & PUBLICATION LIFECYCLE ====================


@router.get("", response_model=PaginatedCoursesResponse)
def admin_list_courses(
    category_id: Optional[uuid.UUID] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    course_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_courses(
        db,
        category_id=category_id,
        status_filter=status_filter,
        course_type=course_type,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def admin_create_course(
    payload: CourseCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_course(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.get("/{course_id}", response_model=CourseDetailResponse)
def admin_get_course(
    course_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return get_admin_course_detail(db, course_id=course_id)


@router.patch("/{course_id}", response_model=CourseResponse)
def admin_update_course(
    course_id: uuid.UUID,
    payload: CourseUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_course(
        db, course_id=course_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.post("/{course_id}/publish", response_model=CourseResponse)
def admin_publish_course(
    course_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return set_course_status(
        db, course_id=course_id, new_status="published", actor=actor, ip_address=get_client_ip(request)
    )


@router.post("/{course_id}/unpublish", response_model=CourseResponse)
def admin_unpublish_course(
    course_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return set_course_status(
        db, course_id=course_id, new_status="draft", actor=actor, ip_address=get_client_ip(request)
    )


@router.post("/{course_id}/archive", response_model=CourseResponse)
def admin_archive_course(
    course_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return set_course_status(
        db, course_id=course_id, new_status="archived", actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/{course_id}", response_model=MessageResponse)
def admin_delete_course(
    course_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    soft_delete_course(db, course_id=course_id, actor=actor, ip_address=get_client_ip(request))
    return MessageResponse(message="Course deleted.")


# ==================== INSTRUCTORS ====================


@router.post(
    "/{course_id}/instructors",
    response_model=CourseInstructorResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_assign_instructor(
    course_id: uuid.UUID,
    payload: CourseInstructorAssignRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return assign_course_instructor(
        db, course_id=course_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/{course_id}/instructors/{instructor_id}", response_model=MessageResponse)
def admin_remove_instructor(
    course_id: uuid.UUID,
    instructor_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    remove_course_instructor(
        db,
        course_id=course_id,
        instructor_id=instructor_id,
        actor=actor,
        ip_address=get_client_ip(request),
    )
    return MessageResponse(message="Instructor removed from course.")


# ==================== MODULES, LESSONS & MATERIALS ====================


@router.post(
    "/{course_id}/modules",
    response_model=CourseModuleResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_module(
    course_id: uuid.UUID,
    payload: CourseModuleCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_module(
        db, course_id=course_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.put("/{course_id}/modules/reorder", response_model=list[CourseModuleResponse])
def admin_reorder_modules(
    course_id: uuid.UUID,
    payload: ReorderIdsRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return reorder_modules(
        db,
        course_id=course_id,
        ordered_ids=payload.orderedIds,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.patch("/modules/{module_id}", response_model=CourseModuleResponse)
def admin_update_module(
    module_id: uuid.UUID,
    payload: CourseModuleUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_module(
        db, module_id=module_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/modules/{module_id}", response_model=MessageResponse)
def admin_delete_module(
    module_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    delete_module(db, module_id=module_id, actor=actor, ip_address=get_client_ip(request))
    return MessageResponse(message="Module deleted.")


@router.post(
    "/modules/{module_id}/lessons",
    response_model=CourseLessonResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_lesson(
    module_id: uuid.UUID,
    payload: CourseLessonCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_lesson(
        db, module_id=module_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.put("/modules/{module_id}/lessons/reorder", response_model=list[CourseLessonResponse])
def admin_reorder_lessons(
    module_id: uuid.UUID,
    payload: ReorderIdsRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return reorder_lessons(
        db,
        module_id=module_id,
        ordered_ids=payload.orderedIds,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.patch("/lessons/{lesson_id}", response_model=CourseLessonResponse)
def admin_update_lesson(
    lesson_id: uuid.UUID,
    payload: CourseLessonUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_lesson(
        db, lesson_id=lesson_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/lessons/{lesson_id}", response_model=MessageResponse)
def admin_delete_lesson(
    lesson_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    delete_lesson(db, lesson_id=lesson_id, actor=actor, ip_address=get_client_ip(request))
    return MessageResponse(message="Lesson deleted.")


@router.post(
    "/lessons/{lesson_id}/materials",
    response_model=LessonMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_lesson_material(
    lesson_id: uuid.UUID,
    payload: LessonMaterialCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_lesson_material(
        db, lesson_id=lesson_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.post(
    "/lessons/{lesson_id}/materials/upload",
    response_model=LessonMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def admin_upload_lesson_material(
    lesson_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(...),
    description: Optional[str] = Form(default=None),
    fileType: Optional[str] = Form(default=None),
    languageCode: str = Form(default="en"),
    isPublished: bool = Form(default=True),
    requiredReadingSeconds: Optional[int] = Form(default=None),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    validated = await validate_academic_upload(file)
    return upload_lesson_material(
        db,
        lesson_id=lesson_id,
        title=title,
        description=description,
        file_type=fileType,
        language_code=languageCode,
        is_published=isPublished,
        required_reading_seconds=requiredReadingSeconds,
        uploaded=validated,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.post("/materials/{material_id}/replace", response_model=LessonMaterialResponse)
async def admin_replace_lesson_material(
    material_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    description: Optional[str] = Form(default=None),
    fileType: Optional[str] = Form(default=None),
    requiredReadingSeconds: Optional[int] = Form(default=None),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    validated = await validate_academic_upload(file)
    return replace_lesson_material(
        db,
        material_id=material_id,
        title=title,
        description=description,
        file_type=fileType,
        required_reading_seconds=requiredReadingSeconds,
        uploaded=validated,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.get("/materials/{material_id}/download")
def admin_download_lesson_material(
    material_id: uuid.UUID,
    inline: bool = Query(default=False),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    mat, file_path = get_admin_lesson_material_download(db, material_id=material_id)
    return FileResponse(
        path=file_path,
        media_type=mat.mime_type or "application/octet-stream",
        filename=mat.original_filename or "document",
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.patch("/materials/{material_id}", response_model=LessonMaterialResponse)
def admin_update_lesson_material(
    material_id: uuid.UUID,
    payload: LessonMaterialUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_lesson_material(
        db, material_id=material_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/materials/{material_id}", response_model=MessageResponse)
def admin_delete_lesson_material(
    material_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    delete_lesson_material(
        db, material_id=material_id, actor=actor, ip_address=get_client_ip(request)
    )
    return MessageResponse(message="Lesson material deleted.")


@router.get("/{course_id}/enrolments", response_model=list[CourseEnrolmentResponse])
def admin_list_course_enrolments(
    course_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_admin_course_enrolments(db, course_id=course_id)


@router.post("/lessons/{lesson_id}/video/upload", response_model=CourseLessonResponse)
async def admin_upload_lesson_video(
    lesson_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    provider: Optional[str] = Form(default="local"),
    durationSeconds: Optional[int] = Form(default=None),
    allowForwardSeek: Optional[bool] = Form(None),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    validated = await validate_video_upload(file)
    return upload_lesson_video(
        db,
        lesson_id=lesson_id,
        uploaded=validated,
        provider_name=provider,
        duration_seconds=durationSeconds,
        allow_forward_seek=allowForwardSeek,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.delete("/lessons/{lesson_id}/video", response_model=CourseLessonResponse)
def admin_delete_lesson_video(
    lesson_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return delete_lesson_video(
        db,
        lesson_id=lesson_id,
        actor=actor,
        ip_address=get_client_ip(request),
    )


# ==================== STAGE 3C.3: DOCUMENT KNOWLEDGE ASSESSMENTS ====================


@router.get(
    "/materials/{material_id}/assessment",
    response_model=AdminDocumentAssessmentOverviewResponse,
)
def admin_get_doc_assessment(
    material_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return admin_get_document_assessment_overview(db, material_id=material_id)


@router.put(
    "/materials/{material_id}/assessment",
    response_model=AdminDocumentAssessmentResponse,
)
def admin_save_doc_assessment(
    material_id: uuid.UUID,
    payload: AdminDocumentAssessmentUpsertRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return admin_upsert_document_assessment(
        db,
        material_id=material_id,
        payload=payload,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.post(
    "/materials/{material_id}/assessment/publish",
    response_model=AdminDocumentAssessmentResponse,
)
def admin_publish_doc_assessment(
    material_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return admin_set_document_assessment_published(
        db,
        material_id=material_id,
        publish=True,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.post(
    "/materials/{material_id}/assessment/unpublish",
    response_model=AdminDocumentAssessmentResponse,
)
def admin_unpublish_doc_assessment(
    material_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return admin_set_document_assessment_published(
        db,
        material_id=material_id,
        publish=False,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.get(
    "/materials/{material_id}/assessment/attempts",
    response_model=list[AdminDocumentAssessmentAttemptResponse],
)
def admin_get_doc_assessment_attempts(
    material_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return admin_list_document_assessment_attempts(db, material_id=material_id)


@router.get(
    "/materials/{material_id}/assessment/learners/{user_id}/history",
    response_model=AdminLearnerDocumentHistoryResponse,
)
def admin_get_doc_assessment_learner_history(
    material_id: uuid.UUID,
    user_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return admin_get_learner_document_history(db, material_id=material_id, user_id=user_id)


@router.get(
    "/{course_id}/analytics",
    response_model=AdminCourseAnalyticsResponse,
)
def admin_get_course_analytics(
    course_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return get_admin_course_analytics(db, course_id=course_id)
