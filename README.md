# PhishGuard AI

AI-assisted phishing detection platform: URL scanning, SMS ("smishing")
analysis, email/Gmail scanning, real-time alerts, team dashboards, and a
public API — built as a full working product, not a mockup.

Every scan runs through a transparent, explainable heuristic engine and
returns **why** it made its call, not just a score.

---

## 1. Project structure

```
phishguard-ai/
├── backend/                     Python / FastAPI API server
│   ├── app/
│   │   ├── main.py              FastAPI app entrypoint, router wiring, CORS
│   │   ├── config.py            Env-var driven settings (pydantic-settings)
│   │   ├── database.py          Async SQLAlchemy engine/session (SQLite or Postgres)
│   │   ├── models.py            ORM tables: users, teams, scans, alerts, api_keys
│   │   ├── schemas.py           Pydantic request/response models
│   │   ├── auth.py              Password hashing + JWT issuance/verification
│   │   ├── routers/             One file per feature area
│   │   │   ├── auth.py              /api/auth/*        register, login, me
│   │   │   ├── url_scanner.py       /api/scan/url       URL phishing scan
│   │   │   ├── sms_analyzer.py      /api/scan/sms       SMS smishing scan
│   │   │   ├── email_scanner.py     /api/scan/email     Email scan + Gmail OAuth scaffold
│   │   │   ├── alerts.py            /api/alerts/*       alert feed + WebSocket
│   │   │   ├── reports.py           /api/reports/*      dashboard summary, history, API keys
│   │   │   └── team.py              /api/team/*         team roster, invites
│   │   ├── services/             The actual detection logic (the "AI")
│   │   │   ├── url_detection.py     Heuristic URL risk scoring engine
│   │   │   ├── sms_detection.py     Heuristic SMS risk scoring engine
│   │   │   ├── email_detection.py   Heuristic email risk scoring engine
│   │   │   ├── scoring.py           Shared score → verdict classification
│   │   │   └── websocket_manager.py In-memory pub/sub for live alerts
│   │   └── ml/                   Bundled ML model plus named-feature inference
│   ├── requirements.txt
│   ├── .env.example              Copy to .env and fill in real secrets
│   └── Dockerfile
│
├── frontend/                    React / Vite / Tailwind single-page app
│   ├── src/
│   │   ├── main.jsx              React root, router, auth context wiring
│   │   ├── App.jsx                Route table
│   │   ├── api/client.js          Axios client + every backend call, in one place
│   │   ├── context/AuthContext.jsx  Login state, JWT storage, current user
│   │   ├── components/            Sidebar, RiskGauge, Card/Button/Badge, ProtectedRoute
│   │   └── pages/                 Landing, Login, Register, UrlScanner, SmsAnalyzer,
│   │                               EmailScanner, Alerts, Dashboard, Reports, Team, ApiAccess
│   ├── package.json
│   ├── vite.config.js             Dev server + /api proxy to backend on :8000
│   ├── tailwind.config.js         Design tokens (colors, type, shadows)
│   └── Dockerfile / nginx.conf
│
├── docker-compose.yml            Runs backend + frontend together
├── .env.example                  Canonical environment template
├── ENVIRONMENT_SETUP.md          Environment setup and validation guide
└── README.md                     You are here
```

---

## 2. Language / framework choices, and why

| Layer | Choice | Why |
|---|---|---|
| Backend language | **Python 3.12** | Best ecosystem for text/NLP heuristics and for later swapping in a real ML model (scikit-learn / PyTorch) without a rewrite. |
| Backend framework | **FastAPI** | Async by default (matters for the WebSocket alert feed), automatic OpenAPI docs at `/docs` for the "API Access" page, and Pydantic gives you request validation for free. |
| Database | **SQLite by default, Postgres-ready** | SQLite needs zero setup for local dev/demo. Swapping to Postgres is a one-line `DATABASE_URL` change (SQLAlchemy async engine already supports both) — do this before real production traffic. |
| Auth | **JWT (PyJWT) + bcrypt (passlib)** | Stateless tokens scale horizontally; industry-standard password hashing. |
| Frontend language | **JavaScript (React 18)** | Fastest path to a polished, componentized dashboard; huge ecosystem for charts (Recharts) and icons (lucide-react) used here. |
| Frontend build tool | **Vite** | Near-instant dev server reloads, small production bundles. |
| Styling | **Tailwind CSS** | Consistent design tokens (see `tailwind.config.js`) without hand-rolled CSS files scattered across 10+ pages. |
| Real-time alerts | **Native WebSockets** | No extra infra needed for a single-instance deployment. Documented upgrade path to Redis pub/sub for multi-instance scaling (see comment in `websocket_manager.py`). |
| Packaging | **Docker + docker-compose** | One command (`docker compose up`) runs the whole stack identically on any machine. |

