import io
import zipfile

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin_login(client: TestClient, db: Session, username: str = "s3a_admin") -> str:
    admin = User(
        full_name="Stage 3A Admin",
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


def _seed_student_login(client: TestClient, db: Session, student_id: str, username: str) -> str:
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
    return r.json()["csrfToken"]


def _make_sample_mp4(payload_tag: bytes = b"video-v1") -> bytes:
    return b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2mp41" + payload_tag * 64


def _make_sample_docx(paragraphs: list[str]) -> bytes:
    buf = io.BytesIO()
    p_xml = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs)
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{p_xml}</w:body></w:document>"
    )
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


def test_stage3a_local_video_provider_and_doc_viewer(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "stage3a_storage"))
    get_settings.cache_clear()

    admin_csrf = _seed_admin_login(client, db_session)

    # Create category, published course, module, and video lesson
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": "Stage 3A Cat", "slug": "stage-3a-cat"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": "Stage 3A Media Course",
            "shortDescription": "Video and doc infra",
            "description": "Detailed description",
            "allowStudents": True,
            "allowCommunityUsers": True,
        },
    ).json()
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    mod = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module 1", "isPublished": True},
    ).json()
    les = client.post(
        f"/api/v1/admin/courses/modules/{mod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Lesson 1", "lessonType": "video", "videoProvider": "local", "isPublished": True},
    ).json()

    # Bunny provider fails clearly when unconfigured
    bunny_fail = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/video/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"provider": "bunny"},
        files={"file": ("clip.mp4", _make_sample_mp4(), "video/mp4")},
    )
    assert bunny_fail.status_code == 501

    # Local video upload succeeds
    up1 = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/video/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"provider": "local", "durationSeconds": "120"},
        files={"file": ("lesson1.mp4", _make_sample_mp4(b"v1"), "video/mp4")},
    )
    assert up1.status_code == 200, up1.text
    assert up1.json()["videoProvider"] == "local"
    assert up1.json()["videoUploadStatus"] == "uploaded"
    assert up1.json()["videoProcessingStatus"] == "ready"
    assert up1.json()["videoActive"] is True

    # Replace video succeeds
    up2 = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/video/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"provider": "local", "durationSeconds": "180"},
        files={"file": ("lesson1_v2.mp4", _make_sample_mp4(b"v2"), "video/mp4")},
    )
    assert up2.status_code == 200
    assert up2.json()["durationSeconds"] == 180

    # Upload PDF, DOCX, and DOC materials
    pdf_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Reading PDF"},
        files={"file": ("reading.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF", "application/pdf")},
    ).json()
    docx_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Reading DOCX"},
        files={
            "file": (
                "reading.docx",
                _make_sample_docx([f"Paragraph {i}" for i in range(1, 12)]),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    ).json()
    doc_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Legacy DOC"},
        files={"file": ("legacy.doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1sample-doc", "application/msword")},
    ).json()

    # Unenrolled student blocked (403)
    stu_csrf = _seed_student_login(client, db_session, "S3A-001", "s3a_stu1")
    assert client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/video/playback").status_code == 403
    assert client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/video/stream").status_code == 403

    # Enrol student -> playback info & Range stream work
    assert client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf}).status_code == 201
    pb = client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/video/playback")
    assert pb.status_code == 200
    assert pb.json()["provider"] == "local"
    assert pb.json()["isActive"] is True
    assert pb.json()["playbackUrl"].endswith(f"/lessons/{les['id']}/video/stream")

    stream_res = client.get(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/video/stream",
        headers={"Range": "bytes=0-31"},
    )
    assert stream_res.status_code == 206
    assert stream_res.headers["content-range"].startswith("bytes 0-31/")
    assert len(stream_res.content) == 32

    bad_range = client.get(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/video/stream",
        headers={"Range": "bytes=999999-"},
    )
    assert bad_range.status_code == 416

    # Document viewer endpoints: PDF, DOCX sections, and unsupported DOC
    v_pdf = client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/view")
    assert v_pdf.status_code == 200
    assert v_pdf.json()["viewerType"] == "pdf"
    assert v_pdf.json()["previewSupported"] is True

    v_docx = client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/view")
    assert v_docx.status_code == 200
    assert v_docx.json()["viewerType"] == "docx_sections"
    assert v_docx.json()["totalPages"] == 2
    assert len(v_docx.json()["sections"]) == 2

    v_doc = client.get(f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{doc_mat['id']}/view")
    assert v_doc.status_code == 200
    assert v_doc.json()["viewerType"] == "unsupported"
    assert v_doc.json()["previewSupported"] is False

    # Admin removes/deactivates video -> playback becomes inactive
    _seed_admin_login(client, db_session, "s3a_admin2")
    # Note: reuse admin login helper to get fresh admin session
    admin_csrf2 = _seed_admin_login(client, db_session, "s3a_admin3")
    del_res = client.delete(
        f"/api/v1/admin/courses/lessons/{les['id']}/video",
        headers={"X-CSRF-Token": admin_csrf2},
    )
    assert del_res.status_code == 200
    assert del_res.json()["videoActive"] is False
    assert del_res.json()["videoUploadStatus"] == "none"
