from __future__ import annotations

import uuid
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import utc_now
from app.services.academic_service import log_lms_audit
from app.models.course import Course, CourseEnrolment, CourseModule
from app.models.feedback_and_remarks import (
    CourseFeedbackAnswer,
    CourseFeedbackForm,
    CourseFeedbackQuestion,
    CourseFeedbackSubmission,
    ExamResultTeacherRemark,
    FinalExaminationResult,
)
from app.models.user import User
from app.schemas.feedback_and_remarks import (
    DEFAULT_RATING_LABELS,
    AdminFeedbackAnalyticsResponse,
    AdminFeedbackAnswerDetail,
    AdminFeedbackSubmissionDetail,
    FeedbackFormCreate,
    FeedbackFormResponse,
    FeedbackFormUpdate,
    FeedbackQuestionCreate,
    FeedbackQuestionResponse,
    FeedbackSubmissionCreate,
    FinalExamResultCreate,
    FinalExamResultResponse,
    QuestionRatingAverage,
    StudentFeedbackAnswerResponse,
    StudentFeedbackFormResponse,
    StudentFeedbackSubmissionSummary,
    TeacherRemarkResponse,
    TeacherRemarkUpsert,
)


def _parse_uuid(value: Optional[str], label: str) -> Optional[uuid.UUID]:
    if not value:
        return None
    try:
        return uuid.UUID(str(value))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label} ID.",
        ) from exc


def _form_to_response(db: Session, form: CourseFeedbackForm) -> FeedbackFormResponse:
    course = db.get(Course, form.course_id)
    sub_count = (
        db.scalar(
            select(func.count(CourseFeedbackSubmission.id)).where(
                CourseFeedbackSubmission.form_id == form.id
            )
        )
        or 0
    )
    return FeedbackFormResponse(
        id=str(form.id),
        courseId=str(form.course_id),
        courseTitle=course.title if course else "Course",
        moduleId=str(form.module_id) if form.module_id else None,
        title=form.title,
        description=form.description,
        instructions=form.instructions,
        status=form.status,  # type: ignore[arg-type]
        version=form.version,
        allowResubmission=form.allow_resubmission,
        isAnonymous=form.is_anonymous,
        submissionsCount=int(sub_count),
        questions=[
            FeedbackQuestionResponse(
                id=str(q.id),
                sequenceOrder=q.sequence_order,
                questionType=q.question_type,  # type: ignore[arg-type]
                questionText=q.question_text,
                isRequired=q.is_required,
                options=q.options,
                ratingLabels=q.rating_labels,
            )
            for q in sorted(form.questions, key=lambda x: x.sequence_order)
        ],
        publishedAt=form.published_at,
        createdAt=form.created_at,
        updatedAt=form.updated_at,
    )


def list_admin_feedback_forms(db: Session, course_id: Optional[str] = None) -> list[FeedbackFormResponse]:
    stmt = (
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .order_by(CourseFeedbackForm.updated_at.desc())
    )
    if course_id:
        cid = _parse_uuid(course_id, "course")
        stmt = stmt.where(CourseFeedbackForm.course_id == cid)
    rows = db.scalars(stmt).all()
    return [_form_to_response(db, f) for f in rows]


def create_admin_feedback_form(
    db: Session, payload: FeedbackFormCreate, admin_user: User
) -> FeedbackFormResponse:
    cid = _parse_uuid(payload.courseId, "course")
    course = db.get(Course, cid)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    mid = _parse_uuid(payload.moduleId, "module")
    if mid:
        mod = db.get(CourseModule, mid)
        if not mod or mod.course_id != course.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected module does not belong to this course.",
            )
    form = CourseFeedbackForm(
        course_id=course.id,
        module_id=mid,
        title=payload.title.strip(),
        description=payload.description,
        instructions=payload.instructions,
        allow_resubmission=payload.allowResubmission,
        is_anonymous=payload.isAnonymous,
        status="draft",
        created_by=admin_user.id,
    )
    db.add(form)
    db.commit()
    db.refresh(form)
    return _form_to_response(db, form)


