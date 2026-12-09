"""Shared SQLite persistence layer for letspeak.

Uses Python's stdlib sqlite3 with WAL mode, foreign keys enabled, and explicit
transaction helpers for atomic operations such as room capacity enforcement
and partner matching.
"""

import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


def db_path() -> Path:
    override = os.environ.get("LETSPEAK_DB_PATH")
    if override:
        return Path(override)
    return Path(__file__).resolve().parent.parent / "data" / "letspeak.db"


def connect(*, autocommit: bool = False) -> sqlite3.Connection:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(
        path,
        timeout=15.0,
        isolation_level=None if autocommit else "DEFERRED",
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def immediate_transaction() -> Iterator[sqlite3.Connection]:
    """Acquire an immediate write lock for atomic capacity/matching checks."""
    conn = connect(autocommit=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.execute("COMMIT")
    except BaseException:
        try:
            conn.execute("ROLLBACK")
        except sqlite3.Error:
            pass
        raise
    finally:
        conn.close()


def init_db() -> None:
    conn = connect()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS user_profiles (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                bio TEXT NOT NULL DEFAULT '' CHECK(length(bio) <= 280),
                proficiency TEXT NOT NULL DEFAULT 'Intermediate (B1–B2)',
                preferred_duration_minutes INTEGER NOT NULL DEFAULT 15
                    CHECK(preferred_duration_minutes IN (10, 15, 20, 30)),
                show_online INTEGER NOT NULL DEFAULT 1 CHECK(show_online IN (0, 1)),
                share_proficiency INTEGER NOT NULL DEFAULT 1
                    CHECK(share_proficiency IN (0, 1)),
                notify_session_reminders INTEGER NOT NULL DEFAULT 1
                    CHECK(notify_session_reminders IN (0, 1)),
                notify_partner_messages INTEGER NOT NULL DEFAULT 1
                    CHECK(notify_partner_messages IN (0, 1)),
                notify_weekly_summary INTEGER NOT NULL DEFAULT 0
                    CHECK(notify_weekly_summary IN (0, 1)),
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS user_interests (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                category TEXT NOT NULL,
                PRIMARY KEY (user_id, category)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS user_goals (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                goal TEXT NOT NULL,
                PRIMARY KEY (user_id, goal)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS user_blocks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                UNIQUE(blocker_id, blocked_id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS practice_rooms (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                public_id TEXT NOT NULL UNIQUE,
                invite_token TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                max_participants INTEGER NOT NULL DEFAULT 4 CHECK(max_participants = 4),
                status TEXT NOT NULL CHECK(status IN ('lobby', 'active', 'ended')),
                selected_topic_id TEXT,
                selected_topic_label TEXT,
                selected_topic_category TEXT,
                selected_topic_prompt TEXT,
                wheel_spinning_until TEXT,
                created_at TEXT NOT NULL,
                started_at TEXT,
                ended_at TEXT,
                expires_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS room_participants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                room_id INTEGER NOT NULL REFERENCES practice_rooms(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK(role IN ('creator', 'member')),
                status TEXT NOT NULL CHECK(status IN ('lobby', 'in_meeting', 'left')),
                joined_at TEXT NOT NULL,
                left_at TEXT,
                UNIQUE(room_id, user_id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS matching_queue (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ticket_id TEXT NOT NULL UNIQUE,
                user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                interests_json TEXT NOT NULL,
                proficiency TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                selected_topic_id TEXT NOT NULL,
                selected_topic_label TEXT NOT NULL,
                selected_topic_category TEXT NOT NULL,
                selected_topic_prompt TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('searching', 'matched', 'cancelled', 'expired')),
                match_id TEXT,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS speaking_matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id TEXT NOT NULL UNIQUE,
                user_a_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                user_b_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                topic_id TEXT NOT NULL,
                topic_label TEXT NOT NULL,
                topic_category TEXT NOT NULL,
                topic_prompt TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('active', 'ended')),
                created_at TEXT NOT NULL,
                ended_at TEXT
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS solo_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                topic_id TEXT NOT NULL,
                topic_label TEXT NOT NULL,
                topic_category TEXT NOT NULL,
                topic_prompt TEXT NOT NULL,
                duration_seconds INTEGER NOT NULL,
                used_camera INTEGER NOT NULL DEFAULT 0,
                used_mic INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS speaking_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                session_type TEXT NOT NULL CHECK(session_type IN ('solo', 'match', 'room')),
                reference_id TEXT,
                topic_label TEXT NOT NULL,
                topic_category TEXT NOT NULL,
                partner_summary TEXT NOT NULL,
                duration_seconds INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_room_participants_room ON room_participants(room_id, status)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_matching_queue_status ON matching_queue(status, expires_at)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_speaking_sessions_user ON speaking_sessions(user_id, created_at)"
        )
    finally:
        conn.close()
