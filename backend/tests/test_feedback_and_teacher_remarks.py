from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.course import Course, CourseCategory, CourseEnrolment
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin(client: TestClient, db: Session, username: str = "fb_admin") -> str:
    admin = User(
        full_name="Feedback Admin",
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


def _seed_student(db: Session, *, username: str, student_id: str) -> User:
    stu = User(
        full_name=f"Student {username}",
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
    return stu


def _login_student(client: TestClient, student_id: str) -> str:
    r = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": student_id, "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert r.status_code == 200, r.text
    return r.json()["csrfToken"]


def test_course_feedback_workflow_validation_analytics_and_privacy(
    client: TestClient, db_session: Session
):
    csrf = _seed_admin(client, db_session, "fb_admin1")

    cat = CourseCategory(name="Clinical Practice", slug="clinical-practice", is_active=True)
    db_session.add(cat)
    db_session.flush()
    course = Course(
        category_id=cat.id,
        title="Trauma Informed Care",
        slug="trauma-informed-care",
        status="published",
        allow_students=True,
    )
    db_session.add(course)
    db_session.flush()

    stu1 = _seed_student(db_session, username="fb_stu1", student_id="FB-001")
    stu2 = _seed_student(db_session, username="fb_stu2", student_id="FB-002")

    # Enrol stu1 only; stu2 is unrelated
    db_session.add(CourseEnrolment(course_id=course.id, user_id=stu1.id, status="active"))
    db_session.commit()

    # Admin creates feedback form & adds all 4 question types
    form_res = client.post(
        "/api/v1/admin/feedback/forms",
        headers={"X-CSRF-Token": csrf},
        json={"courseId": str(course.id), "title": "Course Evaluation", "instructions": "Be candid."},
    )
    assert form_res.status_code == 201, form_res.text
    form_id = form_res.json()["id"]

    q_star = client.post(
        f"/api/v1/admin/feedback/forms/{form_id}/questions",
        headers={"X-CSRF-Token": csrf},
        json={"questionType": "star_rating", "questionText": "Overall Quality", "isRequired": True},
    ).json()
    q_text = client.post(
        f"/api/v1/admin/feedback/forms/{form_id}/questions",
        headers={"X-CSRF-Token": csrf},
        json={"questionType": "text", "questionText": "Optional Comments", "isRequired": False},
    ).json()
    q_mc = client.post(
        f"/api/v1/admin/feedback/forms/{form_id}/questions",
        headers={"X-CSRF-Token": csrf},
        json={"questionType": "multiple_choice", "questionText": "Pacing", "isRequired": True, "options": ["Too Slow", "Just Right", "Too Fast"]},
    ).json()
    q_yn = client.post(
        f"/api/v1/admin/feedback/forms/{form_id}/questions",
        headers={"X-CSRF-Token": csrf},
        json={"questionType": "yes_no", "questionText": "Recommend?", "isRequired": True},
    ).json()

    # Draft form is not visible to enrolled student
    _login_student(client, "FB-001")
    assert client.get(f"/api/v1/courses/{course.id}/feedback-forms").json() == []

    # Publish form
    csrf = _seed_admin(client, db_session, "fb_admin2")
    assert client.post(f"/api/v1/admin/feedback/forms/{form_id}/publish", headers={"X-CSRF-Token": csrf}).status_code == 200

    # Unrelated student cannot access
    _login_student(client, "FB-002")
    assert client.get(f"/api/v1/courses/{course.id}/feedback-forms").status_code == 403
    assert client.get(f"/api/v1/admin/feedback/forms/{form_id}/analytics").status_code == 403

    # Enrolled student sees form; missing required answer rejected
    stu_csrf = _login_student(client, "FB-001")
    forms = client.get(f"/api/v1/courses/{course.id}/feedback-forms").json()
    assert len(forms) == 1
    assert forms[0]["hasSubmitted"] is False

    bad_sub = client.post(
        f"/api/v1/feedback-forms/{form_id}/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={"answers": [{"questionId": q_star["id"], "ratingValue": 5}]},
    )
    assert bad_sub.status_code == 400

    # Valid submission with optional text question left blank
    good_sub = client.post(
        f"/api/v1/feedback-forms/{form_id}/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={
            "answers": [
                {"questionId": q_star["id"], "ratingValue": 5},
                {"questionId": q_mc["id"], "choiceValue": "Just Right"},
                {"questionId": q_yn["id"], "booleanValue": True},
            ]
        },
    )
    assert good_sub.status_code == 200, good_sub.text

    # Duplicate submission blocked
    assert (
        client.post(
            f"/api/v1/feedback-forms/{form_id}/submit",
            headers={"X-CSRF-Token": stu_csrf},
            json={
                "answers": [
                    {"questionId": q_star["id"], "ratingValue": 4},
                    {"questionId": q_mc["id"], "choiceValue": "Just Right"},
                    {"questionId": q_yn["id"], "booleanValue": True},
                ]
            },
        ).status_code
        == 400
    )

    # Admin analytics reflects response & rating average
    _seed_admin(client, db_session, "fb_admin3")
    analytics = client.get(f"/api/v1/admin/feedback/forms/{form_id}/analytics").json()
    assert analytics["eligibleStudentsCount"] == 1
    assert analytics["responsesReceivedCount"] == 1
    assert analytics["completionPercentage"] == 100.0
    assert analytics["ratingAverages"][0]["averageRating"] == 5.0
    assert len(analytics["submissions"]) == 1


def test_teacher_remarks_draft_publish_and_student_isolation(
    client: TestClient, db_session: Session
):
    csrf = _seed_admin(client, db_session, "rem_admin1")
    stu1 = _seed_student(db_session, username="rem_stu1", student_id="REM-001")
    stu2 = _seed_student(db_session, username="rem_stu2", student_id="REM-002")

    res_create = client.post(
        "/api/v1/admin/assessments/final-results",
        headers={"X-CSRF-Token": csrf},
        json={
            "examName": "End-Semester Exam (Nov 2026)",
            "subjectCode": "MSW-201",
            "subjectName": "Clinical Social Work",
            "studentId": str(stu1.id),
            "marksObtained": 88,
            "maxMarks": 100,
            "grade": "A+",
        },
    )
    assert res_create.status_code == 201, res_create.text
    result_id = res_create.json()["id"]

    # Save draft remark
    draft = client.put(
        f"/api/v1/admin/assessments/final-results/{result_id}/remark",
        headers={"X-CSRF-Token": csrf},
        json={
            "remarkText": "Strong analytical depth.",
            "positiveFeedback": "Excellent case conceptualization.",
            "areasForImprovement": "Include more citations.",
            "status": "draft",
        },
    )
    assert draft.status_code == 200
    assert draft.json()["teacherRemark"]["status"] == "draft"

    # Student 1 does NOT see draft remark, sees unchanged score
    _login_student(client, "REM-001")
    s1_results = client.get("/api/v1/student/assessments/final-results").json()
    assert len(s1_results) == 1
    assert s1_results[0]["marksObtained"] == 88
    assert s1_results[0]["percentage"] == 88
    assert s1_results[0]["teacherRemark"] is None

    # Publish remark
    csrf = _seed_admin(client, db_session, "rem_admin2")
    pub = client.put(
        f"/api/v1/admin/assessments/final-results/{result_id}/remark",
        headers={"X-CSRF-Token": csrf},
        json={
            "remarkText": "Strong analytical depth.",
            "positiveFeedback": "Excellent case conceptualization.",
            "areasForImprovement": "Include more citations.",
            "status": "published",
        },
    )
    assert pub.status_code == 200
    assert pub.json()["teacherRemark"]["status"] == "published"

    # Student 1 sees published remark
    _login_student(client, "REM-001")
    s1_pub = client.get("/api/v1/student/assessments/final-results").json()
    assert s1_pub[0]["teacherRemark"]["remarkText"] == "Strong analytical depth."
    assert s1_pub[0]["teacherRemark"]["positiveFeedback"] == "Excellent case conceptualization."

    # Student 2 cannot see Student 1's results or remarks
    _login_student(client, "REM-002")
    s2_results = client.get("/api/v1/student/assessments/final-results").json()
    assert s2_results == []
