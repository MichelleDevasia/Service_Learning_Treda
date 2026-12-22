import re
from datetime import timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from app.services import live_events
from pydantic import BaseModel, AwareDatetime, Field, ConfigDict

from app.api.deps import (access_role, get_current_session_and_user, require_admin_csrf,
                          verify_csrf)
from app.services.rate_limit_service import get_rate_limiter
from app.core.config import get_settings
from app.db.session import get_db
from app.models.class_session import ClassSession
from app.models.live import LiveClass, Delivery, Participation
from app.models.user import User, utc_now
from app.services import live
from app.services.academic_service import log_lms_audit
from app.services.module_assessment_service import utc

router = APIRouter(prefix="/live-classes", tags=["Live classes"])
private = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"}


class Schedule(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    key: str
    teacherId: UUID
    title: str = Field(min_length=1, max_length=160)
    subject: str = Field(min_length=1, max_length=255)
    description: str = Field(max_length=4000, default="")
    startsAt: AwareDatetime
    endsAt: AwareDatetime
    meet: str = Field(pattern=r"^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$")
    version: int = 0


def item(db, row, user):
    result = dict(id=row.id, title=row.title, subject=row.subject, course=row.course,
        description=row.description, teacher=db.get(User, row.teacher_id).full_name,
        startsAt=utc(row.starts_at), endsAt=utc(row.ends_at), state=live.status(row),
        sessionId=row.session_id)
    if access_role(user) == "admin":
        lesson = db.get(ClassSession, row.session_id) if row.session_id else None
        result.update(key=f"{lesson.mapping_id}/{lesson.academic_year_id}" if lesson else str(row.course_id),
                      teacherId=row.teacher_id, version=row.version)
    return result


@router.get("")
def listing(session=Depends(get_current_session_and_user), db=Depends(get_db)):
    return [item(db, r, session[1]) for r in live.visible(db, session[1])]


@router.get("/events")
def events(session=Depends(get_current_session_and_user), db=Depends(get_db)):
    uid = session[1].id
    db.rollback()  # Return the connection before keeping the stream open.
    return StreamingResponse(live_events.subscribe(uid, lifetime=120 if get_settings().is_production else 8), media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@router.get("/options")
def options(session=Depends(require_admin_csrf), db=Depends(get_db)):
    return live.options(db)


@router.get("/{key}/edit")
def edit(key: UUID, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return {"meet": live.locked(db, key).meet}


def commit(db, row, actor, event):
    db.flush()
    audience = set(live.roster(db, row)) if event == "completed" else live.queue(db, row, event)
    audience.add(row.teacher_id)
    log_lms_audit(db, actor=actor, action="LIVE_" + event.upper(), entity_type="live_class",
                  entity_id=row.id, details=row.title)
    db.commit()
    live_events.notify(audience)
    return item(db, row, actor)


def save(db, actor, data, row=None):
    scope = next((o for o in live.options(db) if o["key"] == data.key), None)
    if not scope or not any(t["id"] == data.teacherId for t in scope["teachers"]):
        raise HTTPException(422, "Select an available course and authorised teacher.")
    if data.endsAt <= data.startsAt or data.endsAt <= utc_now():
        raise HTTPException(422, "End time must follow the start and be in the future.")
    if re.search(r"meet\.google\.com", data.title + data.subject + data.description, re.I):
        raise HTTPException(422, "Use only the private meeting field for Meet links.")
    event = "scheduled"
    if row:
        if row.state != "scheduled" or row.version != data.version or item(db, row, actor)["key"] != data.key:
            raise HTTPException(409, "Class changed or audience differs. Reload or schedule a new class.")
        row.version += 1
        event = "rescheduled"
    else:
        row = LiveClass()
    row.title, row.description, row.meet = data.title, data.description, data.meet
    row.teacher_id, row.course, row.subject = data.teacherId, scope["course"], scope["subject"] or data.subject
    row.starts_at = data.startsAt.astimezone(timezone.utc)
    row.ends_at = data.endsAt.astimezone(timezone.utc)
    if scope["subject"]:
        mapping, year = map(UUID, data.key.split("/"))
        lesson = db.get(ClassSession, row.session_id) if row.session_id else ClassSession(
            mapping_id=mapping, academic_year_id=year, location="TREDA Live Classes")
        lesson.title, lesson.starts_at, lesson.ends_at = row.title, row.starts_at, row.ends_at
        db.add(lesson)
        db.flush()
        row.session_id = lesson.id
    else:
        row.course_id = UUID(data.key)
    db.add(row)
    return commit(db, row, actor, event)


@router.post("", status_code=201)
def create(data: Schedule, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save(db, session[1], data)


@router.put("/{key}")
def update(key: UUID, data: Schedule, session=Depends(require_admin_csrf), db=Depends(get_db)):
    return save(db, session[1], data, live.locked(db, key))


def staff(db, key, user):
    row = live.locked(db, key)
    if not live.authorized(db, row, user):
        raise HTTPException(403, "Not assigned to this class.")
    return row


@router.get("/{key}/open")
def open_meet(key: UUID, session=Depends(get_current_session_and_user), db=Depends(get_db)):
    row = staff(db, key, session[1])
    if row.state not in ("scheduled", "live"):
        raise HTTPException(409, "Class closed.")
    return RedirectResponse(row.meet, 303, headers=private)


def check_limit(user):
    settings = get_settings()
    if settings.RATE_LIMIT_ENABLED:
        result = get_rate_limiter(settings).check_and_record(
            key=f"live-join:{user.id}", max_requests=settings.RATE_LIMIT_SENSITIVE_MAX_REQUESTS,
            window_seconds=settings.RATE_LIMIT_SENSITIVE_WINDOW_SECONDS)
        if not result.allowed:
            raise HTTPException(429, "Please wait before rejoining.",
                                headers={"Retry-After": str(result.retry_after_seconds)})


def join(db, row, user):
    roster = live.roster(db, row, user.id)
    if user.id not in roster:
        raise HTTPException(403, "Active enrolment required.")
    if row.state != "live":
        return portal(user.role)
    live.mark(db, row, user.id, roster[user.id], True)
    db.commit()
    return RedirectResponse(row.meet, 303, headers=private)


def portal(role=None):
    path = f"/{role}/dashboard#live-classes" if role in ("student", "user") else "/login"
    return RedirectResponse(get_settings().PORTAL_URL.rstrip("/") + path, 303, headers=private)


@router.post("/{key}/join")
def portal_join(key: UUID, request: Request, csrf: str = Form(),
                session=Depends(get_current_session_and_user), db=Depends(get_db)):
    verify_csrf(request, csrf, session, get_settings())
    check_limit(session[1])
    return join(db, live.locked(db, key), session[1])


@router.get("/invitation/{token}")
def invitation(token: UUID, request: Request, db=Depends(get_db)):
    # Mail previews and automatic link scanners must never record participation.
    mail = db.get(Delivery, token)
    if not mail:
        return portal()
    if request.headers.get("sec-fetch-user") != "?1" or request.headers.get("purpose") == "prefetch":
        return portal(db.get(User, mail.user_id).role)
    try:
        user = get_current_session_and_user(request, db, get_settings())[1]
    except HTTPException:
        return portal(db.get(User, mail.user_id).role)
    check_limit(user)
    if mail.user_id != user.id:
        return portal(user.role)
    row = live.locked(db, mail.class_id)
    if row.version != mail.version or not live.roster(db, row, user.id):
        return portal(user.role)
    return join(db, row, user)


@router.post("/{key}/{action}")
def transition(key: UUID, action: Literal["start", "end", "cancel"],
               session=Depends(verify_csrf), db=Depends(get_db)):
    user = session[1]
    row = staff(db, key, user)
    if action == "cancel" and access_role(user) != "admin":
        raise HTTPException(403, "Administrator required.")
    if row.state != ("live" if action == "end" else "scheduled"):
        raise HTTPException(409, "This class has changed. Refresh the list.")
    if action == "cancel" and row.session_id:
        db.get(ClassSession, row.session_id).cancelled = True
    if action == "end":
        for uid, eid in live.roster(db, row).items():
            live.mark(db, row, uid, eid, False)
    row.state = {"start": "live", "end": "completed", "cancel": "cancelled"}[action]
    return commit(db, row, user, "started" if action == "start" else row.state)


@router.get("/{key}/attendance")
def attendance(key: UUID, format: Literal["json", "xlsx", "pdf"] = "json",
               session=Depends(get_current_session_and_user), db=Depends(get_db)):
    from app.services.live_reports import export
    row = staff(db, key, session[1])
    people = {} if row.state == "completed" else dict.fromkeys(live.roster(db, row))
    for p in db.query(Participation).filter_by(class_id=row.id):
        people[p.user_id] = utc(p.joined_at)
    records = [dict(name=u.full_name, email=u.email, studentId=u.student_profile.student_id
                    if u.student_profile else str(u.id), joined=people[u.id],
                    status="Present" if people[u.id] else "Absent")
               for u in db.query(User).filter(User.id.in_(people.keys())).order_by(User.full_name)]
    present = sum(bool(r["joined"]) for r in records)
    result = dict(total=len(records), present=present, absent=len(records)-present, records=records)
    return result if format == "json" else export(row, result, format)
