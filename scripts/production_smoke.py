#!/usr/bin/env python3
"""Read-only production smoke checks for a deployed PhishGuard API."""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit


def request_json(url: str, timeout: float) -> tuple[int, dict]:
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": "PhishGuard-Production-Smoke/1.0"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        status = response.status
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError(f"{url} returned JSON that was not an object")
    return status, payload


def validate_base_url(value: str, allow_http: bool) -> str:
    value = value.rstrip("/")
    parsed = urlsplit(value)
    allowed_schemes = {"https"} if not allow_http else {"https", "http"}
    if parsed.scheme not in allowed_schemes or not parsed.hostname:
        expected = "https://" if not allow_http else "https:// or http://"
        raise ValueError(f"API URL must be an absolute {expected} URL")
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("API URL must not contain credentials, query parameters, or fragments")
    return value


def run_checks(api_url: str, timeout: float) -> list[str]:
    passed: list[str] = []
    checks = (
        ("/api/health", "ok"),
        ("/api/ready", "ready"),
    )
    for path, expected in checks:
        status, payload = request_json(f"{api_url}{path}", timeout)
        if status != 200 or payload.get("status") != expected:
            raise RuntimeError(
                f"{path}: expected HTTP 200 and status={expected!r}; "
                f"received HTTP {status}, status={payload.get('status')!r}"
            )
        passed.append(f"{path}: HTTP {status}, status={expected}")

    status, schema = request_json(f"{api_url}/openapi.json", timeout)
    if status != 200:
        raise RuntimeError(f"/openapi.json: expected HTTP 200, received {status}")
    paths = schema.get("paths")
    if not isinstance(paths, dict):
        raise RuntimeError("/openapi.json did not contain a paths object")
    required = ("/api/scan/url", "/api/scan/sms", "/api/scan/email")
    missing = [path for path in required if path not in paths]
    if missing:
        raise RuntimeError("OpenAPI is missing expected scanner routes: " + ", ".join(missing))
    passed.append("/openapi.json: scanner routes present")
    return passed


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run read-only health, readiness, and API-schema checks against a deployed PhishGuard API."
    )
    parser.add_argument("--api-url", required=True, help="Backend origin, for example https://api.example.com")
    parser.add_argument("--timeout", type=float, default=10.0, help="Per-request timeout in seconds (default: 10)")
    parser.add_argument(
        "--allow-http",
        action="store_true",
        help="Permit plain HTTP for local/staging checks; HTTPS is required by default.",
    )
    args = parser.parse_args()
    if args.timeout <= 0:
        parser.error("--timeout must be greater than zero")
    try:
        api_url = validate_base_url(args.api_url, args.allow_http)
        results = run_checks(api_url, args.timeout)
    except (ValueError, RuntimeError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    for result in results:
        print(f"PASS: {result}")
    print(f"Production smoke checks passed ({len(results)} checks).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
