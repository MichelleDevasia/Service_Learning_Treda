"""Add optional course access periods."""
import sqlalchemy as sa
from alembic import op

revision = "0023_course_access"
down_revision = "0022_login_page_cms"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("courses", sa.Column("access_ends_at", sa.DateTime(timezone=True)))
    op.add_column("courses", sa.Column("access_days", sa.Integer()))
    op.create_check_constraint("ck_courses_access_days", "courses", "access_days IS NULL OR access_days BETWEEN 1 AND 3650")
    op.create_check_constraint("ck_courses_access_policy", "courses", "access_days IS NULL OR access_ends_at IS NULL")


def downgrade():
    op.drop_constraint("ck_courses_access_policy", "courses", type_="check")
    op.drop_constraint("ck_courses_access_days", "courses", type_="check")
    op.drop_column("courses", "access_days")
    op.drop_column("courses", "access_ends_at")
