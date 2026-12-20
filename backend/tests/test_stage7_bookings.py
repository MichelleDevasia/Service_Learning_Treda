from datetime import timedelta

from sqlalchemy import select

from app.models.audit import LmsAuditLog
from app.models.user import utc_now
from test_stage3d_course_completion_and_analytics import (
    _seed_admin_login, _seed_community_login, _seed_student_login,
)


def test_course_booking_lifecycle(client, db_session):
    admin = {"X-CSRF-Token": _seed_admin_login(client, db_session, "booking_admin")}

    def create(path, data):
        response = client.post("/api/v1/admin/" + path, headers=admin, json=data)
        assert response.is_success, response.text
        return response.json()["id"]

    category = create("courses/categories", {"name": "Consultations", "slug": "consultations"})
    course_ids = [
        create("courses", {"title": title, "categoryId": category, "allowStudents": True, "allowCommunityUsers": True})
        for title in ("Course with bookings", "Second course")
    ]
    for course in course_ids:
        assert client.post(f"/api/v1/admin/courses/{course}/publish", headers=admin).is_success

    base, other = [f"/api/v1/courses/{course}" for course in course_ids]
    path = base + "/bookings"
    admin_path = "/api/v1/admin/bookings"
    tomorrow = (utc_now() + timedelta(days=1)).replace(second=0, microsecond=0)
    request = {"topic": "Review coursework", "details": "Discuss the first module", "requestedStart": tomorrow.isoformat()}
    trainer = {"trainerName": "Trainer A", "trainerEmail": "Trainer@treda.org", "meetingUrl": "https://meet.google.com/abc-defg-hij"}

    def learner_login(role, username):
        data = ({"studentIdOrUsername": "BOOK101", "password": "StudentPass123"} if role == "student"
                else {"usernameOrEmail": username, "password": "CommunityPass123"})
        response = client.post("/api/v1/auth/login/" + role,
                               json={**data, "captchaToken": "treda_verified_token_test"})
        assert response.is_success, response.text
        return {"X-CSRF-Token": response.json()["csrfToken"]}

    def manager_login():
        response = client.post("/api/v1/auth/login/admin", json={
            "username": "booking_admin", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test",
        })
        assert response.is_success, response.text
        return {"X-CSRF-Token": response.json()["csrfToken"]}

    token, _ = _seed_student_login(client, db_session, "BOOK101", "booking_student")
    student = {"X-CSRF-Token": token}
    assert client.get(path).status_code == 403
    assert client.post(path, headers=student, json=request).status_code == 403
    for target in (base, other):
        assert client.post(target + "/enrol", headers=student).is_success
    assert client.post(path, json=request).status_code == 403
    assert client.post(path, headers=student, json={**request, "requestedStart": "2020-01-01T10:00:00Z"}).status_code == 422
    assert client.post(path, headers=student, json={**request, "requestedStart": "2035-01-01T10:00:00"}).status_code == 422
    first = client.post(path, headers=student, json=request)
    assert first.status_code == 201, first.text
    first_id = first.json()["id"]
    assert client.post(path, headers=student, json=request).status_code == 409
    same_learner = client.post(other + "/bookings", headers=student, json=request).json()["id"]

    token, _ = _seed_community_login(client, db_session, "booking_community")
    community = {"X-CSRF-Token": token}
    assert client.post(other + "/enrol", headers=community).is_success
    assert client.get(other + "/bookings").json()["items"] == []
    assert client.get(admin_path).status_code == 403
    assert client.post(other + f"/bookings/{same_learner}/decision", headers=community,
                       json={"action": "cancel"}).status_code == 404
    second = client.post(other + "/bookings", headers=community, json={**request, "topic": "Community consultation"}).json()["id"]

    admin = manager_login()
    assert client.get(admin_path, params={"status": "pending", "search": "Coursework"}).json()["totalCount"] == 2
    first_schedule = f"{admin_path}/{first_id}/schedule"
    confirm = {**trainer, "action": "confirm", "start": tomorrow.isoformat()}
    assert client.post(first_schedule, headers=admin, json={**confirm, "meetingUrl": "https://zoom.us.example.org/j/123"}).status_code == 422
    outcome = client.post(first_schedule, headers=admin, json=confirm)
    assert outcome.is_success, outcome.text
    assert outcome.json()["status"] == "confirmed"
    assert client.post(f"{admin_path}/{same_learner}/schedule", headers=admin,
                       json={**confirm, "trainerEmail": "different@treda.org"}).status_code == 409
    second_schedule = f"{admin_path}/{second}/schedule"
    overlap = (tomorrow + timedelta(minutes=15)).isoformat()
    assert client.post(second_schedule, headers=admin,
                       json={**confirm, "action": "propose", "start": overlap}).status_code == 409
    later = (tomorrow + timedelta(minutes=30)).isoformat()
    assert client.post(second_schedule, headers=admin, json={**confirm, "start": later}).status_code == 409
    proposed = client.post(second_schedule, headers=admin, json={**confirm, "action": "propose", "start": later})
    assert proposed.is_success, proposed.text
    assert proposed.json()["status"] == "proposed"

    community = learner_login("user", "booking_community")
    booking, = client.get(other + "/bookings").json()["items"]
    assert booking["status"] == "proposed" and booking["meetingUrl"] is None and "trainerEmail" not in booking
    second_decision = other + f"/bookings/{second}/decision"
    assert client.post(second_decision, headers=community, json={"action": "decline_time", "expectedProposal": booking["history"][-1]["at"]}).json()["status"] == "pending"

    admin = manager_login()
    reproposed = client.post(second_schedule, headers=admin, json={**confirm, "action": "propose", "start": later})
    assert reproposed.is_success
    current_proposal = reproposed.json()["history"][-1]["at"]
    declined = client.post(f"{admin_path}/{same_learner}/decision", headers=admin,
                           json={"action": "decline", "note": "Please keep the first booking."})
    assert declined.json()["status"] == "declined"

    community = learner_login("user", "booking_community")
    assert client.post(second_decision, headers=community, json={
        "action": "accept", "expectedProposal": booking["history"][-1]["at"],
    }).status_code == 409
    accepted = client.post(second_decision, headers=community, json={"action": "accept", "expectedProposal": current_proposal})
    assert accepted.is_success, accepted.text
    assert accepted.json()["meetingUrl"] == trainer["meetingUrl"]
    assert [h["action"] for h in accepted.json()["history"]] == [
        "requested", "admin_proposed", "learner_declined_time", "admin_proposed", "learner_accepted",
    ]
    community = learner_login("user", "booking_community")
    assert client.get(other + "/bookings").json()["items"][0]["status"] == "confirmed"
    cancelled = client.post(second_decision, headers=community, json={"action": "cancel"})
    assert cancelled.json()["status"] == "cancelled" and cancelled.json()["meetingUrl"] is None
    assert client.post(second_decision, headers=community, json={"action": "accept"}).status_code == 409
    student = learner_login("student", "booking_student")
    assert client.get(path).json()["items"][0]["status"] == "confirmed"
    actions = db_session.scalars(select(LmsAuditLog.action).where(LmsAuditLog.entity_type == "course_booking")).all()
    assert "BOOKING_LEARNER_ACCEPTED" in actions and "BOOKING_ADMIN_DECLINED" in actions
