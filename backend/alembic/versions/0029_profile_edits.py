"""Store student addresses and bind an email change to its verification link."""

from alembic import op
import sqlalchemy as sa

revision = "0029_profile_edits"
down_revision = "0028_subject_discussions"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("student_profiles", sa.Column("address", sa.String(500)))
    op.add_column("auth_tokens", sa.Column("pending_email", sa.String(255)))


def downgrade():
    op.drop_column("auth_tokens", "pending_email")
    op.drop_column("student_profiles", "address")
