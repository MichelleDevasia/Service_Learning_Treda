from pathlib import Path
import uuid
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.services.storage_service import ValidatedUpload, get_storage_provider
from app.models.academic import (
    AcademicProgramme,
    AcademicYear,
    LearningMaterial,
    ProgrammeSemesterSubject,
    Semester,
    StudentAcademicEnrolment,
    Subject,
    SubjectChapter,
)
from app.models.audit import LmsAuditLog
from app.models.user import StudentProfile, User
from app.schemas.academic import (
    AcademicProgrammeCreate,
    AcademicProgrammeResponse,
    AcademicProgrammeUpdate,
    AcademicYearCreate,
    AcademicYearResponse,
    AcademicYearUpdate,
    EnrolmentCreateRequest,
    EnrolmentProgressSemesterRequest,
    LearningMaterialCreate,
    LearningMaterialResponse,
    LearningMaterialUpdate,
    SemesterCreate,
    SemesterResponse,
    SemesterSubjectMapRequest,
    SemesterSubjectMappingResponse,
    SemesterUpdate,
    StudentEnrolmentDetailResponse,
    StudentEnrolmentResponse,
    StudentSubjectDetailResponse,
    StudentSubjectSummaryResponse,
    SubjectChapterCreate,
    SubjectChapterResponse,
    SubjectChapterUpdate,
    SubjectCreate,
    SubjectResponse,
    SubjectUpdate,
)


