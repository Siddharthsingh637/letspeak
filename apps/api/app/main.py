from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth import router as auth_router
from app.core.config import cors_origins
from app.db import init_db
from app.modules.users.router import router as users_router
from app.routers.matching import router as matching_router
from app.routers.matching import ws_router as matching_ws_router
from app.routers.rooms import router as rooms_router
from app.routers.rooms import ws_router as rooms_ws_router
from app.routers.sessions import router as sessions_router
from app.routers.topics import router as topics_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(title="letspeak API", version="0.2.0", lifespan=lifespan)
app.include_router(auth_router)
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
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
