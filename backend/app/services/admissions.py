"""Local admission policy for the single-process development API.

Only IDs and validity dates are persisted. Student identity and enrolment
history always come from the authenticated application's database.
"""
import calendar
import json
from datetime import date, timedelta, timezone
from threading import Lock

from fastapi import HTTPException
from sqlalchemy import select

from app.core.config import BACKEND_DIR
from app.core.security import normalize_dt, utc_now
from app.models.academic import StudentAcademicEnrolment as Academic

POLICY = BACKEND_DIR / "storage" / "admission-policy.json"
LOCK = Lock()
IST = timezone(timedelta(hours=5, minutes=30))


def load_policy():
    try:
        return json.loads(POLICY.read_text(encoding="utf8"))
    except FileNotFoundError:
        return {"default": None, "students": {}}


def save_policy(value, student_id=None):
    with LOCK:
        data = load_policy()
        if student_id is None:
            data["default"] = value
        else:
            data["students"][str(student_id)] = value
        POLICY.parent.mkdir(parents=True, exist_ok=True)
        temp = POLICY.with_suffix(".tmp")
        temp.write_text(json.dumps(data), encoding="utf8")
        temp.replace(POLICY)


def add_duration(start, amount, unit):
    year, month = divmod(start.month - 1 + amount * (12 if unit == "years" else 1), 12)
    year += start.year
    month += 1
    return date(year, month, min(start.day, calendar.monthrange(year, month)[1]))


def validity(user, policy, latest):
    custom = policy["students"].get(str(user.id))
    defaults = policy["default"] or {"defaultDurationValue": 1, "defaultDurationUnit": "years"}
    start = normalize_dt(latest.enrolled_at if latest else user.created_at).astimezone(IST).date()
    amount, unit = defaults["defaultDurationValue"], defaults["defaultDurationUnit"]
    completed = bool(latest and latest.status == "completed" and not custom)
    expiry = None
    if custom:
        start = date.fromisoformat(custom["startDate"])
        amount, unit = custom["durationValue"], custom["durationUnit"]
        expiry = date.fromisoformat(custom["expiryDate"])
    elif completed:
        expiry = (normalize_dt(latest.completed_at).astimezone(IST).date()
                  if latest.completed_at else None)
    elif policy["default"]:
        expiry = add_duration(start, amount, unit)
    today = utc_now().astimezone(IST).date()
    return dict(startDate=start, durationUnit=unit, durationValue=amount, expiryDate=expiry,
                expired=completed or bool(expiry and today > expiry), scheduled=start > today, custom=bool(custom))


def student_validity(db, user):
    latest = db.scalar(select(Academic).where(Academic.student_user_id == user.id)
                       .order_by(Academic.enrolled_at.desc()).limit(1))
    return validity(user, load_policy(), latest)


def check_access(db, user, request, prefix):
    path = request.url.path.removeprefix(prefix)
    if path in ("/auth/me", "/auth/logout", "/auth/logout-all", "/student/admission"):
        return
    if request.method == "GET" and (path in ("/certificates", "/student/academic/exams/transcript") or path.startswith("/certificates/")):
        return
    state = student_validity(db, user)
    if state["expired"] or state["scheduled"]:
        raise HTTPException(403, "Admission is outside its validity period. Your course history is still available.")
