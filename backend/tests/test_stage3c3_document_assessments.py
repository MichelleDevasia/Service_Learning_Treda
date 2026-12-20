from datetime import timedelta
import io
import uuid

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models.document_assessment import DocumentAssessmentAttempt
from app.models.progress import DocumentReadingSession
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
        full_name="Stage 3C.3 Admin",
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


def _three_questions_payload(publish: bool = False) -> dict:
    return {
        "title": "Trauma-Informed Intake Check",
        "description": "Assess conceptual understanding of intake principles.",
        "publish": publish,
        "questions": [
            {
                "questionText": "Which principle distinguishes trauma-informed intake from standard screening?",
                "options": [
                    {"id": "a", "text": "Prioritizing emotional safety and choice before probing details"},
                    {"id": "b", "text": "Requiring full chronological trauma disclosure immediately"},
                    {"id": "c", "text": "Skipping consent forms to save time"},
                ],
                "correctOptionId": "a",
                "explanation": "Safety and choice reduce re-traumatisation.",
                "displayOrder": 1,
            },
            {
                "questionText": "How do protective factors relate to risk assessment in casework?",
                "options": [
                    {"id": "a", "text": "They eliminate the need for any safety plan"},
                    {"id": "b", "text": "They buffer vulnerability and inform strength-based planning"},
                    {"id": "c", "text": "They only apply to financial aid decisions"},
                ],
                "correctOptionId": "b",
                "explanation": "Protective factors balance risk and guide support.",
                "displayOrder": 2,
            },
            {
                "questionText": "What is the practical implication of cultural humility during assessment?",
                "options": [
                    {"id": "a", "text": "Applying identical assumptions to all households"},
                    {"id": "b", "text": "Avoiding interpreter services"},
                    {"id": "c", "text": "Adapting communication and respecting client-defined norms"},
                ],
                "correctOptionId": "c",
                "explanation": "Cultural humility requires ongoing self-reflection and adaptation.",
                "displayOrder": 3,
            },
        ],
    }


def _setup_course_with_doc(client: TestClient, admin_csrf: str) -> dict:
    suffix = uuid.uuid4().hex[:6]
    cat = client.post(
        "/api/v1/admin/courses/categories",
        headers={"X-CSRF-Token": admin_csrf},
        json={"name": f"S3C3 Cat {suffix}", "slug": f"s3c3-{suffix}"},
    ).json()
    course = client.post(
        "/api/v1/admin/courses",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "categoryId": cat["id"],
            "title": f"S3C3 Course {suffix}",
            "defaultDocReadingSeconds": 5,
            "allowStudents": True,
            "allowCommunityUsers": True,
        },
    ).json()
    client.post(f"/api/v1/admin/courses/{course['id']}/publish", headers={"X-CSRF-Token": admin_csrf})
    mod = client.post(
        f"/api/v1/admin/courses/{course['id']}/modules",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "M1", "isPublished": True},
    ).json()
    les = client.post(
        f"/api/v1/admin/courses/modules/{mod['id']}/lessons",
        headers={"X-CSRF-Token": admin_csrf},
        json={"title": "L1", "lessonType": "document", "isPublished": True},
    ).json()
    mat = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Intake Guide"},
        files={"file": ("intake.pdf", _make_pdf_bytes(1), "application/pdf")},
    ).json()
    mat_other = client.post(
        f"/api/v1/admin/courses/lessons/{les['id']}/materials/upload",
        headers={"X-CSRF-Token": admin_csrf},
        data={"title": "Second Guide"},
        files={"file": ("second.pdf", _make_pdf_bytes(1), "application/pdf")},
    ).json()
    return {
        "course_id": course["id"],
        "lesson_id": les["id"],
        "material_id": mat["id"],
        "other_material_id": mat_other["id"],
    }


def _complete_doc_for_current_learner(
    client: TestClient, db: Session, csrf: str, ids: dict, material_id: str
) -> None:
    s = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{material_id}/reading/start",
        headers={"X-CSRF-Token": csrf},
    ).json()["sessionId"]
    sess = db.get(DocumentReadingSession, uuid.UUID(s))
    assert sess is not None
    sess.last_heartbeat_at = utc_now() - timedelta(seconds=8)
    sess.last_activity_at = utc_now() - timedelta(seconds=1)
    db.commit()
    upd = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{material_id}/reading/{s}/progress",
        headers={"X-CSRF-Token": csrf},
        json={
            "sequence": 1,
            "currentPage": 1,
            "totalPages": 1,
            "scrollPercent": 100.0,
            "reachedEnd": True,
            "isTabVisible": True,
            "hasRecentActivity": True,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["isEligibleForCompletion"] is True
    comp = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{material_id}/complete",
        headers={"X-CSRF-Token": csrf},
    )
    assert comp.status_code == 200
    assert comp.json()["isCompleted"] is True


