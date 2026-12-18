"""FastAPI routes & WebSocket endpoint for Private Practice Rooms."""

from typing import Annotated

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from app.core.rate_limit import (
    POLICY_GENERAL_READ,
    POLICY_GENERAL_WRITE,
    POLICY_INVITE_VALIDATE,
    POLICY_ROOM_CREATE_DAILY,
    POLICY_ROOM_CREATE_SHORT,
    rate_limit_dependency,
)
from app.core.security import (
    COOKIE_NAME,
    UserOut,
    get_current_user,
    get_optional_current_user,
    get_user_from_token,
)
from app.schemas.room import (
    CreateRoomRequest,
    InvitePreviewOut,
    RoomDetailOut,
    RoomSummaryOut,
    SpinResultOut,
    SpinWheelRequest,
)
from app.services import room_service
from app.websocket.room_events import (
    handle_webrtc_message,
    is_valid_ws_origin,
    room_ws_manager,
)

router = APIRouter(prefix="/rooms", tags=["rooms"])
ws_router = APIRouter(tags=["rooms-ws"])


@router.post(
    "",
    response_model=RoomDetailOut,
    status_code=201,
    dependencies=[
        Depends(
            rate_limit_dependency(
                POLICY_ROOM_CREATE_SHORT,
                POLICY_ROOM_CREATE_DAILY,
                scope_by="user",
                detail="You have created too many practice rooms recently. Please try again later.",
            )
        )
    ],
)
async def create_room(
    payload: CreateRoomRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    return room_service.create_room(payload.name, current_user)


@router.get(
    "",
    response_model=list[RoomSummaryOut],
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def list_rooms(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> list[RoomSummaryOut]:
    return room_service.list_user_rooms(current_user)


@router.get(
    "/invite/{invite_token}",
    response_model=InvitePreviewOut,
    dependencies=[
        Depends(
            rate_limit_dependency(
                POLICY_INVITE_VALIDATE,
                scope_by="ip",
                detail="Too many invite checks. Please wait before trying again.",
            )
        )
    ],
)
async def preview_invite(
    invite_token: str,
    viewer: Annotated[UserOut | None, Depends(get_optional_current_user)],
) -> InvitePreviewOut:
    return room_service.preview_invite(invite_token, viewer)


@router.post(
    "/invite/{invite_token}/join",
    response_model=RoomDetailOut,
    dependencies=[
        Depends(
            rate_limit_dependency(
                POLICY_INVITE_VALIDATE,
                scope_by="identity",
                detail="Too many join attempts. Please wait before trying again.",
            )
        )
    ],
)
async def join_invite(
    invite_token: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    detail = room_service.join_room_by_invite(invite_token, current_user)
    await room_ws_manager.broadcast(
        detail.public_id,
        {
            "type": "room_updated",
            "reason": "participant_joined",
            "user_id": current_user.id,
            "full_name": current_user.full_name,
        },
    )
    return detail


@router.get(
    "/{public_id}",
    response_model=RoomDetailOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def get_room(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    return room_service.get_room_detail(public_id, current_user)


@router.post(
    "/{public_id}/enter",
    response_model=RoomDetailOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def enter_meeting(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    detail = room_service.enter_meeting(public_id, current_user)
    await room_ws_manager.broadcast(
        public_id,
        {
            "type": "room_updated",
            "reason": "participant_entered",
            "user_id": current_user.id,
        },
    )
    return detail


@router.post(
    "/{public_id}/start",
    response_model=RoomDetailOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def start_meeting(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    detail = room_service.start_meeting(public_id, current_user)
    await room_ws_manager.broadcast(
        public_id,
        {
            "type": "room_started",
            "started_at": detail.started_at,
        },
    )
    return detail


@router.post(
    "/{public_id}/spin",
    response_model=SpinResultOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def spin_wheel(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
    payload: SpinWheelRequest | None = None,
) -> SpinResultOut:
    result = room_service.spin_shared_wheel(
        public_id, current_user, payload.categories if payload else None
    )
    await room_ws_manager.broadcast(
        public_id,
        {
            "type": "wheel_spin_started",
            "wheel_topics": [t.model_dump() for t in result.wheel_topics],
            "selected_topic": result.selected_topic.model_dump(),
            "spin_duration_ms": result.spin_duration_ms,
            "initiated_by_id": result.initiated_by_id,
            "initiated_by_name": result.initiated_by_name,
        },
    )
    return result


@router.post(
    "/{public_id}/leave",
    status_code=204,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def leave_room(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> None:
    room_service.leave_room(public_id, current_user)
    await room_ws_manager.broadcast(
        public_id,
        {
            "type": "room_updated",
            "reason": "participant_left",
            "user_id": current_user.id,
        },
    )


@router.post(
    "/{public_id}/end",
    response_model=RoomDetailOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def end_room(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    detail = room_service.end_room(public_id, current_user)
    await room_ws_manager.broadcast(
        public_id,
        {
            "type": "room_ended",
            "ended_at": detail.ended_at,
        },
    )
    return detail


def _ws_token(websocket: WebSocket) -> str | None:
    token = websocket.query_params.get("token")
    if token:
        return token
    auth_header = websocket.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return websocket.cookies.get(COOKIE_NAME)


@ws_router.websocket("/ws/rooms/{public_id}")
async def room_websocket(websocket: WebSocket, public_id: str) -> None:
    if not is_valid_ws_origin(websocket):
        await websocket.close(code=4403, reason="Invalid origin")
        return

    user = get_user_from_token(_ws_token(websocket))
    if user is None:
        await websocket.close(code=4401, reason="Not authenticated")
        return

    if not room_service.is_room_member(public_id, user.id):
        await websocket.close(code=4403, reason="Not a member of this room")
        return

    peers = await room_ws_manager.connect(public_id, user.id, user.full_name, websocket)
    try:
        detail = room_service.get_room_detail(public_id, user)
        await room_ws_manager.send_to_user(
            public_id,
            user.id,
            {
                "type": "room_snapshot",
                "room": detail.model_dump(),
                "online_peers": peers,
            },
        )
        while True:
            raw = await websocket.receive_text()
            await handle_webrtc_message(room_ws_manager, public_id, user.id, raw)
    except WebSocketDisconnect:
        pass
    finally:
        await room_ws_manager.disconnect(public_id, user.id, websocket)
