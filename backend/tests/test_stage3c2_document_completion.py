from datetime import timedelta
import io
import uuid
import zipfile

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.progress import DocumentLessonCompletion, DocumentReadingSession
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
        f'<w:p><w:r><w:t>Reading paragraph {i} for DOCX section test.</w:t></w:r></w:p>'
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
        full_name="Stage 3C.2 Admin",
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


def _seed_community_login(client: TestClient, db: Session, username: str) -> str:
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
    return r.json()["csrfToken"]


def _advance_doc_session(db: Session, session_id: str, *, heartbeat_ago: int, activity_ago: int = 0) -> None:
    sess = db.get(DocumentReadingSession, uuid.UUID(session_id))
    assert sess is not None
    now = utc_now()
    sess.last_heartbeat_at = now - timedelta(seconds=heartbeat_ago)
    sess.last_activity_at = now - timedelta(seconds=activity_ago)
    db.commit()


def test_stage3c2_duration_config_validation_and_precedence(client: TestClient, db_session: Session):
    admin_csrf = _seed_admin_login(client, db_session, "s3c2_admin1")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C2 Cat {suffix}", "slug": f"s3c2-{suffix}"},
    ).json()

    # Invalid course reading durations rejected (0, negative, > 14400)
    for bad_val in (0, -5, 20000):
        bad = client.post(
            "/api/v1/admin/courses",
            headers={"X-CSRF-Token": admin_csrf},
            json={
                "categoryId": cat["id"],
                "title": f"Bad Course {bad_val}",
                "defaultDocReadingSeconds": bad_val,
            },
        )
        assert bad.status_code == 422

    # Course created without default duration -> unconfigured
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": f"Doc Config Course {suffix}",
            "allowStudents": True,
            "allowCommunityUsers": True,
        },
    ).json()
    assert course["defaultDocReadingSeconds"] is None
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    mod = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module 1", "isPublished": True},
    ).json()
    les = client.post(
        f"/api/v1/admin/courses/modules/{mod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Reading Lesson", "lessonType": "document", "isPublished": True},
    ).json()

    mat1 = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Doc Inherited"},
        files={"file": ("doc1.pdf", _make_pdf_bytes(2), "application/pdf")},
    ).json()
    assert mat1["effectiveRequiredReadingSeconds"] is None
    assert mat1["readingDurationSource"] == "unconfigured"

    # Set course default to 30s
    upd_course = client.patch(
        f"/api/v1/admin/courses/{course['id']}",
        headers={"X-CSRF-Token": admin_csrf},
        json={"defaultDocReadingSeconds": 30},
    )
    assert upd_course.status_code == 200
    assert upd_course.json()["defaultDocReadingSeconds"] == 30

    # Set per-document override to 45s on mat2
    mat2 = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Doc Override", "requiredReadingSeconds": "45"},
        files={"file": ("doc2.docx", _make_docx_bytes(2), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    ).json()
    assert mat2["effectiveRequiredReadingSeconds"] == 45
    assert mat2["readingDurationSource"] == "document_override"

    # Invalid material override rejected
    bad_mat = client.patch(
        f"/api/v1/admin/courses/materials/{mat2['id']}",
        headers={"X-CSRF-Token": admin_csrf},
        json={"requiredReadingSeconds": 0},
    )
    assert bad_mat.status_code == 422

    # Unauthorized learner cannot modify course or material duration
    stu_csrf = _seed_student_login(client, db_session, "S3C2_01", "s3c2_stu1")
    r_forbid = client.patch(
        f"/api/v1/admin/courses/{course['id']}",
        headers={"X-CSRF-Token": stu_csrf},
        json={"defaultDocReadingSeconds": 10},
    )
    assert r_forbid.status_code in (401, 403)


def test_stage3c2_pdf_and_docx_completion_security_and_replacement(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c2_admin2")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C2 Cat2 {suffix}", "slug": f"s3c2b-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": f"Doc Completion Course {suffix}",
            "defaultDocReadingSeconds": 30,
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
        json={"title": "Docs Lesson", "lessonType": "document", "isPublished": True},
    ).json()

    pdf_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "2-Page PDF"},
        files={"file": ("guide.pdf", _make_pdf_bytes(2), "application/pdf")},
    ).json()
    docx_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "2-Section DOCX", "requiredReadingSeconds": "20"},
        files={"file": ("notes.docx", _make_docx_bytes(2), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    ).json()
    unconf_course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={"categoryId": cat["id"], "title": f"Unconfigured {suffix}", "allowStudents": True},
    ).json()
    client.post(f"/api/v1/admin/courses/{unconf_course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    umod = client.post(
        f"/api/v1/admin/courses/{unconf_course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "M1", "isPublished": True},
    ).json()
    ules = client.post(
        f"/api/v1/admin/courses/modules/{umod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "L1", "lessonType": "document", "isPublished": True},
    ).json()
    umat = client.post(
        f"/api/v1/admin/courses/lessons/{ules['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Unconfigured PDF"},
        files={"file": ("u.pdf", _make_pdf_bytes(1), "application/pdf")},
    ).json()

    stu_csrf = _seed_student_login(client, db_session, "S3C2_02", "s3c2_stu2")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf})
    client.post(f"/api/v1/courses/{unconf_course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf})

    # Missing reading duration prevents completion even after reaching end
    su = client.post(
        f"/api/v1/courses/{unconf_course['id']}/lessons/{ules['id']}/materials/{umat['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()["sessionId"]
    _advance_doc_session(db_session, su, heartbeat_ago=25, activity_ago=1)
    uu = client.post(
        f"/api/v1/courses/{unconf_course['id']}/lessons/{ules['id']}/materials/{umat['id']}/reading/{su}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 1, "totalPages": 1, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert uu.status_code == 200
    assert uu.json()["isEligibleForCompletion"] is False
    comp_unconf = client.post(
        f"/api/v1/courses/{unconf_course['id']}/lessons/{ules['id']}/materials/{umat['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert comp_unconf.status_code == 400

    # PDF: invalid page number & arbitrary page jump rejected
    sp = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()["sessionId"]
    bad_page = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 99, "totalPages": 99, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert bad_page.status_code == 400

    # Page 1 active 15s (hidden tab time must not count, >300s inactivity must pause)
    _advance_doc_session(db_session, sp, heartbeat_ago=15, activity_ago=2)
    p1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 1, "totalPages": 2, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert p1.status_code == 200
    assert p1.json()["accumulatedActiveSeconds"] >= 14
    assert p1.json()["isEligibleForCompletion"] is False

    # Hidden tab & 5-minute inactivity do NOT add time
    _advance_doc_session(db_session, sp, heartbeat_ago=20, activity_ago=350)
    p_idle = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 2, "currentPage": 1, "totalPages": 2, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": False},
    )
    assert p_idle.status_code == 200
    assert p_idle.json()["inactivityPaused"] is True
    assert p_idle.json()["accumulatedActiveSeconds"] == p1.json()["accumulatedActiveSeconds"]

    # Advance to page 2 (end reached, total ~15s < 30s) -> not eligible yet!
    _advance_doc_session(db_session, sp, heartbeat_ago=5, activity_ago=1)
    p2_early = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 3, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert p2_early.status_code == 200
    assert p2_early.json()["reachedEnd"] is True
    assert p2_early.json()["isEligibleForCompletion"] is False
    assert client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    ).status_code == 400

    # Accumulate remaining active seconds (>= 30s) -> eligible and complete!
    _advance_doc_session(db_session, sp, heartbeat_ago=15, activity_ago=1)
    p2_done = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 4, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert p2_done.status_code == 200
    assert p2_done.json()["isEligibleForCompletion"] is True

    # CSRF enforced on complete endpoint
    assert client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/complete",
    ).status_code == 403

    comp1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert comp1.status_code == 200
    assert comp1.json()["isCompleted"] is True
    assert comp1.json()["completedAt"] is not None

    # Duplicate completion request does not create duplicate rows
    comp_dup = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert comp_dup.status_code == 200
    assert (
        db_session.query(DocumentLessonCompletion)
        .filter(DocumentLessonCompletion.material_id == uuid.UUID(pdf_mat["id"]))
        .count()
        == 1
    )

    # Community user completes DOCX (override 20s), then Admin replaces DOCX -> v2 requires fresh progress
    cu_csrf = _seed_community_login(client, db_session, "s3c2_comm1")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": cu_csrf})

    # Cross-user session access rejected
    assert client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf_mat['id']}/reading/{sp}/progress",
        headers={"X-CSRF-Token": cu_csrf},
        json={"sequence": 5, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    ).status_code == 403

    sd = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/reading/start",
        headers={"X-CSRF-Token": cu_csrf},
    ).json()["sessionId"]
    _advance_doc_session(db_session, sd, heartbeat_ago=10, activity_ago=1)
    client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/reading/{sd}/progress",
        headers={"X-CSRF-Token": cu_csrf},
        json={"sequence": 1, "currentPage": 1, "totalPages": 2, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
    )
    _advance_doc_session(db_session, sd, heartbeat_ago=12, activity_ago=1)
    d2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/reading/{sd}/progress",
        headers={"X-CSRF-Token": cu_csrf},
        json={"sequence": 2, "currentPage": 2, "totalPages": 2, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert d2.status_code == 200
    assert d2.json()["isEligibleForCompletion"] is True
    assert client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/complete",
        headers={"X-CSRF-Token": cu_csrf},
    ).json()["isCompleted"] is True

    # Admin replaces DOCX -> contentVersion becomes 2, historical v1 preserved, v2 uncompleted
    admin_csrf2 = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "s3c2_admin2", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    ).json()["csrfToken"]
    rep = client.post(
        f"/api/v1/admin/courses/materials/{docx_mat['id']}/replace",
        headers={"X-CSRF-Token": admin_csrf2},
        files={"file": ("notes_v2.docx", _make_docx_bytes(2), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert rep.status_code == 200
    assert rep.json()["contentVersion"] == 2

    client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "s3c2_comm1", "password": "CommunityPass123", "captchaToken": "treda_verified_token_test"},
    )
    prog_v2 = client.get(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{docx_mat['id']}/reading/progress"
    )
    assert prog_v2.status_code == 200
    assert prog_v2.json()["contentVersion"] == 2
    assert prog_v2.json()["isCompleted"] is False
    assert prog_v2.json()["accumulatedActiveSeconds"] == 0
    assert (
        db_session.query(DocumentLessonCompletion)
        .filter(
            DocumentLessonCompletion.material_id == uuid.UUID(docx_mat["id"]),
            DocumentLessonCompletion.content_version == 1,
        )
        .count()
        == 1
    )


def test_stage3c2_pdf_jump_guard_metadata_edit_and_external_url_versioning(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c2_admin3")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C2 Cat3 {suffix}", "slug": f"s3c2c-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": f"Edge Case Course {suffix}",
            "defaultDocReadingSeconds": 10,
            "allowStudents": True,
        },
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

    pdf3 = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "3-Page PDF"},
        files={"file": ("three.pdf", _make_pdf_bytes(3), "application/pdf")},
    ).json()
    assert pdf3["contentVersion"] == 1

    # Metadata-only edit must NOT increment contentVersion
    meta_upd = client.patch(
        f"/api/v1/admin/courses/materials/{pdf3['id']}",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "3-Page PDF Renamed", "description": "Updated notes"},
    )
    assert meta_upd.status_code == 200
    assert meta_upd.json()["contentVersion"] == 1

    # External URL material: changing fileUrl MUST increment contentVersion
    ext_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "materialType": "document",
            "title": "External Guide",
            "fileUrl": "https://example.org/guide-v1.pdf",
        },
    ).json()
    assert ext_mat["contentVersion"] == 1
    ext_upd = client.patch(
        f"/api/v1/admin/courses/materials/{ext_mat['id']}",
        headers={"X-CSRF-Token": admin_csrf},
        json={"fileUrl": "https://example.org/guide-v2.pdf"},
    )
    assert ext_upd.status_code == 200
    assert ext_upd.json()["contentVersion"] == 2

    # Student: jumping directly from page 1 to page 3 on a 3-page PDF with 0 active seconds is rejected
    stu_csrf = _seed_student_login(client, db_session, "S3C2_03", "s3c2_stu3")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf})
    s1 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()["sessionId"]
    jump = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/{s1}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 3, "totalPages": 3, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert jump.status_code == 400

    # Sequential step to page 2, close session, resume in session 2 -> restores page 2 and completes after reaching page 3 + duration
    _advance_doc_session(db_session, s1, heartbeat_ago=5, activity_ago=1)
    step2 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/{s1}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 2, "currentPage": 2, "totalPages": 3, "scrollPercent": 66.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert step2.status_code == 200
    assert client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/{s1}/end",
        headers={"X-CSRF-Token": stu_csrf},
    ).status_code == 200

    s2_res = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/start",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()
    assert s2_res["progress"]["currentPage"] == 2
    s2 = s2_res["sessionId"]
    _advance_doc_session(db_session, s2, heartbeat_ago=6, activity_ago=1)
    step3 = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/reading/{s2}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPage": 3, "totalPages": 3, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert step3.status_code == 200
    assert step3.json()["reachedEnd"] is True
    assert step3.json()["isEligibleForCompletion"] is True
    comp = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{les['id']}/materials/{pdf3['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert comp.status_code == 200
    assert comp.json()["isCompleted"] is True
