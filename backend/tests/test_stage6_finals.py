from io import BytesIO
from uuid import UUID, uuid4

import pytest
from pypdf import PdfReader

from test_stage3d_course_completion_and_analytics import _seed_community_login, _seed_student_login
from test_stage4_module_assessments import stage4


@pytest.mark.parametrize("role", ["student", "user"])
def test_final_to_certificate(stage4, client, db_session, role):
    admin, base, listing, assignment_id, quiz_id, quiz_spec = stage4
    admin_cookies = dict(client.cookies)
    optional = client.post("/api/v1/admin/assessments/quizzes", headers=admin,
                           json={**quiz_spec, "title": "Optional practice", "isRequired": False})
    assert optional.is_success, optional.text
    optional_id = optional.json()["id"]
    path = base + "/final-assessments"
    admin_path = path.replace("/courses/", "/admin/courses/")
    certificate_path = base + "/certificate"
    spec = {
        "title": "Course final",
        "questionCount": 1,
        "passingPercentage": 70,
        "minutes": 15,
        "published": True,
        "questions": [{"prompt": "Final bank question", "options": ["Correct", "Incorrect"], "correctIndex": 0}],
    }
    bad = client.post(admin_path, headers=admin, json={**spec, "questionCount": 2})
    assert bad.status_code == 422
    finals = []
    for title in ("Part One", "Part Two"):
        created = client.post(admin_path, headers=admin, json={**spec, "title": title})
        assert created.status_code == 201, created.text
        finals.append(created.json()["id"])

    if role == "student":
        token, _ = _seed_student_login(client, db_session, "FINAL101", "finallearner")
    else:
        token, _ = _seed_community_login(client, db_session, "finallearner")
    headers = {"X-CSRF-Token": token}
    assert client.get(path).status_code == 403
    assert client.get(admin_path).status_code == 403
    assert client.post(base + "/enrol", headers=headers).is_success
    quizzes = client.get(base + listing).json()["quizzes"]
    assert next(q for q in quizzes if q["id"] == optional_id)["isRequired"] is False
    # Leave practice untouched for the student and fail it for the community learner.
    if role == "user":
        practice = client.post(f"{base}/quizzes/{optional_id}/generate", headers=headers).json()
        failed = client.post(f"{base}/attempts/{practice['attemptId']}/submit", headers=headers,
                             json={"answers": {}})
        assert failed.json()["passed"] is False
    before = client.get(path).json()
    assert all("Optional practice" not in item for item in before["pending"])
    assert any("submit Upload work" in item for item in before["pending"])
    assert any("pass Module test" in item for item in before["pending"])
    assert client.post(f"{path}/{finals[0]}/start", headers=headers).status_code == 403
    assert client.get(certificate_path + "/download").status_code == 404
    assert client.post(certificate_path, headers=headers).status_code == 409

    work = client.post(f"{base}/assignments/{assignment_id}/submit", headers=headers,
                       data={"submissionType": "text", "textContent": "Assignment work"})
    assert work.is_success, work.text
    assert client.post(f"{path}/{finals[0]}/start", headers=headers).status_code == 403
    quiz = client.post(f"{base}/quizzes/{quiz_id}/generate", headers=headers).json()
    answers = {q["questionId"]: next(o["key"] for o in q["options"] if o["text"] == "Right") for q in quiz["questions"]}
    graded = client.post(f"{base}/attempts/{quiz['attemptId']}/submit", headers=headers, json={"answers": answers})
    assert graded.json()["passed"]
    assert client.get(base + "/progress").json()["isCompleted"]
    assert client.get(path).json()["courseworkPending"] == []

    start = f"{path}/{finals[0]}/start"
    assert client.post(start).status_code == 403
    initial = client.post(start, headers=headers)
    assert initial.is_success, initial.text
    attempt = initial.json()
    assert attempt["questions"][0]["prompt"] == "Final bank question" and "correctIndex" not in initial.text
    incident_url = f"{path}/attempts/{attempt['id']}/incidents"
    incident = {"eventId": str(uuid4()), "kind": "clipboard"}
    for _ in range(2):
        assert client.post(incident_url, headers=headers, json=incident).json() == {"incidentCount": 1, "status": "in_progress"}
    resumed = client.post(start, headers=headers).json()
    assert resumed["id"] == attempt["id"] and resumed["incidentCount"] == 1
    assert resumed["expiresAt"] == attempt["expiresAt"]
    second = client.post(incident_url, headers=headers, json={"eventId": str(uuid4()), "kind": "tab_hidden"})
    assert second.json() == {"incidentCount": 2, "status": "invalidated"}
    assert client.post(f"{path}/attempts/{attempt['id']}/submit", headers=headers, json={"answers": {}}).status_code == 409

    def submit(exam_id, choice):
        retake = client.post(f"{path}/{exam_id}/start", headers=headers).json()
        assert retake["id"] != attempt["id"]
        answer = retake["questions"][0]["options"].index(choice)
        return client.post(f"{path}/attempts/{retake['id']}/submit", headers=headers, json={"answers": {"0": answer}})

    assert submit(finals[0], "Incorrect").json()["status"] == "failed"
    assert submit(finals[0], "Correct").json() == {"status": "passed", "percentage": 100, "certificate": None}
    assert client.get(path).json()["pending"] == ["Pass final assessment: Part Two"]
    qualified = submit(finals[1], "Correct")
    assert qualified.is_success, qualified.text
    cert = qualified.json()["certificate"]
    assert cert["courseTitle"] == "Module QA"
    assert client.get("/api/v1/certificates").json()[0]["id"] == cert["id"]
    assert client.post(certificate_path, headers=headers).json()["id"] == cert["id"]
    pdf = client.get(certificate_path + "/download")
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"
    assert cert["id"] in PdfReader(BytesIO(pdf.content)).pages[0].extract_text()

    # A template assigned after completion should provide a second presentation
    # of the same award, with the earlier default still available.
    from test_stage3d_course_completion_and_analytics import _make_pdf_bytes
    learner_cookies = dict(client.cookies)
    client.cookies.clear()
    client.cookies.update(admin_cookies)
    template = client.post("/api/v1/admin/certificate-templates", headers=admin, data={"name":"Late design"},
                           files={"file":("new.pdf",_make_pdf_bytes())}).json()
    settings = admin_path.removesuffix("/final-assessments") + "/certificate-settings"
    layout = template["fields"] + [dict(kind="text",text="Custom award",x=.1,y=.25,w=.8,h=.05)]
    saved = client.put(settings, headers=admin, json=dict(versionId=template["versionId"],revision=None,
                                                        override={"fields":layout}))
    assert saved.is_success, saved.text
    client.cookies.clear()
    client.cookies.update(learner_cookies)
    assert client.get("/api/v1/certificates").json()[0]["hasOriginal"]
    updated = client.get(certificate_path + "/download")
    assert updated.is_success
    page = PdfReader(BytesIO(updated.content)).pages[0]
    assert "Custom award" in page.extract_text() and cert["id"] in page.extract_text()
    assert cert["learnerName"] in page.extract_text() and cert["courseTitle"] in page.extract_text()
    assert client.get(certificate_path + "/download").content == updated.content
    original = client.get(certificate_path + "/download?original=true")
    assert PdfReader(BytesIO(original.content)).pages[0].extract_text() == PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    gallery = client.get("/api/v1/certificates").json()
    assert len(gallery)==1 and gallery[0]["hasOriginal"] and gallery[0]["id"]==cert["id"]

    token, _ = _seed_community_login(client, db_session, "other_final_learner")
    other = {"X-CSRF-Token": token}
    assert client.post(base + "/enrol", headers=other).is_success
    assert client.get(certificate_path + "/download").status_code == 404
    assert client.get(certificate_path + "/download?original=true").status_code == 404
    assert client.post(incident_url, headers=other, json=incident).status_code == 404
    assert client.get("/api/v1/certificates").json() == []
    client.cookies.clear()
    assert client.get(f"/api/v1/certificates/{cert['id']}/verify").json() == {k: v for k, v in cert.items() if k != "learnerName"}
    assert client.get(f"/api/v1/certificates/{uuid4()}/verify").status_code == 404

    from test_stage3d_course_completion_and_analytics import _seed_admin_login

    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "final_archiver")}
    used = admin_path + "/" + finals[0]
    assert client.delete(used, headers=manager).status_code == 409
    assert client.post(used + "/archive", headers=manager).json() == {"archived": True}
    assert client.get(used + "/attempts").json()["items"]
    archived = next(row for row in client.get(admin_path).json() if row["id"] == finals[0])
    assert archived["hasAttempts"] and not archived["published"]
    assert client.get(f"/api/v1/certificates/{cert['id']}/verify").json() == {k: v for k, v in cert.items() if k != "learnerName"}