def update_admin_feedback_form(
    db: Session, form_id: str, payload: FeedbackFormUpdate
) -> FeedbackFormResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.get(CourseFeedbackForm, fid)
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, attr in (
        ("title", "title"),
        ("description", "description"),
        ("instructions", "instructions"),
        ("allowResubmission", "allow_resubmission"),
        ("isAnonymous", "is_anonymous"),
        ("status", "status"),
    ):
        if k in data:
            setattr(form, attr, data[k])
    if "moduleId" in data:
        form.module_id = _parse_uuid(data["moduleId"], "module")
    db.commit()
    db.refresh(form)
    return _form_to_response(db, form)


def publish_admin_feedback_form(db: Session, form_id: str) -> FeedbackFormResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.scalar(
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .where(CourseFeedbackForm.id == fid)
    )
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    if not form.questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one question before publishing a feedback form.",
        )
    form.status = "published"
    form.published_at = utc_now()
    db.commit()
    db.refresh(form)
    return _form_to_response(db, form)


def close_admin_feedback_form(db: Session, form_id: str) -> FeedbackFormResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.get(CourseFeedbackForm, fid)
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    form.status = "closed"
    db.commit()
    db.refresh(form)
    return _form_to_response(db, form)


def _ensure_no_submissions_for_question_edit(db: Session, form_id: uuid.UUID) -> None:
    count = (
        db.scalar(
            select(func.count(CourseFeedbackSubmission.id)).where(
                CourseFeedbackSubmission.form_id == form_id
            )
        )
        or 0
    )
    if count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Cannot edit or delete existing questions after students have submitted responses. "
                "Close or create a new feedback form version instead."
            ),
        )


def add_feedback_question(
    db: Session, form_id: str, payload: FeedbackQuestionCreate
) -> FeedbackQuestionResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.get(CourseFeedbackForm, fid)
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    next_order = (
        db.scalar(
            select(func.coalesce(func.max(CourseFeedbackQuestion.sequence_order), 0)).where(
                CourseFeedbackQuestion.form_id == form.id
            )
        )
        or 0
    ) + 1
    q = CourseFeedbackQuestion(
        form_id=form.id,
        sequence_order=next_order,
        question_type=payload.questionType,
        question_text=payload.questionText.strip(),
        is_required=payload.isRequired,
        options=payload.options,
        rating_labels=payload.ratingLabels or (dict(DEFAULT_RATING_LABELS) if payload.questionType == "star_rating" else None),
    )
    db.add(q)
    form.updated_at = utc_now()
    db.commit()
    db.refresh(q)
    return FeedbackQuestionResponse(
        id=str(q.id),
        sequenceOrder=q.sequence_order,
        questionType=q.question_type,  # type: ignore[arg-type]
        questionText=q.question_text,
        isRequired=q.is_required,
        options=q.options,
        ratingLabels=q.rating_labels,
    )


def update_feedback_question(
    db: Session, question_id: str, payload: FeedbackQuestionCreate
) -> FeedbackQuestionResponse:
    qid = _parse_uuid(question_id, "feedback question")
    q = db.get(CourseFeedbackQuestion, qid)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback question not found.")
    _ensure_no_submissions_for_question_edit(db, q.form_id)
    q.question_type = payload.questionType
    q.question_text = payload.questionText.strip()
    q.is_required = payload.isRequired
    q.options = payload.options
    q.rating_labels = payload.ratingLabels or (dict(DEFAULT_RATING_LABELS) if payload.questionType == "star_rating" else None)
    db.commit()
    db.refresh(q)
    return FeedbackQuestionResponse(
        id=str(q.id),
        sequenceOrder=q.sequence_order,
        questionType=q.question_type,  # type: ignore[arg-type]
        questionText=q.question_text,
        isRequired=q.is_required,
        options=q.options,
        ratingLabels=q.rating_labels,
    )


