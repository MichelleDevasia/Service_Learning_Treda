# Course certificate templates

## Administrator workflow

Open Certificate Template Library in the admin sidebar. Enter a name and upload a single-page PDF, PNG or JPEG. Select a design to view a sample, move the field guides and change each field's position, size, typeface, colour, weight, alignment and visibility. Add text, logo, signature or a verification QR code as needed. Hide guides or choose Sample PDF to check the final composition. Saving a shared layout or replacing artwork creates a new version. Rename and archive affect the library entry. Archive prevents new assignments while preserving existing ones.

Open Courses LMS → select a course → Final assessments and certificates → Certificate Settings. Pick an existing version from the library or upload new artwork. Assign the library version directly or change its fields and save a layout for this course only. Reset to library layout selects the pinned version's defaults. Select the current library card to upgrade an older assignment. Restore TREDA default removes the custom assignment for future awards.

## Issuance and ownership

The existing final submission route calls issue_if_eligible after a passing attempt. It still checks all published finals, lessons, required quizzes and submissions. The existing unique course and learner pair prevents duplicate awards. Opening the finals or certificate view also requests issuance for an eligible learner missing an award. This covers eligibility changes that occur after an attempt. No background historical backfill runs.

| Printed value | Database source |
| --- | --- |
| Student | Authenticated User.full_name copied to CourseCertificate.learner_name |
| Course | Course.title copied to CourseCertificate.course_title |
| Completion date | Completed CourseEnrolment.completed_at converted to India time |
| Certificate ID | CourseCertificate.id |
| Institution | Published LoginPageCMS.organizationName, then siteTitle |
| Instructor | CourseInstructor.display_name, primary first then earliest |
| QR destination | Configured PORTAL_URL plus the existing certificate verification path and UUID |

Missing optional values render blank. Example data lives in the admin preview route. The learner gallery and course screen request the account's protected PDF for preview and download. Public verification returns the certificate ID, course title and issue timestamp. Clients that used learnerName on public verification must update.

## Data and API

Migration 0033_certificate_templates creates certificate_templates, certificate_artwork, certificate_versions, course_certificate_settings and issued_certificate_designs. The last table links an existing award to its version, frozen fields, resolved values and PDF storage reference. A course pins one version and optionally overrides its layout. Stale course edits return HTTP 409. Existing awards without an issued design and future default awards use TREDA's original PDF renderer.

All new routes are under /api/v1/admin. Administrator access is required. Writes and preview POST requests require the existing session CSRF token.

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | /certificate-templates | Browse or upload |
| PATCH | /certificate-templates/{id} | Rename, archive, reactivate |
| POST | /certificate-templates/images | Upload logo or signature |
| POST | /certificate-templates/versions/{id}/layout | Create shared version |
| POST | /certificate-templates/versions/{id}/replace | Replace background as new version |
| POST | /certificate-templates/versions/{id}/preview | Sample PNG or PDF with ?pdf=true |
| GET, PUT | /courses/{id}/certificate-settings | Read or save assignment and override |

The private storage provider uses certificates/originals, certificates/artwork and certificates/issued. File limit is 10 MB. Still images are limited to 20 megapixels. Single-page PDF backgrounds are rendered at 3000 pixels on the long edge. Image templates use an 842-point long edge and preserve aspect ratio. Fields use top-left fractional coordinates. Both preview and issuance use the same ReportLab layout and shrink text to fit the box. Fonts are Helvetica, Times and Courier. Check names requiring scripts outside these fonts before launch. Preserve original artwork, normalized backgrounds, logos, signatures and issued PDFs in backups. An interrupted storage write can leave an unused file. A storage I/O failure during issuance retains the design for a download retry.

## Verification and deployment

The full test run passed 86 tests, including the original default certificate tests and the new two-course lifecycle. The latter also passed in a temporary PostgreSQL schema with rollback. It covered uploaded PDF, PNG logo, JPEG replacement, malformed and multipage rejection, library listing, saved positions, invalid layouts, version conflicts, course isolation, actual learner and course details, completion date, QR rendering, unique IDs, public privacy, restricted access, archive and byte-identical historical download. Both builds and TypeScript passed. Lint reported 34 warnings and zero errors. Visual Chrome checks and physical QR scanning remain pending.

Local PostgreSQL is at 0033_certificate_templates. For another environment install backend/requirements.txt including pypdfium2, run alembic upgrade head from backend, configure the public PORTAL_URL before issuing QR codes, mount writable persistent private storage, restart the API and deploy both frontend builds. Check the published institution name and course instructor. Verify a real design with long names, a phone QR scan and both learner galleries.

## File inventory

Created
- backend/alembic/versions/0033_certificate_templates.py
- backend/app/models/certificate.py
- backend/app/services/certificate_design.py
- backend/app/api/v1/certificate_templates.py
- backend/tests/test_certificate_templates.py
- admin/src/pages/lms/CertificateLibrary.tsx
- src/components/common/CertificatePreview.tsx
- TREDA_CERTIFICATE_TEMPLATES.md

Modified
- backend/requirements.txt
- backend/app/main.py
- backend/app/models/__init__.py
- backend/app/services/final_exam_service.py
- backend/app/api/v1/final_exams.py
- backend/tests/test_stage6_finals.py
- admin/src/AdminApp.tsx
- admin/src/components/layout/AdminLayout.tsx
- admin/src/components/layout/AdminSidebar.tsx
- admin/src/services/adminAuthService.ts
- admin/src/pages/lms/CourseManagerCMS.tsx
- src/components/student/AchievementDashboard/AchievementView.tsx
- src/components/user/OverallDashboard/LiveCertificateGallery.tsx
- src/components/user/CoursesPortal/CourseFinals.tsx
- src/pages/VerifyCertificatePage.tsx
