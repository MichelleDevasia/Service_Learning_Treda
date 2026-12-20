from base64 import b64encode
import json
import logging
import smtplib
import ssl
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Optional

import httpx

from app.core.config import Settings
from app.services.student_welcome import InlineImage, student_welcome

logger = logging.getLogger("treda.email")


@dataclass
class EmailDispatchResult:
    delivered: bool
    provider: str
    detail: str
    saved_locally: bool = False


class EmailProvider(ABC):
    @abstractmethod
    async def send_email(
        self, *, to_email: str, subject: str, html_body: str, text_body: str,
        images: tuple[InlineImage, ...] = (),
    ) -> EmailDispatchResult:
        raise NotImplementedError


class ConsoleFileEmailProvider(EmailProvider):
    """
    Development-only email sink. Writes messages to backend/dev_emails/ and logs them.
    Explicitly reports that no external email was sent.
    """

    def __init__(self, output_dir: Path, from_email: str):
        self.output_dir = output_dir
        self.from_email = from_email
        self.output_dir.mkdir(parents=True, exist_ok=True)

    async def send_email(
        self, *, to_email: str, subject: str, html_body: str, text_body: str,
        images: tuple[InlineImage, ...] = (),
    ) -> EmailDispatchResult:
        ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        safe_email = to_email.replace("@", "_at_").replace(".", "_")
        file_path = self.output_dir / f"{ts}_{safe_email}.json"
        for image in images:
            data = b64encode(image.data).decode("ascii")
            html_body = html_body.replace(f'src="cid:{image.cid}"', f'src="data:image/{image.subtype};base64,{data}"')
        payload = {
            "from": self.from_email,
            "to": to_email,
            "subject": subject,
            "text_body": text_body,
            "html_body": html_body,
            "note": "Saved locally in development mode. No external email was transmitted.",
        }
        file_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        logger.info("[DEV EMAIL SAVED] to=%s subject=%r path=%s", to_email, subject, file_path)
        return EmailDispatchResult(
            delivered=False,
            provider="console_file",
            saved_locally=True,
            detail="Development mode saved the message in backend/dev_emails only. Configure SMTP or Resend to send email.",
        )


class ResendEmailProvider(EmailProvider):
    """Resend transactional email API integration."""

    API_URL = "https://api.resend.com/emails"

    def __init__(self, api_key: str, from_email: str):
        self.api_key = api_key
        self.from_email = from_email

    async def send_email(
        self, *, to_email: str, subject: str, html_body: str, text_body: str,
        images: tuple[InlineImage, ...] = (),
    ) -> EmailDispatchResult:
        if not self.api_key:
            return EmailDispatchResult(
                delivered=False,
                provider="resend",
                detail="RESEND_API_KEY is not configured; email could not be sent.",
            )

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                self.API_URL,
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "from": self.from_email,
                    "to": [to_email],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                    **({"attachments": [
                        {"filename": image.filename, "content_id": image.cid,
                         "content": b64encode(image.data).decode("ascii"), "content_type": f"image/{image.subtype}"}
                        for image in images
                    ]} if images else {}),
                },
            )
        if resp.status_code in (200, 201):
            return EmailDispatchResult(delivered=True, provider="resend", detail="Sent via Resend")
        return EmailDispatchResult(
            delivered=False,
            provider="resend",
            detail=f"Resend returned HTTP {resp.status_code}",
        )


class SMTPEmailProvider(EmailProvider):
    """Standard SMTP with STARTTLS."""

    def __init__(self, host: str, port: int, user: str, password: str, from_email: str):
        self.host = host
        self.port = port
        self.user = user
        self.password = password
        self.from_email = from_email

    async def send_email(
        self, *, to_email: str, subject: str, html_body: str, text_body: str,
        images: tuple[InlineImage, ...] = (),
    ) -> EmailDispatchResult:
        if not self.host:
            return EmailDispatchResult(
                delivered=False,
                provider="smtp",
                detail="SMTP_HOST is not configured; email could not be sent.",
            )
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self.from_email
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
        html_part = msg.get_payload()[-1]
        for image in images:
            html_part.add_related(image.data, maintype="image", subtype=image.subtype,
                                  cid=f"<{image.cid}>", disposition="inline", filename=image.filename)

        if bool(self.user) != bool(self.password):
            return EmailDispatchResult(False, "smtp", "Check SMTP_USER and SMTP_PASSWORD.")
        context = ssl.create_default_context()
        connection = (smtplib.SMTP_SSL(self.host, self.port, timeout=10, context=context)
                      if self.port == 465 else smtplib.SMTP(self.host, self.port, timeout=10))
        with connection as server:
            if self.port != 465:
                server.starttls(context=context)
            if self.user and self.password:
                server.login(self.user, self.password)
            server.send_message(msg)
        return EmailDispatchResult(delivered=True, provider="smtp", detail="Sent via SMTP")


