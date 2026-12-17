from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class LoginPageCMS(Base):
    __tablename__ = "login_page_cms"
    __table_args__ = (CheckConstraint("id = 1", name="ck_login_page_cms_singleton"),)

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    draft: Mapped[dict | None] = mapped_column(JSON)
    published: Mapped[dict | None] = mapped_column(JSON)
    revision: Mapped[int] = mapped_column(default=0)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
