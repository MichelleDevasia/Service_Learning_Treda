import asyncio
import io
import os
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy.orm import Session

from app.cli.create_super_admin import _run_setup
from app.core.config import BACKEND_DIR, BACKEND_ENV_FILE, Settings, get_settings
from app.core.security import hash_password, hash_token, utc_now
from app.models.user import AdminProfile, AuthToken, StudentProfile, User, UserSession
from app.services.email_service import EmailDispatchResult
from app.services.rate_limit_service import _memory_limiter


DEV_CAPTCHA = "treda_verified_token_test123"


def _create_verified_user(
    db: Session,
    *,
    email: str,
    username: str,
    password: str,
    role: str = "user",
    full_name: str = "Test Person",
    status: str = "active",
    verified: bool = True,
    student_id: str | None = None,
    is_super_admin: bool = False,
) -> User:
    user = User(
        full_name=full_name,
        email=email.lower(),
        username=username.lower(),
        password_hash=hash_password(password),
        role=role,
        status=status,
        is_email_verified=verified,
    )
    db.add(user)
    db.flush()
    if role == "student":
        db.add(StudentProfile(user_id=user.id, student_id=(student_id or "MSW-2026-999").upper()))
    elif role == "admin":
        db.add(AdminProfile(user_id=user.id, is_super_admin=is_super_admin, title="Admin"))
    db.commit()
    db.refresh(user)
    return user


# 1. Registration & Email Verification
def test_registration_success_and_duplicate_and_invalid(client: TestClient, db_session: Session):
    # Invalid: mismatched password
    bad = client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Anita Sharma",
            "email": "anita@example.org",
            "mobile": "+91 9845012345",
            "username": "anita_s",
            "password": "Password123",
            "confirmPassword": "WrongPassword123",
            "captchaToken": DEV_CAPTCHA,
            "termsAccepted": True,
        },
    )
    assert bad.status_code == 400

    # Invalid: missing CAPTCHA
    bad_captcha = client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Anita Sharma",
            "email": "anita@example.org",
            "mobile": "+91 9845012345",
            "username": "anita_s",
            "password": "Password123",
            "confirmPassword": "Password123",
            "captchaToken": "bad",
            "termsAccepted": True,
        },
    )
    assert bad_captcha.status_code == 400

    # Valid registration
    ok = client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Anita Sharma",
            "email": "anita@example.org",
            "mobile": "+91 9845012345",
            "username": "anita_s",
            "password": "Password123",
            "confirmPassword": "Password123",
            "captchaToken": DEV_CAPTCHA,
            "termsAccepted": True,
        },
    )
    assert ok.status_code == 201
    data = ok.json()
    assert data["user"]["role"] == "user"
    assert data["user"]["isEmailVerified"] is False

    # Unverified login blocked
    unverified_login = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": "anita@example.org",
            "password": "Password123",
            "captchaToken": DEV_CAPTCHA,
        },
    )
    assert unverified_login.status_code == 403

    # Duplicate email or username rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Anita Two",
            "email": "anita@example.org",
            "mobile": "+91 9845012345",
            "username": "anita_two",
            "password": "Password123",
            "confirmPassword": "Password123",
            "captchaToken": DEV_CAPTCHA,
            "termsAccepted": True,
        },
    )
    assert dup.status_code == 409


def test_email_verification_and_expired_token(client: TestClient, db_session: Session):
    user = _create_verified_user(
        db_session,
        email="verify@example.org",
        username="verify_u",
        password="Password123",
        verified=False,
    )
    # Insert expired token
    expired_raw = "expired_token_1234567890"
    db_session.add(
        AuthToken(
            user_id=user.id,
            token_type="email_verification",
            token_hash=hash_token(expired_raw),
            expires_at=utc_now() - timedelta(minutes=5),
        )
    )
    # Insert valid token
    valid_raw = "valid_token_1234567890"
    db_session.add(
        AuthToken(
            user_id=user.id,
            token_type="email_verification",
            token_hash=hash_token(valid_raw),
            expires_at=utc_now() + timedelta(hours=1),
        )
    )
    db_session.commit()

    exp_res = client.post("/api/v1/auth/verify-email", json={"token": expired_raw})
    assert exp_res.status_code == 400

    ok_res = client.post("/api/v1/auth/verify-email", json={"token": valid_raw})
    assert ok_res.status_code == 200
    assert ok_res.json()["user"]["isEmailVerified"] is True

    # Reusing single-use token fails
    reuse_res = client.post("/api/v1/auth/verify-email", json={"token": valid_raw})
    assert reuse_res.status_code == 400


