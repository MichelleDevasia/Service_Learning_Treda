from datetime import date, timedelta
from uuid import UUID

from app.core.security import utc_now
from app.models.assessment import QuizAttempt, AssessmentQuiz
from app.services import admissions
from test_phase2_csrf_and_quiz_enforcement import (
    _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture,
)


def test_admission_enforced_in_session_and_history_preserved(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setattr(admissions, "POLICY", tmp_path / "policy.json")
    student, token = _seed_student_login(client, db_session, "ADM01", "admission")
    ctx = _seed_academic_and_quiz_fixture(db_session, student)
    cookies = dict(client.cookies)
    admin = "/api/v1/admin/admissions"
    mine = "/api/v1/student/admission"
    assert client.get(admin).status_code == 403
    before = client.get(mine).json()
    assert before["records"] and not before["expired"]
    csrf = _seed_admin_login(client, db_session, "registrar")
    admin_cookies = dict(client.cookies)
    headers = {"X-CSRF-Token": csrf}
    settings = dict(defaultDurationValue=12, defaultDurationUnit="months")
    assert client.put(admin + "/default", json=settings).status_code == 403
    assert client.put(admin + "/default", json=settings, headers=headers).is_success
    assert client.get(admin).json()["students"][0]["durationUnit"] == "months"
    url = admin + "/" + str(student.id)
    today = utc_now().astimezone(admissions.IST).date()
    payload = dict(startDate="2000-01-01", durationValue=1, durationUnit="years",
                   expiryDate=str(today - timedelta(days=1)))
    assert client.put(url, json=payload, headers=headers).is_success
    client.cookies.clear()
    client.cookies.update(cookies)
    after = client.get(mine).json()
    assert after["expired"] and after["records"] == before["records"]
    assert client.get("/api/v1/auth/me").is_success
    assert client.get("/api/v1/student/academic/subjects").status_code == 403
    assert client.post("/api/v1/student/assessments/quizzes/" + ctx["quiz_id"] + "/generate",
                       headers={"X-CSRF-Token": token}).status_code == 403
    client.cookies.clear()
    client.cookies.update(admin_cookies)
    payload["expiryDate"] = str(today)
    assert client.put(url, json=payload, headers=headers).is_success
    client.cookies.clear()
    client.cookies.update(cookies)
    assert not client.get(mine).json()["expired"]
    assert client.get("/api/v1/student/academic/subjects").is_success


def test_calendar_clamping():
    assert admissions.add_duration(date(2024, 2, 29), 1, "years") == date(2025, 2, 28)
    assert admissions.add_duration(date(2024, 1, 31), 1, "months") == date(2024, 2, 29)


def test_retry_deadline_beats_remaining_attempts(client, db_session):
    student, token = _seed_student_login(client, db_session, "RETRY01", "retry")
    ctx = _seed_academic_and_quiz_fixture(db_session, student)
    quiz = db_session.get(AssessmentQuiz, UUID(ctx["quiz_id"]))
    quiz.max_attempts = 5
    db_session.commit()
    root = "/api/v1/student/assessments/"
    headers = {"X-CSRF-Token": token}
    url = root + "quizzes/" + ctx["quiz_id"] + "/generate"
    attempt = client.post(url, headers=headers).json()
    assert client.post(url, headers=headers).json()["attemptId"] == attempt["attemptId"]
    row = db_session.get(QuizAttempt, UUID(attempt["attemptId"]))
    row.created_at = utc_now() - timedelta(days=7)
    db_session.commit()
    listed = client.get(root + "subjects/" + str(quiz.subject_id) + "/quizzes").json()[0]["quiz"]
    assert listed["maxAttempts"] == 3 and listed["retry"]["reason"]
    assert client.post(url, headers=headers).status_code == 409
    assert client.post(root + "attempts/" + attempt["attemptId"] + "/submit",
                       headers=headers, json={"answers": {}}).status_code == 403
