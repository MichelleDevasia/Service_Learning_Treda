"""One PDF renderer for the layout editor and issued certificates."""
import logging
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path
from threading import Lock
from typing import Literal
from uuid import UUID, uuid4
from reportlab.lib.utils import ImageReader
from app.services.certificate_styles import face, standard, process_image, region, safe_svg

import pypdfium2 as pdfium
from fastapi import HTTPException
from PIL import Image, ImageOps
from pydantic import BaseModel, ConfigDict, Field, model_validator
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.pdfgen.canvas import Canvas
from sqlalchemy import select

from app.core.config import get_settings
from app.models.certificate import Artwork, Assignment, IssuedDesign, Version
from app.models.course import CourseEnrolment, CourseInstructor
from app.models.login_page import LoginPageCMS
from app.services.module_assessment_service import utc
from app.services.storage_service import get_storage_provider

pdf_lock = Lock()  # PDFium is process-global and must be used serially.
dynamic = ("student", "course", "date", "id", "institution", "instructor")
DateFormat = Literal["long", "longUS", "short", "shortUS", "dmy", "mdy", "dash", "iso", "ordinal"]


def display_date(value, fmt):
    if not value or fmt == "long":
        return value
    date = datetime.strptime(value, "%d %B %Y")
    day = date.day
    if fmt == "ordinal":
        suffix = "th" if 11 <= day <= 13 else {1:"st", 2:"nd", 3:"rd"}.get(day % 10, "th")
        return f"{day}{suffix} {date:%B %Y}"
    return {"longUS": f"{date:%B} {day}, {date:%Y}", "short": f"{day} {date:%b %Y}",
            "shortUS": f"{date:%b} {day}, {date:%Y}", "dmy": f"{date:%d/%m/%Y}",
            "mdy": f"{date:%m/%d/%Y}", "dash": f"{date:%d-%m-%Y}", "iso": date.date().isoformat()}[fmt]


