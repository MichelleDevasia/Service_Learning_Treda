from datetime import datetime
from typing import Optional
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.security import utc_now
from app.db.session import Base

JSON_TYPE = JSON().with_variant(JSONB(), "postgresql")


class DocumentKnowledgeAssessment(Base):
    """Admin-authored 3-question knowledge assessment tied to a specific document content_version."""

    __tablename__ = "document_knowledge_assessments"
    __table_args__ = (
        UniqueConstraint(
            "material_id",
            "content_version",
            name="uq_doc_assessment_material_version",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learning_materials.id", ondelete="CASCADE"), index=True, nullable=False
    )
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    review_position_policy: Mapped[str] = mapped_column(
        String(30), nullable=False, default="beginning"
    )
    created_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    questions: Mapped[list["DocumentAssessmentQuestion"]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
        order_by="DocumentAssessmentQuestion.display_order",
    )
    attempts: Mapped[list["DocumentAssessmentAttempt"]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
    )


class DocumentAssessmentQuestion(Base):
    """Single MCQ inside a 3-question DocumentKnowledgeAssessment."""

    __tablename__ = "document_assessment_questions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[dict]] = mapped_column(JSON_TYPE, nullable=False, default=list)
    correct_option_id: Mapped[str] = mapped_column(String(64), nullable=False)
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    assessment: Mapped["DocumentKnowledgeAssessment"] = relationship(back_populates="questions")


class DocumentAssessmentAttempt(Base):
    """Server-graded learner attempt on a DocumentKnowledgeAssessment."""

    __tablename__ = "document_assessment_attempts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learning_materials.id", ondelete="CASCADE"), index=True, nullable=False
    )
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    attempt_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unlocked_by_cycle_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_rereading_cycles.id", ondelete="SET NULL", use_alter=True, name="fk_attempt_unlocked_by_cycle"),
        index=True,
        nullable=True,
    )
    client_submission_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    selected_answers: Mapped[list[dict]] = mapped_column(JSON_TYPE, nullable=False, default=list)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    score_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    assessment: Mapped["DocumentKnowledgeAssessment"] = relationship(back_populates="attempts")


class DocumentRereadingCycle(Base):
    """Mandatory rereading cycle triggered by a failed document knowledge assessment attempt."""

    __tablename__ = "document_rereading_cycles"
    __table_args__ = (
        UniqueConstraint("failed_attempt_id", name="uq_reread_cycle_failed_attempt"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learning_materials.id", ondelete="CASCADE"), index=True, nullable=False
    )
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    cycle_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    failed_attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_assessment_attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    failed_attempt_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    review_position_policy: Mapped[str] = mapped_column(String(30), nullable=False, default="beginning")
    starting_page: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    current_page: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_pages: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_page_visited: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    visited_pages: Mapped[list[int]] = mapped_column(JSON_TYPE, nullable=False, default=list)
    scroll_percent: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    reached_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    end_confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    required_reading_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    accumulated_active_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="awaiting_rereading", index=True
    )
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_active_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
