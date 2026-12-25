from pathlib import Path
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from typing import Optional

from fastapi import HTTPException, status
from pypdf import PdfReader
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.core.security import utc_now
from app.services.storage_service import ValidatedUpload, get_storage_provider
from app.services.course_access import access_deadline, access_expired, require_course_access, validate_access_period
from app.services.video_provider_service import ValidatedVideoUpload, get_video_provider, probe_local_video_duration, video_storage
from app.models.academic import LearningMaterial
from app.models.course import (
    Course,
    CourseCategory,
    CourseEnrolment,
    CourseInstructor,
    CourseLesson,
    CourseModule,
)
from app.models.user import User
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
    DocumentSectionResponse,
    DocumentViewResponse,
    LearnerCourseDetailResponse,
    LearnerLessonSummaryResponse,
    LearnerModuleResponse,
    LessonMaterialCreate,
    LessonMaterialResponse,
    LessonMaterialUpdate,
    PaginatedCoursesResponse,
    VideoPlaybackResponse,
)
from app.services.academic_service import log_lms_audit


def _parse_uuid(value: str, label: str = "ID") -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid {label} format."
        ) from exc


def _slugify(text_val: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text_val.strip().lower()).strip("-")
    return slug or f"item-{uuid.uuid4().hex[:8]}"


# ==================== MAPPERS ====================


def to_category_response(c: CourseCategory) -> CourseCategoryResponse:
    return CourseCategoryResponse(
        id=str(c.id),
        name=c.name,
        slug=c.slug,
        description=c.description,
        imageUrl=c.image_url,
        isActive=c.is_active,
        sortOrder=c.sort_order,
        createdAt=c.created_at,
        updatedAt=c.updated_at,
    )


def to_instructor_response(i: CourseInstructor) -> CourseInstructorResponse:
    return CourseInstructorResponse(
        id=str(i.id),
        courseId=str(i.course_id),
        instructorUserId=str(i.instructor_user_id) if i.instructor_user_id else None,
        displayName=i.display_name,
        designation=i.designation,
        organization=i.organization,
        bio=i.bio,
        avatarUrl=i.avatar_url,
        isPrimary=i.is_primary,
        createdAt=i.created_at,
    )


def resolve_effective_doc_reading_seconds(
    course: Optional[Course], mat: LearningMaterial
) -> tuple[Optional[int], str]:
    if mat.required_reading_seconds is not None and mat.required_reading_seconds > 0:
        return int(mat.required_reading_seconds), "document_override"
    if course is not None and course.default_doc_reading_seconds is not None and course.default_doc_reading_seconds > 0:
        return int(course.default_doc_reading_seconds), "course_default"
    return None, "unconfigured"


def resolve_material_total_pages(mat: LearningMaterial) -> tuple[int, str]:
    if mat.storage_key:
        try:
            file_path = _resolve_lesson_material_file(mat)
            ext = file_path.suffix.lower()
            if ext == ".pdf" or mat.mime_type == "application/pdf":
                reader = PdfReader(str(file_path))
                if len(reader.pages) >= 1:
                    return len(reader.pages), "pdf"
            if ext == ".docx":
                sections = _extract_docx_sections(file_path, mat.title)
                return max(1, len(sections)), "docx_sections"
        except Exception:
            pass
    cached = (mat.metadata_json or {}).get("totalPages") if isinstance(mat.metadata_json, dict) else None
    if isinstance(cached, int) and cached >= 1:
        return cached, "external"
    return 1, "external"


def to_lesson_material_response(
    m: LearningMaterial, *, course: Optional[Course] = None
) -> LessonMaterialResponse:
    resolved_course = course or (m.lesson.module.course if m.lesson and m.lesson.module else None)
    eff_seconds, source = resolve_effective_doc_reading_seconds(resolved_course, m)
    return LessonMaterialResponse(
        id=str(m.id),
        lessonId=str(m.lesson_id),
        materialType=m.material_type,  # type: ignore[arg-type]
        title=m.title,
        description=m.description,
        fileUrl=m.file_url,
        videoProvider=m.video_provider,
        bunnyVideoId=m.bunny_video_id,
        durationSeconds=m.duration_seconds,
        requiredReadingSeconds=m.required_reading_seconds,
        effectiveRequiredReadingSeconds=eff_seconds,
        readingDurationSource=source,  # type: ignore[arg-type]
        contentVersion=m.content_version or 1,
        fileType=m.file_type,
        fileSize=m.file_size,
        storageProvider=m.storage_provider,
        originalFilename=m.original_filename,
        mimeType=m.mime_type,
        fileSizeBytes=m.file_size_bytes,
        languageCode=m.language_code,
        keyTakeaways=list(m.key_takeaways or []),
        metadataJson=dict(m.metadata_json or {}),
        sortOrder=m.sort_order,
        isPublished=m.is_published,
        createdAt=m.created_at,
    )


def to_lesson_response(
    lesson: CourseLesson, *, published_materials_only: bool = False
) -> CourseLessonResponse:
    mats = [
        m
        for m in sorted(lesson.materials, key=lambda x: (x.sort_order, x.created_at))
        if m.deleted_at is None and (not published_materials_only or m.is_published)
    ]
    return CourseLessonResponse(
        id=str(lesson.id),
        moduleId=str(lesson.module_id),
        title=lesson.title,
        description=lesson.description,
        lessonType=lesson.lesson_type,  # type: ignore[arg-type]
        sequenceOrder=lesson.sequence_order,
        durationSeconds=lesson.duration_seconds,
        contentText=lesson.content_text,
        resourceUrl=lesson.resource_url,
        allowForwardSeek=lesson.allow_forward_seek,
        videoProvider=lesson.video_provider,
        bunnyVideoId=lesson.bunny_video_id,
        videoMimeType=lesson.video_mime_type,
        videoFileSizeBytes=lesson.video_file_size_bytes,
        videoUploadStatus=lesson.video_upload_status,
        videoProcessingStatus=lesson.video_processing_status,
        videoActive=lesson.video_active,
        videoResolution=lesson.video_resolution,
        isTranscoded=lesson.is_transcoded,
        keyTakeaways=list(lesson.key_takeaways or []),
        isPublished=lesson.is_published,
        materials=[to_lesson_material_response(m) for m in mats],
        createdAt=lesson.created_at,
        updatedAt=lesson.updated_at,
    )


def to_module_response(mod: CourseModule) -> CourseModuleResponse:
    return CourseModuleResponse(
        id=str(mod.id),
        courseId=str(mod.course_id),
        title=mod.title,
        description=mod.description,
        sequenceOrder=mod.sequence_order,
        estimatedMinutes=mod.estimated_minutes,
        isPublished=mod.is_published,
        lessons=[
            to_lesson_response(les)
            for les in sorted(mod.lessons, key=lambda x: x.sequence_order)
        ],
        createdAt=mod.created_at,
        updatedAt=mod.updated_at,
    )


