from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator

FeedbackFormStatus = Literal["draft", "published", "closed", "archived"]
FeedbackQuestionType = Literal["star_rating", "text", "multiple_choice", "yes_no"]
RemarkStatus = Literal["draft", "published"]

DEFAULT_RATING_LABELS: dict[str, str] = {
    "1": "Very Poor",
    "2": "Poor",
    "3": "Average",
    "4": "Good",
    "5": "Excellent",
}


class FeedbackQuestionCreate(BaseModel):
    questionType: FeedbackQuestionType
    questionText: str = Field(min_length=2)
    isRequired: bool = True
    options: Optional[list[str]] = None
    ratingLabels: Optional[dict[str, str]] = None

    @model_validator(mode="after")
    def validate_question(self) -> "FeedbackQuestionCreate":
        if self.questionType == "multiple_choice":
            cleaned = [o.strip() for o in (self.options or []) if o.strip()]
            if len(cleaned) < 2:
                raise ValueError("Multiple-choice feedback questions must have at least 2 options.")
            self.options = cleaned
        elif self.questionType == "star_rating":
            self.ratingLabels = self.ratingLabels or dict(DEFAULT_RATING_LABELS)
        return self


class FeedbackQuestionResponse(BaseModel):
    id: str
    sequenceOrder: int
    questionType: FeedbackQuestionType
    questionText: str
    isRequired: bool
    options: Optional[list[str]] = None
    ratingLabels: Optional[dict[str, str]] = None


class FeedbackFormCreate(BaseModel):
    courseId: str
    moduleId: Optional[str] = None
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    allowResubmission: bool = False
    isAnonymous: bool = False


class FeedbackFormUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    moduleId: Optional[str] = None
    allowResubmission: Optional[bool] = None
    isAnonymous: Optional[bool] = None
    status: Optional[FeedbackFormStatus] = None


class FeedbackFormResponse(BaseModel):
    id: str
    courseId: str
    courseTitle: str
    moduleId: Optional[str] = None
    title: str
    description: Optional[str] = None
    instructions: Optional[str] = None
    status: FeedbackFormStatus
    version: int
    allowResubmission: bool
    isAnonymous: bool
    submissionsCount: int = 0
    questions: list[FeedbackQuestionResponse] = []
    publishedAt: Optional[datetime] = None
    createdAt: datetime
    updatedAt: datetime


class FeedbackQuestionReorderRequest(BaseModel):
    questionIds: list[str] = Field(min_length=1)


class FeedbackAnswerSubmit(BaseModel):
    questionId: str
    ratingValue: Optional[int] = Field(default=None, ge=1, le=5)
    textValue: Optional[str] = None
    choiceValue: Optional[str] = None
    booleanValue: Optional[bool] = None


class FeedbackSubmissionCreate(BaseModel):
    answers: list[FeedbackAnswerSubmit] = Field(default_factory=list)


class StudentFeedbackAnswerResponse(BaseModel):
    questionId: str
    ratingValue: Optional[int] = None
    textValue: Optional[str] = None
    choiceValue: Optional[str] = None
    booleanValue: Optional[bool] = None


class StudentFeedbackSubmissionSummary(BaseModel):
    id: str
    submittedAt: datetime
    answers: list[StudentFeedbackAnswerResponse] = []


class StudentFeedbackFormResponse(BaseModel):
    form: FeedbackFormResponse
    hasSubmitted: bool
    mySubmission: Optional[StudentFeedbackSubmissionSummary] = None


class QuestionRatingAverage(BaseModel):
    questionId: str
    questionText: str
    responseCount: int
    averageRating: Optional[float] = None


class AdminFeedbackAnswerDetail(BaseModel):
    questionId: str
    questionText: str
    questionType: FeedbackQuestionType
    ratingValue: Optional[int] = None
    textValue: Optional[str] = None
    choiceValue: Optional[str] = None
    booleanValue: Optional[bool] = None


class AdminFeedbackSubmissionDetail(BaseModel):
    submissionId: str
    studentId: str
    studentName: str
    studentEmail: str
    submittedAt: datetime
    answers: list[AdminFeedbackAnswerDetail] = []


class AdminFeedbackAnalyticsResponse(BaseModel):
    formId: str
    formTitle: str
    courseId: str
    courseTitle: str
    eligibleStudentsCount: int
    responsesReceivedCount: int
    pendingResponsesCount: int
    completionPercentage: float
    ratingAverages: list[QuestionRatingAverage] = []
    submissions: list[AdminFeedbackSubmissionDetail] = []


# PART B: Teacher Remarks under Final Examination Results
class FinalExamResultCreate(BaseModel):
    released: bool = True
    examName: str = Field(min_length=2, max_length=255)
    subjectCode: str = Field(min_length=1, max_length=50)
    subjectName: str = Field(min_length=2, max_length=255)
    programmeId: Optional[str] = None
    courseId: Optional[str] = None
    studentId: str
    marksObtained: int = Field(ge=0, le=1000)
    maxMarks: int = Field(default=100, ge=1, le=1000)
    grade: str = Field(default="Pass", max_length=50)
    resultStatus: str = Field(default="Published", max_length=50)
    evaluatedDate: str = Field(default="", max_length=50)


class TeacherRemarkUpsert(BaseModel):
    remarkText: str = Field(min_length=2)
    positiveFeedback: Optional[str] = None
    areasForImprovement: Optional[str] = None
    generalComments: Optional[str] = None
    status: RemarkStatus = "draft"


class TeacherRemarkResponse(BaseModel):
    id: str
    resultId: str
    studentId: str
    authorId: Optional[str] = None
    authorName: Optional[str] = None
    remarkText: str
    positiveFeedback: Optional[str] = None
    areasForImprovement: Optional[str] = None
    generalComments: Optional[str] = None
    status: RemarkStatus
    publishedAt: Optional[datetime] = None
    createdAt: datetime
    updatedAt: datetime


class FinalExamResultResponse(BaseModel):
    released: bool
    registrationId: Optional[str] = None
    id: str
    examName: str
    subjectCode: str
    subjectName: str
    programmeId: Optional[str] = None
    courseId: Optional[str] = None
    studentId: str
    studentName: str
    studentEmail: str
    marksObtained: int
    maxMarks: int
    percentage: int
    grade: str
    resultStatus: str
    evaluatedDate: str
    teacherRemark: Optional[TeacherRemarkResponse] = None
