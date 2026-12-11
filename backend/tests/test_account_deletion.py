import unittest
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.database import Base
from app.schemas import AccountDeletionRequest
from pydantic import ValidationError
from app.models import (
    Alert, ApiKey, OneTimeToken, RefreshToken, RevokedAccessToken,
    Scan, ScanType, Team, User, Verdict,
)
from app.services.account_deletion import AccountDeletionConflict, delete_account_data


class AccountDeletionTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def count(self, db, model):
        return (await db.execute(select(func.count()).select_from(model))).scalar_one()


    async def test_account_deletion_requires_a_six_digit_totp_when_provided(self):
        payload = AccountDeletionRequest(password="correct horse battery", mfa_code="123456")
        self.assertEqual(payload.mfa_code, "123456")
        with self.assertRaises(ValidationError):
            AccountDeletionRequest(password="correct horse battery", mfa_code="not-a-code")
        with self.assertRaises(ValidationError):
            AccountDeletionRequest(password="x" * 73)

    async def test_account_deletion_removes_personal_records(self):
        async with self.sessions() as db:
            user = User(email="delete@example.test", hashed_password="hash")
            db.add(user)
            await db.flush()
            scan = Scan(scan_type=ScanType.URL, input_value="https://personal.example",
                        verdict=Verdict.SUSPICIOUS, risk_score=20,
                        reasons_json="[]", owner_id=user.id)
            db.add(scan)
            await db.flush()
            db.add_all([
                Alert(title="alert", message="private", severity=Verdict.SUSPICIOUS,
                      scan_id=scan.id, owner_id=user.id),
                ApiKey(key="hash", key_hash="hash", key_prefix="pg_live_x",
                       label="test", owner_id=user.id),
                OneTimeToken(token_hash="a" * 64, purpose="password_reset",
                             owner_id=user.id, expires_at=datetime.now(timezone.utc),
                             created_at=datetime.now(timezone.utc)),
                RefreshToken(token_hash="b" * 64, family_id="family",
                             owner_id=user.id, expires_at=datetime.now(timezone.utc),
                             created_at=datetime.now(timezone.utc)),
                RevokedAccessToken(token_hash="c" * 64, owner_id=user.id,
                                   expires_at=datetime.now(timezone.utc),
                                   created_at=datetime.now(timezone.utc)),
            ])
            await db.commit()

            counts = await delete_account_data(db, user)
            self.assertEqual(counts["scans"], 1)
            self.assertEqual(counts["alerts"], 1)
            self.assertEqual(counts["api_keys"], 1)
            self.assertEqual(await self.count(db, User), 0)
            self.assertEqual(await self.count(db, Scan), 0)
            self.assertEqual(await self.count(db, Alert), 0)

    async def test_team_owner_cannot_delete_account_until_ownership_transferred(self):
        async with self.sessions() as db:
            team = Team(name="Shared team")
            db.add(team)
            await db.flush()
            owner = User(email="owner@example.test", hashed_password="hash",
                         team_id=team.id, team_role="owner")
            member = User(email="member@example.test", hashed_password="hash",
                          team_id=team.id, team_role="analyst")
            db.add_all([owner, member])
            await db.commit()

            with self.assertRaises(AccountDeletionConflict):
                await delete_account_data(db, owner)
            self.assertEqual(await self.count(db, User), 2)
            self.assertEqual(await self.count(db, Team), 1)

    async def test_deleting_sole_team_owner_removes_team_scans_and_team(self):
        async with self.sessions() as db:
            team = Team(name="Solo team")
            db.add(team)
            await db.flush()
            owner = User(email="solo@example.test", hashed_password="hash",
                         team_id=team.id, team_role="owner")
            db.add(owner)
            await db.flush()
            db.add(Scan(scan_type=ScanType.URL, input_value="https://team.example",
                        verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
                        owner_id=owner.id, team_id=team.id))
            await db.commit()

            counts = await delete_account_data(db, owner)
            self.assertEqual(counts["teams"], 1)
            self.assertEqual(await self.count(db, Team), 0)
            self.assertEqual(await self.count(db, Scan), 0)

    async def test_deleting_non_owner_preserves_other_team_members_records(self):
        async with self.sessions() as db:
            team = Team(name="Team")
            db.add(team)
            await db.flush()
            member = User(email="member2@example.test", hashed_password="hash",
                           team_id=team.id, team_role="analyst")
            owner = User(email="owner2@example.test", hashed_password="hash",
                         team_id=team.id, team_role="owner")
            db.add_all([member, owner])
            await db.flush()
            db.add_all([
                Scan(scan_type=ScanType.URL, input_value="https://member.example",
                     verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
                     owner_id=member.id, team_id=team.id),
                Scan(scan_type=ScanType.URL, input_value="https://owner.example",
                     verdict=Verdict.SAFE, risk_score=0, reasons_json="[]",
                     owner_id=owner.id, team_id=team.id),
            ])
            await db.commit()

            counts = await delete_account_data(db, member)
            self.assertEqual(counts["scans"], 1)
            self.assertEqual(await self.count(db, Team), 1)
            self.assertEqual(await self.count(db, Scan), 1)
            remaining = (await db.execute(select(Scan))).scalar_one()
            self.assertEqual(remaining.owner_id, owner.id)


if __name__ == "__main__":
    unittest.main()