def delete_feedback_question(db: Session, question_id: str) -> None:
    qid = _parse_uuid(question_id, "feedback question")
    q = db.get(CourseFeedbackQuestion, qid)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback question not found.")
    _ensure_no_submissions_for_question_edit(db, q.form_id)
    form_id = q.form_id
    db.delete(q)
    db.flush()
    remaining = db.scalars(
        select(CourseFeedbackQuestion)
        .where(CourseFeedbackQuestion.form_id == form_id)
        .order_by(CourseFeedbackQuestion.sequence_order)
    ).all()
    for idx, item in enumerate(remaining, start=1):
        item.sequence_order = idx
    db.commit()


def reorder_feedback_questions(db: Session, form_id: str, question_ids: list[str]) -> FeedbackFormResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.scalar(
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .where(CourseFeedbackForm.id == fid)
    )
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    q_map = {str(q.id): q for q in form.questions}
    for order_idx, qid_str in enumerate(question_ids, start=1):
        if qid_str in q_map:
            q_map[qid_str].sequence_order = order_idx
    db.commit()
    db.refresh(form)
    return _form_to_response(db, form)


def get_admin_feedback_analytics(
    db: Session,
    form_id: str,
    rating_filter: Optional[int] = None,
    question_id_filter: Optional[str] = None,
) -> AdminFeedbackAnalyticsResponse:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.scalar(
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .where(CourseFeedbackForm.id == fid)
    )
    if not form:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback form not found.")
    course = db.get(Course, form.course_id)

    eligible_count = (
        db.scalar(
            select(func.count(CourseEnrolment.id)).where(
                CourseEnrolment.course_id == form.course_id,
                CourseEnrolment.status.in_(["active", "completed"]),
            )
        )
        or 0
    )

    submissions = db.scalars(
        select(CourseFeedbackSubmission)
        .options(selectinload(CourseFeedbackSubmission.answers))
        .where(CourseFeedbackSubmission.form_id == form.id)
        .order_by(CourseFeedbackSubmission.submitted_at.desc())
    ).all()

    responses_count = len(submissions)
    pending_count = max(0, int(eligible_count) - responses_count)
    completion_pct = round((responses_count / eligible_count) * 100.0, 2) if eligible_count > 0 else 0.0

    q_map = {q.id: q for q in form.questions}
    rating_averages: list[QuestionRatingAverage] = []
    for q in sorted(form.questions, key=lambda x: x.sequence_order):
        if q.question_type != "star_rating":
            continue
        vals = [
            ans.rating_value
            for sub in submissions
            for ans in sub.answers
            if ans.question_id == q.id and ans.rating_value is not None
        ]
        avg = round(sum(vals) / len(vals), 2) if vals else None
        rating_averages.append(
            QuestionRatingAverage(
                questionId=str(q.id),
                questionText=q.question_text,
                responseCount=len(vals),
                averageRating=avg,
            )
        )

    detailed_submissions: list[AdminFeedbackSubmissionDetail] = []
    for sub in submissions:
        if rating_filter is not None:
            has_rating = any(
                a.rating_value == rating_filter
                and (not question_id_filter or str(a.question_id) == question_id_filter)
                for a in sub.answers
            )
            if not has_rating:
                continue
        stu = db.get(User, sub.student_id)
        ans_details: list[AdminFeedbackAnswerDetail] = []
        for ans in sub.answers:
            q_obj = q_map.get(ans.question_id)
            if not q_obj:
                continue
            if question_id_filter and str(q_obj.id) != question_id_filter:
                continue
            ans_details.append(
                AdminFeedbackAnswerDetail(
                    questionId=str(q_obj.id),
                    questionText=q_obj.question_text,
                    questionType=q_obj.question_type,  # type: ignore[arg-type]
                    ratingValue=ans.rating_value,
                    textValue=ans.text_value,
                    choiceValue=ans.choice_value,
                    booleanValue=ans.boolean_value,
                )
            )
        detailed_submissions.append(
            AdminFeedbackSubmissionDetail(
                submissionId=str(sub.id),
                studentId="Anonymous" if form.is_anonymous else str(sub.student_id),
                studentName="Anonymous Learner" if form.is_anonymous else (stu.full_name if stu else "Learner"),
                studentEmail="" if form.is_anonymous else (stu.email if stu else ""),
                submittedAt=sub.submitted_at,
                answers=ans_details,
            )
        )

    return AdminFeedbackAnalyticsResponse(
        formId=str(form.id),
        formTitle=form.title,
        courseId=str(form.course_id),
        courseTitle=course.title if course else "Course",
        eligibleStudentsCount=int(eligible_count),
        responsesReceivedCount=responses_count,
        pendingResponsesCount=pending_count,
        completionPercentage=completion_pct,
        ratingAverages=rating_averages,
        submissions=detailed_submissions,
    )


