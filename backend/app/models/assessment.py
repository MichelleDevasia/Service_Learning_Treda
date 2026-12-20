import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.security import utc_now
from app.db.session import Base


class AssessmentAssignment(Base):
    module_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("course_modules.id", ondelete="RESTRICT"), index=True
    )
    is_required: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    __tablename__ = "assessment_assignments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    content_method: Mapped[str] = mapped_column(String(20), nullable=False, default="text")
    rich_text_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    attachment_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    attachment_file_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    attachment_file_size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    attachment_storage_key: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    attachment_mime_type: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)

    scope: Mapped[str] = mapped_column(String(20), nullable=False, default="academic")
    programme_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    semester_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True, index=True
    )
    subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True, index=True
    )
    course_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )

    max_marks: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    allowed_submission_types: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    publication_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    deadline_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="draft", index=True)

    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    submissions: Mapped[list["AssignmentSubmission"]] = relationship(
        "AssignmentSubmission", back_populates="assignment", cascade="all, delete-orphan"
    )


class QuestionBank(Base):
    __tablename__ = "question_banks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    programme_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    semester_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True, index=True
    )
    subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True, index=True
    )
    course_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    subject_or_course_label: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="Core")

    # Source document & extraction metadata
    source_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source_file_size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    source_mime_type: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    storage_provider: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    storage_key: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    uploaded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    extraction_status: Mapped[str] = mapped_column(String(40), nullable=False, default="manual")
    extraction_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    total_extracted_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    valid_extracted_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    needs_correction_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duplicate_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failed_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    questions: Mapped[list["QuestionBankQuestion"]] = relationship(
        "QuestionBankQuestion",
        back_populates="bank",
        cascade="all, delete-orphan",
        order_by="QuestionBankQuestion.question_order",
    )


class QuestionBankQuestion(Base):
    __tablename__ = "question_bank_questions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    bank_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("question_banks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    question_type: Mapped[str] = mapped_column(String(30), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="Core")
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[Optional[list[str]]] = mapped_column(JSONB, nullable=True)
    option_labels: Mapped[Optional[list[str]]] = mapped_column(JSONB, nullable=True)
    correct_option_index: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    correct_boolean: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    expected_answer: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    marks: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    validation_status: Mapped[str] = mapped_column(String(30), nullable=False, default="valid")
    validation_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    bank: Mapped["QuestionBank"] = relationship("QuestionBank", back_populates="questions")


class AssessmentQuiz(Base):
    max_attempts: Mapped[Optional[int]] = mapped_column(Integer)
    three_question_mode: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    module_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("course_modules.id", ondelete="RESTRICT"), index=True
    )
    is_required: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    __tablename__ = "assessment_quizzes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    scope: Mapped[str] = mapped_column(String(20), nullable=False, default="academic")
    programme_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    semester_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True, index=True
    )
    subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True, index=True
    )
    course_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    question_bank_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("question_banks.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    questions_to_present: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    max_marks: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    passing_percentage: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    time_limit_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    publication_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    closing_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="draft", index=True)

    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class AssignmentSubmission(Base):
    review_history: Mapped[Optional[list[dict]]] = mapped_column(JSONB)
    __tablename__ = "assignment_submissions"
    academic_year_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("academic_years.id", ondelete="SET NULL"))
    semester_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("semesters.id", ondelete="SET NULL"))

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reference_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessment_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    submission_type: Mapped[str] = mapped_column(String(30), nullable=False)
    text_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    file_size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    storage_key: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)

    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    previous_submission_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_late: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="submitted", index=True)
    marks: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    assignment: Mapped["AssessmentAssignment"] = relationship("AssessmentAssignment", back_populates="submissions")


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quiz_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessment_quizzes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    question_bank_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("question_banks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    programme_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True
    )
    semester_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True
    )
    subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True
    )

    selected_question_ids: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    presented_questions: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list)
    submitted_answers: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    incorrect_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unanswered_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    percentage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    passing_percentage: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    passed: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    time_limit_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="in_progress", index=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
