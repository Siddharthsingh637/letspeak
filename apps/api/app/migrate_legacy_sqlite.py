"""One-time, lossless import of the former SQLite store into PostgreSQL.

This module is a migration utility only. The FastAPI application never reads
SQLite and has no SQLite fallback.
"""

from __future__ import annotations

import argparse
import os
import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, inspect, text

from app import models
from app.postgres import database_connect_args, database_url


def _snapshot(source: Path) -> Path:
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    backup = source.with_name(f"{source.name}.pre-postgres-{stamp}.bak")
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
    fd = os.open(backup, flags, 0o600)
    os.close(fd)
    try:
        with (
            sqlite3.connect(f"file:{source}?mode=ro", uri=True) as src,
            sqlite3.connect(backup) as dest,
        ):
            src.backup(dest)
    except BaseException:
        backup.unlink(missing_ok=True)
        raise
    return backup


def _read_source(source: Path) -> tuple[dict[str, list[dict[str, Any]]], dict[str, int]]:
    if not source.is_file():
        raise RuntimeError(f"Legacy SQLite source does not exist: {source}")

    expected = [table.name for table in models.Base.metadata.sorted_tables]
    with sqlite3.connect(f"file:{source}?mode=ro", uri=True) as connection:
        connection.row_factory = sqlite3.Row
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
            )
        }
        if tables != set(expected):
            missing = sorted(set(expected) - tables)
            extra = sorted(tables - set(expected))
            raise RuntimeError(
                f"Legacy SQLite schema does not match the migration source (missing={missing}, extra={extra})."
            )
        violations = connection.execute("PRAGMA foreign_key_check").fetchall()
        if violations:
            raise RuntimeError("Legacy SQLite source has foreign-key violations; import stopped.")

        rows_by_table: dict[str, list[dict[str, Any]]] = {}
        counts: dict[str, int] = {}
        for table in models.Base.metadata.sorted_tables:
            if table.name == "user_interests":
                source_rows = connection.execute(
                    "SELECT user_id, category, rowid AS position "
                    "FROM user_interests ORDER BY user_id, rowid"
                )
            elif table.name == "user_goals":
                source_rows = connection.execute(
                    "SELECT user_id, goal, rowid AS position "
                    "FROM user_goals ORDER BY user_id, rowid"
                )
            else:
                source_rows = connection.execute(f'SELECT * FROM "{table.name}"')
            rows = [dict(row) for row in source_rows]
            if table.name in {"user_profiles", "solo_sessions"}:
                boolean_columns = {
                    "user_profiles": (
                        "show_online",
                        "share_proficiency",
                        "notify_session_reminders",
                        "notify_partner_messages",
                        "notify_weekly_summary",
                    ),
                    "solo_sessions": ("used_camera", "used_mic"),
                }[table.name]
                for row in rows:
                    for column in boolean_columns:
                        row[column] = bool(row[column])
            rows_by_table[table.name] = rows
            counts[table.name] = len(rows)
    return rows_by_table, counts


def migrate(source: Path) -> Path:
    if not source.is_file():
        raise RuntimeError(f"Legacy SQLite source does not exist: {source}")
    backup = _snapshot(source)
    # Import from the immutable snapshot so row validation and the transfer use
    # the same SQLite state even if an old process still has the source open.
    rows_by_table, source_counts = _read_source(backup)
    # This is a one-time data migration/admin operation, so use Prisma's direct
    # URL just like Alembic rather than the pooled application runtime URL.
    engine = create_engine(
        database_url(for_migrations=True),
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args=database_connect_args(),
    )
    try:
        database_tables = set(inspect(engine).get_table_names())
        expected_tables = set(source_counts)
        missing = expected_tables - database_tables
        if missing:
            raise RuntimeError(
                "PostgreSQL schema is incomplete. Apply the Alembic revision before importing."
            )

        with engine.begin() as connection:
            occupied = [
                table
                for table in source_counts
                if connection.execute(
                    text(f'SELECT 1 FROM "{table}" LIMIT 1')
                ).first()
                is not None
            ]
            if occupied:
                raise RuntimeError(
                    "PostgreSQL application tables already contain data; refusing to merge "
                    "or overwrite rows. Reconcile the source and destination before retrying."
                )

            for table in models.Base.metadata.sorted_tables:
                rows = rows_by_table[table.name]
                if rows:
                    connection.execute(table.insert(), rows)

            for table in models.Base.metadata.sorted_tables:
                expected_count = source_counts[table.name]
                actual_count = connection.execute(
                    text(f'SELECT count(*) FROM "{table.name}"')
                ).scalar_one()
                if actual_count != expected_count:
                    raise RuntimeError(
                        f"Row-count verification failed for {table.name}; transaction rolled back."
                    )

            for table in models.Base.metadata.sorted_tables:
                primary_key = list(table.primary_key.columns)
                if len(primary_key) == 1 and primary_key[0].name == "id":
                    connection.execute(
                        text(
                            "SELECT setval(pg_get_serial_sequence(:table_name, 'id'), "
                            f'COALESCE((SELECT max(id) FROM "{table.name}"), 1), '
                            f'(SELECT max(id) IS NOT NULL FROM "{table.name}"))'
                        ),
                        {"table_name": table.name},
                    )
        # Keep the original source alongside the private snapshot. The
        # application no longer reads SQLite, but both files preserve rollback.
        return backup
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        type=Path,
        required=True,
        help="Path to the read-only legacy SQLite data file to import.",
    )
    args = parser.parse_args()
    backup = migrate(args.source.resolve())
    print("SQLite row counts were imported and verified in PostgreSQL.")
    for table, count in _read_source(backup)[1].items():
        print(f"{table}: {count}")
    print(f"Read-only source snapshot: {backup}")


if __name__ == "__main__":
    main()
