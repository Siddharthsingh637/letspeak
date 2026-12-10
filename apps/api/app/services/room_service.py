"""Business logic and atomic PostgreSQL transactions for Practice Rooms."""

import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException

from app.core.security import UserOut
from app.db import DatabaseRow, DatabaseSession, connect, immediate_transaction
from app.schemas.room import (
    InvitePreviewOut,
    RoomDetailOut,
    RoomParticipantOut,
    RoomSummaryOut,
    RoomTopicOut,
    SpinResultOut,
)
from app.services.topic_service import get_wheel_topics, select_random_topic

MAX_ROOM_PARTICIPANTS = 4
ROOM_LIFETIME = timedelta(hours=24)
WHEEL_SPIN_DURATION_MS = 3200


def _now() -> datetime:
    return datetime.now(UTC)


def _check_room_alive(row: DatabaseRow, now: datetime) -> None:
    if row["status"] == "ended":
        raise HTTPException(status_code=410, detail="This practice room has ended.")
    if datetime.fromisoformat(row["expires_at"]) <= now:
        raise HTTPException(status_code=410, detail="This room invitation has expired.")


def _build_room_detail(
    conn: DatabaseSession, room_row: DatabaseRow, viewer_id: int
) -> RoomDetailOut:
    participants_rows = conn.execute(
        "SELECT rp.user_id, u.full_name, rp.role, rp.status, rp.joined_at"
        " FROM room_participants rp"
        " JOIN users u ON u.id = rp.user_id"
        " WHERE rp.room_id = ? AND rp.status IN ('lobby', 'in_meeting')"
        " ORDER BY CASE WHEN rp.role = 'creator' THEN 0 ELSE 1 END, rp.joined_at ASC",
        (room_row["id"],),
    ).fetchall()

    creator_row = conn.execute(
        "SELECT full_name FROM users WHERE id = ?", (room_row["creator_id"],)
    ).fetchone()
    creator_name = creator_row["full_name"] if creator_row else "Host"

    selected_topic: RoomTopicOut | None = None
    if room_row["selected_topic_id"] and room_row["selected_topic_label"]:
        selected_topic = RoomTopicOut(
            id=room_row["selected_topic_id"],
            label=room_row["selected_topic_label"],
            category=room_row["selected_topic_category"] or "General Knowledge",
            prompt=room_row["selected_topic_prompt"] or "",
            starter_tip="",
        )

    wheel_topics = [RoomTopicOut(**item) for item in get_wheel_topics(None, limit=8)]

    return RoomDetailOut(
        public_id=room_row["public_id"],
        name=room_row["name"],
        invite_token=room_row["invite_token"],
        creator_id=room_row["creator_id"],
        creator_name=creator_name,
        is_creator=room_row["creator_id"] == viewer_id,
        max_participants=MAX_ROOM_PARTICIPANTS,
        status=room_row["status"],
        participants=[
            RoomParticipantOut(
                user_id=p["user_id"],
                full_name=p["full_name"],
                role=p["role"],
                status=p["status"],
                joined_at=p["joined_at"],
            )
            for p in participants_rows
        ],
        selected_topic=selected_topic,
        wheel_topics=wheel_topics,
        wheel_spinning_until=room_row["wheel_spinning_until"],
        created_at=room_row["created_at"],
        started_at=room_row["started_at"],
        ended_at=room_row["ended_at"],
    )


def create_room(name: str, creator: UserOut) -> RoomDetailOut:
    now = _now()
    public_id = secrets.token_urlsafe(9)
    invite_token = secrets.token_urlsafe(24)
    created_at = now.isoformat()
    expires_at = (now + ROOM_LIFETIME).isoformat()

    with immediate_transaction() as conn:
        cur = conn.execute(
            "INSERT INTO practice_rooms"
            " (public_id, invite_token, name, creator_id, max_participants, status, created_at, expires_at)"
            " VALUES (?, ?, ?, ?, ?, 'lobby', ?, ?)",
            (
                public_id,
                invite_token,
                name,
                creator.id,
                MAX_ROOM_PARTICIPANTS,
                created_at,
                expires_at,
            ),
        )
        room_id = cur.lastrowid
        if room_id is None:
            raise HTTPException(status_code=500, detail="Could not create practice room.")

        conn.execute(
            "INSERT INTO room_participants (room_id, user_id, role, status, joined_at)"
            " VALUES (?, ?, 'creator', 'lobby', ?)",
            (room_id, creator.id, created_at),
        )
        room_row = conn.execute("SELECT * FROM practice_rooms WHERE id = ?", (room_id,)).fetchone()
        if room_row is None:
            raise HTTPException(status_code=500, detail="Could not load created room.")
        return _build_room_detail(conn, room_row, creator.id)