def to_course_response(db: Session, c: Course) -> CourseResponse:
    enrolled_count = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.course_id == c.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .count()
    )
    completed_rows = (
        db.query(CourseEnrolment.enrolled_at, CourseEnrolment.completed_at)
        .filter(
            CourseEnrolment.course_id == c.id,
            CourseEnrolment.status == "completed",
        )
        .all()
    )
    completed_count = len(completed_rows)
    elapsed_vals = [
        max(0.0, (comp_at - enr_at).total_seconds())
        for enr_at, comp_at in completed_rows
        if enr_at is not None and comp_at is not None
    ]
    avg_completion_seconds = (
        int(round(sum(elapsed_vals) / len(elapsed_vals))) if elapsed_vals else None
    )
    modules_count = db.query(CourseModule).filter(CourseModule.course_id == c.id).count()
    return CourseResponse(
        id=str(c.id),
        categoryId=str(c.category_id),
        categoryName=c.category.name if c.category else "",
        title=c.title,
        slug=c.slug,
        courseCode=c.course_code,
        shortDescription=c.short_description,
        description=c.description,
        summary=c.summary,
        thumbnailUrl=c.thumbnail_url,
        language=c.language,
        supportedLanguages=list(c.supported_languages or [c.language]),
        difficultyLevel=c.difficulty_level,  # type: ignore[arg-type]
        estimatedHours=c.estimated_hours,
        defaultDocReadingSeconds=c.default_doc_reading_seconds,
        accessEndsAt=access_deadline(db, c),
        accessDays=c.access_days,
        courseType=c.course_type,
        price=c.price,
        isFree=c.is_free,
        allowStudents=c.allow_students,
        allowCommunityUsers=c.allow_community_users,
        status=c.status,  # type: ignore[arg-type]
        learningOutcomes=list(c.learning_outcomes or []),
        prerequisites=list(c.prerequisites or []),
        instructors=[to_instructor_response(i) for i in c.instructors],
        modulesCount=modules_count,
        enrolledCount=enrolled_count,
        completedCount=completed_count,
        averageCompletionSeconds=avg_completion_seconds,
        createdAt=c.created_at,
        updatedAt=c.updated_at,
    )


# ==================== CATEGORIES ====================


def list_categories(db: Session, *, active_only: bool = False) -> list[CourseCategoryResponse]:
    q = db.query(CourseCategory)
    if active_only:
        q = q.filter(CourseCategory.is_active.is_(True))
    rows = q.order_by(CourseCategory.sort_order.asc(), CourseCategory.name.asc()).all()
    return [to_category_response(c) for c in rows]


def create_category(
    db: Session, *, payload: CourseCategoryCreate, actor: User, ip_address: Optional[str]
) -> CourseCategoryResponse:
    name = payload.name.strip()
    slug = _slugify(payload.slug or name)

    if db.query(CourseCategory).filter(CourseCategory.name.ilike(name)).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"Category '{name}' already exists."
        )
    if db.query(CourseCategory).filter(CourseCategory.slug == slug).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"Category slug '{slug}' already exists."
        )

    cat = CourseCategory(
        name=name,
        slug=slug,
        description=payload.description,
        image_url=payload.imageUrl,
        is_active=payload.isActive,
        sort_order=payload.sortOrder,
    )
    db.add(cat)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_CATEGORY_CREATED",
        entity_type="course_category",
        entity_id=cat.id,
        details=f"Created course category '{cat.name}' ({cat.slug}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(cat)
    return to_category_response(cat)


