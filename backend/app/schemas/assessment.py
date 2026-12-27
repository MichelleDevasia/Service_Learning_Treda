from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator

AssessmentStatus = Literal["draft", "scheduled", "published", "closed", "archived"]
AssignmentContentMethod = Literal["text", "file"]
SubmissionFormat = Literal[
    "text", "pdf", "word", "editable_document", "video", "audio"
]
QuestionType = Literal["mcq", "true_false", "short_answer"]


class AssignmentAttachmentSchema(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    fileType: str = Field(min_length=1, max_length=50)
    fileSize: str = Field(min_length=1, max_length=50)


class AssignmentCreate(BaseModel):
    moduleId: Optional[str] = None
    isRequired: bool = False
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    contentMethod: AssignmentContentMethod = "text"
    richTextContent: Optional[str] = None
    attachment: Optional[AssignmentAttachmentSchema] = None
    scope: Literal["academic", "course"] = "academic"
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    courseId: Optional[str] = None
    maxMarks: int = Field(default=20, ge=1, le=1000)
    allowedSubmissionTypes: list[SubmissionFormat] = Field(min_length=1)
    publicationAt: Optional[datetime] = None
    deadlineAt: Optional[datetime] = None
    status: AssessmentStatus = "draft"


class AssignmentUpdate(BaseModel):
    moduleId: Optional[str] = None
    isRequired: bool = False
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    contentMethod: Optional[AssignmentContentMethod] = None
    richTextContent: Optional[str] = None
    attachment: Optional[AssignmentAttachmentSchema] = None
    scope: Optional[Literal["academic", "course"]] = None
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    courseId: Optional[str] = None
    maxMarks: Optional[int] = Field(default=None, ge=1, le=1000)
    allowedSubmissionTypes: Optional[list[SubmissionFormat]] = None
    publicationAt: Optional[datetime] = None
    deadlineAt: Optional[datetime] = None
    status: Optional[AssessmentStatus] = None


class AssignmentResponse(BaseModel):
    moduleTitle: Optional[str] = None
    moduleId: Optional[str] = None
    isRequired: bool = False
    id: str
    title: str
    description: Optional[str] = None
    instructions: Optional[str] = None
    contentMethod: AssignmentContentMethod
    richTextContent: Optional[str] = None
    attachment: Optional[AssignmentAttachmentSchema] = None
    scope: Literal["academic", "course"]
    programmeId: Optional[str] = None
    programmeCode: Optional[str] = None
    programmeName: Optional[str] = None
    semesterId: Optional[str] = None
    semesterNumber: Optional[int] = None
    subjectId: Optional[str] = None
    subjectCode: Optional[str] = None
    subjectName: Optional[str] = None
    courseId: Optional[str] = None
    courseTitle: Optional[str] = None
    maxMarks: int
    allowedSubmissionTypes: list[SubmissionFormat]
    publicationAt: Optional[datetime] = None
    deadlineAt: Optional[datetime] = None
    status: AssessmentStatus
    submissionsCount: int = 0
    createdAt: datetime
    updatedAt: datetime


class QuestionBankQuestionCreate(BaseModel):
    questionType: QuestionType
    category: str = Field(default="General", min_length=1, max_length=100)
    questionText: str = Field(min_length=3)
    options: Optional[list[str]] = None
    optionLabels: Optional[list[str]] = None
    correctOptionIndex: Optional[int] = Field(default=None, ge=0, le=9)
    correctBoolean: Optional[bool] = None
    expectedAnswer: Optional[str] = None
    explanation: Optional[str] = None
    marks: int = Field(default=1, ge=1, le=100)
    isApproved: bool = True

    @model_validator(mode="after")
    def validate_by_type(self) -> "QuestionBankQuestionCreate":
        if self.questionType == "mcq":
            if not self.options or len(self.options) < 2:
                raise ValueError("MCQ questions must have at least 2 options.")
            if self.correctOptionIndex is None or self.correctOptionIndex >= len(self.options):
                raise ValueError("MCQ questions must specify a valid correctOptionIndex.")
        elif self.questionType == "true_false":
            if self.correctBoolean is None:
                raise ValueError("True/False questions must specify correctBoolean.")
        elif self.questionType == "short_answer":
            if not self.expectedAnswer or not self.expectedAnswer.strip():
                raise ValueError("Short answer questions must provide an expectedAnswer reference.")
        return self


class QuestionBankCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    courseId: Optional[str] = None
    subjectOrCourse: Optional[str] = None
    category: str = Field(default="General", max_length=100)


class QuizCreate(BaseModel):
    moduleId: Optional[str] = None
    isRequired: bool = False
    maxAttempts: Optional[int] = Field(default=None, ge=1, le=1000)
    threeQuestionMode: bool = False
    title: str = Field(min_length=2, max_length=255)
    instructions: Optional[str] = None
    scope: Literal["academic", "course"] = "academic"
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    courseId: Optional[str] = None
    questionBankId: str
    questionsToPresent: int = Field(ge=1, le=500)
    maxMarks: int = Field(ge=1, le=1000)
    passingPercentage: int = Field(default=60, ge=0, le=100)
    timeLimitMinutes: int = Field(default=15, ge=1, le=600)
    publicationAt: Optional[datetime] = None
    closingAt: Optional[datetime] = None
    status: AssessmentStatus = "draft"

    @model_validator(mode="after")
    def validate_schedule(self) -> "QuizCreate":
        if self.publicationAt and self.closingAt and self.closingAt <= self.publicationAt:
            raise ValueError("closingAt must be after publicationAt.")
        return self


class QuestionBankUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    subjectOrCourse: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=100)
    isPublished: Optional[bool] = None


