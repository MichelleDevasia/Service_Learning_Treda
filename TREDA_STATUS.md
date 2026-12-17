# TREDA implementation audit · 14 December 2026

**Current milestone** [Stage 4 module assignments and quizzes](TREDA_STAGE4.md) is implemented and verified for the workflows below. The earlier baseline and repair sections describe the state before Stage 4. Stage 5 course discussions and Stage 6 course finals and certificates are implemented.

Baseline main at 9791c78, checkpoint/pre-completion-review-9791c78. The older frontend tag points to a separate milestone. The existing untracked handoff is preserved. See [the inventory](TREDA_INVENTORY.md) for both application trees, interaction names, storage references, all 172 OpenAPI operations across 140 paths, 46 mapped tables, services, validation classes, migrations and tests. This report distinguishes API test evidence from browser coverage. The README primarily describes the original frontend.

## Baseline evidence

Both builds and TypeScript passed. Lint reported 24 warnings. All 54 FastAPI tests passed using isolated SQLite and dependency overrides. PostgreSQL reported revision 0017 at head and 15 missing indexes in the schema comparison. The local data had two published courses, three active enrolments, zero completed enrolments and no final examination results. No production data or external provider was tested. Static inspection covers the application tree, without claiming every control was exercised.

## Status before repairs

| Workflow | Status | Evidence and gaps |
|---|---|---|
| Login, activation, registration, email verification, password recovery, session restore and logout | Implemented but not fully verified | AppRoutes and ProtectedRoute separate student and user dashboards. AdminApp runs independently on 5174. authService and adminAuthService use the configured API, with development fallbacks. Check live email, account changes across sessions and OAuth callback. |
| Account and role enforcement | Implemented and verified | Auth/user and CSRF API tests exercise cookie sessions, role guards, student creation and administration. api/deps.py checks user/session and CSRF. Admin profile supports elevated permissions. Full faculty delegation is pending. |
| CAPTCHA, mail, Google OAuth, rate limiting | Partially implemented | Provider and OAuth exchange code exists. Local CAPTCHA and file mail are development configuration. Verify provider credentials, throttling across instances and callback domains before launch. |
| Student dashboard → semesters → subjects → resources | Implemented but not fully verified | Academic CMS, enrolment, subject and file APIs have tests. StudentPortalContext can substitute sample profile fields. Check actual batch selection, syllabus and topic tree display for multiple programmes. |
| Subject assignments, question banks, timed attempts, submission review and marks | Implemented and verified | Academic API tests cover uploads, submissions and quiz rules. StudentAssessmentsPanel and AssessmentManagerCMS call these routes. Browser grading workflow remains to be checked. |
| Exam portal → published results | Broken / requires fixing | ExamPortalView falls back to sample marks during load, on failure and for an empty result list. Backend final results and remarks exist. |
| Achievement, attendance, journal and newsletter views | UI only | studentData supplies results, certificates, attendance and publications. Real result records are available separately. No attendance or publishing API. |
| Calendar, to-do and subject mind map | Partially implemented | Calendar uses fixture events and tasks use local storage. Verify editable topic hierarchy and subject time tracking. |
| Discovery → overview → enrolment → learning | Implemented and verified | Course APIs and tests cover publication, enrolment and access for both learner roles. Browser persistence needs verification. |
| Admin course → modules → lessons → upload | Partially implemented | Local media supported. Admin saves minutes and omits duration at upload. Server completion uses configured seconds. Bunny upload and replacement return 501. |
| Local video → progress → module → course | Broken / requires fixing | Player sends repeated updates in the same second. Pause and ended can race, losing the final interval. Local button uses completedVideoIds while totals use server records. Switching modules retains a potentially invalid lesson index. |
| Document reading → completion → assessment → reread → retake | Implemented but not fully verified | Stage 3 tests cover active reading, versioning, three-question gating, history and retakes. Reading completion alone may leave a required assessment pending. Verify the browser viewer and session transitions. |
| Text, external lessons, completion and analytics | Implemented and verified | Stage 3D tests cover acknowledgement and totals. Published lessons count individually. Empty modules stay incomplete but contribute zero activities. Historical completion is retained. No sequential release policy was identified. |
| Feedback forms and teacher remarks | Implemented but not fully verified | API tests and CMS exist. Ensure results and achievement views agree. |
| Community module assignments, quizzes, grading | Partially implemented | Admin assessment foundation exists. CourseLearningContext and course tabs still use local activity handlers. No complete learner submission and grading loop. |
| Discussion and consultation | UI only | Browser threads and simulated bookings lack shared records, moderation, availability and decisions. Subject integration remains pending. |
| Final course assessment and certificate | UI only | Local scoring and certificate state, PDF action is an alert. No authoritative issuance or verification. |
| Admin users and academic management | Implemented but not fully verified | User directory, invitations, bulk import, academic and course managers have API calls. Check each permission level and bulk errors in browser. |
| Admin overview, booking manager, login CMS and general audit screen | UI only | adminDataService reads browser data. Separate origins cannot publish shared CMS changes that way. |
| Authentication and LMS audit persistence | Backend only | Audit models and service writes exist. General audit screen needs an authorized read API. Dedicated document history is separate. |
| Configurable expiry, access windows, notification service, multilingual UI and independent faculty experience | Not implemented | Keep historical progress and certificates. Confirm duration, expiry policy, notification and delegation rules first. |