def log_lms_audit(
    db: Session,
    *,
    actor: User,
    action: str,
    entity_type: str,
    entity_id: Optional[uuid.UUID],
    details: str,
    metadata_json: Optional[dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> None:
    db.add(
        LmsAuditLog(
            actor_user_id=actor.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details,
            metadata_json=metadata_json,
            ip_address=ip_address,
        )
    )


def _parse_uuid(value: str, label: str = "ID") -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid {label} format."
        ) from exc


# ==================== MAPPERS ====================


def to_programme_response(p: AcademicProgramme) -> AcademicProgrammeResponse:
    return AcademicProgrammeResponse(
        id=str(p.id),
        code=p.code,
        name=p.name,
        department=p.department,
        degreeType=p.degree_type,
        durationLabel=p.duration_label,
        totalSemesters=p.total_semesters,
        description=p.description,
        isActive=p.is_active,
        createdAt=p.created_at,
        updatedAt=p.updated_at,
    )


def to_year_response(y: AcademicYear) -> AcademicYearResponse:
    return AcademicYearResponse(
        id=str(y.id),
        label=y.label,
        startDate=y.start_date,
        endDate=y.end_date,
        isCurrent=y.is_current,
        isActive=y.is_active,
        createdAt=y.created_at,
        updatedAt=y.updated_at,
    )


def to_semester_response(s: Semester) -> SemesterResponse:
    return SemesterResponse(
        id=str(s.id),
        programmeId=str(s.programme_id),
        semesterNumber=s.semester_number,
        name=s.name,
        isActive=s.is_active,
        createdAt=s.created_at,
        updatedAt=s.updated_at,
    )


def to_subject_response(subj: Subject) -> SubjectResponse:
    return SubjectResponse(
        id=str(subj.id),
        code=subj.code,
        name=subj.name,
        credits=subj.credits,
        hours=subj.hours,
        facultyUserId=str(subj.faculty_user_id) if subj.faculty_user_id else None,
        facultyName=subj.faculty_name,
        facultyRole=subj.faculty_role,
        description=subj.description,
        colorAccent=subj.color_accent,
        mindMapTopics=list(subj.mind_map_topics or []),
        isActive=subj.is_active,
        createdAt=subj.created_at,
        updatedAt=subj.updated_at,
    )


def to_chapter_response(ch: SubjectChapter) -> SubjectChapterResponse:
    return SubjectChapterResponse(
        id=str(ch.id),
        subjectId=str(ch.subject_id),
        chapterNumber=ch.chapter_number,
        title=ch.title,
        description=ch.description,
        recommendedHours=ch.recommended_hours,
        topics=list(ch.topics or []),
        learningOutcomes=list(ch.learning_outcomes or []),
        sortOrder=ch.sort_order,
    )


def academic_videos(db, subject_id, user_id):
    from app.models.progress import AcademicVideoProgress
    from app.services.video_policy_service import mandatory_watch

    done = db.query(AcademicVideoProgress).filter(
        AcademicVideoProgress.user_id == user_id,
        AcademicVideoProgress.material_id == LearningMaterial.id,
        AcademicVideoProgress.content_version == LearningMaterial.content_version,
        AcademicVideoProgress.completed_at.isnot(None),
    ).exists()
    rows = db.query(LearningMaterial, done).filter(
        LearningMaterial.subject_id == subject_id,
        LearningMaterial.lesson_id.is_(None),
        LearningMaterial.is_published.is_(True),
        LearningMaterial.deleted_at.is_(None),
        LearningMaterial.material_type == "video",
    ).order_by(LearningMaterial.sort_order, LearningMaterial.created_at, LearningMaterial.id).all()
    mandatory = mandatory_watch(db)
    locked = False
    result = {}
    for item, completed in rows:
        result[item.id] = (item, completed, locked)
        locked = locked or (mandatory and not completed)
    return result


def student_video(db, user_id, material_id):
    mat = db.get(LearningMaterial, material_id)
    if not mat or not mat.subject_id:
        raise HTTPException(404, "Video not found.")
    _verify_student_subject_access(db, student_user_id=user_id, subject_id=mat.subject_id)
    video = academic_videos(db, mat.subject_id, user_id).get(material_id)
    if not video:
        raise HTTPException(404, "Video not found.")
    if video[2]:
        raise HTTPException(403, "Finish the preceding video first.")
    return mat


def to_material_response(m: LearningMaterial) -> LearningMaterialResponse:
    return LearningMaterialResponse(
        id=str(m.id),
        subjectId=str(m.subject_id),
        chapterId=str(m.chapter_id) if m.chapter_id else None,
        materialType=m.material_type,  # type: ignore[arg-type]
        title=m.title,
        description=m.description,
        contentVersion=m.content_version or 1,
        fileUrl=m.file_url,
        videoProvider=m.video_provider,
        bunnyVideoId=m.bunny_video_id,
        durationSeconds=m.duration_seconds,
        fileType=m.file_type,
        fileSize=m.file_size,
        storageProvider=m.storage_provider,
        originalFilename=m.original_filename,
        mimeType=m.mime_type,
        fileSizeBytes=m.file_size_bytes,
        folder=m.folder,
        languageCode=m.language_code,
        keyTakeaways=list(m.key_takeaways or []),
        metadataJson=dict(m.metadata_json or {}),
        sortOrder=m.sort_order,
        isPublished=m.is_published,
        createdAt=m.created_at,
    )


def to_enrolment_response(db: Session, e: StudentAcademicEnrolment) -> StudentEnrolmentResponse:
    student_profile = (
        db.query(StudentProfile).filter(StudentProfile.user_id == e.student_user_id).first()
    )
    user = db.query(User).filter(User.id == e.student_user_id).first()
    programme = db.query(AcademicProgramme).filter(AcademicProgramme.id == e.programme_id).first()
    year = db.query(AcademicYear).filter(AcademicYear.id == e.academic_year_id).first()
    semester = db.query(Semester).filter(Semester.id == e.current_semester_id).first()

    return StudentEnrolmentResponse(
        id=str(e.id),
        studentUserId=str(e.student_user_id),
        studentName=user.full_name if user else "Unknown Student",
        studentIdentifier=student_profile.student_id if student_profile else "",
        programmeId=str(e.programme_id),
        programmeCode=programme.code if programme else "",
        programmeName=programme.name if programme else "",
        academicYearId=str(e.academic_year_id),
        academicYearLabel=year.label if year else "",
        currentSemesterId=str(e.current_semester_id),
        currentSemesterNumber=semester.semester_number if semester else 0,
        currentSemesterName=semester.name if semester else "",
        status=e.status,  # type: ignore[arg-type]
        enrolledAt=e.enrolled_at,
        completedAt=e.completed_at,
    )


# ==================== PROGRAMMES ====================


def list_programmes(db: Session, *, include_inactive: bool = True) -> list[AcademicProgrammeResponse]:
    q = db.query(AcademicProgramme).filter(AcademicProgramme.deleted_at.is_(None))
    if not include_inactive:
        q = q.filter(AcademicProgramme.is_active.is_(True))
    return [to_programme_response(p) for p in q.order_by(AcademicProgramme.code.asc()).all()]


def get_programme_detail(db: Session, *, programme_id: uuid.UUID) -> AcademicProgrammeResponse:
    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == programme_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic programme not found.")
    return to_programme_response(prog)


def create_programme(
    db: Session, *, payload: AcademicProgrammeCreate, actor: User, ip_address: Optional[str]
) -> AcademicProgrammeResponse:
    code = payload.code.strip().upper()
    if db.query(AcademicProgramme).filter(AcademicProgramme.code == code).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Academic programme with code '{code}' already exists.",
        )

    prog = AcademicProgramme(
        code=code,
        name=payload.name.strip(),
        department=payload.department.strip(),
        degree_type=payload.degreeType.strip(),
        duration_label=payload.durationLabel.strip() if payload.durationLabel else None,
        total_semesters=payload.totalSemesters,
        description=payload.description,
        is_active=payload.isActive,
    )
    db.add(prog)
    db.flush()

    if payload.autoCreateSemesters:
        for sem_num in range(1, prog.total_semesters + 1):
            db.add(
                Semester(
                    programme_id=prog.id,
                    semester_number=sem_num,
                    name=f"Semester {sem_num}",
                    is_active=True,
                )
            )

    log_lms_audit(
        db,
        actor=actor,
        action="PROGRAMME_CREATED",
        entity_type="academic_programme",
        entity_id=prog.id,
        details=f"Created academic programme {prog.code} ({prog.name}) with {prog.total_semesters} semesters.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(prog)
    return to_programme_response(prog)


def update_programme(
    db: Session,
    *,
    programme_id: uuid.UUID,
    payload: AcademicProgrammeUpdate,
    actor: User,
    ip_address: Optional[str],
) -> AcademicProgrammeResponse:
    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == programme_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic programme not found.")

    if payload.totalSemesters is not None:
        max_sem = (
            db.query(func.max(Semester.semester_number))
            .filter(Semester.programme_id == prog.id)
            .scalar()
        )
        if max_sem and payload.totalSemesters < max_sem:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot reduce totalSemesters below existing semester {max_sem}.",
            )
        prog.total_semesters = payload.totalSemesters
        existing_nums = {
            row[0]
            for row in db.query(Semester.semester_number).filter(Semester.programme_id == prog.id).all()
        }
        for sem_num in range(1, payload.totalSemesters + 1):
            if sem_num not in existing_nums:
                db.add(
                    Semester(
                        programme_id=prog.id,
                        semester_number=sem_num,
                        name=f"Semester {sem_num}",
                        is_active=True,
                    )
                )

    if payload.name is not None:
        prog.name = payload.name.strip()
    if payload.department is not None:
        prog.department = payload.department.strip()
    if payload.degreeType is not None:
        prog.degree_type = payload.degreeType.strip()
    if payload.durationLabel is not None:
        prog.duration_label = payload.durationLabel.strip() or None
    if payload.description is not None:
        prog.description = payload.description
    if payload.isActive is not None:
        prog.is_active = payload.isActive

    log_lms_audit(
        db,
        actor=actor,
        action="PROGRAMME_UPDATED",
        entity_type="academic_programme",
        entity_id=prog.id,
        details=f"Updated academic programme {prog.code}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(prog)
    return to_programme_response(prog)


def soft_delete_programme(
    db: Session, *, programme_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == programme_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic programme not found.")

    active_enrolment = (
        db.query(StudentAcademicEnrolment)
        .filter(
            StudentAcademicEnrolment.programme_id == prog.id,
            StudentAcademicEnrolment.status == "active",
        )
        .first()
    )
    if active_enrolment:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a programme that still has active student enrolments.",
        )

    mapped_subject = (
        db.query(ProgrammeSemesterSubject.id)
        .join(Semester, ProgrammeSemesterSubject.semester_id == Semester.id)
        .filter(Semester.programme_id == prog.id)
        .first()
    )
    if mapped_subject:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a programme with mapped subjects. Deactivate the programme instead.",
        )

    prog.is_active = False
    prog.deleted_at = utc_now()
    log_lms_audit(
        db,
        actor=actor,
        action="PROGRAMME_DELETED",
        entity_type="academic_programme",
        entity_id=prog.id,
        details=f"Soft-deleted academic programme {prog.code}.",
        ip_address=ip_address,
    )
    db.commit()


