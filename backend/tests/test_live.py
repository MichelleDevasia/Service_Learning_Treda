from datetime import timedelta
from uuid import UUID
import pytest

from app.core.config import get_settings
from app.models.course import Course, CourseCategory, CourseEnrolment
from app.models.live import Delivery, Participation
from app.models.class_session import ClassAttendance
from app.models.user import utc_now
from app.services import live_mail
from app.services.email_service import EmailDispatchResult
from test_stage3d_course_completion_and_analytics import _seed_community_login
from test_phase2_csrf_and_quiz_enforcement import _seed_admin_login, _seed_student_login, _seed_academic_and_quiz_fixture

root = "/api/v1/live-classes"


@pytest.mark.parametrize("academic", [True, False])
def test_lifecycle(client, db_session, academic, monkeypatch):
    db = db_session
    if academic:
        user, csrf = _seed_student_login(client, db, "LIVE01", "learner")
        _seed_academic_and_quiz_fixture(db, user)
    else:
        csrf, uid = _seed_community_login(client, db, "learner")
        cat = CourseCategory(name="Courses", slug="courses")
        db.add(cat)
        db.flush()
        course = Course(category_id=cat.id, title="Training", slug="training", status="published")
        db.add(course)
        db.flush()
        db.add(CourseEnrolment(course_id=course.id, user_id=UUID(uid)))
        db.commit()
    learner = dict(client.cookies)
    _, other_csrf = _seed_student_login(client, db, "LIVE02", "other")
    other = dict(client.cookies)
    headers = {"X-CSRF-Token": _seed_admin_login(client, db, "manager")}
    manager = dict(client.cookies)
    scope = client.get(root + "/options").json()[0]
    now = utc_now()
    body = dict(key=scope["key"], teacherId=scope["teachers"][0]["id"], title="Field work",
        subject="Ethics", startsAt=(now+timedelta(minutes=10)).isoformat(),
        endsAt=(now+timedelta(hours=1)).isoformat(), meet="https://meet.google.com/abc-defg-hij")
    assert client.post(root, headers=headers, json={**body, "meet":"https://example.com"}).status_code == 422
    res = client.post(root, headers=headers, json=body)
    assert res.status_code == 201, res.text
    path = root + "/" + res.json()["id"]
    assert res.json()["state"] == "starting soon"
    assert client.put(path, headers=headers, json={**body,"version":1,"title":"Updated"}).is_success
    live_mail.reminders(db)
    live_mail.reminders(db)
    assert db.query(Delivery).count() == 3
    sent = []
    class Provider:
        async def send_email(self, **kw):
            sent.append(kw)
            return EmailDispatchResult(len(sent)>1, "fake", "")
    monkeypatch.setattr(live_mail, "get_email_provider", lambda s: Provider())
    while live_mail.dispatch(db, get_settings()):
        pass
    assert len(sent) == 2 and all("meet.google.com" not in m["html_body"] + m["text_body"] for m in sent)
    assert db.query(Delivery).filter_by(state="pending").one().attempts == 1
    invite = root + "/invitation/" + str(db.query(Delivery).filter_by(event="rescheduled").one().id)
    def switch(cookies):
        client.cookies.clear()
        client.cookies.update(cookies)
    def click(token=csrf):
        return client.post(path+"/join", data={"csrf":token},follow_redirects=False)
    switch(learner)
    dest = "/student/dashboard#live-classes" if academic else "/user/dashboard#live-classes"
    assert click().headers["location"].endswith(dest)
    assert client.get(invite, follow_redirects=False).headers["location"].endswith(dest)
    assert dest in sent[0]["html_body"]
    assert client.post(path+"/start",headers={"X-CSRF-Token":csrf}).status_code == 403
    switch(manager)
    assert client.post(path+"/start",headers=headers).is_success
    switch(other)
    assert client.get(root).json() == []
    assert click(other_csrf).status_code == 403
    switch(learner)
    listing = client.get(root)
    assert listing.json()[0]["state"] == "live" and "meet.google" not in listing.text
    assert click("invalid").status_code == 403
    assert client.get(path+"/attendance").status_code == 403
    inbox = client.post("/api/v1/notifications/sync", headers={"X-CSRF-Token":csrf})
    assert any("Live - Updated" in n["message"] for n in inbox.json())
    client.get(invite,follow_redirects=False)
    assert not db.query(Participation).count()
    assert client.get(invite,headers={"Sec-Fetch-User":"?1"},follow_redirects=False).headers["location"] == body["meet"]
    first = db.query(Participation).one().joined_at
    assert click().headers["location"] == body["meet"]
    assert db.query(Participation).one().joined_at == first
    switch(manager)
    assert client.post(path+"/end",headers=headers).is_success
    assert client.get(path+"/attendance").json()["present"] == 1
    for ext, magic in [("xlsx", b"PK"), ("pdf", b"%PDF")]:
        assert client.get(path+"/attendance?format="+ext).content.startswith(magic)
    if academic:
        assert db.query(ClassAttendance).one().status == "present"
    switch(learner)
    assert "meet.google" not in click().headers["location"]


