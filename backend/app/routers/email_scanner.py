import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.services.subscriptions import enforce_scan_quota
from app.models import Scan, Alert, ScanType, Verdict
from app.schemas import EmailScanRequest, ScanResult
from app.services.email_detection import score_email
from app.ml.text_model import model_status
from app.services.scoring import classify
from app.services.websocket_manager import manager
from app.auth import get_scan_user, require_scan_permission
from app.models import User

router = APIRouter(prefix="/api/scan/email", tags=["email-scanner"])


@router.get("/model-status")
async def email_model_status():
    """Expose whether the trained email model is installed in this deployment."""
    return model_status("email")


@router.post("", response_model=ScanResult)
async def scan_email(
    payload: EmailScanRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_scan_user),
):
    """Score a raw subject/body/sender - paste-in mode, or fed by the Gmail sync below."""
    require_scan_permission(current_user)
    await enforce_scan_quota(db, current_user, "email")
    # Email scoring inspects embedded URLs and can perform external
    # reputation checks. Run it in a worker thread rather than blocking the
    # async request loop, which also serves health checks and WebSockets.
    score, reasons = await run_in_threadpool(
        score_email, payload.subject, payload.body, payload.sender
    )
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
