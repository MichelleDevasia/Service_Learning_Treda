"""Add question bank document upload metadata and quiz_attempts table

Revision ID: 0007_qb_upload_and_attempts
Revises: 0006_assessments_and_submissions
Create Date: 2026-12-05 20:35:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0007_qb_upload_and_attempts"
down_revision: Union[str, None] = "0006_assessments_and_submissions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Extend question_banks safely with server_defaults preserving existing rows
    op.add_column("question_banks", sa.Column("programme_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True))
    op.add_column("question_banks", sa.Column("semester_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True))
    op.add_column("question_banks", sa.Column("source_filename", sa.String(length=255), nullable=True))
    op.add_column("question_banks", sa.Column("source_file_size", sa.String(length=50), nullable=True))
    op.add_column("question_banks", sa.Column("source_mime_type", sa.String(length=150), nullable=True))
    op.add_column("question_banks", sa.Column("storage_provider", sa.String(length=50), nullable=True))
    op.add_column("question_banks", sa.Column("storage_key", sa.String(length=512), nullable=True))
    op.add_column("question_banks", sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("question_banks", sa.Column("extraction_status", sa.String(length=40), nullable=False, server_default="manual"))
    op.add_column("question_banks", sa.Column("extraction_error", sa.Text(), nullable=True))
    op.add_column("question_banks", sa.Column("total_extracted_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("question_banks", sa.Column("valid_extracted_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("question_banks", sa.Column("needs_correction_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("question_banks", sa.Column("duplicate_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("question_banks", sa.Column("failed_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("question_banks", sa.Column("is_approved", sa.Boolean(), nullable=False, server_default="true"))
    op.add_column("question_banks", sa.Column("is_published", sa.Boolean(), nullable=False, server_default="true"))

    # Extend question_bank_questions safely
    op.add_column("question_bank_questions", sa.Column("option_labels", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column("question_bank_questions", sa.Column("explanation", sa.Text(), nullable=True))
    op.add_column("question_bank_questions", sa.Column("validation_status", sa.String(length=30), nullable=False, server_default="valid"))
    op.add_column("question_bank_questions", sa.Column("validation_note", sa.Text(), nullable=True))
    op.add_column("question_bank_questions", sa.Column("is_approved", sa.Boolean(), nullable=False, server_default="true"))

    # Create quiz_attempts table
    op.create_table(
        "quiz_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("attempt_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("quiz_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("assessment_quizzes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("question_bank_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_banks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("programme_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("semester_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("selected_question_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("presented_questions", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("submitted_answers", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("incorrect_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("unanswered_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_score", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("percentage", sa.Float(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="in_progress"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_quiz_attempts_student_id", "quiz_attempts", ["student_id"])
    op.create_index("ix_quiz_attempts_quiz_id", "quiz_attempts", ["quiz_id"])
    op.create_index("ix_quiz_attempts_question_bank_id", "quiz_attempts", ["question_bank_id"])
    op.create_index("ix_quiz_attempts_status", "quiz_attempts", ["status"])


def downgrade() -> None:
    op.drop_table("quiz_attempts")
    for col in ("is_approved", "validation_note", "validation_status", "explanation", "option_labels"):
        op.drop_column("question_bank_questions", col)
    for col in (
        "is_published", "is_approved", "failed_count", "duplicate_count",
        "needs_correction_count", "valid_extracted_count", "total_extracted_count",
        "extraction_error", "extraction_status", "uploaded_at", "storage_key",
        "storage_provider", "source_mime_type", "source_file_size", "source_filename",
        "semester_id", "programme_id",
    ):
        op.drop_column("question_banks", col)
