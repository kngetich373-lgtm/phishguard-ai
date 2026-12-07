# Production smoke verification

This is a read-only post-deployment check. It does not create accounts, submit scans, modify data, or expose secrets.

## Run against the deployed backend

From the repository root, with Python 3.10+:

```sh
python3 scripts/production_smoke.py --api-url https://YOUR_API_HOST
```

The script checks:

- `GET /api/health` returns HTTP 200 and `{"status":"ok"}`.
- `GET /api/ready` returns HTTP 200 and `{"status":"ready"}`; this is the live database readiness check.
- `GET /openapi.json` is available and includes the URL, SMS, and email scanner routes.

It requires HTTPS by default, validates TLS certificates using Python's standard trust store, and uses a 10-second timeout per request. For a local HTTP instance only:

```sh
python3 scripts/production_smoke.py --api-url http://127.0.0.1:8000 --allow-http
```

A non-zero exit code means at least one check failed. Do not disable TLS verification to make a production check pass.

## Before declaring a release production-ready

1. Run the smoke script against the actual public API host and save the timestamped output in the release record.
2. Open the public frontend in a clean browser session; verify login, logout, URL/SMS/email scan UX, mobile navigation, and authenticated dashboard access.
3. Confirm production is using PostgreSQL and Redis, not SQLite or in-memory rate limiting. Confirm the deployment has applied all Alembic migrations.
4. Verify backup encryption, integrity checks, retention and off-host storage. Perform a restore into a separate disposable database and verify row counts and application startup before relying on the backup.
5. Confirm alerting for failed readiness checks, elevated 5xx rates, exhausted database connections, Redis failures, and backup failures.
6. Confirm the configured data-retention policy and its scheduled execution. `DATA_RETENTION_DAYS=0` disables automatic deletion; setting a non-zero value alone does not schedule the cleanup job.
7. Verify that TLS, exact CORS origins, secrets, and the private metrics endpoint are configured as intended.

## Interpretation

A passing GitHub CI run proves that the tested code builds and its automated checks pass. A passing Vercel status check proves that the provider check completed. Neither result alone proves that the live backend, database, Redis, DNS, TLS, scheduled jobs, or user workflows are healthy. Record the actual public API URL and smoke-test output before marking live deployment verification complete.
