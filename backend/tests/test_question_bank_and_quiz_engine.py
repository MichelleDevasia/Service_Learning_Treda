import io
import json
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.assessment import QuestionBankQuestion
from app.models.user import AdminProfile, StudentProfile, User


def _build_text_pdf(text: str) -> bytes:
    """Create a valid minimal text-based PDF readable by pypdf without extra dependencies."""
    lines = text.splitlines()
    # Split into chunks of ~35 lines per page so 50 questions fit cleanly
    chunks = [lines[i : i + 35] for i in range(0, len(lines), 35)] or [[""]]

    objects: list[bytes] = []
    # 1: Catalog, 2: Pages
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    page_obj_nums = []
    # Reserve index for Pages object (will fill later)
    objects.append(b"")

    font_obj_num = 3
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")

    next_num = 4
    for chunk in chunks:
        stream_lines = ["BT", "/F1 10 Tf", "50 760 Td", "14 TL"]
        for ln in chunk:
            safe = ln.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            stream_lines.append(f"({safe}) Tj T*")
        stream_lines.append("ET")
        stream_bytes = "\n".join(stream_lines).encode("latin-1", errors="replace")

        content_num = next_num
        page_num = next_num + 1
        next_num += 2
        page_obj_nums.append(page_num)

        objects.append(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 {font_obj_num} 0 R >> >> "
            f"/Contents {content_num} 0 R >>".encode("ascii")
        )

    kids = " ".join(f"{n} 0 R" for n in page_obj_nums)
    objects[1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_obj_nums)} >>".encode("ascii")

    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(buf.tell())
        buf.write(f"{idx} 0 obj\n".encode("ascii"))
        buf.write(obj)
        buf.write(b"\nendobj\n")
    xref_pos = buf.tell()
    buf.write(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        buf.write(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "ascii"
        )
    )
    return buf.getvalue()


def _seed_admin(client: TestClient, db: Session, username: str = "qb_admin") -> str:
    admin = User(
        full_name="QB Admin",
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


def _seed_student(client: TestClient, db: Session, *, username: str, student_id: str, prog_label: str) -> User:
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
    db.add(StudentProfile(user_id=stu.id, student_id=student_id, programme=prog_label))
    db.commit()
    return stu


def _login_student(client: TestClient, student_id: str) -> str:
    r = client.post(
        "/api/v1/auth/login/student",
        json={"studentIdOrUsername": student_id, "password": "StudentPass123", "captchaToken": "treda_verified_token_test"},
    )
    assert r.status_code == 200, r.text
    return r.json()["csrfToken"]


def _make_questions_text(count: int) -> str:
    blocks = []
    for i in range(1, count + 1):
        blocks.append(
            f"Question {i}: What is social work principle #{i}?\n"
            f"A. Alpha {i}\n"
            f"B. BetaCorrect {i}\n"
            f"C. Gamma {i}\n"
            f"D. Delta {i}\n"
            f"Correct Answer: B\n"
            f"Explanation: BetaCorrect {i} is the standard answer."
        )
    return "\n\n".join(blocks)


def test_document_extraction_validation_and_edge_cases(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "storage"))
    get_settings.cache_clear()
    csrf = _seed_admin(client, db_session, "ext_admin")

    # 1. Valid TXT upload
    txt_content = _make_questions_text(3).encode("utf-8")
    r_txt = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "TXT Bank", "category": "Core"},
        files={"file": ("bank.txt", txt_content, "text/plain")},
    )
    assert r_txt.status_code == 201, r_txt.text
    assert r_txt.json()["validExtractedCount"] == 3
    assert r_txt.json()["isApproved"] is False

    # 2. Valid PDF with 50 questions
    pdf_50 = _build_text_pdf(_make_questions_text(50))
    r_50 = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "50Q PDF Bank", "category": "Ethics"},
        files={"file": ("bank50.pdf", pdf_50, "application/pdf")},
    )
    assert r_50.status_code == 201, r_50.text
    assert r_50.json()["totalExtractedCount"] == 50
    assert r_50.json()["validExtractedCount"] == 50

    # 3. Malformed, missing answer key, invalid option reference, duplicate
    mixed_txt = (
        "Question 1: Valid Q?\nA. Yes\nB. No\nCorrect Answer: A\n\n"
        "Question 2: Missing Answer?\nA. One\nB. Two\n\n"
        "Question 3: Invalid Option Ref?\nA. One\nB. Two\nCorrect Answer: Z\n\n"
        "Question 4: Valid Q?\nA. Yes\nB. No\nCorrect Answer: A\n\n"
        "Question 5: Too Few Options?\nA. Only One\nCorrect Answer: A\n"
    ).encode("utf-8")
    r_mixed = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Mixed Validation Bank", "category": "Core"},
        files={"file": ("mixed.txt", mixed_txt, "text/plain")},
    )
    assert r_mixed.status_code == 201, r_mixed.text
    body = r_mixed.json()
    assert body["validExtractedCount"] == 1
    assert body["needsCorrectionCount"] == 2
    assert body["duplicateCount"] == 1
    assert body["failedCount"] == 1

    # 4. Empty PDF & Scanned PDF without OCR -> 400
    empty_pdf = _build_text_pdf("")
    r_empty = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Empty PDF", "category": "Core"},
        files={"file": ("empty.pdf", empty_pdf, "application/pdf")},
    )
    assert r_empty.status_code == 400
    assert "scanned" in r_empty.json()["detail"].lower() or "no extractable text" in r_empty.json()["detail"].lower()

    # 5. Unsupported file type -> 400
    r_bad_ext = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Bad Ext", "category": "Core"},
        files={"file": ("virus.exe", b"MZ...", "application/octet-stream")},
    )
    assert r_bad_ext.status_code == 400

    # 6. Oversized file -> 400
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "1")
    get_settings.cache_clear()
    r_big = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "Huge File", "category": "Core"},
        files={"file": ("huge.txt", b"A" * (2 * 1024 * 1024), "text/plain")},
    )
    assert r_big.status_code == 400


