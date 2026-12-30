# TREDA student interface localisation

## Scope and implementation

The academic student route renders the existing dashboard within a React context. The native keyboard-accessible language selector sits in DashboardHeader and requires both the student role and the provider. Community learners have the separate user role. Admin and faculty use their existing separate application. Shared components outside the provider use English.

The provider holds only in-memory React state. Navigation between sections preserves it. Changing language does not remount pages or change the URL, authentication, timers or form values. Logout unmounts the provider. A fresh login, browser reload, new tab or other full remount starts in English.

React context and Vite eager JSON imports meet the immediate switching requirement without a dependency or runtime service. English is the source of truth. Each catalogue has 690 matching entries. useStudentText maps English UI literals to feature keys, handles simple counts and trailing punctuation and falls back to the supplied English for unknown text or absent optional locales. Keep en.json present at build time. When changing an English phrase, update both the source catalogue and the matching render call. Use the hook for labels only. Keep API values and identifiers intact.

Coverage includes navigation, the personal dashboard, tasks, timetable, calendar, live classes, subjects, course discovery and learning, materials, discussion, bookings, assignments, quizzes, exams, results, attendance, achievements, publications, profile and inbox controls. Names, dates, files, authored questions and options, content and certificates retain their source text. Login, recovery, registration, emails, backend and admin sources are unchanged. No new package or configuration is required. The temporary source scanner used cached TypeScript 5.9.3 outside the project. Script rendering uses system fallback fonts including Nirmala UI and Noto where installed.

## Verification

- TypeScript, both production builds and git diff whitespace check passed. Vite reported large chunks. Repository lint exited successfully with warnings. A focused check of the new i18n directory after separating the hook passed.
- All four JSON catalogues had corresponding keys with no blank values. Simulated missing locale and missing phrase returned English.
- Local headless Edge with intercepted synthetic API responses verified English to each language, Kannada to Hindi, Hindi to Tamil and Tamil to English. The navigation text changed and an unsaved task remained intact. Kannada remained active across all seven other sidebar sections.
- Header scroll width equalled client width at 375, 768 and 1366 pixels in Kannada. This does not verify every viewport or operating system.
- Logout returned to English login with no selector. A new simulated session began in English. A community dashboard had no selector. Teacher and admin isolation was checked by route and provider inspection and admin build. No real staff sessions were used.
- Synthetic student profile phone update produced the expected PATCH. A mounted course assessment fixture retained a selected PDF while switching to Tamil and submitted it. It retained the quiz radio selection after switching to Hindi, kept the test question and option unchanged, and submitted the expected answer. Requests were intercepted. Database persistence, real course entitlements, a full proctored exam and grading were not exercised.

## Remaining work

This is partial coverage. Review regional phrasing with fluent speakers. Some demo and legacy flows, inline validation, conditional and interpolated messages, document controls and server-generated notices or errors still use English. No arbitrary backend strings are sent to a translation service. The inventory below covers direct JSX text and selected accessible attributes. It includes intentional exclusions, demo content and proper names. It cannot detect every runtime string or conditional expression.

## Created files

- TREDA_STUDENT_LANGUAGES.md
- src/i18n/en.json
- src/i18n/hi.json
- src/i18n/kn.json
- src/i18n/student.css
- src/i18n/StudentLanguage.tsx
- src/i18n/ta.json
- src/i18n/useStudentText.ts

## Modified files