# 2. Login, Role Isolation, Suspended Accounts, Rate Limit, Sessions, Logout, CSRF
def test_role_login_isolation_and_suspended_restrictions(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="stu@treda.org",
        username="stu_priya",
        password="Password123",
        role="student",
        student_id="MSW-2026-042",
    )
    _create_verified_user(
        db_session,
        email="suspended@treda.org",
        username="suspended_u",
        password="Password123",
        role="user",
        status="suspended",
    )

    # Student cannot log into community user login or admin login
    wrong_user_login = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "stu_priya", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert wrong_user_login.status_code == 401

    wrong_admin_login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "stu_priya", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert wrong_admin_login.status_code == 401

    # Suspended user blocked
    susp = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "suspended@treda.org", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert susp.status_code == 403

    # Student logs in with Student ID
    ok_stu = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": "MSW-2026-042", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert ok_stu.status_code == 200
    assert ok_stu.json()["user"]["role"] == "student"

    # Student cannot access admin endpoint
    forbidden = client.get("/api/v1/admin/users")
    assert forbidden.status_code == 403


def test_session_expiration_logout_and_csrf(client: TestClient, db_session: Session):
    user = _create_verified_user(
        db_session,
        email="sess@treda.org",
        username="sess_u",
        password="Password123",
        role="user",
    )
    login = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": "sess@treda.org",
            "password": "Password123",
            "captchaToken": DEV_CAPTCHA,
            "rememberMe": True,
        },
    )
    assert login.status_code == 200
    csrf_token = login.json()["csrfToken"]

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200

    # Logout without CSRF fails
    no_csrf = client.post("/api/v1/auth/logout")
    assert no_csrf.status_code == 403

    # Logout with valid CSRF succeeds and revokes session
    ok_logout = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf_token})
    assert ok_logout.status_code == 200

    me_after = client.get("/api/v1/auth/me")
    assert me_after.status_code == 401

    # Expired session rejected
    login2 = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "sess@treda.org", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert login2.status_code == 200
    db_session.query(UserSession).filter(UserSession.user_id == user.id).update(
        {"expires_at": utc_now() - timedelta(minutes=1)}
    )
    db_session.commit()
    expired_me = client.get("/api/v1/auth/me")
    assert expired_me.status_code == 401


def test_failed_login_rate_limiting(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="lock@treda.org",
        username="lock_u",
        password="Password123",
        role="user",
    )
    for _ in range(5):
        res = client.post(
            "/api/v1/auth/login/user",
            json={"usernameOrEmail": "lock_u", "password": "WrongPassword1", "captchaToken": DEV_CAPTCHA},
        )
        assert res.status_code == 401

    locked = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "lock_u", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert locked.status_code == 429


# 3. Password Reset & Session Invalidation
def test_password_reset_and_expired_token(client: TestClient, db_session: Session):
    user = _create_verified_user(
        db_session,
        email="reset@treda.org",
        username="reset_u",
        password="OldPassword123",
        role="user",
    )
    # Login to create active session
    client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "reset_u", "password": "OldPassword123", "captchaToken": DEV_CAPTCHA},
    )
    assert client.get("/api/v1/auth/me").status_code == 200

    # Forgot password always returns generic 200
    fp = client.post(
        "/api/v1/auth/forgot-password",
        json={"emailOrUsername": "nonexistent@treda.org", "captchaToken": DEV_CAPTCHA},
    )
    assert fp.status_code == 200

    # Expired reset token rejected
    exp_tok = "expired_reset_1234567890"
    db_session.add(
        AuthToken(
            user_id=user.id,
            token_type="password_reset",
            token_hash=hash_token(exp_tok),
            expires_at=utc_now() - timedelta(minutes=1),
        )
    )
    valid_tok = "valid_reset_1234567890"
    db_session.add(
        AuthToken(
            user_id=user.id,
            token_type="password_reset",
            token_hash=hash_token(valid_tok),
            expires_at=utc_now() + timedelta(minutes=20),
        )
    )
    db_session.commit()

    assert (
        client.post(
            "/api/v1/auth/reset-password",
            json={"token": exp_tok, "newPassword": "NewPassword123", "confirmPassword": "NewPassword123"},
        ).status_code
        == 400
    )

    ok = client.post(
        "/api/v1/auth/reset-password",
        json={"token": valid_tok, "newPassword": "NewPassword123", "confirmPassword": "NewPassword123"},
    )
    assert ok.status_code == 200

    # Prior session must be invalidated
    assert client.get("/api/v1/auth/me").status_code == 401


