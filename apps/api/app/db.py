"""Shared PostgreSQL session facade used by all synchronous API services."""

from __future__ import annotations

import re
from collections.abc import Iterable, Iterator, Mapping, Sequence
from contextlib import contextmanager
from typing import Any, Self, cast

from sqlalchemy import text
from sqlalchemy.engine import CursorResult, Row
from sqlalchemy.orm import Session

from app.postgres import get_session_factory

_INSERT_ID_TABLES = frozenset(
    {
        "users",
        "oauth_accounts",
        "verification_tokens",
        "sessions",
        "user_blocks",
        "practice_rooms",
        "room_participants",
        "matching_queue",
        "speaking_matches",
        "solo_sessions",
        "speaking_sessions",
        "direct_messages",
    }
)
_INSERT_TABLE = re.compile(r"^\s*INSERT\s+INTO\s+([a-z_][a-z0-9_]*)", re.IGNORECASE)
_POSITIONAL_BIND = re.compile(r"\?")


class DatabaseRow:
    """Row access compatible with the string and integer indexing used by services."""

    def __init__(self, row: Row[Any]):
        self._row = row

    def __getitem__(self, key: str | int) -> Any:
        if isinstance(key, int):
            return self._row[key]
        return self._row._mapping[key]


class DatabaseResult:
    """Small result adapter while business queries move to SQLAlchemy sessions."""

    def __init__(self, result: CursorResult[Any], inserted_id: int | None = None):
        self._result = result
        self.lastrowid = inserted_id

    @property
    def rowcount(self) -> int:
        return self._result.rowcount

    def fetchone(self) -> DatabaseRow | None:
        row = self._result.fetchone()
        return DatabaseRow(row) if row is not None else None

    def fetchall(self) -> list[DatabaseRow]:
        return [DatabaseRow(row) for row in self._result.fetchall()]


class DatabaseSession:
    """SQLAlchemy session wrapper for the existing parameterized SQL services."""

    def __init__(self, session: Session):
        self._session = session

    def __enter__(self) -> Self:
        return self

    def __exit__(self, exc_type: object, _exc: object, _traceback: object) -> None:
        try:
            if exc_type is None:
                self.commit()
            else:
                self.rollback()
        finally:
            self.close()

    def execute(
        self, statement: str, parameters: Sequence[Any] | Mapping[str, Any] = ()
    ) -> DatabaseResult:
        sql = statement.strip().rstrip(";")
        params: dict[str, Any]
        if isinstance(parameters, Mapping):
            params = dict(parameters)
        else:
            values = tuple(parameters)
            names = [f"p{index}" for index in range(len(values))]
            sql = _POSITIONAL_BIND.sub(lambda _match: f":{names.pop(0)}", sql)
            params = {f"p{index}": value for index, value in enumerate(values)}

        ignored_insert = bool(re.match(r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\b", sql, re.IGNORECASE))
        if ignored_insert:
            sql = re.sub(
                r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\b",
                "INSERT INTO",
                sql,
                count=1,
                flags=re.IGNORECASE,
            )
            if not re.search(r"\bON\s+CONFLICT\b", sql, re.IGNORECASE):
                sql += " ON CONFLICT DO NOTHING"

        match = _INSERT_TABLE.match(sql)
        should_return_id = bool(
            match
            and match.group(1).lower() in _INSERT_ID_TABLES
            and not re.search(r"\bRETURNING\b", sql, re.IGNORECASE)
        )
        if should_return_id:
            sql += " RETURNING id"

        result = self._session.execute(text(sql), params)
        inserted_id = result.scalar_one_or_none() if should_return_id else None
        return DatabaseResult(cast(CursorResult[Any], result), inserted_id)

    def executemany(self, statement: str, parameters: Iterable[Sequence[Any]]) -> DatabaseResult:
        sql = statement.strip().rstrip(";")
        rows = [tuple(values) for values in parameters]
        if not rows:
            result = self._session.execute(text("SELECT 1 WHERE false"))
            return DatabaseResult(cast(CursorResult[Any], result))
        names = [f"p{index}" for index in range(len(rows[0]))] if rows else []
        sql = _POSITIONAL_BIND.sub(lambda _match: f":{names.pop(0)}", sql)
        bound_rows = [{f"p{index}": value for index, value in enumerate(values)} for values in rows]
        result = self._session.execute(text(sql), bound_rows)
        return DatabaseResult(cast(CursorResult[Any], result))

    def commit(self) -> None:
        self._session.commit()

    def rollback(self) -> None:
        self._session.rollback()

    def close(self) -> None:
        self._session.close()


def connect() -> DatabaseSession:
    """Return a session from the one PostgreSQL session factory."""
    return DatabaseSession(get_session_factory()())


@contextmanager
def immediate_transaction() -> Iterator[DatabaseSession]:
    """Serialize matching/room critical sections with a transaction advisory lock."""
    session = connect()
    try:
        session.execute(
            "SELECT pg_advisory_xact_lock(hashtext(?))", ("letspeak-write-transaction",)
        )
        yield session
        session.commit()
    except BaseException:
        session.rollback()
        raise
    finally:
        session.close()
