"""Postgres-backed delivery queue. Worker runs outside the API event loop."""
import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from datetime import timedelta
from html import escape

from sqlalchemy import select

from app.api.v1.academic_calendar import campus_time
from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.live import LiveClass, Delivery
from app.models.user import utc_now, User
from app.services.email_service import get_email_provider
from app.services.student_welcome import welcome_assets
from app.services.live import roster, SOON
from app.services.module_assessment_service import utc

log = logging.getLogger(__name__)


def render(db, mail, row, user, settings):
    logo = welcome_assets()[1][0]
    teacher = db.get(User, row.teacher_id).full_name
    start, end = [utc(t).astimezone(campus_time) for t in (row.starts_at, row.ends_at)]
    label = {"started": "Live now", "reminder": "Starting soon"}.get(mail.event, mail.event.title())
    subject = f"TREDA | {label} - {row.title}"
    lines = [f"Hello {user.full_name},", f"{row.course} / {row.subject}", row.title,
             f"Teacher: {teacher}", f"{start:%d %b %Y, %I:%M %p} - {end:%d %b %Y, %I:%M %p} IST"]
    portal = settings.PORTAL_URL.rstrip("/") + f"/{user.role}/dashboard#live-classes"
    url = settings.LIVE_API_URL.rstrip("/") + settings.API_V1_PREFIX + "/live-classes/invitation/" + str(mail.id)
    button = ""
    if mail.event != "cancelled":
        lines.append("Joining through TREDA records attendance when the class is live.")
        button = f'<a style="display:inline-block;background:#0d766c;padding:14px 20px;border-radius:9px;color:white;font-weight:bold;text-decoration:none" href="{escape(url)}">JOIN LIVE CLASS</a>'
    body = "".join(f"<p>{escape(line)}</p>" for line in lines)
    html = f"""<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
    <body style="background:#f1ede6;margin:0;padding:16px;font:16px/1.5 Arial;color:#163449">
    <div style="max-width:580px;margin:auto;background:white;border-radius:16px;overflow:hidden">
    <div style="background:#242a2b;text-align:center;padding:20px;border-bottom:4px solid #efa538"><img src="cid:{logo.cid}" alt="TREDA Bangalore" width="164" style="max-width:100%;height:auto"></div>
    <div style="padding:24px"><h2>Live class &middot; {escape(label)}</h2>{body}{button}
    <p><a style="color:#0d766c" href="{escape(portal)}">Student Portal</a></p></div></div></body></html>"""
    return dict(to_email=user.email, images=(logo,), subject=subject, html_body=html,
        text_body="\n".join([label, *lines, "JOIN LIVE CLASS " + url if button else "", "Student Portal " + portal]))


def reminders(db):
    now = utc_now()
    for row in db.scalars(select(LiveClass).where(LiveClass.state == "scheduled",
            LiveClass.starts_at > now, LiveClass.starts_at <= now + SOON).with_for_update(skip_locked=True)):
        sent = set(db.scalars(select(Delivery.user_id).where(Delivery.class_id == row.id,
            Delivery.version == row.version, Delivery.event == "reminder")))
        for uid in roster(db, row).keys() - sent:
            db.add(Delivery(class_id=row.id, user_id=uid, version=row.version, event="reminder"))
    db.commit()


def dispatch(db, settings):
    mail = db.scalar(select(Delivery).where(Delivery.state == "pending", Delivery.due <= utc_now())
        .order_by(Delivery.due).limit(1).with_for_update(skip_locked=True))
    if not mail:
        return False
    row = db.get(LiveClass, mail.class_id, populate_existing=True)
    expected = {"started": "live", "cancelled": "cancelled"}.get(mail.event, "scheduled")
    if (row.version != mail.version or row.state != expected or
            (mail.event == "reminder" and utc(row.starts_at) <= utc_now()) or
            not roster(db, row, mail.user_id)):
        mail.state = "obsolete"
    else:
        mail.attempts += 1
        mail.provider = settings.EMAIL_PROVIDER
        try:
            payload = render(db, mail, row, db.get(User, mail.user_id), settings)
            result = asyncio.run(get_email_provider(settings).send_email(**payload))
            if result.delivered or result.saved_locally:
                mail.state = "local" if result.saved_locally else "sent"
        except Exception:
            log.warning("Live delivery attempt failed for %s", mail.id)
        if mail.state == "pending":
            mail.due = utc_now() + timedelta(seconds=30 * 2 ** (mail.attempts - 1))
            if mail.attempts >= 5:
                mail.state = "failed"
    db.commit()
    return True


def tick():
    with SessionLocal() as db:
        reminders(db)
        for _ in range(20):
            if not dispatch(db, get_settings()):
                break


async def worker():
    while True:
        try:
            await asyncio.to_thread(tick)
        except Exception:
            log.error("Live class queue unavailable. Check database and migrations.")
        await asyncio.sleep(5)


@asynccontextmanager
async def lifespan(app):
    if get_settings().ENVIRONMENT == "test":
        yield
        return
    task = asyncio.create_task(worker())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
