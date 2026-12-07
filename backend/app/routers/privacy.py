"""Privacy controls for exporting and deleting an authenticated user's data."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, verify_password
from app.database import get_db
from app.models import (
    Alert, ApiKey, OneTimeToken, RefreshToken, RevokedAccessToken,
    Scan, Team, User,
)
from app.schemas import AccountDeletionRequest, MessageResponse
from app.services.mfa import decrypt_secret, matching_totp_counter

router = APIRouter(prefix="/api/privacy", tags=["privacy"])


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _reasons(raw: str | None) -> list:
    try:
        value = json.loads(raw or "[]")
    except (TypeError, json.JSONDecodeError):
        return []
    return value if isinstance(value, list) else []


@router.get("/export")
async def export_personal_data(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export profile, owned scans, owned alerts, and non-secret API-key metadata."""
    scans_result = await db.execute(
        select(Scan).where(Scan.owner_id == current_user.id).order_by(Scan.created_at.asc())
    )
    scans = scans_result.scalars().all()

    scan_ids = select(Scan.id).where(Scan.owner_id == current_user.id)
    alerts_result = await db.execute(
        select(Alert)
        .where((Alert.owner_id == current_user.id) | Alert.scan_id.in_(scan_ids))
        .order_by(Alert.created_at.asc())
    )
    alerts = alerts_result.scalars().all()

    keys_result = await db.execute(
        select(ApiKey).where(ApiKey.owner_id == current_user.id).order_by(ApiKey.created_at.asc())
    )
    keys = keys_result.scalars().all()

    payload = {
        "export_version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "created_at": _iso(current_user.created_at),
            "team_id": current_user.team_id,
            "team_role": current_user.team_role,
        },
        "scans": [
            {
                "id": scan.id,
                "type": scan.scan_type.value,
                "input": scan.input_value,
                "verdict": scan.verdict.value,
                "risk_score": scan.risk_score,
                "reasons": _reasons(scan.reasons_json),
                "created_at": _iso(scan.created_at),
            }
            for scan in scans
        ],
        "alerts": [
            {
                "id": alert.id,
                "title": alert.title,
                "message": alert.message,
                "severity": alert.severity.value,
                "read": alert.read,
                "created_at": _iso(alert.created_at),
            }
            for alert in alerts
        ],
        "api_keys": [
            {
                "id": key.id,
                "prefix": key.key_prefix,
                "label": key.label,
                "active": key.active,
                "created_at": _iso(key.created_at),
            }
            for key in keys
        ],
    }
    return JSONResponse(
        content=payload,
        headers={
            "Cache-Control": "private, no-store",
            "Content-Disposition": 'attachment; filename="phishguard-personal-data.json"',
        },
    )