## Architecture and implementation sequence

FastAPI registers 11 routers and CORS in app/main.py. SQLAlchemy uses request-scoped sessions with explicit flush/commit. Pydantic schemas and HTTP exceptions carry validation and access errors. Local files use storage_service and video_provider_service. Preserve both Vite builds, central API clients and enrolment boundaries. Never use a learner-reported duration as the completion target.

1. Repair learner progress display, video event ordering, module navigation, accurate admin upload duration and result fallback. Use existing APIs and schema. Verify short videos, repeats, switching lessons, error states, fresh sessions and analytics. Recheck legacy video lengths separately.
2. Finish Phase 2 completion verification for documents, assessment retakes, replacement and admin reporting. Reconcile indexes with a reviewed migration, verify account isolation, session invalidation and protected files on PostgreSQL.
3. Integrate real student records across dashboards, calendar, attendance, publications, subject learning and administration. Remove demo fallbacks from connected experiences.
4. Stage 4 extends existing assessment structures with module ownership, learner permissions, submissions, grading history, quiz limits and mandatory progress rules. Test both learner roles and prevent academic cross-access. Restrict exact three-question validation to the selected configuration.
5. Stage 5 adds scoped discussions. Stage 6 gates finals and verifiable PDF certificates on server eligibility. Stage 7 adds persistent consultations and admin decisions. Test reload, second session and unauthorized access for each.
6. Connect admin statistics, immutable audit views and shared draft/published CMS. Confirm expiry and access rules before implementing reminders, faculty expansion or advanced analytics.
7. Validate real providers, TREDA site navigation, deployment, backups and recovery, responsive accessibility, performance and end-to-end acceptance on production-like infrastructure.

## Repair increment after the baseline audit

**Implemented and verified** for the local video, PDF and text course described below. The two applications still use the same course, playback, reading, assessment, progress, results and analytics operations. No backend runtime, migration, provider, deployed data or account changes were required.

| File | Change |
|---|---|
| admin/src/pages/lms/CourseManagerCMS.tsx | Probe video metadata on admin upload, send whole seconds in the existing durationSeconds field and retain seconds when editing. A failed probe blocks the upload with an error. Check legacy targets individually. |
| src/components/user/CoursesPortal/CourseLearningEnvironment.tsx | Serialize playback events and session closure, save the watched pause interval, avoid duplicate end events, reset the selected lesson on module changes, show server status and pending requirements, handle save failures and separate reading confirmation from assessment credit. Connected finals and certification tabs report unavailability until implemented. |
| src/context/CourseLearningContext.tsx | Keep demo completion and certificates separate from the connected workflow. Cap rounded incomplete progress below 100%. |
| src/components/user/OverallDashboard/OverallDashboardView.tsx | Use the backend completion flag for connected course status. |
| src/components/student/ExamPortal/ExamPortalView.tsx | Loading, empty and failed result requests have distinct states. Only disconnected demo mode may display fixture marks here. The separate achievement screen remains a gap. |
| backend/tests/test_stage3d_course_completion_and_analytics.py | Extend the lifecycle test to reject manual credit for video and documents, reject access after logout and verify restored totals after fresh login. |

### Reproduction and observed results

