# TREDA LMS – Complete Functional Requirements Audit & Gap Analysis

**Audit Date:** 2026-12-05  
**Repository Branch:** `main` (`ffe1c3a` + uncommitted Stage 2 completion changes in working tree)  
**Alembic Head:** `0004_academic_file_uploads`  
**Audit Scope:** Read-only code, database schema, API, and test audit of the Student Portal (`43` requirements) and General User Portal (`45` requirements).

---

## SECTION 1 – EXECUTIVE SUMMARY

### Overall Project Implementation Status

| Metric | Overall (`88`) | Student Portal (`43`) | General User Portal (`45`) |
|---|---:|---:|---:|
| **IMPLEMENTED** | 24 (27.3%) | 9 (20.9%) | 15 (33.3%) |
| **PARTIALLY IMPLEMENTED** | 12 (13.6%) | 5 (11.6%) | 7 (15.6%) |
| **FRONTEND ONLY** | 51 (58.0%) | 29 (67.4%) | 22 (48.9%) |
| **BACKEND ONLY** | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| **MISSING** | 1 (1.1%) | 0 (0.0%) | 1 (2.2%) |
| **BROKEN** | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| **UNVERIFIED** | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |

### Key Takeaways
- **Authentication, RBAC, and Role Separation** (`backend/app/api/v1/auth.py`, `src/routes/AppRoutes.tsx`, `src/routes/ProtectedRoute.tsx`) are fully implemented and enforced with HttpOnly session cookies and CSRF protection.
- **Stage 1 Academic Core & Direct File Uploads** (Programmes, Semesters, Subjects, Chapters, Videos, Resources, Syllabus units, and Student enrolment/subject access) and **Stage 2 Course Core** (Categories, Courses, Instructors, Modules, Lessons across 4 types, Lesson Material direct uploads/URLs, Course Enrolment & Cancellation) are **IMPLEMENTED** in PostgreSQL + FastAPI + React.
- **58.0% of original requirements remain FRONTEND ONLY** (backed by `src/data/studentData.ts`, `src/data/coursesData.ts`, `adminDataService.ts`, or user-scoped `localStorage`): Student Assignments/Submissions, Academic Calendar/Timetable/Todos, Exam Portal, Achievement Dashboard, Journals & Newsletters, Attendance, Course Assignments/Quizzes, Discussions, Session Bookings, Final Assessment, Course Feedback, Certificates, and Profile Editing.

---

## SECTION 2 – STUDENT PORTAL GAP ANALYSIS