@router.delete("/scans", response_model=MessageResponse)
async def delete_personal_scan_history(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete only scans owned by this user and alerts attached to those scans."""
    owned_scan_ids = select(Scan.id).where(Scan.owner_id == current_user.id)
    await db.execute(
        delete(Alert).where(
            (Alert.owner_id == current_user.id) | Alert.scan_id.in_(owned_scan_ids)
        )
    )
    result = await db.execute(delete(Scan).where(Scan.owner_id == current_user.id))
    deleted = max(result.rowcount or 0, 0)
    await db.commit()
    return MessageResponse(
        message=f"Deleted {deleted} personal scan records and associated alerts"
    )


@router.delete("/account", response_model=MessageResponse)
async def delete_personal_account(
    payload: AccountDeletionRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Permanently delete the authenticated account after fresh password/MFA proof.

    A team owner must transfer ownership to an existing team member. A sole-member
    team is removed together with its team-scoped scans when its owner departs.
    """
    user_result = await db.execute(
        select(User).where(User.id == current_user.id).with_for_update()
    )
    user = user_result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Reauthentication failed")

    if user.mfa_enabled:
        if not payload.mfa_code or not user.mfa_secret_encrypted:
            raise HTTPException(status_code=401, detail="A valid MFA code is required")
        try:
            secret = decrypt_secret(user.mfa_secret_encrypted)
        except ValueError:
            raise HTTPException(status_code=401, detail="MFA verification is unavailable") from None
        counter = matching_totp_counter(secret, payload.mfa_code)
        if counter is None:
            raise HTTPException(status_code=401, detail="Reauthentication failed")
        claimed = await db.execute(
            update(User)
            .where(
                User.id == user.id,
                User.mfa_enabled.is_(True),
                User.mfa_secret_encrypted == user.mfa_secret_encrypted,
                (User.mfa_last_counter.is_(None) | (User.mfa_last_counter < counter)),
            )
            .values(mfa_last_counter=counter)
        )
        if claimed.rowcount != 1:
            raise HTTPException(status_code=401, detail="Reauthentication failed")
    elif payload.mfa_code is not None:
        raise HTTPException(status_code=400, detail="MFA is not enabled on this account")

    team_to_remove = None
    if user.team_id:
        team_result = await db.execute(
            select(Team).where(Team.id == user.team_id).with_for_update()
        )
        team = team_result.scalar_one_or_none()
        is_team_owner = user.team_role == "owner" or (user.team_role is None and user.is_admin)
        if team is not None and is_team_owner:
            member_result = await db.execute(
                select(User).where(
                    User.team_id == team.id,
                    User.id != user.id,
                ).order_by(User.created_at.asc())
            )
            members = member_result.scalars().all()
            if members:
                if not payload.transfer_team_to_user_id:
                    raise HTTPException(
                        status_code=409,
                        detail="Transfer team ownership to an existing member before deleting this account",
                    )
                successor = next(
                    (member for member in members if member.id == payload.transfer_team_to_user_id),
                    None,
                )
                if successor is None:
                    raise HTTPException(
                        status_code=400,
                        detail="Ownership successor must be an existing member of your team",
                    )
                successor.team_role = "owner"
                successor.is_admin = True
            else:
                if payload.transfer_team_to_user_id:
                    raise HTTPException(
                        status_code=400,
                        detail="This team has no other member to receive ownership",
                    )
                team_to_remove = team
                team_scan_ids = select(Scan.id).where(Scan.team_id == team.id)
                await db.execute(
                    delete(Alert).where(
                        (Alert.owner_id == user.id) | Alert.scan_id.in_(team_scan_ids)
                    )
                )
                await db.execute(delete(Scan).where(Scan.team_id == team.id))
        elif payload.transfer_team_to_user_id:
            raise HTTPException(
                status_code=400,
                detail="Only a team owner can transfer team ownership",
            )

    # Scans scoped to a surviving team are team records, not personal records.
    # Detach their creator before deleting the user so the team retains its history.
    await db.execute(
        update(Scan)
        .where(Scan.owner_id == user.id, Scan.team_id.is_not(None))
        .values(owner_id=None)
    )
    personal_scan_ids = select(Scan.id).where(
        Scan.owner_id == user.id,
        Scan.team_id.is_(None),
    )
    await db.execute(
        delete(Alert).where(
            (Alert.owner_id == user.id) | Alert.scan_id.in_(personal_scan_ids)
        )
    )
    await db.execute(
        delete(Scan).where(Scan.owner_id == user.id, Scan.team_id.is_(None))
    )
    await db.execute(delete(ApiKey).where(ApiKey.owner_id == user.id))
    await db.execute(delete(OneTimeToken).where(OneTimeToken.owner_id == user.id))
    await db.execute(delete(RefreshToken).where(RefreshToken.owner_id == user.id))
    await db.execute(delete(RevokedAccessToken).where(RevokedAccessToken.owner_id == user.id))
    await db.delete(user)
    if team_to_remove is not None:
        await db.delete(team_to_remove)
    await db.commit()
    return MessageResponse(message="Account permanently deleted")
