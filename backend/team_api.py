"""Run from backend with the project virtual environment. Never print connection strings."""
import argparse
import os
import secrets
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

ROOT = Path(__file__).resolve().parent


def connection(values):
    raw = values.get("DATABASE_URL") or values.get("SUPABASE_DATABASE_URL")
    if not raw:
        raise SystemExit("Missing individual Supabase development URL in backend/.env. Ask the maintainer.")
    try:
        url = make_url(raw)
        user = (url.username or "").split(".")[0].lower()
        if url.get_backend_name() != "postgresql" or not url.host or not url.host.endswith(
            (".pooler.supabase.com", ".supabase.co")
        ) or url.port not in (None, 5432):
            raise ValueError
        if not user or user in {"postgres", "service_role", "supabase_admin"} or user.startswith("pg_"):
            raise SystemExit("Use your assigned development role, never the project administrator.")
        if set(url.query) - {"sslmode", "connect_timeout"}:
            raise ValueError
        password = values.get("SUPABASE_DB_PASSWORD") or url.password
        if not password or password.startswith("["):
            raise ValueError
        return url.set(drivername="postgresql+psycopg", password=password).update_query_dict(
            {"sslmode": "require", "connect_timeout": "10"}
        )
    except Exception:
        raise SystemExit("Check your private PostgreSQL session pooler URL, port 5432 and password.") from None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    values = dotenv_values(ROOT / ".env", interpolate=False, encoding="utf-8-sig")
    url = connection(values)
    try:
        with create_engine(url, poolclass=NullPool).connect() as db:
            db.exec_driver_sql("SET TRANSACTION READ ONLY")
            if db.exec_driver_sql(
                "SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls "
                "FROM pg_roles WHERE rolname=current_user"
            ).scalar_one():
                raise SystemExit("Privileged role refused. Request a restricted developer login.")
            db.exec_driver_sql("SELECT 1 FROM public.users LIMIT 1")
    except Exception:
        raise SystemExit("Shared database check failed. Check network, credentials and assigned permissions.") from None
    print("Shared development database read check passed.", flush=True)
    if args.check:
        return
    os.environ.update(
        DATABASE_URL=url.render_as_string(hide_password=False),
        ENVIRONMENT="development", SECRET_KEY=secrets.token_urlsafe(48),
        STORAGE_PROVIDER="disabled", SUPABASE_STORAGE_SECRET_KEY="",
        EMAIL_PROVIDER="console_file", SMTP_PASSWORD="", GOOGLE_CLIENT_ID="",
        GOOGLE_CLIENT_SECRET="", CAPTCHA_PROVIDER="development",
        COOKIE_SECURE="false", COOKIE_DOMAIN="", COOKIE_SAMESITE="lax",
        CORS_ORIGINS="http://localhost:5173,http://localhost:5174",
    )
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, lifespan="off")


if __name__ == "__main__":
    main()
