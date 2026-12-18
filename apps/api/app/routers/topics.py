"""Topic catalog and backend random topic selection router."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.core.rate_limit import POLICY_GENERAL_READ, POLICY_GENERAL_WRITE, rate_limit_dependency
from app.core.security import UserOut, get_current_user
from app.services.topic_service import (
    TOPIC_CATEGORIES,
    TopicItem,
    get_wheel_topics,
    select_random_topic,
)

router = APIRouter(prefix="/topics", tags=["topics"])


class TopicOut(BaseModel):
    id: str
    label: str
    category: str
    prompt: str
    starter_tip: str


class WheelTopicsOut(BaseModel):
    categories: list[str]
    all_categories: list[str]
    items: list[TopicOut]


def _to_out(item: TopicItem) -> TopicOut:
    return TopicOut(
        id=item["id"],
        label=item["label"],
        category=item["category"],
        prompt=item["prompt"],
        starter_tip=item["starter_tip"],
    )


@router.get(
    "",
    response_model=WheelTopicsOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def list_topics(
    _current_user: Annotated[UserOut, Depends(get_current_user)],
    categories: Annotated[list[str] | None, Query()] = None,
) -> WheelTopicsOut:
    items = get_wheel_topics(categories, limit=8)
    used_categories = list(dict.fromkeys(item["category"] for item in items))
    return WheelTopicsOut(
        categories=used_categories,
        all_categories=list(TOPIC_CATEGORIES),
        items=[_to_out(item) for item in items],
    )


@router.post(
    "/random",
    response_model=TopicOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def pick_random_topic(
    _current_user: Annotated[UserOut, Depends(get_current_user)],
    categories: Annotated[list[str] | None, Query()] = None,
    exclude_id: str | None = None,
) -> TopicOut:
    chosen = select_random_topic(categories, exclude_id=exclude_id)
    return _to_out(chosen)
