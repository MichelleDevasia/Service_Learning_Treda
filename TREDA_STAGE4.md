# Stage 4 · Community course assignments and quizzes

## Running the feature

Use the existing portal and admin builds. From the backend directory run `.venv\Scripts\python.exe -m alembic upgrade head` before starting the updated API on another installation. Local development is at revision `0018_module_assessments`. No seed data is required.

1. In **Admin → Courses LMS**, create a course with a published module. Configure mandatory activities before opening enrolment. Historical completions are retained if the curriculum changes later.
2. In **Grading & Quizzes → Question Banks**, create a general bank and enter approved multiple-choice questions. Publish or approve imported banks. Academic subject banks cannot be used for course quizzes.
3. Choose **New Assignment → Standalone Course**. Select the course and module, choose submission formats, instructions, marks and dates. Check **Required for course completion** to count a submission toward progress. Publish the assignment.
4. Choose **New Quiz → Standalone course**. Select the course, module and question bank. Configure count, marks, pass threshold, minutes, attempt limit and dates. The optional three-question mode presents exactly three distinct questions, each with three or more distinct choices and one answer key. Other modes permit different counts and two-choice questions. Publish the quiz.
5. As an enrolled student or community user, enter the course and select the module. Use **Assignment** to submit text or a supported file. Use **Module Quiz** to start, resume or submit. Leaving an attempt keeps the original questions and deadline. Unsubmitted radio selections are held only while that form remains open.
6. In **Grading & Quizzes → Submissions → Community Course Learner Submissions**, inspect text or download the file, set the review status, enter marks and remarks, and save. The learner sees published marks and feedback when evaluated. **Quiz Attempts** shows scores and status. Course analytics and the learner dashboard use the same progress calculation.

## Decisions and limits

- Activity ownership is by course and module. Both eligible learner roles use the same endpoints, independent of academic subject enrolment. A course module must be published and the enrolment active or completed.
- Optional activities do not affect the denominator. Required published, scheduled and closed assessments count once each in addition to the existing published lessons. Draft and archived activities are excluded. Submission earns assignment credit, while a quiz requires at least one passing attempt. Grading does not revoke assignment credit. A later failed quiz attempt cannot erase a pass.
- A closed or exhausted mandatory activity can leave a learner incomplete. An administrator can reopen the activity or increase the attempt limit. There is no automatic override. Access periods and final certificates are separate roadmap items.
- A blank attempt limit permits unlimited attempts. Each start consumes an attempt. Refreshing or resuming an active attempt reuses the same attempt and original deadline. The server applies the earlier of the quiz timer and closing date. It grades from the frozen answer mapping and calculates percentage from correct responses. Displayed marks are scaled to the configured integer maximum.
- Course work can be replaced before review while the assignment remains open. The current file replaces the prior file. The previous submission timestamp and evaluation history are retained. An under-review or evaluated submission is locked. Marks are bounded by the assignment maximum.
- Existing unlinked course records are not guessed into a module. Assign a target explicitly before delivery. Deleting assessments with learner records and deleting linked modules are blocked. Archive the activity or unpublish the module to preserve records.

## API and persistence

The existing assessment tables, admin authoring, download and review routes remain in use. Migration 0018 adds nullable module foreign keys and required flags to assignments and quizzes, plus the quiz attempt limit, three-question flag and submission review history. No historical rows are backfilled with guessed targets.

New operations under `/api/v1/courses/{course_id}` use the existing cookie session and role dependencies. POST operations require the existing CSRF token.

| Method | Suffix | Result |
|---|---|---|
| GET | `/modules/{module_id}/assessments` | Published activities, availability and the current learner's records |
| GET | `/assignments/{assignment_id}/attachment` | Protected assignment brief |
| POST | `/assignments/{assignment_id}/submit` | Multipart submission or replacement |
| POST | `/quizzes/{quiz_id}/generate` | New or resumed attempt with shuffled questions and options |
| POST | `/attempts/{attempt_id}/submit` | Server grading, pass result and progress synchronization |

## Source map

- **Database** — `backend/alembic/versions/0018_module_assessments.py`, `backend/app/models/assessment.py`, `backend/app/schemas/assessment.py`
- **API** — `backend/app/main.py`, `backend/app/api/v1/course_assessments.py`, `backend/app/api/v1/student_assessments.py`
- **Services** — `backend/app/services/assessment_service.py`, `module_assessment_service.py`, `course_service.py`, `progress_service.py`
- **Admin** — `admin/src/pages/lms/AssessmentManagerCMS.tsx`, `admin/src/components/lms/ModuleTarget.tsx`
- **Learner** — `src/components/user/CoursesPortal/CourseLearningEnvironment.tsx`, `ModuleAssessments.tsx`, `useModuleActivities.ts`, `src/types/assessment.ts`
- **Tests** — `backend/tests/test_stage4_module_assessments.py`. Run from backend with `.venv\Scripts\python.exe -m pytest tests/test_stage4_module_assessments.py -q`. The standard suite uses isolated SQLite.
