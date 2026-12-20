import base64
from io import BytesIO

from PIL import Image

from app.models.audit import LmsAuditLog
from test_stage3d_course_completion_and_analytics import _seed_admin_login, _seed_community_login


def test_login_page_draft_publication_and_permissions(client, db_session):
    admin = "/api/v1/admin/login-page"
    public = "/api/v1/public/login-page"
    output = BytesIO()
    Image.new("RGB", (2, 2), "green").save(output, format="PNG")
    image = "data:image/png;base64," + base64.b64encode(output.getvalue()).decode("ascii")
    branding = {
        "siteTitle": "TREDA Test", "organizationName": "TREDA Bangalore",
        "accreditationBadge": "Accredited", "heroTagline": "Learn with TREDA",
        "heroDescription": "Public course information", "quote": "Together we learn",
        "quoteAuthor": "TREDA", "logoUrl": image, "heroImageUrl": "",
        "contactEmail": "director@treda.org", "contactPhone": "+91 9036370469",
        "footerNotice": "TREDA training", "studentHint": "Student guidance", "userHint": "Learner guidance",
    }
    payload = {"revision": 0, "content": branding}
    assert client.get(public).json() == {"content": None}
    assert client.get(admin).status_code == 401
    learner, _ = _seed_community_login(client, db_session, "cms_learner")
    assert client.get(admin).status_code == 403
    assert client.put(admin + "/draft", headers={"X-CSRF-Token": learner}, json=payload).status_code == 403

    manager = {"X-CSRF-Token": _seed_admin_login(client, db_session, "cms_editor")}
    assert client.put(admin + "/draft", json=payload).status_code == 403
    assert client.put(admin + "/draft", headers=manager, json={
        **payload, "content": {**branding, "captchaEnabled": False},
    }).status_code == 422
    assert client.put(admin + "/draft", headers=manager, json={
        **payload, "content": {**branding, "logoUrl": "data:image/png;base64,AAAA"},
    }).status_code == 422

    saved = client.put(admin + "/draft", headers=manager, json=payload)
    assert saved.is_success, saved.text
    assert saved.json()["hasDraft"] and saved.json()["revision"] == 1
    assert client.get(admin).json()["content"] == branding
    assert client.get(public).json() == {"content": None}
    stale = client.post(admin + "/publish", headers=manager, json=payload)
    assert stale.status_code == 409
    published = client.post(admin + "/publish", headers=manager, json={**payload, "revision": 1})
    assert published.is_success, published.text
    assert not published.json()["hasDraft"] and published.json()["publishedAt"]
    official = {"revision": 2, "content": None}
    assert client.put(admin + "/draft", headers=manager, json=official).json()["hasDraft"]
    assert client.get(public).json() == {"content": branding}
    assert client.get(admin).json()["content"] is None
    assert client.post(admin + "/publish", headers=manager, json={**official, "revision": 3}).is_success
    client.cookies.clear()
    assert client.get(public).json() == {"content": None}
    assert client.get(public).headers["cache-control"] == "no-store"
    audit = db_session.query(LmsAuditLog).filter_by(entity_type="login_page_content").count()
    assert audit == 4
