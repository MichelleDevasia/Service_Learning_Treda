from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.user import utc_now


class DiscussionPost(Base):
    __tablename__ = "course_discussion_posts"
    __table_args__ = (
        Index("ix_discussion_course_parent_created", "course_id", "parent_id", "created_at"),
        Index("ix_discussion_academic_scope", "mapping_id", "academic_year_id", "parent_id", "created_at"),
        CheckConstraint(
            "(course_id IS NOT NULL AND mapping_id IS NULL AND academic_year_id IS NULL)"
            " OR (course_id IS NULL AND mapping_id IS NOT NULL AND academic_year_id IS NOT NULL)",
            name="ck_discussion_scope",
        ),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    course_id: Mapped[UUID | None] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"))
    mapping_id: Mapped[UUID | None] = mapped_column(ForeignKey("programme_semester_subjects.id", ondelete="CASCADE"))
    academic_year_id: Mapped[UUID | None] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"))
    parent_id: Mapped[UUID | None] = mapped_column(ForeignKey("course_discussion_posts.id", ondelete="CASCADE"))
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    title: Mapped[str | None] = mapped_column(String(160))
    tag: Mapped[str | None] = mapped_column(String(40))
    body: Mapped[str] = mapped_column(Text)
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class DiscussionVote(Base):
    __tablename__ = "course_discussion_votes"

    post_id: Mapped[UUID] = mapped_column(ForeignKey("course_discussion_posts.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
