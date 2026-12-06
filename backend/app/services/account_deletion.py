"""Account deletion service with team-owner safety checks."""
from __future__ import annotations

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Alert, ApiKey, MfaRecoveryCode, OneTimeToken, RefreshToken, RevokedAccessToken,
    Scan, Team, User,
)


class AccountDeletionConflict(Exception):
    """Raised when team ownership must be transferred before account deletion."""


async def delete_account_data(db: AsyncSession, user: User) -> dict[str, int]:
    team = None
    delete_team = False
    if user.team_id:
        team_result = await db.execute(select(Team).where(Team.id == user.team_id))
        team = team_result.scalar_one_or_none()
        if team and user.team_role == "owner":
            other_members = await db.execute(
                select(User.id).where(User.team_id == user.team_id, User.id != user.id).limit(1)
            )
            if other_members.scalar_one_or_none() is not None:
                raise AccountDeletionConflict(
                    "Transfer team ownership before deleting the team owner's account"
                )
            delete_team = True

    scan_scope = Scan.owner_id == user.id
    if delete_team and team:
        scan_scope = (Scan.owner_id == user.id) | (Scan.team_id == team.id)
    scan_ids = select(Scan.id).where(scan_scope)

    alert_result = await db.execute(
        delete(Alert).where((Alert.owner_id == user.id) | Alert.scan_id.in_(scan_ids))
    )
    scan_result = await db.execute(delete(Scan).where(scan_scope))
    key_result = await db.execute(delete(ApiKey).where(ApiKey.owner_id == user.id))
    recovery_result = await db.execute(
        delete(MfaRecoveryCode).where(MfaRecoveryCode.owner_id == user.id)
    )
    one_time_result = await db.execute(
        delete(OneTimeToken).where(OneTimeToken.owner_id == user.id)
    )
    refresh_result = await db.execute(
        delete(RefreshToken).where(RefreshToken.owner_id == user.id)
    )
    revoked_result = await db.execute(
        delete(RevokedAccessToken).where(RevokedAccessToken.owner_id == user.id)
    )

    await db.delete(user)
    if delete_team and team:
        await db.delete(team)
    await db.commit()

    return {
        "alerts": max(alert_result.rowcount or 0, 0),
        "scans": max(scan_result.rowcount or 0, 0),
        "api_keys": max(key_result.rowcount or 0, 0),
        "mfa_recovery_codes": max(recovery_result.rowcount or 0, 0),
        "one_time_tokens": max(one_time_result.rowcount or 0, 0),
        "refresh_tokens": max(refresh_result.rowcount or 0, 0),
        "revoked_access_tokens": max(revoked_result.rowcount or 0, 0),
        "teams": int(delete_team and team is not None),
    }
