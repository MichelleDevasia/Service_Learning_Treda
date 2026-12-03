import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.academic import (
    AcademicProgramme,
    AcademicYear,
    LearningMaterial,
    Semester,
    StudentAcademicEnrolment,
    Subject,
    SubjectChapter,
)
from app.models.audit import LmsAuditLog
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _seed_admin_and_login(client: TestClient, db: Session, username: str = "acad_admin") -> str:
    admin = User(
        full_name="Academic Admin",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("AdminPass123"),
        role="admin",
        status="active",
        is_email_verified=True,
    )
    db.add(admin)
    db.flush()
    db.add(AdminProfile(user_id=admin.id, is_super_admin=True, title="Director"))
    db.commit()

    resp = client.post(
        "/api/v1/auth/login/admin",
        json={
            "username": username,
            "password": "AdminPass123",
            "captchaToken": "treda_admin_verified_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["csrfToken"]


def _seed_student_and_login(
    client: TestClient, db: Session, *, username: str = "stu_one", student_id: str = "MSW-2026-001"
) -> tuple[User, str]:
    stu = User(
        full_name="Student One",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("StudentPass123"),
        role="student",
        status="active",
        is_email_verified=True,
    )
    db.add(stu)
    db.flush()
    db.add(StudentProfile(user_id=stu.id, student_id=student_id, programme="MSW"))
    db.commit()

    resp = client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": student_id,
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return stu, resp.json()["csrfToken"]


def _seed_community_and_login(client: TestClient, db: Session, username: str = "comm_one") -> str:
    user = User(
        full_name="Community Learner",
        email=f"{username}@example.org",
        username=username,
        password_hash=hash_password("LearnerPass123"),
        role="user",
        status="active",
        is_email_verified=True,
    )
    db.add(user)
    db.flush()
    db.add(CommunityUserProfile(user_id=user.id))
    db.commit()

    resp = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": username,
            "password": "LearnerPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["csrfToken"]


def test_admin_academic_crud_csrf_and_semester_bounds(client: TestClient, db_session: Session):
    csrf = _seed_admin_and_login(client, db_session)

    # CSRF required on admin writes
    no_csrf = client.post(
        "/api/v1/admin/academic/programmes",
        json={
            "code": "MSW",
            "name": "Master of Social Work",
            "department": "Department of Social Work",
            "totalSemesters": 4,
        },
    )
    assert no_csrf.status_code == 403

    # Create programme
    prog_resp = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "msw",
            "name": "Master of Social Work",
            "department": "Department of Social Work",
            "durationLabel": "2 Years",
            "totalSemesters": 2,
        },
    )
    assert prog_resp.status_code == 201, prog_resp.text
    prog_id = prog_resp.json()["id"]
    assert prog_resp.json()["code"] == "MSW"

    # Duplicate code rejected
    dup_prog = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "MSW",
            "name": "Duplicate",
            "department": "Dept",
            "totalSemesters": 2,
        },
    )
    assert dup_prog.status_code == 409

    # Create semesters 1 and 2; reject semester 3 (> totalSemesters=2)
    s1 = client.post(
        f"/api/v1/admin/academic/programmes/{prog_id}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 1, "name": "Semester 1"},
    )
    assert s1.status_code == 201
    s2 = client.post(
        f"/api/v1/admin/academic/programmes/{prog_id}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 2, "name": "Semester 2"},
    )
    assert s2.status_code == 201
    s3 = client.post(
        f"/api/v1/admin/academic/programmes/{prog_id}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 3, "name": "Semester 3"},
    )
    assert s3.status_code == 400

    # Cannot shrink totalSemesters below existing semester 2
    shrink = client.patch(
        f"/api/v1/admin/academic/programmes/{prog_id}",
        headers={"X-CSRF-Token": csrf},
        json={"totalSemesters": 1},
    )
    assert shrink.status_code == 400


def test_academic_year_dates_and_single_current_switch(client: TestClient, db_session: Session):
    csrf = _seed_admin_and_login(client, db_session)

    bad_dates = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={
            "label": "2025-2026",
            "startDate": "2026-06-01",
            "endDate": "2025-06-01",
            "isCurrent": False,
        },
    )
    assert bad_dates.status_code == 422

    y1 = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={
            "label": "2025-2027",
            "startDate": "2025-06-01",
            "endDate": "2027-05-31",
            "isCurrent": True,
        },
    )
    assert y1.status_code == 201
    assert y1.json()["isCurrent"] is True

    # Creating a second current year atomically unsets the first
    y2 = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={
            "label": "2026-2028",
            "startDate": "2026-06-01",
            "endDate": "2028-05-31",
            "isCurrent": True,
        },
    )
    assert y2.status_code == 201
    years = client.get("/api/v1/admin/academic/years").json()
    current_years = [y for y in years if y["isCurrent"]]
    assert len(current_years) == 1
    assert current_years[0]["label"] == "2026-2028"