# 4. Super Admin CLI & Duplicate Prevention + Admin RBAC
def test_super_admin_cli_and_duplicate_prevention(db_session: Session):
    with patch("app.cli.create_super_admin.SessionLocal", return_value=db_session):
        with patch.object(db_session, "close", lambda: None):
            code1 = asyncio.run(
                _run_setup(
                    full_name="Director Admin",
                    email="director@treda.org",
                    username="director",
                    password="SuperPassword123",
                    auto_verify=True,
                )
            )
            assert code1 == 0
            # Duplicate setup returns safely without creating a second super admin
            code2 = asyncio.run(
                _run_setup(
                    full_name="Second Super",
                    email="second@treda.org",
                    username="second_super",
                    password="SuperPassword123",
                    auto_verify=True,
                )
            )
            assert code2 == 0
            assert db_session.query(AdminProfile).filter(AdminProfile.is_super_admin.is_(True)).count() == 1


def test_admin_user_manager_and_bulk_import_and_rbac(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="super@treda.org",
        username="superadmin",
        password="Password123",
        role="admin",
        is_super_admin=True,
    )
    ordinary = _create_verified_user(
        db_session,
        email="coord@treda.org",
        username="coord_admin",
        password="Password123",
        role="admin",
        is_super_admin=False,
    )

    # Ordinary admin logs in
    login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "coord_admin", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert login.status_code == 200
    csrf = login.json()["csrfToken"]

    # Ordinary admin CANNOT invite a Super Admin
    esc = client.post(
        "/api/v1/admin/users/admins",
        headers={"X-CSRF-Token": csrf},
        json={
            "fullName": "Rogue Super",
            "email": "rogue@treda.org",
            "username": "rogue_super",
            "isSuperAdmin": True,
        },
    )
    assert esc.status_code == 403

    # Bulk student CSV import: dry_run preview + commit
    csv_content = (
        "full_name,email,username,student_id,programme,current_semester\n"
        "Rohan D,rohan@treda.org,rohan_d,MSW-2026-101,MSW,Semester 1\n"
        "Bad Row,not-an-email,bad_u,MSW-2026-102,MSW,Semester 1\n"
    ).encode("utf-8")

    dry = client.post(
        "/api/v1/admin/users/students/bulk-import?dry_run=true",
        headers={"X-CSRF-Token": csrf},
        files={"file": ("students.csv", csv_content, "text/csv")},
    )
    assert dry.status_code == 200
    assert dry.json()["validRows"] == 1
    assert dry.json()["errorCount"] == 1
    assert dry.json()["createdCount"] == 0

    commit = client.post(
        "/api/v1/admin/users/students/bulk-import?dry_run=false",
        headers={"X-CSRF-Token": csrf},
        files={"file": ("students.csv", csv_content, "text/csv")},
    )
    assert commit.status_code == 200
    assert commit.json()["createdCount"] == 1

    # Ordinary admin cannot suspend themselves
    self_susp = client.patch(
        f"/api/v1/admin/users/{ordinary.id}/status",
        headers={"X-CSRF-Token": csrf},
        json={"status": "suspended"},
    )
    assert self_susp.status_code == 400


# 5. Google OAuth Validation & CORS
def test_google_inline_sign_in(client, monkeypatch):
    from urllib.parse import urlparse, parse_qs
    settings = get_settings()
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
    url = "/api/v1/auth/google/login?inline=true"
    assert client.get(url).status_code == 503
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "sample-client")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "sample-secret")
    result = client.get(url)
    assert result.status_code == 200 and "sample-secret" not in result.text
    target = urlparse(result.json()["url"])
    assert target.hostname == "accounts.google.com"
    params = parse_qs(target.query)
    assert params["state"] == [client.cookies.get("treda_oauth_state")]
    assert params["redirect_uri"] == [settings.GOOGLE_REDIRECT_URI]
    assert params["prompt"] == ["select_account"]


