from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
BACKEND_ENV_FILE = BACKEND_DIR / ".env"


class Settings(BaseSettings):
    """Centralized backend configuration loaded from backend/.env and OS environment."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENVIRONMENT: str = "development"
    APP_NAME: str = "TREDA LMS Auth & User Management API"
    API_V1_PREFIX: str = "/api/v1"

    # Database
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/treda_lms"

    # Frontend URLs & CORS
    CERTIFICATE_API_ORIGIN: str = ""
    LIVE_API_URL: str = "http://localhost:8000"
    PORTAL_URL: str = "http://localhost:5173"
    ADMIN_URL: str = "http://localhost:5174"
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174"

    # Session & Cookie Security
    SECRET_KEY: str = "dev-only-insecure-secret-change-before-production-32chars"
    SESSION_COOKIE_NAME: str = "treda_session"
    CSRF_COOKIE_NAME: str = "treda_csrf_token"
    COOKIE_DOMAIN: str = ""
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    SESSION_LIFETIME_HOURS: int = 12
    REMEMBER_ME_LIFETIME_DAYS: int = 30
    ADMIN_SESSION_LIFETIME_HOURS: int = 4

    # Account lockout & token expiry
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15
    EMAIL_VERIFICATION_EXPIRE_HOURS: int = 24
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    RESEND_VERIFICATION_COOLDOWN_SECONDS: int = 60

    # IP-Based Rate Limiting ("memory" for local dev | "redis" for multi-worker prod)
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_PROVIDER: str = "memory"
    RATE_LIMIT_REDIS_URL: str = ""
    RATE_LIMIT_LOGIN_MAX_REQUESTS: int = 20
    RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = 300
    RATE_LIMIT_SENSITIVE_MAX_REQUESTS: int = 10
    RATE_LIMIT_SENSITIVE_WINDOW_SECONDS: int = 300

    # Reverse Proxy Header Trust (set TRUST_PROXY_HEADERS=true behind Nginx)
    TRUST_PROXY_HEADERS: bool = False
    TRUSTED_PROXY_IPS: str = "127.0.0.1,::1"

    # CAPTCHA ("development" | "turnstile")
    CAPTCHA_PROVIDER: str = "development"
    TURNSTILE_SECRET_KEY: str = ""

    # Email ("console_file" | "smtp" | "resend")
    EMAIL_PROVIDER: str = "console_file"
    EMAIL_FROM: str = "no-reply@tredabangalore.org"
    RESEND_API_KEY: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""

    # Google OAuth 2.0 (Community User role ONLY)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:5173/auth/callback/google"

    # File Storage ("local" for dev; replaceable provider interface)
    STORAGE_PROVIDER: str = "local"
    SUPABASE_STORAGE_PROJECT: str = ""
    SUPABASE_STORAGE_SECRET_KEY: str = ""
    LOCAL_STORAGE_DIR: str = "storage/academic_materials"
    MAX_UPLOAD_SIZE_MB: int = 25

    # Video Provider ("local" for dev; "bunny" disabled until credentials configured)
    VIDEO_PROVIDER: str = "local"
    MAX_VIDEO_UPLOAD_SIZE_MB: int = 200
    BUNNY_STREAM_ENABLED: bool = False
    BUNNY_STREAM_LIBRARY_ID: str = ""
    BUNNY_STREAM_API_KEY: str = ""
    BUNNY_STREAM_CDN_HOSTNAME: str = ""
    BUNNY_STREAM_TOKEN_KEY: str = ""

    @property
    def resolved_local_storage_dir(self) -> Path:
        p = Path(self.LOCAL_STORAGE_DIR)
        if not p.is_absolute():
            p = (BACKEND_DIR / p).resolve()
        return p

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def trusted_proxy_list(self) -> List[str]:
        return [ip.strip() for ip in self.TRUSTED_PROXY_IPS.split(",") if ip.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def effective_cookie_domain(self) -> str | None:
        return self.COOKIE_DOMAIN.strip() or None


@lru_cache
def get_settings() -> Settings:
    return Settings()
