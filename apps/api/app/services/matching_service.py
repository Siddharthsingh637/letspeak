"""Backend matching queue, compatibility logic, and active match lifecycle."""

import json
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException

from app.core.security import UserOut
from app.db import DatabaseRow, DatabaseSession, connect, immediate_transaction
from app.schemas.matching import ActiveMatchOut, MatchingStateOut, MatchPartnerOut
from app.schemas.room import RoomTopicOut
from app.services.topic_service import (
    TopicItem,
    get_wheel_topics,
    normalize_categories,
    select_random_topic,
)

MATCH_QUEUE_TIMEOUT = timedelta(seconds=90)


def _now() -> datetime:
    return datetime.now(UTC)


def _expire_stale_tickets(conn: DatabaseSession, now: datetime) -> None:
    now_iso = now.isoformat()
    conn.execute(
        "UPDATE matching_queue SET status = 'expired', updated_at = ?"
        " WHERE status = 'searching' AND expires_at <= ?",
        (now_iso, now_iso),
    )


def _is_blocked(conn: DatabaseSession, user_a: int, user_b: int) -> bool:
    row = conn.execute(
        "SELECT 1 FROM user_blocks"
        " WHERE (blocker_id = ? AND blocked_id = ?)"
        "    OR (blocker_id = ? AND blocked_id = ?)",
        (user_a, user_b, user_b, user_a),
    ).fetchone()
    return row is not None


def build_active_match(
    conn: DatabaseSession, match_row: DatabaseRow, viewer_id: int
) -> ActiveMatchOut:
    partner_id = (
        match_row["user_b_id"] if match_row["user_a_id"] == viewer_id else match_row["user_a_id"]
    )
    partner_row = conn.execute(
        "SELECT id, full_name FROM users WHERE id = ?", (partner_id,)
    ).fetchone()
    partner_queue = conn.execute(
        "SELECT q.proficiency, p.share_proficiency"
        " FROM matching_queue q LEFT JOIN user_profiles p ON p.user_id = q.user_id"
        " WHERE q.user_id = ?",
        (partner_id,),
    ).fetchone()

    partner_name = partner_row["full_name"] if partner_row else "Speaking partner"
    share_proficiency = (
        partner_queue is None
        or partner_queue["share_proficiency"] is None
        or bool(partner_queue["share_proficiency"])
    )
    partner_level = "Prefer not to say"
    if share_proficiency:
        partner_level = (
            partner_queue["proficiency"]
            if partner_queue and partner_queue["proficiency"]
            else "Any level"
        )

    return ActiveMatchOut(
        match_id=match_row["match_id"],
        partner=MatchPartnerOut(
            user_id=partner_id,
            full_name=partner_name,
            proficiency=partner_level,
        ),
        topic=RoomTopicOut(
            id=match_row["topic_id"],
            label=match_row["topic_label"],
            category=match_row["topic_category"],
            prompt=match_row["topic_prompt"],
            starter_tip="",
        ),
        duration_minutes=match_row["duration_minutes"],
        status=match_row["status"],
        created_at=match_row["created_at"],
    )


