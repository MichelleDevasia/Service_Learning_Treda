from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.user import utc_now


class Template(Base):
    __tablename__ = "certificate_templates"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(150))
    active: Mapped[bool] = mapped_column(default=True)
    version: Mapped[int] = mapped_column(default=1)


class Artwork(Base):
    __tablename__ = "certificate_artwork"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    original: Mapped[str]
    background: Mapped[str]
    filename: Mapped[str]
    extension: Mapped[str]
    width: Mapped[float]
    height: Mapped[float]
    uploaded_by: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Version(Base):
    __tablename__ = "certificate_versions"
    __table_args__ = (UniqueConstraint("template_id", "number", name="uq_certificate_version"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    template_id: Mapped[UUID] = mapped_column(ForeignKey("certificate_templates.id"))
    artwork_id: Mapped[UUID] = mapped_column(ForeignKey("certificate_artwork.id"))
    number: Mapped[int]
    layout: Mapped[list] = mapped_column(JSON)


class Assignment(Base):
    __tablename__ = "course_certificate_settings"

    course_id: Mapped[UUID] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True)
    version_id: Mapped[UUID] = mapped_column(ForeignKey("certificate_versions.id"))
    layout: Mapped[list | None] = mapped_column(JSON)
    revision: Mapped[UUID] = mapped_column(default=uuid4)


class IssuedDesign(Base):
    __tablename__ = "issued_certificate_designs"

    certificate_id: Mapped[UUID] = mapped_column(ForeignKey("course_certificates.id"), primary_key=True)
    version_id: Mapped[UUID] = mapped_column(ForeignKey("certificate_versions.id"))
    layout: Mapped[list] = mapped_column(JSON)
    values: Mapped[dict] = mapped_column(JSON)
    pdf: Mapped[str | None]
