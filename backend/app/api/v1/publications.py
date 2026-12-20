import logging
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.publication import Publication
from app.models.user import utc_now
from app.services.academic_service import log_lms_audit
from app.services.storage_service import get_storage_provider, validate_academic_upload

router = APIRouter(tags=["Publications"])
Db = Annotated[Session, Depends(get_db)]
Admin = Annotated[tuple, Depends(require_admin_csrf)]
logger = logging.getLogger(__name__)


class PublicationInput(BaseModel):
    kind: Literal["Journal", "Newsletter"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    issue: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=12000)] = ""
    published: bool = False


class PublicationResponse(BaseModel):
    id: UUID
    kind: str
    title: str
    issue: str
    description: str
    filename: str | None
    published_at: datetime | None

    model_config = {"from_attributes": True}


@router.get("/admin/publications", response_model=list[PublicationResponse], dependencies=[Depends(require_role("admin"))])
def admin_list(db: Db):
    return list(db.scalars(select(Publication).order_by(Publication.updated_at.desc(), Publication.id)))


@router.get("/student/publications", response_model=list[PublicationResponse], dependencies=[Depends(require_role("student"))])
def student_list(db: Db):
    return list(db.scalars(select(Publication).where(Publication.published_at.is_not(None))
                           .order_by(Publication.published_at.desc(), Publication.id)))


def delete_file(storage, key: str):
    try:
        storage.delete_file(storage_key=key)
    except OSError:
        logger.exception("Unable to remove obsolete publication file")


async def save(db, admin, publication, data, file):
    old_key = publication.storage_key
    if data.published and not (data.description or file or old_key):
        raise HTTPException(400, "Add publication text or a PDF before publishing.")
    storage = get_storage_provider()
    new_key = None
    if file:
        upload = await validate_academic_upload(file)
        if upload.extension != ".pdf":
            raise HTTPException(400, "Publication attachments must be PDFs.")
        new_key = storage.save_file(content=upload.content, extension=upload.extension, subdir="publications")
        publication.storage_key = new_key
        publication.filename = upload.original_filename
    was_published = publication.published_at is not None
    for key, value in data.model_dump(exclude={"published"}).items():
        setattr(publication, key, value)
    publication.published_at = (publication.published_at or utc_now()) if data.published else None
    publication.updated_at = utc_now()
    try:
        db.add(publication)
        db.flush()
        action = "PUBLICATION_SAVED"
        if data.published != was_published:
            action = "PUBLICATION_PUBLISHED" if data.published else "PUBLICATION_UNPUBLISHED"
        log_lms_audit(db, actor=admin[1], action=action, entity_type="publication",
                      entity_id=publication.id, details=publication.title)
        db.commit()
    except Exception:
        if new_key:
            delete_file(storage, new_key)
        raise
    if old_key and new_key:
        delete_file(storage, old_key)
    return publication


@router.post("/admin/publications", response_model=PublicationResponse, status_code=201)
async def create(db: Db, admin: Admin, data: Annotated[str, Form()], file: UploadFile | None = File(None)):
    return await save(db, admin, Publication(), parse(data), file)


def parse(data: str) -> PublicationInput:
    from pydantic import ValidationError

    try:
        return PublicationInput.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_context=False, include_input=False, include_url=False)) from exc


@router.put("/admin/publications/{publication_id}", response_model=PublicationResponse)
async def update(publication_id: UUID, db: Db, admin: Admin, data: Annotated[str, Form()], file: UploadFile | None = File(None)):
    publication = db.get(Publication, publication_id, with_for_update=True)
    if publication is None:
        raise HTTPException(404, "Publication not found.")
    return await save(db, admin, publication, parse(data), file)


@router.get("/student/publications/{publication_id}/download", dependencies=[Depends(require_role("student"))])
def download(publication_id: UUID, db: Db):
    publication = db.get(Publication, publication_id)
    if publication is None or not publication.published_at or not publication.storage_key:
        raise HTTPException(404, "Publication PDF not found.")
    try:
        path = get_storage_provider().resolve_local_path(storage_key=publication.storage_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(404, "Publication PDF not found in storage.") from exc
    return FileResponse(path, media_type="application/pdf", filename=publication.filename,
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})
