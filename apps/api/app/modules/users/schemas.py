"""Validated learner profile API contracts."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.services.topic_service import TOPIC_CATEGORIES

Proficiency = Literal[
    "Beginner (A1–A2)",
    "Intermediate (B1–B2)",
    "Upper-Intermediate (B2+)",
    "Advanced (C1–C2)",
]
Duration = Literal[10, 15, 20, 30]
SPEAKING_GOALS = (
    "Build speaking confidence",
    "Think faster in English",
    "Improve pronunciation",
    "Natural everyday expressions",
    "Workplace & career fluency",
    "Travel & cultural exchange",
)


class UserProfileOut(BaseModel):
    full_name: str
    email: str
    bio: str
    proficiency: Proficiency
    speaking_goals: list[str]
    interests: list[str]
    preferred_duration: Duration
    notify_session_reminders: bool
    notify_partner_messages: bool
    notify_weekly_summary: bool
    privacy_show_online_status: bool
    privacy_share_proficiency: bool
    onboarding_completed: bool = False


class UserProfilePatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    bio: str | None = Field(default=None, max_length=280)
    proficiency: Proficiency | None = None
    speaking_goals: list[str] | None = Field(default=None, max_length=len(SPEAKING_GOALS))
    interests: list[str] | None = Field(
        default=None, min_length=1, max_length=len(TOPIC_CATEGORIES)
    )
    preferred_duration: Duration | None = None
    notify_session_reminders: bool | None = None
    notify_partner_messages: bool | None = None
    notify_weekly_summary: bool | None = None
    privacy_show_online_status: bool | None = None
    privacy_share_proficiency: bool | None = None
    complete_onboarding: bool | None = None

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_full_name(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if len(cleaned) < 2:
                raise ValueError("Name must contain at least 2 characters.")
            return cleaned
        return value

    @field_validator("bio", mode="before")
    @classmethod
    def clean_bio(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else ("" if value is None else value)

    @field_validator("interests")
    @classmethod
    def validate_interests(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        if len(set(value)) != len(value):
            raise ValueError("Interests cannot contain duplicates.")
        invalid = [category for category in value if category not in TOPIC_CATEGORIES]
        if invalid:
            raise ValueError("Choose interests from the available topic categories.")
        return value

    @field_validator("speaking_goals")
    @classmethod
    def validate_goals(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        if len(set(value)) != len(value):
            raise ValueError("Speaking goals cannot contain duplicates.")
        if any(goal not in SPEAKING_GOALS for goal in value):
            raise ValueError("Choose goals from the available speaking goals.")
        return value

    @model_validator(mode="after")
    def reject_null_fields(self) -> "UserProfilePatch":
        nullable = {"bio"}
        for field_name in self.model_fields_set - nullable:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null.")
        return self
