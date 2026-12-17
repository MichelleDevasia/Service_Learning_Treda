"""Restrict faculty accounts and record the original class on new submissions."""
from alembic import op
import sqlalchemy as sa

revision = "0031_faculty_permissions"
down_revision = "0030_academic_exams"
branch_labels = depends_on = None


def upgrade():
    with op.batch_alter_table("admin_profiles") as batch:
        batch.add_column(sa.Column("is_faculty", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.create_check_constraint("ck_faculty_not_super", "NOT (is_super_admin AND is_faculty)")
    op.create_table("faculty_grants",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("faculty_id", sa.Uuid(), sa.ForeignKey("admin_profiles.user_id", ondelete="CASCADE"), nullable=False),
        sa.Column("mapping_id", sa.Uuid(), sa.ForeignKey("programme_semester_subjects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("academic_year_id", sa.Uuid(), sa.ForeignKey("academic_years.id", ondelete="CASCADE"), nullable=False),
        sa.Column("permissions", sa.JSON(), nullable=False),
        sa.UniqueConstraint("faculty_id", "mapping_id", "academic_year_id", name="uq_faculty_class"))
    with op.batch_alter_table("assignment_submissions") as batch:
        for field, table in (("academic_year_id", "academic_years"), ("semester_id", "semesters")):
            batch.add_column(sa.Column(field, sa.Uuid()))
            batch.create_foreign_key("fk_submission_" + field, table, [field], ["id"], ondelete="SET NULL")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM admin_profiles WHERE is_faculty")):
        raise RuntimeError("Resolve faculty accounts before removing access restrictions.")
    with op.batch_alter_table("assignment_submissions") as batch:
        for field in ("academic_year_id", "semester_id"):
            batch.drop_constraint("fk_submission_" + field, type_="foreignkey")
            batch.drop_column(field)
    op.drop_table("faculty_grants")
    with op.batch_alter_table("admin_profiles") as batch:
        batch.drop_constraint("ck_faculty_not_super", type_="check")
        batch.drop_column("is_faculty")
