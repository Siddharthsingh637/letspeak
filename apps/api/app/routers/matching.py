"""FastAPI routes & WebSockets for Speak & Match queue and 1-on-1 calls."""

from typing import Annotated

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from app.core.rate_limit import (
    POLICY_GENERAL_READ,
    POLICY_GENERAL_WRITE,
    POLICY_MATCHING_START,
    rate_limit_dependency,
)
from app.core.security import COOKIE_NAME, UserOut, get_current_user, get_user_from_token
from app.db import connect
from app.schemas.matching import (
    ActiveMatchOut,
    BlockUserRequest,
    MatchingStateOut,
    StartMatchingRequest,
)
from app.services import matching_service
from app.websocket.room_events import (
    handle_webrtc_message,
    is_valid_ws_origin,
    match_ws_manager,
    queue_ws_manager,
)

router = APIRouter(prefix="/matching", tags=["matching"])
ws_router = APIRouter(tags=["matching-ws"])


@router.post(
    "/start",
    response_model=MatchingStateOut,
    dependencies=[
        Depends(
            rate_limit_dependency(
                POLICY_MATCHING_START,
                scope_by="user",
                detail="Too many matching requests. Please wait before starting a new search.",
            )
        )
    ],
)
async def start_matching(
    payload: StartMatchingRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> MatchingStateOut:
    state = matching_service.start_matching(
        current_user,
        payload.interests,
        payload.proficiency,
        payload.duration_minutes,
    )
    if state.status == "matched" and state.match and state.notified_partner_id:
        conn = connect()
        try:
            row = conn.execute(
                "SELECT * FROM speaking_matches WHERE match_id = ?",
                (state.match.match_id,),
            ).fetchone()
            if row is not None:
                partner_view = matching_service.build_active_match(
                    conn, row, state.notified_partner_id
                )
                await queue_ws_manager.send_event(
                    state.notified_partner_id,
                    {
                        "type": "match_found",
                        "match": partner_view.model_dump(),
                    },
                )
        finally:
            conn.close()
    return state


@router.get(
    "/status",
    response_model=MatchingStateOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def matching_status(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> MatchingStateOut:
    return matching_service.get_matching_status(current_user)


@router.post(
    "/cancel",
    status_code=204,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def cancel_matching(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> None:
    matching_service.cancel_matching(current_user)
    await queue_ws_manager.send_event(current_user.id, {"type": "match_cancelled"})


@router.get(
    "/matches/{match_id}",
    response_model=ActiveMatchOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def get_match(
    match_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> ActiveMatchOut:
    return matching_service.get_match_detail(match_id, current_user)


@router.post(
    "/matches/{match_id}/end",
    response_model=ActiveMatchOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def end_match(
    match_id: str,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> ActiveMatchOut:
    detail = matching_service.end_match(match_id, current_user)
    await match_ws_manager.broadcast(
        match_id,
        {
            "type": "match_ended",
            "ended_by": current_user.id,
        },
    )
    await match_ws_manager.close_channel(match_id)
    return detail


@router.post(
    "/block",
    status_code=204,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def block_user(
    payload: BlockUserRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> None:
    ended_match_ids = matching_service.block_user(current_user, payload.blocked_user_id)
    for match_id in ended_match_ids:
        await match_ws_manager.broadcast(
            match_id,
            {
                "type": "match_ended",
                "ended_by": current_user.id,
                "reason": "blocked",
            },
        )
        await match_ws_manager.close_channel(match_id, reason="Match ended by block")


def _ws_token(websocket: WebSocket) -> str | None:
    token = websocket.query_params.get("token")
    if token:
        return token
    auth_header = websocket.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return websocket.cookies.get(COOKIE_NAME)


@ws_router.websocket("/ws/matching")
async def matching_queue_ws(websocket: WebSocket) -> None:
    if not is_valid_ws_origin(websocket):
        await websocket.close(code=4403, reason="Invalid origin")
        return
    user = get_user_from_token(_ws_token(websocket))
    if user is None:
        await websocket.close(code=4401, reason="Not authenticated")
        return

    await queue_ws_manager.connect(user.id, websocket)
    try:
        current = matching_service.get_matching_status(user)
        if current.status == "matched" and current.match:
            await queue_ws_manager.send_event(
                user.id,
                {"type": "match_found", "match": current.match.model_dump()},
            )
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        # Remove user from searching queue if they disconnect mid-search.
        matching_service.cancel_matching(user)
    finally:
        queue_ws_manager.disconnect(user.id, websocket)


@ws_router.websocket("/ws/matches/{match_id}")
async def match_call_ws(websocket: WebSocket, match_id: str) -> None:
    if not is_valid_ws_origin(websocket):
        await websocket.close(code=4403, reason="Invalid origin")
        return
    user = get_user_from_token(_ws_token(websocket))
    if user is None:
        await websocket.close(code=4401, reason="Not authenticated")
        return
    if not matching_service.is_match_participant(match_id, user.id):
        await websocket.close(code=4403, reason="Not a participant of this match")
        return

    peers = await match_ws_manager.connect(match_id, user.id, user.full_name, websocket)
    try:
        detail = matching_service.get_match_detail(match_id, user)
        await match_ws_manager.send_to_user(
            match_id,
            user.id,
            {
                "type": "match_snapshot",
                "match": detail.model_dump(),
                "online_peers": peers,
            },
        )
        while True:
            raw = await websocket.receive_text()
            await handle_webrtc_message(match_ws_manager, match_id, user.id, raw)
    except WebSocketDisconnect:
        pass
    finally:
        await match_ws_manager.disconnect(match_id, user.id, websocket)
