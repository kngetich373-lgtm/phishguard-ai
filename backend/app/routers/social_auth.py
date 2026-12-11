"""Google and GitHub OAuth sign-in for PhishGuard AI."""
import logging
import secrets
from urllib.parse import urlencode

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import hash_password
from app.config import get_settings
from app.database import get_db
from app.models import User
from app.services.auth_sessions import issue_session

settings = get_settings()
logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth/oauth", tags=["social-auth"])
oauth = OAuth()

oauth.register(
    name="google",
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_id=settings.google_oauth_client_id or None,
    client_secret=settings.google_oauth_client_secret or None,
    client_kwargs={"scope": "openid email profile"},
)
oauth.register(
    name="github",
    client_id=settings.github_oauth_client_id or None,
    client_secret=settings.github_oauth_client_secret or None,
    authorize_url="https://github.com/login/oauth/authorize",
    access_token_url="https://github.com/login/oauth/access_token",
    api_base_url="https://api.github.com/",
    client_kwargs={"scope": "read:user user:email"},
)

PROVIDERS = {
    "google": {
        "client_id": settings.google_oauth_client_id,
        "client_secret": settings.google_oauth_client_secret,
        "redirect_uri": settings.google_oauth_redirect_uri,
    },
    "github": {
        "client_id": settings.github_oauth_client_id,
        "client_secret": settings.github_oauth_client_secret,
        "redirect_uri": settings.github_oauth_redirect_uri,
    },
}


def _provider_configured(provider: str) -> bool:
    config = PROVIDERS[provider]
    return bool(config["client_id"] and config["client_secret"])


@router.get("/providers")
async def oauth_providers():
    return {name: _provider_configured(name) for name in PROVIDERS}


@router.get("/{provider}")
async def begin_oauth(provider: str, request: Request):
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unsupported sign-in provider")
    if not _provider_configured(provider):
        raise HTTPException(status_code=503, detail=f"{provider.title()} sign-in is not configured yet")
    client = getattr(oauth, provider)
    return await client.authorize_redirect(request, PROVIDERS[provider]["redirect_uri"])


async def _google_identity(token: dict) -> tuple[str, str, str]:
    claims = token.get("userinfo") or {}
    email = claims.get("email")
    if not email or claims.get("email_verified") is not True:
        raise HTTPException(status_code=403, detail="Google did not provide a verified email address")
    return email.strip().lower(), claims.get("name") or "", str(claims.get("sub") or "")


async def _github_identity(client, token: dict) -> tuple[str, str, str]:
    profile_response = await client.get("user", token=token)
    profile_response.raise_for_status()
    profile = profile_response.json()
    email = profile.get("email")
    if not email:
        emails_response = await client.get("user/emails", token=token)
        emails_response.raise_for_status()
        verified = [
            item for item in emails_response.json()
            if item.get("verified") is True and item.get("primary") is True
        ]
        if not verified:
            verified = [item for item in emails_response.json() if item.get("verified") is True]
        email = verified[0].get("email") if verified else None
    if not email:
        raise HTTPException(status_code=403, detail="Add and verify an email address in your GitHub account before continuing")
    return email.strip().lower(), profile.get("name") or profile.get("login") or "", str(profile.get("id") or "")


async def _find_or_create_user(db: AsyncSession, email: str, full_name: str) -> User:
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user:
        # Provider identity is accepted only after the provider confirms this email.
        if not user.is_email_verified:
            user.is_email_verified = True
            await db.commit()
            await db.refresh(user)
        return user

    user = User(
        email=email,
        full_name=full_name[:120],
        # Social-only accounts have no usable password; this random value is never disclosed.
        hashed_password=hash_password(secrets.token_hex(32)),
        is_email_verified=True,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if user is None:
            raise
        if not user.is_email_verified:
            user.is_email_verified = True
            await db.commit()
    await db.refresh(user)
    return user


@router.get("/{provider}/callback")
async def oauth_callback(
    provider: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unsupported sign-in provider")
    if not _provider_configured(provider):
        raise HTTPException(status_code=503, detail=f"{provider.title()} sign-in is not configured")
    try:
        client = getattr(oauth, provider)
        token = await client.authorize_access_token(request)
        if provider == "google":
            email, full_name, _subject = await _google_identity(token)
        else:
            email, full_name, _subject = await _github_identity(client, token)
        user = await _find_or_create_user(db, email, full_name)
        tokens = await issue_session(db, user)
        # Fragment values are not sent in HTTP requests or Referer headers; the SPA
        # consumes them once and immediately removes them from browser history.
        fragment = urlencode({
            "access_token": tokens["access_token"],
            "refresh_token": tokens["refresh_token"],
        })
        return RedirectResponse(
            f"{settings.frontend_url.rstrip('/')}/auth/callback#{fragment}",
            status_code=303,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("OAuth sign-in failed for provider=%s", provider)
        return RedirectResponse(
            f"{settings.frontend_url.rstrip('/')}/login?oauth_error=signin_failed",
            status_code=303,
        )
