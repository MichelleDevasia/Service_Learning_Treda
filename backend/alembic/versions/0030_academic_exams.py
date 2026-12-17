"""Academic exam settings, candidates and release controls."""

import sqlalchemy as sa
from alembic import op

revision = "0030_academic_exams"
down_revision = "0029_profile_edits"
branch_labels = depends_on = None
calendar = "academic_calendar_entries"
results = "final_examination_results"


def upgrade():
    with op.batch_alter_table(calendar) as batch:
        batch.add_column(sa.Column("exam_subject_id", sa.Uuid()))
        batch.add_column(sa.Column("exam_rules", sa.JSON()))
        batch.add_column(sa.Column("supplementary_for", sa.Uuid()))
        batch.create_foreign_key("fk_exam_subject", "subjects", ["exam_subject_id"], ["id"])
        batch.create_foreign_key("fk_exam_parent", calendar, ["supplementary_for"], ["id"])
    op.create_table("exam_registrations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("exam_id", sa.Uuid(), sa.ForeignKey(calendar + ".id"), nullable=False),
        sa.Column("student_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("status", sa.String(12), nullable=False),
        sa.UniqueConstraint("exam_id", "student_id", name="uq_exam_candidate"),
        sa.CheckConstraint("status IN ('pending','approved','rejected')", name="ck_exam_decision"))
    with op.batch_alter_table(results) as batch:
        batch.add_column(sa.Column("released", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch.add_column(sa.Column("registration_id", sa.Uuid()))
        batch.create_foreign_key("fk_result_registration", "exam_registrations", ["registration_id"], ["id"])
        batch.create_unique_constraint("uq_result_registration", ["registration_id"])


def downgrade():
    with op.batch_alter_table(results) as batch:
        batch.drop_constraint("fk_result_registration", type_="foreignkey")
        batch.drop_constraint("uq_result_registration", type_="unique")
        batch.drop_column("registration_id")
        batch.drop_column("released")
    op.drop_table("exam_registrations")
    with op.batch_alter_table(calendar) as batch:
        batch.drop_constraint("fk_exam_subject", type_="foreignkey")
        batch.drop_constraint("fk_exam_parent", type_="foreignkey")
        for key in ("exam_subject_id", "exam_rules", "supplementary_for"):
            batch.drop_column(key)
