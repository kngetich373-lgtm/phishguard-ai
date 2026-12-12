# PhishGuard AI — Production Readiness Gates

This document is the release checklist for moving PhishGuard AI from pre-production to a controlled production launch. A green unit-test run or successful container build is necessary, but it is not evidence that phishing detection is accurate or that the service is safe to operate for customers.

## Current release classification

**Pre-production candidate — not approved for public production or paid customer use.**

The repository contains a React/Vite frontend, FastAPI backend, SQLAlchemy persistence, URL/SMS/email scanning, authentication and team controls, Docker deployment definitions, PostgreSQL migrations, Redis-backed rate limiting/alert infrastructure, and CI checks. The items below distinguish implemented code from operational evidence that still has to be produced.

## Release gates

| Gate | Required evidence | Current state |
|---|---|---|
| Build and regression | Backend tests, frontend tests/build, Docker image builds | CI is configured; current Phase 8 run must pass |
| Production container topology | Compose validation and full stack startup/readiness smoke test | Added to Phase 8 CI; awaiting run result |
| Database | PostgreSQL migration from empty database and upgrade from prior supported schema; backup/restore test | Migration CI exists; backup/restore drill outstanding |
| Secrets and configuration | Production secret manager or protected environment variables; no placeholders; HTTPS-only CORS; no public DB/Redis | Startup validation and production Compose exist; real environment not provisioned |
| Transport security | Public HTTPS endpoint, valid certificate, secure proxy headers, HSTS verification | External TLS proxy/load balancer and domain still required |
| Application security | Independent authorization review, abuse tests, penetration test, dependency and static analysis | Automated unit/security tests and dependency audits exist; independent assessment outstanding |
| URL detection | Independent, time-split labelled corpus; per-class precision/recall, false-positive and false-negative analysis; model/version provenance | Synthetic smoke fixtures only; not a real-world benchmark |
| SMS detection | Representative labelled smishing/legitimate corpus across regions, languages, senders and message styles; calibrated thresholds | Rule engine and optional model interface exist; representative benchmark outstanding |
| Email detection | Representative phishing/legitimate corpus, parsed authentication headers, sender alignment and attachment/link analysis | Manual subject/body/sender scanning exists; Gmail OAuth is not implemented |
| Threat intelligence | Authenticated provider integration, timeouts, caching, provider provenance, outage/degraded-mode tests | Provider architecture is not evidence of live integration; supported live providers must be implemented and configured |
| Analyst response | Case/incident lifecycle, evidence preservation, ownership, assignment, audit trail, safe response playbooks and closure | Scan/alert workflow exists; full incident lifecycle remains outstanding |
| Observability | Centralized logs, metrics scraping, actionable alert rules, error tracking, uptime checks and on-call ownership | Structured request logs and optional Prometheus endpoint exist; external monitoring is not wired |
| Data governance | Published retention policy, scheduled deletion, export/deletion verification, encrypted backups, access audit | Retention setting exists; scheduled enforcement and operational evidence outstanding |
| Resilience | Restore drill, database/Redis failure tests, rollback procedure, capacity/load test and recovery objectives | Some dependency-failure handling is tested; operational drills outstanding |
| Commercial readiness | Terms/privacy notices, support process, pricing, billing/payment integration and customer onboarding | Not established by the current code audit |

## Detection acceptance criteria

Do not advertise a universal accuracy percentage or promise that a SAFE verdict guarantees a link/message is benign.

For each modality, report at minimum:
- Dataset source, licence/permission, collection date, label definition and duplicate handling.
- Separate training, validation and untouched test partitions, preferably split by time and campaign/domain to reduce leakage.
- Confusion matrix, precision, recall, F1, false-positive rate and false-negative rate.
- Results by language, message type, URL class and other meaningful subgroups.
- Threshold selection rationale and calibration assessment.
- Model artifact hash/version, training code and reproducible evaluation command.
- Degraded-mode behaviour when DNS, WHOIS, threat-intelligence or model services are unavailable.

The synthetic datasets under backend/datasets/smoke/ are regression fixtures only. They must not be used to claim production detection performance.

## Controlled launch sequence

1. Merge the reviewed security/team/evaluation foundation and its Phase 8 follow-up only after all required checks pass.
2. Provision a staging environment with PostgreSQL, Redis, protected secrets, HTTPS and monitoring.
3. Run migrations, full integration tests, security testing, detection benchmark and load testing in staging.
4. Exercise backup restoration, database/Redis outage, rollback and incident-response procedures.
5. Launch to a small, monitored pilot with explicit limitations and a human review path for high-impact decisions.
6. Expand access only after pilot metrics, false-positive handling, support and incident procedures meet agreed service objectives.

## Environment-specific inputs still needed

A real deployment requires the project owner to provision and control:
- A production domain and hosting/TLS endpoint.
- Protected production SECRET_KEY, PostgreSQL credentials and Redis password.
- SMTP credentials if verification, password recovery or team invitations are enabled.
- Google Cloud OAuth credentials and consent-screen configuration if Gmail mailbox scanning is required.
- Credentials for any selected threat-intelligence providers.
- A backup destination, monitoring destination and an accountable incident-response contact.

Never commit production credentials or use the disposable values in CI as real secrets.