- src/components/common/CourseDiscussionForum.tsx
- src/components/common/LiveClasses.tsx
- src/components/common/NotificationInbox.tsx
- src/components/common/ProfileEditor.tsx
- src/components/layout/DashboardHeader.tsx
- src/components/layout/StudentSidebar.tsx
- src/components/student/AchievementDashboard/AchievementView.tsx
- src/components/student/AttendanceDashboard/AttendanceView.tsx
- src/components/student/AttendanceDashboard/LiveAttendanceView.tsx
- src/components/student/ClassPortal/AcademicCalendarView.tsx
- src/components/student/ClassPortal/SemesterSelector.tsx
- src/components/student/ClassPortal/StudentAssessmentsPanel.tsx
- src/components/student/ClassPortal/SubjectCard.tsx
- src/components/student/ClassPortal/SubjectDetailView.tsx
- src/components/student/ClassPortal/SubjectMindMap.tsx
- src/components/student/ExamPortal/ExamPortalView.tsx
- src/components/student/ExamPortal/QuizRunner.tsx
- src/components/student/JournalsNewsletters/JournalsView.tsx
- src/components/student/JournalsNewsletters/LivePublicationsView.tsx
- src/components/student/PersonalDashboard/PersonalDashboardView.tsx
- src/components/student/PersonalDashboard/PersonalTodoPanel.tsx
- src/components/user/CoursesPortal/CourseBookings.tsx
- src/components/user/CoursesPortal/CourseCard.tsx
- src/components/user/CoursesPortal/CourseDiscoveryView.tsx
- src/components/user/CoursesPortal/CourseFinals.tsx
- src/components/user/CoursesPortal/CourseLearningEnvironment.tsx
- src/components/user/CoursesPortal/CourseOverviewPage.tsx
- src/components/user/CoursesPortal/ModuleAssessments.tsx
- src/pages/dashboards/StudentDashboard.tsx

## Remaining English inventory

### ProfileEditor.tsx

 - Profile history (latest 50)
 - No changes recorded yet.

### DashboardHeader.tsx

 - TREDA BANGALORE
 - Training and Research Development Association

### StudentSidebar.tsx

 - TREDA Bangalore
 - Affiliated with Martin Luther Christian University (MLCU).

### AchievementView.tsx

 - Academic Achievement & Performance Dashboard
 - Transcripts, verified institutional credentials, and faculty supervision evaluations.
 - Cumulative Average
 - Distinction Standing
 - Credits Completed
 - 24 ECTS
 - Semester 1 Finalized
 - Field Practicum Viva
 - Grade O (Outstanding)
 - Evaluations Recorded
 - Papers
 - Zero backlogs
 - Subject-Wise Performance Distribution
 - Official Certifications & University Diplomas
 - Verified micro-credentials issued for concurrent fieldwork, crisis response, and therapeutic practice.
 - Issued by:
 - ID:
 - View Certificate
 - PDF
 - Confidential qualitative evaluations and observations uploaded by clinical faculty and agency supervisors.
 - &ldquo;
 - &rdquo;
 - Certificate of Academic & Clinical Competence
 - TREDA BANGALORE & AFFILIATED UNIVERSITIES
 - This is to officially certify that
 - Priya Sharma
 - has satisfactorily completed all rigorous academic coursework and field practicum requirements for
 - Certificate No.
 - Date of Award
 - Download Official Certificate (PDF)

### AttendanceView.tsx

 - Academic & Fieldwork Attendance Tracking
 - Official biometric and faculty roll-call records for MSW Semester 2.
 - Requirement Met (Minimum 75% for Exam Eligibility)
 - Eligible for University Exams
 - Total Conducted
 - Theory & Concurrent Labs
 - Classes Attended
 - Verified Signatures
 - Classes Missed
 - 18 Medically Excused
 - Subject-Wise Attendance Breakdown (Semester 2)
 - Attended
 - Daily Attendance History Log (Biometric Sync)
 - Oct

