from datetime import timedelta
from uuid import UUID

import pytest

from app.core.config import get_settings
from app.core.security import utc_now
from app.models.assessment import QuizAttempt
from test_stage3d_course_completion_and_analytics import (
    _make_pdf_bytes, _seed_admin_login, _seed_community_login, _seed_student_login,
)


@pytest.fixture
def stage4(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "LOCAL_STORAGE_DIR", str(tmp_path))
    headers = {"X-CSRF-Token": _seed_admin_login(client, db_session, "moduleadmin")}

    def create(url, **body):
        response = client.post("/api/v1/admin/" + url, headers=headers, json=body)
        assert response.is_success, response.text
        return response.json()["id"]

    cat = create("courses/categories", name="Training", slug="training")
    course = create("courses", categoryId=cat, title="Module QA", allowStudents=True, allowCommunityUsers=True)
    assert client.post(f"/api/v1/admin/courses/{course}/publish", headers=headers).is_success
    module = create(f"courses/{course}/modules", title="Unit one", sequenceOrder=1, isPublished=True)
    target = dict(courseId=course, moduleId=module, scope="course", isRequired=True, status="published")
    assignment = create("assessments/assignments", title="Upload work", maxMarks=12,
                        allowedSubmissionTypes=["text", "pdf"], **target)
    create("assessments/assignments", title="Optional work", allowedSubmissionTypes=["text"],
           **{**target, "isRequired": False})
    bank = create("assessments/question-banks", title="Knowledge", courseId=course)
    for i in range(3):
        create(f"assessments/question-banks/{bank}/questions", questionText=f"Item {i}",
               questionType="mcq", options=["Right", "Wrong", "Other"], correctOptionIndex=0)
    spec = dict(title="Module test", questionBankId=bank, questionsToPresent=3, threeQuestionMode=True,
                maxMarks=30, maxAttempts=2, passingPercentage=70, timeLimitMinutes=5, **target)
    quiz = create("assessments/quizzes", **spec)
    return headers, f"/api/v1/courses/{course}", f"/modules/{module}/assessments", assignment, quiz, spec


@pytest.mark.parametrize("role", ["student", "user"])
def test_module_lifecycle(stage4, role, client, db_session):
    headers, base, listing, aid, qid, spec = stage4
    if role == "student":
        token, _ = _seed_student_login(client, db_session, "MOD101", "modulelearner")
    else:
        token, _ = _seed_community_login(client, db_session, "communitylearner")
    headers["X-CSRF-Token"] = token
    assert client.get(base + listing).status_code == 403
    assert client.post(base + "/enrol", headers=headers).is_success
    assert client.get(base + "/progress").json()["totalActivities"] == 2
    upload = f"{base}/assignments/{aid}/submit"
    data = {"submissionType": "pdf"}
    assert client.post(upload, headers=headers, data=data, files={"file": ("bad.mp4", b"x")}).status_code == 400
    pdf = _make_pdf_bytes()
    response = client.post(upload, headers=headers, data=data, files={"file": ("work.pdf", pdf, "application/pdf")})
    assert response.is_success, response.text
    sid = response.json()["id"]
    assert client.get(base + "/progress").json()["progressPercentage"] == 50
    start = f"{base}/quizzes/{qid}/generate"
    assert client.post(start).status_code == 403
    first = client.post(start, headers=headers)
    assert first.is_success, first.text
    assert "correctIndex" not in first.text and "optionMapping" not in first.text
    assert len(first.json()["questions"]) == 3
    assert client.post(start, headers=headers).json()["attemptId"] == first.json()["attemptId"]
    submit = f"{base}/attempts/{first.json()['attemptId']}/submit"
    assert not client.post(submit, headers=headers, json={"answers": {}}).json()["passed"]
    assert client.get(base + "/progress").json()["progressPercentage"] == 50
    second = client.post(start, headers=headers).json()
    answers = {q["questionId"]: next(o["key"] for o in q["options"] if o["text"] == "Right")
               for q in second["questions"]}
    submit = f"{base}/attempts/{second['attemptId']}/submit"
    result = client.post(submit, headers=headers, json={"answers": answers})
    assert result.json()["passed"] and result.json()["score"] == 30
    assert client.post(submit, headers=headers, json={"answers": answers}).status_code == 400
    assert client.post(start, headers=headers).status_code == 409
    progress = client.get(base + "/progress").json()
    assert progress["isCompleted"] and progress["modules"][0]["isCompleted"]
    assert len(client.get(base + listing).json()["quizzes"][0]["attempts"]) == 2
    headers["X-CSRF-Token"] = _seed_admin_login(client, db_session, "modulegrader")
    path = f"/api/v1/admin/assessments/submissions/{sid}"
    assert client.get(path + "/download").content == pdf
    for marks, code in [(13, 400), (9, 200), (10, 200)]:
        review = client.patch(path + "/review", headers=headers,
                              json={"status": "evaluated", "marks": marks, "feedback": "Good"})
        assert review.status_code == code, review.text
    assert len(review.json()["reviewHistory"]) == 2
    assert client.get(base.replace("/courses/", "/admin/courses/") + "/analytics").json()["completedLearners"] == 1
    credentials = (dict(studentIdOrUsername="MOD101", password="StudentPass123") if role == "student"
                   else dict(usernameOrEmail="communitylearner", password="CommunityPass123"))
    login = client.post("/api/v1/auth/login/" + role, json={**credentials, "captchaToken": "treda_verified_token_test"})
    headers["X-CSRF-Token"] = login.json()["csrfToken"]
    saved = next(a for a in client.get(base + listing).json()["assignments"] if a["id"] == aid)
    assert saved["submission"]["marks"] == 10 and saved["submission"]["feedback"] == "Good"
    assert client.post(upload, headers=headers, data={"submissionType": "text", "textContent": "again"}).status_code == 409


