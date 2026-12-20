from __future__ import annotations

from typing import Optional
import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.security import utc_now
from app.models.academic import LearningMaterial
from app.models.course import Course, CourseLesson, CourseModule
from app.models.document_assessment import (
    DocumentAssessmentAttempt,
    DocumentAssessmentQuestion,
    DocumentKnowledgeAssessment,
    DocumentRereadingCycle,
)
from app.models.progress import (
    DocumentLessonCompletion,
    DocumentReadingProgress,
    DocumentReadingSession,
)
from app.models.user import User
from app.schemas.document_assessment import (
    AdminAssessmentQuestionResponse,
    AdminAttemptAnswerReview,
    AdminDocumentAssessmentAttemptResponse,
    AdminDocumentAssessmentOverviewResponse,
    AdminDocumentAssessmentResponse,
    AdminDocumentAssessmentUpsertRequest,
    AdminDocumentCompletionAuditItem,
    AdminLearnerDocumentHistoryResponse,
    AdminLearnerHistoryTimelineItem,
    AdminRereadingCycleAuditResponse,
    AdminRereadingSessionAuditItem,
    AssessmentOptionSchema,
    LearnerAssessmentQuestionResponse,
    LearnerAttemptQuestionFeedback,
    LearnerDocumentAssessmentAttemptResponse,
    LearnerDocumentAssessmentResponse,
    LearnerDocumentAssessmentSubmitRequest,
    RereadingCycleSummaryResponse,
)
from app.services.academic_service import log_lms_audit
from app.services.course_service import (
    _get_enrolled_published_lesson,
    resolve_effective_doc_reading_seconds,
    resolve_material_total_pages,
)

REQUIRED_QUESTION_COUNT = 3
PASSING_CORRECT_COUNT = 2


