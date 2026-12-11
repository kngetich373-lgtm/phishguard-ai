"""User-facing privacy export and scan-history deletion endpoints."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, verify_password
from app.database import get_db
from app.models import Alert, ApiKey, Scan, User
from app.schemas import AccountDeletionRequest, MessageResponse
from app.routers.auth import _consume_totp_code
from app.services.account_deletion import AccountDeletionConflict, delete_account_data

router = APIRouter(prefix="/api/privacy", tags=["privacy"])


def _iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


@router.get("/export")
async def export_personal_data(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export account profile, personal scans, and personal alerts as JSON."""
    scan_result = await db.execute(
        select(Scan).where(Scan.owner_id == current_user.id).order_by(Scan.created_at.asc())
    )
    scans = scan_result.scalars().all()
    alert_result = await db.execute(
        select(Alert).where(Alert.owner_id == current_user.id).order_by(Alert.created_at.asc())
    )
    alerts = alert_result.scalars().all()
    key_result = await db.execute(
        select(ApiKey).where(ApiKey.owner_id == current_user.id).order_by(ApiKey.created_at.asc())
    )
    api_keys = key_result.scalars().all()

    return {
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
                "reasons": json.loads(scan.reasons_json or "[]"),
                "created_at": _iso(scan.created_at),
            }
            for scan in scans
        ],
        "api_keys": [
            {
                "id": key.id,
                "prefix": key.key_prefix,
                "label": key.label,
                "active": key.active,
                "created_at": _iso(key.created_at),
            }
            for key in api_keys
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
    }


@router.delete("/scans", response_model=MessageResponse)
async def delete_personal_scan_history(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete scans created by this account and its associated personal alerts."""
    scan_ids = select(Scan.id).where(Scan.owner_id == current_user.id)
    await db.execute(
        delete(Alert).where(
            (Alert.owner_id == current_user.id) | Alert.scan_id.in_(scan_ids)
        )
    )
    result = await db.execute(delete(Scan).where(Scan.owner_id == current_user.id))
    deleted = max(result.rowcount or 0, 0)
    await db.commit()
    return MessageResponse(message=f"Deleted {deleted} personal scan records and associated alerts")



@router.delete("/account", response_model=MessageResponse)
async def delete_account(
    payload: AccountDeletionRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Permanently delete the authenticated account after password/MFA reauthentication."""
    if not verify_password(payload.password, current_user.hashed_password):
        raise HTTPException(status_code=401, detail="Reauthentication failed")
    if current_user.mfa_enabled:
        if not await _consume_totp_code(db, current_user, payload.mfa_code):
            raise HTTPException(status_code=401, detail="A valid, unused MFA code is required")
    try:
        counts = await delete_account_data(db, current_user)
    except AccountDeletionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return MessageResponse(
        message=(
            "Account permanently deleted. Removed "
            f"{counts['scans']} scans, {counts['alerts']} alerts, "
            f"{counts['api_keys']} API keys, and associated authentication records."
        )
    )
