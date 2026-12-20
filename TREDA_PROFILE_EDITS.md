# Learner profile edits · 17 December 2026

Apply Alembic revision `0029_profile_edits` before starting the updated backend. It adds nullable columns for student addresses and the destination email associated with a verification link. No existing profile data is rewritten. Previous browser-only edits are ignored when connected to the backend. Learners should re-enter any details they want to keep.

## Where to find it

- Community learners open Edit Profile on their dashboard. They can change name, phone, date of birth, address and qualification.
- Students open Edit Profile on Personal Dashboard. They can change phone and address. Official records are read-only.
- Both groups can request an email change with their current password. The existing address stays active until the latest verification link is used. Accounts without passwords can set one through Forgot Password. Development email goes to the configured local email folder.
- Administrators open User Directory → Profile on a learner row. They can correct learner details, including student name, ID, department and birth date. Use academic enrolment for programme, batch and semester. Only learners can initiate email changes. The profile history shows the latest 50 entries with actor, time and changed field names.

## Verification

Use separate test accounts. Save an address, refresh, sign out and back in, then compare the address in User Directory. Correct a student ID and verify login with the new ID. Try a duplicate email, then request two different new emails. Only the second link should work, once. Check that a learner cannot edit official details or read another learner's history.

The shared form is in `src/components/common/ProfileEditor.tsx`. The server handles GET and PATCH on `/api/v1/auth/me` and `/api/v1/admin/users/{user_id}/profile`. Confirmation uses the existing email verification route. Run `python -m pytest tests/test_profiles.py` in the backend environment for automated checks.
