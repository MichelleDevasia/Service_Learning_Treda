import base64
import binascii
from io import BytesIO
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator
from sqlalchemy import select, update

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.login_page import LoginPageCMS
from app.models.user import utc_now
from app.services.academic_service import log_lms_audit
from app.services.module_assessment_service import utc

router = APIRouter(tags=["Login page content"])
admin = require_role("admin")
ADMIN_PATH = "/admin/login-page"
MAX_IMAGE_BYTES = 2 * 1024 * 1024
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, max_length=260)]
Paragraph = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1600)]
Photo = Annotated[str, StringConstraints(max_length=(MAX_IMAGE_BYTES + 2) // 3 * 4 + 32)]


class LoginContent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    siteTitle: Title
    organizationName: Title
    accreditationBadge: Line
    heroTagline: Title
    heroDescription: Paragraph
    quote: Paragraph
    quoteAuthor: Line
    logoUrl: Photo
    heroImageUrl: Photo
    contactEmail: EmailStr
    contactPhone: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[+0-9() .-]{5,40}$")]
    footerNotice: Paragraph
    studentHint: Line
    userHint: Line

    @field_validator("logoUrl", "heroImageUrl")
    @classmethod
    def validate_image(cls, value):
        if not value:
            return value
        header, separator, encoded = value.partition(",")
        formats = {
            "data:image/png;base64": "PNG",
            "data:image/jpeg;base64": "JPEG",
            "data:image/webp;base64": "WEBP",
        }
        if not separator or header not in formats:
            raise ValueError("Choose a PNG, JPEG, or WebP image.")
        try:
            content = base64.b64decode(encoded, validate=True)
            if len(content) > MAX_IMAGE_BYTES:
                raise ValueError("Images must be 2 MiB or smaller.")
            with Image.open(BytesIO(content), formats=[formats[header]]) as image:
                if image.width * image.height > 12_000_000 or getattr(image, "n_frames", 1) != 1:
                    raise ValueError("Choose a still image of up to 12 megapixels.")
                image.load()
        except (binascii.Error, UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError) as exc:
            raise ValueError("The image could not be read.") from exc
        return value


class ContentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revision: int = Field(ge=0)
    content: LoginContent | None


def admin_state(row):
    return {
        "content": row.draft if row else None,
        "hasDraft": bool(row and row.draft != row.published),
        "revision": row.revision if row else 0,
        "publishedAt": utc(row.published_at) if row else None,
    }


@router.get("/public/login-page")
def published_login_page(response: Response, db=Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    content = db.scalar(select(LoginPageCMS.published).where(LoginPageCMS.id == 1))
    return {"content": content}


@router.get(ADMIN_PATH)
def get_login_page(response: Response, session=Depends(admin), db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return admin_state(db.get(LoginPageCMS, 1))


def write_content(db, actor, payload, *, publish):
    if db.get_bind().dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert

    db.execute(insert(LoginPageCMS).values(id=1, revision=0).on_conflict_do_nothing(index_elements=["id"]))
    content = payload.content.model_dump() if payload.content else None
    values = {"draft": content, "revision": LoginPageCMS.revision + 1}
    if publish:
        values.update(published=content, published_at=utc_now())
    result = db.execute(update(LoginPageCMS).where(
        LoginPageCMS.id == 1, LoginPageCMS.revision == payload.revision,
    ).values(**values))
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "Another administrator updated the login page. Reload the editor before saving.")
    log_lms_audit(
        db, actor=actor, action="LOGIN_PAGE_PUBLISHED" if publish else "LOGIN_PAGE_DRAFT_SAVED",
        entity_type="login_page_content", entity_id=None,
        details="Published login page content." if publish else "Saved login page draft.",
        metadata_json={"revision": payload.revision + 1, "officialDefaults": content is None},
    )
    state = admin_state(db.get(LoginPageCMS, 1, populate_existing=True))
    db.commit()
    return state


@router.put(ADMIN_PATH + "/draft")
def save_draft(payload: ContentUpdate, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return write_content(db, session[1], payload, publish=False)


@router.post(ADMIN_PATH + "/publish")
def publish_content(payload: ContentUpdate, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return write_content(db, session[1], payload, publish=True)