def _get_lesson_material_context(
    db: Session, *, material_id: uuid.UUID
) -> tuple[LearningMaterial, CourseLesson, CourseModule]:
    row = (
        db.query(LearningMaterial, CourseLesson, CourseModule)
        .join(CourseLesson, LearningMaterial.lesson_id == CourseLesson.id)
        .join(CourseModule, CourseLesson.module_id == CourseModule.id)
        .filter(
            LearningMaterial.id == material_id,
            LearningMaterial.lesson_id.is_not(None),
            LearningMaterial.subject_id.is_(None),
            LearningMaterial.deleted_at.is_(None),
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson document material not found.")
    return row


def _to_admin_assessment_response(
    assessment: DocumentKnowledgeAssessment,
) -> AdminDocumentAssessmentResponse:
    return AdminDocumentAssessmentResponse(
        id=str(assessment.id),
        courseId=str(assessment.course_id),
        lessonId=str(assessment.lesson_id),
        materialId=str(assessment.material_id),
        contentVersion=assessment.content_version,
        title=assessment.title,
        description=assessment.description,
        isPublished=assessment.is_published,
        reviewPositionPolicy=assessment.review_position_policy,  # type: ignore[arg-type]
        questions=[
            AdminAssessmentQuestionResponse(
                id=str(q.id),
                questionText=q.question_text,
                options=[AssessmentOptionSchema(id=o["id"], text=o["text"]) for o in (q.options or [])],
                correctOptionId=q.correct_option_id,
                explanation=q.explanation,
                displayOrder=q.display_order,
            )
            for q in sorted(assessment.questions, key=lambda x: x.display_order)
        ],
        createdAt=assessment.created_at,
        updatedAt=assessment.updated_at,
    )


def admin_get_document_assessment_overview(
    db: Session, *, material_id: uuid.UUID
) -> AdminDocumentAssessmentOverviewResponse:
    mat, _, _ = _get_lesson_material_context(db, material_id=material_id)
    current_version = mat.content_version or 1
    rows = (
        db.query(DocumentKnowledgeAssessment)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(DocumentKnowledgeAssessment.material_id == mat.id)
        .order_by(DocumentKnowledgeAssessment.content_version.desc())
        .all()
    )
    current = next((r for r in rows if r.content_version == current_version), None)
    historical = [r for r in rows if r.content_version != current_version]
    return AdminDocumentAssessmentOverviewResponse(
        materialId=str(mat.id),
        currentContentVersion=current_version,
        currentAssessment=_to_admin_assessment_response(current) if current else None,
        historicalAssessments=[_to_admin_assessment_response(r) for r in historical],
    )


def admin_upsert_document_assessment(
    db: Session,
    *,
    material_id: uuid.UUID,
    payload: AdminDocumentAssessmentUpsertRequest,
    actor: User,
    ip_address: Optional[str],
) -> AdminDocumentAssessmentResponse:
    mat, lesson, mod = _get_lesson_material_context(db, material_id=material_id)
    if mat.material_type != "document":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Knowledge assessments can only be configured for document materials.",
        )

    current_version = mat.content_version or 1
    assessment = (
        db.query(DocumentKnowledgeAssessment)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(
            DocumentKnowledgeAssessment.material_id == mat.id,
            DocumentKnowledgeAssessment.content_version == current_version,
        )
        .first()
    )
    if not assessment:
        assessment = DocumentKnowledgeAssessment(
            course_id=mod.course_id,
            lesson_id=lesson.id,
            material_id=mat.id,
            content_version=current_version,
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            is_published=bool(payload.publish),
            review_position_policy=payload.reviewPositionPolicy,
            created_by_id=actor.id,
        )
        db.add(assessment)
        db.flush()
    else:
        assessment.title = payload.title.strip()
        assessment.description = payload.description.strip() if payload.description else None
        assessment.review_position_policy = payload.reviewPositionPolicy
        if payload.publish:
            assessment.is_published = True

    # Replace questions cleanly while preserving IDs if provided and belonging to this assessment
    existing_by_id = {str(q.id): q for q in assessment.questions}
    keep_ids: set[uuid.UUID] = set()
    for q_in in sorted(payload.questions, key=lambda x: x.displayOrder):
        opts_json = [{"id": o.id.strip(), "text": o.text.strip()} for o in q_in.options]
        if q_in.id and q_in.id in existing_by_id:
            q_obj = existing_by_id[q_in.id]
            q_obj.question_text = q_in.questionText.strip()
            q_obj.options = opts_json
            q_obj.correct_option_id = q_in.correctOptionId.strip()
            q_obj.explanation = q_in.explanation.strip() if q_in.explanation else None
            q_obj.display_order = q_in.displayOrder
            keep_ids.add(q_obj.id)
        else:
            q_obj = DocumentAssessmentQuestion(
                assessment_id=assessment.id,
                question_text=q_in.questionText.strip(),
                options=opts_json,
                correct_option_id=q_in.correctOptionId.strip(),
                explanation=q_in.explanation.strip() if q_in.explanation else None,
                display_order=q_in.displayOrder,
            )
            db.add(q_obj)
            db.flush()
            keep_ids.add(q_obj.id)

    for q_old in list(assessment.questions):
        if q_old.id not in keep_ids:
            db.delete(q_old)

    log_lms_audit(
        db,
        actor=actor,
        action="DOC_ASSESSMENT_SAVED",
        entity_type="document_knowledge_assessment",
        entity_id=assessment.id,
        details=f"Saved 3-question assessment for '{mat.title}' (v{current_version}, published={assessment.is_published}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(assessment)
    assessment = (
        db.query(DocumentKnowledgeAssessment)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(DocumentKnowledgeAssessment.id == assessment.id)
        .one()
    )
    return _to_admin_assessment_response(assessment)


def _validate_assessment_ready_to_publish(assessment: DocumentKnowledgeAssessment) -> None:
    if len(assessment.questions) != REQUIRED_QUESTION_COUNT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assessment must have exactly 3 questions before publishing.",
        )
    for q in assessment.questions:
        opts = q.options or []
        opt_ids = [o.get("id") for o in opts if isinstance(o, dict)]
        if len(opts) < 3 or q.correct_option_id not in opt_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Every question must have at least 3 options and a valid correctOptionId.",
            )


