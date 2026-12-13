"""Add Stage 3C.1 video completion tracking and lesson video_version

Revision ID: 0013_stage3c1_video_completion
Revises: 0012_stage3b_progress_tracking
Create Date: 2026-12-13 00:15:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0013_stage3c1_video_completion"
down_revision: Union[str, None] = "0012_stage3b_progress_tracking"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "course_lessons",
        sa.Column("video_version", sa.Integer(), nullable=False, server_default="1"),
    )
    op.add_column(
        "video_playback_progress",
        sa.Column("watched_segments", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
    )
    op.add_column(
        "video_playback_progress",
        sa.Column("video_version", sa.Integer(), nullable=False, server_default="1"),
    )

    op.create_table(
        "video_lesson_completions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("video_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("duration_seconds", sa.Integer(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "lesson_id", "video_version", name="uq_video_completion_user_lesson_version"),
    )
    op.create_index("ix_video_lesson_completions_user_id", "video_lesson_completions", ["user_id"])
    op.create_index("ix_video_lesson_completions_course_id", "video_lesson_completions", ["course_id"])
    op.create_index("ix_video_lesson_completions_lesson_id", "video_lesson_completions", ["lesson_id"])


def downgrade() -> None:
    op.drop_index("ix_video_lesson_completions_lesson_id", table_name="video_lesson_completions")
    op.drop_index("ix_video_lesson_completions_course_id", table_name="video_lesson_completions")
    op.drop_index("ix_video_lesson_completions_user_id", table_name="video_lesson_completions")
    op.drop_table("video_lesson_completions")
    op.drop_column("video_playback_progress", "video_version")
    op.drop_column("video_playback_progress", "watched_segments")
    op.drop_column("course_lessons", "video_version")
