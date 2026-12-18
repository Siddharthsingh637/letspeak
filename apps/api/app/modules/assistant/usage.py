"""Distributed AI concurrency leases and daily request/token usage protection."""

from __future__ import annotations

import math
import secrets
import threading
import time
from datetime import UTC, datetime

from app.core.config import (
    ai_daily_request_limit,
    ai_daily_token_limit,
    ai_max_concurrent_requests,
    rate_limit_backend,
)
from app.core.rate_limit import RateLimitDecision, RateLimitExceededError
from app.db import connect

_LEASE_TTL_SECONDS = 90
_MEM_LOCK = threading.Lock()
_MEM_LEASES: dict[str, tuple[int, int]] = {}
_MEM_DAILY: dict[tuple[int, str], tuple[int, int, int, int]] = {}


def reset_memory_ai_usage() -> None:
    """Clear in-memory AI concurrency and daily counters (used by tests)."""
    with _MEM_LOCK:
        _MEM_LEASES.clear()
        _MEM_DAILY.clear()


def estimate_tokens(char_count: int) -> int:
    return max(1, math.ceil(char_count / 4))


def _today_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def _seconds_until_utc_midnight() -> int:
    now = datetime.now(UTC)
    tomorrow = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return max(60, 86_400 - int((now - tomorrow).total_seconds()))


def acquire_ai_lease(user_id: int) -> str:
    """Acquire a distributed concurrent-request slot for a user."""
    limit = ai_max_concurrent_requests()
    now = int(time.time())
    lease_id = secrets.token_urlsafe(18)
    expires_at = now + _LEASE_TTL_SECONDS

    if rate_limit_backend() == "memory":
        with _MEM_LOCK:
            expired = [lid for lid, (_uid, exp) in _MEM_LEASES.items() if exp <= now]
            for lid in expired:
                del _MEM_LEASES[lid]
            active = sum(1 for uid, _exp in _MEM_LEASES.values() if uid == user_id)
            if active >= limit:
                raise RateLimitExceededError(
                    RateLimitDecision(
                        allowed=False,
                        limit=limit,
                        remaining=0,
                        reset_at=now + 5,
                        retry_after=5,
                    ),
                    detail="Another AI request is already in progress. Please wait for it to finish.",
                )
            _MEM_LEASES[lease_id] = (user_id, expires_at)
        return lease_id

    with connect() as conn:
        conn.execute(
            "SELECT pg_advisory_xact_lock(hashtext(?))",
            (f"ai-lease:{user_id}",),
        )
        conn.execute("DELETE FROM ai_concurrency_leases WHERE expires_at <= ?", (now,))
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM ai_concurrency_leases WHERE user_id = ? AND expires_at > ?",
            (user_id, now),
        ).fetchone()
        active = int(row["cnt"]) if row else 0
        if active >= limit:
            raise RateLimitExceededError(
                RateLimitDecision(
                    allowed=False,
                    limit=limit,
                    remaining=0,
                    reset_at=now + 5,
                    retry_after=5,
                ),
                detail="Another AI request is already in progress. Please wait for it to finish.",
            )
        conn.execute(
            "INSERT INTO ai_concurrency_leases (lease_id, user_id, expires_at) VALUES (?, ?, ?)",
            (lease_id, user_id, expires_at),
        )
    return lease_id


def release_ai_lease(lease_id: str) -> None:
    if rate_limit_backend() == "memory":
        with _MEM_LOCK:
            _MEM_LEASES.pop(lease_id, None)
        return

    conn = connect()
    try:
        conn.execute("DELETE FROM ai_concurrency_leases WHERE lease_id = ?", (lease_id,))
        conn.commit()
    finally:
        conn.close()


