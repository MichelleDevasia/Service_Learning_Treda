"""Add passing_percentage and time_limit_minutes to assessment_quizzes

Revision ID: 0009_quiz_passing_and_time_limit
Revises: 0008_feedback_and_remarks
Create Date: 2026-12-06 11:40:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0009_quiz_passing_and_time_limit"
down_revision: Union[str, None] = "0008_feedback_and_remarks"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "assessment_quizzes",
        sa.Column("passing_percentage", sa.Integer(), nullable=False, server_default="60"),
    )
    op.add_column(
        "assessment_quizzes",
        sa.Column("time_limit_minutes", sa.Integer(), nullable=False, server_default="15"),
    )


def downgrade() -> None:
    op.drop_column("assessment_quizzes", "time_limit_minutes")
    op.drop_column("assessment_quizzes", "passing_percentage")
