"""Unit tests for the SQLAlchemy-backed compatibility layer."""

import unittest
from typing import Any
from unittest.mock import Mock

from app.db import DatabaseSession


class FakeResult:
    rowcount = 1

    def __init__(self, inserted_id: int | None = None):
        self.inserted_id = inserted_id

    def scalar_one_or_none(self) -> int | None:
        return self.inserted_id

    def fetchone(self) -> None:
        return None

    def fetchall(self) -> list[Any]:
        return []


class DatabaseAdapterTests(unittest.TestCase):
    def test_positional_placeholders_become_sqlalchemy_binds(self) -> None:
        execute = Mock(return_value=FakeResult())
        database = DatabaseSession(Mock(execute=execute))

        database.execute("UPDATE users SET full_name = ? WHERE id = ?", ("Learner", 3))

        statement, values = execute.call_args.args
        self.assertEqual(str(statement), "UPDATE users SET full_name = :p0 WHERE id = :p1")
        self.assertEqual(values, {"p0": "Learner", "p1": 3})

    def test_ignore_insert_uses_postgres_conflict_and_returns_id(self) -> None:
        execute = Mock(return_value=FakeResult(inserted_id=9))
        database = DatabaseSession(Mock(execute=execute))

        result = database.execute(
            "INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)",
            (2, 3),
        )

        statement, values = execute.call_args.args
        self.assertIn("ON CONFLICT DO NOTHING RETURNING id", str(statement))
        self.assertEqual(values, {"p0": 2, "p1": 3})
        self.assertEqual(result.lastrowid, 9)

    def test_executemany_empty_batch_does_not_execute_insert(self) -> None:
        execute = Mock(return_value=FakeResult())
        database = DatabaseSession(Mock(execute=execute))

        database.executemany("INSERT INTO user_goals (user_id, goal) VALUES (?, ?)", [])

        (statement,) = execute.call_args.args
        self.assertEqual(str(statement), "SELECT 1 WHERE false")


if __name__ == "__main__":
    unittest.main()
