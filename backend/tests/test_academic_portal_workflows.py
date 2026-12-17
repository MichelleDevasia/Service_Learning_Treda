import json
from datetime import timedelta
from uuid import uuid4

from app.core.config import get_settings
from app.models.user import utc_now
from test_stage3d_course_completion_and_analytics import (
    _seed_admin_login,
    _seed_community_login,
    _seed_student_login,
)

ACADEMIC = "/api/v1/admin/academic"


def token(response):
    assert response.is_success, response.text
    return {"X-CSRF-Token": response.json()["csrfToken"]}


def login_admin(client, username):
    return token(client.post("/api/v1/auth/login/admin", json={
        "username": username, "password": "AdminPass123", "captchaToken": "treda_admin_verified_test",
    }))


def login_student(client, student_id):
    return token(client.post("/api/v1/auth/login/student", json={
        "studentIdOrUsername": student_id, "password": "StudentPass123", "captchaToken": "treda_verified_token_test",
    }))


def create(client, path, headers, data):
    response = client.post(path, headers=headers, json=data)
    assert response.is_success, response.text
    return response.json()


def test_publication_draft_publish_download_replace_and_unpublish(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()
    admin_path = "/api/v1/admin/publications"
    student_path = "/api/v1/student/publications"
    admin = {"X-CSRF-Token": _seed_admin_login(client, db_session, "publications_admin")}
    data = {"kind": "Journal", "title": "Field Research", "description": "Initial abstract", "issue": "Volume 1"}
    pdf = b"%PDF-1.4\nTREDA journal test"
    assert client.post(admin_path, data={"data": json.dumps(data)}).status_code == 403
    assert client.post(admin_path, headers=admin, data={"data": json.dumps({**data, "title": " "})}).status_code == 422
    response = client.post(admin_path, headers=admin, data={"data": json.dumps(data)},
                           files={"file": ("field-research.pdf", pdf, "application/pdf")})
    assert response.status_code == 201, response.text
    draft = response.json()
    assert draft["published_at"] is None
    edit_path = admin_path + "/" + draft["id"]
    download_path = student_path + "/" + draft["id"] + "/download"
    assert client.get(student_path).status_code == 403
    _seed_student_login(client, db_session, "PUB101", "publications_student")
    assert client.get(student_path).json() == []
    assert client.get(download_path).status_code == 404
    assert client.get(admin_path).status_code == 403

    admin = login_admin(client, "publications_admin")
    data.update(published=True, description="Published abstract")
    assert client.put(edit_path, headers=admin, data={"data": json.dumps(data)},
                      files={"file": ("invalid.pdf", b"invalid", "application/pdf")}).status_code == 400
    assert client.put(edit_path, headers=admin, data={"data": json.dumps(data)}).is_success
    login_student(client, "PUB101")
    assert client.get(student_path).json()[0]["description"] == "Published abstract"
    response = client.get(download_path)
    assert response.content == pdf
    assert "field-research.pdf" in response.headers["content-disposition"]

    admin = login_admin(client, "publications_admin")
    new_pdf = b"%PDF-1.4\nRevised issue test"
    assert client.put(edit_path, headers=admin, data={"data": json.dumps(data)},
                      files={"file": ("revised.pdf", new_pdf, "application/pdf")}).is_success
    assert len(list((tmp_path / "publications").iterdir())) == 1
    login_student(client, "PUB101")
    assert client.get(download_path).content == new_pdf

    admin = login_admin(client, "publications_admin")
    assert client.put(edit_path, headers=admin, data={"data": json.dumps({**data, "published": False})}).is_success
    login_student(client, "PUB101")
    assert client.get(download_path).status_code == 404
    assert client.get(student_path).json() == []


def test_subject_material_submission_and_discussion_workflows(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()
    admin = {"X-CSRF-Token": _seed_admin_login(client, db_session, "academic_workflow_admin")}
    programme = create(client, ACADEMIC + "/programmes", admin, {
        "code": "WORK", "name": "Workflow Programme", "totalSemesters": 1, "autoCreateSemesters": True,
    })
    semester = client.get(ACADEMIC + f"/programmes/{programme['id']}/semesters").json()[0]
    semester_path = ACADEMIC + f"/semesters/{semester['id']}"
    subject = create(client, ACADEMIC + "/subjects", admin, {
        "code": "WORK01", "name": "Fieldwork", "credits": 2, "hours": 20, "mindMapTopics": ["Observation"],
    })
    create(client, semester_path + "/subjects", admin, {"subjectId": subject["id"]})
    year = create(client, ACADEMIC + "/years", admin, {"label": "Workflow cohort"})
    other_year = create(client, ACADEMIC + "/years", admin, {"label": "Other workflow cohort"})
    subject_admin = ACADEMIC + "/subjects/" + subject["id"]
    create(client, subject_admin + "/chapters", admin, {
        "chapterNumber": 1, "title": "Practical observation", "topics": ["Taking notes"], "recommendedHours": 3,
    })
    pdf = b"%PDF-1.4\nAcademic workflow test"
    files = {"file": ("learning-material.pdf", pdf, "application/pdf")}
    ids = {}
    for folder in ("syllabus", "pyq"):
        response = client.post(subject_admin + "/materials/upload", headers=admin, files=files,
                               data={"folder": folder, "title": "Official curriculum" if folder == "syllabus" else "December paper"})
        assert response.is_success, response.text
        assert response.json()["materialType"] == folder
        ids[folder] = response.json()["id"]

    assessments = "/api/v1/admin/assessments"
    target = {"programmeId": programme["id"], "semesterId": semester["id"], "subjectId": subject["id"], "scope": "academic"}
    assignment = create(client, assessments + "/assignments", admin, {
        **target, "title": "Fieldwork report", "deadlineAt": (utc_now() + timedelta(days=2)).isoformat(),
        "maxMarks": 20, "allowedSubmissionTypes": ["pdf"], "status": "published",
    })

    _, student_id = _seed_student_login(client, db_session, "WORK1", "academic_workflow_one")
    _, peer_id = _seed_student_login(client, db_session, "WORK2", "academic_workflow_two")
    _, other_id = _seed_student_login(client, db_session, "WORK3", "academic_workflow_three")
    admin = login_admin(client, "academic_workflow_admin")
    for learner, cohort in ((student_id, year), (peer_id, year), (other_id, other_year)):
        create(client, ACADEMIC + "/enrolments", admin, {
            "studentUserId": learner, "programmeId": programme["id"],
            "academicYearId": cohort["id"], "currentSemesterId": semester["id"],
        })
    subject_student = "/api/v1/student/academic/subjects/" + subject["id"]
    forum = subject_student + "/discussions"

    student = login_student(client, "WORK1")
    view = client.get(subject_student).json()
    assert view["subject"]["mindMapTopics"] == ["Observation"]
    assert view["chapters"][0]["topics"] == ["Taking notes"]
    assert {row["materialType"] for row in view["materials"]} == {"syllabus", "pyq"}
    for material_id in ids.values():
        assert client.get(f"/api/v1/student/academic/materials/{material_id}/download").content == pdf

    result = client.post(f"/api/v1/student/assessments/assignments/{assignment['id']}/submit",
                         headers=student, data={"submissionType": "pdf"}, files=files)
    assert result.is_success, result.text
    submission = result.json()
    download = f"/api/v1/student/assessments/submissions/{submission['id']}/download"
    assert client.get(download).content == pdf

    post_data = {"title": "Observation notes", "body": "How should we structure our notes?"}
    assert client.post(forum, json=post_data).status_code == 403
    question = create(client, forum, student, post_data)
    assert client.get(f"/api/v1/student/academic/subjects/{uuid4()}/discussions").status_code == 404
    peer = login_student(client, "WORK2")
    assert client.get(download).status_code == 404
    assert client.get(forum).json()["items"][0]["id"] == question["id"]
    reply_path = forum + "/" + question["id"] + "/replies"
    reply = create(client, reply_path, peer, {"body": "Try using one heading for each activity."})
    assert client.get(forum + "?parentId=" + question["id"]).json()["items"][0]["id"] == reply["id"]
    third = login_student(client, "WORK3")
    assert client.get(forum).json()["items"] == []
    assert client.post(reply_path, headers=third, json={"body": "Wrong cohort"}).status_code == 404
    _seed_community_login(client, db_session, "academic_workflow_community")
    assert client.get(forum).status_code == 403

    admin = login_admin(client, "academic_workflow_admin")
    moderation = semester_path + f"/years/{year['id']}/subjects/{subject['id']}/discussions"
    other_moderation = moderation.replace(year["id"], other_year["id"])
    hide = "/" + question["id"]
    assert client.patch(other_moderation + hide, headers=admin, json={"hidden": True}).status_code == 404
    assert client.patch(moderation + hide, headers=admin, json={"hidden": True}).is_success
    login_student(client, "WORK1")
    assert client.get(forum).json()["items"] == []
    admin = login_admin(client, "academic_workflow_admin")
    assert client.patch(moderation + hide, headers=admin, json={"hidden": False}).is_success
    login_student(client, "WORK1")
    assert client.get(forum).json()["items"][0]["replyCount"] == 1
