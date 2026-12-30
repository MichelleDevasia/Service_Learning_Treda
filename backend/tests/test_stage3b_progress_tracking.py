from datetime import timedelta
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, utc_now
from app.models.progress import DocumentReadingSession, VideoPlaybackSession
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin_login(client: TestClient, db: Session, username: str = "s3b_admin") -> str:
    admin = User(
        full_name="Stage 3B Admin",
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


def _setup_course_and_media(client: TestClient, admin_csrf: str) -> dict:
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": "Stage 3B Cat", "slug": f"s3b-{uuid.uuid4().hex[:6]}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": "Stage 3B Tracking Course",
            "shortDescription": "Progress tracking",
            "description": "Progress tracking details",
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
        json={"title": "Video & Doc Lesson", "lessonType": "video", "videoProvider": "local", "durationSeconds": 120, "isPublished": True},
    ).json()
    pdf_mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Reading PDF"},
        files={"file": ("reading.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF", "application/pdf")},
    ).json()
    return {"course_id": course["id"], "lesson_id": les["id"], "material_id": pdf_mat["id"]}


def test_stage3b_video_playback_progress_and_seek_restriction(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "s3b_vid"))
    get_settings.cache_clear()
    admin_csrf = _seed_admin_login(client, db_session, "s3b_v_admin")
    ids = _setup_course_and_media(client, admin_csrf)

    stu1_csrf = _seed_student_login(client, db_session, "S3B-V1", "s3b_v1")
    assert client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": stu1_csrf}).status_code == 201

    # CSRF enforced on start
    assert client.post(f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/start").status_code == 403

    # Start playback session
    start = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": stu1_csrf},
    )
    assert start.status_code == 200, start.text
    sess_id = start.json()["sessionId"]
    assert start.json()["progress"]["lastPositionSeconds"] == 0.0

    # Simulate 10 seconds elapsed on server clock
    sess_row = db_session.get(VideoPlaybackSession, uuid.UUID(sess_id))
    assert sess_row is not None
    sess_row.last_heartbeat_at = utc_now() - timedelta(seconds=10)
    db_session.commit()

    # Legitimate progress update
    upd1 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 1, "currentPositionSeconds": 10.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert upd1.status_code == 200
    assert upd1.json()["seekRejected"] is False
    assert upd1.json()["lastPositionSeconds"] == 10.0
    assert upd1.json()["maxWatchedSeconds"] == 10.0
    assert upd1.json()["accumulatedWatchedSeconds"] >= 9.5

    # Duplicate sequence ignored without inflating watched seconds
    prev_acc = upd1.json()["accumulatedWatchedSeconds"]
    dup = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 1, "currentPositionSeconds": 10.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert dup.status_code == 200
    assert dup.json()["duplicateIgnored"] is True
    assert dup.json()["accumulatedWatchedSeconds"] == prev_acc

    # Forward seek jump (e.g. to 90s) rejected; earned progress (10s) preserved
    seek_bad = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 2, "currentPositionSeconds": 90.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert seek_bad.status_code == 200
    assert seek_bad.json()["seekRejected"] is True
    assert seek_bad.json()["maxWatchedSeconds"] == 10.0
    assert seek_bad.json()["lastPositionSeconds"] == 10.0

    # End session and resume in a new session -> resumes at 10.0s
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{sess_id}/end",
            headers={"X-CSRF-Token": stu1_csrf},
        ).status_code
        == 200
    )
    resume = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": stu1_csrf},
    )
    assert resume.status_code == 200
    assert resume.json()["progress"]["lastPositionSeconds"] == 10.0
    new_sess_id = resume.json()["sessionId"]

    # Student 2 isolation: cannot update Student 1's session
    stu2_csrf = _seed_student_login(client, db_session, "S3B-V2", "s3b_v2")
    assert client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": stu2_csrf}).status_code == 201
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{new_sess_id}/progress",
            headers={"X-CSRF-Token": stu2_csrf},
            json={"sequence": 1, "currentPositionSeconds": 5.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
        ).status_code
        == 403
    )


