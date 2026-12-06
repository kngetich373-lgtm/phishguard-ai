"""Optional Google Web Risk Lookup API integration.

The full URL is sent to Google only when THREAT_INTEL_ENABLED=true and an
API key is configured. This uses the commercial Web Risk API, not the
non-commercial/deprecated Safe Browsing API. Only positive matches are
cached, and only until Google's returned expireTime.
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import get_settings

_ENDPOINT = "https://webrisk.googleapis.com/v1/uris:search"
_THREAT_TYPES = ("MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE")
_CACHE_MAX_ENTRIES = 5000
_CACHE: dict[str, tuple[float, "WebRiskResult"]] = {}
_CACHE_LOCK = threading.Lock()


@dataclass(frozen=True)
class WebRiskResult:
    status: str  # disabled | clean | match | unavailable
    threat_types: tuple[str, ...] = ()
    cache_hit: bool = False
    error_code: str | None = None

    def to_risk_factor(self) -> dict | None:
        if self.status != "match":
            return None
        labels = ", ".join(self.threat_types) or "known threat"
        return {
            "points": 90,
            "reason": (
                "Google Web Risk identified this exact URL on a threat list "
                f"({labels}); treat it as Very Malicious"
            ),
        }


def _cache_key(url: str, api_key: str) -> str:
    # Never retain the submitted URL or API key in the cache key.
    return hashlib.sha256((api_key + "\0" + url).encode("utf-8")).hexdigest()


def _expiry_timestamp(value: str) -> float:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.timestamp()


def check_url_reputation(url: str) -> WebRiskResult:
    """Check one URL. Provider/network errors return unavailable, never clean."""
    settings = get_settings()
    if not settings.threat_intel_enabled:
        return WebRiskResult(status="disabled")
    api_key = settings.google_web_risk_api_key.strip()
    if not api_key:
        return WebRiskResult(status="unavailable", error_code="not_configured")

    key = _cache_key(url, api_key)
    now = time.time()
    with _CACHE_LOCK:
        cached = _CACHE.get(key)
        if cached and now < cached[0]:
            result = cached[1]
            return WebRiskResult(
                status=result.status,
                threat_types=result.threat_types,
                cache_hit=True,
            )
        if cached:
            _CACHE.pop(key, None)

    query = [("key", api_key), ("uri", url)]
    query.extend(("threatTypes", threat_type) for threat_type in _THREAT_TYPES)
    request = Request(
        f"{_ENDPOINT}?{urlencode(query)}",
        headers={"Accept": "application/json", "User-Agent": "PhishGuard-AI/1.0"},
        method="GET",
    )
    try:
        with urlopen(request, timeout=settings.threat_intel_timeout_seconds) as response:
            if response.status != 200:
                return WebRiskResult(status="unavailable", error_code="http_error")
            payload = json.loads(response.read().decode("utf-8") or "{}")
        if not isinstance(payload, dict):
            return WebRiskResult(status="unavailable", error_code="invalid_response")

        threat = payload.get("threat")
        if not threat:
            # Web Risk provides no expiry for a no-match response; do not cache it.
            return WebRiskResult(status="clean")
        if not isinstance(threat, dict):
            return WebRiskResult(status="unavailable", error_code="invalid_response")
        raw_types = threat.get("threatTypes") or []
        if not isinstance(raw_types, list):
            return WebRiskResult(status="unavailable", error_code="invalid_response")
        threat_types = tuple(sorted({
            str(item) for item in raw_types if item in _THREAT_TYPES
        }))
        if not threat_types:
            return WebRiskResult(status="unavailable", error_code="invalid_response")
        expires_at = _expiry_timestamp(str(threat.get("expireTime", "")))
        if expires_at <= time.time():
            return WebRiskResult(status="unavailable", error_code="expired_match")
        result = WebRiskResult(status="match", threat_types=threat_types)
        with _CACHE_LOCK:
            if len(_CACHE) >= _CACHE_MAX_ENTRIES:
                oldest = min(_CACHE, key=lambda item: _CACHE[item][0])
                _CACHE.pop(oldest, None)
            _CACHE[key] = (expires_at, result)
        return result
    except HTTPError as exc:
        result = WebRiskResult(status="unavailable", error_code=f"http_{exc.code}")
    except (URLError, TimeoutError, OSError):
        result = WebRiskResult(status="unavailable", error_code="network_error")
    except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
        result = WebRiskResult(status="unavailable", error_code="invalid_response")
    return result
