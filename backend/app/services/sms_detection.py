"""
SMS phishing ("smishing") detection engine.

Combines transparent social-engineering indicators, sender context, embedded
URL reputation, and an optional trained text model. A score is a risk signal,
not proof that a message is malicious.
"""
import re

from app.services.message_indicators import extract_urls
from app.services.url_detection import score_url
from app.ml.text_model import predict_text

URGENCY_PHRASES = [
    "act now", "immediately", "urgent", "verify now", "24 hours",
    "account suspended", "account locked", "unusual activity",
    "final notice", "expire", "limited time", "action required",
]

CREDENTIAL_REQUESTS = [
    "otp", "one-time password", "pin number", "verification code",
    "social security", "ssn", "card number", "cvv", "password",
    "login details", "confirm your identity",
]

PRIZE_BAIT = [
    "you have won", "you've won", "claim your prize", "free gift",
    "congratulations", "lottery", "sweepstake", "cash reward",
]

DELIVERY_SPOOF = [
    "package", "delivery failed", "redelivery", "customs fee",
    "shipping fee", "parcel", "tracking number",
]


def score_sms(message: str, sender: str | None = None, *, check_live_signals: bool = True) -> tuple[float, list[str]]:
    reasons: list[str] = []
    score = 0.0
    text = message.lower()

    def _hit(phrases: list[str]) -> list[str]:
        return [phrase for phrase in phrases if phrase in text]

    urgency_hits = _hit(URGENCY_PHRASES)
    if urgency_hits:
        score += min(25, 8 * len(urgency_hits))
        reasons.append(f"Uses urgency/pressure language: {', '.join(urgency_hits[:3])}")

    cred_hits = _hit(CREDENTIAL_REQUESTS)
    if cred_hits:
        score += min(35, 15 * len(cred_hits))
        reasons.append(f"Requests sensitive credentials: {', '.join(cred_hits[:3])}")

    prize_hits = _hit(PRIZE_BAIT)
    if prize_hits:
        score += min(25, 12 * len(prize_hits))
        reasons.append(f"Uses prize/lottery bait language: {', '.join(prize_hits[:3])}")

    delivery_hits = _hit(DELIVERY_SPOOF)
    if delivery_hits:
        score += min(15, 7 * len(delivery_hits))
        reasons.append(f"Impersonates a delivery/shipping notice: {', '.join(delivery_hits[:3])}")

    urls_found = extract_urls(message, limit=10)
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

    if sender and re.fullmatch(r"\+?\d{11,}", sender.strip()):
        score += 5
        reasons.append("Sent from an unusually long/international number")

    letters = [char for char in message if char.isalpha()]
    if letters and len(letters) > 15:
        uppercase_ratio = sum(char.isupper() for char in letters) / len(letters)
        if uppercase_ratio > 0.6:
            score += 10
            reasons.append("Message is written mostly in capital letters")

    try:
        ml_result = predict_text("sms", message)
    except Exception:
        ml_result = None
    if ml_result and ml_result["risk_score"] > 0:
        score = max(score, ml_result["risk_score"])
        reasons.append(
            f"SMS text ML model estimates {ml_result['probability'] * 100:.1f}% phishing probability "
            f"(operating threshold {ml_result['threshold'] * 100:.1f}%)"
        )

    score = max(0.0, min(100.0, score))
    if not reasons:
        reasons.append("No known smishing indicators detected")
    return score, reasons
