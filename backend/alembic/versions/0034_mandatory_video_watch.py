"""Global video policy and academic playback progress."""
import sqlalchemy as sa
from alembic import op

revision = "0034_mandatory_video_watch"
down_revision = "0033_certificate_templates"
branch_labels = None
depends_on = None


def upgrade():
    settings = op.create_table(
        "portal_settings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("mandatory_full_video_watch", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True)),
        sa.Column("updated_by", sa.Uuid, sa.ForeignKey("users.id", ondelete="SET NULL")),
    )
    op.bulk_insert(settings, [{"id": 1, "mandatory_full_video_watch": True}])
    op.add_column("video_playback_sessions", sa.Column("time_credit", sa.Float, nullable=False, server_default="0"))
    op.create_table(
        "academic_video_progress",
        sa.Column("user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("material_id", sa.Uuid, sa.ForeignKey("learning_materials.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("content_version", sa.Integer, primary_key=True),
        sa.Column("active_session_id", sa.Uuid),
        sa.Column("last_heartbeat_at", sa.DateTime(timezone=True)),
        sa.Column("last_sequence", sa.Integer, nullable=False),
        sa.Column("last_position_seconds", sa.Float, nullable=False),
        sa.Column("max_watched_seconds", sa.Float, nullable=False),
        sa.Column("playback_rate", sa.Float, nullable=False),
        sa.Column("time_credit", sa.Float, nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
    )


def downgrade():
    raise RuntimeError("Archive learning records and review rollback before removing video progress.")
