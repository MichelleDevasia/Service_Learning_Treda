from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased

from app.api.deps import require_admin_csrf, require_role, require_role_csrf
from app.db.session import get_db
from app.models.course import Course
from app.models.discussion import DiscussionPost, DiscussionVote
from app.models.user import User
from app.services.academic_service import log_lms_audit
from app.services.module_assessment_service import require_enrolment

router = APIRouter(tags=["Course discussions"])
learner_read = require_role("student", "user")
learner_write = require_role_csrf("student", "user")
admin_read = require_role("admin")
course_path = "/courses/{course_id}/discussions"
admin_path = "/admin" + course_path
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


def get_post(db: Session, course_id: UUID, post_id: UUID, *, thread=False, lock=False, moderator=False):
    stmt = select(DiscussionPost).where(DiscussionPost.id == post_id, DiscussionPost.course_id == course_id)
    if thread:
        stmt = stmt.where(DiscussionPost.parent_id.is_(None))
    if not moderator:
        stmt = stmt.where(DiscussionPost.hidden.is_(False))
    post = db.scalar(stmt.with_for_update() if lock else stmt)
    if post is None:
        raise HTTPException(404, "Discussion post not found.")
    return post


def list_posts(db: Session, course_id: UUID, viewer: User, parent_id: UUID | None, offset: int, *, moderator=False):
    if parent_id:
        get_post(db, course_id, parent_id, thread=True, moderator=moderator)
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
        .where(p.course_id == course_id, p.parent_id == parent_id)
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


@router.get(course_path, response_model=DiscussionPage)
def read_discussions(course_id: UUID, db: Db, parentId: UUID | None = None, offset: Offset = 0, session=Depends(learner_read)):
    user = session[1]
    require_enrolment(db, user, course_id)
    return list_posts(db, course_id, user, parentId, offset)


@router.post(course_path, status_code=201)
def create_thread(course_id: UUID, payload: ThreadInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    post = DiscussionPost(course_id=course_id, author_id=user.id, **payload.model_dump())
    db.add(post)
    db.flush()
    post_id = post.id
    db.commit()
    return {"id": post_id}


@router.post(course_path + "/{thread_id}/replies", status_code=201)
def create_reply(course_id: UUID, thread_id: UUID, payload: ReplyInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    get_post(db, course_id, thread_id, thread=True, lock=True)
    post = DiscussionPost(course_id=course_id, author_id=user.id, parent_id=thread_id, body=payload.body)
    db.add(post)
    db.flush()
    post_id = post.id
    db.commit()
    return {"id": post_id}


@router.put(course_path + "/{thread_id}/vote")
def set_vote(course_id: UUID, thread_id: UUID, payload: VoteInput, db: Db, session=Depends(learner_write)):
    user = session[1]
    require_enrolment(db, user, course_id, lock=True)
    get_post(db, course_id, thread_id, thread=True, lock=True)
    vote = db.get(DiscussionVote, (thread_id, user.id))
    if payload.upvoted and vote is None:
        db.add(DiscussionVote(post_id=thread_id, user_id=user.id))
    elif not payload.upvoted and vote is not None:
        db.delete(vote)
    db.flush()
    count = db.scalar(select(func.count()).where(DiscussionVote.post_id == thread_id))
    db.commit()
    return {"upvotes": count, "upvoted": payload.upvoted}


@router.get(admin_path, response_model=DiscussionPage)
def read_moderation_queue(course_id: UUID, db: Db, parentId: UUID | None = None, offset: Offset = 0, session=Depends(admin_read)):
    if db.get(Course, course_id) is None:
        raise HTTPException(404, "Course not found.")
    return list_posts(db, course_id, session[1], parentId, offset, moderator=True)


@router.patch(admin_path + "/{post_id}")
def moderate_post(course_id: UUID, post_id: UUID, payload: ModerationInput, db: Db, session=Depends(require_admin_csrf)):
    post = get_post(db, course_id, post_id, lock=True, moderator=True)
    if post.hidden != payload.hidden:
        post.hidden = payload.hidden
        log_lms_audit(
            db, actor=session[1], action="DISCUSSION_HIDDEN" if post.hidden else "DISCUSSION_RESTORED",
            entity_type="course_discussion_post", entity_id=post.id,
            details="Changed discussion visibility.", metadata_json={"courseId": str(course_id), "hidden": post.hidden},
        )
    db.commit()
    return {"hidden": payload.hidden}
