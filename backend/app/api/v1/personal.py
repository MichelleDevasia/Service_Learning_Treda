from datetime import date
from typing import Literal
from uuid import UUID, uuid5

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select, update

from app.api.deps import require_role, require_role_csrf
from app.db.session import get_db
from app.models.personal import Notice, Task
from app.models.user import User
from app.services.notices import collect

router = APIRouter(tags=["Personal dashboard"])
student = require_role_csrf("student")
inbox = require_role_csrf("user", "student", "admin", "faculty")
path = "/student/tasks"


class TaskInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=5000)
    category: str = Field(min_length=1, max_length=200)
    priority: Literal["high", "medium", "low"]
    completed: bool = False
    dueDate: date | None = None

    @field_validator("dueDate", mode="before")
    @classmethod
    def optional_date(cls, value):
        return None if value == "" else value

    def apply(self, row):
        row.text, row.category, row.priority = self.text, self.category, self.priority
        row.completed, row.due = self.completed, self.dueDate


class Imported(TaskInput):
    id: str = Field(min_length=1, max_length=160)


def payload(row):
    return dict(id=row.id, text=row.text, category=row.category, priority=row.priority,
                completed=row.completed, dueDate=row.due or "")


@router.get(path)
def tasks(session=Depends(require_role("student")), db=Depends(get_db)):
    return [payload(t) for t in db.scalars(select(Task).where(Task.owner == session[1].id)
                                         .order_by(Task.created.desc(), Task.id))]


@router.post(path + "/import")
def transfer(items: list[Imported], account: UUID, session=Depends(student), db=Depends(get_db)):
    uid = session[1].id
    if account != uid:
        raise HTTPException(403, "Sign in again before importing tasks.")
    db.scalar(select(User.id).where(User.id == uid).with_for_update())
    existing = set(db.scalars(select(Task.id).where(Task.owner == uid)))
    for item in reversed(items):
        key = uuid5(uid, item.id)
        if key not in existing:
            row = Task(id=key, owner=uid)
            item.apply(row)
            db.add(row)
            existing.add(key)
    db.commit()
    return tasks(session, db)


@router.post(path)
def create(item: TaskInput, session=Depends(student), db=Depends(get_db)):
    row = Task(owner=session[1].id)
    item.apply(row)
    db.add(row)
    db.commit()
    return payload(row)


def owned(db, session, tid):
    row = db.scalar(select(Task).where(Task.owner == session[1].id, Task.id == tid).with_for_update())
    if not row:
        raise HTTPException(404, "Task unavailable. Refresh your list.")
    return row


@router.put(path + "/{tid}")
def edit(tid: UUID, item: TaskInput, session=Depends(student), db=Depends(get_db)):
    row = owned(db, session, tid)
    item.apply(row)
    db.commit()
    return payload(row)


@router.delete(path + "/{tid}")
def remove(tid: UUID, session=Depends(student), db=Depends(get_db)):
    db.delete(owned(db, session, tid))
    db.commit()
    return {"deleted": True}


@router.post("/notifications/sync")
def sync(session=Depends(inbox), db=Depends(get_db)):
    uid = session[1].id
    db.scalar(select(User.id).where(User.id == uid).with_for_update())
    messages = collect(db, session)
    # Reconcile with live access and deadlines, including withdrawn results and cancelled events.
    for row in db.scalars(select(Notice).where(Notice.owner == uid)):
        if row.key not in messages:
            db.delete(row)
        else:
            messages.pop(row.key)
    db.add_all(Notice(owner=uid, key=k, message=v) for k, v in messages.items())
    db.commit()
    return [dict(id=n.key, message=n.message, read=n.seen, created=n.created)
            for n in db.scalars(select(Notice).where(Notice.owner == uid)
                                .order_by(Notice.seen, Notice.created.desc(), Notice.key))]


@router.post("/notifications/read")
def mark_read(ids: list[str], session=Depends(inbox), db=Depends(get_db)):
    db.execute(update(Notice).where(Notice.owner == session[1].id, Notice.key.in_(ids)).values(seen=True))
    db.commit()
    return {"saved": True}
