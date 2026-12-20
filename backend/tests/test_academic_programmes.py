import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.academic import AcademicYear, StudentAcademicEnrolment
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin_and_login(client: TestClient, db: Session, username: str = "prog_admin") -> str:
    admin = User(
        full_name="Programme Admin",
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
    client: TestClient, db: Session, *, username: str, student_id: str, programme_label: str
) -> tuple[User, str]:
    stu = User(
        full_name=f"Student {username}",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("StudentPass123"),
        role="student",
        status="active",
        is_email_verified=True,
    )
    db.add(stu)
    db.flush()
    db.add(StudentProfile(user_id=stu.id, student_id=student_id, programme=programme_label))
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


def test_dynamic_multi_programme_lifecycle_and_auto_semesters(client: TestClient, db_session: Session):
    csrf = _seed_admin_and_login(client, db_session)

    # 1. Create MSW (4 semesters), MSc (4 semesters), BSW (6 semesters)
    r_msw = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "MSW",
            "name": "Master of Social Work",
            "department": "Social Work",
            "degreeType": "Postgraduate",
            "durationLabel": "2 Years",
            "totalSemesters": 4,
            "autoCreateSemesters": True,
        },
    )
    r_msc = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "MSc",
            "name": "Master of Science",
            "department": "Counselling & Psychology",
            "degreeType": "Postgraduate",
            "durationLabel": "2 Years",
            "totalSemesters": 4,
            "autoCreateSemesters": True,
        },
    )
    r_bsw = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "BSW",
            "name": "Bachelor of Social Work",
            "department": "Social Work",
            "degreeType": "Undergraduate",
            "durationLabel": "3 Years",
            "totalSemesters": 6,
            "autoCreateSemesters": True,
        },
    )
    for r in (r_msw, r_msc, r_bsw):
        assert r.status_code == 201, r.text

    msw_id = r_msw.json()["id"]
    msc_id = r_msc.json()["id"]
    bsw_id = r_bsw.json()["id"]

    # Duplicate code (case-insensitive) rejected
    r_dup = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={
            "code": "msc",
            "name": "Duplicate MSc",
            "department": "Science",
            "totalSemesters": 4,
        },
    )
    assert r_dup.status_code == 409

    # Verify auto-created semesters per programme
    msw_sems = client.get(f"/api/v1/admin/academic/programmes/{msw_id}/semesters").json()
    msc_sems = client.get(f"/api/v1/admin/academic/programmes/{msc_id}/semesters").json()
    bsw_sems = client.get(f"/api/v1/admin/academic/programmes/{bsw_id}/semesters").json()
    assert [s["semesterNumber"] for s in msw_sems] == [1, 2, 3, 4]
    assert [s["semesterNumber"] for s in msc_sems] == [1, 2, 3, 4]
    assert [s["semesterNumber"] for s in bsw_sems] == [1, 2, 3, 4, 5, 6]

    # Retrieve single programme details & update (deactivate then reactivate, increase semesters)
    r_get = client.get(f"/api/v1/admin/academic/programmes/{bsw_id}")
    assert r_get.status_code == 200
    assert r_get.json()["degreeType"] == "Undergraduate"

    r_patch = client.patch(
        f"/api/v1/admin/academic/programmes/{bsw_id}",
        headers={"X-CSRF-Token": csrf},
        json={"isActive": False, "totalSemesters": 8},
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["isActive"] is False
    assert r_patch.json()["totalSemesters"] == 8
    bsw_sems_updated = client.get(f"/api/v1/admin/academic/programmes/{bsw_id}/semesters").json()
    assert len(bsw_sems_updated) == 8


def test_cross_programme_subject_and_material_isolation(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    admin_csrf = _seed_admin_and_login(client, db_session, username="iso_admin")
    year = AcademicYear(
        label="2026-2028",
        start_date=datetime.date(2026, 6, 1),
        end_date=datetime.date(2028, 5, 31),
        is_current=True,
        is_active=True,
    )
    db_session.add(year)
    db_session.commit()

    msw_prog = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "MSW", "name": "Master of Social Work", "department": "Social Work", "totalSemesters": 4, "autoCreateSemesters": True},
    ).json()
    msc_prog = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "MSc", "name": "Master of Science", "department": "Psychology", "totalSemesters": 4, "autoCreateSemesters": True},
    ).json()

    msw_sem1 = client.get(f"/api/v1/admin/academic/programmes/{msw_prog['id']}/semesters").json()[0]
    msc_sem1 = client.get(f"/api/v1/admin/academic/programmes/{msc_prog['id']}/semesters").json()[0]

    # Create MSW-101 and MSC-101 and map to their respective Semester 1
    msw_subj = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "MSW-101", "name": "Social Casework", "credits": 4, "hours": 60},
    ).json()
    msc_subj = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "MSC-101", "name": "Research Methods", "credits": 4, "hours": 60},
    ).json()

    assert (
        client.post(
            f"/api/v1/admin/academic/semesters/{msw_sem1['id']}/subjects",
            headers={"X-CSRF-Token": admin_csrf},
            json={"subjectId": msw_subj["id"]},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/admin/academic/semesters/{msc_sem1['id']}/subjects",
            headers={"X-CSRF-Token": admin_csrf},
            json={"subjectId": msc_subj["id"]},
        ).status_code
        == 201
    )

    # Deletion blocked when programme has mapped subjects
    assert (
        client.delete(
            f"/api/v1/admin/academic/programmes/{msw_prog['id']}",
            headers={"X-CSRF-Token": admin_csrf},
        ).status_code
        == 409
    )

    # Upload PDF to MSc subject
    msc_pdf = b"%PDF-1.5\nmsc-confidential-notes\n%%EOF"
    r_upl = client.post(
        f"/api/v1/admin/academic/subjects/{msc_subj['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "MSc Research Guide", "folder": "resources"},
        files={"file": ("msc_guide.pdf", msc_pdf, "application/pdf")},
    )
    assert r_upl.status_code == 201
    msc_mat_id = r_upl.json()["id"]

    # Enrol MSW student & MSc student
    msw_stu, _ = _seed_student_and_login(
        client, db_session, username="msw_stu", student_id="MSW-ISO-001", programme_label="MSW"
    )
    msc_stu, _ = _seed_student_and_login(
        client, db_session, username="msc_stu", student_id="MSC-ISO-001", programme_label="MSc"
    )
    db_session.add_all(
        [
            StudentAcademicEnrolment(
                student_user_id=msw_stu.id,
                programme_id=msw_prog["id"] if False else __import__("uuid").UUID(msw_prog["id"]),
                academic_year_id=year.id,
                current_semester_id=__import__("uuid").UUID(msw_sem1["id"]),
                status="active",
            ),
            StudentAcademicEnrolment(
                student_user_id=msc_stu.id,
                programme_id=__import__("uuid").UUID(msc_prog["id"]),
                academic_year_id=year.id,
                current_semester_id=__import__("uuid").UUID(msc_sem1["id"]),
                status="active",
            ),
        ]
    )
    db_session.commit()

    # Log in as MSW student -> sees only MSW-101, blocked from MSC-101 & MSc material
    client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "MSW-ISO-001",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    msw_list = client.get("/api/v1/student/academic/subjects").json()
    assert [s["code"] for s in msw_list] == ["MSW-101"]
    assert client.get(f"/api/v1/student/academic/subjects/{msc_subj['id']}").status_code == 404
    assert client.get(f"/api/v1/student/academic/materials/{msc_mat_id}/download").status_code == 404

    # Log in as MSc student -> sees only MSC-101 and can download MSc material
    client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "MSC-ISO-001",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    msc_list = client.get("/api/v1/student/academic/subjects").json()
    assert [s["code"] for s in msc_list] == ["MSC-101"]
    assert client.get(f"/api/v1/student/academic/subjects/{msw_subj['id']}").status_code == 404
    r_dl = client.get(f"/api/v1/student/academic/materials/{msc_mat_id}/download")
    assert r_dl.status_code == 200
    assert r_dl.content == msc_pdf
