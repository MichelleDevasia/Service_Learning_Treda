"""Add journals and newsletters."""

import sqlalchemy as sa
from alembic import op

revision = "0027_publications"
down_revision = "0026_announcement_publish_date"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "publications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("issue", sa.String(80), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("storage_key", sa.String(512)),
        sa.Column("filename", sa.String(255)),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("kind IN ('Journal', 'Newsletter')", name="ck_publication_kind"),
    )
    op.create_index("ix_publications_published_at", "publications", ["published_at"])


def downgrade():
    op.drop_table("publications")
