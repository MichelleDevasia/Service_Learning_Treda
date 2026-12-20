"""Add dedicated final question banks, attempts and certificates."""
from alembic import op
import sqlalchemy as sa

revision = "0020_course_finals"
down_revision = "0019_course_discussions"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_final_exams",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("question_count", sa.Integer(), nullable=False),
        sa.Column("passing_percentage", sa.Integer(), nullable=False),
        sa.Column("minutes", sa.Integer(), nullable=False),
        sa.Column("published", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_course_final_exams_course_id", "course_final_exams", ["course_id"])
    op.create_table(
        "final_exam_question_banks",
        sa.Column("exam_id", sa.Uuid(), sa.ForeignKey("course_final_exams.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("questions", sa.JSON(), nullable=False),
    )
    op.create_table(
        "course_final_attempts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("exam_id", sa.Uuid(), sa.ForeignKey("course_final_exams.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("questions", sa.JSON(), nullable=False),
        sa.Column("incidents", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("percentage", sa.Integer()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_final_attempt_exam_learner", "course_final_attempts", ["exam_id", "user_id"])
    op.create_table(
        "course_certificates",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("learner_name", sa.String(200), nullable=False),
        sa.Column("course_title", sa.String(255), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("course_id", "user_id", name="uq_course_certificate_learner"),
    )


def downgrade():
    for table in ("course_certificates", "course_final_attempts", "final_exam_question_banks", "course_final_exams"):
        op.drop_table(table)