class Element(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    kind: Literal["student", "course", "date", "id", "institution", "instructor", "text", "logo", "signature", "qr"]
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(ge=.01, le=1)
    h: float = Field(ge=.01, le=1)
    size: float = Field(default=18, ge=4, le=240)
    fieldId: UUID = Field(default_factory=uuid4)
    font: str = Field(default="Helvetica", max_length=64)
    italic: bool = False
    lockAspect: bool = True
    ink: Literal["original","auto","black","grey","white","custom"] = "original"
    background: Literal["auto","keep","white"] = "keep"
    dateFormat: DateFormat = "long"
    cleanup: int = Field(default=38, ge=0, le=100)
    opacity: float = Field(default=1, ge=.05, le=1)
    correction: Literal["L","M","Q","H"] = "L"
    verification: Literal["portal","api"] = "portal"
    color: str = Field(default="#163E39", pattern="^#[0-9a-fA-F]{6}$")
    align: Literal["left", "center", "right"] = "center"
    bold: bool = False
    visible: bool = True
    text: str = Field(default="", max_length=350, pattern=r"^[^\x00-\x1f]*$")
    asset: UUID | None = None

    @model_validator(mode="after")
    def validate_box(self):
        if self.x + self.w > 1.000001 or self.y + self.h > 1.000001:
            raise ValueError("Keep the entire field inside the page.")
        if self.kind != "text" and self.text:
            raise ValueError("Only static text accepts a typed value.")
        if self.asset and self.kind not in ("logo", "signature"):
            raise ValueError("An image is required for a logo or signature.")
        return self


class Design(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fields: list[Element] = Field(max_length=25)

    def validated(self, db, *, preview=False):
        if len({field.fieldId for field in self.fields}) != len(self.fields):
            raise HTTPException(422, "Field IDs must be unique.")
        if any(sum(field.kind == key for field in self.fields) > 1 for key in dynamic):
            raise HTTPException(422, "Each automatic field can appear only once.")
        if not any(field.visible and field.kind in dynamic for field in self.fields):
            raise HTTPException(422, "Show at least one automatic field.")
        for field in self.fields:
            face(field.font)
            if field.kind in ("logo", "signature") and not field.asset and not preview:
                raise HTTPException(422, "Upload an image for each signature and logo before saving.")
            if field.asset:
                asset = db.get(Artwork, field.asset)
                if not asset or asset.extension == "pdf":
                    raise HTTPException(422, "Select an uploaded image.")
        return self.model_dump(mode="json")["fields"]


def defaults():
    return [Element(kind=kind, x=.08, y=y, w=.84, h=.09, size=size, bold=kind=="student").model_dump(mode="json")
            for kind, y, size in zip(dynamic, [.32, .46, .62, .86, .08, .73], [32, 23, 16, 12, 20, 16])]


def raster(data, longest):
    with pdf_lock, pdfium.PdfDocument(data) as doc:
        if len(doc) != 1:
            raise ValueError("Use one page")
        page = doc[0]
        width, height = page.get_size()
        if not (36 <= min(width, height) and max(width, height) <= 5000 and max(width,height)/min(width,height) <= 6):
            raise ValueError("Unsupported page size")
        image = page.render(scale=longest / max(width, height)).to_pil().copy()
        page.close()
        return image, width, height


def png(image):
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def ingest(db, upload, user, image_only=False):
    ext = Path(upload.filename or "").suffix.lower().lstrip(".")
    data = upload.file.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Files must be 10 MB or smaller.")
    try:
        if ext == "pdf" and not image_only and data.startswith(b"%PDF-"):
            image, width, height = raster(data, 3000)
        else:
            pixels = safe_svg(data) if image_only and ext == "svg" else data
            with Image.open(BytesIO(pixels), formats=["PNG", "JPEG"]) as source:
                if source.format != {"svg":"PNG", "png":"PNG", "jpg":"JPEG", "jpeg":"JPEG"}.get(ext):
                    raise ValueError()
                if source.width * source.height > 20000000 or getattr(source, "n_frames", 1) != 1:
                    raise ValueError()
                image = ImageOps.exif_transpose(source).convert("RGBA")
                width, height = image.size
                if max(width, height) > (20 if image_only else 6) * min(width, height):
                    raise ValueError()
                factor = 842 / max(width, height)
                width, height = width * factor, height * factor
                image.thumbnail((3000, 3000))
        normalized = png(image)
    except Exception as exc:
        if image_only:
            raise HTTPException(422, "Use PNG, JPEG or a simple SVG with a viewBox and paths or shapes only.") from exc
        raise HTTPException(422, "Choose a valid single-page PDF or PNG/JPEG image up to 20 megapixels. Logos and signatures require images.") from exc
    store = get_storage_provider()
    original = store.save_file(content=data, extension=ext, subdir="certificates/originals")
    try:
        background = store.save_file(content=normalized, extension="png", subdir="certificates/artwork")
    except Exception:
        store.delete_file(storage_key=original)
        raise
    art = Artwork(original=original, background=background, extension=ext, filename=(upload.filename or "")[:255],
                  width=width, height=height, uploaded_by=user.id)
    db.add(art)
    db.flush()
    return art


def render(db, version, layout, values):
    store = get_storage_provider()
    art = db.get(Artwork, version.artwork_id)
    width, height = art.width, art.height
    output = BytesIO()
    canvas = Canvas(output, pagesize=(width, height), invariant=1)
    canvas.setTitle("Certificate of Completion")
    canvas.drawImage(str(store.resolve_local_path(storage_key=art.background)), 0, 0, width, height, mask="auto")
    with Image.open(store.resolve_local_path(storage_key=art.background)) as source:
        background = Image.new("RGB", source.size, "white")
        background.paste(source, mask=source.getchannel("A") if "A" in source.getbands() else None)
    for item in layout:
        field = Element.model_validate(item)
        if not field.visible:
            continue
        x, y = width * field.x, height * (1 - field.y - field.h)
        w, h = width * field.w, height * field.h
        if field.asset:
            key = db.get(Artwork, field.asset).background
            with Image.open(store.resolve_local_path(storage_key=key)) as source:
                image = process_image(source, field, region(background, field))
            canvas.drawImage(ImageReader(image), x, y, w, h, preserveAspectRatio=field.lockAspect, mask="auto")
        elif field.kind in ("signature", "logo"):
            canvas.setFillColor("#334155")
            canvas.setFont("Helvetica", min(12, h*.6, w/15))
            canvas.drawCentredString(x+w/2, y+h*.4, "Upload " + field.kind + " image")
        elif field.kind == "qr":
            qr = QrCodeWidget(values.get(field.verification, values["link"]), barLevel=field.correction)
            side = min(w, h)
            qr.barWidth = qr.barHeight = side
            drawing = Drawing(side, side)
            drawing.add(qr)
            canvas.setFillColorRGB(1, 1, 1)
            canvas.rect(x+(w-side)/2, y+(h-side)/2, side, side, fill=1, stroke=0)
            renderPDF.draw(drawing, canvas, x+(w-side)/2, y+(h-side)/2)
        else:
            label = field.text if field.kind == "text" else values.get(field.kind)
            if not label:
                continue
            if field.kind == "date":
                label = display_date(label, field.dateFormat)
            font = face(field.font, field.bold)
            size = min(field.size, h * .9, w / max(.01, canvas.stringWidth(label, font, 1)))
            canvas.saveState()
            canvas.setFont(font, size)
            canvas.setFillColor(field.color)
            offset = {"left": 0, "center": .5, "right": 1}[field.align]
            canvas.translate(x + offset * (w - canvas.stringWidth(label, font, size)), y + h/2 - size*.32)
            if field.italic:
                canvas.skew(0, 12)
            stroke = field.bold and field.font not in standard
            if stroke:
                canvas.setStrokeColor(field.color)
                canvas.setLineWidth(size * .028)
            canvas.drawString(0, 0, label, mode=2 if stroke else 0)
            canvas.restoreState()
    canvas.save()
    return output.getvalue()


def save_pdf(db, design):
    version = db.get(Version, design.version_id)
    data = render(db, version, design.layout, design.values)
    design.pdf = get_storage_provider().save_file(content=data, extension="pdf", subdir="certificates/issued")
    return data


def personalize(db, cert, *, original_default=False):
    setting = db.get(Assignment, cert.course_id)
    if not setting:
        return
    version = db.get(Version, setting.version_id)
    completion = select(CourseEnrolment.completed_at).where(
        CourseEnrolment.user_id == cert.user_id, CourseEnrolment.course_id == cert.course_id,
        CourseEnrolment.status == "completed")
    if original_default:
        # A later enrolment must not change the date of an earlier award.
        completion = completion.where(CourseEnrolment.completed_at <= cert.issued_at)
    completed = db.scalar(completion.order_by(CourseEnrolment.enrolled_at.desc()))
    instructor = db.scalar(select(CourseInstructor.display_name).where(CourseInstructor.course_id == cert.course_id)
                           .order_by(CourseInstructor.is_primary.desc(), CourseInstructor.created_at, CourseInstructor.id))
    cms = db.get(LoginPageCMS, 1)
    info = (cms.published or {}) if cms else {}
    date = utc(completed).astimezone(timezone(timedelta(hours=5, minutes=30))) if completed else None
    values = dict(student=cert.learner_name, course=cert.course_title, id=str(cert.id),
                  date=date.strftime("%d %B %Y") if date else "", instructor=instructor or "",
                  institution=info.get("organizationName") or info.get("siteTitle") or "",
                  api=(get_settings().CERTIFICATE_API_ORIGIN or get_settings().PORTAL_URL).rstrip("/") +
                      get_settings().API_V1_PREFIX + "/certificates/" + str(cert.id) + "/verify",
                  link=get_settings().PORTAL_URL.rstrip("/") + "/certificates/verify/" + str(cert.id))
    if original_default:
        values["originalDefault"] = True
    design = IssuedDesign(certificate_id=cert.id, version_id=version.id, layout=setting.layout or version.layout, values=values)
    db.add(design)
    try:
        return save_pdf(db, design)
    except OSError:
        if original_default:
            raise
        logging.exception("Certificate storage unavailable. Retry from frozen layout on download.")
