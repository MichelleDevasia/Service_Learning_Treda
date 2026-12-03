"""Phase 2 Stage 2 course management, lessons, enrolments, and LearningMaterial extension

Revision ID: 0003_courses_and_enrolments
Revises: 0002_academic_structure
Create Date: 2026-12-02 23:40:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003_courses_and_enrolments"
down_revision: Union[str, None] = "0002_academic_structure"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "course_categories",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("slug", sa.String(length=150), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("image_url", sa.String(length=500), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("name", name="uq_course_categories_name"),
    )
    op.create_index("ix_course_categories_slug", "course_categories", ["slug"], unique=True)
    op.create_index("ix_course_categories_is_active", "course_categories", ["is_active"], unique=False)

    op.create_table(
        "courses",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "category_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("course_categories.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("slug", sa.String(length=255), nullable=False),
        sa.Column("course_code", sa.String(length=50), nullable=True),
        sa.Column("short_description", sa.String(length=500), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("thumbnail_url", sa.String(length=500), nullable=True),
        sa.Column("language", sa.String(length=60), nullable=False, server_default="English"),
        sa.Column("supported_languages", sa.JSON(), nullable=True),
        sa.Column("difficulty_level", sa.String(length=30), nullable=False, server_default="Beginner"),
        sa.Column("estimated_hours", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("course_type", sa.String(length=40), nullable=False, server_default="certification"),
        sa.Column("price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_free", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("allow_students", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("allow_community_users", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="draft"),
        sa.Column("learning_outcomes", sa.JSON(), nullable=True),
        sa.Column("prerequisites", sa.JSON(), nullable=True),
        sa.Column(
            "created_by_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "difficulty_level IN ('Beginner', 'Intermediate', 'Advanced')",
            name="ck_courses_difficulty_level",
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'published', 'archived')",
            name="ck_courses_status",
        ),
        sa.CheckConstraint("estimated_hours >= 0", name="ck_courses_estimated_hours_nonneg"),
        sa.CheckConstraint("price >= 0", name="ck_courses_price_nonneg"),
    )
    op.create_index("ix_courses_category_id", "courses", ["category_id"], unique=False)
    op.create_index("ix_courses_slug", "courses", ["slug"], unique=True)
    op.create_index("ix_courses_course_code", "courses", ["course_code"], unique=True)
    op.create_index("ix_courses_course_type", "courses", ["course_type"], unique=False)
    op.create_index("ix_courses_allow_students", "courses", ["allow_students"], unique=False)
    op.create_index("ix_courses_allow_community_users", "courses", ["allow_community_users"], unique=False)
    op.create_index("ix_courses_status", "courses", ["status"], unique=False)

    op.create_table(
        "course_instructors",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "course_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "instructor_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("display_name", sa.String(length=200), nullable=False),
        sa.Column("designation", sa.String(length=200), nullable=True),
        sa.Column("organization", sa.String(length=200), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("avatar_url", sa.String(length=500), nullable=True),
        sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_course_instructors_course_id", "course_instructors", ["course_id"], unique=False)
    op.create_index(
        "ix_course_instructors_instructor_user_id",
        "course_instructors",
        ["instructor_user_id"],
        unique=False,
    )
    op.create_index(
        "uq_course_instructor_user",
        "course_instructors",
        ["course_id", "instructor_user_id"],
        unique=True,
        postgresql_where=sa.text("instructor_user_id IS NOT NULL"),
        sqlite_where=sa.text("instructor_user_id IS NOT NULL"),
    )

    op.create_table(
        "course_modules",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "course_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("sequence_order", sa.Integer(), nullable=False),
        sa.Column("estimated_minutes", sa.Integer(), nullable=True),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("sequence_order >= 1", name="ck_course_modules_sequence_positive"),
        sa.UniqueConstraint("course_id", "sequence_order", name="uq_course_modules_order"),
    )
    op.create_index("ix_course_modules_course_id", "course_modules", ["course_id"], unique=False)
    op.create_index("ix_course_modules_is_published", "course_modules", ["is_published"], unique=False)

    op.create_table(
        "course_lessons",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "module_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("course_modules.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("lesson_type", sa.String(length=30), nullable=False, server_default="video"),
        sa.Column("sequence_order", sa.Integer(), nullable=False),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("content_text", sa.Text(), nullable=True),
        sa.Column("resource_url", sa.String(length=1000), nullable=True),
        sa.Column("video_provider", sa.String(length=30), nullable=True),
        sa.Column("bunny_video_id", sa.String(length=120), nullable=True),
        sa.Column("video_resolution", sa.String(length=40), nullable=True),
        sa.Column("is_transcoded", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("key_takeaways", sa.JSON(), nullable=True),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "lesson_type IN ('video', 'document', 'text', 'external_resource')",
            name="ck_course_lessons_type",
        ),
        sa.CheckConstraint("sequence_order >= 1", name="ck_course_lessons_sequence_positive"),
        sa.CheckConstraint(
            "duration_seconds IS NULL OR duration_seconds >= 0",
            name="ck_course_lessons_duration",
        ),
        sa.UniqueConstraint("module_id", "sequence_order", name="uq_course_lessons_order"),
    )
    op.create_index("ix_course_lessons_module_id", "course_lessons", ["module_id"], unique=False)
    op.create_index("ix_course_lessons_lesson_type", "course_lessons", ["lesson_type"], unique=False)
    op.create_index("ix_course_lessons_is_published", "course_lessons", ["is_published"], unique=False)

    op.create_table(
        "course_enrolments",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "course_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="active"),
        sa.Column("enrolled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'completed', 'cancelled', 'suspended')",
            name="ck_course_enrolments_status",
        ),
    )
    op.create_index("ix_course_enrolments_user_id", "course_enrolments", ["user_id"], unique=False)
    op.create_index("ix_course_enrolments_course_id", "course_enrolments", ["course_id"], unique=False)
    op.create_index("ix_course_enrolments_status", "course_enrolments", ["status"], unique=False)
    op.create_index(
        "uq_course_enrolment_active_user_course",
        "course_enrolments",
        ["user_id", "course_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
        sqlite_where=sa.text("status = 'active'"),
    )

    # Extend existing learning_materials safely for course lesson ownership
    with op.batch_alter_table("learning_materials") as batch_op:
        batch_op.alter_column("subject_id", existing_type=sa.Uuid(as_uuid=True), nullable=True)
        batch_op.add_column(sa.Column("lesson_id", sa.Uuid(as_uuid=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_learning_materials_lesson_id",
            "course_lessons",
            ["lesson_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_index("ix_learning_materials_lesson_id", ["lesson_id"], unique=False)
        batch_op.create_check_constraint(
            "ck_learning_material_single_owner",
            "(subject_id IS NOT NULL AND lesson_id IS NULL) OR (subject_id IS NULL AND lesson_id IS NOT NULL)",
        )
        batch_op.create_check_constraint(
            "ck_learning_material_no_chapter_on_lesson",
            "NOT (lesson_id IS NOT NULL AND chapter_id IS NOT NULL)",
        )


def downgrade() -> None:
    with op.batch_alter_table("learning_materials") as batch_op:
        batch_op.drop_constraint("ck_learning_material_no_chapter_on_lesson", type_="check")
        batch_op.drop_constraint("ck_learning_material_single_owner", type_="check")
        batch_op.drop_index("ix_learning_materials_lesson_id")
        batch_op.drop_constraint("fk_learning_materials_lesson_id", type_="foreignkey")
        batch_op.drop_column("lesson_id")
        batch_op.alter_column("subject_id", existing_type=sa.Uuid(as_uuid=True), nullable=False)

    op.drop_table("course_enrolments")
    op.drop_table("course_lessons")
    op.drop_table("course_modules")
    op.drop_table("course_instructors")
    op.drop_table("courses")
    op.drop_table("course_categories")
