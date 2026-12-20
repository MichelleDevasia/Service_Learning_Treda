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
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.security import utc_now
from app.db.session import Base

JSON_LIST_TYPE = JSON().with_variant(JSONB(), "postgresql")


class AcademicVideoProgress(Base):
    """One active session per learner, material and content version."""
    __tablename__ = "academic_video_progress"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    material_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("learning_materials.id", ondelete="CASCADE"), primary_key=True)
    content_version: Mapped[int] = mapped_column(Integer, primary_key=True)
    active_session_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid)
    last_heartbeat_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    last_sequence: Mapped[int] = mapped_column(Integer, default=0)
    last_position_seconds: Mapped[float] = mapped_column(Float, default=0)
    max_watched_seconds: Mapped[float] = mapped_column(Float, default=0)
    playback_rate: Mapped[float] = mapped_column(Float, default=1)
    time_credit: Mapped[float] = mapped_column(Float, default=0)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


class VideoPlaybackProgress(Base):
    """Persistent per-learner video playback position and accumulated eligible seconds."""

    __tablename__ = "video_playback_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "lesson_id", name="uq_video_progress_user_lesson"),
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

    last_position_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_watched_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    accumulated_watched_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    watched_segments: Mapped[list] = mapped_column(JSON_LIST_TYPE, nullable=False, default=list)
    video_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    active_session_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), nullable=True)
    last_event_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class VideoPlaybackSession(Base):
    """Server-tracked video playback session for anti-tamper & duplicate-event protection."""

    __tablename__ = "video_playback_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    progress_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("video_playback_progress.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_heartbeat_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    time_credit: Mapped[float] = mapped_column(Float, default=0, server_default="0")
    start_position_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    last_position_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    eligible_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    playback_rate: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    last_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active", index=True)


class DocumentReadingProgress(Base):
    """Persistent per-learner document reading position, visited pages/sections, and active time."""

    __tablename__ = "document_reading_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "material_id", name="uq_doc_progress_user_material"),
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

    current_page: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_pages: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    visited_pages: Mapped[list[int]] = mapped_column(JSON_LIST_TYPE, nullable=False, default=list)
    scroll_percent: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    reached_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    end_confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    accumulated_active_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_active_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    review_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class DocumentReadingSession(Base):
    """Server-tracked document reading session enforcing visibility and 5-minute inactivity rules."""

    __tablename__ = "document_reading_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    progress_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("document_reading_progress.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learning_materials.id", ondelete="CASCADE"), index=True, nullable=False
    )
    rereading_cycle_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("document_rereading_cycles.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_heartbeat_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    eligible_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active", index=True)


class VideoLessonCompletion(Base):
    """Persistent version-scoped video lesson completion record (retains history across video replacements)."""

    __tablename__ = "video_lesson_completions"
    __table_args__ = (
        UniqueConstraint("user_id", "lesson_id", "video_version", name="uq_video_completion_user_lesson_version"),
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
    video_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class DocumentLessonCompletion(Base):
    """Persistent version-scoped document completion record (retains history across document replacements)."""

    __tablename__ = "document_lesson_completions"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "material_id",
            "content_version",
            name="uq_doc_completion_user_material_version",
        ),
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
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    required_reading_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    accumulated_active_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class LessonActivityCompletion(Base):
    """Persistent content-hash-scoped completion record for text and external_resource lessons."""

    __tablename__ = "lesson_activity_completions"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "lesson_id",
            "content_hash",
            name="uq_lesson_activity_completion_user_lesson_hash",
        ),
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
    lesson_type: Mapped[str] = mapped_column(String(30), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