def _verify_learner_course_access(db: Session, course: Course, user: User) -> None:
    if course.status != "published":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Course is not published.",
        )
    enrolment = db.scalar(
        select(CourseEnrolment).where(
            CourseEnrolment.course_id == course.id,
            CourseEnrolment.user_id == user.id,
            CourseEnrolment.status.in_(["active", "completed"]),
        )
    )
    if not enrolment:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be enrolled in this course to access its feedback form.",
        )


def list_student_course_feedback_forms(
    db: Session, course_id: str, user: User
) -> list[StudentFeedbackFormResponse]:
    cid = _parse_uuid(course_id, "course")
    course = db.get(Course, cid)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    _verify_learner_course_access(db, course, user)

    forms = db.scalars(
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .where(
            CourseFeedbackForm.course_id == course.id,
            CourseFeedbackForm.status == "published",
        )
        .order_by(CourseFeedbackForm.published_at.desc().nulls_last())
    ).all()

    results: list[StudentFeedbackFormResponse] = []
    for f in forms:
        my_sub = db.scalar(
            select(CourseFeedbackSubmission)
            .options(selectinload(CourseFeedbackSubmission.answers))
            .where(
                CourseFeedbackSubmission.form_id == f.id,
                CourseFeedbackSubmission.student_id == user.id,
            )
        )
        results.append(
            StudentFeedbackFormResponse(
                form=_form_to_response(db, f),
                hasSubmitted=bool(my_sub),
                mySubmission=(
                    StudentFeedbackSubmissionSummary(
                        id=str(my_sub.id),
                        submittedAt=my_sub.submitted_at,
                        answers=[
                            StudentFeedbackAnswerResponse(
                                questionId=str(a.question_id),
                                ratingValue=a.rating_value,
                                textValue=a.text_value,
                                choiceValue=a.choice_value,
                                booleanValue=a.boolean_value,
                            )
                            for a in my_sub.answers
                        ],
                    )
                    if my_sub
                    else None
                ),
            )
        )
    return results


