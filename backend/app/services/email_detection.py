"""
Email phishing detection for manually submitted subject, body and sender data.

This scanner does not claim to validate SPF, DKIM, DMARC, Return-Path or
Received headers unless raw message headers are separately supplied and
parsed. Sender display-name checks are a limited impersonation signal.
"""
import re
from email.utils import parseaddr

import tldextract
import Levenshtein

from app.services.sms_detection import URGENCY_PHRASES, CREDENTIAL_REQUESTS, PRIZE_BAIT
from app.services.message_indicators import extract_urls
from app.services.url_detection import score_url, BRAND_DOMAINS
from app.ml.text_model import predict_text

ATTACHMENT_LURE_WORDS = [
    "invoice attached", "see attached", "download the attached",
    "open the attachment", "attached document", "review the file",
]

_BRAND_NAMES = {domain.split(".")[0]: domain for domain in BRAND_DOMAINS}


def _sender_identity(sender: str) -> tuple[str, str]:
    """Return (display name, registrable domain) from a sender field."""
    display_name, address = parseaddr(sender or "")
    address = address.strip()
    if address.count("@") != 1:
        return display_name.strip(), ""
    domain = address.rsplit("@", 1)[1].strip().strip("[]").rstrip(".")
    try:
        domain = domain.encode("idna").decode("ascii").lower()
    except UnicodeError:
        return display_name.strip(), ""
    extracted = tldextract.extract(domain)
    registered = (
        f"{extracted.domain}.{extracted.suffix}".lower()
        if extracted.domain and extracted.suffix else ""
    )
    return display_name.strip(), registered


def score_email(subject: str, body: str, sender: str | None = None, *, check_live_signals: bool = True) -> tuple[float, list[str]]:
    reasons: list[str] = []
    score = 0.0
    full_text = f"{subject}\n{body}".lower()

    def _hit(phrases: list[str]) -> list[str]:
        return [phrase for phrase in phrases if phrase in full_text]

    urgency_hits = _hit(URGENCY_PHRASES)
    if urgency_hits:
        score += min(20, 7 * len(urgency_hits))
        reasons.append(f"Subject/body uses urgency language: {', '.join(urgency_hits[:3])}")

    cred_hits = _hit(CREDENTIAL_REQUESTS)
    if cred_hits:
        score += min(30, 12 * len(cred_hits))
        reasons.append(f"Requests sensitive credentials: {', '.join(cred_hits[:3])}")

    prize_hits = _hit(PRIZE_BAIT)
    if prize_hits:
        score += min(20, 10 * len(prize_hits))
        reasons.append(f"Uses prize/lottery bait language: {', '.join(prize_hits[:3])}")

    attach_hits = _hit(ATTACHMENT_LURE_WORDS)
    if attach_hits:
        score += 10
        reasons.append("References an attachment - verify sender before opening any file")

    # Only the sender's display name is used for brand-impersonation checks.
    # A brand mentioned in ordinary message content is not evidence of spoofing.
    if sender:
        display_name, sender_domain = _sender_identity(sender)
        compact_display = re.sub(r"[^a-z0-9]", "", display_name.lower())
        display_brand = next(
            (
                (brand_name, official_domain)
                for brand_name, official_domain in _BRAND_NAMES.items()
                if brand_name in compact_display and sender_domain != official_domain
            ),
            None,
        )
        if display_brand:
            brand_name, _official_domain = display_brand
            reasons.append(
                f'Sender display name impersonates "{brand_name}" but the sending domain '
                f'"{sender_domain or "unknown"}" is not its official domain'
            )
            score += 25
        elif sender_domain:
            sender_label = tldextract.extract(sender_domain).domain.lower()
            for brand_name, official_domain in _BRAND_NAMES.items():
                official_label = official_domain.split(".")[0]
                if (
                    sender_domain != official_domain
                    and len(official_label) >= 5
                    and Levenshtein.distance(sender_label, official_label) == 1
                ):
                    reasons.append(
                        f'Sender domain "{sender_domain}" closely resembles the "{brand_name}" brand domain'
                    )
                    score += 20
                    break

    urls_found = extract_urls(body, limit=10)
    if urls_found:
        url_results = [
            score_url(url, check_domain_age=check_live_signals)
            for url in urls_found
        ]
        worst_url_score = max((result[0] for result in url_results), default=0.0)
        if worst_url_score >= 30:
            score += 20
            reasons.append("Contains a link that itself shows phishing indicators")
        else:
            score += 5
            reasons.append(f"Contains {len(urls_found)} embedded link(s); destination risk needs review")

    try:
        ml_result = predict_text("email", f"Subject: {subject} Body: {body}")
    except Exception:
        ml_result = None
    if ml_result and ml_result["risk_score"] > 0:
        score = max(score, ml_result["risk_score"])
        reasons.append(
            f"Email text ML model estimates {ml_result['probability'] * 100:.1f}% phishing probability "
            f"(operating threshold {ml_result['threshold'] * 100:.1f}%)"
        )

    score = max(0.0, min(100.0, score))
    if not reasons:
        reasons.append("No known phishing indicators detected")
    return score, reasons
