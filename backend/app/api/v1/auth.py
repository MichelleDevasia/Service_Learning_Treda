from datetime import timedelta
from typing import Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_current_session_and_user,
    rate_limit_dependency,
    verify_csrf,
)
from app.core.config import Settings, get_settings
from app.core.security import (
    clear_session_cookies,
    hash_password,
    normalize_dt,
    set_session_cookies,
    utc_now,
    validate_password_strength,
    verify_password,
)
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.auth import (
    ActivateAccountRequest,
    AdminLoginRequest,
    AuthSuccessResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    MessageResponse,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    SessionInfoResponse,
    StudentLoginRequest,
    TokenValidationResponse,
    UserLoginRequest,
    VerifyEmailRequest,
)
from app.core.security import hash_token
from app.services.auth_service import (
    activate_provisioned_account,
    authenticate_user_for_role,
    build_user_profile,
    consume_token,
    create_user_session,
    issue_auth_token,
    log_audit,
    register_community_user,
    revoke_all_user_sessions,
    verify_email_token,
)
from app.services.captcha_service import CaptchaVerificationError, get_captcha_provider
from app.services.email_service import EmailService

router = APIRouter(prefix="/auth", tags=["Authentication"])


async def _verify_captcha_or_400(
    captcha_token: str, remote_ip: str, settings: Settings
) -> None:
    try:
        provider = get_captcha_provider(settings)
        ok = await provider.verify(captcha_token, remote_ip=remote_ip)
    except CaptchaVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CAPTCHA verification failed. Please complete the security challenge again.",
        )


