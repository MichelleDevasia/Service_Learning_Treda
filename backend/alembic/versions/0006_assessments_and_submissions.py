"""Create formal assessment tables (assignments, question banks, quizzes, submissions)

Revision ID: 0006_assessments_and_submissions
Revises: 0005_programme_degree_type
Create Date: 2026-12-05 20:15:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0006_assessments_and_submissions"
down_revision: Union[str, None] = "0005_programme_degree_type"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "assessment_assignments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("content_method", sa.String(length=20), nullable=False, server_default="text"),
        sa.Column("rich_text_content", sa.Text(), nullable=True),
        sa.Column("attachment_name", sa.String(length=255), nullable=True),
        sa.Column("attachment_file_type", sa.String(length=50), nullable=True),
        sa.Column("attachment_file_size", sa.String(length=50), nullable=True),
        sa.Column("attachment_storage_key", sa.String(length=512), nullable=True),
        sa.Column("attachment_mime_type", sa.String(length=150), nullable=True),
        sa.Column("scope", sa.String(length=20), nullable=False, server_default="academic"),
        sa.Column("programme_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("semester_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("max_marks", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("allowed_submission_types", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("publication_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="draft"),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_assessment_assignments_programme_id", "assessment_assignments", ["programme_id"])
    op.create_index("ix_assessment_assignments_semester_id", "assessment_assignments", ["semester_id"])
    op.create_index("ix_assessment_assignments_subject_id", "assessment_assignments", ["subject_id"])
    op.create_index("ix_assessment_assignments_status", "assessment_assignments", ["status"])

    op.create_table(
        "question_banks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("subject_or_course_label", sa.String(length=255), nullable=True),
        sa.Column("category", sa.String(length=100), nullable=False, server_default="Core"),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "question_bank_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("bank_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_banks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("question_type", sa.String(length=30), nullable=False),
        sa.Column("category", sa.String(length=100), nullable=False, server_default="Core"),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("correct_option_index", sa.Integer(), nullable=True),
        sa.Column("correct_boolean", sa.Boolean(), nullable=True),
        sa.Column("expected_answer", sa.Text(), nullable=True),
        sa.Column("marks", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_question_bank_questions_bank_id", "question_bank_questions", ["bank_id"])

    op.create_table(
        "assessment_quizzes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("scope", sa.String(length=20), nullable=False, server_default="academic"),
        sa.Column("programme_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("semester_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("question_bank_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_banks.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("questions_to_present", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("max_marks", sa.Integer(), nullable=False, server_default="20"),
        sa.Column("publication_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closing_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="draft"),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_assessment_quizzes_subject_id", "assessment_quizzes", ["subject_id"])

    op.create_table(
        "assignment_submissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("reference_code", sa.String(length=40), nullable=False, unique=True),
        sa.Column("assignment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("assessment_assignments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("submission_type", sa.String(length=30), nullable=False),
        sa.Column("text_content", sa.Text(), nullable=True),
        sa.Column("file_name", sa.String(length=255), nullable=True),
        sa.Column("file_size", sa.String(length=50), nullable=True),
        sa.Column("storage_key", sa.String(length=512), nullable=True),
        sa.Column("mime_type", sa.String(length=150), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("previous_submission_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_late", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="submitted"),
        sa.Column("marks", sa.Integer(), nullable=True),
        sa.Column("feedback", sa.Text(), nullable=True),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_assignment_submissions_assignment_id", "assignment_submissions", ["assignment_id"])
    op.create_index("ix_assignment_submissions_student_id", "assignment_submissions", ["student_id"])


def downgrade() -> None:
    op.drop_table("assignment_submissions")
    op.drop_table("assessment_quizzes")
    op.drop_table("question_bank_questions")
    op.drop_table("question_banks")
    op.drop_table("assessment_assignments")
