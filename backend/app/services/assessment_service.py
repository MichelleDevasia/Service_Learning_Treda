from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.security import utc_now
from app.models.academic import (
    AcademicProgramme,
    ProgrammeSemesterSubject,
    Semester,
    StudentAcademicEnrolment,
    Subject,
)
from app.models.assessment import (
    AssessmentAssignment,
    AssessmentQuiz,
    AssignmentSubmission,
    QuestionBank,
    QuestionBankQuestion,
    QuizAttempt,
)
from app.models.course import Course, CourseModule
from app.services import module_assessment_service as modules
from app.models.user import User
from app.schemas.assessment import (
    AdminQuizAttemptResponse,
    AssignmentAttachmentSchema,
    AssignmentCreate,
    AssignmentResponse,
    AssignmentSubmissionResponse,
    AssignmentSubmissionReview,
    AssignmentUpdate,
    QuestionBankCreate,
    QuestionBankQuestionCreate,
    QuestionBankQuestionResponse,
    QuestionBankResponse,
    QuestionBankUpdate,
    QuizCreate,
    QuizResponse,
    QuizUpdate,
    StudentAssignmentResponse,
    StudentGeneratedQuizResponse,
    StudentQuizQuestion,
    StudentQuizQuestionOption,
    StudentQuizResponse,
    StudentQuizResultResponse,
)
from app.services.question_extraction_service import (
    extract_text_from_document,
    read_question_bank_document,
    parse_questions_from_text,
)
from app.services.storage_service import (
    format_file_size,
    get_storage_provider,
    sanitize_display_filename,
)

ALLOWED_ASSIGNMENT_ATTACHMENT_EXTENSIONS = {".pdf", ".doc", ".docx"}
ALLOWED_SUBMISSION_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".mp4",
    ".mov",
    ".webm",
    ".mp3",
    ".wav",
    ".m4a",
}


def _parse_uuid(value: Optional[str], label: str) -> Optional[uuid.UUID]:
    if not value:
        return None
    try:
        return uuid.UUID(str(value))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label} ID.",
        ) from exc


def validate_quiz_question_count(*, questions_to_present: int, available_questions: int) -> None:
    """Ensure configured quiz question count never exceeds available bank questions."""
    if available_questions <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected question bank has no questions.",
        )
    if questions_to_present < 1 or questions_to_present > available_questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Configured questions ({questions_to_present}) cannot exceed "
                f"available bank questions ({available_questions})."
            ),
        )


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_assessment_availability(
    *,
    status_value: str,
    publication_at: Optional[datetime],
    closing_at: Optional[datetime],
    now: Optional[datetime] = None,
) -> Literal["upcoming", "available", "closed", "hidden"]:
    """Determine learner-facing availability from status and UTC timestamps."""
    current = _as_utc(now or utc_now())
    pub = _as_utc(publication_at)
    close = _as_utc(closing_at)
    if status_value in ("draft", "archived"):
        return "hidden"
    if status_value == "closed":
        return "closed"
    if pub and current and current < pub:
        return "upcoming"
    if close and current and current > close:
        return "closed"
    if status_value in ("published", "scheduled"):
        return "available"
    return "hidden"


def _assignment_to_response(db: Session, row: AssessmentAssignment) -> AssignmentResponse:
    prog = db.get(AcademicProgramme, row.programme_id) if row.programme_id else None
    sem = db.get(Semester, row.semester_id) if row.semester_id else None
    subj = db.get(Subject, row.subject_id) if row.subject_id else None
    course = db.get(Course, row.course_id) if row.course_id else None
    sub_count = db.scalar(
        select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == row.id
        )
    ) or 0
    attachment = (
        AssignmentAttachmentSchema(
            name=row.attachment_name,
            fileType=row.attachment_file_type or "DOC",
            fileSize=row.attachment_file_size or "0 KB",
        )
        if row.attachment_name
        else None
    )
    return AssignmentResponse(
        id=str(row.id),
        title=row.title,
        description=row.description,
        instructions=row.instructions,
        contentMethod=row.content_method,  # type: ignore[arg-type]
        richTextContent=row.rich_text_content,
        attachment=attachment,
        scope=row.scope,  # type: ignore[arg-type]
        programmeId=str(row.programme_id) if row.programme_id else None,
        programmeCode=prog.code if prog else None,
        programmeName=prog.name if prog else None,
        semesterId=str(row.semester_id) if row.semester_id else None,
        semesterNumber=sem.semester_number if sem else None,
        subjectId=str(row.subject_id) if row.subject_id else None,
        subjectCode=subj.code if subj else None,
        subjectName=subj.name if subj else None,
        courseId=str(row.course_id) if row.course_id else None,
        courseTitle=course.title if course else None,
        moduleId=str(row.module_id) if row.module_id else None,
        moduleTitle=db.get(CourseModule, row.module_id).title if row.module_id else None,
        isRequired=row.is_required,
        maxMarks=row.max_marks,
        allowedSubmissionTypes=list(row.allowed_submission_types or []),  # type: ignore[arg-type]
        publicationAt=_as_utc(row.publication_at),
        deadlineAt=_as_utc(row.deadline_at),
        status=row.status,  # type: ignore[arg-type]
        submissionsCount=int(sub_count),
        createdAt=row.created_at,
        updatedAt=row.updated_at,
    )


def list_admin_assignments(db: Session) -> list[AssignmentResponse]:
    rows = db.scalars(
        select(AssessmentAssignment).order_by(AssessmentAssignment.created_at.desc())
    ).all()
    return [_assignment_to_response(db, r) for r in rows]


def create_admin_assignment(
    db: Session, payload: AssignmentCreate, admin_user: User
) -> AssignmentResponse:
    row = AssessmentAssignment(
        title=payload.title.strip(),
        description=payload.description,
        instructions=payload.instructions,
        content_method=payload.contentMethod,
        rich_text_content=payload.richTextContent,
        attachment_name=payload.attachment.name if payload.attachment else None,
        attachment_file_type=payload.attachment.fileType if payload.attachment else None,
        attachment_file_size=payload.attachment.fileSize if payload.attachment else None,
        scope=payload.scope,
        module_id=_parse_uuid(payload.moduleId, "module"),
        is_required=payload.isRequired,
        programme_id=_parse_uuid(payload.programmeId, "programme"),
        semester_id=_parse_uuid(payload.semesterId, "semester"),
        subject_id=_parse_uuid(payload.subjectId, "subject"),
        course_id=_parse_uuid(payload.courseId, "course"),
        max_marks=payload.maxMarks,
        allowed_submission_types=list(payload.allowedSubmissionTypes),
        publication_at=payload.publicationAt,
        deadline_at=payload.deadlineAt,
        status=payload.status,
        created_by=admin_user.id,
    )
    modules.validate_target(db, row)
    db.add(row)
    db.commit()
    db.refresh(row)
    return _assignment_to_response(db, row)


