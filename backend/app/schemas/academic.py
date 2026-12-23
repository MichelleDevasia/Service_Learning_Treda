from datetime import date, datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


# ==================== PROGRAMMES ====================


class AcademicProgrammeCreate(BaseModel):
    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=200)
    department: str = Field(default="Academic Directorate", min_length=2, max_length=200)
    degreeType: str = Field(default="Postgraduate", min_length=2, max_length=50)
    durationLabel: Optional[str] = Field(default=None, max_length=100)
    totalSemesters: int = Field(ge=1, le=20)
    description: Optional[str] = None
    isActive: bool = True
    autoCreateSemesters: bool = False


class AcademicProgrammeUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    department: Optional[str] = Field(default=None, min_length=2, max_length=200)
    degreeType: Optional[str] = Field(default=None, min_length=2, max_length=50)
    durationLabel: Optional[str] = Field(default=None, max_length=100)
    totalSemesters: Optional[int] = Field(default=None, ge=1, le=20)
    description: Optional[str] = None
    isActive: Optional[bool] = None


class AcademicProgrammeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    department: str
    degreeType: str = "Postgraduate"
    durationLabel: Optional[str] = None
    totalSemesters: int
    description: Optional[str] = None
    isActive: bool
    createdAt: datetime
    updatedAt: datetime


# ==================== ACADEMIC YEARS ====================


class AcademicYearCreate(BaseModel):
    label: str = Field(min_length=4, max_length=50)
    startDate: Optional[date] = None
    endDate: Optional[date] = None
    isCurrent: bool = False
    isActive: bool = True

    @model_validator(mode="after")
    def validate_dates_and_current(self) -> "AcademicYearCreate":
        if self.startDate and self.endDate and self.endDate <= self.startDate:
            raise ValueError("endDate must be after startDate.")
        if self.isCurrent and not self.isActive:
            raise ValueError("An inactive academic year cannot be marked as current.")
        return self


class AcademicYearUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=4, max_length=50)
    startDate: Optional[date] = None
    endDate: Optional[date] = None
    isCurrent: Optional[bool] = None
    isActive: Optional[bool] = None


class AcademicYearResponse(BaseModel):
    id: str
    label: str
    startDate: Optional[date] = None
    endDate: Optional[date] = None
    isCurrent: bool
    isActive: bool
    createdAt: datetime
    updatedAt: datetime


# ==================== SEMESTERS ====================


class SemesterCreate(BaseModel):
    semesterNumber: int = Field(ge=1, le=20)
    name: str = Field(min_length=2, max_length=100)
    isActive: bool = True


class SemesterUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    isActive: Optional[bool] = None


class SemesterResponse(BaseModel):
    id: str
    programmeId: str
    semesterNumber: int
    name: str
    isActive: bool
    createdAt: datetime
    updatedAt: datetime


# ==================== SUBJECTS & MAPPINGS ====================


class SubjectCreate(BaseModel):
    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=200)
    credits: int = Field(default=4, ge=0, le=30)
    hours: int = Field(default=60, ge=0, le=1000)
    facultyUserId: Optional[str] = None
    facultyName: Optional[str] = Field(default=None, max_length=200)
    facultyRole: Optional[str] = Field(default=None, max_length=200)
    description: Optional[str] = None
    colorAccent: Optional[str] = Field(default=None, max_length=30)
    mindMapTopics: Optional[list[str]] = None
    isActive: bool = True


class SubjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    credits: Optional[int] = Field(default=None, ge=0, le=30)
    hours: Optional[int] = Field(default=None, ge=0, le=1000)
    facultyUserId: Optional[str] = None
    facultyName: Optional[str] = Field(default=None, max_length=200)
    facultyRole: Optional[str] = Field(default=None, max_length=200)
    description: Optional[str] = None
    colorAccent: Optional[str] = Field(default=None, max_length=30)
    mindMapTopics: Optional[list[str]] = None
    isActive: Optional[bool] = None


class SubjectResponse(BaseModel):
    id: str
    code: str
    name: str
    credits: int
    hours: int
    facultyUserId: Optional[str] = None
    facultyName: Optional[str] = None
    facultyRole: Optional[str] = None
    description: Optional[str] = None
    colorAccent: Optional[str] = None
    mindMapTopics: list[str] = []
    isActive: bool
    createdAt: datetime
    updatedAt: datetime


class SemesterSubjectMapRequest(BaseModel):
    subjectId: str
    isElective: bool = False
    sortOrder: int = Field(default=1, ge=1)


class SemesterSubjectMappingResponse(BaseModel):
    id: str
    semesterId: str
    subjectId: str
    subjectCode: str
    subjectName: str
    isElective: bool
    sortOrder: int


# ==================== CHAPTERS & MATERIALS ====================


class SubjectChapterCreate(BaseModel):
    chapterNumber: int = Field(ge=1, le=100)
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    recommendedHours: Optional[int] = Field(default=None, ge=0)
    topics: Optional[list[str]] = None
    learningOutcomes: Optional[list[str]] = None
    sortOrder: int = Field(default=1, ge=1)


class SubjectChapterUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    recommendedHours: Optional[int] = Field(default=None, ge=0)
    topics: Optional[list[str]] = None
    learningOutcomes: Optional[list[str]] = None
    sortOrder: Optional[int] = Field(default=None, ge=1)


class SubjectChapterResponse(BaseModel):
    id: str
    subjectId: str
    chapterNumber: int
    title: str
    description: Optional[str] = None
    recommendedHours: Optional[int] = None
    topics: list[str] = []
    learningOutcomes: list[str] = []
    sortOrder: int


class LearningMaterialCreate(BaseModel):
    chapterId: Optional[str] = None
    materialType: Literal["video", "document", "syllabus", "pyq", "link"]
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    fileUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["youtube", "bunny", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    fileType: Optional[str] = Field(default=None, max_length=30)
    fileSize: Optional[str] = Field(default=None, max_length=50)
    folder: Optional[Literal["videos", "assignments", "resources", "syllabus", "submissions", "pyq"]] = None
    languageCode: str = Field(default="en", min_length=2, max_length=16)
    keyTakeaways: Optional[list[str]] = None
    metadataJson: Optional[dict[str, Any]] = None
    sortOrder: int = Field(default=1, ge=1)
    isPublished: bool = True


class LearningMaterialUpdate(BaseModel):
    allowForwardSeek: Optional[bool] = None
    chapterId: Optional[str] = None
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    fileUrl: Optional[str] = Field(default=None, max_length=1000)
    videoProvider: Optional[Literal["youtube", "bunny", "html5"]] = None
    bunnyVideoId: Optional[str] = Field(default=None, max_length=120)
    durationSeconds: Optional[int] = Field(default=None, ge=0)
    fileType: Optional[str] = Field(default=None, max_length=30)
    fileSize: Optional[str] = Field(default=None, max_length=50)
    languageCode: Optional[str] = Field(default=None, min_length=2, max_length=16)
    keyTakeaways: Optional[list[str]] = None
    metadataJson: Optional[dict[str, Any]] = None
    sortOrder: Optional[int] = Field(default=None, ge=1)
    isPublished: Optional[bool] = None


class LearningMaterialResponse(BaseModel):
    allowForwardSeek: bool = False
    id: str
    subjectId: str
    chapterId: Optional[str] = None
    materialType: Literal["video", "document", "syllabus", "pyq", "link"]
    title: str
    description: Optional[str] = None
    fileUrl: Optional[str] = None
    videoProvider: Optional[str] = None
    bunnyVideoId: Optional[str] = None
    durationSeconds: Optional[int] = None
    fileType: Optional[str] = None
    fileSize: Optional[str] = None
    storageProvider: Optional[str] = None
    originalFilename: Optional[str] = None
    mimeType: Optional[str] = None
    fileSizeBytes: Optional[int] = None
    folder: Optional[str] = None
    languageCode: str
    keyTakeaways: list[str] = []
    metadataJson: dict[str, Any] = {}
    sortOrder: int
    isPublished: bool
    createdAt: datetime


# ==================== STUDENT ENROLMENTS ====================


class EnrolmentCreateRequest(BaseModel):
    studentUserId: str
    programmeId: str
    academicYearId: str
    currentSemesterId: str


class EnrolmentProgressSemesterRequest(BaseModel):
    targetSemesterId: str
    allowNonSequential: bool = False
    reason: Optional[str] = Field(default=None, max_length=500)


class EnrolmentStatusUpdateRequest(BaseModel):
    status: Literal["active", "completed", "deferred", "withdrawn"]


class StudentEnrolmentResponse(BaseModel):
    id: str
    studentUserId: str
    studentName: str
    studentIdentifier: str
    programmeId: str
    programmeCode: str
    programmeName: str
    academicYearId: str
    academicYearLabel: str
    currentSemesterId: str
    currentSemesterNumber: int
    currentSemesterName: str
    status: Literal["active", "completed", "deferred", "withdrawn"]
    enrolledAt: datetime
    completedAt: Optional[datetime] = None


# ==================== STUDENT ACADEMIC PORTAL ====================


class StudentEnrolmentDetailResponse(BaseModel):
    enrolment: StudentEnrolmentResponse
    semesters: list[SemesterResponse]


class StudentSubjectSummaryResponse(BaseModel):
    id: str
    code: str
    name: str
    semesterId: str
    semesterNumber: int
    semesterName: str
    credits: int
    hours: int
    facultyName: Optional[str] = None
    facultyRole: Optional[str] = None
    description: Optional[str] = None
    colorAccent: Optional[str] = None
    mindMapTopics: list[str] = []
    isElective: bool = False


class StudentSubjectDetailResponse(BaseModel):
    subject: StudentSubjectSummaryResponse
    chapters: list[SubjectChapterResponse]
    materials: list[LearningMaterialResponse]