def test_faculty_and_cancellation(client, db_session):
    from app.models.academic import ProgrammeSemesterSubject, AcademicYear
    from app.models.user import User, FacultyGrant
    db = db_session
    student, token = _seed_student_login(client, db, "L003", "pupil")
    _seed_academic_and_quiz_fixture(db, student)
    learner = dict(client.cookies)
    staff_headers = {"X-CSRF-Token": _seed_admin_login(client, db, "instructor")}
    staff = dict(client.cookies)
    teacher = db.query(User).filter_by(username="instructor").one()
    teacher.admin_profile.is_super_admin = False
    teacher.admin_profile.is_faculty = True
    grant = FacultyGrant(faculty_id=teacher.id, mapping_id=db.query(ProgrammeSemesterSubject).one().id,
                         academic_year_id=db.query(AcademicYear).one().id, permissions=["attendance","schedule"])
    db.add(grant)
    db.commit()
    manager = {"X-CSRF-Token": _seed_admin_login(client, db, "director")}
    scope = client.get(root+"/options").json()[0]
    body = dict(key=scope["key"], teacherId=str(teacher.id), title="Class", subject="Topic",
                meet="https://meet.google.com/abc-defg-hij", startsAt=utc_now().isoformat(),
                endsAt=(utc_now()+timedelta(hours=1)).isoformat())
    cancelled = root+"/"+client.post(root,headers=manager,json=body).json()["id"]
    assert client.post(cancelled+"/cancel",headers=manager).is_success
    assert client.post(cancelled+"/start",headers=manager).status_code == 409
    assert db.query(Delivery).filter_by(event="cancelled").count() == 1
    result = client.post(root,headers=manager,json=body).json()
    path = root+"/"+result["id"]
    legacy = "/api/v1/admin/academic/class-sessions/"+result["sessionId"]
    assert client.post(legacy+"/cancel",headers=manager).status_code == 409
    client.cookies.clear()
    client.cookies.update(staff)
    assert client.get(root+"/options").status_code == 403
    assert client.post(path+"/cancel",headers=staff_headers).status_code == 403
    assert client.post(path+"/start",headers=staff_headers).is_success
    assert client.get(path+"/open",follow_redirects=False).status_code == 303
    assert client.post(path+"/end",headers=staff_headers).is_success
    assert client.get(path+"/attendance").json()["absent"] == 1
    assert db.query(ClassAttendance).one().status == "absent"
    db.delete(grant)
    db.commit()
    assert client.get(path+"/attendance").status_code == 403
    assert client.get(root).json() == []
    client.cookies.clear()
    client.cookies.update(learner)
    result = client.post(cancelled+"/join",data={"csrf":token},follow_redirects=False)
    assert "meet.google" not in result.headers["location"]
    assert db.query(Participation).one().joined_at is None


def test_live_signal():
    import asyncio
    from app.services.live_events import notify, subscribe

    async def run():
        stream = subscribe("learner")
        assert "connected" in await anext(stream)
        notify({"other"})
        notify({"learner"})
        assert await asyncio.wait_for(anext(stream), 1) == "data: refresh\n\n"
        await stream.aclose()
    asyncio.run(run())


def test_stream_expires_and_reconnects():
    import asyncio
    from app.services.live_events import _listeners, notify, subscribe

    async def run():
        stream = subscribe("reconnecting", lifetime=0.05)
        assert "retry:" in await anext(stream)
        with pytest.raises(StopAsyncIteration):
            await asyncio.wait_for(anext(stream), 1)
        assert "reconnecting" not in _listeners
        stream = subscribe("reconnecting")
        await anext(stream)
        notify({"reconnecting"}, event="academic")
        assert "data: academic" in await asyncio.wait_for(anext(stream), 1)
        await stream.aclose()
    asyncio.run(run())