def admin_set_document_assessment_published(
    db: Session,
    *,
    material_id: uuid.UUID,
    publish: bool,
    actor: User,
    ip_address: Optional[str],
) -> AdminDocumentAssessmentResponse:
    mat, _, _ = _get_lesson_material_context(db, material_id=material_id)
    current_version = mat.content_version or 1
    assessment = (
        db.query(DocumentKnowledgeAssessment)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(
            DocumentKnowledgeAssessment.material_id == mat.id,
            DocumentKnowledgeAssessment.content_version == current_version,
        )
        .first()
    )
    if not assessment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No assessment found for document version v{current_version}.",
        )
    if publish:
        _validate_assessment_ready_to_publish(assessment)
    assessment.is_published = publish
    log_lms_audit(
        db,
        actor=actor,
        action="DOC_ASSESSMENT_PUBLISHED" if publish else "DOC_ASSESSMENT_UNPUBLISHED",
        entity_type="document_knowledge_assessment",
        entity_id=assessment.id,
        details=f"{'Published' if publish else 'Unpublished'} assessment '{assessment.title}' (v{current_version}).",
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(assessment)
    return _to_admin_assessment_response(assessment)


def admin_list_document_assessment_attempts(
    db: Session, *, material_id: uuid.UUID
) -> list[AdminDocumentAssessmentAttemptResponse]:
    mat, _, _ = _get_lesson_material_context(db, material_id=material_id)
    rows = (
        db.query(DocumentAssessmentAttempt, DocumentKnowledgeAssessment, User)
        .join(
            DocumentKnowledgeAssessment,
            DocumentAssessmentAttempt.assessment_id == DocumentKnowledgeAssessment.id,
        )
        .join(User, DocumentAssessmentAttempt.user_id == User.id)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(DocumentAssessmentAttempt.material_id == mat.id)
        .order_by(DocumentAssessmentAttempt.submitted_at.desc())
        .all()
    )
    results: list[AdminDocumentAssessmentAttemptResponse] = []
    cycle_ids = {att.unlocked_by_cycle_id for att, _, _ in rows if att.unlocked_by_cycle_id}
    cycle_num_map: dict[uuid.UUID, int] = {}
    if cycle_ids:
        for cid, cnum in (
            db.query(DocumentRereadingCycle.id, DocumentRereadingCycle.cycle_number)
            .filter(DocumentRereadingCycle.id.in_(cycle_ids))
            .all()
        ):
            cycle_num_map[cid] = cnum

    for att, assessment, learner in rows:
        q_map = {str(q.id): q for q in assessment.questions}
        ans_reviews: list[AdminAttemptAnswerReview] = []
        for item in att.selected_answers or []:
            qid = str(item.get("questionId", ""))
            sel_id = str(item.get("selectedOptionId", ""))
            q_obj = q_map.get(qid)
            opt_lookup = {o["id"]: o["text"] for o in (q_obj.options or [])} if q_obj else {}
            corr_id = q_obj.correct_option_id if q_obj else str(item.get("correctOptionId", ""))
            ans_reviews.append(
                AdminAttemptAnswerReview(
                    questionId=qid,
                    questionText=q_obj.question_text if q_obj else "Question",
                    selectedOptionId=sel_id,
                    selectedOptionText=opt_lookup.get(sel_id),
                    correctOptionId=corr_id,
                    correctOptionText=opt_lookup.get(corr_id),
                    isCorrect=bool(item.get("isCorrect", sel_id == corr_id)),
                )
            )
        results.append(
            AdminDocumentAssessmentAttemptResponse(
                id=str(att.id),
                assessmentId=str(att.assessment_id),
                assessmentTitle=assessment.title,
                materialId=str(att.material_id),
                contentVersion=att.content_version,
                userId=str(learner.id),
                learnerName=learner.full_name,
                learnerEmail=learner.email,
                learnerRole=learner.role,
                attemptNumber=att.attempt_number,
                unlockedByCycleId=str(att.unlocked_by_cycle_id) if att.unlocked_by_cycle_id else None,
                unlockedByCycleNumber=cycle_num_map.get(att.unlocked_by_cycle_id) if att.unlocked_by_cycle_id else None,
                correctCount=att.correct_count,
                totalQuestions=att.total_questions,
                scorePercentage=round(att.score_percentage, 2),
                passed=att.passed,
                submittedAt=att.submitted_at,
                answers=ans_reviews,
            )
        )
    return results


def _to_rereading_cycle_summary(cycle: DocumentRereadingCycle) -> RereadingCycleSummaryResponse:
    return RereadingCycleSummaryResponse(
        id=str(cycle.id),
        cycleNumber=cycle.cycle_number,
        failedAttemptId=str(cycle.failed_attempt_id),
        failedAttemptNumber=cycle.failed_attempt_number,
        contentVersion=cycle.content_version,
        reviewPositionPolicy=cycle.review_position_policy,  # type: ignore[arg-type]
        startingPage=cycle.starting_page,
        currentPage=cycle.current_page,
        totalPages=cycle.total_pages,
        maxPageVisited=cycle.max_page_visited,
        reachedEnd=cycle.reached_end,
        endConfirmedAt=cycle.end_confirmed_at,
        requiredReadingSeconds=cycle.required_reading_seconds,
        accumulatedActiveSeconds=cycle.accumulated_active_seconds,
        status=cycle.status,
        startedAt=cycle.started_at,
        completedAt=cycle.completed_at,
        lastActiveAt=cycle.last_active_at,
    )


def admin_get_learner_document_history(
    db: Session, *, material_id: uuid.UUID, user_id: uuid.UUID
) -> AdminLearnerDocumentHistoryResponse:
    mat, _, _ = _get_lesson_material_context(db, material_id=material_id)
    learner = db.get(User, user_id)
    if not learner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learner not found.")

    current_version = mat.content_version or 1
    completions = (
        db.query(DocumentLessonCompletion)
        .filter(
            DocumentLessonCompletion.material_id == mat.id,
            DocumentLessonCompletion.user_id == learner.id,
        )
        .order_by(DocumentLessonCompletion.completed_at.asc())
        .all()
    )
    completion_items = [
        AdminDocumentCompletionAuditItem(
            id=str(c.id),
            contentVersion=c.content_version,
            requiredReadingSeconds=c.required_reading_seconds,
            accumulatedActiveSeconds=c.accumulated_active_seconds,
            completedAt=c.completed_at,
        )
        for c in completions
    ]

    all_attempts = [
        a for a in admin_list_document_assessment_attempts(db, material_id=mat.id)
        if a.userId == str(learner.id)
    ]
    all_attempts.sort(key=lambda x: (x.contentVersion, x.attemptNumber, x.submittedAt))

    cycles = (
        db.query(DocumentRereadingCycle)
        .filter(
            DocumentRereadingCycle.material_id == mat.id,
            DocumentRereadingCycle.user_id == learner.id,
        )
        .order_by(DocumentRereadingCycle.created_at.asc(), DocumentRereadingCycle.cycle_number.asc())
        .all()
    )
    cycle_ids = [c.id for c in cycles]
    sessions_by_cycle: dict[uuid.UUID, list[DocumentReadingSession]] = {}
    if cycle_ids:
        sess_rows = (
            db.query(DocumentReadingSession)
            .filter(DocumentReadingSession.rereading_cycle_id.in_(cycle_ids))
            .order_by(DocumentReadingSession.started_at.asc())
            .all()
        )
        for sr in sess_rows:
            if sr.rereading_cycle_id:
                sessions_by_cycle.setdefault(sr.rereading_cycle_id, []).append(sr)

    cycle_items: list[AdminRereadingCycleAuditResponse] = []
    for c in cycles:
        c_sessions = sessions_by_cycle.get(c.id, [])
        sess_items: list[AdminRereadingSessionAuditItem] = []
        for sr in c_sessions:
            end_ref = sr.ended_at or sr.last_heartbeat_at
            wall = int(max(0.0, (end_ref - sr.started_at).total_seconds())) if end_ref and sr.started_at else 0
            sess_items.append(
                AdminRereadingSessionAuditItem(
                    id=str(sr.id),
                    startedAt=sr.started_at,
                    endedAt=sr.ended_at,
                    eligibleSeconds=sr.eligible_seconds,
                    elapsedWallSeconds=wall,
                    status=sr.status,
                )
            )
        if c.started_at and (c.completed_at or c.last_active_at):
            end_t = c.completed_at or c.last_active_at
            cycle_wall = int(max(0.0, (end_t - c.started_at).total_seconds())) if end_t else 0
        else:
            cycle_wall = 0
        effective_status = (
            "invalidated"
            if (c.content_version != current_version and c.status not in ("consumed", "invalidated"))
            else c.status
        )
        cycle_items.append(
            AdminRereadingCycleAuditResponse(
                id=str(c.id),
                cycleNumber=c.cycle_number,
                failedAttemptId=str(c.failed_attempt_id),
                failedAttemptNumber=c.failed_attempt_number,
                contentVersion=c.content_version,
                reviewPositionPolicy=c.review_position_policy,  # type: ignore[arg-type]
                startingPage=c.starting_page,
                currentPage=c.current_page,
                totalPages=c.total_pages,
                maxPageVisited=c.max_page_visited,
                reachedEnd=c.reached_end,
                endConfirmedAt=c.end_confirmed_at,
                requiredReadingSeconds=c.required_reading_seconds,
                accumulatedActiveSeconds=c.accumulated_active_seconds,
                status=effective_status,
                startedAt=c.started_at,
                completedAt=c.completed_at,
                lastActiveAt=c.last_active_at,
                elapsedWallSeconds=cycle_wall,
                sessionsCount=len(sess_items),
                sessions=sess_items,
            )
        )

    timeline: list[AdminLearnerHistoryTimelineItem] = []
    for comp in completion_items:
        timeline.append(
            AdminLearnerHistoryTimelineItem(
                itemType="document_completion",
                timestamp=comp.completedAt,
                contentVersion=comp.contentVersion,
                completion=comp,
            )
        )
    for att in all_attempts:
        timeline.append(
            AdminLearnerHistoryTimelineItem(
                itemType="assessment_attempt",
                timestamp=att.submittedAt,
                contentVersion=att.contentVersion,
                attempt=att,
            )
        )
    for cyc in cycle_items:
        timeline.append(
            AdminLearnerHistoryTimelineItem(
                itemType="rereading_cycle",
                timestamp=cyc.startedAt or cyc.completedAt or (cyc.sessions[0].startedAt if cyc.sessions else completions[0].completed_at if completions else utc_now()),
                contentVersion=cyc.contentVersion,
                cycle=cyc,
            )
        )
    timeline.sort(key=lambda item: item.timestamp)

    cur_attempts = [a for a in all_attempts if a.contentVersion == current_version]
    cur_cycles = [c for c in cycle_items if c.contentVersion == current_version]
    old_unconsumed_cycles = [c for c in cycle_items if c.contentVersion != current_version and c.status == "invalidated"]
    if any(a.passed for a in cur_attempts):
        current_status = "passed"
    elif cur_cycles:
        latest_c = cur_cycles[-1]
        if latest_c.status == "completed":
            current_status = "retake_available"
        elif latest_c.status == "in_progress":
            current_status = "in_progress"
        elif latest_c.status == "awaiting_rereading":
            current_status = "awaiting_rereading"
        else:
            current_status = latest_c.status
    elif old_unconsumed_cycles and not any(c.contentVersion == current_version for c in completion_items):
        current_status = "invalidated"
    elif any(c.contentVersion == current_version for c in completion_items):
        current_status = "completed_no_attempt"
    else:
        current_status = "not_started"

    return AdminLearnerDocumentHistoryResponse(
        userId=str(learner.id),
        learnerName=learner.full_name,
        learnerEmail=learner.email,
        learnerRole=learner.role,
        materialId=str(mat.id),
        materialTitle=mat.title,
        currentContentVersion=current_version,
        currentStatus=current_status,
        completions=completion_items,
        attempts=all_attempts,
        rereadingCycles=cycle_items,
        timeline=timeline,
    )


def _get_learner_eligible_assessment(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> tuple[LearningMaterial, DocumentKnowledgeAssessment]:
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

    current_version = mat.content_version or 1
    completion = (
        db.query(DocumentLessonCompletion)
        .filter(
            DocumentLessonCompletion.user_id == current_user.id,
            DocumentLessonCompletion.material_id == mat.id,
            DocumentLessonCompletion.content_version == current_version,
        )
        .first()
    )
    if not completion:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must complete the document reading requirements before accessing the knowledge assessment.",
        )

    assessment = (
        db.query(DocumentKnowledgeAssessment)
        .options(selectinload(DocumentKnowledgeAssessment.questions))
        .filter(
            DocumentKnowledgeAssessment.material_id == mat.id,
            DocumentKnowledgeAssessment.content_version == current_version,
            DocumentKnowledgeAssessment.is_published.is_(True),
        )
        .first()
    )
    if not assessment or len(assessment.questions) != REQUIRED_QUESTION_COUNT:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No published knowledge assessment is available for this document version.",
        )
    return mat, assessment


