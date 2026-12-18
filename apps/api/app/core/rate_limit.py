"""Distributed PostgreSQL-backed rate limiting with local-dev memory fallback."""

from __future__ import annotations

import ipaddress
import os
import secrets
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request, Response

from app.core.config import (
    ai_ip_daily_request_limit,
    ai_ip_rate_limit_per_hour,
    ai_ip_rate_limit_per_minute,
    ai_rate_limit_per_hour,
    ai_rate_limit_per_minute,
    auth_login_email_limit,
    auth_login_ip_limit,
    auth_oauth_ip_limit,
    auth_password_user_limit,
    auth_signup_per_hour,
    rate_limit_backend,
    trusted_proxy_headers,
    trusted_proxy_networks,
)
from app.core.security import UserOut, get_optional_current_user
from app.db import DatabaseSession, connect


@dataclass(frozen=True)
class RateLimitPolicy:
    name: str
    limit: int
    window_seconds: int


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    limit: int
    remaining: int
    reset_at: int
    retry_after: int


class RateLimitExceededError(Exception):
    """Raised when a client exceeds a configured rate-limit policy."""

    def __init__(self, decision: RateLimitDecision, detail: str | None = None) -> None:
        self.decision = decision
        self.detail = detail or "Too many requests. Please wait before trying again."
        super().__init__(self.detail)


POLICY_GENERAL_READ = RateLimitPolicy("general_read", limit=120, window_seconds=60)
POLICY_GENERAL_WRITE = RateLimitPolicy("general_write", limit=30, window_seconds=60)
POLICY_ACCOUNT_CREATE_IP = RateLimitPolicy("account_create_ip", limit=5, window_seconds=3600)
POLICY_AI_MINUTE = RateLimitPolicy("ai_minute", limit=10, window_seconds=60)
POLICY_AI_HOUR = RateLimitPolicy("ai_hour", limit=60, window_seconds=3600)
POLICY_MATCHING_START = RateLimitPolicy("matching_start", limit=6, window_seconds=60)
POLICY_ROOM_CREATE_SHORT = RateLimitPolicy("room_create_short", limit=5, window_seconds=600)
POLICY_ROOM_CREATE_DAILY = RateLimitPolicy("room_create_daily", limit=20, window_seconds=86400)
POLICY_INVITE_VALIDATE = RateLimitPolicy("invite_validate", limit=20, window_seconds=300)


def policy_auth_signup_ip() -> RateLimitPolicy:
    return RateLimitPolicy("auth_signup_ip", limit=auth_signup_per_hour(), window_seconds=3600)


def policy_auth_login_ip() -> RateLimitPolicy:
    return RateLimitPolicy("auth_login_ip", limit=auth_login_ip_limit(), window_seconds=900)


def policy_auth_login_email() -> RateLimitPolicy:
    return RateLimitPolicy("auth_login_email", limit=auth_login_email_limit(), window_seconds=900)


def policy_auth_oauth_ip() -> RateLimitPolicy:
    return RateLimitPolicy("auth_oauth_ip", limit=auth_oauth_ip_limit(), window_seconds=900)


def policy_auth_password_user() -> RateLimitPolicy:
    return RateLimitPolicy(
        "auth_password_user", limit=auth_password_user_limit(), window_seconds=900
    )


def policy_auth_link_user() -> RateLimitPolicy:
    return RateLimitPolicy(
        "auth_link_user", limit=auth_password_user_limit(), window_seconds=900
    )


def policy_ai_minute() -> RateLimitPolicy:
    return RateLimitPolicy("ai_minute", limit=ai_rate_limit_per_minute(), window_seconds=60)


def policy_ai_hour() -> RateLimitPolicy:
    return RateLimitPolicy("ai_hour", limit=ai_rate_limit_per_hour(), window_seconds=3600)


def policy_ai_ip_minute() -> RateLimitPolicy:
    return RateLimitPolicy("ai_ip_minute", limit=ai_ip_rate_limit_per_minute(), window_seconds=60)


def policy_ai_ip_hour() -> RateLimitPolicy:
    return RateLimitPolicy("ai_ip_hour", limit=ai_ip_rate_limit_per_hour(), window_seconds=3600)


def policy_ai_ip_daily() -> RateLimitPolicy:
    return RateLimitPolicy("ai_ip_daily", limit=ai_ip_daily_request_limit(), window_seconds=86400)


