from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ClassSession(Base):
    __tablename__ = "academic_class_sessions"
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="ck_class_session_time_order"),
        Index("ix_class_sessions_cohort_subject_start", "academic_year_id", "mapping_id", "starts_at"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    mapping_id: Mapped[UUID] = mapped_column(ForeignKey("programme_semester_subjects.id", ondelete="RESTRICT"))
    academic_year_id: Mapped[UUID] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"))
    title: Mapped[str] = mapped_column(String(160))
    location: Mapped[str] = mapped_column(String(160), default="")
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    cancelled: Mapped[bool] = mapped_column(default=False)


class ClassAttendance(Base):
    __tablename__ = "academic_class_attendance"
    __table_args__ = (
        CheckConstraint("status IN ('present', 'absent', 'excused')", name="ck_class_attendance_status"),
        Index("ix_class_attendance_enrolment", "enrolment_id"),
    )

    session_id: Mapped[UUID] = mapped_column(ForeignKey("academic_class_sessions.id", ondelete="RESTRICT"), primary_key=True)
    enrolment_id: Mapped[UUID] = mapped_column(ForeignKey("student_academic_enrolments.id", ondelete="RESTRICT"), primary_key=True)
    status: Mapped[str] = mapped_column(String(12))
