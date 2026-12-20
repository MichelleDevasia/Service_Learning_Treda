from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.academic import LearningMaterial
from app.models.course import CourseCategory
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _seed_admin_and_login(client: TestClient, db: Session, username: str = "crs_admin") -> str:
    admin = User(
        full_name="Course Admin",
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

    resp = client.post(
        "/api/v1/auth/login/admin",
        json={
            "username": username,
            "password": "AdminPass123",
            "captchaToken": "treda_admin_verified_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["csrfToken"]


def _seed_student_and_login(client: TestClient, db: Session, username: str = "crs_stu") -> str:
    stu = User(
        full_name="Course Student",
        email=f"{username}@treda.org",
        username=username,
        password_hash=hash_password("StudentPass123"),
        role="student",
        status="active",
        is_email_verified=True,
    )
    db.add(stu)
    db.flush()
    db.add(StudentProfile(user_id=stu.id, student_id="MSW-CRS-001", programme="MSW"))
    db.commit()

    resp = client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "MSW-CRS-001",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["csrfToken"]


def _seed_community_and_login(client: TestClient, db: Session, username: str = "crs_comm") -> str:
    user = User(
        full_name="Course Community User",
        email=f"{username}@example.org",
        username=username,
        password_hash=hash_password("LearnerPass123"),
        role="user",
        status="active",
        is_email_verified=True,
    )
    db.add(user)
    db.flush()
    db.add(CommunityUserProfile(user_id=user.id))
    db.commit()

    resp = client.post(
        "/api/v1/auth/login/user",
        json={
            "usernameOrEmail": username,
            "password": "LearnerPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["csrfToken"]


def test_stage2_module_lesson_material_crud_reorder_publication_and_learner_access(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_and_login(client, db_session)
    cat = CourseCategory(name="Clinical Psychology", slug="clinical-psychology", is_active=True)
    db_session.add(cat)
    db_session.commit()

    # 1. Create course + 2 modules
    r_crs = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": str(cat.id),
            "title": "Crisis Counselling Mastery",
            "allowStudents": True,
            "allowCommunityUsers": True,
            "isFree": True,
            "price": 0,
        },
    )
    assert r_crs.status_code == 201, r_crs.text
    course_id = r_crs.json()["id"]

    r_m1 = client.post(
        f"/api/v1/admin/courses/{course_id}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module Alpha", "isPublished": True},
    )
    r_m2 = client.post(
        f"/api/v1/admin/courses/{course_id}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module Draft Hidden", "isPublished": False},
    )
    assert r_m1.status_code == 201 and r_m2.status_code == 201
    m1_id, m2_id = r_m1.json()["id"], r_m2.json()["id"]

    # Reorder modules -> [m2, m1]
    r_m_reord = client.put(
        f"/api/v1/admin/courses/{course_id}/modules/reorder",
        headers={"X-CSRF-Token": admin_csrf},
        json={"orderedIds": [m2_id, m1_id]},
    )
    assert r_m_reord.status_code == 200
    assert [m["id"] for m in r_m_reord.json()] == [m2_id, m1_id]

    # 2. Add all 4 lesson types into Module Alpha + 1 unpublished lesson
    l_video = client.post(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Video Lesson",
            "lessonType": "video",
            "videoProvider": "bunny",
            "bunnyVideoId": "bvy_123",
            "durationSeconds": 900,
            "isPublished": True,
        },
    )
    l_doc = client.post(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Document Lesson", "lessonType": "document", "isPublished": True},
    )
    l_text = client.post(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Text Lesson",
            "lessonType": "text",
            "contentText": "Core counselling framework notes.",
            "isPublished": True,
        },
    )
    l_ext = client.post(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "External Resource Lesson",
            "lessonType": "external_resource",
            "resourceUrl": "https://example.org/guideline",
            "isPublished": True,
        },
    )
    l_draft = client.post(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Draft Lesson Hidden", "lessonType": "text", "contentText": "Secret", "isPublished": False},
    )
    for r in (l_video, l_doc, l_text, l_ext, l_draft):
        assert r.status_code == 201, r.text

    vid_id = l_video.json()["id"]
    doc_id = l_doc.json()["id"]
    text_id = l_text.json()["id"]
    ext_id = l_ext.json()["id"]
    draft_id = l_draft.json()["id"]

    # Edit & reorder lessons
    assert (
        client.patch(
            f"/api/v1/admin/courses/lessons/{text_id}",
            headers={"X-CSRF-Token": admin_csrf},
            json={"title": "Text Lesson Edited", "contentText": "Updated notes."},
        ).status_code
        == 200
    )
    r_l_reord = client.put(
        f"/api/v1/admin/courses/modules/{m1_id}/lessons/reorder",
        headers={"X-CSRF-Token": admin_csrf},
        json={"orderedIds": [doc_id, vid_id, text_id, ext_id, draft_id]},
    )
    assert r_l_reord.status_code == 200
    assert [l["id"] for l in r_l_reord.json()] == [doc_id, vid_id, text_id, ext_id, draft_id]

    # 3. Attach, edit, and toggle material on Document Lesson
    r_mat_pub = client.post(
        f"/api/v1/admin/courses/lessons/{doc_id}/materials",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "materialType": "document",
            "title": "Casework Worksheet",
            "fileUrl": "https://example.org/worksheet.pdf",
            "fileType": "PDF",
            "isPublished": True,
        },
    )
    r_mat_draft = client.post(
        f"/api/v1/admin/courses/lessons/{doc_id}/materials",
        headers={"X-CSRF-Token": admin_csrf},
        json={"materialType": "link", "title": "Draft Material", "isPublished": False},
    )
    assert r_mat_pub.status_code == 201 and r_mat_draft.status_code == 201
    mat_pub_id = r_mat_pub.json()["id"]

    assert (
        client.patch(
            f"/api/v1/admin/courses/materials/{mat_pub_id}",
            headers={"X-CSRF-Token": admin_csrf},
            json={"title": "Casework Worksheet v2"},
        ).status_code
        == 200
    )

    # Publish course
    assert (
        client.post(
            f"/api/v1/admin/courses/{course_id}/publish",
            headers={"X-CSRF-Token": admin_csrf},
        ).status_code
        == 200
    )

    # 4. Verify Student discovery, enrolment, published vs unpublished filtering
    stu_csrf = _seed_student_and_login(client, db_session)
    assert any(c["id"] == course_id for c in client.get("/api/v1/courses").json())
    assert (
        client.post(f"/api/v1/courses/{course_id}/enrol", headers={"X-CSRF-Token": stu_csrf}).status_code
        == 201
    )

    stu_detail = client.get(f"/api/v1/courses/{course_id}").json()
    assert [m["id"] for m in stu_detail["modules"]] == [m1_id]  # m2 draft hidden
    assert [l["id"] for l in stu_detail["modules"][0]["lessons"]] == [doc_id, vid_id, text_id, ext_id]

    doc_detail = client.get(f"/api/v1/courses/{course_id}/lessons/{doc_id}").json()
    assert [m["title"] for m in doc_detail["materials"]] == ["Casework Worksheet v2"]
    assert client.get(f"/api/v1/courses/{course_id}/lessons/{draft_id}").status_code == 404

    # 5. Verify Community User discovery, enrolment, and text lesson detail
    comm_csrf = _seed_community_and_login(client, db_session)
    assert any(c["id"] == course_id for c in client.get("/api/v1/courses").json())
    assert (
        client.post(f"/api/v1/courses/{course_id}/enrol", headers={"X-CSRF-Token": comm_csrf}).status_code
        == 201
    )
    from app.models.portal_settings import PortalSettings

    text_url = f"/api/v1/courses/{course_id}/lessons/{text_id}"
    assert client.get(text_url).status_code == 403
    outline = client.get(f"/api/v1/courses/{course_id}").json()
    locked = next(item for item in outline["modules"][0]["lessons"] if item["id"] == text_id)
    assert locked["videoLocked"] and locked["contentText"] is None
    db_session.merge(PortalSettings(id=1, mandatory_full_video_watch=False))
    db_session.commit()
    txt_detail = client.get(text_url).json()
    assert txt_detail["contentText"] == "Updated notes."


