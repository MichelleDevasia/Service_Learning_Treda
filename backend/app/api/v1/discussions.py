from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased

from app.api.deps import require_admin_csrf, require_role, require_role_csrf
from app.db.session import get_db
from app.models.academic import AcademicYear, ProgrammeSemesterSubject
from app.models.course import Course
from app.models.discussion import DiscussionPost, DiscussionVote
from app.models.user import User
from app.services.academic_service import _verify_student_subject_access, log_lms_audit
from app.services.module_assessment_service import require_enrolment

router = APIRouter(tags=["Discussions"])
learner_read = require_role("student", "user")
learner_write = require_role_csrf("student", "user")
admin_read = require_role("admin")
course_path = "/courses/{course_id}/discussions"
admin_path = "/admin" + course_path
subject_path = "/student/academic/subjects/{subject_id}/discussions"
admin_subject_path = "/admin/academic/semesters/{semester_id}/years/{year_id}/subjects/{subject_id}/discussions"
student_read = require_role("student")
student_write = require_role_csrf("student")
Db = Annotated[Session, Depends(get_db)]
Offset = Annotated[int, Query(ge=0)]


class ReplyInput(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class ThreadInput(ReplyInput):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    tag: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] | None = None


class VoteInput(BaseModel):
    upvoted: bool


class ModerationInput(BaseModel):
    hidden: bool


class PostResponse(BaseModel):
    id: UUID
    title: str | None
    tag: str | None
    body: str
    authorName: str
    createdAt: datetime
    hidden: bool
    replyCount: int
    upvotes: int
    upvoted: bool


class DiscussionPage(BaseModel):
    items: list[PostResponse]
    nextOffset: int | None


@dataclass(frozen=True)
class DiscussionScope:
    course_id: UUID | None = None
    mapping_id: UUID | None = None
    academic_year_id: UUID | None = None

    def filters(self):
        if self.course_id is not None:
            return (DiscussionPost.course_id == self.course_id,)
        return (DiscussionPost.mapping_id == self.mapping_id, DiscussionPost.academic_year_id == self.academic_year_id)

    def new_post(self, user: User, **fields):
        return DiscussionPost(course_id=self.course_id, mapping_id=self.mapping_id,
                              academic_year_id=self.academic_year_id, author_id=user.id, **fields)


def student_subject_scope(db, user, subject_id):
    enrolment, mapping, _, _ = _verify_student_subject_access(db, student_user_id=user.id, subject_id=subject_id)
    return DiscussionScope(mapping_id=mapping.id, academic_year_id=enrolment.academic_year_id)


def admin_subject_scope(db, semester_id, year_id, subject_id):
    mapping = db.scalar(select(ProgrammeSemesterSubject).where(
        ProgrammeSemesterSubject.semester_id == semester_id,
        ProgrammeSemesterSubject.subject_id == subject_id,
    ))
    if mapping is None or db.get(AcademicYear, year_id) is None:
        raise HTTPException(404, "Subject or academic cohort not found.")
    return DiscussionScope(mapping_id=mapping.id, academic_year_id=year_id)


def get_post(db: Session, scope: DiscussionScope, post_id: UUID, *, thread=False, lock=False, moderator=False):
    stmt = select(DiscussionPost).where(DiscussionPost.id == post_id, *scope.filters())
    if thread:
        stmt = stmt.where(DiscussionPost.parent_id.is_(None))
    if not moderator:
        stmt = stmt.where(DiscussionPost.hidden.is_(False))
    post = db.scalar(stmt.with_for_update() if lock else stmt)
    if post is None:
        raise HTTPException(404, "Discussion post not found.")
    return post


def list_posts(db: Session, scope: DiscussionScope, viewer: User, parent_id: UUID | None, offset: int, *, moderator=False):
    if parent_id:
        get_post(db, scope, parent_id, thread=True, moderator=moderator)
    p = DiscussionPost
    child = aliased(DiscussionPost)
    replies = select(func.count()).where(child.parent_id == p.id)
    if not moderator:
        replies = replies.where(child.hidden.is_(False))
    votes = select(func.count()).where(DiscussionVote.post_id == p.id)
    voted = select(DiscussionVote.user_id).where(DiscussionVote.post_id == p.id, DiscussionVote.user_id == viewer.id).exists()
    page_size = 20
    stmt = (
        select(p, User.full_name, replies.scalar_subquery(), votes.scalar_subquery(), voted)
        .join(User, User.id == p.author_id)
        .where(*scope.filters(), p.parent_id == parent_id)
        .order_by(p.created_at.desc(), p.id.desc())
        .limit(page_size + 1).offset(offset)
    )
    if not moderator:
        stmt = stmt.where(p.hidden.is_(False))
    rows = db.execute(stmt).all()
    return DiscussionPage(
        items=[
            PostResponse(
                id=post.id, title=post.title, tag=post.tag, body=post.body,
                authorName=name, createdAt=post.created_at.replace(tzinfo=timezone.utc) if post.created_at.tzinfo is None else post.created_at,
                hidden=post.hidden, replyCount=reply_count, upvotes=vote_count, upvoted=upvoted,
            )
            for post, name, reply_count, vote_count, upvoted in rows[:page_size]
        ],
        nextOffset=offset + page_size if len(rows) > page_size else None,
    )


