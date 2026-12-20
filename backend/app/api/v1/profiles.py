"""Learner contact details, official corrections and profile history."""

from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, rate_limit_dependency, require_admin_csrf, require_role, require_role_csrf
from app.core.config import Settings, get_settings
from app.core.security import verify_password
from app.db.session import get_db
from app.models.user import AuthAuditLog, CommunityUserProfile, User
from app.schemas.auth import AuthSuccessResponse
from app.services.auth_service import build_user_profile, issue_auth_token, log_audit
from app.services.email_service import EmailService

router = APIRouter(tags=["Learner profiles"])


class ProfileEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    phone: str = Field(default="", max_length=30, pattern=r"^(?:\+?[0-9][0-9 ()-]*)?$")
    address: str = Field(default="", max_length=500)
    name: str = Field(default="", min_length=2, max_length=200, pattern=r"^[^<>\r\n]+$")
    qualification: str = Field(default="", max_length=255)
    dateOfBirth: str = ""
    department: str = Field(default="", max_length=200)
    studentId: str = Field(default="", min_length=3, max_length=100, pattern=r"^[a-zA-Z0-9_./-]+$")

    @field_validator("phone")
    @classmethod
    def valid_phone(cls, value):
        if value and not 7 <= sum(c.isdigit() for c in value) <= 15:
            raise ValueError("Enter a phone number with 7 to 15 digits.")
        return value

    @field_validator("dateOfBirth")
    @classmethod
    def valid_birth_date(cls, value):
        if value:
            parsed = date.fromisoformat(value)
            if parsed > date.today():
                raise ValueError("Date of birth cannot be in the future.")
            return parsed.isoformat()
        return value


class PersonalEdit(ProfileEdit):
    email: EmailStr | None = None
    currentPassword: SecretStr | None = None


def learner(db, user_id, *, lock=False):
    query = select(User).where(User.id == user_id, User.role.in_(("user", "student")))
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    user = db.scalar(query)
    if not user:
        raise HTTPException(404, "Learner not found.")
    return user


def save_fields(db, user, actor, payload, request):
    fields = payload.model_dump(exclude_unset=True, exclude={"email", "currentPassword"})
    allowed = {"phone", "address"}
    if user.role == "user":
        allowed.update(("name", "dateOfBirth", "qualification"))
        if not user.community_profile:
            user.community_profile = CommunityUserProfile()
        profile = user.community_profile
    else:
        profile = user.student_profile
        if not profile:
            raise HTTPException(409, "Student record missing. Contact the administrator.")
        if actor.role == "admin":
            allowed.update(("name", "studentId", "department", "dateOfBirth"))
    if fields.keys() - allowed:
        raise HTTPException(403, "You cannot change these profile fields.")
    if "studentId" in fields:
        fields["studentId"] = fields["studentId"].upper()
        if db.scalar(select(User.id).where(User.id != user.id, User.role == "student",
                                           func.lower(User.username) == fields["studentId"].lower())):
            raise HTTPException(409, "Student ID conflicts with another login.")
    changed = []
    for key, value in fields.items():
        target = user if key in ("phone", "name") else profile
        attr = {"phone": "mobile", "name": "full_name", "dateOfBirth": "date_of_birth",
                "studentId": "student_id"}.get(key, key)
        if getattr(target, attr) != (value or None):
            setattr(target, attr, value or None)
            changed.append(key)
    if changed:
        log_audit(db, action="PROFILE_UPDATED", category="Profile", actor_user_id=actor.id,
                  target_user_id=user.id, ip_address=get_client_ip(request),
                  details="Updated " + ", ".join(changed) + ".")
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "This student ID is already registered.") from exc


@router.patch("/auth/me", response_model=AuthSuccessResponse,
              dependencies=[Depends(rate_limit_dependency("profile_edit"))])
async def edit_my_profile(payload: PersonalEdit, request: Request,
                          session=Depends(require_role_csrf("student", "user")),
                          db: Session = Depends(get_db), settings: Settings = Depends(get_settings)):
    user = learner(db, session[1].id, lock=True)
    message = "Profile saved."
    email = payload.email.lower() if payload.email else None
    token = None
    if email and email != user.email.lower():
        if not user.password_hash:
            raise HTTPException(400, "Set a password using Forgot Password before changing email.")
        if not payload.currentPassword or not verify_password(payload.currentPassword.get_secret_value(), user.password_hash):
            raise HTTPException(403, "Enter your current password to change your email.")
        if db.scalar(select(User.id).where(func.lower(User.email) == email)):
            raise HTTPException(409, "Email already registered.")
        token = issue_auth_token(db, user=user, token_type="email_change", pending_email=email,
                                 expires_delta=timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS))
        log_audit(db, action="PROFILE_EMAIL_REQUESTED", category="Profile", actor_user_id=user.id,
                  target_user_id=user.id, details="Requested email verification.", ip_address=get_client_ip(request))
    save_fields(db, user, user, payload, request)
    if token:
        try:
            result = await EmailService(settings).send_verification_email(
                to_email=email, full_name="TREDA learner", token=token)
        except Exception as exc:
            db.rollback()
            raise HTTPException(502, "Verification email failed. Changes were not saved.") from exc
        if not result.delivered and not result.saved_locally:
            db.rollback()
            raise HTTPException(502, "Verification email failed. Changes were not saved.")
        destination = "the development email folder" if result.provider == "console_file" else "your new inbox"
        message = f"Profile saved. Open the link in {destination} to confirm your new email. Your current email remains active until then."
    db.commit()
    return AuthSuccessResponse(message=message, user=build_user_profile(user))


@router.get("/admin/users/{user_id}/profile")
def view_profile(user_id: UUID, session=Depends(require_role("admin")), db: Session = Depends(get_db)):
    user = learner(db, user_id)
    history = db.execute(select(AuthAuditLog, User.username)
                         .outerjoin(User, User.id == AuthAuditLog.actor_user_id)
                         .where(AuthAuditLog.target_user_id == user.id, AuthAuditLog.category == "Profile")
                         .order_by(AuthAuditLog.created_at.desc()).limit(50))
    return {"user": build_user_profile(user),
            "history": [{"at": row.created_at, "actor": actor, "details": row.details} for row, actor in history]}


@router.patch("/admin/users/{user_id}/profile", response_model=AuthSuccessResponse)
def correct_profile(user_id: UUID, payload: ProfileEdit, request: Request,
                    session=Depends(require_admin_csrf), db: Session = Depends(get_db)):
    user = learner(db, user_id, lock=True)
    save_fields(db, user, session[1], payload, request)
    db.commit()
    return AuthSuccessResponse(message="Profile saved.", user=build_user_profile(user))