class QuestionBankQuestionResponse(BaseModel):
    id: str
    number: int
    type: QuestionType
    category: str
    questionText: str
    options: Optional[list[str]] = None
    optionLabels: Optional[list[str]] = None
    correctOptionIndex: Optional[int] = None
    correctBoolean: Optional[bool] = None
    expectedAnswer: Optional[str] = None
    explanation: Optional[str] = None
    marks: int
    validationStatus: str = "valid"
    validationNote: Optional[str] = None
    isApproved: bool = True


class QuestionBankResponse(BaseModel):
    courseId: Optional[str] = None
    id: str
    title: str
    description: Optional[str] = None
    programmeId: Optional[str] = None
    programmeCode: Optional[str] = None
    semesterId: Optional[str] = None
    semesterNumber: Optional[int] = None
    subjectId: Optional[str] = None
    subjectCode: Optional[str] = None
    subjectName: Optional[str] = None
    subjectOrCourse: str
    category: str
    sourceFilename: Optional[str] = None
    sourceFileSize: Optional[str] = None
    uploadedAt: Optional[datetime] = None
    extractionStatus: str = "manual"
    extractionError: Optional[str] = None
    totalExtractedCount: int = 0
    validExtractedCount: int = 0
    needsCorrectionCount: int = 0
    duplicateCount: int = 0
    failedCount: int = 0
    isApproved: bool = True
    isPublished: bool = True
    questions: list[QuestionBankQuestionResponse] = []
    updatedAt: datetime


class QuizUpdate(BaseModel):
    moduleId: Optional[str] = None
    isRequired: bool = False
    maxAttempts: Optional[int] = Field(default=None, ge=1, le=1000)
    threeQuestionMode: bool = False
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    instructions: Optional[str] = None
    scope: Optional[Literal["academic", "course"]] = None
    programmeId: Optional[str] = None
    semesterId: Optional[str] = None
    subjectId: Optional[str] = None
    courseId: Optional[str] = None
    questionBankId: Optional[str] = None
    questionsToPresent: Optional[int] = Field(default=None, ge=1, le=500)
    maxMarks: Optional[int] = Field(default=None, ge=1, le=1000)
    passingPercentage: Optional[int] = Field(default=None, ge=0, le=100)
    timeLimitMinutes: Optional[int] = Field(default=None, ge=1, le=600)
    publicationAt: Optional[datetime] = None
    closingAt: Optional[datetime] = None
    status: Optional[AssessmentStatus] = None


