"""Add timer and pass/fail fields to quiz_attempts

Revision ID: 0010_quiz_attempt_timer_pass
Revises: 0009_quiz_passing_and_time_limit
Create Date: 2026-12-12 12:40:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0010_quiz_attempt_timer_pass"
down_revision: Union[str, None] = "0009_quiz_passing_and_time_limit"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "quiz_attempts",
        sa.Column("passing_percentage", sa.Integer(), nullable=False, server_default="60"),
    )
    op.add_column(
        "quiz_attempts",
        sa.Column("passed", sa.Boolean(), nullable=True),
    )
    op.add_column(
        "quiz_attempts",
        sa.Column("time_limit_minutes", sa.Integer(), nullable=True),
    )
    op.add_column(
        "quiz_attempts",
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("quiz_attempts", "expires_at")
    op.drop_column("quiz_attempts", "time_limit_minutes")
    op.drop_column("quiz_attempts", "passed")
    op.drop_column("quiz_attempts", "passing_percentage")
