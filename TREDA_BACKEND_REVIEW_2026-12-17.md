# TREDA backend review

Review date — 17 December 2026

**Where the project stands**

Most of the core learning platform backend is implemented. As a planning estimate, it is around 80–85% complete against the core functional requirements discussed in this project. This is a judgement based on working feature coverage, not a measured percentage of all development effort. The remaining work includes real functional gaps as well as preparation for public launch.

The system already supports persistent accounts, academic programmes, courses, learning progress, assessments, submissions, feedback, discussions, attendance, publications and certificates. It is far beyond an initial backend foundation.

**What this review covered**

The scan covered the entire project-owned application tree, including the public portal, independent admin portal, backend routes, services, database models, validation rules, database updates, tests, configuration and project reports. It also checked the surrounding handoff and requirements files. Third-party packages, generated builds, private uploaded content and generated logs were excluded from source review.

The source and document scan read 259 relevant text files inside PROJECT. These comprised 125 backend files, 79 public portal files, 40 admin portal files and 15 configuration or documentation files. Automated scanning was combined with inspection of the major workflows and targeted checks of suspected gaps. This does not mean every possible user action was repeated in a browser.

The surrounding roadmap.pdf contains image pages with no usable extracted text. Its contents were not used as evidence that a feature exists. The infrastructure proposals describe planned hosting, which does not establish that deployment has happened.

Current saved code milestone is 1afcba5, Academic Portal, Publications & Subject Discussions integration. The application source had no uncommitted changes at the start of the review.

**Evidence collected during this review**

| Check | Finding |
|---|---|
| Registered server operations | 234 operations across 193 addresses |
| Application database tables | 58 |
| Database update files | 28 |
| Backend test files | 27 |
| Fresh backend test run | 75 passed, one warning |
| Local PostgreSQL database version | 0028_subject_discussions |
| Missing expected database tables | None |
| Missing expected database columns | None |

An operation is something the server can do, such as create an account or save a submission. The counts show the size of the implementation. They do not mean that all operations have equal complexity or complete test coverage.

Tests ran using a separate temporary database. The existing local PostgreSQL database was checked for table and column alignment. This review did not run destructive tests against the existing learner records. Table and column alignment does not establish that every database constraint, index or existing record is correct.

**Complete functional inventory**

