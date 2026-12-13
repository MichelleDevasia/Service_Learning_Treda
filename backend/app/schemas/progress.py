from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class VideoProgressUpdateRequest(BaseModel):
    sequence: int = Field(ge=1)
    currentPositionSeconds: float = Field(ge=0.0)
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