# ==================== ACADEMIC YEARS ====================


def list_academic_years(db: Session) -> list[AcademicYearResponse]:
    rows = db.query(AcademicYear).order_by(AcademicYear.is_current.desc(), AcademicYear.label.desc()).all()
    return [to_year_response(y) for y in rows]


def create_academic_year(
    db: Session, *, payload: AcademicYearCreate, actor: User, ip_address: Optional[str]
) -> AcademicYearResponse:
    label = payload.label.strip()
    if db.query(AcademicYear).filter(AcademicYear.label == label).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Academic year '{label}' already exists.",
        )

    if payload.isCurrent:
        db.query(AcademicYear).filter(AcademicYear.is_current.is_(True)).update({"is_current": False})
        db.flush()

    year = AcademicYear(
        label=label,
        start_date=payload.startDate,
        end_date=payload.endDate,
        is_current=payload.isCurrent,
        is_active=payload.isActive,
    )
    db.add(year)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="ACADEMIC_YEAR_CREATED",
        entity_type="academic_year",
        entity_id=year.id,
        details=f"Created academic year {year.label} (is_current={year.is_current}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(year)
    return to_year_response(year)


def update_academic_year(
    db: Session,
    *,
    year_id: uuid.UUID,
    payload: AcademicYearUpdate,
    actor: User,
    ip_address: Optional[str],
) -> AcademicYearResponse:
    year = db.query(AcademicYear).filter(AcademicYear.id == year_id).first()
    if not year:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic year not found.")

    new_start = payload.startDate if payload.startDate is not None else year.start_date
    new_end = payload.endDate if payload.endDate is not None else year.end_date
    if new_start and new_end and new_end <= new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="endDate must be after startDate."
        )

    new_active = payload.isActive if payload.isActive is not None else year.is_active
    new_current = payload.isCurrent if payload.isCurrent is not None else year.is_current
    if new_current and not new_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An inactive academic year cannot be marked as current.",
        )

    if payload.label is not None:
        new_label = payload.label.strip()
        conflict = (
            db.query(AcademicYear)
            .filter(AcademicYear.label == new_label, AcademicYear.id != year.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Academic year '{new_label}' already exists.",
            )
        year.label = new_label

    if payload.isCurrent is True and not year.is_current:
        db.query(AcademicYear).filter(
            AcademicYear.is_current.is_(True), AcademicYear.id != year.id
        ).update({"is_current": False})
        db.flush()

    year.start_date = new_start
    year.end_date = new_end
    year.is_active = new_active
    year.is_current = new_current

    log_lms_audit(
        db,
        actor=actor,
        action="ACADEMIC_YEAR_UPDATED",
        entity_type="academic_year",
        entity_id=year.id,
        details=f"Updated academic year {year.label} (is_current={year.is_current}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(year)
    return to_year_response(year)


# ==================== SEMESTERS ====================


def list_programme_semesters(db: Session, *, programme_id: uuid.UUID) -> list[SemesterResponse]:
    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == programme_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic programme not found.")
    rows = (
        db.query(Semester)
        .filter(Semester.programme_id == programme_id)
        .order_by(Semester.semester_number.asc())
        .all()
    )
    return [to_semester_response(s) for s in rows]


def create_semester(
    db: Session,
    *,
    programme_id: uuid.UUID,
    payload: SemesterCreate,
    actor: User,
    ip_address: Optional[str],
) -> SemesterResponse:
    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == programme_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic programme not found.")

    if payload.semesterNumber > prog.total_semesters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Semester number {payload.semesterNumber} exceeds programme totalSemesters ({prog.total_semesters}).",
        )

    existing = (
        db.query(Semester)
        .filter(
            Semester.programme_id == programme_id,
            Semester.semester_number == payload.semesterNumber,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Semester {payload.semesterNumber} already exists for programme {prog.code}.",
        )

    sem = Semester(
        programme_id=programme_id,
        semester_number=payload.semesterNumber,
        name=payload.name.strip(),
        is_active=payload.isActive,
    )
    db.add(sem)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="SEMESTER_CREATED",
        entity_type="semester",
        entity_id=sem.id,
        details=f"Created {sem.name} (#{sem.semester_number}) for programme {prog.code}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(sem)
    return to_semester_response(sem)


def update_semester(
    db: Session,
    *,
    semester_id: uuid.UUID,
    payload: SemesterUpdate,
    actor: User,
    ip_address: Optional[str],
) -> SemesterResponse:
    sem = db.query(Semester).filter(Semester.id == semester_id).first()
    if not sem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Semester not found.")

    if payload.name is not None:
        sem.name = payload.name.strip()
    if payload.isActive is not None:
        sem.is_active = payload.isActive

    log_lms_audit(
        db,
        actor=actor,
        action="SEMESTER_UPDATED",
        entity_type="semester",
        entity_id=sem.id,
        details=f"Updated semester {sem.name}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(sem)
    return to_semester_response(sem)


# ==================== SUBJECTS & MAPPINGS ====================


def list_subjects(db: Session, *, include_inactive: bool = True) -> list[SubjectResponse]:
    q = db.query(Subject).filter(Subject.deleted_at.is_(None))
    if not include_inactive:
        q = q.filter(Subject.is_active.is_(True))
    return [to_subject_response(s) for s in q.order_by(Subject.code.asc()).all()]


def create_subject(
    db: Session, *, payload: SubjectCreate, actor: User, ip_address: Optional[str]
) -> SubjectResponse:
    code = payload.code.strip().upper()
    if db.query(Subject).filter(Subject.code == code).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Subject with code '{code}' already exists.",
        )

    faculty_uid = _parse_uuid(payload.facultyUserId, "facultyUserId") if payload.facultyUserId else None
    if faculty_uid and not db.query(User).filter(User.id == faculty_uid).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Faculty user not found.")

    subj = Subject(
        code=code,
        name=payload.name.strip(),
        credits=payload.credits,
        hours=payload.hours,
        faculty_user_id=faculty_uid,
        faculty_name=payload.facultyName.strip() if payload.facultyName else None,
        faculty_role=payload.facultyRole.strip() if payload.facultyRole else None,
        description=payload.description,
        color_accent=payload.colorAccent,
        mind_map_topics=payload.mindMapTopics,
        is_active=payload.isActive,
    )
    db.add(subj)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="SUBJECT_CREATED",
        entity_type="subject",
        entity_id=subj.id,
        details=f"Created subject {subj.code} ({subj.name}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(subj)
    return to_subject_response(subj)


def update_subject(
    db: Session,
    *,
    subject_id: uuid.UUID,
    payload: SubjectUpdate,
    actor: User,
    ip_address: Optional[str],
) -> SubjectResponse:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    if payload.name is not None:
        subj.name = payload.name.strip()
    if payload.credits is not None:
        subj.credits = payload.credits
    if payload.hours is not None:
        subj.hours = payload.hours
    if payload.facultyUserId is not None:
        faculty_uid = _parse_uuid(payload.facultyUserId, "facultyUserId") if payload.facultyUserId else None
        if faculty_uid and not db.query(User).filter(User.id == faculty_uid).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Faculty user not found.")
        subj.faculty_user_id = faculty_uid
    if payload.facultyName is not None:
        subj.faculty_name = payload.facultyName.strip() or None
    if payload.facultyRole is not None:
        subj.faculty_role = payload.facultyRole.strip() or None
    if payload.description is not None:
        subj.description = payload.description
    if payload.colorAccent is not None:
        subj.color_accent = payload.colorAccent
    if payload.mindMapTopics is not None:
        subj.mind_map_topics = payload.mindMapTopics
    if payload.isActive is not None:
        subj.is_active = payload.isActive

    log_lms_audit(
        db,
        actor=actor,
        action="SUBJECT_UPDATED",
        entity_type="subject",
        entity_id=subj.id,
        details=f"Updated subject {subj.code}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(subj)
    return to_subject_response(subj)


def soft_delete_subject(
    db: Session, *, subject_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    subj.is_active = False
    subj.deleted_at = utc_now()
    log_lms_audit(
        db,
        actor=actor,
        action="SUBJECT_DELETED",
        entity_type="subject",
        entity_id=subj.id,
        details=f"Soft-deleted subject {subj.code}.",
        ip_address=ip_address,
    )
    db.commit()


def list_semester_subjects(db: Session, *, semester_id: uuid.UUID) -> list[SemesterSubjectMappingResponse]:
    sem = db.query(Semester).filter(Semester.id == semester_id).first()
    if not sem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Semester not found.")

    rows = (
        db.query(ProgrammeSemesterSubject, Subject)
        .join(Subject, ProgrammeSemesterSubject.subject_id == Subject.id)
        .filter(
            ProgrammeSemesterSubject.semester_id == semester_id,
            Subject.deleted_at.is_(None),
        )
        .order_by(ProgrammeSemesterSubject.sort_order.asc(), Subject.code.asc())
        .all()
    )
    return [
        SemesterSubjectMappingResponse(
            id=str(mapping.id),
            semesterId=str(mapping.semester_id),
            subjectId=str(mapping.subject_id),
            subjectCode=subj.code,
            subjectName=subj.name,
            isElective=mapping.is_elective,
            sortOrder=mapping.sort_order,
        )
        for mapping, subj in rows
    ]


def map_subject_to_semester(
    db: Session,
    *,
    semester_id: uuid.UUID,
    payload: SemesterSubjectMapRequest,
    actor: User,
    ip_address: Optional[str],
) -> SemesterSubjectMappingResponse:
    sem = db.query(Semester).filter(Semester.id == semester_id).first()
    if not sem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Semester not found.")

    subj_id = _parse_uuid(payload.subjectId, "subjectId")
    subj = db.query(Subject).filter(Subject.id == subj_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    existing = (
        db.query(ProgrammeSemesterSubject)
        .filter(
            ProgrammeSemesterSubject.semester_id == semester_id,
            ProgrammeSemesterSubject.subject_id == subj_id,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Subject is already mapped to this semester.",
        )

    mapping = ProgrammeSemesterSubject(
        semester_id=semester_id,
        subject_id=subj_id,
        is_elective=payload.isElective,
        sort_order=payload.sortOrder,
    )
    db.add(mapping)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="SEMESTER_SUBJECT_MAPPED",
        entity_type="programme_semester_subject",
        entity_id=mapping.id,
        details=f"Mapped subject {subj.code} to semester {sem.name}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mapping)
    return SemesterSubjectMappingResponse(
        id=str(mapping.id),
        semesterId=str(mapping.semester_id),
        subjectId=str(mapping.subject_id),
        subjectCode=subj.code,
        subjectName=subj.name,
        isElective=mapping.is_elective,
        sortOrder=mapping.sort_order,
    )


def unmap_subject_from_semester(
    db: Session,
    *,
    semester_id: uuid.UUID,
    subject_id: uuid.UUID,
    actor: User,
    ip_address: Optional[str],
) -> None:
    mapping = (
        db.query(ProgrammeSemesterSubject)
        .filter(
            ProgrammeSemesterSubject.semester_id == semester_id,
            ProgrammeSemesterSubject.subject_id == subject_id,
        )
        .first()
    )
    if not mapping:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Semester-subject mapping not found.")

    db.delete(mapping)
    log_lms_audit(
        db,
        actor=actor,
        action="SEMESTER_SUBJECT_UNMAPPED",
        entity_type="programme_semester_subject",
        entity_id=mapping.id,
        details=f"Removed subject {subject_id} from semester {semester_id}.",
        ip_address=ip_address,
    )
    db.commit()


# ==================== CHAPTERS & MATERIALS ====================


def list_subject_chapters(db: Session, *, subject_id: uuid.UUID) -> list[SubjectChapterResponse]:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")
    rows = (
        db.query(SubjectChapter)
        .filter(SubjectChapter.subject_id == subject_id)
        .order_by(SubjectChapter.chapter_number.asc())
        .all()
    )
    return [to_chapter_response(c) for c in rows]


def create_chapter(
    db: Session,
    *,
    subject_id: uuid.UUID,
    payload: SubjectChapterCreate,
    actor: User,
    ip_address: Optional[str],
) -> SubjectChapterResponse:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    conflict = (
        db.query(SubjectChapter)
        .filter(
            SubjectChapter.subject_id == subject_id,
            SubjectChapter.chapter_number == payload.chapterNumber,
        )
        .first()
    )
    if conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Chapter {payload.chapterNumber} already exists for subject {subj.code}.",
        )

    ch = SubjectChapter(
        subject_id=subject_id,
        chapter_number=payload.chapterNumber,
        title=payload.title.strip(),
        description=payload.description,
        recommended_hours=payload.recommendedHours,
        topics=payload.topics,
        learning_outcomes=payload.learningOutcomes,
        sort_order=payload.sortOrder,
    )
    db.add(ch)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="CHAPTER_CREATED",
        entity_type="subject_chapter",
        entity_id=ch.id,
        details=f"Created chapter {ch.chapter_number} ({ch.title}) for {subj.code}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(ch)
    return to_chapter_response(ch)


def update_chapter(
    db: Session,
    *,
    chapter_id: uuid.UUID,
    payload: SubjectChapterUpdate,
    actor: User,
    ip_address: Optional[str],
) -> SubjectChapterResponse:
    ch = db.query(SubjectChapter).filter(SubjectChapter.id == chapter_id).first()
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    if payload.title is not None:
        ch.title = payload.title.strip()
    if payload.description is not None:
        ch.description = payload.description
    if "recommendedHours" in payload.model_fields_set:
        ch.recommended_hours = payload.recommendedHours
    if payload.topics is not None:
        ch.topics = payload.topics
    if payload.learningOutcomes is not None:
        ch.learning_outcomes = payload.learningOutcomes
    if payload.sortOrder is not None:
        ch.sort_order = payload.sortOrder

    log_lms_audit(
        db,
        actor=actor,
        action="CHAPTER_UPDATED",
        entity_type="subject_chapter",
        entity_id=ch.id,
        details=f"Updated chapter {ch.chapter_number} ({ch.title}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(ch)
    return to_chapter_response(ch)


def delete_chapter(
    db: Session,
    *,
    chapter_id: uuid.UUID,
    detach_materials: bool,
    actor: User,
    ip_address: Optional[str],
) -> None:
    ch = db.query(SubjectChapter).filter(SubjectChapter.id == chapter_id).first()
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    attached_count = (
        db.query(LearningMaterial).filter(LearningMaterial.chapter_id == ch.id).count()
    )
    if attached_count > 0:
        if not detach_materials:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot delete chapter with {attached_count} attached material(s). "
                    "Pass detach_materials=true to unlink materials before deleting."
                ),
            )
        db.query(LearningMaterial).filter(LearningMaterial.chapter_id == ch.id).update(
            {"chapter_id": None}
        )
        db.flush()

    db.delete(ch)
    log_lms_audit(
        db,
        actor=actor,
        action="CHAPTER_DELETED",
        entity_type="subject_chapter",
        entity_id=ch.id,
        details=f"Deleted chapter {ch.chapter_number} (detached_materials={detach_materials}).",
        ip_address=ip_address,
    )
    db.commit()


def list_subject_materials(
    db: Session, *, subject_id: uuid.UUID, published_only: bool = False
) -> list[LearningMaterialResponse]:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    q = db.query(LearningMaterial).filter(
        LearningMaterial.subject_id == subject_id, LearningMaterial.deleted_at.is_(None)
    )
    if published_only:
        q = q.filter(LearningMaterial.is_published.is_(True))
    rows = q.order_by(LearningMaterial.sort_order.asc(), LearningMaterial.created_at.asc(), LearningMaterial.id).all()
    return [to_material_response(m) for m in rows]


def _validate_chapter_belongs_to_subject(
    db: Session, *, chapter_id: Optional[uuid.UUID], subject_id: uuid.UUID
) -> None:
    if chapter_id is None:
        return
    ch = db.query(SubjectChapter).filter(SubjectChapter.id == chapter_id).first()
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")
    if ch.subject_id != subject_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chapter does not belong to the specified subject.",
        )


def create_material(
    db: Session,
    *,
    subject_id: uuid.UUID,
    payload: LearningMaterialCreate,
    actor: User,
    ip_address: Optional[str],
) -> LearningMaterialResponse:
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    ch_id = _parse_uuid(payload.chapterId, "chapterId") if payload.chapterId else None
    _validate_chapter_belongs_to_subject(db, chapter_id=ch_id, subject_id=subject_id)

    mat = LearningMaterial(
        subject_id=subject_id,
        chapter_id=ch_id,
        material_type=payload.materialType,
        title=payload.title.strip(),
        description=payload.description,
        file_url=payload.fileUrl,
        video_provider=payload.videoProvider,
        bunny_video_id=payload.bunnyVideoId,
        duration_seconds=payload.durationSeconds,
        file_type=payload.fileType,
        file_size=payload.fileSize,
        folder=payload.folder,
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
        action="MATERIAL_CREATED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Added {mat.material_type} '{mat.title}' to subject {subj.code}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mat)
    return to_material_response(mat)


def update_material(
    db: Session,
    *,
    material_id: uuid.UUID,
    payload: LearningMaterialUpdate,
    actor: User,
    ip_address: Optional[str],
) -> LearningMaterialResponse:
    mat = (
        db.query(LearningMaterial)
        .filter(LearningMaterial.id == material_id, LearningMaterial.deleted_at.is_(None))
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning material not found.")

    if "chapterId" in payload.model_fields_set:
        ch_id = _parse_uuid(payload.chapterId, "chapterId") if payload.chapterId else None
        _validate_chapter_belongs_to_subject(db, chapter_id=ch_id, subject_id=mat.subject_id)
        mat.chapter_id = ch_id
    if payload.title is not None:
        mat.title = payload.title.strip()
    if payload.description is not None:
        mat.description = payload.description
    if mat.material_type == "video" and any(
        new is not None and new != old for new, old in (
            (payload.fileUrl, mat.file_url), (payload.videoProvider, mat.video_provider),
            (payload.bunnyVideoId, mat.bunny_video_id),
        )
    ):
        mat.content_version += 1
    if payload.fileUrl is not None:
        mat.file_url = payload.fileUrl
    if payload.videoProvider is not None:
        mat.video_provider = payload.videoProvider
    if payload.bunnyVideoId is not None:
        mat.bunny_video_id = payload.bunnyVideoId
    if payload.durationSeconds is not None:
        mat.duration_seconds = payload.durationSeconds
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
        action="MATERIAL_UPDATED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Updated learning material '{mat.title}'.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(mat)
    return to_material_response(mat)


ALLOWED_ACADEMIC_FOLDERS = {"videos", "assignments", "resources", "syllabus", "submissions", "pyq"}


def _folder_to_material_type(folder: str) -> str:
    return {"videos": "video", "syllabus": "syllabus", "pyq": "pyq"}.get(folder, "document")


def upload_subject_material(
    db: Session,
    *,
    subject_id: uuid.UUID,
    title: str,
    description: Optional[str],
    folder: str,
    file_type: Optional[str],
    chapter_id: Optional[str],
    is_published: bool,
    uploaded: ValidatedUpload,
    actor: User,
    ip_address: Optional[str],
) -> LearningMaterialResponse:
    normalized_folder = folder.strip().lower()
    if normalized_folder not in ALLOWED_ACADEMIC_FOLDERS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid academic folder. Must be one of: videos, assignments, resources, syllabus, submissions, pyq.",
        )

    clean_title = title.strip()
    if len(clean_title) < 2 or len(clean_title) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resource title must be between 2 and 255 characters.",
        )

    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.deleted_at.is_(None)).first()
    if not subj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found.")

    ch_id = _parse_uuid(chapter_id, "chapterId") if chapter_id else None
    _validate_chapter_belongs_to_subject(db, chapter_id=ch_id, subject_id=subject_id)

    storage = get_storage_provider()
    storage_key = storage.save_file(
        content=uploaded.content,
        extension=uploaded.extension,
        subdir=f"subjects/{subject_id}",
    )

    material_id = uuid.uuid4()
    material_type = _folder_to_material_type(normalized_folder)
    resolved_file_type = (file_type or "").strip()[:30] or uploaded.default_file_type_label

    try:
        mat = LearningMaterial(
            id=material_id,
            subject_id=subject_id,
            chapter_id=ch_id,
            material_type=material_type,
            title=clean_title,
            description=description.strip() if description and description.strip() else None,
            file_url=f"/api/v1/student/academic/materials/{material_id}/download",
            file_type=resolved_file_type,
            file_size=uploaded.file_size_display,
            storage_provider=storage.provider_name,
            storage_key=storage_key,
            original_filename=uploaded.original_filename,
            mime_type=uploaded.mime_type,
            file_size_bytes=uploaded.file_size_bytes,
            folder=normalized_folder,
            language_code="en",
            sort_order=1,
            is_published=is_published,
        )
        db.add(mat)
        db.flush()
        log_lms_audit(
            db,
            actor=actor,
            action="MATERIAL_UPLOADED",
            entity_type="learning_material",
            entity_id=mat.id,
            details=f"Uploaded file '{uploaded.original_filename}' ({uploaded.file_size_display}) to {normalized_folder} in subject {subj.code}.",
            metadata_json={
                "folder": normalized_folder,
                "storageProvider": storage.provider_name,
                "mimeType": uploaded.mime_type,
                "fileSizeBytes": uploaded.file_size_bytes,
            },
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(mat)
        return to_material_response(mat)
    except Exception:
        db.rollback()
        storage.delete_file(storage_key=storage_key)
        raise


def soft_delete_material(
    db: Session, *, material_id: uuid.UUID, actor: User, ip_address: Optional[str]
) -> None:
    mat = (
        db.query(LearningMaterial)
        .filter(LearningMaterial.id == material_id, LearningMaterial.deleted_at.is_(None))
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning material not found.")

    storage_provider = mat.storage_provider
    storage_key = mat.storage_key

    mat.is_published = False
    mat.deleted_at = utc_now()
    log_lms_audit(
        db,
        actor=actor,
        action="MATERIAL_DELETED",
        entity_type="learning_material",
        entity_id=mat.id,
        details=f"Soft-deleted learning material '{mat.title}'.",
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


# ==================== STUDENT ACADEMIC ENROLMENTS ====================


def list_enrolments(
    db: Session,
    *,
    student_user_id: Optional[uuid.UUID] = None,
    programme_id: Optional[uuid.UUID] = None,
    enrolment_status: Optional[str] = None,
) -> list[StudentEnrolmentResponse]:
    q = db.query(StudentAcademicEnrolment)
    if student_user_id:
        q = q.filter(StudentAcademicEnrolment.student_user_id == student_user_id)
    if programme_id:
        q = q.filter(StudentAcademicEnrolment.programme_id == programme_id)
    if enrolment_status:
        q = q.filter(StudentAcademicEnrolment.status == enrolment_status)
    rows = q.order_by(StudentAcademicEnrolment.enrolled_at.desc()).all()
    return [to_enrolment_response(db, e) for e in rows]


def create_enrolment(
    db: Session, *, payload: EnrolmentCreateRequest, actor: User, ip_address: Optional[str]
) -> StudentEnrolmentResponse:
    student_uid = _parse_uuid(payload.studentUserId, "studentUserId")
    prog_id = _parse_uuid(payload.programmeId, "programmeId")
    year_id = _parse_uuid(payload.academicYearId, "academicYearId")
    sem_id = _parse_uuid(payload.currentSemesterId, "currentSemesterId")

    student_profile = (
        db.query(StudentProfile).filter(StudentProfile.user_id == student_uid).first()
    )
    if not student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")

    prog = (
        db.query(AcademicProgramme)
        .filter(AcademicProgramme.id == prog_id, AcademicProgramme.deleted_at.is_(None))
        .first()
    )
    if not prog or not prog.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Active academic programme not found."
        )

    year = db.query(AcademicYear).filter(AcademicYear.id == year_id).first()
    if not year or not year.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active academic year not found.")

    sem = db.query(Semester).filter(Semester.id == sem_id).first()
    if not sem or not sem.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active semester not found.")
    if sem.programme_id != prog.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected semester does not belong to the specified programme.",
        )

    existing_active = (
        db.query(StudentAcademicEnrolment)
        .filter(
            StudentAcademicEnrolment.student_user_id == student_uid,
            StudentAcademicEnrolment.programme_id == prog_id,
            StudentAcademicEnrolment.status == "active",
        )
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Student already has an active enrolment in this programme.",
        )

    enrolment = StudentAcademicEnrolment(
        student_user_id=student_uid,
        programme_id=prog_id,
        academic_year_id=year_id,
        current_semester_id=sem_id,
        status="active",
        enrolled_at=utc_now(),
    )
    db.add(enrolment)
    db.flush()
    log_lms_audit(
        db,
        actor=actor,
        action="STUDENT_ENROLLED",
        entity_type="student_academic_enrolment",
        entity_id=enrolment.id,
        details=f"Enrolled student {student_profile.student_id} in {prog.code} ({year.label}, {sem.name}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(enrolment)
    return to_enrolment_response(db, enrolment)


def progress_enrolment_semester(
    db: Session,
    *,
    enrolment_id: uuid.UUID,
    payload: EnrolmentProgressSemesterRequest,
    actor: User,
    ip_address: Optional[str],
) -> StudentEnrolmentResponse:
    enrolment = (
        db.query(StudentAcademicEnrolment)
        .filter(StudentAcademicEnrolment.id == enrolment_id)
        .first()
    )
    if not enrolment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic enrolment not found.")
    if enrolment.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only active enrolments can progress semesters.",
        )

    target_sem_id = _parse_uuid(payload.targetSemesterId, "targetSemesterId")
    target_sem = db.query(Semester).filter(Semester.id == target_sem_id).first()
    if not target_sem or not target_sem.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target semester not found.")
    if target_sem.programme_id != enrolment.programme_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target semester does not belong to the student's enrolled programme.",
        )

    current_sem = db.query(Semester).filter(Semester.id == enrolment.current_semester_id).first()
    current_num = current_sem.semester_number if current_sem else 0
    if target_sem.id == enrolment.current_semester_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student is already assigned to the target semester.",
        )

    is_sequential = target_sem.semester_number == current_num + 1
    if not is_sequential and not payload.allowNonSequential:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Sequential progression expects semester {current_num + 1}. "
                "Set allowNonSequential=true to override."
            ),
        )

    enrolment.current_semester_id = target_sem.id
    log_lms_audit(
        db,
        actor=actor,
        action="SEMESTER_PROGRESSED" if is_sequential else "SEMESTER_PROGRESSION_OVERRIDDEN",
        entity_type="student_academic_enrolment",
        entity_id=enrolment.id,
        details=(
            f"Updated enrolment semester from #{current_num} to #{target_sem.semester_number} "
            f"({target_sem.name})."
        ),
        metadata_json={"reason": payload.reason, "override": not is_sequential},
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(enrolment)
    return to_enrolment_response(db, enrolment)


def update_enrolment_status(
    db: Session,
    *,
    enrolment_id: uuid.UUID,
    new_status: str,
    actor: User,
    ip_address: Optional[str],
) -> StudentEnrolmentResponse:
    enrolment = (
        db.query(StudentAcademicEnrolment)
        .filter(StudentAcademicEnrolment.id == enrolment_id)
        .first()
    )
    if not enrolment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Academic enrolment not found.")

    if new_status == "active" and enrolment.status != "active":
        conflict = (
            db.query(StudentAcademicEnrolment)
            .filter(
                StudentAcademicEnrolment.student_user_id == enrolment.student_user_id,
                StudentAcademicEnrolment.programme_id == enrolment.programme_id,
                StudentAcademicEnrolment.status == "active",
                StudentAcademicEnrolment.id != enrolment.id,
            )
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another active enrolment already exists for this student and programme.",
            )

    enrolment.status = new_status
    enrolment.completed_at = utc_now() if new_status == "completed" else None

    log_lms_audit(
        db,
        actor=actor,
        action=f"ENROLMENT_{new_status.upper()}",
        entity_type="student_academic_enrolment",
        entity_id=enrolment.id,
        details=f"Changed enrolment status to {new_status}.",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(enrolment)
    return to_enrolment_response(db, enrolment)


# ==================== STUDENT ACADEMIC PORTAL QUERIES ====================


def _get_student_active_enrolment_row(db: Session, *, student_user_id: uuid.UUID) -> StudentAcademicEnrolment:
    enrolment = (
        db.query(StudentAcademicEnrolment)
        .filter(
            StudentAcademicEnrolment.student_user_id == student_user_id,
            StudentAcademicEnrolment.status == "active",
        )
        .order_by(StudentAcademicEnrolment.enrolled_at.desc())
        .first()
    )
    if not enrolment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active academic enrolment found for your account.",
        )
    return enrolment


def get_student_enrolment_detail(db: Session, *, student_user_id: uuid.UUID) -> StudentEnrolmentDetailResponse:
    enrolment = _get_student_active_enrolment_row(db, student_user_id=student_user_id)
    semesters = (
        db.query(Semester)
        .filter(Semester.programme_id == enrolment.programme_id, Semester.is_active.is_(True))
        .order_by(Semester.semester_number.asc())
        .all()
    )
    return StudentEnrolmentDetailResponse(
        enrolment=to_enrolment_response(db, enrolment),
        semesters=[to_semester_response(s) for s in semesters],
    )


def list_student_subjects(
    db: Session, *, student_user_id: uuid.UUID, semester_id: Optional[uuid.UUID] = None
) -> list[StudentSubjectSummaryResponse]:
    enrolment = _get_student_active_enrolment_row(db, student_user_id=student_user_id)

    q = (
        db.query(ProgrammeSemesterSubject, Semester, Subject)
        .join(Semester, ProgrammeSemesterSubject.semester_id == Semester.id)
        .join(Subject, ProgrammeSemesterSubject.subject_id == Subject.id)
        .filter(
            Semester.programme_id == enrolment.programme_id,
            Semester.is_active.is_(True),
            Subject.is_active.is_(True),
            Subject.deleted_at.is_(None),
        )
    )
    if semester_id is not None:
        q = q.filter(Semester.id == semester_id)

    rows = q.order_by(
        Semester.semester_number.asc(),
        ProgrammeSemesterSubject.sort_order.asc(),
        Subject.code.asc(),
    ).all()

    return [
        StudentSubjectSummaryResponse(
            id=str(subj.id),
            code=subj.code,
            name=subj.name,
            semesterId=str(sem.id),
            semesterNumber=sem.semester_number,
            semesterName=sem.name,
            credits=subj.credits,
            hours=subj.hours,
            facultyName=subj.faculty_name,
            facultyRole=subj.faculty_role,
            description=subj.description,
            colorAccent=subj.color_accent,
            mindMapTopics=list(subj.mind_map_topics or []),
            isElective=mapping.is_elective,
        )
        for mapping, sem, subj in rows
    ]


def _verify_student_subject_access(
    db: Session, *, student_user_id: uuid.UUID, subject_id: uuid.UUID
) -> tuple[StudentAcademicEnrolment, ProgrammeSemesterSubject, Semester, Subject]:
    enrolment = _get_student_active_enrolment_row(db, student_user_id=student_user_id)

    active_year = (
        db.query(AcademicYear)
        .filter(AcademicYear.id == enrolment.academic_year_id, AcademicYear.is_active.is_(True))
        .first()
    )
    if not active_year:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your academic year enrolment is not currently active.",
        )

    row = (
        db.query(ProgrammeSemesterSubject, Semester, Subject)
        .join(Semester, ProgrammeSemesterSubject.semester_id == Semester.id)
        .join(Subject, ProgrammeSemesterSubject.subject_id == Subject.id)
        .filter(
            Semester.programme_id == enrolment.programme_id,
            Semester.is_active.is_(True),
            Subject.id == subject_id,
            Subject.is_active.is_(True),
            Subject.deleted_at.is_(None),
        )
        .first()
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found in your enrolled academic programme.",
        )

    mapping, sem, subj = row
    return enrolment, mapping, sem, subj