### A1. Class Portal (17 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-01 | MSW / MSc programme separation | **IMPLEMENTED** | `StudentPortalContext.tsx` fetches `/api/v1/student/academic/enrolment` & `/subjects`; `StudentDashboard.tsx:65` | `admin_academic.py`, `student_academic.py` (`list_student_subjects`, `get_student_subject_detail`) | `academic_programmes`, `student_academic_enrolments` (`programme_id`) | Enrolment strictly scopes subjects to the student's `programme_id`. |
| SP-02 | First Year / Second Year separation | **PARTIALLY IMPLEMENTED** | `SemesterSelector.tsx` renders Semesters 1–4 flatly without Year 1 / Year 2 grouping | `academic_service.py` (`AcademicYear` tracks cohort e.g. `2026-2028`) | `academic_years`, `semesters` (`semester_number` 1–4) | Cohort year exists in DB, but no explicit Year 1 vs Year 2 separation UI exists. |
| SP-03 | Four-semester access | **IMPLEMENTED** | `SemesterSelector.tsx`, `StudentDashboard.tsx:104-109` | `GET /api/v1/student/academic/enrolment`, `GET /api/v1/student/academic/subjects` | `semesters` (`semester_number >= 1`), `programme_semester_subjects` | Displays Current / Previous / Upcoming tags across active semesters. |
| SP-04 | Subject folders | **PARTIALLY IMPLEMENTED** | `AcademicProgramsCMS.tsx` has 5 folders; `SubjectDetailView.tsx` has 6 tabs; `StudentPortalContext.tsx:350-375` ignores `m.folder` | `POST /api/v1/admin/academic/subjects/{id}/materials/upload` stores `folder` | `learning_materials.folder` (`0004_academic_file_uploads`) | Admin uploads to `assignments`/`submissions` appear under Student `Resources` tab instead of their respective tabs. |
| SP-05 | Subject metadata | **IMPLEMENTED** | `SubjectCard.tsx`, `SubjectDetailView.tsx`, `StudentPortalContext.tsx:162-181` | `GET /api/v1/student/academic/subjects`, `/subjects/{id}` | `subjects` (`code`, `name`, `credits`, `hours`, `faculty_name`, `faculty_role`, `description`, `color_accent`) | Loaded from PostgreSQL. |
| SP-06 | Videos | **IMPLEMENTED** | `SubjectDetailView.tsx:167-264` (`iframe` player + playlist) | `POST /api/v1/admin/academic/subjects/{id}/materials`, `GET /api/v1/student/academic/subjects/{id}` | `learning_materials` (`material_type='video'`, `file_url`, `video_provider`) | URL/Bunny/YouTube metadata persisted in PostgreSQL. |
| SP-07 | Assignments and submissions | **FRONTEND ONLY** | `SubjectDetailView.tsx:267-367, 646-730`; `StudentPortalContext.tsx:395` sets `assignments: []` in backend mode | None (no assignment or submission endpoints) | None | Modal at `SubjectDetailView.tsx:660` still hardcodes `"Priya Sharma (MSW-2026-042)"`; `submitStudentAssignment` writes to `localStorage` + `MSW_SUBJECTS`. |
| SP-08 | Resources | **IMPLEMENTED** | `SubjectDetailView.tsx:370-430` (authenticated `fetch` blob download + PDF inline preview); `AcademicProgramsCMS.tsx` | `POST /api/v1/admin/academic/subjects/{id}/materials/upload`, `GET /api/v1/student/academic/materials/{id}/download` | `learning_materials` (`storage_provider`, `storage_key`, `original_filename`, `mime_type`, `file_size_bytes`) | Supports both direct file upload (`.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`) and external URLs. |
| SP-09 | Syllabus | **PARTIALLY IMPLEMENTED** | `SubjectDetailView.tsx:430-530`, `StudentPortalContext.tsx:397-403` | `GET /api/v1/student/academic/subjects/{id}` returns `chapters` & `syllabus` materials | `subject_chapters`, `learning_materials` (`material_type='syllabus'`) | Unit-wise syllabus loads from PostgreSQL; PDF download button works if a syllabus material is attached, else falls back to `alert()`. |
| SP-10 | Previous Year Questions | **PARTIALLY IMPLEMENTED** | `StudentPortalContext.tsx:363-374` maps `pyq`; `SubjectDetailView.tsx:564` uses `alert()` instead of `pyq.downloadUrl` | `GET /api/v1/student/academic/subjects/{id}` returns `pyq` materials | `learning_materials` (`material_type='pyq'`) | Backend supports `pyq`, but Admin CMS has no `pyq` folder and Student Download button is an `alert()` stub. |
| SP-11 | Submitted Documents | **FRONTEND ONLY** | `SubjectDetailView.tsx:580-643`, `StudentPortalContext.tsx:405` sets `submittedDocs: []` in backend mode | None | None | View Submission button triggers `alert()`; relies on `MSW_SUBJECTS` / `localStorage`. |
| SP-12 | Chapter Mind Map | **PARTIALLY IMPLEMENTED** | `SubjectDetailView.tsx:124-132`, `SubjectMindMap.tsx`, `StudentPortalContext.tsx:386-393` | `GET /api/v1/student/academic/subjects/{id}` (`mindMapTopics`, `chapters`) | `subjects.mind_map_topics`, `subject_chapters` | Mind map topics and chapter links load from DB; `hasAssignments` is hardcoded `false` in backend mode. |
| SP-13 | Academic Calendar | **FRONTEND ONLY** | `AcademicCalendarView.tsx`, `StudentPortalContext.tsx` (`ACADEMIC_CALENDAR_EVENTS`) | None | None | Static `studentData.ts` array; no backend calendar API. |
| SP-14 | Class timetable | **FRONTEND ONLY** | `AcademicCalendarView.tsx:48` (`category: 'class'`) | None | None | Static `ACADEMIC_CALENDAR_EVENTS` entries. |
| SP-15 | Assignment deadlines | **FRONTEND ONLY** | `AcademicCalendarView.tsx:49` (`category: 'assignment'`) | None | None | Static `ACADEMIC_CALENDAR_EVENTS` entries. |
| SP-16 | Holidays | **FRONTEND ONLY** | `AcademicCalendarView.tsx:51` (`category: 'holiday'`) | None | None | Static `ACADEMIC_CALENDAR_EVENTS` entries. |
| SP-17 | Personal To-do List | **FRONTEND ONLY** | `AcademicCalendarView.tsx:23-42`, `StudentPortalContext.tsx:423-443` | None | None | Persists only in `localStorage` (`treda_student_todos`). |

### A2. Exam Portal (4 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-18 | Examinations | **FRONTEND ONLY** | `ExamPortalView.tsx` (`SCHEDULED_EXAMINATIONS`, Hall Ticket modal) | None | None | Static `studentData.ts` data; no backend exam schedule model/API. |
| SP-19 | Quizzes | **FRONTEND ONLY** | `ExamPortalView.tsx`, `QuizRunner.tsx` (`STUDENT_QUIZZES`) | None | None | Static `studentData.ts` data; Admin `AssessmentManagerCMS.tsx` also uses `adminDataService` `localStorage`. |
| SP-20 | Quiz attempts | **FRONTEND ONLY** | `StudentPortalContext.tsx:476-505` (`recordQuizSubmission`) | None | None | Saved in `localStorage` (`treda_student_quiz_results`). |
| SP-21 | Examination Results | **FRONTEND ONLY** | `ExamPortalView.tsx` (`STUDENT_EXAM_RESULTS`) | None | None | Static `studentData.ts` data. |

