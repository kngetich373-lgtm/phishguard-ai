# PhishGuard AI billing setup

## Current implementation scope

The monetization foundation adds:
- Public plan catalogue: `GET /api/billing/plans`.
- Authenticated subscription lookup: `GET /api/billing/me`.
- Authenticated hosted checkout: `POST /api/billing/checkout`.
- Server-side transaction verification: `POST /api/billing/verify`.
- Signed Flutterwave webhook receiver: `POST /api/billing/webhook/flutterwave`.
- Monthly URL, SMS and email scan quotas for signed-in accounts.
- Shared scan quotas for Family and Business workspaces; existing team invitation permissions and behavior remain unchanged.
- Alembic migration `a41b9c7d2e60`.

The first release uses 30-day prepaid subscriptions with manual renewal. It does not silently auto-renew cards or M-Pesa payments. Automatic recurring card billing will be added only after the merchant's Flutterwave plan IDs and recurring webhook lifecycle are configured and tested.

## Merchant configuration

1. Create and verify a Flutterwave merchant account and enable the payment methods you intend to accept (KES M-Pesa and cards, plus cards for USD).
2. Configure the following secrets on the backend deployment (Render), never in Vercel or frontend variables:
   - `FLW_SECRET_KEY`: Flutterwave secret API key.
   - `FLW_WEBHOOK_HASH`: a long random webhook secret hash configured to match the Flutterwave dashboard.
3. Configure the Flutterwave webhook URL as:
   `https://phishguard-api-1bhh.onrender.com/api/billing/webhook/flutterwave`
4. Enable successful charge notifications in Flutterwave.
5. Set the frontend origin in the backend `FRONTEND_URL` setting so the hosted checkout redirects to `/billing/return`.

Do not paste merchant secrets into GitHub, chat, source files, or Vercel public environment variables.

## Database migration

Before enabling checkout in production, take a verified database backup and run the migration from the backend deployment environment:

```bash
cd backend
alembic upgrade head
```

The migration creates `subscriptions` and `payment_transactions`. The application intentionally does not create production tables through SQLAlchemy `create_all`. The backend Dockerfile and production Compose command already run `alembic upgrade head` before starting the API. If Render is configured with a native Python runtime instead of the Dockerfile, its start command must run the migration first.

## Payment verification and activation

The browser redirect is not proof of payment. The API calls Flutterwave's transaction verification endpoint and checks the provider transaction ID, generated transaction reference, successful status, currency and amount before activating a subscription. The webhook signature is checked with constant-time comparison and the transaction is independently verified. Duplicate callbacks are idempotent.

## Current plan limits

Limits are enforced server-side for signed-in accounts. Free quotas reset on the first day of each UTC calendar month; paid quotas use the subscription billing period. Family and Business quotas are shared across their workspace seats:
- Free: 300 URL, 30 SMS and 10 email scans per calendar month.
- Personal Pro: 5,000 URL, 500 SMS and 100 email scans per calendar month.
- Family: 15,000 URL, 1,500 SMS and 300 email scans per subscription period, shared across the existing team workspace.
- Business: 50,000 URL, 5,000 SMS and 1,000 email scans per subscription period, shared across the existing team workspace.

Anonymous scans continue to use the existing IP-based API rate limits; monthly account quotas apply after sign-in. Scan quotas are counted from persisted scan records. Concurrent requests may briefly race at the exact quota boundary; an atomic usage ledger is a follow-up before high-volume commercial launch. A dedicated atomic usage ledger is a follow-up before high-volume commercial launch.

## Before public launch

- Run backend and frontend test suites and verify the Alembic upgrade on a staging database.
- Configure Flutterwave sandbox credentials and test success, cancellation, failure, duplicate webhook, invalid signature, and mismatched amount/currency cases.
- Confirm KES M-Pesa and international card availability on the verified merchant account.
- Confirm the actual merchant fee schedule and adjust prices after measuring infrastructure and payment costs.
- Add automated renewal reminders and cancellation controls before introducing automatic recurring billing.
