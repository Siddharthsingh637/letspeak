"""Validated request and response types for the assistant API."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Message content cannot be empty.")
        return value


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: UUID | None = None
    history: list[HistoryMessage] = Field(default_factory=list, max_length=20)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Message cannot be empty.")
        return value

    @model_validator(mode="after")
    def bound_history_size(self) -> "ChatRequest":
        if sum(len(item.content) for item in self.history) > 12_000:
            raise ValueError("Conversation history is too long. Start a new conversation.")
        return self


class ChatResponse(BaseModel):
    reply: str
    conversation_id: UUID
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class AssistantStatus(BaseModel):
    configured: bool


class AssistantUsageOut(BaseModel):
    requests_today: int
    daily_request_limit: int
    tokens_today: int
    daily_token_limit: int
    max_concurrent_requests: int
