"""Shared text normalization for SMS/email model training and inference."""
from __future__ import annotations
import html
import re

_URL_RE = re.compile(r"\b(?:https?://|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:/[^\s]*)?", re.I)
_EMAIL_RE = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.I)
_PHONE_RE = re.compile(r"(?<!\w)(?:\+?\d[\d\s().-]{7,}\d)(?!\w)")
_LONG_NUMBER_RE = re.compile(r"\b\d{5,}\b")
_HTML_RE = re.compile(r"<[^>]{1,500}>")
_SPACE_RE = re.compile(r"\s+")

def prepare_text(value: str | None) -> str:
    """Normalize content while masking direct identifiers and URLs."""
    text = html.unescape(str(value or ""))
    text = _HTML_RE.sub(" ", text)
    text = _EMAIL_RE.sub(" EMAILTOKEN ", text)
    text = _URL_RE.sub(" URLTOKEN ", text)
    text = _PHONE_RE.sub(" PHONETOKEN ", text)
    text = _LONG_NUMBER_RE.sub(" NUMTOKEN ", text)
    return _SPACE_RE.sub(" ", text).strip().lower()