def _pick_compatible_candidate(
    conn: DatabaseSession,
    user_id: int,
    my_interests: list[str],
    my_topic: TopicItem,
    my_proficiency: str,
    my_duration: int,
) -> tuple[DatabaseRow, TopicItem] | None:
    rows = conn.execute(
        "SELECT * FROM matching_queue"
        " WHERE status = 'searching' AND user_id != ?"
        " ORDER BY created_at ASC",
        (user_id,),
    ).fetchall()

    best_score = -1
    best_row: DatabaseRow | None = None
    best_topic: TopicItem | None = None
    my_set = set(my_interests)

    for row in rows:
        if _is_blocked(conn, user_id, row["user_id"]):
            continue
        try:
            their_interests = json.loads(row["interests_json"])
            if not isinstance(their_interests, list):
                their_interests = []
        except json.JSONDecodeError:
            their_interests = []
        their_set = {str(x) for x in their_interests}
        overlap = [c for c in my_interests if c in their_set]
        if not overlap:
            continue

        score = len(overlap) * 10
        chosen_topic: TopicItem

        if row["selected_topic_id"] == my_topic["id"]:
            score += 50
            chosen_topic = {
                "id": row["selected_topic_id"],
                "label": row["selected_topic_label"],
                "category": row["selected_topic_category"],
                "prompt": row["selected_topic_prompt"],
                "starter_tip": "",
            }
        elif row["selected_topic_category"] in my_set:
            score += 30
            chosen_topic = {
                "id": row["selected_topic_id"],
                "label": row["selected_topic_label"],
                "category": row["selected_topic_category"],
                "prompt": row["selected_topic_prompt"],
                "starter_tip": "",
            }
        elif my_topic["category"] in their_set:
            score += 25
            chosen_topic = my_topic
        else:
            chosen_topic = select_random_topic(overlap)

        if row["proficiency"] == my_proficiency:
            score += 10
        if row["duration_minutes"] == my_duration:
            score += 5

        if score > best_score:
            best_score = score
            best_row = row
            best_topic = chosen_topic

    if best_row is None or best_topic is None:
        return None
    return best_row, best_topic


def start_matching(
    user: UserOut,
    interests: list[str],
    proficiency: str,
    duration_minutes: int,
) -> MatchingStateOut:
    now = _now()
    clean_interests = normalize_categories(interests)
    clean_level = proficiency.strip() or "Intermediate (B1–B2)"

    wheel_items = [RoomTopicOut(**item) for item in get_wheel_topics(clean_interests, limit=8)]
    spun_topic = select_random_topic(clean_interests, pool_limit=8)

    with immediate_transaction() as conn:
        _expire_stale_tickets(conn, now)

        active_match = conn.execute(
            "SELECT * FROM speaking_matches"
            " WHERE status = 'active' AND (user_a_id = ? OR user_b_id = ?)",
            (user.id, user.id),
        ).fetchone()
        if active_match is not None:
            match_out = build_active_match(conn, active_match, user.id)
            return MatchingStateOut(
                status="matched",
                wheel_topics=wheel_items,
                selected_topic=match_out.topic,
                match=match_out,
            )

        ticket_id = secrets.token_urlsafe(12)
        expires_at = (now + MATCH_QUEUE_TIMEOUT).isoformat()
        now_iso = now.isoformat()

        conn.execute(
            "INSERT INTO matching_queue"
            " (ticket_id, user_id, interests_json, proficiency, duration_minutes,"
            "  selected_topic_id, selected_topic_label, selected_topic_category,"
            "  selected_topic_prompt, status, match_id, created_at, expires_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'searching', NULL, ?, ?, ?)"
            " ON CONFLICT(user_id) DO UPDATE SET"
            "  ticket_id = excluded.ticket_id,"
            "  interests_json = excluded.interests_json,"
            "  proficiency = excluded.proficiency,"
            "  duration_minutes = excluded.duration_minutes,"
            "  selected_topic_id = excluded.selected_topic_id,"
            "  selected_topic_label = excluded.selected_topic_label,"
            "  selected_topic_category = excluded.selected_topic_category,"
            "  selected_topic_prompt = excluded.selected_topic_prompt,"
            "  status = 'searching',"
            "  match_id = NULL,"
            "  created_at = excluded.created_at,"
            "  expires_at = excluded.expires_at,"
            "  updated_at = excluded.updated_at",
            (
                ticket_id,
                user.id,
                json.dumps(clean_interests),
                clean_level,
                duration_minutes,
                spun_topic["id"],
                spun_topic["label"],
                spun_topic["category"],
                spun_topic["prompt"],
                now_iso,
                expires_at,
                now_iso,
            ),
        )

        candidate_pair = _pick_compatible_candidate(
            conn,
            user.id,
            clean_interests,
            spun_topic,
            clean_level,
            duration_minutes,
        )

        if candidate_pair is not None:
            candidate_row, shared_topic = candidate_pair
            match_id = secrets.token_urlsafe(12)
            shared_duration = min(duration_minutes, int(candidate_row["duration_minutes"]))
            conn.execute(
                "INSERT INTO speaking_matches"
                " (match_id, user_a_id, user_b_id, topic_id, topic_label, topic_category,"
                "  topic_prompt, duration_minutes, status, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)",
                (
                    match_id,
                    candidate_row["user_id"],
                    user.id,
                    shared_topic["id"],
                    shared_topic["label"],
                    shared_topic["category"],
                    shared_topic["prompt"],
                    shared_duration,
                    now_iso,
                ),
            )
            conn.execute(
                "UPDATE matching_queue SET status = 'matched', match_id = ?, updated_at = ?"
                " WHERE user_id IN (?, ?)",
                (match_id, now_iso, candidate_row["user_id"], user.id),
            )
            created_match = conn.execute(
                "SELECT * FROM speaking_matches WHERE match_id = ?", (match_id,)
            ).fetchone()
            if created_match is None:
                raise HTTPException(status_code=500, detail="Could not create match.")

            match_out = build_active_match(conn, created_match, user.id)
            return MatchingStateOut(
                status="matched",
                ticket_id=ticket_id,
                wheel_topics=wheel_items,
                selected_topic=match_out.topic,
                match=match_out,
                notified_partner_id=candidate_row["user_id"],
            )

        return MatchingStateOut(
            status="searching",
            ticket_id=ticket_id,
            wheel_topics=wheel_items,
            selected_topic=RoomTopicOut(**spun_topic),
            expires_at=expires_at,
            timeout_seconds=int(MATCH_QUEUE_TIMEOUT.total_seconds()),
        )