def _apply_module_update(db, row, data):
    required = {"title", "scope", "contentMethod", "status", "maxMarks", "allowedSubmissionTypes",
                "questionBankId", "questionsToPresent", "passingPercentage", "timeLimitMinutes"}
    if any(data[key] is None for key in required.intersection(data)):
        raise HTTPException(400, "Required assessment fields cannot be null.")
    if data.get("scope", row.scope) != row.scope:
        raise HTTPException(400, "Create a new assessment to change audience.")
    if "moduleId" in data:
        target = _parse_uuid(data["moduleId"], "module")
        if target != row.module_id and modules.has_work(db, row):
            raise HTTPException(409, "Cannot move an assessment with learner records.")
        row.module_id = target
    if "isRequired" in data:
        row.is_required = data["isRequired"]
    if row.scope == "course" and modules.has_work(db, row):
        if data.get("maxMarks", row.max_marks) != row.max_marks:
            raise HTTPException(409, "Cannot change total marks after learner activity.")


def update_admin_assignment(
    db: Session, assignment_id: str, payload: AssignmentUpdate
) -> AssignmentResponse:
    aid = _parse_uuid(assignment_id, "assignment")
    row = db.get(AssessmentAssignment, aid)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    data = payload.model_dump(exclude_unset=True)
    _apply_module_update(db, row, data)

    field_map = {
        "title": "title",
        "description": "description",
        "instructions": "instructions",
        "contentMethod": "content_method",
        "richTextContent": "rich_text_content",
        "scope": "scope",
        "maxMarks": "max_marks",
        "allowedSubmissionTypes": "allowed_submission_types",
        "publicationAt": "publication_at",
        "deadlineAt": "deadline_at",
        "status": "status",
    }
    for k, attr in field_map.items():
        if k in data:
            setattr(row, attr, data[k])
    for fk_key, attr in (
        ("programmeId", "programme_id"),
        ("semesterId", "semester_id"),
        ("subjectId", "subject_id"),
        ("courseId", "course_id"),
    ):
        if fk_key in data:
            setattr(row, attr, _parse_uuid(data[fk_key], fk_key))
    try:
        modules.validate_target(db, row)
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    db.refresh(row)
    return _assignment_to_response(db, row)


def delete_admin_assignment(db: Session, assignment_id: str) -> None:
    aid = _parse_uuid(assignment_id, "assignment")
    row = db.get(AssessmentAssignment, aid)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if row.scope == "course" and modules.has_work(db, row):
        raise HTTPException(409, "Archive this assessment to preserve learner history.")
    storage = get_storage_provider()
    if row.attachment_storage_key:
        storage.delete_file(storage_key=row.attachment_storage_key)
    for sub in row.submissions:
        if sub.storage_key:
            storage.delete_file(storage_key=sub.storage_key)
    db.delete(row)
    db.commit()


async def upload_assignment_attachment(
    db: Session, assignment_id: str, file: UploadFile
) -> AssignmentResponse:
    aid = _parse_uuid(assignment_id, "assignment")
    row = db.get(AssessmentAssignment, aid)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_ASSIGNMENT_ATTACHMENT_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported attachment format. Allowed: .pdf, .doc, .docx",
        )
    content = await file.read()
    max_bytes = get_settings().MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if not content or len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File must be non-empty and under {get_settings().MAX_UPLOAD_SIZE_MB} MB.",
        )

    storage = get_storage_provider()
    if row.attachment_storage_key:
        storage.delete_file(storage_key=row.attachment_storage_key)

    key = storage.save_file(content=content, extension=ext, subdir=f"assessments/{row.id}")
    row.content_method = "file"
    row.attachment_name = sanitize_display_filename(file.filename)
    row.attachment_file_type = ext.lstrip(".").upper()
    row.attachment_file_size = format_file_size(len(content))
    row.attachment_storage_key = key
    row.attachment_mime_type = file.content_type or "application/octet-stream"
    db.commit()
    db.refresh(row)
    return _assignment_to_response(db, row)


def _recompute_bank_counts(db: Session, bank: QuestionBank) -> None:
    qs = db.scalars(
        select(QuestionBankQuestion).where(QuestionBankQuestion.bank_id == bank.id)
    ).all()
    bank.total_extracted_count = len(qs)
    bank.valid_extracted_count = sum(1 for q in qs if q.validation_status == "valid")
    bank.needs_correction_count = sum(1 for q in qs if q.validation_status == "needs_correction")
    bank.duplicate_count = sum(1 for q in qs if q.validation_status == "duplicate")
    bank.failed_count = sum(1 for q in qs if q.validation_status == "malformed")


def _question_to_response(q: QuestionBankQuestion) -> QuestionBankQuestionResponse:
    return QuestionBankQuestionResponse(
        id=str(q.id),
        number=q.question_order,
        type=q.question_type,  # type: ignore[arg-type]
        category=q.category,
        questionText=q.question_text,
        options=q.options,
        optionLabels=q.option_labels,
        correctOptionIndex=q.correct_option_index,
        correctBoolean=q.correct_boolean,
        expectedAnswer=q.expected_answer,
        explanation=q.explanation,
        marks=q.marks,
        validationStatus=q.validation_status,
        validationNote=q.validation_note,
        isApproved=q.is_approved,
    )


def _bank_to_response(db: Session, bank: QuestionBank) -> QuestionBankResponse:
    prog = db.get(AcademicProgramme, bank.programme_id) if bank.programme_id else None
    sem = db.get(Semester, bank.semester_id) if bank.semester_id else None
    subj = db.get(Subject, bank.subject_id) if bank.subject_id else None
    label = bank.subject_or_course_label
    if not label and subj:
        label = f"{subj.code} — {subj.name}"
    elif not label and bank.course_id:
        course = db.get(Course, bank.course_id)
        label = course.title if course else "Course"
    return QuestionBankResponse(
        courseId=str(bank.course_id) if bank.course_id else None,
        id=str(bank.id),
        title=bank.title,
        description=bank.description,
        programmeId=str(bank.programme_id) if bank.programme_id else None,
        programmeCode=prog.code if prog else None,
        semesterId=str(bank.semester_id) if bank.semester_id else None,
        semesterNumber=sem.semester_number if sem else None,
        subjectId=str(bank.subject_id) if bank.subject_id else None,
        subjectCode=subj.code if subj else None,
        subjectName=subj.name if subj else None,
        subjectOrCourse=label or "General",
        category=bank.category,
        sourceFilename=bank.source_filename,
        sourceFileSize=bank.source_file_size,
        uploadedAt=bank.uploaded_at,
        extractionStatus=bank.extraction_status,
        extractionError=bank.extraction_error,
        totalExtractedCount=bank.total_extracted_count,
        validExtractedCount=bank.valid_extracted_count,
        needsCorrectionCount=bank.needs_correction_count,
        duplicateCount=bank.duplicate_count,
        failedCount=bank.failed_count,
        isApproved=bank.is_approved,
        isPublished=bank.is_published,
        questions=[
            _question_to_response(q)
            for q in sorted(bank.questions, key=lambda x: x.question_order)
        ],
        updatedAt=bank.updated_at,
    )


def list_admin_question_banks(db: Session) -> list[QuestionBankResponse]:
    banks = db.scalars(
        select(QuestionBank)
        .options(selectinload(QuestionBank.questions))
        .order_by(QuestionBank.updated_at.desc())
    ).all()
    return [_bank_to_response(db, b) for b in banks]


