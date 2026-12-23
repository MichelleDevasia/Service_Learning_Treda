import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.user import utc_now

if TYPE_CHECKING:
    from app.models.academic import LearningMaterial
    from app.models.user import User


class CourseCategory(Base):
    """Course catalogue category."""

    __tablename__ = "course_categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(150), unique=True, index=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    courses: Mapped[list["Course"]] = relationship(back_populates="category")


class Course(Base):
    """Independent certification/skill course available to eligible learners."""

    __tablename__ = "courses"
    __table_args__ = (
        CheckConstraint(
            "difficulty_level IN ('Beginner', 'Intermediate', 'Advanced')",
            name="ck_courses_difficulty_level",
        ),
        CheckConstraint(
            "status IN ('draft', 'published', 'archived')",
            name="ck_courses_status",
        ),
        CheckConstraint("estimated_hours >= 0", name="ck_courses_estimated_hours_nonneg"),
        CheckConstraint("price >= 0", name="ck_courses_price_nonneg"),
        CheckConstraint(
            "default_doc_reading_seconds IS NULL OR (default_doc_reading_seconds >= 1 AND default_doc_reading_seconds <= 14400)",
            name="ck_courses_default_doc_reading_seconds_range",
        ),
        CheckConstraint("access_days IS NULL OR access_days BETWEEN 1 AND 3650", name="ck_courses_access_days"),
        CheckConstraint("access_days IS NULL OR access_ends_at IS NULL", name="ck_courses_access_policy"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("course_categories.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    course_code: Mapped[Optional[str]] = mapped_column(String(50), unique=True, index=True, nullable=True)
    short_description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    language: Mapped[str] = mapped_column(String(60), nullable=False, default="English")
    supported_languages: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    difficulty_level: Mapped[str] = mapped_column(String(30), nullable=False, default="Beginner")
    estimated_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    access_ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    access_days: Mapped[Optional[int]] = mapped_column(Integer)
    default_doc_reading_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    course_type: Mapped[str] = mapped_column(String(40), nullable=False, default="certification", index=True)
    price: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_free: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_students: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    allow_community_users: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)
    learning_outcomes: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    prerequisites: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    created_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    category: Mapped["CourseCategory"] = relationship(back_populates="courses")
    created_by: Mapped[Optional["User"]] = relationship(foreign_keys=[created_by_id])
    instructors: Mapped[list["CourseInstructor"]] = relationship(
        back_populates="course", cascade="all, delete-orphan"
    )
    modules: Mapped[list["CourseModule"]] = relationship(
        back_populates="course", cascade="all, delete-orphan", order_by="CourseModule.sequence_order"
    )
    enrolments: Mapped[list["CourseEnrolment"]] = relationship(back_populates="course")


class CourseInstructor(Base):
    """Instructor assignment linking existing users/faculty metadata to courses."""

    __tablename__ = "course_instructors"
    __table_args__ = (
        Index(
            "uq_course_instructor_user",
            "course_id",
            "instructor_user_id",
            unique=True,
            postgresql_where=text("instructor_user_id IS NOT NULL"),
            sqlite_where=text("instructor_user_id IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    instructor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    designation: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    organization: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    course: Mapped["Course"] = relationship(back_populates="instructors")
    user: Mapped[Optional["User"]] = relationship(foreign_keys=[instructor_user_id])


class CourseModule(Base):
    """Ordered instructional module within a course."""

    __tablename__ = "course_modules"
    __table_args__ = (
        CheckConstraint("sequence_order >= 1", name="ck_course_modules_sequence_positive"),
        UniqueConstraint("course_id", "sequence_order", name="uq_course_modules_order"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    course: Mapped["Course"] = relationship(back_populates="modules")
    lessons: Mapped[list["CourseLesson"]] = relationship(
        back_populates="module", cascade="all, delete-orphan", order_by="CourseLesson.sequence_order"
    )


class CourseLesson(Base):
    """Ordered lesson inside a course module supporting video, document, text, or external resources."""

    __tablename__ = "course_lessons"
    __table_args__ = (
        CheckConstraint(
            "lesson_type IN ('video', 'document', 'text', 'external_resource')",
            name="ck_course_lessons_type",
        ),
        CheckConstraint("sequence_order >= 1", name="ck_course_lessons_sequence_positive"),
        CheckConstraint("duration_seconds IS NULL OR duration_seconds >= 0", name="ck_course_lessons_duration"),
        UniqueConstraint("module_id", "sequence_order", name="uq_course_lessons_order"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_modules.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    lesson_type: Mapped[str] = mapped_column(String(30), nullable=False, default="video", index=True)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    content_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resource_url: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    allow_forward_seek: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    video_provider: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    bunny_video_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    video_storage_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    video_mime_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    video_file_size_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    video_upload_status: Mapped[str] = mapped_column(String(30), nullable=False, default="none")
    video_processing_status: Mapped[str] = mapped_column(String(30), nullable=False, default="unconfigured")
    video_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    video_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    video_resolution: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    is_transcoded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    key_takeaways: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    module: Mapped["CourseModule"] = relationship(back_populates="lessons")
    materials: Mapped[list["LearningMaterial"]] = relationship(
        back_populates="lesson", cascade="all, delete-orphan"
    )


class CourseEnrolment(Base):
    """Course enrolment for Student and Community User learners."""

    __tablename__ = "course_enrolments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'completed', 'cancelled', 'suspended')",
            name="ck_course_enrolments_status",
        ),
        Index(
            "uq_course_enrolment_active_user_course",
            "user_id",
            "course_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
            sqlite_where=text("status = 'active'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("courses.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="active", index=True)
    enrolled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship(foreign_keys=[user_id])
    course: Mapped["Course"] = relationship(back_populates="enrolments")
