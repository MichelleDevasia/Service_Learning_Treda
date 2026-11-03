# TREDA Platform – Two Independent Frontend Web Applications

The project consists of **two completely independent frontend web applications** operating simultaneously on independent ports:

1. **Application 1: TREDA Educational Portal (Students & Community Users)**  
   - **Local URL:** `http://localhost:5173/`  
   - **Audience:** Enrolled university students (MSW / MSc) and Community Public Learners.  
   - **Security:** Public login strictly restricted to **Student** and **User** modes. Admin login is completely excluded from this public application.

2. **Application 2: TREDA Admin Platform (LMS & Operational CMS)**  
   - **Local URL:** `http://localhost:5174/`  
   - **Audience:** Authorized Super Administrator, Academic Directorate, and Faculty Officers.  
   - **Features:** Central CMS & LMS command centre, Login Page CMS customizer with live preview, Academic Subject & Folder manager, Bunny Stream video integration, Quiz & Assignment grading hub, Doubt-clearing consultation booking manager, and Student/User directory.

---

## Startup & Development Instructions

### Running Both Applications Simultaneously

Open two separate terminal windows inside the `PROJECT` directory:

#### Terminal 1 – Start Student & User Educational Portal (Port 5173)
```powershell
npm run dev:portal
```
> Serves the public Educational Portal at **http://localhost:5173/**

#### Terminal 2 – Start Admin Platform (Port 5174)
```powershell
npm run dev:admin
```
> Serves the independent Admin Platform at **http://localhost:5174/**

---

## Evaluation Credentials (Frontend Demonstration)

Both applications run on a client-side mock/sample data layer with session storage isolation.

### Application 1: Educational Portal (`http://localhost:5173/`)

| Role | Username / ID | Password | Access / Destination |
|---|---|---|---|
| **Student** | `user123` *(or `TREDA-STU-2026-08`)* | `usertest123` | Class Portal (4 Semesters), Exam Portal, Certifications, Achievements, Journals, Attendance |
| **Normal User** | `user123` *(or `learner@treda.org`)* | `usertest123` | Courses Portal (Coursera-style), 5-Module LMS, Quiz Runner, 1-on-1 Trainer Booking, Certificates |

*Note: In Application 1, users must solve the randomized alphanumeric Canvas CAPTCHA challenge before signing in.*

### Application 2: Admin Platform (`http://localhost:5174/`)

| Role | Username / Email | Password | Access / Destination |
|---|---|---|---|
| **Super Admin** | `admin` *(or `user123`)* | `Admin@Treda2026` *(or `usertest123`)* | Full Access to CMS, LMS, Grading, Bookings, User Directory, and Audit Logs |

*Note: In Application 2, the admin must solve the administrative security CAPTCHA challenge before signing in.*

---

## Architectural Separation Overview

