# TREDA academic examinations · 17 December 2026

## Written exams

1. In Academic LMS choose the programme, semester and cohort. Add an exam in the calendar with its dates and venue.
2. In Grading & Quizzes → Final Examination → Written exams & hall tickets, choose that entry and its subject. Set maximum marks and pass percentage. Optionally enter minimum percentages for grades, for example `75=A, 60=B`. Scores below the pass threshold fail. Passing scores with no matching label receive Pass. Rules lock on the first registration.
3. Students in the current semester and cohort register through Exam Portal. Admins refresh the roster and approve or reject before the start. Approved students can download a PDF hall ticket until the exam ends.
4. After the exam ends, enter marks for approved students. Review the draft in the results list, then release it. A correction requires a reason and returns the result to draft until released again. The audit log records the changes. Teacher remarks retain separate publication controls.
5. To offer a supplementary sitting, schedule another exam in the same semester and cohort. Select the original exam for that subject. The student must have a released failing result and no passed supplementary sitting. The current semester restriction still applies.
6. Students download a transcript under Examination Results. Each released sitting is listed. Totals use earned marks divided by possible marks. The most recent released supplementary sitting replaces the original in totals. These are provisional calculation choices pending institutional confirmation. They do not calculate GPA, enforce progression or award a qualification.

Earlier individual results remain visible. The individual entry form now saves drafts. Older API clients that omit the release field retain immediate publication. Individual records without a scheduled exam cannot be reliably assigned to a semester and are listed separately from totals.

## Academic quizzes

In Grading & Quizzes set an attempt limit or leave it blank for unlimited attempts. Starting a timed attempt uses one attempt. Resuming retrieves the same questions and deadline. Unsaved answer selections are not stored by the server. The deadline is the earlier of the timer and the closing time. A bank used for a non-archived limited quiz is unavailable for practice. Use a separate bank for practice.

## Implementation and checks

- Database revision `0030_academic_exams` extends calendar entries and final results and adds exam registrations. Applied to local PostgreSQL.
- Server routes in `backend/app/api/v1/academic_exams.py` use the existing calendar, enrolments, final results and audit logs. Quiz enforcement is in `backend/app/services/assessment_service.py`.
- Admin screens use `WrittenExams.tsx`, `FinalExamResultsPanel.tsx` and `AssessmentManagerCMS.tsx`. Learners use `ExamPortalView.tsx` and `StudentAssessmentsPanel.tsx`.
- Both builds passed. The isolated backend suite passed 80 tests. After normalizing resume timestamps, seven focused tests passed and both new workflows passed in temporary PostgreSQL schemas that were rolled back. Browser interaction and live mail delivery remain unverified.
