from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.schemas.progress import VideoProgressUpdateRequest
from app.services.video_policy_service import reached_end, validate_interval


def state():
    return SimpleNamespace(last_position_seconds=0, playback_rate=1, time_credit=0,
                           last_heartbeat_at=datetime.now(timezone.utc), last_sequence=0)


def update(row, before, position, elapsed, event="tick", restricted=True, **options):
    payload = VideoProgressUpdateRequest(sequence=row.last_sequence + 1, event=event,
                                         currentPositionSeconds=position, **options)
    return validate_interval(row, payload, row.last_heartbeat_at + timedelta(seconds=elapsed), before, restricted)[:2]


@pytest.mark.parametrize("restricted", [True, False])
def test_seek_and_replay(restricted):
    row = state()
    assert update(row, 0, 5, 5) == (5, False)
    assert update(row, 5, 10, 15, "seek", restricted) == (5, restricted)
    assert update(row, 5, 2, 0, "seek") == (5, False)
    assert update(row, 5, 5, 3) == (5, False)
    assert update(row, 5, 6, 1) == (6, False)


def test_rate_and_jump():
    row = state()
    update(row, 0, 0, 0, "rate", playbackRate=2)
    assert update(row, 0, 10, 5, playbackRate=2) == (10, False)
    assert update(row, 10, 25, 1, playbackRate=2) == (10, True)
    assert update(row, 10, 12, 3, isPlaying=False) == (10, True)


def test_rounding_does_not_accumulate_free_time():
    row = state()
    value = 0
    for _ in range(30):
        value, _ = update(row, value, value + 0.2, 0)
    assert value <= 0.35


@pytest.mark.parametrize("event,position,duration,frontier,expected", [
    ("tick", 20, 20, 20, False), ("seek", 20, 20, 20, False),
    ("ended", 20, 20, 5, False), ("ended", 20, None, 20, False),
    ("ended", 20, 200, 20, False), ("ended", 19.85, 20, 19.85, True),
])
def test_end_requires_continuous_coverage(event, position, duration, frontier, expected):
    packet = VideoProgressUpdateRequest(sequence=1, event=event, currentPositionSeconds=position, mediaDuration=position)
    assert reached_end(packet, frontier, duration) is expected


def test_admin_policy_and_csrf(client, db_session):
    from test_stage3c_video_completion import _seed_admin_login, _seed_community_login

    read = "/api/v1/portal-settings/video-watch-policy"
    write = "/api/v1/admin/portal-settings/video-watch-policy"
    assert client.get(read).json()["mandatoryFullVideoWatch"] is True
    body = {"mandatoryFullVideoWatch": False}
    csrf = _seed_admin_login(client, db_session, "policy_admin")
    assert client.put(write, json=body).status_code == 403
    assert client.put(write, json=body, headers={"X-CSRF-Token": csrf}).is_success
    db_session.expire_all()
    assert client.get(read).json()["mandatoryFullVideoWatch"] is False
    user = _seed_community_login(client, db_session, "policy_user")
    assert client.put(write, json=body, headers={"X-CSRF-Token": user}).status_code == 403


def test_disabled_policy_allows_navigation_without_awarding_credit(client, db_session):
    import uuid
    from app.models.course import CourseLesson
    from test_stage3c_video_completion import _seed_admin_login, _seed_community_login, _setup_video_course

    token = _seed_admin_login(client, db_session, "free_admin")
    ids = _setup_video_course(client, token, duration_seconds=20)
    lesson = db_session.get(CourseLesson, uuid.UUID(ids["lesson_id"]))
    later = CourseLesson(module_id=lesson.module_id, title="Next", lesson_type="text",
                         sequence_order=2, content_text="Later content", is_published=True)
    db_session.add(later)
    db_session.commit()
    assert client.put("/api/v1/admin/portal-settings/video-watch-policy",
                      headers={"X-CSRF-Token": token}, json={"mandatoryFullVideoWatch": False}).is_success
    headers = {"X-CSRF-Token": _seed_community_login(client, db_session, "free_user")}
    course = "/api/v1/courses/" + ids["course_id"]
    assert client.post(course + "/enrol", headers=headers).is_success
    assert client.get(course + "/lessons/" + str(later.id)).is_success
    video = course + "/lessons/" + ids["lesson_id"] + "/video"
    session = client.post(video + "/session/start", headers=headers).json()["sessionId"]
    saved = client.post(video + "/session/" + session + "/progress", headers=headers,
                        json={"sequence": 1, "currentPositionSeconds": 20, "event": "seek"}).json()
    assert not saved["seekRejected"] and not saved["isCompleted"]
    assert saved["lastPositionSeconds"] == 20 and saved["maxWatchedSeconds"] == 0