### A3. Additional Certification (11 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-22 | Certification catalogue | **IMPLEMENTED** | `StudentDashboard.tsx:193-199`, `CourseDiscoveryView.tsx` | `GET /api/v1/courses` (`list_learner_courses`) | `courses` (`allow_students=True`, `status='published'`) | Shared Stage 2 backend filtered by student eligibility. |
| SP-23 | Course overview | **IMPLEMENTED** | `CourseOverviewPage.tsx`, `StudentDashboard.tsx:183-191` | `GET /api/v1/courses/{course_id}` | `courses`, `course_instructors`, `course_modules` | Real backend overview, summary, syllabus, and enrolment. |
| SP-24 | Course modules | **IMPLEMENTED** | `CourseLearningEnvironment.tsx`, `CourseLearningContext.tsx` | `GET /api/v1/courses/{course_id}` | `course_modules` (`is_published=True`) | Ordered modules from PostgreSQL. |
| SP-25 | Videos | **IMPLEMENTED** | `CourseLearningEnvironment.tsx:370-570` | `GET /api/v1/courses/{cid}/lessons/{lid}` | `course_lessons`, `learning_materials` | Supports Video (Bunny/YouTube/HTML5), Document, Text, External Resource + authenticated material download. |
| SP-26 | Assignments | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:561-678`, `CourseLearningContext.tsx:283` | None | None | `assignments: []` in backend mode; `submitAssignment` writes to `localStorage`. |
| SP-27 | Quizzes | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:681-780`, `CourseLearningContext.tsx:284` | None | None | `quizzes: []` in backend mode; `submitModuleQuiz` writes to `localStorage`. |
| SP-28 | Discussion Forum | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:878-1035` | None | None | User-scoped `localStorage` (`treda_portal_u_<id>_discussions`). |
| SP-29 | Book a Session | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1085-1255` | None | None | User-scoped `localStorage` + static `DEMO_TRAINERS`. |
| SP-30 | Final Assessment | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1262-1377` | None | None | `questions: []` in backend mode; `submitFinalAssessment` writes to `localStorage`. |
| SP-31 | Feedback | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1380-1454` | None | None | Stores only `feedbackSubmitted: true` in `localStorage`; ratings/text discarded. |
| SP-32 | Certification | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1457-1534` | None | None | `localStorage` certificate object; Download PDF is an `alert()` stub. |

### A4. Achievement Dashboard (4 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-33 | Academic Results | **FRONTEND ONLY** | `AchievementView.tsx:12-16` (`STUDENT_EXAM_RESULTS`) | None | None | Static `studentData.ts` data. |
| SP-34 | Result Analysis | **FRONTEND ONLY** | `AchievementView.tsx:22-25` (computes `cumulativeAverage`) | None | None | Client-side math over static `STUDENT_EXAM_RESULTS`. |
| SP-35 | Certifications | **FRONTEND ONLY** | `AchievementView.tsx:14` (`STUDENT_CERTIFICATIONS`) | None | None | Static `studentData.ts` data; Download triggers `alert()`. |
| SP-36 | Teacher Remarks | **FRONTEND ONLY** | `AchievementView.tsx:13` (`STUDENT_TEACHER_REMARKS`) | None | None | Static `studentData.ts` data. |

### A5. Journals & Newsletters (3 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-37 | TREDA-uploaded Journals | **FRONTEND ONLY** | `JournalsView.tsx:10` (`TREDA_PUBLICATIONS`) | None | None | Static `studentData.ts`; no Admin CMS upload or DB table. |
| SP-38 | TREDA-uploaded Newsletters | **FRONTEND ONLY** | `JournalsView.tsx:10, 62` (`TREDA_PUBLICATIONS`) | None | None | Static `studentData.ts`. |
| SP-39 | Educational publications | **FRONTEND ONLY** | `JournalsView.tsx:10, 62` (`Research Monograph`, `Bulletin`) | None | None | Static `studentData.ts`. |

### A6. Attendance (4 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| SP-40 | Attendance Records | **FRONTEND ONLY** | `AttendanceView.tsx:7-10`, `StudentSidebar.tsx:75` (hardcoded `88.5%`) | None | None | Static `STUDENT_ATTENDANCE_SUMMARY` & hardcoded `OCT_DAYS`. |
| SP-41 | Attendance History | **FRONTEND ONLY** | `AttendanceView.tsx:15-47` (`OCT_DAYS`) | None | None | Hardcoded October 2026 calendar array. |
| SP-42 | Attendance Statistics | **FRONTEND ONLY** | `AttendanceView.tsx:7` (`STUDENT_ATTENDANCE_SUMMARY`) | None | None | Static percentage/counts. |
| SP-43 | Present / Absent / Holiday status | **FRONTEND ONLY** | `AttendanceView.tsx:15-47` (`present`, `absent`, `holiday`, `sunday`) | None | None | Hardcoded daily statuses. |

---

## SECTION 3 – GENERAL USER PORTAL GAP ANALYSIS

### B1. Courses Portal (26 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| GU-01 | Course Search | **IMPLEMENTED** | `CourseDiscoveryView.tsx:74-92` | `GET /api/v1/courses?search=...` | `courses` | Client-side filter + backend `search` query support. |
| GU-02 | Course Catalogue | **IMPLEMENTED** | `CourseDiscoveryView.tsx:154-184` | `GET /api/v1/courses` (`list_learner_courses`) | `courses` (`status='published'`, `allow_community_users=True`) | Empty state handled cleanly. |
| GU-03 | Course Categories | **IMPLEMENTED** | `CourseDiscoveryView.tsx:24-28, 99-113` | `GET /api/v1/courses/categories`, `admin_courses.py` | `course_categories` | Populated from PostgreSQL. |
| GU-04 | Course Cards | **IMPLEMENTED** | `CourseCard.tsx` | `GET /api/v1/courses` | `courses`, `course_enrolments` | Displays level, enrolled status, hours, languages, enrolled count. |
| GU-05 | Course Languages | **IMPLEMENTED** | `CourseDiscoveryView.tsx:136-145`, `CourseCard.tsx:65-66`, `CourseOverviewPage.tsx:151` | `CourseResponse.supportedLanguages` | `courses.language`, `courses.supported_languages` | Discovery `<select>` hardcodes English/Kannada/Hindi filter options. |
| GU-06 | Course Duration | **IMPLEMENTED** | `CourseCard.tsx:61-62`, `CourseOverviewPage.tsx:139` | `CourseResponse.estimatedHours`, `CourseModuleResponse.estimatedMinutes` | `courses.estimated_hours`, `course_modules.estimated_minutes` | Persisted in PostgreSQL. |
| GU-07 | Course Overview | **IMPLEMENTED** | `CourseOverviewPage.tsx` | `GET /api/v1/courses/{course_id}` | `courses`, `course_instructors` | Empty states for missing outcomes/modules/avatar. |
| GU-08 | Course Summary | **IMPLEMENTED** | `CourseOverviewPage.tsx:111-120`, `CourseLearningContext.tsx:271` | `CourseResponse.summary` | `courses.summary` | Displays backend `summary` separately from `description`. |
| GU-09 | Course Syllabus | **IMPLEMENTED** | `CourseOverviewPage.tsx:275-370` | `GET /api/v1/courses/{course_id}` | `course_modules`, `course_lessons` | Accordion showing published modules and lessons. |
| GU-10 | Enrolled Learners | **IMPLEMENTED** | `CourseCard.tsx:70`, `CourseOverviewPage.tsx:167` | `list_learner_courses`, `list_admin_courses` | `course_enrolments` (`status IN ('active','completed')`) | Real count from PostgreSQL. |
| GU-11 | Completed Learners | **PARTIALLY IMPLEMENTED** | `CourseOverviewPage.tsx:169-176` (`Not available yet`) | `CourseEnrolment.status = 'completed'` exists; `CourseResponse` omits `completedCount` | `course_enrolments` (`status`, `completed_at`) | Schema supports completed status, but aggregation is not exposed yet (Stage 3). |
| GU-12 | Enrolment | **IMPLEMENTED** | `CourseOverviewPage.tsx`, `CourseLearningContext.tsx:450-530` | `POST /api/v1/courses/{id}/enrol`, `GET /enrolments/me`, `POST /enrolments/{id}/cancel` | `course_enrolments` | Enrol and cancel both persist in PostgreSQL. |
| GU-13 | Five-module sample structure | **IMPLEMENTED** | `CourseManagerCMS.tsx`, `CourseLearningEnvironment.tsx` | `POST /api/v1/admin/courses/{id}/modules`, `PUT .../reorder` | `course_modules` (`sequence_order`) | Flexible `0..N` modules supported in DB & Admin CMS. |
| GU-14 | Module Videos | **IMPLEMENTED** | `CourseLearningEnvironment.tsx:370-570`, `CourseManagerCMS.tsx` | `GET /api/v1/courses/{cid}/lessons/{lid}`, `POST /materials/upload`, `GET /materials/{mid}/download` | `course_lessons`, `learning_materials` | All 4 lesson types + direct file upload/download for lesson materials. |
| GU-15 | Module Assignments | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:561-678` | None | None | `localStorage` (`treda_portal_u_<id>_progress`); `assignments: []` in backend mode. |
| GU-16 | Module Quizzes | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:681-780` | None | None | `localStorage` (`treda_portal_u_<id>_progress`); `quizzes: []` in backend mode. |
| GU-17 | Module Completion Rate | **FRONTEND ONLY** | `CourseLearningContext.tsx:536-560` | None | None | Computed from `localStorage` arrays. |
| GU-18 | Average Completion Time | **MISSING** | None | None | None | No backend or frontend calculation/display for average completion time. |
| GU-19 | Discussion Forum | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:878-1035` | None | None | User-scoped `localStorage` (`treda_portal_u_<id>_discussions`). |
| GU-20 | Create Discussion | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1034`, `CourseLearningContext.tsx:745` | None | None | `localStorage` only. |
| GU-21 | Reply to Discussion | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1010`, `CourseLearningContext.tsx:768` | None | None | `localStorage` only. |
| GU-22 | Upvote Discussion | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:962`, `CourseLearningContext.tsx:784` | None | None | `localStorage` only. |
| GU-23 | Book a Session with TREDA | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1085-1255`, `SessionBookingsCMS.tsx` | None | None | User-scoped `localStorage` + static `DEMO_TRAINERS`. |
| GU-24 | Final Assessment | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1262-1377` | None | None | Empty state shown when `questions.length === 0`; `localStorage` only. |
| GU-25 | Course Feedback | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1380-1454` | None | None | Only boolean `feedbackSubmitted` saved in `localStorage`. |
| GU-26 | Certification | **FRONTEND ONLY** | `CourseLearningEnvironment.tsx:1457-1534` | None | None | `localStorage` certificate; Download PDF is an `alert()` stub. |

