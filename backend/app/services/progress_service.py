from __future__ import annotations

from datetime import datetime, timezone
import hashlib
from typing import Optional
import uuid

from fastapi import HTTPException, status
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import utc_now
from app.models.academic import LearningMaterial
from app.models.assessment import AssessmentAssignment, AssessmentQuiz, AssignmentSubmission, QuizAttempt
from app.models.course import Course, CourseEnrolment, CourseLesson, CourseModule
from app.models.document_assessment import (
    DocumentAssessmentAttempt,
    DocumentKnowledgeAssessment,
    DocumentRereadingCycle,
)
from app.models.progress import (
    DocumentLessonCompletion,
    DocumentReadingProgress,
    DocumentReadingSession,
    LessonActivityCompletion,
    VideoLessonCompletion,
    VideoPlaybackProgress,
    VideoPlaybackSession,
)
from app.models.user import User
from app.schemas.progress import (
    AdminCourseAnalyticsResponse,
    AdminLearnerCourseProgressSummary,
    DocumentProgressResponse,
    DocumentProgressUpdateRequest,
    DocumentReadingSessionStartResponse,
    LearnerCourseProgressResponse,
    LessonProgressItemResponse,
    ModuleProgressResponse,
    VideoPlaybackSessionStartResponse,
    VideoProgressResponse,
    VideoProgressUpdateRequest,
)
from app.services.academic_service import log_lms_audit
from app.services.course_service import (
    _get_enrolled_published_lesson,
    _get_published_eligible_course,
    resolve_effective_doc_reading_seconds,
    resolve_material_total_pages,
)

# System rules for Stage 3B tracking (Stage 3C will evaluate completion thresholds)
DOC_INACTIVITY_THRESHOLD_SECONDS = 300  # 5 consecutive minutes without activity
MAX_HEARTBEAT_WINDOW_SECONDS = 30.0
SEEK_TOLERANCE_SECONDS = 2.0
VIDEO_COMPLETION_TOLERANCE_SECONDS = 1.5
SEGMENT_MERGE_GAP_SECONDS = 0.5


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _merge_watched_segments(
    existing: Optional[list], start_sec: float, end_sec: float
) -> list[list[float]]:
    segments: list[list[float]] = []
    for item in existing or []:
        if isinstance(item, (list, tuple)) and len(item) == 2:
            s, e = float(item[0]), float(item[1])
            if e > s:
                segments.append([round(s, 2), round(e, 2)])
    if end_sec > start_sec:
        segments.append([round(start_sec, 2), round(end_sec, 2)])
    if not segments:
        return []
    segments.sort(key=lambda pair: (pair[0], pair[1]))
    merged: list[list[float]] = [segments[0]]
    for s, e in segments[1:]:
        prev = merged[-1]
        if s <= prev[1] + SEGMENT_MERGE_GAP_SECONDS:
            prev[1] = max(prev[1], e)
        else:
            merged.append([s, e])
    return merged


def _covered_seconds(segments: Optional[list]) -> float:
    total = 0.0
    for item in segments or []:
        if isinstance(item, (list, tuple)) and len(item) == 2:
            s, e = float(item[0]), float(item[1])
            if e > s:
                total += e - s
    return total


def _get_active_video_completion(
    db: Session, *, user_id: uuid.UUID, lesson_id: uuid.UUID, video_version: int
) -> Optional[VideoLessonCompletion]:
    return (
        db.query(VideoLessonCompletion)
        .filter(
            VideoLessonCompletion.user_id == user_id,
            VideoLessonCompletion.lesson_id == lesson_id,
            VideoLessonCompletion.video_version == video_version,
        )
        .first()
    )


def _evaluate_and_record_video_completion(
    db: Session,
    *,
    lesson: CourseLesson,
    progress: VideoPlaybackProgress,
    now: datetime,
) -> Optional[VideoLessonCompletion]:
    video_version = lesson.video_version or 1
    existing = _get_active_video_completion(
        db, user_id=progress.user_id, lesson_id=lesson.id, video_version=video_version
    )
    if existing:
        return existing

    if not lesson.video_active:
        return None
    if lesson.duration_seconds is None or lesson.duration_seconds <= 0:
        return None
    if (progress.video_version or 1) != video_version:
        return None

    target = float(lesson.duration_seconds)
    tolerance = min(VIDEO_COMPLETION_TOLERANCE_SECONDS, target * 0.05)
    covered = _covered_seconds(progress.watched_segments)

    if (
        progress.max_watched_seconds >= target - tolerance
        and covered >= target - tolerance
        and progress.accumulated_watched_seconds >= target - tolerance
    ):
        completion = VideoLessonCompletion(
            user_id=progress.user_id,
            course_id=progress.course_id,
            lesson_id=lesson.id,
            video_version=video_version,
            duration_seconds=lesson.duration_seconds,
            completed_at=now,
        )
        db.add(completion)
        db.flush()
        return completion
    return None


def reconcile_video_duration(db: Session, *, lesson: CourseLesson, duration_seconds: int) -> None:
    """Recheck saved playback for the current file after correcting its measured duration."""
    lesson.duration_seconds = duration_seconds
    rows = db.scalars(
        select(VideoPlaybackProgress)
        .where(VideoPlaybackProgress.lesson_id == lesson.id,
               VideoPlaybackProgress.video_version == (lesson.video_version or 1))
        .with_for_update()
    ).all()
    for progress in rows:
        progress.duration_seconds = duration_seconds
        if _evaluate_and_record_video_completion(db, lesson=lesson, progress=progress, now=utc_now()):
            evaluate_and_sync_course_progress(db, course_id=progress.course_id, user_id=progress.user_id, commit=False)