def get_matching_status(user: UserOut) -> MatchingStateOut:
    now = _now()
    conn = connect()
    try:
        active_match = conn.execute(
            "SELECT * FROM speaking_matches"
            " WHERE status = 'active' AND (user_a_id = ? OR user_b_id = ?)",
            (user.id, user.id),
        ).fetchone()
        if active_match is not None:
            match_out = build_active_match(conn, active_match, user.id)
            return MatchingStateOut(
                status="matched",
                selected_topic=match_out.topic,
                match=match_out,
            )

        queue_row = conn.execute(
            "SELECT * FROM matching_queue WHERE user_id = ?", (user.id,)
        ).fetchone()
        if queue_row is None:
            return MatchingStateOut(status="idle")

        needs_expiry = queue_row["status"] == "searching" and queue_row["expires_at"] <= now.isoformat()
    finally:
        conn.close()

    if needs_expiry:
        with immediate_transaction() as tx_conn:
            _expire_stale_tickets(tx_conn, now)
            queue_row = tx_conn.execute(
                "SELECT * FROM matching_queue WHERE user_id = ?", (user.id,)
            ).fetchone()
            if queue_row is None:
                return MatchingStateOut(status="idle")

    try:
        interests = json.loads(queue_row["interests_json"])
    except json.JSONDecodeError:
        interests = None
    wheel_items = [RoomTopicOut(**item) for item in get_wheel_topics(interests, limit=8)]
    topic_out = RoomTopicOut(
        id=queue_row["selected_topic_id"],
        label=queue_row["selected_topic_label"],
        category=queue_row["selected_topic_category"],
        prompt=queue_row["selected_topic_prompt"],
        starter_tip="",
    )
    return MatchingStateOut(
        status=queue_row["status"],
        ticket_id=queue_row["ticket_id"],
        wheel_topics=wheel_items,
        selected_topic=topic_out,
        expires_at=queue_row["expires_at"],
        timeout_seconds=int(MATCH_QUEUE_TIMEOUT.total_seconds()),
    )


def cancel_matching(user: UserOut) -> None:
    now = _now().isoformat()
    with immediate_transaction() as conn:
        conn.execute(
            "UPDATE matching_queue SET status = 'cancelled', updated_at = ?"
            " WHERE user_id = ? AND status = 'searching'",
            (now, user.id),
        )


