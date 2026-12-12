from datetime import datetime, timedelta, timezone
import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas.assessment import (
    AssignmentCreate,
    QuestionBankQuestionCreate,
    QuizCreate,
)
from app.services.assessment_service import (
    compute_assessment_availability,
    validate_quiz_question_count,
)


def test_assignment_create_schema_accepts_all_submission_formats():
    asg = AssignmentCreate(
        title="Fieldwork Ethics Case Analysis",
        contentMethod="text",
        richTextContent="<p>Analyze ethical dilemmas.</p>",
        scope="academic",
        maxMarks=100,
        allowedSubmissionTypes=[
            "text",
            "pdf",
            "word",
            "editable_document",
            "video",
            "audio",
        ],
        status="published",
    )
    assert len(asg.allowedSubmissionTypes) == 6
    assert asg.maxMarks == 100


def test_question_bank_question_validation_rules():
    # Valid MCQ with 4 options
    mcq = QuestionBankQuestionCreate(
        questionType="mcq",
        category="Core",
        questionText="Which value is central to social work?",
        options=["Dignity", "Coercion", "Neglect", "Exclusion"],
        correctOptionIndex=0,
        marks=2,
    )
    assert mcq.correctOptionIndex == 0

    # Invalid MCQ with 1 option
    with pytest.raises(ValidationError):
        QuestionBankQuestionCreate(
            questionType="mcq",
            questionText="Invalid MCQ",
            options=["Only One"],
            correctOptionIndex=0,
        )

    # Valid True/False
    tf = QuestionBankQuestionCreate(
        questionType="true_false",
        questionText="Confidentiality is an ethical principle.",
        correctBoolean=True,
    )
    assert tf.correctBoolean is True

    # Invalid Short Answer without expectedAnswer
    with pytest.raises(ValidationError):
        QuestionBankQuestionCreate(
            questionType="short_answer",
            questionText="Explain empathy in practice.",
            expectedAnswer="   ",
        )


def test_quiz_create_schedule_validation():
    now = datetime.now(timezone.utc)
    quiz = QuizCreate(
        title="Mid-Term Ethics Quiz",
        questionBankId="qb-1",
        questionsToPresent=20,
        maxMarks=40,
        publicationAt=now,
        closingAt=now + timedelta(days=5),
        status="scheduled",
    )
    assert quiz.questionsToPresent == 20

    with pytest.raises(ValidationError):
        QuizCreate(
            title="Bad Schedule Quiz",
            questionBankId="qb-1",
            questionsToPresent=10,
            maxMarks=20,
            publicationAt=now,
            closingAt=now - timedelta(hours=1),
        )


def test_validate_quiz_question_count_helper():
    validate_quiz_question_count(questions_to_present=20, available_questions=50)

    with pytest.raises(HTTPException) as exc_info:
        validate_quiz_question_count(questions_to_present=30, available_questions=25)
    assert exc_info.value.status_code == 400

    with pytest.raises(HTTPException) as empty_exc:
        validate_quiz_question_count(questions_to_present=1, available_questions=0)
    assert empty_exc.value.status_code == 400


def test_compute_assessment_availability():
    now = datetime.now(timezone.utc)
    assert (
        compute_assessment_availability(
            status_value="draft", publication_at=None, closing_at=None, now=now
        )
        == "hidden"
    )
    assert (
        compute_assessment_availability(
            status_value="archived", publication_at=None, closing_at=None, now=now
        )
        == "hidden"
    )
    assert (
        compute_assessment_availability(
            status_value="scheduled",
            publication_at=now + timedelta(days=2),
            closing_at=now + timedelta(days=7),
            now=now,
        )
        == "upcoming"
    )
    assert (
        compute_assessment_availability(
            status_value="published",
            publication_at=now - timedelta(days=1),
            closing_at=now + timedelta(days=5),
            now=now,
        )
        == "available"
    )
    assert (
        compute_assessment_availability(
            status_value="published",
            publication_at=now - timedelta(days=5),
            closing_at=now - timedelta(hours=1),
            now=now,
        )
        == "closed"
    )
