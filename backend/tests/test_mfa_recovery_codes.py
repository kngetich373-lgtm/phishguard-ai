import hashlib
import unittest
from datetime import datetime, timezone

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.database import Base
from app.models import MfaRecoveryCode, User
from app.routers.auth import _consume_recovery_code
from app.schemas import UserLogin


class MfaRecoveryCodeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def test_recovery_code_is_hashed_and_single_use(self):
        raw = "A1B2C3D4E5F6"
        async with self.sessions() as db:
            user = User(email="mfa@example.test", hashed_password="hash", mfa_enabled=True)
            db.add(user)
            await db.flush()
            row = MfaRecoveryCode(
                owner_id=user.id,
                code_hash=hashlib.sha256(raw.encode("ascii")).hexdigest(),
            )
            db.add(row)
            await db.commit()

            self.assertTrue(await _consume_recovery_code(db, user, raw.lower()))
            self.assertFalse(await _consume_recovery_code(db, user, raw))
            stored = (await db.execute(select(MfaRecoveryCode))).scalar_one()
            self.assertIsNotNone(stored.used_at)
            self.assertNotEqual(stored.code_hash, raw)

    async def test_wrong_recovery_code_does_not_consume_any_code(self):
        raw = "A1B2C3D4E5F6"
        async with self.sessions() as db:
            user = User(email="wrong@example.test", hashed_password="hash", mfa_enabled=True)
            db.add(user)
            await db.flush()
            db.add(MfaRecoveryCode(
                owner_id=user.id,
                code_hash=hashlib.sha256(raw.encode("ascii")).hexdigest(),
            ))
            await db.commit()

            self.assertFalse(await _consume_recovery_code(db, user, "000000000000"))
            row = (await db.execute(select(MfaRecoveryCode))).scalar_one()
            self.assertIsNone(row.used_at)

    async def test_login_schema_accepts_totp_and_recovery_code(self):
        base = {"email": "login@example.test", "password": "correct horse battery"}
        self.assertEqual(UserLogin(**base, mfa_code="123456").mfa_code, "123456")
        self.assertEqual(UserLogin(**base, mfa_code="A1B2C3D4E5F6").mfa_code, "A1B2C3D4E5F6")
        with self.assertRaises(ValidationError):
            UserLogin(**base, mfa_code="not-a-valid-code")


if __name__ == "__main__":
    unittest.main()
