# TREDA LMS — Project Handoff & Progress Summary

**Generated:** 2026-12-14  
**Repository:** `https://github.com/MichelleDevasia/Service_Learning_Treda` (`main` branch)  
**Target Next Agent:** `codex-gpt6.2 astra`  
**Note:** This handoff file is intentionally kept **local only** (not committed or pushed to GitHub).

---

## 1. Project Overview & Tech Stack

**TREDA LMS** is a multi-role Learning Management System for **TREDA Counselling Centre**, supporting three roles:
1. **Admin** (separate Admin Portal Vite app)
2. **Student** (Academic Portal + eligible Community Courses)
3. **Community User (`user` role)** (Public/Community Courses Portal)

### Technology Stack
- **Frontend (Student & Community User Portal):** React 19 + TypeScript + Vite (`src/`, port `5173`, `npm run dev:portal`, `npm run build`)
- **Frontend (Admin Portal):** React 19 + TypeScript + Vite (`admin/`, port `5174`, `npm run dev:admin`, `npm run build:admin`)
- **Backend:** FastAPI + Python 3.14 + SQLAlchemy 2 + Pydantic (`backend/`, port `8000`, `backend/.venv/Scripts/python.exe`)
- **Database:** PostgreSQL (`treda_lms` on `localhost:5432`)
- **Migrations:** Alembic (`backend/alembic/versions/`, current head: `0017_stage3d_lesson_completions`)
- **Auth & Security:** Cookie-based session authentication (`require_role`, `require_role_csrf`, `require_admin_csrf`), rate limiting, CAPTCHA guards, and audit logging (`log_lms_audit`).
- **Storage & Video:** Local storage provider (`backend/app/services/storage_service.py`) and provider-based video abstraction (`backend/app/services/video_provider_service.py`, Bunny Stream boundary prepared and disabled by default).

### Protected Frontend Checkpoint
- Git tag: `frontend-baseline-verified-2026-12-06`
- All existing Student Portal, Community Portal, and Admin Portal layouts/workflows must remain additive and non-regressive.

---

## 2. Database & Alembic Migration Chain

Current database head: **`0017_stage3d_lesson_completions (head)`**

| Migration | Scope |
|---|---|
| `0001_initial_auth_and_users` | Users, Student/Community/Admin profiles, sessions, OAuth, auth audit logs |
| `0002_academic_structure` | Programmes, academic years, semesters, subjects, chapters, enrolments |
| `0003_courses_and_enrolments` | Community courses, categories, instructors, modules, lessons, course enrolments |
| `0004_academic_file_uploads` | Direct file upload metadata for learning materials |
| `0005_programme_degree_type` | Programme degree metadata |
| `0006_assessments_and_submissions` | Academic assignments, question banks, quizzes, submissions |
| `0007_question_bank_upload_and_quiz_attempts` | PDF/TXT question bank extraction & randomized quiz attempts |
| `0008_course_feedback_and_teacher_remarks` | Course feedback forms/submissions & exam teacher remarks |
| `0009_quiz_passing_and_time_limit` | Quiz `passing_percentage` and `time_limit_minutes` |
| `0010_quiz_attempt_timer_and_pass_result` | Server-side quiz attempt timer & pass evaluation |
| `0011_stage3a_video_doc_infra` | Stage 3A local video provider fields on `course_lessons` |
| `0012_stage3b_progress_tracking` | Stage 3B `video_playback_progress`, `video_playback_sessions`, `document_reading_progress`, `document_reading_sessions` |
| `0013_stage3c1_video_completion` | Stage 3C.1 `course_lessons.video_version`, `watched_segments`, `video_lesson_completions` |
| `0014_stage3c2_doc_completion` | Stage 3C.2 `courses.default_doc_reading_seconds`, `learning_materials.required_reading_seconds`, `content_version`, `document_lesson_completions` |
| `0015_stage3c3_doc_assessments` | Stage 3C.3 `document_knowledge_assessments`, `document_assessment_questions`, `document_assessment_attempts` |
| `0016_stage3c4_rereading_retakes` | Stage 3C.4 `review_position_policy`, `document_rereading_cycles`, `unlocked_by_cycle_id`, `rereading_cycle_id` |
| `0017_stage3d_lesson_completions` | Stage 3D `lesson_activity_completions` (content-hash-scoped completion for `text` & `external_resource` lessons) |

---

## 3. What Is Completed (Detailed Inventory)

