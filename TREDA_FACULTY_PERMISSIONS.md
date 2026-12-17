# Faculty permissions

## Assign access

1. Sign in as a super administrator at the admin portal (development port 5174). Open User Directory and select Staff.
2. Use Invite Admin / Faculty and choose Faculty (assigned classes only). New faculty start with no classes. For an existing regular administrator, open Faculty permissions and confirm conversion only if general admin access should end. This signs them out. The interface has no reverse conversion. Super administrators cannot be converted.
3. Open Faculty permissions for the faculty account. Select the programme, semester, subject and cohort. Choose the permitted actions and save. Repeat for other classes.
4. Faculty sign in at the same admin portal and see their assigned classes. Refresh the workspace after changes. To withdraw access, remove the assignment or its permissions and save. The server checks permissions on each request.

## Available actions

| Permission | What faculty can do within the selected class |
| --- | --- |
| Schedule | Create class sessions |
| Attendance | View the roster and record present, absent or excused |
| Grade | Review assignment files, enter marks and give feedback |
| Discussions | Read and reply to discussions |
| Moderate | Hide or restore posts |
| Exam marks | Enter draft marks for approved registrations after the written exam ends |

Administrators retain control of result release, corrections, accounts, programme settings and site content. A faculty name on a subject does not grant access. Existing administrators keep their permissions unless explicitly converted.

## Deployment and verification

Apply Alembic migration 0031_faculty_permissions before deploying the updated server. It adds faculty assignments and records the semester and cohort on new academic submissions and resubmissions. Older work missing class information remains available to administrators for review. Downgrade is blocked while restricted faculty accounts exist.

The access rules are in backend/app/api/deps.py and backend/app/api/v1/faculty.py. The admin controls are in admin/src/components/users/FacultyPermissions.tsx and the staff view is in admin/src/pages/FacultyWorkspace.tsx.

Run pytest tests/test_faculty.py from backend using an isolated test database. The tests cover invitation and activation with simulated email, access across cohorts, restricted actions, revocation and administrator conversion. For a browser check, assign one class, verify only selected actions appear after sign-in, revoke the class and refresh. Confirm the class disappears and other classes remain available.