def test_google_oauth_and_cors(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="student_google@treda.org",
        username="stu_g",
        password="Password123",
        role="student",
        student_id="MSW-2026-888",
    )
    settings = get_settings()
    settings.GOOGLE_CLIENT_ID = "test-client-id"
    settings.GOOGLE_CLIENT_SECRET = "test-client-secret"

    # Missing state rejected
    bad_state = client.post("/api/v1/auth/google/callback", json={"code": "abc", "state": "wrong"})
    assert bad_state.status_code == 400

    # Initiate login sets state cookie
    init = client.get("/api/v1/auth/google/login", follow_redirects=False)
    assert init.status_code == 302
    state_val = client.cookies.get("treda_oauth_state")
    assert state_val

    # Student email blocked from Google OAuth
    with patch(
        "app.services.oauth_service.GoogleOAuthService.exchange_code_for_userinfo",
        new=AsyncMock(
            return_value={
                "sub": "google-sub-1",
                "email": "student_google@treda.org",
                "email_verified": True,
                "name": "Student Google",
            }
        ),
    ):
        stu_oauth = client.post(
            "/api/v1/auth/google/callback",
            json={"code": "auth_code_1", "state": state_val},
        )
        assert stu_oauth.status_code == 403

    # Re-initiate for valid community user
    client.get("/api/v1/auth/google/login", follow_redirects=False)
    state_val2 = client.cookies.get("treda_oauth_state")
    with patch(
        "app.services.oauth_service.GoogleOAuthService.exchange_code_for_userinfo",
        new=AsyncMock(
            return_value={
                "sub": "google-sub-2",
                "email": "community_google@example.com",
                "email_verified": True,
                "name": "Community Learner",
            }
        ),
    ):
        ok_oauth = client.post(
            "/api/v1/auth/google/callback",
            json={"code": "auth_code_2", "state": state_val2},
        )
        assert ok_oauth.status_code == 200
        assert ok_oauth.json()["user"]["role"] == "user"

    # CORS check for allowed vs disallowed origin
    cors_ok = client.options(
        "/api/v1/auth/me",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert cors_ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

    cors_bad = client.options(
        "/api/v1/auth/me",
        headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in cors_bad.headers


# 6. CAPTCHA Provider Security Tests (Development rejected in Prod + Turnstile verification)
def test_captcha_production_guards_and_turnstile(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="turnstile@treda.org",
        username="turnstile_u",
        password="Password123",
        role="user",
    )
    settings = get_settings()

    # 1. Development provider MUST be rejected in production
    settings.ENVIRONMENT = "production"
    settings.CAPTCHA_PROVIDER = "development"
    dev_in_prod = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "turnstile_u", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert dev_in_prod.status_code == 503

    # 2. Turnstile without secret key MUST fail securely (503)
    settings.CAPTCHA_PROVIDER = "turnstile"
    settings.TURNSTILE_SECRET_KEY = ""
    missing_secret = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "turnstile_u", "password": "Password123", "captchaToken": "cf_tok_123"},
    )
    assert missing_secret.status_code == 503

    # 3. Missing CAPTCHA token rejected (422)
    settings.TURNSTILE_SECRET_KEY = "real-turnstile-secret"
    empty_tok = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "turnstile_u", "password": "Password123", "captchaToken": ""},
    )
    assert empty_tok.status_code == 422

    # 4. Invalid Turnstile token rejected (400)
    with patch(
        "app.services.captcha_service.TurnstileCaptchaProvider.verify",
        new=AsyncMock(return_value=False),
    ):
        invalid_ts = client.post(
            "/api/v1/auth/login/user",
            json={"usernameOrEmail": "turnstile_u", "password": "Password123", "captchaToken": "bad_cf_tok"},
        )
        assert invalid_ts.status_code == 400

    # 5. Valid Turnstile token succeeds (200)
    with patch(
        "app.services.captcha_service.TurnstileCaptchaProvider.verify",
        new=AsyncMock(return_value=True),
    ):
        valid_ts = client.post(
            "/api/v1/auth/login/user",
            json={"usernameOrEmail": "turnstile_u", "password": "Password123", "captchaToken": "valid_cf_tok"},
        )
        assert valid_ts.status_code == 200

    # Reset settings back to test defaults for subsequent tests
    settings.ENVIRONMENT = "test"
    settings.CAPTCHA_PROVIDER = "development"


