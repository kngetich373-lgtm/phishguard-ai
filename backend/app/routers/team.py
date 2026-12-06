from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import User, Team, RefreshToken
from app.schemas import TeamOut, UserCreate, Token, UserOut
from app.auth import hash_password
from app.services.auth_sessions import issue_session

router = APIRouter(prefix="/api/team", tags=["team"])


@router.get("/me", response_model=TeamOut)
async def my_team(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if not current_user.team_id:
        raise HTTPException(status_code=404, detail="You are not part of a team yet")
    result = await db.execute(select(Team).where(Team.id == current_user.team_id))
    team = result.scalar_one()
    await db.refresh(team, attribute_names=["members"])
    return team


@router.post("/invite", response_model=Token)
async def invite_member(
    payload: UserCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="You must belong to a team to invite members")
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Only team administrators can invite members")

    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="An account with that email already exists")

    new_member = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        team_id=current_user.team_id,
        is_admin=False,
    )
    db.add(new_member)
    await db.commit()
    await db.refresh(new_member)

    tokens = await issue_session(db, new_member)
    return Token(**tokens, user=UserOut.model_validate(new_member))


@router.delete("/members/{member_id}", status_code=204)
async def remove_member(
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="You must belong to a team to manage members")
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Only team administrators can remove members")
    if member_id == current_user.id:
        raise HTTPException(status_code=400, detail="Administrators cannot remove themselves")

    result = await db.execute(
        select(User).where(
            User.id == member_id,
            User.team_id == current_user.team_id,
        )
    )
    member = result.scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=404, detail="Team member not found")

    # Incrementing token_version invalidates every existing access token.
    # Revoke refresh tokens as well so the removed account cannot renew a session.
    member.team_id = None
    member.token_version += 1
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.owner_id == member.id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await db.commit()