def submit_student_course_feedback(
    db: Session, form_id: str, user: User, payload: FeedbackSubmissionCreate
) -> StudentFeedbackSubmissionSummary:
    fid = _parse_uuid(form_id, "feedback form")
    form = db.scalar(
        select(CourseFeedbackForm)
        .options(selectinload(CourseFeedbackForm.questions))
        .where(CourseFeedbackForm.id == fid)
    )
    if not form or form.status != "published":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published feedback form not found.",
        )
    course = db.get(Course, form.course_id)
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    _verify_learner_course_access(db, course, user)

    existing = db.scalar(
        select(CourseFeedbackSubmission)
        .options(selectinload(CourseFeedbackSubmission.answers))
        .where(
            CourseFeedbackSubmission.form_id == form.id,
            CourseFeedbackSubmission.student_id == user.id,
        )
    )
    if existing and not form.allow_resubmission:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already submitted feedback for this form.",
        )

    answer_by_qid = {a.questionId: a for a in payload.answers}

    # Authoritative backend validation for required questions
    for q in form.questions:
        ans = answer_by_qid.get(str(q.id))
        if q.is_required:
            if not ans:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Required question '{q.question_text}' must be answered.",
                )
            if q.question_type == "star_rating" and ans.ratingValue is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Star rating is required for '{q.question_text}'.",
                )
            if q.question_type == "text" and (not ans.textValue or not ans.textValue.strip()):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Text response is required for '{q.question_text}'.",
                )
            if q.question_type == "multiple_choice" and (not ans.choiceValue or ans.choiceValue not in (q.options or [])):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Please select a valid option for '{q.question_text}'.",
                )
            if q.question_type == "yes_no" and ans.booleanValue is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Yes/No selection is required for '{q.question_text}'.",
                )

    if existing:
        for old_ans in list(existing.answers):
            db.delete(old_ans)
        existing.submitted_at = utc_now()
        sub = existing
    else:
        sub = CourseFeedbackSubmission(
            form_id=form.id,
            course_id=course.id,
            student_id=user.id,
            form_version=form.version,
        )
        db.add(sub)
        db.flush()

    for q in form.questions:
        ans = answer_by_qid.get(str(q.id))
        if not ans:
            continue
        db.add(
            CourseFeedbackAnswer(
                submission_id=sub.id,
                question_id=q.id,
                rating_value=ans.ratingValue if q.question_type == "star_rating" else None,
                text_value=ans.textValue.strip() if q.question_type == "text" and ans.textValue else None,
                choice_value=ans.choiceValue if q.question_type == "multiple_choice" else None,
                boolean_value=ans.booleanValue if q.question_type == "yes_no" else None,
            )
        )

    db.commit()
    db.refresh(sub)
    return StudentFeedbackSubmissionSummary(
        id=str(sub.id),
        submittedAt=sub.submitted_at,
        answers=[
            StudentFeedbackAnswerResponse(
                questionId=str(a.question_id),
                ratingValue=a.rating_value,
                textValue=a.text_value,
                choiceValue=a.choice_value,
                booleanValue=a.boolean_value,
            )
            for a in sub.answers
        ],
    )


# PART B: Final Examination Results & Teacher Remarks
def _remark_to_response(db: Session, rem: ExamResultTeacherRemark) -> TeacherRemarkResponse:
    author = db.get(User, rem.author_id) if rem.author_id else None
    return TeacherRemarkResponse(
        id=str(rem.id),
        resultId=str(rem.result_id),
        studentId=str(rem.student_id),
        authorId=str(rem.author_id) if rem.author_id else None,
        authorName=author.full_name if author else "TREDA Faculty",
        remarkText=rem.remark_text,
        positiveFeedback=rem.positive_feedback,
        areasForImprovement=rem.areas_for_improvement,
        generalComments=rem.general_comments,
        status=rem.status,  # type: ignore[arg-type]
        publishedAt=rem.published_at,
        createdAt=rem.created_at,
        updatedAt=rem.updated_at,
    )


def _exam_result_to_response(
    db: Session, row: FinalExaminationResult, include_draft_remark: bool
) -> FinalExamResultResponse:
    stu = db.get(User, row.student_id)
    pct = round((row.marks_obtained / row.max_marks) * 100) if row.max_marks > 0 else 0
    remark_resp: Optional[TeacherRemarkResponse] = None
    if row.remark and (include_draft_remark or row.remark.status == "published"):
        remark_resp = _remark_to_response(db, row.remark)
    return FinalExamResultResponse(
        id=str(row.id),
        released=row.released, registrationId=str(row.registration_id) if row.registration_id else None,
        examName=row.exam_name,
        subjectCode=row.subject_code,
        subjectName=row.subject_name,
        programmeId=str(row.programme_id) if row.programme_id else None,
        courseId=str(row.course_id) if row.course_id else None,
        studentId=str(row.student_id),
        studentName=stu.full_name if stu else "Student",
        studentEmail=stu.email if stu else "",
        marksObtained=row.marks_obtained,
        maxMarks=row.max_marks,
        percentage=int(pct),
        grade=row.grade,
        resultStatus=row.result_status,
        evaluatedDate=row.evaluated_date,
        teacherRemark=remark_resp,
    )


