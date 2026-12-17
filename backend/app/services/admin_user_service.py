import csv
import io
import uuid
from datetime import timedelta
from typing import Optional, Tuple

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.user import AdminProfile, StudentProfile, User
from app.schemas.auth import (
    AdminUserListItem,
    BulkImportSummaryResponse,
    BulkRowError,
    CreateStudentRequest,
    InviteAdminRequest,
    PaginatedUsersResponse,
)
from app.services.auth_service import issue_auth_token, log_audit, revoke_all_user_sessions


def _to_admin_user_item(user: User) -> AdminUserListItem:
    identifier = user.username
    enrolled_details = "Community Learner"
    is_super_admin = False

    if user.role == "student" and user.student_profile:
        identifier = user.student_profile.student_id
        prog = user.student_profile.programme or "Academic Programme"
        sem = user.student_profile.current_semester or ""
        dept = user.student_profile.department or ""
        enrolled_details = " • ".join(p for p in [f"{prog} ({sem})".strip(), dept] if p)
    elif user.role == "admin" and user.admin_profile:
        is_super_admin = user.admin_profile.is_super_admin
        enrolled_details = user.admin_profile.title or user.admin_profile.department or "TREDA Administrator"
    elif user.role == "user" and user.community_profile:
        enrolled_details = user.community_profile.qualification or "Community Public Learner"

    return AdminUserListItem(
        id=str(user.id),
        fullName=user.full_name,
        email=user.email,
        username=user.username,
        role=user.role,  # type: ignore[arg-type]
        identifier=identifier,
        enrolledDetails=enrolled_details,
        status=user.status,  # type: ignore[arg-type]
        isEmailVerified=user.is_email_verified,
        isFaculty=bool(user.admin_profile and user.admin_profile.is_faculty),
        isSuperAdmin=is_super_admin,
        createdAt=user.created_at.strftime("%Y-%m-%d"),
    )


