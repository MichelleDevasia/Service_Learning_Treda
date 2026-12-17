from datetime import timedelta

from app.models.audit import LmsAuditLog
from app.models.user import User, utc_now
from test_stage3d_course_completion_and_analytics import _seed_admin_login, _seed_student_login


def test_class_schedule_and_attendance_are_scoped(client, db_session):
    academic = "/api/v1/admin/academic"
    path = academic + "/class-sessions"
    student_path = "/api/v1/student/academic/class-sessions"
    admin_headers = {"X-CSRF-Token": _seed_admin_login(client, db_session, "timetable_admin")}

    def staff_login():
        login = client.post("/api/v1/auth/login/admin", json={
            "username": "timetable_admin", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test",
        })
        assert login.is_success, login.text
        return {"X-CSRF-Token": login.json()["csrfToken"]}

    def create(suffix, **data):
        response = client.post(academic + suffix, headers=admin_headers, json=data)
        assert response.is_success, response.text
        return response.json()

    p = create("/programmes", code="TTS", name="Academic Timetable", totalSemesters=2, autoCreateSemesters=True)
    semester, other_semester = client.get(academic + f"/programmes/{p['id']}/semesters").json()
    subject = create("/subjects", code="TTS101", name="Practice", credits=2, hours=12)
    mapping = create(f"/semesters/{semester['id']}/subjects", subjectId=subject["id"])
    other_mapping = create(f"/semesters/{other_semester['id']}/subjects", subjectId=subject["id"])
    first_year = create("/years", label="First test cohort", isCurrent=True)
    second_year = create("/years", label="Other test cohort")
    enrolments = []
    for n, year in enumerate((first_year, second_year, first_year), 1):
        identity = f"TT{n:03}"
        _seed_student_login(client, db_session, identity, "timetable_" + str(n))
        user = db_session.query(User).filter_by(username="timetable_" + str(n)).one()
        admin_headers = staff_login()
        enrolments.append(create("/enrolments", studentUserId=str(user.id), programmeId=p["id"],
                                 academicYearId=year["id"], currentSemesterId=semester["id"]))

    starts_at = utc_now() - timedelta(minutes=5)
    body = {"mappingId": mapping["id"], "academicYearId": first_year["id"], "title": "Practice session",
            "location": "Room 20", "startsAt": starts_at.isoformat(), "endsAt": (starts_at + timedelta(hours=1)).isoformat()}
    assert client.post(path, headers=admin_headers, json={**body, "endsAt": body["startsAt"]}).status_code == 422
    created = client.post(path, headers=admin_headers, json=body)
    assert created.status_code == 201, created.text
    session_id = created.json()["id"]
    for changes in ({"academicYearId": second_year["id"], "title": "Other cohort"},
                    {"mappingId": other_mapping["id"], "title": "Other semester"}):
        assert client.post(path, headers=admin_headers, json={**body, **changes}).is_success
    future = client.post(path, headers=admin_headers, json={
        **body, "startsAt": (starts_at + timedelta(days=1)).isoformat(),
        "endsAt": (starts_at + timedelta(days=1, hours=1)).isoformat(),
    }).json()
    attendance = f"{path}/{session_id}/attendance"
    roster = client.get(attendance).json()
    assert {row["enrolmentId"] for row in roster} == {enrolments[0]["id"], enrolments[2]["id"]}
    mark = {"enrolmentId": enrolments[0]["id"], "status": "present"}
    assert client.put(attendance, json={"entries": [mark]}).status_code == 403
    assert client.put(f"{path}/{future['id']}/attendance", headers=admin_headers, json={"entries": [mark]}).status_code == 409
    assert client.put(attendance, headers=admin_headers, json={
        "entries": [mark, {"enrolmentId": enrolments[1]["id"], "status": "absent"}],
    }).status_code == 422
    assert all(row["status"] is None for row in client.get(attendance).json())
    saved = client.put(attendance, headers=admin_headers, json={"entries": [mark]})
    assert saved.is_success, saved.text
    assert client.put(f"{path}/{session_id}", headers=admin_headers, json=body).status_code == 409
    assert client.post(f"{path}/{session_id}/cancel", headers=admin_headers).status_code == 409
    assert client.post(f"{path}/{future['id']}/cancel", headers=admin_headers).is_success
    assert db_session.query(LmsAuditLog).filter_by(action="CLASS_ATTENDANCE_UPDATED").count() == 1

    for number, expected_title, expected_mark in ((1, "Practice session", "present"),
                                                   (2, "Other cohort", None),
                                                   (3, "Practice session", None)):
        login = client.post("/api/v1/auth/login/student", json={
            "studentIdOrUsername": f"TT{number:03}", "password": "StudentPass123",
            "captchaToken": "treda_verified_token_test",
        })
        assert login.is_success, login.text
        response = client.get(student_path)
        assert response.is_success, response.text
        row, = response.json()
        assert row["title"] == expected_title and row["attendance"] == expected_mark
        assert row["markedCount"] is None
        assert client.get(attendance).status_code == 403
