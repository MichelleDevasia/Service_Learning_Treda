"""Add Stage 3C.4 rereading cycles, review position policy, and retake links

Revision ID: 0016_stage3c4_rereading_retakes
Revises: 0015_stage3c3_doc_assessments
Create Date: 2026-12-13 16:45:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0016_stage3c4_rereading_retakes"
down_revision: Union[str, None] = "0015_stage3c3_doc_assessments"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "document_knowledge_assessments",
        sa.Column("review_position_policy", sa.String(length=30), nullable=False, server_default="beginning"),
    )

    op.create_table(
        "document_rereading_cycles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("material_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assessment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("document_knowledge_assessments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("cycle_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("failed_attempt_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("document_assessment_attempts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("failed_attempt_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("review_position_policy", sa.String(length=30), nullable=False, server_default="beginning"),
        sa.Column("starting_page", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("current_page", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("total_pages", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("max_page_visited", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("visited_pages", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
        sa.Column("scroll_percent", sa.Float(), nullable=False, server_default="0"),
        sa.Column("reached_end", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("end_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("required_reading_seconds", sa.Integer(), nullable=False),
        sa.Column("accumulated_active_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="awaiting_rereading"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("failed_attempt_id", name="uq_reread_cycle_failed_attempt"),
    )
    op.create_index("ix_document_rereading_cycles_user_id", "document_rereading_cycles", ["user_id"])
    op.create_index("ix_document_rereading_cycles_course_id", "document_rereading_cycles", ["course_id"])
    op.create_index("ix_document_rereading_cycles_lesson_id", "document_rereading_cycles", ["lesson_id"])
    op.create_index("ix_document_rereading_cycles_material_id", "document_rereading_cycles", ["material_id"])
    op.create_index("ix_document_rereading_cycles_assessment_id", "document_rereading_cycles", ["assessment_id"])
    op.create_index("ix_document_rereading_cycles_status", "document_rereading_cycles", ["status"])

    op.add_column(
        "document_assessment_attempts",
        sa.Column("unlocked_by_cycle_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_attempt_unlocked_by_cycle",
        "document_assessment_attempts",
        "document_rereading_cycles",
        ["unlocked_by_cycle_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_document_assessment_attempts_unlocked_by_cycle_id",
        "document_assessment_attempts",
        ["unlocked_by_cycle_id"],
    )

    op.add_column(
        "document_reading_sessions",
        sa.Column("rereading_cycle_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_doc_reading_session_rereading_cycle",
        "document_reading_sessions",
        "document_rereading_cycles",
        ["rereading_cycle_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_document_reading_sessions_rereading_cycle_id",
        "document_reading_sessions",
        ["rereading_cycle_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_document_reading_sessions_rereading_cycle_id", table_name="document_reading_sessions")
    op.drop_constraint("fk_doc_reading_session_rereading_cycle", "document_reading_sessions", type_="foreignkey")
    op.drop_column("document_reading_sessions", "rereading_cycle_id")

    op.drop_index("ix_document_assessment_attempts_unlocked_by_cycle_id", table_name="document_assessment_attempts")
    op.drop_constraint("fk_attempt_unlocked_by_cycle", "document_assessment_attempts", type_="foreignkey")
    op.drop_column("document_assessment_attempts", "unlocked_by_cycle_id")

    op.drop_index("ix_document_rereading_cycles_status", table_name="document_rereading_cycles")
    op.drop_index("ix_document_rereading_cycles_assessment_id", table_name="document_rereading_cycles")
    op.drop_index("ix_document_rereading_cycles_material_id", table_name="document_rereading_cycles")
    op.drop_index("ix_document_rereading_cycles_lesson_id", table_name="document_rereading_cycles")
    op.drop_index("ix_document_rereading_cycles_course_id", table_name="document_rereading_cycles")
    op.drop_index("ix_document_rereading_cycles_user_id", table_name="document_rereading_cycles")
    op.drop_table("document_rereading_cycles")

    op.drop_column("document_knowledge_assessments", "review_position_policy")