def create_admin_question_bank(
    db: Session, payload: QuestionBankCreate, admin_user: User
) -> QuestionBankResponse:
    bank = QuestionBank(
        title=payload.title.strip(),
        description=payload.description,
        programme_id=_parse_uuid(payload.programmeId, "programme"),
        semester_id=_parse_uuid(payload.semesterId, "semester"),
        subject_id=_parse_uuid(payload.subjectId, "subject"),
        course_id=_parse_uuid(payload.courseId, "course"),
        subject_or_course_label=payload.subjectOrCourse,
        category=payload.category,
        extraction_status="manual",
        is_approved=True,
        is_published=True,
        created_by=admin_user.id,
    )
    modules.validate_academic_target(db, bank.programme_id, bank.semester_id, bank.subject_id)
    db.add(bank)
    db.commit()
    db.refresh(bank)
    return _bank_to_response(db, bank)


def update_admin_question_bank(
    db: Session, bank_id: str, payload: QuestionBankUpdate
) -> QuestionBankResponse:
    bid = _parse_uuid(bank_id, "question bank")
    bank = db.get(QuestionBank, bid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question bank not found.")
    data = payload.model_dump(exclude_unset=True)
    if "title" in data:
        bank.title = data["title"].strip()
    if "description" in data:
        bank.description = data["description"]
    if "subjectOrCourse" in data:
        bank.subject_or_course_label = data["subjectOrCourse"]
    if "category" in data:
        bank.category = data["category"]
    if "isPublished" in data:
        bank.is_published = bool(data["isPublished"])
    for fk_key, attr in (("programmeId", "programme_id"), ("semesterId", "semester_id"), ("subjectId", "subject_id")):
        if fk_key in data:
            setattr(bank, attr, _parse_uuid(data[fk_key], fk_key))
    try:
        modules.validate_academic_target(db, bank.programme_id, bank.semester_id, bank.subject_id)
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    db.refresh(bank)
    return _bank_to_response(db, bank)


async def upload_question_bank_document(
    db: Session,
    *,
    admin_user: User,
    file: UploadFile,
    title: str,
    description: Optional[str],
    programme_id: Optional[str],
    semester_id: Optional[str],
    subject_id: Optional[str],
    course_id: Optional[str],
    category: str,
) -> QuestionBankResponse:
    ext, content = await read_question_bank_document(file)

    modules.validate_academic_target(
        db, _parse_uuid(programme_id, "programme"), _parse_uuid(semester_id, "semester"),
        _parse_uuid(subject_id, "subject"),
    )
    raw_text = extract_text_from_document(content=content, extension=ext)
    extraction = parse_questions_from_text(raw_text)

    storage = get_storage_provider()
    storage_key = storage.save_file(content=content, extension=ext, subdir="question_banks")

    bank = QuestionBank(
        title=title.strip(),
        description=description.strip() if description else None,
        programme_id=_parse_uuid(programme_id, "programme"),
        semester_id=_parse_uuid(semester_id, "semester"),
        subject_id=_parse_uuid(subject_id, "subject"),
        course_id=_parse_uuid(course_id, "course"),
        category=category.strip() or "Core",
        source_filename=sanitize_display_filename(file.filename),
        source_file_size=format_file_size(len(content)),
        source_mime_type=file.content_type or ("application/pdf" if ext == ".pdf" else "text/plain"),
        storage_provider=storage.provider_name,
        storage_key=storage_key,
        uploaded_at=utc_now(),
        extraction_status="extracted_pending_review",
        total_extracted_count=extraction.total_detected,
        valid_extracted_count=extraction.valid_count,
        needs_correction_count=extraction.needs_correction_count,
        duplicate_count=extraction.duplicate_count,
        failed_count=extraction.failed_count,
        is_approved=False,
        is_published=False,
        created_by=admin_user.id,
    )
    db.add(bank)
    db.flush()

    for item in extraction.questions:
        db.add(
            QuestionBankQuestion(
                bank_id=bank.id,
                question_order=item.number,
                question_type="mcq",
                category=bank.category,
                question_text=item.question_text,
                options=item.options,
                option_labels=item.option_labels,
                correct_option_index=item.correct_option_index,
                explanation=item.explanation,
                marks=1,
                validation_status=item.validation_status,
                validation_note=item.validation_note,
                is_approved=item.is_approved,
            )
        )

    db.commit()
    db.refresh(bank)
    return _bank_to_response(db, bank)


def approve_admin_question_bank(db: Session, bank_id: str) -> QuestionBankResponse:
    bid = _parse_uuid(bank_id, "question bank")
    bank = db.get(QuestionBank, bid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question bank not found.")
    _recompute_bank_counts(db, bank)
    eligible = [
        q
        for q in bank.questions
        if q.validation_status == "valid" and q.is_approved and q.correct_option_index is not None
    ]
    if not eligible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve question bank: no valid approved questions with answer keys.",
        )
    bank.extraction_status = "approved"
    bank.is_approved = True
    bank.is_published = True
    bank.updated_at = utc_now()
    db.commit()
    db.refresh(bank)
    return _bank_to_response(db, bank)


def add_question_to_bank(
    db: Session, bank_id: str, payload: QuestionBankQuestionCreate
) -> QuestionBankQuestionResponse:
    bid = _parse_uuid(bank_id, "question bank")
    bank = db.get(QuestionBank, bid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question bank not found.")
    next_order = (
        db.scalar(
            select(func.coalesce(func.max(QuestionBankQuestion.question_order), 0)).where(
                QuestionBankQuestion.bank_id == bank.id
            )
        )
        or 0
    ) + 1
    labels = payload.optionLabels or (
        [chr(65 + i) for i in range(len(payload.options))] if payload.options else None
    )
    q = QuestionBankQuestion(
        bank_id=bank.id,
        question_order=next_order,
        question_type=payload.questionType,
        category=payload.category,
        question_text=payload.questionText.strip(),
        options=payload.options,
        option_labels=labels,
        correct_option_index=payload.correctOptionIndex,
        correct_boolean=payload.correctBoolean,
        expected_answer=payload.expectedAnswer,
        explanation=payload.explanation,
        marks=payload.marks,
        validation_status="valid",
        validation_note=None,
        is_approved=payload.isApproved,
    )
    db.add(q)
    db.flush()
    _recompute_bank_counts(db, bank)
    bank.updated_at = utc_now()
    db.commit()
    db.refresh(q)
    return _question_to_response(q)


def update_bank_question(
    db: Session, question_id: str, payload: QuestionBankQuestionCreate
) -> QuestionBankQuestionResponse:
    qid = _parse_uuid(question_id, "question")
    q = db.get(QuestionBankQuestion, qid)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    q.question_type = payload.questionType
    q.category = payload.category
    q.question_text = payload.questionText.strip()
    q.options = payload.options
    q.option_labels = payload.optionLabels or (
        [chr(65 + i) for i in range(len(payload.options))] if payload.options else None
    )
    q.correct_option_index = payload.correctOptionIndex
    q.correct_boolean = payload.correctBoolean
    q.expected_answer = payload.expectedAnswer
    q.explanation = payload.explanation
    q.marks = payload.marks
    q.validation_status = "valid"
    q.validation_note = None
    q.is_approved = payload.isApproved
    db.flush()
    bank = db.get(QuestionBank, q.bank_id)
    if bank:
        _recompute_bank_counts(db, bank)
        bank.updated_at = utc_now()
    db.commit()
    db.refresh(q)
    return _question_to_response(q)


def delete_bank_question(db: Session, question_id: str) -> None:
    qid = _parse_uuid(question_id, "question")
    q = db.get(QuestionBankQuestion, qid)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    bank_id = q.bank_id
    db.delete(q)
    db.flush()
    remaining = db.scalars(
        select(QuestionBankQuestion)
        .where(QuestionBankQuestion.bank_id == bank_id)
        .order_by(QuestionBankQuestion.question_order)
    ).all()
    for idx, item in enumerate(remaining, start=1):
        item.question_order = idx
    db.commit()


def _quiz_to_response(db: Session, row: AssessmentQuiz) -> QuizResponse:
    prog = db.get(AcademicProgramme, row.programme_id) if row.programme_id else None
    sem = db.get(Semester, row.semester_id) if row.semester_id else None
    subj = db.get(Subject, row.subject_id) if row.subject_id else None
    course = db.get(Course, row.course_id) if row.course_id else None
    bank = db.get(QuestionBank, row.question_bank_id)
    total_q = (
        db.scalar(
            select(func.count(QuestionBankQuestion.id)).where(
                QuestionBankQuestion.bank_id == row.question_bank_id
            )
        )
        or 0
    )
    return QuizResponse(
        id=str(row.id),
        title=row.title,
        instructions=row.instructions,
        scope=row.scope,  # type: ignore[arg-type]
        programmeId=str(row.programme_id) if row.programme_id else None,
        programmeCode=prog.code if prog else None,
        programmeName=prog.name if prog else None,
        semesterId=str(row.semester_id) if row.semester_id else None,
        semesterNumber=sem.semester_number if sem else None,
        subjectId=str(row.subject_id) if row.subject_id else None,
        subjectCode=subj.code if subj else None,
        subjectName=subj.name if subj else None,
        courseId=str(row.course_id) if row.course_id else None,
        courseTitle=course.title if course else None,
        moduleId=str(row.module_id) if row.module_id else None,
        moduleTitle=db.get(CourseModule, row.module_id).title if row.module_id else None,
        isRequired=row.is_required,
        questionBankId=str(row.question_bank_id),
        questionBankTitle=bank.title if bank else "Question Bank",
        totalBankQuestions=int(total_q),
        questionsToPresent=row.questions_to_present,
        maxMarks=row.max_marks,
        passingPercentage=row.passing_percentage,
        timeLimitMinutes=row.time_limit_minutes,
        publicationAt=_as_utc(row.publication_at),
        closingAt=_as_utc(row.closing_at),
        status=row.status,  # type: ignore[arg-type]
        maxAttempts=row.max_attempts,
        threeQuestionMode=row.three_question_mode,
        attemptsCount=db.scalar(select(func.count(QuizAttempt.id)).where(QuizAttempt.quiz_id == row.id)) or 0,
        createdAt=row.created_at,
    )


def list_admin_quizzes(db: Session) -> list[QuizResponse]:
    rows = db.scalars(
        select(AssessmentQuiz).order_by(AssessmentQuiz.created_at.desc())
    ).all()
    return [_quiz_to_response(db, r) for r in rows]


def create_admin_quiz(db: Session, payload: QuizCreate, admin_user: User) -> QuizResponse:
    bid = _parse_uuid(payload.questionBankId, "question bank")
    bank = db.get(QuestionBank, bid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question bank not found.")
    avail = (
        db.scalar(
            select(func.count(QuestionBankQuestion.id)).where(
                QuestionBankQuestion.bank_id == bank.id
            )
        )
        or 0
    )
    validate_quiz_question_count(
        questions_to_present=payload.questionsToPresent,
        available_questions=int(avail)
    )
    row = AssessmentQuiz(
        title=payload.title.strip(),
        instructions=payload.instructions,
        scope=payload.scope,
        module_id=_parse_uuid(payload.moduleId, "module"),
        is_required=payload.isRequired,
        programme_id=_parse_uuid(payload.programmeId, "programme"),
        semester_id=_parse_uuid(payload.semesterId, "semester"),
        subject_id=_parse_uuid(payload.subjectId, "subject"),
        course_id=_parse_uuid(payload.courseId, "course"),
        question_bank_id=bank.id,
        questions_to_present=payload.questionsToPresent,
        max_attempts=payload.maxAttempts,
        three_question_mode=payload.threeQuestionMode,
        max_marks=payload.maxMarks,
        passing_percentage=payload.passingPercentage,
        time_limit_minutes=payload.timeLimitMinutes,
        publication_at=payload.publicationAt,
        closing_at=payload.closingAt,
        status=payload.status,
        created_by=admin_user.id,
    )
    modules.validate_target(db, row)
    db.add(row)
    db.commit()
    db.refresh(row)
    return _quiz_to_response(db, row)


def update_admin_quiz(db: Session, quiz_id: str, payload: QuizUpdate) -> QuizResponse:
    qid = _parse_uuid(quiz_id, "quiz")
    row = db.get(AssessmentQuiz, qid)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
    data = payload.model_dump(exclude_unset=True)
    _apply_module_update(db, row, data)
    if "maxAttempts" in data:
        row.max_attempts = data["maxAttempts"]
    if "threeQuestionMode" in data:
        row.three_question_mode = data["threeQuestionMode"]

    target_bank_id = _parse_uuid(data.get("questionBankId"), "question bank") or row.question_bank_id
    target_count = data.get("questionsToPresent", row.questions_to_present)
    avail = (
        db.scalar(
            select(func.count(QuestionBankQuestion.id)).where(
                QuestionBankQuestion.bank_id == target_bank_id
            )
        )
        or 0
    )
    validate_quiz_question_count(
        questions_to_present=int(target_count), available_questions=int(avail)
    )
    for k, attr in (
        ("title", "title"),
        ("instructions", "instructions"),
        ("scope", "scope"),
        ("questionsToPresent", "questions_to_present"),
        ("maxMarks", "max_marks"),
        ("passingPercentage", "passing_percentage"),
        ("timeLimitMinutes", "time_limit_minutes"),
        ("publicationAt", "publication_at"),
        ("closingAt", "closing_at"),
        ("status", "status"),
    ):
        if k in data:
            setattr(row, attr, data[k])
    for fk_key, attr in (
        ("programmeId", "programme_id"),
        ("semesterId", "semester_id"),
        ("subjectId", "subject_id"),
        ("courseId", "course_id"),
        ("questionBankId", "question_bank_id"),
    ):
        if fk_key in data:
            setattr(row, attr, _parse_uuid(data[fk_key], fk_key))
    try:
        modules.validate_target(db, row)
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    db.refresh(row)
    return _quiz_to_response(db, row)


def delete_admin_quiz(db: Session, quiz_id: str) -> None:
    qid = _parse_uuid(quiz_id, "quiz")
    row = db.get(AssessmentQuiz, qid)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
    if row.scope == "course" and modules.has_work(db, row):
        raise HTTPException(409, "Archive this assessment to preserve learner history.")
    db.delete(row)
    db.commit()


def _submission_to_response(db: Session, sub: AssignmentSubmission) -> AssignmentSubmissionResponse:
    asg = db.get(AssessmentAssignment, sub.assignment_id)
    student = db.get(User, sub.student_id)
    prog = db.get(AcademicProgramme, asg.programme_id) if asg and asg.programme_id else None
    subj = db.get(Subject, asg.subject_id) if asg and asg.subject_id else None
    course = db.get(Course, asg.course_id) if asg and asg.course_id else None
    subject_label = (
        f"{subj.code} — {subj.name}"
        if subj
        else (course.title if course else "Academic Subject")
    )
    return AssignmentSubmissionResponse(
        id=str(sub.id),
        scope=asg.scope if asg else "academic",
        maxMarks=asg.max_marks if asg else None,
        reviewHistory=sub.review_history or [],
        referenceCode=sub.reference_code,
        assignmentId=str(sub.assignment_id),
        assignmentTitle=asg.title if asg else "Assignment",
        studentId=str(sub.student_id),
        studentName=student.full_name if student else "Student",
        studentEmail=student.email if student else "",
        programmeCode=prog.code if prog else None,
        subjectOrCourse=subject_label,
        submissionType=sub.submission_type,  # type: ignore[arg-type]
        submittedAt=sub.submitted_at,
        previousSubmissionAt=sub.previous_submission_at,
        textContent=sub.text_content,
        fileName=sub.file_name,
        fileSize=sub.file_size,
        isLate=sub.is_late,
        status=sub.status,  # type: ignore[arg-type]
        marks=sub.marks,
        feedback=sub.feedback,
    )


def list_admin_submissions(db: Session) -> list[AssignmentSubmissionResponse]:
    rows = db.scalars(
        select(AssignmentSubmission).order_by(AssignmentSubmission.submitted_at.desc())
    ).all()
    return [_submission_to_response(db, r) for r in rows]


def review_admin_submission(
    db: Session,
    submission_id: str,
    payload: AssignmentSubmissionReview,
    admin_user: User,
) -> AssignmentSubmissionResponse:
    sid = _parse_uuid(submission_id, "submission")
    sub = db.get(AssignmentSubmission, sid, with_for_update=True)
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found.")
    assignment = db.get(AssessmentAssignment, sub.assignment_id)
    if assignment.scope == "course" or (admin_user.admin_profile and admin_user.admin_profile.is_faculty):
        if payload.marks is not None and payload.marks > assignment.max_marks:
            raise HTTPException(400, "Marks exceed the maximum for this assignment.")
        if payload.status == "evaluated" and payload.marks is None:
            raise HTTPException(400, "Enter marks for an evaluated assignment.")
        sub.review_history = [*(sub.review_history or []), {
            "reviewedAt": utc_now().isoformat(), "reviewerId": str(admin_user.id),
            "status": payload.status, "marks": payload.marks, "feedback": payload.feedback,
        }]
    sub.status = payload.status
    sub.marks = payload.marks
    sub.feedback = payload.feedback
    sub.reviewed_by = admin_user.id
    sub.reviewed_at = utc_now()
    db.commit()
    db.refresh(sub)
    return _submission_to_response(db, sub)


def _get_student_active_enrolment(db: Session, student_id: uuid.UUID) -> StudentAcademicEnrolment:
    enrolment = db.scalar(
        select(StudentAcademicEnrolment)
        .where(
            StudentAcademicEnrolment.student_user_id == student_id,
            StudentAcademicEnrolment.status == "active",
        )
        .order_by(StudentAcademicEnrolment.enrolled_at.desc())
    )
    if not enrolment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active academic enrolment is required to access subject assessments.",
        )
    return enrolment


def _verify_subject_in_student_enrolment(
    db: Session, enrolment: StudentAcademicEnrolment, subject_uuid: uuid.UUID
) -> None:
    mapping = db.scalar(
        select(ProgrammeSemesterSubject).where(
            ProgrammeSemesterSubject.semester_id == enrolment.current_semester_id,
            ProgrammeSemesterSubject.subject_id == subject_uuid,
        )
    )
    if not mapping:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Subject does not belong to your enrolled programme and semester.",
        )


def list_student_subject_assignments(
    db: Session, student: User, subject_id: str
) -> list[StudentAssignmentResponse]:
    enrolment = _get_student_active_enrolment(db, student.id)
    sid = _parse_uuid(subject_id, "subject")
    assert sid is not None
    _verify_subject_in_student_enrolment(db, enrolment, sid)

    rows = db.scalars(
        select(AssessmentAssignment)
        .where(
            AssessmentAssignment.scope == "academic",
            AssessmentAssignment.subject_id == sid,
            AssessmentAssignment.status.notin_(["draft", "archived"]),
        )
        .order_by(AssessmentAssignment.deadline_at.asc().nulls_last())
    ).all()

    now = utc_now()
    results: list[StudentAssignmentResponse] = []
    for r in rows:
        if r.programme_id and r.programme_id != enrolment.programme_id:
            continue
        if r.semester_id and r.semester_id != enrolment.current_semester_id:
            continue
        availability = compute_assessment_availability(
            status_value=r.status,
            publication_at=r.publication_at,
            closing_at=r.deadline_at,
            now=now,
        )
        if availability == "hidden":
            continue
        my_sub = db.scalar(
            select(AssignmentSubmission).where(
                AssignmentSubmission.assignment_id == r.id,
                AssignmentSubmission.student_id == student.id,
            )
        )
        results.append(
            StudentAssignmentResponse(
                assignment=_assignment_to_response(db, r),
                availability=availability,
                mySubmission=_submission_to_response(db, my_sub) if my_sub else None,
            )
        )
    return results


async def submit_student_assignment(
    db: Session,
    student: User,
    assignment_id: str,
    submission_type: str,
    text_content: Optional[str],
    file: Optional[UploadFile],
    course_id: Optional[uuid.UUID] = None,
) -> AssignmentSubmissionResponse:
    enrolment = None if course_id else _get_student_active_enrolment(db, student.id)
    aid = _parse_uuid(assignment_id, "assignment")
    asg = db.get(AssessmentAssignment, aid)
    if not asg or asg.status in ("draft", "archived"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if course_id:
        modules.require_activity(db, student, course_id, asg)
        prior = db.scalar(select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == asg.id, AssignmentSubmission.student_id == student.id,
        ).with_for_update())
        if prior and prior.status in ("under_review", "evaluated"):
            raise HTTPException(409, "This submission is already under review or graded.")
    elif asg.scope != "academic":
        raise HTTPException(404, "Assignment not found.")
    if enrolment and asg.programme_id and asg.programme_id != enrolment.programme_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not enrolled in the programme for this assignment.",
        )
    if enrolment and asg.subject_id:
        _verify_subject_in_student_enrolment(db, enrolment, asg.subject_id)

    availability = compute_assessment_availability(
        status_value=asg.status,
        publication_at=asg.publication_at,
        closing_at=asg.deadline_at,
    )
    if availability == "upcoming":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assignment has not opened for submissions yet.",
        )
    if asg.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assignment is closed.",
        )
    if submission_type not in (asg.allowed_submission_types or []):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Submission format '{submission_type}' is not allowed for this assignment.",
        )

    now = _as_utc(utc_now())
    deadline = _as_utc(asg.deadline_at)
    is_late = bool(deadline and now and now > deadline)

    stored_key: Optional[str] = None
    file_name: Optional[str] = None
    file_size: Optional[str] = None
    mime_type: Optional[str] = None

    if submission_type == "text":
        if not text_content or not text_content.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Online text response cannot be empty.",
            )
    else:
        if not file:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please attach a file for this submission format.",
            )
        ext = Path(file.filename or "").suffix.lower()
        if course_id and ext not in {
            "pdf": {".pdf"}, "word": {".doc", ".docx"}, "editable_document": {".doc", ".docx"},
            "audio": {".mp3", ".wav", ".m4a"}, "video": {".mp4", ".webm", ".mov"},
        }.get(submission_type, set()):
            raise HTTPException(400, "File does not match the selected submission format.")
        if ext not in ALLOWED_SUBMISSION_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported submission file extension '{ext}'.",
            )
        content = await file.read()
        max_bytes = get_settings().MAX_UPLOAD_SIZE_MB * 1024 * 1024
        if not content or len(content) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File must be non-empty and under {get_settings().MAX_UPLOAD_SIZE_MB} MB.",
            )
        storage = get_storage_provider()
        stored_key = storage.save_file(
            content=content, extension=ext, subdir=f"submissions/{asg.id}/{student.id}"
        )
        file_name = sanitize_display_filename(file.filename)
        file_size = format_file_size(len(content))
        mime_type = file.content_type or "application/octet-stream"

    existing = db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == asg.id,
            AssignmentSubmission.student_id == student.id,
        )
    )
    if existing:
        old_key = existing.storage_key
        if enrolment:
            existing.academic_year_id = enrolment.academic_year_id
            existing.semester_id = enrolment.current_semester_id
        existing.previous_submission_at = existing.submitted_at
        existing.submission_type = submission_type
        existing.text_content = text_content.strip() if text_content else None
        existing.file_name = file_name
        existing.file_size = file_size
        existing.storage_key = stored_key
        existing.mime_type = mime_type
        existing.submitted_at = now
        existing.is_late = is_late
        existing.status = "late" if is_late else "submitted"
        if course_id:
            existing.marks = existing.feedback = None
            modules.sync_progress(db, student, course_id)
        db.commit()
        if old_key and old_key != stored_key:
            get_storage_provider().delete_file(storage_key=old_key)
        db.refresh(existing)
        return _submission_to_response(db, existing)

    sub = AssignmentSubmission(
        reference_code=f"SUB-{uuid.uuid4().hex[:8].upper()}",
        assignment_id=asg.id,
        academic_year_id=enrolment.academic_year_id if enrolment else None,
        semester_id=enrolment.current_semester_id if enrolment else None,
        student_id=student.id,
        submission_type=submission_type,
        text_content=text_content.strip() if text_content else None,
        file_name=file_name,
        file_size=file_size,
        storage_key=stored_key,
        mime_type=mime_type,
        submitted_at=now,
        is_late=is_late,
        status="late" if is_late else "submitted",
    )
    db.add(sub)
    if course_id:
        modules.sync_progress(db, student, course_id)
    db.commit()
    db.refresh(sub)
    return _submission_to_response(db, sub)


