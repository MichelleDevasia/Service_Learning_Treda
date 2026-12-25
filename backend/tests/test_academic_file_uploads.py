import datetime
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.academic import (
    AcademicProgramme,
    AcademicYear,
    LearningMaterial,
    ProgrammeSemesterSubject,
    Semester,
    StudentAcademicEnrolment,
    Subject,
)
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _seed_admin_and_login(client: TestClient, db: Session, username: str = "upload_admin") -> str:
    admin = User(
        full_name="Upload Admin",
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


def _seed_student_and_login(
    client: TestClient, db: Session, *, username: str = "upload_stu", student_id: str = "MSW-UPL-001"
) -> tuple[User, str]:
    stu = User(
        full_name="Upload Student",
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

    resp = client.post(
        "/api/v1/auth/login/student",
        json={
            "studentIdOrUsername": student_id,
            "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        },
    )
    assert resp.status_code == 200, resp.text
    return stu, resp.json()["csrfToken"]


def _seed_community_and_login(client: TestClient, db: Session, username: str = "upload_comm") -> str:
    user = User(
        full_name="Community Learner",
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


def _seed_academic_subject(db: Session) -> tuple[AcademicProgramme, AcademicYear, Semester, Subject]:
    prog = AcademicProgramme(
        code="MSW",
        name="Master of Social Work",
        department="Social Work",
        duration_label="2 Years",
        total_semesters=4,
    )
    year = AcademicYear(
        label="2026-2028",
        start_date=datetime.date(2026, 6, 1),
        end_date=datetime.date(2028, 5, 31),
        is_current=True,
        is_active=True,
    )
    db.add_all([prog, year])
    db.flush()

    sem = Semester(programme_id=prog.id, semester_number=1, name="Semester 1", is_active=True)
    subj = Subject(code="MSW-101", name="Social Casework", credits=4, hours=60, is_active=True)
    db.add_all([sem, subj])
    db.flush()

    db.add(ProgrammeSemesterSubject(semester_id=sem.id, subject_id=subj.id, sort_order=1))
    db.commit()
    return prog, year, sem, subj


def test_admin_upload_all_supported_types_and_preserve_folders(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    csrf = _seed_admin_and_login(client, db_session)
    _, _, _, subj = _seed_academic_subject(db_session)

    # 1. PDF into assignments folder
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    resp_pdf = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Casework Assignment 1", "folder": "assignments", "description": "Submit by Friday"},
        files={"file": ("assignment_brief.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp_pdf.status_code == 201, resp_pdf.text
    body_pdf = resp_pdf.json()
    assert body_pdf["folder"] == "assignments"
    assert body_pdf["materialType"] == "document"
    assert body_pdf["storageProvider"] == "local"
    assert body_pdf["originalFilename"] == "assignment_brief.pdf"
    assert body_pdf["mimeType"] == "application/pdf"
    assert body_pdf["fileSizeBytes"] == len(pdf_bytes)
    assert body_pdf["fileUrl"] == f"/api/v1/student/academic/materials/{body_pdf['id']}/download"

    # 2. DOCX into resources folder
    docx_bytes = b"PK\x03\x04fake-docx-content"
    resp_docx = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Fieldwork Guide", "folder": "resources"},
        files={
            "file": (
                "fieldwork.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert resp_docx.status_code == 201, resp_docx.text
    assert resp_docx.json()["folder"] == "resources"
    assert resp_docx.json()["materialType"] == "document"

    # 3. PPTX into submissions folder
    pptx_bytes = b"PK\x03\x04fake-pptx-content"
    resp_pptx = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Sample Presentation", "folder": "submissions"},
        files={
            "file": (
                "slides.pptx",
                pptx_bytes,
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            )
        },
    )
    assert resp_pptx.status_code == 201, resp_pptx.text
    assert resp_pptx.json()["folder"] == "submissions"
    assert resp_pptx.json()["materialType"] == "document"

    # 4. Legacy URL-based resource still works and preserves folder
    resp_url = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials",
        headers={"X-CSRF-Token": csrf},
        json={
            "materialType": "document",
            "folder": "resources",
            "title": "Google Drive Reading",
            "fileUrl": "https://drive.google.com/file/d/example/view",
            "fileType": "PDF Document",
        },
    )
    assert resp_url.status_code == 201, resp_url.text
    assert resp_url.json()["folder"] == "resources"
    assert resp_url.json()["fileUrl"] == "https://drive.google.com/file/d/example/view"

    # Verify files were stored under tmp_path with UUID filenames (not original filenames)
    stored_files = list((tmp_path / "subjects" / str(subj.id)).iterdir())
    assert len(stored_files) == 3
    assert all(f.name not in {"assignment_brief.pdf", "fieldwork.docx", "slides.pptx"} for f in stored_files)


def test_upload_validation_and_rbac_rejections(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "1")
    get_settings.cache_clear()

    _, _, _, subj = _seed_academic_subject(db_session)

    # Community user blocked from admin upload
    comm_csrf = _seed_community_and_login(client, db_session)
    resp_comm = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": comm_csrf},
        data={"title": "Unauthorized", "folder": "resources"},
        files={"file": ("doc.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert resp_comm.status_code == 403

    csrf = _seed_admin_and_login(client, db_session)

    # Missing CSRF token rejected
    resp_no_csrf = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        data={"title": "No CSRF", "folder": "resources"},
        files={"file": ("doc.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert resp_no_csrf.status_code == 403

    # Disallowed extension rejected
    resp_exe = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Bad File", "folder": "resources"},
        files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
    )
    assert resp_exe.status_code == 400

    # Spoofed PDF magic bytes rejected
    resp_spoof = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Spoofed PDF", "folder": "resources"},
        files={"file": ("fake.pdf", b"<html>not a pdf</html>", "application/pdf")},
    )
    assert resp_spoof.status_code == 400

    # Oversized file rejected (1 MB limit)
    big_pdf = b"%PDF-1.4\n" + (b"A" * (1024 * 1024 + 100))
    resp_big = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Too Big", "folder": "resources"},
        files={"file": ("huge.pdf", big_pdf, "application/pdf")},
    )
    assert resp_big.status_code == 413


def test_student_download_authorization_and_delete_cleanup(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    admin_csrf = _seed_admin_and_login(client, db_session)
    prog, year, sem, subj = _seed_academic_subject(db_session)

    pdf_bytes = b"%PDF-1.7\nhello-enrolled-student\n%%EOF"
    resp_upload = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Syllabus PDF", "folder": "syllabus"},
        files={"file": ("msw_syllabus.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp_upload.status_code == 201, resp_upload.text
    mat_id = resp_upload.json()["id"]

    # Create second material to verify deletion doesn't remove unrelated files
    other_bytes = b"%PDF-1.7\nother-file\n%%EOF"
    resp_other = client.post(
        f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Keep Me", "folder": "resources"},
        files={"file": ("keep.pdf", other_bytes, "application/pdf")},
    )
    assert resp_other.status_code == 201
    other_id = resp_other.json()["id"]

    # Community user cannot download student academic material
    _seed_community_and_login(client, db_session)
    assert client.get(f"/api/v1/student/academic/materials/{mat_id}/download").status_code == 403

    # Unenrolled student cannot download
    stu, _ = _seed_student_and_login(client, db_session)
    assert client.get(f"/api/v1/student/academic/materials/{mat_id}/download").status_code == 404

    # Enrol student in programme + year + semester -> download succeeds
    enrolment = StudentAcademicEnrolment(
        student_user_id=stu.id,
        programme_id=prog.id,
        academic_year_id=year.id,
        current_semester_id=sem.id,
        status="active",
    )
    db_session.add(enrolment)
    db_session.commit()

    resp_dl = client.get(f"/api/v1/student/academic/materials/{mat_id}/download")
    assert resp_dl.status_code == 200
    assert resp_dl.content == pdf_bytes
    assert resp_dl.headers.get("x-content-type-options") == "nosniff"
    assert "attachment" in resp_dl.headers.get("content-disposition", "")

    resp_inline = client.get(f"/api/v1/student/academic/materials/{mat_id}/download?inline=1")
    assert resp_inline.status_code == 200
    assert "inline" in resp_inline.headers.get("content-disposition", "")

    # Re-login as admin and delete first material -> file removed, other file intact
    admin_csrf = _seed_admin_and_login(client, db_session, username="upload_admin_2")
    mat_row = db_session.query(LearningMaterial).filter(LearningMaterial.id == uuid.UUID(mat_id)).first()
    other_row = db_session.query(LearningMaterial).filter(LearningMaterial.id == uuid.UUID(other_id)).first()
    assert mat_row and mat_row.storage_key
    assert other_row and other_row.storage_key
    deleted_path = tmp_path / mat_row.storage_key
    kept_path = tmp_path / other_row.storage_key
    assert deleted_path.exists()
    assert kept_path.exists()

    resp_del = client.delete(
        f"/api/v1/admin/academic/materials/{mat_id}",
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert resp_del.status_code == 200
    assert not deleted_path.exists()
    assert kept_path.exists()


def test_orphan_file_removed_if_db_commit_fails(
    client: TestClient, db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    admin_csrf = _seed_admin_and_login(client, db_session)
    _, _, _, subj = _seed_academic_subject(db_session)

    def _boom():
        raise RuntimeError("Simulated DB commit failure")

    monkeypatch.setattr(db_session, "commit", _boom)

    with pytest.raises(RuntimeError, match="Simulated DB commit failure"):
        client.post(
            f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload",
            headers={"X-CSRF-Token": admin_csrf},
            data={"title": "Should Rollback", "folder": "resources"},
            files={"file": ("rollback.pdf", b"%PDF-1.4 test", "application/pdf")},
        )

    subject_dir = tmp_path / "subjects" / str(subj.id)
    remaining = list(subject_dir.iterdir()) if subject_dir.exists() else []
    assert remaining == []


def test_subject_video_policy_and_range(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()
    headers = {"X-CSRF-Token": _seed_admin_and_login(client, db_session)}
    prog, year, sem, subj = _seed_academic_subject(db_session)
    endpoint = f"/api/v1/admin/academic/subjects/{subj.id}/materials/upload"
    data = {"title": "Lecture one", "folder": "videos", "allowForwardSeek": "true"}

    def upload(content):
        return client.post(endpoint, headers=headers, data=data,
                           files={"file": ("clip.mp4", content, "video/mp4")})

    assert upload(b"invalid").status_code == 400
    video = upload(b"0000ftypisom-1").json()
    assert video["allowForwardSeek"] and video["videoProvider"] == "local"
    assert video["materialType"] == "video"
    path = "/api/v1/admin/academic/materials/" + video["id"]
    changed = client.patch(path, headers=headers, json={"allowForwardSeek": False})
    assert changed.status_code == 200 and not changed.json()["allowForwardSeek"]
    data["replaceVideoId"] = video["id"]
    assert upload(b"0000ftypisom-2").json()["id"] == video["id"]
    student, csrf = _seed_student_and_login(client, db_session)
    assert client.get(video["fileUrl"]).status_code == 404
    assert client.patch(path, headers={"X-CSRF-Token": csrf},
                        json={"allowForwardSeek": True}).status_code == 403
    db_session.add(StudentAcademicEnrolment(student_user_id=student.id, programme_id=prog.id,
                   academic_year_id=year.id, current_semester_id=sem.id, status="active"))
    db_session.commit()
    result = client.get(video["fileUrl"], headers={"Range": "bytes=8-13"})
    assert result.status_code == 206
    assert result.content == b"isom-2"
