from uuid import UUID, uuid4

from app.models.academic import StudentAcademicEnrolment
from app.models.course import Course, CourseCategory, CourseEnrolment, CourseModule
from app.models.user import User
from test_phase2_csrf_and_quiz_enforcement import (
    _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture,
)
from test_stage3d_course_completion_and_analytics import _seed_community_login

ROOT = "/api/v1/admin/enrolled-students"


def test_directory(client, db_session):
    db = db_session
    assert client.get(ROOT).status_code == 401
    student, _ = _seed_student_login(client, db, "EN001", "pupil")
    _seed_academic_and_quiz_fixture(db, student)
    assert client.get(ROOT).status_code == 403
    _, uid = _seed_community_login(client, db, "learner")
    category = CourseCategory(name="Community", slug="community")
    db.add(category)
    db.flush()
    course = Course(category_id=category.id, title="Training", slug="training", status="published")
    db.add(course)
    db.flush()
    db.add(CourseModule(course_id=course.id, title="Skills", sequence_order=1))
    db.add(CourseEnrolment(course_id=course.id, user_id=UUID(uid)))
    db.commit()
    path = f"{ROOT}/community/{course.id}"
    assert client.get(path).status_code == 403
    _seed_admin_login(client, db, "manager")
    catalogue = client.get(ROOT).json()
    for kind, sub in [("academic", "subject"), ("community", "module")]:
        item = next(c for c in catalogue[kind] if kind == "academic" or c["id"] == str(course.id))
        child = item["children"][0]
        assert item["count"] == child["count"] == 1
        result = client.get(f"{ROOT}/{kind}/{item['id']}")
        assert "no-store" in result.headers["cache-control"]
        rows = result.json()
        assert len(rows) == 1 and rows == client.get(f"{ROOT}/{sub}/{child['id']}").json()
        if kind == "academic":
            assert rows[0]["studentId"] == "EN001" and rows[0]["email"] == student.email
            assert "Semester 1" in rows[0]["placement"]
        else:
            assert rows[0]["accountId"] == uid and rows[0]["studentId"] is None
    assert client.get(f"{ROOT}/subject/{uuid4()}").status_code == 404
    db.query(CourseEnrolment).one().status = "cancelled"
    db.query(StudentAcademicEnrolment).one().status = "deferred"
    db.commit()
    assert client.get(path).json() == []
    assert client.get(path+"?history=true").json()[0]["status"] == "cancelled"
    assert client.get(ROOT).json()["academic"][0]["count"] == 0
    admin = db.query(User).filter_by(username="manager").one()
    admin.admin_profile.is_super_admin = False
    admin.admin_profile.is_faculty = True
    db.commit()
    assert client.get(ROOT).status_code == client.get(path).status_code == 403


def test_all_registered_without_enrolment(client, db_session):
    db = db_session
    path = ROOT + "/all"
    assert client.get(path).status_code == 401
    pupil, _ = _seed_student_login(client, db, "ALL001", "unenrolled")
    assert client.get(path).status_code == 403
    _, uid = _seed_community_login(client, db, "visitor")
    assert client.get(path).status_code == 403
    pupil.student_profile.address = "Test address"
    pupil.mobile = "1234567890"
    pupil.status = "suspended"
    db.get(User, UUID(uid)).community_profile.qualification = "Degree"
    db.add(User(full_name="Incomplete", username="pending", email="pending@example.org", role="student"))
    db.commit()
    _seed_admin_login(client, db, "manager")
    response = client.get(path)
    assert "no-store" in response.headers["cache-control"]
    rows = {r["username"]: r for r in response.json()}
    assert set(rows) == {"unenrolled", "visitor", "pending"}
    assert rows["pending"]["studentId"] is None and not rows["pending"]["verified"]
    assert rows["visitor"]["qualification"] == "Degree"
    assert rows["unenrolled"]["studentId"] == "ALL001"
    assert rows["unenrolled"]["address"] == "Test address"
    assert rows["unenrolled"]["mobile"] == "1234567890"
    assert all(not r["academic"] and not r["community"] for r in rows.values())
    assert "password" not in response.text and "token" not in response.text
    _seed_academic_and_quiz_fixture(db, pupil)
    assert next(r for r in client.get(path).json() if r["username"] == "unenrolled")["academic"]
    admin = db.query(User).filter_by(username="manager").one()
    admin.admin_profile.is_super_admin = False
    admin.admin_profile.is_faculty = True
    db.commit()
    assert client.get(path).status_code == 403


def test_manual_enrolment(client, db_session):
    from app.models.audit import LmsAuditLog
    db = db_session
    other, _ = _seed_student_login(client, db, "BASE01", "fixture")
    _seed_academic_and_quiz_fixture(db, other)
    _, community_uid = _seed_community_login(client, db, "community")
    pupil, csrf = _seed_student_login(client, db, "MSW03", "existing")
    cookies = dict(client.cookies)
    path = ROOT + f"/all/{pupil.id}"
    assert client.get(path+"/choices").status_code == 403
    assert client.get("/api/v1/student/academic/enrolment").status_code == 404
    headers = {"X-CSRF-Token": _seed_admin_login(client, db, "registrar")}
    choices = client.get(path+"/choices").json()
    sem = choices["academic"][0]
    academic = dict(kind="academic", semesterId=sem["id"], programmeId=sem["programmeId"],
                    yearId=choices["years"][0]["id"])
    course = dict(kind="community", courseId=choices["community"][0]["id"])
    post = path+"/enrol"
    assert client.post(post, json=academic).status_code == 403
    assert client.post(post, headers=headers, json={**academic, "semesterId":str(uuid4())}).status_code == 404
    target = ROOT + f"/all/{community_uid}"
    assert client.get(target+"/choices").json()["academic"] == []
    assert client.post(target+"/enrol", headers=headers, json=academic).status_code == 422
    assert client.post(target+"/enrol", headers=headers, json=course).status_code == 201
    for body in (academic, course):
        result = client.post(post, headers=headers, json=body)
        assert result.status_code == 201, result.text
        assert client.post(post, headers=headers, json=body).status_code == 409
    account = next(r for r in client.get(ROOT+"/all").json() if r["username"] == "existing")
    assert len(account["enrolments"]) == 2 and account["academic"] and account["community"]
    admin = db.query(User).filter_by(username="registrar").one()
    assert db.query(LmsAuditLog).filter_by(actor_user_id=admin.id, action="COURSE_ENROLLED").count() == 2
    client.cookies.clear()
    client.cookies.update(cookies)
    assert client.get("/api/v1/student/academic/enrolment").is_success
    assert client.get("/api/v1/student/academic/subjects").json()[0]["name"] == sem["subjects"][0]
    assert client.get("/api/v1/courses/enrolments/me").json()[0]["courseId"] == course["courseId"]
    assert client.post(post, json=course, headers={"X-CSRF-Token":csrf}).status_code == 403
