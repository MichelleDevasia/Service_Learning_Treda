from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_admin_csrf, require_role
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.academic import (
    AcademicProgrammeCreate,
    AcademicProgrammeResponse,
    AcademicProgrammeUpdate,
    AcademicYearCreate,
    AcademicYearResponse,
    AcademicYearUpdate,
    EnrolmentCreateRequest,
    EnrolmentProgressSemesterRequest,
    EnrolmentStatusUpdateRequest,
    LearningMaterialCreate,
    LearningMaterialResponse,
    LearningMaterialUpdate,
    SemesterCreate,
    SemesterResponse,
    SemesterSubjectMapRequest,
    SemesterSubjectMappingResponse,
    SemesterUpdate,
    StudentEnrolmentResponse,
    SubjectChapterCreate,
    SubjectChapterResponse,
    SubjectChapterUpdate,
    SubjectCreate,
    SubjectResponse,
    SubjectUpdate,
)
from app.schemas.auth import MessageResponse
from app.services.video_provider_service import validate_video_upload
from app.services.academic_service import (
    create_academic_year,
    create_chapter,
    create_enrolment,
    create_material,
    create_programme,
    create_semester,
    create_subject,
    delete_chapter,
    get_admin_material_download,
    get_programme_detail,
    list_academic_years,
    list_enrolments,
    list_programme_semesters,
    list_programmes,
    list_semester_subjects,
    list_subject_chapters,
    list_subject_materials,
    list_subjects,
    map_subject_to_semester,
    progress_enrolment_semester,
    soft_delete_material,
    soft_delete_programme,
    soft_delete_subject,
    unmap_subject_from_semester,
    update_academic_year,
    update_chapter,
    update_enrolment_status,
    update_material,
    update_programme,
    update_semester,
    update_subject,
    upload_subject_material,
)
from app.services.storage_service import validate_academic_upload

router = APIRouter(prefix="/admin/academic", tags=["Admin Academic Management"])


# ==================== PROGRAMMES ====================