def update_category(
    db: Session,
    *,
    category_id: uuid.UUID,
    payload: CourseCategoryUpdate,
    actor: User,
    ip_address: Optional[str],
) -> CourseCategoryResponse:
    cat = db.query(CourseCategory).filter(CourseCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    if payload.name is not None:
        new_name = payload.name.strip()
        dup = (
            db.query(CourseCategory)
            .filter(CourseCategory.name.ilike(new_name), CourseCategory.id != cat.id)
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail=f"Category '{new_name}' already exists."
            )
        cat.name = new_name
    if payload.description is not None:
        cat.description = payload.description
    if payload.imageUrl is not None:
        cat.image_url = payload.imageUrl
    if payload.isActive is not None:
        cat.is_active = payload.isActive
    if payload.sortOrder is not None:
        cat.sort_order = payload.sortOrder

    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_CATEGORY_UPDATED",
        entity_type="course_category",
        entity_id=cat.id,
        details=f"Updated course category '{cat.name}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(cat)
    return to_category_response(cat)


def delete_category(
    db: Session, *, category_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    cat = db.query(CourseCategory).filter(CourseCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    has_courses = (
        db.query(Course).filter(Course.category_id == cat.id, Course.deleted_at.is_(None)).first()
    )
    if has_courses:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a category that contains courses. Reassign or archive courses first.",
        )

    db.delete(cat)
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_CATEGORY_DELETED",
        entity_type="course_category",
        entity_id=cat.id,
        details=f"Deleted course category '{cat.name}'.",
        ip_address=ip_address,
    )
    db.commit()


# ==================== COURSES & INSTRUCTORS ====================


def list_admin_courses(
    db: Session,
    *,
    category_id: Optional[uuid.UUID] = None,
    status_filter: Optional[str] = None,
    course_type: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedCoursesResponse:
    q = (
        db.query(Course)
        .options(selectinload(Course.category), selectinload(Course.instructors))
        .filter(Course.deleted_at.is_(None))
    )
    if category_id:
        q = q.filter(Course.category_id == category_id)
    if status_filter and status_filter in ("draft", "published", "archived"):
        q = q.filter(Course.status == status_filter)
    if course_type:
        q = q.filter(Course.course_type == course_type)
    if search and search.strip():
        term = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Course.title.ilike(term),
                Course.slug.ilike(term),
                Course.course_code.ilike(term),
            )
        )

    total = q.count()
    items = (
        q.order_by(Course.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return PaginatedCoursesResponse(
        items=[to_course_response(db, c) for c in items],
        total=total,
        page=page,
        pageSize=page_size,
    )


def get_admin_course_detail(db: Session, *, course_id: uuid.UUID) -> CourseDetailResponse:
    course = (
        db.query(Course)
        .options(
            selectinload(Course.category),
            selectinload(Course.instructors),
            selectinload(Course.modules)
            .selectinload(CourseModule.lessons)
            .selectinload(CourseLesson.materials),
        )
        .filter(Course.id == course_id, Course.deleted_at.is_(None))
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    base = to_course_response(db, course)
    return CourseDetailResponse(
        **base.model_dump(),
        modules=[
            to_module_response(m)
            for m in sorted(course.modules, key=lambda x: x.sequence_order)
        ],
    )


def create_course(
    db: Session, *, payload: CourseCreate, actor: User, ip_address: Optional[str]
) -> CourseResponse:
    cat_id = _parse_uuid(payload.categoryId, "categoryId")
    cat = db.query(CourseCategory).filter(CourseCategory.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course category not found.")

    slug = _slugify(payload.slug or payload.title)
    if db.query(Course).filter(Course.slug == slug).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"Course slug '{slug}' already exists."
        )
    code = payload.courseCode.strip().upper() if payload.courseCode else None
    if code and db.query(Course).filter(Course.course_code == code).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"Course code '{code}' already exists."
        )

    validate_access_period(payload.accessEndsAt, payload.accessDays)
    course = Course(
        category_id=cat.id,
        title=payload.title.strip(),
        slug=slug,
        course_code=code,
        short_description=payload.shortDescription,
        description=payload.description,
        summary=payload.summary,
        thumbnail_url=payload.thumbnailUrl,
        language=payload.language.strip(),
        supported_languages=payload.supportedLanguages or [payload.language.strip()],
        difficulty_level=payload.difficultyLevel,
        estimated_hours=payload.estimatedHours,
        default_doc_reading_seconds=payload.defaultDocReadingSeconds,
        access_ends_at=payload.accessEndsAt,
        access_days=payload.accessDays,
        course_type=payload.courseType.strip().lower(),
        price=0 if payload.isFree else payload.price,
        is_free=payload.isFree,
        allow_students=payload.allowStudents,
        allow_community_users=payload.allowCommunityUsers,
        status="draft",
        learning_outcomes=payload.learningOutcomes,
        prerequisites=payload.prerequisites,
        created_by_id=actor.id,
    )
    db.add(course)
    db.flush()

    if payload.primaryInstructor:
        _create_instructor_record(
            db, course=course, payload=payload.primaryInstructor, force_primary=True
        )

    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_CREATED",
        entity_type="course",
        entity_id=course.id,
        details=f"Created course '{course.title}' ({course.slug}) in draft status.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(course)
    return to_course_response(db, course)


def update_course(
    db: Session,
    *,
    course_id: uuid.UUID,
    payload: CourseUpdate,
    actor: User,
    ip_address: Optional[str],
) -> CourseResponse:
    course = (
        db.query(Course)
        .options(selectinload(Course.category), selectinload(Course.instructors))
        .filter(Course.id == course_id, Course.deleted_at.is_(None))
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    if payload.categoryId is not None:
        cat_id = _parse_uuid(payload.categoryId, "categoryId")
        if not db.query(CourseCategory).filter(CourseCategory.id == cat_id).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course category not found.")
        course.category_id = cat_id
    if payload.courseCode is not None:
        code = payload.courseCode.strip().upper() or None
        if code:
            dup = db.query(Course).filter(Course.course_code == code, Course.id != course.id).first()
            if dup:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Course code '{code}' already exists.",
                )
        course.course_code = code
    if payload.title is not None:
        course.title = payload.title.strip()
    if payload.shortDescription is not None:
        course.short_description = payload.shortDescription
    if payload.description is not None:
        course.description = payload.description
    if payload.summary is not None:
        course.summary = payload.summary
    if payload.thumbnailUrl is not None:
        course.thumbnail_url = payload.thumbnailUrl
    if payload.language is not None:
        course.language = payload.language.strip()
    if payload.supportedLanguages is not None:
        course.supported_languages = payload.supportedLanguages
    if payload.difficultyLevel is not None:
        course.difficulty_level = payload.difficultyLevel
    if payload.estimatedHours is not None:
        course.estimated_hours = payload.estimatedHours
    if {"accessEndsAt", "accessDays"} & payload.model_fields_set:
        ends_at = payload.accessEndsAt if "accessEndsAt" in payload.model_fields_set else course.access_ends_at
        days = payload.accessDays if "accessDays" in payload.model_fields_set else course.access_days
        validate_access_period(ends_at, days)
        course.access_ends_at, course.access_days = ends_at, days
    if payload.clearDefaultDocReadingSeconds:
        course.default_doc_reading_seconds = None
    elif payload.defaultDocReadingSeconds is not None:
        course.default_doc_reading_seconds = payload.defaultDocReadingSeconds
    if payload.courseType is not None:
        course.course_type = payload.courseType.strip().lower()
    if payload.isFree is not None:
        course.is_free = payload.isFree
        if payload.isFree:
            course.price = 0
    if payload.price is not None and not course.is_free:
        course.price = payload.price
    if payload.allowStudents is not None:
        course.allow_students = payload.allowStudents
    if payload.allowCommunityUsers is not None:
        course.allow_community_users = payload.allowCommunityUsers
    if payload.learningOutcomes is not None:
        course.learning_outcomes = payload.learningOutcomes
    if payload.prerequisites is not None:
        course.prerequisites = payload.prerequisites

    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_UPDATED",
        entity_type="course",
        entity_id=course.id,
        details=f"Updated course '{course.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(course)
    return to_course_response(db, course)


def set_course_status(
    db: Session,
    *,
    course_id: uuid.UUID,
    new_status: str,
    actor: User,
    ip_address: Optional[str],
) -> CourseResponse:
    course = (
        db.query(Course)
        .options(selectinload(Course.category), selectinload(Course.instructors))
        .filter(Course.id == course_id, Course.deleted_at.is_(None))
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    if new_status not in ("draft", "published", "archived"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid course status.")

    course.status = new_status
    action_map = {
        "published": "COURSE_PUBLISHED",
        "draft": "COURSE_UNPUBLISHED",
        "archived": "COURSE_ARCHIVED",
    }
    log_lms_audit(
        db,
        actor=actor,
        action=action_map[new_status],
        entity_type="course",
        entity_id=course.id,
        details=f"Set course '{course.title}' status to {new_status}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(course)
    return to_course_response(db, course)


def soft_delete_course(
    db: Session, *, course_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    course = db.query(Course).filter(Course.id == course_id, Course.deleted_at.is_(None)).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    active_enrol = (
        db.query(CourseEnrolment)
        .filter(CourseEnrolment.course_id == course.id, CourseEnrolment.status == "active")
        .first()
    )
    if active_enrol:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a course with active enrolments. Archive it instead.",
        )

    course.status = "archived"
    course.deleted_at = utc_now()
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_DELETED",
        entity_type="course",
        entity_id=course.id,
        details=f"Soft-deleted course '{course.title}'.",
        ip_address=ip_address,
    )
    db.commit()


def _create_instructor_record(
    db: Session,
    *,
    course: Course,
    payload: CourseInstructorAssignRequest,
    force_primary: bool = False,
) -> CourseInstructor:
    uid: Optional[uuid.UUID] = None
    if payload.instructorUserId:
        uid = _parse_uuid(payload.instructorUserId, "instructorUserId")
        user_obj = db.query(User).filter(User.id == uid, User.status == "active").first()
        if not user_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Active instructor user not found."
            )
        dup = (
            db.query(CourseInstructor)
            .filter(CourseInstructor.course_id == course.id, CourseInstructor.instructor_user_id == uid)
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This user is already assigned as an instructor for this course.",
            )

    inst = CourseInstructor(
        course_id=course.id,
        instructor_user_id=uid,
        display_name=payload.displayName.strip(),
        designation=payload.designation.strip() if payload.designation else None,
        organization=payload.organization.strip() if payload.organization else None,
        bio=payload.bio,
        avatar_url=payload.avatarUrl,
        is_primary=True if force_primary else payload.isPrimary,
    )
    db.add(inst)
    return inst


def assign_course_instructor(
    db: Session,
    *,
    course_id: uuid.UUID,
    payload: CourseInstructorAssignRequest,
    actor: User,
    ip_address: Optional[str],
) -> CourseInstructorResponse:
    course = db.query(Course).filter(Course.id == course_id, Course.deleted_at.is_(None)).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    inst = _create_instructor_record(db, course=course, payload=payload)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_INSTRUCTOR_ASSIGNED",
        entity_type="course",
        entity_id=course.id,
        details=f"Assigned instructor '{inst.display_name}' to course '{course.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(inst)
    return to_instructor_response(inst)


def remove_course_instructor(
    db: Session,
    *,
    course_id: uuid.UUID,
    instructor_id: uuid.UUID,
    actor: User,
    ip_address: Optional[str],
) -> None:
    inst = (
        db.query(CourseInstructor)
        .filter(CourseInstructor.id == instructor_id, CourseInstructor.course_id == course_id)
        .first()
    )
    if not inst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor assignment not found.")

    db.delete(inst)
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_INSTRUCTOR_REMOVED",
        entity_type="course",
        entity_id=course_id,
        details=f"Removed instructor '{inst.display_name}' from course {course_id}.",
        ip_address=ip_address,
    )
    db.commit()


# ==================== MODULES, LESSONS & MATERIALS ====================


def create_module(
    db: Session,
    *,
    course_id: uuid.UUID,
    payload: CourseModuleCreate,
    actor: User,
    ip_address: Optional[str],
) -> CourseModuleResponse:
    course = db.query(Course).filter(Course.id == course_id, Course.deleted_at.is_(None)).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    seq = payload.sequenceOrder
    if seq is None:
        max_seq = (
            db.query(func.max(CourseModule.sequence_order))
            .filter(CourseModule.course_id == course.id)
            .scalar()
        )
        seq = (max_seq or 0) + 1
    else:
        conflict = (
            db.query(CourseModule)
            .filter(CourseModule.course_id == course.id, CourseModule.sequence_order == seq)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Module sequenceOrder {seq} already exists in this course.",
            )

    mod = CourseModule(
        course_id=course.id,
        title=payload.title.strip(),
        description=payload.description,
        sequence_order=seq,
        estimated_minutes=payload.estimatedMinutes,
        is_published=payload.isPublished,
    )
    db.add(mod)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_MODULE_CREATED",
        entity_type="course_module",
        entity_id=mod.id,
        details=f"Created module '{mod.title}' (#{mod.sequence_order}) in course '{course.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mod)
    return to_module_response(mod)


def update_module(
    db: Session,
    *,
    module_id: uuid.UUID,
    payload: CourseModuleUpdate,
    actor: User,
    ip_address: Optional[str],
) -> CourseModuleResponse:
    mod = (
        db.query(CourseModule)
        .options(selectinload(CourseModule.lessons).selectinload(CourseLesson.materials))
        .filter(CourseModule.id == module_id)
        .first()
    )
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course module not found.")

    if payload.title is not None:
        mod.title = payload.title.strip()
    if payload.description is not None:
        mod.description = payload.description
    if payload.estimatedMinutes is not None:
        mod.estimatedMinutes = payload.estimatedMinutes
    if payload.isPublished is not None:
        mod.is_published = payload.isPublished

    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_MODULE_UPDATED",
        entity_type="course_module",
        entity_id=mod.id,
        details=f"Updated module '{mod.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mod)
    return to_module_response(mod)


def reorder_modules(
    db: Session,
    *,
    course_id: uuid.UUID,
    ordered_ids: list[str],
    actor: User,
    ip_address: Optional[str],
) -> list[CourseModuleResponse]:
    mods = db.query(CourseModule).filter(CourseModule.course_id == course_id).all()
    if not mods:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No modules found for course.")

    parsed = [_parse_uuid(x, "moduleId") for x in ordered_ids]
    mod_map = {m.id: m for m in mods}
    if set(parsed) != set(mod_map.keys()) or len(parsed) != len(mods):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="orderedIds must contain every module ID in the course exactly once.",
        )

    # Shift to temporary range to avoid unique (course_id, sequence_order) collisions
    offset = len(mods) + 1000
    for idx, m in enumerate(mods, start=1):
        m.sequence_order = offset + idx
    db.flush()

    for idx, mid in enumerate(parsed, start=1):
        mod_map[mid].sequence_order = idx
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_MODULES_REORDERED",
        entity_type="course",
        entity_id=course_id,
        details=f"Reordered {len(parsed)} modules in course {course_id}.",
        ip_address=ip_address,
    )
    db.commit()
    return [to_module_response(mod_map[mid]) for mid in parsed]


