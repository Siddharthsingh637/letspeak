"""OpenRouter / OpenAI-compatible chat completion provider with safe error mapping."""

from dataclasses import dataclass

import httpx

from app.core.config import AssistantSettings, assistant_settings
from app.modules.assistant.prompts import SYSTEM_PROMPT
from app.modules.assistant.schemas import HistoryMessage
from app.modules.assistant.usage import estimate_tokens


class AssistantUnavailableError(Exception):
    """The configured AI service could not return a usable response."""


class AssistantTimeoutError(AssistantUnavailableError):
    """The AI provider did not respond within the configured timeout."""


class AssistantRateLimitError(AssistantUnavailableError):
    """The upstream AI provider returned a rate-limit response."""

    def __init__(self, message: str, *, retry_after: int = 30) -> None:
        self.retry_after = max(1, min(retry_after, 300))
        super().__init__(message)


@dataclass(frozen=True)
class CompletionResult:
    reply: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


def build_messages_payload(
    message: str,
    history: list[HistoryMessage],
) -> list[dict[str, str]]:
    conversation = history[-12:]
    if conversation and conversation[-1].role == "user" and conversation[-1].content == message:
        conversation = conversation[:-1]
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend({"role": item.role, "content": item.content} for item in conversation)
    messages.append({"role": "user", "content": message})
    return messages


def estimate_request_tokens(message: str, history: list[HistoryMessage]) -> int:
    messages = build_messages_payload(message, history)
    total_chars = sum(len(item["content"]) for item in messages)
    return estimate_tokens(total_chars)


async def complete_chat(message: str, history: list[HistoryMessage]) -> CompletionResult:
    settings = assistant_settings()
    if settings is None:
        raise AssistantUnavailableError(
            "The AI assistant is currently unavailable. Please try again later."
        )
    return await _request_completion_with_usage(settings, message, history)


async def _request_completion(
    settings: AssistantSettings,
    message: str,
    history: list[HistoryMessage],
) -> str:
    """Legacy text-only helper kept for unit tests and internal callers."""
    result = await _request_completion_with_usage(settings, message, history)
    return result.reply


def _parse_retry_after(raw: str | None) -> int:
    if not raw:
        return 30
    try:
        return max(1, min(int(raw.strip()), 300))
    except ValueError:
        return 30


async def _request_completion_with_usage(
    settings: AssistantSettings,
    message: str,
    history: list[HistoryMessage],
) -> CompletionResult:
    messages = build_messages_payload(message, history)
    est_prompt_tokens = estimate_tokens(sum(len(item["content"]) for item in messages))
    payload = {
        "model": settings.model,
        "messages": messages,
        "max_tokens": settings.max_tokens,
        "temperature": 0.5,
    }
    headers = {"Authorization": f"Bearer {settings.api_key}"}
    if settings.provider == "openrouter":
        headers["X-Title"] = "letspeak"

    try:
        async with httpx.AsyncClient(timeout=settings.timeout_seconds) as client:
            response = await client.post(
                f"{settings.base_url}/chat/completions",
                headers=headers,
                json=payload,
            )
            response.raise_for_status()
            result = response.json()
    except httpx.TimeoutException as exc:
        raise AssistantTimeoutError(
            "The AI assistant timed out while generating a response. Please try again."
        ) from exc
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code
        if status_code == 429:
            retry_after = _parse_retry_after(exc.response.headers.get("retry-after"))
            raise AssistantRateLimitError(
                "The AI service is temporarily busy due to high demand. Please wait a moment and try again.",
                retry_after=retry_after,
            ) from exc
        raise AssistantUnavailableError(
            "The AI assistant is temporarily unavailable. Please try again shortly."
        ) from exc
    except (httpx.RequestError, ValueError) as exc:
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

    cleaned_reply = reply.strip()
    usage = result.get("usage") if isinstance(result, dict) else None
    est_completion_tokens = estimate_tokens(len(cleaned_reply))
    prompt_tokens = est_prompt_tokens
    completion_tokens = est_completion_tokens
    total_tokens = est_prompt_tokens + est_completion_tokens
    if isinstance(usage, dict):
        raw_pt = usage.get("prompt_tokens")
        raw_ct = usage.get("completion_tokens")
        raw_tt = usage.get("total_tokens")
        if isinstance(raw_pt, int) and raw_pt >= 0:
            prompt_tokens = raw_pt
        if isinstance(raw_ct, int) and raw_ct >= 0:
            completion_tokens = raw_ct
        if isinstance(raw_tt, int) and raw_tt >= 0:
            total_tokens = raw_tt
        else:
            total_tokens = prompt_tokens + completion_tokens

    return CompletionResult(
        reply=cleaned_reply,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        total_tokens=total_tokens,
    )
