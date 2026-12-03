"""Add additive file storage metadata columns to learning_materials

Revision ID: 0004_academic_file_uploads
Revises: 0003_courses_and_enrolments
Create Date: 2026-12-03 09:52:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004_academic_file_uploads"
down_revision: Union[str, None] = "0003_courses_and_enrolments"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("learning_materials", sa.Column("storage_provider", sa.String(length=40), nullable=True))
    op.add_column("learning_materials", sa.Column("storage_key", sa.String(length=500), nullable=True))
    op.add_column("learning_materials", sa.Column("original_filename", sa.String(length=255), nullable=True))
    op.add_column("learning_materials", sa.Column("mime_type", sa.String(length=150), nullable=True))
    op.add_column("learning_materials", sa.Column("file_size_bytes", sa.Integer(), nullable=True))
    op.add_column("learning_materials", sa.Column("folder", sa.String(length=40), nullable=True))
    op.create_index("ix_learning_materials_folder", "learning_materials", ["folder"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_learning_materials_folder", table_name="learning_materials")
    op.drop_column("learning_materials", "folder")
    op.drop_column("learning_materials", "file_size_bytes")
    op.drop_column("learning_materials", "mime_type")
    op.drop_column("learning_materials", "original_filename")
    op.drop_column("learning_materials", "storage_key")
    op.drop_column("learning_materials", "storage_provider")
