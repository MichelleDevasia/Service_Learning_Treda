from datetime import timedelta
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.academic import (
    AcademicProgramme,
    AcademicYear,
    ProgrammeSemesterSubject,
    Semester,
    StudentAcademicEnrolment,
    Subject,
)
from app.models.assessment import (
    AssessmentAssignment,
    AssessmentQuiz,
    QuestionBank,
    QuestionBankQuestion,
    QuizAttempt,
)
from app.models.course import Course, CourseCategory
from app.models.feedback_and_remarks import CourseFeedbackForm, CourseFeedbackQuestion
from app.models.user import AdminProfile, StudentProfile, User


def _seed_admin_login(client: TestClient, db: Session, username: str) -> str:
    admin = User(
        full_name="Phase2 Security Admin",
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
    res = client.post(
        "/api/v1/auth/login/admin",
        json={"username": username, "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    )
    assert res.status_code == 200, res.text
    return res.json()["csrfToken"]


def _seed_student_login(client: TestClient, db: Session, student_id: str, username: str) -> tuple[User, str]:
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
    res = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": student_id, "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert res.status_code == 200, res.text
    return stu, res.json()["csrfToken"]


def _seed_academic_and_quiz_fixture(db: Session, student: User) -> dict:
    prog = AcademicProgramme(
        code=f"P-{uuid.uuid4().hex[:4]}",
        name="MSW Test",
        department="Social Work",
        total_semesters=2,
        is_active=True,
    )
    yr = AcademicYear(label=f"2026-{uuid.uuid4().hex[:4]}", is_current=True)
    db.add_all([prog, yr])
    db.flush()

    sem = Semester(programme_id=prog.id, semester_number=1, name="Semester 1")
    subj = Subject(code=f"SUB-{uuid.uuid4().hex[:4]}", name="Social Work Ethics", credits=4, hours=40)
    db.add_all([sem, subj])
    db.flush()

    db.add(ProgrammeSemesterSubject(semester_id=sem.id, subject_id=subj.id))
    db.add(
        StudentAcademicEnrolment(
            student_user_id=student.id,
            programme_id=prog.id,
            academic_year_id=yr.id,
            current_semester_id=sem.id,
            status="active",
        )
    )

    asg = AssessmentAssignment(
        title="CSRF Assignment",
        scope="academic",
        programme_id=prog.id,
        semester_id=sem.id,
        subject_id=subj.id,
        max_marks=50,
        allowed_submission_types=["text"],
        status="published",
        publication_at=utc_now() - timedelta(days=1),
        deadline_at=utc_now() + timedelta(days=5),
    )
    bank = QuestionBank(
        title="Timed Quiz Bank",
        category="Core",
        programme_id=prog.id,
        semester_id=sem.id,
        subject_id=subj.id,
        is_approved=True,
        is_published=True,
    )
    db.add_all([asg, bank])
    db.flush()

    questions = []
    for idx in range(4):
        q = QuestionBankQuestion(
            bank_id=bank.id,
            question_order=idx + 1,
            question_type="mcq",
            question_text=f"Question {idx + 1}?",
            options=["Correct Option", "Wrong A", "Wrong B", "Wrong C"],
            correct_option_index=0,
            expected_answer="Correct Option",
            validation_status="valid",
            is_approved=True,
        )
        db.add(q)
        questions.append(q)
    db.flush()

    quiz = AssessmentQuiz(
        title="Timed Graded Quiz",
        scope="academic",
        programme_id=prog.id,
        semester_id=sem.id,
        subject_id=subj.id,
        question_bank_id=bank.id,
        questions_to_present=4,
        max_marks=4,
        passing_percentage=75,
        time_limit_minutes=15,
        status="published",
        publication_at=utc_now() - timedelta(days=1),
        closing_at=utc_now() + timedelta(days=5),
    )
    cat = CourseCategory(name=f"Cat-{uuid.uuid4().hex[:4]}", slug=f"cat-{uuid.uuid4().hex[:4]}")
    db.add_all([quiz, cat])
    db.flush()

    course = Course(
        category_id=cat.id,
        title="CSRF Course",
        slug=f"csrf-course-{uuid.uuid4().hex[:6]}",
        short_description="Short desc",
        description="Full desc",
        status="published",
        allow_students=True,
        allow_community_users=True,
    )
    db.add(course)
    db.flush()

    fb_form = CourseFeedbackForm(
        course_id=course.id,
        title="Course Feedback",
        status="published",
    )
    db.add(fb_form)
    db.flush()
    fb_q = CourseFeedbackQuestion(
        form_id=fb_form.id,
        sequence_order=1,
        question_type="star_rating",
        question_text="Rate course",
        is_required=True,
    )
    db.add(fb_q)
    db.commit()

    return {
        "assignment_id": str(asg.id),
        "bank_id": str(bank.id),
        "quiz_id": str(quiz.id),
        "course_id": str(course.id),
        "form_id": str(fb_form.id),
        "fb_question_id": str(fb_q.id),
        "questions": {str(q.id): q for q in questions},
    }


def _answers_for_generated(gen_payload: dict, questions_map: dict, *, correct_count: int) -> dict[str, str]:
    answers: dict[str, str] = {}
    for idx, q_item in enumerate(gen_payload["questions"]):
        qid = q_item["questionId"]
        opts = q_item["options"]
        if idx < correct_count:
            chosen = next(o["key"] for o in opts if o["text"] == "Correct Option")
        else:
            chosen = next(o["key"] for o in opts if o["text"] != "Correct Option")
        answers[qid] = chosen
    return answers


def test_csrf_enforced_on_learner_write_endpoints(client: TestClient, db_session: Session):
    # Unauthenticated POSTs remain 401
    assert client.post(f"/api/v1/courses/{uuid.uuid4()}/enrol").status_code == 401
    assert client.post(f"/api/v1/student/assessments/quizzes/{uuid.uuid4()}/generate").status_code == 401

    stu1, csrf1 = _seed_student_login(client, db_session, "CSRF-STU-1", "csrf_stu1")
    ctx = _seed_academic_and_quiz_fixture(db_session, stu1)

    bad_headers = {"X-CSRF-Token": "invalid-csrf-token"}

    # Missing & invalid CSRF rejected (403) across all hardened POST endpoints
    for url, kwargs in [
        (f"/api/v1/courses/{ctx['course_id']}/enrol", {}),
        (f"/api/v1/student/assessments/assignments/{ctx['assignment_id']}/submit", {"data": {"submissionType": "text", "textContent": "hi"}}),
        (f"/api/v1/student/assessments/quizzes/{ctx['quiz_id']}/generate", {}),
        (f"/api/v1/student/assessments/question-banks/{ctx['bank_id']}/generate?questionCount=2", {}),
        (f"/api/v1/feedback-forms/{ctx['form_id']}/submit", {"json": {"answers": [{"questionId": ctx["fb_question_id"], "ratingValue": 5}]}}),
    ]:
        assert client.post(url, **kwargs).status_code == 403, f"Missing CSRF should 403 for {url}"
        assert client.post(url, headers=bad_headers, **kwargs).status_code == 403, f"Invalid CSRF should 403 for {url}"

    # Valid CSRF succeeds
    enrol_res = client.post(f"/api/v1/courses/{ctx['course_id']}/enrol", headers={"X-CSRF-Token": csrf1})
    assert enrol_res.status_code == 201
    enrolment_id = enrol_res.json()["id"]

    # Cancel enrolment requires CSRF and rejects missing/invalid
    assert client.post(f"/api/v1/courses/enrolments/{enrolment_id}/cancel").status_code == 403
    assert client.post(f"/api/v1/courses/enrolments/{enrolment_id}/cancel", headers=bad_headers).status_code == 403

    # Feedback submit succeeds with valid CSRF
    fb_res = client.post(
        f"/api/v1/feedback-forms/{ctx['form_id']}/submit",
        headers={"X-CSRF-Token": csrf1},
        json={"answers": [{"questionId": ctx["fb_question_id"], "ratingValue": 5}]},
    )
    assert fb_res.status_code == 200

    # Cross-user isolation: Student 2 cannot cancel Student 1's enrolment
    _, csrf2 = _seed_student_login(client, db_session, "CSRF-STU-2", "csrf_stu2")
    assert client.post(
        f"/api/v1/courses/enrolments/{enrolment_id}/cancel",
        headers={"X-CSRF-Token": csrf2},
    ).status_code in (403, 404)


def test_quiz_timer_and_passing_percentage_enforcement(client: TestClient, db_session: Session):
    stu, csrf = _seed_student_login(client, db_session, "TMR-STU-1", "tmr_stu1")
    ctx = _seed_academic_and_quiz_fixture(db_session, stu)

    # 1. Passing attempt within time limit (3/4 = 75.0% >= 75%)
    gen_pass = client.post(
        f"/api/v1/student/assessments/quizzes/{ctx['quiz_id']}/generate",
        headers={"X-CSRF-Token": csrf},
    )
    assert gen_pass.status_code == 200, gen_pass.text
    gp = gen_pass.json()
    assert gp["timeLimitMinutes"] == 15
    assert gp["passingPercentage"] == 75
    assert gp["expiresAt"] is not None

    ans_pass = _answers_for_generated(gp, ctx["questions"], correct_count=3)
    sub_pass = client.post(
        f"/api/v1/student/assessments/attempts/{gp['attemptId']}/submit",
        headers={"X-CSRF-Token": csrf},
        json={"answers": ans_pass},
    )
    assert sub_pass.status_code == 200, sub_pass.text
    sp = sub_pass.json()
    assert sp["score"] == 3
    assert sp["maxScore"] == 4
    assert sp["percentage"] == 75.0
    assert sp["passingPercentage"] == 75
    assert sp["passed"] is True

    # 2. Failing attempt within time limit (2/4 = 50.0% < 75%)
    gen_fail = client.post(
        f"/api/v1/student/assessments/quizzes/{ctx['quiz_id']}/generate",
        headers={"X-CSRF-Token": csrf},
    ).json()
    ans_fail = _answers_for_generated(gen_fail, ctx["questions"], correct_count=2)
    sub_fail = client.post(
        f"/api/v1/student/assessments/attempts/{gen_fail['attemptId']}/submit",
        headers={"X-CSRF-Token": csrf},
        json={"answers": ans_fail},
    )
    assert sub_fail.status_code == 200
    sf = sub_fail.json()
    assert sf["score"] == 2
    assert sf["percentage"] == 50.0
    assert sf["passed"] is False

    # 3. Expired attempt rejected (controlled DB timestamp, no sleep)
    gen_exp = client.post(
        f"/api/v1/student/assessments/quizzes/{ctx['quiz_id']}/generate",
        headers={"X-CSRF-Token": csrf},
    ).json()
    att_row = db_session.get(QuizAttempt, uuid.UUID(gen_exp["attemptId"]))
    assert att_row is not None
    att_row.expires_at = utc_now() - timedelta(minutes=1)
    db_session.commit()

    sub_exp = client.post(
        f"/api/v1/student/assessments/attempts/{gen_exp['attemptId']}/submit",
        headers={"X-CSRF-Token": csrf},
        json={"answers": {}},
    )
    assert sub_exp.status_code == 400
    assert "expired" in sub_exp.json()["detail"].lower()

    # 4. Untimed bank-only quiz (timeLimitMinutes is None, expiresAt is None)
    gen_untimed = client.post(
        f"/api/v1/student/assessments/question-banks/{ctx['bank_id']}/generate?questionCount=4",
        headers={"X-CSRF-Token": csrf},
    )
    assert gen_untimed.status_code == 200
    gu = gen_untimed.json()
    assert gu["timeLimitMinutes"] is None
    assert gu["expiresAt"] is None
    sub_untimed = client.post(
        f"/api/v1/student/assessments/attempts/{gu['attemptId']}/submit",
        headers={"X-CSRF-Token": csrf},
        json={"answers": _answers_for_generated(gu, ctx["questions"], correct_count=4)},
    )
    assert sub_untimed.status_code == 200
    assert sub_untimed.json()["passed"] is True

    # A timed-out third attempt still counts. Use another practice set for answer validation.
    assert client.post(
        f"/api/v1/student/assessments/quizzes/{ctx['quiz_id']}/generate",
        headers={"X-CSRF-Token": csrf},
    ).status_code == 409
    gen_bad = client.post(
        f"/api/v1/student/assessments/question-banks/{ctx['bank_id']}/generate?questionCount=4",
        headers={"X-CSRF-Token": csrf},
    ).json()
    assert (
        client.post(
            f"/api/v1/student/assessments/attempts/{gen_bad['attemptId']}/submit",
            headers={"X-CSRF-Token": csrf},
            json={"answers": {str(uuid.uuid4()): "A"}},
        ).status_code
        == 400
    )
    first_qid = gen_bad["questions"][0]["questionId"]
    assert (
        client.post(
            f"/api/v1/student/assessments/attempts/{gen_bad['attemptId']}/submit",
            headers={"X-CSRF-Token": csrf},
            json={"answers": {first_qid: "Z"}},
        ).status_code
        == 400
    )

    # 6. Attempt history reflects pass/fail & timer metadata, isolated to student
    history = client.get("/api/v1/student/assessments/attempts").json()
    assert len(history) >= 3
    by_id = {h["attemptId"]: h for h in history}
    assert by_id[gp["attemptId"]]["passed"] is True
    assert by_id[gen_fail["attemptId"]]["passed"] is False

    _, csrf2 = _seed_student_login(client, db_session, "TMR-STU-2", "tmr_stu2")
    assert client.get("/api/v1/student/assessments/attempts").json() == []
    assert (
        client.post(
            f"/api/v1/student/assessments/attempts/{gen_bad['attemptId']}/submit",
            headers={"X-CSRF-Token": csrf2},
            json={"answers": {}},
        ).status_code
        == 403
    )
