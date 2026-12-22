"""Plan catalogue and server-side scan entitlements."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Scan, ScanType, Subscription, User

PLAN_CATALOG = {
    "free": {
        "id": "free", "name": "Free", "prices": {"KES": 0, "USD": 0},
        "limits": {"url_scans_monthly": 300, "sms_scans_monthly": 30, "email_scans_monthly": 10},
        "shared_team_quota": False,
        "features": ["URL, SMS and email phishing analysis", "Explainable risk results", "Standard monthly scan allowance"],
    },
    "personal_pro": {
        "id": "personal_pro", "name": "Personal Pro", "prices": {"KES": 29900, "USD": 299},
        "limits": {"url_scans_monthly": 5000, "sms_scans_monthly": 500, "email_scans_monthly": 100},
        "shared_team_quota": False,
        "features": ["Higher monthly scan allowances", "Individual account quota", "Explainable detection results"],
    },
    "family": {
        "id": "family", "name": "Family", "prices": {"KES": 69900, "USD": 699},
        "limits": {"url_scans_monthly": 15000, "sms_scans_monthly": 1500, "email_scans_monthly": 300},
        "shared_team_quota": True,
        "features": ["Higher shared monthly scan allowance", "Quota shared across your existing workspace", "Team-based scan visibility"],
    },
    "business": {
        "id": "business", "name": "Business", "prices": {"KES": 249900, "USD": 2499},
        "limits": {"url_scans_monthly": 50000, "sms_scans_monthly": 5000, "email_scans_monthly": 1000},
        "shared_team_quota": True,
        "features": ["Highest shared monthly scan allowance", "Quota shared across your existing workspace", "Team-based scan visibility"],
    },
}


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


async def get_billing_owner(db: AsyncSession, user: User) -> User:
    """Resolve the team owner for shared Family and Business entitlements."""
    if not user.team_id or user.team_role == "owner":
        return user
    result = await db.execute(
        select(User).where(User.team_id == user.team_id, User.team_role == "owner").limit(1)
    )
    return result.scalar_one_or_none() or user


async def _latest_active_subscription(db: AsyncSession, owner_id: str) -> Subscription | None:
    result = await db.execute(
        select(Subscription)
        .where(Subscription.owner_id == owner_id, Subscription.status == "active")
        .order_by(Subscription.created_at.desc())
        .limit(1)
    )
    subscription = result.scalar_one_or_none()
    if not subscription or _utc(subscription.current_period_end) <= datetime.now(timezone.utc):
        return None
    return subscription


async def get_subscription_for_user(db: AsyncSession, user: User | None) -> Subscription | None:
    if user is None:
        return None
    if not user.team_id or user.team_role == "owner":
        return await _latest_active_subscription(db, user.id)

    # A paid Family/Business workspace covers its members. If the workspace
    # owner has no shared plan, preserve a member's own Personal Pro plan.
    billing_owner = await get_billing_owner(db, user)
    owner_subscription = await _latest_active_subscription(db, billing_owner.id)
    if owner_subscription and owner_subscription.plan_id in {"family", "business"}:
        return owner_subscription

    personal_subscription = await _latest_active_subscription(db, user.id)
    if personal_subscription and personal_subscription.plan_id == "personal_pro":
        return personal_subscription
    return None

async def get_plan_for_user(db: AsyncSession, user: User | None) -> dict:
    subscription = await get_subscription_for_user(db, user)
    if not subscription:
        return PLAN_CATALOG["free"]
    return PLAN_CATALOG.get(subscription.plan_id, PLAN_CATALOG["free"])


async def enforce_scan_quota(db: AsyncSession, user: User | None, scan_type: str) -> None:
    """Enforce monthly quotas for signed-in users before expensive analysis starts."""
    if user is None:
        return
    subscription = await get_subscription_for_user(db, user)
    plan = PLAN_CATALOG.get(subscription.plan_id, PLAN_CATALOG["free"]) if subscription else PLAN_CATALOG["free"]
    quota_key = f"{scan_type}_scans_monthly"
    limit = int(plan["limits"].get(quota_key, 0))
    now = datetime.now(timezone.utc)
    if subscription:
        period_start = _utc(subscription.current_period_start).replace(tzinfo=None)
    else:
        period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=None)

    filters = [
        Scan.scan_type == ScanType(scan_type),
        Scan.created_at >= period_start,
    ]
    if user.team_id and plan.get("shared_team_quota", False):
        filters.append(Scan.team_id == user.team_id)
    else:
        filters.append(Scan.owner_id == user.id)
    count_result = await db.execute(
        select(func.count(Scan.id)).where(*filters)
    )
    used = int(count_result.scalar_one() or 0)
    if used >= limit:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "monthly_scan_limit_reached",
                "message": f"You have used all {limit} {scan_type.upper()} scans included in your {plan['name']} plan this month.",
                "plan_id": plan["id"],
                "limit": limit,
                "used": used,
                "upgrade_url": "/pricing",
            },
        )