def delete_module(
    db: Session, *, module_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    mod = db.query(CourseModule).filter(CourseModule.id == module_id).first()
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course module not found.")
    from app.models.assessment import AssessmentAssignment, AssessmentQuiz

    if any(db.query(model.id).filter(model.module_id == mod.id).first()
           for model in (AssessmentAssignment, AssessmentQuiz)):
        raise HTTPException(409, "This module contains assessments. Unpublish it to retain learner history.")
    db.delete(mod)
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_MODULE_DELETED",
        entity_type="course_module",
        entity_id=mod.id,
        details=f"Deleted module '{mod.title}'.",
        ip_address=ip_address,
    )
    db.commit()


def create_lesson(
    db: Session,
    *,
    module_id: uuid.UUID,
    payload: CourseLessonCreate,
    actor: User,
    ip_address: Optional[str],
) -> CourseLessonResponse:
    mod = db.query(CourseModule).filter(CourseModule.id == module_id).first()
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course module not found.")

    seq = payload.sequenceOrder
    if seq is None:
        max_seq = (
            db.query(func.max(CourseLesson.sequence_order))
            .filter(CourseLesson.module_id == mod.id)
            .scalar()
        )
        seq = (max_seq or 0) + 1
    else:
        conflict = (
            db.query(CourseLesson)
            .filter(CourseLesson.module_id == mod.id, CourseLesson.sequence_order == seq)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Lesson sequenceOrder {seq} already exists in this module.",
            )

    lesson = CourseLesson(
        module_id=mod.id,
        title=payload.title.strip(),
        description=payload.description,
        lesson_type=payload.lessonType,
        sequence_order=seq,
        duration_seconds=payload.durationSeconds,
        content_text=payload.contentText,
        resource_url=payload.resourceUrl,
        allow_forward_seek=payload.allowForwardSeek,
        video_provider=payload.videoProvider,
        bunny_video_id=payload.bunnyVideoId,
        video_resolution=payload.videoResolution,
        is_transcoded=payload.isTranscoded,
        key_takeaways=payload.keyTakeaways,
        is_published=payload.isPublished,
    )
    db.add(lesson)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_LESSON_CREATED",
        entity_type="course_lesson",
        entity_id=lesson.id,
        details=f"Created lesson '{lesson.title}' ({lesson.lesson_type}) in module '{mod.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(lesson)
    return to_lesson_response(lesson)


def update_lesson(
    db: Session,
    *,
    lesson_id: uuid.UUID,
    payload: CourseLessonUpdate,
    actor: User,
    ip_address: Optional[str],
) -> CourseLessonResponse:
    lesson = (
        db.query(CourseLesson)
        .options(selectinload(CourseLesson.materials))
        .filter(CourseLesson.id == lesson_id)
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")

    if payload.allowForwardSeek is not None:
        lesson.allow_forward_seek = payload.allowForwardSeek
    video_source_changed = (
        (payload.resourceUrl is not None and payload.resourceUrl != lesson.resource_url)
        or (payload.bunnyVideoId is not None and payload.bunnyVideoId != lesson.bunny_video_id)
    )
    if payload.title is not None:
        lesson.title = payload.title.strip()
    if payload.description is not None:
        lesson.description = payload.description
    if payload.lessonType is not None:
        lesson.lesson_type = payload.lessonType
    measured_duration = (
        probe_local_video_duration(lesson.video_storage_key)
        if lesson.video_provider == "local" and lesson.video_active and lesson.video_storage_key and not video_source_changed
        else None
    )
    if measured_duration and lesson.duration_seconds != measured_duration:
        from app.services.progress_service import reconcile_video_duration

        reconcile_video_duration(db, lesson=lesson, duration_seconds=measured_duration)
    elif measured_duration is None and payload.durationSeconds is not None:
        lesson.duration_seconds = payload.durationSeconds
    if payload.contentText is not None:
        lesson.content_text = payload.contentText
    if payload.resourceUrl is not None:
        lesson.resource_url = payload.resourceUrl
    if payload.videoProvider is not None:
        lesson.video_provider = payload.videoProvider
    if payload.bunnyVideoId is not None:
        lesson.bunny_video_id = payload.bunnyVideoId
    if payload.videoResolution is not None:
        lesson.video_resolution = payload.videoResolution
    if payload.isTranscoded is not None:
        lesson.is_transcoded = payload.isTranscoded
    if payload.keyTakeaways is not None:
        lesson.key_takeaways = payload.keyTakeaways
    if payload.isPublished is not None:
        lesson.is_published = payload.isPublished
    if video_source_changed:
        lesson.video_version = (lesson.video_version or 1) + 1

    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_LESSON_UPDATED",
        entity_type="course_lesson",
        entity_id=lesson.id,
        details=f"Updated lesson '{lesson.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(lesson)
    return to_lesson_response(lesson)


def reorder_lessons(
    db: Session,
    *,
    module_id: uuid.UUID,
    ordered_ids: list[str],
    actor: User,
    ip_address: Optional[str],
) -> list[CourseLessonResponse]:
    lessons = (
        db.query(CourseLesson)
        .options(selectinload(CourseLesson.materials))
        .filter(CourseLesson.module_id == module_id)
        .all()
    )
    if not lessons:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No lessons found for module.")

    parsed = [_parse_uuid(x, "lessonId") for x in ordered_ids]
    les_map = {l.id: l for l in lessons}
    if set(parsed) != set(les_map.keys()) or len(parsed) != len(lessons):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="orderedIds must contain every lesson ID in the module exactly once.",
        )

    offset = len(lessons) + 1000
    for idx, les in enumerate(lessons, start=1):
        les.sequence_order = offset + idx
    db.flush()

    for idx, lid in enumerate(parsed, start=1):
        les_map[lid].sequence_order = idx
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_LESSONS_REORDERED",
        entity_type="course_module",
        entity_id=module_id,
        details=f"Reordered {len(parsed)} lessons in module {module_id}.",
        ip_address=ip_address,
    )
    db.commit()
    return [to_lesson_response(les_map[lid]) for lid in parsed]


