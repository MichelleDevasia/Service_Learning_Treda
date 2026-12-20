from datetime import timedelta
from uuid import UUID, uuid4
from test_stage3d_course_completion_and_analytics import _seed_community_login

from app.api.v1.academic_calendar import campus_today
from app.core.security import utc_now
from app.models.academic import StudentAcademicEnrolment
from app.models.academic_calendar import AcademicCalendarEntry
from app.models.course import CourseCategory, Course, CourseEnrolment
from app.models.feedback_and_remarks import FinalExaminationResult
from test_phase2_csrf_and_quiz_enforcement import (
    _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture,
)

tasks = "/api/v1/student/tasks"
sync = "/api/v1/notifications/sync"
read = "/api/v1/notifications/read"
reports = "/api/v1/admin/reports/"


def test_private_tasks(client, db_session):
    owner, token = _seed_student_login(client, db_session, "PT001", "owner")
    headers = {"X-CSRF-Token": token}
    body = dict(text="Study", priority="high", category="Home", dueDate=str(campus_today()))
    assert client.post(tasks, json=body).status_code == 403
    assert client.post(tasks, json={**body, "text": " "}, headers=headers).status_code == 422
    assert client.post(tasks + "/import?account=" + str(uuid4()), json=[], headers=headers).status_code == 403
    for _ in range(2):
        rows = client.post(tasks + "/import?account=" + str(owner.id), json=[dict(body, id="todo_1")], headers=headers).json()
        assert len(rows) == 1
    created = client.post(tasks, json=dict(body, dueDate=""), headers=headers).json()
    assert client.delete(tasks + "/" + created["id"], headers=headers).is_success
    link = tasks + "/" + rows[0]["id"]
    notice, = client.post(sync, headers=headers).json()
    assert "Due today" in notice["message"] and not notice["read"]
    assert client.post(read, json=[notice["id"]], headers=headers).is_success
    client.cookies.clear()
    _, other = _seed_student_login(client, db_session, "PT002", "other")
    assert client.get(tasks).json() == []
    assert client.post(sync, headers={"X-CSRF-Token": other}).json() == []
    assert client.delete(link, headers={"X-CSRF-Token": other}).status_code == 404
    client.cookies.clear()
    result = client.post("/api/v1/auth/login/student", json={
        "studentIdOrUsername": "PT001", "password": "StudentPass123", "captchaToken": "treda_verified_token_test"})
    headers = {"X-CSRF-Token": result.json()["csrfToken"]}
    assert client.get(tasks).json() == rows
    assert client.post(sync, headers=headers).json()[0]["read"]
    assert client.put(link, json=dict(body, text="Done", completed=True), headers=headers).is_success
    assert client.get(tasks).json()[0]["completed"]
    assert client.post(sync, headers=headers).json() == []


def test_inbox_reports(client, db_session):
    user, token = _seed_student_login(client, db_session, "PT003", "student3")
    ctx = _seed_academic_and_quiz_fixture(db_session, user)
    enrol = db_session.query(StudentAcademicEnrolment).one()
    announcement = AcademicCalendarEntry(semester_id=enrol.current_semester_id, academic_year_id=enrol.academic_year_id,
        kind="announcement", title="New notice", details="Library", location="", event_date=campus_today())
    result = FinalExaminationResult(student_id=user.id, exam_name="Written", subject_name="Ethics",
                                    subject_code="ETH", released=False, marks_obtained=80)
    category = CourseCategory(name="Category", slug="category")
    db_session.add_all([announcement, result, category])
    db_session.flush()
    course = Course(category_id=category.id, title="Training", slug="training", status="published", access_days=3)
    db_session.add(course)
    db_session.flush()
    db_session.add(CourseEnrolment(user_id=user.id, course_id=course.id))
    db_session.commit()
    headers = {"X-CSRF-Token": token}

    def messages():
        response = client.post(sync, headers=headers)
        assert response.is_success, response.text
        return response.text

    first = messages()
    assert "Course access ends" in first and "Library" in first and "Assignment due" in first and "Written" not in first
    announcement.cancelled = True
    course.access_days = None
    course.access_ends_at = utc_now() - timedelta(hours=2)
    result.released = True
    db_session.commit()
    assert client.post("/api/v1/student/assessments/assignments/" + ctx["assignment_id"] + "/submit",
                       data={"submissionType": "text", "textContent": "My work"}, headers=headers).is_success
    second = messages()
    assert "expired" in second and "Library" not in second and "Assignment due" not in second and "Written" in second
    result.released = False
    db_session.commit()
    assert "Written" not in messages()
    today = str(campus_today())
    dates = {"start": today, "end": today}
    assert client.get(reports + "Exams", params=dates).status_code == 403
    client.cookies.clear()
    headers = {"X-CSRF-Token": _seed_admin_login(client, db_session, "reportadmin")}
    assert "Grading pending" in messages()
    for kind in ("Attendance", "Assignments", "Exams", "Quizzes", "Enrolments", "Finals", "Certificates"):
        response = client.get(reports + kind, params=dates)
        assert response.is_success, response.text
        assert len(response.json()) == int(kind in ("Assignments", "Enrolments"))
    result.released = True
    db_session.commit()
    assert client.get(reports + "Exams", params=dates).json()[0]["score"] == 80
    assert client.get(reports + "Exams", params=dict(dates, start="2000-01-01")).status_code == 422


def test_community_reminders(client, db_session):
    token, uid = _seed_community_login(client, db_session, "recipients")
    headers = {"X-CSRF-Token": token}
    assert client.get(tasks).status_code == 403
    category = CourseCategory(name="Class", slug="class")
    db_session.add(category)
    db_session.flush()
    course = Course(category_id=category.id, title="Short course", slug="short", status="published",
                    access_ends_at=utc_now() + timedelta(days=8))
    db_session.add(course)
    db_session.flush()
    db_session.add(CourseEnrolment(course_id=course.id, user_id=UUID(uid)))
    db_session.commit()
    assert client.post(sync, headers=headers).json() == []
    course.access_ends_at = utc_now() + timedelta(days=5)
    db_session.commit()
    notice, = client.post(sync, headers=headers).json()
    assert "Upcoming" in notice["message"]
    assert client.post(read, headers=headers, json=[notice["id"]]).is_success
    course.access_ends_at = utc_now() + timedelta(hours=10)
    db_session.commit()
    notice, = client.post(sync, headers=headers).json()
    assert "Within 24 hours" in notice["message"] and not notice["read"]
    course.status = "archived"
    db_session.commit()
    assert client.post(sync, headers=headers).json() == []
