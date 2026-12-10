"""PostgreSQL URL policy checks that do not open a network connection."""

import os
import unittest
from unittest.mock import patch

from app.postgres import database_connect_args, database_url


class PostgresConfigTests(unittest.TestCase):
    def test_runtime_normalizes_and_requires_pooled_prisma_url(self) -> None:
        with patch.dict(
            os.environ,
            {
                "LETSPEAK_DATABASE_URL": (
                    "postgres://user:secret@pooled.db.prisma.io:5432/postgres?sslmode=require"
                )
            },
            clear=True,
        ):
            self.assertEqual(
                database_url(),
                "postgresql+psycopg://user:secret@pooled.db.prisma.io:5432/postgres?sslmode=require",
            )

    def test_runtime_rejects_direct_host(self) -> None:
        with (
            patch.dict(
                os.environ,
                {
                    "LETSPEAK_DATABASE_URL": (
                        "postgres://user:secret@db.prisma.io:5432/postgres?sslmode=require"
                    )
                },
                clear=True,
            ),
            self.assertRaisesRegex(RuntimeError, "pooled.db.prisma.io"),
        ):
            database_url()

    def test_migrations_require_direct_prisma_url(self) -> None:
        with patch.dict(
            os.environ,
            {
                "LETSPEAK_DATABASE_URL": (
                    "postgres://user:secret@pooled.db.prisma.io:5432/postgres?sslmode=require"
                ),
                "LETSPEAK_DIRECT_DATABASE_URL": (
                    "postgres://user:secret@db.prisma.io:5432/postgres?sslmode=require"
                ),
            },
            clear=True,
        ):
            self.assertEqual(
                database_url(for_migrations=True),
                "postgresql+psycopg://user:secret@db.prisma.io:5432/postgres?sslmode=require",
            )

    def test_urls_require_ssl(self) -> None:
        with (
            patch.dict(
                os.environ,
                {"LETSPEAK_DATABASE_URL": "postgres://user:secret@pooled.db.prisma.io/postgres"},
                clear=True,
            ),
            self.assertRaisesRegex(RuntimeError, "sslmode=require"),
        ):
            database_url()

    def test_runtime_does_not_fall_back_to_direct_migration_url(self) -> None:
        with (
            patch.dict(
                os.environ,
                {
                    "LETSPEAK_DIRECT_DATABASE_URL": (
                        "postgres://user:secret@db.prisma.io:5432/postgres?sslmode=require"
                    )
                },
                clear=True,
            ),
            self.assertRaisesRegex(RuntimeError, "LETSPEAK_DATABASE_URL"),
        ):
            database_url()

    def test_test_schema_uses_validated_postgres_search_path(self) -> None:
        with patch.dict(os.environ, {"LETSPEAK_DB_SCHEMA": "letspeak_test_abc123"}, clear=True):
            self.assertEqual(
                database_connect_args(), {"options": "-csearch_path=letspeak_test_abc123"}
            )

    def test_test_schema_rejects_unsafe_identifiers(self) -> None:
        with (
            patch.dict(
                os.environ,
                {"LETSPEAK_DB_SCHEMA": "letspeak; DROP SCHEMA public"},
                clear=True,
            ),
            self.assertRaisesRegex(RuntimeError, "simple lowercase PostgreSQL identifier"),
        ):
            database_connect_args()


if __name__ == "__main__":
    unittest.main()
