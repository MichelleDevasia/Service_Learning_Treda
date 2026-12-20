from datetime import timedelta

from app.core.security import utc_now
from app.models.academic import LearningMaterial, StudentAcademicEnrolment
from app.models.progress import AcademicVideoProgress
from test_academic_file_uploads import _seed_academic_subject, _seed_student_and_login


def test_academic_order_and_version(client, db_session):
    programme, year, semester, subject = _seed_academic_subject(db_session)
    user, csrf = _seed_student_and_login(client, db_session)
    headers = {"X-CSRF-Token": csrf}
    db_session.add(StudentAcademicEnrolment(student_user_id=user.id, programme_id=programme.id,
                   academic_year_id=year.id, current_semester_id=semester.id, status="active"))
    videos = [LearningMaterial(subject_id=subject.id, material_type="video", title=f"Video {n}",
              duration_seconds=10, video_provider="html5", file_url=f"https://example.org/{n}.mp4",
              sort_order=n, is_published=True) for n in (1, 2)]
    db_session.add_all(videos)
    db_session.commit()
    first, second = [f"/api/v1/student/academic/materials/{v.id}/video" for v in videos]
    assert client.post(second + "/session/start", headers=headers).status_code == 403
    start = client.post(first + "/session/start", headers=headers)
    assert start.is_success, start.text
    url = first + "/session/" + start.json()["sessionId"] + "/progress"
    row = db_session.get(AcademicVideoProgress, (user.id, videos[0].id, 1))
    packet = {"sequence": 1, "currentPositionSeconds": 10, "event": "ended", "mediaDuration": 10}
    assert not client.post(url, headers=headers, json=packet).json()["isCompleted"]
    row.last_heartbeat_at = utc_now() - timedelta(seconds=10)
    db_session.commit()
    assert client.post(url, headers=headers, json={**packet, "sequence": 2}).json()["isCompleted"]
    assert client.get(first + "/progress").json()["isCompleted"]
    assert client.post(second + "/session/start", headers=headers).is_success
    videos[0].content_version = 2
    db_session.commit()
    assert not client.get(first + "/progress").json()["isCompleted"]
    assert client.post(url, headers=headers, json=packet).status_code == 409
    assert client.post(second + "/session/start", headers=headers).status_code == 403
