from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip
from app.core.config import Settings, get_settings
from app.core.security import (
    constant_time_compare,
    generate_opaque_token,
    normalize_dt,
    set_session_cookies,
    utc_now,
)
from app.db.session import get_db
from app.schemas.auth import AuthSuccessResponse, GoogleCallbackRequest
from app.services.auth_service import (
    build_user_profile,
    create_user_session,
    find_or_create_google_community_user,
)
from app.services.oauth_service import (
    GoogleOAuthService,
    OAuthConfigurationError,
    OAuthExchangeError,
)

router = APIRouter(prefix="/auth/google", tags=["Google OAuth"])

OAUTH_STATE_COOKIE = "treda_oauth_state"


@router.get("/login")
def initiate_google_oauth(settings: Settings = Depends(get_settings), inline: bool = False):
    oauth_service = GoogleOAuthService(settings)
    try:
        state = generate_opaque_token(24)
        auth_url = oauth_service.build_authorization_url(state=state)
    except OAuthConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Google sign-in is unavailable.") from exc

    redirect = (JSONResponse({"url": auth_url}) if inline else
                RedirectResponse(url=auth_url, status_code=status.HTTP_302_FOUND))
    redirect.headers["Cache-Control"] = "no-store"
    redirect.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state,
        httponly=True,
        secure=settings.COOKIE_SECURE or settings.is_production,
        samesite=settings.COOKIE_SAMESITE.lower(),
        domain=settings.effective_cookie_domain,
        max_age=600,
        path="/",
    )
    return redirect


@router.post("/callback", response_model=AuthSuccessResponse)
async def google_oauth_callback(
    payload: GoogleCallbackRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    cookie_state = request.cookies.get(OAUTH_STATE_COOKIE)
    if not cookie_state or not payload.state or not constant_time_compare(cookie_state, payload.state):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired OAuth state parameter.",
        )

    oauth_service = GoogleOAuthService(settings)
    try:
        userinfo = await oauth_service.exchange_code_for_userinfo(payload.code)
    except OAuthConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except OAuthExchangeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    google_sub = str(userinfo.get("sub", "")).strip()
    email = str(userinfo.get("email", "")).strip()
    if not google_sub or not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google profile did not include required identity fields.",
        )

    user = find_or_create_google_community_user(
        db,
        google_sub=google_sub,
        email=email,
        full_name=str(userinfo.get("name", "")).strip(),
        email_verified_by_google=bool(userinfo.get("email_verified", False)),
        avatar_url=userinfo.get("picture"),
        ip_address=get_client_ip(request),
    )

    raw_session, raw_csrf, session_obj = create_user_session(
        db,
        user=user,
        remember_me=False,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        settings=settings,
    )
    db.commit()

    response.delete_cookie(OAUTH_STATE_COOKIE, domain=settings.effective_cookie_domain, path="/")
    set_session_cookies(
        response,
        session_token=raw_session,
        csrf_token=raw_csrf,
        role=user.role,
        remember_me=False,
        settings=settings,
    )
    return AuthSuccessResponse(
        success=True,
        message="Google authentication successful.",
        user=build_user_profile(user),
        csrfToken=raw_csrf,
        expiresIn=int((normalize_dt(session_obj.expires_at) - utc_now()).total_seconds()),
    )
