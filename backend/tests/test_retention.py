import unittest
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.database import Base
from app.jobs.retention import cleanup_expired_records
from app.models import Alert, Scan, ScanType, User, Verdict


class RetentionCleanupTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _count(self, db, model):
        return (await db.execute(select(func.count()).select_from(model))).scalar_one()

    async def _seed(self, db):
        user = User(email="retention@example.test", hashed_password="hash")
        db.add(user)
        await db.flush()
        expired = Scan(
            scan_type=ScanType.URL, input_value="https://expired.example",
            verdict=Verdict.MALICIOUS, risk_score=90, reasons_json="[]",
            owner_id=user.id, created_at=datetime(2026, 10, 1),
        )
        recent = Scan(
            scan_type=ScanType.URL, input_value="https://recent.example",
            verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
            owner_id=user.id, created_at=datetime(2026, 12, 1),
        )
        db.add_all([expired, recent])
        await db.flush()
        db.add_all([
            Alert(
                title="Expired scan alert", message="linked", severity=Verdict.MALICIOUS,
                scan_id=expired.id, owner_id=user.id,
                created_at=datetime(2026, 12, 1),
            ),
            Alert(
                title="Recent alert", message="keep", severity=Verdict.SAFE,
                scan_id=recent.id, owner_id=user.id,
                created_at=datetime(2026, 12, 1),
            ),
            Alert(
                title="Old standalone alert", message="expired", severity=Verdict.SUSPICIOUS,
                scan_id=None, owner_id=user.id,
                created_at=datetime(2026, 10, 1),
            ),
        ])
        await db.commit()

    async def test_dry_run_reports_expired_records_without_deleting(self):
        async with self.sessions() as db:
            await self._seed(db)
            result = await cleanup_expired_records(
                db, 30, now=datetime(2026, 12, 7, tzinfo=timezone.utc), apply=False
            )
            self.assertTrue(result["enabled"])
            self.assertFalse(result["applied"])
            self.assertEqual(result["scans"], 1)
            self.assertEqual(result["alerts"], 2)
            self.assertEqual(await self._count(db, Scan), 2)
            self.assertEqual(await self._count(db, Alert), 3)

    async def test_apply_deletes_expired_scans_and_linked_or_old_alerts_only(self):
        async with self.sessions() as db:
            await self._seed(db)
            result = await cleanup_expired_records(
                db, 30, now=datetime(2026, 12, 7, tzinfo=timezone.utc), apply=True
            )
            self.assertTrue(result["applied"])
            self.assertEqual(result["scans"], 1)
            self.assertEqual(result["alerts"], 2)
            self.assertEqual(await self._count(db, Scan), 1)
            self.assertEqual(await self._count(db, Alert), 1)
            remaining = (await db.execute(select(Scan))).scalar_one()
            self.assertEqual(remaining.input_value, "https://recent.example")
            alert = (await db.execute(select(Alert))).scalar_one()
            self.assertEqual(alert.title, "Recent alert")

    async def test_zero_days_disables_cleanup(self):
        async with self.sessions() as db:
            await self._seed(db)
            result = await cleanup_expired_records(
                db, 0, now=datetime(2026, 12, 7, tzinfo=timezone.utc), apply=True
            )
            self.assertFalse(result["enabled"])
            self.assertFalse(result["applied"])
            self.assertEqual(await self._count(db, Scan), 2)
            self.assertEqual(await self._count(db, Alert), 3)

    async def test_retention_days_outside_supported_range_are_rejected(self):
        async with self.sessions() as db:
            for days in (-1, 3651):
                with self.assertRaises(ValueError):
                    await cleanup_expired_records(db, days)


if __name__ == "__main__":
    unittest.main()