# 7. Stage 2 Tests: Admin Invitation/Activation, Admin Reset, XLSX Bulk Import, Email Failure Handling
def test_admin_invite_activation_and_reset_flow(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="super_s2@treda.org",
        username="super_s2",
        password="Password123",
        role="admin",
        is_super_admin=True,
    )

    login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "super_s2", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    assert login.status_code == 200
    csrf = login.json()["csrfToken"]

    captured_tokens: list[str] = []

    async def _capture_activation(self, *, to_email, full_name, role, token):
        captured_tokens.append(token)
        return EmailDispatchResult(delivered=True, provider="test", detail="captured")

    with patch("app.services.email_service.EmailService.send_account_activation_email", new=_capture_activation):
        invite = client.post(
            "/api/v1/admin/users/admins",
            headers={"X-CSRF-Token": csrf},
            json={
                "fullName": "Invited Coord",
                "email": "invited_admin@treda.org",
                "username": "invited_admin",
                "title": "Coordinator",
                "department": "Academics",
                "isSuperAdmin": False,
            },
        )
    assert invite.status_code == 201
    assert invite.json()["emailDelivered"] is True
    assert invite.json()["isEmailVerified"] is False
    admin_id = invite.json()["id"]
    invite_token = captured_tokens[0]

    # Validate token (non-destructive)
    val_ok = client.get(f"/api/v1/auth/validate-token?token={invite_token}&token_type=activation")
    assert val_ok.status_code == 200
    assert val_ok.json()["valid"] is True

    # Invalid token check
    val_bad = client.get("/api/v1/auth/validate-token?token=invalid_token_123456&token_type=activation")
    assert val_bad.status_code == 200
    assert val_bad.json()["valid"] is False

    # Activate invited administrator
    act = client.post(
        "/api/v1/auth/activate-account",
        json={
            "token": invite_token,
            "password": "AdminNewPassword123",
            "confirmPassword": "AdminNewPassword123",
        },
    )
    assert act.status_code == 200
    assert act.json()["user"]["isEmailVerified"] is True
    assert act.json()["user"]["role"] == "admin"

    # Reusing activation token fails
    reuse_val = client.get(f"/api/v1/auth/validate-token?token={invite_token}&token_type=activation")
    assert reuse_val.json()["valid"] is False

    # Admin-initiated password reset for that admin
    reset_tokens: list[str] = []

    async def _capture_reset(self, *, to_email, full_name, role, token):
        reset_tokens.append(token)
        return EmailDispatchResult(delivered=True, provider="test", detail="captured")

    with patch("app.services.email_service.EmailService.send_password_reset_email", new=_capture_reset):
        trig = client.post(
            f"/api/v1/admin/users/{admin_id}/reset-password",
            headers={"X-CSRF-Token": csrf},
        )
    assert trig.status_code == 200
    assert trig.json()["emailDelivered"] is True

    rt = reset_tokens[0]
    assert client.get(f"/api/v1/auth/validate-token?token={rt}&token_type=password_reset").json()["valid"] is True

    done = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": rt,
            "newPassword": "ResetAdminPassword123",
            "confirmPassword": "ResetAdminPassword123",
        },
    )
    assert done.status_code == 200

    # New password works for admin login
    new_login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "invited_admin", "password": "ResetAdminPassword123", "captchaToken": DEV_CAPTCHA},
    )
    assert new_login.status_code == 200