@pytest.mark.parametrize("extension", ["txt", "pdf"])
def test_upload_final_question_bank(stage4, client, db_session, extension):
    from reportlab.pdfgen import canvas

    admin, base, *_ = stage4
    path = base.replace("/courses/", "/admin/courses/") + "/final-assessments"
    upload = path + "/question-bank/import"
    source = """1. Which is right?
A. Incorrect
B. Correct
2. Which needs review?
A. First
B. Second
3. Too few options?
A. Only
ANSWER KEY
1. B"""
    if extension == "pdf":
        output = BytesIO()
        pdf = canvas.Canvas(output)
        text = pdf.beginText(50, 750)
        text.textLines(source)
        pdf.drawText(text)
        pdf.save()
        content = output.getvalue()
    else:
        content = source.encode()
    files = {"file": ("final." + extension, content)}
    assert client.post(upload, files=files).status_code == 403
    assert client.post(upload, headers=admin, files={"file": ("bad.docx", b"contents")}).status_code == 400
    assert client.post(upload, headers=admin, files={"file": ("broken.pdf", b"not a pdf")}).status_code == 400
    result = client.post(upload, headers=admin, files=files)
    assert result.is_success, result.text
    preview = result.json()
    assert preview["detected"] == 3
    assert preview["questions"][0]["correctIndex"] == 1
    assert preview["questions"][1]["correctIndex"] is None
    assert preview["skipped"][0]["number"] == 3
    assert client.get(path).json() == []
    spec = {"title": "Imported final", "published": True, "questionCount": 2, "passingPercentage": 70,
            "minutes": 15, "questions": preview["questions"]}
    assert client.post(path, headers=admin, json=spec).status_code == 422
    spec["questions"][1]["correctIndex"] = 0
    created = client.post(path, headers=admin, json=spec)
    assert created.status_code == 201, created.text
    assert client.get(path).json()[0]["questions"] == spec["questions"]
    token, _ = _seed_community_login(client, db_session, "final_import_learner")
    assert client.post(upload, headers={"X-CSRF-Token": token}, files=files).status_code == 403


def test_delete_unused_final(stage4, client, db_session):
    from app.models.final_exam import FinalQuestionBank

    admin, base, *_ = stage4
    path = base.replace("/courses/", "/admin/courses/") + "/final-assessments"
    spec = {"title": "Draft final", "published": False, "questionCount": 1, "passingPercentage": 70,
            "minutes": 15, "questions": [{"prompt": "Choose yes", "options": ["Yes", "No"], "correctIndex": 0}]}
    created = client.post(path, headers=admin, json=spec)
    assert created.status_code == 201, created.text
    final_id = created.json()["id"]
    assert client.delete(path + "/" + final_id).status_code == 403
    assert client.delete(path + "/" + final_id, headers=admin).json() == {"deleted": True}
    assert client.get(path).json() == []
    db_session.expire_all()
    assert db_session.get(FinalQuestionBank, UUID(final_id)) is None
