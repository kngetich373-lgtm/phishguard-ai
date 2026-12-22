"""
PhishGuard AI - backend entrypoint.

Run locally with:  uvicorn app.main:app --reload
Docs available at:  http://localhost:8000/docs
"""
import time
import json
import logging
import re
import uuid
from contextvars import ContextVar
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import FastAPI, Request, HTTPException, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import get_settings
from app.database import init_db, AsyncSessionLocal
from sqlalchemy import text
from redis.asyncio import Redis
from app.routers import auth, social_auth, url_scanner, sms_analyzer, email_scanner, alerts, reports, team, privacy, billing
from app.services.websocket_manager import manager
from app.services.metrics import metrics_authorized, record_http_request

request_id_context: ContextVar[str | None] = ContextVar("request_id", default=None)
_REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

def normalize_request_id(value: str | None) -> str:
    if value and _REQUEST_ID_PATTERN.fullmatch(value):
        return value
    return str(uuid.uuid4())

settings = get_settings()
logger = logging.getLogger(__name__)
redis_client = Redis.from_url(settings.redis_url, decode_responses=True) if settings.redis_url else None


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "timestamp": datetime.fromtimestamp(record.created, timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": request_id_context.get(),
        }
        if record.exc_info:
            entry["exception_type"] = record.exc_info[0].__name__
        return json.dumps(entry, ensure_ascii=True)


if settings.environment in {"production", "prod"}:
    root_logger = logging.getLogger()
    root_logger.setLevel(settings.log_level)
    if not root_logger.handlers:
        root_logger.addHandler(logging.StreamHandler())
    for handler in root_logger.handlers:
        handler.setFormatter(JsonLogFormatter())


class RequestTracingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = normalize_request_id(request.headers.get("x-request-id"))
        request.state.request_id = request_id
        token = request_id_context.set(request_id)
        started = time.monotonic()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
            response.headers["X-Request-ID"] = request_id
            route_obj = request.scope.get("route")
            route_template = getattr(route_obj, "path", "unmatched")
            logger.info("http_request_completed method=%s route=%s status=%s duration_ms=%s", request.method, route_template, status_code, round((time.monotonic() - started) * 1000))
            return response
        finally:
            duration = time.monotonic() - started
            if settings.metrics_enabled and request.url.path != "/metrics":
                route_obj = request.scope.get("route")
                route_template = getattr(route_obj, "path", "unmatched")
                record_http_request(request.method, route_template, status_code, duration)
            request_id_context.reset(token)

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if settings.environment in {"production", "prod"}:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        if request.url.path.startswith((
            "/api/auth/", "/api/team/", "/api/privacy/",
            "/api/reports/", "/api/alerts/",
        )):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        return response


class SimpleRateLimitMiddleware(BaseHTTPMiddleware):
    """Apply a global write limit plus stricter limits to authentication and scans."""

    WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
    AUTH_PATHS = {
        "/api/auth/login",
        "/api/auth/register",
        "/api/auth/password-reset/request",
        "/api/auth/password-reset/confirm",
        "/api/auth/email-verification/confirm",
        "/api/team/invite",
        "/api/team/invite/accept",
    }

    def __init__(self, app):
        super().__init__(app)
        self.requests: dict[str, list[float]] = defaultdict(list)
        self.redis = redis_client

    async def _over_limit(self, key: str, limit: int, now: float) -> bool:
        if self.redis:
            bucket = int(time.time() // 60)
            redis_key = f"phishguard:rate:{key}:{bucket}"
            count = await self.redis.incr(redis_key)
            if count == 1:
                await self.redis.expire(redis_key, 120)
            return count > limit

        window = [
            timestamp for timestamp in self.requests[key]
            if now - timestamp < 60
        ]
        if len(window) >= limit:
            self.requests[key] = window
            return True
        window.append(now)
        self.requests[key] = window
        return False

    async def dispatch(self, request: Request, call_next):
        if request.method in self.WRITE_METHODS:
            client = request.client.host if request.client else "unknown"
            path = request.url.path
            now = time.monotonic()
            limits = [("global", 60)]
            if path in self.AUTH_PATHS:
                limits.append(("auth", 10))
            elif path.startswith(("/api/scan/url", "/api/scan/sms", "/api/scan/email")):
                limits.append(("scan", 20))

            try:
                for scope, limit in limits:
                    # Preserve the legacy global bucket key; scoped buckets add stricter limits.
                    key = client if scope == "global" else f"{client}:{scope}"
                    if await self._over_limit(key, limit, now):
                        return JSONResponse(
                            status_code=429,
                            content={"detail": "Too many requests; retry later"},
                            headers={"Retry-After": "60"},
                        )
            except Exception:
                logger.exception("Rate-limit backend request failed")
                if settings.environment in {"production", "prod"}:
                    return JSONResponse(
                        status_code=503,
                        content={"detail": "Request protection is temporarily unavailable"},
                    )
        return await call_next(request)

app = FastAPI(
    title=settings.app_name,
    debug=settings.debug,
    description="AI-assisted phishing detection API: URL scanning, SMS/smishing "
                 "analysis, email/Gmail scanning, real-time alerts, and reporting.",
    version="1.0.0",
)

app.add_middleware(SessionMiddleware, secret_key=settings.secret_key, same_site="lax", https_only=settings.environment in {"production", "prod"}, max_age=600)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestTracingMiddleware)
app.add_middleware(SimpleRateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Metrics-Token",
        "X-Request-ID",
        "X-API-Key",
    ],
    expose_headers=["X-Request-ID"],
    max_age=600,
)

app.include_router(auth.router)
app.include_router(social_auth.router)
app.include_router(url_scanner.router)
app.include_router(sms_analyzer.router)
app.include_router(email_scanner.router)
app.include_router(alerts.router)
app.include_router(reports.router)
app.include_router(team.router)
app.include_router(privacy.router)
app.include_router(billing.router)


@app.on_event("startup")
async def on_startup():
    await init_db()
    try:
        from app.ml.ml_model import _load
        _load()
    except Exception:
        logger.exception("URL ML model artifact validation failed")
    if redis_client:
        await redis_client.ping()
        await manager.start(settings.redis_url)


@app.on_event("shutdown")
async def on_shutdown():
    await manager.stop()
    if redis_client:
        await redis_client.aclose()


@app.get("/")
async def root():
    return {"service": settings.app_name, "status": "online"}


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/metrics", include_in_schema=False)
async def metrics_endpoint(request: Request):
    if not settings.metrics_enabled:
        raise HTTPException(status_code=404, detail="Not found")
    authorization = request.headers.get("authorization", "")
    token = authorization[7:] if authorization.lower().startswith("bearer ") else request.headers.get("x-metrics-token")
    if not metrics_authorized(token, settings.metrics_token):
        raise HTTPException(status_code=401, detail="Metrics authentication required")
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST, headers={"Cache-Control": "no-store"})

@app.get("/api/ready")
async def readiness():
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
            if settings.environment in {"production", "prod"}:
                await session.execute(
                    text("SELECT version_num FROM alembic_version LIMIT 1")
                )
        if settings.environment in {"production", "prod"} and redis_client:
            await redis_client.ping()
        return {"status": "ready"}
    except Exception:
        logger.exception("Database readiness check failed")
        return JSONResponse(status_code=503, content={"status": "not_ready"})
