"""Low-cardinality Prometheus metrics and authorization helpers."""
from __future__ import annotations

import hmac

from prometheus_client import Counter, Histogram

HTTP_REQUESTS = Counter(
    "phishguard_http_requests_total",
    "Completed HTTP requests",
    ("method", "route", "status_code"),
)
HTTP_REQUEST_DURATION = Histogram(
    "phishguard_http_request_duration_seconds",
    "HTTP request duration in seconds",
    ("method", "route"),
    buckets=(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10),
)


def metrics_authorized(provided_token: str | None, configured_token: str) -> bool:
    if not provided_token or len(configured_token) < 32:
        return False
    return hmac.compare_digest(provided_token, configured_token)


def record_http_request(method: str, route: str, status_code: int, duration_seconds: float) -> None:
    HTTP_REQUESTS.labels(method=method, route=route, status_code=str(status_code)).inc()
    HTTP_REQUEST_DURATION.labels(method=method, route=route).observe(duration_seconds)