def list_student_subject_quizzes(
    db: Session, student: User, subject_id: str
) -> list[StudentQuizResponse]:
    enrolment = _get_student_active_enrolment(db, student.id)
    sid = _parse_uuid(subject_id, "subject")
    assert sid is not None
    _verify_subject_in_student_enrolment(db, enrolment, sid)

    rows = db.scalars(
        select(AssessmentQuiz)
        .where(
            AssessmentQuiz.scope == "academic",
            AssessmentQuiz.subject_id == sid,
            AssessmentQuiz.status.notin_(["draft", "archived"]),
        )
        .order_by(AssessmentQuiz.publication_at.asc().nulls_last())
    ).all()

    now = utc_now()
    results: list[StudentQuizResponse] = []
    for r in rows:
        if r.programme_id and r.programme_id != enrolment.programme_id:
            continue
        if r.semester_id and r.semester_id != enrolment.current_semester_id:
            continue
        availability = compute_assessment_availability(
            status_value=r.status,
            publication_at=r.publication_at,
            closing_at=r.closing_at,
            now=now,
        )
        if availability == "hidden":
            continue
        bank = db.get(QuestionBank, r.question_bank_id)
        pending = not bank or not bank.is_approved or not bank.is_published
        info = _quiz_to_response(db, r)
        info.retry = modules.retry_policy(student, modules.attempts_for(db, student.id, r.id),
                                          r.max_attempts, r.closing_at)
        info.maxAttempts = info.retry["limit"]
        results.append(
            StudentQuizResponse(
                quiz=info,
                availability="pending_review" if pending and availability == "available" else availability,
            )
        )
    return results


