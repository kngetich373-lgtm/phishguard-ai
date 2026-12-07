# PhishGuard AI data retention

PhishGuard supports an opt-in, global retention policy for scan history and
alerts. The default is **disabled** so an upgrade never silently deletes
existing customer data.

## Configure the policy

Set this in the project-root `.env`:

```dotenv
# 0 disables automatic cleanup; choose 1–3650 to enable a policy.
DATA_RETENTION_DAYS=90
```

The policy is global for the deployment. It applies to individual and
team-scoped scans alike. When a scan expires, alerts attached to it are
removed even if the alert itself is newer; standalone alerts are removed
when their own creation date exceeds the retention period.

## Dry-run first

Run from the backend directory with the application's environment loaded:

```bash
cd backend
python -m app.jobs.retention
```

The command reports how many scans and alerts would be deleted. It does not
change the database.

## Apply cleanup

Only after reviewing the dry-run counts, execute:

```bash
python -m app.jobs.retention --apply
```

The cleanup deletes alerts before scans and commits both changes in one
database transaction. If the configured value is zero, the command exits
without deleting anything, even when `--apply` is supplied.

## Schedule it

Use an external scheduler rather than running an untracked background loop
inside every API worker. For a Docker Compose deployment, a daily host cron
entry can invoke the one-off command:

```cron
0 2 * * * cd /srv/phishguard-ai && docker compose -f docker-compose.production.yml exec -T backend python -m app.jobs.retention --apply >> /var/log/phishguard-retention.log 2>&1
```

Adapt the deployment path, compose filename, service name, and log handling
to the actual host. Verify a dry run and a database backup/restore drill
before enabling the scheduled `--apply` command in production.

This policy is separate from account deletion: account deletion removes the
departing user's personal records immediately, while team-owned scan history
is retained and anonymized when a team member leaves. The retention job later
removes records that exceed the deployment-wide age limit.