def list_user_rooms(user: UserOut) -> list[RoomSummaryOut]:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT pr.id, pr.public_id, pr.name, pr.invite_token, pr.creator_id,"
            " pr.status, pr.max_participants, pr.created_at,"
            " (SELECT COUNT(*) FROM room_participants rp2"
            "  WHERE rp2.room_id = pr.id AND rp2.status IN ('lobby', 'in_meeting')) AS p_count"
            " FROM practice_rooms pr"
            " JOIN room_participants rp ON rp.room_id = pr.id"
            " WHERE rp.user_id = ? AND (rp.status IN ('lobby', 'in_meeting') OR pr.creator_id = ?)"
            " ORDER BY pr.created_at DESC LIMIT 20",
            (user.id, user.id),
        ).fetchall()
        return [
            RoomSummaryOut(
                public_id=r["public_id"],
                name=r["name"],
                invite_token=r["invite_token"],
                is_creator=r["creator_id"] == user.id,
                status=r["status"],
                participant_count=r["p_count"],
                max_participants=MAX_ROOM_PARTICIPANTS,
                created_at=r["created_at"],
            )
            for r in rows
        ]
    finally:
        conn.close()


def preview_invite(invite_token: str, viewer: UserOut | None) -> InvitePreviewOut:
    now = _now()
    conn = connect()
    try:
        room = conn.execute(
            "SELECT pr.*, u.full_name AS creator_name"
            " FROM practice_rooms pr JOIN users u ON u.id = pr.creator_id"
            " WHERE pr.invite_token = ?",
            (invite_token,),
        ).fetchone()
        if room is None:
            raise HTTPException(status_code=404, detail="Invalid room invitation link.")
        _check_room_alive(room, now)

        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM room_participants"
            " WHERE room_id = ? AND status IN ('lobby', 'in_meeting')",
            (room["id"],),
        ).fetchone()
        count = int(count_row["cnt"]) if count_row else 0

        already_member = False
        if viewer is not None:
            member_row = conn.execute(
                "SELECT id FROM room_participants"
                " WHERE room_id = ? AND user_id = ? AND status IN ('lobby', 'in_meeting')",
                (room["id"], viewer.id),
            ).fetchone()
            already_member = member_row is not None

        can_join = already_member or count < MAX_ROOM_PARTICIPANTS
        return InvitePreviewOut(
            name=room["name"],
            creator_name=room["creator_name"],
            participant_count=count,
            max_participants=MAX_ROOM_PARTICIPANTS,
            status=room["status"],
            already_member=already_member,
            can_join=can_join,
            room_public_id=room["public_id"] if already_member else None,
        )
    finally:
        conn.close()


def join_room_by_invite(invite_token: str, user: UserOut) -> RoomDetailOut:
    now = _now()
    with immediate_transaction() as conn:
        room = conn.execute(
            "SELECT * FROM practice_rooms WHERE invite_token = ?", (invite_token,)
        ).fetchone()
        if room is None:
            raise HTTPException(status_code=404, detail="Invalid room invitation link.")
        _check_room_alive(room, now)

        existing = conn.execute(
            "SELECT id, role, status FROM room_participants WHERE room_id = ? AND user_id = ?",
            (room["id"], user.id),
        ).fetchone()

        if existing is not None and existing["status"] in {"lobby", "in_meeting"}:
            return _build_room_detail(conn, room, user.id)

        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM room_participants"
            " WHERE room_id = ? AND status IN ('lobby', 'in_meeting')",
            (room["id"],),
        ).fetchone()
        active_count = int(count_row["cnt"]) if count_row else 0

        if active_count >= MAX_ROOM_PARTICIPANTS:
            raise HTTPException(
                status_code=409,
                detail="This practice room is full (maximum 4 participants).",
            )

        role = "creator" if room["creator_id"] == user.id else "member"
        if existing is not None:
            conn.execute(
                "UPDATE room_participants"
                " SET status = 'lobby', joined_at = ?, left_at = NULL"
                " WHERE id = ?",
                (now.isoformat(), existing["id"]),
            )
        else:
            conn.execute(
                "INSERT INTO room_participants (room_id, user_id, role, status, joined_at)"
                " VALUES (?, ?, ?, 'lobby', ?)",
                (room["id"], user.id, role, now.isoformat()),
            )
        return _build_room_detail(conn, room, user.id)


