from datetime import timedelta, timezone
from io import BytesIO
from uuid import UUID

from PIL import Image, ImageDraw
from app.services.certificate_design import png, raster
from pypdf import PdfReader

from app.models.certificate import IssuedDesign
from app.models.course import CourseEnrolment, CourseInstructor
from app.models.final_exam import CourseCertificate
from app.models.login_page import LoginPageCMS
from app.services.module_assessment_service import utc
from test_stage3d_course_completion_and_analytics import _make_pdf_bytes, _seed_student_login
from test_stage4_module_assessments import stage4

library = "/api/v1/admin/certificate-templates"


def test_remove_and_restore_institution(stage4, client):
    headers = stage4[0]
    template = client.post(library, headers=headers, data={"name": "Optional fields"},
                           files={"file": ("design.pdf", _make_pdf_bytes())}).json()
    original = template["fields"]
    reduced = [field for field in original if field["kind"] != "institution"]
    for fields in (reduced, original):
        path = library + "/versions/" + template["versionId"]
        sample = client.post(path + "/preview?pdf=true", headers=headers, json={"fields": fields})
        lines = PdfReader(BytesIO(sample.content)).pages[0].extract_text().splitlines()
        assert ("TREDA" in lines) == (fields == original)
        saved = client.post(path + "/layout", headers=headers, json={"fields": fields})
        assert saved.is_success, saved.text
        template = client.get(library).json()[0]
        assert template["fields"] == fields
    for invalid in ([], original + [original[0]]):
        path = library + "/versions/" + template["versionId"] + "/layout"
        assert client.post(path, headers=headers, json={"fields": invalid}).status_code == 422


