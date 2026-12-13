from datetime import timedelta
import io
import uuid
import zipfile

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.document_assessment import DocumentAssessmentAttempt, DocumentRereadingCycle
from app.models.progress import DocumentReadingSession
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _make_pdf_bytes(num_pages: int = 2) -> bytes:
    writer = PdfWriter()
    for _ in range(num_pages):
        writer.add_blank_page(width=200, height=200)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _make_docx_bytes(sections: int = 2) -> bytes:
    total_paras = max(1, sections * 8)
    paras = "".join(
        f'<w:p><w:r><w:t>Stage 3C4 paragraph {i}.</w:t></w:r></w:p>'
        for i in range(1, total_paras + 1)
    )
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{paras}</w:body></w:document>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


def _seed_admin_login(client: TestClient, db: Session, username: str) -> str:
    admin = User(
        full_name="Stage 3C.4 Admin",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("AdminPass123"),
        role="admin",
        status="active",
        is_email_verified=True,
    )
    db.add(admin)
    db.flush()
    db.add(AdminProfile(user_id=admin.id, is_super_admin=True, title="Director"))
    db.commit()
    r = client.post(
        "/api/v1/auth/login/admin",
        json={"username": username, "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    )
    assert r.status_code == 200, r.text
    return r.json()["csrfToken"]


def _seed_student_login(client: TestClient, db: Session, student_id: str, username: str) -> tuple[str, str]:
    stu = User(
        full_name=f"Student {student_id}",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("StudentPass123"),
        role="student",
        status="active",
        is_email_verified=True,
    )
    db.add(stu)
    db.flush()
    db.add(StudentProfile(user_id=stu.id, student_id=student_id, programme="MSW"))
    db.commit()
    r = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": student_id, "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert r.status_code == 200, r.text
    return r.json()["csrfToken"], str(stu.id)


def _seed_community_login(client: TestClient, db: Session, username: str) -> tuple[str, str]:
    cu = User(
        full_name=f"Community {username}",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("CommunityPass123"),
        role="user",
        status="active",
        is_email_verified=True,
    )
    db.add(cu)
    db.flush()
    db.add(CommunityUserProfile(user_id=cu.id))
    db.commit()
    r = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": username, "password": "CommunityPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert r.status_code == 200, r.text
    return r.json()["csrfToken"], str(cu.id)


def _assessment_payload(policy: str | None = None) -> dict:
    payload = {
        "title": "Casework Ethics Check",
        "description": "3-question conceptual check",
        "publish": True,
        "questions": [
            {
                "questionText": "Question 1 conceptual focus",
                "options": [{"id": "a", "text": "Correct 1"}, {"id": "b", "text": "Wrong 1B"}, {"id": "c", "text": "Wrong 1C"}],
                "correctOptionId": "a",
                "displayOrder": 1,
            },
            {
                "questionText": "Question 2 conceptual focus",
                "options": [{"id": "a", "text": "Wrong 2A"}, {"id": "b", "text": "Correct 2"}, {"id": "c", "text": "Wrong 2C"}],
                "correctOptionId": "b",
                "displayOrder": 2,
            },
            {
                "questionText": "Question 3 conceptual focus",
                "options": [{"id": "a", "text": "Wrong 3A"}, {"id": "b", "text": "Wrong 3B"}, {"id": "c", "text": "Correct 3"}],
                "correctOptionId": "c",
                "displayOrder": 3,
            },
        ],
    }
    if policy is not None:
        payload["reviewPositionPolicy"] = policy
    return payload


def _advance_doc_session(db: Session, session_id: str, *, heartbeat_ago: int, activity_ago: int = 1) -> None:
    sess = db.get(DocumentReadingSession, uuid.UUID(session_id))
    assert sess is not None
    now = utc_now()
    sess.last_heartbeat_at = now - timedelta(seconds=heartbeat_ago)
    sess.last_activity_at = now - timedelta(seconds=activity_ago)
    db.commit()


def _complete_initial_doc(
    client: TestClient, db: Session, csrf: str, course_id: str, lesson_id: str, material_id: str, pages: int, req_seconds: int
) -> None:
    s = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/start",
        headers={"X-CSRF-Token": csrf},
    ).json()["sessionId"]
    for p in range(1, pages + 1):
        _advance_doc_session(db, s, heartbeat_ago=req_seconds if p == pages else 5, activity_ago=1)
        r = client.post(
            f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/reading/{s}/progress",
            headers={"X-CSRF-Token": csrf},
            json={
                "sequence": p,
                "currentPage": p,
                "totalPages": pages,
                "scrollPercent": 100.0 if p == pages else 50.0,
                "reachedEnd": p == pages,
                "isTabVisible": True,
                "hasRecentActivity": True,
            },
        )
        assert r.status_code == 200, r.text
    comp = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{material_id}/complete",
        headers={"X-CSRF-Token": csrf},
    )
    assert comp.status_code == 200, comp.text


