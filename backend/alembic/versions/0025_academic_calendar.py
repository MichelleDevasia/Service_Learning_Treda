"""Add academic calendar events for each cohort and semester."""
from alembic import op
import sqlalchemy as sa

revision = "0025_academic_calendar"
down_revision = "0024_academic_class_sessions"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "academic_calendar_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("semester_id", sa.Uuid(), sa.ForeignKey("semesters.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("academic_year_id", sa.Uuid(), sa.ForeignKey("academic_years.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("location", sa.String(160), nullable=False),
        sa.Column("event_date", sa.Date()),
        sa.Column("starts_at", sa.DateTime(timezone=True)),
        sa.Column("ends_at", sa.DateTime(timezone=True)),
        sa.Column("cancelled", sa.Boolean(), nullable=False),
        sa.CheckConstraint("kind IN ('semester_start', 'semester_end', 'exam', 'holiday', 'announcement')", name="ck_academic_calendar_kind"),
        sa.CheckConstraint(
            "(kind = 'exam' AND event_date IS NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at)"
            " OR (kind <> 'exam' AND event_date IS NOT NULL AND starts_at IS NULL AND ends_at IS NULL)",
            name="ck_academic_calendar_timing",
        ),
    )
    op.create_index("ix_academic_calendar_scope", "academic_calendar_entries", ["semester_id", "academic_year_id"])


def downgrade():
    op.drop_table("academic_calendar_entries")
