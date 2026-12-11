import unittest
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.database import Base
from app.models import (
    Alert, OneTimeToken, RefreshToken, RevokedAccessToken,
    Scan, ScanType, User, Verdict,
)
from app.services.data_retention import purge_expired_data


class DataRetentionTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)
        self.now = datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc).replace(tzinfo=None)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _count(self, session, model):
        return (await session.execute(select(func.count()).select_from(model))).scalar_one()

    async def test_retention_purges_old_scans_and_related_alerts_only(self):
        async with self.sessions() as db:
            user = User(email="retention@example.test", hashed_password="hash")
            db.add(user)
            await db.flush()
            old_scan = Scan(
                scan_type=ScanType.URL, input_value="https://old.example",
                verdict=Verdict.SUSPICIOUS, risk_score=20,
                reasons_json="[]", owner_id=user.id,
                created_at=self.now - timedelta(days=40),
            )
            recent_scan = Scan(
                scan_type=ScanType.URL, input_value="https://new.example",
                verdict=Verdict.SAFE, risk_score=0,
                reasons_json="[]", owner_id=user.id,
                created_at=self.now - timedelta(days=2),
            )
            db.add_all([old_scan, recent_scan])
            await db.flush()
            db.add_all([
                Alert(title="Old", message="old", severity=Verdict.SUSPICIOUS,
                      scan_id=old_scan.id, owner_id=user.id,
                      created_at=self.now - timedelta(days=40)),
                Alert(title="New", message="new", severity=Verdict.SAFE,
                      scan_id=recent_scan.id, owner_id=user.id,
                      created_at=self.now - timedelta(days=2)),
            ])
            await db.commit()

            counts = await purge_expired_data(db, 30, self.now)
            self.assertEqual(counts["scans"], 1)
            self.assertEqual(counts["alerts"], 1)
            self.assertEqual(await self._count(db, Scan), 1)
            self.assertEqual(await self._count(db, Alert), 1)

    async def test_zero_scan_retention_disables_scan_deletion(self):
        async with self.sessions() as db:
            user = User(email="keep@example.test", hashed_password="hash")
            db.add(user)
            await db.flush()
            db.add(Scan(
                scan_type=ScanType.URL, input_value="https://keep.example",
                verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
                owner_id=user.id, created_at=self.now - timedelta(days=500),
            ))
            await db.commit()
            counts = await purge_expired_data(db, 0, self.now)
            self.assertEqual(counts["scans"], 0)
            self.assertEqual(await self._count(db, Scan), 1)

    async def test_expired_authentication_records_are_cleaned_even_when_scan_retention_disabled(self):
        async with self.sessions() as db:
            user = User(email="tokens@example.test", hashed_password="hash")
            db.add(user)
            await db.flush()
            expired = self.now - timedelta(days=1)
            db.add_all([
                OneTimeToken(token_hash="a" * 64, purpose="password_reset",
                             owner_id=user.id, expires_at=expired, created_at=expired),
                RefreshToken(token_hash="b" * 64, family_id="family",
                             owner_id=user.id, expires_at=expired, created_at=expired),
                RevokedAccessToken(token_hash="c" * 64, owner_id=user.id,
                                   expires_at=expired, created_at=expired),
            ])
            await db.commit()
            counts = await purge_expired_data(db, 0, self.now)
            self.assertEqual(counts["one_time_tokens"], 1)
            self.assertEqual(counts["refresh_tokens"], 1)
            self.assertEqual(counts["revoked_access_tokens"], 1)


if __name__ == "__main__":
    unittest.main()
