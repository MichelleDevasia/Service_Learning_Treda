from datetime import timedelta
from typing import Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import (
    compute_session_expiry,
    generate_opaque_token,
    hash_password,
    hash_token,
    normalize_dt,
    utc_now,
    validate_password_strength,
    verify_password,
)
from app.models.user import (
    AdminProfile,
    AuthAuditLog,
    AuthToken,
    CommunityUserProfile,
    OAuthAccount,
    StudentProfile,
    User,
    UserSession,
)
from app.schemas.auth import UserProfileResponse


def log_audit(
    db: Session,
    *,
    action: str,
    category: str,
    details: str,
    actor_user_id=None,
    target_user_id=None,
    ip_address: Optional[str] = None,
) -> None:
    entry = AuthAuditLog(
        actor_user_id=actor_user_id,
        target_user_id=target_user_id,
        action=action,
        category=category,
        details=details,
        ip_address=ip_address,
    )
    db.add(entry)


def build_user_profile(user: User) -> UserProfileResponse:
    student_p: Optional[StudentProfile] = user.student_profile
    comm_p: Optional[CommunityUserProfile] = user.community_profile
    admin_p: Optional[AdminProfile] = user.admin_profile

    department = None
    if student_p and student_p.department:
        department = student_p.department
    elif comm_p and comm_p.department:
        department = comm_p.department
    elif admin_p and admin_p.department:
        department = admin_p.department

    return UserProfileResponse(
        id=str(user.id),
        name=user.full_name,
        email=user.email,
        username=user.username,
        role=user.role,  # type: ignore[arg-type]
        status=user.status,  # type: ignore[arg-type]
        isEmailVerified=user.is_email_verified,
        studentId=student_p.student_id if student_p else None,
        department=department,
        avatarUrl=comm_p.avatar_url if comm_p else None,
        programme=student_p.programme if student_p else None,
        academicYear=student_p.academic_year if student_p else None,
        currentSemester=student_p.current_semester if student_p else None,
        phone=user.mobile,
        dateOfBirth=(
            student_p.date_of_birth
            if student_p and student_p.date_of_birth
            else (comm_p.date_of_birth if comm_p else None)
        ),
        address=student_p.address if student_p else (comm_p.address if comm_p else None),
        qualification=comm_p.qualification if comm_p else None,
        isFaculty=bool(admin_p and admin_p.is_faculty),
        isSuperAdmin=admin_p.is_super_admin if admin_p else None,
        title=admin_p.title if admin_p else None,
    )


def issue_auth_token(
    db: Session,
    *,
    user: User,
    token_type: str,
    expires_delta: timedelta,
    pending_email: Optional[str] = None,
) -> str:
    # Invalidate prior unused tokens of the same type for this user
    now = utc_now()
    db.query(AuthToken).filter(
        AuthToken.user_id == user.id,
        AuthToken.token_type == token_type,
        AuthToken.used_at.is_(None),
    ).update({"used_at": now})

    raw_token = generate_opaque_token(32)
    token_record = AuthToken(
        user_id=user.id,
        token_type=token_type,
        pending_email=pending_email,
        token_hash=hash_token(raw_token),
        expires_at=now + expires_delta,
    )
    db.add(token_record)
    return raw_token


def create_user_session(
    db: Session,
    *,
    user: User,
    remember_me: bool,
    ip_address: Optional[str],
    user_agent: Optional[str],
    settings: Settings,
) -> Tuple[str, str, UserSession]:
    raw_session = generate_opaque_token(32)
    raw_csrf = generate_opaque_token(24)
    expires_at = compute_session_expiry(user.role, remember_me, settings)

    session_obj = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_session),
        csrf_token_hash=hash_token(raw_csrf),
        remember_me=remember_me if user.role != "admin" else False,
        ip_address=ip_address,
        user_agent=(user_agent or "")[:512] or None,
        expires_at=expires_at,
    )
    db.add(session_obj)
    return raw_session, raw_csrf, session_obj


def revoke_all_user_sessions(db: Session, user_id) -> None:
    db.query(UserSession).filter(
        UserSession.user_id == user_id,
        UserSession.revoked_at.is_(None),
    ).update({"revoked_at": utc_now()})