| Area | Current position | What the backend already does |
|---|---|---|
| Registration and sign-in | Implemented and tested locally | Separate student, community learner and admin sign-in. Community registration, account activation, email verification and session restoration. |
| Passwords and sessions | Implemented and tested locally | Protected password storage, password change and recovery, session expiry, active session listing, logout and logout across devices. |
| Account restrictions | Implemented and tested locally | Server checks account status, verified email, signed-in role and permission to change data. Login request limits are present. |
| User administration | Implemented, with some gaps | Student creation, spreadsheet import, admin invitations, user search and listing, activation or suspension, password reset and activation reminders. General editing of user details remains limited. |
| Programmes and academic enrolment | Implemented and tested locally | Multiple programmes, academic years or cohorts, dynamic semesters, subject assignments, student enrolment, semester progression and enrolment status changes. |
| Subject content | Implemented and tested locally | Subjects, faculty information, syllabus units, chapter topics, mind-map information, learning resources, syllabus files and past papers. Students receive authorised subject content and downloads. |
| Academic assignments | Implemented and tested locally | Assignment creation and scheduling, instructions and attachments, accepted response formats, learner submissions, resubmissions, review status, marks, feedback and saved review history. Students can download their own saved submissions. |
| Academic quizzes | Implemented, with some gaps | Question banks, question approval, question extraction from PDF or text, scheduled quizzes, random question selection, server-checked time limits, marking, pass results and saved attempts. Academic attempt limits need further work. |
| Academic exam timetable and results | Partly implemented | Exam dates and locations, links into scheduled academic quizzes, manually entered final results and published faculty remarks. A complete university examination administration process is still absent. |
| Course catalogue and enrolment | Implemented and tested locally | Categories, instructor records, draft or published courses, discovery, course details, role-based eligibility, enrolment, cancellation and enrolment records. |
| Course modules and lessons | Implemented and tested locally | Configurable modules and lessons, ordering, publication, videos, documents, text lessons and external learning links. |
| Video learning progress | Implemented for the local video system | Uploaded video playback, resume position, watched portions, playback sessions, completion records and updates to module and course progress. Bunny hosting integration remains incomplete. |
| Document learning progress | Implemented and tested locally | Document viewing, active reading time, reading position, end-of-document checks, reading completion, optional knowledge assessments, rereading requirements and retakes. |
| Module assignments and quizzes | Implemented and tested locally | Required or optional coursework, module-specific submissions and assessments, quiz time limits, pass rules and course quiz attempt limits. The three-question configuration has its own validation. |
| Combined course progress | Implemented and tested locally | The server recalculates lesson, module and course progress from saved learning records and required coursework. Admins can see learner progress and basic learning statistics. |
| Course final assessments | Implemented and tested locally | Dedicated final question banks, PDF or text import, configurable question counts and pass marks, timed attempts, saved results and recorded examination incidents. Unused finals can be deleted, and finals with history have an archive workflow. |
| Certificates | Implemented, with a confirmed rule issue | Checks pending requirements, issues saved certificate records, generates downloadable PDFs and supports certificate verification. Optional quiz handling needs correction as described below. |
| Course feedback | Implemented and tested locally | Form creation, question editing and ordering, publication or closure, learner responses, response rules and summaries of feedback. |
| Course discussions | Implemented and tested locally | Threads, replies, votes, enrolled learner access and admin hide or restore actions. |
| Academic subject discussions | Implemented and tested locally | Student threads, replies and votes scoped to the subject and cohort, with admin moderation. |
| Class schedules and attendance | Implemented and tested locally | Scheduled classes, cohort and subject selection, edits or cancellations, attendance marking and corrections, and student attendance records. |
| Academic calendar and announcements | Implemented and tested locally | Semester dates, holidays, written exams and announcements, plus assignment deadlines and scheduled quizzes. Announcement visibility can be set independently of the calendar date. |
| Journals and newsletters | Implemented and tested locally | Drafts, editing, publication or withdrawal, article text or abstracts, PDF attachments, published student listings and authenticated downloads. |
| Login page content | Implemented and tested locally | Shared draft and published login content, validated branding images and protection against overwriting concurrent edits. |
| Admin dashboard and audit history | Implemented and tested locally | Real platform counts, pending work, recent activity and searchable read-only records of authentication and learning-management actions. |
| Consultation bookings | Existing implementation | Course consultation requests, scheduling, meeting links, learner decisions, admin decisions and history already exist from earlier stages. Academic subject consultation was excluded from the later requested scope. |

“Implemented and tested locally” means corresponding code, storage and passing automated workflow checks exist. It does not certify every screen, failure scenario or live external service.

**Functional gaps that remain**

1. **An optional quiz can incorrectly block the final and certificate.** This was reproduced during this review using a separate temporary database. The ordinary progress calculation excludes optional quizzes, but the final assessment eligibility calculation checks every published module quiz. A learner can therefore satisfy the required coursework and still be blocked by optional practice. The relevant logic is in backend/app/services/final_exam_service.py.

2. **Profile editing is still saved in the browser.** The community dashboard shows a save action, but it updates local browser storage through CourseLearningContext. There is no matching server operation to persist those edited personal details. Moving to another device will not reliably retain those changes. Admin user management also lacks a general edit-details operation.

3. **Academic examination management is only partly covered.** Online academic quizzes, schedules and saved final marks work. There is no complete system for hall-ticket generation, exam registration, semester-wide grade rules, cumulative academic results, transcripts, supplementary examinations or a formal result release and correction process. Existing final result entries become visible to the student, while faculty remarks have draft and published states. These two publication behaviours differ.

4. **Academic quiz attempt limits are incomplete.** Course module quizzes support a maximum number of attempts. The current validation prevents those course settings from being used for academic quizzes. Limits for ordinary academic assessments need a defined and implemented rule.