def test_random_quiz_generation_auto_grading_and_security(
    client: TestClient, db_session: Session, tmp_path, monkeypatch
):
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "storage"))
    get_settings.cache_clear()
    csrf = _seed_admin(client, db_session, "quiz_admin")

    # Setup two isolated programmes P1 and P2
    p1 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={"code": "QB-P1", "name": "QB Prog 1", "department": "SW", "degreeType": "PG", "totalSemesters": 1, "autoCreateSemesters": True},
    ).json()
    p2 = client.post(
        "/api/v1/admin/academic/programmes",
        headers={"X-CSRF-Token": csrf},
        json={"code": "QB-P2", "name": "QB Prog 2", "department": "Psych", "degreeType": "PG", "totalSemesters": 1, "autoCreateSemesters": True},
    ).json()
    p1_sem1 = client.get(f"/api/v1/admin/academic/programmes/{p1['id']}/semesters").json()[0]["id"]
    p2_sem1 = client.get(f"/api/v1/admin/academic/programmes/{p2['id']}/semesters").json()[0]["id"]

    s1 = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": csrf},
        json={"code": "QBP1-101", "name": "Subject 1", "credits": 4, "hours": 60},
    ).json()
    client.post(f"/api/v1/admin/academic/semesters/{p1_sem1}/subjects", headers={"X-CSRF-Token": csrf}, json={"subjectId": s1["id"]})

    s2 = client.post(
        "/api/v1/admin/academic/subjects",
        headers={"X-CSRF-Token": csrf},
        json={"code": "QBP2-101", "name": "Subject 2", "credits": 4, "hours": 60},
    ).json()
    client.post(f"/api/v1/admin/academic/semesters/{p2_sem1}/subjects", headers={"X-CSRF-Token": csrf}, json={"subjectId": s2["id"]})

    yr = client.post(
        "/api/v1/admin/academic/years",
        headers={"X-CSRF-Token": csrf},
        json={"label": "2026-QB", "startDate": "2026-06-01", "endDate": "2027-05-31", "isCurrent": True},
    ).json()

    stu_a = _seed_student(client, db_session, username="stu_a", student_id="QB-STU-A", prog_label="QB-P1")
    stu_b = _seed_student(client, db_session, username="stu_b", student_id="QB-STU-B", prog_label="QB-P1")

    csrf = _seed_admin(client, db_session, "quiz_admin2")
    for stu in (stu_a, stu_b):
        client.post(
            "/api/v1/admin/academic/enrolments",
            headers={"X-CSRF-Token": csrf},
            json={"studentUserId": str(stu.id), "programmeId": p1["id"], "academicYearId": yr["id"], "currentSemesterId": p1_sem1},
        )

    # Upload 50-question PDF to P1/S1 and approve it
    pdf_50 = _build_text_pdf(_make_questions_text(50))
    r_50 = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "P1 50Q Bank", "programmeId": p1["id"], "semesterId": p1_sem1, "subjectId": s1["id"], "category": "Core"},
        files={"file": ("p1_50.pdf", pdf_50, "application/pdf")},
    )
    assert r_50.status_code == 201, r_50.text
    bank_id = r_50.json()["id"]
    assert client.post(f"/api/v1/admin/assessments/question-banks/{bank_id}/approve", headers={"X-CSRF-Token": csrf}).status_code == 200

    # Also upload a 5-question bank (< 10) and a 10-question bank (= 10)
    r_5 = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "P1 5Q Bank", "programmeId": p1["id"], "semesterId": p1_sem1, "subjectId": s1["id"], "category": "Core"},
        files={"file": ("p1_5.txt", _make_questions_text(5).encode(), "text/plain")},
    ).json()
    client.post(f"/api/v1/admin/assessments/question-banks/{r_5['id']}/approve", headers={"X-CSRF-Token": csrf})

    r_10 = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "P1 10Q Bank", "programmeId": p1["id"], "semesterId": p1_sem1, "subjectId": s1["id"], "category": "Core"},
        files={"file": ("p1_10.txt", _make_questions_text(10).encode(), "text/plain")},
    ).json()
    client.post(f"/api/v1/admin/assessments/question-banks/{r_10['id']}/approve", headers={"X-CSRF-Token": csrf})

    # P2 bank (for isolation test)
    r_p2 = client.post(
        "/api/v1/admin/assessments/question-banks/upload",
        headers={"X-CSRF-Token": csrf},
        data={"title": "P2 Bank", "programmeId": p2["id"], "semesterId": p2_sem1, "subjectId": s2["id"], "category": "Core"},
        files={"file": ("p2_10.txt", _make_questions_text(10).encode(), "text/plain")},
    ).json()
    client.post(f"/api/v1/admin/assessments/question-banks/{r_p2['id']}/approve", headers={"X-CSRF-Token": csrf})

    # Student A login
    stu_a_csrf = _login_student(client, "QB-STU-A")

    # Security: Student cannot access admin endpoints or source PDF or P2 bank
    assert client.get("/api/v1/admin/assessments/question-banks").status_code == 403
    assert client.get(f"/api/v1/admin/assessments/question-banks/{bank_id}/source").status_code == 403
    assert (
        client.post(
            f"/api/v1/student/assessments/question-banks/{r_p2['id']}/generate",
            headers={"X-CSRF-Token": stu_a_csrf},
        ).status_code
        == 403
    )

    # Fewer than 10 questions returns clear 400 error
    assert (
        client.post(
            f"/api/v1/student/assessments/question-banks/{r_5['id']}/generate",
            headers={"X-CSRF-Token": stu_a_csrf},
        ).status_code
        == 400
    )

    # Exactly 10 questions succeeds
    assert (
        client.post(
            f"/api/v1/student/assessments/question-banks/{r_10['id']}/generate",
            headers={"X-CSRF-Token": stu_a_csrf},
        ).status_code
        == 200
    )

    # Generate 2 attempts from 50-question bank for Student A
    gen1 = client.post(
        f"/api/v1/student/assessments/question-banks/{bank_id}/generate",
        headers={"X-CSRF-Token": stu_a_csrf},
    )
    assert gen1.status_code == 200, gen1.text
    g1 = gen1.json()
    assert len(g1["questions"]) == 10
    qids1 = [q["questionId"] for q in g1["questions"]]
    assert len(set(qids1)) == 10  # No duplicates in one attempt
    # Security: no answer-key leakage
    raw_dump = json.dumps(g1)
    assert "correctOptionIndex" not in raw_dump
    assert "correctBoolean" not in raw_dump
    assert "expectedAnswer" not in raw_dump

    gen2 = client.post(
        f"/api/v1/student/assessments/question-banks/{bank_id}/generate",
        headers={"X-CSRF-Token": stu_a_csrf},
    )
    assert gen2.status_code == 200
    g2 = gen2.json()
    assert g2["attemptId"] != g1["attemptId"]
    assert g2["attemptNumber"] == 2

    # Build answers for Attempt 1: 6 correct (BetaCorrect...), 2 wrong, 2 unanswered -> 60%
    answers_partial = {}
    for idx, q in enumerate(g1["questions"]):
        if idx < 6:
            correct_opt = next(o["key"] for o in q["options"] if o["text"].startswith("BetaCorrect"))
            answers_partial[q["questionId"]] = correct_opt
        elif idx < 8:
            wrong_opt = next(o["key"] for o in q["options"] if not o["text"].startswith("BetaCorrect"))
            answers_partial[q["questionId"]] = wrong_opt

    sub1 = client.post(
        f"/api/v1/student/assessments/attempts/{g1['attemptId']}/submit",
        headers={"X-CSRF-Token": stu_a_csrf},
        json={"answers": answers_partial},
    )
    assert sub1.status_code == 200, sub1.text
    res1 = sub1.json()
    assert res1["score"] == 6
    assert res1["correctCount"] == 6
    assert res1["incorrectCount"] == 2
    assert res1["unansweredCount"] == 2
    assert res1["percentage"] == 60.0

    # Duplicate submission prevented
    assert (
        client.post(
            f"/api/v1/student/assessments/attempts/{g1['attemptId']}/submit",
            headers={"X-CSRF-Token": stu_a_csrf},
            json={"answers": answers_partial},
        ).status_code
        == 400
    )

    # Attempt 2: All 10 correct -> 100%
    answers_all = {
        q["questionId"]: next(o["key"] for o in q["options"] if o["text"].startswith("BetaCorrect"))
        for q in g2["questions"]
    }
    res2 = client.post(
        f"/api/v1/student/assessments/attempts/{g2['attemptId']}/submit",
        headers={"X-CSRF-Token": stu_a_csrf},
        json={"answers": answers_all},
    ).json()
    assert res2["score"] == 10
    assert res2["percentage"] == 100.0

    # Student B login: cannot submit Student A's attempt, generates independent attempt
    stu_b_csrf = _login_student(client, "QB-STU-B")
    gen_b = client.post(
        f"/api/v1/student/assessments/question-banks/{bank_id}/generate",
        headers={"X-CSRF-Token": stu_b_csrf},
    ).json()
    assert gen_b["attemptId"] != g1["attemptId"]
    assert (
        client.post(
            f"/api/v1/student/assessments/attempts/{g1['attemptId']}/submit",
            headers={"X-CSRF-Token": stu_b_csrf},
            json={"answers": {}},
        ).status_code
        == 403
    )
    # Student B submits all wrong -> 0%
    answers_zero = {
        q["questionId"]: next(o["key"] for o in q["options"] if not o["text"].startswith("BetaCorrect"))
        for q in gen_b["questions"]
    }
    res_b = client.post(
        f"/api/v1/student/assessments/attempts/{gen_b['attemptId']}/submit",
        headers={"X-CSRF-Token": stu_b_csrf},
        json={"answers": answers_zero},
    ).json()
    assert res_b["score"] == 0
    assert res_b["percentage"] == 0.0

    # Student B's attempt history contains only Student B's attempt
    b_hist = client.get("/api/v1/student/assessments/attempts").json()
    assert len(b_hist) == 1
    assert b_hist[0]["attemptId"] == gen_b["attemptId"]

    # Admin can monitor all 3 attempts
    _seed_admin(client, db_session, "quiz_admin3")
    admin_attempts = client.get("/api/v1/admin/assessments/attempts")
    assert admin_attempts.status_code == 200
    assert len(admin_attempts.json()) >= 3


def test_separate_answer_key_matches_by_number_and_rejects_ambiguity():
    from app.services.question_extraction_service import parse_questions_from_text

    text = """1. First question?
A. One
B. Two
2. Second question?
A. Three
B. Four
3. Third question?
A. Five
B. Six
Correct Answer: A
4. Fourth question?
A. Seven
B. Eight
ANSWER KEY
2. A   1. B
3. B   4. A
4. B
"""
    result = parse_questions_from_text(text)
    assert [q.correct_option_index for q in result.questions] == [1, 0, None, None]
