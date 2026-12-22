"""Production-only container entry point. Local uvicorn usage is unchanged."""
import os
from urllib.parse import urlsplit

import uvicorn
from sqlalchemy.engine import make_url

from app.core.config import get_settings


def validate():
    settings = get_settings()
    required = (
        "SECRET_KEY", "DATABASE_URL", "SUPABASE_STORAGE_PROJECT",
        "SUPABASE_STORAGE_SECRET_KEY", "TURNSTILE_SECRET_KEY", "SMTP_HOST",
        "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM", "PORTAL_URL", "ADMIN_URL",
        "CORS_ORIGINS", "LIVE_API_URL", "CERTIFICATE_API_ORIGIN",
    )
    missing = [key for key in required if not os.environ.get(key, "").strip()]
    if missing:
        raise SystemExit("Missing production variables: " + ", ".join(missing))
    if not settings.is_production or not settings.COOKIE_SECURE:
        raise SystemExit("Production mode and secure cookies are required.")
    if len(settings.SECRET_KEY) < 32 or settings.SECRET_KEY.startswith("dev-only"):
        raise SystemExit("Set a unique production SECRET_KEY.")
    if settings.CAPTCHA_PROVIDER != "turnstile" or settings.EMAIL_PROVIDER != "smtp":
        raise SystemExit("Configure Turnstile and SMTP.")
    if settings.STORAGE_PROVIDER != "supabase":
        raise SystemExit("Shared Supabase storage is required.")
    db = make_url(settings.DATABASE_URL)
    if db.query.get("sslmode") not in ("require", "verify-ca", "verify-full"):
        raise SystemExit("Require TLS in DATABASE_URL.")
    if "*" in settings.cors_origin_list:
        raise SystemExit("Use explicit frontend origins.")
    for origin in (settings.LIVE_API_URL, settings.CERTIFICATE_API_ORIGIN):
        if urlsplit(origin).scheme != "https" or not urlsplit(origin).hostname:
            raise SystemExit("Set HTTPS API origins.")


if __name__ == "__main__":
    validate()
    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), workers=1)
