from datetime import timedelta
from typing import Optional, Tuple
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_admin_csrf, require_role
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User, UserSession
from app.schemas.auth import (
    AdminUserListItem,
    BulkImportSummaryResponse,
    CreateStudentRequest,
    InviteAdminRequest,
    MessageResponse,
    PaginatedUsersResponse,
    UpdateUserStatusRequest,
)
from app.services.admin_user_service import (
    _to_admin_user_item,
    invite_admin_account,
    list_users_paginated,
    parse_and_import_students,
    provision_student_account,
    update_user_status,
)
from app.services.auth_service import issue_auth_token, log_audit
from app.services.email_service import EmailService

router = APIRouter(prefix="/admin/users", tags=["Admin User Management"])


@router.get("", response_model=PaginatedUsersResponse)
def admin_list_users(
    role: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    return list_users_paginated(db, role=role, search=search, page=page, page_size=page_size)


@router.get("/{user_id}", response_model=AdminUserListItem)
def admin_get_user(
    user_id: uuid.UUID,
    _: Tuple[UserSession, User] = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return _to_admin_user_item(user)


def _student_details(student: User) -> dict[str, str | None]:
    profile = student.student_profile
    if not profile:
        return {}
    programmes = sorted({entry.programme.name for entry in profile.academic_enrolments
                         if entry.status == "active" and entry.programme})
    return {"student_id": profile.student_id, "course_name": ", ".join(programmes) or profile.programme}


@router.post("/students", response_model=AdminUserListItem, status_code=status.HTTP_201_CREATED)
async def admin_create_student(
    payload: CreateStudentRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, actor = session_and_user
    student, raw_token = provision_student_account(
        db,
        payload=payload,
        actor=actor,
        ip_address=get_client_ip(request),
        settings=settings,
    )
    email_service = EmailService(settings)
    dispatch = await email_service.send_account_activation_email(
        to_email=student.email,
        full_name=student.full_name,
        role="student",
        token=raw_token,
        **_student_details(student),
    )
    item = _to_admin_user_item(student)
    item.emailDelivered = dispatch.delivered
    if not dispatch.delivered:
        item.emailWarning = (
            f"Student account created. No activation email was sent. {dispatch.detail} "
            "Use Resend Invite after email delivery is configured."
        )
        log_audit(
            db,
            action="EMAIL_DELIVERY_FAILED",
            category="Security",
            details=f"Activation email failed for student {student.email} via {dispatch.provider}.",
            actor_user_id=actor.id,
            target_user_id=student.id,
            ip_address=get_client_ip(request),
        )
        db.commit()
    return item


@router.post("/students/bulk-import", response_model=BulkImportSummaryResponse)
async def admin_bulk_import_students(
    request: Request,
    file: UploadFile = File(...),
    dry_run: bool = Query(default=True),
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, actor = session_and_user
    summary, created_pairs = await parse_and_import_students(
        db,
        file=file,
        dry_run=dry_run,
        actor=actor,
        ip_address=get_client_ip(request),
    )
    if not dry_run and created_pairs:
        email_service = EmailService(settings)
        sent_count = 0
        failed_count = 0
        for student, token in created_pairs:
            dispatch = await email_service.send_account_activation_email(
                to_email=student.email,
                full_name=student.full_name,
                role="student",
                token=token,
                **_student_details(student),
            )
            if dispatch.delivered:
                sent_count += 1
            else:
                failed_count += 1
        summary.emailSentCount = sent_count
        summary.emailFailedCount = failed_count
        if failed_count > 0:
            summary.emailWarning = (
                f"{failed_count} of {len(created_pairs)} activation email(s) failed to send. "
                "Accounts were created. Check the email provider configuration, then use Resend Invite."
            )
            log_audit(
                db,
                action="BULK_EMAIL_DELIVERY_PARTIAL_FAILURE",
                category="Security",
                details=f"Bulk import sent {sent_count} emails, failed {failed_count} emails.",
                actor_user_id=actor.id,
                ip_address=get_client_ip(request),
            )
            db.commit()
    return summary


@router.post("/admins", response_model=AdminUserListItem, status_code=status.HTTP_201_CREATED)
async def admin_invite_administrator(
    payload: InviteAdminRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, actor = session_and_user
    admin_user, raw_token = invite_admin_account(
        db,
        payload=payload,
        actor=actor,
        ip_address=get_client_ip(request),
    )
    email_service = EmailService(settings)
    dispatch = await email_service.send_account_activation_email(
        to_email=admin_user.email,
        full_name=admin_user.full_name,
        role="admin",
        token=raw_token,
    )
    item = _to_admin_user_item(admin_user)
    item.emailDelivered = dispatch.delivered
    if not dispatch.delivered:
        item.emailWarning = (
            f"Administrator account was created, but invitation email could not be delivered ({dispatch.detail}). "
            "Use Resend Activation once email delivery is available."
        )
        log_audit(
            db,
            action="EMAIL_DELIVERY_FAILED",
            category="Security",
            details=f"Invitation email failed for admin {admin_user.email} via {dispatch.provider}.",
            actor_user_id=actor.id,
            target_user_id=admin_user.id,
            ip_address=get_client_ip(request),
        )
        db.commit()
    return item


@router.patch("/{user_id}/status", response_model=AdminUserListItem)
def admin_update_status(
    user_id: uuid.UUID,
    payload: UpdateUserStatusRequest,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
):
    _, actor = session_and_user
    updated = update_user_status(
        db,
        target_user_id=user_id,
        new_status=payload.status,
        actor=actor,
        ip_address=get_client_ip(request),
    )
    return _to_admin_user_item(updated)


@router.post("/{user_id}/reset-password", response_model=MessageResponse)
async def admin_initiate_password_reset(
    user_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, actor = session_and_user
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    raw_token = issue_auth_token(
        db,
        user=target,
        token_type="password_reset",
        expires_delta=timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
    )
    log_audit(
        db,
        action="ADMIN_TRIGGERED_PASSWORD_RESET",
        category="Security",
        details=f"Admin {actor.username} initiated password reset for {target.username}.",
        actor_user_id=actor.id,
        target_user_id=target.id,
        ip_address=get_client_ip(request),
    )
    db.commit()

    email_service = EmailService(settings)
    dispatch = await email_service.send_password_reset_email(
        to_email=target.email,
        full_name=target.full_name,
        role=target.role,
        token=raw_token,
    )
    detail = (
        f"Password reset link dispatched to {target.email}."
        if dispatch.delivered
        else f"Password reset token created, but email delivery failed ({dispatch.detail})."
    )
    return MessageResponse(success=dispatch.delivered, message=detail, emailDelivered=dispatch.delivered)


@router.post("/{user_id}/resend-activation", response_model=MessageResponse)
async def admin_resend_activation(
    user_id: uuid.UUID,
    request: Request,
    session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _, actor = session_and_user
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account is already verified and activated.",
        )

    token_type = "admin_invite" if target.role == "admin" else "account_activation"
    expires = timedelta(hours=48) if target.role == "admin" else timedelta(hours=72)
    raw_token = issue_auth_token(
        db,
        user=target,
        token_type=token_type,
        expires_delta=expires,
    )
    db.flush()
    dispatch = await EmailService(settings).send_account_activation_email(
        to_email=target.email, full_name=target.full_name, role=target.role, token=raw_token,
        **(_student_details(target) if target.role == "student" else {}),
    )
    if not dispatch.delivered and not dispatch.saved_locally:
        # Token replacement invalidates the previous link in this same transaction.
        db.rollback()
        return MessageResponse(success=False, emailDelivered=False,
                               message=f"No invitation sent. {dispatch.detail} The previous link was not replaced.")
    log_audit(
        db,
        action="ADMIN_RESENT_ACTIVATION" if dispatch.delivered else "ADMIN_SAVED_LOCAL_ACTIVATION",
        category="Security",
        details=f"Admin {actor.username} re-issued {token_type} link for {target.email}.",
        actor_user_id=actor.id,
        target_user_id=target.id,
        ip_address=get_client_ip(request),
    )
    db.commit()

    if dispatch.saved_locally:
        return MessageResponse(success=False, emailDelivered=False,
                               message=f"No invitation sent. {dispatch.detail} Use the latest local link for testing.")
    return MessageResponse(
        success=True,
        emailDelivered=True,
        message=f"Activation link re-sent to {target.email}.",
    )
