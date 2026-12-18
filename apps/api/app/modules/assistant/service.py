"""Assistant application service with per-user AI quota and concurrency protection."""

from uuid import uuid4

from app.modules.assistant.provider import complete_chat, estimate_request_tokens
from app.modules.assistant.schemas import ChatRequest, ChatResponse
from app.modules.assistant.usage import (
    acquire_ai_lease,
    check_daily_ai_budget,
    record_ai_usage,
    release_ai_lease,
)


async def chat(user_id: int, payload: ChatRequest) -> ChatResponse:
    estimated_input = estimate_request_tokens(payload.message, payload.history)
    check_daily_ai_budget(user_id, estimated_input)
    lease_id = acquire_ai_lease(user_id)
    try:
        result = await complete_chat(payload.message, payload.history)
        record_ai_usage(
            user_id,
            prompt_tokens=result.prompt_tokens,
            completion_tokens=result.completion_tokens,
            total_tokens=result.total_tokens,
        )
        return ChatResponse(
            reply=result.reply,
            conversation_id=payload.conversation_id or uuid4(),
        )
    finally:
        release_ai_lease(lease_id)
