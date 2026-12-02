from abc import ABC, abstractmethod
from typing import Optional

import httpx

from app.core.config import Settings


class CaptchaVerificationError(Exception):
    pass


class CaptchaProvider(ABC):
    @abstractmethod
    async def verify(self, token: str, remote_ip: Optional[str] = None) -> bool:
        raise NotImplementedError


class DevelopmentCaptchaProvider(CaptchaProvider):
    """Explicitly development-only CAPTCHA verifier; never permitted in production."""

    def __init__(self, settings: Settings):
        self.settings = settings

    async def verify(self, token: str, remote_ip: Optional[str] = None) -> bool:
        if self.settings.is_production:
            raise CaptchaVerificationError(
                "Development CAPTCHA provider cannot be used in production."
            )
        cleaned = (token or "").strip()
        if not cleaned or len(cleaned) < 8:
            return False
        return cleaned.startswith(("treda_verified_token_", "treda_admin_verified_", "dev_captcha_"))


class TurnstileCaptchaProvider(CaptchaProvider):
    """Cloudflare Turnstile server-side verification."""

    VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

    def __init__(self, secret_key: str):
        self.secret_key = secret_key

    async def verify(self, token: str, remote_ip: Optional[str] = None) -> bool:
        if not self.secret_key:
            raise CaptchaVerificationError("Turnstile secret key is not configured.")
        if not token or not token.strip():
            return False

        payload = {"secret": self.secret_key, "response": token.strip()}
        if remote_ip:
            payload["remoteip"] = remote_ip

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(self.VERIFY_URL, data=payload)
        except httpx.HTTPError as exc:
            raise CaptchaVerificationError("Unable to reach Cloudflare Turnstile verification service.") from exc

        if resp.status_code != 200:
            return False
        data = resp.json()
        return bool(data.get("success", False))


def get_captcha_provider(settings: Settings) -> CaptchaProvider:
    provider = settings.CAPTCHA_PROVIDER.lower().strip()
    if settings.is_production and provider != "turnstile":
        raise CaptchaVerificationError(
            "Production environment requires CAPTCHA_PROVIDER=turnstile."
        )
    if provider == "turnstile":
        return TurnstileCaptchaProvider(settings.TURNSTILE_SECRET_KEY)
    if provider == "development":
        return DevelopmentCaptchaProvider(settings)
    raise CaptchaVerificationError(f"Unsupported CAPTCHA_PROVIDER: {settings.CAPTCHA_PROVIDER}")