def _to_video_progress_response(
    row: VideoPlaybackProgress,
    *,
    lesson: Optional[CourseLesson] = None,
    completion: Optional[VideoLessonCompletion] = None,
    seek_rejected: bool = False,
    duplicate_ignored: bool = False,
    active_session_id: Optional[uuid.UUID] = None,
) -> VideoProgressResponse:
    duration = (lesson.duration_seconds if lesson and lesson.duration_seconds else row.duration_seconds)
    covered = _covered_seconds(row.watched_segments)
    if completion is not None:
        watched_pct = 100.0
    elif duration and duration > 0:
        watched_pct = min(99.9, round((covered / float(duration)) * 100.0, 1))
    else:
        watched_pct = 0.0
    return VideoProgressResponse(
        lessonId=str(row.lesson_id),
        courseId=str(row.course_id),
        lastPositionSeconds=round(row.last_position_seconds, 2),
        maxWatchedSeconds=round(row.max_watched_seconds, 2),
        accumulatedWatchedSeconds=round(row.accumulated_watched_seconds, 2),
        durationSeconds=duration,
        videoVersion=row.video_version or 1,
        watchedPercentage=watched_pct,
        isCompleted=completion is not None,
        completedAt=completion.completed_at if completion else None,
        activeSessionId=str(active_session_id or row.active_session_id)
        if (active_session_id or row.active_session_id)
        else None,
        seekRejected=seek_rejected,
        allowedMaxPositionSeconds=round(row.max_watched_seconds, 2),
        duplicateIgnored=duplicate_ignored,
        lastEventAt=row.last_event_at,
    )


def get_video_playback_progress(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> VideoProgressResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    current_version = lesson.video_version or 1
    completion = _get_active_video_completion(
        db, user_id=current_user.id, lesson_id=lesson.id, video_version=current_version
    )
    row = (
        db.query(VideoPlaybackProgress)
        .filter(
            VideoPlaybackProgress.user_id == current_user.id,
            VideoPlaybackProgress.lesson_id == lesson.id,
        )
        .first()
    )
    if not row or (row.video_version or 1) != current_version:
        return VideoProgressResponse(
            lessonId=str(lesson.id),
            courseId=str(course_id),
            lastPositionSeconds=0.0,
            maxWatchedSeconds=0.0,
            accumulatedWatchedSeconds=0.0,
            durationSeconds=lesson.duration_seconds,
            videoVersion=current_version,
            watchedPercentage=100.0 if completion else 0.0,
            isCompleted=completion is not None,
            completedAt=completion.completed_at if completion else None,
            activeSessionId=None,
            allowedMaxPositionSeconds=0.0,
        )
    return _to_video_progress_response(row, lesson=lesson, completion=completion)


def start_video_playback_session(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> VideoPlaybackSessionStartResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    now = utc_now()
    progress = (
        db.query(VideoPlaybackProgress)
        .filter(
            VideoPlaybackProgress.user_id == current_user.id,
            VideoPlaybackProgress.lesson_id == lesson.id,
        )
        .first()
    )
    current_version = lesson.video_version or 1
    if not progress:
        progress = VideoPlaybackProgress(
            user_id=current_user.id,
            course_id=course_id,
            lesson_id=lesson.id,
            last_position_seconds=0.0,
            max_watched_seconds=0.0,
            accumulated_watched_seconds=0.0,
            watched_segments=[],
            video_version=current_version,
            duration_seconds=lesson.duration_seconds,
            last_event_at=now,
        )
        db.add(progress)
        db.flush()
    elif (progress.video_version or 1) != current_version:
        # Video was replaced; reset active tracking for the new version while historical VideoLessonCompletion rows remain intact
        progress.video_version = current_version
        progress.last_position_seconds = 0.0
        progress.max_watched_seconds = 0.0
        progress.accumulated_watched_seconds = 0.0
        progress.watched_segments = []
        progress.duration_seconds = lesson.duration_seconds
        progress.active_session_id = None
        progress.last_event_at = now

    if not lesson.allow_forward_seek:
        # A saved cursor from a previously unrestricted session may be beyond
        # the first gap. Keep all watched intervals for completion calculations.
        progress.last_position_seconds = min(progress.last_position_seconds, progress.max_watched_seconds)

    # End any prior active sessions for this user+lesson to prevent concurrent tab inflation
    db.query(VideoPlaybackSession).filter(
        VideoPlaybackSession.user_id == current_user.id,
        VideoPlaybackSession.lesson_id == lesson.id,
        VideoPlaybackSession.status == "active",
    ).update({"status": "ended", "ended_at": now})

    session = VideoPlaybackSession(
        progress_id=progress.id,
        user_id=current_user.id,
        lesson_id=lesson.id,
        started_at=now,
        last_heartbeat_at=now,
        start_position_seconds=progress.last_position_seconds,
        last_position_seconds=progress.last_position_seconds,
        eligible_seconds=0.0,
        playback_rate=1.0,
        last_sequence=0,
        status="active",
    )
    db.add(session)
    db.flush()
    progress.active_session_id = session.id
    db.commit()
    db.refresh(progress)
    db.refresh(session)

    completion = _get_active_video_completion(
        db, user_id=current_user.id, lesson_id=lesson.id, video_version=current_version
    )
    return VideoPlaybackSessionStartResponse(
        sessionId=str(session.id),
        progress=_to_video_progress_response(
            progress, lesson=lesson, completion=completion, active_session_id=session.id
        ),
        startedAt=session.started_at,
    )


def update_video_playback_progress(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_id: uuid.UUID,
    payload: VideoProgressUpdateRequest,
    current_user: User,
) -> VideoProgressResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    current_version = lesson.video_version or 1
    session = db.get(VideoPlaybackSession, session_id)
    if not session or session.lesson_id != lesson_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playback session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot update another learner's playback session.",
        )
    if session.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Playback session has already ended.",
        )

    progress = db.get(VideoPlaybackProgress, session.progress_id, with_for_update=True)
    if not progress:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playback progress record missing.")

    # Duplicate / out-of-order event guard
    if payload.sequence <= session.last_sequence:
        completion = _get_active_video_completion(
            db, user_id=current_user.id, lesson_id=lesson.id, video_version=current_version
        )
        return _to_video_progress_response(
            progress,
            lesson=lesson,
            completion=completion,
            duplicate_ignored=True,
            active_session_id=session.id,
        )

    now = utc_now()
    wall_delta = max(0.0, min((now - _as_utc(session.last_heartbeat_at)).total_seconds(), MAX_HEARTBEAT_WINDOW_SECONDS))
    rate = max(0.5, min(float(payload.playbackRate), 2.0))

    if payload.durationSeconds and payload.durationSeconds > 0 and not progress.duration_seconds:
        progress.duration_seconds = payload.durationSeconds

    eligible_delta = wall_delta * rate if (payload.isPlaying and payload.isTabVisible) else 0.0
    max_allowed_pos = progress.max_watched_seconds + eligible_delta + SEEK_TOLERANCE_SECONDS

    if not lesson.allow_forward_seek and payload.currentPositionSeconds > max_allowed_pos:
        # Forward seek into unwatched section rejected; keep previous earned progress intact
        session.last_heartbeat_at = now
        session.last_sequence = payload.sequence
        db.commit()
        db.refresh(progress)
        completion = _get_active_video_completion(
            db, user_id=current_user.id, lesson_id=lesson.id, video_version=current_version
        )
        return _to_video_progress_response(
            progress,
            lesson=lesson,
            completion=completion,
            seek_rejected=True,
            active_session_id=session.id,
        )

    clamped_pos = max(0.0, float(payload.currentPositionSeconds))
    effective_duration = lesson.duration_seconds if (lesson.duration_seconds and lesson.duration_seconds > 0) else progress.duration_seconds
    if effective_duration and effective_duration > 0:
        clamped_pos = min(clamped_pos, float(effective_duration))

    prev_session_pos = max(0.0, float(session.last_position_seconds or 0.0))
    # A seek establishes a new cursor, never watched coverage across the gap.
    plausible = clamped_pos - prev_session_pos <= eligible_delta + SEEK_TOLERANCE_SECONDS
    if lesson.allow_forward_seek and not plausible:
        eligible_delta = 0.0
    if plausible and payload.isPlaying and payload.isTabVisible and clamped_pos > prev_session_pos:
        progress.watched_segments = _merge_watched_segments(
            progress.watched_segments, prev_session_pos, clamped_pos
        )

    progress.last_position_seconds = clamped_pos
    if lesson.allow_forward_seek:
        # A free seek changes the resume cursor only. Maintain a continuous
        # frontier so switching restrictions back on cannot unlock a gap.
        for start, end in progress.watched_segments or []:
            if start > progress.max_watched_seconds + SEGMENT_MERGE_GAP_SECONDS:
                break
            progress.max_watched_seconds = max(progress.max_watched_seconds, end)
    elif eligible_delta > 0 and plausible and clamped_pos > progress.max_watched_seconds:
        progress.max_watched_seconds = clamped_pos

    if eligible_delta > 0:
        progress.accumulated_watched_seconds += eligible_delta
        session.eligible_seconds += eligible_delta

    progress.last_event_at = now
    session.last_position_seconds = clamped_pos
    session.playback_rate = rate
    session.last_heartbeat_at = now
    session.last_sequence = payload.sequence

    completion = _evaluate_and_record_video_completion(
        db, lesson=lesson, progress=progress, now=now
    )
    if completion is not None:
        evaluate_and_sync_course_progress(db, course_id=course_id, user_id=current_user.id, commit=False)
    db.commit()
    db.refresh(progress)

    return _to_video_progress_response(
        progress, lesson=lesson, completion=completion, active_session_id=session.id
    )