### B2. Overall Dashboard (19 Requirements)

| ID | Requirement | Status | Frontend Evidence | Backend Evidence | Database Evidence | Remarks |
|---|---|---|---|---|---|---|
| GU-27 | Personal Information | **PARTIALLY IMPLEMENTED** | `OverallDashboardView.tsx:75-138`, `CourseLearningContext.tsx:130-195` | `GET /api/v1/auth/me` (read-only) | `users`, `community_user_profiles` | Reads initial user on login, then uses `localStorage` `treda_portal_u_<id>_user_profile`. |
| GU-28 | Edit Profile | **FRONTEND ONLY** | `OverallDashboardView.tsx:378-482` | None (no `PATCH /api/v1/auth/me`) | None | UI explicitly states `"Changes persist in local storage."` |
| GU-29 | Full Name | **PARTIALLY IMPLEMENTED** | `OverallDashboardView.tsx:86, 400` | `GET /api/v1/auth/me` returns `full_name` | `users.full_name` | Read from DB; edits not persisted to DB. |
| GU-30 | Email Address | **PARTIALLY IMPLEMENTED** | `OverallDashboardView.tsx:89, 411` | `GET /api/v1/auth/me` returns `email` | `users.email` | Read from DB; edits not persisted to DB. |
| GU-31 | Phone Number | **PARTIALLY IMPLEMENTED** | `OverallDashboardView.tsx:111, 423` | `GET /api/v1/auth/me` returns `phone` | `users.phone` | Read from DB; edits not persisted to DB. |
| GU-32 | Date of Birth | **FRONTEND ONLY** | `OverallDashboardView.tsx:118, 433` | None | Missing from `users` & `community_user_profiles` | Stored in `localStorage` only. |
| GU-33 | Residence / Address | **FRONTEND ONLY** | `OverallDashboardView.tsx:125, 444` | None | Missing from `users` & `community_user_profiles` | Stored in `localStorage` only. |
| GU-34 | Academic Qualification | **FRONTEND ONLY** | `OverallDashboardView.tsx:132, 454` | None | Missing from `users` & `community_user_profiles` | Stored in `localStorage` only. |
| GU-35 | Enrolled Courses | **IMPLEMENTED** | `OverallDashboardView.tsx:140-235` | `GET /api/v1/courses/enrolments/me` | `course_enrolments` | Populated from PostgreSQL; includes Cancel action. |
| GU-36 | Course Language | **PARTIALLY IMPLEMENTED** | `CourseLearningContext.tsx:274` maps `languages`, but `OverallDashboardView.tsx:175-195` omits it from Enrolled Course cards | `CourseResponse.supportedLanguages` | `courses.language`, `courses.supported_languages` | Shown in Discovery/Overview, missing from Overall Dashboard cards. |
| GU-37 | Learning Progress | **FRONTEND ONLY** | `OverallDashboardView.tsx:184-194`, `CourseLearningContext.tsx:562` | None | None | Computed from `localStorage`. |
| GU-38 | Completion Status | **PARTIALLY IMPLEMENTED** | `OverallDashboardView.tsx:171` (`Completed` vs `In Progress`) | `CourseEnrolment.status = 'completed'` returned by `/enrolments/me` | `course_enrolments.status` | Read from DB on load, but no backend endpoint transitions a learner to `'completed'`. |
| GU-39 | Resume Learning | **IMPLEMENTED** | `OverallDashboardView.tsx:198-204`, `UserDashboard.tsx:89-98` | `GET /api/v1/courses/{id}` | `courses`, `course_modules`, `course_lessons` | Opens `CourseLearningEnvironment`. |
| GU-40 | Course-wise Assessment Results | **FRONTEND ONLY** | `OverallDashboardView.tsx:241-305` | None | None | Hardcoded `ASSESSMENT_RECORDS` hidden in backend mode. |
| GU-41 | Assessment Percentage | **FRONTEND ONLY** | `OverallDashboardView.tsx:278` | None | None | Hardcoded in `ASSESSMENT_RECORDS`. |
| GU-42 | Absent Status | **FRONTEND ONLY** | `OverallDashboardView.tsx:272-290` | None | None | Hardcoded `'Absent / Unattempted'` in `ASSESSMENT_RECORDS`. |
| GU-43 | Certificate Gallery | **FRONTEND ONLY** | `OverallDashboardView.tsx:310-375` | None | None | `localStorage` `treda_portal_u_<id>_certificates`. |
| GU-44 | Certificate Preview | **FRONTEND ONLY** | `OverallDashboardView.tsx:356, 485-530` | None | None | Preview modal over `localStorage` certificate. |
| GU-45 | Download Certificate PDF | **FRONTEND ONLY** | `OverallDashboardView.tsx:364` | None | None | Placeholder `alert('Initiating PDF download...')`; no PDF generation. |