def test_enrolment_lifecycle_progression_and_composite_fk(client: TestClient, db_session: Session):
    db_session.execute(text("PRAGMA foreign_keys=ON"))
    stu, _ = _seed_student_and_login(client, db_session)
    csrf = _seed_admin_and_login(client, db_session)

    # Create two programmes + semesters + academic year
    p1 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={"code": "MSW", "name": "MSW", "department": "Social Work", "totalSemesters": 4},
    ).json()
    p2 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={"code": "BSW", "name": "BSW", "department": "Social Work", "totalSemesters": 6},
    ).json()
    p1_s1 = client.post(
        f"/api/v1/admin/academic/programmes/{p1['id']}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 1, "name": "Semester 1"},
    ).json()
    p1_s2 = client.post(
        f"/api/v1/admin/academic/programmes/{p1['id']}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 2, "name": "Semester 2"},
    ).json()
    p1_s3 = client.post(
        f"/api/v1/admin/academic/programmes/{p1['id']}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 3, "name": "Semester 3"},
    ).json()
    p2_s1 = client.post(
        f"/api/v1/admin/academic/programmes/{p2['id']}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 1, "name": "BSW Sem 1"},
    ).json()
    yr = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={"label": "2026-2028", "isCurrent": True},
    ).json()

    # Reject semester from wrong programme
    bad_enrol = client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": p1["id"],
            "academicYearId": yr["id"],
            "currentSemesterId": p2_s1["id"],
        },
    )
    assert bad_enrol.status_code == 400

    # Valid enrolment
    enrol = client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": p1["id"],
            "academicYearId": yr["id"],
            "currentSemesterId": p1_s1["id"],
        },
    )
    assert enrol.status_code == 201
    enrol_id = enrol.json()["id"]

    # Duplicate active enrolment for same (student, programme) rejected
    dup_enrol = client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": p1["id"],
            "academicYearId": yr["id"],
            "currentSemesterId": p1_s1["id"],
        },
    )
    assert dup_enrol.status_code == 409

    # Sequential progression (1 -> 2) updates in place
    prog_ok = client.patch(
        f"/api/v1/admin/academic/enrolments/{enrol_id}/semester",
        headers={"X-CSRF-Token": csrf},
        json={"targetSemesterId": p1_s2["id"]},
    )
    assert prog_ok.status_code == 200
    assert prog_ok.json()["currentSemesterNumber"] == 2

    # Non-sequential progression (2 -> 1) blocked without override
    prog_jump = client.patch(
        f"/api/v1/admin/academic/enrolments/{enrol_id}/semester",
        headers={"X-CSRF-Token": csrf},
        json={"targetSemesterId": p1_s1["id"]},
    )
    assert prog_jump.status_code == 400

    # Non-sequential with override (2 -> 1) succeeds and logs audit
    prog_override = client.patch(
        f"/api/v1/admin/academic/enrolments/{enrol_id}/semester",
        headers={"X-CSRF-Token": csrf},
        json={"targetSemesterId": p1_s1["id"], "allowNonSequential": True, "reason": "Lateral credit adjustment"},
    )
    assert prog_override.status_code == 200
    audit = db_session.query(LmsAuditLog).filter(LmsAuditLog.action == "SEMESTER_PROGRESSION_OVERRIDDEN").first()
    assert audit is not None

    # Withdraw and re-admit in same programme + year
    withdraw = client.patch(
        f"/api/v1/admin/academic/enrolments/{enrol_id}/status",
        headers={"X-CSRF-Token": csrf},
        json={"status": "withdrawn"},
    )
    assert withdraw.status_code == 200
    readmit = client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": p1["id"],
            "academicYearId": yr["id"],
            "currentSemesterId": p1_s1["id"],
        },
    )
    assert readmit.status_code == 201

    # DB-level composite FK blocks mismatched semester/programme directly in SQLite/PostgreSQL
    bad_row = StudentAcademicEnrolment(
        student_user_id=stu.id,
        programme_id=uuid.UUID(p2["id"]),
        academic_year_id=uuid.UUID(yr["id"]),
        current_semester_id=uuid.UUID(p1_s1["id"]),
        status="active",
        enrolled_at=utc_now(),
    )
    db_session.add(bad_row)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_materials_chapter_ownership_student_rbac_and_phase1_compat(client: TestClient, db_session: Session):
    db_session.execute(text("PRAGMA foreign_keys=ON"))
    csrf = _seed_admin_and_login(client, db_session)

    # Phase 1 provisioning works BEFORE any academic programme/year/semester exists
    prov = client.post(
        "/api/v1/admin/users/students",
        headers={"X-CSRF-Token": csrf},
        json={
            "fullName": "Early Student",
            "email": "early.stu@treda.org",
            "username": "early_stu",
            "studentId": "MSW-EARLY-01",
        },
    )
    assert prov.status_code == 201

    # Create programme, semester, two subjects, chapters, materials
    prog = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={"code": "MSW", "name": "MSW", "department": "Social Work", "totalSemesters": 4},
    ).json()
    sem1 = client.post(
        f"/api/v1/admin/academic/programmes/{prog['id']}/semesters",
        headers={"X-CSRF-Token": csrf},
        json={"semesterNumber": 1, "name": "Semester 1"},
    ).json()
    yr = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={"label": "2026-2028", "isCurrent": True},
    ).json()

    subj_a = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": csrf},
        json={"code": "MSW-101", "name": "Foundations of Social Work"},
    ).json()
    subj_b = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": csrf},
        json={"code": "MSW-999", "name": "Unmapped Elective"},
    ).json()

    client.post(
        f"/api/v1/admin/academic/semesters/{sem1['id']}/subjects",
        headers={"X-CSRF-Token": csrf},
        json={"subjectId": subj_a["id"]},
    )

    ch_a1 = client.post(
        f"/api/v1/admin/academic/subjects/{subj_a['id']}/chapters",
        headers={"X-CSRF-Token": csrf},
        json={"chapterNumber": 1, "title": "Unit 1"},
    ).json()
    ch_b1 = client.post(
        f"/api/v1/admin/academic/subjects/{subj_b['id']}/chapters",
        headers={"X-CSRF-Token": csrf},
        json={"chapterNumber": 1, "title": "Other Unit"},
    ).json()

    # Cross-subject chapter rejected
    cross_mat = client.post(
        f"/api/v1/admin/academic/subjects/{subj_a['id']}/materials",
        headers={"X-CSRF-Token": csrf},
        json={"chapterId": ch_b1["id"], "materialType": "video", "title": "Invalid"},
    )
    assert cross_mat.status_code == 400

    # Published + unpublished materials on Subject A
    m_pub = client.post(
        f"/api/v1/admin/academic/subjects/{subj_a['id']}/materials",
        headers={"X-CSRF-Token": csrf},
        json={"chapterId": ch_a1["id"], "materialType": "video", "title": "Lecture 1", "isPublished": True},
    )
    assert m_pub.status_code == 201
    m_draft = client.post(
        f"/api/v1/admin/academic/subjects/{subj_a['id']}/materials",
        headers={"X-CSRF-Token": csrf},
        json={"chapterId": ch_a1["id"], "materialType": "document", "title": "Draft Notes", "isPublished": False},
    )
    assert m_draft.status_code == 201

    # Safe chapter deletion: blocked without detach_materials=true
    del_blocked = client.delete(
        f"/api/v1/admin/academic/chapters/{ch_a1['id']}",
        headers={"X-CSRF-Token": csrf},
    )
    assert del_blocked.status_code == 409

    # Enrol student and log in as student
    stu, _ = _seed_student_and_login(client, db_session, username="stu_portal", student_id="MSW-2026-077")
    # Re-login admin to enrol (cookie jar is shared on TestClient)
    csrf = _seed_admin_and_login(client, db_session, username="acad_admin2")
    client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": prog["id"],
            "academicYearId": yr["id"],
            "currentSemesterId": sem1["id"],
        },
    )

    # Community user blocked from student academic endpoints
    _seed_community_and_login(client, db_session)
    assert client.get("/api/v1/student/academic/enrolment").status_code == 403

    # Log back in as student and verify scoped access + published filter
    client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "MSW-2026-077",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert client.get("/api/v1/admin/academic/programmes").status_code == 403

    enrol_detail = client.get("/api/v1/student/academic/enrolment")
    assert enrol_detail.status_code == 200
    assert enrol_detail.json()["enrolment"]["programmeCode"] == "MSW"

    subj_list = client.get("/api/v1/student/academic/subjects")
    assert subj_list.status_code == 200
    assert [s["code"] for s in subj_list.json()] == ["MSW-101"]

    subj_detail = client.get(f"/api/v1/student/academic/subjects/{subj_a['id']}")
    assert subj_detail.status_code == 200
    material_titles = [m["title"] for m in subj_detail.json()["materials"]]
    assert material_titles == ["Lecture 1"]  # Draft Notes hidden

    # Unmapped subject not accessible to student
    assert client.get(f"/api/v1/student/academic/subjects/{subj_b['id']}").status_code == 404
