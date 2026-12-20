"""Private student tasks and per-account inbox."""
import sqlalchemy as sa
from alembic import op

revision = "0032_personal"
down_revision = "0031_faculty_permissions"
branch_labels = depends_on = None


def upgrade():
    op.create_table("personal_tasks",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("owner", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("category", sa.String(200), nullable=False),
        sa.Column("priority", sa.String(10), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False),
        sa.Column("due", sa.Date()),
        sa.Column("created", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_personal_tasks_owner", "personal_tasks", ["owner"])
    op.create_table("personal_notices",
        sa.Column("owner", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("created", sa.DateTime(timezone=True), nullable=False),
        sa.Column("seen", sa.Boolean(), nullable=False))


def downgrade():
    op.drop_table("personal_notices")
    op.drop_table("personal_tasks")