def practice_policy(db, student, bank_id):
    attempts = db.scalars(select(QuizAttempt).where(
        QuizAttempt.student_id == student.id, QuizAttempt.question_bank_id == bank_id,
        QuizAttempt.quiz_id.is_(None),
    )).all()
    return modules.retry_policy(student, attempts, resumable=False)


def limited_quiz_bank(db, bank_id):
    return db.scalar(select(AssessmentQuiz.id).where(
        AssessmentQuiz.scope == "academic", AssessmentQuiz.question_bank_id == bank_id,
        AssessmentQuiz.max_attempts.is_not(None), AssessmentQuiz.status != "archived",
    ).limit(1)) is not None


def generate_student_quiz(
    db: Session,
    *,
    student: User,
    quiz_id: Optional[str] = None,
    question_bank_id: Optional[str] = None,
    question_count: Optional[int] = None,
    course_id: Optional[uuid.UUID] = None,
) -> StudentGeneratedQuizResponse:
    """Randomly sample distinct approved MCQs (default 10) and create a persistent QuizAttempt."""
    enrolment = None if course_id else _get_student_active_enrolment(db, student.id)
    rng = random.SystemRandom()

    quiz: Optional[AssessmentQuiz] = None
    bank: Optional[QuestionBank] = None
    desired_count = question_count or 10
    quiz_title = "Practice Quiz"

    if quiz_id:
        qid = _parse_uuid(quiz_id, "quiz")
        quiz = db.get(AssessmentQuiz, qid, with_for_update=True)
        if not quiz or quiz.status in ("draft", "archived"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
        if course_id:
            modules.require_activity(db, student, course_id, quiz)
        elif quiz.scope != "academic":
            raise HTTPException(404, "Quiz not found.")
        if enrolment and quiz.programme_id and quiz.programme_id != enrolment.programme_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not enrolled in the programme for this quiz.",
            )
        if enrolment and quiz.semester_id and quiz.semester_id != enrolment.current_semester_id:
            raise HTTPException(403, "This quiz belongs to another semester.")
        if enrolment and quiz.subject_id:
            _verify_subject_in_student_enrolment(db, enrolment, quiz.subject_id)
        availability = compute_assessment_availability(
            status_value=quiz.status,
            publication_at=quiz.publication_at,
            closing_at=quiz.closing_at,
        )
        if availability != "available":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Quiz is not currently available (status: {availability}).",
            )
        history = modules.attempts_for(db, student.id, quiz.id)
        policy = modules.retry_policy(student, history, quiz.max_attempts, quiz.closing_at)
        if policy["reason"]:
            raise HTTPException(409, policy["reason"])
        latest = history[0] if history else None
        if (latest and latest.status == "in_progress"
                and (not latest.expires_at or _as_utc(latest.expires_at) > utc_now())
                and all("public" in item for item in latest.presented_questions)):
            return modules.resume_attempt(quiz, latest)
        if policy["limit"] and len(history) >= policy["limit"]:
            raise HTTPException(409, "No quiz attempts remaining.")
        bank = db.get(QuestionBank, quiz.question_bank_id)
        desired_count = quiz.questions_to_present or 10
        quiz_title = quiz.title
    elif question_bank_id:
        bid = _parse_uuid(question_bank_id, "question bank")
        bank = db.get(QuestionBank, bid, with_for_update=True)
        if not bank:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question bank not found.")
        if bank.programme_id and bank.programme_id != enrolment.programme_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not enrolled in the programme for this question bank.",
            )
        if bank.subject_id:
            _verify_subject_in_student_enrolment(db, enrolment, bank.subject_id)
        if limited_quiz_bank(db, bank.id):
            raise HTTPException(403, "This bank is reserved for a limited-attempt quiz.")
        policy = practice_policy(db, student, bank.id)
        if policy["reason"]:
            raise HTTPException(409, policy["reason"])
        quiz_title = bank.title
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either quizId or questionBankId must be provided.",
        )

    if bank and enrolment and (
        (bank.programme_id and bank.programme_id != enrolment.programme_id)
        or (bank.semester_id and bank.semester_id != enrolment.current_semester_id)
        or (quiz and bank.subject_id and bank.subject_id != quiz.subject_id)
    ):
        raise HTTPException(403, "The question bank does not belong to this class.")
    if bank and bank.course_id and bank.course_id != course_id:
        raise HTTPException(404, "Question bank not found.")
    if not bank or not bank.is_approved or not bank.is_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Question bank is not approved and published for student attempts.",
        )

    eligible = db.scalars(
        select(QuestionBankQuestion).where(
            QuestionBankQuestion.bank_id == bank.id,
            QuestionBankQuestion.question_type == "mcq",
            QuestionBankQuestion.validation_status == "valid",
            QuestionBankQuestion.is_approved.is_(True),
            QuestionBankQuestion.correct_option_index.is_not(None),
        )
    ).all()

    if course_id:
        modules.validate_target(db, quiz)
        eligible = [q for q in eligible if modules.valid_mcq(q, quiz.three_question_mode)]
    if len(eligible) < desired_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Cannot generate {desired_count} questions: only {len(eligible)} "
                f"approved valid MCQ questions are available in '{bank.title}'."
            ),
        )

    selected = rng.sample(list(eligible), desired_count)
    rng.shuffle(selected)

    prev_attempts = max((a.attempt_number for a in history), default=0) if quiz else policy["used"]
    presented_storage: list[dict] = []
    client_questions: list[StudentQuizQuestion] = []

    for order_idx, q in enumerate(selected, start=1):
        opts = list(q.options or [])
        indexed_opts = list(enumerate(opts))
        rng.shuffle(indexed_opts)

        option_mapping: dict[str, int] = {}
        client_opts: list[StudentQuizQuestionOption] = []
        for pos, (orig_idx, opt_text) in enumerate(indexed_opts):
            key = chr(65 + pos)
            option_mapping[key] = orig_idx
            client_opts.append(StudentQuizQuestionOption(key=key, text=opt_text))

        presented_storage.append(
            {
                "questionId": str(q.id),
                "order": order_idx,
                "optionMapping": option_mapping,
            }
        )
        client_questions.append(
            StudentQuizQuestion(
                questionId=str(q.id),
                order=order_idx,
                questionText=q.question_text,
                options=client_opts,
            )
        )

        if quiz:
            # Freeze both display and grading data across question-bank edits.
            presented_storage[-1].update(
                public=client_questions[-1].model_dump(), correctIndex=q.correct_option_index,
            )

    started_at = utc_now()
    time_limit_minutes = (
        int(quiz.time_limit_minutes)
        if quiz and quiz.time_limit_minutes is not None and quiz.time_limit_minutes > 0
        else None
    )
    expires_at = (
        started_at + timedelta(minutes=time_limit_minutes)
        if time_limit_minutes is not None
        else None
    )
    if quiz and policy["deadline"]:
        closing = policy["deadline"]
        if started_at >= closing:
            raise HTTPException(409, "The assessment window has expired.")
        expires_at = min(expires_at, closing) if expires_at else closing
    passing_percentage = int(quiz.passing_percentage) if quiz else 60

    attempt = QuizAttempt(
        attempt_number=int(prev_attempts) + 1,
        student_id=student.id,
        quiz_id=quiz.id if quiz else None,
        question_bank_id=bank.id,
        programme_id=enrolment.programme_id if enrolment else None,
        semester_id=enrolment.current_semester_id if enrolment else None,
        subject_id=quiz.subject_id if quiz else bank.subject_id,
        selected_question_ids=[str(q.id) for q in selected],
        presented_questions=presented_storage,
        total_questions=len(selected),
        max_score=quiz.max_marks if quiz else len(selected),
        passing_percentage=passing_percentage,
        passed=None,
        time_limit_minutes=time_limit_minutes,
        expires_at=expires_at,
        status="in_progress",
        created_at=started_at,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return StudentGeneratedQuizResponse(
        attemptId=str(attempt.id),
        attemptNumber=attempt.attempt_number,
        quizId=str(quiz.id) if quiz else None,
        questionBankId=str(bank.id),
        title=quiz_title,
        totalQuestions=attempt.total_questions,
        maxScore=attempt.max_score,
        passingPercentage=attempt.passing_percentage,
        timeLimitMinutes=attempt.time_limit_minutes,
        expiresAt=_as_utc(attempt.expires_at),
        createdAt=_as_utc(attempt.created_at),
        questions=client_questions,
    )


def submit_student_quiz_attempt(
    db: Session,
    *,
    student: User,
    attempt_id: str,
    answers: dict[str, str],
    course_id: Optional[uuid.UUID] = None,
) -> StudentQuizResultResponse:
    """Authoritative backend grading for a student's generated quiz attempt."""
    aid = _parse_uuid(attempt_id, "attempt")
    attempt = db.get(QuizAttempt, aid, with_for_update=True)
    if not attempt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz attempt not found.")
    if attempt.student_id != student.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorised to submit this quiz attempt.",
        )
    target_quiz = db.get(AssessmentQuiz, attempt.quiz_id) if attempt.quiz_id else None
    if course_id:
        modules.require_activity(db, student, course_id, target_quiz)
    elif target_quiz and target_quiz.scope == "course":
        raise HTTPException(404, "Quiz attempt not found.")
    if target_quiz and not course_id:
        enrolment = _get_student_active_enrolment(db, student.id)
        if (attempt.programme_id != enrolment.programme_id or attempt.semester_id != enrolment.current_semester_id
                or target_quiz.status not in ("scheduled", "published")
                or (target_quiz.closing_at and _as_utc(target_quiz.closing_at) <= utc_now())):
            raise HTTPException(403, "Quiz no longer available for this enrolment.")
    if attempt.status == "submitted":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This quiz attempt has already been submitted.",
        )

    now = utc_now()
    if not target_quiz and student.role == "student":
        practice = practice_policy(db, student, attempt.question_bank_id)
        if practice["deadline"] and now >= practice["deadline"]:
            raise HTTPException(403, "The assessment window has expired.")
    if target_quiz and student.role == "student":
        history = modules.attempts_for(db, student.id, target_quiz.id)
        policy = modules.retry_policy(student, history, target_quiz.max_attempts, target_quiz.closing_at)
        if attempt.attempt_number > policy["limit"] or (policy["deadline"] and now >= policy["deadline"]):
            raise HTTPException(403, "Assessment eligibility has expired.")
    if attempt.expires_at is not None:
        exp_utc = (
            attempt.expires_at.replace(tzinfo=timezone.utc)
            if attempt.expires_at.tzinfo is None
            else attempt.expires_at
        )
        if now >= exp_utc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Quiz attempt time limit has expired.",
            )

    presented = list(attempt.presented_questions or [])
    valid_q_ids = {item["questionId"] for item in presented}
    for supplied_qid in answers.keys():
        if supplied_qid not in valid_q_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Question ID '{supplied_qid}' is not part of this attempt.",
            )

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0

    for item in presented:
        qid_str = item["questionId"]
        option_mapping: dict[str, int] = item.get("optionMapping") or {}
        selected_key = answers.get(qid_str)
        if not selected_key:
            unanswered_count += 1
            continue
        selected_key_upper = selected_key.strip().upper()
        if selected_key_upper not in option_mapping:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid option '{selected_key}' for question '{qid_str}'.",
            )
        orig_idx = option_mapping[selected_key_upper]
        if "correctIndex" in item:
            correct_index = item["correctIndex"]
        else:
            q_row = db.get(QuestionBankQuestion, uuid.UUID(qid_str))
            correct_index = q_row.correct_option_index if q_row else None
        if orig_idx == correct_index:
            correct_count += 1
        else:
            incorrect_count += 1

    total = len(presented)
    max_score = attempt.max_score if attempt.quiz_id else total
    score = round(correct_count * max_score / total) if total else 0
    percentage = round(correct_count * 100.0 / total, 2) if total else 0.0
    passed = percentage >= float(attempt.passing_percentage)

    attempt.submitted_answers = {k: v.strip().upper() for k, v in answers.items()}
    attempt.correct_count = correct_count
    attempt.incorrect_count = incorrect_count
    attempt.unanswered_count = unanswered_count
    attempt.score = score
    attempt.max_score = max_score
    attempt.percentage = percentage
    attempt.passed = passed
    attempt.status = "submitted"
    attempt.submitted_at = now
    if course_id:
        modules.sync_progress(db, student, course_id)
    db.commit()
    db.refresh(attempt)

    quiz = db.get(AssessmentQuiz, attempt.quiz_id) if attempt.quiz_id else None
    bank = db.get(QuestionBank, attempt.question_bank_id)
    title = quiz.title if quiz else (bank.title if bank else "Generated Quiz")

    return StudentQuizResultResponse(
        attemptId=str(attempt.id),
        attemptNumber=attempt.attempt_number,
        quizTitle=title, quizId=str(attempt.quiz_id) if attempt.quiz_id else None,
        totalQuestions=attempt.total_questions,
        correctCount=attempt.correct_count,
        incorrectCount=attempt.incorrect_count,
        unansweredCount=attempt.unanswered_count,
        score=attempt.score,
        maxScore=attempt.max_score,
        percentage=attempt.percentage,
        passingPercentage=attempt.passing_percentage,
        passed=attempt.passed,
        timeLimitMinutes=attempt.time_limit_minutes,
        expiresAt=_as_utc(attempt.expires_at),
        status="submitted",
        createdAt=_as_utc(attempt.created_at),
        submittedAt=attempt.submitted_at,
    )