def _require_room_member(
    conn: DatabaseSession, public_id: str, user_id: int
) -> tuple[DatabaseRow, DatabaseRow]:
    room = conn.execute("SELECT * FROM practice_rooms WHERE public_id = ?", (public_id,)).fetchone()
    if room is None:
        raise HTTPException(status_code=404, detail="Practice room not found.")
    member = conn.execute(
        "SELECT * FROM room_participants"
        " WHERE room_id = ? AND user_id = ? AND status IN ('lobby', 'in_meeting')",
        (room["id"], user_id),
    ).fetchone()
    if member is None:
        raise HTTPException(
            status_code=403,
            detail="You must join this practice room using a valid invitation.",
        )
    return room, member


def is_room_member(public_id: str, user_id: int) -> bool:
    conn = connect()
    try:
        room = conn.execute(
            "SELECT id, status, expires_at FROM practice_rooms WHERE public_id = ?",
            (public_id,),
        ).fetchone()
        if room is None or room["status"] == "ended":
            return False
        if datetime.fromisoformat(room["expires_at"]) <= _now():
            return False
        member = conn.execute(
            "SELECT id FROM room_participants"
            " WHERE room_id = ? AND user_id = ? AND status IN ('lobby', 'in_meeting')",
            (room["id"], user_id),
        ).fetchone()
        return member is not None
    finally:
        conn.close()


def get_room_detail(public_id: str, user: UserOut) -> RoomDetailOut:
    conn = connect()
    try:
        room, _ = _require_room_member(conn, public_id, user.id)
        return _build_room_detail(conn, room, user.id)
    finally:
        conn.close()


def enter_meeting(public_id: str, user: UserOut) -> RoomDetailOut:
    now = _now()
    with immediate_transaction() as conn:
        room, member = _require_room_member(conn, public_id, user.id)
        _check_room_alive(room, now)
        if member["status"] != "in_meeting":
            conn.execute(
                "UPDATE room_participants SET status = 'in_meeting' WHERE id = ?",
                (member["id"],),
            )
        return _build_room_detail(conn, room, user.id)


def start_meeting(public_id: str, user: UserOut) -> RoomDetailOut:
    now = _now()
    with immediate_transaction() as conn:
        room, _ = _require_room_member(conn, public_id, user.id)
        _check_room_alive(room, now)
        if room["creator_id"] != user.id:
            raise HTTPException(
                status_code=403,
                detail="Only the room creator can start the practice session.",
            )
        if room["status"] == "lobby":
            conn.execute(
                "UPDATE practice_rooms SET status = 'active', started_at = ? WHERE id = ?",
                (now.isoformat(), room["id"]),
            )
            updated_room = conn.execute(
                "SELECT * FROM practice_rooms WHERE id = ?", (room["id"],)
            ).fetchone()
            if updated_room is None:
                raise RuntimeError("Room disappeared while starting the session.")
            room = updated_room
        return _build_room_detail(conn, room, user.id)