def list_users_paginated(
    db: Session,
    *,
    role: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedUsersResponse:
    query = db.query(User).outerjoin(StudentProfile, User.id == StudentProfile.user_id)

    if role and role in ("student", "user", "admin"):
        query = query.filter(User.role == role)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                User.full_name.ilike(term),
                User.email.ilike(term),
                User.username.ilike(term),
                StudentProfile.student_id.ilike(term),
            )
        )

    total = query.count()
    users = (
        query.order_by(User.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PaginatedUsersResponse(
        items=[_to_admin_user_item(u) for u in users],
        total=total,
        page=page,
        pageSize=page_size,
    )


def provision_student_account(
    db: Session,
    *,
    payload: CreateStudentRequest,
    actor: User,
    ip_address: Optional[str],
    settings: Settings,
) -> Tuple[User, str]:
    norm_email = payload.email.strip().lower()
    norm_username = payload.username.strip().lower()
    norm_student_id = payload.studentId.strip().upper()

    if db.query(User).filter(User.email == norm_email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")
    if db.query(User).filter(User.username == norm_username).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken.")
    if db.query(StudentProfile).filter(StudentProfile.student_id == norm_student_id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Student ID already exists.")

    student = User(
        full_name=payload.fullName.strip(),
        email=norm_email,
        username=norm_username,
        mobile=payload.mobile.strip() if payload.mobile else None,
        password_hash=None,  # Student sets their own password via activation link
        role="student",
        status="active",
        is_email_verified=False,
    )
    db.add(student)
    db.flush()

    db.add(
        StudentProfile(
            user_id=student.id,
            student_id=norm_student_id,
            department=payload.department,
            programme=payload.programme,
            academic_year=payload.academicYear,
            current_semester=payload.currentSemester,
        )
    )

    raw_token = issue_auth_token(
        db,
        user=student,
        token_type="account_activation",
        expires_delta=timedelta(hours=72),
    )
    log_audit(
        db,
        action="STUDENT_PROVISIONED",
        category="Security",
        details=f"Admin {actor.username} provisioned student {norm_student_id} ({norm_email}).",
        actor_user_id=actor.id,
        target_user_id=student.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(student)
    return student, raw_token


def invite_admin_account(
    db: Session,
    *,
    payload: InviteAdminRequest,
    actor: User,
    ip_address: Optional[str],
) -> Tuple[User, str]:
    if payload.isFaculty and payload.isSuperAdmin:
        raise HTTPException(422, "Faculty accounts cannot have administrator privileges.")
    if payload.isFaculty and (not actor.admin_profile or not actor.admin_profile.is_super_admin):
        raise HTTPException(403, "Only a Super Administrator can invite faculty.")
    if payload.isSuperAdmin and (not actor.admin_profile or not actor.admin_profile.is_super_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Super Administrator can invite another Super Administrator.",
        )

    norm_email = payload.email.strip().lower()
    norm_username = payload.username.strip().lower()

    if db.query(User).filter(User.email == norm_email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")
    if db.query(User).filter(User.username == norm_username).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken.")

    admin_user = User(
        full_name=payload.fullName.strip(),
        email=norm_email,
        username=norm_username,
        password_hash=None,
        role="admin",
        status="active",
        is_email_verified=False,
    )
    db.add(admin_user)
    db.flush()

    db.add(
        AdminProfile(
            user_id=admin_user.id,
            is_super_admin=payload.isSuperAdmin,
            is_faculty=payload.isFaculty,
            title=payload.title,
            department=payload.department,
            invited_by_id=actor.id,
        )
    )
    raw_token = issue_auth_token(
        db,
        user=admin_user,
        token_type="admin_invite",
        expires_delta=timedelta(hours=48),
    )
    log_audit(
        db,
        action="FACULTY_INVITED" if payload.isFaculty else "ADMIN_INVITED",
        category="Security",
        details=f"Admin {actor.username} invited {norm_username} (super={payload.isSuperAdmin}).",
        actor_user_id=actor.id,
        target_user_id=admin_user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(admin_user)
    return admin_user, raw_token


def update_user_status(
    db: Session,
    *,
    target_user_id: uuid.UUID,
    new_status: str,
    actor: User,
    ip_address: Optional[str],
) -> User:
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if target.id == actor.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend or deactivate your own administrator account.",
        )

    if target.role == "admin":
        actor_is_super = bool(actor.admin_profile and actor.admin_profile.is_super_admin)
        if not actor_is_super:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Super Administrator can suspend or reactivate administrator accounts.",
            )

    target.status = new_status
    if new_status == "suspended":
        revoke_all_user_sessions(db, target.id)

    log_audit(
        db,
        action=f"USER_{new_status.upper()}",
        category="Security",
        details=f"Admin {actor.username} set status of {target.username} to {new_status}.",
        actor_user_id=actor.id,
        target_user_id=target.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(target)
    return target


async def parse_and_import_students(
    db: Session,
    *,
    file: UploadFile,
    dry_run: bool,
    actor: User,
    ip_address: Optional[str],
) -> Tuple[BulkImportSummaryResponse, list[Tuple[User, str]]]:
    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File exceeds 5 MB limit.")

    rows: list[dict[str, str]] = []
    if filename.endswith(".csv"):
        text = raw_bytes.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        rows = [{(k or "").strip().lower(): (v or "").strip() for k, v in r.items()} for r in reader]
    elif filename.endswith(".xlsx"):
        from openpyxl import load_workbook

        wb = load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        ws = wb.active
        iter_rows = ws.iter_rows(values_only=True)
        try:
            headers = [str(h or "").strip().lower() for h in next(iter_rows)]
        except StopIteration:
            headers = []
        for row_vals in iter_rows:
            row_dict = {
                headers[i]: str(row_vals[i] or "").strip()
                for i in range(min(len(headers), len(row_vals)))
                if headers[i]
            }
            if any(row_dict.values()):
                rows.append(row_dict)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload a .csv or .xlsx file.",
        )

    required_cols = {"full_name", "email", "username", "student_id"}
    if not rows:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file contains no data rows.")
    missing_cols = required_cols - set(rows[0].keys())
    if missing_cols:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required columns: {', '.join(sorted(missing_cols))}",
        )

    errors: list[BulkRowError] = []
    valid_records: list[dict[str, str]] = []
    seen_emails: set[str] = set()
    seen_usernames: set[str] = set()
    seen_student_ids: set[str] = set()

    for idx, row in enumerate(rows, start=2):
        full_name = row.get("full_name", "").strip()
        email = row.get("email", "").strip().lower()
        username = row.get("username", "").strip().lower()
        student_id = row.get("student_id", "").strip().upper()

        if not full_name or not email or not username or not student_id:
            errors.append(BulkRowError(rowNumber=idx, email=email, studentId=student_id, error="Missing required field(s)."))
            continue
        if "@" not in email or "." not in email.split("@")[-1]:
            errors.append(BulkRowError(rowNumber=idx, email=email, studentId=student_id, error="Invalid email format."))
            continue
        if email in seen_emails or db.query(User).filter(User.email == email).first():
            errors.append(BulkRowError(rowNumber=idx, email=email, studentId=student_id, error="Duplicate email address."))
            continue
        if username in seen_usernames or db.query(User).filter(User.username == username).first():
            errors.append(BulkRowError(rowNumber=idx, email=email, studentId=student_id, error="Duplicate username."))
            continue
        if student_id in seen_student_ids or db.query(StudentProfile).filter(StudentProfile.student_id == student_id).first():
            errors.append(BulkRowError(rowNumber=idx, email=email, studentId=student_id, error="Duplicate student_id."))
            continue

        seen_emails.add(email)
        seen_usernames.add(username)
        seen_student_ids.add(student_id)
        valid_records.append(row)

    created_pairs: list[Tuple[User, str]] = []
    if not dry_run and valid_records:
        for rec in valid_records:
            student = User(
                full_name=rec["full_name"],
                email=rec["email"].lower(),
                username=rec["username"].lower(),
                mobile=rec.get("mobile") or None,
                password_hash=None,
                role="student",
                status="active",
                is_email_verified=False,
            )
            db.add(student)
            db.flush()
            db.add(
                StudentProfile(
                    user_id=student.id,
                    student_id=rec["student_id"].upper(),
                    department=rec.get("department") or "Department of Social Work",
                    programme=rec.get("programme") or "Master of Social Work (MSW)",
                    academic_year=rec.get("academic_year") or "2026–2028",
                    current_semester=rec.get("current_semester") or "Semester 1",
                )
            )
            token = issue_auth_token(
                db,
                user=student,
                token_type="account_activation",
                expires_delta=timedelta(hours=72),
            )
            created_pairs.append((student, token))

        log_audit(
            db,
            action="BULK_STUDENT_IMPORT",
            category="Security",
            details=f"Admin {actor.username} imported {len(created_pairs)} students ({len(errors)} errors).",
            actor_user_id=actor.id,
            ip_address=ip_address,
        )
        db.commit()

    return (
        BulkImportSummaryResponse(
            dryRun=dry_run,
            totalRows=len(rows),
            validRows=len(valid_records),
            createdCount=len(created_pairs),
            errorCount=len(errors),
            errors=errors,
        ),
        created_pairs,
    )
