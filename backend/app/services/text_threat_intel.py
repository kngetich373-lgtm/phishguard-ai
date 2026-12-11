"""Opt-in reputation checks for URLs embedded in user-submitted text."""
from __future__ import annotations

from app.services.web_risk import check_url_reputation


def check_embedded_links(urls: list[str], consented: bool) -> dict:
    if not consented:
        return {"risk_points": 0, "reasons": [], "unavailable": False, "checked": 0}

    reasons: list[str] = []
    unavailable = False
    checked = 0
    for raw_url in urls[:5]:
        url = raw_url.rstrip(".,!?;:)]}>'\"")
        if not url:
            continue
        checked += 1
        result = check_url_reputation(url)
        if result.status == "match":
            factor = result.to_risk_factor() or {}
            reasons.append(str(factor.get("reason") or "Google Web Risk identified an unsafe embedded link"))
            return {
                "risk_points": max(90, int(factor.get("points", 90))),
                "reasons": reasons,
                "unavailable": unavailable,
                "checked": checked,
            }
        if result.status == "unavailable":
            unavailable = True
    if unavailable:
        reasons.append("Google Web Risk was unavailable for one or more embedded links")
    return {
        "risk_points": 0,
        "reasons": reasons,
        "unavailable": unavailable,
        "checked": checked,
    }
