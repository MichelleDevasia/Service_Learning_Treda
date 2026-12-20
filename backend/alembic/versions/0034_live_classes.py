"""Live teaching, join roster and transactional mail queue."""
from alembic import op
import sqlalchemy as sa

revision = "0034_live_classes"
down_revision = "0033_certificate_templates"
branch_labels = depends_on = None


def ref(key, table, **kwargs):
    return sa.Column(key, sa.Uuid(), sa.ForeignKey(table + ".id"), **kwargs)


def upgrade():
    op.create_table("live_classes", sa.Column("id", sa.Uuid(), primary_key=True),
        ref("session_id", "academic_class_sessions", unique=True),
        ref("course_id", "courses", index=True), ref("teacher_id", "users", nullable=False, index=True),
        *(sa.Column(k, sa.String(), nullable=False) for k in ("title", "subject", "course", "description", "meet", "state")),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("(course_id IS NULL) <> (session_id IS NULL)", name="ck_live_scope"),
        sa.CheckConstraint("ends_at > starts_at", name="ck_live_time"),
        sa.CheckConstraint("state IN ('scheduled','live','completed','cancelled')", name="ck_live_state"))
    op.create_table("live_participation", ref("class_id", "live_classes", primary_key=True),
        ref("user_id", "users", primary_key=True), sa.Column("joined_at", sa.DateTime(timezone=True)))
    op.create_table("live_delivery", sa.Column("id", sa.Uuid(), primary_key=True),
        ref("class_id", "live_classes", nullable=False), ref("user_id", "users", nullable=False),
        *(sa.Column(k, sa.String(), nullable=False) for k in ("event", "state", "provider")),
        sa.Column("due", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("updated", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False), sa.Column("attempts", sa.Integer(), nullable=False),
        sa.UniqueConstraint("class_id", "user_id", "version", "event", name="uq_live_delivery"))


def downgrade():
    for table in ("live_delivery", "live_participation", "live_classes"):
        op.drop_table(table)
