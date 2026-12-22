"""Subscription checkout and entitlement endpoints.

Payment state is granted only after server-side verification with Flutterwave.
The browser redirect is never treated as proof of payment.
"""
import hmac
import logging
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import PaymentTransaction, Subscription, Team, User
from app.services.subscriptions import PLAN_CATALOG as PLANS, get_subscription_for_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/billing", tags=["billing"])
settings = get_settings()


class CheckoutRequest(BaseModel):
    plan_id: str = Field(pattern=r"^(personal_pro|family|business)$")
    currency: str = Field(default="KES", pattern=r"^(KES|USD)$")
    phone_number: str | None = Field(default=None, max_length=24)


class VerifyRequest(BaseModel):
    tx_ref: str = Field(min_length=12, max_length=128)
    transaction_id: str = Field(min_length=1, max_length=20, pattern=r"^[0-9]{1,20}$")


def _public_plan(plan: dict, currency: str = "KES") -> dict:
    amount_minor = plan["prices"][currency]
    return {
        **plan,
        "currency": currency,
        "amount_minor": amount_minor,
        "amount": amount_minor / 100,
        "billing_interval": "month",
    }


async def _verify_flutterwave(transaction_id: str) -> dict:
    if not settings.flutterwave_secret_key:
        raise HTTPException(status_code=503, detail="Online payments are not configured yet")
    timeout = httpx.Timeout(15.0, connect=5.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(
                f"https://api.flutterwave.com/v3/transactions/{transaction_id}/verify",
                headers={"Authorization": f"Bearer {settings.flutterwave_secret_key}"},
            )
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError):
        logger.exception("Flutterwave transaction verification failed")
        raise HTTPException(status_code=502, detail="Payment verification is temporarily unavailable") from None
    if payload.get("status") != "success" or not isinstance(payload.get("data"), dict):
        raise HTTPException(status_code=502, detail="Payment provider returned an invalid verification response")
    return payload["data"]