def test_stage3c4_review_policy_validation_and_beginning_rereading_and_audit_history(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c4_admin1")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C4 Cat {suffix}", "slug": f"s3c4-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={"categoryId": cat["id"], "title": f"S3C4 Course {suffix}", "defaultDocReadingSeconds": 20, "allowStudents": True, "allowCommunityUsers": True},
    ).json()
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    mod = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "M1", "isPublished": True},
    ).json()
    les = client.post(
        f"/api/v1/admin/courses/modules/{mod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "L1", "lessonType": "document", "isPublished": True},
    ).json()
    pdf_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "2-Page Policy PDF"},
        files={"file": ("policy.pdf", _make_pdf_bytes(2), "application/pdf")},
    ).json()

    # Invalid policy rejected
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{pdf_mat['id']}/assessment",
            headers={"X-CSRF-Token": admin_csrf},
            json=_assessment_payload(policy="random_page"),
        ).status_code
        == 422
    )

    # Default policy is 'beginning'
    saved = client.put(
        f"/api/v1/admin/courses/materials/{pdf_mat['id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json=_assessment_payload(),
    )
    assert saved.status_code == 200
    assert saved.json()["reviewPositionPolicy"] == "beginning"
    qids = [q["id"] for q in saved.json()["questions"]]

    # Student completes initial reading, then fails Attempt 1 (0/3)
    stu_csrf, stu_id = _seed_student_login(client, db_session, "S3C4_01", "s3c4_stu1")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf})
    _complete_initial_doc(client, db_session, stu_csrf, course["id"], les["id"], pdf_mat["id"], pages=2, req_seconds=20)

    fail1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "b"}, {"questionId": qids[1], "selectedOptionId": "a"}, {"questionId": qids[2], "selectedOptionId": "a"}]},
    )
    assert fail1.status_code == 200
    assert fail1.json()["passed"] is False
    c1 = fail1.json()["triggeredRereadingCycle"]
    assert c1 is not None
    assert c1["cycleNumber"] == 1
    assert c1["failedAttemptNumber"] == 1
    assert c1["startingPage"] == 1
    assert c1["requiredReadingSeconds"] == 20
    assert c1["status"] == "awaiting_rereading"

    # Retake MUST be locked before rereading completion
    locked_submit = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "b"}, {"questionId": qids[2], "selectedOptionId": "c"}]},
    )
    assert locked_submit.status_code == 403

    # Start rereading session 1: hidden tab & 300s inactivity excluded, then 10s active
    rs1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert rs1.status_code == 200
    assert rs1.json()["progress"]["currentPage"] == 1
    assert rs1.json()["progress"]["rereadingRequired"] is True
    rs1_id = rs1.json()["sessionId"]

    _advance_doc_session(db_session, rs1_id, heartbeat_ago=15, activity_ago=1)
    u_hidden = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{rs1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 1, "totalPages": 2, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": False, "hasRecentActivity": False},
    )
    assert u_hidden.json()["accumulatedActiveSeconds"] == 0

    _advance_doc_session(db_session, rs1_id, heartbeat_ago=10, activity_ago=1)
    u1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{rs1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 2, "currentPage": 1, "totalPages": 2, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u1.json()["accumulatedActiveSeconds"] >= 9
    assert u1.json()["retakeUnlocked"] is False
    client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{rs1_id}/end",
        headers={"X-CSRF-Token": stu_csrf},
    )

    # Second session in Cycle 1: reach page 2 with remaining 12s -> Cycle 1 completes & retake unlocks!
    rs2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    )
    rs2_id = rs2.json()["sessionId"]
    _advance_doc_session(db_session, rs2_id, heartbeat_ago=12, activity_ago=1)
    u2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{rs2_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u2.status_code == 200
    assert u2.json()["retakeUnlocked"] is True
    assert u2.json()["rereadingStatus"] == "completed"

    # Attempt 2 fails again (1/3) -> creates Cycle 2, Cycle 1 becomes 'consumed'
    fail2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "a"}, {"questionId": qids[2], "selectedOptionId": "a"}]},
    )
    assert fail2.status_code == 200
    assert fail2.json()["attemptNumber"] == 2
    assert fail2.json()["unlockedByCycleId"] == c1["id"]
    c2 = fail2.json()["triggeredRereadingCycle"]
    assert c2["cycleNumber"] == 2
    assert c2["failedAttemptNumber"] == 2

    # Retake locked again until Cycle 2 completed
    assert (
        client.post(
            f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/assessment/submit",
            headers={"X-CSRF-Token": stu_csrf},
            json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "b"}, {"questionId": qids[2], "selectedOptionId": "c"}]},
        ).status_code
        == 403
    )

    # Complete Cycle 2, then pass Attempt 3 (2/3)
    rs3 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()["sessionId"]
    _advance_doc_session(db_session, rs3, heartbeat_ago=22, activity_ago=1)
    u_c2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{rs3}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u_c2.json()["retakeUnlocked"] is True

    pass3 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "b"}, {"questionId": qids[2], "selectedOptionId": "a"}]},
    )
    assert pass3.status_code == 200
    assert pass3.json()["passed"] is True
    assert pass3.json()["attemptNumber"] == 3
    assert pass3.json()["unlockedByCycleId"] == c2["id"]

    # Learner cannot access Admin history endpoint
    assert (
        client.get(
            f"/api/v1/admin/courses/materials/{pdf_mat['id']}/assessment/learners/{stu_id}/history"
        ).status_code
        == 403
    )

    # Admin inspects full chronological history: 1 completion, 3 attempts, 2 cycles with session details
    admin_csrf2 = _seed_admin_login(client, db_session, "s3c4_admin1b")
    hist = client.get(
        f"/api/v1/admin/courses/materials/{pdf_mat['id']}/assessment/learners/{stu_id}/history"
    )
    assert hist.status_code == 200, hist.text
    h = hist.json()
    assert h["currentStatus"] == "passed"
    assert len(h["completions"]) == 1
    assert len(h["attempts"]) == 3
    assert len(h["rereadingCycles"]) == 2
    assert h["rereadingCycles"][0]["sessionsCount"] == 2
    assert h["rereadingCycles"][0]["accumulatedActiveSeconds"] >= 20
    assert h["rereadingCycles"][0]["elapsedWallSeconds"] >= 0
    assert h["rereadingCycles"][1]["failedAttemptNumber"] == 2
    assert h["attempts"][2]["unlockedByCycleNumber"] == 2


