import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Response

from app.core.config import Settings

_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_dt(dt: datetime) -> datetime:
    """Ensure datetimes read from DB (e.g. SQLite in tests) are timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(plain_password: str, password_hash: Optional[str]) -> bool:
    if not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def validate_password_strength(password: str) -> Optional[str]:
    if len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    has_letter = any(c.isalpha() for c in password)
    has_digit = any(c.isdigit() for c in password)
    if not (has_letter and has_digit):
        return "Password must include at least one letter and one number."
    return None


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def constant_time_compare(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


def compute_session_expiry(role: str, remember_me: bool, settings: Settings) -> datetime:
    now = utc_now()
    if role == "admin":
        # Admin sessions have stricter, shorter lifetime regardless of remember_me
        return now + timedelta(hours=settings.ADMIN_SESSION_LIFETIME_HOURS)
    if remember_me:
        return now + timedelta(days=settings.REMEMBER_ME_LIFETIME_DAYS)
    return now + timedelta(hours=settings.SESSION_LIFETIME_HOURS)


def set_session_cookies(
    response: Response,
    *,
    session_token: str,
    csrf_token: str,
    role: str,
    remember_me: bool,
    settings: Settings,
) -> None:
    """Attach HttpOnly session cookie and readable CSRF cookie."""
    secure = settings.COOKIE_SECURE or settings.is_production
    samesite = settings.COOKIE_SAMESITE.lower()
    domain = settings.effective_cookie_domain

    max_age: Optional[int] = None
    if role == "admin":
        max_age = settings.ADMIN_SESSION_LIFETIME_HOURS * 3600
    elif remember_me:
        max_age = settings.REMEMBER_ME_LIFETIME_DAYS * 86400
    # When remember_me is False for student/user, omit max_age so it acts as a browser-session cookie
    # while still enforcing server-side expiration in PostgreSQL.

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=secure,
        samesite=samesite,
        domain=domain,
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=secure,
        samesite=samesite,
        domain=domain,
        path="/",
        max_age=max_age,
    )


def clear_session_cookies(response: Response, settings: Settings) -> None:
    domain = settings.effective_cookie_domain
    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, domain=domain, path="/")
    response.delete_cookie(key=settings.CSRF_COOKIE_NAME, domain=domain, path="/")
