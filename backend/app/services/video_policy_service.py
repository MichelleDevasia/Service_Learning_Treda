from sqlalchemy.orm import Session


def mandatory_watch(db: Session) -> bool:
    from app.models.portal_settings import PortalSettings

    policy = db.get(PortalSettings, 1)
    return policy is None or policy.mandatory_full_video_watch


def validate_interval(session, payload, now, frontier, restricted):
    """Return the verified boundary, rejection flag and eligible viewing seconds.

    Carry small network timing debt across updates instead of granting
    a fresh seek allowance on every packet.
    """
    from datetime import timezone

    previous = session.last_position_seconds
    last = session.last_heartbeat_at
    if not last.tzinfo:
        last = last.replace(tzinfo=timezone.utc)
    elapsed = min(30.0, max(0.0, (now - last).total_seconds()))
    rate = session.playback_rate
    position = payload.currentPositionSeconds
    delta = position - previous
    budget = elapsed + min(0.0, session.time_credit)
    playing = payload.event in ("tick", "pause", "rate", "ended") and payload.isPlaying and payload.isTabVisible
    continuous = playing and delta > 0 and delta / rate <= budget + 0.35
    session.time_credit = min(0.0, budget - (delta / rate if continuous else 0.0))
    session.last_sequence = payload.sequence
    session.last_heartbeat_at = now
    session.playback_rate = payload.playbackRate
    if continuous and previous <= frontier + 0.005:
        frontier = max(frontier, position)
    rejected = restricted and position > frontier
    session.last_position_seconds = frontier if rejected else position
    return frontier, rejected, delta if continuous and not rejected else 0.0


def reached_end(payload, frontier, duration):
    # Stored durations use whole seconds. Match the actual media end separately.
    return bool(
        payload.event == "ended" and payload.isPlaying and payload.isTabVisible
        and duration and duration > 0 and payload.mediaDuration and frontier > 0
        and abs(payload.mediaDuration - duration) < 1.0
        and abs(payload.currentPositionSeconds - payload.mediaDuration) <= 0.05
        and frontier >= payload.mediaDuration - 0.05
    )