1. Use isolated accounts and a published course with two modules. Place a local seven-second video and a text lesson in the first, a text lesson and a single-page PDF in the second. Set five seconds of required reading and publish three questions with three choices each.
2. In Admin → Courses LMS upload the MP4, edit the lesson, verify seven seconds and save. In a fresh learner session resume the course, pause playback, resume and finish. Verify automatic credit and absence of the demo completion button.
3. Acknowledge the two text lessons. Verify 75% and open the PDF. Confirm the last page after active reading, confirm reading and fail the assessment. Verify retake lock. Start mandatory rereading, meet the time and final-page requirement again, then pass. Confirm course completion, dashboard 100% and unavailable finals and certificate states.
4. Reload and sign in again. Verify completion persists. Admin analytics showed one completed learner, 100% average progress, seven seconds of video and ten seconds of reading.
5. Open Exam Portal → Examination Results as a student without results. Verify empty state. Repeat with a simulated HTTP 503 and verify failure state. The test student had no academic enrolment, so enrolment and subject requests returned 404 as expected.

Headless Chrome exercised the real Vite applications and FastAPI with temporary SQLite storage. The harness used API logins and fixture creation. It did not exercise the login forms, production PostgreSQL writes, external hosting, every lesson format, mobile layouts or concurrent devices. Browser checks were run locally with temporary tooling. The committed-source test suite can be run from backend with `.venv\Scripts\python.exe -m pytest -q`. The updated suite passed 54 tests with one warning. Both npm builds passed with bundle-size advisories. Lint exited successfully with 24 warnings. The pre-existing schema differences remain unresolved.

### Original next increment after Stage 3D

Review existing video duration mismatches and PostgreSQL index differences without rewriting historical records. Exercise multi-page PDFs, DOCX, slow connections and replacement in a staging database. Then extend community assessment ownership and enrolment checks, starting with module submissions and admin grading. Keep academic assignments independent and test both learner roles.

## Stage 4 verification

- A checkpoint branch named `checkpoint/pre-stage4` preserves the tracked Stage 3D working tree. The new schema is at `0018_module_assessments`. FastAPI exposes 177 operations across 145 paths. The original inventory remains a baseline snapshot.
- The full backend suite passed 59 tests with one warning. Five new cases cover the two learner roles, submission and replacement, downloads, review and marks, ownership, scheduling, strict and standard quizzes, expiry, cancellation, attempt limits, isolation, progress and analytics.
- PostgreSQL checks ran the two learner lifecycle cases and expiry case in rollback transactions. Original assignment, quiz and submission counts were unchanged after rollback. Alembic check still reports the same 15 earlier index differences.
- Headless Chrome used temporary SQLite, API sign-ins and a seeded general question bank. An administrator created and published a required assignment and quiz in the UI. A community learner submitted text, reached 50%, started a quiz, reloaded, resumed, passed and reached course completion. Admin evaluation and review history were visible. The learner saw 87/100 and feedback after a fresh login. File submissions and student-role flows were checked through the API.
- Both builds and TypeScript passed. Lint exited successfully with the same 24 warnings. Production hosting, multi-device concurrency and a full mobile browser matrix remain unverified.


## Academic quiz visibility repair (14 December 2026)

- A published MSW quiz referenced an MSc semester with the same display number. The admin assessment form now loads semesters by programme and subjects by semester. Backend validation rejects conflicting targets and checks bank eligibility before publication.
- The student quiz list retains enrolment checks and reports pending_review for an open quiz awaiting bank approval. The panel refreshes on focus and when opening Quizzes. New imports support a separate numbered answer key and flag ambiguous answers for review.
- In local PostgreSQL, trial_quiz_phase4 now references MSW Semester 1 and a corrected 30-question bank. The original MSc upload remains intact. The enrolled student's query returned the quiz pending approval. No schema change or real student attempt.
- Both builds passed. Lint passed with 23 warnings. The backend suite passed 60 tests with one warning. Isolated Chrome and SQLite tests verified pending visibility, disabled generation, approval, refresh, fresh sign-in and question generation.


## Stage 5 course discussion forum