5. **Academic subject viewing has less tracking than course learning.** Academic videos and documents can be accessed, and assignments and quiz attempts are saved. The detailed watching, reading and module-completion system belongs to course lessons. Equivalent subject-level study time and progress are still incomplete.

6. **Staff permissions need more detail.** Student, community and admin roles are enforced, and some sensitive user-management actions require a super administrator. Faculty names and user links can be stored. There is no complete faculty work area with restrictions such as allowing a teacher to manage only assigned subjects, grade only assigned learners or access selected admin functions.

7. **Announcements exist, but a broader notification system is pending.** The backend can publish academic announcements. There is no general saved notification inbox with read status, reminders for deadlines, course expiry alerts and coordinated delivery across the platform.

8. **Personal tasks remain local.** Student to-do items are saved per user in the current browser. They do not have server storage for use across devices.

9. **Reports are basic.** Course progress summaries, admin counts and feedback summaries exist. Broader academic reporting, detailed performance trends, consolidated result reporting and report exports are still limited.

10. **Some learning rules need further definition.** There is no general server-enforced setting that requires every course module to be completed in a fixed order. Final assessment access is gated by pending coursework. Certificate checks currently require assignment submission, rather than a configurable requirement to pass the graded assignment. Feedback submission is also independent of certificate eligibility. These rules should be agreed before extending them.

The existing tests passed despite the optional quiz issue because that specific connection between optional coursework and certificate eligibility was not covered.

**External services and public-launch work**

| Service or capability | What exists | What is still needed |
|---|---|---|
| Bunny Stream video hosting | Provider settings and a partial playback boundary | Actual upload and replacement operations still return “not implemented”, even when credentials are supplied. Live integration needs code and verification. |
| Email | Account workflows plus SMTP and Resend delivery code | The local setup saves messages to files. It has no configured live mail provider. Real activation and recovery delivery needs configuration and testing. |
| Google sign-in | Server sign-in and callback implementation, with automated tests | Credentials are absent in the local configuration. Live sign-in and redirects remain unverified. |
| CAPTCHA | Development mode and server-side Turnstile verification code | The current environment uses development mode. The real service needs configuration and live verification. |
| File storage | Validated uploads and protected downloads using local disk | A public installation needs a storage and backup plan. Additional remote storage providers are not implemented. |
| Request limits | A working limit within one running server process | The proposed shared Redis limit is a placeholder. Running several server workers needs additional implementation. |
| Examination restrictions | Full-screen controls and client-reported incidents, with the server invalidating an attempt after repeated incidents | These checks do not establish complete prevention of device-level capture or other malpractice. Stronger supervision would require a separate decision and solution. |
| Deployment and recovery | Local configuration examples and a health endpoint | No complete deployment, monitoring, backup and restore automation was found in the project-owned files reviewed. |

The current configuration explicitly says development. Bunny is disabled, mail is written to local files, rate limits run in memory and Google credentials are absent. These are observed configuration facts. The review did not contact or test the external providers.

Course pricing fields exist. A payment collection system was not found. Payment requirements should be confirmed if paid enrolment is intended.

**Documentation discrepancies**

README.md still describes a demonstration system backed by browser storage. TREDA_FUNCTIONAL_GAP_ANALYSIS.md and some handoff sections predate later stages and mark now-working features as missing. TREDA_STATUS.md has newer milestone updates, but also retains historical sections.

Use current code, the current database version and fresh test results to understand today's position. Older reports remain useful as historical context.

**Recommended next order**

1. Correct optional quiz eligibility and confirm assignment and feedback completion rules.
2. Save profile changes and personal tasks to the server.
3. Complete the academic exam and result workflow you actually need, including academic attempt limits.
4. Define faculty access and subject-level learning progress.
5. Add the required notifications and reporting.
6. Complete Bunny integration, activate real email and Google sign-in as required, and finish deployment and recovery checks.

This review produced this report and ran checks. Application code and existing learner records were not changed.