def delete_lesson(
    db: Session, *, lesson_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    lesson = db.query(CourseLesson).filter(CourseLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")
    db.delete(lesson)
    log_lms_audit(
        db,
        actor=actor,
        action="COURSE_LESSON_DELETED",
        entity_type="course_lesson",
        entity_id=lesson.id,
        details=f"Deleted lesson '{lesson.title}'.",
        ip_address=ip_address,
    )
    db.commit()


def create_lesson_material(
    db: Session,
    *,
    lesson_id: uuid.UUID,
    payload: LessonMaterialCreate,
    actor: User,
    ip_address: Optional[str],
) -> LessonMaterialResponse:
    lesson = db.query(CourseLesson).filter(CourseLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")

    mat = LearningMaterial(
        subject_id=None,
        chapter_id=None,
        lesson_id=lesson.id,
        material_type=payload.materialType,
        title=payload.title.strip(),
        description=payload.description,
        file_url=payload.fileUrl,
        video_provider=payload.videoProvider,
        bunny_video_id=payload.bunnyVideoId,
        duration_seconds=payload.durationSeconds,
        required_reading_seconds=payload.requiredReadingSeconds,
        content_version=1,
        file_type=payload.fileType,
        file_size=payload.fileSize,
        language_code=payload.languageCode.strip().lower(),
        key_takeaways=payload.keyTakeaways,
        metadata_json=payload.metadataJson,
        sort_order=payload.sortOrder,
        is_published=payload.isPublished,
    )
    db.add(mat)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="LESSON_MATERIAL_CREATED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Added {mat.material_type} '{mat.title}' to lesson '{lesson.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mat)
    return to_lesson_material_response(mat)


def update_lesson_material(
    db: Session,
    *,
    material_id: uuid.UUID,
    payload: LessonMaterialUpdate,
    actor: User,
    ip_address: Optional[str],
) -> LessonMaterialResponse:
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id.is_not(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")

    if payload.title is not None:
        mat.title = payload.title.strip()
    if payload.description is not None:
        mat.description = payload.description
    if payload.fileUrl is not None:
        new_url = payload.fileUrl.strip() if payload.fileUrl.strip() else None
        if new_url != (mat.file_url or None):
            mat.content_version = (mat.content_version or 1) + 1
        mat.file_url = new_url
    if payload.videoProvider is not None:
        mat.video_provider = payload.videoProvider
    if payload.bunnyVideoId is not None:
        mat.bunny_video_id = payload.bunnyVideoId
    if payload.durationSeconds is not None:
        mat.duration_seconds = payload.durationSeconds
    if payload.clearRequiredReadingSeconds:
        mat.required_reading_seconds = None
    elif payload.requiredReadingSeconds is not None:
        mat.required_reading_seconds = payload.requiredReadingSeconds
    if payload.fileType is not None:
        mat.file_type = payload.fileType
    if payload.fileSize is not None:
        mat.file_size = payload.fileSize
    if payload.languageCode is not None:
        mat.language_code = payload.languageCode.strip().lower()
    if payload.keyTakeaways is not None:
        mat.key_takeaways = payload.keyTakeaways
    if payload.metadataJson is not None:
        mat.metadata_json = payload.metadataJson
    if payload.sortOrder is not None:
        mat.sort_order = payload.sortOrder
    if payload.isPublished is not None:
        mat.is_published = payload.isPublished

    log_lms_audit(
        db,
        actor=actor,
        action="LESSON_MATERIAL_UPDATED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Updated lesson material '{mat.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mat)
    return to_lesson_material_response(mat)


def upload_lesson_material(
    db: Session,
    *,
    lesson_id: uuid.UUID,
    title: str,
    description: Optional[str],
    file_type: Optional[str],
    language_code: str,
    is_published: bool,
    required_reading_seconds: Optional[int] = None,
    uploaded: ValidatedUpload,
    actor: User,
    ip_address: Optional[str],
) -> LessonMaterialResponse:
    if required_reading_seconds is not None and (required_reading_seconds < 1 or required_reading_seconds > 14400):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="requiredReadingSeconds must be between 1 and 14400 seconds.",
        )
    clean_title = title.strip()
    if len(clean_title) < 2 or len(clean_title) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Material title must be between 2 and 255 characters.",
        )

    row = (
        db.query(CourseLesson, CourseModule)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .filter(CourseLesson.id == lesson_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")
    lesson, mod = row

    storage = get_storage_provider()
    storage_key = storage.save_file(
        content=uploaded.content,
        extension=uploaded.extension,
        subdir=f"lessons/{lesson.id}",
    )

    material_id = uuid.uuid4()
    resolved_file_type = (file_type or "").strip()[:30] or uploaded.default_file_type_label
    clean_lang = (language_code or "en").strip().lower()[:16] or "en"

    try:
        mat = LearningMaterial(
            id=material_id,
            subject_id=None,
            chapter_id=None,
            lesson_id=lesson.id,
            material_type="document",
            title=clean_title,
            description=description.strip() if description and description.strip() else None,
            file_url=f"/api/v1/courses/{mod.course_id}/lessons/{lesson.id}/materials/{material_id}/download",
            required_reading_seconds=required_reading_seconds,
            content_version=1,
            file_type=resolved_file_type,
            file_size=uploaded.file_size_display,
            storage_provider=storage.provider_name,
            storage_key=storage_key,
            original_filename=uploaded.original_filename,
            mime_type=uploaded.mime_type,
            file_size_bytes=uploaded.file_size_bytes,
            language_code=clean_lang,
            metadata_json={
                "storageProvider": storage.provider_name,
                "mimeType": uploaded.mime_type,
                "fileSizeBytes": uploaded.file_size_bytes,
            },
            sort_order=1,
            is_published=is_published,
        )
        db.add(mat)
        db.flush()
        log_lms_audit(
            db,
            actor=actor,
            action="LESSON_MATERIAL_UPLOADED",
            entity_type="learning_material",
            entity_id=mat.id,
            details=f"Uploaded file '{uploaded.original_filename}' ({uploaded.file_size_display}) to lesson '{lesson.title}'.",
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(mat)
        return to_lesson_material_response(mat)
    except Exception:
        db.rollback()
        storage.delete_file(storage_key=storage_key)
        raise


def replace_lesson_material(
    db: Session,
    *,
    material_id: uuid.UUID,
    title: Optional[str],
    description: Optional[str],
    file_type: Optional[str],
    required_reading_seconds: Optional[int],
    uploaded: ValidatedUpload,
    actor: User,
    ip_address: Optional[str],
) -> LessonMaterialResponse:
    if required_reading_seconds is not None and (required_reading_seconds < 1 or required_reading_seconds > 14400):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="requiredReadingSeconds must be between 1 and 14400 seconds.",
        )
    row = (
        db.query(LearningMaterial, CourseLesson, CourseModule)
        .join(CourseLesson, LearningMaterial.lesson_id == CourseLesson.id)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id.is_not(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")
    mat, lesson, mod = row

    storage = get_storage_provider()
    old_storage_key = mat.storage_key
    new_storage_key = storage.save_file(
        content=uploaded.content,
        extension=uploaded.extension,
        subdir=f"lessons/{lesson.id}",
    )
    try:
        if title is not None and title.strip():
            mat.title = title.strip()
        if description is not None:
            mat.description = description.strip() or None
        if required_reading_seconds is not None:
            mat.required_reading_seconds = required_reading_seconds
        mat.file_url = f"/api/v1/courses/{mod.course_id}/lessons/{lesson.id}/materials/{mat.id}/download"
        mat.file_type = (file_type or "").strip()[:30] or uploaded.default_file_type_label
        mat.file_size = uploaded.file_size_display
        mat.storage_provider = storage.provider_name
        mat.storage_key = new_storage_key
        mat.original_filename = uploaded.original_filename
        mat.mime_type = uploaded.mime_type
        mat.file_size_bytes = uploaded.file_size_bytes
        mat.content_version = (mat.content_version or 1) + 1
        mat.metadata_json = {
            **(mat.metadata_json or {}),
            "storageProvider": storage.provider_name,
            "mimeType": uploaded.mime_type,
            "fileSizeBytes": uploaded.file_size_bytes,
            "contentVersion": mat.content_version,
        }
        log_lms_audit(
            db,
            actor=actor,
            action="LESSON_MATERIAL_REPLACED",
            entity_type="learning_material",
            entity_id=mat.id,
            details=f"Replaced material '{mat.title}' with '{uploaded.original_filename}' (v{mat.content_version}).",
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(mat)
    except Exception:
        db.rollback()
        storage.delete_file(storage_key=new_storage_key)
        raise

    if old_storage_key and old_storage_key != new_storage_key:
        storage.delete_file(storage_key=old_storage_key)
    return to_lesson_material_response(mat)


def delete_lesson_material(
    db: Session, *, material_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id.is_not(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")

    storage_provider = mat.storage_provider
    storage_key = mat.storage_key

    mat.is_published = False
    mat.deleted_at = utc_now()
    log_lms_audit(
        db,
        actor=actor,
        action="LESSON_MATERIAL_DELETED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Soft-deleted lesson material '{mat.title}'.",
        ip_address=ip_address,
    )
    db.commit()

    if storage_key:
        other_refs = (
            db.query(LearningMaterial.id)
            .filter(
                LearningMaterial.id != mat.id,
                LearningMaterial.storage_key == storage_key,
                LearningMaterial.deleted_at.is_(None),
            )
            .first()
        )
        if not other_refs:
            get_storage_provider(storage_provider).delete_file(storage_key=storage_key)


def list_admin_course_enrolments(db: Session, *, course_id: uuid.UUID) -> list[CourseEnrolmentResponse]:
    course = db.query(Course).filter(Course.id == course_id, Course.deleted_at.is_(None)).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    rows = (
        db.query(CourseEnrolment, User)
        .join(User, CourseEnrolment.user_id == User.id)
        .filter(CourseEnrolment.course_id == course.id)
        .order_by(CourseEnrolment.enrolled_at.desc())
        .all()
    )
    return [
        CourseEnrolmentResponse(
            id=str(enr.id),
            userId=str(enr.user_id),
            userName=u.full_name,
            userEmail=u.email,
            courseId=str(course.id),
            courseTitle=course.title,
            courseSlug=course.slug,
            status=enr.status,  # type: ignore[arg-type]
            enrolledAt=enr.enrolled_at,
            completedAt=enr.completed_at,
            cancelledAt=enr.cancelled_at,
        )
        for enr, u in rows
    ]


# ==================== LEARNER DISCOVERY, ENROLMENT & LESSON ACCESS ====================


def _is_role_eligible(course: Course, role: str) -> bool:
    if role == "student":
        return course.allow_students
    if role == "user":
        return course.allow_community_users
    return False


def list_learner_courses(
    db: Session,
    *,
    current_user: User,
    category_slug: Optional[str] = None,
    difficulty_level: Optional[str] = None,
    language: Optional[str] = None,
    search: Optional[str] = None,
) -> list[CourseResponse]:
    q = (
        db.query(Course)
        .join(CourseCategory, Course.category_id == CourseCategory.id)
        .options(selectinload(Course.category), selectinload(Course.instructors))
        .filter(
            Course.status == "published",
            Course.deleted_at.is_(None),
            CourseCategory.is_active.is_(True),
        )
    )
    if current_user.role == "student":
        q = q.filter(Course.allow_students.is_(True))
    elif current_user.role == "user":
        q = q.filter(Course.allow_community_users.is_(True))
    else:
        return []

    if category_slug:
        q = q.filter(CourseCategory.slug == category_slug.strip().lower())
    if difficulty_level:
        q = q.filter(Course.difficulty_level == difficulty_level)
    if language:
        q = q.filter(Course.language.ilike(language.strip()))
    if search and search.strip():
        term = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Course.title.ilike(term),
                Course.short_description.ilike(term),
                Course.description.ilike(term),
            )
        )

    rows = q.order_by(Course.created_at.desc()).all()
    return [to_course_response(db, c) for c in rows]


def _get_published_eligible_course(db: Session, *, course_id: uuid.UUID, current_user: User) -> Course:
    course = (
        db.query(Course)
        .options(
            selectinload(Course.category),
            selectinload(Course.instructors),
            selectinload(Course.modules)
            .selectinload(CourseModule.lessons)
            .selectinload(CourseLesson.materials),
        )
        .filter(Course.id == course_id, Course.status == "published", Course.deleted_at.is_(None))
        .first()
    )
    if not course or not course.category or not course.category.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if not _is_role_eligible(course, current_user.role):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    return course


def get_learner_course_detail(
    db: Session, *, course_id: uuid.UUID, current_user: User
) -> LearnerCourseDetailResponse:
    course = _get_published_eligible_course(db, course_id=course_id, current_user=current_user)
    enrol = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .order_by(CourseEnrolment.enrolled_at.desc())
        .first()
    )

    is_enrolled = enrol is not None
    deadline = access_deadline(db, course, current_user.id)
    expired = access_expired(deadline)
    can_access = is_enrolled and not expired
    modules_out: list[LearnerModuleResponse] = []
    for mod in sorted(course.modules, key=lambda x: x.sequence_order):
        if not mod.is_published:
            continue
        lessons_out: list[LearnerLessonSummaryResponse] = []
        for les in sorted(mod.lessons, key=lambda x: x.sequence_order):
            if not les.is_published:
                continue
            mats = (
                [
                    to_lesson_material_response(m)
                    for m in sorted(les.materials, key=lambda x: (x.sort_order, x.created_at))
                    if m.deleted_at is None and m.is_published
                ]
                if can_access
                else []
            )
            lessons_out.append(
                LearnerLessonSummaryResponse(
                    id=str(les.id),
                    moduleId=str(les.module_id),
                    title=les.title,
                    description=les.description,
                    lessonType=les.lesson_type,  # type: ignore[arg-type]
                    sequenceOrder=les.sequence_order,
                    durationSeconds=les.duration_seconds,
                    videoProvider=les.video_provider if can_access else None,
                    bunnyVideoId=les.bunny_video_id if can_access else None,
                    videoResolution=les.video_resolution if can_access else None,
                    isTranscoded=les.is_transcoded if can_access else False,
                    resourceUrl=les.resource_url if can_access else None,
                    contentText=les.content_text if can_access else None,
                    keyTakeaways=list(les.key_takeaways or []) if can_access else [],
                    materials=mats,
                )
            )
        modules_out.append(
            LearnerModuleResponse(
                id=str(mod.id),
                courseId=str(mod.course_id),
                title=mod.title,
                description=mod.description,
                sequenceOrder=mod.sequence_order,
                estimatedMinutes=mod.estimated_minutes,
                lessons=lessons_out,
            )
        )

    return LearnerCourseDetailResponse(
        course=to_course_response(db, course),
        isEnrolled=is_enrolled,
        accessDeadline=deadline,
        accessExpired=expired,
        enrolmentStatus=enrol.status if enrol else None,  # type: ignore[arg-type]
        modules=modules_out,
    )


def enrol_learner_in_course(
    db: Session, *, course_id: uuid.UUID, current_user: User, ip_address: Optional[str],
    actor: Optional[User] = None,
) -> CourseEnrolmentResponse:
    course = _get_published_eligible_course(db, course_id=course_id, current_user=current_user)

    require_course_access(db, course, current_user.id)

    existing_active = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already enrolled in this course.",
        )

    enrol = CourseEnrolment(
        user_id=current_user.id,
        course_id=course.id,
        status="active",
        enrolled_at=utc_now(),
    )
    db.add(enrol)
    db.flush()
    log_lms_audit(
        db,
        actor=actor or current_user,
        action="COURSE_ENROLLED",
        entity_type="course_enrolment",
        entity_id=enrol.id,
        details=f"Learner {current_user.username} ({current_user.role}) enrolled in course '{course.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(enrol)
    return CourseEnrolmentResponse(
        id=str(enrol.id),
        userId=str(enrol.user_id),
        userName=current_user.full_name,
        userEmail=current_user.email,
        courseId=str(course.id),
        courseTitle=course.title,
        courseSlug=course.slug,
        status=enrol.status,  # type: ignore[arg-type]
        enrolledAt=enrol.enrolled_at,
        accessDeadline=access_deadline(db, course, current_user.id),
        completedAt=enrol.completed_at,
        cancelledAt=enrol.cancelled_at,
    )


def list_learner_enrolments(db: Session, *, current_user: User) -> list[CourseEnrolmentResponse]:
    from app.services.progress_service import evaluate_and_sync_course_progress

    rows = (
        db.query(CourseEnrolment, Course)
        .join(Course, CourseEnrolment.course_id == Course.id)
        .filter(CourseEnrolment.user_id == current_user.id, Course.deleted_at.is_(None))
        .order_by(CourseEnrolment.enrolled_at.desc())
        .all()
    )
    results: list[CourseEnrolmentResponse] = []
    for enr, c in rows:
        prog_pct = 0.0
        comp_act = 0
        tot_act = 0
        if enr.status in ("active", "completed"):
            prog = evaluate_and_sync_course_progress(
                db, course_id=c.id, user_id=current_user.id, commit=True
            )
            prog_pct = prog.progressPercentage
            comp_act = prog.completedActivities
            tot_act = prog.totalActivities
        deadline = access_deadline(db, c, current_user.id)
        results.append(
            CourseEnrolmentResponse(
                id=str(enr.id),
                userId=str(enr.user_id),
                userName=current_user.full_name,
                userEmail=current_user.email,
                courseId=str(c.id),
                courseTitle=c.title,
                courseSlug=c.slug,
                status=enr.status,  # type: ignore[arg-type]
                enrolledAt=enr.enrolled_at,
                accessDeadline=deadline,
                accessExpired=access_expired(deadline),
                completedAt=enr.completed_at,
                cancelledAt=enr.cancelled_at,
                progressPercentage=prog_pct,
                completedActivities=comp_act,
                totalActivities=tot_act,
                isCompleted=enr.status == "completed",
            )
        )
    return results


def cancel_learner_enrolment(
    db: Session, *, enrolment_id: uuid.UUID, current_user: User, ip_address: Optional[str]
) -> CourseEnrolmentResponse:
    enrol = (
        db.query(CourseEnrolment)
        .filter(CourseEnrolment.id == enrolment_id, CourseEnrolment.user_id == current_user.id)
        .first()
    )
    if not enrol:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrolment not found.")
    if enrol.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only active course enrolments can be cancelled.",
        )

    course = db.query(Course).filter(Course.id == enrol.course_id).first()
    enrol.status = "cancelled"
    enrol.cancelled_at = utc_now()
    log_lms_audit(
        db,
        actor=current_user,
        action="COURSE_ENROLMENT_CANCELLED",
        entity_type="course_enrolment",
        entity_id=enrol.id,
        details=f"Learner {current_user.username} cancelled enrolment in course {enrol.course_id}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(enrol)
    return CourseEnrolmentResponse(
        id=str(enrol.id),
        userId=str(enrol.user_id),
        userName=current_user.full_name,
        userEmail=current_user.email,
        courseId=str(enrol.course_id),
        courseTitle=course.title if course else "",
        courseSlug=course.slug if course else "",
        status=enrol.status,  # type: ignore[arg-type]
        enrolledAt=enrol.enrolled_at,
        completedAt=enrol.completed_at,
        cancelledAt=enrol.cancelled_at,
    )


def get_learner_lesson_detail(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> LearnerLessonSummaryResponse:
    course = _get_published_eligible_course(db, course_id=course_id, current_user=current_user)
    require_course_access(db, course, current_user.id)
    enrol = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .first()
    )
    if not enrol:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must enrol in this course to access lesson content.",
        )

    row = (
        db.query(CourseLesson, CourseModule)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .options(selectinload(CourseLesson.materials))
        .filter(
            CourseLesson.id == lesson_id,
            CourseModule.course_id == course.id,
            CourseModule.is_published.is_(True),
            CourseLesson.is_published.is_(True),
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    les, _ = row
    mats = [
        to_lesson_material_response(m)
        for m in sorted(les.materials, key=lambda x: (x.sort_order, x.created_at))
        if m.deleted_at is None and m.is_published
    ]
    return LearnerLessonSummaryResponse(
        id=str(les.id),
        moduleId=str(les.module_id),
        title=les.title,
        description=les.description,
        lessonType=les.lesson_type,  # type: ignore[arg-type]
        sequenceOrder=les.sequence_order,
        durationSeconds=les.duration_seconds,
        videoProvider=les.video_provider,
        bunnyVideoId=les.bunny_video_id,
        videoMimeType=les.video_mime_type,
        videoFileSizeBytes=les.video_file_size_bytes,
        videoUploadStatus=les.video_upload_status,
        videoProcessingStatus=les.video_processing_status,
        videoActive=les.video_active,
        videoResolution=les.video_resolution,
        isTranscoded=les.is_transcoded,
        resourceUrl=les.resource_url,
        contentText=les.content_text,
        keyTakeaways=list(les.key_takeaways or []),
        materials=mats,
    )


def _resolve_lesson_material_file(mat: LearningMaterial) -> Path:
    if not mat.storage_key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This material does not have a directly uploaded file.",
        )
    storage = get_storage_provider(mat.storage_provider)
    try:
        return storage.resolve_local_path(storage_key=mat.storage_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded file could not be located in storage.",
        ) from exc


def get_learner_lesson_material_download(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> tuple[LearningMaterial, Path]:
    course = _get_published_eligible_course(db, course_id=course_id, current_user=current_user)
    require_course_access(db, course, current_user.id)
    enrol = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .first()
    )
    if not enrol:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must enrol in this course to download lesson materials.",
        )

    lesson_row = (
        db.query(CourseLesson)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .filter(
            CourseLesson.id == lesson_id,
            CourseModule.course_id == course.id,
            CourseModule.is_published.is_(True),
            CourseLesson.is_published.is_(True),
        )
        .first()
    )
    if not lesson_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id == lesson_id,
            LearningMaterial.subject_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
            LearningMaterial.is_published.is_(True),
        )
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")

    return mat, _resolve_lesson_material_file(mat)


def get_admin_lesson_material_download(
    db: Session, *, material_id: uuid.UUID
) -> tuple[LearningMaterial, Path]:
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id.is_not(None),
            LearningMaterial.subject_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")
    return mat, _resolve_lesson_material_file(mat)


def upload_lesson_video(
    db: Session,
    *,
    lesson_id: uuid.UUID,
    uploaded: ValidatedVideoUpload,
    provider_name: Optional[str],
    duration_seconds: Optional[int],
    allow_forward_seek: Optional[bool] = None,
    actor: User,
    ip_address: Optional[str],
) -> CourseLessonResponse:
    row = (
        db.query(CourseLesson, CourseModule)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .options(selectinload(CourseLesson.materials))
        .filter(CourseLesson.id == lesson_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")
    lesson, mod = row

    from app.models.progress import VideoLessonCompletion

    has_existing_completion = (
        db.query(VideoLessonCompletion.id)
        .filter(
            VideoLessonCompletion.lesson_id == lesson.id,
            VideoLessonCompletion.video_version == (lesson.video_version or 1),
        )
        .first()
        is not None
    )
    is_replacing = bool(
        lesson.video_storage_key or lesson.bunny_video_id or lesson.resource_url or has_existing_completion
    )
    provider = get_video_provider(provider_name)
    previous_key = lesson.video_storage_key
    if previous_key and provider_name == "bunny":
        result = provider.replace_video(
            lesson_id=lesson.id,
            uploaded=uploaded,
            previous_storage_key=lesson.video_storage_key,
            previous_provider_video_id=lesson.bunny_video_id,
        )
    else:
        result = provider.upload_video(lesson_id=lesson.id, uploaded=uploaded)

    if is_replacing:
        lesson.video_version = (lesson.video_version or 1) + 1
    lesson.lesson_type = "video"
    if allow_forward_seek is not None:
        lesson.allow_forward_seek = allow_forward_seek
    lesson.video_provider = result.provider
    lesson.bunny_video_id = result.provider_video_id
    lesson.video_storage_key = result.storage_key
    lesson.video_mime_type = result.mime_type
    lesson.video_file_size_bytes = result.file_size_bytes
    lesson.video_upload_status = result.upload_status
    lesson.video_processing_status = result.processing_status
    lesson.video_active = True
    measured_duration = (
        probe_local_video_duration(result.storage_key)
        if result.provider == "local" and result.storage_key
        else None
    )
    if measured_duration is not None:
        lesson.duration_seconds = measured_duration
    elif duration_seconds is not None and duration_seconds >= 0:
        lesson.duration_seconds = duration_seconds

    try:
        db.commit()
    except Exception:
        db.rollback()
        if result.provider == "local" and result.storage_key:
            video_storage(result.storage_key).delete_file(storage_key=result.storage_key)
        raise
    if previous_key and result.provider == "local" and previous_key.startswith("video_disk/"):
        video_storage(previous_key).delete_file(storage_key=previous_key)
    db.refresh(lesson)
    return to_lesson_response(lesson)


def delete_lesson_video(
    db: Session, *, lesson_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> CourseLessonResponse:
    lesson = (
        db.query(CourseLesson)
        .options(selectinload(CourseLesson.materials))
        .filter(CourseLesson.id == lesson_id)
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course lesson not found.")

    provider = get_video_provider(lesson.video_provider or "local")
    provider.delete_or_deactivate(
        storage_key=lesson.video_storage_key,
        provider_video_id=lesson.bunny_video_id,
    )
    lesson.video_storage_key = None
    lesson.bunny_video_id = None
    lesson.video_mime_type = None
    lesson.video_file_size_bytes = None
    lesson.video_upload_status = "none"
    lesson.video_processing_status = "unconfigured"
    lesson.video_active = False
    lesson.video_version = (lesson.video_version or 1) + 1
    db.commit()
    db.refresh(lesson)
    return to_lesson_response(lesson)


def _get_enrolled_published_lesson(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> CourseLesson:
    course = _get_published_eligible_course(db, course_id=course_id, current_user=current_user)
    require_course_access(db, course, current_user.id)
    enrol = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .first()
    )
    if not enrol:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must enrol in this course to access lesson media.",
        )

    lesson = (
        db.query(CourseLesson)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .filter(
            CourseLesson.id == lesson_id,
            CourseModule.course_id == course.id,
            CourseModule.is_published.is_(True),
            CourseLesson.is_published.is_(True),
        )
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    return lesson


def get_learner_video_playback(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> VideoPlaybackResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    provider_name = lesson.video_provider or "local"
    if provider_name in ("youtube", "html5"):
        return VideoPlaybackResponse(
            allowForwardSeek=lesson.allow_forward_seek,
            lessonId=str(lesson.id),
            provider=provider_name,
            playbackUrl=lesson.resource_url if lesson.video_active else None,
            mimeType=lesson.video_mime_type,
            durationSeconds=lesson.duration_seconds,
            uploadStatus=lesson.video_upload_status,
            processingStatus="ready" if lesson.resource_url else "unconfigured",
            isActive=lesson.video_active and bool(lesson.resource_url),
        )

    provider = get_video_provider(provider_name)
    info = provider.get_playback_info(
        course_id=course_id,
        lesson_id=lesson.id,
        storage_key=lesson.video_storage_key,
        provider_video_id=lesson.bunny_video_id,
        mime_type=lesson.video_mime_type,
        duration_seconds=lesson.duration_seconds,
        upload_status=lesson.video_upload_status,
        processing_status=lesson.video_processing_status,
        is_active=lesson.video_active,
    )
    return VideoPlaybackResponse(
        allowForwardSeek=lesson.allow_forward_seek,
        lessonId=str(lesson.id),
        provider=info.provider,
        playbackUrl=info.playback_url,
        mimeType=info.mime_type,
        durationSeconds=info.duration_seconds,
        uploadStatus=info.upload_status,
        processingStatus=info.processing_status,
        isActive=info.is_active,
    )


def get_learner_video_stream_path(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> tuple[CourseLesson, Path]:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    if not lesson.video_active or not lesson.video_storage_key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active local video file is attached to this lesson.",
        )
    storage = video_storage(lesson.video_storage_key)
    try:
        path = storage.resolve_local_path(storage_key=lesson.video_storage_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Video file could not be located in storage.",
        ) from exc
    return lesson, path


def _extract_docx_sections(file_path: Path, title: str) -> list[DocumentSectionResponse]:
    with zipfile.ZipFile(file_path, "r") as zf:
        if "word/document.xml" not in zf.namelist():
            raise ValueError("Invalid DOCX archive: missing word/document.xml")
        xml_bytes = zf.read("word/document.xml")

    root = ET.fromstring(xml_bytes)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paragraphs: list[str] = []
    for p_el in root.findall(".//w:body/w:p", ns):
        texts = [t.text for t in p_el.findall(".//w:t", ns) if t.text]
        joined = "".join(texts).strip()
        if joined:
            paragraphs.append(joined)

    if not paragraphs:
        paragraphs = ["(Document contains no extractable text paragraphs.)"]

    chunk_size = 8
    sections: list[DocumentSectionResponse] = []
    for idx in range(0, len(paragraphs), chunk_size):
        page_num = (idx // chunk_size) + 1
        sections.append(
            DocumentSectionResponse(
                pageNumber=page_num,
                title=f"{title} — Section {page_num}",
                paragraphs=paragraphs[idx : idx + chunk_size],
            )
        )
    return sections


def get_learner_document_view(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> DocumentViewResponse:
    mat, file_path = get_learner_lesson_material_download(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )
    ext = file_path.suffix.lower()
    base_download = f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/download"

    if ext == ".pdf" or mat.mime_type == "application/pdf":
        total_pages = 1
        try:
            reader = PdfReader(str(file_path))
            total_pages = max(1, len(reader.pages))
        except Exception:
            total_pages = 1
        return DocumentViewResponse(
            materialId=str(mat.id),
            title=mat.title,
            mimeType=mat.mime_type,
            fileType=mat.file_type,
            fileSize=mat.file_size,
            viewerType="pdf",
            previewSupported=True,
            streamUrl=f"{base_download}?inline=true",
            downloadUrl=base_download,
            totalPages=total_pages,
            sections=[],
        )

    if ext == ".docx":
        try:
            sections = _extract_docx_sections(file_path, mat.title)
            return DocumentViewResponse(
                materialId=str(mat.id),
                title=mat.title,
                mimeType=mat.mime_type,
                fileType=mat.file_type,
                fileSize=mat.file_size,
                viewerType="docx_sections",
                previewSupported=True,
                downloadUrl=base_download,
                totalPages=max(1, len(sections)),
                sections=sections,
            )
        except Exception:
            return DocumentViewResponse(
                materialId=str(mat.id),
                title=mat.title,
                mimeType=mat.mime_type,
                fileType=mat.file_type,
                fileSize=mat.file_size,
                viewerType="unsupported",
                previewSupported=False,
                unsupportedReason="Unable to parse this DOCX file for in-browser reading. Please download it to view.",
                downloadUrl=base_download,
            )

    return DocumentViewResponse(
        materialId=str(mat.id),
        title=mat.title,
        mimeType=mat.mime_type,
        fileType=mat.file_type,
        fileSize=mat.file_size,
        viewerType="unsupported",
        previewSupported=False,
        unsupportedReason=f"In-platform preview is not supported for '{ext or mat.file_type}' files. Please download to view.",
        downloadUrl=base_download,
    )
