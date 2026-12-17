from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.core.security import utc_now


class Task(Base):
    __tablename__ = "personal_tasks"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(200))
    priority: Mapped[str] = mapped_column(String(10))
    completed: Mapped[bool]
    due: Mapped[date | None]
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Notice(Base):
    __tablename__ = "personal_notices"

    owner: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    message: Mapped[str] = mapped_column(Text)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    seen: Mapped[bool] = mapped_column(default=False)
