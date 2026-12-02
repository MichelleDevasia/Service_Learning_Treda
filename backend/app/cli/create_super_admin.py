"""
One-time CLI command to initialize the first Super Administrator safely.
Usage:
    python -m app.cli.create_super_admin
"""
import argparse
import asyncio
import getpass
import sys
from datetime import timedelta

from app.core.config import get_settings
from app.core.security import hash_password, validate_password_strength
from app.db.session import SessionLocal
from app.models.user import AdminProfile, User
from app.services.auth_service import issue_auth_token, log_audit
from app.services.email_service import EmailService


async def _run_setup(
    *,
    full_name: str,
    email: str,
    username: str,
    password: str,
    auto_verify: bool,
) -> int:
    settings = get_settings()
    pw_err = validate_password_strength(password)
    if pw_err:
        print(f"Error: {pw_err}", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        existing_super = (
            db.query(AdminProfile).filter(AdminProfile.is_super_admin.is_(True)).first()
        )
        if existing_super:
            print("Initial Super Administrator already exists. No changes made (safe to rerun).")
            return 0

        norm_email = email.strip().lower()
        norm_username = username.strip().lower()

        if db.query(User).filter((User.email == norm_email) | (User.username == norm_username)).first():
            print("Error: A user with that email or username already exists.", file=sys.stderr)
            return 1

        super_admin = User(
            full_name=full_name.strip(),
            email=norm_email,
            username=norm_username,
            password_hash=hash_password(password),
            role="admin",
            status="active",
            is_email_verified=auto_verify,
        )
        db.add(super_admin)
        db.flush()

        db.add(
            AdminProfile(
                user_id=super_admin.id,
                is_super_admin=True,
                title="Super Administrator",
                department="TREDA Central Directorate",
            )
        )

        raw_token = None
        if not auto_verify:
            raw_token = issue_auth_token(
                db,
                user=super_admin,
                token_type="email_verification",
                expires_delta=timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
            )

        log_audit(
            db,
            action="SUPER_ADMIN_INITIALIZED",
            category="Security",
            details=f"Initial Super Admin {norm_username} initialized via CLI.",
            target_user_id=super_admin.id,
        )
        db.commit()

        if raw_token:
            email_service = EmailService(settings)
            result = await email_service.send_verification_email(
                to_email=super_admin.email,
                full_name=super_admin.full_name,
                token=raw_token,
            )
            print(f"Super Administrator created. Verification email status: {result.detail}")
        else:
            print("Super Administrator created and verified.")
        return 0
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Initialize the first TREDA Super Administrator.")
    parser.add_argument("--name", help="Full name of the Super Administrator")
    parser.add_argument("--email", help="Official email address")
    parser.add_argument("--username", help="Username")
    parser.add_argument("--password", help="Password (if omitted, prompts securely)")
    parser.add_argument(
        "--skip-email-verify",
        action="store_true",
        help="Mark email as verified immediately (for local CLI bootstrap only)",
    )
    args = parser.parse_args()

    full_name = args.name or input("Super Admin Full Name: ").strip()
    email = args.email or input("Super Admin Official Email: ").strip()
    username = args.username or input("Super Admin Username: ").strip()
    password = args.password or getpass.getpass("Super Admin Password (min 8 chars, letters + numbers): ")

    exit_code = asyncio.run(
        _run_setup(
            full_name=full_name,
            email=email,
            username=username,
            password=password,
            auto_verify=args.skip_email_verify,
        )
    )
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