def test_course_lesson_material_direct_upload_download_security_and_cancel_enrolment(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "1")
    get_settings.cache_clear()

    admin_csrf = _seed_admin_and_login(client, db_session, username="crs_upl_admin")
    cat = CourseCategory(name="Counselling", slug="counselling", is_active=True)
    db_session.add(cat)
    db_session.commit()

    r_crs = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": str(cat.id),
            "title": "Trauma Informed Practice",
            "summary": "Concise trauma care summary.",
            "allowStudents": True,
            "allowCommunityUsers": False,  # Restricted: Community Users NOT eligible
            "isFree": True,
            "price": 0,
        },
    )
    assert r_crs.status_code == 201
    course_id = r_crs.json()["id"]
    assert r_crs.json()["summary"] == "Concise trauma care summary."

    r_mod = client.post(
        f"/api/v1/admin/courses/{course_id}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module 1", "isPublished": True},
    )
    assert r_mod.status_code == 201
    mod_id = r_mod.json()["id"]

    r_les = client.post(
        f"/api/v1/admin/courses/modules/{mod_id}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Document Study", "lessonType": "document", "isPublished": True},
    )
    assert r_les.status_code == 201
    les_id = r_les.json()["id"]

    # Reject disallowed extension and oversized upload
    assert (
        client.post(
            f"/api/v1/admin/courses/lessons/{les_id}/materials/upload",
            headers={"X-CSRF-Token": admin_csrf},
            data={"title": "Bad File"},
            files={"file": ("bad.exe", b"MZ\x90\x00", "application/octet-stream")},
        ).status_code
        == 400
    )
    big_pdf = b"%PDF-1.4\n" + (b"B" * (1024 * 1024 + 100))
    assert (
        client.post(
            f"/api/v1/admin/courses/lessons/{les_id}/materials/upload",
            headers={"X-CSRF-Token": admin_csrf},
            data={"title": "Too Big"},
            files={"file": ("big.pdf", big_pdf, "application/pdf")},
        ).status_code
        == 413
    )

    # Valid PDF upload
    pdf_bytes = b"%PDF-1.5\ncourse-study-guide\n%%EOF"
    r_upl = client.post(
        f"/api/v1/admin/courses/lessons/{les_id}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Trauma Study Guide", "description": "Read before module quiz", "isPublished": "true"},
        files={"file": ("trauma_guide.pdf", pdf_bytes, "application/pdf")},
    )
    assert r_upl.status_code == 201, r_upl.text
    mat_id = r_upl.json()["id"]
    assert r_upl.json()["originalFilename"] == "trauma_guide.pdf"
    assert r_upl.json()["fileUrl"] == f"/api/v1/courses/{course_id}/lessons/{les_id}/materials/{mat_id}/download"
    assert "storageKey" not in r_upl.json()

    # Publish course
    assert (
        client.post(f"/api/v1/admin/courses/{course_id}/publish", headers={"X-CSRF-Token": admin_csrf}).status_code
        == 200
    )

    # Unenrolled student blocked (403)
    stu_csrf = _seed_student_and_login(client, db_session, username="crs_upl_stu")
    assert (
        client.get(f"/api/v1/courses/{course_id}/lessons/{les_id}/materials/{mat_id}/download").status_code == 403
    )

    # Enrol student -> download succeeds
    r_enrol = client.post(f"/api/v1/courses/{course_id}/enrol", headers={"X-CSRF-Token": stu_csrf})
    assert r_enrol.status_code == 201
    enrolment_id = r_enrol.json()["id"]

    r_dl = client.get(f"/api/v1/courses/{course_id}/lessons/{les_id}/materials/{mat_id}/download")
    assert r_dl.status_code == 200
    assert r_dl.content == pdf_bytes
    assert r_dl.headers.get("x-content-type-options") == "nosniff"

    # Community user is ineligible (allowCommunityUsers=False) -> 403/404
    _seed_community_and_login(client, db_session, username="crs_upl_comm")
    assert (
        client.get(f"/api/v1/courses/{course_id}/lessons/{les_id}/materials/{mat_id}/download").status_code
        in (403, 404)
    )

    # Re-login as student and cancel enrolment -> download blocked again
    stu_csrf = client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": "MSW-CRS-001",
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    ).json()["csrfToken"]
    r_cancel = client.post(
        f"/api/v1/courses/enrolments/{enrolment_id}/cancel",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"
    assert (
        client.get(f"/api/v1/courses/{course_id}/lessons/{les_id}/materials/{mat_id}/download").status_code == 403
    )

    # Delete material -> removes stored file safely
    admin_csrf = _seed_admin_and_login(client, db_session, username="crs_upl_admin2")
    stored_files = list((tmp_path / "lessons" / les_id).iterdir())
    assert len(stored_files) == 1
    assert (
        client.delete(
            f"/api/v1/admin/courses/materials/{mat_id}",
            headers={"X-CSRF-Token": admin_csrf},
        ).status_code
        == 200
    )
    assert list((tmp_path / "lessons" / les_id).iterdir()) == []