def register_community_user(
    db: Session,
    *,
    full_name: str,
    email: str,
    mobile: str,
    username: str,
    password: str,
    confirm_password: str,
    terms_accepted: bool,
    ip_address: Optional[str],
    settings: Settings,
) -> Tuple[User, str]:
    if not terms_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the Terms of Service and Privacy Policy.",
        )

    if password != confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password and confirm password do not match.",
        )

    pw_err = validate_password_strength(password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    norm_email = email.strip().lower()
    norm_username = username.strip().lower()

    if db.query(User).filter(User.email == norm_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    if db.query(User).filter(User.username == norm_username).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken.",
        )

    user = User(
        full_name=full_name.strip(),
        email=norm_email,
        username=norm_username,
        mobile=mobile.strip(),
        password_hash=hash_password(password),
        role="user",  # Never trust client-supplied role
        status="active",
        is_email_verified=False,
        terms_accepted_at=utc_now(),
        last_verification_sent_at=utc_now(),
    )
    db.add(user)
    db.flush()

    db.add(CommunityUserProfile(user_id=user.id))
    raw_token = issue_auth_token(
        db,
        user=user,
        token_type="email_verification",
        expires_delta=timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
    )
    log_audit(
        db,
        action="USER_REGISTERED",
        category="Security",
        details=f"Community user {norm_username} registered (pending verification).",
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user, raw_token


def authenticate_user_for_role(
    db: Session,
    *,
    identifier: str,
    password: str,
    expected_role: str,
    ip_address: Optional[str],
    settings: Settings,
) -> User:
    clean_id = identifier.strip()
    lower_id = clean_id.lower()
    generic_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid credentials. Please verify your login details and try again.",
    )

    user: Optional[User] = None
    if expected_role == "student":
        # Match Student ID (case-insensitive) OR username
        student_profile = (
            db.query(StudentProfile)
            .filter(func.lower(StudentProfile.student_id) == lower_id)
            .first()
        )
        if student_profile:
            user = db.query(User).filter(User.id == student_profile.user_id).first()
        else:
            user = db.query(User).filter(User.username == lower_id).first()
    elif expected_role == "user":
        user = (
            db.query(User)
            .filter(or_(User.email == lower_id, User.username == lower_id))
            .first()
        )
    elif expected_role == "admin":
        user = (
            db.query(User)
            .filter(or_(User.email == lower_id, User.username == lower_id))
            .first()
        )
    else:
        raise generic_error

    if not user:
        raise generic_error

    now = utc_now()
    if user.locked_until and normalize_dt(user.locked_until) > now:
        remaining = int((normalize_dt(user.locked_until) - now).total_seconds() // 60) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Account temporarily locked due to repeated failed attempts. Try again in {remaining} minute(s).",
        )

    if not verify_password(password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.LOGIN_MAX_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
            log_audit(
                db,
                action="ACCOUNT_LOCKED",
                category="Security",
                details=f"Account {user.username} locked after {user.failed_login_attempts} failed attempts.",
                target_user_id=user.id,
                ip_address=ip_address,
            )
        db.commit()
        raise generic_error

    # Verify role matches the requested login flow without leaking other roles
    if user.role != expected_role:
        raise generic_error

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is suspended. Please contact TREDA administration.",
        )

    if not user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before signing in.",
        )

    # Reset failed attempt counters on success
    user.failed_login_attempts = 0
    user.locked_until = None
    log_audit(
        db,
        action="LOGIN_SUCCESS",
        category="Security",
        details=f"{expected_role} login succeeded for {user.username}.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user


def consume_token(
    db: Session, *, raw_token: str, expected_types: Tuple[str, ...]
) -> AuthToken:
    token_hash = hash_token(raw_token.strip())
    record = (
        db.query(AuthToken)
        .filter(AuthToken.token_hash == token_hash, AuthToken.token_type.in_(expected_types))
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification or reset link.",
        )
    if record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This link has already been used.",
        )
    if normalize_dt(record.expires_at) <= utc_now():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This link has expired. Please request a new one.",
        )
    return record


