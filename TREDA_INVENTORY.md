# TREDA inventory at 9791c78
Static inventory. Interaction and data references include demo branches. Names alone do not establish runtime coverage.
## src
| File | Interaction handlers | Data references |
|---|---|---|
| src/App.tsx |  |  |
| src/components/auth/AdminLoginForm.tsx | handleSubmit, onChange, onClick, onExpire, onSubmit, onVerify | authService |
| src/components/auth/AuthLeftPanel.tsx | onClick, onError, setActivePillarIndex |  |
| src/components/auth/Captcha.tsx | onChange, onClick, onExpire, onExpireRef, onVerify, onVerifyRef |  |
| src/components/auth/GoogleSignIn.tsx | handleGoogleClick, onClick, onInitiate |  |
| src/components/auth/PasswordField.tsx | onClick |  |
| src/components/auth/RoleSelector.tsx | onClick, onRoleChange |  |
| src/components/auth/StudentLoginForm.tsx | handleSubmit, onChange, onClick, onExpire, onSubmit, onVerify | authService |
| src/components/auth/UserLoginForm.tsx | handleSubmit, onChange, onClick, onExpire, onSubmit, onVerify | authService |
| src/components/common/Button.tsx |  |  |
| src/components/common/Footer.tsx | onClick, setActiveModal |  |
| src/components/common/Input.tsx |  |  |
| src/components/layout/DashboardHeader.tsx | handleLogout, onClick, onToggleMobileSidebar | authService |
| src/components/layout/StudentSidebar.tsx | onClick, onCloseMobile, onSelectSection | useStudentPortal |
| src/components/layout/UserSidebar.tsx | onClick, onCloseMobile, onSelectSection | useCourseLearning |
| src/components/student/AchievementDashboard/AchievementView.tsx | onClick, setActiveTab | studentData |
| src/components/student/AttendanceDashboard/AttendanceView.tsx |  | studentData |
| src/components/student/ClassPortal/AcademicCalendarView.tsx | onClick, setActiveMonthDate | useStudentPortal |
| src/components/student/ClassPortal/SemesterSelector.tsx | onClick, onSelectSemester | studentData |
| src/components/student/ClassPortal/StudentAssessmentsPanel.tsx | handleDownloadDemoAttachment, handleFileChange, handleGenerateQuiz, handleSubmitDemoAssignment, handleSubmitGeneratedQuiz, onChange, onClick, onClose, onSubmit, setActiveAttempt, setActiveInteractiveQuiz | assessmentDemoStore, authService, localStorage, studentData, useStudentPortal |
| src/components/student/ClassPortal/SubjectCard.tsx | onClick, onOpenSubject |  |
| src/components/student/ClassPortal/SubjectDetailView.tsx | handleConfirmSubmission, handleOpenSubmitModal, onBack, onChange, onClick, onSelectChapterResource, onSubmit, setActiveCategory, setActiveVideo | fetch, useStudentPortal |
| src/components/student/ClassPortal/SubjectMindMap.tsx | onClick, onSelectChapterResource |  |
| src/components/student/ExamPortal/ExamPortalView.tsx | onClick, setActiveTab | authService, studentData |
| src/components/student/ExamPortal/QuizRunner.tsx | handleSelectOption, onClick, onClose | useStudentPortal |
| src/components/student/JournalsNewsletters/JournalsView.tsx | onChange, onClick | studentData |
| src/components/student/PersonalDashboard/PersonalDashboardView.tsx | onClick, onOpenClassPortal, onOpenSubject | assessmentDemoStore, authService, useStudentPortal |
| src/components/student/PersonalDashboard/PersonalTodoPanel.tsx | handleAdd, onChange, onClick, onSubmit | useStudentPortal |
| src/components/user/CoursesPortal/CourseCard.tsx | onClick, onSelectCourse | useCourseLearning |
| src/components/user/CoursesPortal/CourseDiscoveryView.tsx | onChange, onClick, onOpenCourse, onSelectCourse | useCourseLearning |
| src/components/user/CoursesPortal/CourseLearningEnvironment.tsx | handleBackendFeedbackSubmit, handleCompleteActiveVideo, handleCompleteDocument, handleConfirmBooking, handleScoreFinalAssessment, handleScoreModuleQuiz, handleSendFeedback, handleSubmitAssignmentForm, handleSubmitDocAssessment, onChange, onClick, onEnded, onExit, onKeyDown, onLoadedMetadata, onPause, onSeeking, onSubmit, onTimeUpdate, onVis, setActiveActivityType, setActiveModuleIndex, setActiveVideoIndex | authService, coursesData, fetch, useCourseLearning |
| src/components/user/CoursesPortal/CourseOverviewPage.tsx | handleCancelClick, handleEnrollClick, onBack, onClick, onStartLearning | useCourseLearning |
| src/components/user/OverallDashboard/OverallDashboardView.tsx | handleProfileSave, onChange, onClick, onOpenLearning, onSubmit | authService, useCourseLearning |
| src/context/CourseLearningContext.tsx | setActiveCourse, setActiveCourseId, setActiveModuleId, setActiveVideoId | authService, coursesData, localStorage, useCourseLearning |
| src/context/StudentPortalContext.tsx | setActiveCategory, setActiveSemesterState, setActiveSubjectId | authService, localStorage, studentData, useStudentPortal |
| src/data/assessmentDemoData.ts |  |  |
| src/data/coursesData.ts |  |  |
| src/data/studentData.ts |  |  |
| src/main.tsx |  |  |
| src/pages/ActivateAccountPage.tsx | handleSubmit, onChange, onSubmit | authService |
| src/pages/AuthCallbackPage.tsx | handleGoogleCallback | authService |
| src/pages/dashboards/AdminDashboardPlaceholder.tsx | handleLogout, onClick | authService |
| src/pages/dashboards/StudentDashboard.tsx | onBack, onClick, onCloseMobile, onExit, onOpenClassPortal, onOpenCourse, onOpenSubject, onSelectSection, onSelectSemester, onStartLearning, onToggleMobileSidebar | useCourseLearning, useStudentPortal |
| src/pages/dashboards/StudentDashboardPlaceholder.tsx | handleLogout, onClick | authService |
| src/pages/dashboards/UserDashboard.tsx | onBack, onCloseMobile, onExit, onOpenCourse, onOpenLearning, onSelectSection, onStartLearning, onToggleMobileSidebar | useCourseLearning |
| src/pages/dashboards/UserDashboardPlaceholder.tsx | handleLogout, onClick | authService |
| src/pages/ForgotPasswordPage.tsx | handleSubmit, onChange, onExpire, onSubmit, onVerify | authService |
| src/pages/LoginPage.tsx | handleRoleChange, onRoleChange |  |
| src/pages/RegisterPage.tsx | handleSubmit, onChange, onExpire, onSubmit, onVerify | authService |
| src/pages/ResetPasswordPage.tsx | handleSubmit, onChange, onSubmit | authService |
| src/pages/VerifyEmailPage.tsx |  | authService |
| src/routes/AppRoutes.tsx |  |  |
| src/routes/ProtectedRoute.tsx |  | authService |
| src/services/assessmentDemoStore.ts |  | localStorage |
| src/services/authService.ts | handleGoogleCallback | authService, fetch, localStorage, sessionStorage |
| src/types/assessment.ts |  |  |
| src/types/auth.ts |  |  |
| src/types/course.ts |  |  |
| src/types/student.ts |  |  |
## admin/src
| File | Interaction handlers | Data references |
|---|---|---|
| admin/src/AdminApp.tsx | handleLoginSuccess, handleLogout, onLoginSuccess, onLogout, onNavigate, onReturnToLogin, onSelectSection | adminAuthService |
| admin/src/components/auth/AdminCaptcha.tsx | onChange, onClick, onExpire, onExpireRef, onVerify, onVerifyRef |  |
| admin/src/components/common/AdminButton.tsx |  |  |
| admin/src/components/common/AdminInput.tsx |  |  |
| admin/src/components/layout/AdminHeader.tsx | onClick, onLogout | adminAuthService |
| admin/src/components/layout/AdminLayout.tsx | onLogout, onSelectSection | adminDataService |
| admin/src/components/layout/AdminSidebar.tsx | onClick, onSelectSection |  |
| admin/src/components/lms/FinalExamResultsPanel.tsx | handleCreateResult, handleSaveRemark, onChange, onClick, onSubmit | adminAuthService |
| admin/src/components/lms/RichTextEditor.tsx | onChange, onClick, onInput |  |
| admin/src/components/users/BulkStudentImportModal.tsx | onChange, onClick, onClose, onImported | adminAuthService |
| admin/src/components/users/InviteAdminModal.tsx | handleSubmit, onChange, onClick, onClose, onInvited, onSubmit | adminAuthService |
| admin/src/data/initialAdminData.ts |  |  |
| admin/src/main.tsx |  |  |
| admin/src/pages/AdminActivateAccountPage.tsx | handleSubmit, onChange, onClick, onReturnToLogin, onSubmit | adminAuthService |
| admin/src/pages/AdminDashboardOverview.tsx | onClick, onNavigate | adminDataService |
| admin/src/pages/AdminLoginPage.tsx | handleForgotSubmit, handleSubmit, onChange, onClick, onExpire, onLoginSuccess, onSubmit, onVerify | adminAuthService |
| admin/src/pages/AdminResetPasswordPage.tsx | handleSubmit, onChange, onClick, onReturnToLogin, onSubmit | adminAuthService |
| admin/src/pages/cms/LoginPageCMS.tsx | handleChange, handlePublish, handleResetDefaults, handleSaveDraft, onChange, onClick | adminDataService |
| admin/src/pages/lms/AcademicProgramsCMS.tsx | handleAddResource, handleCreateSubject, handleDeleteResource, handleDeleteSubject, handleProgrammeChange, handleSaveProgramme, handleSaveSemester, handleSelectSubject, handleSemesterChange, handleToggleProgrammeActive, onChange, onClick, onSubmit, setActiveFolder, setActiveSubject | adminAuthService, adminDataService |
| admin/src/pages/lms/AssessmentManagerCMS.tsx | handleApproveBank, handleAssignmentFileSelect, handleResetDemo, handleToggleBankPublish, handleUploadQuestionBank, onChange, onClick, onSubmit, setActiveTab | adminAuthService, adminDataService, assessmentDemoStore |
| admin/src/pages/lms/CourseFeedbackCMS.tsx | handleCloseForm, handleDeleteQuestion, handleMoveQuestion, handlePublishForm, handleSaveForm, handleSaveQuestion, onChange, onClick, onSubmit | adminAuthService |
| admin/src/pages/lms/CourseManagerCMS.tsx | handleArchiveCourse, handleAssignInstructor, handleCreateCourse, handleDeleteCourse, handleDeleteLesson, handleDeleteLessonMaterial, handleDeleteLessonVideo, handleDeleteModule, handleRemoveInstructor, handleReorderLesson, handleReorderModule, handleSaveCourseDefaultReadingDuration, handleSaveDocAssessment, handleSaveLesson, handleSaveLessonMaterial, handleSaveModule, handleSelectCourse, handleToggleDocAssessmentPublish, handleToggleLessonPublish, handleToggleMaterialPublish, handleToggleModulePublish, handleToggleStatus, handleUploadLessonVideo, onChange, onClick, onSubmit | adminAuthService, adminDataService |
| admin/src/pages/operations/SessionBookingsCMS.tsx | handleCancelBooking, handleConfirmBooking, handleOpenModal, onChange, onClick, onSubmit | adminDataService |
| admin/src/pages/users/AuditLogsCMS.tsx | onChange, onClick | adminDataService |
| admin/src/pages/users/UserManagerCMS.tsx | handleAddUser, handleResendActivation, handleResetPassword, handleToggleStatus, onChange, onClick, onClose, onImported, onInvited, onSubmit | adminAuthService, adminDataService |
| admin/src/services/adminAuthService.ts | onProgress | adminAuthService, fetch, sessionStorage |
| admin/src/services/adminDataService.ts |  | adminDataService, localStorage |
| admin/src/types/admin.ts |  |  |
## FastAPI routes
| Method | Path | Handler |
|---|---|---|
| PATCH | /api/v1/admin/academic/chapters/{chapter_id} | admin_update_chapter |
| DELETE | /api/v1/admin/academic/chapters/{chapter_id} | admin_delete_chapter |
| GET | /api/v1/admin/academic/enrolments | admin_list_enrolments |
| POST | /api/v1/admin/academic/enrolments | admin_create_enrolment |
| PATCH | /api/v1/admin/academic/enrolments/{enrolment_id}/semester | admin_progress_enrolment_semester |
| PATCH | /api/v1/admin/academic/enrolments/{enrolment_id}/status | admin_update_enrolment_status |
| PATCH | /api/v1/admin/academic/materials/{material_id} | admin_update_material |
| DELETE | /api/v1/admin/academic/materials/{material_id} | admin_delete_material |
| GET | /api/v1/admin/academic/materials/{material_id}/download | admin_download_material |
| GET | /api/v1/admin/academic/programmes | admin_list_programmes |
| POST | /api/v1/admin/academic/programmes | admin_create_programme |
| GET | /api/v1/admin/academic/programmes/{programme_id} | admin_get_programme |
| PATCH | /api/v1/admin/academic/programmes/{programme_id} | admin_update_programme |
| DELETE | /api/v1/admin/academic/programmes/{programme_id} | admin_delete_programme |
| GET | /api/v1/admin/academic/programmes/{programme_id}/semesters | admin_list_semesters |
| POST | /api/v1/admin/academic/programmes/{programme_id}/semesters | admin_create_semester |
| PATCH | /api/v1/admin/academic/semesters/{semester_id} | admin_update_semester |
| GET | /api/v1/admin/academic/semesters/{semester_id}/subjects | admin_list_semester_subjects |
| POST | /api/v1/admin/academic/semesters/{semester_id}/subjects | admin_map_semester_subject |
| DELETE | /api/v1/admin/academic/semesters/{semester_id}/subjects/{subject_id} | admin_unmap_semester_subject |
| GET | /api/v1/admin/academic/subjects | admin_list_subjects |
| POST | /api/v1/admin/academic/subjects | admin_create_subject |
| PATCH | /api/v1/admin/academic/subjects/{subject_id} | admin_update_subject |
| DELETE | /api/v1/admin/academic/subjects/{subject_id} | admin_delete_subject |
| GET | /api/v1/admin/academic/subjects/{subject_id}/chapters | admin_list_chapters |
| POST | /api/v1/admin/academic/subjects/{subject_id}/chapters | admin_create_chapter |
| GET | /api/v1/admin/academic/subjects/{subject_id}/materials | admin_list_materials |
| POST | /api/v1/admin/academic/subjects/{subject_id}/materials | admin_create_material |
| POST | /api/v1/admin/academic/subjects/{subject_id}/materials/upload | admin_upload_material |
| GET | /api/v1/admin/academic/years | admin_list_academic_years |
| POST | /api/v1/admin/academic/years | admin_create_academic_year |
| PATCH | /api/v1/admin/academic/years/{year_id} | admin_update_academic_year |
| GET | /api/v1/admin/assessments/assignments | admin_list_assignments |
| POST | /api/v1/admin/assessments/assignments | admin_create_assignment |
| PATCH | /api/v1/admin/assessments/assignments/{assignment_id} | admin_update_assignment |
| DELETE | /api/v1/admin/assessments/assignments/{assignment_id} | admin_delete_assignment |
| POST | /api/v1/admin/assessments/assignments/{assignment_id}/attachment | admin_upload_assignment_attachment |
| GET | /api/v1/admin/assessments/assignments/{assignment_id}/attachment | admin_download_assignment_attachment |
| GET | /api/v1/admin/assessments/attempts | admin_list_quiz_attempts |
| GET | /api/v1/admin/assessments/final-results | admin_list_final_exam_results |
| POST | /api/v1/admin/assessments/final-results | admin_create_final_exam_result |
| PUT | /api/v1/admin/assessments/final-results/{result_id}/remark | admin_upsert_teacher_remark |
| GET | /api/v1/admin/assessments/question-banks | admin_list_question_banks |
| POST | /api/v1/admin/assessments/question-banks | admin_create_question_bank |
| POST | /api/v1/admin/assessments/question-banks/upload | admin_upload_question_bank |
| PATCH | /api/v1/admin/assessments/question-banks/{bank_id} | admin_update_question_bank |
| POST | /api/v1/admin/assessments/question-banks/{bank_id}/approve | admin_approve_question_bank |
| POST | /api/v1/admin/assessments/question-banks/{bank_id}/questions | admin_add_question |
| GET | /api/v1/admin/assessments/question-banks/{bank_id}/source | admin_download_question_bank_source |
| PATCH | /api/v1/admin/assessments/questions/{question_id} | admin_update_question |
| DELETE | /api/v1/admin/assessments/questions/{question_id} | admin_delete_question |
| GET | /api/v1/admin/assessments/quizzes | admin_list_quizzes |
| POST | /api/v1/admin/assessments/quizzes | admin_create_quiz |
| PATCH | /api/v1/admin/assessments/quizzes/{quiz_id} | admin_update_quiz |
| DELETE | /api/v1/admin/assessments/quizzes/{quiz_id} | admin_delete_quiz |
| GET | /api/v1/admin/assessments/submissions | admin_list_submissions |
| GET | /api/v1/admin/assessments/submissions/{submission_id}/download | admin_download_submission |
| PATCH | /api/v1/admin/assessments/submissions/{submission_id}/review | admin_review_submission |
| GET | /api/v1/admin/courses | admin_list_courses |
| POST | /api/v1/admin/courses | admin_create_course |
| GET | /api/v1/admin/courses/categories | admin_list_categories |
| POST | /api/v1/admin/courses/categories | admin_create_category |
| PATCH | /api/v1/admin/courses/categories/{category_id} | admin_update_category |
| DELETE | /api/v1/admin/courses/categories/{category_id} | admin_delete_category |
| PATCH | /api/v1/admin/courses/lessons/{lesson_id} | admin_update_lesson |
| DELETE | /api/v1/admin/courses/lessons/{lesson_id} | admin_delete_lesson |
| POST | /api/v1/admin/courses/lessons/{lesson_id}/materials | admin_create_lesson_material |
| POST | /api/v1/admin/courses/lessons/{lesson_id}/materials/upload | admin_upload_lesson_material |
| DELETE | /api/v1/admin/courses/lessons/{lesson_id}/video | admin_delete_lesson_video |
| POST | /api/v1/admin/courses/lessons/{lesson_id}/video/upload | admin_upload_lesson_video |
| PATCH | /api/v1/admin/courses/materials/{material_id} | admin_update_lesson_material |
| DELETE | /api/v1/admin/courses/materials/{material_id} | admin_delete_lesson_material |
| GET | /api/v1/admin/courses/materials/{material_id}/assessment | admin_get_doc_assessment |
| PUT | /api/v1/admin/courses/materials/{material_id}/assessment | admin_save_doc_assessment |
| GET | /api/v1/admin/courses/materials/{material_id}/assessment/attempts | admin_get_doc_assessment_attempts |
| GET | /api/v1/admin/courses/materials/{material_id}/assessment/learners/{user_id}/history | admin_get_doc_assessment_learner_history |
| POST | /api/v1/admin/courses/materials/{material_id}/assessment/publish | admin_publish_doc_assessment |
| POST | /api/v1/admin/courses/materials/{material_id}/assessment/unpublish | admin_unpublish_doc_assessment |
| GET | /api/v1/admin/courses/materials/{material_id}/download | admin_download_lesson_material |
| POST | /api/v1/admin/courses/materials/{material_id}/replace | admin_replace_lesson_material |
| PATCH | /api/v1/admin/courses/modules/{module_id} | admin_update_module |
| DELETE | /api/v1/admin/courses/modules/{module_id} | admin_delete_module |
| POST | /api/v1/admin/courses/modules/{module_id}/lessons | admin_create_lesson |
| PUT | /api/v1/admin/courses/modules/{module_id}/lessons/reorder | admin_reorder_lessons |
| GET | /api/v1/admin/courses/{course_id} | admin_get_course |
| PATCH | /api/v1/admin/courses/{course_id} | admin_update_course |
| DELETE | /api/v1/admin/courses/{course_id} | admin_delete_course |
| GET | /api/v1/admin/courses/{course_id}/analytics | admin_get_course_analytics |
| POST | /api/v1/admin/courses/{course_id}/archive | admin_archive_course |
| GET | /api/v1/admin/courses/{course_id}/enrolments | admin_list_course_enrolments |
| POST | /api/v1/admin/courses/{course_id}/instructors | admin_assign_instructor |
| DELETE | /api/v1/admin/courses/{course_id}/instructors/{instructor_id} | admin_remove_instructor |
| POST | /api/v1/admin/courses/{course_id}/modules | admin_create_module |
| PUT | /api/v1/admin/courses/{course_id}/modules/reorder | admin_reorder_modules |
| POST | /api/v1/admin/courses/{course_id}/publish | admin_publish_course |
| POST | /api/v1/admin/courses/{course_id}/unpublish | admin_unpublish_course |
| GET | /api/v1/admin/feedback/forms | admin_list_feedback_forms |
| POST | /api/v1/admin/feedback/forms | admin_create_feedback_form |
| PATCH | /api/v1/admin/feedback/forms/{form_id} | admin_update_feedback_form |
| GET | /api/v1/admin/feedback/forms/{form_id}/analytics | admin_feedback_analytics |
| POST | /api/v1/admin/feedback/forms/{form_id}/close | admin_close_feedback_form |
| POST | /api/v1/admin/feedback/forms/{form_id}/publish | admin_publish_feedback_form |
| POST | /api/v1/admin/feedback/forms/{form_id}/questions | admin_add_feedback_question |
| POST | /api/v1/admin/feedback/forms/{form_id}/reorder | admin_reorder_feedback_questions |
| PATCH | /api/v1/admin/feedback/questions/{question_id} | admin_update_feedback_question |
| DELETE | /api/v1/admin/feedback/questions/{question_id} | admin_delete_feedback_question |
| GET | /api/v1/admin/users | admin_list_users |
| POST | /api/v1/admin/users/admins | admin_invite_administrator |
| POST | /api/v1/admin/users/students | admin_create_student |
| POST | /api/v1/admin/users/students/bulk-import | admin_bulk_import_students |
| GET | /api/v1/admin/users/{user_id} | admin_get_user |
| POST | /api/v1/admin/users/{user_id}/resend-activation | admin_resend_activation |
| POST | /api/v1/admin/users/{user_id}/reset-password | admin_initiate_password_reset |
| PATCH | /api/v1/admin/users/{user_id}/status | admin_update_status |
| POST | /api/v1/auth/activate-account | activate_account |
| POST | /api/v1/auth/change-password | change_password |
| POST | /api/v1/auth/forgot-password | forgot_password |
| POST | /api/v1/auth/google/callback | google_oauth_callback |
| GET | /api/v1/auth/google/login | initiate_google_oauth |
| POST | /api/v1/auth/login/admin | login_admin |
| POST | /api/v1/auth/login/student | login_student |
| POST | /api/v1/auth/login/user | login_community_user |
| POST | /api/v1/auth/logout | logout |
| POST | /api/v1/auth/logout-all | logout_all_devices |
| GET | /api/v1/auth/me | get_current_user |
| POST | /api/v1/auth/register | register_user |
| POST | /api/v1/auth/resend-verification | resend_verification |
| POST | /api/v1/auth/reset-password | reset_password |
| GET | /api/v1/auth/sessions | list_active_sessions |
| GET | /api/v1/auth/validate-token | validate_auth_token |
| POST | /api/v1/auth/verify-email | verify_email |
| GET | /api/v1/courses | learner_discover_courses |
| GET | /api/v1/courses/categories | learner_list_categories |
| GET | /api/v1/courses/enrolments/me | learner_list_my_enrolments |
| POST | /api/v1/courses/enrolments/{enrolment_id}/cancel | learner_cancel_my_enrolment |
| GET | /api/v1/courses/{course_id} | learner_get_course_detail |
| POST | /api/v1/courses/{course_id}/enrol | learner_enrol_in_course |
| GET | /api/v1/courses/{course_id}/feedback-forms | learner_list_course_feedback_forms |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id} | learner_get_lesson_detail |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/complete | learner_complete_text_or_external_lesson |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/assessment | learner_get_doc_assessment |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/assessment/submit | learner_submit_doc_assessment |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/complete | learner_complete_doc_material |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/download | learner_download_lesson_material |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/progress | learner_get_doc_progress |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/start | learner_start_doc_session |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/{session_id}/end | learner_end_doc_session |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/{session_id}/progress | learner_update_doc_progress |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/view | learner_view_lesson_material |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/playback | learner_get_video_playback |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/progress | learner_get_video_progress |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/session/start | learner_start_video_session |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/session/{session_id}/end | learner_end_video_session |
| POST | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/session/{session_id}/progress | learner_update_video_progress |
| GET | /api/v1/courses/{course_id}/lessons/{lesson_id}/video/stream | learner_stream_local_video |
| GET | /api/v1/courses/{course_id}/progress | learner_get_course_progress |
| POST | /api/v1/feedback-forms/{form_id}/submit | learner_submit_course_feedback |
| GET | /api/v1/student/academic/enrolment | student_get_enrolment |
| GET | /api/v1/student/academic/materials/{material_id}/download | student_download_material |
| GET | /api/v1/student/academic/subjects | student_list_subjects |
| GET | /api/v1/student/academic/subjects/{subject_id} | student_get_subject_detail |
| GET | /api/v1/student/assessments/assignments/{assignment_id}/attachment | student_download_assignment_attachment |
| POST | /api/v1/student/assessments/assignments/{assignment_id}/submit | student_submit_assignment |
| GET | /api/v1/student/assessments/attempts | student_list_my_attempts |
| POST | /api/v1/student/assessments/attempts/{attempt_id}/submit | student_submit_quiz_attempt |
| GET | /api/v1/student/assessments/final-results | student_list_final_exam_results |
| POST | /api/v1/student/assessments/question-banks/{bank_id}/generate | student_generate_quiz_from_bank |
| POST | /api/v1/student/assessments/quizzes/{quiz_id}/generate | student_generate_quiz |
| GET | /api/v1/student/assessments/subjects/{subject_id}/assignments | student_list_subject_assignments |
| GET | /api/v1/student/assessments/subjects/{subject_id}/question-banks | student_list_subject_question_banks |
| GET | /api/v1/student/assessments/subjects/{subject_id}/quizzes | student_list_subject_quizzes |
| GET | /health | health_check_health_get |
## SQLAlchemy tables
| Table | Columns |
|---|---|
| academic_programmes | id, code, name, department, degree_type, duration_label, total_semesters, description, is_active, deleted_at, created_at, updated_at |
| academic_years | id, label, start_date, end_date, is_current, is_active, created_at, updated_at |
| course_categories | id, name, slug, description, image_url, is_active, sort_order, created_at, updated_at |
| users | id, full_name, email, username, mobile, password_hash, role, status, is_email_verified, failed_login_attempts, locked_until, last_verification_sent_at, terms_accepted_at, created_at, updated_at |
| admin_profiles | user_id, is_super_admin, title, department, invited_by_id |
| auth_audit_logs | id, actor_user_id, target_user_id, action, category, details, ip_address, created_at |
| auth_tokens | id, user_id, token_type, token_hash, expires_at, used_at, created_at |
| community_user_profiles | user_id, department, qualification, address, date_of_birth, avatar_url |
| courses | id, category_id, title, slug, course_code, short_description, description, summary, thumbnail_url, language, supported_languages, difficulty_level, estimated_hours, default_doc_reading_seconds, course_type, price, is_free, allow_students, allow_community_users, status, learning_outcomes, prerequisites, created_by_id, deleted_at, created_at, updated_at |
| lms_audit_logs | id, actor_user_id, action, entity_type, entity_id, details, metadata_json, ip_address, created_at |
| oauth_accounts | id, user_id, provider, provider_user_id, provider_email, created_at |
| semesters | id, programme_id, semester_number, name, is_active, created_at, updated_at |
| student_profiles | user_id, student_id, department, programme, academic_year, current_semester, date_of_birth, enrolled_details |
| subjects | id, code, name, credits, hours, faculty_user_id, faculty_name, faculty_role, description, color_accent, mind_map_topics, is_active, deleted_at, created_at, updated_at |
| user_sessions | id, user_id, token_hash, csrf_token_hash, remember_me, ip_address, user_agent, expires_at, revoked_at, created_at |
| assessment_assignments | id, title, description, instructions, content_method, rich_text_content, attachment_name, attachment_file_type, attachment_file_size, attachment_storage_key, attachment_mime_type, scope, programme_id, semester_id, subject_id, course_id, max_marks, allowed_submission_types, publication_at, deadline_at, status, created_by, created_at, updated_at |
| course_enrolments | id, user_id, course_id, status, enrolled_at, completed_at, cancelled_at, created_at, updated_at |
| course_instructors | id, course_id, instructor_user_id, display_name, designation, organization, bio, avatar_url, is_primary, created_at |
| course_modules | id, course_id, title, description, sequence_order, estimated_minutes, is_published, created_at, updated_at |
| final_examination_results | id, exam_name, subject_code, subject_name, programme_id, course_id, student_id, marks_obtained, max_marks, grade, result_status, evaluated_date, created_at, updated_at |
| programme_semester_subjects | id, semester_id, subject_id, is_elective, sort_order, created_at |
| question_banks | id, title, description, programme_id, semester_id, subject_id, course_id, subject_or_course_label, category, source_filename, source_file_size, source_mime_type, storage_provider, storage_key, uploaded_at, extraction_status, extraction_error, total_extracted_count, valid_extracted_count, needs_correction_count, duplicate_count, failed_count, is_approved, is_published, created_by, created_at, updated_at |
| student_academic_enrolments | id, student_user_id, programme_id, academic_year_id, current_semester_id, status, enrolled_at, completed_at, created_at, updated_at |
| subject_chapters | id, subject_id, chapter_number, title, description, recommended_hours, topics, learning_outcomes, sort_order, created_at, updated_at |
| assessment_quizzes | id, title, instructions, scope, programme_id, semester_id, subject_id, course_id, question_bank_id, questions_to_present, max_marks, passing_percentage, time_limit_minutes, publication_at, closing_at, status, created_by, created_at, updated_at |
| assignment_submissions | id, reference_code, assignment_id, student_id, submission_type, text_content, file_name, file_size, storage_key, mime_type, submitted_at, previous_submission_at, is_late, status, marks, feedback, reviewed_by, reviewed_at |
| course_feedback_forms | id, course_id, module_id, title, description, instructions, status, version, allow_resubmission, is_anonymous, created_by, published_at, created_at, updated_at |
| course_lessons | id, module_id, title, description, lesson_type, sequence_order, duration_seconds, content_text, resource_url, video_provider, bunny_video_id, video_storage_key, video_mime_type, video_file_size_bytes, video_upload_status, video_processing_status, video_active, video_version, video_resolution, is_transcoded, key_takeaways, is_published, created_at, updated_at |
| exam_result_teacher_remarks | id, result_id, student_id, author_id, remark_text, positive_feedback, areas_for_improvement, general_comments, status, published_at, created_at, updated_at |
| question_bank_questions | id, bank_id, question_order, question_type, category, question_text, options, option_labels, correct_option_index, correct_boolean, expected_answer, explanation, marks, validation_status, validation_note, is_approved, created_at |
| course_feedback_questions | id, form_id, sequence_order, question_type, question_text, is_required, options, rating_labels, created_at |
| course_feedback_submissions | id, form_id, course_id, student_id, form_version, submitted_at, updated_at |
| learning_materials | id, subject_id, chapter_id, lesson_id, material_type, title, description, file_url, video_provider, bunny_video_id, duration_seconds, required_reading_seconds, content_version, file_type, file_size, storage_provider, storage_key, original_filename, mime_type, file_size_bytes, folder, language_code, key_takeaways, metadata_json, sort_order, is_published, deleted_at, created_at, updated_at |
| lesson_activity_completions | id, user_id, course_id, lesson_id, lesson_type, content_hash, completed_at, created_at |
| quiz_attempts | id, attempt_number, student_id, quiz_id, question_bank_id, programme_id, semester_id, subject_id, selected_question_ids, presented_questions, submitted_answers, total_questions, correct_count, incorrect_count, unanswered_count, score, max_score, percentage, passing_percentage, passed, time_limit_minutes, expires_at, status, created_at, submitted_at |
| video_lesson_completions | id, user_id, course_id, lesson_id, video_version, duration_seconds, completed_at, created_at |
| video_playback_progress | id, user_id, course_id, lesson_id, last_position_seconds, max_watched_seconds, accumulated_watched_seconds, watched_segments, video_version, duration_seconds, active_session_id, last_event_at, created_at, updated_at |
| course_feedback_answers | id, submission_id, question_id, rating_value, text_value, choice_value, boolean_value |
| document_knowledge_assessments | id, course_id, lesson_id, material_id, content_version, title, description, is_published, review_position_policy, created_by_id, created_at, updated_at |
| document_lesson_completions | id, user_id, course_id, lesson_id, material_id, content_version, required_reading_seconds, accumulated_active_seconds, completed_at, created_at |
| document_reading_progress | id, user_id, course_id, lesson_id, material_id, current_page, total_pages, visited_pages, scroll_percent, reached_end, end_confirmed_at, content_version, accumulated_active_seconds, last_active_at, review_attempts, created_at, updated_at |
| video_playback_sessions | id, progress_id, user_id, lesson_id, started_at, last_heartbeat_at, ended_at, start_position_seconds, last_position_seconds, eligible_seconds, playback_rate, last_sequence, status |
| document_assessment_attempts | id, assessment_id, user_id, course_id, lesson_id, material_id, content_version, attempt_number, unlocked_by_cycle_id, client_submission_id, selected_answers, correct_count, total_questions, score_percentage, passed, submitted_at, created_at |
| document_assessment_questions | id, assessment_id, question_text, options, correct_option_id, explanation, display_order, created_at, updated_at |
| document_rereading_cycles | id, user_id, course_id, lesson_id, material_id, assessment_id, content_version, cycle_number, failed_attempt_id, failed_attempt_number, review_position_policy, starting_page, current_page, total_pages, max_page_visited, visited_pages, scroll_percent, reached_end, end_confirmed_at, required_reading_seconds, accumulated_active_seconds, status, started_at, completed_at, last_active_at, created_at, updated_at |
| document_reading_sessions | id, progress_id, user_id, material_id, rereading_cycle_id, started_at, last_heartbeat_at, last_activity_at, ended_at, eligible_seconds, last_sequence, status |
## Backend modules and test cases
- **alembic/env.py** run_migrations_offline, run_migrations_online
- **alembic/versions/0001_initial_auth_and_users.py** upgrade, downgrade
- **alembic/versions/0002_academic_structure.py** upgrade, downgrade
- **alembic/versions/0003_courses_and_enrolments.py** upgrade, downgrade
- **alembic/versions/0004_academic_file_uploads.py** upgrade, downgrade
- **alembic/versions/0005_programme_degree_type.py** upgrade, downgrade
- **alembic/versions/0006_assessments_and_submissions.py** upgrade, downgrade
- **alembic/versions/0007_question_bank_upload_and_quiz_attempts.py** upgrade, downgrade
- **alembic/versions/0008_course_feedback_and_teacher_remarks.py** upgrade, downgrade
- **alembic/versions/0009_quiz_passing_and_time_limit.py** upgrade, downgrade
- **alembic/versions/0010_quiz_attempt_timer_and_pass_result.py** upgrade, downgrade
- **alembic/versions/0011_stage3a_video_doc_infra.py** upgrade, downgrade
- **alembic/versions/0012_stage3b_progress_tracking.py** upgrade, downgrade
- **alembic/versions/0013_stage3c1_video_completion.py** upgrade, downgrade
- **alembic/versions/0014_stage3c2_document_completion.py** upgrade, downgrade
- **alembic/versions/0015_stage3c3_doc_assessments.py** upgrade, downgrade
- **alembic/versions/0016_stage3c4_rereading_retakes.py** upgrade, downgrade
- **alembic/versions/0017_stage3d_lesson_completions.py** upgrade, downgrade
- **app/api/deps.py** _is_trusted_proxy, get_client_ip, rate_limit_dependency, get_current_session_and_user, verify_csrf, require_role, require_role_csrf, require_admin_csrf, require_super_admin_csrf
- **app/api/v1/admin_academic.py** admin_list_programmes, admin_create_programme, admin_get_programme, admin_update_programme, admin_delete_programme, admin_list_academic_years, admin_create_academic_year, admin_update_academic_year, admin_list_semesters, admin_create_semester, admin_update_semester, admin_list_subjects, admin_create_subject, admin_update_subject, admin_delete_subject, admin_list_semester_subjects, admin_map_semester_subject, admin_unmap_semester_subject, admin_list_chapters, admin_create_chapter, admin_update_chapter, admin_delete_chapter, admin_list_materials, admin_create_material, admin_upload_material, admin_download_material, admin_update_material, admin_delete_material, admin_list_enrolments, admin_create_enrolment, admin_progress_enrolment_semester, admin_update_enrolment_status
- **app/api/v1/admin_assessments.py** admin_list_assignments, admin_create_assignment, admin_update_assignment, admin_delete_assignment, admin_upload_assignment_attachment, admin_download_assignment_attachment, admin_list_question_banks, admin_create_question_bank, admin_upload_question_bank, admin_approve_question_bank, admin_download_question_bank_source, admin_update_question_bank, admin_add_question, admin_update_question, admin_delete_question, admin_list_quizzes, admin_create_quiz, admin_update_quiz, admin_delete_quiz, admin_list_submissions, admin_review_submission, admin_download_submission, admin_list_quiz_attempts, admin_list_final_exam_results, admin_create_final_exam_result, admin_upsert_teacher_remark
- **app/api/v1/admin_courses.py** admin_list_categories, admin_create_category, admin_update_category, admin_delete_category, admin_list_courses, admin_create_course, admin_get_course, admin_update_course, admin_publish_course, admin_unpublish_course, admin_archive_course, admin_delete_course, admin_assign_instructor, admin_remove_instructor, admin_create_module, admin_reorder_modules, admin_update_module, admin_delete_module, admin_create_lesson, admin_reorder_lessons, admin_update_lesson, admin_delete_lesson, admin_create_lesson_material, admin_upload_lesson_material, admin_replace_lesson_material, admin_download_lesson_material, admin_update_lesson_material, admin_delete_lesson_material, admin_list_course_enrolments, admin_upload_lesson_video, admin_delete_lesson_video, admin_get_doc_assessment, admin_save_doc_assessment, admin_publish_doc_assessment, admin_unpublish_doc_assessment, admin_get_doc_assessment_attempts, admin_get_doc_assessment_learner_history, admin_get_course_analytics
- **app/api/v1/admin_feedback.py** admin_list_feedback_forms, admin_create_feedback_form, admin_update_feedback_form, admin_publish_feedback_form, admin_close_feedback_form, admin_add_feedback_question, admin_update_feedback_question, admin_delete_feedback_question, admin_reorder_feedback_questions, admin_feedback_analytics
- **app/api/v1/admin_users.py** admin_list_users, admin_get_user, admin_create_student, admin_bulk_import_students, admin_invite_administrator, admin_update_status, admin_initiate_password_reset, admin_resend_activation
- **app/api/v1/auth.py** _verify_captcha_or_400, register_user, login_community_user, login_student, login_admin, logout, logout_all_devices, get_current_user, list_active_sessions, validate_auth_token, verify_email, resend_verification, activate_account, forgot_password, reset_password, change_password
- **app/api/v1/courses.py** learner_list_categories, learner_discover_courses, learner_list_my_enrolments, learner_cancel_my_enrolment, learner_get_course_detail, learner_enrol_in_course, learner_get_lesson_detail, learner_download_lesson_material, learner_view_lesson_material, learner_get_video_playback, learner_stream_local_video, learner_get_video_progress, learner_start_video_session, learner_update_video_progress, learner_end_video_session, learner_get_doc_progress, learner_start_doc_session, learner_update_doc_progress, learner_end_doc_session, learner_complete_doc_material, learner_get_doc_assessment, learner_submit_doc_assessment, learner_get_course_progress, learner_complete_text_or_external_lesson
- **app/api/v1/oauth.py** initiate_google_oauth, google_oauth_callback
- **app/api/v1/student_academic.py** student_get_enrolment, student_list_subjects, student_get_subject_detail, student_download_material
- **app/api/v1/student_assessments.py** student_list_subject_assignments, student_submit_assignment, student_download_assignment_attachment, student_list_subject_quizzes, student_list_subject_question_banks, student_generate_quiz, student_generate_quiz_from_bank, student_submit_quiz_attempt, student_list_my_attempts, student_list_final_exam_results
- **app/api/v1/student_feedback.py** learner_list_course_feedback_forms, learner_submit_course_feedback
- **app/cli/create_super_admin.py** _run_setup, main
- **app/core/config.py** Settings, get_settings
- **app/core/security.py** utc_now, normalize_dt, hash_password, verify_password, validate_password_strength, generate_opaque_token, hash_token, constant_time_compare, compute_session_expiry, set_session_cookies, clear_session_cookies
- **app/db/session.py** Base, get_db
- **app/main.py** create_app
- **app/models/__init__.py** 
- **app/models/academic.py** AcademicProgramme, AcademicYear, Semester, Subject, ProgrammeSemesterSubject, SubjectChapter, LearningMaterial, StudentAcademicEnrolment
- **app/models/assessment.py** AssessmentAssignment, QuestionBank, QuestionBankQuestion, AssessmentQuiz, AssignmentSubmission, QuizAttempt
- **app/models/audit.py** LmsAuditLog
- **app/models/course.py** CourseCategory, Course, CourseInstructor, CourseModule, CourseLesson, CourseEnrolment
- **app/models/document_assessment.py** DocumentKnowledgeAssessment, DocumentAssessmentQuestion, DocumentAssessmentAttempt, DocumentRereadingCycle
- **app/models/feedback_and_remarks.py** CourseFeedbackForm, CourseFeedbackQuestion, CourseFeedbackSubmission, CourseFeedbackAnswer, FinalExaminationResult, ExamResultTeacherRemark
- **app/models/progress.py** VideoPlaybackProgress, VideoPlaybackSession, DocumentReadingProgress, DocumentReadingSession, VideoLessonCompletion, DocumentLessonCompletion, LessonActivityCompletion
- **app/models/user.py** utc_now, User, StudentProfile, CommunityUserProfile, AdminProfile, UserSession, AuthToken, OAuthAccount, AuthAuditLog
- **app/schemas/academic.py** AcademicProgrammeCreate, AcademicProgrammeUpdate, AcademicProgrammeResponse, AcademicYearCreate, AcademicYearUpdate, AcademicYearResponse, SemesterCreate, SemesterUpdate, SemesterResponse, SubjectCreate, SubjectUpdate, SubjectResponse, SemesterSubjectMapRequest, SemesterSubjectMappingResponse, SubjectChapterCreate, SubjectChapterUpdate, SubjectChapterResponse, LearningMaterialCreate, LearningMaterialUpdate, LearningMaterialResponse, EnrolmentCreateRequest, EnrolmentProgressSemesterRequest, EnrolmentStatusUpdateRequest, StudentEnrolmentResponse, StudentEnrolmentDetailResponse, StudentSubjectSummaryResponse, StudentSubjectDetailResponse
- **app/schemas/assessment.py** AssignmentAttachmentSchema, AssignmentCreate, AssignmentUpdate, AssignmentResponse, QuestionBankQuestionCreate, QuestionBankCreate, QuizCreate, QuestionBankUpdate, QuestionBankQuestionResponse, QuestionBankResponse, QuizUpdate, QuizResponse, AssignmentSubmissionResponse, AssignmentSubmissionReview, StudentAssignmentResponse, StudentQuizResponse, StudentQuizQuestionOption, StudentQuizQuestion, StudentGeneratedQuizResponse, StudentQuizSubmitRequest, StudentQuizResultResponse, AdminQuizAttemptResponse
- **app/schemas/auth.py** UserProfileResponse, AuthSuccessResponse, MessageResponse, TokenValidationResponse, RegisterRequest, UserLoginRequest, StudentLoginRequest, AdminLoginRequest, VerifyEmailRequest, ResendVerificationRequest, ForgotPasswordRequest, ResetPasswordRequest, ChangePasswordRequest, ActivateAccountRequest, GoogleCallbackRequest, SessionInfoResponse, AdminUserListItem, PaginatedUsersResponse, CreateStudentRequest, InviteAdminRequest, UpdateUserStatusRequest, BulkRowError, BulkImportSummaryResponse
- **app/schemas/course.py** CourseCategoryCreate, CourseCategoryUpdate, CourseCategoryResponse, CourseInstructorAssignRequest, CourseInstructorResponse, LessonMaterialCreate, LessonMaterialUpdate, LessonMaterialResponse, CourseLessonCreate, CourseLessonUpdate, ReorderIdsRequest, CourseLessonResponse, CourseModuleCreate, CourseModuleUpdate, CourseModuleResponse, CourseCreate, CourseUpdate, CourseResponse, CourseDetailResponse, PaginatedCoursesResponse, CourseEnrolmentResponse, LearnerLessonSummaryResponse, VideoPlaybackResponse, DocumentSectionResponse, DocumentViewResponse, LearnerModuleResponse, LearnerCourseDetailResponse
- **app/schemas/document_assessment.py** AssessmentOptionSchema, AdminAssessmentQuestionInput, AdminDocumentAssessmentUpsertRequest, AdminAssessmentQuestionResponse, AdminDocumentAssessmentResponse, AdminDocumentAssessmentOverviewResponse, AdminAttemptAnswerReview, AdminDocumentAssessmentAttemptResponse, RereadingCycleSummaryResponse, AdminRereadingSessionAuditItem, AdminRereadingCycleAuditResponse, AdminDocumentCompletionAuditItem, AdminLearnerHistoryTimelineItem, AdminLearnerDocumentHistoryResponse, LearnerAssessmentQuestionResponse, LearnerAnswerItemInput, LearnerDocumentAssessmentSubmitRequest, LearnerAttemptQuestionFeedback, LearnerDocumentAssessmentAttemptResponse, LearnerDocumentAssessmentResponse
- **app/schemas/feedback_and_remarks.py** FeedbackQuestionCreate, FeedbackQuestionResponse, FeedbackFormCreate, FeedbackFormUpdate, FeedbackFormResponse, FeedbackQuestionReorderRequest, FeedbackAnswerSubmit, FeedbackSubmissionCreate, StudentFeedbackAnswerResponse, StudentFeedbackSubmissionSummary, StudentFeedbackFormResponse, QuestionRatingAverage, AdminFeedbackAnswerDetail, AdminFeedbackSubmissionDetail, AdminFeedbackAnalyticsResponse, FinalExamResultCreate, TeacherRemarkUpsert, TeacherRemarkResponse, FinalExamResultResponse
- **app/schemas/progress.py** VideoProgressUpdateRequest, VideoProgressResponse, VideoPlaybackSessionStartResponse, DocumentProgressUpdateRequest, DocumentProgressResponse, DocumentReadingSessionStartResponse, LessonProgressItemResponse, ModuleProgressResponse, LearnerCourseProgressResponse, AdminLearnerCourseProgressSummary, AdminCourseAnalyticsResponse
- **app/services/academic_service.py** log_lms_audit, _parse_uuid, to_programme_response, to_year_response, to_semester_response, to_subject_response, to_chapter_response, to_material_response, to_enrolment_response, list_programmes, get_programme_detail, create_programme, update_programme, soft_delete_programme, list_academic_years, create_academic_year, update_academic_year, list_programme_semesters, create_semester, update_semester, list_subjects, create_subject, update_subject, soft_delete_subject, list_semester_subjects, map_subject_to_semester, unmap_subject_from_semester, list_subject_chapters, create_chapter, update_chapter, delete_chapter, list_subject_materials, _validate_chapter_belongs_to_subject, create_material, update_material, _folder_to_material_type, upload_subject_material, soft_delete_material, list_enrolments, create_enrolment, progress_enrolment_semester, update_enrolment_status, _get_student_active_enrolment_row, get_student_enrolment_detail, list_student_subjects, _verify_student_subject_access, get_student_subject_detail, _resolve_material_file, get_student_material_download, get_admin_material_download
- **app/services/admin_user_service.py** _to_admin_user_item, list_users_paginated, provision_student_account, invite_admin_account, update_user_status, parse_and_import_students
- **app/services/assessment_service.py** _parse_uuid, validate_quiz_question_count, _as_utc, compute_assessment_availability, _assignment_to_response, list_admin_assignments, create_admin_assignment, update_admin_assignment, delete_admin_assignment, upload_assignment_attachment, _recompute_bank_counts, _question_to_response, _bank_to_response, list_admin_question_banks, create_admin_question_bank, update_admin_question_bank, upload_question_bank_document, approve_admin_question_bank, add_question_to_bank, update_bank_question, delete_bank_question, _quiz_to_response, list_admin_quizzes, create_admin_quiz, update_admin_quiz, delete_admin_quiz, _submission_to_response, list_admin_submissions, review_admin_submission, _get_student_active_enrolment, _verify_subject_in_student_enrolment, list_student_subject_assignments, submit_student_assignment, list_student_subject_quizzes, generate_student_quiz, submit_student_quiz_attempt, list_student_quiz_attempts, list_admin_quiz_attempts
- **app/services/auth_service.py** log_audit, build_user_profile, issue_auth_token, create_user_session, revoke_all_user_sessions, register_community_user, authenticate_user_for_role, consume_token, verify_email_token, activate_provisioned_account, find_or_create_google_community_user
- **app/services/captcha_service.py** CaptchaVerificationError, CaptchaProvider, DevelopmentCaptchaProvider, TurnstileCaptchaProvider, get_captcha_provider
- **app/services/course_service.py** _parse_uuid, _slugify, to_category_response, to_instructor_response, resolve_effective_doc_reading_seconds, resolve_material_total_pages, to_lesson_material_response, to_lesson_response, to_module_response, to_course_response, list_categories, create_category, update_category, delete_category, list_admin_courses, get_admin_course_detail, create_course, update_course, set_course_status, soft_delete_course, _create_instructor_record, assign_course_instructor, remove_course_instructor, create_module, update_module, reorder_modules, delete_module, create_lesson, update_lesson, reorder_lessons, delete_lesson, create_lesson_material, update_lesson_material, upload_lesson_material, replace_lesson_material, delete_lesson_material, list_admin_course_enrolments, _is_role_eligible, list_learner_courses, _get_published_eligible_course, get_learner_course_detail, enrol_learner_in_course, list_learner_enrolments, cancel_learner_enrolment, get_learner_lesson_detail, _resolve_lesson_material_file, get_learner_lesson_material_download, get_admin_lesson_material_download, upload_lesson_video, delete_lesson_video, _get_enrolled_published_lesson, get_learner_video_playback, get_learner_video_stream_path, _extract_docx_sections, get_learner_document_view
- **app/services/document_assessment_service.py** _get_lesson_material_context, _to_admin_assessment_response, admin_get_document_assessment_overview, admin_upsert_document_assessment, _validate_assessment_ready_to_publish, admin_set_document_assessment_published, admin_list_document_assessment_attempts, _to_rereading_cycle_summary, admin_get_learner_document_history, _get_learner_eligible_assessment, _to_learner_attempt_response, _get_latest_rereading_cycle, get_learner_document_assessment, submit_learner_document_assessment
- **app/services/email_service.py** EmailDispatchResult, EmailProvider, ConsoleFileEmailProvider, ResendEmailProvider, SMTPEmailProvider, get_email_provider, EmailService
- **app/services/feedback_and_remarks_service.py** _parse_uuid, _form_to_response, list_admin_feedback_forms, create_admin_feedback_form, update_admin_feedback_form, publish_admin_feedback_form, close_admin_feedback_form, _ensure_no_submissions_for_question_edit, add_feedback_question, update_feedback_question, delete_feedback_question, reorder_feedback_questions, get_admin_feedback_analytics, _verify_learner_course_access, list_student_course_feedback_forms, submit_student_course_feedback, _remark_to_response, _exam_result_to_response, list_admin_final_results, create_admin_final_result, upsert_teacher_remark, list_student_final_results
- **app/services/oauth_service.py** OAuthConfigurationError, OAuthExchangeError, GoogleOAuthService
- **app/services/progress_service.py** _as_utc, _merge_watched_segments, _covered_seconds, _get_active_video_completion, _evaluate_and_record_video_completion, _to_video_progress_response, get_video_playback_progress, start_video_playback_session, update_video_playback_progress, end_video_playback_session, _get_enrolled_lesson_material, _get_active_doc_completion, _is_doc_eligible_for_completion, _get_doc_assessment_flags, _get_current_rereading_cycle, _to_doc_progress_response, get_document_reading_progress, start_document_reading_session, update_document_reading_progress, end_document_reading_session, complete_document_material, _lesson_content_hash, _is_lesson_completed_for_user, evaluate_and_sync_course_progress, get_learner_course_progress, complete_text_or_external_lesson, get_admin_course_analytics
- **app/services/question_extraction_service.py** ExtractedQuestionItem, ExtractionResult, extract_text_from_document, parse_questions_from_text
- **app/services/rate_limit_service.py** RateLimitResult, RateLimiterProvider, InMemorySlidingWindowRateLimiter, RedisRateLimiterProvider, get_rate_limiter
- **app/services/storage_service.py** ValidatedUpload, format_file_size, sanitize_display_filename, validate_academic_upload, StorageProvider, LocalStorageProvider, get_storage_provider
- **app/services/video_provider_service.py** ValidatedVideoUpload, VideoUploadResult, VideoPlaybackInfo, _matches_video_magic, validate_video_upload, VideoProvider, LocalVideoProvider, BunnyStreamVideoProvider, get_video_provider
- **tests/conftest.py** db_session, client
- **tests/test_academic_file_uploads.py** _seed_admin_and_login, _seed_student_and_login, _seed_community_and_login, _seed_academic_subject, test_admin_upload_all_supported_types_and_preserve_folders, test_upload_validation_and_rbac_rejections, test_student_download_authorization_and_delete_cleanup, test_orphan_file_removed_if_db_commit_fails
- **tests/test_academic_programmes.py** _seed_admin_and_login, _seed_student_and_login, test_dynamic_multi_programme_lifecycle_and_auto_semesters, test_cross_programme_subject_and_material_isolation
- **tests/test_academic_stage1.py** _seed_admin_and_login, _seed_student_and_login, _seed_community_and_login, test_admin_academic_crud_csrf_and_semester_bounds, test_academic_year_dates_and_single_current_switch, test_enrolment_lifecycle_progression_and_composite_fk, test_materials_chapter_ownership_student_rbac_and_phase1_compat
- **tests/test_assessment_foundation.py** test_assignment_create_schema_accepts_all_submission_formats, test_question_bank_question_validation_rules, test_quiz_create_schedule_validation, test_validate_quiz_question_count_helper, test_compute_assessment_availability
- **tests/test_assessments_e2e.py** _seed_admin_and_login, _seed_student_and_login, test_formal_assignment_quiz_and_student_isolation_e2e
- **tests/test_auth_and_users.py** _create_verified_user, test_registration_success_and_duplicate_and_invalid, test_email_verification_and_expired_token, test_role_login_isolation_and_suspended_restrictions, test_session_expiration_logout_and_csrf, test_failed_login_rate_limiting, test_password_reset_and_expired_token, test_super_admin_cli_and_duplicate_prevention, test_admin_user_manager_and_bulk_import_and_rbac, test_google_oauth_and_cors, test_captcha_production_guards_and_turnstile, test_admin_invite_activation_and_reset_flow, test_xlsx_bulk_import_and_email_failure_warnings, test_env_file_path_resolution_across_cwds, test_manual_student_provisioning_and_activation, test_remember_me_cookies_admin_lifetime_logout_all_and_change_password, test_resend_verification_and_cooldown, test_ip_rate_limiting_retry_after_window_and_proxy_spoofing
- **tests/test_courses_stage2.py** _seed_admin_and_login, _seed_student_and_login, _seed_community_and_login, test_stage2_module_lesson_material_crud_reorder_publication_and_learner_access, test_course_lesson_material_direct_upload_download_security_and_cancel_enrolment
- **tests/test_feedback_and_teacher_remarks.py** _seed_admin, _seed_student, _login_student, test_course_feedback_workflow_validation_analytics_and_privacy, test_teacher_remarks_draft_publish_and_student_isolation
- **tests/test_phase2_csrf_and_quiz_enforcement.py** _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture, _answers_for_generated, test_csrf_enforced_on_learner_write_endpoints, test_quiz_timer_and_passing_percentage_enforcement
- **tests/test_question_bank_and_quiz_engine.py** _build_text_pdf, _seed_admin, _seed_student, _login_student, _make_questions_text, test_document_extraction_validation_and_edge_cases, test_random_quiz_generation_auto_grading_and_security
- **tests/test_stage3a_video_and_doc_infra.py** _seed_admin_login, _seed_student_login, _make_sample_mp4, _make_sample_docx, test_stage3a_local_video_provider_and_doc_viewer
- **tests/test_stage3b_progress_tracking.py** _seed_admin_login, _seed_student_login, _setup_course_and_media, test_stage3b_video_playback_progress_and_seek_restriction, test_stage3b_document_reading_progress_visibility_and_inactivity
- **tests/test_stage3c2_document_completion.py** _make_pdf_bytes, _make_docx_bytes, _seed_admin_login, _seed_student_login, _seed_community_login, _advance_doc_session, test_stage3c2_duration_config_validation_and_precedence, test_stage3c2_pdf_and_docx_completion_security_and_replacement, test_stage3c2_pdf_jump_guard_metadata_edit_and_external_url_versioning
- **tests/test_stage3c3_document_assessments.py** _make_pdf_bytes, _seed_admin_login, _seed_student_login, _seed_community_login, _three_questions_payload, _setup_course_with_doc, _complete_doc_for_current_learner, test_stage3c3_admin_assessment_validation_and_versioning, test_stage3c3_learner_eligibility_scoring_security_and_replacement
- **tests/test_stage3c4_rereading_and_retakes.py** _make_pdf_bytes, _make_docx_bytes, _seed_admin_login, _seed_student_login, _seed_community_login, _assessment_payload, _advance_doc_session, _complete_initial_doc, test_stage3c4_review_policy_validation_and_beginning_rereading_and_audit_history, test_stage3c4_previous_position_docx_and_replacement_invalidation
- **tests/test_stage3c_video_completion.py** _seed_admin_login, _seed_student_login, _seed_community_login, _setup_video_course, _advance_session_clock, test_stage3c_video_completion_rules_and_multi_session_resume, test_stage3c_missing_duration_and_community_user_and_video_replacement
- **tests/test_stage3d_course_completion_and_analytics.py** _make_pdf_bytes, _seed_admin_login, _seed_student_login, _seed_community_login, _complete_video_lesson, _complete_doc_material, test_stage3d_module_course_completion_and_analytics
