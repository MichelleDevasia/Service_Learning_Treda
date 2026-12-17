from datetime import timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from app.services.module_assessment_service import utc
from sqlalchemy import select

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.certificate import Artwork, Assignment, Template, Version
from app.models.user import User
from app.services.academic_service import log_lms_audit
from app.services.certificate_design import Design, defaults, ingest, png, raster, render
from app.services.final_exam_service import lock_course

router = APIRouter(prefix="/admin", tags=["Certificate templates"])
library = "/certificate-templates"
settings = "/courses/{course_id}/certificate-settings"
admin = require_role("admin")
private = {"Cache-Control": "private, no-store"}


def required(db, model, key, lock=False):
    row = db.get(model, key, with_for_update=lock)
    if not row:
        raise HTTPException(404, "Certificate design unavailable.")
    return row


def describe(db, version, template=None):
    template = template or db.get(Template, version.template_id)
    art = db.get(Artwork, version.artwork_id)
    return dict(id=template.id, name=template.name, active=template.active, version=version.number,
                versionId=version.id, fields=version.layout, width=art.width, height=art.height,
                orientation="Landscape" if art.width >= art.height else "Portrait",
                filename=art.filename, type=art.extension, uploadedAt=utc(art.uploaded_at).astimezone(timezone.utc),
                uploadedBy=db.get(User, art.uploaded_by).full_name)


def commit(db, session, action, entity_id):
    log_lms_audit(db, actor=session[1], action=action, entity_type="certificate_template",
                  entity_id=entity_id, details=action.replace("_", " ").title())
    db.commit()


def clean_name(name):
    if not name.strip() or len(name.strip()) > 150:
        raise HTTPException(422, "Enter a template name of 1 to 150 characters.")
    return name.strip()


@router.get(library)
def templates(session=Depends(admin), db=Depends(get_db)):
    rows = db.execute(select(Version, Template).join(Template).where(Version.number == Template.version)
                      .order_by(Template.name, Template.id))
    return [describe(db, version, template) for version, template in rows]


@router.post(library)
def create(file: UploadFile, name: str = Form(), session=Depends(require_admin_csrf), db=Depends(get_db)):
    template = Template(name=clean_name(name))
    art = ingest(db, file, session[1])
    db.add(template)
    db.flush()
    version = Version(template_id=template.id, artwork_id=art.id, number=1, layout=defaults())
    db.add(version)
    commit(db, session, "CERTIFICATE_TEMPLATE_CREATED", template.id)
    return describe(db, version)


@router.post(library + "/images")
def image(file: UploadFile, session=Depends(require_admin_csrf), db=Depends(get_db)):
    art = ingest(db, file, session[1], image_only=True)
    commit(db, session, "CERTIFICATE_IMAGE_ADDED", art.id)
    return {"id": art.id}


class Metadata(BaseModel):
    name: str | None = None
    active: bool | None = None


@router.patch(library + "/{tid}")
def update(tid: UUID, body: Metadata, session=Depends(require_admin_csrf), db=Depends(get_db)):
    template = required(db, Template, tid, True)
    if body.name is not None:
        template.name = clean_name(body.name)
    if body.active is not None:
        template.active = body.active
    commit(db, session, "CERTIFICATE_TEMPLATE_UPDATED", tid)
    return {"saved": True}


def latest(db, vid):
    previous = required(db, Version, vid)
    template = required(db, Template, previous.template_id, True)
    if not template.active or previous.number != template.version:
        raise HTTPException(409, "Template changed or archived. Refresh the library.")
    return template, previous


def publish(db, session, template, artwork_id, layout):
    template.version += 1
    row = Version(template_id=template.id, artwork_id=artwork_id, number=template.version, layout=layout)
    db.add(row)
    commit(db, session, "CERTIFICATE_VERSION_CREATED", template.id)
    return describe(db, row, template)


@router.post(library + "/versions/{vid}/layout")
def shared(vid: UUID, body: Design, session=Depends(require_admin_csrf), db=Depends(get_db)):
    template, previous = latest(db, vid)
    return publish(db, session, template, previous.artwork_id, body.validated(db))


@router.post(library + "/versions/{vid}/replace")
def replace(vid: UUID, file: UploadFile, session=Depends(require_admin_csrf), db=Depends(get_db)):
    template, previous = latest(db, vid)
    art = ingest(db, file, session[1])
    return publish(db, session, template, art.id, previous.layout)


@router.post(library + "/versions/{vid}/preview")
def preview(vid: UUID, body: Design, pdf: bool = False, session=Depends(require_admin_csrf), db=Depends(get_db)):
    version = required(db, Version, vid)
    sample = dict(student="Anita Sharma", course="Certificate in Clinical Addiction Counselling",
                  date="17 December 2026", id="CERT-TREDA-2026-001", institution="TREDA",
                  instructor="Sample instructor", link="https://example.invalid/sample")
    data = render(db, version, body.validated(db), sample)
    if pdf:
        return Response(data, media_type="application/pdf", headers=private)
    return Response(png(raster(data, 1400)[0]), media_type="image/png", headers=private)


@router.get(settings)
def current(course_id: UUID, session=Depends(admin), db=Depends(get_db)):
    row = db.get(Assignment, course_id)
    if not row:
        return None
    return {**describe(db, db.get(Version, row.version_id)), "override": row.layout, "revision": row.revision}


class Selection(BaseModel):
    versionId: UUID | None
    revision: UUID | None
    override: Design | None = None


@router.put(settings)
def assign(course_id: UUID, body: Selection, session=Depends(require_admin_csrf), db=Depends(get_db)):
    lock_course(db, course_id)
    row = db.get(Assignment, course_id)
    if (row.revision if row else None) != body.revision:
        raise HTTPException(409, "Certificate settings changed. Refresh before saving.")
    if body.versionId:
        if not row or row.version_id != body.versionId:
            latest(db, body.versionId)
        row = row or Assignment(course_id=course_id)
        row.version_id = body.versionId
        row.layout = body.override.validated(db) if body.override else None
        row.revision = uuid4()
        db.add(row)
    elif row:
        db.delete(row)
    commit(db, session, "COURSE_CERTIFICATE_SETTINGS_SAVED", course_id)
    return current(course_id, session, db)
