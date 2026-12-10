"""OpenAI-compatible chat completion provider with safe failure mapping."""

import httpx

from app.core.config import AssistantSettings, assistant_settings
from app.modules.assistant.prompts import SYSTEM_PROMPT
from app.modules.assistant.schemas import HistoryMessage


class AssistantUnavailableError(Exception):
    """The configured AI service could not return a usable response."""


async def complete_chat(message: str, history: list[HistoryMessage]) -> str:
    settings = assistant_settings()
    if settings is None:
        raise AssistantUnavailableError(
            "AI assistant is not configured. Set AI_PROVIDER, AI_API_KEY, AI_BASE_URL, "
            "and AI_MODEL in apps/api/.env."
        )
    return await _request_completion(settings, message, history)


async def _request_completion(
    settings: AssistantSettings,
    message: str,
    history: list[HistoryMessage],
) -> str:
    conversation = history[-12:]
    if conversation and conversation[-1].role == "user" and conversation[-1].content == message:
        conversation = conversation[:-1]
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend({"role": item.role, "content": item.content} for item in conversation)
    messages.append({"role": "user", "content": message})
    payload = {
        "model": settings.model,
        "messages": messages,
        "max_tokens": settings.max_tokens,
        "temperature": 0.5,
    }
    try:
        async with httpx.AsyncClient(timeout=settings.timeout_seconds) as client:
            response = await client.post(
                f"{settings.base_url}/chat/completions",
                headers={"Authorization": f"Bearer {settings.api_key}"},
                json=payload,
            )
            response.raise_for_status()
            result = response.json()
    except (httpx.TimeoutException, httpx.RequestError, httpx.HTTPStatusError, ValueError) as exc:
        raise AssistantUnavailableError(
            "The AI assistant is temporarily unavailable. Please try again shortly."
        ) from exc

    try:
        reply = result["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise AssistantUnavailableError(
            "The AI assistant returned an invalid response. Please try again shortly."
        ) from exc
    if not isinstance(reply, str) or not reply.strip():
        raise AssistantUnavailableError(
            "The AI assistant returned an empty response. Please try again shortly."
        )
    return reply.strip()