---

## SECTION 4 – REMOVED OR REGRESSED FEATURES

1. **No features were deleted from Git history (`c3bfc03` → `ffe1c3a`):** Checking `git log --oneline` confirms all original portal components (`SubjectDetailView.tsx`, `AcademicCalendarView.tsx`, `ExamPortalView.tsx`, `AchievementView.tsx`, `JournalsView.tsx`, `AttendanceView.tsx`, `CourseDiscoveryView.tsx`, `CourseOverviewPage.tsx`, `CourseLearningEnvironment.tsx`, `OverallDashboardView.tsx`) remain present in the repository.
2. **Data-mode disconnection during backend migration (Expected Stage 1/2 transition):**
   - In `StudentPortalContext.tsx` (lines 395, 405), when `VITE_API_BASE_URL` is configured (`useBackend === true`), `assignments` and `submittedDocs` are set to `[]`, disconnecting the frontend assignment/submission UI from any data until Stage 4.
   - In `StudentPortalContext.tsx` (lines 350–362), `m.folder` (`assignments`, `submissions`, `resources`, `syllabus`) is not used to route Academic LMS materials into `SubjectDetailView`'s `assignments` or `submittedDocs` tabs; all `document` materials render under `Resources`.
   - In `CourseLearningContext.tsx` (lines 283–297), backend courses set `assignments: []`, `quizzes: []`, and `finalAssessment.questions: []` until Stages 4 and 6.
   - In `OverallDashboardView.tsx` (lines 241–244), `ASSESSMENT_RECORDS` is intentionally hidden when `useBackend === true` so fake demonstration rows are not shown to real learners.

