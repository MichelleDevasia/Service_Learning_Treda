from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class VideoProgressUpdateRequest(BaseModel):
    event: Literal["play", "tick", "pause", "seek", "rate", "ended"] = "tick"
    mediaDuration: Optional[float] = Field(default=None, gt=0, allow_inf_nan=False)
    sequence: int = Field(ge=1)
    currentPositionSeconds: float = Field(ge=0.0, allow_inf_nan=False)
    isPlaying: bool = True
    playbackRate: float = Field(default=1.0, ge=0.25, le=4.0)
    isTabVisible: bool = True
    durationSeconds: Optional[int] = Field(default=None, ge=0)


class VideoProgressResponse(BaseModel):
    lessonId: str
    courseId: str
    lastPositionSeconds: float
    maxWatchedSeconds: float
    accumulatedWatchedSeconds: float
    durationSeconds: Optional[int] = None
    videoVersion: int = 1
    watchedPercentage: float = 0.0
    isCompleted: bool = False
    completedAt: Optional[datetime] = None
    activeSessionId: Optional[str] = None
    seekRejected: bool = False
    allowedMaxPositionSeconds: float = 0.0
    duplicateIgnored: bool = False
    lastEventAt: Optional[datetime] = None


class VideoPlaybackSessionStartResponse(BaseModel):
    sessionId: str
    progress: VideoProgressResponse
    startedAt: datetime


class DocumentProgressUpdateRequest(BaseModel):
    sequence: int = Field(ge=1)
    currentPage: int = Field(ge=1)
    totalPages: int = Field(ge=1)
    scrollPercent: float = Field(default=0.0, ge=0.0, le=100.0)
    reachedEnd: bool = False
    isTabVisible: bool = True
    hasRecentActivity: bool = True


class DocumentProgressResponse(BaseModel):
    materialId: str
    lessonId: str
    courseId: str
    currentPage: int
    totalPages: int
    visitedPages: list[int]
    scrollPercent: float
    reachedEnd: bool
    accumulatedActiveSeconds: int
    effectiveRequiredReadingSeconds: Optional[int] = None
    readingDurationSource: Literal["document_override", "course_default", "unconfigured"] = "unconfigured"
    contentVersion: int = 1
    isEligibleForCompletion: bool = False
    isCompleted: bool = False
    completedAt: Optional[datetime] = None
    hasPublishedAssessment: bool = False
    assessmentPassed: bool = False
    rereadingRequired: bool = False
    retakeUnlocked: bool = False
    rereadingCycleId: Optional[str] = None
    rereadingCycleNumber: Optional[int] = None
    rereadingStatus: Optional[str] = None
    reviewPositionPolicy: Optional[Literal["beginning", "previous_position"]] = None
    startingPage: Optional[int] = None
    reviewAttempts: int
    activeSessionId: Optional[str] = None
    inactivityPaused: bool = False
    duplicateIgnored: bool = False
    lastActiveAt: Optional[datetime] = None


class DocumentReadingSessionStartResponse(BaseModel):
    sessionId: str
    progress: DocumentProgressResponse
    startedAt: datetime
    inactivityThresholdSeconds: int


# ==================== STAGE 3D: COURSE, MODULE & ANALYTICS ====================


class LessonProgressItemResponse(BaseModel):
    lessonId: str
    moduleId: str
    title: str
    lessonType: str
    isCompleted: bool
    completedAt: Optional[datetime] = None
    pendingReason: Optional[str] = None


class ModuleProgressResponse(BaseModel):
    moduleId: str
    title: str
    sequenceOrder: int
    totalActivities: int
    completedActivities: int
    pendingActivities: int
    progressPercentage: float
    isCompleted: bool
    completedAt: Optional[datetime] = None
    lessons: list[LessonProgressItemResponse] = []


class LearnerCourseProgressResponse(BaseModel):
    courseId: str
    courseTitle: str
    enrolmentStatus: str
    enrolledAt: Optional[datetime] = None
    totalActivities: int
    completedActivities: int
    pendingActivities: int
    progressPercentage: float
    isCompleted: bool
    completedAt: Optional[datetime] = None
    modules: list[ModuleProgressResponse] = []


class AdminLearnerCourseProgressSummary(BaseModel):
    userId: str
    fullName: str
    email: str
    role: str
    enrolmentStatus: str
    enrolledAt: datetime
    completedAt: Optional[datetime] = None
    progressPercentage: float
    completedActivities: int
    totalActivities: int
    outstandingActivities: list[str] = []
    modules: list[ModuleProgressResponse] = []


class AdminCourseAnalyticsResponse(BaseModel):
    courseId: str
    courseTitle: str
    totalEnrolments: int
    activeLearners: int
    completedLearners: int
    cancelledEnrolments: int
    suspendedEnrolments: int
    overallCompletionRatePercentage: float
    averageProgressPercentage: float
    averageCompletionSeconds: Optional[int] = None
    totalVideoWatchedSeconds: int = 0
    totalDocActiveReadingSeconds: int = 0
    learners: list[AdminLearnerCourseProgressSummary] = []
