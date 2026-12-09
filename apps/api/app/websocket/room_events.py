"""Authenticated WebSocket managers for Practice Rooms, Matches, and Matching Queue."""

import json
import logging
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from app.core.config import cors_origins

logger = logging.getLogger(__name__)
_WS_SEND_ERRORS = (WebSocketDisconnect, RuntimeError, OSError)


def allowed_ws_origins() -> set[str]:
    return {origin.rstrip("/") for origin in cors_origins()}


def is_valid_ws_origin(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        # Non-browser clients (e.g., integration tests) may omit Origin.
        return True
    return origin.rstrip("/") in allowed_ws_origins()


@dataclass
class PeerMediaState:
    audio_enabled: bool = True
    video_enabled: bool = True
    screen_sharing: bool = False

    def to_dict(self) -> dict[str, bool]:
        return {
            "audio_enabled": self.audio_enabled,
            "video_enabled": self.video_enabled,
            "screen_sharing": self.screen_sharing,
        }


@dataclass
class ConnectedPeer:
    user_id: int
    full_name: str
    websocket: WebSocket
    media: PeerMediaState = field(default_factory=PeerMediaState)


class PeerChannelManager:
    """Manages WebRTC signaling & real-time events per channel (room or match)."""

    def __init__(self) -> None:
        self._channels: dict[str, dict[int, ConnectedPeer]] = {}

    async def connect(
        self,
        channel_id: str,
        user_id: int,
        full_name: str,
        websocket: WebSocket,
    ) -> list[dict[str, Any]]:
        await websocket.accept()
        peers = self._channels.setdefault(channel_id, {})

        existing = peers.get(user_id)
        if existing is not None and existing.websocket is not websocket:
            try:
                await existing.websocket.close(code=4000, reason="Replaced by newer connection")
            except _WS_SEND_ERRORS as exc:
                logger.debug("Ignoring stale room socket close error: %s", exc)

        peers[user_id] = ConnectedPeer(
            user_id=user_id,
            full_name=full_name,
            websocket=websocket,
        )

        await self.broadcast(
            channel_id,
            {
                "type": "peer_joined",
                "user_id": user_id,
                "full_name": full_name,
                "media": peers[user_id].media.to_dict(),
            },
            exclude_user_id=user_id,
        )

        return [
            {
                "user_id": peer.user_id,
                "full_name": peer.full_name,
                "media": peer.media.to_dict(),
            }
            for peer in peers.values()
        ]

    async def disconnect(self, channel_id: str, user_id: int, websocket: WebSocket) -> None:
        peers = self._channels.get(channel_id)
        if not peers:
            return
        current = peers.get(user_id)
        # Only remove if this exact websocket is still the active one for user_id.
        if current is None or current.websocket is not websocket:
            return
        del peers[user_id]
        if not peers:
            del self._channels[channel_id]
            return
        await self.broadcast(
            channel_id,
            {"type": "peer_left", "user_id": user_id},
        )

    def online_user_ids(self, channel_id: str) -> list[int]:
        return list(self._channels.get(channel_id, {}).keys())

    def peer_media_map(self, channel_id: str) -> dict[int, dict[str, bool]]:
        peers = self._channels.get(channel_id, {})
        return {uid: peer.media.to_dict() for uid, peer in peers.items()}

    def update_media_state(
        self,
        channel_id: str,
        user_id: int,
        audio_enabled: bool,
        video_enabled: bool,
        screen_sharing: bool,
    ) -> dict[str, bool]:
        peers = self._channels.get(channel_id, {})
        peer = peers.get(user_id)
        state = PeerMediaState(
            audio_enabled=audio_enabled,
            video_enabled=video_enabled,
            screen_sharing=screen_sharing,
        )
        if peer is not None:
            peer.media = state
        return state.to_dict()

    async def send_to_user(
        self, channel_id: str, target_user_id: int, payload: dict[str, Any]
    ) -> bool:
        peers = self._channels.get(channel_id)
        if not peers:
            return False
        peer = peers.get(target_user_id)
        if peer is None:
            return False
        try:
            await peer.websocket.send_text(json.dumps(payload))
            return True
        except _WS_SEND_ERRORS:
            return False

    async def broadcast(
        self,
        channel_id: str,
        payload: dict[str, Any],
        *,
        exclude_user_id: int | None = None,
    ) -> None:
        peers = self._channels.get(channel_id)
        if not peers:
            return
        encoded = json.dumps(payload)
        dead_users: list[tuple[int, WebSocket]] = []
        for uid, peer in list(peers.items()):
            if exclude_user_id is not None and uid == exclude_user_id:
                continue
            try:
                await peer.websocket.send_text(encoded)
            except _WS_SEND_ERRORS:
                dead_users.append((uid, peer.websocket))
        for uid, ws in dead_users:
            await self.disconnect(channel_id, uid, ws)

    async def close_channel(
        self, channel_id: str, *, code: int = 4001, reason: str = "Session ended"
    ) -> None:
        peers = self._channels.pop(channel_id, {})
        for peer in peers.values():
            try:
                await peer.websocket.close(code=code, reason=reason)
            except _WS_SEND_ERRORS as exc:
                logger.debug("Ignoring match socket close error: %s", exc)


class MatchingSocketManager:
    """Pushes queue updates (match_found, timeout, cancelled) to waiting users."""

    def __init__(self) -> None:
        self._connections: dict[int, WebSocket] = {}

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        old = self._connections.get(user_id)
        if old is not None and old is not websocket:
            try:
                await old.close(code=4000, reason="Replaced by newer queue connection")
            except _WS_SEND_ERRORS as exc:
                logger.debug("Ignoring stale queue socket close error: %s", exc)
        self._connections[user_id] = websocket

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        if self._connections.get(user_id) is websocket:
            del self._connections[user_id]

    async def send_event(self, user_id: int, payload: dict[str, Any]) -> None:
        ws = self._connections.get(user_id)
        if ws is None:
            return
        try:
            await ws.send_text(json.dumps(payload))
        except _WS_SEND_ERRORS:
            self.disconnect(user_id, ws)


room_ws_manager = PeerChannelManager()
match_ws_manager = PeerChannelManager()
queue_ws_manager = MatchingSocketManager()


async def handle_webrtc_message(
    manager: PeerChannelManager,
    channel_id: str,
    sender_user_id: int,
    raw_text: str,
) -> None:
    if len(raw_text) > 65_536:
        return
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError:
        return
    if not isinstance(data, dict):
        return

    msg_type = data.get("type")
    if msg_type == "ping":
        await manager.send_to_user(channel_id, sender_user_id, {"type": "pong"})
        return

    if msg_type == "media_state":
        state = manager.update_media_state(
            channel_id,
            sender_user_id,
            bool(data.get("audio_enabled", True)),
            bool(data.get("video_enabled", True)),
            bool(data.get("screen_sharing", False)),
        )
        await manager.broadcast(
            channel_id,
            {
                "type": "media_state",
                "user_id": sender_user_id,
                "media": state,
            },
            exclude_user_id=sender_user_id,
        )
        return

    if msg_type in {"rtc_offer", "rtc_answer", "rtc_ice"}:
        target_id = data.get("to_user_id")
        if not isinstance(target_id, int) or target_id == sender_user_id:
            return
        if target_id not in manager.online_user_ids(channel_id):
            return
        payload: dict[str, Any] = {
            "type": msg_type,
            "from_user_id": sender_user_id,
        }
        if msg_type in {"rtc_offer", "rtc_answer"}:
            sdp = data.get("sdp")
            if not isinstance(sdp, dict):
                return
            payload["sdp"] = sdp
        else:
            candidate = data.get("candidate")
            if not isinstance(candidate, dict):
                return
            payload["candidate"] = candidate
        await manager.send_to_user(channel_id, target_id, payload)
