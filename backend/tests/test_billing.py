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


    async def test_team_member_inherits_family_or_business_but_not_personal_pro(self):
        member = SimpleNamespace(id="member-1", team_id="team-1", team_role="analyst")
        owner = SimpleNamespace(id="owner-1", team_id="team-1", team_role="owner")
        for plan_id, expected in (("personal_pro", None), ("family", "family"), ("business", "business")):
            with self.subTest(plan=plan_id):
                db = AsyncMock()
                owner_result = MagicMock()
                owner_result.scalar_one_or_none.return_value = owner
                subscription = SimpleNamespace(
                    plan_id=plan_id,
                    current_period_end=datetime.now(timezone.utc) + timedelta(days=10),
                )
                subscription_result = MagicMock()
                subscription_result.scalar_one_or_none.return_value = subscription
                db.execute = AsyncMock(side_effect=[owner_result, subscription_result])
                actual = await get_subscription_for_user(db, member)
                self.assertEqual(actual.plan_id if actual else None, expected)

class ScanQuotaTests(unittest.IsolatedAsyncioTestCase):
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