class _MemoryStore:
    """Thread-safe in-memory rate-limit store for offline tests / local dev fallback only."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, tuple[int, int]] = {}

    def increment(self, key: str, window_seconds: int, now: int) -> tuple[int, int]:
        reset_at = ((now // window_seconds) + 1) * window_seconds
        with self._lock:
            existing = self._buckets.get(key)
            if existing is None or existing[1] <= now:
                count = 1
                self._buckets[key] = (count, reset_at)
            else:
                count = existing[0] + 1
                reset_at = existing[1]
                self._buckets[key] = (count, reset_at)
            if len(self._buckets) > 4096:
                expired = [k for k, (_, exp) in self._buckets.items() if exp <= now]
                for k in expired:
                    del self._buckets[k]
        return count, reset_at

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


_MEMORY_STORE = _MemoryStore()


def reset_memory_rate_limits() -> None:
    """Clear in-memory counters (used by unit tests)."""
    _MEMORY_STORE.reset()


def _is_vercel_runtime() -> bool:
    return os.environ.get("VERCEL", "").strip().lower() in {"1", "true"}


def _is_trusted_proxy_ip(peer_ip: str) -> bool:
    networks = trusted_proxy_networks()
    if not networks:
        # Fail closed outside Vercel unless explicit trusted proxy CIDRs are configured.
        return _is_vercel_runtime()
    try:
        addr = ipaddress.ip_address(peer_ip)
    except ValueError:
        return False
    return any(addr in net for net in networks)


def get_client_ip(request: Request) -> str:
    """Extract client IP safely without trusting arbitrary client-supplied headers."""
    peer_host = request.client.host if request.client else "unknown"
    if not trusted_proxy_headers():
        return peer_host
    if peer_host != "unknown" and not _is_trusted_proxy_ip(peer_host):
        return peer_host

    if _is_vercel_runtime():
        vercel_ip = request.headers.get("x-vercel-forwarded-for", "").strip()
        if vercel_ip:
            candidate = vercel_ip.split(",")[0].strip()
            try:
                return str(ipaddress.ip_address(candidate))
            except ValueError:
                pass

    xff = request.headers.get("x-forwarded-for", "").strip()
    if xff:
        # Walk from right to left and take the first IP that isn't a configured trusted proxy.
        hops = [part.strip() for part in xff.split(",") if part.strip()]
        for hop in reversed(hops):
            try:
                ipaddress.ip_address(hop)
            except ValueError:
                continue
            if not trusted_proxy_networks() or not _is_trusted_proxy_ip(hop):
                return hop

    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        try:
            return str(ipaddress.ip_address(real_ip))
        except ValueError:
            pass

    return peer_host


def _postgres_increment_many(
    items: list[tuple[str, int]],
    now: int,
    *,
    conn: DatabaseSession | None = None,
) -> dict[str, tuple[int, int]]:
    """Atomically increment multiple rate-limit buckets in one PostgreSQL round-trip."""
    if not items:
        return {}
    owns_conn = conn is None
    db_conn = connect() if conn is None else conn
    try:
        placeholders = ", ".join("(?, 1, ?)" for _ in items)
        params: list[object] = []
        expected_resets: dict[str, int] = {}
        for key, window_seconds in items:
            reset_at = ((now // window_seconds) + 1) * window_seconds
            expected_resets[key] = reset_at
            params.extend((key, reset_at))
        params.extend((now, now))
        rows = db_conn.execute(
            f"INSERT INTO rate_limit_buckets (bucket_key, count, expires_at)"
            f" VALUES {placeholders}"
            " ON CONFLICT (bucket_key) DO UPDATE SET"
            "  count = CASE WHEN rate_limit_buckets.expires_at <= ? THEN 1"
            "          ELSE rate_limit_buckets.count + 1 END,"
            "  expires_at = CASE WHEN rate_limit_buckets.expires_at <= ? THEN EXCLUDED.expires_at"
            "               ELSE rate_limit_buckets.expires_at END"
            " RETURNING bucket_key, count, expires_at",
            params,
        ).fetchall()
        if secrets.randbelow(50) == 0:
            db_conn.execute("DELETE FROM rate_limit_buckets WHERE expires_at <= ?", (now,))
        if owns_conn:
            db_conn.commit()
        results = {
            str(row["bucket_key"]): (int(row["count"]), int(row["expires_at"])) for row in rows
        }
        for key, reset_at in expected_resets.items():
            results.setdefault(key, (1, reset_at))
        return results
    finally:
        if owns_conn:
            db_conn.close()


def _postgres_increment(
    key: str,
    window_seconds: int,
    now: int,
    *,
    conn: DatabaseSession | None = None,
) -> tuple[int, int]:
    return _postgres_increment_many([(key, window_seconds)], now, conn=conn)[key]


def check_rate_limits_for_subjects(
    entries: list[tuple[RateLimitPolicy, str]],
    *,
    now: int | None = None,
    conn: DatabaseSession | None = None,
) -> list[RateLimitDecision]:
    """Increment and evaluate multiple (policy, subject_key) pairs in one DB round-trip."""
    current = now if now is not None else int(time.time())
    if not entries:
        return []
    bucket_items = [
        (f"rl:{policy.name}:{subject}:{current // policy.window_seconds}", policy)
        for policy, subject in entries
    ]
    if rate_limit_backend() == "memory":
        counts = {
            key: _MEMORY_STORE.increment(key, policy.window_seconds, current)
            for key, policy in bucket_items
        }
    else:
        counts = _postgres_increment_many(
            [(key, policy.window_seconds) for key, policy in bucket_items],
            current,
            conn=conn,
        )
    decisions: list[RateLimitDecision] = []
    for key, policy in bucket_items:
        count, reset_at = counts[key]
        decisions.append(
            RateLimitDecision(
                allowed=count <= policy.limit,
                limit=policy.limit,
                remaining=max(0, policy.limit - count),
                reset_at=reset_at,
                retry_after=max(1, reset_at - current),
            )
        )
    return decisions


def check_rate_limits(
    policies: list[RateLimitPolicy],
    subject_key: str,
    *,
    now: int | None = None,
    conn: DatabaseSession | None = None,
) -> list[RateLimitDecision]:
    """Increment and evaluate one or more rate-limit buckets together."""
    return check_rate_limits_for_subjects(
        [(policy, subject_key) for policy in policies],
        now=now,
        conn=conn,
    )


def check_rate_limit(
    policy: RateLimitPolicy,
    subject_key: str,
    *,
    now: int | None = None,
    conn: DatabaseSession | None = None,
) -> RateLimitDecision:
    """Increment and evaluate a rate-limit bucket."""
    return check_rate_limits([policy], subject_key, now=now, conn=conn)[0]


def apply_rate_limit_headers(response: Response, decision: RateLimitDecision) -> None:
    response.headers["X-RateLimit-Limit"] = str(decision.limit)
    response.headers["X-RateLimit-Remaining"] = str(decision.remaining)
    response.headers["X-RateLimit-Reset"] = str(decision.reset_at)


def enforce_rate_limit(
    policy: RateLimitPolicy,
    subject_key: str,
    response: Response | None = None,
    *,
    detail: str | None = None,
    conn: DatabaseSession | None = None,
) -> RateLimitDecision:
    decision = check_rate_limit(policy, subject_key, conn=conn)
    if response is not None:
        apply_rate_limit_headers(response, decision)
    if not decision.allowed:
        raise RateLimitExceededError(decision, detail=detail)
    return decision


def rate_limit_dependency(
    *policies: RateLimitPolicy | Callable[[], RateLimitPolicy],
    scope_by: str = "identity",
    detail: str | None = None,
) -> Callable[[Request, Response, UserOut | None], None]:
    """Build a FastAPI dependency enforcing one or more rate-limit policies."""

    def _dependency(
        request: Request,
        response: Response,
        current_user: Annotated[UserOut | None, Depends(get_optional_current_user)],
    ) -> None:
        if scope_by == "user" and current_user is not None:
            subject = f"user:{current_user.id}"
        elif scope_by == "ip":
            subject = f"ip:{get_client_ip(request)}"
        elif current_user is not None:
            subject = f"user:{current_user.id}"
        else:
            subject = f"ip:{get_client_ip(request)}"

        resolved_policies = [p() if callable(p) else p for p in policies]
        decisions = check_rate_limits(resolved_policies, subject)
        for decision in decisions:
            apply_rate_limit_headers(response, decision)
            if not decision.allowed:
                raise RateLimitExceededError(decision, detail=detail)

    return _dependency
