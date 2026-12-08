"""Pydantic schemas for Speak & Match queue, matches, and safety controls."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.room import RoomTopicOut


class StartMatchingRequest(BaseModel):
    interests: list[str] = Field(min_length=1, max_length=9)
    proficiency: str = Field(default="Intermediate (B1–B2)", max_length=64)
    duration_minutes: Literal[10, 15, 20, 30] = 15


class MatchPartnerOut(BaseModel):
    user_id: int
    full_name: str
    proficiency: str


class ActiveMatchOut(BaseModel):
    match_id: str
    partner: MatchPartnerOut
    topic: RoomTopicOut
    duration_minutes: int
    status: str
    created_at: str


class MatchingStateOut(BaseModel):
    status: Literal["idle", "searching", "matched", "cancelled", "expired"]
    ticket_id: str | None = None
    wheel_topics: list[RoomTopicOut] = []
    selected_topic: RoomTopicOut | None = None
    expires_at: str | None = None
    timeout_seconds: int = 90
    match: ActiveMatchOut | None = None
    notified_partner_id: int | None = None


class BlockUserRequest(BaseModel):
    blocked_user_id: int = Field(gt=0)