```text
PROJECT/
├── vite.config.ts                    # Config for Application 1 (Port 5173)
├── vite.admin.config.ts              # Config for Application 2 (Port 5174, Root: admin/)
│
├── src/                              # APPLICATION 1: EDUCATIONAL PORTAL (PORT 5173)
│   ├── components/auth/              # Student & User Login (No Admin Tab)
│   │   ├── Captcha.tsx               # Randomized Alphanumeric Canvas CAPTCHA
│   │   ├── RoleSelector.tsx          # 2-Mode Switcher (Student & User)
│   │   ├── StudentLoginForm.tsx
│   │   └── UserLoginForm.tsx
│   ├── components/student/           # 6 Student Dashboard Modules
│   ├── components/user/              # Courses Portal & Overall Dashboard
│   ├── context/                      # Student & Course State Contexts
│   ├── data/                         # Static Curricula & Courses Mock Data
│   └── pages/LoginPage.tsx           # Public Login Page
│
└── admin/                            # APPLICATION 2: TREDA ADMIN PLATFORM (PORT 5174)
    ├── index.html                    # Independent Admin HTML shell
    └── src/
        ├── AdminApp.tsx              # Admin App Shell & Route Controller
        ├── components/
        │   ├── auth/AdminCaptcha.tsx # Administrative Security CAPTCHA
        │   └── layout/               # AdminHeader.tsx & AdminSidebar.tsx
        ├── data/initialAdminData.ts  # Master Mock Data for CMS, LMS, Submissions
        ├── pages/
        │   ├── AdminLoginPage.tsx    # Restricted Admin Login
        │   ├── AdminDashboardOverview.tsx # Real-time KPIs & Quick Actions
        │   ├── cms/LoginPageCMS.tsx  # Portal Visual CMS Editor & Live Preview
        │   ├── lms/AcademicProgramsCMS.tsx # 4-Semester Curricula & 5 Subject Folders
        │   ├── lms/CourseManagerCMS.tsx # Community Courses & Bunny Stream Videos
        │   ├── lms/AssessmentManagerCMS.tsx # Quiz Creator & Assignment Grading Hub
        │   ├── operations/SessionBookingsCMS.tsx # 1-on-1 Consultation Appointments
        │   └── users/                # Student & User Directory and Audit Trails
        └── services/
            ├── adminAuthService.ts   # Admin Session & Rate-Limit Lockout Engine
            └── adminDataService.ts   # Unified Reactive CRUD Store (localStorage synced)
```

---

## Application 2: Admin Features & Modules

1. **Operational Dashboard Overview:**
   - Real-time KPIs: Enrolled Students, Registered Community Learners, Academic Programs & Subjects, Courses & Bunny Stream Videos, Pending Submissions, and Pending Doubt-Clearing Bookings.
   - Rapid shortcuts to immediately add subjects, create courses, or evaluate student work.
   - Recent administrative activity feed.

2. **Login Page Content Management System (CMS):**
   - Live customizer for the public portal: site titles, accreditation badge text, hero taglines, mission descriptions, quotation attribution, contact emails/phones, and branding images.
   - Live side-by-side interactive preview rendering how changes appear on `http://localhost:5173/login`.
   - Draft vs. Immediate Publication workflow with one-click restore to official TREDA defaults.
   - Built-in authentication safety guard ensuring core security logic cannot be disabled via CMS edits.

3. **Academic LMS (Student Curricula & Folder Management):**
   - Programme and 4-Semester switcher (MSW 2025–2027).
   - Subject CRUD: Add/delete subjects, assign faculty, credit hours, and mind map topic trees.
   - Five dedicated subject folders per subject:
     1. Videos (Bunny Stream HLS streams)
     2. Assignments (Submission deadlines & briefs)
     3. Resources (PDF study guides & handouts)
     4. Syllabus (Official curricular outlines)
     5. Submissions (Student work review)

4. **Courses LMS (Community Learners):**
   - Course catalogue with publish/draft status toggling and pricing/free controls.
   - 5-Module structured learning environments.
   - Bunny Stream video lesson integration (Video ID, duration, resolution, transcoding status).

5. **Assessments & Grading Engine:**
   - Pending submissions queue for both academic students and community learners.
   - Evaluation modal: input numerical marks and qualitative instructor remarks.
   - Quiz bank manager: create quizzes, passing percentage requirements, and time limits.

6. **Operations & 1-on-1 Consultation Bookings:**
   - Manage doubt-clearing and practicum review requests submitted by community learners.
   - Approve bookings, assign clinical faculty, and set Google Meet / Zoom conference links.

7. **Identity & User Directory:**
   - Unified directory for academic students and community users with search and filter.
   - Status controls (Active vs. Suspended accounts).
   - Password reset simulation.

8. **Audit & System Logs:**
   - Immutable audit trail recording administrative actions, timestamps, and categories.

---

## Production Build Verification

Both applications compile cleanly with strict TypeScript and Vite pipelines:

```powershell
# Build Application 1 (Educational Portal)
npm run build:portal

# Build Application 2 (Admin Platform)
npm run build:admin
```
