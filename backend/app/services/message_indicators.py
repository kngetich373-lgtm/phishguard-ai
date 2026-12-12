"""Shared extraction and normalization of URLs embedded in user messages.

Supports ordinary, www-prefixed, bare-domain and commonly defanged links.
Email addresses are deliberately excluded from bare-domain matching.
"""
from __future__ import annotations

import re

_URL_PATTERN = re.compile(
    r"""(?ix)
    (?:
        (?:https?|hxxps?)://[^\s<>"']+
        |
        www\.[^\s<>"']+
        |
        (?<![@\w.-])
        (?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+
        [a-z]{2,63}
        (?::\d{1,5})?
        (?:/[^\s<>"']*)?
    )
    """
)
_TRAILING_PUNCTUATION = ".,;:!?)]}>'\""


def extract_urls(text: str, *, limit: int = 10) -> list[str]:
    """Return normalized, de-duplicated HTTP(S) URLs found in text."""
    if not text or limit <= 0:
        return []

    # Normalize common user/reporting defang conventions before extraction.
    normalized = re.sub(r"\s*(?:\[\.\]|\(\.\))\s*", ".", text)
    normalized = re.sub(r"(?i)\bhxxps(?=://)", "https", normalized)
    normalized = re.sub(r"(?i)\bhxxp(?=://)", "http", normalized)

    results: list[str] = []
    seen: set[str] = set()
    for match in _URL_PATTERN.finditer(normalized):
        candidate = match.group(0).rstrip(_TRAILING_PUNCTUATION)
        if not candidate:
            continue
        if candidate.lower().startswith("www."):
            candidate = "https://" + candidate
        elif not re.match(r"(?i)^https?://", candidate):
            candidate = "https://" + candidate
        candidate = candidate.strip()
        key = candidate.casefold()
        if key not in seen:
            seen.add(key)
            results.append(candidate)
            if len(results) >= limit:
                break
    return results
