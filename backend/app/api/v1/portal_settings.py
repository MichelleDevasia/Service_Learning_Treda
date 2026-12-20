from typing import Tuple

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StrictBool
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.db.session import get_db
from app.models.portal_settings import PortalSettings

from app.api.deps import require_admin_csrf
from app.models.user import User, UserSession

router = APIRouter(tags=["Portal Settings"])

class VideoWatchPolicyResponse(BaseModel):
    mandatoryFullVideoWatch: bool
    updatedAt: str | None = None


class VideoWatchPolicyUpdate(BaseModel):
    mandatoryFullVideoWatch: StrictBool


def _response(row):
    return VideoWatchPolicyResponse(
        mandatoryFullVideoWatch=row.mandatory_full_video_watch if row else True,
        updatedAt=row.updated_at.isoformat() if row and row.updated_at else None,
    )


@router.get(
    "/portal-settings/video-watch-policy",
    response_model=VideoWatchPolicyResponse,
)
def get_video_watch_policy(db: Session = Depends(get_db)):
    return _response(db.get(PortalSettings, 1))


@router.put(
    "/admin/portal-settings/video-watch-policy",
    response_model=VideoWatchPolicyResponse,
)
def update_video_watch_policy(
    body: VideoWatchPolicyUpdate,
    db: Session = Depends(get_db),
    _session_and_user: Tuple[UserSession, User] = Depends(require_admin_csrf),
):
    """Allow an authenticated administrator to toggle mandatory full-video watching."""
    row = db.get(PortalSettings, 1, with_for_update=True) or PortalSettings(id=1)
    row.mandatory_full_video_watch = body.mandatoryFullVideoWatch
    row.updated_at = utc_now()
    row.updated_by = _session_and_user[1].id
    db.add(row)
    db.commit()
    return _response(row)
