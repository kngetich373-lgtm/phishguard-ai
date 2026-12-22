import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

from fastapi import HTTPException

from app.services.subscriptions import PLAN_CATALOG, enforce_scan_quota, get_subscription_for_user


class SubscriptionCatalogueTests(unittest.TestCase):
    def test_all_paid_plans_have_valid_minor_unit_prices(self):
        for plan_id in ("personal_pro", "family", "business"):
            plan = PLAN_CATALOG[plan_id]
            with self.subTest(plan=plan_id):
                self.assertGreater(plan["prices"]["KES"], 0)
                self.assertGreater(plan["prices"]["USD"], 0)
                self.assertEqual(plan["prices"]["KES"] % 1, 0)
                self.assertEqual(plan["prices"]["USD"] % 1, 0)

    def test_paid_workspace_plans_share_usage_without_restricting_existing_team_access(self):
        self.assertFalse(PLAN_CATALOG["free"]["shared_team_quota"])
        self.assertFalse(PLAN_CATALOG["personal_pro"]["shared_team_quota"])
        self.assertTrue(PLAN_CATALOG["family"]["shared_team_quota"])
        self.assertTrue(PLAN_CATALOG["business"]["shared_team_quota"])


class ScanQuotaTests(unittest.IsolatedAsyncioTestCase):
    async def test_team_member_inherits_shared_plan_and_keeps_own_personal_pro(self):
        member = SimpleNamespace(id="member-1", team_id="team-1", team_role="analyst")
        owner = SimpleNamespace(id="owner-1", team_id="team-1", team_role="owner")

        for owner_plan, member_plan, expected in (
            ("personal_pro", None, None),
            ("family", None, "family"),
            ("business", None, "business"),
            (None, "personal_pro", "personal_pro"),
        ):
            with self.subTest(owner_plan=owner_plan, member_plan=member_plan):
                db = AsyncMock()
                owner_result = MagicMock()
                owner_result.scalar_one_or_none.return_value = owner

                owner_subscription_result = MagicMock()
                owner_subscription_result.scalar_one_or_none.return_value = (
                    SimpleNamespace(
                        plan_id=owner_plan,
                        current_period_end=datetime.now(timezone.utc) + timedelta(days=10),
                    )
                    if owner_plan else None
                )
                member_subscription_result = MagicMock()
                member_subscription_result.scalar_one_or_none.return_value = (
                    SimpleNamespace(
                        plan_id=member_plan,
                        current_period_end=datetime.now(timezone.utc) + timedelta(days=10),
                    )
                    if member_plan else None
                )
                db.execute = AsyncMock(
                    side_effect=[owner_result, owner_subscription_result, member_subscription_result]
                )
                actual = await get_subscription_for_user(db, member)
                self.assertEqual(actual.plan_id if actual else None, expected)

    async def test_anonymous_scans_keep_existing_public_access(self):
        db = AsyncMock()
        await enforce_scan_quota(db, None, "url")
        db.execute.assert_not_awaited()

    async def test_free_user_is_allowed_below_monthly_quota(self):
        db = AsyncMock()
        no_subscription = MagicMock()
        no_subscription.scalar_one_or_none.return_value = None
        usage = MagicMock()
        usage.scalar_one.return_value = 299
        db.execute = AsyncMock(side_effect=[no_subscription, usage])

        await enforce_scan_quota(db, SimpleNamespace(id="user-1", team_id=None, team_role=None), "url")
        self.assertEqual(db.execute.await_count, 2)

    async def test_free_user_is_blocked_at_monthly_quota(self):
        db = AsyncMock()
        no_subscription = MagicMock()
        no_subscription.scalar_one_or_none.return_value = None
        usage = MagicMock()
        usage.scalar_one.return_value = 300
        db.execute = AsyncMock(side_effect=[no_subscription, usage])

        with self.assertRaises(HTTPException) as raised:
            await enforce_scan_quota(db, SimpleNamespace(id="user-1", team_id=None, team_role=None), "url")
        self.assertEqual(raised.exception.status_code, 429)
        self.assertEqual(raised.exception.detail["code"], "monthly_scan_limit_reached")


if __name__ == "__main__":
    unittest.main()
