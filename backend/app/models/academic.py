import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING, Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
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
    from app.models.course import CourseLesson
    from app.models.user import StudentProfile, User


class AcademicProgramme(Base):
    """Institutional academic programme (e.g. MSW, BSW, PGDCC)."""

    __tablename__ = "academic_programmes"
    __table_args__ = (
        CheckConstraint("total_semesters >= 1", name="ck_academic_programmes_total_semesters"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    department: Mapped[str] = mapped_column(String(200), nullable=False)
    degree_type: Mapped[str] = mapped_column(String(50), nullable=False, default="Postgraduate")
    duration_label: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    total_semesters: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    semesters: Mapped[list["Semester"]] = relationship(
        back_populates="programme", order_by="Semester.semester_number"
    )
    enrolments: Mapped[list["StudentAcademicEnrolment"]] = relationship(back_populates="programme")


class AcademicYear(Base):
    """Academic cohort/calendar year (e.g. 2026-2028) with single-current-year enforcement."""

    __tablename__ = "academic_years"
    __table_args__ = (
        CheckConstraint(
            "(start_date IS NULL OR end_date IS NULL) OR (end_date > start_date)",
            name="ck_academic_years_date_order",
        ),
        CheckConstraint(
            "NOT is_current OR is_active",
            name="ck_academic_year_current_must_be_active",
        ),
        Index(
            "uq_academic_years_single_current",
            "is_current",
            unique=True,
            postgresql_where=text("is_current IS TRUE"),
            sqlite_where=text("is_current = 1"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    label: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    enrolments: Mapped[list["StudentAcademicEnrolment"]] = relationship(back_populates="academic_year")


class Semester(Base):
    """Programme-owned ordered semester (1..total_semesters)."""

    __tablename__ = "semesters"
    __table_args__ = (
        CheckConstraint("semester_number >= 1", name="ck_semesters_number_positive"),
        UniqueConstraint("programme_id", "semester_number", name="uq_semesters_programme_number"),
        UniqueConstraint("id", "programme_id", name="uq_semesters_id_programme"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    programme_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("academic_programmes.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    semester_number: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    programme: Mapped["AcademicProgramme"] = relationship(back_populates="semesters")
    subject_mappings: Mapped[list["ProgrammeSemesterSubject"]] = relationship(
        back_populates="semester", cascade="all, delete-orphan"
    )


class Subject(Base):
    """Reusable academic subject catalog mapped to programme semesters."""

    __tablename__ = "subjects"
    __table_args__ = (
        CheckConstraint("credits >= 0", name="ck_subjects_credits_nonneg"),
        CheckConstraint("hours >= 0", name="ck_subjects_hours_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    credits: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    hours: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    faculty_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    faculty_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    faculty_role: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    color_accent: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    mind_map_topics: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    faculty_user: Mapped[Optional["User"]] = relationship(foreign_keys=[faculty_user_id])
    semester_mappings: Mapped[list["ProgrammeSemesterSubject"]] = relationship(back_populates="subject")
    chapters: Mapped[list["SubjectChapter"]] = relationship(
        back_populates="subject", cascade="all, delete-orphan", order_by="SubjectChapter.chapter_number"
    )
    materials: Mapped[list["LearningMaterial"]] = relationship(
        back_populates="subject", cascade="all, delete-orphan", overlaps="materials,chapter"
    )


class ProgrammeSemesterSubject(Base):
    """Many-to-many mapping between programme-owned semesters and subjects."""

    __tablename__ = "programme_semester_subjects"
    __table_args__ = (
        UniqueConstraint("semester_id", "subject_id", name="uq_programme_semester_subject"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    semester_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("semesters.id", ondelete="CASCADE"), index=True, nullable=False
    )
    subject_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("subjects.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    is_elective: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    semester: Mapped["Semester"] = relationship(back_populates="subject_mappings")
    subject: Mapped["Subject"] = relationship(back_populates="semester_mappings")


class SubjectChapter(Base):
    """Ordered curriculum chapter or syllabus unit within an academic subject."""

    __tablename__ = "subject_chapters"
    __table_args__ = (
        CheckConstraint("chapter_number >= 1", name="ck_subject_chapters_number_positive"),
        UniqueConstraint("subject_id", "chapter_number", name="uq_subject_chapters_number"),
        UniqueConstraint("id", "subject_id", name="uq_subject_chapters_id_subject"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    subject_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    chapter_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recommended_hours: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    topics: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    learning_outcomes: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    subject: Mapped["Subject"] = relationship(back_populates="chapters")
    materials: Mapped[list["LearningMaterial"]] = relationship(
        back_populates="chapter",
        primaryjoin="and_(SubjectChapter.id==LearningMaterial.chapter_id, SubjectChapter.subject_id==LearningMaterial.subject_id)",
        foreign_keys="[LearningMaterial.chapter_id, LearningMaterial.subject_id]",
        overlaps="materials,subject",
    )


class LearningMaterial(Base):
    """Shared learning material entity (academic subject/chapter OR course lesson materials)."""

    __tablename__ = "learning_materials"
    __table_args__ = (
        CheckConstraint(
            "material_type IN ('video', 'document', 'syllabus', 'pyq', 'link')",
            name="ck_learning_materials_type",
        ),
        CheckConstraint(
            "(subject_id IS NOT NULL AND lesson_id IS NULL) OR (subject_id IS NULL AND lesson_id IS NOT NULL)",
            name="ck_learning_material_single_owner",
        ),
        CheckConstraint(
            "NOT (lesson_id IS NOT NULL AND chapter_id IS NOT NULL)",
            name="ck_learning_material_no_chapter_on_lesson",
        ),
        ForeignKeyConstraint(
            ["chapter_id", "subject_id"],
            ["subject_chapters.id", "subject_chapters.subject_id"],
            ondelete="RESTRICT",
            name="fk_material_chapter_belongs_to_subject",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    subject_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), index=True, nullable=True
    )
    chapter_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), index=True, nullable=True
    )
    lesson_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("course_lessons.id", ondelete="CASCADE"), index=True, nullable=True
    )
    material_type: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_url: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    allow_forward_seek: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    video_provider: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    bunny_video_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    required_reading_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    file_type: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    file_size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    storage_provider: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    storage_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    original_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    file_size_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    folder: Mapped[Optional[str]] = mapped_column(String(40), index=True, nullable=True)
    language_code: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    key_takeaways: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    metadata_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    subject: Mapped[Optional["Subject"]] = relationship(
        back_populates="materials", overlaps="materials,chapter"
    )
    chapter: Mapped[Optional["SubjectChapter"]] = relationship(
        back_populates="materials",
        foreign_keys=[chapter_id, subject_id],
        overlaps="materials,subject",
    )
    lesson: Mapped[Optional["CourseLesson"]] = relationship(back_populates="materials")


class StudentAcademicEnrolment(Base):
    """Canonical student academic enrolment tracking programme, cohort year, and current semester."""

    __tablename__ = "student_academic_enrolments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'completed', 'deferred', 'withdrawn')",
            name="ck_enrolment_status",
        ),
        ForeignKeyConstraint(
            ["current_semester_id", "programme_id"],
            ["semesters.id", "semesters.programme_id"],
            ondelete="RESTRICT",
            name="fk_enrolment_semester_belongs_to_programme",
        ),
        Index(
            "uq_student_active_programme_enrolment",
            "student_user_id",
            "programme_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
            sqlite_where=text("status = 'active'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    student_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("student_profiles.user_id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    programme_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("academic_programmes.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    academic_year_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("academic_years.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    current_semester_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("semesters.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="active", index=True)
    enrolled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    student_profile: Mapped["StudentProfile"] = relationship(back_populates="academic_enrolments")
    programme: Mapped["AcademicProgramme"] = relationship(back_populates="enrolments")
    academic_year: Mapped["AcademicYear"] = relationship(back_populates="enrolments")
    current_semester: Mapped["Semester"] = relationship(
        foreign_keys=[current_semester_id],
        overlaps="enrolments,programme",
    )
