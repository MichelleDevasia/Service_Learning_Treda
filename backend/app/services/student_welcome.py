"""Student activation mail. The caller owns token issuance and the portal URLs."""
from dataclasses import dataclass
from functools import lru_cache
from html import escape
from pathlib import Path
from string import Template

ASSETS = Path(__file__).resolve().parents[1] / "templates" / "email"


@dataclass(frozen=True)
class InlineImage:
    cid: str
    filename: str
    subtype: str
    data: bytes


@lru_cache(maxsize=1)
def welcome_assets():
    template = Template((ASSETS / "student_welcome.html").read_text(encoding="utf-8"))
    images = tuple(
        InlineImage(f"{Path(filename).stem}@service-learning", filename, subtype,
                    (ASSETS / filename).read_bytes())
        for filename, subtype in (("treda-logo.png", "png"), ("conversation.jpg", "jpeg"))
    )
    return template, images


def student_welcome(*, student_name, student_id, course_name, email, verification_link, portal_link):
    template, images = welcome_assets()
    course = (course_name or "").strip()
    details = [
        ("Student Name", student_name),
        ("Student ID", student_id or "Pending assignment"),
        ("Enrolled Course", course or "Pending assignment"),
        ("Registered Email", email),
    ]
    rows = "\n".join(
        f'<tr><th scope="row" width="40%" align="left" valign="top" '
        f'style="padding:4px 8px 4px 0;color:#615440">{label}</th>'
        f'<td style="padding:4px 0;word-break:break-word">{escape(value)}</td></tr>'
        for label, value in details
    )
    pending = "Your student account has been created."
    html = template.substitute(
        student_name=escape(student_name),
        registration=f"You have successfully registered for <strong>{escape(course)}</strong>." if course else pending,
        rows=rows, verification_link=escape(verification_link), portal_link=escape(portal_link),
    )
    registration = f"You have successfully registered for {course}." if course else pending
    lines = "\n".join(f"{label}: {value}" for label, value in details)
    text = f"""Dear {student_name},

Welcome to Service Learning! We are delighted to have you join our learning community.

{registration} We look forward to supporting you throughout your learning journey.

{lines}

Verify your email and set your password to activate your student account:
{verification_link}

Student Portal: {portal_link}

Thank you for choosing Service Learning. Make the most of this opportunity, stay curious, participate actively, and give your best throughout the programme.

Wishing you a successful and enriching learning journey!

Warm regards,
Service Learning Team
"""
    return text, html, images
