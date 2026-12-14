"""Persist course discussion threads, replies and votes."""
from alembic import op
import sqlalchemy as sa

revision = "0019_course_discussions"
down_revision = "0018_module_assessments"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_discussion_posts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("parent_id", sa.Uuid(), sa.ForeignKey("course_discussion_posts.id", ondelete="CASCADE")),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(160)),
        sa.Column("tag", sa.String(40)),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("hidden", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_discussion_course_parent_created", "course_discussion_posts", ["course_id", "parent_id", "created_at"])
    op.create_table(
        "course_discussion_votes",
        sa.Column("post_id", sa.Uuid(), sa.ForeignKey("course_discussion_posts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    )


def downgrade():
    op.drop_table("course_discussion_votes")
    op.drop_table("course_discussion_posts")