def test_xlsx_bulk_import_and_email_failure_warnings(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="super_bulk@treda.org",
        username="super_bulk",
        password="Password123",
        role="admin",
        is_super_admin=True,
    )
    login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "super_bulk", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    csrf = login.json()["csrfToken"]

    # Build real XLSX in memory
    wb = Workbook()
    ws = wb.active
    ws.append(["full_name", "email", "username", "student_id", "programme", "current_semester"])
    ws.append(["Meera Nair", "meera@treda.org", "meera_n", "MSW-2026-201", "MSW", "Semester 1"])
    ws.append(["Dup Meera", "meera@treda.org", "meera_dup", "MSW-2026-202", "MSW", "Semester 1"])
    buf = io.BytesIO()
    wb.save(buf)
    xlsx_bytes = buf.getvalue()

    # Dry-run preview
    dry = client.post(
        "/api/v1/admin/users/students/bulk-import?dry_run=true",
        headers={"X-CSRF-Token": csrf},
        files={"file": ("roster.xlsx", xlsx_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert dry.status_code == 200
    assert dry.json()["validRows"] == 1
    assert dry.json()["errorCount"] == 1
    assert dry.json()["createdCount"] == 0

    # Commit with simulated email provider failure
    with patch(
        "app.services.email_service.EmailService.send_account_activation_email",
        new=AsyncMock(return_value=EmailDispatchResult(delivered=False, provider="resend", detail="API key missing")),
    ):
        commit = client.post(
            "/api/v1/admin/users/students/bulk-import?dry_run=false",
            headers={"X-CSRF-Token": csrf},
            files={"file": ("roster.xlsx", xlsx_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        )
    assert commit.status_code == 200
    body = commit.json()
    assert body["createdCount"] == 1
    assert body["emailSentCount"] == 0
    assert body["emailFailedCount"] == 1
    assert body["emailWarning"] is not None

    # Manual student creation with email failure still creates account but returns emailDelivered=False + warning
    with patch(
        "app.services.email_service.EmailService.send_account_activation_email",
        new=AsyncMock(return_value=EmailDispatchResult(delivered=False, provider="resend", detail="API key missing")),
    ):
        manual = client.post(
            "/api/v1/admin/users/students",
            headers={"X-CSRF-Token": csrf},
            json={
                "fullName": "Kiran Rao",
                "email": "kiran@treda.org",
                "username": "kiran_r",
                "studentId": "MSW-2026-205",
            },
        )
    assert manual.status_code == 201
    assert manual.json()["emailDelivered"] is False
    assert manual.json()["emailWarning"] is not None
    kiran_id = manual.json()["id"]

    # Resend activation succeeds once email provider works
    with patch(
        "app.services.email_service.EmailService.send_account_activation_email",
        new=AsyncMock(return_value=EmailDispatchResult(delivered=True, provider="resend", detail="Sent via Resend")),
    ):
        resend = client.post(
            f"/api/v1/admin/users/{kiran_id}/resend-activation",
            headers={"X-CSRF-Token": csrf},
        )
    assert resend.status_code == 200
    assert resend.json()["success"] is True
    assert resend.json()["emailDelivered"] is True


# 8. Stage 3 Tests: Config Resolution, Student Provisioning, Session Lifetimes, Resend Cooldown, IP Rate Limiting
def test_env_file_path_resolution_across_cwds(monkeypatch):
    assert BACKEND_ENV_FILE == BACKEND_DIR / ".env"
    assert BACKEND_ENV_FILE.is_absolute()

    prev_cwd = os.getcwd()
    try:
        os.chdir(tempfile.gettempdir())
        assert Path(Settings.model_config["env_file"]) == BACKEND_ENV_FILE
        monkeypatch.setenv("PORTAL_URL", "https://override.example.org")
        s = Settings()
        assert s.PORTAL_URL == "https://override.example.org"
    finally:
        os.chdir(prev_cwd)


def test_manual_student_provisioning_and_activation(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="super_stu@treda.org",
        username="super_stu",
        password="Password123",
        role="admin",
        is_super_admin=True,
    )
    login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "super_stu", "password": "Password123", "captchaToken": DEV_CAPTCHA},
    )
    csrf = login.json()["csrfToken"]

    tokens: list[str] = []

    async def _capture(self, *, to_email, full_name, role, token, student_id, course_name):
        assert student_id == "MSW-2026-301" and course_name == "Master of Social Work (MSW)"
        tokens.append(token)
        return EmailDispatchResult(delivered=True, provider="console_file", detail="logged")

    with patch("app.services.email_service.EmailService.send_account_activation_email", new=_capture):
        created = client.post(
            "/api/v1/admin/users/students",
            headers={"X-CSRF-Token": csrf},
            json={
                "fullName": "Asha Menon",
                "email": "asha@treda.org",
                "username": "asha_m",
                "studentId": "MSW-2026-301",
            },
        )
    assert created.status_code == 201
    assert created.json()["emailDelivered"] is True

    # Duplicate student ID rejected (409)
    dup = client.post(
        "/api/v1/admin/users/students",
        headers={"X-CSRF-Token": csrf},
        json={
            "fullName": "Asha Two",
            "email": "asha2@treda.org",
            "username": "asha_m2",
            "studentId": "MSW-2026-301",
        },
    )
    assert dup.status_code == 409

    # Invalid student details rejected (422)
    invalid = client.post(
        "/api/v1/admin/users/students",
        headers={"X-CSRF-Token": csrf},
        json={"fullName": "A", "email": "not-an-email", "username": "x", "studentId": "1"},
    )
    assert invalid.status_code == 422

    # Student activates account and logs in
    act = client.post(
        "/api/v1/auth/activate-account",
        json={
            "token": tokens[0],
            "password": "StudentPass123",
            "confirmPassword": "StudentPass123",
        },
    )
    assert act.status_code == 200
    assert act.json()["user"]["isEmailVerified"] is True

    stu_login = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": "MSW-2026-301", "password": "StudentPass123", "captchaToken": DEV_CAPTCHA},
    )
    assert stu_login.status_code == 200


def test_remember_me_cookies_admin_lifetime_logout_all_and_change_password(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="sess_life@treda.org",
        username="sess_life",
        password="OldPassword123",
        role="user",
    )
    _create_verified_user(
        db_session,
        email="admin_life@treda.org",
        username="admin_life",
        password="AdminPassword123",
        role="admin",
    )

    # 1. RememberMe=False -> browser-session cookie (no Max-Age on Set-Cookie)
    r_short = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": "sess_life",
            "password": "OldPassword123",
            "captchaToken": DEV_CAPTCHA,
            "rememberMe": False,
        },
    )
    assert r_short.status_code == 200
    set_cookie_short = "; ".join(r_short.headers.get_list("set-cookie"))
    assert "Max-Age=" not in set_cookie_short

    # 2. RememberMe=True -> persistent cookie (Max-Age=2592000 for 30 days)
    r_long = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": "sess_life",
            "password": "OldPassword123",
            "captchaToken": DEV_CAPTCHA,
            "rememberMe": True,
        },
    )
    assert r_long.status_code == 200
    set_cookie_long = "; ".join(r_long.headers.get_list("set-cookie"))
    assert "Max-Age=2592000" in set_cookie_long

    # 3. Change password revokes prior sessions and requires new password
    csrf = r_long.json()["csrfToken"]
    cp = client.post(
        "/api/v1/auth/change-password",
        headers={"X-CSRF-Token": csrf},
        json={
            "currentPassword": "OldPassword123",
            "newPassword": "NewPassword123",
            "confirmPassword": "NewPassword123",
        },
    )
    assert cp.status_code == 200
    new_csrf = cp.json()["csrfToken"]

    # Logout all sessions
    la = client.post("/api/v1/auth/logout-all", headers={"X-CSRF-Token": new_csrf})
    assert la.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401

    # 4. Admin session uses shorter ADMIN_SESSION_LIFETIME_HOURS (4h = 14400s) even if rememberMe=True
    r_adm = client.post(
        "/api/v1/auth/login/admin",
        json={
            "username": "admin_life",
            "password": "AdminPassword123",
            "captchaToken": DEV_CAPTCHA,
            "rememberMe": True,
        },
    )
    assert r_adm.status_code == 200
    assert r_adm.json()["expiresIn"] <= 4 * 3600


