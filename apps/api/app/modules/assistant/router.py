"""Authenticated assistant routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import api_v1_prefix, assistant_settings
from app.core.security import UserOut, get_current_user
from app.modules.assistant.provider import AssistantUnavailableError
from app.modules.assistant.schemas import AssistantStatus, ChatRequest, ChatResponse
from app.modules.assistant.service import chat

router = APIRouter(prefix=f"{api_v1_prefix()}/assistant", tags=["assistant"])


@router.get("/status", response_model=AssistantStatus)
async def assistant_status() -> AssistantStatus:
    return AssistantStatus(configured=assistant_settings() is not None)


@router.post("/chat", response_model=ChatResponse)
async def assistant_chat(
    payload: ChatRequest,
    _current_user: Annotated[UserOut, Depends(get_current_user)],
) -> ChatResponse:
    try:
        return await chat(payload)
    except AssistantUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
