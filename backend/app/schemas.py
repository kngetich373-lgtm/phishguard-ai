"""Pydantic request/response schemas."""
from datetime import datetime
import re
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Literal


# ---------- Auth ----------
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=256)
    full_name: str = Field(default="", max_length=120)
    team_name: str | None = Field(default=None, min_length=1, max_length=120)

    @field_validator("password")
    @classmethod
    def validate_bcrypt_password_length(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value


class TeamInviteRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(default="", max_length=120)


class TeamOwnershipTransferRequest(BaseModel):
    new_owner_id: str = Field(min_length=1, max_length=64)


class TeamRoleUpdate(BaseModel):
    role: Literal["admin", "analyst", "viewer"]


class TeamInviteAcceptRequest(BaseModel):
    token: str = Field(min_length=32, max_length=512)
    password: str = Field(min_length=12, max_length=256)

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)
    mfa_code: str | None = Field(default=None, min_length=6, max_length=16)

    @field_validator("mfa_code")
    @classmethod
    def validate_mfa_code(cls, value: str | None) -> str | None:
        if value is not None and not (
            re.fullmatch(r"\d{6}", value)
            or re.fullmatch(r"[A-Fa-f0-9]{16}", value)
        ):
            raise ValueError("MFA code must be a six-digit TOTP or a 16-character recovery code")
        return value

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    is_admin: bool
    team_id: str | None
    team_role: str | None = None
    is_email_verified: bool = True
    mfa_enabled: bool = False

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=32, max_length=512)


class EmailRequest(BaseModel):
    email: EmailStr


class OneTimeTokenRequest(BaseModel):
    token: str = Field(min_length=32, max_length=512)
    new_password: str | None = Field(default=None, min_length=12, max_length=256)

    @field_validator("new_password")
    @classmethod
    def reset_password_fits_bcrypt(cls, value: str | None) -> str | None:
        if value is not None and len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value


class AccountDeletionRequest(BaseModel):
    password: str = Field(min_length=1, max_length=256)
    mfa_code: str | None = Field(default=None, pattern=r"^\d{6}$")
    transfer_team_to_user_id: str | None = Field(default=None, min_length=1, max_length=128)

    @field_validator("password")
    @classmethod
    def deletion_password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes")
        return value


class MessageResponse(BaseModel):
    message: str


class MfaSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class MfaRecoveryCodesResponse(BaseModel):
    message: str
    recovery_codes: list[str]


class MfaCodeRequest(BaseModel):
    code: str = Field(pattern=r"^\d{6}$")


# ---------- Scanning ----------
class URLScanRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class SMSScanRequest(BaseModel):
    message: str = Field(min_length=1, max_length=10_000)
    sender: str | None = Field(default=None, max_length=256)

    @field_validator("message")
    @classmethod
    def sms_message_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message must contain non-whitespace characters")
        if "\x00" in value:
            raise ValueError("Message cannot contain null bytes")
        return value

    @field_validator("sender")
    @classmethod
    def normalize_sms_sender(cls, value: str | None) -> str | None:
        value = value.strip() if value else None
        return value or None


class EmailScanRequest(BaseModel):
    subject: str = Field(default="", max_length=998)
    body: str = Field(min_length=1, max_length=20_000)
    sender: str | None = Field(default=None, max_length=320)

    @field_validator("body")
    @classmethod
    def email_body_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Email body must contain non-whitespace characters")
        if "\x00" in value:
            raise ValueError("Email body cannot contain null bytes")
        return value

    @field_validator("sender")
    @classmethod
    def normalize_email_sender(cls, value: str | None) -> str | None:
        value = value.strip() if value else None
        return value or None


class RiskFactorDetail(BaseModel):
    points: float
    weight_percent: float = 0.0
    reason: str
    evidence: str | None = None
    source: str = "heuristic"


class ScanResult(BaseModel):
    id: str
    scan_type: str
    input_value: str
    verdict: str
    risk_score: float
    reasons: list[str]
    risk_factors: list[RiskFactorDetail] = Field(default_factory=list)
    raw_risk_points: float | None = None
    score_cap: float = 100.0
    triggered_signal_count: int = 0
    score_breakdown: dict = Field(default_factory=dict)
    ml_probability_interpretation: str | None = None
    confidence_definition: str | None = None
    created_at: datetime
    normalized_url: str | None = None
    risk_category: str | None = None
    confidence: str | None = None
    confidence_score: float | None = None
    confidence_interpretation: str | None = None
    ml_prediction: str | None = None
    ml_probability: float | None = None
    ml_model: str | None = None
    ml_model_version: str | None = None
    operating_mode: str | None = None
    network_status: str | None = None
    degraded: bool = False
    scan_duration_ms: int | None = None
    unavailable_signals: list[str] = Field(default_factory=list)

    class Config:
        from_attributes = True


# ---------- Alerts ----------
class AlertOut(BaseModel):
    id: str
    title: str
    message: str
    severity: str
    created_at: datetime
    read: bool

    class Config:
        from_attributes = True


# ---------- Reports ----------
class ReportSummary(BaseModel):
    total_scans: int
    safe_count: int
    suspicious_count: int
    malicious_count: int
    very_malicious_count: int = 0
    scans_by_type: dict[str, int]
    recent_scans: list[ScanResult]


# ---------- API Keys ----------
class ApiKeyOut(BaseModel):
    id: str
    key: str
    label: str
    active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ---------- Team ----------
class TeamMemberOut(BaseModel):
    id: str
    email: str
    full_name: str
    is_admin: bool
    is_email_verified: bool = True
    team_role: str | None = None

    class Config:
        from_attributes = True


class TeamOut(BaseModel):
    id: str
    name: str
    members: list[TeamMemberOut]

    class Config:
        from_attributes = True
