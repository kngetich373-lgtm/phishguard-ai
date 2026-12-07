import unittest

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.auth import hash_password
from app.database import Base
from app.models import (
    Alert, ApiKey, OneTimeToken, RefreshToken, RevokedAccessToken,
    Scan, ScanType, Team, User, Verdict,
)
from app.routers.privacy import delete_personal_account
from app.schemas import AccountDeletionRequest
from app.services.mfa import encrypt_secret, totp_code


class AccountDeletionTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _count(self, db, model):
        return (await db.execute(select(func.count()).select_from(model))).scalar_one()

    async def _user(self, db, email="owner@example.test", **kwargs):
        user = User(
            email=email,
            hashed_password=hash_password("correct-horse-battery"),
            full_name="Test User",
            **kwargs,
        )
        db.add(user)
        await db.flush()
        return user

    async def test_wrong_password_does_not_delete_account_or_data(self):
        async with self.sessions() as db:
            user = await self._user(db)
            db.add(Scan(
                scan_type=ScanType.URL, input_value="https://private.example",
                verdict=Verdict.SAFE, risk_score=0, reasons_json="[]", owner_id=user.id,
            ))
            await db.commit()
            with self.assertRaises(HTTPException) as raised:
                await delete_personal_account(
                    AccountDeletionRequest(password="wrong-password"), db, user
                )
            self.assertEqual(raised.exception.status_code, 401)
            self.assertEqual(await self._count(db, User), 1)
            self.assertEqual(await self._count(db, Scan), 1)

    async def test_mfa_is_required_when_enabled_and_valid_code_allows_deletion(self):
        async with self.sessions() as db:
            user = await self._user(db, mfa_enabled=True)
            secret = "JBSWY3DPEHPK3PXP"
            user.mfa_secret_encrypted = encrypt_secret(secret)
            await db.commit()
            with self.assertRaises(HTTPException) as raised:
                await delete_personal_account(
                    AccountDeletionRequest(password="correct-horse-battery"), db, user
                )
            self.assertEqual(raised.exception.status_code, 401)
            result = await delete_personal_account(
                AccountDeletionRequest(
                    password="correct-horse-battery", mfa_code=totp_code(secret)
                ),
                db,
                user,
            )
            self.assertEqual(result.message, "Account permanently deleted")
            self.assertEqual(await self._count(db, User), 0)

    async def test_team_owner_must_transfer_ownership_and_successor_is_promoted(self):
        async with self.sessions() as db:
            team = Team(name="Research team")
            db.add(team)
            await db.flush()
            owner = await self._user(db, team_id=team.id, team_role="owner", is_admin=True)
            member = await self._user(
                db, email="member@example.test", team_id=team.id, team_role="analyst"
            )
            await db.commit()
            with self.assertRaises(HTTPException) as raised:
                await delete_personal_account(
                    AccountDeletionRequest(password="correct-horse-battery"), db, owner
                )
            self.assertEqual(raised.exception.status_code, 409)
            self.assertEqual(await self._count(db, User), 2)
            result = await delete_personal_account(
                AccountDeletionRequest(
                    password="correct-horse-battery",
                    transfer_team_to_user_id=member.id,
                ),
                db,
                owner,
            )
            self.assertEqual(result.message, "Account permanently deleted")
            successor = (await db.execute(select(User).where(User.id == member.id))).scalar_one()
            self.assertEqual(successor.team_role, "owner")
            self.assertTrue(successor.is_admin)
            self.assertEqual(await self._count(db, Team), 1)

    async def test_sole_owner_deletion_removes_empty_team_and_team_scans(self):
        async with self.sessions() as db:
            team = Team(name="Solo team")
            db.add(team)
            await db.flush()
            owner = await self._user(db, team_id=team.id, team_role="owner", is_admin=True)
            scan = Scan(
                scan_type=ScanType.URL, input_value="https://team.example",
                verdict=Verdict.SUSPICIOUS, risk_score=30, reasons_json="[]",
                owner_id=owner.id, team_id=team.id,
            )
            db.add(scan)
            await db.flush()
            db.add(Alert(
                title="Team alert", message="alert", severity=Verdict.SUSPICIOUS,
                scan_id=scan.id, owner_id=owner.id,
            ))
            await db.commit()
            await delete_personal_account(
                AccountDeletionRequest(password="correct-horse-battery"), db, owner
            )
            self.assertEqual(await self._count(db, User), 0)
            self.assertEqual(await self._count(db, Team), 0)
            self.assertEqual(await self._count(db, Scan), 0)
            self.assertEqual(await self._count(db, Alert), 0)

    async def test_deletion_revokes_credentials_and_preserves_other_users_records(self):
        async with self.sessions() as db:
            user = await self._user(db)
            other = await self._user(db, email="other@example.test")
            own_scan = Scan(
                scan_type=ScanType.URL, input_value="https://mine.example",
                verdict=Verdict.SAFE, risk_score=0, reasons_json="[]", owner_id=user.id,
            )
            other_scan = Scan(
                scan_type=ScanType.URL, input_value="https://theirs.example",
                verdict=Verdict.SAFE, risk_score=0, reasons_json="[]", owner_id=other.id,
            )
            db.add_all([own_scan, other_scan])
            await db.flush()
            db.add_all([
                Alert(title="Mine", message="mine", severity=Verdict.SAFE,
                      scan_id=own_scan.id, owner_id=user.id),
                Alert(title="Theirs", message="theirs", severity=Verdict.SAFE,
                      scan_id=other_scan.id, owner_id=other.id),
                ApiKey(key="secret-key", key_hash="a" * 64, owner_id=user.id),
                RefreshToken(token_hash="b" * 64, family_id="family", owner_id=user.id,
                             expires_at=__import__("datetime").datetime(2099, 1, 1),
                             created_at=__import__("datetime").datetime(2026, 1, 1)),
                RevokedAccessToken(token_hash="c" * 64, owner_id=user.id,
                                   expires_at=__import__("datetime").datetime(2099, 1, 1),
                                   created_at=__import__("datetime").datetime(2026, 1, 1)),
                OneTimeToken(token_hash="d" * 64, purpose="password_reset", owner_id=user.id,
                             expires_at=__import__("datetime").datetime(2099, 1, 1),
                             created_at=__import__("datetime").datetime(2026, 1, 1)),
            ])
            await db.commit()
            await delete_personal_account(
                AccountDeletionRequest(password="correct-horse-battery"), db, user
            )
            self.assertEqual(await self._count(db, User), 1)
            self.assertEqual(await self._count(db, Scan), 1)
            self.assertEqual(await self._count(db, Alert), 1)
            self.assertEqual(await self._count(db, ApiKey), 0)
            self.assertEqual(await self._count(db, RefreshToken), 0)
            self.assertEqual(await self._count(db, RevokedAccessToken), 0)
            self.assertEqual(await self._count(db, OneTimeToken), 0)
            remaining = (await db.execute(select(Scan))).scalar_one()
            self.assertEqual(remaining.owner_id, other.id)


    async def test_team_scans_are_preserved_and_anonymized_after_owner_transfer(self):
        async with self.sessions() as db:
            team = Team(name="Shared records")
            db.add(team)
            await db.flush()
            owner = await self._user(db, team_id=team.id, team_role="owner", is_admin=True)
            member = await self._user(
                db, email="analyst@example.test", team_id=team.id, team_role="analyst"
            )
            scan = Scan(
                scan_type=ScanType.URL, input_value="https://shared.example",
                verdict=Verdict.SUSPICIOUS, risk_score=35, reasons_json="[]",
                owner_id=owner.id, team_id=team.id,
            )
            db.add(scan)
            await db.flush()
            db.add(Alert(
                title="Shared alert", message="team-visible", severity=Verdict.SUSPICIOUS,
                scan_id=scan.id, owner_id=member.id,
            ))
            await db.commit()
            await delete_personal_account(
                AccountDeletionRequest(
                    password="correct-horse-battery",
                    transfer_team_to_user_id=member.id,
                ),
                db,
                owner,
            )
            retained_scan = (await db.execute(select(Scan))).scalar_one()
            retained_alert = (await db.execute(select(Alert))).scalar_one()
            self.assertIsNone(retained_scan.owner_id)
            self.assertEqual(retained_scan.team_id, team.id)
            self.assertEqual(retained_alert.owner_id, member.id)
            self.assertEqual(retained_alert.scan_id, retained_scan.id)



if __name__ == "__main__":
    unittest.main()
