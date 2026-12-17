from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserProfileResponse(BaseModel):
    isFaculty: bool = False
    id: str
    name: str
    email: EmailStr
    username: str
    role: Literal["user", "student", "admin"]
    status: Literal["active", "suspended"]
    isEmailVerified: bool
    studentId: Optional[str] = None
    department: Optional[str] = None
    avatarUrl: Optional[str] = None
    programme: Optional[str] = None
    academicYear: Optional[str] = None
    currentSemester: Optional[str] = None
    phone: Optional[str] = None
    dateOfBirth: Optional[str] = None
    address: Optional[str] = None
    qualification: Optional[str] = None
    isSuperAdmin: Optional[bool] = None
    title: Optional[str] = None


class AuthSuccessResponse(BaseModel):
    success: bool = True
    message: str
    user: Optional[UserProfileResponse] = None
    csrfToken: Optional[str] = None
    expiresIn: Optional[int] = None


class MessageResponse(BaseModel):
    success: bool = True
    message: str
    emailDelivered: Optional[bool] = None


class TokenValidationResponse(BaseModel):
    valid: bool
    message: str


class RegisterRequest(BaseModel):
    fullName: str = Field(min_length=2, max_length=200)
    email: EmailStr
    mobile: str = Field(min_length=7, max_length=30)
    username: str = Field(min_length=3, max_length=100, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    confirmPassword: str = Field(min_length=8, max_length=128)
    captchaToken: str = Field(min_length=1)
    termsAccepted: bool


class UserLoginRequest(BaseModel):
    usernameOrEmail: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)
    captchaToken: str = Field(min_length=1)
    rememberMe: bool = False


class StudentLoginRequest(BaseModel):
    studentIdOrUsername: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)
    captchaToken: str = Field(min_length=1)
    rememberMe: bool = False


class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)
    captchaToken: str = Field(min_length=1)
    rememberMe: bool = False


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=10)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class ForgotPasswordRequest(BaseModel):
    emailOrUsername: str = Field(min_length=1, max_length=255)
    captchaToken: str = Field(min_length=1)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10)
    newPassword: str = Field(min_length=8, max_length=128)
    confirmPassword: str = Field(min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: str = Field(min_length=8, max_length=128)
    confirmPassword: str = Field(min_length=8, max_length=128)


class ActivateAccountRequest(BaseModel):
    token: str = Field(min_length=10)
    password: str = Field(min_length=8, max_length=128)
    confirmPassword: str = Field(min_length=8, max_length=128)


class GoogleCallbackRequest(BaseModel):
    code: str = Field(min_length=1)
    state: Optional[str] = None


class SessionInfoResponse(BaseModel):
    id: str
    rememberMe: bool
    ipAddress: Optional[str] = None
    userAgent: Optional[str] = None
    createdAt: datetime
    expiresAt: datetime
    isCurrent: bool


# ==================== ADMIN USER MANAGEMENT SCHEMAS ====================

class AdminUserListItem(BaseModel):
    isFaculty: bool = False
    id: str
    fullName: str
    email: EmailStr
    username: str
    role: Literal["student", "user", "admin"]
    identifier: str
    enrolledDetails: str
    status: Literal["active", "suspended"]
    isEmailVerified: bool
    isSuperAdmin: bool = False
    createdAt: str
    emailDelivered: Optional[bool] = None
    emailWarning: Optional[str] = None


class PaginatedUsersResponse(BaseModel):
    items: list[AdminUserListItem]
    total: int
    page: int
    pageSize: int


class CreateStudentRequest(BaseModel):
    fullName: str = Field(min_length=2, max_length=200)
    email: EmailStr
    username: str = Field(min_length=3, max_length=100, pattern=r"^[a-zA-Z0-9_.-]+$")
    studentId: str = Field(min_length=3, max_length=100)
    department: Optional[str] = "Department of Social Work"
    programme: Optional[str] = "Master of Social Work (MSW)"
    academicYear: Optional[str] = "2026–2028"
    currentSemester: Optional[str] = "Semester 1"
    mobile: Optional[str] = None


class InviteAdminRequest(BaseModel):
    isFaculty: bool = False
    fullName: str = Field(min_length=2, max_length=200)
    email: EmailStr
    username: str = Field(min_length=3, max_length=100, pattern=r"^[a-zA-Z0-9_.-]+$")
    title: Optional[str] = "Academic Coordinator"
    department: Optional[str] = "TREDA Administration"
    isSuperAdmin: bool = False


class UpdateUserStatusRequest(BaseModel):
    status: Literal["active", "suspended"]


class BulkRowError(BaseModel):
    rowNumber: int
    email: Optional[str] = None
    studentId: Optional[str] = None
    error: str


class BulkImportSummaryResponse(BaseModel):
    dryRun: bool
    totalRows: int
    validRows: int
    createdCount: int
    errorCount: int
    errors: list[BulkRowError]
    emailSentCount: int = 0
    emailFailedCount: int = 0
    emailWarning: Optional[str] = None
