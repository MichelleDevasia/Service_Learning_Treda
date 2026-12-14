"""Persist one-on-one course consultations."""
from alembic import op
import sqlalchemy as sa

revision = "0021_course_bookings"
down_revision = "0020_course_finals"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("learner_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("topic", sa.String(160), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("requested_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("scheduled_start", sa.DateTime(timezone=True)),
        sa.Column("scheduled_end", sa.DateTime(timezone=True)),
        sa.Column("trainer_name", sa.String(160)),
        sa.Column("trainer_email", sa.String(254)),
        sa.Column("meeting_url", sa.Text()),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("history", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_course_bookings_learner_course", "course_bookings", ["learner_id", "course_id"])
    op.create_index("ix_course_bookings_trainer_time", "course_bookings", ["trainer_email", "scheduled_start"])
    op.create_index("ix_course_bookings_status", "course_bookings", ["status"])
    op.create_index("ix_course_bookings_created_at", "course_bookings", ["created_at"])


def downgrade():
    op.drop_table("course_bookings")