def _to_learner_attempt_response(
    att: DocumentAssessmentAttempt,
    *,
    questions_by_id: dict[str, DocumentAssessmentQuestion],
    duplicate_ignored: bool = False,
    triggered_cycle: Optional[DocumentRereadingCycle] = None,
) -> LearnerDocumentAssessmentAttemptResponse:
    feedback: list[LearnerAttemptQuestionFeedback] = []
    for item in att.selected_answers or []:
        qid = str(item.get("questionId", ""))
        q_obj = questions_by_id.get(qid)
        corr_id = q_obj.correct_option_id if q_obj else str(item.get("correctOptionId", ""))
        sel_id = str(item.get("selectedOptionId", ""))
        feedback.append(
            LearnerAttemptQuestionFeedback(
                questionId=qid,
                selectedOptionId=sel_id,
                correctOptionId=corr_id,
                isCorrect=bool(item.get("isCorrect", sel_id == corr_id)),
                explanation=q_obj.explanation if q_obj else None,
            )
        )
    return LearnerDocumentAssessmentAttemptResponse(
        id=str(att.id),
        assessmentId=str(att.assessment_id),
        materialId=str(att.material_id),
        contentVersion=att.content_version,
        attemptNumber=att.attempt_number,
        unlockedByCycleId=str(att.unlocked_by_cycle_id) if att.unlocked_by_cycle_id else None,
        correctCount=att.correct_count,
        totalQuestions=att.total_questions,
        scorePercentage=round(att.score_percentage, 2),
        passed=att.passed,
        submittedAt=att.submitted_at,
        duplicateIgnored=duplicate_ignored,
        triggeredRereadingCycle=_to_rereading_cycle_summary(triggered_cycle) if triggered_cycle else None,
        feedback=feedback,
    )


