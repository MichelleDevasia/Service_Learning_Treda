from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.user import utc_now


class FinalExam(Base):
    __tablename__ = "course_final_exams"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    course_id: Mapped[UUID] = mapped_column(ForeignKey("courses.id", ondelete="RESTRICT"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    question_count: Mapped[int]
    passing_percentage: Mapped[int]
    minutes: Mapped[int]
    published: Mapped[bool]


class FinalQuestionBank(Base):
    __tablename__ = "final_exam_question_banks"

    exam_id: Mapped[UUID] = mapped_column(ForeignKey("course_final_exams.id", ondelete="CASCADE"), primary_key=True)
    questions: Mapped[list[dict]] = mapped_column(JSON)


class FinalAttempt(Base):
    __tablename__ = "course_final_attempts"
    __table_args__ = (Index("ix_final_attempt_exam_learner", "exam_id", "user_id"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    exam_id: Mapped[UUID] = mapped_column(ForeignKey("course_final_exams.id", ondelete="RESTRICT"))
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    questions: Mapped[list[dict]] = mapped_column(JSON)
    incidents: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="in_progress")
    percentage: Mapped[int | None]
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class CourseCertificate(Base):
    __tablename__ = "course_certificates"
    __table_args__ = (UniqueConstraint("course_id", "user_id", name="uq_course_certificate_learner"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    course_id: Mapped[UUID] = mapped_column(ForeignKey("courses.id", ondelete="RESTRICT"))
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    learner_name: Mapped[str] = mapped_column(String(200))
    course_title: Mapped[str] = mapped_column(String(255))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
