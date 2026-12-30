"""Per-video forward seek policy, preserving existing progress and files."""
from alembic import op
import sqlalchemy as sa

revision = "0035_video_seeking"
down_revision = "0034_live_classes"
branch_labels = depends_on = None
tables = ("course_lessons", "learning_materials")


def upgrade():
    for table in tables:
        op.add_column(table, sa.Column("allow_forward_seek", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    for table in tables:
        op.drop_column(table, "allow_forward_seek")