def is_match_participant(match_id: str, user_id: int) -> bool:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id FROM speaking_matches"
            " WHERE match_id = ? AND status = 'active' AND (user_a_id = ? OR user_b_id = ?)",
            (match_id, user_id, user_id),
        ).fetchone()
        return row is not None
    finally:
        conn.close()


def get_match_detail(match_id: str, user: UserOut) -> ActiveMatchOut:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT * FROM speaking_matches"
            " WHERE match_id = ? AND (user_a_id = ? OR user_b_id = ?)",
            (match_id, user.id, user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Match not found.")
        return build_active_match(conn, row, user.id)
    finally:
        conn.close()


def end_match(match_id: str, user: UserOut) -> ActiveMatchOut:
    now = _now()
    with immediate_transaction() as conn:
        row = conn.execute(
            "SELECT * FROM speaking_matches"
            " WHERE match_id = ? AND (user_a_id = ? OR user_b_id = ?)",
            (match_id, user.id, user.id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Match not found.")

        if row["status"] == "active":
            conn.execute(
                "UPDATE speaking_matches SET status = 'ended', ended_at = ? WHERE id = ?",
                (now.isoformat(), row["id"]),
            )
            _record_match_history(conn, row, now)
            row = conn.execute(
                "SELECT * FROM speaking_matches WHERE id = ?", (row["id"],)
            ).fetchone()
            assert row is not None

        return build_active_match(conn, row, user.id)


def block_user(blocker: UserOut, blocked_user_id: int) -> list[str]:
    if blocker.id == blocked_user_id:
        raise HTTPException(status_code=400, detail="You cannot block yourself.")
    now = _now().isoformat()
    with immediate_transaction() as conn:
        target = conn.execute("SELECT id FROM users WHERE id = ?", (blocked_user_id,)).fetchone()
        if target is None:
            raise HTTPException(status_code=404, detail="User not found.")
        conn.execute(
            "INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at)"
            " VALUES (?, ?, ?)",
            (blocker.id, blocked_user_id, now),
        )
        matches = conn.execute(
            "SELECT * FROM speaking_matches WHERE status = 'active'"
            " AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))",
            (blocker.id, blocked_user_id, blocked_user_id, blocker.id),
        ).fetchall()
        ended_match_ids = [str(match["match_id"]) for match in matches]
        ended_at = datetime.fromisoformat(now)
        for match in matches:
            conn.execute(
                "UPDATE speaking_matches SET status = 'ended', ended_at = ? WHERE id = ?",
                (now, match["id"]),
            )
            _record_match_history(conn, match, ended_at)
    return ended_match_ids


def _record_match_history(conn: DatabaseSession, match: DatabaseRow, ended_at: datetime) -> None:
    elapsed = max(
        int((ended_at - datetime.fromisoformat(match["created_at"])).total_seconds()),
        60,
    )
    users = conn.execute(
        "SELECT id, full_name FROM users WHERE id IN (?, ?)",
        (match["user_a_id"], match["user_b_id"]),
    ).fetchall()
    names = {int(item["id"]): str(item["full_name"]) for item in users}
    name_a = names.get(match["user_a_id"], "Partner")
    name_b = names.get(match["user_b_id"], "Partner")
    ended_at_iso = ended_at.isoformat()

    for user_id, partner_name in (
        (match["user_a_id"], name_b),
        (match["user_b_id"], name_a),
    ):
        conn.execute(
            "INSERT INTO speaking_sessions"
            " (user_id, session_type, reference_id, topic_label, topic_category,"
            "  partner_summary, duration_seconds, created_at)"
            " VALUES (?, 'match', ?, ?, ?, ?, ?, ?)",
            (
                user_id,
                match["match_id"],
                match["topic_label"],
                match["topic_category"],
                partner_name,
                elapsed,
                ended_at_iso,
            ),
        )