async def _activate_verified_payment(
    db: AsyncSession,
    payment: PaymentTransaction,
    transaction_id: str,
) -> dict:
    # A completed payment is safe to return immediately; its status is only
    # written after a successful server-side verification.
    if payment.status == "successful":
        subscription = await db.get(Subscription, payment.subscription_id) if payment.subscription_id else None
        return {"status": "successful", "plan_id": payment.plan_id, "subscription_id": subscription.id if subscription else None}

    # Verify with the provider before taking database row locks. This avoids
    # holding an account lock during a potentially slow network request.
    verified = await _verify_flutterwave(transaction_id)
    expected_amount = Decimal(payment.amount_minor) / Decimal(100)
    try:
        paid_amount = Decimal(str(verified.get("amount", "0")))
    except InvalidOperation:
        paid_amount = Decimal("0")

    if (
        str(verified.get("id")) != str(transaction_id)
        or verified.get("status") != "successful"
        or verified.get("tx_ref") != payment.provider_reference
        or str(verified.get("currency", "")).upper() != payment.currency
        or paid_amount < expected_amount
    ):
        raise HTTPException(status_code=400, detail="Payment details could not be verified")

    # Serialize activation for this account, then re-read the payment to make
    # duplicate redirects/webhooks idempotent even when they race.
    await db.execute(
        select(User).where(User.id == payment.owner_id).with_for_update()
    )
    locked_result = await db.execute(
        select(PaymentTransaction)
        .where(PaymentTransaction.id == payment.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    payment = locked_result.scalar_one()
    if payment.status == "successful":
        subscription = await db.get(Subscription, payment.subscription_id) if payment.subscription_id else None
        return {"status": "successful", "plan_id": payment.plan_id, "subscription_id": subscription.id if subscription else None}

    now = datetime.now(timezone.utc)
    existing_result = await db.execute(
        select(Subscription)
        .where(Subscription.owner_id == payment.owner_id, Subscription.status == "active")
        .order_by(Subscription.created_at.desc())
        .limit(1)
    )
    subscription = existing_result.scalar_one_or_none()
    if subscription:
        prior_period_end = subscription.current_period_end
        if prior_period_end.tzinfo is None:
            prior_period_end = prior_period_end.replace(tzinfo=timezone.utc)
        period_start = (
            prior_period_end
            if subscription.plan_id == payment.plan_id and prior_period_end > now
            else now
        )
        subscription.plan_id = payment.plan_id
        subscription.currency = payment.currency
        subscription.amount_minor = payment.amount_minor
        subscription.status = "active"
        subscription.current_period_start = period_start
        subscription.current_period_end = period_start + timedelta(days=30)
        subscription.cancel_at_period_end = False
        subscription.updated_at = now
    else:
        subscription = Subscription(
            owner_id=payment.owner_id,
            plan_id=payment.plan_id,
            status="active",
            billing_provider="flutterwave",
            currency=payment.currency,
            amount_minor=payment.amount_minor,
            current_period_start=now,
            current_period_end=now + timedelta(days=30),
            cancel_at_period_end=False,
        )
        db.add(subscription)

    payment.status = "successful"
    payment.provider_transaction_id = str(transaction_id)
    payment.verified_at = now

    # A Family or Business purchase by an individual creates the workspace
    # so the owner can use shared workspace scan allowances. Existing workspaces are preserved.
    if payment.plan_id in {"family", "business"}:
        owner = await db.get(User, payment.owner_id)
        if owner and not owner.team_id:
            suffix = "Family" if payment.plan_id == "family" else "Workspace"
            team_name = f"{(owner.full_name or owner.email.split('@')[0])[:90]}'s {suffix}"
            team = Team(name=team_name[:120])
            db.add(team)
            await db.flush()
            owner.team_id = team.id
            owner.team_role = "owner"
            owner.is_admin = True

    await db.flush()
    payment.subscription_id = subscription.id
    await db.commit()
    return {"status": "successful", "plan_id": payment.plan_id, "subscription_id": subscription.id}


@router.get("/plans")
async def get_plans():
    """Return the public subscription catalogue; no account is required."""
    return {"plans": [_public_plan(PLANS["free"]), *[_public_plan(PLANS[key]) for key in ("personal_pro", "family", "business")]]}


@router.get("/me")
async def get_my_subscription(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    subscription = await get_subscription_for_user(db, user)
    if not subscription:
        plan = PLANS["free"]
        return {
            "plan": _public_plan(plan),
            "subscription": None,
            "limits": plan["limits"],
            "status": "free",
        }
    plan = PLANS.get(subscription.plan_id, PLANS["free"])
    return {
        "plan": _public_plan(plan, subscription.currency),
        "subscription": {
            "id": subscription.id,
            "status": subscription.status,
            "currency": subscription.currency,
            "current_period_start": subscription.current_period_start,
            "current_period_end": subscription.current_period_end,
            "cancel_at_period_end": subscription.cancel_at_period_end,
        },
        "limits": plan["limits"],
        "status": "active",
    }


@router.post("/checkout")
async def create_checkout(
    payload: CheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not settings.flutterwave_secret_key:
        raise HTTPException(status_code=503, detail="Payments are not enabled yet. Please try again later.")
    if user.team_id and user.team_role != "owner" and payload.plan_id in {"family", "business"}:
        raise HTTPException(status_code=403, detail="Only the workspace owner can purchase a shared workspace plan.")

    active_subscription = await get_subscription_for_user(db, user)
    if active_subscription and active_subscription.plan_id != payload.plan_id:
        raise HTTPException(
            status_code=409,
            detail="Your current plan is still active. You can change plans after it expires.",
        )
    pending_result = await db.execute(
        select(PaymentTransaction).where(
            PaymentTransaction.owner_id == user.id,
            PaymentTransaction.status == "pending",
            PaymentTransaction.created_at >= datetime.now(timezone.utc) - timedelta(minutes=35),
        ).order_by(PaymentTransaction.created_at.desc()).limit(1)
    )
    pending_payment = pending_result.scalar_one_or_none()
    if pending_payment:
        if (
            pending_payment.plan_id == payload.plan_id
            and pending_payment.currency == payload.currency
            and pending_payment.checkout_url
        ):
            return {
                "checkout_url": pending_payment.checkout_url,
                "tx_ref": pending_payment.provider_reference,
                "status": "pending",
            }
        raise HTTPException(
            status_code=409,
            detail="You already have a pending checkout. Complete it or wait for it to expire before choosing another plan.",
        )

    plan = PLANS[payload.plan_id]
    amount_minor = plan["prices"][payload.currency]
    if amount_minor <= 0:
        raise HTTPException(status_code=400, detail="The selected plan cannot be purchased")
    tx_ref = f"pg_{uuid.uuid4().hex}"
    payment = PaymentTransaction(
        owner_id=user.id,
        provider="flutterwave",
        provider_reference=tx_ref,
        plan_id=payload.plan_id,
        currency=payload.currency,
        amount_minor=amount_minor,
        status="pending",
    )
    db.add(payment)
    await db.commit()

    amount = f"{Decimal(amount_minor) / Decimal(100):.2f}"
    customer = {"email": user.email, "name": user.full_name or user.email}
    if payload.phone_number:
        customer["phone_number"] = payload.phone_number
    checkout_payload = {
        "tx_ref": tx_ref,
        "amount": amount,
        "currency": payload.currency,
        "redirect_url": f"{settings.frontend_url.rstrip('/')}/billing/return",
        "customer": customer,
        "customizations": {
            "title": "PhishGuard AI",
            "description": f"{plan['name']} monthly subscription",
        },
        "configuration": {"session_duration": 30, "max_retry_attempt": 3},
        "meta": {"owner_id": user.id, "plan_id": payload.plan_id},
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0)) as client:
            response = await client.post(
                "https://api.flutterwave.com/v3/payments",
                json=checkout_payload,
                headers={"Authorization": f"Bearer {settings.flutterwave_secret_key}", "Content-Type": "application/json"},
            )
            response.raise_for_status()
            result = response.json()
        checkout_url = result.get("data", {}).get("link")
        if result.get("status") != "success" or not checkout_url or not checkout_url.startswith("https://"):
            raise ValueError("Invalid checkout link returned by payment provider")
    except (httpx.HTTPError, ValueError, TypeError):
        logger.exception("Flutterwave checkout initialization failed")
        payment.status = "failed"
        await db.commit()
        raise HTTPException(status_code=502, detail="Could not start checkout. No subscription has been activated.") from None

    payment.checkout_url = checkout_url
    await db.commit()
    return {"checkout_url": checkout_url, "tx_ref": tx_ref, "status": "pending"}


@router.post("/verify")
async def verify_checkout(
    payload: VerifyRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PaymentTransaction).where(
            PaymentTransaction.provider_reference == payload.tx_ref,
            PaymentTransaction.owner_id == user.id,
            PaymentTransaction.provider == "flutterwave",
        )
    )
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment reference not found")
    return await _activate_verified_payment(db, payment, payload.transaction_id)


@router.post("/webhook/flutterwave")
async def flutterwave_webhook(
    request: Request,
    verif_hash: str | None = Header(default=None, alias="verif-hash"),
    db: AsyncSession = Depends(get_db),
):
    expected_hash = settings.flutterwave_webhook_hash
    if not expected_hash or not verif_hash or not hmac.compare_digest(verif_hash, expected_hash):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    try:
        event = await request.json()
        data = event.get("data") or {}
        tx_ref = data.get("tx_ref")
        transaction_id = data.get("id")
    except (ValueError, AttributeError):
        raise HTTPException(status_code=400, detail="Invalid webhook payload") from None
    if not tx_ref or not transaction_id or not str(transaction_id).isdigit() or len(str(transaction_id)) > 20:
        return {"received": True}
    result = await db.execute(
        select(PaymentTransaction).where(
            PaymentTransaction.provider_reference == str(tx_ref),
            PaymentTransaction.provider == "flutterwave",
        )
    )
    payment = result.scalar_one_or_none()
    if payment and payment.status != "successful" and event.get("event") == "charge.completed":
        try:
            await _activate_verified_payment(db, payment, str(transaction_id))
        except HTTPException:
            # Acknowledge an authenticated but unverified event; it grants no access.
            logger.warning("Flutterwave webhook did not verify for reference %s", tx_ref)
    return {"received": True}
