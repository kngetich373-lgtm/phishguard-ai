"""Retention cleanup for scan and authentication records."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Alert, OneTimeToken, RefreshToken, RevokedAccessToken, Scan


async def purge_expired_data(
    db: AsyncSession,
    retention_days: int,
    now: datetime | None = None,
) -> dict[str, int]:
    """Purge records older than the configured policy; zero disables scan purging."""
    if retention_days < 0:
        raise ValueError("retention_days cannot be negative")
    current = now or datetime.now(timezone.utc).replace(tzinfo=None)
    if current.tzinfo is not None:
        current = current.astimezone(timezone.utc).replace(tzinfo=None)

    counts = {"scans": 0, "alerts": 0, "one_time_tokens": 0,
              "refresh_tokens": 0, "revoked_access_tokens": 0}

    if retention_days > 0:
        cutoff = current - timedelta(days=retention_days)
        expired_scan_ids = select(Scan.id).where(Scan.created_at < cutoff)
        alert_result = await db.execute(
            delete(Alert).where(
                (Alert.created_at < cutoff) | Alert.scan_id.in_(expired_scan_ids)
            )
        )
        counts["alerts"] = max(alert_result.rowcount or 0, 0)
        scan_result = await db.execute(delete(Scan).where(Scan.created_at < cutoff))
        counts["scans"] = max(scan_result.rowcount or 0, 0)

    token_result = await db.execute(
        delete(OneTimeToken).where(OneTimeToken.expires_at < current)
    )
    counts["one_time_tokens"] = max(token_result.rowcount or 0, 0)
    refresh_result = await db.execute(
        delete(RefreshToken).where(
            (RefreshToken.expires_at < current) | RefreshToken.revoked_at.is_not(None)
        )
    )
    counts["refresh_tokens"] = max(refresh_result.rowcount or 0, 0)
    revoked_result = await db.execute(
        delete(RevokedAccessToken).where(RevokedAccessToken.expires_at < current)
    )
    counts["revoked_access_tokens"] = max(revoked_result.rowcount or 0, 0)

    await db.commit()
    return counts