class QuizResponse(BaseModel):
    retry: Optional[dict] = None
    moduleTitle: Optional[str] = None
    moduleId: Optional[str] = None
    isRequired: bool = False
    maxAttempts: Optional[int] = Field(default=None, ge=1, le=1000)
    threeQuestionMode: bool = False
    id: str
    title: str
    instructions: Optional[str] = None
    scope: Literal["academic", "course"]
    programmeId: Optional[str] = None
    programmeCode: Optional[str] = None
    programmeName: Optional[str] = None
    semesterId: Optional[str] = None
    semesterNumber: Optional[int] = None
    subjectId: Optional[str] = None
    subjectCode: Optional[str] = None
    subjectName: Optional[str] = None
    courseId: Optional[str] = None
    courseTitle: Optional[str] = None
    questionBankId: str
    questionBankTitle: str
    totalBankQuestions: int
    questionsToPresent: int
    maxMarks: int
    passingPercentage: int = 60
    timeLimitMinutes: int = 15
    publicationAt: Optional[datetime] = None
    closingAt: Optional[datetime] = None
    status: AssessmentStatus
    attemptsCount: int = 0
    createdAt: datetime


class AssignmentSubmissionResponse(BaseModel):
    scope: Literal["course", "academic"] = "academic"
    maxMarks: Optional[int] = None
    reviewHistory: list[dict] = Field(default_factory=list)
    id: str
    referenceCode: str
    assignmentId: str
    assignmentTitle: str
    studentId: str
    studentName: str
    studentEmail: str
    programmeCode: Optional[str] = None
    subjectOrCourse: str
    submissionType: SubmissionFormat
    submittedAt: datetime
    previousSubmissionAt: Optional[datetime] = None
    textContent: Optional[str] = None
    fileName: Optional[str] = None
    fileSize: Optional[str] = None
    isLate: bool
    status: Literal["submitted", "late", "under_review", "evaluated"]
    marks: Optional[int] = None
    feedback: Optional[str] = None


class AssignmentSubmissionReview(BaseModel):
    status: Literal["submitted", "late", "under_review", "evaluated"]
    marks: Optional[int] = Field(default=None, ge=0, le=1000)
    feedback: Optional[str] = None


class StudentAssignmentResponse(BaseModel):
    assignment: AssignmentResponse
    availability: Literal["upcoming", "available", "closed", "hidden"]
    mySubmission: Optional[AssignmentSubmissionResponse] = None


class StudentQuizResponse(BaseModel):
    quiz: QuizResponse
    availability: Literal["upcoming", "available", "closed", "hidden", "pending_review"]


class StudentQuizQuestionOption(BaseModel):
    key: str
    text: str


class StudentQuizQuestion(BaseModel):
    questionId: str
    order: int
    questionText: str
    options: list[StudentQuizQuestionOption]


class StudentGeneratedQuizResponse(BaseModel):
    attemptId: str
    attemptNumber: int
    quizId: Optional[str] = None
    questionBankId: str
    title: str
    totalQuestions: int
    maxScore: int
    passingPercentage: int = 60
    timeLimitMinutes: Optional[int] = None
    expiresAt: Optional[datetime] = None
    createdAt: datetime
    questions: list[StudentQuizQuestion]


class StudentQuizSubmitRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)


class StudentQuizResultResponse(BaseModel):
    quizId: Optional[str] = None
    attemptId: str
    attemptNumber: int
    quizTitle: str
    totalQuestions: int
    correctCount: int
    incorrectCount: int
    unansweredCount: int
    score: int
    maxScore: int
    percentage: float
    passingPercentage: int = 60
    passed: Optional[bool] = None
    timeLimitMinutes: Optional[int] = None
    expiresAt: Optional[datetime] = None
    status: Literal["in_progress", "submitted"]
    createdAt: datetime
    submittedAt: Optional[datetime] = None


class AdminQuizAttemptResponse(BaseModel):
    expired: bool = False
    moduleTitle: Optional[str] = None
    attemptId: str
    attemptNumber: int
    studentId: str
    studentName: str
    studentEmail: str
    quizTitle: str
    questionBankTitle: str
    totalQuestions: int
    selectedQuestionIds: list[str]
    score: int
    maxScore: int
    percentage: float
    passingPercentage: int = 60
    passed: Optional[bool] = None
    status: Literal["in_progress", "submitted"]
    createdAt: datetime
    submittedAt: Optional[datetime] = None
