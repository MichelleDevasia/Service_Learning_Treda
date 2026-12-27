from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select

from app.api.deps import require_admin_csrf, require_role
from app.db.session import get_db
from app.models.academic import AcademicProgramme, StudentAcademicEnrolment as Academic, Semester
from app.models.course import Course, CourseEnrolment
from app.models.user import StudentProfile, User
from app.services.admissions import load_policy, save_policy, student_validity, validity

router = APIRouter(tags=["Student admissions"])
Unit = Literal["months", "years"]


class Defaults(BaseModel):
    defaultDurationValue: int = Field(ge=1, le=120)
    defaultDurationUnit: Unit


class Admission(BaseModel):
    startDate: date
    expiryDate: date
    durationValue: int = Field(ge=1, le=120)
    durationUnit: Unit

    @model_validator(mode="after")
    def valid_dates(self):
        if self.expiryDate < self.startDate:
            raise ValueError("Expiry cannot precede the admission date.")
        return self


@router.get("/admin/admissions")
def directory(response: Response, session=Depends(require_role("admin")), db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    policy = load_policy()
    latest = {}
    for row in db.scalars(select(Academic).order_by(Academic.enrolled_at.desc())):
        latest.setdefault(row.student_user_id, row)
    students = db.execute(select(User, StudentProfile).join(StudentProfile)
                          .where(User.role == "student").order_by(User.full_name))
    return {"config": policy["default"], "students": [
        dict(id=user.id, name=user.full_name, email=user.email, program=profile.programme or "Unassigned",
             accountStatus=user.status, **validity(user, policy, latest.get(user.id)))
        for user, profile in students
    ]}


@router.put("/admin/admissions/default")
def update_default(payload: Defaults, session=Depends(require_admin_csrf)):
    save_policy(payload.model_dump())
    return {"saved": True}


@router.put("/admin/admissions/{student_id}")
def update_student(student_id: UUID, payload: Admission, session=Depends(require_admin_csrf), db=Depends(get_db)):
    if not db.scalar(select(User.id).join(StudentProfile).where(User.id == student_id, User.role == "student")):
        raise HTTPException(404, "Student not found.")
    save_policy(payload.model_dump(mode="json"), student_id)
    return {"saved": True}


@router.get("/student/admission")
def history(response: Response, session=Depends(require_role("student")), db=Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    user = session[1]
    academic = db.execute(select(Academic, AcademicProgramme.name, Semester.name)
                          .join(AcademicProgramme, AcademicProgramme.id == Academic.programme_id)
                          .join(Semester, Semester.id == Academic.current_semester_id)
                          .where(Academic.student_user_id == user.id).order_by(Academic.enrolled_at.desc()))
    records = [dict(id=row.id, title=name, semester=semester, enrolled=row.enrolled_at,
                    completed=row.completed_at, status=row.status) for row, name, semester in academic]
    courses = db.execute(select(CourseEnrolment, Course.title)
                         .join(Course, Course.id == CourseEnrolment.course_id)
                         .where(CourseEnrolment.user_id == user.id).order_by(CourseEnrolment.enrolled_at.desc()))
    records.extend(dict(id=row.id, title=title, enrolled=row.enrolled_at, completed=row.completed_at,
                        status=row.status) for row, title in courses)
    return dict(**student_validity(db, user), records=records)