def test_template_issuance(stage4, client, db_session):
    admin, base, _, assignment, quiz, spec = stage4
    admin_cookies = dict(client.cookies)
    first = spec["courseId"]
    def create(path, **payload):
        response = client.post("/api/v1/admin/" + path, headers=admin, json=payload)
        assert response.is_success, response.text
        return response.json()["id"]

    category = create("courses/categories", name="Clinical", slug="clinical")
    second = create("courses", categoryId=category, title="Course Two", allowStudents=True)
    assert client.post(f"/api/v1/admin/courses/{second}/publish", headers=admin).is_success
    mod = create(f"courses/{second}/modules", title="Second", sequenceOrder=1, isPublished=True)
    second_work = create("assessments/assignments", title="Report", maxMarks=12, scope="course",
                         courseId=second, moduleId=mod, status="published", isRequired=True,
                         allowedSubmissionTypes=["text"])
    db_session.add(LoginPageCMS(id=1, published={"organizationName":"TREDA College"}))
    db_session.add(CourseInstructor(course_id=UUID(first), display_name="Dr Patel", is_primary=True))
    db_session.commit()
    for course in [first, second]:
        create(f"courses/{course}/final-assessments", title="Final", questionCount=1,
               passingPercentage=60, minutes=20, published=True,
               questions=[{"prompt":"Choose", "options":["Right","Wrong"], "correctIndex":0}])

    def upload(filename, data, url=library):
        return client.post(url, headers=admin, files={"file":(filename, data)}, data={"name":"Classic"})

    assert upload("bad.png", b"broken").status_code == 422
    assert upload("two.pdf", _make_pdf_bytes(2)).status_code == 422
    item = upload("one.pdf", _make_pdf_bytes()).json()
    assert client.get(library).json() == [item]
    assert item["width"] == 200
    version = library + "/versions/" + item["versionId"]
    logo = BytesIO()
    Image.new("RGB", (180,100), "green").save(logo, "PNG")
    asset = upload("logo.png", logo.getvalue(), library+"/images").json()["id"]
    signature = Image.new("RGBA",(100,40),(0,0,0,0))
    ImageDraw.Draw(signature).rectangle((10,15,90,25),fill=(0,0,0,255))
    sign_id = upload("sign.png", png(signature), library+"/images").json()["id"]
    layout = item["fields"]
    next(box for box in layout if box["kind"]=="date")["dateFormat"]="iso"
    layout[0].update(x=.1, w=.8, color="#FF0000", font="Times")
    layout.extend([dict(kind="logo",asset=asset,x=0,y=0,w=.1,h=.1),
                   dict(kind="signature",asset=sign_id,x=.05,y=.55,w=.2,h=.08,ink="auto",background="auto"),
                   dict(kind="qr",x=.7,y=.7,w=.25,h=.25),
                   dict(kind="text",text="First layout",x=.1,y=.2,w=.8,h=.08)])
    assert client.post(version+"/preview", json={"fields":layout}, headers=admin).content.startswith(b"\x89PNG")
    assert client.post(version+"/preview", json={"fields":[dict(layout[0],x=.9), *layout[1:]]},
                       headers=admin).status_code == 422
    assert client.post(version+"/preview", json={"fields":[dict(layout[0],text="Override"), *layout[1:]]},
                       headers=admin).status_code == 422

    def settings(course):
        return f"/api/v1/admin/courses/{course}/certificate-settings"
    for course in [first,second]:
        selection = dict(versionId=item["versionId"], revision=None, override={"fields":layout} if course==first else None)
        assert client.put(settings(course), json=selection, headers=admin).is_success
        assert client.put(settings(course), json=selection, headers=admin).status_code == 409
    assert client.get(settings(first)).json()["override"][0]["x"] == .1
    assert client.get(settings(second)).json()["override"] is None

    client.cookies.clear()
    csrf, _ = _seed_student_login(client, db_session, "CERT101", "certlearner")
    student_cookies = dict(client.cookies)
    headers = {"X-CSRF-Token":csrf}
    assert client.get(library).status_code == 403
    assert client.post(version+"/preview",headers=headers,json={"fields":layout}).status_code == 403
    assert client.put(settings(second),headers=headers,json=selection).status_code == 403

    def finish(course, work):
        url = "/api/v1/courses/"+course
        assert client.post(url+"/enrol",headers=headers).is_success
        assert client.post(url+"/assignments/"+work+"/submit", headers=headers,
                           data={"submissionType":"text","textContent":"My work"}).is_success
        if course == first:
            attempt = client.post(url+"/quizzes/"+quiz+"/generate",headers=headers).json()
            answers = {q["questionId"]:next(o["key"] for o in q["options"] if o["text"]=="Right")
                       for q in attempt["questions"]}
            assert client.post(url+"/attempts/"+attempt["attemptId"]+"/submit",headers=headers,
                               json={"answers":answers}).json()["passed"]
        path = url+"/final-assessments"
        exam = client.get(path).json()["finals"][0]
        start = client.post(path+"/"+exam["id"]+"/start", headers=headers)
        assert start.is_success, start.text
        attempt = start.json()
        answer = attempt["questions"][0]["options"].index("Right")
        cert = client.post(path+"/attempts/"+attempt["id"]+"/submit",headers=headers,
                           json={"answers":{"0":answer}}).json()["certificate"]
        assert db_session.get(IssuedDesign, UUID(cert["id"])).pdf
        data = client.get(url+"/certificate/download").content
        text = PdfReader(BytesIO(data)).pages[0].extract_text()
        completed = db_session.query(CourseEnrolment).filter_by(course_id=UUID(course)).one().completed_at
        date = utc(completed).astimezone(timezone(timedelta(hours=5,minutes=30))).strftime("%Y-%m-%d" if course==first else "%d %B %Y")
        for name in [cert["id"], "Student CERT101", "TREDA College", date, cert["courseTitle"]]:
            assert name in text, text
        assert "Anita Sharma" not in text
        return cert["id"], data, text

    code, original, text = finish(first,assignment)
    assert max(raster(original,800)[0].convert("RGB").getpixel((120,472))) < 30
    assert "Dr Patel" in text and "First layout" in text
    client.cookies.update(admin_cookies)
    updated = client.post(version+"/layout",headers=admin,json={"fields":layout}).json()
    assert updated["version"] == 2
    jpg=BytesIO()
    Image.new("RGB",(400,300),"blue").save(jpg,"JPEG")
    replaced = upload("new.jpeg",jpg.getvalue(),library+"/versions/"+updated["versionId"]+"/replace")
    assert replaced.is_success, replaced.text
    assert replaced.json()["version"] == 3
    assert client.patch(library+"/"+item["id"],headers=admin,json={"name":"Archived","active":False}).is_success
    assert client.get(settings(second)).json()["version"] == 1
    client.cookies.update(student_cookies)
    other, _, text = finish(second,second_work)
    assert other != code and "First layout" not in text and "Dr Patel" not in text
    assert client.get(base+"/certificate/download").content == original
    assert db_session.query(CourseCertificate).count() == 2
    assert client.get("/api/v1/certificates/"+code+"/verify").json().get("learnerName") is None