def verify_email_token(db: Session, *, raw_token: str, ip_address: Optional[str]) -> Tuple[User, bool]:
    record = consume_token(
        db,
        raw_token=raw_token,
        expected_types=("email_verification", "account_activation", "admin_invite", "email_change"),
    )
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    if record.token_type == "email_change":
        # Serialize confirmation with replacement requests for this account.
        db.refresh(user, with_for_update=True)
        db.refresh(record, with_for_update=True)
        if record.used_at or not record.pending_email or normalize_dt(record.expires_at) <= utc_now():
            raise HTTPException(400, "This email change link is no longer valid.")
        if user.status != "active" or user.role not in ("student", "user"):
            raise HTTPException(403, "Email change unavailable.")
        user.email = record.pending_email
        record.pending_email = None
        db.query(AuthToken).filter(
            AuthToken.user_id == user.id, AuthToken.used_at.is_(None),
            AuthToken.token_type.in_(("email_change", "password_reset", "email_verification", "account_activation")),
        ).update({"used_at": utc_now()})
        log_audit(db, action="PROFILE_EMAIL_CHANGED", category="Profile",
                  details="Verified new email address.", actor_user_id=user.id,
                  target_user_id=user.id, ip_address=ip_address)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "Email already registered.") from exc
        return user, True

    record.used_at = utc_now()
    user.is_email_verified = True
    log_audit(
        db,
        action="EMAIL_VERIFIED",
        category="Security",
        details=f"Email verified for {user.email}.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user, False


def activate_provisioned_account(
    db: Session,
    *,
    raw_token: str,
    password: str,
    confirm_password: str,
    ip_address: Optional[str],
) -> User:
    if password != confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password and confirm password do not match.",
        )
    pw_err = validate_password_strength(password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    record = consume_token(
        db,
        raw_token=raw_token,
        expected_types=("account_activation", "admin_invite", "email_verification"),
    )
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    record.used_at = utc_now()
    user.password_hash = hash_password(password)
    user.is_email_verified = True
    user.failed_login_attempts = 0
    user.locked_until = None
    log_audit(
        db,
        action="ACCOUNT_ACTIVATED",
        category="Security",
        details=f"Provisioned {user.role} account {user.username} activated.",
        actor_user_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user


def find_or_create_google_community_user(
    db: Session,
    *,
    google_sub: str,
    email: str,
    full_name: str,
    email_verified_by_google: bool,
    avatar_url: Optional[str],
    ip_address: Optional[str],
) -> User:
    norm_email = email.strip().lower()

    # 1. Check existing OAuth link
    oauth = (
        db.query(OAuthAccount)
        .filter(OAuthAccount.provider == "google", OAuthAccount.provider_user_id == google_sub)
        .first()
    )
    if oauth:
        user = db.query(User).filter(User.id == oauth.user_id).first()
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked user not found.")
        if user.role != "user":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Google Sign-In is restricted to Community Users only.",
            )
        if user.status != "active":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended.")
        return user

    # 2. Check existing user by email
    existing_user = db.query(User).filter(User.email == norm_email).first()
    if existing_user:
        if existing_user.role != "user":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Student and Administrator accounts cannot sign in with Google.",
            )
        if existing_user.status != "active":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended.")
        if not email_verified_by_google:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your Google email must be verified to link an account.",
            )
        existing_user.is_email_verified = True
        db.add(
            OAuthAccount(
                user_id=existing_user.id,
                provider="google",
                provider_user_id=google_sub,
                provider_email=norm_email,
            )
        )
        log_audit(
            db,
            action="GOOGLE_OAUTH_LINKED",
            category="Security",
            details=f"Linked Google OAuth to existing user {existing_user.username}.",
            actor_user_id=existing_user.id,
            target_user_id=existing_user.id,
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(existing_user)
        return existing_user

    # 3. Create new Community User account
    if not email_verified_by_google:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google email address is not verified.",
        )

    base_username = norm_email.split("@")[0].replace("+", "_")[:40] or "learner"
    candidate = base_username
    suffix = 1
    while db.query(User).filter(User.username == candidate).first():
        candidate = f"{base_username}_{suffix}"
        suffix += 1

    new_user = User(
        full_name=(full_name or candidate).strip(),
        email=norm_email,
        username=candidate,
        password_hash=None,
        role="user",
        status="active",
        is_email_verified=True,
        terms_accepted_at=utc_now(),
    )
    db.add(new_user)
    db.flush()

    db.add(CommunityUserProfile(user_id=new_user.id, avatar_url=avatar_url))
    db.add(
        OAuthAccount(
            user_id=new_user.id,
            provider="google",
            provider_user_id=google_sub,
            provider_email=norm_email,
        )
    )
    log_audit(
        db,
        action="GOOGLE_OAUTH_REGISTERED",
        category="Security",
        details=f"Created Community User {candidate} via Google OAuth.",
        actor_user_id=new_user.id,
        target_user_id=new_user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(new_user)
    return new_user