def test_stage3c4_previous_position_docx_and_replacement_invalidation(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c4_admin2")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C4 Cat2 {suffix}", "slug": f"s3c4b-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={"categoryId": cat["id"], "title": f"S3C4 DOCX {suffix}", "defaultDocReadingSeconds": 15, "allowCommunityUsers": True},
    ).json()
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    mod = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "M1", "isPublished": True},
    ).json()
    les = client.post(
        f"/api/v1/admin/courses/modules/{mod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "L1", "lessonType": "document", "isPublished": True},
    ).json()
    docx_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "2-Section Policy DOCX"},
        files={"file": ("doc.docx", _make_docx_bytes(2), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    ).json()

    saved = client.put(
        f"/api/v1/admin/courses/materials/{docx_mat['id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json=_assessment_payload(policy="previous_position"),
    ).json()
    assert saved["reviewPositionPolicy"] == "previous_position"
    qids = [q["id"] for q in saved["questions"]]

    cu_csrf, cu_id = _seed_community_login(client, db_session, "s3c4_comm1")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": cu_csrf})
    _complete_initial_doc(client, db_session, cu_csrf, course["id"], les["id"], docx_mat["id"], pages=2, req_seconds=15)

    # Community user fails Attempt 1 -> Cycle 1 restores previous valid section (2) but requires full 15s and end confirmation again
    fail1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": cu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "b"}, {"questionId": qids[1], "selectedOptionId": "a"}, {"questionId": qids[2], "selectedOptionId": "a"}]},
    )
    assert fail1.status_code == 200
    c1 = fail1.json()["triggeredRereadingCycle"]
    assert c1["reviewPositionPolicy"] == "previous_position"
    assert c1["startingPage"] == 2
    assert c1["reachedEnd"] is False
    assert c1["accumulatedActiveSeconds"] == 0

    # Admin replaces DOCX -> v1 cycle is invalidated for v2, history preserved!
    admin_csrf2 = _seed_admin_login(client, db_session, "s3c4_admin2b")
    rep = client.post(
        f"/api/v1/admin/courses/materials/{docx_mat['id']}/replace",
        headers={"X-CSRF-Token": admin_csrf2},
        files={"file": ("doc_v2.docx", _make_docx_bytes(2), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert rep.status_code == 200
    assert rep.json()["contentVersion"] == 2

    hist = client.get(
        f"/api/v1/admin/courses/materials/{docx_mat['id']}/assessment/learners/{cu_id}/history"
    ).json()
    assert hist["currentContentVersion"] == 2
    assert hist["currentStatus"] == "invalidated"
    assert hist["rereadingCycles"][0]["status"] == "invalidated"
    assert len(hist["attempts"]) == 1
