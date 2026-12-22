from datetime import datetime, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, has_team_admin_role
from app.database import get_db
from app.models import User, Team, RefreshToken
from app.schemas import TeamOut, TeamInviteRequest, TeamInviteAcceptRequest, TeamRoleUpdate, TeamOwnershipTransferRequest, MessageResponse, Token, UserOut
from app.auth import hash_password
from app.config import get_settings
from app.services.email_delivery import deliver_account_email
from app.services.auth_sessions import create_one_time_token, consume_one_time_token
from app.services.auth_sessions import issue_session
from app.services.subscriptions import get_plan_for_user

router = APIRouter(prefix="/api/team", tags=["team"])
settings = get_settings()


@router.get("/me", response_model=TeamOut)
async def my_team(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if not current_user.team_id:
        raise HTTPException(status_code=404, detail="You are not part of a team yet")
    result = await db.execute(select(Team).where(Team.id == current_user.team_id))
    team = result.scalar_one()
    await db.refresh(team, attribute_names=["members"])
    return team


@router.post("/invite", response_model=MessageResponse)
async def invite_member(
    payload: TeamInviteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="You must belong to a team to invite members")
    if not has_team_admin_role(current_user):
        raise HTTPException(status_code=403, detail="Only team administrators can invite members")

    plan = await get_plan_for_user(db, current_user)
    seat_limit = int(plan["limits"].get("team_seats", 1))
    member_count_result = await db.execute(
        select(func.count(User.id)).where(User.team_id == current_user.team_id)
    )
    member_count = int(member_count_result.scalar_one() or 0)
    if member_count >= seat_limit:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "team_seat_limit_reached",
                "message": f"Your {plan['name']} plan includes {seat_limit} team seat(s). Upgrade to invite more members.",
                "plan_id": plan["id"],
                "seat_limit": seat_limit,
                "upgrade_url": "/pricing",
            },
        )

    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="An account with that email already exists")

    # The inviter never chooses or receives the invitee's password or session.
    # A random unusable password is replaced only after the recipient proves
    # possession of the email invitation token.
    pending_member = User(
        email=payload.email,
        hashed_password=hash_password(secrets.token_urlsafe(48)),
        full_name=payload.full_name,
        team_id=current_user.team_id,
        is_admin=False,
        team_role="analyst",
        is_email_verified=False,
    )
    db.add(pending_member)
    await db.commit()
    await db.refresh(pending_member)

    token = await create_one_time_token(db, pending_member, "team_invitation")
    link = f"{settings.frontend_url.rstrip('/')}/accept-team-invite?token={token}"
    await deliver_account_email(
        pending_member.email,
        "Your PhishGuard AI team invitation",
        f"Accept your team invitation and create your password using this link: {link}",
    )
    return MessageResponse(message="Invitation sent if the email can be delivered")


@router.post("/invite/accept", response_model=Token)
async def accept_invitation(
    payload: TeamInviteAcceptRequest,
    db: AsyncSession = Depends(get_db),
):
    member = await consume_one_time_token(db, payload.token, "team_invitation")
    if member.is_email_verified or not member.team_id:
        raise HTTPException(status_code=400, detail="Invalid or expired invitation")
    member.hashed_password = hash_password(payload.password)
    member.is_email_verified = True
    await db.commit()
    tokens = await issue_session(db, member)
    return Token(**tokens, user=UserOut.model_validate(member))


@router.delete("/members/{member_id}", status_code=204)
async def remove_member(
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="You must belong to a team to manage members")
    if not has_team_admin_role(current_user):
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
    if member.team_role == "owner":
        raise HTTPException(status_code=403, detail="The team owner cannot be removed")
    if current_user.team_role != "owner" and member.team_role == "admin":
        raise HTTPException(status_code=403, detail="Only the owner can remove another administrator")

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


@router.patch("/members/{member_id}/role", response_model=MessageResponse)
async def update_member_role(
    member_id: str,
    payload: TeamRoleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="You must belong to a team to manage roles")
    if not has_team_admin_role(current_user):
        raise HTTPException(status_code=403, detail="Only team administrators can manage roles")
    if member_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")

    result = await db.execute(
        select(User).where(User.id == member_id, User.team_id == current_user.team_id)
    )
    member = result.scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=404, detail="Team member not found")
    if member.team_role == "owner":
        raise HTTPException(status_code=403, detail="The owner role cannot be changed")
    if current_user.team_role != "owner":
        if member.team_role == "admin" or payload.role == "admin":
            raise HTTPException(status_code=403, detail="Only the owner can grant or change administrator roles")

    member.team_role = payload.role
    member.is_admin = payload.role == "admin"
    member.token_version += 1
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.owner_id == member.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await db.commit()
    return MessageResponse(message="Team role updated; the member must sign in again")


@router.post("/transfer-ownership", response_model=MessageResponse)
async def transfer_team_ownership(
    payload: TeamOwnershipTransferRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Transfer ownership to a verified team member and demote the former owner to admin."""
    if not current_user.team_id or current_user.team_role != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can transfer ownership")
    if payload.new_owner_id == current_user.id:
        raise HTTPException(status_code=400, detail="Choose another team member")

    target_result = await db.execute(
        select(User).where(
            User.id == payload.new_owner_id,
            User.team_id == current_user.team_id,
            User.is_email_verified.is_(True),
            User.team_role != "owner",
        )
    )
    target = target_result.scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="Verified team member not found")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    owner_update = await db.execute(
        update(User)
        .where(User.id == current_user.id, User.team_id == current_user.team_id, User.team_role == "owner")
        .values(
            team_role="admin",
            is_admin=True,
            token_version=User.token_version + 1,
        )
    )
    target_update = await db.execute(
        update(User)
        .where(
            User.id == target.id,
            User.team_id == current_user.team_id,
            User.team_role != "owner",
            User.is_email_verified.is_(True),
        )
        .values(
            team_role="owner",
            is_admin=True,
            token_version=User.token_version + 1,
        )
    )
    if owner_update.rowcount != 1 or target_update.rowcount != 1:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Team ownership changed concurrently; reload and retry")

    await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.owner_id.in_([current_user.id, target.id]),
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await db.commit()
    return MessageResponse(
        message="Team ownership transferred. Both accounts must sign in again."
    )
