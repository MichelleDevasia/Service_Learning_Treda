from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.user import utc_now


class LiveClass(Base):
    __tablename__ = "live_classes"
    __table_args__ = (
        CheckConstraint("(course_id IS NULL) <> (session_id IS NULL)", name="ck_live_scope"),
        CheckConstraint("ends_at > starts_at", name="ck_live_time"),
        CheckConstraint("state IN ('scheduled','live','completed','cancelled')", name="ck_live_state"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    session_id: Mapped[UUID | None] = mapped_column(ForeignKey("academic_class_sessions.id"), unique=True)
    course_id: Mapped[UUID | None] = mapped_column(ForeignKey("courses.id"), index=True)
    teacher_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str]
    subject: Mapped[str]
    course: Mapped[str]
    description: Mapped[str]
    meet: Mapped[str]
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    state: Mapped[str] = mapped_column(default="scheduled")
    version: Mapped[int] = mapped_column(default=1)


class Participation(Base):
    __tablename__ = "live_participation"
    class_id: Mapped[UUID] = mapped_column(ForeignKey("live_classes.id"), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Delivery(Base):
    __tablename__ = "live_delivery"
    __table_args__ = (UniqueConstraint("class_id", "user_id", "version", "event", name="uq_live_delivery"),)
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    class_id: Mapped[UUID] = mapped_column(ForeignKey("live_classes.id"))
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    event: Mapped[str]
    version: Mapped[int]
    due: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, default=utc_now)
    state: Mapped[str] = mapped_column(default="pending")
    attempts: Mapped[int] = mapped_column(default=0)
    updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)
    provider: Mapped[str] = mapped_column(default="")
