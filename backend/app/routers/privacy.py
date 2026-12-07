"""Privacy controls for exporting and deleting an authenticated user's data."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import Alert, ApiKey, Scan, User
from app.schemas import MessageResponse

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
