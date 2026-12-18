"""Shared SQLAlchemy 2.x engine and session infrastructure for PostgreSQL."""

import os
import re
from collections.abc import Iterator
from functools import lru_cache
from urllib.parse import parse_qs, urlsplit

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """Base for SQLAlchemy models when PostgreSQL-backed features are introduced."""


def database_url(*, for_migrations: bool = False) -> str:
    """Return a psycopg-compatible URL without logging its credentials.

    Prisma recommends a direct connection string for migration tooling and a
    pooled connection string for application traffic.
    """
    candidates = (
        ("LETSPEAK_DIRECT_DATABASE_URL", "DIRECT_URL")
        if for_migrations
        else ("LETSPEAK_DATABASE_URL", "DATABASE_URL")
    )
    raw_url = next(
        (os.environ[name].strip() for name in candidates if os.environ.get(name, "").strip()),
        "",
    )
    if not raw_url:
        if for_migrations:
            raise RuntimeError(
                "A direct PostgreSQL URL is required for Alembic. Set "
                "LETSPEAK_DIRECT_DATABASE_URL or DIRECT_URL."
            )
        raise RuntimeError("PostgreSQL is required. Set LETSPEAK_DATABASE_URL or DATABASE_URL.")

    if raw_url.startswith("postgresql+psycopg://"):
        normalized = raw_url
    elif raw_url.startswith("postgres://"):
        normalized = "postgresql+psycopg://" + raw_url.removeprefix("postgres://")
    elif raw_url.startswith("postgresql://"):
        normalized = "postgresql+psycopg://" + raw_url.removeprefix("postgresql://")
    else:
        raise RuntimeError(
            "PostgreSQL URL must use postgres://, postgresql://, or postgresql+psycopg://."
        )

    parsed = urlsplit(normalized)
    query = parse_qs(parsed.query)
    expected_host = "db.prisma.io" if for_migrations else "pooled.db.prisma.io"
    if parsed.hostname != expected_host:
        usage = "migrations and admin tools" if for_migrations else "application runtime"
        raise RuntimeError(f"Use the Prisma Postgres {expected_host} URL for {usage}.")
    if query.get("sslmode") != ["require"]:
        raise RuntimeError("Prisma Postgres URLs must require SSL with sslmode=require.")
    return normalized


def _validated_test_schema() -> str:
    schema = os.environ.get("LETSPEAK_DB_SCHEMA", "").strip()
    if not schema:
        return ""
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", schema):
        raise RuntimeError("LETSPEAK_DB_SCHEMA must be a simple lowercase PostgreSQL identifier.")
    return schema


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    """Create one synchronous engine; hide SQL parameters and check pool health."""
    schema = _validated_test_schema()
    engine = create_engine(
        database_url(),
        pool_pre_ping=True,
        hide_parameters=True,
    )
    if schema:
        # Prisma's PgBouncer pooler rejects startup `options`, so apply search_path via session SQL.
        def _apply_search_path(dbapi_conn: object, *_args: object) -> None:
            cursor = dbapi_conn.cursor()  # type: ignore[attr-defined]
            try:
                cursor.execute(f'SET search_path TO "{schema}"')
            finally:
                cursor.close()

        event.listen(engine, "connect", _apply_search_path)
        event.listen(engine, "checkout", _apply_search_path)
    return engine


def database_connect_args() -> dict[str, str]:
    """Add a validated search path for isolated same-database test schemas (direct URLs)."""
    schema = _validated_test_schema()
    if not schema:
        return {}
    return {"options": f"-csearch_path={schema}"}


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    """Yield a request-scoped session and always close it."""
    with get_session_factory()() as session:
        yield session


def verify_database() -> None:
    """Fail startup when PostgreSQL or the migrated application schema is unavailable."""
    with get_engine().connect() as connection:
        connection.execute(text("SELECT 1"))
        has_users = connection.execute(text("SELECT to_regclass('users') IS NOT NULL")).scalar_one()
        if not has_users:
            raise RuntimeError(
                "The PostgreSQL application schema is missing. Run the Alembic migrations."
            )


def close_database_connections() -> None:
    """Dispose any initialized pool during application shutdown."""
    get_session_factory.cache_clear()
    if get_engine.cache_info().currsize:
        get_engine().dispose()
    get_engine.cache_clear()
