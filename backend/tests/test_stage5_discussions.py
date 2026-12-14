from sqlalchemy import select

from app.models.audit import LmsAuditLog
from test_stage3d_course_completion_and_analytics import (
    _seed_admin_login, _seed_community_login, _seed_student_login,
)


def test_discussion_lifecycle(client, db_session):
    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "forum_admin")}

    def create(path, **payload):
        response = client.post("/api/v1/admin/" + path, headers=manager, json=payload)
        assert response.is_success, response.text
        return response.json()["id"]

    category = create("courses/categories", name="Forum", slug="forum")
    courses = [
        create("courses", categoryId=category, title=title, allowStudents=True, allowCommunityUsers=True)
        for title in ("Forum course", "Other course")
    ]
    for course in courses:
        assert client.post(f"/api/v1/admin/courses/{course}/publish", headers=manager).is_success

    base = f"/api/v1/courses/{courses[0]}"
    path = base + "/discussions"
    other = f"/api/v1/courses/{courses[1]}/discussions"
    admin_path = path.replace("/courses/", "/admin/courses/")
    payload = {"title": " Reflection ", "body": " What did you observe? ", "tag": "Practice"}

    token, _ = _seed_community_login(client, db_session, "forum_author")
    author = {"X-CSRF-Token": token}
    assert client.get(path).status_code == 403
    assert client.post(path, headers=author, json=payload).status_code == 403
    assert client.post(base + "/enrol", headers=author).is_success
    assert client.post(path, json=payload).status_code == 403
    assert client.post(path, headers=author, json={**payload, "body": "  "}).status_code == 422
    response = client.post(path, headers=author, json=payload)
    assert response.status_code == 201, response.text
    thread_id = response.json()["id"]

    token, _ = _seed_student_login(client, db_session, "DISC101", "forum_replier")
    student = {"X-CSRF-Token": token}
    for course in courses:
        assert client.post(f"/api/v1/courses/{course}/enrol", headers=student).is_success
    row, = client.get(path).json()["items"]
    assert row["title"] == "Reflection" and row["body"] == "What did you observe?"
    assert "email" not in row and row["upvotes"] == 0
    assert client.get(other).json()["items"] == []
    assert client.get(other, params={"parentId": thread_id}).status_code == 404
    assert client.post(other + f"/{thread_id}/replies", headers=student, json={"body": "Wrong course"}).status_code == 404
    assert client.get(admin_path).status_code == 403
    assert client.patch(admin_path + "/" + thread_id, headers=student, json={"hidden": True}).status_code == 403

    vote_path = path + f"/{thread_id}/vote"
    for upvoted in (True, True, False, True):
        vote = client.put(vote_path, headers=student, json={"upvoted": upvoted})
        assert vote.json() == {"upvotes": int(upvoted), "upvoted": upvoted}
    reply = client.post(path + f"/{thread_id}/replies", headers=student, json={"body": "My observation"})
    assert reply.status_code == 201, reply.text
    reply_id = reply.json()["id"]
    assert client.post(path + f"/{reply_id}/replies", headers=student, json={"body": "Nested"}).status_code == 404

    login = client.post("/api/v1/auth/login/user", json={
        "usernameOrEmail": "forum_author", "password": "CommunityPass123",
        "captchaToken": "treda_verified_token_test",
    })
    assert login.is_success
    row, = client.get(path).json()["items"]
    assert (row["upvotes"], row["upvoted"], row["replyCount"]) == (1, False, 1)
    assert client.get(path, params={"parentId": thread_id}).json()["items"][0]["body"] == "My observation"

    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "forum_moderator")}
    for post_id in (reply_id, thread_id):
        assert client.patch(admin_path + "/" + post_id, headers=manager, json={"hidden": True}).is_success
    assert client.get(admin_path, params={"parentId": thread_id}).json()["items"][0]["hidden"]
    token, _ = _seed_student_login(client, db_session, "DISC102", "forum_reader")
    reader = {"X-CSRF-Token": token}
    assert client.post(base + "/enrol", headers=reader).is_success
    assert client.get(path).json()["items"] == []
    assert client.get(path, params={"parentId": thread_id}).status_code == 404
    assert client.put(vote_path, headers=reader, json={"upvoted": True}).status_code == 404

    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "forum_restorer")}
    for post_id in (reply_id, thread_id):
        assert client.patch(admin_path + "/" + post_id, headers=manager, json={"hidden": False}).is_success
    assert client.get(admin_path).json()["items"][0]["replyCount"] == 1
    actions = db_session.scalars(select(LmsAuditLog.action).where(LmsAuditLog.entity_type == "course_discussion_post")).all()
    assert sorted(actions) == ["DISCUSSION_HIDDEN"] * 2 + ["DISCUSSION_RESTORED"] * 2
