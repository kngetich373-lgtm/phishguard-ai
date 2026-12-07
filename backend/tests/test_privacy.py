import json
import unittest

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.database import Base
from app.models import Alert, ApiKey, Scan, ScanType, User, Verdict
from app.routers.privacy import delete_personal_scan_history, export_personal_data


class PrivacyEndpointTests(unittest.IsolatedAsyncioTestCase):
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
        owner = User(email="privacy-owner@example.test", hashed_password="hash")
        other = User(email="privacy-other@example.test", hashed_password="hash")
        db.add_all([owner, other])
        await db.flush()
        own_scan = Scan(
            scan_type=ScanType.URL, input_value="https://owned.example",
            verdict=Verdict.SUSPICIOUS, risk_score=25, reasons_json='["test reason"]',
            owner_id=owner.id,
        )
        other_scan = Scan(
            scan_type=ScanType.URL, input_value="https://other.example",
            verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
            owner_id=other.id,
        )
        db.add_all([own_scan, other_scan])
        await db.flush()
        db.add_all([
            Alert(title="Own alert", message="owned", severity=Verdict.SUSPICIOUS,
                  scan_id=own_scan.id, owner_id=owner.id),
            Alert(title="Other alert", message="private", severity=Verdict.SAFE,
                  scan_id=other_scan.id, owner_id=other.id),
            ApiKey(key="opaque-secret-value", key_hash="a" * 64, key_prefix="pg_live_",
                   label="Primary", owner_id=owner.id),
        ])
        await db.commit()
        return owner, other

    async def test_export_contains_only_users_data_and_never_api_key_secret(self):
        async with self.sessions() as db:
            owner, _ = await self._seed(db)
            response = await export_personal_data(db, owner)
            payload = json.loads(response.body)
            self.assertEqual(len(payload["scans"]), 1)
            self.assertEqual(payload["scans"][0]["input"], "https://owned.example")
            self.assertEqual(len(payload["alerts"]), 1)
            self.assertEqual(payload["alerts"][0]["title"], "Own alert")
            self.assertEqual(len(payload["api_keys"]), 1)
            self.assertNotIn("key", payload["api_keys"][0])
            self.assertNotIn("opaque-secret-value", response.body.decode())
            self.assertEqual(response.headers["cache-control"], "private, no-store")
            self.assertIn("attachment", response.headers["content-disposition"])

    async def test_scan_deletion_does_not_delete_another_users_records(self):
        async with self.sessions() as db:
            owner, other = await self._seed(db)
            result = await delete_personal_scan_history(db, owner)
            self.assertIn("Deleted 1", result.message)
            self.assertEqual(await self._count(db, Scan), 1)
            self.assertEqual(await self._count(db, Alert), 1)
            remaining_scan = (await db.execute(select(Scan))).scalar_one()
            self.assertEqual(remaining_scan.owner_id, other.id)
            remaining_alert = (await db.execute(select(Alert))).scalar_one()
            self.assertEqual(remaining_alert.owner_id, other.id)


if __name__ == "__main__":
    unittest.main()