---

## SECTION 5 – BACKEND AND DATABASE GAPS

### Student Portal
- **Academic Assignments & Submissions:** Missing models (`academic_assignments`, `academic_submissions`), grading endpoints, and student upload/resubmit APIs.
- **Academic Calendar, Timetable, Holidays & Todos:** Missing models/APIs (`academic_calendar_events`, `student_todos`).
- **Exam Portal & Achievement Dashboard:** Missing models/APIs (`examinations`, `quizzes`, `quiz_questions`, `quiz_attempts`, `exam_results`, `teacher_remarks`, `academic_certificates`).
- **Journals & Newsletters:** Missing `publications` model and Admin/Student APIs.
- **Attendance:** Missing `attendance_sessions` / `attendance_records` models and APIs.

### General User Portal (and Shared Additional Certification)
- **Stage 3 (Progress & Analytics):** Missing `course_lesson_progress` table, `completedCount` on `CourseResponse`, average completion time calculation, and course completion transition (`status = 'completed'`).
- **Stage 4 (Course Assignments & Quizzes):** Missing `course_assignments`, `course_submissions`, `course_quizzes`, `course_quiz_attempts` models and APIs; `AssessmentManagerCMS.tsx` is not backend-connected.
- **Stage 5 (Discussions):** Missing `course_discussion_threads`, `course_discussion_replies`, `course_discussion_upvotes` models and APIs.
- **Stage 6 (Final Assessment, Feedback & Certificates):** Missing `course_final_assessments`, `course_feedback` (plus `rating`/`ratingCount` aggregation), `course_certificates`, and server-side PDF certificate generation.
- **Stage 7 (Session Bookings):** Missing `trainer_profiles`, `trainer_availability`, `session_bookings` models and APIs; `SessionBookingsCMS.tsx` is not backend-connected.
- **User Profile Persistence:** `auth.py` lacks `PATCH /api/v1/auth/me`; `users` / `community_user_profiles` lack `date_of_birth`, `address`, and `qualification` columns.

---

## SECTION 6 – FRONTEND GAPS

- **Student Portal:**
  - `StudentPortalContext.tsx`: Ignores `m.folder` on Academic materials; `AcademicProgramsCMS.tsx` lacks a `pyq` upload folder.
  - `SubjectDetailView.tsx`: Line 564 (`PYQ` Download) and Line 632 (`View Submission`) trigger `alert()` stubs; Line 660 hardcodes `"Priya Sharma (MSW-2026-042)"`.
  - `StudentSidebar.tsx:75`: Hardcodes `badge: '88.5%'` on the Attendance nav item.
  - `AcademicProgramsCMS.tsx` & `SemesterSelector.tsx`: No Year 1 vs Year 2 grouping UI.
- **General User Portal:**
  - `OverallDashboardView.tsx`: Enrolled Courses cards omit `c.languages` (GU-36); Certificate `Download PDF` (line 364) and `CourseLearningEnvironment.tsx:1510` trigger `alert()` stubs.
  - `AssessmentManagerCMS.tsx` & `SessionBookingsCMS.tsx`: Still use `adminDataService` (`localStorage`) instead of FastAPI.

---

## SECTION 7 – INTEGRATION AND FUNCTIONALITY ISSUES

