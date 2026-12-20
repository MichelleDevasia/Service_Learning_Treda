from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator


class AssessmentOptionSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=1000)


class AdminAssessmentQuestionInput(BaseModel):
    id: Optional[str] = None
    questionText: str = Field(min_length=5, max_length=2000)
    options: list[AssessmentOptionSchema] = Field(min_length=3, max_length=8)
    correctOptionId: str = Field(min_length=1, max_length=64)
    explanation: Optional[str] = Field(default=None, max_length=2000)
    displayOrder: int = Field(ge=1, le=3)

    @model_validator(mode="after")
    def validate_options_and_correct(self):
        opt_ids = [o.id.strip() for o in self.options]
        if any(not oid for oid in opt_ids) or len(set(opt_ids)) != len(opt_ids):
            raise ValueError("Each option must have a unique non-empty id.")
        if any(not o.text.strip() for o in self.options):
            raise ValueError("Each option must have non-empty text.")
        if self.correctOptionId not in opt_ids:
            raise ValueError("correctOptionId must match exactly one option id.")
        return self


class AdminDocumentAssessmentUpsertRequest(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = Field(default=None, max_length=2000)
    questions: list[AdminAssessmentQuestionInput] = Field(min_length=3, max_length=3)
    publish: bool = False
    reviewPositionPolicy: Literal["beginning", "previous_position"] = "beginning"

    @model_validator(mode="after")
    def validate_three_questions(self):
        if len(self.questions) != 3:
            raise ValueError("Every document knowledge assessment must have exactly 3 questions.")
        orders = sorted(q.displayOrder for q in self.questions)
        if orders != [1, 2, 3]:
            raise ValueError("Questions must have displayOrder values 1, 2, and 3.")
        return self


class AdminAssessmentQuestionResponse(BaseModel):
    id: str
    questionText: str
    options: list[AssessmentOptionSchema]
    correctOptionId: str
    explanation: Optional[str] = None
    displayOrder: int


class AdminDocumentAssessmentResponse(BaseModel):
    id: str
    courseId: str
    lessonId: str
    materialId: str
    contentVersion: int
    title: str
    description: Optional[str] = None
    isPublished: bool
    reviewPositionPolicy: Literal["beginning", "previous_position"] = "beginning"
    questions: list[AdminAssessmentQuestionResponse]
    createdAt: datetime
    updatedAt: datetime


class AdminDocumentAssessmentOverviewResponse(BaseModel):
    materialId: str
    currentContentVersion: int
    currentAssessment: Optional[AdminDocumentAssessmentResponse] = None
    historicalAssessments: list[AdminDocumentAssessmentResponse] = []


class AdminAttemptAnswerReview(BaseModel):
    questionId: str
    questionText: str
    selectedOptionId: str
    selectedOptionText: Optional[str] = None
    correctOptionId: str
    correctOptionText: Optional[str] = None
    isCorrect: bool


class AdminDocumentAssessmentAttemptResponse(BaseModel):
    id: str
    assessmentId: str
    assessmentTitle: str
    materialId: str
    contentVersion: int
    userId: str
    learnerName: str
    learnerEmail: str
    learnerRole: str
    attemptNumber: int
    unlockedByCycleId: Optional[str] = None
    unlockedByCycleNumber: Optional[int] = None
    correctCount: int
    totalQuestions: int
    scorePercentage: float
    passed: bool
    submittedAt: datetime
    answers: list[AdminAttemptAnswerReview] = []


class RereadingCycleSummaryResponse(BaseModel):
    id: str
    cycleNumber: int
    failedAttemptId: str
    failedAttemptNumber: int
    contentVersion: int
    reviewPositionPolicy: Literal["beginning", "previous_position"]
    startingPage: int
    currentPage: int
    totalPages: int
    maxPageVisited: int
    reachedEnd: bool
    endConfirmedAt: Optional[datetime] = None
    requiredReadingSeconds: int
    accumulatedActiveSeconds: int
    status: str
    startedAt: Optional[datetime] = None
    completedAt: Optional[datetime] = None
    lastActiveAt: Optional[datetime] = None


class AdminRereadingSessionAuditItem(BaseModel):
    id: str
    startedAt: datetime
    endedAt: Optional[datetime] = None
    eligibleSeconds: int
    elapsedWallSeconds: int
    status: str


class AdminRereadingCycleAuditResponse(RereadingCycleSummaryResponse):
    elapsedWallSeconds: int
    sessionsCount: int
    sessions: list[AdminRereadingSessionAuditItem] = []


class AdminDocumentCompletionAuditItem(BaseModel):
    id: str
    contentVersion: int
    requiredReadingSeconds: int
    accumulatedActiveSeconds: int
    completedAt: datetime


class AdminLearnerHistoryTimelineItem(BaseModel):
    itemType: Literal["document_completion", "assessment_attempt", "rereading_cycle"]
    timestamp: datetime
    contentVersion: int
    completion: Optional[AdminDocumentCompletionAuditItem] = None
    attempt: Optional[AdminDocumentAssessmentAttemptResponse] = None
    cycle: Optional[AdminRereadingCycleAuditResponse] = None


class AdminLearnerDocumentHistoryResponse(BaseModel):
    userId: str
    learnerName: str
    learnerEmail: str
    learnerRole: str
    materialId: str
    materialTitle: str
    currentContentVersion: int
    currentStatus: str
    completions: list[AdminDocumentCompletionAuditItem] = []
    attempts: list[AdminDocumentAssessmentAttemptResponse] = []
    rereadingCycles: list[AdminRereadingCycleAuditResponse] = []
    timeline: list[AdminLearnerHistoryTimelineItem] = []


class LearnerAssessmentQuestionResponse(BaseModel):
    id: str
    questionText: str
    options: list[AssessmentOptionSchema]
    displayOrder: int


class LearnerAnswerItemInput(BaseModel):
    questionId: str
    selectedOptionId: str = Field(min_length=1, max_length=64)


class LearnerDocumentAssessmentSubmitRequest(BaseModel):
    answers: list[LearnerAnswerItemInput] = Field(min_length=3, max_length=3)
    clientSubmissionId: Optional[str] = Field(default=None, max_length=120)


class LearnerAttemptQuestionFeedback(BaseModel):
    questionId: str
    selectedOptionId: str
    correctOptionId: str
    isCorrect: bool
    explanation: Optional[str] = None


class LearnerDocumentAssessmentAttemptResponse(BaseModel):
    id: str
    assessmentId: str
    materialId: str
    contentVersion: int
    attemptNumber: int
    unlockedByCycleId: Optional[str] = None
    correctCount: int
    totalQuestions: int
    scorePercentage: float
    passed: bool
    submittedAt: datetime
    duplicateIgnored: bool = False
    triggeredRereadingCycle: Optional[RereadingCycleSummaryResponse] = None
    feedback: list[LearnerAttemptQuestionFeedback] = []


class LearnerDocumentAssessmentResponse(BaseModel):
    id: str
    courseId: str
    lessonId: str
    materialId: str
    contentVersion: int
    title: str
    description: Optional[str] = None
    totalQuestions: int = 3
    passingCorrectCount: int = 2
    reviewPositionPolicy: Literal["beginning", "previous_position"] = "beginning"
    retakeLocked: bool = False
    retakeUnlocked: bool = False
    activeRereadingCycle: Optional[RereadingCycleSummaryResponse] = None
    questions: list[LearnerAssessmentQuestionResponse]
    latestAttempt: Optional[LearnerDocumentAssessmentAttemptResponse] = None
