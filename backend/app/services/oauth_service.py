from typing import Any
from urllib.parse import urlencode

import httpx

from app.core.config import Settings


class OAuthConfigurationError(Exception):
    pass


class OAuthExchangeError(Exception):
    pass


class GoogleOAuthService:
    AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
    TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
    USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"

    def __init__(self, settings: Settings):
        self.settings = settings

    def ensure_configured(self) -> None:
        if not self.settings.GOOGLE_CLIENT_ID or not self.settings.GOOGLE_CLIENT_SECRET:
            raise OAuthConfigurationError(
                "Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET)."
            )

    def build_authorization_url(self, state: str) -> str:
        self.ensure_configured()
        params = {
            "client_id": self.settings.GOOGLE_CLIENT_ID,
            "redirect_uri": self.settings.GOOGLE_REDIRECT_URI,
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
        return f"{self.AUTH_ENDPOINT}?{urlencode(params)}"

    async def exchange_code_for_userinfo(self, code: str) -> dict[str, Any]:
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=10.0) as client:
            token_resp = await client.post(
                self.TOKEN_ENDPOINT,
                data={
                    "code": code,
                    "client_id": self.settings.GOOGLE_CLIENT_ID,
                    "client_secret": self.settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": self.settings.GOOGLE_REDIRECT_URI,
                    "grant_type": "authorization_code",
                },
            )
            if token_resp.status_code != 200:
                raise OAuthExchangeError("Failed to exchange Google authorization code.")
            token_data = token_resp.json()
            access_token = token_data.get("access_token")
            if not access_token:
                raise OAuthExchangeError("Google token response did not include an access token.")

            userinfo_resp = await client.get(
                self.USERINFO_ENDPOINT,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if userinfo_resp.status_code != 200:
                raise OAuthExchangeError("Failed to verify Google user profile.")
            return userinfo_resp.json()