1. **Admin Academic `assignments` / `submissions` folder mismatch:** Admin can upload PDFs to `assignments` or `submissions` in `AcademicProgramsCMS.tsx`, and the DB stores `folder`, but `StudentPortalContext.tsx` places all `document` materials into `Resources`, leaving Student `Assignments` and `Submitted Documents` empty (`0`).
2. **Student PYQ download stub:** Backend returns `pyqPapers` with `downloadUrl` (`/api/v1/student/academic/materials/{id}/download`), but `SubjectDetailView.tsx:564` ignores `pyq.downloadUrl` and shows a JS `alert()`.
3. **Profile edits appear saved but do not persist in PostgreSQL:** `OverallDashboardView.tsx` Edit Profile updates `localStorage`, while `GET /api/v1/auth/me` and Admin User Directory still show the original DB values.
4. **Certificate Download PDF stub:** Completing a mock final assessment generates a `localStorage` certificate preview, but clicking `Download PDF` only shows an `alert()`.

---

## SECTION 8 – IMPLEMENTATION PRIORITY

- **P0 – Critical:**
  - Wire `SubjectDetailView.tsx` PYQ download to `pyq.downloadUrl` and remove hardcoded `"Priya Sharma (MSW-2026-042)"` in the Assignment modal.
  - Implement Stage 3 (`course_lesson_progress`, completion status transition, `completedCount`, average completion time) so course progress and completion are persisted in PostgreSQL.
  - Implement `PATCH /api/v1/auth/me` + `date_of_birth`, `address`, `qualification` columns so Profile Editing persists in PostgreSQL.
- **P1 – High:**
  - Implement Stage 4 (Assignments, Submissions using `storage_service.py`, Quizzes, and backend-connected `AssessmentManagerCMS.tsx` for both Academic and Course portals).
  - Implement Stage 6 (Final Assessment, Course Feedback + rating aggregation, Certificates + real PDF download).
  - Route `m.folder` in `StudentPortalContext.tsx` so Academic `assignments` / `submissions` / `pyq` folders align end-to-end.
- **P2 – Medium:**
  - Implement Stage 5 (Discussion Forum: threads, replies, upvotes).
  - Implement Stage 7 (TREDA Trainer Session Bookings + backend-connected `SessionBookingsCMS.tsx`).
  - Implement Student Exam Portal, Achievement Dashboard, Attendance, Academic Calendar/Timetable/Todos, and Year 1 / Year 2 grouping.
- **P3 – Low:**
  - Implement Journals & Newsletters CMS/backend (`TREDA_PUBLICATIONS`), dynamic language filter options in `CourseDiscoveryView.tsx`, and `c.languages` chip on `OverallDashboardView.tsx` Enrolled Courses cards.

---

## SECTION 9 – CONSOLIDATED MASTER CHECKLIST

Notation: `[x]` Implemented | `[~]` Partially Implemented | `[F]` Frontend Only | `[B]` Backend Only | `[!]` Broken | `[?]` Unverified | `[ ]` Missing

### Student Portal (43)
- [x] MSW / MSc programme separation (`SP-01`)
- [~] First Year / Second Year separation (`SP-02`)
- [x] Four-semester access (`SP-03`)
- [~] Subject folders (`SP-04`)
- [x] Subject metadata (`SP-05`)
- [x] Videos (`SP-06`)
- [F] Assignments and submissions (`SP-07`)
- [x] Resources (`SP-08`)
- [~] Syllabus (`SP-09`)
- [~] Previous Year Questions (`SP-10`)
- [F] Submitted Documents (`SP-11`)
- [~] Chapter Mind Map (`SP-12`)
- [F] Academic Calendar (`SP-13`)
- [F] Class timetable (`SP-14`)
- [F] Assignment deadlines (`SP-15`)
- [F] Holidays (`SP-16`)
- [F] Personal To-do List (`SP-17`)
- [F] Examinations (`SP-18`)
- [F] Quizzes (`SP-19`)
- [F] Quiz attempts (`SP-20`)
- [F] Examination Results (`SP-21`)
- [x] Certification catalogue (`SP-22`)
- [x] Course overview (`SP-23`)
- [x] Course modules (`SP-24`)
- [x] Videos (Additional Certification) (`SP-25`)
- [F] Assignments (Additional Certification) (`SP-26`)
- [F] Quizzes (Additional Certification) (`SP-27`)
- [F] Discussion Forum (`SP-28`)
- [F] Book a Session (`SP-29`)
- [F] Final Assessment (`SP-30`)
- [F] Feedback (`SP-31`)
- [F] Certification (`SP-32`)
- [F] Academic Results (`SP-33`)
- [F] Result Analysis (`SP-34`)
- [F] Certifications (`SP-35`)
- [F] Teacher Remarks (`SP-36`)
- [F] TREDA-uploaded Journals (`SP-37`)
- [F] TREDA-uploaded Newsletters (`SP-38`)
- [F] Educational publications (`SP-39`)
- [F] Attendance Records (`SP-40`)
- [F] Attendance History (`SP-41`)
- [F] Attendance Statistics (`SP-42`)
- [F] Present / Absent / Holiday status (`SP-43`)

