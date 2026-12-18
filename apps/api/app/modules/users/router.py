"""Authenticated learner profile endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.rate_limit import POLICY_GENERAL_READ, POLICY_GENERAL_WRITE, rate_limit_dependency
from app.core.security import UserOut, get_current_user
from app.modules.users import service
from app.modules.users.schemas import UserProfileOut, UserProfilePatch

router = APIRouter(prefix="/users/me/profile", tags=["users"])


@router.get(
    "",
    response_model=UserProfileOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def read_profile(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> UserProfileOut:
    return service.get_profile(current_user)


@router.patch(
    "",
    response_model=UserProfileOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def patch_profile(
    payload: UserProfilePatch,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> UserProfileOut:
    return service.update_profile(current_user, payload)