def test_resend_verification_and_cooldown(client: TestClient, db_session: Session):
    _create_verified_user(
        db_session,
        email="resend@treda.org",
        username="resend_u",
        password="Password123",
        verified=False,
    )
    with patch(
        "app.services.email_service.EmailService.send_verification_email",
        new=AsyncMock(return_value=EmailDispatchResult(delivered=True, provider="console_file", detail="ok")),
    ):
        first = client.post("/api/v1/auth/resend-verification", json={"email": "resend@treda.org"})
        assert first.status_code == 200

        # Immediate second request hits cooldown 429
        second = client.post("/api/v1/auth/resend-verification", json={"email": "resend@treda.org"})
        assert second.status_code == 429


def test_ip_rate_limiting_retry_after_window_and_proxy_spoofing(client: TestClient, db_session: Session):
    settings = get_settings()
    orig_max = settings.RATE_LIMIT_SENSITIVE_MAX_REQUESTS
    orig_win = settings.RATE_LIMIT_SENSITIVE_WINDOW_SECONDS
    orig_trust = settings.TRUST_PROXY_HEADERS
    orig_proxies = settings.TRUSTED_PROXY_IPS

    try:
        settings.RATE_LIMIT_ENABLED = True
        settings.RATE_LIMIT_SENSITIVE_MAX_REQUESTS = 2
        settings.RATE_LIMIT_SENSITIVE_WINDOW_SECONDS = 1
        settings.TRUST_PROXY_HEADERS = False
        _memory_limiter.reset()

        # 1. Untrusted X-Forwarded-For cannot spoof client IP
        for _ in range(2):
            r = client.post(
                "/api/v1/auth/forgot-password",
                headers={"X-Forwarded-For": "203.0.113.10"},
                json={"emailOrUsername": "nobody@treda.org", "captchaToken": DEV_CAPTCHA},
            )
            assert r.status_code == 200

        # Even with a different spoofed X-Forwarded-For, same peer IP is blocked (429 + Retry-After)
        blocked = client.post(
            "/api/v1/auth/forgot-password",
            headers={"X-Forwarded-For": "203.0.113.99"},
            json={"emailOrUsername": "nobody@treda.org", "captchaToken": DEV_CAPTCHA},
        )
        assert blocked.status_code == 429
        assert int(blocked.headers["retry-after"]) >= 1

        # 2. Window resets after configured window_seconds
        import time
        time.sleep(1.1)
        after_window = client.post(
            "/api/v1/auth/forgot-password",
            json={"emailOrUsername": "nobody@treda.org", "captchaToken": DEV_CAPTCHA},
        )
        assert after_window.status_code == 200

        # 3. Trusted proxy honors X-Forwarded-For so separate users behind proxy have separate buckets
        _memory_limiter.reset()
        settings.TRUST_PROXY_HEADERS = True
        settings.TRUSTED_PROXY_IPS = "127.0.0.1,::1,testclient"
        for _ in range(2):
            assert (
                client.post(
                    "/api/v1/auth/forgot-password",
                    headers={"X-Forwarded-For": "198.51.100.1"},
                    json={"emailOrUsername": "a@treda.org", "captchaToken": DEV_CAPTCHA},
                ).status_code
                == 200
            )
        # User 2 behind same proxy is NOT locked out
        user2 = client.post(
            "/api/v1/auth/forgot-password",
            headers={"X-Forwarded-For": "198.51.100.2"},
            json={"emailOrUsername": "b@treda.org", "captchaToken": DEV_CAPTCHA},
        )
        assert user2.status_code == 200
    finally:
        settings.RATE_LIMIT_SENSITIVE_MAX_REQUESTS = orig_max
        settings.RATE_LIMIT_SENSITIVE_WINDOW_SECONDS = orig_win
        settings.TRUST_PROXY_HEADERS = orig_trust
        settings.TRUSTED_PROXY_IPS = orig_proxies
        _memory_limiter.reset()





