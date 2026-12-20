"""Reusable artwork, versioned designs and issued copies."""
from alembic import op
import sqlalchemy as sa

revision = "0033_certificate_templates"
down_revision = "0032_personal"
branch_labels = depends_on = None


def reference(name, target, primary=False):
    return sa.Column(name, sa.Uuid(), sa.ForeignKey(target), primary_key=primary, nullable=False)


def upgrade():
    op.create_table("certificate_templates",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False))
    op.create_table("certificate_artwork",
        sa.Column("id", sa.Uuid(), primary_key=True),
        *[sa.Column(field, sa.String(), nullable=False) for field in ("original", "background", "filename", "extension")],
        sa.Column("width", sa.Float(), nullable=False),
        sa.Column("height", sa.Float(), nullable=False),
        reference("uploaded_by", "users.id"),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("certificate_versions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        reference("template_id", "certificate_templates.id"),
        reference("artwork_id", "certificate_artwork.id"),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("layout", sa.JSON(), nullable=False),
        sa.UniqueConstraint("template_id", "number", name="uq_certificate_version"))
    op.create_table("course_certificate_settings",
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True),
        reference("version_id", "certificate_versions.id"),
        sa.Column("layout", sa.JSON()),
        sa.Column("revision", sa.Uuid(), nullable=False))
    op.create_table("issued_certificate_designs",
        reference("certificate_id", "course_certificates.id", True),
        reference("version_id", "certificate_versions.id"),
        sa.Column("layout", sa.JSON(), nullable=False),
        sa.Column("values", sa.JSON(), nullable=False),
        sa.Column("pdf", sa.String()))


def downgrade():
    for table in ("issued_certificate_designs", "course_certificate_settings", "certificate_versions",
                  "certificate_artwork", "certificate_templates"):
        op.drop_table(table)