def list_admin_final_results(db: Session) -> list[FinalExamResultResponse]:
    rows = db.scalars(
        select(FinalExaminationResult)
        .options(selectinload(FinalExaminationResult.remark))
        .order_by(FinalExaminationResult.created_at.desc())
    ).all()
    return [_exam_result_to_response(db, r, include_draft_remark=True) for r in rows]


def create_admin_final_result(
    db: Session, payload: FinalExamResultCreate, actor: User
) -> FinalExamResultResponse:
    sid = _parse_uuid(payload.studentId, "student")
    assert sid is not None
    stu = db.get(User, sid)
    if not stu or stu.role != "student":
        raise HTTPException(status_code=404, detail="Student not found.")
    if payload.marksObtained > payload.maxMarks:
        raise HTTPException(422, "Marks exceed the maximum.")
    row = FinalExaminationResult(
        released=payload.released,
        exam_name=payload.examName.strip(),
        subject_code=payload.subjectCode.strip(),
        subject_name=payload.subjectName.strip(),
        programme_id=_parse_uuid(payload.programmeId, "programme"),
        course_id=_parse_uuid(payload.courseId, "course"),
        student_id=stu.id,
        marks_obtained=payload.marksObtained,
        max_marks=payload.maxMarks,
        grade=payload.grade,
        result_status=payload.resultStatus,
        evaluated_date=payload.evaluatedDate or utc_now().strftime("%d %b %Y"),
    )
    db.add(row)
    db.flush()
    log_lms_audit(db, actor=actor, entity_type=row.__tablename__, entity_id=row.id,
                  action="RESULT_RELEASED" if row.released else "RESULT_DRAFTED",
                  details=row.exam_name, metadata_json={"marks": row.marks_obtained, "maximum": row.max_marks})
    db.commit()
    db.refresh(row)
    return _exam_result_to_response(db, row, include_draft_remark=True)


def upsert_teacher_remark(
    db: Session, result_id: str, payload: TeacherRemarkUpsert, author: User
) -> FinalExamResultResponse:
    rid = _parse_uuid(result_id, "examination result")
    row = db.scalar(
        select(FinalExaminationResult)
        .options(selectinload(FinalExaminationResult.remark))
        .where(FinalExaminationResult.id == rid)
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Examination result not found.")
    now = utc_now()
    if row.remark:
        row.remark.remark_text = payload.remarkText.strip()
        row.remark.positive_feedback = payload.positiveFeedback
        row.remark.areas_for_improvement = payload.areasForImprovement
        row.remark.general_comments = payload.generalComments
        row.remark.status = payload.status
        row.remark.author_id = author.id
        if payload.status == "published" and not row.remark.published_at:
            row.remark.published_at = now
    else:
        db.add(
            ExamResultTeacherRemark(
                result_id=row.id,
                student_id=row.student_id,
                author_id=author.id,
                remark_text=payload.remarkText.strip(),
                positive_feedback=payload.positiveFeedback,
                areas_for_improvement=payload.areasForImprovement,
                general_comments=payload.generalComments,
                status=payload.status,
                published_at=now if payload.status == "published" else None,
            )
        )
    db.commit()
    db.refresh(row)
    return _exam_result_to_response(db, row, include_draft_remark=True)


def list_student_final_results(db: Session, student: User) -> list[FinalExamResultResponse]:
    rows = db.scalars(
        select(FinalExaminationResult)
        .options(selectinload(FinalExaminationResult.remark))
        .where(FinalExaminationResult.student_id == student.id, FinalExaminationResult.released.is_(True))
        .order_by(FinalExaminationResult.created_at.desc())
    ).all()
    # Draft remarks are strictly excluded (include_draft_remark=False)
    return [_exam_result_to_response(db, r, include_draft_remark=False) for r in rows]
