import ipaddress
import logging
from typing import Tuple

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import constant_time_compare, hash_token, normalize_dt, utc_now
from app.db.session import get_db
from app.models.user import User, UserSession
from app.services.admissions import check_access
from app.services.rate_limit_service import get_rate_limiter

security_logger = logging.getLogger("treda.security")


def _is_trusted_proxy(peer_ip: str, trusted_entries: list[str]) -> bool:
    if peer_ip in trusted_entries:
        return True
    try:
        addr = ipaddress.ip_address(peer_ip)
    except ValueError:
        return False
    for entry in trusted_entries:
        try:
            if "/" in entry:
                if addr in ipaddress.ip_network(entry, strict=False):
                    return True
            elif addr == ipaddress.ip_address(entry):
                return True
        except ValueError:
            continue
    return False


def get_client_ip(request: Request, settings: Settings | None = None) -> str:
    """
    Extract client IP safely. Forwarding headers are only honored when
    TRUST_PROXY_HEADERS=True and the direct peer IP is in TRUSTED_PROXY_IPS.
    """
    cfg = settings or get_settings()
    peer_ip = request.client.host if request.client else "unknown"

    if not cfg.TRUST_PROXY_HEADERS or not _is_trusted_proxy(peer_ip, cfg.trusted_proxy_list):
        return peer_ip

    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        candidates = [part.strip() for part in forwarded.split(",") if part.strip()]
        for candidate in reversed(candidates):
            if not _is_trusted_proxy(candidate, cfg.trusted_proxy_list):
                return candidate

    real_ip = request.headers.get("X-Real-IP")
    if real_ip and real_ip.strip():
        return real_ip.strip()

    return peer_ip


def rate_limit_dependency(scope: str, *, is_login: bool = False):
    """Reusable FastAPI dependency enforcing IP-based sliding-window rate limits."""

    def _enforce(
        request: Request,
        settings: Settings = Depends(get_settings),
    ) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        client_ip = get_client_ip(request, settings)
        max_requests = (
            settings.RATE_LIMIT_LOGIN_MAX_REQUESTS
            if is_login
            else settings.RATE_LIMIT_SENSITIVE_MAX_REQUESTS
        )
        window_seconds = (
            settings.RATE_LIMIT_LOGIN_WINDOW_SECONDS
            if is_login
            else settings.RATE_LIMIT_SENSITIVE_WINDOW_SECONDS
        )
        limiter = get_rate_limiter(settings)
        result = limiter.check_and_record(
            key=f"{scope}:{client_ip}",
            max_requests=max_requests,
            window_seconds=window_seconds,
        )
        if not result.allowed:
            security_logger.warning(
                "Rate limit exceeded scope=%s ip=%s retry_after=%s",
                scope,
                client_ip,
                result.retry_after_seconds,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait before trying again.",
                headers={"Retry-After": str(result.retry_after_seconds)},
            )

    return _enforce


def get_current_session_and_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Tuple[UserSession, User]:
    raw_token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token_hash = hash_token(raw_token)
    session_obj = (
        db.query(UserSession)
        .filter(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
        .first()
    )
    if not session_obj:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session.",
        )

    if normalize_dt(session_obj.expires_at) <= utc_now():
        session_obj.revoked_at = utc_now()
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please sign in again.",
        )

    user = db.query(User).filter(User.id == session_obj.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found.")

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been suspended. Please contact TREDA administration.",
        )

    if not user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification is required before accessing this resource.",
        )

    if user.role == "student":
        check_access(db, user, request, settings.API_V1_PREFIX)

    return session_obj, user


def verify_csrf(
    request: Request,
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    settings: Settings = Depends(get_settings),
) -> Tuple[UserSession, User]:
    """Double-submit / session-bound CSRF validation for state-changing requests."""
    session_obj, user = session_and_user
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return session_obj, user

    cookie_csrf = request.cookies.get(settings.CSRF_COOKIE_NAME)
    if not x_csrf_token or not cookie_csrf:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Missing CSRF token.")

    if not constant_time_compare(x_csrf_token, cookie_csrf):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF token mismatch.")

    if not constant_time_compare(hash_token(x_csrf_token), session_obj.csrf_token_hash):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid CSRF token.")

    return session_obj, user


def access_role(user: User) -> str:
    # Faculty share staff sign-in but never inherit administrator route permissions.
    if user.role == "admin" and user.admin_profile and user.admin_profile.is_faculty:
        return "faculty"
    return user.role


def require_role(*allowed_roles: str):
    def _checker(
        session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    ) -> Tuple[UserSession, User]:
        session_obj, user = session_and_user
        if access_role(user) not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return session_obj, user

    return _checker


def require_role_csrf(*allowed_roles: str):
    def _checker(
        session_and_user: Tuple[UserSession, User] = Depends(verify_csrf),
    ) -> Tuple[UserSession, User]:
        session_obj, user = session_and_user
        if access_role(user) not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return session_obj, user

    return _checker


def require_admin_csrf(
    session_and_user: Tuple[UserSession, User] = Depends(verify_csrf),
) -> Tuple[UserSession, User]:
    session_obj, user = session_and_user
    if access_role(user) != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return session_obj, user


def require_super_admin_csrf(
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
) -> Tuple[UserSession, User]:
    session_obj, user = session_and_user
    if not user.admin_profile or not user.admin_profile.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Administrator privileges required.",
        )
    return session_obj, user