### General User Portal (45)
- [x] Course Search (`GU-01`)
- [x] Course Catalogue (`GU-02`)
- [x] Course Categories (`GU-03`)
- [x] Course Cards (`GU-04`)
- [x] Course Languages (`GU-05`)
- [x] Course Duration (`GU-06`)
- [x] Course Overview (`GU-07`)
- [x] Course Summary (`GU-08`)
- [x] Course Syllabus (`GU-09`)
- [x] Enrolled Learners (`GU-10`)
- [~] Completed Learners (`GU-11`)
- [x] Enrolment (`GU-12`)
- [x] Five-module sample structure (`GU-13`)
- [x] Module Videos (`GU-14`)
- [F] Module Assignments (`GU-15`)
- [F] Module Quizzes (`GU-16`)
- [F] Module Completion Rate (`GU-17`)
- [ ] Average Completion Time (`GU-18`)
- [F] Discussion Forum (`GU-19`)
- [F] Create Discussion (`GU-20`)
- [F] Reply to Discussion (`GU-21`)
- [F] Upvote Discussion (`GU-22`)
- [F] Book a Session with TREDA (`GU-23`)
- [F] Final Assessment (`GU-24`)
- [F] Course Feedback (`GU-25`)
- [F] Certification (`GU-26`)
- [~] Personal Information (`GU-27`)
- [F] Edit Profile (`GU-28`)
- [~] Full Name (`GU-29`)
- [~] Email Address (`GU-30`)
- [~] Phone Number (`GU-31`)
- [F] Date of Birth (`GU-32`)
- [F] Residence / Address (`GU-33`)
- [F] Academic Qualification (`GU-34`)
- [x] Enrolled Courses (`GU-35`)
- [~] Course Language (Dashboard) (`GU-36`)
- [F] Learning Progress (`GU-37`)
- [~] Completion Status (`GU-38`)
- [x] Resume Learning (`GU-39`)
- [F] Course-wise Assessment Results (`GU-40`)
- [F] Assessment Percentage (`GU-41`)
- [F] Absent Status (`GU-42`)
- [F] Certificate Gallery (`GU-43`)
- [F] Certificate Preview (`GU-44`)
- [F] Download Certificate PDF (`GU-45`)

---

## SECTION 10 – FINAL CONCLUSION

1. **How much of the original project is currently implemented?**  
   **24 of 88 (27.3%)** requirements are fully implemented end-to-end in PostgreSQL + FastAPI + React (`20.9%` of Student Portal, `33.3%` of General User Portal), plus **12 (13.6%)** partially implemented.
2. **Which major functionalities are completely missing?**  
   Backend + database persistence for **Average Completion Time** (`GU-18`), **Academic & Course Assignments/Submissions/Quizzes/Exams**, **Attendance**, **Academic Calendar/Timetable/Todos**, **Achievement Dashboard**, **Journals & Newsletters**, **Discussion Forum**, **Final Assessment**, **Course Feedback**, **PDF Certificate Generation**, **TREDA Session Bookings**, and **Profile Update Persistence** (`PATCH /api/v1/auth/me`).
3. **Which functionalities have regressed or disappeared?**  
   None were deleted from Git history; however, in backend-connected mode, `assignments`, `submittedDocs`, `quizzes`, and `finalAssessment.questions` return empty arrays (`[]`) pending Stages 4 and 6, and `ASSESSMENT_RECORDS` is hidden in backend mode.
4. **Which features exist but are not properly connected?**  
   Academic `folder` metadata (`assignments`/`submissions`) is not routed in `StudentPortalContext.tsx`; PYQ download (`SubjectDetailView.tsx:564`) and Certificate PDF download (`OverallDashboardView.tsx:364`) remain `alert()` stubs; `AssessmentManagerCMS.tsx` and `SessionBookingsCMS.tsx` still use `localStorage`; `Edit Profile` writes to `localStorage` only.
5. **What must be completed before considering the Student Portal functional?**  
   Wire `m.folder` & PYQ downloads, remove hardcoded student names (`SubjectDetailView.tsx:660`) and hardcoded `88.5%` sidebar badge (`StudentSidebar.tsx:75`), and implement backend persistence for Assignments/Submissions, Exam Portal, Attendance, Calendar/Todos, Achievements, and Journals.
6. **What must be completed before considering the General User Portal functional?**  
   Implement Stage 3 (lesson progress, completion rates, `completedCount`, average completion time), Stage 4 (course assignments & quizzes), Stage 5 (discussions), Stage 6 (final assessment, feedback, certificate PDF generation), Stage 7 (session bookings), and `PATCH /api/v1/auth/me` profile persistence.
7. **Recommended order of implementation:**  
   1) Quick Stage 2 wiring fixes (`m.folder` & PYQ download in Student Portal + `Course Language` on Overall Dashboard + `PATCH /api/v1/auth/me` profile persistence) → 2) **Stage 3** (Progress & Completion Analytics) → 3) **Stage 4** (Assignments, Submissions & Quizzes) → 4) **Stage 5** (Discussion Forum) → 5) **Stage 6** (Final Assessment, Feedback & PDF Certificates) → 6) **Stage 7** (Session Bookings) → 7) **Student Operational Modules** (Exam Portal, Attendance, Calendar/Todos, Achievements, Journals).