**On the "AI" in the detection engines:** the scanners use a transparent,
rule-based scoring model (documented signal-by-signal in
`services/url_detection.py`, `sms_detection.py`, `email_detection.py`)
rather than an opaque black-box classifier. That was a deliberate choice:
every verdict comes with plain-English reasons ("uses a raw IP address",
"domain closely mimics paypal.com"), which is what makes the product
trustworthy and debuggable. The `app/ml/` folder is a marked extension
point — swap `score_url()` for a trained gradient-boosted or transformer
classifier later without touching any router or frontend code, as long as
you keep the `(score: float, reasons: list[str])` return shape.

---

## 3. Running it locally (no Docker)

**Backend:**
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate      # optional but recommended
pip install -r requirements.txt
cd ..
cp .env.example .env                                     # replace the SECRET_KEY placeholder
cd backend
python -m app.run
```
Backend runs at `http://localhost:8000`. Interactive API docs: `http://localhost:8000/docs`.

**Frontend** (in a second terminal):
```bash
cd frontend
npm ci
npm run dev
```
Frontend runs at `http://localhost:5173` and proxies `/api` calls to the backend automatically.

Open `http://localhost:5173` — the app works immediately with no signup
required for the detection tools (URL Scanner, SMS Analyzer, Email
Scanner, Alerts). Create an account to unlock Team Dashboard, Reporting
Suite, Team management, and API Access.

---

## 4. Running it with Docker (recommended for a real deployment)

```bash
cd phishguard-ai
cp .env.example .env                    # replace the SECRET_KEY placeholder
docker compose up --build
```
- Frontend: `http://localhost`
- Backend API: `http://localhost:8000`

`docker-compose.yml` wires the two containers together and proxies
`/api` and the WebSocket upgrade from nginx to the backend container.

---

## 5. Before you take this to production

This is a real, working full-stack app, not a demo shell — but a few
things are intentionally left as documented next steps rather than guessed at:

1. **Generate a real `SECRET_KEY`**: `openssl rand -hex 32`, put it in the root `.env`. Never ship the placeholder.
2. **Switch to Postgres**: set `APP_ENV=production` and `DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/phishguard` in the root `.env`.
3. **Gmail integration**: the OAuth flow is scaffolded but not wired to live credentials (that requires *your own* Google Cloud OAuth client — a security/consent-screen decision only you should make). See the detailed inline comment in `backend/app/routers/email_scanner.py`.
4. **Multi-instance alerts**: the WebSocket manager is in-memory and works great for a single backend process. If you scale to multiple API workers/containers, back it with Redis pub/sub instead (noted in `websocket_manager.py`).
5. **Threat-intel enrichment**: the commercial Google Web Risk Lookup API is disabled by default and requires `THREAT_INTEL_ENABLED=true`, `GOOGLE_WEB_RISK_API_KEY`, and separate per-scan user consent. URL scans send the full URL (including path/query) only when the user checks the consent box. SMS/email scans send only extracted embedded URLs, not message/email text, subject, or sender. Provider outages are treated as unavailable, never as clean.
6. **Operational readiness**: configure TLS termination, encrypted backups and restore drills, monitoring/alerting, and an incident-response process before public launch. Rate limiting is enabled; production requires Redis and fails closed if Redis protection is unavailable.

---

## 6. Detection engine reference

