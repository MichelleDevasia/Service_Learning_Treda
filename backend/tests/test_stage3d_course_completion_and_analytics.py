from datetime import timedelta
import io
import uuid

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.course import CourseEnrolment
from app.models.progress import DocumentReadingSession, VideoPlaybackSession
from app.models.user import AdminProfile, CommunityUserProfile, StudentProfile, User


def _make_pdf_bytes(num_pages: int = 1) -> bytes:
    writer = PdfWriter()
    for _ in range(num_pages):
        writer.add_blank_page(width=200, height=200)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _seed_admin_login(client: TestClient, db: Session, username: str) -> str:
    admin = User(
        full_name="Stage 3D Admin",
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


def _complete_video_lesson(client: TestClient, db: Session, csrf: str, course_id: str, lesson_id: str, duration: int) -> None:
    s = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/video/session/start",
        headers={"X-CSRF-Token": csrf},
    ).json()["sessionId"]
    sess = db.get(VideoPlaybackSession, uuid.UUID(s))
    assert sess is not None
    sess.last_heartbeat_at = utc_now() - timedelta(seconds=duration)
    db.commit()
    u = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/video/session/{s}/progress",
        headers={"X-CSRF-Token": csrf},
        json={"sequence": 1, "event": "ended", "mediaDuration": duration, "currentPositionSeconds": float(duration), "isPlaying": True, "playbackRate": 1.0, "isTabVisible": True},
    )
    assert u.status_code == 200 and u.json()["isCompleted"] is True


def _complete_doc_material(client: TestClient, db: Session, csrf: str, course_id: str, lesson_id: str, mat_id: str, req_sec: int) -> None:
    s = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{mat_id}/reading/start",
        headers={"X-CSRF-Token": csrf},
    ).json()["sessionId"]
    sess = db.get(DocumentReadingSession, uuid.UUID(s))
    assert sess is not None
    sess.last_heartbeat_at = utc_now() - timedelta(seconds=req_sec + 2)
    sess.last_activity_at = utc_now() - timedelta(seconds=1)
    db.commit()
    u = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{mat_id}/reading/{s}/progress",
        headers={"X-CSRF-Token": csrf},
        json={"sequence": 1, "currentPage": 1, "totalPages": 1, "scrollPercent": 100.0, "reachedEnd": True, "isTabVisible": True, "hasRecentActivity": True},
    )
    assert u.status_code == 200 and u.json()["isEligibleForCompletion"] is True
    c = client.post(
        f"/api/v1/courses/{course_id}/lessons/{lesson_id}/materials/{mat_id}/complete",
        headers={"X-CSRF-Token": csrf},
    )
    assert c.status_code == 200 and c.json()["isCompleted"] is True