- Enrolled community learners and academic students can create course threads, reply, and add or remove one upvote per thread. Access follows the existing course publication, role and enrolment rules. Posts and votes persist across sessions. The browser demo keeps its local forum when the API is disabled.
- In the admin Courses LMS, choose a course and expand Course discussions to hide or restore a thread or reply. Hidden threads and their replies are excluded from learner views. Moderation changes are recorded in LMS audit history.
- Migration 0019_course_discussions adds course discussion posts and votes. It was applied to the local PostgreSQL database. Existing browser-only demo threads were excluded from migration. Academic subject discussion forums are outside this course milestone.
- Both frontend builds passed and lint passed with 23 warnings. The backend suite passed 61 tests with one warning. Chrome verified posting, replies, voting, persistence after signing back in, and the effect of admin moderation on the learner forum with isolated test data.


## Stage 6 course finals and certification

- In Admin Courses LMS, select a course and expand Final assessments and certificates. Create a final, author questions in its dedicated bank, choose how many questions are presented, configure the time and pass percentage, and publish. The bank and grading rules lock when the first attempt starts. Admins can view learner results and incident counts.
- Final eligibility checks current published coursework, regardless of an earlier completed enrolment flag. Every published module quiz must be passed, including quizzes marked optional for Stage 4 progress. Mandatory assignment submissions use the existing course progress rule. Every published final must be passed. A course with no published final cannot issue a certificate.
- Before starting or resuming, the learner portal requests browser fullscreen. Browser-delivered restricted input, leaving fullscreen, and hiding the page can produce incidents. The server records unique incidents, warns after one and invalidates the attempt after two. Learners can retake with a new timer. Retakes are unlimited and leaving the examination keeps the learner signed into TREDA. Browser code cannot reliably block device screenshots, system notifications or shortcuts that the browser does not deliver.
- Certificate issuance is unique per learner and course. The last passing final issues the certificate if the remaining requirements are met. Learners can download the PDF in Certification and in the community dashboard. Verification uses the unique certificate identifier and displays the certificate holder, course and issue date. Existing certificates retain their original details.
- Migration 0020_course_finals adds the final definitions, dedicated banks, attempts and certificates. It was applied to the local PostgreSQL database. Course assessments and their question banks keep their existing tables and endpoints.

- Both frontend builds passed, lint passed with 23 existing warnings, and the backend suite passed 63 tests with one warning. Isolated Chrome verified admin publication, fullscreen, the first warning, invalidation after a second incident, retake, certification, the community sidebar count and gallery after signing in again, PDF download and public verification.

- Final exam authoring supports importing text-based PDF and TXT banks through the same parser as regular quizzes. Imported questions are staged in the final editor until Save final. The editor reports skipped questions, requires review of missing answers, and preserves existing authored questions. The source upload is used for extraction and the saved bank stores the reviewed question records.

- Local video uploads and lesson edits now prefer duration read from the stored file with FFprobe when available, with the existing configured duration as a fallback. A measured correction on the same video version rechecks existing playback evidence. For TRIAL 1-STAGE 3, Module 1's 180-second target was corrected to 51 seconds from the uploaded 50.54-second file. Existing playback and document records were preserved. Both modules now show 100% for the enrolled test student and the published final has no pending coursework.

- Admins can delete unused finals and their dedicated question banks, or archive a used final after active attempts end. Archived finals are removed from learner availability and current certification requirements, while attempts and issued certificates remain available. Both actions are recorded in LMS audit history.


## Stage 7 course consultations

- Enrolled academic and community learners can request a 30-minute consultation in the course. In Sessions & Doubt Clearing, admins can confirm a requested time, propose another time, decline a request, or cancel a future confirmed session. Learners can accept a proposal, decline it back to pending, or cancel. A rescheduling proposal replaces the previous reservation.
- Confirmed and proposed times reserve a slot across courses. Trainer email identifies the trainer for overlap checks, and the server also checks learner conflicts. PostgreSQL serializes reservation changes. Dates are stored in UTC and displayed in the viewer's local time zone.
- Learners see their own bookings and the Google Meet or Zoom link once confirmed. Both portals show status history. Admin changes and learner decisions are recorded in the LMS audit log. The admin dashboard booking count uses live pending requests.
- Migration 0021_course_bookings is applied locally. Previous demo bookings remain demo data. Faculty availability calendars, automatic meeting creation and external notifications are outside this stage.

