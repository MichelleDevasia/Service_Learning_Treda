"""Add Stage 3B video playback and document reading progress tables

Revision ID: 0012_stage3b_progress_tracking
Revises: 0011_stage3a_video_doc_infra
Create Date: 2026-12-13 00:05:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0012_stage3b_progress_tracking"
down_revision: Union[str, None] = "0011_stage3a_video_doc_infra"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "video_playback_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("last_position_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("max_watched_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("accumulated_watched_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("active_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("last_event_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("user_id", "lesson_id", name="uq_video_progress_user_lesson"),
    )
    op.create_index("ix_video_playback_progress_user_id", "video_playback_progress", ["user_id"])
    op.create_index("ix_video_playback_progress_course_id", "video_playback_progress", ["course_id"])
    op.create_index("ix_video_playback_progress_lesson_id", "video_playback_progress", ["lesson_id"])

    op.create_table(
        "video_playback_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("progress_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("video_playback_progress.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("last_heartbeat_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("start_position_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("last_position_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("eligible_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("playback_rate", sa.Float(), nullable=False, server_default="1"),
        sa.Column("last_sequence", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
    )
    op.create_index("ix_video_playback_sessions_progress_id", "video_playback_sessions", ["progress_id"])
    op.create_index("ix_video_playback_sessions_user_id", "video_playback_sessions", ["user_id"])
    op.create_index("ix_video_playback_sessions_lesson_id", "video_playback_sessions", ["lesson_id"])
    op.create_index("ix_video_playback_sessions_status", "video_playback_sessions", ["status"])

    op.create_table(
        "document_reading_progress",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("current_page", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("total_pages", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("visited_pages", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("scroll_percent", sa.Float(), nullable=False, server_default="0"),
        sa.Column("reached_end", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("accumulated_active_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("user_id", "material_id", name="uq_doc_progress_user_material"),
    )
    op.create_index("ix_document_reading_progress_user_id", "document_reading_progress", ["user_id"])
    op.create_index("ix_document_reading_progress_course_id", "document_reading_progress", ["course_id"])
    op.create_index("ix_document_reading_progress_lesson_id", "document_reading_progress", ["lesson_id"])
    op.create_index("ix_document_reading_progress_material_id", "document_reading_progress", ["material_id"])

    op.create_table(
        "document_reading_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("progress_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("document_reading_progress.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("last_heartbeat_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("last_activity_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("eligible_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_sequence", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
    )
    op.create_index("ix_document_reading_sessions_progress_id", "document_reading_sessions", ["progress_id"])
    op.create_index("ix_document_reading_sessions_user_id", "document_reading_sessions", ["user_id"])
    op.create_index("ix_document_reading_sessions_material_id", "document_reading_sessions", ["material_id"])
    op.create_index("ix_document_reading_sessions_status", "document_reading_sessions", ["status"])


def downgrade() -> None:
    op.drop_table("document_reading_sessions")
    op.drop_table("document_reading_progress")
    op.drop_table("video_playback_sessions")
    op.drop_table("video_playback_progress")
