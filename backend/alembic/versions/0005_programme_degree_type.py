"""Add degree_type column to academic_programmes

Revision ID: 0005_programme_degree_type
Revises: 0004_academic_file_uploads
Create Date: 2026-12-05 18:50:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0005_programme_degree_type"
down_revision: Union[str, None] = "0004_academic_file_uploads"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "academic_programmes",
        sa.Column("degree_type", sa.String(length=50), nullable=False, server_default="Postgraduate"),
    )


def downgrade() -> None:
    op.drop_column("academic_programmes", "degree_type")