- The Course Feedback editor now reads the paginated course catalogue correctly. Chrome verified selecting a course on page two, creating and publishing a feedback form, receiving a learner response, and viewing the response in admin analytics. No backend or database change was needed for this fix.


## Stage 8 admin operations, first increment

- The operational dashboard now reads academic enrolment, user, programme, subject, course, active video lesson and pending evaluation counts from the backend. Its review queue and recent admin activity show existing PostgreSQL records. The pending consultations count remains connected.
- The admin audit viewer combines existing LMS and authentication records in a read-only paginated view. It supports source, actor, action, details and local date filters. The API does not include IP addresses or raw audit metadata. No schema migration was required.
- The Login Page CMS completes Stage 8. The existing editor previews changes and saves a private shared draft. Publish Immediately updates the content served to both public login roles. Reset Defaults loads the bundled TREDA settings into the editor for explicit publication.
- Administrators can replace the logo and hero image with still PNG, JPEG, or WebP files up to 2 MiB each. Older browser-only edits stay in demo storage. Authentication, role selection and CAPTCHA continue to use their existing configuration.
- Migration 0022_login_page_cms stores separate draft and published content. Admin writes use role checks, CSRF and revision checks. Draft and publication actions are recorded in LMS audit history.


## Stage 9 course access periods

- Admins can choose no expiry, a fixed closing date and time, or 1 to 3650 days from first enrolment. Existing courses retain unlimited access until configured. Policy changes apply to existing enrolments, and cancellation does not restart the access clock.
- The course overview and learner dashboard show the deadline. Backend guards close lesson media and resources, coursework, module assessments, discussions and new consultations after expiry. Results, earned certificates, and management of existing consultations remain available.
- A final started before the access deadline can be resumed and submitted within its original timer. New finals cannot start after expiry. An eligible completion can still issue its certificate.
- Migration 0023_course_access adds the optional settings and was applied to the local PostgreSQL database.


## Stage 10 academic calendar, attendance and student dashboard

- In Academic LMS, select the programme, semester and cohort to schedule a class for an assigned subject. Admins can edit or cancel unmarked sessions and correct attendance after a class starts. Attendance changes are audited.
- The connected student timetable and academic calendar show scheduled classes for the learner's current semester and cohort. The attendance page and personal dashboard show the learner's real records. Present and absent marks form the percentage denominator, while excused and unmarked sessions are excluded.
- Migration 0024_academic_class_sessions adds class schedules and attendance tied to academic enrolments. Migration 0025_academic_calendar adds semester dates, exam timetables, holidays and dated announcements scoped by semester and cohort.
- Student calendar events include assignment deadlines and scheduled academic quizzes from existing records. The dashboard shows semester dates, notices, and upcoming examinations. The announcement button opens real cohort notices.
- Academic exam entries publish scheduling information. Existing quiz, result, and grading workflows keep their own rules. Journal and newsletter publishing, academic subject discussions and consultations, and faculty delegation remain separate work.

- Announcement calendar dates and publication dates are now independent. New announcements are visible immediately when Publish on is blank. Migration 0026 preserves publication dates for previously scheduled announcements. The December 16 trial notice was made visible without moving its calendar date.

## Academic portal follow-up

- **Journals and newsletters.** The Admin Portal has a publication editor with drafts, publication and withdrawal, article text or abstracts, and validated PDF attachments. The Student Portal lists published items, filters by type or search text, and downloads PDFs through an authenticated endpoint.
- **Subject content.** Admins can add and edit syllabus units and mind-map topics and upload past papers in their own folder. Students receive official syllabus files, past papers, and their own submission history with marks and feedback from persistent records.
- **Academic exams and results.** The Exam Portal reads scheduled written exams from the academic calendar and links scheduled online quizzes to their existing subject assessment runner. The Exam Portal and Achievement Dashboard share the live result and faculty-remark view.
- **Subject discussion.** The Class Portal supports student threads and replies scoped to the subject mapping and academic cohort. Admins moderate discussions from the subject in Academic LMS. Existing course discussions use the same forum controls.
- PostgreSQL migrations `0027_publications` and `0028_subject_discussions` are applied to the local development database. The backend regression suite passed 75 tests. Both portal builds and lint passed. An isolated Chrome run verified journal publication and PDF download, syllabus unit display, the scheduled exam and quiz navigation, result persistence after reload, and discussion moderation.