def end_video_playback_session(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    session_id: uuid.UUID,
    current_user: User,
) -> VideoProgressResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    session = db.get(VideoPlaybackSession, session_id)
    if not session or session.lesson_id != lesson_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playback session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot end another learner's playback session.",
        )

    now = utc_now()
    if session.status == "active":
        session.status = "ended"
        session.ended_at = now

    progress = db.get(VideoPlaybackProgress, session.progress_id)
    if not progress:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playback progress record missing.")
    if progress.active_session_id == session.id:
        progress.active_session_id = None
    db.commit()
    db.refresh(progress)
    completion = _get_active_video_completion(
        db, user_id=current_user.id, lesson_id=lesson.id, video_version=lesson.video_version or 1
    )
    return _to_video_progress_response(progress, lesson=lesson, completion=completion)


# ==================== DOCUMENT READING PROGRESS ====================


def _get_enrolled_lesson_material(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> LearningMaterial:
    _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    mat = (
        db.query(LearningMaterial)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id == lesson_id,
            LearningMaterial.subject_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
            LearningMaterial.is_published.is_(True),
        )
        .first()
    )
    if not mat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson material not found.")
    return mat


def _get_active_doc_completion(
    db: Session, *, user_id: uuid.UUID, material_id: uuid.UUID, content_version: int
) -> Optional[DocumentLessonCompletion]:
    return (
        db.query(DocumentLessonCompletion)
        .filter(
            DocumentLessonCompletion.user_id == user_id,
            DocumentLessonCompletion.material_id == material_id,
            DocumentLessonCompletion.content_version == content_version,
        )
        .first()
    )


def _is_doc_eligible_for_completion(
    row: DocumentReadingProgress, *, eff_seconds: Optional[int], content_version: int
) -> bool:
    if eff_seconds is None or eff_seconds <= 0:
        return False
    if (row.content_version or 1) != content_version:
        return False
    return bool(row.reached_end) and int(row.accumulated_active_seconds or 0) >= int(eff_seconds)


def _get_doc_assessment_flags(
    db: Optional[Session], *, user_id: uuid.UUID, material_id: uuid.UUID, content_version: int
) -> tuple[bool, bool]:
    if db is None:
        return False, False
    assessment = (
        db.query(DocumentKnowledgeAssessment.id)
        .filter(
            DocumentKnowledgeAssessment.material_id == material_id,
            DocumentKnowledgeAssessment.content_version == content_version,
            DocumentKnowledgeAssessment.is_published.is_(True),
        )
        .first()
    )
    if not assessment:
        return False, False
    passed_row = (
        db.query(DocumentAssessmentAttempt.id)
        .filter(
            DocumentAssessmentAttempt.assessment_id == assessment[0],
            DocumentAssessmentAttempt.user_id == user_id,
            DocumentAssessmentAttempt.passed.is_(True),
        )
        .first()
    )
    return True, passed_row is not None


