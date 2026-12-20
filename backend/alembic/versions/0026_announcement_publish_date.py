"""Separate announcement visibility from the calendar date."""
import sqlalchemy as sa
from alembic import op

revision = "0026_announcement_publish_date"
down_revision = "0025_academic_calendar"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("academic_calendar_entries", sa.Column("publish_on", sa.Date()))
    op.execute("UPDATE academic_calendar_entries SET publish_on = event_date WHERE kind = 'announcement'")


def downgrade():
    op.drop_column("academic_calendar_entries", "publish_on")
