import pytest

from app.services.email_service import EmailDispatchResult, EmailService
from test_stage3d_course_completion_and_analytics import (
    _seed_admin_login, _seed_student_login, _seed_community_login,
)

ME = "/api/v1/auth/me"
VERIFY = "/api/v1/auth/verify-email"


@pytest.mark.parametrize("student", [True, False])
def test_profile_permissions_and_persistence(client, db_session, student):
    if student:
        csrf, uid = _seed_student_login(client, db_session, "MSW_001", "learner")
    else:
        csrf, uid = _seed_community_login(client, db_session, "learner")
    headers = {"X-CSRF-Token": csrf}
    admin_path = f"/api/v1/admin/users/{uid}/profile"
    assert client.get(admin_path).status_code == 403
    assert client.patch(admin_path, headers=headers, json={"name": "Invalid"}).status_code == 403
    assert client.patch(ME, json={"phone": "9876543210"}).status_code == 403
    for bad in ({"role": "admin"}, {"phone": "abcd"}, {"dateOfBirth": "3000-01-01"}):
        assert client.patch(ME, headers=headers, json=bad).status_code == 422
    changes = {"phone": "+91 9876543210", "address": "Bangalore"}
    if student:
        assert client.patch(ME, headers=headers, json={"name": "Invalid"}).status_code == 403
    else:
        changes.update(name="New name", dateOfBirth="2000-01-02", qualification="MSW")
    saved = client.patch(ME, headers=headers, json=changes)
    assert saved.is_success, saved.text
    db_session.expire_all()
    assert changes.items() <= client.get(ME).json()["user"].items()
    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "manager")}
    data = client.get(admin_path).json()
    assert changes.items() <= data["user"].items()
    assert data["history"][0]["actor"] == "learner"
    assert "Bangalore" not in data["history"][0]["details"]
    assert client.patch(admin_path, headers=manager, json={"email": "other@example.com"}).status_code == 422
    correction = {"name": "Corrected Name"}
    if student:
        correction.update(studentId="MSW_002", department="Social Work", dateOfBirth="1999-03-10")
    assert client.patch(admin_path, headers=manager, json=correction).is_success
    assert client.get(admin_path).json()["history"][0]["actor"] == "manager"
    client.cookies.clear()
    db_session.expire_all()
    credentials = ({"studentIdOrUsername": "MSW_002", "password": "StudentPass123"} if student else
                   {"usernameOrEmail": "learner", "password": "CommunityPass123"})
    login = client.post("/api/v1/auth/login/" + ("student" if student else "user"),
                        json={**credentials, "captchaToken": "treda_verified_token_test"})
    assert {**changes, **correction}.items() <= login.json()["user"].items()


def test_email_change(client, db_session, monkeypatch):
    _seed_community_login(client, db_session, "taken")
    csrf, _ = _seed_community_login(client, db_session, "learner")
    headers = {"X-CSRF-Token": csrf}
    sent = []

    async def send(self, *, to_email, full_name, token):
        sent.append((to_email, token))
        return EmailDispatchResult(to_email != "fail@example.org", "console_file", "")

    monkeypatch.setattr(EmailService, "send_verification_email", send)
    assert client.patch(ME, headers=headers, json={"email": "new@example.org"}).status_code == 403

    def change(email):
        return client.patch(ME, headers=headers, json={
            "email": email, "currentPassword": "CommunityPass123", "name": "Updated name"})

    assert change("TAKEN@treda.org").status_code == 409
    assert change("fail@example.org").status_code == 502
    assert client.get(ME).json()["user"]["name"] != "Updated name"
    assert change("first@example.org").is_success
    assert change("second@example.org").is_success
    assert client.get(ME).json()["user"]["email"] == "learner@treda.org"
    assert client.post(VERIFY, json={"token": sent[-2][1]}).status_code == 400
    token = {"token": sent[-1][1]}
    verified = client.post(VERIFY, json=token)
    assert verified.is_success and verified.json().get("user") is None
    assert client.post(VERIFY, json=token).status_code == 400
    db_session.expire_all()
    assert client.get(ME).json()["user"]["email"] == "second@example.org"
    client.cookies.clear()
    assert client.post("/api/v1/auth/login/user", json={
        "usernameOrEmail": "second@example.org", "password": "CommunityPass123",
        "captchaToken": "treda_verified_token_test"}).is_success
