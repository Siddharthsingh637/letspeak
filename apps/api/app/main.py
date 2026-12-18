import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.auth import internal_router as internal_auth_router
from app.auth import router as auth_router
from app.core.config import (
    api_v1_prefix,
    app_environment,
    app_name,
    backend_token_signing_key,
    cookie_secure,
    cors_origins,
    debug_enabled,
    rate_limit_backend,
)
from app.core.rate_limit import RateLimitExceededError
from app.modules.assistant.router import router as assistant_router
from app.modules.users.router import router as users_router
from app.postgres import close_database_connections, verify_database
from app.routers.matching import router as matching_router
from app.routers.matching import ws_router as matching_ws_router
from app.routers.rooms import router as rooms_router
from app.routers.rooms import ws_router as rooms_ws_router
from app.routers.sessions import router as sessions_router
from app.routers.topics import router as topics_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    verify_database()
    try:
        yield
    finally:
        close_database_connections()


if app_environment() == "production" and not cookie_secure():
    raise RuntimeError("LETSPEAK_COOKIE_SECURE must be enabled in production.")
if app_environment() == "production" and debug_enabled():
    raise RuntimeError("DEBUG must be disabled in production.")
# Validate signing key and rate-limit backend eagerly on startup.
backend_token_signing_key()
rate_limit_backend()

_IS_PROD = app_environment() == "production"
app = FastAPI(
    title=f"{app_name()} API",
    version="0.4.0",
    debug=debug_enabled(),
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
    lifespan=lifespan,
)


@app.exception_handler(RateLimitExceededError)
async def rate_limit_exception_handler(
    _request: Request, exc: RateLimitExceededError
) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={
            "detail": exc.detail,
            "code": "rate_limit_exceeded",
            "retry_after": exc.decision.retry_after,
        },
        headers={
            "Retry-After": str(exc.decision.retry_after),
            "X-RateLimit-Limit": str(exc.decision.limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": str(exc.decision.reset_at),
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error: %s", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal error occurred. Please try again shortly."},
    )


app.include_router(auth_router)
app.include_router(internal_auth_router)
app.include_router(assistant_router)
app.include_router(users_router)
app.include_router(topics_router)
app.include_router(rooms_router)
app.include_router(rooms_ws_router)
app.include_router(matching_router)
app.include_router(matching_ws_router)
app.include_router(sessions_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Authorization", "Content-Type"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get(f"{api_v1_prefix()}/health")
async def versioned_health() -> dict[str, str]:
    return await health()