def check_daily_ai_budget(user_id: int, estimated_input_tokens: int) -> None:
    """Verify the user has remaining daily AI requests and token quota before calling provider."""
    req_limit = ai_daily_request_limit()
    tok_limit = ai_daily_token_limit()
    today = _today_utc()
    retry_after = _seconds_until_utc_midnight()
    reset_at = int(time.time()) + retry_after

    if rate_limit_backend() == "memory":
        with _MEM_LOCK:
            req_count, _pt, _ct, total_tok = _MEM_DAILY.get((user_id, today), (0, 0, 0, 0))
    else:
        conn = connect()
        try:
            row = conn.execute(
                "SELECT request_count, total_tokens FROM ai_usage_daily"
                " WHERE user_id = ? AND usage_date = ?",
                (user_id, today),
            ).fetchone()
            req_count = int(row["request_count"]) if row else 0
            total_tok = int(row["total_tokens"]) if row else 0
        finally:
            conn.close()

    if req_count >= req_limit:
        raise RateLimitExceededError(
            RateLimitDecision(
                allowed=False,
                limit=req_limit,
                remaining=0,
                reset_at=reset_at,
                retry_after=retry_after,
            ),
            detail=(
                f"Daily AI assistant request limit reached ({req_limit} requests/day). "
                "Please try again after midnight UTC."
            ),
        )

    if total_tok + estimated_input_tokens > tok_limit:
        raise RateLimitExceededError(
            RateLimitDecision(
                allowed=False,
                limit=tok_limit,
                remaining=0,
                reset_at=reset_at,
                retry_after=retry_after,
            ),
            detail=(
                f"Daily AI assistant token limit reached ({tok_limit} tokens/day). "
                "Please try again after midnight UTC."
            ),
        )


def get_daily_ai_usage(user_id: int) -> dict[str, int]:
    """Return today's recorded AI usage and configured limits for the user."""
    today = _today_utc()
    req_limit = ai_daily_request_limit()
    tok_limit = ai_daily_token_limit()
    max_concurrent = ai_max_concurrent_requests()

    if rate_limit_backend() == "memory":
        with _MEM_LOCK:
            req_count, _pt, _ct, total_tok = _MEM_DAILY.get((user_id, today), (0, 0, 0, 0))
    else:
        conn = connect()
        try:
            row = conn.execute(
                "SELECT request_count, total_tokens FROM ai_usage_daily"
                " WHERE user_id = ? AND usage_date = ?",
                (user_id, today),
            ).fetchone()
            req_count = int(row["request_count"]) if row else 0
            total_tok = int(row["total_tokens"]) if row else 0
        finally:
            conn.close()

    return {
        "requests_today": req_count,
        "daily_request_limit": req_limit,
        "tokens_today": total_tok,
        "daily_token_limit": tok_limit,
        "max_concurrent_requests": max_concurrent,
    }


def record_ai_usage(
    user_id: int,
    *,
    prompt_tokens: int,
    completion_tokens: int,
    total_tokens: int,
) -> None:
    """Atomically increment per-user daily AI request and token counters."""
    today = _today_utc()
    now_iso = datetime.now(UTC).isoformat()
    safe_prompt = max(0, prompt_tokens)
    safe_completion = max(0, completion_tokens)
    safe_total = max(safe_prompt + safe_completion, total_tokens)

    if rate_limit_backend() == "memory":
        with _MEM_LOCK:
            req, pt, ct, tt = _MEM_DAILY.get((user_id, today), (0, 0, 0, 0))
            _MEM_DAILY[(user_id, today)] = (
                req + 1,
                pt + safe_prompt,
                ct + safe_completion,
                tt + safe_total,
            )
        return

    conn = connect()
    try:
        conn.execute(
            "INSERT INTO ai_usage_daily"
            " (user_id, usage_date, request_count, prompt_tokens, completion_tokens,"
            "  total_tokens, updated_at)"
            " VALUES (?, ?, 1, ?, ?, ?, ?)"
            " ON CONFLICT (user_id, usage_date) DO UPDATE SET"
            "  request_count = ai_usage_daily.request_count + 1,"
            "  prompt_tokens = ai_usage_daily.prompt_tokens + EXCLUDED.prompt_tokens,"
            "  completion_tokens = ai_usage_daily.completion_tokens + EXCLUDED.completion_tokens,"
            "  total_tokens = ai_usage_daily.total_tokens + EXCLUDED.total_tokens,"
            "  updated_at = EXCLUDED.updated_at",
            (user_id, today, safe_prompt, safe_completion, safe_total, now_iso),
        )
        conn.commit()
    finally:
        conn.close()
