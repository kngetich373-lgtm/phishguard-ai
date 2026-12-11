from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.services.data_retention import purge_expired_data


async def run(dry_run: bool) -> dict:
    settings = get_settings()
    if settings.scan_retention_days == 0:
        return {"dry_run": dry_run, "retention_days": 0,
                "message": "Scan retention is disabled; authentication-token cleanup only."}
    if dry_run:
        return {"dry_run": True, "retention_days": settings.scan_retention_days,
                "message": "Dry run does not delete records. Re-run with --execute."}
    async with AsyncSessionLocal() as db:
        counts = await purge_expired_data(db, settings.scan_retention_days)
    return {"dry_run": False, "retention_days": settings.scan_retention_days,
            "deleted": counts}


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply PhishGuard data-retention cleanup.")
    parser.add_argument("--execute", action="store_true",
                        help="Actually delete expired records; otherwise show a dry-run summary.")
    args = parser.parse_args()
    print(json.dumps(asyncio.run(run(dry_run=not args.execute)), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