### A. Phase 1 & Stage 1 — Auth, RBAC & Academic LMS
- Multi-role authentication (`/api/v1/auth/login/admin`, `/login/student`, `/login/user`), session cookies, CSRF tokens, password reset, email verification, bulk import.
- Dynamic multi-programme academic structure (`AcademicProgramsCMS.tsx`, `backend/app/api/v1/admin_academic.py`, `student_academic.py`): programmes, auto-semesters, subjects, chapters, learning-material folder uploads/downloads.
- Academic formal assignments, PDF/TXT question bank upload & extraction, randomized MCQ quizzes with server-side timer & passing percentage, teacher remarks on exam results, and course feedback forms/analytics (`AssessmentManagerCMS.tsx`, `StudentAssessmentsPanel.tsx`, `CourseFeedbackCMS.tsx`).

### B. Stage 2 — Community Course Management
- Course categories, courses, instructors, modules, lessons (`video`, `document`, `text`, `external_resource`), lesson materials, publish/unpublish/archive, reordering, learner enrolment & cancellation (`CourseManagerCMS.tsx`, `CourseLearningContext.tsx`, `backend/app/services/course_service.py`).

### C. Stage 3A — Video & Document Infrastructure
- Provider abstraction (`backend/app/services/video_provider_service.py`) supporting `local` storage now and a disabled `bunny` boundary.
- Authenticated HTTP Range video streaming (`/api/v1/courses/{course_id}/lessons/{lesson_id}/video/stream`) and Admin video upload/replace/delete.
- In-platform document viewer (`/materials/{material_id}/view`): inline PDF streaming (`blob` URL) and DOCX section extraction (`_extract_docx_sections`).

### D. Stage 3B — Video & Document Progress Tracking
- **Video:** `VideoPlaybackProgress` + `VideoPlaybackSession` with server-clock delta validation, forward-seek rejection (`SEEK_TOLERANCE_SECONDS = 2.0`), duplicate/out-of-order `sequence` guard, and multi-session resume.
- **Documents:** `DocumentReadingProgress` + `DocumentReadingSession` with `DOC_INACTIVITY_THRESHOLD_SECONDS = 300` (5-minute idle pause), hidden-tab pause (`isTabVisible=False`), and cross-session persistence.

### E. Stage 3C.1 — Video Completion
- `CourseLesson.video_version` incremented on upload replacement, deletion, or source URL change.
- `VideoPlaybackProgress.watched_segments` tracks merged `[start, end]` intervals; `VideoLessonCompletion` (`uq_video_completion_user_lesson_version`) records completion only when `duration_seconds > 0`, `max_watched_seconds`, `covered_seconds`, and `accumulated_watched_seconds` all satisfy 100% (within `min(1.5, target * 0.05)` tolerance).
- Old completions remain historical when a video is replaced; `CourseLearningEnvironment.tsx` displays `watchedPercentage` and `Completed` badge.

### F. Stage 3C.2 — Document Completion
- Reading duration precedence: `LearningMaterial.required_reading_seconds` (`document_override`) > `Course.default_doc_reading_seconds` (`course_default`) > `unconfigured` (blocks completion). Range validated `1..14400` seconds.
- `resolve_material_total_pages` uses `pypdf.PdfReader` for PDFs and `_extract_docx_sections` for DOCX. Enforces bounds (`1..totalPages`), sequential section navigation for DOCX, and non-skip guard for PDFs with `0` active seconds.
- `POST /api/v1/admin/courses/materials/{material_id}/replace` and `fileUrl` changes increment `content_version`; metadata-only edits preserve `content_version`.
- `POST /api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/complete` creates `DocumentLessonCompletion` idempotently.

### G. Stage 3C.3 — Document Knowledge Assessments
- Admin authors exactly 3 conceptual MCQs (`>= 3` options each, 1 `correctOptionId`, optional `explanation`), previews, publishes/unpublishes, and reviews learner attempts via `CourseManagerCMS.tsx` ("3Q Assessment" modal).
- Assessments are scoped to `(material_id, content_version)`; document replacement does not reuse old-version assessments and preserves historical attempts.
- Learner endpoints (`GET .../assessment`, `POST .../assessment/submit`) require `DocumentLessonCompletion`, hide `correctOptionId` and `explanation` before submission, and grade on backend (`>= 2/3` passes).

### H. Stage 3C.4 — Mandatory Rereading, Retakes & Admin Audit History
- `DocumentKnowledgeAssessment.review_position_policy`: `"beginning"` (default) or `"previous_position"`.
- Failed attempts (`0/3` or `1/3`) create a `DocumentRereadingCycle` (`uq_reread_cycle_failed_attempt`) and lock retake submissions (`403`) until the cycle reaches the final page/section again AND accumulates the full effective reading duration again.
- `DocumentReadingSession.rereading_cycle_id` links sessions to cycles without overwriting original `DocumentReadingProgress`; retakes link `unlocked_by_cycle_id` and mark the cycle `"consumed"`.
- `GET /api/v1/admin/courses/materials/{material_id}/assessment/learners/{user_id}/history` + `CourseManagerCMS.tsx` "Chronological History" view displays completions, attempts, rereading cycles, per-session active vs elapsed wall-clock time, and `"invalidated"` status on document replacement.