def list_student_quiz_attempts(db: Session, student: User) -> list[StudentQuizResultResponse]:
    rows = db.scalars(
        select(QuizAttempt)
        .outerjoin(AssessmentQuiz, QuizAttempt.quiz_id == AssessmentQuiz.id)
        .where(QuizAttempt.student_id == student.id,
               (QuizAttempt.quiz_id.is_(None)) | (AssessmentQuiz.scope == "academic"))
        .order_by(QuizAttempt.created_at.desc())
    ).all()
    results: list[StudentQuizResultResponse] = []
    for att in rows:
        quiz = db.get(AssessmentQuiz, att.quiz_id) if att.quiz_id else None
        bank = db.get(QuestionBank, att.question_bank_id)
        title = quiz.title if quiz else (bank.title if bank else "Generated Quiz")
        results.append(
            StudentQuizResultResponse(
                attemptId=str(att.id),
                attemptNumber=att.attempt_number,
                quizTitle=title, quizId=str(att.quiz_id) if att.quiz_id else None,
                totalQuestions=att.total_questions,
                correctCount=att.correct_count,
                incorrectCount=att.incorrect_count,
                unansweredCount=att.unanswered_count,
                score=att.score,
                maxScore=att.max_score,
                percentage=att.percentage,
                passingPercentage=att.passing_percentage,
                passed=att.passed,
                timeLimitMinutes=att.time_limit_minutes,
                expiresAt=_as_utc(att.expires_at),
                status=att.status,  # type: ignore[arg-type]
                createdAt=att.created_at,
                submittedAt=att.submitted_at,
            )
        )
    return results


