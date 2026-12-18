"""Persistence and business rules for account-owned learner preferences."""

from datetime import UTC, datetime

from fastapi import HTTPException

from app.core.security import UserOut
from app.db import DatabaseSession, connect, immediate_transaction
from app.modules.users.schemas import (
    UserProfileOut,
    UserProfilePatch,
)

DEFAULT_INTERESTS = ("Technology", "Travel", "Lifestyle")
DEFAULT_GOALS = ("Build speaking confidence",)


def _ensure_profile(conn: DatabaseSession, user_id: int, now: str) -> None:
    cursor = conn.execute(
        "INSERT OR IGNORE INTO user_profiles (user_id, updated_at) VALUES (?, ?)",
        (user_id, now),
    )
    if cursor.rowcount == 1:
        conn.executemany(
            "INSERT INTO user_interests (user_id, category, position) VALUES (?, ?, ?)",
            ((user_id, category, position) for position, category in enumerate(DEFAULT_INTERESTS)),
        )
        conn.executemany(
            "INSERT INTO user_goals (user_id, goal, position) VALUES (?, ?, ?)",
            ((user_id, goal, position) for position, goal in enumerate(DEFAULT_GOALS)),
        )


def _load_profile(conn: DatabaseSession, user_id: int) -> UserProfileOut | None:
    row = conn.execute(
        "SELECT u.full_name, u.email, u.onboarding_completed, p.bio, p.proficiency,"
        " p.preferred_duration_minutes, p.notify_session_reminders,"
        " p.notify_partner_messages, p.notify_weekly_summary, p.show_online,"
        " p.share_proficiency"
        " FROM users u JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        return None
    interests = conn.execute(
        "SELECT category FROM user_interests WHERE user_id = ? ORDER BY position",
        (user_id,),
    ).fetchall()
    goals = conn.execute(
        "SELECT goal FROM user_goals WHERE user_id = ? ORDER BY position", (user_id,)
    ).fetchall()
    return UserProfileOut(
        full_name=row["full_name"],
        email=row["email"],
        bio=row["bio"],
        proficiency=row["proficiency"],
        speaking_goals=[item["goal"] for item in goals],
        interests=[item["category"] for item in interests],
        preferred_duration=row["preferred_duration_minutes"],
        notify_session_reminders=bool(row["notify_session_reminders"]),
        notify_partner_messages=bool(row["notify_partner_messages"]),
        notify_weekly_summary=bool(row["notify_weekly_summary"]),
        privacy_show_online_status=bool(row["show_online"]),
        privacy_share_proficiency=bool(row["share_proficiency"]),
        onboarding_completed=bool(row["onboarding_completed"]),
    )


def get_profile(user: UserOut) -> UserProfileOut:
    conn = connect()
    try:
        existing = _load_profile(conn, user.id)
        if existing is not None:
            return existing
    finally:
        conn.close()

    now = datetime.now(UTC).isoformat()
    with immediate_transaction() as tx_conn:
        _ensure_profile(tx_conn, user.id, now)
        loaded = _load_profile(tx_conn, user.id)
        if loaded is None:
            raise HTTPException(status_code=404, detail="User account not found.")
        return loaded


def update_profile(user: UserOut, patch: UserProfilePatch) -> UserProfileOut:
    updates = patch.model_dump(exclude_unset=True)
    now = datetime.now(UTC).isoformat()
    column_names = {
        "proficiency": "proficiency",
        "preferred_duration": "preferred_duration_minutes",
        "notify_session_reminders": "notify_session_reminders",
        "notify_partner_messages": "notify_partner_messages",
        "notify_weekly_summary": "notify_weekly_summary",
        "privacy_show_online_status": "show_online",
        "privacy_share_proficiency": "share_proficiency",
    }

    with immediate_transaction() as conn:
        _ensure_profile(conn, user.id, now)
        if "full_name" in updates:
            conn.execute(
                "UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?",
                (updates["full_name"], now, user.id),
            )
        if updates.get("complete_onboarding") is True:
            conn.execute(
                "UPDATE users SET onboarding_completed = TRUE, updated_at = ? WHERE id = ?",
                (now, user.id),
            )

        profile_updates = {
            column_names[field]: value for field, value in updates.items() if field in column_names
        }
        if profile_updates:
            assignments = ", ".join(f"{column} = ?" for column in profile_updates)
            conn.execute(
                f"UPDATE user_profiles SET {assignments} WHERE user_id = ?",
                (*profile_updates.values(), user.id),
            )

        if "bio" in updates:
            conn.execute(
                "UPDATE user_profiles SET bio = ? WHERE user_id = ?",
                (updates["bio"], user.id),
            )
        if "interests" in updates:
            conn.execute("DELETE FROM user_interests WHERE user_id = ?", (user.id,))
            conn.executemany(
                "INSERT INTO user_interests (user_id, category, position) VALUES (?, ?, ?)",
                (
                    (user.id, category, position)
                    for position, category in enumerate(updates["interests"])
                ),
            )
        if "speaking_goals" in updates:
            conn.execute("DELETE FROM user_goals WHERE user_id = ?", (user.id,))
            conn.executemany(
                "INSERT INTO user_goals (user_id, goal, position) VALUES (?, ?, ?)",
                (
                    (user.id, goal, position)
                    for position, goal in enumerate(updates["speaking_goals"])
                ),
            )
        if updates:
            conn.execute(
                "UPDATE user_profiles SET updated_at = ? WHERE user_id = ?",
                (now, user.id),
            )
        loaded = _load_profile(conn, user.id)
        if loaded is None:
            raise HTTPException(status_code=404, detail="User account not found.")
        return loaded
