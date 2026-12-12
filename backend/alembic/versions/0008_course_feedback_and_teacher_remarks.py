"""Add course feedback forms/submissions and final exam teacher remarks

Revision ID: 0008_feedback_and_remarks
Revises: 0007_qb_upload_and_attempts
Create Date: 2026-12-06 00:20:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "0008_feedback_and_remarks"
down_revision: Union[str, None] = "0007_qb_upload_and_attempts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "course_feedback_forms",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("module_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_modules.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="draft"),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("allow_resubmission", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("is_anonymous", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_course_feedback_forms_course_id", "course_feedback_forms", ["course_id"])
    op.create_index("ix_course_feedback_forms_status", "course_feedback_forms", ["status"])

    op.create_table(
        "course_feedback_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("form_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_feedback_forms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sequence_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("question_type", sa.String(length=30), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("options", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("rating_labels", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_course_feedback_questions_form_id", "course_feedback_questions", ["form_id"])

    op.create_table(
        "course_feedback_submissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("form_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_feedback_forms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("form_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("form_id", "student_id", name="uq_feedback_form_student"),
    )
    op.create_index("ix_course_feedback_submissions_form_id", "course_feedback_submissions", ["form_id"])
    op.create_index("ix_course_feedback_submissions_student_id", "course_feedback_submissions", ["student_id"])

    op.create_table(
        "course_feedback_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("submission_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_feedback_submissions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("course_feedback_questions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("rating_value", sa.Integer(), nullable=True),
        sa.Column("text_value", sa.Text(), nullable=True),
        sa.Column("choice_value", sa.String(length=255), nullable=True),
        sa.Column("boolean_value", sa.Boolean(), nullable=True),
    )
    op.create_index("ix_course_feedback_answers_submission_id", "course_feedback_answers", ["submission_id"])

    op.create_table(
        "final_examination_results",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("exam_name", sa.String(length=255), nullable=False),
        sa.Column("subject_code", sa.String(length=50), nullable=False),
        sa.Column("subject_name", sa.String(length=255), nullable=False),
        sa.Column("programme_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("academic_programmes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("marks_obtained", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_marks", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("grade", sa.String(length=50), nullable=False, server_default="Pass"),
        sa.Column("result_status", sa.String(length=50), nullable=False, server_default="Published"),
        sa.Column("evaluated_date", sa.String(length=50), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_final_examination_results_student_id", "final_examination_results", ["student_id"])

    op.create_table(
        "exam_result_teacher_remarks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("result_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("final_examination_results.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("remark_text", sa.Text(), nullable=False),
        sa.Column("positive_feedback", sa.Text(), nullable=True),
        sa.Column("areas_for_improvement", sa.Text(), nullable=True),
        sa.Column("general_comments", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="draft"),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_exam_result_teacher_remarks_student_id", "exam_result_teacher_remarks", ["student_id"])
    op.create_index("ix_exam_result_teacher_remarks_status", "exam_result_teacher_remarks", ["status"])


def downgrade() -> None:
    op.drop_table("exam_result_teacher_remarks")
    op.drop_table("final_examination_results")
    op.drop_table("course_feedback_answers")
    op.drop_table("course_feedback_submissions")
    op.drop_table("course_feedback_questions")
    op.drop_table("course_feedback_forms")
