from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin_and_login(client: TestClient, db: Session, username: str = "asg_admin") -> str:
    admin = User(
        full_name="Assessment Admin",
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


def test_formal_assignment_quiz_and_student_isolation_e2e(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "storage"))
    get_settings.cache_clear()

    admin_csrf = _seed_admin_and_login(client, db_session)

    # 1. Create two independent programmes: TST-P1 and TST-P2
    p1 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "code": "TST-P1",
            "name": "Test Programme One",
            "department": "Social Work",
            "degreeType": "Postgraduate",
            "totalSemesters": 2,
            "autoCreateSemesters": True,
            "isActive": True,
        },
    )
    assert p1.status_code in (200, 201), p1.text
    p1_id = p1.json()["id"]

    p2 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "code": "TST-P2",
            "name": "Test Programme Two",
            "department": "Psychology",
            "degreeType": "Postgraduate",
            "totalSemesters": 2,
            "autoCreateSemesters": True,
            "isActive": True,
        },
    )
    assert p2.status_code in (200, 201), p2.text
    p2_id = p2.json()["id"]

    p1_sems = client.get(f"/api/v1/admin/academic/programmes/{p1_id}/semesters").json()
    p2_sems = client.get(f"/api/v1/admin/academic/programmes/{p2_id}/semesters").json()
    p1_sem1_id = p1_sems[0]["id"]
    p2_sem1_id = p2_sems[0]["id"]

    # 2. Create independent subjects and map to each programme's semester 1
    s1 = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "TP1-101", "name": "Programme 1 Core", "credits": 4, "hours": 60},
    ).json()
    client.post(
        f"/api/v1/admin/academic/semesters/{p1_sem1_id}/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"subjectId": s1["id"]},
    )

    s2 = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"code": "TP2-101", "name": "Programme 2 Core", "credits": 4, "hours": 60},
    ).json()
    client.post(
        f"/api/v1/admin/academic/semesters/{p2_sem1_id}/subjects",
        headers={"X-CSRF-Token": admin_csrf},
        json={"subjectId": s2["id"]},
    )

    # 3. Create Question Bank, add 1 question, and validate Quiz creation
    qb = client.post(
        "/api/v1/admin/assessments/question-banks",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "TP1 Ethics Bank", "subjectId": s1["id"], "category": "Ethics"},
    )
    assert qb.status_code == 201, qb.text
    qb_id = qb.json()["id"]

    q1 = client.post(
        f"/api/v1/admin/assessments/question-banks/{qb_id}/questions",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "questionType": "mcq",
            "category": "Ethics",
            "questionText": "Which principle is core to social work?",
            "options": ["Dignity", "Coercion", "Neglect", "Bias"],
            "correctOptionIndex": 0,
            "marks": 5,
        },
    )
    assert q1.status_code == 201, q1.text

    bad_quiz = client.post(
        "/api/v1/admin/assessments/quizzes",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Too Many Questions Quiz",
            "questionBankId": qb_id,
            "questionsToPresent": 5,
            "maxMarks": 20,
            "subjectId": s1["id"],
            "programmeId": p1_id,
            "semesterId": p1_sem1_id,
            "status": "published",
        },
    )
    assert bad_quiz.status_code == 400

    good_quiz = client.post(
        "/api/v1/admin/assessments/quizzes",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Ethics Assessment Quiz",
            "questionBankId": qb_id,
            "questionsToPresent": 1,
            "maxMarks": 5,
            "passingPercentage": 70,
            "timeLimitMinutes": 25,
            "subjectId": s1["id"],
            "programmeId": p1_id,
            "semesterId": p1_sem1_id,
            "status": "published",
        },
    )
    assert good_quiz.status_code == 201, good_quiz.text
    assert good_quiz.json()["passingPercentage"] == 70
    assert good_quiz.json()["timeLimitMinutes"] == 25

    quiz_id = good_quiz.json()["id"]
    for wrong_semester in (p2_sem1_id, p1_sems[1]["id"]):
        rejected = client.patch(
            f"/api/v1/admin/assessments/quizzes/{quiz_id}",
            headers={"X-CSRF-Token": admin_csrf},
            json={"semesterId": wrong_semester},
        )
        assert rejected.status_code == 400, rejected.text

    upd_quiz = client.patch(
        f"/api/v1/admin/assessments/quizzes/{quiz_id}",
        headers={"X-CSRF-Token": admin_csrf},
        json={"passingPercentage": 75, "timeLimitMinutes": 30},
    )
    assert upd_quiz.status_code == 200, upd_quiz.text
    assert upd_quiz.json()["passingPercentage"] == 75
    assert upd_quiz.json()["timeLimitMinutes"] == 30

    # 4. Create published Formal Assignment for P1 subject + upload PDF attachment
    now = datetime.now(timezone.utc)
    asg_res = client.post(
        "/api/v1/admin/assessments/assignments",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Fieldwork Case Brief",
            "contentMethod": "text",
            "richTextContent": "<p>Submit your case brief.</p>",
            "scope": "academic",
            "programmeId": p1_id,
            "semesterId": p1_sem1_id,
            "subjectId": s1["id"],
            "maxMarks": 50,
            "allowedSubmissionTypes": ["text", "pdf"],
            "publicationAt": (now - timedelta(hours=1)).isoformat(),
            "deadlineAt": (now + timedelta(days=3)).isoformat(),
            "status": "published",
        },
    )
    assert asg_res.status_code == 201, asg_res.text
    asg_id = asg_res.json()["id"]

    attach_res = client.post(
        f"/api/v1/admin/assessments/assignments/{asg_id}/attachment",
        headers={"X-CSRF-Token": admin_csrf},
        files={"file": ("brief.pdf", b"%PDF-1.4 sample brief", "application/pdf")},
    )
    assert attach_res.status_code == 200, attach_res.text
    assert attach_res.json()["attachment"]["name"] == "brief.pdf"

    # 5. Create Academic Year + enrol P1 student (while admin is logged in)
    yr = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "label": "2026-2027-TEST",
            "startDate": "2026-06-01",
            "endDate": "2027-05-31",
            "isCurrent": True,
        },
    )
    assert yr.status_code in (200, 201), yr.text
    yr_id = yr.json()["id"]

    stu, _ = _seed_student_and_login(
        client,
        db_session,
        username="p1_stu",
        student_id="TST-P1-001",
        programme_label="TST-P1",
    )

    # Re-login as admin to create enrolment
    admin_csrf = client.post(
        "/api/v1/auth/login/admin",
        json={
            "username": "asg_admin",
            "password": "AdminPass123",
            "captchaToken": "treda_admin_verified_test",
        },
    ).json()["csrfToken"]

    enr = client.post(
        "/api/v1/admin/academic/enrolments",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "studentUserId": str(stu.id),
            "programmeId": p1_id,
            "academicYearId": yr_id,
            "currentSemesterId": p1_sem1_id,
        },
    )
    assert enr.status_code in (200, 201), enr.text

    # 6. Login as P1 student -> sees P1 assignment & quiz, blocked from P2 subject (403)
    stu_login = client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "TST-P1-001",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert stu_login.status_code == 200, stu_login.text
    stu_csrf = stu_login.json()["csrfToken"]

    p1_asgs = client.get(f"/api/v1/student/assessments/subjects/{s1['id']}/assignments")
    assert p1_asgs.status_code == 200, p1_asgs.text
    assert len(p1_asgs.json()) == 1
    assert p1_asgs.json()[0]["assignment"]["id"] == asg_id

    p1_quizzes = client.get(f"/api/v1/student/assessments/subjects/{s1['id']}/quizzes")
    assert p1_quizzes.status_code == 200
    assert len(p1_quizzes.json()) == 1
    assert p1_quizzes.json()[0]["availability"] == "available"
    assert client.get(f"/api/v1/student/assessments/subjects/{s2['id']}/quizzes").status_code == 403

    p2_blocked = client.get(f"/api/v1/student/assessments/subjects/{s2['id']}/assignments")
    assert p2_blocked.status_code == 403

    # 7. Student submits assignment -> Admin views and evaluates it
    sub_res = client.post(
        f"/api/v1/student/assessments/assignments/{asg_id}/submit",
        headers={"X-CSRF-Token": stu_csrf},
        data={"submissionType": "text", "textContent": "My complete case analysis."},
    )
    assert sub_res.status_code == 200, sub_res.text
    sub_id = sub_res.json()["id"]
    assert sub_res.json()["referenceCode"].startswith("SUB-")

    admin_csrf = client.post(
        "/api/v1/auth/login/admin",
        json={
            "username": "asg_admin",
            "password": "AdminPass123",
            "captchaToken": "treda_admin_verified_test",
        },
    ).json()["csrfToken"]

    admin_subs = client.get("/api/v1/admin/assessments/submissions")
    assert admin_subs.status_code == 200
    assert any(s["id"] == sub_id for s in admin_subs.json())

    rev = client.patch(
        f"/api/v1/admin/assessments/submissions/{sub_id}/review",
        headers={"X-CSRF-Token": admin_csrf},
        json={"status": "evaluated", "marks": 46, "feedback": "Well structured."},
    )
    assert rev.status_code == 200, rev.text
    assert rev.json()["marks"] == 46
    assert rev.json()["status"] == "evaluated"
    assert rev.json()["feedback"] == "Well structured."
