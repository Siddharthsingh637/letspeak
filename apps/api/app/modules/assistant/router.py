"""Authenticated assistant routes with per-user & per-IP rate-limit and usage protection."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.core.config import api_v1_prefix, assistant_settings
from app.core.rate_limit import (
    POLICY_GENERAL_READ,
    RateLimitExceededError,
    apply_rate_limit_headers,
    check_rate_limits,
    get_client_ip,
    policy_ai_hour,
    policy_ai_ip_daily,
    policy_ai_ip_hour,
    policy_ai_ip_minute,
    policy_ai_minute,
    rate_limit_dependency,
)
from app.core.security import UserOut, get_current_user
from app.modules.assistant.provider import (
    AssistantRateLimitError,
    AssistantTimeoutError,
    AssistantUnavailableError,
)
from app.modules.assistant.schemas import (
    AssistantStatus,
    AssistantUsageOut,
    ChatRequest,
    ChatResponse,
)
from app.modules.assistant.service import chat
from app.modules.assistant.usage import get_daily_ai_usage

router = APIRouter(prefix=f"{api_v1_prefix()}/assistant", tags=["assistant"])


@router.get(
    "/status",
    response_model=AssistantStatus,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ))],
)
async def assistant_status() -> AssistantStatus:
    return AssistantStatus(configured=assistant_settings() is not None)


@router.get(
    "/usage",
    response_model=AssistantUsageOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def assistant_usage(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> AssistantUsageOut:
    return AssistantUsageOut(**get_daily_ai_usage(current_user.id))


def _enforce_assistant_rate_limits(
    request: Request,
    response: Response,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> None:
    user_decisions = check_rate_limits(
        [policy_ai_minute(), policy_ai_hour()],
        f"user:{current_user.id}",
    )
    for decision in user_decisions:
        apply_rate_limit_headers(response, decision)
        if not decision.allowed:
            raise RateLimitExceededError(
                decision,
                detail="You are sending messages to the AI assistant too quickly. Please wait a moment.",
            )

    ip_decisions = check_rate_limits(
        [policy_ai_ip_minute(), policy_ai_ip_hour(), policy_ai_ip_daily()],
        f"ip:{get_client_ip(request)}",
    )
    for decision in ip_decisions:
        apply_rate_limit_headers(response, decision)
        if not decision.allowed:
            raise RateLimitExceededError(
                decision,
                detail="Too many AI assistant requests from this network. Please wait before trying again.",
            )


@router.post(
    "/chat",
    response_model=ChatResponse,
    dependencies=[Depends(_enforce_assistant_rate_limits)],
)
async def assistant_chat(
    payload: ChatRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> ChatResponse:
    try:
        return await chat(current_user.id, payload)
    except AssistantRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after)},
        ) from exc
    except AssistantTimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        ) from exc
    except AssistantUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