def test_local_invitation_and_failed_resend(client, db_session, tmp_path, monkeypatch):
    import json
    import smtplib
    from urllib.parse import parse_qs, urlsplit
    from app.services.email_service import ConsoleFileEmailProvider, SMTPEmailProvider
    from test_stage3d_course_completion_and_analytics import _seed_admin_login

    headers = {"X-CSRF-Token": _seed_admin_login(client, db_session, "invite_manager")}
    local = ConsoleFileEmailProvider(tmp_path, "admin@example.org")
    monkeypatch.setattr("app.services.email_service.get_email_provider", lambda settings: local)
    created = client.post("/api/v1/admin/users/students", headers=headers, json={
        "fullName":"Student Test", "email":"testinvite@example.org", "username":"testinvite",
        "studentId":"MSW-2026-456",
    })
    assert created.status_code == 201
    assert created.json()["emailDelivered"] is False
    assert "backend/dev_emails" in created.json()["emailWarning"]
    path = "/api/v1/admin/users/" + created.json()["id"] + "/resend-activation"
    resend = client.post(path, headers=headers).json()
    assert resend["emailDelivered"] is False and "No invitation sent" in resend["message"]
    messages = sorted(tmp_path.glob("*.json"))
    assert len(messages) == 2
    message = json.loads(messages[-1].read_text(encoding="utf-8"))
    link = next(line for line in message["text_body"].splitlines() if "/activate-account?token=" in line)
    assert link in message["html_body"]
    assert "MSW-2026-456" in message["html_body"] and "Test" in message["html_body"]
    assert "Verify My Email" in message["html_body"] and "Open Student Portal" in message["html_body"]
    assert urlsplit(link).path == "/activate-account"
    token = parse_qs(urlsplit(link).query)["token"][0]
    assert token not in str(resend)
    smtp = SMTPEmailProvider("mail.example.org", 587, "sender", "test", "sender@example.org")
    monkeypatch.setattr("app.services.email_service.get_email_provider", lambda settings: smtp)
    with patch("smtplib.SMTP") as server:
        server.return_value.__enter__.return_value.login.side_effect = smtplib.SMTPAuthenticationError(535, b"rejected")
        failed = client.post(path, headers=headers).json()
        assert failed["emailDelivered"] is False and "credentials" in failed["message"]
    activated = client.post("/api/v1/auth/activate-account", json={
        "token":token, "password":"StudentPass123", "confirmPassword":"StudentPass123",
    })
    assert activated.is_success, activated.status_code


def test_smtp_invitation_transports():
    from app.services.email_service import EmailService, SMTPEmailProvider

    for port, transport in [(587,"SMTP"), (465,"SMTP_SSL")]:
        provider = SMTPEmailProvider("mail.example.org", port, "sender", "test", "sender@example.org")
        with patch("smtplib."+transport) as server:
            result = asyncio.run(EmailService(get_settings(), provider).send_account_activation_email(
                to_email="student@example.org", full_name="Test", role="student", token="example"))
            connection = server.return_value.__enter__.return_value
            assert result.delivered and not result.saved_locally
            assert connection.starttls.called == (port == 587)
            connection.login.assert_called_once_with("sender","test")
            message = connection.send_message.call_args.args[0]
            assert message["To"] == "student@example.org"
            assert "/activate-account?token=example" in message.get_body(preferencelist=("plain",)).get_content()
            from email import policy
            from email.parser import BytesParser
            received = BytesParser(policy=policy.default).parsebytes(message.as_bytes())
            html = received.get_body(preferencelist=("html",)).get_content()
            assert "Pending assignment" in html and "successfully registered for" not in html
            assert 'href="' + get_settings().PORTAL_URL.rstrip("/") + '/login"' in html
            assert html.count("/activate-account?token=example") == 1
            images = [part for part in received.walk() if part.get_content_maintype() == "image"]
            assert len(images) == 2
            for part in images:
                assert part.get_content_disposition() == "inline"
                assert 'src="cid:' + part["Content-ID"].strip("<>") + '"' in html
                assert part.get_payload(decode=True)


def test_resend_welcome_escapes_personal_details():
    import httpx
    from app.services.email_service import EmailService, ResendEmailProvider

    service = EmailService(get_settings(), ResendEmailProvider("test", "sender@example.org"))
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=httpx.Response(200))) as post:
        result = asyncio.run(service.send_account_activation_email(
            role="student", full_name="Sam <Test>", student_id="ID-123", course_name="Psychology & Society",
            to_email="student@example.org", token="example"))
    assert result.delivered
    data = post.call_args.kwargs["json"]
    assert "Dear <strong>Sam &lt;Test&gt;</strong>" in data["html"]
    assert "Psychology &amp; Society" in data["html"] and "Psychology & Society" in data["text"]
    assert "ID-123" in data["html"] and "student@example.org" in data["html"]
    assert len(data["attachments"]) == 2
    for part in data["attachments"]:
        assert "cid:" + part["content_id"] in data["html"] and part["content"]
