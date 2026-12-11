import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Scan, Alert, ScanType, Verdict
from app.schemas import EmailScanRequest, ScanResult
from app.services.email_detection import score_email, URL_PATTERN
from app.services.text_threat_intel import check_embedded_links
from app.services.scoring import classify
from app.services.websocket_manager import manager
from app.auth import get_scan_user, require_scan_permission
from app.models import User

router = APIRouter(prefix="/api/scan/email", tags=["email-scanner"])


@router.post("", response_model=ScanResult)
async def scan_email(
    payload: EmailScanRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_scan_user),
):
    """Score a raw subject/body/sender - paste-in mode, or fed by the Gmail sync below."""
    require_scan_permission(current_user)
    score, reasons = score_email(payload.subject, payload.body, payload.sender)
    threat_intel = check_embedded_links(
        URL_PATTERN.findall(payload.body),
        payload.share_with_google_web_risk,
    )
    if threat_intel["risk_points"]:
        score = max(score, threat_intel["risk_points"])
    reasons.extend(threat_intel["reasons"])
    verdict = classify(score)

    scan = Scan(
        scan_type=ScanType.EMAIL,
        input_value=f"{payload.subject} | {payload.body[:500]}",
        verdict=Verdict(verdict),
        risk_score=score,
        reasons_json=json.dumps(reasons),
        owner_id=current_user.id if current_user else None,
        team_id=current_user.team_id if current_user else None,
    )
    db.add(scan)
    await db.commit()
    await db.refresh(scan)

    if verdict != "safe":
        alert = Alert(
            title=f"{verdict.capitalize()} email detected",
            message=payload.subject[:120] or payload.body[:120],
            severity=Verdict(verdict),
            scan_id=scan.id,
            owner_id=current_user.id if current_user else None,
        )
        db.add(alert)
        await db.commit()
        await manager.broadcast({
            "type": "alert",
            "title": alert.title,
            "message": alert.message,
            "severity": verdict,
            "created_at": alert.created_at.isoformat(),
            "owner_id": alert.owner_id,
        })

    return ScanResult(
        id=scan.id,
        scan_type=scan.scan_type.value,
        input_value=scan.input_value,
        verdict=scan.verdict.value,
        risk_score=scan.risk_score,
        reasons=reasons,
        created_at=scan.created_at,
        degraded=threat_intel["unavailable"],
        unavailable_signals=["google_web_risk"] if threat_intel["unavailable"] else [],
    )


@router.get("/gmail/status")
async def gmail_status():
    """Report the real availability of Gmail scanning integration."""
    return {
        "configured": False,
        "available": False,
        "detail": "Gmail OAuth and inbox synchronization are not implemented yet. Use manual email scanning.",
    }


@router.get("/gmail/oauth/start")
async def gmail_oauth_start():
    raise HTTPException(
        status_code=501,
        detail="Gmail OAuth integration is not available yet; use manual email scanning",
    )