def _get_current_rereading_cycle(
    db: Optional[Session], *, user_id: uuid.UUID, material_id: uuid.UUID, content_version: int
) -> Optional[DocumentRereadingCycle]:
    if db is None:
        return None
    return (
        db.query(DocumentRereadingCycle)
        .filter(
            DocumentRereadingCycle.user_id == user_id,
            DocumentRereadingCycle.material_id == material_id,
            DocumentRereadingCycle.content_version == content_version,
            DocumentRereadingCycle.status.in_(("awaiting_rereading", "in_progress", "completed")),
        )
        .order_by(DocumentRereadingCycle.cycle_number.desc())
        .first()
    )


def _to_doc_progress_response(
    row: DocumentReadingProgress,
    *,
    db: Optional[Session] = None,
    course: Optional[Course] = None,
    mat: Optional[LearningMaterial] = None,
    completion: Optional[DocumentLessonCompletion] = None,
    cycle: Optional[DocumentRereadingCycle] = None,
    active_session_id: Optional[uuid.UUID] = None,
    inactivity_paused: bool = False,
    duplicate_ignored: bool = False,
) -> DocumentProgressResponse:
    eff_seconds, source = (
        resolve_effective_doc_reading_seconds(course, mat) if mat else (None, "unconfigured")
    )
    current_version = (mat.content_version or 1) if mat else (row.content_version or 1)
    eligible = (
        True
        if completion is not None
        else _is_doc_eligible_for_completion(
            row, eff_seconds=eff_seconds, content_version=current_version
        )
    )
    has_assessment, assessment_passed = _get_doc_assessment_flags(
        db, user_id=row.user_id, material_id=row.material_id, content_version=current_version
    )
    target = cycle if cycle is not None else row
    reread_req = bool(cycle is not None and cycle.status in ("awaiting_rereading", "in_progress"))
    retake_unlocked = bool(cycle is not None and cycle.status == "completed")
    return DocumentProgressResponse(
        materialId=str(row.material_id),
        lessonId=str(row.lesson_id),
        courseId=str(row.course_id),
        currentPage=target.current_page,
        totalPages=target.total_pages,
        visitedPages=list(target.visited_pages or []),
        scrollPercent=round(target.scroll_percent, 2),
        reachedEnd=target.reached_end,
        accumulatedActiveSeconds=target.accumulated_active_seconds,
        effectiveRequiredReadingSeconds=eff_seconds,
        readingDurationSource=source,  # type: ignore[arg-type]
        contentVersion=current_version,
        isEligibleForCompletion=eligible,
        isCompleted=completion is not None,
        completedAt=completion.completed_at if completion else None,
        hasPublishedAssessment=has_assessment,
        assessmentPassed=assessment_passed,
        rereadingRequired=reread_req,
        retakeUnlocked=retake_unlocked,
        rereadingCycleId=str(cycle.id) if cycle is not None else None,
        rereadingCycleNumber=cycle.cycle_number if cycle is not None else None,
        rereadingStatus=cycle.status if cycle is not None else None,
        reviewPositionPolicy=cycle.review_position_policy if cycle is not None else None,  # type: ignore[arg-type]
        startingPage=cycle.starting_page if cycle is not None else None,
        reviewAttempts=row.review_attempts,
        activeSessionId=str(active_session_id) if active_session_id else None,
        inactivityPaused=inactivity_paused,
        duplicateIgnored=duplicate_ignored,
        lastActiveAt=target.last_active_at,
    )