def spin_shared_wheel(public_id: str, user: UserOut, categories: list[str] | None) -> SpinResultOut:
    now = _now()
    with immediate_transaction() as conn:
        room, member = _require_room_member(conn, public_id, user.id)
        _check_room_alive(room, now)
        if room["status"] != "active":
            raise HTTPException(
                status_code=409,
                detail="Start the practice session before spinning the shared topic wheel.",
            )
        if member["status"] != "in_meeting":
            raise HTTPException(
                status_code=403,
                detail="Join the meeting before spinning the topic wheel.",
            )

        spinning_until = room["wheel_spinning_until"]
        if spinning_until:
            until_dt = datetime.fromisoformat(spinning_until)
            if until_dt > now:
                raise HTTPException(
                    status_code=409,
                    detail="A wheel spin is already in progress. Wait for it to finish.",
                )

        wheel_items = get_wheel_topics(categories, limit=8)
        chosen = select_random_topic(
            categories,
            exclude_id=room["selected_topic_id"],
            pool_limit=8,
        )
        next_until = (now + timedelta(milliseconds=WHEEL_SPIN_DURATION_MS)).isoformat()

        conn.execute(
            "UPDATE practice_rooms"
            " SET selected_topic_id = ?, selected_topic_label = ?,"
            " selected_topic_category = ?, selected_topic_prompt = ?,"
            " wheel_spinning_until = ?"
            " WHERE id = ?",
            (
                chosen["id"],
                chosen["label"],
                chosen["category"],
                chosen["prompt"],
                next_until,
                room["id"],
            ),
        )

        return SpinResultOut(
            wheel_topics=[RoomTopicOut(**item) for item in wheel_items],
            selected_topic=RoomTopicOut(**chosen),
            spin_duration_ms=WHEEL_SPIN_DURATION_MS,
            initiated_by_id=user.id,
            initiated_by_name=user.full_name,
        )


def leave_room(public_id: str, user: UserOut) -> None:
    now = _now()
    with immediate_transaction() as conn:
        room = conn.execute(
            "SELECT * FROM practice_rooms WHERE public_id = ?", (public_id,)
        ).fetchone()
        if room is None:
            raise HTTPException(status_code=404, detail="Practice room not found.")
        conn.execute(
            "UPDATE room_participants SET status = 'left', left_at = ?"
            " WHERE room_id = ? AND user_id = ? AND status IN ('lobby', 'in_meeting')",
            (now.isoformat(), room["id"], user.id),
        )


def end_room(public_id: str, user: UserOut) -> RoomDetailOut:
    now = _now()
    with immediate_transaction() as conn:
        room = conn.execute(
            "SELECT * FROM practice_rooms WHERE public_id = ?", (public_id,)
        ).fetchone()
        if room is None:
            raise HTTPException(status_code=404, detail="Practice room not found.")
        if room["creator_id"] != user.id:
            raise HTTPException(
                status_code=403,
                detail="Only the room creator can end the meeting for everyone.",
            )

        if room["status"] != "ended":
            conn.execute(
                "UPDATE practice_rooms SET status = 'ended', ended_at = ? WHERE id = ?",
                (now.isoformat(), room["id"]),
            )
            if room["started_at"]:
                elapsed = max(
                    int((now - datetime.fromisoformat(room["started_at"])).total_seconds()),
                    60,
                )
                participants = conn.execute(
                    "SELECT rp.user_id, u.full_name"
                    " FROM room_participants rp"
                    " JOIN users u ON u.id = rp.user_id"
                    " WHERE rp.room_id = ?",
                    (room["id"],),
                ).fetchall()
                topic_label = room["selected_topic_label"] or room["name"]
                topic_category = room["selected_topic_category"] or "Group Practice"
                for p in participants:
                    others = [o["full_name"] for o in participants if o["user_id"] != p["user_id"]]
                    partner_summary = ", ".join(others) if others else "Practice room (solo)"
                    conn.execute(
                        "INSERT INTO speaking_sessions"
                        " (user_id, session_type, reference_id, topic_label, topic_category,"
                        "  partner_summary, duration_seconds, created_at)"
                        " VALUES (?, 'room', ?, ?, ?, ?, ?, ?)",
                        (
                            p["user_id"],
                            room["public_id"],
                            topic_label,
                            topic_category,
                            partner_summary,
                            elapsed,
                            now.isoformat(),
                        ),
                    )
            room = conn.execute(
                "SELECT * FROM practice_rooms WHERE id = ?", (room["id"],)
            ).fetchone()
            assert room is not None

        return _build_room_detail(conn, room, user.id)
