# Notifications, personal tasks and reports

Apply backend/alembic/versions/0032_personal.py after 0031_faculty_permissions. It creates personal_tasks and personal_notices. Restart the API and use the backend-connected builds.

## Inbox

Open the bell in the learner header, admin header or faculty workspace. Filter unread items, refresh, mark one as read or mark all visible account notices as read. Read status follows the signed-in account. The existing student announcements view remains available.

- Students receive published announcements, timetable and assessment reminders, exam registration updates, reviewed assignments, released results and personal deadlines.
- Learners receive course deadlines, expiry alerts, booking updates and certificate notices.
- Administrators see pending evaluations, bookings and exam registrations. Faculty see classes and pending grading within their current permissions.
- Timed reminders appear within seven days and refresh as unread inside 24 hours. Personal tasks use local campus dates for upcoming, due today and overdue labels. Course access uses the established fixed or enrolment-based deadline.
- This is a current in-app inbox. Opening it, focusing the window or leaving the dashboard visible for two minutes refreshes the records. Refresh pauses during fullscreen. Resolved or withdrawn items disappear on sync. No background email, SMS or device push delivery.
- POST /api/v1/notifications/sync and /read use the signed-in account and require a CSRF token. See backend/app/services/notices.py and src/components/common/NotificationInbox.tsx.

## Personal tasks

On the student dashboard, open Personal To-do List. The first connected visit imports that student's existing tasks from this browser. Each browser holding local tasks needs one such visit. Only a successful server response permits removal of the unchanged local copy. Retried imports use the same account and task identifiers. A failed import preserves the browser copy. Refresh tasks to see changes made on another device. Simultaneous edits use the last saved version.

GET and POST /api/v1/student/tasks list and create. PUT and DELETE /{id} change owned tasks. POST /import validates the signed-in account. See backend/app/api/v1/personal.py and src/context/usePersonalTasks.ts.

## Reports

Open Operational Dashboard → Academic and course reports. Choose a report and up to 366 days inclusive in India time. Search by learner, activity, recorded cohort or status. CSV export includes all filtered pages. Handle downloads as private student records.

Attendance uses recorded class dates. Assignments use latest submission dates. Quizzes count each submitted attempt. Exams use result creation dates and include released supplementary sittings separately. Enrolments show current status by enrolment date. Course finals use start dates of graded or invalidated attempts. Certificates use issue dates. Monthly mean percentages weight each graded record equally. Missing cohort labels remain blank. Date filtering happens on the server, search and pagination in the browser.

GET /api/v1/admin/reports/{kind} requires start and end. General administrators only. See backend/app/api/v1/reports.py and admin/src/pages/ActivityReports.tsx.

## Checks

Run pytest tests/test_personal.py tests/test_faculty.py in the backend test environment, then npm run build and npm run build:admin at the project root. For browser checks, import a task, sign in again, edit its due date, read its alert, complete it and refresh. Verify the alert clears. Compare filtered CSV rows with the dashboard, including a zero score. Verify a faculty account cannot open consolidated reports.
