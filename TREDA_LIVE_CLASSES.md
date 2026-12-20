# TREDA Live Classes

## Running locally

Use the normal API process and both Vite portals. From backend, apply Alembic revision 0034_live_classes before starting the new API. The FastAPI lifespan runs the database mail worker. An API restart is necessary for an existing process without auto-reload.

In backend settings, LIVE_API_URL is the public API origin without /api/v1, and PORTAL_URL is the learner portal origin. Defaults use localhost on ports 8000 and 5173. Set the browser API origin in VITE_API_BASE_URL. For deployment use HTTPS and configure the session cookie for the actual portal and API domains. Allow streaming on GET /api/v1/live-classes/events.

**Scheduling sends mail.** For local exercises use EMAIL_PROVIDER=console_file with a development API and isolated test accounts. A development file is logged as local. Never use real student enrolments to test external delivery. Production mail uses the configured SMTP or Resend provider.

## Staff

Open Live Classes in the admin sidebar. For academic teaching choose the programme, semester, cohort and subject. Faculty require both schedule and attendance grants for that exact class. Active administrators can teach. Community scheduling uses published courses and published module suggestions or a typed topic. If instructor accounts are linked, only those faculty and administrators are selectable. With no linked account the administrator explicitly selects an active faculty member or administrator. An instructor display name alone grants no permission.

Enter a standard Google Meet URL and same-day IST times. Edit a scheduled class to change its time, teacher, details or link. To change the audience cancel it and schedule a new class. Starting soon begins 15 minutes before start. Only a staff action opens or closes live access. Open Google Meet alone does not start the class. End Live Class closes joining in TREDA and finalises absence records. It cannot close an existing Google Meet.

## Learners and attendance

Both dashboards show a live banner, filtered class list and join form. Academic calendar details use the same live status. Events signal a refresh to connected learners in the same API process. Five-second polling covers missed signals, multiple workers and newly eligible learners. Actual refresh timing depends on browser background throttling.

Portal joins use a session-bound CSRF form. The invitation link checks the recipient, session, version and user-activated navigation. Unauthenticated visitors must sign in. Clients without user-activation headers fall back to the portal. An eligible learner must click Join while live. The transaction locks the class, records the first join, commits, and returns a 303 redirect. The destination is necessarily visible to the browser after redirect. This does not prevent copying a Meet link after joining.

Attendance counts a TREDA click only. It cannot establish entry into Meet or participation time. Academic marks also appear in existing attendance records. The completed report retains those who joined plus eligible absentees at close. Community accounts without academic IDs use their TREDA user UUID. Reports contain personal information. Store exports privately.

## Operations

The live_delivery table records recipient, class, schedule version, event, due time, attempt count, provider, last update and state. The queue suppresses obsolete messages, retries failures up to five total attempts and uses PostgreSQL row locks and a unique event key. Monitor failed and overdue pending rows. A provider accepting a message before a crash or timeout can still cause a repeated delivery. Provider acceptance does not establish inbox receipt. The API must be running during the reminder window.

Run the isolated suite from backend with python -m pytest tests/test_live.py -q. For an external delivery check use controlled test addresses, test both role paths, and verify receipt, rendering, invitation links before and after Start, rescheduling, cancellation and the 15-minute reminder.
