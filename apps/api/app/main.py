from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth import router as auth_router
from app.core.config import (
    api_v1_prefix,
    app_environment,
    app_name,
    cookie_secure,
    cors_origins,
    debug_enabled,
)
from app.modules.assistant.router import router as assistant_router
from app.modules.users.router import router as users_router
from app.postgres import close_database_connections, verify_database
from app.routers.matching import router as matching_router
from app.routers.matching import ws_router as matching_ws_router
from app.routers.rooms import router as rooms_router
from app.routers.rooms import ws_router as rooms_ws_router
from app.routers.sessions import router as sessions_router
from app.routers.topics import router as topics_router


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

app = FastAPI(
    title=f"{app_name()} API",
    version="0.3.0",
    debug=debug_enabled(),
    lifespan=lifespan,
)
app.include_router(auth_router)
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
    allow_headers=["Accept", "Content-Type"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get(f"{api_v1_prefix()}/health")
async def versioned_health() -> dict[str, str]:
    return await health()
