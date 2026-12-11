import os
import secrets
import unittest
from unittest.mock import AsyncMock

os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./social-auth-tests.db")

from fastapi import HTTPException
from app.routers.social_auth import _google_identity, _github_identity, oauth_providers


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self.payload


class SocialAuthIdentityTests(unittest.IsolatedAsyncioTestCase):
    def test_google_requires_verified_email_and_normalizes_address(self):
        email, name, subject = __import__("asyncio").run(_google_identity({
            "userinfo": {
                "email": "Person@Example.com",
                "email_verified": True,
                "name": "Example Person",
                "sub": "google-subject",
            }
        }))
        self.assertEqual(email, "person@example.com")
        self.assertEqual(name, "Example Person")
        self.assertEqual(subject, "google-subject")

    async def test_google_rejects_unverified_email(self):
        with self.assertRaises(HTTPException):
            await _google_identity({"userinfo": {"email": "person@example.com", "email_verified": False}})

    async def test_github_uses_only_verified_primary_email(self):
        client = AsyncMock()
        client.get.side_effect = [
            FakeResponse({"id": 42, "login": "person", "name": "Example Person", "email": "unverified@example.com"}),
            FakeResponse([
                {"email": "unverified@example.com", "verified": False, "primary": True},
                {"email": "verified@example.com", "verified": True, "primary": True},
            ]),
        ]
        email, name, subject = await _github_identity(client, {"access_token": "provider-token"})
        self.assertEqual(email, "verified@example.com")
        self.assertEqual(name, "Example Person")
        self.assertEqual(subject, "42")

    async def test_github_rejects_when_no_verified_email_exists(self):
        client = AsyncMock()
        client.get.side_effect = [
            FakeResponse({"id": 42, "login": "person", "name": "Example Person"}),
            FakeResponse([{"email": "person@example.com", "verified": False, "primary": True}]),
        ]
        with self.assertRaises(HTTPException):
            await _github_identity(client, {"access_token": "provider-token"})

    async def test_provider_status_reports_disabled_providers_without_credentials(self):
        status = await oauth_providers()
        self.assertEqual(set(status), {"google", "github"})
        self.assertTrue(all(isinstance(enabled, bool) for enabled in status.values()))


if __name__ == "__main__":
    unittest.main()