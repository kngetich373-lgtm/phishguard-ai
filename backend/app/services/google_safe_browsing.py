"""Optional Google Safe Browsing v4 URL reputation lookup.

Full URLs are sent to Google only when THREAT_INTEL_ENABLED=true and an API
key is configured. No URL is written to logs. Successful results are cached
by a one-way URL digest; provider failures are neutral and never mean Safe.
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import get_settings

_ENDPOINT = "https://safebrowsing.googleapis.com/v4/threatMatches:find"
_CACHE_TTL_SECONDS = 15 * 60
_CACHE_MAX_ENTRIES = 5000
_CACHE: dict[str, tuple[float, "SafeBrowsingResult"]] = {}
_CACHE_LOCK = threading.Lock()


@dataclass(frozen=True)
class SafeBrowsingResult:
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
                "Google Safe Browsing reported this exact URL as a threat "
                f"({labels}); treat it as Very Malicious"
            ),
        }


def _cache_key(url: str, api_key: str) -> str:
    # Never retain the submitted URL or API key in the cache key.
    return hashlib.sha256((api_key + "\0" + url).encode("utf-8")).hexdigest()


def check_url_reputation(url: str) -> SafeBrowsingResult:
    """Check one URL. Provider/network errors return unavailable, never clean."""
    settings = get_settings()
    if not settings.threat_intel_enabled:
        return SafeBrowsingResult(status="disabled")
    api_key = settings.google_safe_browsing_api_key.strip()
    if not api_key:
        return SafeBrowsingResult(status="unavailable", error_code="not_configured")

    key = _cache_key(url, api_key)
    now = time.monotonic()
    with _CACHE_LOCK:
        cached = _CACHE.get(key)
        if cached and now - cached[0] < _CACHE_TTL_SECONDS:
            result = cached[1]
            return SafeBrowsingResult(
                status=result.status,
                threat_types=result.threat_types,
                cache_hit=True,
                error_code=result.error_code,
            )
        if cached:
            _CACHE.pop(key, None)

    body = {
        "client": {"clientId": "phishguard-ai", "clientVersion": "1.0"},
        "threatInfo": {
            "threatTypes": [
                "MALWARE",
                "SOCIAL_ENGINEERING",
                "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url}],
        },
    }
    request = Request(
        f"{_ENDPOINT}?{urlencode({'key': api_key})}",
        data=json.dumps(body, separators=(",", ":")).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=settings.threat_intel_timeout_seconds) as response:
            if response.status != 200:
                return SafeBrowsingResult(status="unavailable", error_code="http_error")
            payload = json.loads(response.read().decode("utf-8") or "{}")
        if not isinstance(payload, dict):
            return SafeBrowsingResult(status="unavailable", error_code="invalid_response")
        matches = payload.get("matches") or []
        if not isinstance(matches, list):
            return SafeBrowsingResult(status="unavailable", error_code="invalid_response")
        threat_types = tuple(sorted({
            str(item.get("threatType"))
            for item in matches
            if isinstance(item, dict) and item.get("threatType")
        }))
        result = SafeBrowsingResult(
            status="match" if matches else "clean",
            threat_types=threat_types,
        )
    except HTTPError as exc:
        # Do not retain provider response bodies, which can contain request data.
        result = SafeBrowsingResult(status="unavailable", error_code=f"http_{exc.code}")
    except (URLError, TimeoutError, OSError):
        result = SafeBrowsingResult(status="unavailable", error_code="network_error")
    except (ValueError, TypeError, KeyError, AttributeError):
        result = SafeBrowsingResult(status="unavailable", error_code="invalid_response")

    if result.status in {"clean", "match"}:
        with _CACHE_LOCK:
            if len(_CACHE) >= _CACHE_MAX_ENTRIES:
                oldest = min(_CACHE, key=lambda item: _CACHE[item][0])
                _CACHE.pop(oldest, None)
            _CACHE[key] = (time.monotonic(), result)
    return result