def test_stage3b_document_reading_progress_visibility_and_inactivity(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "s3b_doc"))
    get_settings.cache_clear()
    admin_csrf = _seed_admin_login(client, db_session, "s3b_d_admin")
    ids = _setup_course_and_media(client, admin_csrf)

    stu1_csrf = _seed_student_login(client, db_session, "S3B-D1", "s3b_d1")
    assert client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": stu1_csrf}).status_code == 201

    start = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/start",
        headers={"X-CSRF-Token": stu1_csrf},
    )
    assert start.status_code == 200, start.text
    sess_id = start.json()["sessionId"]
    assert start.json()["inactivityThresholdSeconds"] == 300

    # 1. Active reading on visible tab accumulates time and tracks visited pages
    sess_row = db_session.get(DocumentReadingSession, uuid.UUID(sess_id))
    assert sess_row is not None
    sess_row.last_heartbeat_at = utc_now() - timedelta(seconds=12)
    sess_row.last_activity_at = utc_now() - timedelta(seconds=2)
    db_session.commit()

    u1 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 1, "currentPage": 2, "totalPages": 4, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u1.status_code == 200
    assert u1.json()["currentPage"] == 2
    assert 2 in u1.json()["visitedPages"]
    assert u1.json()["accumulatedActiveSeconds"] >= 11
    acc_after_u1 = u1.json()["accumulatedActiveSeconds"]

    # 2. Hidden tab excludes time
    sess_row = db_session.get(DocumentReadingSession, uuid.UUID(sess_id))
    sess_row.last_heartbeat_at = utc_now() - timedelta(seconds=15)
    db_session.commit()
    u_hidden = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 2, "currentPage": 2, "totalPages": 4, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": False, "hasRecentActivity": False},
    )
    assert u_hidden.status_code == 200
    assert u_hidden.json()["inactivityPaused"] is True
    assert u_hidden.json()["accumulatedActiveSeconds"] == acc_after_u1

    # 3. 5-minute (300s) inactivity pauses reading time
    sess_row = db_session.get(DocumentReadingSession, uuid.UUID(sess_id))
    sess_row.last_heartbeat_at = utc_now() - timedelta(seconds=20)
    sess_row.last_activity_at = utc_now() - timedelta(seconds=310)
    db_session.commit()
    u_idle = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 3, "currentPage": 2, "totalPages": 4, "scrollPercent": 50.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": False},
    )
    assert u_idle.status_code == 200
    assert u_idle.json()["inactivityPaused"] is True
    assert u_idle.json()["accumulatedActiveSeconds"] == acc_after_u1

    # 4. Duplicate sequence ignored; premature reachedEnd on page 1 ignored; reaching final page records reachedEnd=True
    dup = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 3, "currentPage": 4, "totalPages": 4, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert dup.json()["duplicateIgnored"] is True
    assert dup.json()["reachedEnd"] is False

    premature_end = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 4, "currentPage": 1, "totalPages": 4, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert premature_end.status_code == 200
    assert premature_end.json()["reachedEnd"] is False

    u_end = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
        headers={"X-CSRF-Token": stu1_csrf},
        json={"sequence": 5, "currentPage": 4, "totalPages": 4, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u_end.status_code == 200
    assert u_end.json()["reachedEnd"] is True
    assert u_end.json()["currentPage"] == 4

    # 5. End session and retrieve saved progress -> restores page 4 & reachedEnd=True
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/end",
            headers={"X-CSRF-Token": stu1_csrf},
        ).status_code
        == 200
    )
    saved = client.get(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/progress",
    )
    assert saved.status_code == 200
    assert saved.json()["currentPage"] == 4
    assert saved.json()["reachedEnd"] is True

    # 6. Student 2 ownership isolation
    stu2_csrf = _seed_student_login(client, db_session, "S3B-D2", "s3b_d2")
    assert client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": stu2_csrf}).status_code == 201
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/reading/{sess_id}/progress",
            headers={"X-CSRF-Token": stu2_csrf},
            json={"sequence": 1, "currentPage": 1, "totalPages": 4, "scrollPercent": 10.0, "reachedEnd": False, "isTabVisible": True, "hasRecentActivity": True},
        ).status_code
        == 403
    )


def test_allow_seek_does_not_award_skipped_seconds(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()
    csrf = _seed_admin_login(client, db_session)
    ids = _setup_course_and_media(client, csrf)
    path = "/api/v1/admin/courses/lessons/" + ids["lesson_id"]
    headers = {"X-CSRF-Token": csrf}
    upload = client.post(path + "/video/upload", headers=headers,
                         data={"allowForwardSeek": "true", "durationSeconds": 120},
                         files={"file": ("lesson.mp4", b"0000ftypisom", "video/mp4")})
    assert upload.json()["allowForwardSeek"]
    for allow in (False, True):
        changed = client.patch(path, headers=headers, json={"allowForwardSeek": allow})
        assert changed.json()["allowForwardSeek"] == allow
    headers = {"X-CSRF-Token": _seed_student_login(client, db_session, "SEEK-1", "student_seek")}
    course = "/api/v1/courses/" + ids["course_id"]
    assert client.post(course + "/enrol", headers=headers).status_code == 201
    video = course + "/lessons/" + ids["lesson_id"] + "/video"
    assert client.get(video + "/playback").json()["allowForwardSeek"]
    session = client.post(video + "/session/start", headers=headers).json()["sessionId"]
    progress = client.post(video + "/session/" + session + "/progress", headers=headers,
                           json={"sequence": 1, "currentPositionSeconds": 120, "isPlaying": True}).json()
    assert not progress["seekRejected"] and not progress["isCompleted"]
    assert progress["watchedPercentage"] == 0
    assert progress["maxWatchedSeconds"] == 0
    assert progress["lastPositionSeconds"] == 120
