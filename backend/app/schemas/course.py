from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import AwareDatetime, BaseModel, Field


# ==================== CATEGORIES ====================


class CourseCategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    slug: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = None
    imageUrl: Optional[str] = Field(default=None, max_length=500)
    isActive: bool = True
    sortOrder: int = Field(default=1, ge=1)


class CourseCategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = None
    imageUrl: Optional[str] = Field(default=None, max_length=500)
    isActive: Optional[bool] = None
    sortOrder: Optional[int] = Field(default=None, ge=1)


class CourseCategoryResponse(BaseModel):
    id: str
    name: str
    slug: str
    description: Optional[str] = None
    imageUrl: Optional[str] = None
    isActive: bool
    sortOrder: int
    createdAt: datetime
    updatedAt: datetime


# ==================== INSTRUCTORS ====================


class CourseInstructorAssignRequest(BaseModel):
    instructorUserId: Optional[str] = None
    displayName: str = Field(min_length=2, max_length=200)
    designation: Optional[str] = Field(default=None, max_length=200)
    organization: Optional[str] = Field(default=None, max_length=200)
    bio: Optional[str] = None
    avatarUrl: Optional[str] = Field(default=None, max_length=500)
    isPrimary: bool = False


class CourseInstructorResponse(BaseModel):
    id: str
    courseId: str
    instructorUserId: Optional[str] = None
    displayName: str
    designation: Optional[str] = None
    organization: Optional[str] = None
    bio: Optional[str] = None
    avatarUrl: Optional[str] = None
    isPrimary: bool
    createdAt: datetime


# ==================== LESSON MATERIALS ====================


