"""Assistant application service."""

from uuid import uuid4

from app.modules.assistant.provider import complete_chat
from app.modules.assistant.schemas import ChatRequest, ChatResponse


async def chat(payload: ChatRequest) -> ChatResponse:
    reply = await complete_chat(payload.message, payload.history)
    return ChatResponse(reply=reply, conversation_id=payload.conversation_id or uuid4())
