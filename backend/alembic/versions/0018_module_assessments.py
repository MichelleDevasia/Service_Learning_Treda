"""Link assessments to modules without changing legacy academic records."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0018_module_assessments"
down_revision = "0017_stage3d_lesson_completions"
branch_labels = None
depends_on = None

TABLES = ("assessment_assignments", "assessment_quizzes")


def upgrade():
    for table in TABLES:
        op.add_column(table, sa.Column("module_id", sa.Uuid(), sa.ForeignKey("course_modules.id", ondelete="RESTRICT")))
        op.create_index(f"ix_{table}_module_id", table, ["module_id"])
        op.add_column(table, sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column(TABLES[1], sa.Column("max_attempts", sa.Integer()))
    op.add_column(TABLES[1], sa.Column("three_question_mode", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("assignment_submissions", sa.Column("review_history", JSONB()))


def downgrade():
    op.drop_column("assignment_submissions", "review_history")
    op.drop_column(TABLES[1], "three_question_mode")
    op.drop_column(TABLES[1], "max_attempts")
    for table in TABLES:
        op.drop_index(f"ix_{table}_module_id", table_name=table)
        op.drop_column(table, "is_required")
        op.drop_column(table, "module_id")