class LessonMaterialCreate(BaseModel):
    materialType: Literal["video", "document", "link"]
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    fileUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["local", "bunny", "youtube", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    requiredReadingSeconds: Optional[int] = Field(default=None, ge=1, le=14400)
    fileType: Optional[str] = Field(default=None, max_length=30)
    fileSize: Optional[str] = Field(default=None, max_length=50)
    languageCode: str = Field(default="en", min_length=2, max_length=16)
    keyTakeaways: Optional[list[str]] = None
    metadataJson: Optional[dict[str, Any]] = None
    sortOrder: int = Field(default=1, ge=1)
    isPublished: bool = True


class LessonMaterialUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    fileUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["local", "bunny", "youtube", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    requiredReadingSeconds: Optional[int] = Field(default=None, ge=1, le=14400)
    clearRequiredReadingSeconds: bool = False
    fileType: Optional[str] = Field(default=None, max_length=30)
    fileSize: Optional[str] = Field(default=None, max_length=50)
    languageCode: Optional[str] = Field(default=None, min_length=2, max_length=16)
    keyTakeaways: Optional[list[str]] = None
    metadataJson: Optional[dict[str, Any]] = None
    sortOrder: Optional[int] = Field(default=None, ge=1)
    isPublished: Optional[bool] = None


class LessonMaterialResponse(BaseModel):
    id: str
    lessonId: str
    materialType: Literal["video", "document", "link"]
    title: str
    description: Optional[str] = None
    fileUrl: Optional[str] = None
    videoProvider: Optional[str] = None
    bunnyVideoId: Optional[str] = None
    durationSeconds: Optional[int] = None
    requiredReadingSeconds: Optional[int] = None
    effectiveRequiredReadingSeconds: Optional[int] = None
    readingDurationSource: Literal["document_override", "course_default", "unconfigured"] = "unconfigured"
    contentVersion: int = 1
    fileType: Optional[str] = None
    fileSize: Optional[str] = None
    storageProvider: Optional[str] = None
    originalFilename: Optional[str] = None
    mimeType: Optional[str] = None
    fileSizeBytes: Optional[int] = None
    languageCode: str
    keyTakeaways: list[str] = []
    metadataJson: dict[str, Any] = {}
    sortOrder: int
    isPublished: bool
    createdAt: datetime


# ==================== MODULES & LESSONS ====================


class CourseLessonCreate(BaseModel):
    allowForwardSeek: bool = False
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    lessonType: Literal["video", "document", "text", "external_resource"] = "video"
    sequenceOrder: Optional[int] = Field(default=None, ge=1)
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    contentText: Optional[str] = None
    resourceUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["local", "bunny", "youtube", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    videoResolution: Optional[str] = Field(default=None, max_length=40)
    isTranscoded: bool = False
    keyTakeaways: Optional[list[str]] = None
    isPublished: bool = True


class CourseLessonUpdate(BaseModel):
    allowForwardSeek: Optional[bool] = None
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    lessonType: Optional[Literal["video", "document", "text", "external_resource"]] = None
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    contentText: Optional[str] = None
    resourceUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["local", "bunny", "youtube", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    videoResolution: Optional[str] = Field(default=None, max_length=40)
    isTranscoded: Optional[bool] = None
    keyTakeaways: Optional[list[str]] = None
    isPublished: Optional[bool] = None


class ReorderIdsRequest(BaseModel):
    orderedIds: list[str] = Field(min_length=1)


class CourseLessonResponse(BaseModel):
    allowForwardSeek: bool = False
    id: str
    moduleId: str
    title: str
    description: Optional[str] = None
    lessonType: Literal["video", "document", "text", "external_resource"]
    sequenceOrder: int
    durationSeconds: Optional[int] = None
    contentText: Optional[str] = None
    resourceUrl: Optional[str] = None
    videoProvider: Optional[str] = None
    bunnyVideoId: Optional[str] = None
    videoMimeType: Optional[str] = None
    videoFileSizeBytes: Optional[int] = None
    videoUploadStatus: str = "none"
    videoProcessingStatus: str = "unconfigured"
    videoActive: bool = True
    videoResolution: Optional[str] = None
    isTranscoded: bool
    keyTakeaways: list[str] = []
    isPublished: bool
    materials: list[LessonMaterialResponse] = []
    createdAt: datetime
    updatedAt: datetime


class CourseModuleCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    sequenceOrder: Optional[int] = Field(default=None, ge=1)
    estimatedMinutes: Optional[int] = Field(default=None, ge=0)
    isPublished: bool = True


class CourseModuleUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    estimatedMinutes: Optional[int] = Field(default=None, ge=0)
    isPublished: Optional[bool] = None


class CourseModuleResponse(BaseModel):
    id: str
    courseId: str
    title: str
    description: Optional[str] = None
    sequenceOrder: int
    estimatedMinutes: Optional[int] = None
    isPublished: bool
    lessons: list[CourseLessonResponse] = []
    createdAt: datetime
    updatedAt: datetime


# ==================== COURSES ====================


class CourseCreate(BaseModel):
    categoryId: str
    title: str = Field(min_length=2, max_length=255)
    slug: Optional[str] = Field(default=None, min_length=2, max_length=255)
    courseCode: Optional[str] = Field(default=None, max_length=50)
    shortDescription: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = None
    summary: Optional[str] = None
    thumbnailUrl: Optional[str] = Field(default=None, max_length=500)
    language: str = Field(default="English", min_length=2, max_length=60)
    supportedLanguages: Optional[list[str]] = None
    difficultyLevel: Literal["Beginner", "Intermediate", "Advanced"] = "Beginner"
    estimatedHours: int = Field(default=10, ge=0, le=2000)
    defaultDocReadingSeconds: Optional[int] = Field(default=None, ge=1, le=14400)
    accessEndsAt: AwareDatetime | None = None
    accessDays: int | None = Field(default=None, ge=1, le=3650)
    courseType: str = Field(default="certification", min_length=2, max_length=40)
    price: int = Field(default=0, ge=0)
    isFree: bool = True
    allowStudents: bool = True
    allowCommunityUsers: bool = True
    learningOutcomes: Optional[list[str]] = None
    prerequisites: Optional[list[str]] = None
    primaryInstructor: Optional[CourseInstructorAssignRequest] = None


class CourseUpdate(BaseModel):
    categoryId: Optional[str] = None
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    courseCode: Optional[str] = Field(default=None, max_length=50)
    shortDescription: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = None
    summary: Optional[str] = None
    thumbnailUrl: Optional[str] = Field(default=None, max_length=500)
    language: Optional[str] = Field(default=None, min_length=2, max_length=60)
    supportedLanguages: Optional[list[str]] = None
    difficultyLevel: Optional[Literal["Beginner", "Intermediate", "Advanced"]] = None
    estimatedHours: Optional[int] = Field(default=None, ge=0, le=2000)
    defaultDocReadingSeconds: Optional[int] = Field(default=None, ge=1, le=14400)
    accessEndsAt: AwareDatetime | None = None
    accessDays: int | None = Field(default=None, ge=1, le=3650)
    clearDefaultDocReadingSeconds: bool = False
    courseType: Optional[str] = Field(default=None, min_length=2, max_length=40)
    price: Optional[int] = Field(default=None, ge=0)
    isFree: Optional[bool] = None
    allowStudents: Optional[bool] = None
    allowCommunityUsers: Optional[bool] = None
    learningOutcomes: Optional[list[str]] = None
    prerequisites: Optional[list[str]] = None


class CourseResponse(BaseModel):
    id: str
    categoryId: str
    categoryName: str
    title: str
    slug: str
    courseCode: Optional[str] = None
    shortDescription: Optional[str] = None
    description: Optional[str] = None
    summary: Optional[str] = None
    thumbnailUrl: Optional[str] = None
    language: str
    supportedLanguages: list[str] = []
    difficultyLevel: Literal["Beginner", "Intermediate", "Advanced"]
    estimatedHours: int
    defaultDocReadingSeconds: Optional[int] = None
    accessEndsAt: datetime | None = None
    accessDays: int | None = None
    courseType: str
    price: int
    isFree: bool
    allowStudents: bool
    allowCommunityUsers: bool
    status: Literal["draft", "published", "archived"]
    learningOutcomes: list[str] = []
    prerequisites: list[str] = []
    instructors: list[CourseInstructorResponse] = []
    modulesCount: int = 0
    enrolledCount: int = 0
    completedCount: int = 0
    averageCompletionSeconds: Optional[int] = None
    createdAt: datetime
    updatedAt: datetime


class CourseDetailResponse(CourseResponse):
    modules: list[CourseModuleResponse] = []


class PaginatedCoursesResponse(BaseModel):
    items: list[CourseResponse]
    total: int
    page: int
    pageSize: int


# ==================== ENROLMENTS & LEARNER VIEWS ====================


class CourseEnrolmentResponse(BaseModel):
    id: str
    userId: str
    userName: Optional[str] = None
    userEmail: Optional[str] = None
    courseId: str
    courseTitle: str
    courseSlug: str
    status: Literal["active", "completed", "cancelled", "suspended"]
    enrolledAt: datetime
    completedAt: Optional[datetime] = None
    cancelledAt: Optional[datetime] = None
    progressPercentage: float = 0.0
    completedActivities: int = 0
    totalActivities: int = 0
    isCompleted: bool = False
    accessDeadline: datetime | None = None
    accessExpired: bool = False


class LearnerLessonSummaryResponse(BaseModel):
    id: str
    moduleId: str
    title: str
    description: Optional[str] = None
    lessonType: Literal["video", "document", "text", "external_resource"]
    sequenceOrder: int
    durationSeconds: Optional[int] = None
    videoProvider: Optional[str] = None
    bunnyVideoId: Optional[str] = None
    videoMimeType: Optional[str] = None
    videoFileSizeBytes: Optional[int] = None
    videoUploadStatus: str = "none"
    videoProcessingStatus: str = "unconfigured"
    videoActive: bool = True
    videoResolution: Optional[str] = None
    isTranscoded: bool
    resourceUrl: Optional[str] = None
    contentText: Optional[str] = None
    keyTakeaways: list[str] = []
    materials: list[LessonMaterialResponse] = []


class VideoPlaybackResponse(BaseModel):
    allowForwardSeek: bool = False
    lessonId: str
    provider: str
    playbackUrl: Optional[str] = None
    mimeType: Optional[str] = None
    durationSeconds: Optional[int] = None
    uploadStatus: str
    processingStatus: str
    isActive: bool


class DocumentSectionResponse(BaseModel):
    pageNumber: int
    title: str
    paragraphs: list[str]


class DocumentViewResponse(BaseModel):
    materialId: str
    title: str
    mimeType: Optional[str] = None
    fileType: Optional[str] = None
    fileSize: Optional[str] = None
    viewerType: Literal["pdf", "docx_sections", "unsupported"]
    previewSupported: bool
    unsupportedReason: Optional[str] = None
    streamUrl: Optional[str] = None
    downloadUrl: Optional[str] = None
    totalPages: int = 1
    sections: list[DocumentSectionResponse] = []


class LearnerModuleResponse(BaseModel):
    id: str
    courseId: str
    title: str
    description: Optional[str] = None
    sequenceOrder: int
    estimatedMinutes: Optional[int] = None
    lessons: list[LearnerLessonSummaryResponse] = []


class LearnerCourseDetailResponse(BaseModel):
    course: CourseResponse
    isEnrolled: bool
    accessDeadline: datetime | None = None
    accessExpired: bool = False
    enrolmentStatus: Optional[Literal["active", "completed", "cancelled", "suspended"]] = None
    modules: list[LearnerModuleResponse] = []