@router.get("/programmes", response_model=list[AcademicProgrammeResponse])
def admin_list_programmes(
    include_inactive: bool = Query(default=True),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_programmes(db, include_inactive=include_inactive)


@router.post("/programmes", response_model=AcademicProgrammeResponse, status_code=status.HTTP_201_CREATED)
def admin_create_programme(
    payload: AcademicProgrammeCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_programme(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.get("/programmes/{programme_id}", response_model=AcademicProgrammeResponse)
def admin_get_programme(
    programme_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return get_programme_detail(db, programme_id=programme_id)


@router.patch("/programmes/{programme_id}", response_model=AcademicProgrammeResponse)
def admin_update_programme(
    programme_id: uuid.UUID,
    payload: AcademicProgrammeUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_programme(
        db, programme_id=programme_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/programmes/{programme_id}", response_model=MessageResponse)
def admin_delete_programme(
    programme_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    soft_delete_programme(
        db, programme_id=programme_id, actor=actor, ip_address=get_client_ip(request)
    )
    return MessageResponse(message="Academic programme deleted.")


# ==================== ACADEMIC YEARS ====================


@router.get("/years", response_model=list[AcademicYearResponse])
def admin_list_academic_years(
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_academic_years(db)


@router.post("/years", response_model=AcademicYearResponse, status_code=status.HTTP_201_CREATED)
def admin_create_academic_year(
    payload: AcademicYearCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_academic_year(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.patch("/years/{year_id}", response_model=AcademicYearResponse)
def admin_update_academic_year(
    year_id: uuid.UUID,
    payload: AcademicYearUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_academic_year(
        db, year_id=year_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


# ==================== SEMESTERS ====================


@router.get("/programmes/{programme_id}/semesters", response_model=list[SemesterResponse])
def admin_list_semesters(
    programme_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_programme_semesters(db, programme_id=programme_id)


@router.post(
    "/programmes/{programme_id}/semesters",
    response_model=SemesterResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_semester(
    programme_id: uuid.UUID,
    payload: SemesterCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_semester(
        db, programme_id=programme_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.patch("/semesters/{semester_id}", response_model=SemesterResponse)
def admin_update_semester(
    semester_id: uuid.UUID,
    payload: SemesterUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_semester(
        db, semester_id=semester_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


# ==================== SUBJECTS & SEMESTER MAPPINGS ====================


@router.get("/subjects", response_model=list[SubjectResponse])
def admin_list_subjects(
    include_inactive: bool = Query(default=True),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_subjects(db, include_inactive=include_inactive)


@router.post("/subjects", response_model=SubjectResponse, status_code=status.HTTP_201_CREATED)
def admin_create_subject(
    payload: SubjectCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_subject(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.patch("/subjects/{subject_id}", response_model=SubjectResponse)
def admin_update_subject(
    subject_id: uuid.UUID,
    payload: SubjectUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_subject(
        db, subject_id=subject_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/subjects/{subject_id}", response_model=MessageResponse)
def admin_delete_subject(
    subject_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    soft_delete_subject(db, subject_id=subject_id, actor=actor, ip_address=get_client_ip(request))
    return MessageResponse(message="Subject deleted.")


@router.get("/semesters/{semester_id}/subjects", response_model=list[SemesterSubjectMappingResponse])
def admin_list_semester_subjects(
    semester_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_semester_subjects(db, semester_id=semester_id)


@router.post(
    "/semesters/{semester_id}/subjects",
    response_model=SemesterSubjectMappingResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_map_semester_subject(
    semester_id: uuid.UUID,
    payload: SemesterSubjectMapRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return map_subject_to_semester(
        db, semester_id=semester_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/semesters/{semester_id}/subjects/{subject_id}", response_model=MessageResponse)
def admin_unmap_semester_subject(
    semester_id: uuid.UUID,
    subject_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    unmap_subject_from_semester(
        db, semester_id=semester_id, subject_id=subject_id, actor=actor, ip_address=get_client_ip(request)
    )
    return MessageResponse(message="Subject removed from semester.")


# ==================== CHAPTERS & LEARNING MATERIALS ====================


@router.get("/subjects/{subject_id}/chapters", response_model=list[SubjectChapterResponse])
def admin_list_chapters(
    subject_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_subject_chapters(db, subject_id=subject_id)


@router.post(
    "/subjects/{subject_id}/chapters",
    response_model=SubjectChapterResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_chapter(
    subject_id: uuid.UUID,
    payload: SubjectChapterCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_chapter(
        db, subject_id=subject_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.patch("/chapters/{chapter_id}", response_model=SubjectChapterResponse)
def admin_update_chapter(
    chapter_id: uuid.UUID,
    payload: SubjectChapterUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_chapter(
        db, chapter_id=chapter_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/chapters/{chapter_id}", response_model=MessageResponse)
def admin_delete_chapter(
    chapter_id: uuid.UUID,
    request: Request,
    detach_materials: bool = Query(default=False),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    delete_chapter(
        db,
        chapter_id=chapter_id,
        detach_materials=detach_materials,
        actor=actor,
        ip_address=get_client_ip(request),
    )
    return MessageResponse(message="Chapter deleted.")


@router.get("/subjects/{subject_id}/materials", response_model=list[LearningMaterialResponse])
def admin_list_materials(
    subject_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_subject_materials(db, subject_id=subject_id, published_only=False)


@router.post(
    "/subjects/{subject_id}/materials",
    response_model=LearningMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_material(
    subject_id: uuid.UUID,
    payload: LearningMaterialCreate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_material(
        db, subject_id=subject_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.post(
    "/subjects/{subject_id}/materials/upload",
    response_model=LearningMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def admin_upload_material(
    subject_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(...),
    folder: str = Form(...),
    allowForwardSeek: bool = Form(False),
    replaceVideoId: Optional[uuid.UUID] = Form(None),
    description: Optional[str] = Form(default=None),
    fileType: Optional[str] = Form(default=None),
    chapterId: Optional[str] = Form(default=None),
    isPublished: bool = Form(default=True),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    validated = (await validate_video_upload(file) if folder.strip().lower() == "videos"
                 else await validate_academic_upload(file))
    return upload_subject_material(
        db,
        subject_id=subject_id,
        title=title,
        description=description,
        folder=folder,
        file_type=fileType,
        chapter_id=chapterId,
        is_published=isPublished,
        uploaded=validated,
        allow_forward_seek=allowForwardSeek,
        replace_video_id=replaceVideoId,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.get("/materials/{material_id}/download")
def admin_download_material(
    material_id: uuid.UUID,
    inline: bool = Query(default=False),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    mat, file_path = get_admin_material_download(db, material_id=material_id)
    return FileResponse(
        path=file_path,
        media_type=mat.mime_type or "application/octet-stream",
        filename=mat.original_filename or "document",
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.patch("/materials/{material_id}", response_model=LearningMaterialResponse)
def admin_update_material(
    material_id: uuid.UUID,
    payload: LearningMaterialUpdate,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_material(
        db, material_id=material_id, payload=payload, actor=actor, ip_address=get_client_ip(request)
    )


@router.delete("/materials/{material_id}", response_model=MessageResponse)
def admin_delete_material(
    material_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    soft_delete_material(
        db, material_id=material_id, actor=actor, ip_address=get_client_ip(request)
    )
    return MessageResponse(message="Learning material deleted.")


# ==================== STUDENT ENROLMENTS ====================


@router.get("/enrolments", response_model=list[StudentEnrolmentResponse])
def admin_list_enrolments(
    student_user_id: Optional[uuid.UUID] = Query(default=None),
    programme_id: Optional[uuid.UUID] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_enrolments(
        db,
        student_user_id=student_user_id,
        programme_id=programme_id,
        enrolment_status=status_filter,
    )


@router.post("/enrolments", response_model=StudentEnrolmentResponse, status_code=status.HTTP_201_CREATED)
def admin_create_enrolment(
    payload: EnrolmentCreateRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return create_enrolment(db, payload=payload, actor=actor, ip_address=get_client_ip(request))


@router.patch("/enrolments/{enrolment_id}/semester", response_model=StudentEnrolmentResponse)
def admin_progress_enrolment_semester(
    enrolment_id: uuid.UUID,
    payload: EnrolmentProgressSemesterRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return progress_enrolment_semester(
        db,
        enrolment_id=enrolment_id,
        payload=payload,
        actor=actor,
        ip_address=get_client_ip(request),
    )


@router.patch("/enrolments/{enrolment_id}/status", response_model=StudentEnrolmentResponse)
def admin_update_enrolment_status(
    enrolment_id: uuid.UUID,
    payload: EnrolmentStatusUpdateRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    return update_enrolment_status(
        db,
        enrolment_id=enrolment_id,
        new_status=payload.status,
        actor=actor,
        ip_address=get_client_ip(request),
    )
