from datetime import timedelta

from app.core.security import utc_now
from app.models.academic import AcademicYear, ProgrammeSemesterSubject
from app.models.academic_calendar import AcademicCalendarEntry, ExamRegistration
from app.models.user import User
from app.services.email_service import EmailDispatchResult, EmailService
from test_phase2_csrf_and_quiz_enforcement import (
    _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture,
)


def test_faculty_access(client, db_session, monkeypatch):
    tokens = []

    async def fake_send(self, **kwargs):
        tokens.append(kwargs["token"])
        return EmailDispatchResult(True, "test", "test")

    monkeypatch.setattr(EmailService, "send_account_activation_email", fake_send)
    student, csrf = _seed_student_login(client, db_session, "FAC001", "pupil")
    ctx = _seed_academic_and_quiz_fixture(db_session, student)
    mapping = db_session.query(ProgrammeSemesterSubject).one()
    year = db_session.query(AcademicYear).one()
    other = AcademicYear(label="Other cohort")
    db_session.add(other)
    db_session.commit()
    headers = {"X-CSRF-Token": csrf}
    submitted = client.post("/api/v1/student/assessments/assignments/" + ctx["assignment_id"] + "/submit",
                            data={"submissionType": "text", "textContent": "Example work"}, headers=headers)
    assert submitted.is_success, submitted.text
    post = client.post(f"/api/v1/student/academic/subjects/{mapping.subject_id}/discussions",
                       headers=headers, json={"title": "Question", "body": "Please explain."})
    assert post.is_success, post.text
    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "director")}
    admin_cookies = dict(client.cookies)
    payload = {"fullName": "Faculty Member", "username": "teacher", "email": "teacher@example.org", "isFaculty": True}
    invite = "/api/v1/admin/users/admins"
    assert client.post(invite, headers=manager, json={**payload, "isSuperAdmin": True}).status_code == 422
    invited = client.post(invite, headers=manager, json=payload)
    assert invited.is_success, invited.text
    uid = invited.json()["id"]
    activation = client.post("/api/v1/auth/activate-account", json={
        "token": tokens[0], "password": "TestPassword123", "confirmPassword": "TestPassword123"})
    assert activation.json()["user"]["isFaculty"]
    exam = AcademicCalendarEntry(semester_id=mapping.semester_id, academic_year_id=year.id,
        exam_subject_id=mapping.subject_id, exam_rules={"maxMarks": 100, "grades": {}, "passPercent": 50},
        kind="exam", title="Paper", details="", location="Campus",
        starts_at=utc_now()-timedelta(days=2), ends_at=utc_now()-timedelta(days=1))
    db_session.add(exam)
    db_session.flush()
    reg = ExamRegistration(exam_id=exam.id, student_id=student.id, status="approved")
    db_session.add(reg)
    db_session.commit()
    path = "/api/v1/admin/users/" + uid + "/faculty"
    data = {"mappingId": str(mapping.id), "yearId": str(year.id),
            "permissions": ["grade", "attendance", "schedule", "discussions", "examMarks"]}
    assert client.get(path).json()["isFaculty"]
    assert client.put(path, json=data).status_code == 403
    assert client.put(path, json=data, headers=manager).is_success
    assert client.put(path, json={**data, "yearId": str(other.id)}, headers=manager).is_success
    login = client.post("/api/v1/auth/login/admin", json={
        "username": "teacher", "password": "TestPassword123", "captchaToken": "treda_admin_verified_test"})
    assert login.json()["user"]["isFaculty"]
    assert client.get("/api/v1/auth/me").json()["user"]["isFaculty"]
    teacher = {"X-CSRF-Token": login.json()["csrfToken"]}
    cookies = dict(client.cookies)
    for target in [path, "/api/v1/admin/users", "/api/v1/admin/assessments/submissions", "/api/v1/admin/academic/exams"]:
        assert client.get(target).status_code == 403
    assert client.post(invite, headers=teacher, json=payload).status_code == 403
    assert client.put(path, headers=teacher, json=data).status_code == 403
    root = "/api/v1/faculty/classes"
    scopes = {r["yearId"]: root + "/" + r["id"] for r in client.get(root).json()}
    base, wrong = scopes[str(year.id)], scopes[str(other.id)]
    assert client.get(wrong + "/submissions").json() == []
    notices = client.post("/api/v1/notifications/sync", headers=teacher).json()
    assert len(notices) == 1 and "Grading pending" in notices[0]["message"]
    assert "Other cohort" not in notices[0]["message"]
    assert client.get("/api/v1/admin/reports/Exams?start=2026-01-01&end=2026-01-02").status_code == 403
    sub = client.get(base + "/submissions").json()[0]
    assert sub["text"] == "Example work"
    review = {"marks": 45, "feedback": "Well done"}
    item = "/submissions/" + sub["id"]
    assert client.put(wrong + item, headers=teacher, json=review).status_code == 404
    assert client.put(base + item, headers=teacher, json={**review, "marks": 51}).status_code == 422
    assert client.put(base + item, headers=teacher, json=review).is_success
    assert client.get(base + "/submissions").json()[0]["marks"] == 45
    assert client.post("/api/v1/notifications/sync", headers=teacher).json() == []
    paper = "/exams/" + str(reg.id)
    assert client.get(base + "/exams").json()[0]["title"] == "Paper"
    assert client.post(wrong + paper, headers=teacher, json={"marks": 65}).status_code == 404
    assert client.post(base + paper, headers=teacher, json={"marks": 65}).is_success
    assert client.get(base + "/exams").json() == []
    thread = "/posts/" + post.json()["id"]
    assert client.get(base + "/posts").json()["items"][0]["title"] == "Question"
    assert client.post(wrong + thread, headers=teacher, json={"body": "Hello"}).status_code == 404
    assert client.post(base + thread, headers=teacher, json={"body": "Hello"}).is_success
    assert client.patch(base + thread, headers=teacher, json={"hidden": True}).status_code == 403
    lesson = {"mappingId": str(mapping.id), "academicYearId": str(year.id), "title": "Lecture",
              "startsAt": (utc_now()-timedelta(minutes=5)).isoformat(), "endsAt": (utc_now()+timedelta(minutes=40)).isoformat()}
    assert client.post(wrong + "/sessions", headers=teacher, json=lesson).status_code == 403
    sid = client.post(base + "/sessions", headers=teacher, json=lesson).json()["id"]
    assert client.get(base + "/sessions").json()[0]["id"] == sid
    assert client.get(wrong + "/sessions/" + sid).status_code == 404
    attend = base + "/sessions/" + sid
    eid = client.get(attend).json()[0]["enrolmentId"]
    assert client.put(attend, headers=teacher, json={"entries":[{"enrolmentId":eid,"status":"present"}]}).is_success
    assert client.get(attend).json()[0]["status"] == "present"
    client.cookies.update(admin_cookies)
    assert client.put(path, headers=manager, json={**data, "permissions":["moderate"]}).is_success
    client.cookies.update(cookies)
    assert client.get(base + "/submissions").status_code == 403
    assert client.patch(base + thread, headers=teacher, json={"hidden":True}).is_success
    client.cookies.update(admin_cookies)
    assert client.put(path, headers=manager, json={**data, "permissions":[]}).is_success
    client.cookies.update(cookies)
    assert client.get(base + "/posts").status_code == 403


def test_convert_admin_to_faculty(client, db_session):
    csrf = _seed_admin_login(client, db_session, "staff")
    staff = db_session.query(User).filter_by(username="staff").one()
    staff.admin_profile.is_super_admin = False
    db_session.commit()
    path = f"/api/v1/admin/users/{staff.id}/faculty"
    staff_cookies = dict(client.cookies)
    assert client.get("/api/v1/admin/users").is_success
    assert client.get(path).status_code == 403
    assert client.post(path + "/restrict", headers={"X-CSRF-Token": csrf}).status_code == 403
    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "manager")}
    own_id = client.get("/api/v1/auth/me").json()["user"]["id"]
    assert client.post(f"/api/v1/admin/users/{own_id}/faculty/restrict", headers=manager).status_code == 403
    assert client.post(path + "/restrict", headers=manager).is_success
    client.cookies.update(staff_cookies)
    assert client.get("/api/v1/auth/me").status_code == 401
    client.cookies.clear()
    login = client.post("/api/v1/auth/login/admin", json={
        "username": "staff", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"})
    assert login.json()["user"]["isFaculty"]
    assert client.get("/api/v1/admin/users").status_code == 403
    assert client.get("/api/v1/faculty/classes").json() == []