| Signal category | URL | SMS | Email |
|---|:---:|:---:|:---:|
| Urgency / pressure language | | ✅ | ✅ |
| Credential/OTP harvesting keywords | ✅ (path/query) | ✅ | ✅ |
| Typosquatting / brand impersonation | ✅ | | ✅ (sender domain mismatch) |
| Punycode / homograph domains | ✅ | | |
| IP-address hosts | ✅ | | |
| URL shorteners | ✅ | (via embedded link) | (via embedded link) |
| Suspicious TLDs | ✅ | | |
| Prize/lottery bait | | ✅ | ✅ |
| Delivery/shipping spoof | | ✅ | |
| Attachment lures | | | ✅ |

URL risk scores are 0–100 and classified: **exactly 0 = Safe · 0 < score < 65 = Suspicious · 65 ≤ score < 85 = Malicious · 85 ≤ score ≤ 100 = Very Malicious.** A positive risk score is never labeled Safe. Official-domain allowlisting is exact registrable-domain matching; lookalike domains and deceptive subdomains are not trusted.


## Operational health and request tracing

The API exposes `/api/health` and `/api/health/live` for liveness checks and `/api/ready` for readiness. Readiness checks the database and, in production, the Alembic migration state and configured Redis service. Configure your load balancer/container orchestrator to restart unhealthy instances based on liveness and route traffic only to ready instances. Every response includes an `X-Request-ID`; valid caller-provided IDs are preserved, while invalid values are replaced with a generated UUID. Structured request-completion logs include the request ID, method, path (never query parameters), status, and duration. Do not place credentials or personal data in custom request IDs.

## Prometheus metrics

An optional `/metrics` endpoint exports request counters and latency histograms with bounded labels (HTTP method, route template, and status code). It is disabled by default. To enable it, set `METRICS_ENABLED=true` and provide a random `METRICS_TOKEN` of at least 32 characters. Scrapers must send `Authorization: Bearer <token>` or `X-Metrics-Token`. Keep the endpoint on a private network and do not publish it through the public reverse proxy. Metrics do not include request bodies, query strings, raw paths, email addresses, or scanned URLs.

## Multi-factor authentication

Users can configure TOTP-based MFA from the Account Security page. Enabling MFA issues ten single-use recovery codes; the raw codes are shown once, while only SHA-256 hashes are stored. Each recovery code can be used once at login as an alternative to a TOTP code. Disabling MFA requires a fresh TOTP code and invalidates existing sessions. Recovery codes are deleted when MFA is disabled or the account is deleted. Keep the displayed codes in a secure password manager; they are not recoverable by support.

Team owners can transfer ownership to another verified member from the Team page or via `POST /api/team/transfer-ownership`. The former owner becomes an admin, the new owner receives the owner role, and both accounts' active sessions are revoked. This allows the former owner to proceed with account deletion without orphaning a team.

## Privacy controls and data retention

Authenticated users can export their personal account profile, scan history, and alerts as JSON with `GET /api/privacy/export`, or permanently delete their personal scan history and associated alerts with `DELETE /api/privacy/scans`. These operations do not delete the account or other team members' records. Team administrators should review the impact of deleting scans they created that are visible to their team.

Set `SCAN_RETENTION_DAYS` to a value from 1 to 3650 to enable automatic age-based deletion of scan records and their related alerts. The default `0` disables automatic scan deletion. Run the cleanup command from `backend/`:

```bash
python scripts/retention_cleanup.py              # dry run
python scripts/retention_cleanup.py --execute    # apply deletion
```

Schedule the `--execute` command using your deployment's trusted scheduler only after choosing a retention period that matches your legal and product requirements. Expired one-time tokens, expired/revoked refresh tokens, and expired revoked-access-token records are cleaned on each execution even when scan retention is disabled. Configure backups separately; retention cleanup does not purge historical backups.

## Detection evaluation

Run the deterministic, offline URL-scanner evaluation against a labelled CSV (`url,label`, with labels `legitimate` or `phishing`):

```bash
cd backend
python scripts/evaluate_detection.py datasets/smoke/url_detection_smoke.csv
python scripts/evaluate_detection.py datasets/smoke/url_detection_smoke.csv --include-results
```