def get_document_reading_progress(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> DocumentProgressResponse:
    mat = _get_enrolled_lesson_material(
        db, course_id=course_id, lesson_id=lesson_id, material_id=material_id, current_user=current_user
    )
    course = db.get(Course, course_id)
    current_version = mat.content_version or 1
    eff_seconds, source = resolve_effective_doc_reading_seconds(course, mat)
    completion = _get_active_doc_completion(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    row = (
        db.query(DocumentReadingProgress)
        .filter(
            DocumentReadingProgress.user_id == current_user.id,
            DocumentReadingProgress.material_id == mat.id,
        )
        .first()
    )
    if not row or (row.content_version or 1) != current_version:
        server_pages, _ = resolve_material_total_pages(mat)
        has_assessment, assessment_passed = _get_doc_assessment_flags(
            db, user_id=current_user.id, material_id=mat.id, content_version=current_version
        )
        return DocumentProgressResponse(
            materialId=str(mat.id),
            lessonId=str(lesson_id),
            courseId=str(course_id),
            currentPage=1,
            totalPages=server_pages,
            visitedPages=[1],
            scrollPercent=0.0,
            reachedEnd=False,
            accumulatedActiveSeconds=0,
            effectiveRequiredReadingSeconds=eff_seconds,
            readingDurationSource=source,  # type: ignore[arg-type]
            contentVersion=current_version,
            isEligibleForCompletion=completion is not None,
            isCompleted=completion is not None,
            completedAt=completion.completed_at if completion else None,
            hasPublishedAssessment=has_assessment,
            assessmentPassed=assessment_passed,
            reviewAttempts=0,
        )
    cycle = _get_current_rereading_cycle(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    return _to_doc_progress_response(row, db=db, course=course, mat=mat, completion=completion, cycle=cycle)


def start_document_reading_session(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> DocumentReadingSessionStartResponse:
    mat = _get_enrolled_lesson_material(
        db, course_id=course_id, lesson_id=lesson_id, material_id=material_id, current_user=current_user
    )
    course = db.get(Course, course_id)
    current_version = mat.content_version or 1
    server_pages, _ = resolve_material_total_pages(mat)
    now = utc_now()
    progress = (
        db.query(DocumentReadingProgress)
        .filter(
            DocumentReadingProgress.user_id == current_user.id,
            DocumentReadingProgress.material_id == mat.id,
        )
        .first()
    )
    if not progress:
        progress = DocumentReadingProgress(
            user_id=current_user.id,
            course_id=course_id,
            lesson_id=lesson_id,
            material_id=mat.id,
            current_page=1,
            total_pages=server_pages,
            visited_pages=[1],
            scroll_percent=0.0,
            reached_end=False,
            end_confirmed_at=None,
            content_version=current_version,
            accumulated_active_seconds=0,
            last_active_at=now,
            review_attempts=0,
        )
        db.add(progress)
        db.flush()
    elif (progress.content_version or 1) != current_version:
        # Document replaced -> reset active reading progress for the new content version
        progress.content_version = current_version
        progress.current_page = 1
        progress.total_pages = server_pages
        progress.visited_pages = [1]
        progress.scroll_percent = 0.0
        progress.reached_end = False
        progress.end_confirmed_at = None
        progress.accumulated_active_seconds = 0
        progress.last_active_at = now
        progress.review_attempts = 0

    cycle = _get_current_rereading_cycle(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    active_cycle_id: Optional[uuid.UUID] = None
    if cycle and cycle.status in ("awaiting_rereading", "in_progress"):
        if cycle.status == "awaiting_rereading":
            cycle.status = "in_progress"
        if cycle.started_at is None:
            cycle.started_at = now
        cycle.last_active_at = now
        active_cycle_id = cycle.id

    # End any prior active reading sessions for this user+material
    db.query(DocumentReadingSession).filter(
        DocumentReadingSession.user_id == current_user.id,
        DocumentReadingSession.material_id == mat.id,
        DocumentReadingSession.status == "active",
    ).update({"status": "ended", "ended_at": now})

    session = DocumentReadingSession(
        progress_id=progress.id,
        user_id=current_user.id,
        material_id=mat.id,
        rereading_cycle_id=active_cycle_id,
        started_at=now,
        last_heartbeat_at=now,
        last_activity_at=now,
        eligible_seconds=0,
        last_sequence=0,
        status="active",
    )
    db.add(session)
    db.commit()
    db.refresh(progress)
    db.refresh(session)
    if cycle is not None:
        db.refresh(cycle)

    completion = _get_active_doc_completion(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    return DocumentReadingSessionStartResponse(
        sessionId=str(session.id),
        progress=_to_doc_progress_response(
            progress,
            db=db,
            course=course,
            mat=mat,
            completion=completion,
            cycle=cycle,
            active_session_id=session.id,
        ),
        startedAt=session.started_at,
        inactivityThresholdSeconds=DOC_INACTIVITY_THRESHOLD_SECONDS,
    )


def update_document_reading_progress(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_id: uuid.UUID,
    payload: DocumentProgressUpdateRequest,
    current_user: User,
) -> DocumentProgressResponse:
    mat = _get_enrolled_lesson_material(
        db, course_id=course_id, lesson_id=lesson_id, material_id=material_id, current_user=current_user
    )
    course = db.get(Course, course_id)
    current_version = mat.content_version or 1

    session = db.get(DocumentReadingSession, session_id)
    if not session or session.material_id != material_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reading session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot update another learner's reading session.",
        )
    if session.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reading session has already ended.",
        )

    progress = db.get(DocumentReadingProgress, session.progress_id)
    if not progress:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reading progress record missing.")

    cycle: Optional[DocumentRereadingCycle] = None
    if session.rereading_cycle_id:
        cycle = db.get(DocumentRereadingCycle, session.rereading_cycle_id)
        if not cycle or cycle.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rereading cycle not found.")
        if cycle.content_version != current_version:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Document was replaced; this rereading cycle is no longer valid for the current version.",
            )

    target = cycle if (cycle is not None and cycle.status in ("awaiting_rereading", "in_progress")) else progress

    completion = _get_active_doc_completion(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    if payload.sequence <= session.last_sequence:
        return _to_doc_progress_response(
            progress,
            db=db,
            course=course,
            mat=mat,
            completion=completion,
            cycle=cycle,
            active_session_id=session.id,
            duplicate_ignored=True,
        )

    server_pages, viewer_type = resolve_material_total_pages(mat)
    authoritative_total_pages = (
        server_pages if viewer_type in ("pdf", "docx_sections") else max(1, int(payload.totalPages))
    )
    if payload.currentPage < 1 or payload.currentPage > authoritative_total_pages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid page/section number {payload.currentPage}; valid range is 1..{authoritative_total_pages}.",
        )

    visited = set(
        int(p) for p in (target.visited_pages or []) if 1 <= int(p) <= authoritative_total_pages
    )
    max_visited_before = max(visited) if visited else 1
    if viewer_type == "docx_sections" and authoritative_total_pages > 1 and payload.currentPage > max_visited_before + 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot jump directly past unread sections.",
        )
    if (
        viewer_type in ("pdf", "external")
        and authoritative_total_pages > 1
        and payload.currentPage > max_visited_before + 1
        and int(target.accumulated_active_seconds or 0) <= 0
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot jump directly to the final page without active reading progress.",
        )

    now = utc_now()
    current_page = int(payload.currentPage)
    visited.add(current_page)

    if payload.hasRecentActivity and payload.isTabVisible:
        session.last_activity_at = now
        target.last_active_at = now

    inactivity_seconds = (now - _as_utc(session.last_activity_at)).total_seconds()
    inactivity_paused = (not payload.isTabVisible) or (inactivity_seconds > DOC_INACTIVITY_THRESHOLD_SECONDS)

    if not inactivity_paused:
        wall_seconds = int(max(0.0, (now - _as_utc(session.last_heartbeat_at)).total_seconds()))
        eligible_delta = min(wall_seconds, int(MAX_HEARTBEAT_WINDOW_SECONDS))
        if eligible_delta > 0:
            target.accumulated_active_seconds += eligible_delta
            session.eligible_seconds += eligible_delta

    target.current_page = current_page
    target.total_pages = authoritative_total_pages
    target.visited_pages = sorted(visited)
    target.scroll_percent = round(max(0.0, min(100.0, float(payload.scrollPercent))), 2)
    if cycle is not None:
        cycle.max_page_visited = max(cycle.max_page_visited, max(visited) if visited else current_page)

    if (
        current_page >= authoritative_total_pages
        and payload.isTabVisible
        and target.accumulated_active_seconds > 0
        and (payload.reachedEnd or target.scroll_percent >= 90.0 or viewer_type == "docx_sections")
    ):
        target.reached_end = True
        if target.end_confirmed_at is None:
            target.end_confirmed_at = now

    if cycle is not None and cycle.status in ("awaiting_rereading", "in_progress"):
        eff_seconds, _ = resolve_effective_doc_reading_seconds(course, mat)
        if (
            eff_seconds is not None
            and eff_seconds > 0
            and cycle.reached_end
            and int(cycle.accumulated_active_seconds) >= int(eff_seconds)
            and cycle.content_version == current_version
        ):
            cycle.status = "completed"
            cycle.completed_at = now

    session.last_heartbeat_at = now
    session.last_sequence = payload.sequence
    db.commit()
    db.refresh(progress)
    if cycle is not None:
        db.refresh(cycle)

    return _to_doc_progress_response(
        progress,
        db=db,
        course=course,
        mat=mat,
        completion=completion,
        cycle=cycle,
        active_session_id=session.id,
        inactivity_paused=inactivity_paused,
    )


def end_document_reading_session(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    session_id: uuid.UUID,
    current_user: User,
) -> DocumentProgressResponse:
    mat = _get_enrolled_lesson_material(
        db, course_id=course_id, lesson_id=lesson_id, material_id=material_id, current_user=current_user
    )
    course = db.get(Course, course_id)
    session = db.get(DocumentReadingSession, session_id)
    if not session or session.material_id != material_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reading session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot end another learner's reading session.",
        )

    if session.status == "active":
        session.status = "ended"
        session.ended_at = utc_now()

    progress = db.get(DocumentReadingProgress, session.progress_id)
    if not progress:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reading progress record missing.")
    db.commit()
    db.refresh(progress)
    completion = _get_active_doc_completion(
        db, user_id=current_user.id, material_id=mat.id, content_version=mat.content_version or 1
    )
    cycle = (
        db.get(DocumentRereadingCycle, session.rereading_cycle_id)
        if session.rereading_cycle_id
        else _get_current_rereading_cycle(
            db, user_id=current_user.id, material_id=mat.id, content_version=mat.content_version or 1
        )
    )
    return _to_doc_progress_response(progress, db=db, course=course, mat=mat, completion=completion, cycle=cycle)


def complete_document_material(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> DocumentProgressResponse:
    mat = _get_enrolled_lesson_material(
        db, course_id=course_id, lesson_id=lesson_id, material_id=material_id, current_user=current_user
    )
    course = db.get(Course, course_id)
    current_version = mat.content_version or 1
    eff_seconds, _ = resolve_effective_doc_reading_seconds(course, mat)
    if eff_seconds is None or eff_seconds <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document reading duration is not configured by an administrator.",
        )

    progress = (
        db.query(DocumentReadingProgress)
        .filter(
            DocumentReadingProgress.user_id == current_user.id,
            DocumentReadingProgress.material_id == mat.id,
        )
        .first()
    )
    if not progress or (progress.content_version or 1) != current_version:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reading progress for the current document version has not been recorded.",
        )

    existing = _get_active_doc_completion(
        db, user_id=current_user.id, material_id=mat.id, content_version=current_version
    )
    if existing:
        return _to_doc_progress_response(progress, course=course, mat=mat, completion=existing)

    if not progress.reached_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must reach the end of the document before completing it.",
        )
    if int(progress.accumulated_active_seconds or 0) < int(eff_seconds):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Active reading time ({progress.accumulated_active_seconds}s) "
                f"has not met the required {eff_seconds}s."
            ),
        )

    now = utc_now()
    completion = DocumentLessonCompletion(
        user_id=current_user.id,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=mat.id,
        content_version=current_version,
        required_reading_seconds=int(eff_seconds),
        accumulated_active_seconds=int(progress.accumulated_active_seconds),
        completed_at=now,
    )
    db.add(completion)
    db.flush()
    evaluate_and_sync_course_progress(db, course_id=course_id, user_id=current_user.id, commit=False)
    db.commit()
    db.refresh(completion)
    return _to_doc_progress_response(progress, db=db, course=course, mat=mat, completion=completion)