def get_student_subject_detail(
    db: Session, *, student_user_id: uuid.UUID, subject_id: uuid.UUID
) -> StudentSubjectDetailResponse:
    _, mapping, sem, subj = _verify_student_subject_access(
        db, student_user_id=student_user_id, subject_id=subject_id
    )
    chapters = list_subject_chapters(db, subject_id=subj.id)
    materials = list_subject_materials(db, subject_id=subj.id, published_only=True)
    videos = academic_videos(db, subj.id, student_user_id)
    for material in materials:
        if material.materialType == "video":
            info = videos.get(uuid.UUID(material.id))
            material.videoCompleted = bool(info and info[1])
            if not info or info[2]:
                material.fileUrl = None
                material.bunnyVideoId = None

    return StudentSubjectDetailResponse(
        subject=StudentSubjectSummaryResponse(
            id=str(subj.id),
            code=subj.code,
            name=subj.name,
            semesterId=str(sem.id),
            semesterNumber=sem.semester_number,
            semesterName=sem.name,
            credits=subj.credits,
            hours=subj.hours,
            facultyName=subj.faculty_name,
            facultyRole=subj.faculty_role,
            description=subj.description,
            colorAccent=subj.color_accent,
            mindMapTopics=list(subj.mind_map_topics or []),
            isElective=mapping.is_elective,
        ),
        chapters=chapters,
        materials=materials,
    )


def _resolve_material_file(mat: LearningMaterial) -> Path:
    if not mat.storage_key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This resource does not have a directly uploaded file.",
        )
    storage = get_storage_provider(mat.storage_provider)
    try:
        return storage.resolve_local_path(storage_key=mat.storage_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded file could not be located in storage.",
        ) from exc


def get_student_material_download(
    db: Session, *, student_user_id: uuid.UUID, material_id: uuid.UUID
) -> tuple[LearningMaterial, Path]:
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.subject_id.isnot(None),
            LearningMaterial.lesson_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
            LearningMaterial.is_published.is_(True),
        )
        .first()
    )
    if not mat or not mat.subject_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Academic learning material not found.",
        )

    _verify_student_subject_access(db, student_user_id=student_user_id, subject_id=mat.subject_id)
    if mat.material_type == "video":
        student_video(db, student_user_id, material_id)
    file_path = _resolve_material_file(mat)
    return mat, file_path


def get_admin_material_download(
    db: Session, *, material_id: uuid.UUID
) -> tuple[LearningMaterial, Path]:
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.subject_id.isnot(None),
            LearningMaterial.lesson_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not mat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Academic learning material not found.",
        )
    file_path = _resolve_material_file(mat)
    return mat, file_path
