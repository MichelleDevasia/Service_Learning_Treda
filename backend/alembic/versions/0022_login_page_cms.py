"""Store login page drafts separately from published content."""
from alembic import op
import sqlalchemy as sa

revision = "0022_login_page_cms"
down_revision = "0021_course_bookings"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "login_page_cms",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("draft", sa.JSON()),
        sa.Column("published", sa.JSON()),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("id = 1", name="ck_login_page_cms_singleton"),
    )


def downgrade():
    op.drop_table("login_page_cms")