def save_post(db, scope, user, payload, parent_id=None):
    if parent_id is not None:
        get_post(db, scope, parent_id, thread=True, lock=True)
    post = scope.new_post(user, parent_id=parent_id, **payload.model_dump())
    db.add(post)
    db.flush()
    post_id = post.id
    db.commit()
    return {"id": post_id}


def vote_for_thread(db, scope, user, thread_id, payload):
    get_post(db, scope, thread_id, thread=True, lock=True)
    vote = db.get(DiscussionVote, (thread_id, user.id))
    if payload.upvoted and vote is None:
        db.add(DiscussionVote(post_id=thread_id, user_id=user.id))
    elif not payload.upvoted and vote is not None:
        db.delete(vote)
    db.flush()
    count = db.scalar(select(func.count()).where(DiscussionVote.post_id == thread_id))
    db.commit()
    return {"upvotes": count, "upvoted": payload.upvoted}


def change_visibility(db, scope, actor, post_id, payload):
    post = get_post(db, scope, post_id, lock=True, moderator=True)
    if post.hidden != payload.hidden:
        post.hidden = payload.hidden
        metadata = ({"courseId": str(scope.course_id)} if scope.course_id else
                    {"mappingId": str(scope.mapping_id), "academicYearId": str(scope.academic_year_id)})
        log_lms_audit(
            db, actor=actor, action="DISCUSSION_HIDDEN" if post.hidden else "DISCUSSION_RESTORED",
            entity_type="course_discussion_post" if scope.course_id else "subject_discussion_post",
            entity_id=post.id, details="Changed discussion visibility.", metadata_json={**metadata, "hidden": post.hidden},
        )
    db.commit()
    return {"hidden": payload.hidden}


@router.get(course_path, response_model=DiscussionPage)
def read_discussions(course_id: UUID, db: Db, parentId: UUID | None = None, offset: Offset = 0, session=Depends(learner_read)):
    user = session[1]
    require_enrolment(db, user, course_id)
    return list_posts(db, DiscussionScope(course_id=course_id), user, parentId, offset)


@router.post(course_path, status_code=201)
def create_thread(course_id: UUID, payload: ThreadInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    return save_post(db, DiscussionScope(course_id=course_id), user, payload)


@router.post(course_path + "/{thread_id}/replies", status_code=201)
def create_reply(course_id: UUID, thread_id: UUID, payload: ReplyInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    return save_post(db, DiscussionScope(course_id=course_id), user, payload, thread_id)


@router.put(course_path + "/{thread_id}/vote")
def set_vote(course_id: UUID, thread_id: UUID, payload: VoteInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    return vote_for_thread(db, DiscussionScope(course_id=course_id), user, thread_id, payload)


@router.get(admin_path, response_model=DiscussionPage)
def read_moderation_queue(course_id: UUID, db: Db, parentId: UUID | None = None, offset: Offset = 0, session=Depends(admin_read)):
    if db.get(Course, course_id) is None:
        raise HTTPException(404, "Course not found.")
    return list_posts(db, DiscussionScope(course_id=course_id), session[1], parentId, offset, moderator=True)


@router.patch(admin_path + "/{post_id}")
def moderate_post(course_id: UUID, post_id: UUID, payload: ModerationInput, db: Db, session=Depends(require_admin_csrf)):
    return change_visibility(db, DiscussionScope(course_id=course_id), session[1], post_id, payload)


@router.get(subject_path, response_model=DiscussionPage)
def read_subject_discussions(subject_id: UUID, db: Db, parentId: UUID | None = None, offset: Offset = 0, session=Depends(student_read)):
    user = session[1]
    return list_posts(db, student_subject_scope(db, user, subject_id), user, parentId, offset)


@router.post(subject_path, status_code=201)
def create_subject_thread(subject_id: UUID, payload: ThreadInput, db: Db, session=Depends(student_write)):
    user = session[1]
    return save_post(db, student_subject_scope(db, user, subject_id), user, payload)


@router.post(subject_path + "/{thread_id}/replies", status_code=201)
def create_subject_reply(subject_id: UUID, thread_id: UUID, payload: ReplyInput, db: Db, session=Depends(student_write)):
    user = session[1]
    return save_post(db, student_subject_scope(db, user, subject_id), user, payload, thread_id)


@router.put(subject_path + "/{thread_id}/vote")
def vote_subject_thread(subject_id: UUID, thread_id: UUID, payload: VoteInput, db: Db, session=Depends(student_write)):
    user = session[1]
    return vote_for_thread(db, student_subject_scope(db, user, subject_id), user, thread_id, payload)


@router.get(admin_subject_path, response_model=DiscussionPage)
def read_subject_moderation(semester_id: UUID, year_id: UUID, subject_id: UUID, db: Db,
                            parentId: UUID | None = None, offset: Offset = 0, session=Depends(admin_read)):
    scope = admin_subject_scope(db, semester_id, year_id, subject_id)
    return list_posts(db, scope, session[1], parentId, offset, moderator=True)


@router.patch(admin_subject_path + "/{post_id}")
def moderate_subject_post(semester_id: UUID, year_id: UUID, subject_id: UUID, post_id: UUID,
                          payload: ModerationInput, db: Db, session=Depends(require_admin_csrf)):
    scope = admin_subject_scope(db, semester_id, year_id, subject_id)
    return change_visibility(db, scope, session[1], post_id, payload)