def test_stage3d_module_course_completion_and_analytics(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3d_admin1")
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3D Cat {suffix}", "slug": f"s3d-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={"categoryId": cat["id"], "title": f"S3D Course {suffix}", "defaultDocReadingSeconds": 5, "allowStudents": True, "allowCommunityUsers": True},
    ).json()
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})

    # Module 1: 1 video + 1 document (with 3Q assessment)
    mod1 = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module 1", "sequenceOrder": 1, "isPublished": True},
    ).json()
    v_les = client.post(
        f"/api/v1/admin/courses/modules/{mod1['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Video Lesson", "lessonType": "video", "videoProvider": "local", "durationSeconds": 10, "isPublished": True},
    ).json()
    d_les = client.post(
        f"/api/v1/admin/courses/modules/{mod1['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Doc Lesson", "lessonType": "document", "isPublished": True},
    ).json()
    doc_mat = client.post(
        f"/api/v1/admin/courses/lessons/{d_les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Policy PDF"},
        files={"file": ("p.pdf", _make_pdf_bytes(1), "application/pdf")},
    ).json()
    assess = client.put(
        f"/api/v1/admin/courses/materials/{doc_mat['id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "title": "Doc Check",
            "publish": True,
            "questions": [
                {"questionText": "Q1 conceptual", "options": [{"id": "a", "text": "A"}, {"id": "b", "text": "B"}, {"id": "c", "text": "C"}], "correctOptionId": "a", "displayOrder": 1},
                {"questionText": "Q2 conceptual", "options": [{"id": "a", "text": "A"}, {"id": "b", "text": "B"}, {"id": "c", "text": "C"}], "correctOptionId": "b", "displayOrder": 2},
                {"questionText": "Q3 conceptual", "options": [{"id": "a", "text": "A"}, {"id": "b", "text": "B"}, {"id": "c", "text": "C"}], "correctOptionId": "c", "displayOrder": 3},
            ],
        },
    ).json()
    qids = [q["id"] for q in assess["questions"]]

    # Module 2: 1 text + 1 external_resource
    mod2 = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Module 2", "sequenceOrder": 2, "isPublished": True},
    ).json()
    t_les = client.post(
        f"/api/v1/admin/courses/modules/{mod2['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Text Lesson", "lessonType": "text", "contentText": "Read this carefully.", "isPublished": True},
    ).json()
    e_les = client.post(
        f"/api/v1/admin/courses/modules/{mod2['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "External Lesson", "lessonType": "external_resource", "resourceUrl": "https://example.org/guide", "isPublished": True},
    ).json()

    # Module 3: empty module (must not auto-complete!)
    mod3 = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "Empty Module", "sequenceOrder": 3, "isPublished": True},
    ).json()

    # Check analytics before any completions: averageCompletionSeconds is None
    an0 = client.get(f"/api/v1/admin/courses/{course['id']}/analytics")
    assert an0.status_code == 200
    assert an0.json()["completedLearners"] == 0
    assert an0.json()["averageCompletionSeconds"] is None

    # Student enrols -> 0/4 = 0%
    stu_csrf, stu_id = _seed_student_login(client, db_session, "S3D_01", "s3d_stu1")
    client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": stu_csrf})

    # Learner cannot access admin analytics
    assert client.get(f"/api/v1/admin/courses/{course['id']}/analytics").status_code == 403

    p0 = client.get(f"/api/v1/courses/{course['id']}/progress")
    assert p0.status_code == 200
    assert p0.json()["totalActivities"] == 4
    assert p0.json()["completedActivities"] == 0
    assert p0.json()["progressPercentage"] == 0.0
    assert p0.json()["modules"][2]["isCompleted"] is False

    # Manual acknowledgements cannot award protected lesson credit.
    for lesson in (v_les, d_les):
        rejected = client.post(
            f"/api/v1/courses/{course['id']}/lessons/{lesson['id']}/complete",
            headers={"X-CSRF-Token": stu_csrf},
        )
        assert rejected.status_code == (400 if lesson == v_les else 403)
    locked_url = f"/api/v1/courses/{course['id']}/lessons/{t_les['id']}"
    assert client.get(locked_url).status_code == 403
    assert client.get(f"/api/v1/courses/{course['id']}/progress").json()["completedActivities"] == 0

    # Complete Video (1/4 = 25%, Mod 1 = 50%)
    _complete_video_lesson(client, db_session, stu_csrf, course["id"], v_les["id"], 10)
    assert client.get(locked_url).is_success
    p1 = client.get(f"/api/v1/courses/{course['id']}/progress").json()
    assert p1["completedActivities"] == 1
    assert p1["progressPercentage"] == 25.0
    assert p1["modules"][0]["progressPercentage"] == 50.0
    assert p1["modules"][0]["isCompleted"] is False

    # Complete Document reading (still requires passing 3Q assessment!)
    _complete_doc_material(client, db_session, stu_csrf, course["id"], d_les["id"], doc_mat["id"], 5)
    p_doc_unpassed = client.get(f"/api/v1/courses/{course['id']}/progress").json()
    assert p_doc_unpassed["completedActivities"] == 1
    assert p_doc_unpassed["modules"][0]["isCompleted"] is False

    # Pass 3Q assessment (2/4 = 50%, Mod 1 = 100% completed!)
    sub = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{d_les['id']}/materials/{doc_mat['id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "b"}, {"questionId": qids[2], "selectedOptionId": "c"}]},
    )
    assert sub.status_code == 200 and sub.json()["passed"] is True
    p2 = client.get(f"/api/v1/courses/{course['id']}/progress").json()
    assert p2["completedActivities"] == 2
    assert p2["progressPercentage"] == 50.0
    assert p2["modules"][0]["isCompleted"] is True
    assert p2["modules"][0]["progressPercentage"] == 100.0

    # Complete Text & External Resource lessons (CSRF enforced; cannot call /complete on video lesson)
    assert client.post(f"/api/v1/courses/{course['id']}/lessons/{t_les['id']}/complete").status_code == 403
    assert (
        client.post(
            f"/api/v1/courses/{course['id']}/lessons/{v_les['id']}/complete",
            headers={"X-CSRF-Token": stu_csrf},
        ).status_code
        == 400
    )

    # Backdate enrolment slightly so elapsed completion time > 0
    enr_row = (
        db_session.query(CourseEnrolment)
        .filter(CourseEnrolment.course_id == uuid.UUID(course["id"]), CourseEnrolment.user_id == uuid.UUID(stu_id))
        .first()
    )
    assert enr_row is not None
    enr_row.enrolled_at = utc_now() - timedelta(seconds=120)
    db_session.commit()

    assert (
        client.post(
            f"/api/v1/courses/{course['id']}/lessons/{t_les['id']}/complete",
            headers={"X-CSRF-Token": stu_csrf},
        ).json()["progressPercentage"]
        == 75.0
    )
    final_p = client.post(
        f"/api/v1/courses/{course['id']}/lessons/{e_les['id']}/complete",
        headers={"X-CSRF-Token": stu_csrf},
    ).json()
    assert final_p["completedActivities"] == 4
    assert final_p["progressPercentage"] == 100.0
    assert final_p["isCompleted"] is True
    assert final_p["enrolmentStatus"] == "completed"
    assert final_p["completedAt"] is not None

    # Check persisted totals after dropping both the browser session and ORM cache.
    assert client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": stu_csrf}).is_success
    db_session.expire_all()
    assert client.get(f"/api/v1/courses/{course['id']}/progress").status_code == 401
    login = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": "S3D_01", "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert login.status_code == 200
    restored = client.get(f"/api/v1/courses/{course['id']}/progress").json()
    assert restored["completedActivities"] == 4
    assert restored["isCompleted"] is True

    # Enrolments/me reflects completed course & 100% progress
    me_enrols = client.get("/api/v1/courses/enrolments/me").json()
    assert me_enrols[0]["isCompleted"] is True
    assert me_enrols[0]["progressPercentage"] == 100.0

    # Community user enrols and cancels -> must NOT count as active or completed
    cu_csrf, _ = _seed_community_login(client, db_session, "s3d_comm1")
    enr_cu = client.post(f"/api/v1/courses/{course['id']}/enrol", headers={"X-CSRF-Token": cu_csrf}).json()
    client.post(f"/api/v1/courses/enrolments/{enr_cu['id']}/cancel", headers={"X-CSRF-Token": cu_csrf})

    # Admin analytics & course listing reflect completedCount=1, averageCompletionSeconds >= 100
    _seed_admin_login(client, db_session, "s3d_admin1b")
    an = client.get(f"/api/v1/admin/courses/{course['id']}/analytics").json()
    assert an["totalEnrolments"] == 2
    assert an["activeLearners"] == 0
    assert an["completedLearners"] == 1
    assert an["cancelledEnrolments"] == 1
    assert an["overallCompletionRatePercentage"] == 100.0
    assert an["averageCompletionSeconds"] is not None and an["averageCompletionSeconds"] >= 100
    assert an["totalVideoWatchedSeconds"] >= 10
    assert an["totalDocActiveReadingSeconds"] >= 5
    assert len(an["learners"]) == 1
    assert an["learners"][0]["enrolmentStatus"] == "completed"
