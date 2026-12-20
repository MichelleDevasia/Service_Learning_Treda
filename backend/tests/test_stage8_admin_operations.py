from datetime import timedelta
from uuid import UUID

from app.models.assessment import AssignmentSubmission
from app.models.audit import LmsAuditLog
from app.models.user import AuthAuditLog, User, utc_now
from test_stage3d_course_completion_and_analytics import _seed_community_login
from test_stage4_module_assessments import stage4


def test_dashboard_and_read_only_audit(stage4, client, db_session):
    _, _, _, assignment_id, _, _ = stage4
    dashboard_path = "/api/v1/admin/dashboard"
    audit_path = "/api/v1/admin/audit-logs"
    now = utc_now()
    manager = db_session.query(User).filter_by(username="moduleadmin").one()
    for i in range(27):
        db_session.add(LmsAuditLog(
            actor_user_id=manager.id, action="BOOKING_ADMIN_CONFIRMED", details=f"Confirmed consultation {i}",
            entity_type="course_booking", created_at=now - timedelta(minutes=i),
            ip_address="127.0.0.1", metadata_json={"secret": "private fixture"},
        ))
    db_session.add(AuthAuditLog(
        actor_user_id=manager.id, action="USER_SUSPENDED", category="User Management", details="Suspended fixture",
        created_at=now - timedelta(days=2),
    ))
    db_session.commit()
    assert client.get(audit_path).is_success

    _seed_community_login(client, db_session, "ops_learner")
    learner = db_session.query(User).filter_by(username="ops_learner").one()
    db_session.add(AssignmentSubmission(
        assignment_id=UUID(assignment_id), student_id=learner.id, submission_type="text",
        reference_code="OPS-001", status="late", text_content="Private assignment contents",
    ))
    db_session.commit()
    assert client.get(dashboard_path).status_code == 403
    assert client.get(audit_path).status_code == 403
    client.cookies.clear()
    assert client.get(audit_path).status_code == 401

    login = client.post("/api/v1/auth/login/admin", json={
        "username": "moduleadmin", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test",
    })
    assert login.is_success, login.text
    dashboard = client.get(dashboard_path)
    assert dashboard.is_success, dashboard.text
    assert dashboard.headers["cache-control"] == "private, no-store"
    summary = dashboard.json()
    assert summary["stats"]["totalCourses"] == 1
    assert summary["stats"]["totalUsers"] == 1
    assert summary["stats"]["enrolledStudents"] == 0
    assert summary["stats"]["pendingEvaluations"] == 1
    assert summary["pendingSubmissions"][0]["title"] == "Upload work"
    assert "Private assignment contents" not in dashboard.text
    assert any(row["action"] == "BOOKING_ADMIN_CONFIRMED" for row in summary["recentLogs"])

    params = {"source": "lms", "actor": "MODULEADMIN", "action": "booking_admin_confirmed"}
    first = client.get(audit_path, params=params)
    assert first.is_success, first.text
    assert len(first.json()["items"]) == 25 and first.json()["nextOffset"] == 25
    assert first.json()["items"][0]["details"] == "Confirmed consultation 0"
    assert first.json()["items"][0]["category"] == "Bookings"
    assert "private fixture" not in first.text and "127.0.0.1" not in first.text
    second = client.get(audit_path, params={**params, "offset": 25}).json()
    assert len(second["items"]) == 2 and second["nextOffset"] is None
    dated = client.get(audit_path, params={
        **params, "start": (now - timedelta(seconds=30)).isoformat(),
        "end": (now + timedelta(seconds=30)).isoformat(),
    }).json()
    assert len(dated["items"]) == 1
    auth = client.get(audit_path, params={"source": "auth", "search": "Suspended fixture"}).json()
    assert auth["items"][0]["action"] == "USER_SUSPENDED"
    assert client.post(audit_path, json={}).status_code == 405
    assert client.delete(audit_path).status_code == 405
