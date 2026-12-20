from datetime import timedelta
from io import BytesIO
from uuid import UUID, uuid4

from pypdf import PdfReader

from app.core.security import utc_now
from app.models.academic import AcademicYear
from app.models.academic_calendar import AcademicCalendarEntry
from app.models.assessment import AssessmentQuiz
from test_phase2_csrf_and_quiz_enforcement import (
    _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture,
)

ADMIN = "/api/v1/admin/academic/exams"
EXAMS = "/api/v1/student/academic/exams"
RESULTS = "/api/v1/student/assessments/final-results"


def test_academic_attempt_limit(client, db_session):
    user, token = _seed_student_login(client, db_session, "TEST01", "tester")
    ctx = _seed_academic_and_quiz_fixture(db_session, user)
    quiz = db_session.get(AssessmentQuiz, UUID(ctx["quiz_id"]))
    quiz.max_attempts = 1
    db_session.commit()
    headers = {"X-CSRF-Token": token}
    base = "/api/v1/student/assessments/"
    path = base + "quizzes/" + str(quiz.id) + "/generate"
    assert client.post(base + "question-banks/" + ctx["bank_id"] + "/generate", headers=headers).status_code == 403
    first = client.post(path + "?questionCount=1", headers=headers).json()
    assert first["totalQuestions"] == 4
    assert client.post(path, headers=headers).json() == first
    assert client.post(base + "attempts/" + first["attemptId"] + "/submit",
                       headers=headers, json={"answers": {}}).is_success
    assert client.post(path, headers=headers).status_code == 409


def test_written_exam(client, db_session):
    user, csrf = _seed_student_login(client, db_session, "TEST01", "tester")
    ctx = _seed_academic_and_quiz_fixture(db_session, user)
    quiz = db_session.get(AssessmentQuiz, UUID(ctx["quiz_id"]))
    year = db_session.query(AcademicYear).one()
    learner = {"X-CSRF-Token": csrf}
    learner_cookies = dict(client.cookies)
    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "controller")}
    admin_cookies = dict(client.cookies)

    def switch(cookies):
        client.cookies.clear()
        client.cookies.update(cookies)

    def schedule(title, parent=None):
        start = utc_now() + timedelta(days=2)
        url = f"/api/v1/admin/academic/calendar?semesterId={quiz.semester_id}&academicYearId={year.id}"
        exam = client.post(url, headers=manager, json={"title": title, "kind": "exam",
                           "startsAt": start.isoformat(), "endsAt": (start + timedelta(hours=2)).isoformat()}).json()["id"]
        rules = {"subjectId": str(quiz.subject_id), "maxMarks": 80, "passPercent": 50,
                 "grades": {"75": "A"}, "supplementaryFor": parent}
        assert client.put(ADMIN + "/" + exam, headers=manager, json={**rules, "subjectId": str(uuid4())}).status_code == 422
        assert client.put(ADMIN + "/" + exam, headers=manager, json=rules).is_success
        return exam

    exam = schedule("Written paper")

    def sit(eid, score):
        switch(learner_cookies)
        path = EXAMS + "/" + eid
        assert client.get(ADMIN).status_code == 403
        assert client.get(EXAMS).json()[eid]["eligible"]
        assert client.post(path + "/register").status_code == 403
        assert client.post(path + "/register", headers=learner).is_success
        assert client.post(path + "/register", headers=learner).status_code == 409
        assert client.get(path + "/ticket").status_code == 403
        switch(admin_cookies)
        def candidate():
            return next(x for x in client.get(ADMIN).json() if x["id"] == eid)["candidates"][0]
        rid = candidate()["id"]
        assert client.post(ADMIN + "/registrations/" + rid + "/approved", headers=manager).is_success
        switch(learner_cookies)
        ticket = client.get(path + "/ticket")
        assert "TEST01" in PdfReader(BytesIO(ticket.content)).pages[0].extract_text()
        switch(admin_cookies)
        url = ADMIN + "/marks/" + rid
        assert client.post(url, headers=manager, json={"marks": score}).status_code == 409
        event = db_session.get(AcademicCalendarEntry, UUID(eid))
        event.starts_at = utc_now() - timedelta(days=2)
        event.ends_at = utc_now() - timedelta(days=1)
        db_session.commit()
        assert client.post(url, headers=manager, json={"marks": 81}).status_code == 422
        assert client.post(url, headers=manager, json={"marks": score}).is_success
        return ADMIN + "/results/" + candidate()["resultId"]

    result = sit(exam, 38)
    switch(learner_cookies)
    assert client.get(RESULTS).json() == []
    assert client.get(EXAMS + "/transcript").status_code == 404
    switch(admin_cookies)
    assert client.post(result + "/release", headers=manager).is_success
    assert client.patch(result, headers=manager, json={"marks": 39, "reason": "Rechecked total"}).is_success
    switch(learner_cookies)
    assert client.get(RESULTS).json() == []
    switch(admin_cookies)
    assert client.post(result + "/release", headers=manager).is_success
    retake = schedule("Supplementary", exam)
    second = sit(retake, 60)
    assert client.post(second + "/release", headers=manager).is_success
    switch(learner_cookies)
    db_session.expire_all()
    assert {r["grade"] for r in client.get(RESULTS).json()} == {"A", "Fail"}
    pdf = client.get(EXAMS + "/transcript")
    assert "Cumulative   60/80" in PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    _seed_student_login(client, db_session, "TEST02", "another")
    assert client.get(EXAMS + "/transcript").status_code == 404
