"""Add Stage 3C.2 document completion, reading duration settings, and content_version

Revision ID: 0014_stage3c2_doc_completion
Revises: 0013_stage3c1_video_completion
Create Date: 2026-12-13 00:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0014_stage3c2_doc_completion"
down_revision: Union[str, None] = "0013_stage3c1_video_completion"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "courses",
        sa.Column("default_doc_reading_seconds", sa.Integer(), nullable=True),
    )
    op.create_check_constraint(
        "ck_courses_default_doc_reading_seconds_range",
        "courses",
        "default_doc_reading_seconds IS NULL OR (default_doc_reading_seconds >= 1 AND default_doc_reading_seconds <= 14400)",
    )

    op.add_column(
        "learning_materials",
        sa.Column("required_reading_seconds", sa.Integer(), nullable=True),
    )
    op.add_column(
        "learning_materials",
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
    )

    op.add_column(
        "document_reading_progress",
        sa.Column("end_confirmed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "document_reading_progress",
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
    )

    op.create_table(
        "document_lesson_completions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("required_reading_seconds", sa.Integer(), nullable=False),
        sa.Column("accumulated_active_seconds", sa.Integer(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "user_id",
            "material_id",
            "content_version",
            name="uq_doc_completion_user_material_version",
        ),
    )
    op.create_index("ix_document_lesson_completions_user_id", "document_lesson_completions", ["user_id"])
    op.create_index("ix_document_lesson_completions_course_id", "document_lesson_completions", ["course_id"])
    op.create_index("ix_document_lesson_completions_lesson_id", "document_lesson_completions", ["lesson_id"])
    op.create_index("ix_document_lesson_completions_material_id", "document_lesson_completions", ["material_id"])


def downgrade() -> None:
    op.drop_index("ix_document_lesson_completions_material_id", table_name="document_lesson_completions")
    op.drop_index("ix_document_lesson_completions_lesson_id", table_name="document_lesson_completions")
    op.drop_index("ix_document_lesson_completions_course_id", table_name="document_lesson_completions")
    op.drop_index("ix_document_lesson_completions_user_id", table_name="document_lesson_completions")
    op.drop_table("document_lesson_completions")

    op.drop_column("document_reading_progress", "content_version")
    op.drop_column("document_reading_progress", "end_confirmed_at")

    op.drop_column("learning_materials", "content_version")
    op.drop_column("learning_materials", "required_reading_seconds")

    op.drop_constraint("ck_courses_default_doc_reading_seconds_range", "courses", type_="check")
    op.drop_column("courses", "default_doc_reading_seconds")
