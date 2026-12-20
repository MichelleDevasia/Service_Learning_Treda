from datetime import timedelta
from uuid import UUID

from app.models.course import CourseEnrolment
from app.models.final_exam import FinalAttempt
from app.models.user import utc_now
from test_stage3d_course_completion_and_analytics import (
    _seed_admin_login, _seed_community_login,
)


def test_protected_course_expiry_and_final_grace(client, db_session):
    admin = {"X-CSRF-Token": _seed_admin_login(client, db_session, "access_admin")}

    def create(path, **payload):
        reply = client.post("/api/v1/admin/" + path, headers=admin, json=payload)
        assert reply.is_success, reply.text
        return reply.json()["id"]

    def relog(role):
        fields = ({"username": "access_admin", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"}
                  if role == "admin" else
                  {"usernameOrEmail": "access_learner", "password": "CommunityPass123", "captchaToken": "treda_verified_token_test"})
        response = client.post("/api/v1/auth/login/" + role, json=fields)
        assert response.is_success, response.text
        return {"X-CSRF-Token": response.json()["csrfToken"]}

    category = create("courses/categories", name="Access", slug="access")
    course = create("courses", categoryId=category, title="Course Access")
    course_admin = f"/api/v1/admin/courses/{course}"
    base = f"/api/v1/courses/{course}"
    exams = base + "/final-assessments"
    assert client.post(course_admin + "/publish", headers=admin).is_success
    module = create(f"courses/{course}/modules", title="Lesson module", isPublished=True)
    lesson = create(f"courses/modules/{module}/lessons", title="Read me", lessonType="text",
                    contentText="Private lesson body.", isPublished=True)
    spec = {"published": True, "questionCount": 1, "passingPercentage": 70, "minutes": 15,
            "questions": [{"prompt": "Choose yes", "options": ["Yes", "No"], "correctIndex": 0}]}
    first = create(f"courses/{course}/final-assessments", title="Final One", **spec)
    unused = create(f"courses/{course}/final-assessments", title="Final Two", **spec)
    assert client.patch(course_admin, headers=admin, json={
        "accessDays": 7, "accessEndsAt": (utc_now() + timedelta(days=1)).isoformat(),
    }).status_code == 422
    assert client.patch(course_admin, headers=admin, json={"accessEndsAt": "2035-01-01T20:00:00"}).status_code == 422
    assert client.patch(course_admin, headers=admin, json={"accessEndsAt": None, "accessDays": 7}).is_success
    token, _ = _seed_community_login(client, db_session, "access_learner")
    learner = {"X-CSRF-Token": token}
    enrol = client.post(base + "/enrol", headers=learner)
    assert enrol.is_success, enrol.text
    assert enrol.json()["accessDeadline"]
    course_view = client.get(base).json()
    assert not course_view["accessExpired"]
    assert course_view["modules"][0]["lessons"][0]["contentText"] == "Private lesson body."
    assert client.post(base + f"/lessons/{lesson}/complete", headers=learner).is_success
    start = client.post(f"{exams}/{first}/start", headers=learner)
    assert start.is_success, start.text

    # Move the first attempt an hour back so it predates the fixed access cut-off.
    now = utc_now()
    attempt_id = start.json()["id"]
    attempt = db_session.get(FinalAttempt, UUID(attempt_id))
    attempt.created_at = now - timedelta(hours=1)
    db_session.commit()
    admin = relog("admin")
    closing = (now - timedelta(minutes=1)).isoformat()
    assert client.patch(course_admin, headers=admin, json={"accessEndsAt": closing, "accessDays": None}).is_success
    learner = relog("user")
    view = client.get(base).json()
    assert view["isEnrolled"] and view["accessExpired"]
    assert view["modules"][0]["lessons"][0]["contentText"] is None
    assert client.get(base + f"/lessons/{lesson}").status_code == 403
    assert client.get(base + f"/modules/{module}/assessments").status_code == 403
    assert client.post(base + f"/lessons/{lesson}/complete", headers=learner).status_code == 403
    assert client.post(base + "/bookings", headers=learner, json={
        "topic": "Help", "requestedStart": (now + timedelta(days=1)).replace(second=0, microsecond=0).isoformat(),
    }).status_code == 403
    assert client.get(base + "/bookings").is_success
    assert client.get(base + "/progress").json()["isCompleted"]
    status = client.get(exams).json()
    assert status["accessExpired"]
    assert next(exam for exam in status["finals"] if exam["id"] == first)["canResume"]
    assert client.post(f"{exams}/{unused}/start", headers=learner).status_code == 403
    resumed = client.post(f"{exams}/{first}/start", headers=learner).json()
    assert resumed["id"] == attempt_id and resumed["expiresAt"] == start.json()["expiresAt"]
    admin = relog("admin")
    assert client.delete(f"{course_admin}/final-assessments/{unused}", headers=admin).is_success
    learner = relog("user")
    index = resumed["questions"][0]["options"].index("Yes")
    passed = client.post(f"{exams}/attempts/{attempt_id}/submit", headers=learner,
                         json={"answers": {"0": index}})
    assert passed.is_success, passed.text
    assert passed.json()["certificate"]
    assert client.get(base + "/certificate/download").is_success

    # Relative access is anchored to the first enrolment, even when it was cancelled.
    admin = relog("admin")
    assert client.patch(course_admin, headers=admin, json={"accessEndsAt": None, "accessDays": 1}).is_success
    enrolment = db_session.get(CourseEnrolment, UUID(enrol.json()["id"]))
    enrolment.enrolled_at = now - timedelta(days=2)
    enrolment.status = "cancelled"
    db_session.commit()
    learner = relog("user")
    assert client.post(base + "/enrol", headers=learner).status_code == 403
    assert client.get(base + "/certificate/download").is_success
