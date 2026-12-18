"""Shared authenticated user, short-lived backend JWT, and session security helpers."""

import base64
import hashlib
import hmac
import json
import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Any

from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import HTTPException, Request, Response
from pydantic import BaseModel

from app.core.config import (
    backend_token_audience,
    backend_token_issuer,
    backend_token_signing_key,
    cookie_secure,
)
from app.db import DatabaseRow, DatabaseSession, connect

COOKIE_NAME = "letspeak_session"
SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60
_CLOCK_SKEW_SECONDS = 30
_PASSWORD_HASHER = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)
_DUMMY_PASSWORD_HASH = _PASSWORD_HASHER.hash("letspeak-dummy-timing-guard-password")


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _PASSWORD_HASHER.hash(password)


def verify_password(password: str, stored_hash: str) -> tuple[bool, bool]:
    """Verify a password against a stored Argon2id hash.

    Returns (is_valid, needs_rehash).
    """
    try:
        valid = _PASSWORD_HASHER.verify(stored_hash, password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False, False
    return valid, _PASSWORD_HASHER.check_needs_rehash(stored_hash)


def verify_dummy_password(password: str) -> None:
    """Run a constant-profile Argon2id check to avoid timing user-enumeration."""
    verify_password(password, _DUMMY_PASSWORD_HASH)


def create_session_record(
    conn: DatabaseSession,
    user_id: int,
    *,
    max_age_seconds: int = SESSION_MAX_AGE_SECONDS,
) -> str:
    """Create a persistent hashed session token for direct FastAPI cookie sessions."""
    raw_token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    expires = now + timedelta(seconds=max_age_seconds)
    conn.execute(
        "INSERT INTO sessions (user_id, token_hash, created_at, expires_at)"
        " VALUES (?, ?, ?, ?)",
        (user_id, _token_hash(raw_token), now.isoformat(), expires.isoformat()),
    )
    return raw_token


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    onboarding_completed: bool = False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _user_out(row: DatabaseRow) -> UserOut:
    return UserOut(
        id=int(row["id"]),
        full_name=str(row["full_name"]),
        email=str(row["email"]),
        onboarding_completed=bool(row["onboarding_completed"]),
    )


def sign_backend_token(
    subject: str,
    *,
    audience: str | None = None,
    expires_in: int = 300,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    """Create a short-lived HS256 JWT (used by tests and internal helpers)."""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload: dict[str, Any] = {
        "sub": subject,
        "iss": backend_token_issuer(),
        "aud": audience or backend_token_audience(),
        "iat": now,
        "exp": now + max(1, expires_in),
    }
    if extra_claims:
        payload.update(extra_claims)
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(
        backend_token_signing_key().encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def verify_backend_token(
    token: str,
    *,
    expected_audience: str | None = None,
    required_scope: str | None = None,
) -> dict[str, Any]:
    """Verify HS256 signature, issuer, audience, expiry, and optional scope."""
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")
    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        payload = json.loads(_b64url_decode(payload_b64))
        provided_sig = _b64url_decode(sig_b64)
    except (ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token.") from exc

    if not isinstance(header, dict) or header.get("alg") != "HS256":
        raise HTTPException(status_code=401, detail="Unsupported authentication token algorithm.")
    if header.get("typ") not in (None, "JWT"):
        raise HTTPException(status_code=401, detail="Invalid authentication token type.")

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(
        backend_token_signing_key().encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid authentication token signature.")

    if not isinstance(payload, dict):
        raise HTTPException(status_code=401, detail="Invalid authentication token claims.")

    now = int(time.time())
    exp = payload.get("exp")
    iat = payload.get("iat")
    if not isinstance(exp, (int, float)) or exp <= now - _CLOCK_SKEW_SECONDS:
        raise HTTPException(status_code=401, detail="Authentication token expired.")
    if isinstance(iat, (int, float)) and iat > now + _CLOCK_SKEW_SECONDS:
        raise HTTPException(status_code=401, detail="Authentication token issued in the future.")

    if payload.get("iss") != backend_token_issuer():
        raise HTTPException(status_code=401, detail="Invalid authentication token issuer.")

    target_aud = expected_audience or backend_token_audience()
    aud = payload.get("aud")
    if isinstance(aud, list):
        valid_aud = target_aud in aud
    else:
        valid_aud = aud == target_aud
    if not valid_aud:
        raise HTTPException(status_code=401, detail="Invalid authentication token audience.")

    if required_scope is not None and payload.get("scope") != required_scope:
        raise HTTPException(status_code=403, detail="Insufficient token scope.")

    return payload


def _extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("authorization")
    if not auth_header:
        return None
    scheme, _, credentials = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not credentials.strip():
        raise HTTPException(status_code=401, detail="Invalid authorization header.")
    return credentials.strip()


def _load_user_by_id(user_id: int) -> UserOut | None:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, full_name, email, onboarding_completed FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return _user_out(row) if row is not None else None
    finally:
        conn.close()


def get_user_from_bearer_jwt(token: str, *, required_scope: str | None = None) -> UserOut:
    claims = verify_backend_token(token, required_scope=required_scope)
    sub = claims.get("sub")
    if sub is None:
        raise HTTPException(status_code=401, detail="Authentication token missing subject.")
    try:
        user_id = int(str(sub))
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token subject.") from exc
    user = _load_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User account no longer exists.")
    return user


def get_user_from_token(token: str | None) -> UserOut | None:
    """Resolve user from either an HS256 backend JWT or a legacy opaque session cookie."""
    if not token:
        return None
    if token.count(".") == 2:
        try:
            return get_user_from_bearer_jwt(token)
        except HTTPException:
            return None

    conn = connect()
    try:
        row = conn.execute(
            "SELECT users.id, users.full_name, users.email, users.onboarding_completed,"
            " sessions.expires_at"
            " FROM sessions JOIN users ON users.id = sessions.user_id"
            " WHERE sessions.token_hash = ?",
            (_token_hash(token),),
        ).fetchone()
        if row is None:
            return None
        try:
            expires_at = datetime.fromisoformat(row["expires_at"])
        except ValueError:
            return None
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=UTC)
        if expires_at <= datetime.now(UTC):
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
            conn.commit()
            return None
        return _user_out(row)
    finally:
        conn.close()


def _resolve_request_user(request: Request) -> UserOut | None:
    if hasattr(request.state, "_cached_auth_user"):
        return request.state._cached_auth_user  # type: ignore[no-any-return]
    bearer = _extract_bearer_token(request)
    if bearer is not None:
        user: UserOut | None = get_user_from_bearer_jwt(bearer)
    else:
        user = get_user_from_token(request.cookies.get(COOKIE_NAME))
    request.state._cached_auth_user = user
    return user


def get_current_user(request: Request) -> UserOut:
    user = _resolve_request_user(request)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in or session expired.")
    return user


def get_optional_current_user(request: Request) -> UserOut | None:
    return _resolve_request_user(request)


def require_internal_auth(request: Request) -> None:
    """Authenticate Next.js server-to-FastAPI internal auth adapter calls."""
    bearer = _extract_bearer_token(request)
    if bearer is None:
        raise HTTPException(status_code=401, detail="Internal authentication required.")
    claims = verify_backend_token(
        bearer,
        expected_audience="letspeak-internal-auth",
        required_scope="internal_auth",
    )
    if claims.get("sub") != "nextjs-auth":
        raise HTTPException(status_code=403, detail="Unauthorized internal caller.")


def set_session_cookie(response: Response, token: str, max_age: int) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=max_age,
        path="/",
        httponly=True,
        samesite="lax",
        secure=cookie_secure(),
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=cookie_secure(),
    )