The evaluator supports URL, SMS, and email datasets. URL CSV files require `url,label`; SMS requires `message,label` (optional `sender`); email requires `body,label` (optional `subject` and `sender`). Use `--type url|sms|email` to select the engine:

```bash
python scripts/evaluate_detection.py datasets/smoke/sms_smoke.csv --type sms
python scripts/evaluate_detection.py datasets/smoke/email_smoke.csv --type email
```

The evaluator disables live WHOIS, DNS, certificate-transparency, redirect, and external threat-intelligence requests, including link checks embedded in SMS and email. It reports precision, recall, F1, accuracy, false-positive/false-negative rates, confusion counts, and verdict distribution. The checked-in smoke dataset is synthetic and is only a pipeline/regression fixture; its metrics are **not** a claim of real-world accuracy. Production calibration requires a large, independently labelled, current, geographically diverse dataset with domain-level and time-based separation to avoid leakage.

## Production deployment

The production stack is defined in `docker-compose.production.yml`. It uses
PostgreSQL, password-protected Redis, non-root application containers, and
database migrations before the API starts.

Configure the root `.env` before deployment:
- `APP_ENV=production`, `DEBUG=false`, and a freshly generated `SECRET_KEY`
- `DATABASE_URL=postgresql+asyncpg://USER:PASSWORD@postgres:5432/DATABASE`
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and a strong `REDIS_PASSWORD`
- `FRONTEND_URL` and `CORS_ORIGINS` set to the public HTTPS application origin
- SMTP settings if email verification or team invitations are enabled

Validate the resolved configuration with
`docker compose -f docker-compose.production.yml config`, then start it with
`docker compose -f docker-compose.production.yml up -d --build`.

The frontend container listens on port 8080 and should sit behind a trusted
TLS-terminating reverse proxy or managed load balancer. The production Compose
network gives the frontend a fixed private IP, and Uvicorn trusts forwarded
client-IP headers only from that proxy. If the default `172.30.0.0/24` subnet
conflicts with your network, change `APP_NETWORK_SUBNET` and
`FRONTEND_CONTAINER_IP` together in `.env`. Do not expose the backend,
PostgreSQL, or Redis ports publicly. Configure automated encrypted database backups and test restoration before accepting production data.


### PostgreSQL backup and restore drill

The backend includes a backup script that uses PostgreSQL custom-format dumps, restrictive file permissions, SHA-256 checksums, age encryption, and configurable local retention. By default it refuses to create an unencrypted backup.

```bash
cd backend
export DATABASE_URL='postgresql+asyncpg://USER:PASSWORD@HOST:5432/DATABASE'
export BACKUP_DIR='/secure-backup-volume/phishguard'
export AGE_RECIPIENT='age1...'  # public recipient key; keep the private identity offline
bash scripts/backup_postgres.sh
```

Schedule this command using a trusted host scheduler and copy encrypted backups to a separate failure domain (for example, a separate cloud account/region with object-lock/versioning). Keep the age private identity outside the application host. Set `BACKUP_RETENTION_DAYS` (1–3650) according to your policy. The script sets restrictive permissions but does not itself provision offsite storage, object lock, or key management.

Restore only to a dedicated recovery database, never directly over the live production database:

```bash
export RESTORE_DATABASE_URL='postgresql://RECOVERY_USER:PASSWORD@RECOVERY_HOST:5432/RECOVERY_DATABASE'
export AGE_IDENTITY='/secure/offline/path/age-identity.txt'
export CONFIRM_RESTORE=YES
bash scripts/restore_postgres.sh /secure-backup-volume/phishguard/phishguard-YYYYMMDDTHHMMSSZ.dump.age
```

The restore command verifies the checksum and requires explicit confirmation. It uses `pg_restore --clean --if-exists`, so the selected recovery database is destructively replaced. After restoration, run migrations, application smoke tests, account/login checks, scanner regression tests, and a data-integrity review before promoting the recovered environment. Record achieved recovery-point and recovery-time objectives from recurring drills.