def test_module_constraints_and_expiry(stage4, client, db_session):
    headers, base, listing, aid, qid, spec = stage4
    admin = "/api/v1/admin/assessments"
    for invalid in [dict(questionsToPresent=2), dict(moduleId=aid), dict(courseId=aid)]:
        assert client.post(admin + "/quizzes", headers=headers, json={**spec, **invalid}).status_code == 400
    general = {**spec, "questionsToPresent": 2, "threeQuestionMode": False, "isRequired": False}
    assert client.post(admin + "/quizzes", headers=headers, json=general).is_success
    headers["X-CSRF-Token"], _ = _seed_community_login(client, db_session, "timeduser")
    enrol = client.post(base + "/enrol", headers=headers).json()
    start = f"{base}/quizzes/{qid}/generate"
    attempt = client.post(start, headers=headers).json()
    row = db_session.get(QuizAttempt, UUID(attempt["attemptId"]))
    row.expires_at = utc_now() - timedelta(seconds=5)
    db_session.commit()
    submit = f"{base}/attempts/{row.id}/submit"
    assert client.post(submit, headers=headers, json={"answers": {}}).status_code == 400
    assert client.post(start, headers=headers).json()["attemptNumber"] == 2
    assert client.post(f"/api/v1/courses/enrolments/{enrol['id']}/cancel", headers=headers).is_success
    assert client.get(base + listing).status_code == 403
    assert client.post(start, headers=headers).status_code == 403


def test_course_schedule_and_learner_isolation(stage4, client, db_session):
    headers, base, listing, aid, qid, spec = stage4
    admin = "/api/v1/admin/assessments"
    later = (utc_now() + timedelta(hours=1)).isoformat()
    assert client.patch(f"{admin}/assignments/{aid}", headers=headers,
                        json={"status": "scheduled", "publicationAt": later}).is_success
    headers["X-CSRF-Token"], _ = _seed_community_login(client, db_session, "learner_one")
    assert client.post(base + "/enrol", headers=headers).is_success
    work = {"submissionType": "text", "textContent": "My response"}
    assert client.post(f"{base}/assignments/{aid}/submit", headers=headers, data=work).status_code == 400
    first = client.post(f"{base}/quizzes/{qid}/generate", headers=headers).json()
    headers["X-CSRF-Token"], _ = _seed_community_login(client, db_session, "learner_two")
    assert client.post(base + "/enrol", headers=headers).is_success
    assert client.get(base + listing).json()["quizzes"][0]["attempts"] == []
    assert client.post(f"{base}/attempts/{first['attemptId']}/submit",
                       headers=headers, json={"answers": {}}).status_code == 403
    headers["X-CSRF-Token"] = _seed_admin_login(client, db_session, "historyadmin")
    assert client.delete(f"{admin}/quizzes/{qid}", headers=headers).status_code == 409
    assert client.patch(f"{admin}/quizzes/{qid}", headers=headers, json={"maxMarks": 25}).status_code == 409


def test_strict_question_mode_and_optional_submission(stage4, client, db_session):
    headers, base, listing, aid, qid, spec = stage4
    admin = "/api/v1/admin/assessments"
    bank = client.post(admin + "/question-banks", headers=headers, json={"title": "Two choices"}).json()
    path = f"{admin}/question-banks/{bank['id']}/questions"
    for n in range(3):
        question = {"questionType": "mcq", "questionText": f"Item {n}", "options": ["A", "B"]}
        assert client.post(path, headers=headers, json=question).status_code == 422
        assert client.post(path, headers=headers, json={**question, "correctOptionIndex": 1}).is_success
    config = {**spec, "questionBankId": bank["id"], "isRequired": False}
    assert client.post(admin + "/quizzes", headers=headers, json=config).status_code == 400
    assert client.post(admin + "/quizzes", headers=headers,
                       json={**config, "threeQuestionMode": False}).is_success
    headers["X-CSRF-Token"], _ = _seed_community_login(client, db_session, "optionaluser")
    assert client.post(base + "/enrol", headers=headers).is_success
    tasks = client.get(base + listing).json()["assignments"]
    optional = next(a for a in tasks if not a["isRequired"])
    for text in ["Initial", "Revised"]:
        response = client.post(f"{base}/assignments/{optional['id']}/submit", headers=headers,
                               data={"submissionType": "text", "textContent": text})
        assert response.is_success, response.text
    tasks = client.get(base + listing).json()["assignments"]
    assert next(a for a in tasks if not a["isRequired"])["submission"]["text"] == "Revised"
    progress = client.get(base + "/progress").json()
    assert progress["completedActivities"] == 0 and progress["totalActivities"] == 2
