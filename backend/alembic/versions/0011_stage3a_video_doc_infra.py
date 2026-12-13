"""Add Stage 3A local/provider video metadata fields to course_lessons

Revision ID: 0011_stage3a_video_doc_infra
Revises: 0010_quiz_attempt_timer_pass
Create Date: 2026-12-12 23:55:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0011_stage3a_video_doc_infra"
down_revision: Union[str, None] = "0010_quiz_attempt_timer_pass"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("course_lessons", sa.Column("video_storage_key", sa.String(length=500), nullable=True))
    op.add_column("course_lessons", sa.Column("video_mime_type", sa.String(length=120), nullable=True))
    op.add_column("course_lessons", sa.Column("video_file_size_bytes", sa.Integer(), nullable=True))
    op.add_column(
        "course_lessons",
        sa.Column("video_upload_status", sa.String(length=30), nullable=False, server_default="none"),
    )
    op.add_column(
        "course_lessons",
        sa.Column(
            "video_processing_status",
            sa.String(length=30),
            nullable=False,
            server_default="unconfigured",
        ),
    )
    op.add_column(
        "course_lessons",
        sa.Column("video_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )


def downgrade() -> None:
    op.drop_column("course_lessons", "video_active")
    op.drop_column("course_lessons", "video_processing_status")
    op.drop_column("course_lessons", "video_upload_status")
    op.drop_column("course_lessons", "video_file_size_bytes")
    op.drop_column("course_lessons", "video_mime_type")
    op.drop_column("course_lessons", "video_storage_key")