def _get_latest_rereading_cycle(
    db: Session, *, user_id: uuid.UUID, assessment_id: uuid.UUID
) -> Optional[DocumentRereadingCycle]:
    return (
        db.query(DocumentRereadingCycle)
        .filter(
            DocumentRereadingCycle.user_id == user_id,
            DocumentRereadingCycle.assessment_id == assessment_id,
        )
        .order_by(DocumentRereadingCycle.cycle_number.desc())
        .first()
    )


def get_learner_document_assessment(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    current_user: User,
) -> LearnerDocumentAssessmentResponse:
    mat, assessment = _get_learner_eligible_assessment(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )
    q_map = {str(q.id): q for q in assessment.questions}
    latest = (
        db.query(DocumentAssessmentAttempt)
        .filter(
            DocumentAssessmentAttempt.assessment_id == assessment.id,
            DocumentAssessmentAttempt.user_id == current_user.id,
        )
        .order_by(DocumentAssessmentAttempt.attempt_number.desc(), DocumentAssessmentAttempt.submitted_at.desc())
        .first()
    )
    latest_cycle = _get_latest_rereading_cycle(
        db, user_id=current_user.id, assessment_id=assessment.id
    )
    retake_locked = False
    retake_unlocked = False
    active_cycle_summary: Optional[RereadingCycleSummaryResponse] = None
    if latest and not latest.passed:
        if latest_cycle and latest_cycle.status == "completed" and latest_cycle.content_version == (mat.content_version or 1):
            retake_unlocked = True
            active_cycle_summary = _to_rereading_cycle_summary(latest_cycle)
        else:
            retake_locked = True
            if latest_cycle:
                active_cycle_summary = _to_rereading_cycle_summary(latest_cycle)

    return LearnerDocumentAssessmentResponse(
        id=str(assessment.id),
        courseId=str(course_id),
        lessonId=str(lesson_id),
        materialId=str(mat.id),
        contentVersion=assessment.content_version,
        title=assessment.title,
        description=assessment.description,
        totalQuestions=REQUIRED_QUESTION_COUNT,
        passingCorrectCount=PASSING_CORRECT_COUNT,
        reviewPositionPolicy=assessment.review_position_policy,  # type: ignore[arg-type]
        retakeLocked=retake_locked,
        retakeUnlocked=retake_unlocked,
        activeRereadingCycle=active_cycle_summary,
        questions=[
            LearnerAssessmentQuestionResponse(
                id=str(q.id),
                questionText=q.question_text,
                options=[AssessmentOptionSchema(id=o["id"], text=o["text"]) for o in (q.options or [])],
                displayOrder=q.display_order,
            )
            for q in sorted(assessment.questions, key=lambda x: x.display_order)
        ],
        latestAttempt=_to_learner_attempt_response(
            latest,
            questions_by_id=q_map,
            triggered_cycle=latest_cycle if (latest and not latest.passed and latest_cycle and latest_cycle.failed_attempt_id == latest.id) else None,
        )
        if latest
        else None,
    )


