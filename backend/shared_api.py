"""Local shared TREDA development. Never log configuration or request bodies."""
import argparse
import os
from pathlib import Path
import re
import secrets

from dotenv import dotenv_values
import httpx
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool


def shared_settings(values):
    required = ("SUPABASE_DATABASE_URL", "SUPABASE_DB_PASSWORD", "SUPABASE_STORAGE_SECRET_KEY")
    missing = [key for key in required if not (values.get(key) or "").strip()]
    if missing:
        raise SystemExit("Set these privately in backend/.env: " + ", ".join(missing))
    try:
        url = make_url(values["SUPABASE_DATABASE_URL"])
        if url.get_backend_name() != "postgresql" or url.port not in (5432, None) or not url.username:
            raise ValueError
        host = url.host or ""
        direct = re.fullmatch(r"db\.([a-z0-9]{20})\.supabase\.co", host)
        if direct:
            project = direct[1]
        elif re.fullmatch(r"[a-z0-9-]+\.pooler\.supabase\.com", host):
            project = url.username.rpartition(".")[2]
        else:
            raise ValueError
        if not re.fullmatch(r"[a-z0-9]{20}", project) or not url.database:
            raise ValueError
        if set(url.query) - {"sslmode", "connect_timeout"}:
            raise ValueError
        tls = url.query.get("sslmode")
        url = url.set(drivername="postgresql+psycopg", password=values["SUPABASE_DB_PASSWORD"])
        url = url.update_query_dict({
            "sslmode": tls if tls in ("verify-ca", "verify-full") else "require",
            "connect_timeout": "10",
        })
    except Exception:
        raise SystemExit("Check the Supabase direct or session pooler URI and port 5432.") from None
    return {
        "DATABASE_URL": url.render_as_string(hide_password=False),
        "SUPABASE_STORAGE_PROJECT": project,
        "SUPABASE_STORAGE_SECRET_KEY": values["SUPABASE_STORAGE_SECRET_KEY"].strip(),
    }


def check(config):
    try:
        with create_engine(config["DATABASE_URL"], poolclass=NullPool).connect() as db:
            db.exec_driver_sql("SET TRANSACTION READ ONLY")
            db.exec_driver_sql("SELECT 1 FROM public.users LIMIT 1")
            revision = db.exec_driver_sql("SELECT version_num FROM public.alembic_version").scalar_one()
    except Exception:
        raise SystemExit("Database check failed. Check network, permissions and Supabase credentials.") from None
    print("Database read check passed. Alembic revision:", revision)
    project = config["SUPABASE_STORAGE_PROJECT"]
    try:
        result = httpx.get(
            f"https://{project}.supabase.co/storage/v1/bucket/treda-private",
            headers={"apikey": config["SUPABASE_STORAGE_SECRET_KEY"]},
            timeout=20, trust_env=False, follow_redirects=False,
        )
        info = result.raise_for_status().json()
        if info.get("id") != "treda-private" or info.get("public") is not False:
            raise ValueError
    except Exception:
        raise SystemExit("Storage check failed. Verify project, server key and private bucket.") from None
    print("Private bucket metadata check passed.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    values = dotenv_values(Path(__file__).with_name(".env"), interpolate=False, encoding="utf-8-sig")
    config = shared_settings(values)
    check(config)
    if args.check:
        return
    os.environ.update(
        **config, ENVIRONMENT="development", STORAGE_PROVIDER="supabase", VIDEO_PROVIDER="local",
        SECRET_KEY=values.get("SECRET_KEY") or secrets.token_urlsafe(48),
        EMAIL_PROVIDER="console_file", SMTP_PASSWORD="", RESEND_API_KEY="",
        GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET="", CAPTCHA_PROVIDER="development",
        COOKIE_SECURE="false", COOKIE_DOMAIN="", COOKIE_SAMESITE="lax",
        CORS_ORIGINS="http://localhost:5173,http://localhost:5174",
    )
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, lifespan="off", access_log=False)


if __name__ == "__main__":
    main()
