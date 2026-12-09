"""FastAPI routes & WebSocket endpoint for Private Practice Rooms."""

from typing import Annotated

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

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


@router.post("", response_model=RoomDetailOut, status_code=201)
async def create_room(
    payload: CreateRoomRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    return room_service.create_room(payload.name, current_user)


@router.get("", response_model=list[RoomSummaryOut])
async def list_rooms(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> list[RoomSummaryOut]:
    return room_service.list_user_rooms(current_user)


@router.get("/invite/{invite_token}", response_model=InvitePreviewOut)
async def preview_invite(
    invite_token: str,
    viewer: Annotated[UserOut | None, Depends(get_optional_current_user)],
) -> InvitePreviewOut:
    return room_service.preview_invite(invite_token, viewer)


@router.post("/invite/{invite_token}/join", response_model=RoomDetailOut)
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


@router.get("/{public_id}", response_model=RoomDetailOut)
async def get_room(
    public_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> RoomDetailOut:
    return room_service.get_room_detail(public_id, current_user)


@router.post("/{public_id}/enter", response_model=RoomDetailOut)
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


@router.post("/{public_id}/start", response_model=RoomDetailOut)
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


@router.post("/{public_id}/spin", response_model=SpinResultOut)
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


@router.post("/{public_id}/leave", status_code=204)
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


@router.post("/{public_id}/end", response_model=RoomDetailOut)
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


@ws_router.websocket("/ws/rooms/{public_id}")
async def room_websocket(websocket: WebSocket, public_id: str) -> None:
    if not is_valid_ws_origin(websocket):
        await websocket.close(code=4403, reason="Invalid origin")
        return

    user = get_user_from_token(websocket.cookies.get(COOKIE_NAME))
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
