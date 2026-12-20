"""Add cohort-scoped academic sessions and attendance."""
import sqlalchemy as sa
from alembic import op

revision = "0024_academic_class_sessions"
down_revision = "0023_course_access"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "academic_class_sessions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("mapping_id", sa.Uuid(), sa.ForeignKey("programme_semester_subjects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("academic_year_id", sa.Uuid(), sa.ForeignKey("academic_years.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("location", sa.String(160), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cancelled", sa.Boolean(), nullable=False),
        sa.CheckConstraint("ends_at > starts_at", name="ck_class_session_time_order"),
    )
    op.create_index("ix_class_sessions_cohort_subject_start", "academic_class_sessions", ["academic_year_id", "mapping_id", "starts_at"])
    op.create_table(
        "academic_class_attendance",
        sa.Column("session_id", sa.Uuid(), sa.ForeignKey("academic_class_sessions.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("enrolment_id", sa.Uuid(), sa.ForeignKey("student_academic_enrolments.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("status", sa.String(12), nullable=False),
        sa.CheckConstraint("status IN ('present', 'absent', 'excused')", name="ck_class_attendance_status"),
    )
    op.create_index("ix_class_attendance_enrolment", "academic_class_attendance", ["enrolment_id"])


def downgrade():
    op.drop_table("academic_class_attendance")
    op.drop_table("academic_class_sessions")
