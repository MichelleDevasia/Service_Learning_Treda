"""Add Stage 3D lesson_activity_completions for text and external_resource lessons

Revision ID: 0017_stage3d_lesson_completions
Revises: 0016_stage3c4_rereading_retakes
Create Date: 2026-12-13 17:15:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0017_stage3d_lesson_completions"
down_revision: Union[str, None] = "0016_stage3c4_rereading_retakes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "lesson_activity_completions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_type", sa.String(length=30), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "user_id",
            "lesson_id",
            "content_hash",
            name="uq_lesson_activity_completion_user_lesson_hash",
        ),
    )
    op.create_index("ix_lesson_activity_completions_user_id", "lesson_activity_completions", ["user_id"])
    op.create_index("ix_lesson_activity_completions_course_id", "lesson_activity_completions", ["course_id"])
    op.create_index("ix_lesson_activity_completions_lesson_id", "lesson_activity_completions", ["lesson_id"])


def downgrade() -> None:
    op.drop_index("ix_lesson_activity_completions_lesson_id", table_name="lesson_activity_completions")
    op.drop_index("ix_lesson_activity_completions_course_id", table_name="lesson_activity_completions")
    op.drop_index("ix_lesson_activity_completions_user_id", table_name="lesson_activity_completions")
    op.drop_table("lesson_activity_completions")