def submit_learner_document_assessment(
    db: Session,
    *,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    material_id: uuid.UUID,
    payload: LearnerDocumentAssessmentSubmitRequest,
    current_user: User,
) -> LearnerDocumentAssessmentAttemptResponse:
    mat, assessment = _get_learner_eligible_assessment(
        db,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=material_id,
        current_user=current_user,
    )
    q_map = {str(q.id): q for q in assessment.questions}

    # Validate submitted answers match all 3 questions of THIS assessment and valid option IDs
    submitted_qids = [a.questionId for a in payload.answers]
    if len(set(submitted_qids)) != REQUIRED_QUESTION_COUNT or set(submitted_qids) != set(q_map.keys()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Answers must cover all 3 questions belonging to this assessment.",
        )
    for ans in payload.answers:
        q_obj = q_map[ans.questionId]
        valid_opt_ids = {o["id"] for o in (q_obj.options or []) if isinstance(o, dict)}
        if ans.selectedOptionId not in valid_opt_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid option '{ans.selectedOptionId}' for question '{ans.questionId}'.",
            )

    # Duplicate submission / already-passed guard
    if payload.clientSubmissionId:
        dup_client = (
            db.query(DocumentAssessmentAttempt)
            .filter(
                DocumentAssessmentAttempt.assessment_id == assessment.id,
                DocumentAssessmentAttempt.user_id == current_user.id,
                DocumentAssessmentAttempt.client_submission_id == payload.clientSubmissionId,
            )
            .first()
        )
        if dup_client:
            return _to_learner_attempt_response(dup_client, questions_by_id=q_map, duplicate_ignored=True)

    already_passed = (
        db.query(DocumentAssessmentAttempt)
        .filter(
            DocumentAssessmentAttempt.assessment_id == assessment.id,
            DocumentAssessmentAttempt.user_id == current_user.id,
            DocumentAssessmentAttempt.passed.is_(True),
        )
        .order_by(DocumentAssessmentAttempt.submitted_at.desc())
        .first()
    )
    if already_passed:
        return _to_learner_attempt_response(already_passed, questions_by_id=q_map, duplicate_ignored=True)

    # Check whether a previous failed attempt requires a completed rereading cycle before retake
    latest_attempt = (
        db.query(DocumentAssessmentAttempt)
        .filter(
            DocumentAssessmentAttempt.assessment_id == assessment.id,
            DocumentAssessmentAttempt.user_id == current_user.id,
        )
        .order_by(DocumentAssessmentAttempt.attempt_number.desc(), DocumentAssessmentAttempt.submitted_at.desc())
        .first()
    )
    unlocked_cycle: Optional[DocumentRereadingCycle] = None
    if latest_attempt and not latest_attempt.passed:
        latest_cycle = _get_latest_rereading_cycle(
            db, user_id=current_user.id, assessment_id=assessment.id
        )
        if (
            not latest_cycle
            or latest_cycle.content_version != (mat.content_version or 1)
            or latest_cycle.status != "completed"
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Mandatory rereading must be completed before retaking this assessment.",
            )
        unlocked_cycle = latest_cycle

    # Backend-authoritative grading
    correct_count = 0
    graded_answers: list[dict] = []
    for ans in payload.answers:
        q_obj = q_map[ans.questionId]
        is_correct = ans.selectedOptionId == q_obj.correct_option_id
        if is_correct:
            correct_count += 1
        graded_answers.append(
            {
                "questionId": ans.questionId,
                "selectedOptionId": ans.selectedOptionId,
                "correctOptionId": q_obj.correct_option_id,
                "isCorrect": is_correct,
            }
        )

    now = utc_now()
    score_pct = round((correct_count / REQUIRED_QUESTION_COUNT) * 100.0, 2)
    passed = correct_count >= PASSING_CORRECT_COUNT
    prev_attempts = (
        db.query(DocumentAssessmentAttempt)
        .filter(
            DocumentAssessmentAttempt.assessment_id == assessment.id,
            DocumentAssessmentAttempt.user_id == current_user.id,
        )
        .count()
    )

    attempt = DocumentAssessmentAttempt(
        assessment_id=assessment.id,
        user_id=current_user.id,
        course_id=course_id,
        lesson_id=lesson_id,
        material_id=mat.id,
        content_version=assessment.content_version,
        attempt_number=prev_attempts + 1,
        unlocked_by_cycle_id=unlocked_cycle.id if unlocked_cycle else None,
        client_submission_id=payload.clientSubmissionId,
        selected_answers=graded_answers,
        correct_count=correct_count,
        total_questions=REQUIRED_QUESTION_COUNT,
        score_percentage=score_pct,
        passed=passed,
        submitted_at=now,
    )
    db.add(attempt)
    db.flush()

    if unlocked_cycle is not None:
        unlocked_cycle.status = "consumed"

    if passed:
        from app.services.progress_service import evaluate_and_sync_course_progress

        evaluate_and_sync_course_progress(
            db, course_id=course_id, user_id=current_user.id, commit=False
        )

    triggered_cycle: Optional[DocumentRereadingCycle] = None
    if not passed:
        course = db.get(Course, course_id)
        eff_seconds, _ = resolve_effective_doc_reading_seconds(course, mat)
        server_pages, _ = resolve_material_total_pages(mat)
        prev_cycles_count = (
            db.query(DocumentRereadingCycle)
            .filter(
                DocumentRereadingCycle.user_id == current_user.id,
                DocumentRereadingCycle.assessment_id == assessment.id,
            )
            .count()
        )
        if assessment.review_position_policy == "previous_position":
            if unlocked_cycle is not None:
                raw_start = unlocked_cycle.current_page
            else:
                orig_prog = (
                    db.query(DocumentReadingProgress)
                    .filter(
                        DocumentReadingProgress.user_id == current_user.id,
                        DocumentReadingProgress.material_id == mat.id,
                        DocumentReadingProgress.content_version == (mat.content_version or 1),
                    )
                    .first()
                )
                raw_start = orig_prog.current_page if orig_prog else 1
            starting_page = max(1, min(int(raw_start), max(1, server_pages)))
        else:
            starting_page = 1

        triggered_cycle = DocumentRereadingCycle(
            user_id=current_user.id,
            course_id=course_id,
            lesson_id=lesson_id,
            material_id=mat.id,
            assessment_id=assessment.id,
            content_version=assessment.content_version,
            cycle_number=prev_cycles_count + 1,
            failed_attempt_id=attempt.id,
            failed_attempt_number=attempt.attempt_number,
            review_position_policy=assessment.review_position_policy,
            starting_page=starting_page,
            current_page=starting_page,
            total_pages=max(1, server_pages),
            max_page_visited=starting_page,
            visited_pages=[starting_page],
            scroll_percent=0.0,
            reached_end=False,
            end_confirmed_at=None,
            required_reading_seconds=int(eff_seconds or 0),
            accumulated_active_seconds=0,
            status="awaiting_rereading",
            started_at=None,
            completed_at=None,
            last_active_at=None,
        )
        db.add(triggered_cycle)

    db.commit()
    db.refresh(attempt)
    if triggered_cycle is not None:
        db.refresh(triggered_cycle)
    return _to_learner_attempt_response(
        attempt,
        questions_by_id=q_map,
        duplicate_ignored=False,
        triggered_cycle=triggered_cycle,
    )
