from datetime import timedelta

from app.models.user import User, utc_now
from test_stage3d_course_completion_and_analytics import _seed_admin_login, _seed_student_login


def test_calendar_publishing_schedule_and_scope(client, db_session):
    admin = {"X-CSRF-Token": _seed_admin_login(client, db_session, "calendar_admin")}
    academic = "/api/v1/admin/academic"
    student_path = "/api/v1/student/academic/calendar"

    def post(path, payload):
        response = client.post(path, headers=admin, json=payload)
        assert response.is_success, response.text
        return response.json()

    programme = post(academic + "/programmes", {
        "code": "CAL", "name": "Calendar Programme", "totalSemesters": 2, "autoCreateSemesters": True,
    })
    semester, next_semester = client.get(academic + f"/programmes/{programme['id']}/semesters").json()
    subject = post(academic + "/subjects", {"code": "CAL1", "name": "Practice", "credits": 2, "hours": 12})
    post(academic + f"/semesters/{semester['id']}/subjects", {"subjectId": subject["id"]})
    first = post(academic + "/years", {"label": "Calendar cohort one", "isCurrent": True})
    second = post(academic + "/years", {"label": "Calendar cohort two"})
    calendar = academic + "/calendar"
    params = f"?semesterId={semester['id']}&academicYearId={first['id']}"
    today = utc_now().date()
    past = (today - timedelta(days=2)).isoformat()
    future = (today + timedelta(days=4)).isoformat()
    assert client.post(calendar + params, json={"kind": "holiday", "title": "Holiday", "eventDate": future}).status_code == 403
    notice = post(calendar + params, {"kind": "announcement", "title": "Placement notice", "eventDate": past})
    post(calendar + params, {"kind": "announcement", "title": "Future notice", "eventDate": future, "publishOn": future})
    visible = post(calendar + params, {"kind": "announcement", "title": "Visible future event", "eventDate": future})
    assert visible["published"] and visible["publishOn"] is None and visible["eventDate"] == future
    holiday = post(calendar + params, {"kind": "holiday", "title": "Campus holiday", "eventDate": future})
    post(calendar + params, {"kind": "semester_start", "title": "Semester opens", "eventDate": past})
    post(calendar + params, {"kind": "semester_end", "title": "Semester closes", "eventDate": future})
    assert client.post(calendar + params, headers=admin, json={
        "kind": "semester_start", "title": "Duplicate start", "eventDate": past,
    }).status_code == 409
    assert client.put(calendar + f"/{notice['id']}" + params, headers=admin, json={
        "kind": "semester_start", "title": "Duplicate start", "eventDate": past,
    }).status_code == 409
    wrong_scope = f"?semesterId={next_semester['id']}&academicYearId={first['id']}"
    post(calendar + wrong_scope, {"kind": "semester_start", "title": "Next semester opens", "eventDate": future})
    assert client.post(calendar + f"/{holiday['id']}/remove" + wrong_scope, headers=admin).status_code == 404
    assert client.post(calendar + f"/{holiday['id']}/remove" + params, headers=admin).is_success
    start = utc_now() + timedelta(days=1)
    post(calendar + params, {"kind": "exam", "title": "Written exam", "startsAt": start.isoformat(),
                            "endsAt": (start + timedelta(hours=1)).isoformat()})
    post(calendar + f"?semesterId={semester['id']}&academicYearId={second['id']}", {
        "kind": "announcement", "title": "Other cohort", "eventDate": past,
    })
    target = {"programmeId": programme["id"], "semesterId": semester["id"], "subjectId": subject["id"], "scope": "academic"}
    admin_assessments = "/api/v1/admin/assessments"
    post(admin_assessments + "/assignments", {"title": "Published coursework", "deadlineAt": start.isoformat(),
        "maxMarks": 10, "allowedSubmissionTypes": ["text"], "status": "published", **target})
    post(admin_assessments + "/assignments", {"title": "Draft coursework", "deadlineAt": start.isoformat(),
        "maxMarks": 10, "allowedSubmissionTypes": ["text"], "status": "draft", **target})
    bank = post(admin_assessments + "/question-banks", {"title": "Calendar bank"})
    post(admin_assessments + f"/question-banks/{bank['id']}/questions", {
        "questionText": "Pick yes", "questionType": "mcq", "options": ["Yes", "No", "Maybe"], "correctOptionIndex": 0,
    })
    quiz = post(admin_assessments + "/quizzes", {
        "title": "Scheduled quiz", "questionBankId": bank["id"], "questionsToPresent": 1, "maxMarks": 5,
        "publicationAt": start.isoformat(), "closingAt": (start + timedelta(hours=1)).isoformat(),
        "status": "scheduled", **target,
    })
    _seed_student_login(client, db_session, "CAL1", "calendar_student")
    assert client.get(calendar + params).status_code == 403
    assert client.get(student_path).status_code == 404
    user = db_session.query(User).filter_by(username="calendar_student").one()
    login = client.post("/api/v1/auth/login/admin", json={
        "username": "calendar_admin", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test",
    })
    admin = {"X-CSRF-Token": login.json()["csrfToken"]}
    post(academic + "/enrolments", {"studentUserId": str(user.id), "programmeId": programme["id"],
                                    "academicYearId": first["id"], "currentSemesterId": semester["id"]})
    login = client.post("/api/v1/auth/login/student", json={
        "studentIdOrUsername": "CAL1", "password": "StudentPass123", "captchaToken": "treda_verified_token_test",
    })
    assert login.is_success
    response = client.get(student_path)
    assert response.is_success, response.text
    assert {event["title"] for event in response.json()} == {
        "Placement notice", "Visible future event", "Semester opens", "Semester closes", "Written exam", "Published coursework", "Scheduled quiz", "Next semester opens",
    }

    assert next(event for event in response.json() if event["title"] == "Next semester opens")["semesterId"] == next_semester["id"]

    scheduled = next(event for event in response.json() if event["title"] == "Scheduled quiz")
    assert scheduled["quizId"] == quiz["id"]
    assert scheduled["subjectId"] == subject["id"]
    assert scheduled["quizOpensAt"] == scheduled["startsAt"]
    assert scheduled["quizClosesAt"]
    written = next(event for event in response.json() if event["title"] == "Written exam")
    assert "quizId" not in written and written["endsAt"]
