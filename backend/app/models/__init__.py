from app.models import certificate
from app.models.personal import Task, Notice
from app.models.academic_calendar import AcademicCalendarEntry
from app.models.class_session import ClassAttendance, ClassSession
from app.models.login_page import LoginPageCMS
from app.db.session import Base
from app.models.academic import (
    AcademicProgramme,
    AcademicYear,
    LearningMaterial,
    ProgrammeSemesterSubject,
    Semester,
    StudentAcademicEnrolment,
    Subject,
    SubjectChapter,
)
from app.models.audit import LmsAuditLog
from app.models.publication import Publication
from app.models.assessment import (
    AssessmentAssignment,
    AssessmentQuiz,
    AssignmentSubmission,
    QuestionBank,
    QuestionBankQuestion,
    QuizAttempt,
)
from app.models.feedback_and_remarks import (
    CourseFeedbackAnswer,
    CourseFeedbackForm,
    CourseFeedbackQuestion,
    CourseFeedbackSubmission,
    ExamResultTeacherRemark,
    FinalExaminationResult,
)
from app.models.course import (
    Course,
    CourseCategory,
    CourseEnrolment,
    CourseInstructor,
    CourseLesson,
    CourseModule,
)
from app.models.portal_settings import PortalSettings
from app.models.progress import (
    AcademicVideoProgress,
    DocumentLessonCompletion,
    DocumentReadingProgress,
    DocumentReadingSession,
    LessonActivityCompletion,
    VideoLessonCompletion,
    VideoPlaybackProgress,
    VideoPlaybackSession,
)
from app.models.document_assessment import (
    DocumentAssessmentAttempt,
    DocumentAssessmentQuestion,
    DocumentKnowledgeAssessment,
    DocumentRereadingCycle,
)
from app.models.booking import CourseBooking
from app.models.final_exam import CourseCertificate, FinalAttempt, FinalExam, FinalQuestionBank
from app.models.discussion import DiscussionPost, DiscussionVote
from app.models.live import LiveClass, Participation, Delivery
from app.models.user import (
    AdminProfile,
    AuthAuditLog,
    AuthToken,
    CommunityUserProfile,
    OAuthAccount,
    StudentProfile,
    User,
    UserSession,
)

__all__ = [
    "certificate",
    "Task",
    "Notice",
    "Base",
    "AcademicCalendarEntry",
    "ClassAttendance",
    "ClassSession",
    "LoginPageCMS",
    "CourseBooking",
    "CourseCertificate",
    "FinalAttempt",
    "FinalExam",
    "FinalQuestionBank",
    "DiscussionPost",
    "DiscussionVote",
    "User",
    "StudentProfile",
    "CommunityUserProfile",
    "AdminProfile",
    "UserSession",
    "AuthToken",
    "OAuthAccount",
    "AuthAuditLog",
    "AcademicProgramme",
    "AcademicYear",
    "Semester",
    "Subject",
    "ProgrammeSemesterSubject",
    "SubjectChapter",
    "LearningMaterial",
    "StudentAcademicEnrolment",
    "LmsAuditLog",
    "AssessmentAssignment",
    "QuestionBank",
    "QuestionBankQuestion",
    "AssessmentQuiz",
    "AssignmentSubmission",
    "QuizAttempt",
    "CourseFeedbackForm",
    "CourseFeedbackQuestion",
    "CourseFeedbackSubmission",
    "CourseFeedbackAnswer",
    "FinalExaminationResult",
    "ExamResultTeacherRemark",
    "Publication",
    "CourseCategory",
    "Course",
    "CourseInstructor",
    "CourseModule",
    "CourseLesson",
    "CourseEnrolment",
    "PortalSettings",
    "AcademicVideoProgress",
    "VideoPlaybackProgress",
    "VideoPlaybackSession",
    "VideoLessonCompletion",
    "DocumentReadingProgress",
    "DocumentReadingSession",
    "DocumentLessonCompletion",
    "LessonActivityCompletion",
    "DocumentKnowledgeAssessment",
    "DocumentAssessmentQuestion",
    "DocumentAssessmentAttempt",
    "DocumentRereadingCycle",
]