@router.post(
    "/register",
    response_model=AuthSuccessResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_dependency("auth_register"))],
)
async def register_user(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    ip = get_client_ip(request)
    await _verify_captcha_or_400(payload.captchaToken, ip, settings)

    user, raw_token = register_community_user(
        db,
        full_name=payload.fullName,
        email=payload.email,
        mobile=payload.mobile,
        username=payload.username,
        password=payload.password,
        confirm_password=payload.confirmPassword,
        terms_accepted=payload.termsAccepted,
        ip_address=ip,
        settings=settings,
    )

    email_service = EmailService(settings)
    dispatch = await email_service.send_verification_email(
        to_email=user.email,
        full_name=user.full_name,
        token=raw_token,
    )
    msg = (
        "Account registered! Please verify your email address using the link sent to your inbox before signing in."
        if dispatch.delivered
        else "Account registered, but verification email could not be sent by the configured provider. Please contact support."
    )
    return AuthSuccessResponse(success=True, message=msg, user=build_user_profile(user))


@router.post(
    "/login/user",
    response_model=AuthSuccessResponse,
    dependencies=[Depends(rate_limit_dependency("auth_login_user", is_login=True))],
)
async def login_community_user(
    payload: UserLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    ip = get_client_ip(request)
    await _verify_captcha_or_400(payload.captchaToken, ip, settings)

    user = authenticate_user_for_role(
        db,
        identifier=payload.usernameOrEmail,
        password=payload.password,
        expected_role="user",
        ip_address=ip,
        settings=settings,
    )
    raw_session, raw_csrf, session_obj = create_user_session(
        db,
        user=user,
        remember_me=payload.rememberMe,
        ip_address=ip,
        user_agent=request.headers.get("User-Agent"),
        settings=settings,
    )
    db.commit()
    set_session_cookies(
        response,
        session_token=raw_session,
        csrf_token=raw_csrf,
        role=user.role,
        remember_me=payload.rememberMe,
        settings=settings,
    )
    return AuthSuccessResponse(
        success=True,
        message="Welcome back to TREDA Educational Portal.",
        user=build_user_profile(user),
        csrfToken=raw_csrf,
        expiresIn=int((normalize_dt(session_obj.expires_at) - utc_now()).total_seconds()),
    )


@router.post(
    "/login/student",
    response_model=AuthSuccessResponse,
    dependencies=[Depends(rate_limit_dependency("auth_login_student", is_login=True))],
)
async def login_student(
    payload: StudentLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    ip = get_client_ip(request)
    await _verify_captcha_or_400(payload.captchaToken, ip, settings)

    user = authenticate_user_for_role(
        db,
        identifier=payload.studentIdOrUsername,
        password=payload.password,
        expected_role="student",
        ip_address=ip,
        settings=settings,
    )
    raw_session, raw_csrf, session_obj = create_user_session(
        db,
        user=user,
        remember_me=payload.rememberMe,
        ip_address=ip,
        user_agent=request.headers.get("User-Agent"),
        settings=settings,
    )
    db.commit()
    set_session_cookies(
        response,
        session_token=raw_session,
        csrf_token=raw_csrf,
        role=user.role,
        remember_me=payload.rememberMe,
        settings=settings,
    )
    return AuthSuccessResponse(
        success=True,
        message="Student authentication successful.",
        user=build_user_profile(user),
        csrfToken=raw_csrf,
        expiresIn=int((normalize_dt(session_obj.expires_at) - utc_now()).total_seconds()),
    )


@router.post(
    "/login/admin",
    response_model=AuthSuccessResponse,
    dependencies=[Depends(rate_limit_dependency("auth_login_admin", is_login=True))],
)
async def login_admin(
    payload: AdminLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    ip = get_client_ip(request)
    await _verify_captcha_or_400(payload.captchaToken, ip, settings)

    user = authenticate_user_for_role(
        db,
        identifier=payload.username,
        password=payload.password,
        expected_role="admin",
        ip_address=ip,
        settings=settings,
    )
    raw_session, raw_csrf, session_obj = create_user_session(
        db,
        user=user,
        remember_me=False,  # Admin sessions always follow stricter bounded lifetime
        ip_address=ip,
        user_agent=request.headers.get("User-Agent"),
        settings=settings,
    )
    db.commit()
    set_session_cookies(
        response,
        session_token=raw_session,
        csrf_token=raw_csrf,
        role=user.role,
        remember_me=False,
        settings=settings,
    )
    return AuthSuccessResponse(
        success=True,
        message="Administrator authentication successful.",
        user=build_user_profile(user),
        csrfToken=raw_csrf,
        expiresIn=int((normalize_dt(session_obj.expires_at) - utc_now()).total_seconds()),
    )


@router.post("/logout", response_model=MessageResponse)
def logout(
    response: Response,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(verify_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    session_obj, user = session_and_user
    session_obj.revoked_at = utc_now()
    log_audit(
        db,
        action="LOGOUT",
        category="Security",
        details=f"User {user.username} signed out.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    clear_session_cookies(response, settings)
    return MessageResponse(message="Signed out successfully.")


@router.post("/logout-all", response_model=MessageResponse)
def logout_all_devices(
    response: Response,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(verify_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, user = session_and_user
    revoke_all_user_sessions(db, user.id)
    log_audit(
        db,
        action="LOGOUT_ALL_SESSIONS",
        category="Security",
        details=f"User {user.username} revoked all active sessions.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    clear_session_cookies(response, settings)
    return MessageResponse(message="All active sessions have been signed out.")


@router.get("/me", response_model=AuthSuccessResponse)
def get_current_user(
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    settings: Settings = Depends(get_settings),
):
    session_obj, user = session_and_user
    return AuthSuccessResponse(
        success=True,
        message="Active session verified.",
        user=build_user_profile(user),
        csrfToken=request.cookies.get(settings.CSRF_COOKIE_NAME),
        expiresIn=int((normalize_dt(session_obj.expires_at) - utc_now()).total_seconds()),
    )


@router.get("/sessions", response_model=list[SessionInfoResponse])
def list_active_sessions(
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    db: Session = Depends(get_db),
):
    current_session, user = session_and_user
    now = utc_now()
    rows = (
        db.query(UserSession)
        .filter(
            UserSession.user_id == user.id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
        )
        .order_by(UserSession.created_at.desc())
        .all()
    )
    return [
        SessionInfoResponse(
            id=str(s.id),
            rememberMe=s.remember_me,
            ipAddress=s.ip_address,
            userAgent=s.user_agent,
            createdAt=s.created_at,
            expiresAt=s.expires_at,
            isCurrent=(s.id == current_session.id),
        )
        for s in rows
    ]


@router.get("/validate-token", response_model=TokenValidationResponse)
def validate_auth_token(
    token: str = Query(min_length=10),
    token_type: str = Query(default="password_reset"),
    db: Session = Depends(get_db),
):
    """Non-destructively checks whether a single-use token is valid, unused, and unexpired."""
    from app.models.user import AuthToken

    allowed_types = (
        ("account_activation", "admin_invite", "email_verification")
        if token_type == "activation"
        else (token_type,)
    )
    record = (
        db.query(AuthToken)
        .filter(AuthToken.token_hash == hash_token(token.strip()), AuthToken.token_type.in_(allowed_types))
        .first()
    )
    if not record:
        return TokenValidationResponse(valid=False, message="Invalid verification or reset link.")
    if record.used_at is not None:
        return TokenValidationResponse(valid=False, message="This link has already been used.")
    if normalize_dt(record.expires_at) <= utc_now():
        return TokenValidationResponse(valid=False, message="This link has expired. Please request a new one.")
    return TokenValidationResponse(valid=True, message="Token is valid.")


@router.post(
    "/verify-email",
    response_model=AuthSuccessResponse,
    dependencies=[Depends(rate_limit_dependency("auth_verify_email"))],
)
def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user, changed = verify_email_token(db, raw_token=payload.token, ip_address=get_client_ip(request))
    if changed:
        return AuthSuccessResponse(message="New email verified. Your email address has been updated.")
    return AuthSuccessResponse(
        success=True,
        message="Email verified successfully. You may now sign in.",
        user=build_user_profile(user),
    )


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_dependency("auth_resend_verification"))],
)
async def resend_verification(
    payload: ResendVerificationRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    norm_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == norm_email).first()

    # Generic response for non-existent or already verified accounts
    if not user or user.is_email_verified:
        return MessageResponse(
            message="If an unverified account exists for that email, a new verification link has been sent."
        )

    now = utc_now()
    if user.last_verification_sent_at:
        elapsed = (now - normalize_dt(user.last_verification_sent_at)).total_seconds()
        if elapsed < settings.RESEND_VERIFICATION_COOLDOWN_SECONDS:
            wait = int(settings.RESEND_VERIFICATION_COOLDOWN_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait} seconds before requesting another verification email.",
            )

    raw_token = issue_auth_token(
        db,
        user=user,
        token_type="email_verification",
        expires_delta=timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
    )
    user.last_verification_sent_at = now
    db.commit()

    email_service = EmailService(settings)
    await email_service.send_verification_email(
        to_email=user.email, full_name=user.full_name, token=raw_token
    )
    return MessageResponse(
        message="If an unverified account exists for that email, a new verification link has been sent."
    )


@router.post(
    "/activate-account",
    response_model=AuthSuccessResponse,
    dependencies=[Depends(rate_limit_dependency("auth_activate_account"))],
)
def activate_account(
    payload: ActivateAccountRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    user = activate_provisioned_account(
        db,
        raw_token=payload.token,
        password=payload.password,
        confirm_password=payload.confirmPassword,
        ip_address=get_client_ip(request),
    )
    return AuthSuccessResponse(
        success=True,
        message="Account verified and activated successfully. You may now sign in.",
        user=build_user_profile(user),
    )


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_dependency("auth_forgot_password"))],
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    ip = get_client_ip(request)
    await _verify_captcha_or_400(payload.captchaToken, ip, settings)

    lower_id = payload.emailOrUsername.strip().lower()
    user = (
        db.query(User)
        .filter(or_(User.email == lower_id, User.username == lower_id))
        .first()
    )
    if user and user.status == "active":
        raw_token = issue_auth_token(
            db,
            user=user,
            token_type="password_reset",
            expires_delta=timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
        )
        log_audit(
            db,
            action="PASSWORD_RESET_REQUESTED",
            category="Security",
            details=f"Password reset requested for {user.username}.",
            target_user_id=user.id,
            ip_address=ip,
        )
        db.commit()
        email_service = EmailService(settings)
        await email_service.send_password_reset_email(
            to_email=user.email,
            full_name=user.full_name,
            role=user.role,
            token=raw_token,
        )

    # Always return generic message to prevent account enumeration
    return MessageResponse(
        message="If an account matches those details, password reset instructions have been sent."
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_dependency("auth_reset_password"))],
)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirm password do not match.",
        )
    pw_err = validate_password_strength(payload.newPassword)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    record = consume_token(db, raw_token=payload.token, expected_types=("password_reset",))
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    record.used_at = utc_now()
    user.password_hash = hash_password(payload.newPassword)
    user.failed_login_attempts = 0
    user.locked_until = None
    revoke_all_user_sessions(db, user.id)

    log_audit(
        db,
        action="PASSWORD_RESET_COMPLETED",
        category="Security",
        details=f"Password reset completed and sessions revoked for {user.username}.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Your password has been reset. Please sign in with your new password.")


@router.post("/change-password", response_model=AuthSuccessResponse)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    session_and_user: Tuple[UserSession, User] = Depends(verify_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    current_session, user = session_and_user
    if not verify_password(payload.currentPassword, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirm password do not match.",
        )
    pw_err = validate_password_strength(payload.newPassword)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    user.password_hash = hash_password(payload.newPassword)
    revoke_all_user_sessions(db, user.id)

    raw_session, raw_csrf, new_session = create_user_session(
        db,
        user=user,
        remember_me=current_session.remember_me,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        settings=settings,
    )
    log_audit(
        db,
        action="PASSWORD_CHANGED",
        category="Security",
        details=f"Password changed and prior sessions revoked for {user.username}.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    set_session_cookies(
        response,
        session_token=raw_session,
        csrf_token=raw_csrf,
        role=user.role,
        remember_me=current_session.remember_me,
        settings=settings,
    )
    return AuthSuccessResponse(
        success=True,
        message="Password updated successfully.",
        user=build_user_profile(user),
        csrfToken=raw_csrf,
        expiresIn=int((normalize_dt(new_session.expires_at) - utc_now()).total_seconds()),
    )
