"""Safe, opt-in scan and alert retention cleanup.

Run a report without deleting data:
    python -m app.jobs.retention

Apply the configured policy:
    python -m app.jobs.retention --apply

DATA_RETENTION_DAYS=0 disables cleanup. The CLI defaults to dry-run.
"""
from __future__ import annotations

import argparse
import asyncio
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.models import Alert, Scan


async def cleanup_expired_records(
    db: AsyncSession,
    retention_days: int,
    *,
    now: datetime | None = None,
    apply: bool = False,
) -> dict[str, int | bool | str]:
    """Count expired scans/alerts, optionally deleting them in one transaction."""
    if retention_days < 0 or retention_days > 3650:
        raise ValueError("retention_days must be between 0 and 3650")
    if retention_days == 0:
        return {
            "enabled": False,
            "applied": False,
            "scans": 0,
            "alerts": 0,
            "message": "Data retention is disabled (DATA_RETENTION_DAYS=0)",
        }

    current = now or datetime.now(timezone.utc)
    if current.tzinfo is not None:
        current = current.astimezone(timezone.utc).replace(tzinfo=None)
    cutoff = current - timedelta(days=retention_days)
    expired_scan_ids = select(Scan.id).where(Scan.created_at < cutoff)
    alert_filter = (Alert.created_at < cutoff) | Alert.scan_id.in_(expired_scan_ids)

    scan_count = (
        await db.execute(
            select(func.count()).select_from(Scan).where(Scan.created_at < cutoff)
        )
    ).scalar_one()
    alert_count = (
        await db.execute(
            select(func.count()).select_from(Alert).where(alert_filter)
        )
    ).scalar_one()

    if apply:
        await db.execute(delete(Alert).where(alert_filter))
        await db.execute(delete(Scan).where(Scan.created_at < cutoff))
        await db.commit()

    return {
        "enabled": True,
        "applied": apply,
        "scans": int(scan_count),
        "alerts": int(alert_count),
        "cutoff": cutoff.replace(tzinfo=timezone.utc).isoformat(),
    }


async def _run(apply: bool) -> None:
    settings = get_settings()
    async with AsyncSessionLocal() as db:
        result = await cleanup_expired_records(
            db,
            settings.data_retention_days,
            apply=apply,
        )
    print(json.dumps(result, sort_keys=True))


def main() -> None:
    parser = argparse.ArgumentParser(description="PhishGuard AI data retention cleanup")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="permanently delete expired scans and related alerts (default: dry-run)",
    )
    args = parser.parse_args()
    asyncio.run(_run(args.apply))


if __name__ == "__main__":
    main()
