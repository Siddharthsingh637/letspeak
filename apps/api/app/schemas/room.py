"""Pydantic schemas for Private Practice Rooms and Shared Topic Wheel."""

from pydantic import BaseModel, Field, field_validator


class CreateRoomRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)

    @field_validator("name", mode="after")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Room name must be at least 2 characters.")
        return cleaned


class SpinWheelRequest(BaseModel):
    categories: list[str] | None = None


class RoomTopicOut(BaseModel):
    id: str
    label: str
    category: str
    prompt: str
    starter_tip: str


class RoomParticipantOut(BaseModel):
    user_id: int
    full_name: str
    role: str
    status: str
    joined_at: str


class RoomDetailOut(BaseModel):
    public_id: str
    name: str
    invite_token: str
    creator_id: int
    creator_name: str
    is_creator: bool
    max_participants: int
    status: str
    participants: list[RoomParticipantOut]
    selected_topic: RoomTopicOut | None
    wheel_topics: list[RoomTopicOut]
    wheel_spinning_until: str | None
    created_at: str
    started_at: str | None
    ended_at: str | None


class RoomSummaryOut(BaseModel):
    public_id: str
    name: str
    invite_token: str
    is_creator: bool
    status: str
    participant_count: int
    max_participants: int
    created_at: str


class InvitePreviewOut(BaseModel):
    name: str
    creator_name: str
    participant_count: int
    max_participants: int
    status: str
    already_member: bool
    can_join: bool
    room_public_id: str | None = None


class SpinResultOut(BaseModel):
    wheel_topics: list[RoomTopicOut]
    selected_topic: RoomTopicOut
    spin_duration_ms: int
    initiated_by_id: int
    initiated_by_name: str
