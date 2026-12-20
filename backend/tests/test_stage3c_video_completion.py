from datetime import timedelta
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.progress import VideoLessonCompletion, VideoPlaybackSession
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _seed_admin_login(client: TestClient, db: Session, username: str = "s3c_admin") -> str:
    admin = User(
        full_name="Stage 3C Admin",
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


def _setup_video_course(client: TestClient, admin_csrf: str, duration_seconds: int = 50) -> dict:
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"Stage 3C Cat {suffix}", "slug": f"s3c-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": f"Stage 3C Video Completion Course {suffix}",
            "shortDescription": "Video completion",
            "description": "Video completion details",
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
        json={
            "title": "Completion Video Lesson",
            "lessonType": "video",
            "videoProvider": "local",
            "durationSeconds": duration_seconds,
            "isPublished": True,
        },
    ).json()
    return {"course_id": course["id"], "lesson_id": les["id"]}


def _advance_session_clock(db: Session, session_id: str, seconds: float) -> None:
    row = db.get(VideoPlaybackSession, uuid.UUID(session_id))
    assert row is not None
    row.last_heartbeat_at = utc_now() - timedelta(seconds=seconds)
    db.commit()


def test_stage3c_video_completion_rules_and_multi_session_resume(client: TestClient, db_session: Session):
    admin_csrf = _seed_admin_login(client, db_session)
    ids = _setup_video_course(client, admin_csrf, duration_seconds=50)

    stu_csrf = _seed_student_login(client, db_session, "S3C001", "s3c_stu1")
    enrol = client.post(
        f"/api/v1/courses/{ids['course_id']}/enrol",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert enrol.status_code in (200, 201), enrol.text

    # 1. Merely opening/starting video must never mark it complete
    prog0 = client.get(f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/progress")
    assert prog0.status_code == 200
    assert prog0.json()["isCompleted"] is False
    assert prog0.json()["completedAt"] is None
    assert prog0.json()["watchedPercentage"] == 0.0

    s1 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert s1.status_code == 200
    s1_id = s1.json()["sessionId"]
    assert s1.json()["progress"]["isCompleted"] is False

    # 2. Watch first 25s legitimately
    _advance_session_clock(db_session, s1_id, 25)
    u1 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 1, "currentPositionSeconds": 25.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert u1.status_code == 200
    assert u1.json()["isCompleted"] is False
    assert u1.json()["watchedPercentage"] == 50.0

    # 3. Forward seek directly to end (50s) must be rejected and NOT complete
    seek_end = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 2, "currentPositionSeconds": 50.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert seek_end.status_code == 200
    assert seek_end.json()["seekRejected"] is True
    assert seek_end.json()["isCompleted"] is False

    # 4. Rewatch 0 -> 25s repeatedly to inflate accumulated time (>= 50s) must NOT complete
    rewatch_back = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 3, "currentPositionSeconds": 0.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert rewatch_back.status_code == 200
    _advance_session_clock(db_session, s1_id, 26)
    rewatch_fwd = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s1_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 4, "currentPositionSeconds": 25.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert rewatch_fwd.status_code == 200
    assert rewatch_fwd.json()["accumulatedWatchedSeconds"] >= 50.0
    assert rewatch_fwd.json()["isCompleted"] is False

    # End session 1 and start session 2 on another day -> resumes at 25.0s
    assert client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s1_id}/end",
        headers={"X-CSRF-Token": stu_csrf},
    ).status_code == 200

    s2 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": stu_csrf},
    )
    assert s2.status_code == 200
    s2_id = s2.json()["sessionId"]
    assert s2.json()["progress"]["lastPositionSeconds"] == 25.0
    assert s2.json()["progress"]["isCompleted"] is False

    # 5. Watch remaining 25s -> 50s -> automatic completion!
    _advance_session_clock(db_session, s2_id, 25)
    u2 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s2_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"event": "ended", "mediaDuration": 50, "sequence": 1, "currentPositionSeconds": 50.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert u2.status_code == 200
    assert u2.json()["isCompleted"] is True
    assert u2.json()["completedAt"] is not None
    assert u2.json()["watchedPercentage"] == 100.0

    # Extra heartbeat does not duplicate completion record
    _advance_session_clock(db_session, s2_id, 2)
    u3 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/video/session/{s2_id}/progress",
        headers={"X-CSRF-Token": stu_csrf},
        json={"sequence": 2, "currentPositionSeconds": 50.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert u3.status_code == 200
    assert u3.json()["isCompleted"] is True
    assert (
        db_session.query(VideoLessonCompletion)
        .filter(VideoLessonCompletion.lesson_id == uuid.UUID(ids["lesson_id"]))
        .count()
        == 1
    )


def test_stage3c_missing_duration_and_community_user_and_video_replacement(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, username="s3c_admin2")
    zero_dur = _setup_video_course(client, admin_csrf, duration_seconds=0)
    valid_dur = _setup_video_course(client, admin_csrf, duration_seconds=20)

    # Admin uploads initial video for v1
    up_init = client.post(
        f"/api/v1/admin/courses/lessons/{valid_dur['lesson_id']}/video/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"durationSeconds": "20"},
        files={"file": ("initial.mp4", b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom", "video/mp4")},
    )
    assert up_init.status_code == 200, up_init.text

    cu_csrf = _seed_community_login(client, db_session, username="s3c_comm1")
    for cid in (zero_dur["course_id"], valid_dur["course_id"]):
        r = client.post(f"/api/v1/courses/{cid}/enrol", headers={"X-CSRF-Token": cu_csrf})
        assert r.status_code in (200, 201), r.text

    # Missing/zero duration never completes
    sz = client.post(
        f"/api/v1/courses/{zero_dur['course_id']}/lessons/{zero_dur['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": cu_csrf},
    ).json()["sessionId"]
    _advance_session_clock(db_session, sz, 10)
    uz = client.post(
        f"/api/v1/courses/{zero_dur['course_id']}/lessons/{zero_dur['lesson_id']}/video/session/{sz}/progress",
        headers={"X-CSRF-Token": cu_csrf},
        json={"sequence": 1, "currentPositionSeconds": 10.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True, "durationSeconds": 10},
    )
    assert uz.status_code == 200
    assert uz.json()["isCompleted"] is False

    # Community user completes valid video v1
    sv1 = client.post(
        f"/api/v1/courses/{valid_dur['course_id']}/lessons/{valid_dur['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": cu_csrf},
    ).json()["sessionId"]
    _advance_session_clock(db_session, sv1, 20)
    uv1 = client.post(
        f"/api/v1/courses/{valid_dur['course_id']}/lessons/{valid_dur['lesson_id']}/video/session/{sv1}/progress",
        headers={"X-CSRF-Token": cu_csrf},
        json={"event": "ended", "mediaDuration": 20, "sequence": 1, "currentPositionSeconds": 20.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert uv1.status_code == 200
    assert uv1.json()["isCompleted"] is True
    assert uv1.json()["videoVersion"] == 1

    # Admin uploads/replaces video -> videoVersion increments to 2
    client.post(
        "/api/v1/auth/login/admin",
        json={"username": "s3c_admin2", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    )
    # Re-login as admin to switch session cookie, then upload replacement video
    admin_login = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "s3c_admin2", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    )
    admin_csrf2 = admin_login.json()["csrfToken"]
    up = client.post(
        f"/api/v1/admin/courses/lessons/{valid_dur['lesson_id']}/video/upload",
        headers={"X-CSRF-Token": admin_csrf2},
        data={"durationSeconds": "25"},
        files={"file": ("replacement.mp4", b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom", "video/mp4")},
    )
    assert up.status_code == 200, up.text

    # Community user logs back in: historical v1 completion retained, v2 not completed yet
    cu_login2 = client.post(
        "/api/v1/auth/login/user",
        json={"usernameOrEmail": "s3c_comm1", "password": "CommunityPass123", "captchaToken": "treda_verified_token_test"},
    )
    cu_csrf2 = cu_login2.json()["csrfToken"]
    prog_v2 = client.get(
        f"/api/v1/courses/{valid_dur['course_id']}/lessons/{valid_dur['lesson_id']}/video/progress"
    )
    assert prog_v2.status_code == 200
    assert prog_v2.json()["videoVersion"] == 2
    assert prog_v2.json()["isCompleted"] is False
    assert prog_v2.json()["watchedPercentage"] == 0.0

    # Historical v1 completion row is still preserved in DB
    v1_rows = (
        db_session.query(VideoLessonCompletion)
        .filter(
            VideoLessonCompletion.lesson_id == uuid.UUID(valid_dur["lesson_id"]),
            VideoLessonCompletion.video_version == 1,
        )
        .all()
    )
    assert len(v1_rows) == 1

    # Community user watches v2 completely -> v2 completion created alongside v1 history
    sv2 = client.post(
        f"/api/v1/courses/{valid_dur['course_id']}/lessons/{valid_dur['lesson_id']}/video/session/start",
        headers={"X-CSRF-Token": cu_csrf2},
    ).json()["sessionId"]
    _advance_session_clock(db_session, sv2, 25)
    uv2 = client.post(
        f"/api/v1/courses/{valid_dur['course_id']}/lessons/{valid_dur['lesson_id']}/video/session/{sv2}/progress",
        headers={"X-CSRF-Token": cu_csrf2},
        json={"event": "ended", "mediaDuration": 25, "sequence": 1, "currentPositionSeconds": 25.0, "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert uv2.status_code == 200
    assert uv2.json()["isCompleted"] is True
    assert uv2.json()["videoVersion"] == 2
    assert (
        db_session.query(VideoLessonCompletion)
        .filter(VideoLessonCompletion.lesson_id == uuid.UUID(valid_dur["lesson_id"]))
        .count()
        == 2
    )


def test_correct_uploaded_duration_rechecks_saved_progress(client, db_session, monkeypatch):
    from app.models.course import CourseLesson
    from app.models.progress import VideoPlaybackProgress

    token = _seed_admin_login(client, db_session)
    ids = _setup_video_course(client, token, duration_seconds=180)
    course_id, lesson_id = uuid.UUID(ids["course_id"]), uuid.UUID(ids["lesson_id"])
    lesson = db_session.get(CourseLesson, lesson_id)
    lesson.video_storage_key = "courses/fixture.mp4"
    lesson.video_active = True
    learner_path = f"/api/v1/courses/{course_id}"
    candidates = {}
    for name, coverage in (("full_watch", 50.54), ("part_watch", 25.0)):
        student_token = _seed_student_login(client, db_session, name.upper(), name)
        learner = db_session.query(User).filter_by(username=name).one()
        assert client.post(learner_path + "/enrol", headers={"X-CSRF-Token": student_token}).is_success
        db_session.add(VideoPlaybackProgress(
            user_id=learner.id, course_id=course_id, lesson_id=lesson_id, duration_seconds=180,
            video_version=lesson.video_version, last_position_seconds=coverage,
            max_watched_seconds=coverage, accumulated_watched_seconds=coverage, watched_segments=[[0, coverage]],
        ))
        db_session.commit()
        candidates[name] = learner.id
        assert not client.get(learner_path + "/progress").json()["isCompleted"]

    monkeypatch.setattr("app.services.course_service.probe_local_video_duration", lambda _: 51)
    admin_token = _seed_admin_login(client, db_session, "duration_admin")
    edited = client.patch(f"/api/v1/admin/courses/lessons/{lesson_id}",
                          headers={"X-CSRF-Token": admin_token}, json={"durationSeconds": 180})
    assert edited.is_success, edited.text
    assert edited.json()["durationSeconds"] == 51
    records = db_session.query(VideoLessonCompletion).filter_by(lesson_id=lesson_id).all()
    assert not records  # Duration correction cannot supply a missing ended event.

    for name, complete in (("full_watch", False), ("part_watch", False)):
        response = client.post("/api/v1/auth/login/student", json={
            "studentIdOrUsername": name.upper(), "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        })
        assert response.is_success, response.text
        progress = client.get(learner_path + "/progress").json()
        assert progress["modules"][0]["isCompleted"] == complete
        assert progress["isCompleted"] == complete
