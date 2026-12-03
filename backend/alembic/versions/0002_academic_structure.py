"""Phase 2 Stage 1 academic management tables and LMS audit logs

Revision ID: 0002_academic_structure
Revises: 0001_initial_auth
Create Date: 2026-12-02 19:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_academic_structure"
down_revision: Union[str, None] = "0001_initial_auth"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "academic_programmes",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("department", sa.String(length=200), nullable=False),
        sa.Column("duration_label", sa.String(length=100), nullable=True),
        sa.Column("total_semesters", sa.Integer(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("total_semesters >= 1", name="ck_academic_programmes_total_semesters"),
    )
    op.create_index("ix_academic_programmes_code", "academic_programmes", ["code"], unique=True)
    op.create_index("ix_academic_programmes_is_active", "academic_programmes", ["is_active"], unique=False)

    op.create_table(
        "academic_years",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("label", sa.String(length=50), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(start_date IS NULL OR end_date IS NULL) OR (end_date > start_date)",
            name="ck_academic_years_date_order",
        ),
        sa.CheckConstraint(
            "NOT is_current OR is_active",
            name="ck_academic_year_current_must_be_active",
        ),
    )
    op.create_index("ix_academic_years_label", "academic_years", ["label"], unique=True)
    op.create_index("ix_academic_years_is_current", "academic_years", ["is_current"], unique=False)
    op.create_index(
        "uq_academic_years_single_current",
        "academic_years",
        ["is_current"],
        unique=True,
        postgresql_where=sa.text("is_current IS TRUE"),
        sqlite_where=sa.text("is_current = 1"),
    )

    op.create_table(
        "semesters",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "programme_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("academic_programmes.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("semester_number", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("semester_number >= 1", name="ck_semesters_number_positive"),
        sa.UniqueConstraint("programme_id", "semester_number", name="uq_semesters_programme_number"),
        sa.UniqueConstraint("id", "programme_id", name="uq_semesters_id_programme"),
    )
    op.create_index("ix_semesters_programme_id", "semesters", ["programme_id"], unique=False)

    op.create_table(
        "subjects",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("credits", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("hours", sa.Integer(), nullable=False, server_default="60"),
        sa.Column(
            "faculty_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("faculty_name", sa.String(length=200), nullable=True),
        sa.Column("faculty_role", sa.String(length=200), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("color_accent", sa.String(length=30), nullable=True),
        sa.Column("mind_map_topics", sa.JSON(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("credits >= 0", name="ck_subjects_credits_nonneg"),
        sa.CheckConstraint("hours >= 0", name="ck_subjects_hours_nonneg"),
    )
    op.create_index("ix_subjects_code", "subjects", ["code"], unique=True)
    op.create_index("ix_subjects_faculty_user_id", "subjects", ["faculty_user_id"], unique=False)
    op.create_index("ix_subjects_is_active", "subjects", ["is_active"], unique=False)

    op.create_table(
        "programme_semester_subjects",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "semester_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("semesters.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "subject_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("subjects.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("is_elective", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("semester_id", "subject_id", name="uq_programme_semester_subject"),
    )
    op.create_index(
        "ix_programme_semester_subjects_semester_id",
        "programme_semester_subjects",
        ["semester_id"],
        unique=False,
    )
    op.create_index(
        "ix_programme_semester_subjects_subject_id",
        "programme_semester_subjects",
        ["subject_id"],
        unique=False,
    )

    op.create_table(
        "subject_chapters",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "subject_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("subjects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chapter_number", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("recommended_hours", sa.Integer(), nullable=True),
        sa.Column("topics", sa.JSON(), nullable=True),
        sa.Column("learning_outcomes", sa.JSON(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("chapter_number >= 1", name="ck_subject_chapters_number_positive"),
        sa.UniqueConstraint("subject_id", "chapter_number", name="uq_subject_chapters_number"),
        sa.UniqueConstraint("id", "subject_id", name="uq_subject_chapters_id_subject"),
    )
    op.create_index("ix_subject_chapters_subject_id", "subject_chapters", ["subject_id"], unique=False)

    op.create_table(
        "learning_materials",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "subject_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("subjects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chapter_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("material_type", sa.String(length=30), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("file_url", sa.String(length=1000), nullable=True),
        sa.Column("video_provider", sa.String(length=30), nullable=True),
        sa.Column("bunny_video_id", sa.String(length=120), nullable=True),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("file_type", sa.String(length=30), nullable=True),
        sa.Column("file_size", sa.String(length=50), nullable=True),
        sa.Column("language_code", sa.String(length=16), nullable=False, server_default="en"),
        sa.Column("key_takeaways", sa.JSON(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "material_type IN ('video', 'document', 'syllabus', 'pyq', 'link')",
            name="ck_learning_materials_type",
        ),
        sa.ForeignKeyConstraint(
            ["chapter_id", "subject_id"],
            ["subject_chapters.id", "subject_chapters.subject_id"],
            ondelete="RESTRICT",
            name="fk_material_chapter_belongs_to_subject",
        ),
    )
    op.create_index("ix_learning_materials_subject_id", "learning_materials", ["subject_id"], unique=False)
    op.create_index("ix_learning_materials_chapter_id", "learning_materials", ["chapter_id"], unique=False)
    op.create_index("ix_learning_materials_material_type", "learning_materials", ["material_type"], unique=False)
    op.create_index("ix_learning_materials_is_published", "learning_materials", ["is_published"], unique=False)

    op.create_table(
        "student_academic_enrolments",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "student_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("student_profiles.user_id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "programme_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("academic_programmes.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "academic_year_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("academic_years.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "current_semester_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("semesters.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="active"),
        sa.Column("enrolled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'completed', 'deferred', 'withdrawn')",
            name="ck_enrolment_status",
        ),
        sa.ForeignKeyConstraint(
            ["current_semester_id", "programme_id"],
            ["semesters.id", "semesters.programme_id"],
            ondelete="RESTRICT",
            name="fk_enrolment_semester_belongs_to_programme",
        ),
    )
    op.create_index(
        "ix_student_academic_enrolments_student_user_id",
        "student_academic_enrolments",
        ["student_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_student_academic_enrolments_programme_id",
        "student_academic_enrolments",
        ["programme_id"],
        unique=False,
    )
    op.create_index(
        "ix_student_academic_enrolments_academic_year_id",
        "student_academic_enrolments",
        ["academic_year_id"],
        unique=False,
    )
    op.create_index(
        "ix_student_academic_enrolments_current_semester_id",
        "student_academic_enrolments",
        ["current_semester_id"],
        unique=False,
    )
    op.create_index(
        "ix_student_academic_enrolments_status",
        "student_academic_enrolments",
        ["status"],
        unique=False,
    )
    op.create_index(
        "uq_student_active_programme_enrolment",
        "student_academic_enrolments",
        ["student_user_id", "programme_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
        sqlite_where=sa.text("status = 'active'"),
    )

    op.create_table(
        "lms_audit_logs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "actor_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action", sa.String(length=100), nullable=False),
        sa.Column("entity_type", sa.String(length=80), nullable=False),
        sa.Column("entity_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_lms_audit_logs_actor_user_id", "lms_audit_logs", ["actor_user_id"], unique=False)
    op.create_index("ix_lms_audit_logs_action", "lms_audit_logs", ["action"], unique=False)
    op.create_index("ix_lms_audit_logs_entity_type", "lms_audit_logs", ["entity_type"], unique=False)
    op.create_index("ix_lms_audit_logs_entity_id", "lms_audit_logs", ["entity_id"], unique=False)
    op.create_index("ix_lms_audit_logs_created_at", "lms_audit_logs", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("lms_audit_logs")
    op.drop_table("student_academic_enrolments")
    op.drop_table("learning_materials")
    op.drop_table("subject_chapters")
    op.drop_table("programme_semester_subjects")
    op.drop_table("subjects")
    op.drop_table("semesters")
    op.drop_table("academic_years")
    op.drop_table("academic_programmes")