### StudentAssessmentsPanel.tsx

 - Show all programme &amp; course demo items
 - Interactive Classroom Quizzes (Timed MCQs &amp; Instant Scoring)
 - MCQs •
 - Evaluates understanding of core theoretical foundations and diagnostic competencies.
 - Demo Attempt:
 - Approved Question Banks (Generate 10 Random MCQs)
 - eligible MCQs in bank
 - Submission Recorded (DEMO MODE — Not saved to server)
 - Previous submission replaced (was
 - Coming Soon in Quiz Engine Stage
 - Quiz execution, question randomization from the linked Question Bank, live answer persistence, and automated evaluation will be enabled in the next development stage.

### SubjectDetailView.tsx

 - Subject Legacy Assignments
 - Official institutional record of papers, case studies, and field notes submitted for
 - Supervisor remark: &ldquo;
 - &rdquo;
 - Uploading for student
 - Priya Sharma (MSW-2026-042)
 - Your document has been registered in the academic records for faculty evaluation.
 - Sample academic resource rendering preview. Complete document available via direct download.

### ExamPortalView.tsx

 - TREDA BANGALORE & MLCU
 - University Examination Admission Hall Ticket (Nov 2026)
 - Priya Sharma
 - MSW-2026-042
 - Master of Social Work (MSW)
 - TREDA Main Campus Hall 2, Desk #42

### JournalsView.tsx

 - TREDA Institutional Publications, Journals & Newsletters
 - Official peer-reviewed journals, quarterly mental health newsletters, and community research bulletins.
 - Search papers or keywords...
 - Pages •
 - Read Abstract
 - PDF
 - Published by TREDA Academic Research Directorate •
 - Full Document Summary & Scope:

### PersonalDashboardView.tsx

 - DEMO

### CourseDiscoveryView.tsx

 - English
 - Kannada
 - Hindi

### CourseFinals.tsx

 - Issued to
 - for
 - Certificate ID
 - Verify certificate
 - Retry certificate generation

### CourseLearningEnvironment.tsx

 - Playback will activate once Bunny Stream CDN credentials are configured for this environment.
 - Submission Reflections / Clinical Rationale (Optional)
 - Type any case analysis notes, reflections, or questions for the evaluator...
 - . Detailed correct answers are highlighted below.
 - Course Discussion Forum & Clinical Doubt Clearing
 - Engage with fellow practitioners, clinical supervisors, and faculty experts.
 - Be the first to post a question or clinical reflection for this course.
 - Write a peer reply or clarification...
 - e.g. Managing boundary issues in home visits...
 - Clinical Question
 - Assignment Doubt
 - Pharmacology Query
 - Ethics & Law
 - Detailed Explanation / Context
 - Provide full clinical background or video reference...
 - One-on-One Faculty Supervision
 - Book a Dedicated Mentorship Session with a TREDA Trainer
 - Learners enrolled in certification courses can schedule individual 1-on-1 virtual mentoring sessions with senior clinical consultants, psychiatrists, and psychotherapy supervisors to discuss complex field cases or clarification.
 - Available Demonstration Faculty Trainers:
 - Schedule Session with
 - Select Available Consultation Date:
 - Select Preferred Time Slot:
 - Session Agenda / Key Clinical Questions:
 - Specify the topics or cases you wish to discuss...
 - Demonstration booking engine: instant confirmation simulated locally.
 - Your Booked Trainer Consultations
 - at
 - • Agenda: &ldquo;
 - &rdquo;
 - Session Request Confirmed!
 - Your mentorship consultation with
 - has been registered for
 - Accreditation Requirement
 - MCQs
 - (Passing benchmark:
 - Your official TREDA Certificate of Competency has been unlocked and generated in the Certification tab!
 - View Official Certificate →
 - Your feedback has been submitted to the TREDA Curriculum Quality Assurance Board.
 - Qualitative Suggestions for Future Curriculum Improvement:
 - Share recommendations regarding case scenarios, assignments, or additional topics...
 - Official Certificate of Competence
 - Verified qualification issued upon satisfaction of clinical assessment standards.
 - TRAINING AND RESEARCH DEVELOPMENT ASSOCIATION (TREDA), BANGALORE
 - DEPARTMENT OF PSYCHOSOCIAL REHABILITATION & CLINICAL ADDICTION STUDIES
 - Certificate of Competence
 - This is to certify that
 - has successfully fulfilled all curricular requirements, clinical case analyses, interactive supervision sessions, and comprehensive examinations for
 - Certificate ID
 - Verification: Valid
 - Date of Award
 - Directorate Seal Applied
 - Download Official Certificate (PDF)
 - Certificate Locked
 - You must complete all 5 modules and score at least
 - on the Final Assessment to unlock your official certificate.
 - Go to Final Assessment

### CourseOverviewPage.tsx

 - MCQs