### I. Stage 3D — Module/Course Completion & Learning Analytics
- `LessonActivityCompletion` + `POST /api/v1/courses/{course_id}/lessons/{lesson_id}/complete` for `text` and `external_resource` lessons (content-hash scoped).
- `evaluate_and_sync_course_progress` (`backend/app/services/progress_service.py`) computes per-lesson, per-module, and overall course progress (`completedActivities / totalActivities`), keeps empty modules incomplete, and automatically transitions `CourseEnrolment.status` to `"completed"` with `completed_at` (ignoring cancelled/suspended enrolments and preserving historical completions).
- `CourseResponse` exposes `completedCount` and `averageCompletionSeconds` (elapsed `enrolled_at -> completed_at` across completed enrolments, `None` when 0).
- `GET /api/v1/courses/{course_id}/progress` & `GET /api/v1/courses/enrolments/me` power `CourseLearningEnvironment.tsx`, `CourseOverviewPage.tsx`, and `OverallDashboardView.tsx`.
- `GET /api/v1/admin/courses/{course_id}/analytics` powers the **Course Completion & Learning Analytics** panel in `CourseManagerCMS.tsx`.

---

## 4. Current Verification Baseline

- **Alembic:** `0017_stage3d_lesson_completions (head)`
- **Full Backend Test Suite:** `Set-Location "backend"; .\.venv\Scripts\python.exe -m pytest -v` → **54 passed, 0 failed** (note: run with `BypassSandbox: true` on Windows because `starlette.testclient.TestClient` uses `asyncio` socketpair).
- **Student/User Frontend Build:** `npm run build` → **Passed** (`tsc -b && vite build`, exit code `0`).
- **Admin Frontend Build:** `npm run build:admin` → **Passed** (`vite build --config vite.admin.config.ts`, exit code `0`).

---

## 5. What Is Pending (Next Work for `codex-gpt6.2 astra`)

### Immediate Verification Item
1. **Live Browser Verification of Stage 3 (3C.4 & 3D):**
   - Automated API tests and production builds all pass, but live browser click-through was blocked because Chrome remote debugging (`chrome://inspect/#remote-debugging`) was not enabled on the host (`DevToolsActivePort` ENOENT).
   - Verify end-to-end in a real browser: video completion → document reading & 3Q assessment → failure & mandatory rereading → retake pass → text/external lesson completion → module/course 100% completion → `OverallDashboardView` & Admin `CourseManagerCMS` analytics/history.

### Backend Phase 2 Remaining Stages
2. **Stage 4 — Course Assignments & Quizzes (Community Courses):**
   - Backend persistence, submission, grading, and frontend integration for module-level assignments and quizzes inside Community Courses (`CourseLearningEnvironment.tsx` currently has demo/local handlers for module assignments/quizzes).
3. **Stage 5 — Discussion Forum:**
   - Replace local/demo state in `CourseLearningContext.tsx` with PostgreSQL models, migrations, APIs (create thread, reply, upvote), and RBAC/enrolment checks.
4. **Stage 6 — Final Assessment & Certification Workflows:**
   - Backend persistence for course-level Final Assessments, eligibility gating (requiring Stage 3D course completion), grading, and Certificate issuance/verification/download (`OverallDashboardView.tsx` & `CourseLearningEnvironment.tsx`).
5. **Stage 7 — Session Bookings:**
   - Backend persistence and APIs for learner-trainer 1-on-1 session bookings inside Community Courses.

### Known Non-Stage-3 / Infrastructure Backlog
6. **Community Course Learner Submissions in Admin `AssessmentManagerCMS.tsx`:** Frontend demo-mode toggle was restored earlier; PostgreSQL persistence endpoint for Community Course learner submissions remains unimplemented until Stage 4.
7. **Bunny Stream & Production Deployment:** Bunny Stream provider (`backend/app/services/video_provider_service.py`) and production storage/VPS are intentionally disabled/unconfigured until credentials and hosting are purchased.
8. **Pre-existing `alembic check` index diffs:** `alembic check` reports pre-existing index naming diffs on earlier assessment/feedback tables (`assessment_assignments`, `assessment_quizzes`, `assignment_submissions`, `course_feedback_*`, `exam_result_teacher_remarks`, `question_banks`); all Stage 3 tables (`0011`–`0017`) have zero schema drift.
