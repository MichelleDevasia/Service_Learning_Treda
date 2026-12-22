from fastapi import FastAPI
from app.api.v1 import portal_settings
from app.api.v1 import live, enrolled_students
from app.services.live_mail import lifespan
from app.api.v1 import certificate_templates, personal, reports
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.admin_academic import router as admin_academic_router
from app.api.v1.admin_assessments import router as admin_assessments_router
from app.api.v1.admin_courses import router as admin_courses_router
from app.api.v1.admin_feedback import router as admin_feedback_router
from app.api.v1.profiles import router as profiles_router
from app.api.v1.admin_users import router as admin_users_router
from app.api.v1.auth import router as auth_router
from app.api.v1 import faculty, academic_calendar, academic_exams, academic_sessions, admin_operations, bookings, discussions, final_exams, login_page, publications
from app.api.v1.course_assessments import router as course_assessments_router
from app.api.v1.courses import router as courses_router
from app.api.v1.oauth import router as oauth_router
from app.api.v1.student_academic import router as student_academic_router
from app.api.v1.student_assessments import router as student_assessments_router
from app.api.v1.student_feedback import router as student_feedback_router
from app.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        lifespan=lifespan,
        version="1.0.0",
        docs_url="/docs" if not settings.is_production else None,
        redoc_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )

    @app.get("/health", tags=["Health"])
    def health_check():
        return {"status": "ok", "environment": settings.ENVIRONMENT}

    app.include_router(portal_settings.router, prefix=settings.API_V1_PREFIX)
    app.include_router(enrolled_students.router, prefix=settings.API_V1_PREFIX)
    app.include_router(live.router, prefix=settings.API_V1_PREFIX)
    app.include_router(certificate_templates.router, prefix=settings.API_V1_PREFIX)
    app.include_router(personal.router, prefix=settings.API_V1_PREFIX)
    app.include_router(reports.router, prefix=settings.API_V1_PREFIX)
    app.include_router(profiles_router, prefix=settings.API_V1_PREFIX)
    app.include_router(faculty.router, prefix=settings.API_V1_PREFIX)
    app.include_router(auth_router, prefix=settings.API_V1_PREFIX)
    app.include_router(oauth_router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_users_router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_academic_router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_assessments_router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_courses_router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_feedback_router, prefix=settings.API_V1_PREFIX)
    app.include_router(student_academic_router, prefix=settings.API_V1_PREFIX)
    app.include_router(student_assessments_router, prefix=settings.API_V1_PREFIX)
    app.include_router(student_feedback_router, prefix=settings.API_V1_PREFIX)
    app.include_router(course_assessments_router, prefix=settings.API_V1_PREFIX)
    app.include_router(discussions.router, prefix=settings.API_V1_PREFIX)
    app.include_router(final_exams.router, prefix=settings.API_V1_PREFIX)
    app.include_router(bookings.router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin_operations.router, prefix=settings.API_V1_PREFIX)
    app.include_router(login_page.router, prefix=settings.API_V1_PREFIX)
    app.include_router(academic_sessions.router, prefix=settings.API_V1_PREFIX)
    app.include_router(academic_exams.router, prefix=settings.API_V1_PREFIX)
    app.include_router(academic_calendar.router, prefix=settings.API_V1_PREFIX)
    app.include_router(publications.router, prefix=settings.API_V1_PREFIX)
    app.include_router(courses_router, prefix=settings.API_V1_PREFIX)

    return app


app = create_app()