def get_email_provider(settings: Settings) -> EmailProvider:
    provider = settings.EMAIL_PROVIDER.lower().strip()
    if provider == "resend":
        return ResendEmailProvider(settings.RESEND_API_KEY, settings.EMAIL_FROM)
    if provider == "smtp":
        return SMTPEmailProvider(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            settings.SMTP_USER,
            settings.SMTP_PASSWORD,
            settings.EMAIL_FROM,
        )
    if provider == "console_file":
        if settings.is_production:
            raise RuntimeError("console_file email provider cannot be used in production.")
        dev_dir = Path(__file__).resolve().parents[2] / "dev_emails"
        return ConsoleFileEmailProvider(dev_dir, settings.EMAIL_FROM)
    raise ValueError(f"Unsupported EMAIL_PROVIDER: {settings.EMAIL_PROVIDER}")


class EmailService:
    """High-level transactional email dispatcher for auth & provisioning workflows."""

    def __init__(self, settings: Settings, provider: Optional[EmailProvider] = None):
        self.settings = settings
        self.provider = provider or get_email_provider(settings)

    async def send_verification_email(self, *, to_email: str, full_name: str, token: str) -> EmailDispatchResult:
        verify_url = f"{self.settings.PORTAL_URL.rstrip('/')}/verify-email?token={token}"
        subject = "Verify your TREDA Educational Portal email"
        text = (
            f"Hello {full_name},\n\n"
            f"Please verify your email address by visiting:\n{verify_url}\n\n"
            f"This link expires in {self.settings.EMAIL_VERIFICATION_EXPIRE_HOURS} hours."
        )
        html = (
            f"<p>Hello {full_name},</p>"
            f"<p>Please verify your TREDA Educational Portal email address:</p>"
            f"<p><a href='{verify_url}'>Verify Email Address</a></p>"
            f"<p>This link expires in {self.settings.EMAIL_VERIFICATION_EXPIRE_HOURS} hours.</p>"
        )
        return await self.provider.send_email(to_email=to_email, subject=subject, html_body=html, text_body=text)

    async def send_account_activation_email(
        self, *, to_email: str, full_name: str, role: str, token: str,
        student_id: str | None = None, course_name: str | None = None,
    ) -> EmailDispatchResult:
        base_url = self.settings.ADMIN_URL if role == "admin" else self.settings.PORTAL_URL
        activate_url = f"{base_url.rstrip('/')}/activate-account?token={token}"
        images = ()
        if role == "student":
            subject = "Welcome to Service Learning! Verify your email"
            text, html, images = student_welcome(
                student_name=full_name, student_id=student_id, course_name=course_name,
                email=to_email, verification_link=activate_url, portal_link=base_url.rstrip("/") + "/login",
            )
        else:
            subject = "Activate your TREDA account"
            text = (
                f"Hello {full_name},\n\n"
                f"An administrator has provisioned your TREDA {role} account.\n"
                f"Complete email verification and set your password here:\n{activate_url}\n"
            )
            html = (
                f"<p>Hello {full_name},</p>"
                f"<p>An administrator has provisioned your TREDA <strong>{role}</strong> account.</p>"
                f"<p><a href='{activate_url}'>Verify Email &amp; Activate Account</a></p>"
            )
        try:
            return await self.provider.send_email(to_email=to_email, subject=subject, html_body=html,
                                                  text_body=text, images=images)
        except smtplib.SMTPAuthenticationError:
            return EmailDispatchResult(False, "smtp", "The mail server rejected the sender credentials.")
        except smtplib.SMTPRecipientsRefused:
            return EmailDispatchResult(False, "smtp", "The mail server rejected the recipient address.")
        except (OSError, httpx.RequestError) as exc:
            logger.warning("Activation email failed via %s (%s)", self.settings.EMAIL_PROVIDER, type(exc).__name__)
            return EmailDispatchResult(False, self.settings.EMAIL_PROVIDER, "Check the email service connection and configuration.")

    async def send_password_reset_email(
        self, *, to_email: str, full_name: str, role: str, token: str
    ) -> EmailDispatchResult:
        base_url = self.settings.ADMIN_URL if role == "admin" else self.settings.PORTAL_URL
        reset_url = f"{base_url.rstrip('/')}/reset-password?token={token}"
        subject = "TREDA Portal Password Reset Request"
        text = (
            f"Hello {full_name},\n\n"
            f"We received a request to reset your password. Use the link below:\n{reset_url}\n\n"
            f"This link expires in {self.settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes."
        )
        html = (
            f"<p>Hello {full_name},</p>"
            f"<p>Click below to reset your password (expires in {self.settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes):</p>"
            f"<p><a href='{reset_url}'>Reset Password</a></p>"
        )
        return await self.provider.send_email(to_email=to_email, subject=subject, html_body=html, text_body=text)