def test_stage3c3_admin_assessment_validation_and_versioning(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c3_admin1")
    ids = _setup_course_with_doc(client, admin_csrf)

    # Fewer than 3 questions rejected
    bad_two = _three_questions_payload()
    bad_two["questions"] = bad_two["questions"][:2]
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
            headers={"X-CSRF-Token": admin_csrf},
            json=bad_two,
        ).status_code
        == 422
    )

    # More than 3 questions rejected
    bad_four = _three_questions_payload()
    extra = dict(bad_four["questions"][0])
    extra["displayOrder"] = 4
    bad_four["questions"].append(extra)
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
            headers={"X-CSRF-Token": admin_csrf},
            json=bad_four,
        ).status_code
        == 422
    )

    # Fewer than 3 options rejected
    bad_opts = _three_questions_payload()
    bad_opts["questions"][0]["options"] = bad_opts["questions"][0]["options"][:2]
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
            headers={"X-CSRF-Token": admin_csrf},
            json=bad_opts,
        ).status_code
        == 422
    )

    # Invalid correctOptionId rejected
    bad_corr = _three_questions_payload()
    bad_corr["questions"][0]["correctOptionId"] = "nonexistent"
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
            headers={"X-CSRF-Token": admin_csrf},
            json=bad_corr,
        ).status_code
        == 422
    )

    # Admin CSRF enforced
    assert (
        client.put(
            f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
            json=_three_questions_payload(),
        ).status_code
        == 403
    )

    # Create draft, edit, and publish
    saved = client.put(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json=_three_questions_payload(publish=False),
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["isPublished"] is False
    assert saved.json()["contentVersion"] == 1

    pub = client.post(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment/publish",
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert pub.status_code == 200
    assert pub.json()["isPublished"] is True


def test_stage3c3_learner_eligibility_scoring_security_and_replacement(
    client: TestClient, db_session: Session
):
    admin_csrf = _seed_admin_login(client, db_session, "s3c3_admin2")
    ids = _setup_course_with_doc(client, admin_csrf)

    # Save and publish assessment for primary material (and another for other_material_id)
    a1 = client.put(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json=_three_questions_payload(publish=False),
    ).json()
    a2 = client.put(
        f"/api/v1/admin/courses/materials/{ids['other_material_id']}/assessment",
        headers={"X-CSRF-Token": admin_csrf},
        json=_three_questions_payload(publish=True),
    ).json()

    stu_csrf = _seed_student_login(client, db_session, "S3C3_01", "s3c3_stu1")
    client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": stu_csrf})

    # Inaccessible before document completion
    assert (
        client.get(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment"
        ).status_code
        == 403
    )

    # Complete document, but assessment is still unpublished -> 404
    _complete_doc_for_current_learner(client, db_session, stu_csrf, ids, ids["material_id"])
    assert (
        client.get(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment"
        ).status_code
        == 404
    )

    # Admin publishes assessment
    admin_csrf2 = _seed_admin_login(client, db_session, "s3c3_admin2b")
    client.post(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment/publish",
        headers={"X-CSRF-Token": admin_csrf2},
    )

    # Student logs back in and accesses assessment: correct answers MUST NOT be exposed
    stu_csrf = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": "S3C3_01", "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    ).json()["csrfToken"]
    get_a = client.get(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment"
    )
    assert get_a.status_code == 200
    body = get_a.json()
    assert len(body["questions"]) == 3
    for q in body["questions"]:
        assert "correctOptionId" not in q
        assert "explanation" not in q

    qids = [q["id"] for q in body["questions"]]

    # Learner CSRF enforced on submit
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
            json={"answers": [{"questionId": qids[0], "selectedOptionId": "a"}, {"questionId": qids[1], "selectedOptionId": "b"}, {"questionId": qids[2], "selectedOptionId": "c"}]},
        ).status_code
        == 403
    )

    # Cross-assessment question IDs rejected
    other_qids = [q["id"] for q in a2["questions"]]
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
            headers={"X-CSRF-Token": stu_csrf},
            json={
                "answers": [
                    {"questionId": other_qids[0], "selectedOptionId": "a"},
                    {"questionId": other_qids[1], "selectedOptionId": "b"},
                    {"questionId": other_qids[2], "selectedOptionId": "c"},
                ]
            },
        ).status_code
        == 400
    )

    # Invalid option ID rejected
    assert (
        client.post(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
            headers={"X-CSRF-Token": stu_csrf},
            json={
                "answers": [
                    {"questionId": qids[0], "selectedOptionId": "z"},
                    {"questionId": qids[1], "selectedOptionId": "b"},
                    {"questionId": qids[2], "selectedOptionId": "c"},
                ]
            },
        ).status_code
        == 400
    )

    # 0/3 -> Failed
    r0 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={
            "answers": [
                {"questionId": qids[0], "selectedOptionId": "b"},
                {"questionId": qids[1], "selectedOptionId": "a"},
                {"questionId": qids[2], "selectedOptionId": "a"},
            ]
        },
    )
    assert r0.status_code == 200
    assert r0.json()["correctCount"] == 0
    assert r0.json()["passed"] is False

    # Complete mandatory rereading cycle triggered by 0/3 before 1/3 attempt
    _complete_doc_for_current_learner(client, db_session, stu_csrf, ids, ids["material_id"])

    # 1/3 -> Failed
    r1 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={
            "answers": [
                {"questionId": qids[0], "selectedOptionId": "a"},
                {"questionId": qids[1], "selectedOptionId": "a"},
                {"questionId": qids[2], "selectedOptionId": "a"},
            ]
        },
    )
    assert r1.status_code == 200
    assert r1.json()["correctCount"] == 1
    assert r1.json()["passed"] is False

    # Complete mandatory rereading cycle triggered by 1/3 before 2/3 attempt
    _complete_doc_for_current_learner(client, db_session, stu_csrf, ids, ids["material_id"])

    # 2/3 -> Passed
    r2 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={
            "clientSubmissionId": "pass-2-of-3",
            "answers": [
                {"questionId": qids[0], "selectedOptionId": "a"},
                {"questionId": qids[1], "selectedOptionId": "b"},
                {"questionId": qids[2], "selectedOptionId": "a"},
            ],
        },
    )
    assert r2.status_code == 200
    assert r2.json()["correctCount"] == 2
    assert r2.json()["passed"] is True
    assert r2.json()["scorePercentage"] == 66.67

    # Duplicate submission with same clientSubmissionId or after passing is handled idempotently
    r_dup = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
        headers={"X-CSRF-Token": stu_csrf},
        json={
            "clientSubmissionId": "pass-2-of-3",
            "answers": [
                {"questionId": qids[0], "selectedOptionId": "a"},
                {"questionId": qids[1], "selectedOptionId": "b"},
                {"questionId": qids[2], "selectedOptionId": "c"},
            ],
        },
    )
    assert r_dup.status_code == 200
    assert r_dup.json()["duplicateIgnored"] is True
    assert (
        db_session.query(DocumentAssessmentAttempt)
        .filter(DocumentAssessmentAttempt.assessment_id == uuid.UUID(a1["id"]))
        .count()
        == 3
    )

    # Community user 3/3 -> Passed, and unenrolled user rejected
    cu_csrf = _seed_community_login(client, db_session, "s3c3_comm1")
    assert (
        client.get(
            f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment"
        ).status_code
        == 403
    )
    client.post(f"/api/v1/courses/{ids['course_id']}/enrol", headers={"X-CSRF-Token": cu_csrf})
    _complete_doc_for_current_learner(client, db_session, cu_csrf, ids, ids["material_id"])
    r3 = client.post(
        f"/api/v1/courses/{ids['course_id']}/lessons/{ids['lesson_id']}/materials/{ids['material_id']}/assessment/submit",
        headers={"X-CSRF-Token": cu_csrf},
        json={
            "answers": [
                {"questionId": qids[0], "selectedOptionId": "a"},
                {"questionId": qids[1], "selectedOptionId": "b"},
                {"questionId": qids[2], "selectedOptionId": "c"},
            ]
        },
    )
    assert r3.status_code == 200
    assert r3.json()["correctCount"] == 3
    assert r3.json()["scorePercentage"] == 100.0
    assert r3.json()["passed"] is True

    # Admin replaces document -> v1 assessment NOT reused for v2, historical v1 attempts preserved
    admin_csrf3 = client.post(
        "/api/v1/auth/login/admin",
        json={"username": "s3c3_admin2", "password": "AdminPass123", "captchaToken": "treda_admin_verified_test"},
    ).json()["csrfToken"]
    rep = client.post(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/replace",
        headers={"X-CSRF-Token": admin_csrf3},
        files={"file": ("intake_v2.pdf", _make_pdf_bytes(1), "application/pdf")},
    )
    assert rep.status_code == 200
    assert rep.json()["contentVersion"] == 2

    overview = client.get(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment"
    ).json()
    assert overview["currentContentVersion"] == 2
    assert overview["currentAssessment"] is None
    assert len(overview["historicalAssessments"]) == 1

    attempts_review = client.get(
        f"/api/v1/admin/courses/materials/{ids['material_id']}/assessment/attempts"
    )
    assert attempts_review.status_code == 200
    assert len(attempts_review.json()) == 4
