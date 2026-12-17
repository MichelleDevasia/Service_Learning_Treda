from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class AcademicCalendarEntry(Base):
    __tablename__ = "academic_calendar_entries"
    __table_args__ = (
        CheckConstraint("kind IN ('semester_start', 'semester_end', 'exam', 'holiday', 'announcement')", name="ck_academic_calendar_kind"),
        CheckConstraint(
            "(kind = 'exam' AND event_date IS NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at)"
            " OR (kind <> 'exam' AND event_date IS NOT NULL AND starts_at IS NULL AND ends_at IS NULL)",
            name="ck_academic_calendar_timing",
        ),
        Index("ix_academic_calendar_scope", "semester_id", "academic_year_id"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    semester_id: Mapped[UUID] = mapped_column(ForeignKey("semesters.id", ondelete="RESTRICT"))
    academic_year_id: Mapped[UUID] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"))
    kind: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(160))
    details: Mapped[str] = mapped_column(Text)
    location: Mapped[str] = mapped_column(String(160))
    event_date: Mapped[date | None] = mapped_column(Date)
    publish_on: Mapped[date | None] = mapped_column(Date)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled: Mapped[bool] = mapped_column(default=False)