# ==================== STAGE 3D: MODULE/COURSE COMPLETION & ANALYTICS ====================


def _lesson_content_hash(lesson: CourseLesson) -> str:
    raw = f"{lesson.title}|{lesson.content_text or ''}|{lesson.resource_url or ''}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _is_lesson_completed_for_user(
    db: Session, *, course: Course, lesson: CourseLesson, user_id: uuid.UUID
) -> tuple[bool, Optional[datetime], Optional[str]]:
    if lesson.lesson_type == "video":
        comp = (
            db.query(VideoLessonCompletion)
            .filter(
                VideoLessonCompletion.user_id == user_id,
                VideoLessonCompletion.lesson_id == lesson.id,
                VideoLessonCompletion.video_version == (lesson.video_version or 1),
            )
            .first()
        )
        if comp:
            return True, comp.completed_at, None
        return False, None, "Watch 100% of the video"

    if lesson.lesson_type == "document":
        doc_mats = [
            m
            for m in (lesson.materials or [])
            if m.deleted_at is None and m.is_published and m.material_type == "document"
        ]
        if not doc_mats:
            return False, None, "No published document material configured"
        latest_ts: Optional[datetime] = None
        for mat in doc_mats:
            eff_seconds, _ = resolve_effective_doc_reading_seconds(course, mat)
            if eff_seconds is None or eff_seconds <= 0:
                return False, None, f"Reading duration unconfigured for '{mat.title}'"
            mat_ver = mat.content_version or 1
            doc_comp = _get_active_doc_completion(
                db, user_id=user_id, material_id=mat.id, content_version=mat_ver
            )
            if not doc_comp:
                return False, None, f"Complete reading '{mat.title}'"
            ts = doc_comp.completed_at
            assessment = (
                db.query(DocumentKnowledgeAssessment)
                .filter(
                    DocumentKnowledgeAssessment.material_id == mat.id,
                    DocumentKnowledgeAssessment.content_version == mat_ver,
                    DocumentKnowledgeAssessment.is_published.is_(True),
                )
                .first()
            )
            if assessment:
                passed_att = (
                    db.query(DocumentAssessmentAttempt)
                    .filter(
                        DocumentAssessmentAttempt.assessment_id == assessment.id,
                        DocumentAssessmentAttempt.user_id == user_id,
                        DocumentAssessmentAttempt.passed.is_(True),
                    )
                    .order_by(DocumentAssessmentAttempt.submitted_at.desc())
                    .first()
                )
                if not passed_att:
                    active_cycle = (
                        db.query(DocumentRereadingCycle)
                        .filter(
                            DocumentRereadingCycle.assessment_id == assessment.id,
                            DocumentRereadingCycle.user_id == user_id,
                            DocumentRereadingCycle.status.in_(("awaiting_rereading", "in_progress")),
                        )
                        .first()
                    )
                    if active_cycle:
                        return False, None, f"Complete mandatory rereading for '{mat.title}'"
                    return False, None, f"Pass 3-question assessment for '{mat.title}'"
                ts = max(_as_utc(ts), _as_utc(passed_att.submitted_at))
            if latest_ts is None or _as_utc(ts) > _as_utc(latest_ts):
                latest_ts = ts
        return True, latest_ts, None

    # text or external_resource
    c_hash = _lesson_content_hash(lesson)
    act = (
        db.query(LessonActivityCompletion)
        .filter(
            LessonActivityCompletion.user_id == user_id,
            LessonActivityCompletion.lesson_id == lesson.id,
            LessonActivityCompletion.content_hash == c_hash,
        )
        .first()
    )
    if act:
        return True, act.completed_at, None
    return False, None, "Mark lesson as completed"


