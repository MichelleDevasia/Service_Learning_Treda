"""Add Stage 3C.3 document knowledge assessment tables

Revision ID: 0015_stage3c3_doc_assessments
Revises: 0014_stage3c2_doc_completion
Create Date: 2026-12-13 00:45:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0015_stage3c3_doc_assessments"
down_revision: Union[str, None] = "0014_stage3c2_doc_completion"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "document_knowledge_assessments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_by_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("material_id", "content_version", name="uq_doc_assessment_material_version"),
    )
    op.create_index("ix_document_knowledge_assessments_course_id", "document_knowledge_assessments", ["course_id"])
    op.create_index("ix_document_knowledge_assessments_lesson_id", "document_knowledge_assessments", ["lesson_id"])
    op.create_index("ix_document_knowledge_assessments_material_id", "document_knowledge_assessments", ["material_id"])
    op.create_index("ix_document_knowledge_assessments_is_published", "document_knowledge_assessments", ["is_published"])

    op.create_table(
        "document_assessment_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("assessment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
        sa.Column("correct_option_id", sa.String(length=64), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_document_assessment_questions_assessment_id", "document_assessment_questions", ["assessment_id"])

    op.create_table(
        "document_assessment_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("assessment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("attempt_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("client_submission_id", sa.String(length=120), nullable=True),
        sa.Column("selected_answers", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="3"),
        sa.Column("score_percentage", sa.Float(), nullable=False, server_default="0"),
        sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_document_assessment_attempts_assessment_id", "document_assessment_attempts", ["assessment_id"])
    op.create_index("ix_document_assessment_attempts_user_id", "document_assessment_attempts", ["user_id"])
    op.create_index("ix_document_assessment_attempts_course_id", "document_assessment_attempts", ["course_id"])
    op.create_index("ix_document_assessment_attempts_lesson_id", "document_assessment_attempts", ["lesson_id"])
    op.create_index("ix_document_assessment_attempts_material_id", "document_assessment_attempts", ["material_id"])
    op.create_index("ix_document_assessment_attempts_client_submission_id", "document_assessment_attempts", ["client_submission_id"])


def downgrade() -> None:
    op.drop_index("ix_document_assessment_attempts_client_submission_id", table_name="document_assessment_attempts")
    op.drop_index("ix_document_assessment_attempts_material_id", table_name="document_assessment_attempts")
    op.drop_index("ix_document_assessment_attempts_lesson_id", table_name="document_assessment_attempts")
    op.drop_index("ix_document_assessment_attempts_course_id", table_name="document_assessment_attempts")
    op.drop_index("ix_document_assessment_attempts_user_id", table_name="document_assessment_attempts")
    op.drop_index("ix_document_assessment_attempts_assessment_id", table_name="document_assessment_attempts")
    op.drop_table("document_assessment_attempts")

    op.drop_index("ix_document_assessment_questions_assessment_id", table_name="document_assessment_questions")
    op.drop_table("document_assessment_questions")

    op.drop_index("ix_document_knowledge_assessments_is_published", table_name="document_knowledge_assessments")
    op.drop_index("ix_document_knowledge_assessments_material_id", table_name="document_knowledge_assessments")
    op.drop_index("ix_document_knowledge_assessments_lesson_id", table_name="document_knowledge_assessments")
    op.drop_index("ix_document_knowledge_assessments_course_id", table_name="document_knowledge_assessments")
    op.drop_table("document_knowledge_assessments")
