import asyncio
import os
import re
import secrets
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

os.environ["SECRET_KEY"] = secrets.token_hex(32)
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["FRONTEND_URL"] = "http://localhost:5173"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"
os.environ["EMAIL_VERIFICATION_REQUIRED"] = "false"

from fastapi import FastAPI
from fastapi.testclient import TestClient
from fastapi import WebSocketDisconnect
from starlette.requests import Request
import jwt

from app.auth import settings
from app.main import SimpleRateLimitMiddleware, app
from app.services.websocket_manager import ConnectionManager, manager
from app.services.mfa import totp_code


class SecurityTests(unittest.TestCase):
    def setUp(self):
        # Keep the shared in-memory middleware rate-limit bucket isolated
        # between tests; production limits remain unchanged.
        middleware = app.middleware_stack
        while middleware is not None:
            if isinstance(middleware, SimpleRateLimitMiddleware):
                middleware.requests.clear()
                break
            middleware = getattr(middleware, "app", None)

    @classmethod
    def setUpClass(cls):
        cls.client_context = TestClient(app)
        cls.client = cls.client_context.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)

    def register(self, email=None, team_name=None):
        email = email or f"{secrets.token_hex(6)}@example.com"
        response = self.client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "a-strong-test-password",
                "full_name": "Security Test",
                "team_name": team_name,
            },
        )
        self.assertEqual(response.status_code, 201, response.text)
        return email, response.json()

    def scan_sms(self, token, message):
        return self.client.post(
            "/api/scan/sms",
            json={"message": message},
            headers={"Authorization": f"Bearer {token}"} if token else {},
        )

    def invite_and_accept(self, owner_auth, full_name="Invited Member"):
        sent = {}

        async def capture_email(_recipient, _subject, body):
            sent["token"] = body.split("token=", 1)[1].split()[0]

        email = f"{secrets.token_hex(6)}@example.com"
        with patch("app.routers.team.deliver_account_email", capture_email):
            invitation = self.client.post(
                "/api/team/invite",
                headers=owner_auth,
                json={"email": email, "full_name": full_name},
            )
        self.assertEqual(invitation.status_code, 200, invitation.text)
        self.assertNotIn("access_token", invitation.json())
        accepted = self.client.post(
            "/api/team/invite/accept",
            json={"token": sent["token"], "password": "a-strong-test-password"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        return invitation.json(), accepted.json()

    def test_team_owner_can_transfer_ownership_and_revoke_both_sessions(self):
        owner_email, owner = self.register(team_name="Transfer Test Team")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, full_name="Future Owner")

        transfer = self.client.post(
            "/api/team/transfer-ownership",
            headers=owner_auth,
            json={"new_owner_id": member["user"]["id"]},
        )
        self.assertEqual(transfer.status_code, 200, transfer.text)
        self.assertIn("must sign in again", transfer.json()["message"])

        self.assertEqual(
            self.client.get("/api/auth/me", headers=owner_auth).status_code,
            401,
        )
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}
        self.assertEqual(
            self.client.get("/api/auth/me", headers=member_auth).status_code,
            401,
        )

        owner_login = self.client.post(
            "/api/auth/login",
            json={"email": owner_email, "password": "a-strong-test-password"},
        )
        member_login = self.client.post(
            "/api/auth/login",
            json={"email": member["user"]["email"], "password": "a-strong-test-password"},
        )
        self.assertEqual(owner_login.status_code, 200, owner_login.text)
        self.assertEqual(member_login.status_code, 200, member_login.text)
        self.assertEqual(owner_login.json()["user"]["team_role"], "admin")
        self.assertEqual(member_login.json()["user"]["team_role"], "owner")

    def test_non_owner_cannot_transfer_team_ownership(self):
        owner_email, owner = self.register(team_name="Role Test Team")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, full_name="Analyst")
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}
        response = self.client.post(
            "/api/team/transfer-ownership",
            headers=member_auth,
            json={"new_owner_id": owner["user"]["id"]},
        )
        self.assertEqual(response.status_code, 403)

    def test_auth_required_expired_token_rejected_and_security_headers_present(self):
        self.assertEqual(self.client.get("/api/reports/history").status_code, 401)
        self.assertEqual(
            self.client.post(
                "/api/scan/sms",
                json={"message": "Test message"},
                headers={"Authorization": "Bearer invalid-token"},
            ).status_code,
            401,
        )
        response = self.client.get("/api/health")
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertEqual(response.headers["x-frame-options"], "DENY")

        _, user = self.register()
        me = self.client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {user['access_token']}"},
        )
        self.assertEqual(me.status_code, 200)

        expired = jwt.encode(
            {"sub": user["user"]["id"], "exp": int(time.time()) - 1},
            settings.secret_key,
            algorithm=settings.algorithm,
        )
        self.assertEqual(
            self.client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {expired}"},
            ).status_code,
            401,
        )

    def test_access_tokens_require_exp_sub_and_integer_version_claims(self):
        _, user = self.register()
        user_id = user["user"]["id"]
        invalid_claims = (
            {"sub": user_id, "ver": 0},
            {"sub": user_id, "exp": int(time.time()) + 300},
            {"sub": user_id, "exp": int(time.time()) + 300, "ver": "0"},
            {"sub": 123, "exp": int(time.time()) + 300, "ver": 0},
            {"sub": user_id, "exp": int(time.time()) + 300, "ver": -1},
        )
        for claims in invalid_claims:
            with self.subTest(claims=claims):
                token = jwt.encode(
                    claims,
                    settings.secret_key,
                    algorithm=settings.algorithm,
                )
                response = self.client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {token}"},
                )
                self.assertEqual(response.status_code, 401, response.text)

        valid_token = jwt.encode(
            {
                "sub": user_id,
                "exp": int(time.time()) + 300,
                "ver": user["user"].get("token_version", 0),
            },
            settings.secret_key,
            algorithm=settings.algorithm,
        )
        valid_response = self.client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {valid_token}"},
        )
        self.assertEqual(valid_response.status_code, 200, valid_response.text)

    def test_cors_rejects_unapproved_methods_and_headers(self):
        allowed = self.client.options(
            "/api/reports/history",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "PATCH",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
        self.assertEqual(allowed.status_code, 200, allowed.text)
        self.assertIn("PATCH", allowed.headers.get("access-control-allow-methods", ""))
        self.assertNotIn("*", allowed.headers.get("access-control-allow-origin", ""))

        rejected = self.client.options(
            "/api/reports/history",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "TRACE",
                "Access-Control-Request-Headers": "x-unapproved-header",
            },
        )
        self.assertEqual(rejected.status_code, 400)

    def test_authentication_endpoints_have_a_stricter_rate_limit(self):
        statuses = []
        for _ in range(11):
            response = self.client.post(
                "/api/auth/login",
                json={"email": "unknown@example.com", "password": "not-the-password"},
            )
            statuses.append(response.status_code)
        self.assertEqual(statuses[:10], [401] * 10)
        self.assertEqual(statuses[10], 429)

    def test_sensitive_api_responses_are_not_cached(self):
        response = self.client.get("/api/auth/me")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.headers.get("cache-control"), "no-store")
        self.assertEqual(response.headers.get("pragma"), "no-cache")

    def test_registration_enforces_password_length_and_bcrypt_byte_limit(self):
        from pydantic import ValidationError
        from app.schemas import UserCreate

        valid_email = f"{secrets.token_hex(6)}@example.com"
        invalid_passwords = ("short-pass", "é" * 37, "x" * 257)
        for password in invalid_passwords:
            with self.subTest(password_length=len(password)), self.assertRaises(ValidationError):
                UserCreate.model_validate({"email": valid_email, "password": password})

    def test_login_accepts_json_and_oauth_form(self):
        email, _ = self.register()
        json_response = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "a-strong-test-password"},
        )
        form_response = self.client.post(
            "/api/auth/login",
            data={"username": email, "password": "a-strong-test-password"},
        )
        self.assertEqual(json_response.status_code, 200, json_response.text)
        self.assertEqual(form_response.status_code, 200, form_response.text)

    def test_refresh_rotates_token_and_reuse_revokes_token_family(self):
        _, user = self.register()
        original_refresh = user["refresh_token"]
        rotated = self.client.post(
            "/api/auth/refresh",
            json={"refresh_token": original_refresh},
        )
        self.assertEqual(rotated.status_code, 200, rotated.text)
        next_refresh = rotated.json()["refresh_token"]
        self.assertNotEqual(next_refresh, original_refresh)

        reuse = self.client.post(
            "/api/auth/refresh",
            json={"refresh_token": original_refresh},
        )
        self.assertEqual(reuse.status_code, 401)
        family_revoked = self.client.post(
            "/api/auth/refresh",
            json={"refresh_token": next_refresh},
        )
        self.assertEqual(family_revoked.status_code, 401)

    def test_expired_refresh_token_is_rejected(self):
        _, user = self.register()
        expired_now = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=31)
        with patch("app.services.auth_sessions._utcnow_naive", return_value=expired_now):
            expired = self.client.post(
                "/api/auth/refresh",
                json={"refresh_token": user["refresh_token"]},
            )
        self.assertEqual(expired.status_code, 401)

    def test_logout_revokes_access_and_refresh_tokens(self):
        _, user = self.register()
        response = self.client.post(
            "/api/auth/logout",
            headers={"Authorization": f"Bearer {user['access_token']}"},
            json={"refresh_token": user["refresh_token"]},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            self.client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {user['access_token']}"},
            ).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh",
                json={"refresh_token": user["refresh_token"]},
            ).status_code,
            401,
        )

    def test_password_reset_invalidates_existing_sessions(self):
        email, user = self.register()
        sent = {}

        async def capture_email(_recipient, _subject, body):
            sent["token"] = body.split("token=", 1)[1].split()[0]

        with patch("app.routers.auth.deliver_account_email", capture_email):
            requested = self.client.post(
                "/api/auth/password-reset/request",
                json={"email": email},
            )
        self.assertEqual(requested.status_code, 200, requested.text)
        completed = self.client.post(
            "/api/auth/password-reset/confirm",
            json={
                "token": sent["token"],
                "new_password": "a-new-strong-password",
            },
        )
        self.assertEqual(completed.status_code, 200, completed.text)
        self.assertEqual(
            self.client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {user['access_token']}"},
            ).status_code,
            401,
        )
        login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "a-new-strong-password"},
        )
        self.assertEqual(login.status_code, 200, login.text)
        reused = self.client.post(
            "/api/auth/password-reset/confirm",
            json={
                "token": sent["token"],
                "new_password": "another-new-strong-password",
            },
        )
        self.assertEqual(reused.status_code, 400)

    def test_email_verification_is_single_use_when_required(self):
        sent = {}
        from app.services.auth_sessions import create_one_time_token as create_token

        async def capture_token(db, user, purpose):
            token = await create_token(db, user, purpose)
            sent["token"] = token
            return token

        async def capture_email(_recipient, _subject, body):
            sent["body"] = body

        with (
            patch("app.routers.auth.settings.email_verification_required", True),
            patch("app.routers.auth.create_one_time_token", capture_token),
            patch("app.routers.auth.deliver_account_email", capture_email),
        ):
            email, registration = self.register()
            self.assertIn(sent["token"], sent["body"])
            blocked = self.client.post(
                "/api/auth/login",
                json={"email": email, "password": "a-strong-test-password"},
            )
            self.assertEqual(blocked.status_code, 403)
            verified = self.client.post(
                "/api/auth/email-verification/confirm",
                json={"token": sent["token"]},
            )
            self.assertEqual(verified.status_code, 200, verified.text)
            login = self.client.post(
                "/api/auth/login",
                json={"email": email, "password": "a-strong-test-password"},
            )
            self.assertEqual(login.status_code, 200, login.text)
            reused = self.client.post(
                "/api/auth/email-verification/confirm",
                json={"token": sent["token"]},
            )
            self.assertEqual(reused.status_code, 400)
        self.assertTrue(registration["refresh_token"])

    def test_repeated_bad_passwords_lock_account_temporarily(self):
        email, _ = self.register()
        for _ in range(5):
            failed = self.client.post(
                "/api/auth/login",
                json={"email": email, "password": "wrong-password"},
            )
            self.assertEqual(failed.status_code, 401)
        locked = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "a-strong-test-password"},
        )
        self.assertEqual(locked.status_code, 423)

    def test_sms_and_email_scan_inputs_have_strict_size_and_content_limits(self):
        self.assertEqual(self.client.post("/api/scan/sms", json={"message": "x" * 10_001}).status_code, 422)
        self.assertEqual(self.client.post("/api/scan/sms", json={"message": "   "}).status_code, 422)
        self.assertEqual(self.client.post("/api/scan/email", json={"body": "x" * 20_001}).status_code, 422)
        self.assertEqual(self.client.post("/api/scan/email", json={"body": "  "}).status_code, 422)
        self.assertEqual(self.client.post("/api/scan/sms", json={"message": "hello\x00world"}).status_code, 422)
        self.assertEqual(self.client.post("/api/scan/email", json={"body": "hello", "sender": "x" * 321}).status_code, 422)

    def test_email_verification_required_blocks_session_until_token_is_consumed(self):
        sent = {}

        from app.services.auth_sessions import create_one_time_token as create_token

        async def capture_token(db, user, purpose):
            token = await create_token(db, user, purpose)
            sent["token"] = token
            return token

        async def capture_email(_recipient, _subject, body):
            sent["body"] = body

        email = f"{secrets.token_hex(6)}@example.com"
        with (
            patch("app.routers.auth.settings.email_verification_required", True),
            patch("app.routers.auth.create_one_time_token", capture_token),
            patch("app.routers.auth.deliver_account_email", capture_email),
        ):
            registered = self.client.post(
                "/api/auth/register",
                json={
                    "email": email,
                    "password": "a-strong-test-password",
                    "full_name": "Unverified User",
                },
            )
            self.assertEqual(registered.status_code, 201, registered.text)
            self.assertFalse(registered.json()["user"]["is_email_verified"])
            self.assertIn(sent["token"], sent["body"])
            auth = {"Authorization": f"Bearer {registered.json()['access_token']}"}
            self.assertEqual(self.client.get("/api/auth/me", headers=auth).status_code, 403)

            confirmed = self.client.post(
                "/api/auth/email-verification/confirm",
                json={"token": sent["token"]},
            )
            self.assertEqual(confirmed.status_code, 200, confirmed.text)
            self.assertTrue(self.client.get("/api/auth/me", headers=auth).json()["is_email_verified"])

    def test_gmail_oauth_is_not_advertised_as_available(self):
        status = self.client.get("/api/scan/email/gmail/status")
        self.assertEqual(status.status_code, 200, status.text)
        self.assertFalse(status.json()["configured"])
        self.assertFalse(status.json()["available"])
        start = self.client.get("/api/scan/email/gmail/oauth/start")
        self.assertEqual(start.status_code, 501)

    def test_mfa_setup_enable_login_and_disable(self):
        email, user = self.register()
        auth = {"Authorization": f"Bearer {user['access_token']}"}
        setup = self.client.post("/api/auth/mfa/setup", headers=auth)
        self.assertEqual(setup.status_code, 200, setup.text)
        secret = setup.json()["secret"]
        self.assertTrue(setup.json()["otpauth_uri"].startswith("otpauth://totp/"))

        rejected = self.client.post(
            "/api/auth/mfa/enable",
            headers=auth,
            json={"code": totp_code(secret, int(time.time()) - 600)},
        )
        self.assertEqual(rejected.status_code, 400)

        base_time = int(time.time())
        enable_code = totp_code(secret, base_time)
        with patch("app.services.mfa.time.time", return_value=base_time):
            enabled = self.client.post(
                "/api/auth/mfa/enable",
                headers=auth,
                json={"code": enable_code},
            )
        self.assertEqual(enabled.status_code, 200, enabled.text)
        self.assertIn("sign in again", enabled.json()["message"])
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh",
                json={"refresh_token": user["refresh_token"]},
            ).status_code,
            401,
        )

        no_code = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "a-strong-test-password"},
        )
        self.assertEqual(no_code.status_code, 401)

        login_code = totp_code(secret, base_time + 30)
        with patch("app.services.mfa.time.time", return_value=base_time + 30):
            login = self.client.post(
                "/api/auth/login",
                json={
                    "email": email,
                    "password": "a-strong-test-password",
                    "mfa_code": login_code,
                },
            )
        self.assertEqual(login.status_code, 200, login.text)

        with patch("app.services.mfa.time.time", return_value=base_time + 30):
            replay = self.client.post(
                "/api/auth/login",
                json={
                    "email": email,
                    "password": "a-strong-test-password",
                    "mfa_code": login_code,
                },
            )
        self.assertEqual(replay.status_code, 401)

        disable_code = totp_code(secret, base_time + 60)
        with patch("app.services.mfa.time.time", return_value=base_time + 60):
            disabled = self.client.post(
                "/api/auth/mfa/disable",
                headers={"Authorization": f"Bearer {login.json()['access_token']}"},
                json={"code": disable_code},
            )
        self.assertEqual(disabled.status_code, 200, disabled.text)
        self.assertEqual(
            self.client.post(
                "/api/auth/login",
                json={"email": email, "password": "a-strong-test-password"},
            ).status_code,
            200,
        )

    def test_scan_history_and_alerts_are_isolated_by_owner(self):
        _, alice = self.register()
        _, bob = self.register()
        alice_scan = self.scan_sms(
            alice["access_token"],
            "URGENT account suspended, send your verification code and password immediately",
        )
        bob_scan = self.scan_sms(bob["access_token"], "Your appointment is tomorrow.")
        self.assertEqual(alice_scan.status_code, 200, alice_scan.text)
        self.assertEqual(bob_scan.status_code, 200, bob_scan.text)

        alice_history = self.client.get(
            "/api/reports/history",
            headers={"Authorization": f"Bearer {alice['access_token']}"},
        ).json()
        bob_history = self.client.get(
            "/api/reports/history",
            headers={"Authorization": f"Bearer {bob['access_token']}"},
        ).json()
        self.assertEqual([scan["id"] for scan in alice_history], [alice_scan.json()["id"]])
        self.assertEqual([scan["id"] for scan in bob_history], [bob_scan.json()["id"]])

        alice_alerts = self.client.get(
            "/api/alerts",
            headers={"Authorization": f"Bearer {alice['access_token']}"},
        )
        bob_alerts = self.client.get(
            "/api/alerts",
            headers={"Authorization": f"Bearer {bob['access_token']}"},
        )
        self.assertEqual(alice_alerts.status_code, 200)
        self.assertEqual(bob_alerts.json(), [])
        if alice_alerts.json():
            cross_owner = self.client.post(
                f"/api/alerts/{alice_alerts.json()[0]['id']}/read",
                headers={"Authorization": f"Bearer {bob['access_token']}"},
            )
            self.assertEqual(cross_owner.status_code, 404)

    def test_api_key_is_masked_usable_and_revocable(self):
        _, user = self.register()
        auth = {"Authorization": f"Bearer {user['access_token']}"}
        created = self.client.post("/api/reports/api-keys", headers=auth)
        self.assertEqual(created.status_code, 200, created.text)
        key = created.json()["key"]
        self.assertTrue(key.startswith("pg_live_"))

        listed = self.client.get("/api/reports/api-keys", headers=auth)
        self.assertEqual(listed.status_code, 200)
        self.assertNotIn(key, [item["key"] for item in listed.json()])
        self.assertTrue(all(item["key"].endswith("...") for item in listed.json()))

        valid_scan = self.client.post(
            "/api/scan/sms",
            json={"message": "Regular delivery update."},
            headers={"X-API-Key": key},
        )
        self.assertEqual(valid_scan.status_code, 200, valid_scan.text)

        revoked = self.client.delete(
            f"/api/reports/api-keys/{created.json()['id']}",
            headers=auth,
        )
        self.assertEqual(revoked.status_code, 204)
        rejected_scan = self.client.post(
            "/api/scan/sms",
            json={"message": "Regular delivery update."},
            headers={"X-API-Key": key},
        )
        self.assertEqual(rejected_scan.status_code, 401)
        self.assertEqual(
            self.client.post(
                "/api/scan/sms",
                json={"message": "Regular delivery update."},
                headers={"X-API-Key": "pg_live_invalid"},
            ).status_code,
            401,
        )

    def test_api_keys_cannot_be_listed_or_revoked_by_another_user(self):
        _, owner = self.register()
        _, other = self.register()
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        other_auth = {"Authorization": f"Bearer {other['access_token']}"}
        created = self.client.post("/api/reports/api-keys", headers=owner_auth)
        self.assertEqual(created.status_code, 200, created.text)

        self.assertEqual(self.client.get("/api/reports/api-keys", headers=other_auth).json(), [])
        denied = self.client.delete(
            f"/api/reports/api-keys/{created.json()['id']}",
            headers=other_auth,
        )
        self.assertEqual(denied.status_code, 404)

    def test_scan_history_is_shared_within_team_but_isolated_between_teams(self):
        _, team_owner = self.register(team_name="North Operations")
        owner_auth = {"Authorization": f"Bearer {team_owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, "Team Member")
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}

        scan = self.client.post(
            "/api/scan/sms",
            headers=owner_auth,
            json={"message": "Your parcel is ready for collection."},
        )
        self.assertEqual(scan.status_code, 200, scan.text)
        scan_id = scan.json()["id"]

        shared_history = self.client.get("/api/reports/history", headers=member_auth)
        self.assertEqual(shared_history.status_code, 200, shared_history.text)
        self.assertIn(scan_id, {item["id"] for item in shared_history.json()})

        shared_summary = self.client.get("/api/reports/summary", headers=member_auth)
        self.assertEqual(shared_summary.status_code, 200, shared_summary.text)
        self.assertGreaterEqual(shared_summary.json()["total_scans"], 1)

        _, unrelated_team = self.register(team_name="South Operations")
        unrelated_auth = {"Authorization": f"Bearer {unrelated_team['access_token']}"}
        unrelated_history = self.client.get("/api/reports/history", headers=unrelated_auth)
        self.assertEqual(unrelated_history.status_code, 200, unrelated_history.text)
        self.assertNotIn(scan_id, {item["id"] for item in unrelated_history.json()})

    def test_team_admin_removal_revokes_member_access_and_refresh(self):
        _, owner = self.register(team_name="Removal Team")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, "Member To Remove")
        member_id = member["user"]["id"]
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}

        removed = self.client.delete(
            f"/api/team/members/{member_id}",
            headers=owner_auth,
        )
        self.assertEqual(removed.status_code, 204, removed.text)
        self.assertEqual(
            self.client.get("/api/auth/me", headers=member_auth).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh",
                json={"refresh_token": member["refresh_token"]},
            ).status_code,
            401,
        )

        _, another_team = self.register(team_name="Other Removal Team")
        other_auth = {"Authorization": f"Bearer {another_team['access_token']}"}
        self.assertEqual(
            self.client.delete(
                f"/api/team/members/{owner['user']['id']}",
                headers=other_auth,
            ).status_code,
            404,
        )

        self.assertEqual(
            self.client.delete(
                f"/api/team/members/{owner['user']['id']}",
                headers=owner_auth,
            ).status_code,
            400,
        )

    def test_team_member_cannot_remove_another_member(self):
        _, owner = self.register(team_name="Member Permissions")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, first = self.invite_and_accept(owner_auth, "First Member")
        _, second = self.invite_and_accept(owner_auth, "Second Member")
        member_auth = {"Authorization": f"Bearer {first['access_token']}"}
        denied = self.client.delete(
            f"/api/team/members/{second['user']['id']}",
            headers=member_auth,
        )
        self.assertEqual(denied.status_code, 403)

    def test_team_invitation_is_email_verified_and_single_use(self):
        _, owner = self.register(team_name="Invitation Security")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        sent = {}

        async def capture_email(_recipient, _subject, body):
            sent["token"] = body.split("token=", 1)[1].split()[0]

        with patch("app.routers.team.deliver_account_email", capture_email):
            invitation = self.client.post(
                "/api/team/invite",
                headers=owner_auth,
                json={"email": f"{secrets.token_hex(6)}@example.com", "full_name": "New Member"},
            )
        self.assertEqual(invitation.status_code, 200, invitation.text)
        self.assertNotIn("access_token", invitation.json())
        self.assertNotIn("refresh_token", invitation.json())

        accepted = self.client.post(
            "/api/team/invite/accept",
            json={"token": sent["token"], "password": "a-strong-test-password"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertTrue(accepted.json()["user"]["team_id"])
        reused = self.client.post(
            "/api/team/invite/accept",
            json={"token": sent["token"], "password": "another-strong-password"},
        )
        self.assertEqual(reused.status_code, 400)

    def test_team_roles_are_scoped_and_viewers_are_read_only(self):
        _, owner = self.register(team_name="Role Isolation")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, "Read Only Member")
        member_id = member["user"]["id"]
        promoted = self.client.patch(
            f"/api/team/members/{member_id}/role",
            headers=owner_auth,
            json={"role": "admin"},
        )
        self.assertEqual(promoted.status_code, 200, promoted.text)
        admin_login = self.client.post(
            "/api/auth/login",
            json={"email": member["user"]["email"], "password": "a-strong-test-password"},
        )
        self.assertEqual(admin_login.status_code, 200, admin_login.text)
        admin_auth = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        created_key = self.client.post("/api/reports/api-keys", headers=admin_auth)
        self.assertEqual(created_key.status_code, 200, created_key.text)

        changed = self.client.patch(
            f"/api/team/members/{member_id}/role",
            headers=owner_auth,
            json={"role": "viewer"},
        )
        self.assertEqual(changed.status_code, 200, changed.text)

        member_login = self.client.post(
            "/api/auth/login",
            json={"email": member["user"]["email"], "password": "a-strong-test-password"},
        )
        self.assertEqual(member_login.status_code, 200, member_login.text)
        viewer_auth = {"Authorization": f"Bearer {member_login.json()['access_token']}"}
        self.assertEqual(self.client.get("/api/reports/history", headers=viewer_auth).status_code, 200)
        self.assertEqual(
            self.client.post("/api/scan/sms", headers=viewer_auth, json={"message": "hello"}).status_code,
            403,
        )
        self.assertEqual(self.client.post("/api/reports/api-keys", headers=viewer_auth).status_code, 403)
        self.assertEqual(
            self.client.delete(
                f"/api/reports/api-keys/{created_key.json()['id']}",
                headers=viewer_auth,
            ).status_code,
            403,
        )
        team = self.client.get("/api/team/me", headers=viewer_auth)
        self.assertEqual(team.status_code, 200, team.text)
        self.assertEqual(
            next(m for m in team.json()["members"] if m["id"] == member_id)["team_role"],
            "viewer",
        )

    def test_only_owner_can_grant_administrator_role(self):
        _, owner = self.register(team_name="Role Hierarchy")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, first = self.invite_and_accept(owner_auth, "First Member")
        _, second = self.invite_and_accept(owner_auth, "Second Member")
        promote_first = self.client.patch(
            f"/api/team/members/{first['user']['id']}/role",
            headers=owner_auth,
            json={"role": "admin"},
        )
        promote_second = self.client.patch(
            f"/api/team/members/{second['user']['id']}/role",
            headers=owner_auth,
            json={"role": "admin"},
        )
        self.assertEqual(promote_first.status_code, 200, promote_first.text)
        self.assertEqual(promote_second.status_code, 200, promote_second.text)

        admin_login = self.client.post(
            "/api/auth/login",
            json={"email": first["user"]["email"], "password": "a-strong-test-password"},
        )
        self.assertEqual(admin_login.status_code, 200, admin_login.text)
        admin_auth = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        denied = self.client.patch(
            f"/api/team/members/{second['user']['id']}/role",
            headers=admin_auth,
            json={"role": "analyst"},
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(
            self.client.delete(
                f"/api/team/members/{second['user']['id']}",
                headers=admin_auth,
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/team/members/{first['user']['id']}",
                headers=owner_auth,
            ).status_code,
            204,
        )

    def test_team_invitation_requires_team_admin(self):
        _, owner = self.register(team_name="Red Team")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, "Member")
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}
        denied = self.client.post(
            "/api/team/invite",
            headers=member_auth,
            json={"email": f"{secrets.token_hex(6)}@example.com"},
        )
        self.assertEqual(denied.status_code, 403)

    def test_websocket_requires_a_valid_jwt(self):
        with self.assertRaises(WebSocketDisconnect) as failure:
            with self.client.websocket_connect(
                "/api/alerts/ws",
                headers={"origin": "http://localhost:5173"},
            ):
                self.fail("unauthenticated WebSocket was accepted")
        self.assertEqual(failure.exception.code, 1008)

    def test_websocket_authenticates_user_and_validates_origin(self):
        _, user = self.register()
        token = user["access_token"]
        user_id = user["user"]["id"]
        with self.assertRaises(WebSocketDisconnect) as failure:
            with self.client.websocket_connect(
                f"/api/alerts/ws?token={token}",
                headers={"origin": "https://attacker.example"},
            ):
                self.fail("untrusted origin was accepted")
        self.assertEqual(failure.exception.code, 1008)

        with self.client.websocket_connect(
            f"/api/alerts/ws?token={token}",
            headers={"origin": "http://localhost:5173"},
        ):
            self.assertEqual(set(manager.connection_owners.values()), {user_id})
        self.assertNotIn(user_id, manager.connection_owners.values())

    def test_owner_broadcast_does_not_leak_unowned_alerts(self):
        class FakeSocket:
            def __init__(self):
                self.messages = []

            async def send_text(self, message):
                self.messages.append(message)

        connection_manager = ConnectionManager()
        first = FakeSocket()
        second = FakeSocket()
        connection_manager.active_connections.extend([first, second])
        connection_manager.connection_owners[first] = "user-a"
        connection_manager.connection_owners[second] = "user-b"

        asyncio.run(connection_manager.broadcast({"owner_id": "user-a", "type": "alert"}))
        asyncio.run(connection_manager.broadcast({"owner_id": None, "type": "alert"}))
        self.assertEqual(len(first.messages), 1)
        self.assertEqual(second.messages, [])

    def test_sms_scan_dispatches_blocking_detection_to_worker_pool(self):
        with patch(
            "app.routers.sms_analyzer.run_in_threadpool",
            new_callable=AsyncMock,
            return_value=(0.0, ["No known smishing indicators detected"]),
        ) as scorer:
            response = self.client.post(
                "/api/scan/sms",
                json={"message": "A routine delivery update"},
            )

        self.assertEqual(response.status_code, 200, response.text)
        scorer.assert_awaited_once()
        self.assertEqual(
            scorer.await_args.args[1:],
            ("A routine delivery update", None),
        )

    def test_email_scan_dispatches_blocking_detection_to_worker_pool(self):
        with patch(
            "app.routers.email_scanner.run_in_threadpool",
            new_callable=AsyncMock,
            return_value=(0.0, ["No known phishing indicators detected"]),
        ) as scorer:
            response = self.client.post(
                "/api/scan/email",
                json={"subject": "Meeting notes", "body": "The meeting is at 10."},
            )

        self.assertEqual(response.status_code, 200, response.text)
        scorer.assert_awaited_once()
        self.assertEqual(
            scorer.await_args.args[1:],
            ("Meeting notes", "The meeting is at 10.", None),
        )

    def test_rate_limit_blocks_after_window_quota(self):
        limiter = SimpleRateLimitMiddleware(FastAPI())
        limiter.requests["127.0.0.1"] = [time.monotonic()] * 60
        request = Request(
            {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": "POST",
                "scheme": "http",
                "path": "/test",
                "raw_path": b"/test",
                "query_string": b"",
                "headers": [],
                "client": ("127.0.0.1", 1234),
                "server": ("testserver", 80),
            }
        )

        async def next_handler(_request):
            self.fail("rate-limited request reached downstream handler")

        response = asyncio.run(limiter.dispatch(request, next_handler))
        self.assertEqual(response.status_code, 429)

    def test_redis_rate_limit_failure_fails_closed_in_production(self):
        limiter = SimpleRateLimitMiddleware(FastAPI())
        limiter.redis = type(
            "BrokenRedis",
            (),
            {"incr": AsyncMock(side_effect=RuntimeError("Redis unavailable"))},
        )()
        request = Request(
            {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": "POST",
                "scheme": "http",
                "path": "/test",
                "raw_path": b"/test",
                "query_string": b"",
                "headers": [],
                "client": ("127.0.0.1", 1234),
                "server": ("testserver", 80),
            }
        )

        async def next_handler(_request):
            self.fail("production request reached downstream without Redis")

        with patch("app.main.settings.environment", "production"):
            response = asyncio.run(limiter.dispatch(request, next_handler))
        self.assertEqual(response.status_code, 503)


    def test_account_deletion_api_requires_password_and_invalidates_sessions(self):
        _, user = self.register()
        auth_headers = {"Authorization": f"Bearer {user['access_token']}"}
        failed = self.client.request(
            "DELETE",
            "/api/privacy/account",
            headers=auth_headers,
            json={"password": "incorrect-password"},
        )
        self.assertEqual(failed.status_code, 401, failed.text)
        self.assertEqual(
            self.client.get("/api/auth/me", headers=auth_headers).status_code,
            200,
        )

        deleted = self.client.request(
            "DELETE",
            "/api/privacy/account",
            headers=auth_headers,
            json={"password": "a-strong-test-password"},
        )
        self.assertEqual(deleted.status_code, 200, deleted.text)
        self.assertEqual(deleted.json()["message"], "Account permanently deleted")
        self.assertEqual(
            self.client.get("/api/auth/me", headers=auth_headers).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh",
                json={"refresh_token": user["refresh_token"]},
            ).status_code,
            401,
        )

    def test_account_deletion_api_requires_fresh_mfa_code(self):
        email, registered = self.register()
        auth_headers = {"Authorization": f"Bearer {registered['access_token']}"}
        setup = self.client.post("/api/auth/mfa/setup", headers=auth_headers)
        self.assertEqual(setup.status_code, 200, setup.text)
        secret = setup.json()["secret"]

        enabled = self.client.post(
            "/api/auth/mfa/enable",
            headers=auth_headers,
            json={"code": totp_code(secret)},
        )
        self.assertEqual(enabled.status_code, 200, enabled.text)

        login_time = int(time.time()) + 30
        with patch("app.services.mfa.time.time", return_value=login_time):
            login = self.client.post(
                "/api/auth/login",
                json={
                    "email": email,
                    "password": "a-strong-test-password",
                    "mfa_code": totp_code(secret, login_time),
                },
            )
        self.assertEqual(login.status_code, 200, login.text)
        fresh_auth = {"Authorization": f"Bearer {login.json()['access_token']}"}

        missing_code = self.client.request(
            "DELETE",
            "/api/privacy/account",
            headers=fresh_auth,
            json={"password": "a-strong-test-password"},
        )
        self.assertEqual(missing_code.status_code, 401, missing_code.text)

        deletion_time = login_time + 30
        with patch("app.services.mfa.time.time", return_value=deletion_time):
            deleted = self.client.request(
                "DELETE",
                "/api/privacy/account",
                headers=fresh_auth,
                json={
                    "password": "a-strong-test-password",
                    "mfa_code": totp_code(secret, deletion_time),
                },
            )
        self.assertEqual(deleted.status_code, 200, deleted.text)

    def test_account_deletion_api_requires_team_owner_transfer(self):
        _, owner = self.register(team_name="Account deletion team")
        owner_auth = {"Authorization": f"Bearer {owner['access_token']}"}
        _, member = self.invite_and_accept(owner_auth, "Successor")
        member_id = member["user"]["id"]

        blocked = self.client.request(
            "DELETE",
            "/api/privacy/account",
            headers=owner_auth,
            json={"password": "a-strong-test-password"},
        )
        self.assertEqual(blocked.status_code, 409, blocked.text)

        deleted = self.client.request(
            "DELETE",
            "/api/privacy/account",
            headers=owner_auth,
            json={
                "password": "a-strong-test-password",
                "transfer_team_to_user_id": member_id,
            },
        )
        self.assertEqual(deleted.status_code, 200, deleted.text)
        member_auth = {"Authorization": f"Bearer {member['access_token']}"}
        team = self.client.get("/api/team/me", headers=member_auth)
        self.assertEqual(team.status_code, 200, team.text)
        successor = next(item for item in team.json()["members"] if item["id"] == member_id)
        self.assertEqual(successor["team_role"], "owner")



    def test_url_scan_api_returns_exact_zero_for_trusted_official_domains(self):
        ml_result = {
            "confidence": "high",
            "predicted_label": "phishing",
            "phishing_probability": 0.99,
            "model_name": "integration-test-model",
            "model_version": "test",
            "features_used": {
                "time_domain_activation": -1,
                "time_domain_expiration": -1,
                "ttl_hostname": -1,
                "qty_nameservers": -1,
                "qty_mx_servers": -1,
                "domain_spf": -1,
                "qty_ip_resolved": -1,
            },
        }
        urls = (
            "https://paypal.com",
            "https://google.com",
            "https://chatgpt.com",
        )
        with (
            patch(
                "app.routers.url_scanner.normalize_and_validate_url",
                side_effect=lambda value: value,
            ),
            patch("app.routers.url_scanner.predict_url", return_value=ml_result),
            patch(
                "app.routers.url_scanner.ml_to_risk_factor",
                return_value={"points": 95, "reason": "simulated ML false positive"},
            ),
            patch(
                "app.routers.url_scanner.manager.broadcast",
                new_callable=AsyncMock,
            ) as broadcast,
            patch(
                "app.services.url_detection.final_redirect_domain",
                side_effect=lambda value: value.split("//", 1)[-1].split("/", 1)[0],
            ),
        ):
            for url in urls:
                with self.subTest(url=url):
                    response = self.client.post("/api/scan/url", json={"url": url})
                    self.assertEqual(response.status_code, 200, response.text)
                    result = response.json()
                    self.assertEqual(result["risk_score"], 0.0)
                    self.assertEqual(result["verdict"], "safe")
                    self.assertEqual(result["risk_category"], "safe")
                    self.assertEqual(result["ml_prediction"], "phishing")
            broadcast.assert_not_awaited()



if __name__ == "__main__":
    unittest.main()
