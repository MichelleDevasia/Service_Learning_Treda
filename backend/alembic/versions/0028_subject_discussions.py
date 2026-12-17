"""Extend discussions to academic subjects and cohorts."""

import sqlalchemy as sa
from alembic import op

revision = "0028_subject_discussions"
down_revision = "0027_publications"
branch_labels = None
depends_on = None

TABLE = "course_discussion_posts"


def upgrade():
    with op.batch_alter_table(TABLE) as batch:
        batch.alter_column("course_id", existing_type=sa.Uuid(), nullable=True)
        batch.add_column(sa.Column("mapping_id", sa.Uuid()))
        batch.add_column(sa.Column("academic_year_id", sa.Uuid()))
        batch.create_foreign_key("fk_discussion_mapping", "programme_semester_subjects", ["mapping_id"], ["id"], ondelete="CASCADE")
        batch.create_foreign_key("fk_discussion_academic_year", "academic_years", ["academic_year_id"], ["id"], ondelete="RESTRICT")
        batch.create_check_constraint(
            "ck_discussion_scope",
            "(course_id IS NOT NULL AND mapping_id IS NULL AND academic_year_id IS NULL)"
            " OR (course_id IS NULL AND mapping_id IS NOT NULL AND academic_year_id IS NOT NULL)",
        )
        batch.create_index("ix_discussion_academic_scope", ["mapping_id", "academic_year_id", "parent_id", "created_at"])


def downgrade():
    if op.get_bind().execute(sa.text(f"SELECT 1 FROM {TABLE} WHERE course_id IS NULL LIMIT 1")).scalar():
        raise RuntimeError("Subject discussions exist. Downgrading would discard student posts.")
    with op.batch_alter_table(TABLE) as batch:
        batch.drop_index("ix_discussion_academic_scope")
        batch.drop_constraint("ck_discussion_scope", type_="check")
        batch.drop_constraint("fk_discussion_academic_year", type_="foreignkey")
        batch.drop_constraint("fk_discussion_mapping", type_="foreignkey")
        batch.drop_column("academic_year_id")
        batch.drop_column("mapping_id")
        batch.alter_column("course_id", existing_type=sa.Uuid(), nullable=False)