def evaluate_and_sync_course_progress(
    db: Session,
    *,
    course_id: uuid.UUID,
    user_id: uuid.UUID,
    commit: bool = True,
) -> LearnerCourseProgressResponse:
    course = (
        db.query(Course)
        .filter(Course.id == course_id, Course.deleted_at.is_(None))
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    enrolment = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.user_id == user_id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .order_by(CourseEnrolment.enrolled_at.desc())
        .first()
    )
    if not enrolment:
        enrolment = (
            db.query(CourseEnrolment)
            .filter(CourseEnrolment.course_id == course.id, CourseEnrolment.user_id == user_id)
            .order_by(CourseEnrolment.enrolled_at.desc())
            .first()
        )

    modules = (
        db.query(CourseModule)
        .options(selectinload(CourseModule.lessons).selectinload(CourseLesson.materials))
        .filter(CourseModule.course_id == course.id, CourseModule.is_published.is_(True))
        .order_by(CourseModule.sequence_order.asc())
        .all()
    )

    # Outer joins keep required work in the denominator even before the first attempt.
    # A scheduled activity must not be bypassed by completing the lessons early.
    assessments = {}
    for model, record, link, timestamp in (
        (AssessmentAssignment, AssignmentSubmission, AssignmentSubmission.assignment_id, AssignmentSubmission.submitted_at),
        (AssessmentQuiz, QuizAttempt, QuizAttempt.quiz_id, QuizAttempt.submitted_at),
    ):
        match = and_(link == model.id, record.student_id == user_id)
        if model is AssessmentQuiz:
            match = and_(match, QuizAttempt.passed.is_(True), QuizAttempt.status == "submitted")
        query = (
            select(model.module_id, func.min(timestamp)).select_from(model).outerjoin(record, match)
            .where(model.scope == "course", model.course_id == course_id,
                   model.is_required.is_(True), model.status.in_(("published", "scheduled", "closed")))
            .group_by(model.module_id, model.id)
        )
        for module_id, completed in db.execute(query):
            assessments.setdefault(module_id, []).append(completed)

    module_responses: list[ModuleProgressResponse] = []
    total_activities = 0
    completed_activities = 0

    for mod in modules:
        pub_lessons = sorted(
            [l for l in (mod.lessons or []) if l.is_published],
            key=lambda x: x.sequence_order,
        )
        required = assessments.get(mod.id, [])
        earned = [_as_utc(ts) for ts in required if ts]
        mod_total = len(pub_lessons) + len(required)
        mod_completed = len(earned)
        mod_latest_ts = max(earned, default=None)
        lesson_items: list[LessonProgressItemResponse] = []

        for les in pub_lessons:
            done, comp_ts, pending_reason = _is_lesson_completed_for_user(
                db, course=course, lesson=les, user_id=user_id
            )
            if done:
                mod_completed += 1
                if comp_ts and (mod_latest_ts is None or _as_utc(comp_ts) > _as_utc(mod_latest_ts)):
                    mod_latest_ts = comp_ts
            lesson_items.append(
                LessonProgressItemResponse(
                    lessonId=str(les.id),
                    moduleId=str(mod.id),
                    title=les.title,
                    lessonType=les.lesson_type,
                    isCompleted=done,
                    completedAt=comp_ts,
                    pendingReason=pending_reason,
                )
            )

        mod_pct = round((mod_completed / mod_total) * 100.0, 1) if mod_total > 0 else 0.0
        mod_done = mod_total > 0 and mod_completed == mod_total
        total_activities += mod_total
        completed_activities += mod_completed

        module_responses.append(
            ModuleProgressResponse(
                moduleId=str(mod.id),
                title=mod.title,
                sequenceOrder=mod.sequence_order,
                totalActivities=mod_total,
                completedActivities=mod_completed,
                pendingActivities=mod_total - mod_completed,
                progressPercentage=mod_pct,
                isCompleted=mod_done,
                completedAt=mod_latest_ts if mod_done else None,
                lessons=lesson_items,
            )
        )

    course_pct = round((completed_activities / total_activities) * 100.0, 1) if total_activities > 0 else 0.0
    all_done = len(modules) > 0 and total_activities > 0 and completed_activities == total_activities

    if enrolment and enrolment.status == "active" and all_done:
        enrolment.status = "completed"
        enrolment.completed_at = utc_now()
        user_obj = db.get(User, user_id)
        if user_obj:
            log_lms_audit(
                db,
                actor=user_obj,
                action="COURSE_COMPLETED",
                entity_type="course_enrolment",
                entity_id=enrolment.id,
                details=f"Completed course '{course.title}' ({completed_activities}/{total_activities} activities).",
                ip_address=None,
            )
        if commit:
            db.commit()
            db.refresh(enrolment)

    is_course_completed = bool(enrolment and enrolment.status == "completed")
    return LearnerCourseProgressResponse(
        courseId=str(course.id),
        courseTitle=course.title,
        enrolmentStatus=enrolment.status if enrolment else "none",
        enrolledAt=enrolment.enrolled_at if enrolment else None,
        totalActivities=total_activities,
        completedActivities=completed_activities,
        pendingActivities=max(0, total_activities - completed_activities),
        progressPercentage=100.0 if is_course_completed else course_pct,
        isCompleted=is_course_completed,
        completedAt=enrolment.completed_at if is_course_completed and enrolment else None,
        modules=module_responses,
    )