def list_admin_quiz_attempts(db: Session) -> list[AdminQuizAttemptResponse]:
    rows = db.scalars(
        select(QuizAttempt).order_by(QuizAttempt.created_at.desc())
    ).all()
    results: list[AdminQuizAttemptResponse] = []
    for att in rows:
        stu = db.get(User, att.student_id)
        quiz = db.get(AssessmentQuiz, att.quiz_id) if att.quiz_id else None
        bank = db.get(QuestionBank, att.question_bank_id)
        results.append(
            AdminQuizAttemptResponse(
                attemptId=str(att.id),
                attemptNumber=att.attempt_number,
                studentId=str(att.student_id),
                studentName=stu.full_name if stu else "Student",
                studentEmail=stu.email if stu else "",
                quizTitle=quiz.title if quiz else (bank.title if bank else "Generated Quiz"),
                questionBankTitle=bank.title if bank else "Question Bank",
                moduleTitle=db.get(CourseModule, quiz.module_id).title if quiz and quiz.module_id else None,
                expired=bool(att.status == "in_progress" and att.expires_at and _as_utc(att.expires_at) <= utc_now()),
                totalQuestions=att.total_questions,
                selectedQuestionIds=list(att.selected_question_ids or []),
                score=att.score,
                maxScore=att.max_score,
                percentage=att.percentage,
                passingPercentage=att.passing_percentage,
                passed=att.passed,
                status=att.status,  # type: ignore[arg-type]
                createdAt=att.created_at,
                submittedAt=att.submitted_at,
            )
        )
    return results