def get_learner_course_progress(
    db: Session, *, course_id: uuid.UUID, current_user: User
) -> LearnerCourseProgressResponse:
    _get_published_eligible_course(db, course_id=course_id, current_user=current_user)
    enrol = (
        db.query(CourseEnrolment)
        .filter(
            CourseEnrolment.course_id == course_id,
            CourseEnrolment.user_id == current_user.id,
            CourseEnrolment.status.in_(("active", "completed")),
        )
        .first()
    )
    if not enrol:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be enrolled in this course to view progress.",
        )
    return evaluate_and_sync_course_progress(db, course_id=course_id, user_id=current_user.id, commit=True)


def complete_text_or_external_lesson(
    db: Session, *, course_id: uuid.UUID, lesson_id: uuid.UUID, current_user: User
) -> LearnerCourseProgressResponse:
    lesson = _get_enrolled_published_lesson(
        db, course_id=course_id, lesson_id=lesson_id, current_user=current_user
    )
    if lesson.lesson_type not in ("text", "external_resource"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Video and document lessons must be completed through their playback or reading/assessment workflows.",
        )
    c_hash = _lesson_content_hash(lesson)
    existing = (
        db.query(LessonActivityCompletion)
        .filter(
            LessonActivityCompletion.user_id == current_user.id,
            LessonActivityCompletion.lesson_id == lesson.id,
            LessonActivityCompletion.content_hash == c_hash,
        )
        .first()
    )
    if not existing:
        db.add(
            LessonActivityCompletion(
                user_id=current_user.id,
                course_id=course_id,
                lesson_id=lesson.id,
                lesson_type=lesson.lesson_type,
                content_hash=c_hash,
                completed_at=utc_now(),
            )
        )
        db.flush()

    progress_res = evaluate_and_sync_course_progress(
        db, course_id=course_id, user_id=current_user.id, commit=False
    )
    db.commit()
    return progress_res


def get_admin_course_analytics(
    db: Session, *, course_id: uuid.UUID
) -> AdminCourseAnalyticsResponse:
    course = (
        db.query(Course)
        .filter(Course.id == course_id, Course.deleted_at.is_(None))
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    enrolments = (
        db.query(CourseEnrolment, User)
        .join(User, CourseEnrolment.user_id == User.id)
        .filter(CourseEnrolment.course_id == course.id)
        .order_by(CourseEnrolment.enrolled_at.desc())
        .all()
    )

    total_enrolments = len(enrolments)
    active_count = sum(1 for e, _ in enrolments if e.status == "active")
    completed_count = sum(1 for e, _ in enrolments if e.status == "completed")
    cancelled_count = sum(1 for e, _ in enrolments if e.status == "cancelled")
    suspended_count = sum(1 for e, _ in enrolments if e.status == "suspended")

    elapsed_list = [
        max(0.0, (_as_utc(e.completed_at) - _as_utc(e.enrolled_at)).total_seconds())
        for e, _ in enrolments
        if e.status == "completed" and e.completed_at is not None
    ]
    avg_completion_seconds = (
        int(round(sum(elapsed_list) / len(elapsed_list))) if elapsed_list else None
    )

    eligible_base = active_count + completed_count
    completion_rate = (
        round((completed_count / eligible_base) * 100.0, 1) if eligible_base > 0 else 0.0
    )

    vid_seconds = sum(
        float(v[0] or 0.0)
        for v in db.query(VideoPlaybackProgress.accumulated_watched_seconds)
        .filter(VideoPlaybackProgress.course_id == course.id)
        .all()
    )
    doc_orig_seconds = sum(
        int(d[0] or 0)
        for d in db.query(DocumentReadingProgress.accumulated_active_seconds)
        .filter(DocumentReadingProgress.course_id == course.id)
        .all()
    )
    doc_reread_seconds = sum(
        int(r[0] or 0)
        for r in db.query(DocumentRereadingCycle.accumulated_active_seconds)
        .filter(DocumentRereadingCycle.course_id == course.id)
        .all()
    )

    learner_summaries: list[AdminLearnerCourseProgressSummary] = []
    pct_values: list[float] = []
    for e, u in enrolments:
        if e.status not in ("active", "completed"):
            continue
        prog = evaluate_and_sync_course_progress(
            db, course_id=course.id, user_id=u.id, commit=False
        )
        pct_values.append(prog.progressPercentage)
        outstanding = [
            f"{m.title}: {l.title}"
            for m in prog.modules
            for l in m.lessons
            if not l.isCompleted
        ]
        learner_summaries.append(
            AdminLearnerCourseProgressSummary(
                userId=str(u.id),
                fullName=u.full_name,
                email=u.email,
                role=u.role,
                enrolmentStatus=e.status,
                enrolledAt=e.enrolled_at,
                completedAt=e.completed_at,
                progressPercentage=prog.progressPercentage,
                completedActivities=prog.completedActivities,
                totalActivities=prog.totalActivities,
                outstandingActivities=outstanding,
                modules=prog.modules,
            )
        )

    avg_progress = round(sum(pct_values) / len(pct_values), 1) if pct_values else 0.0
    return AdminCourseAnalyticsResponse(
        courseId=str(course.id),
        courseTitle=course.title,
        totalEnrolments=total_enrolments,
        activeLearners=active_count,
        completedLearners=completed_count,
        cancelledEnrolments=cancelled_count,
        suspendedEnrolments=suspended_count,
        overallCompletionRatePercentage=completion_rate,
        averageProgressPercentage=avg_progress,
        averageCompletionSeconds=avg_completion_seconds,
        totalVideoWatchedSeconds=int(round(vid_seconds)),
        totalDocActiveReadingSeconds=doc_orig_seconds + doc_reread_seconds,
        learners=learner_summaries,
    )
