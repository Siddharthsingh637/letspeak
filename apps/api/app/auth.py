"""Email/password authentication for Let'sSpeak.

Storage is a small SQLite database (stdlib only — no new dependencies):
passwords are hashed with PBKDF2-HMAC-SHA256, and sessions are opaque random
tokens whose SHA-256 hash is stored server-side. The browser only ever sees
the token itself, in an httpOnly cookie.
"""

import base64
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from app.db import connect as _connect

COOKIE_NAME = "letspeak_session"
SESSION_LIFETIME = timedelta(days=7)
_PBKDF2_ITERATIONS = 600_000
_EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")


def _cookie_secure() -> bool:
    return os.environ.get("LETSPEAK_COOKIE_SECURE", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


# ---------------------------------------------------------------- passwords

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS, dklen=32
    )
    return "pbkdf2_sha256${}${}${}".format(
        _PBKDF2_ITERATIONS,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(derived).decode("ascii"),
    )


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt_b64, hash_b64 = stored.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        derived = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt,
            int(iterations),
            dklen=len(expected),
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(derived, expected)


# Verified against when the email is unknown, so login timing does not
# reveal whether an account exists.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(32))


# ------------------------------------------------------------------- models

def _normalize_email(value: str) -> str:
    normalized = value.strip().lower()
    if not _EMAIL_PATTERN.match(normalized):
        raise ValueError("Enter a valid email address.")
    return normalized


class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name", mode="after")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Please enter your full name.")
        return cleaned

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str


# ------------------------------------------------------------------ sessions

def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    with _connect() as conn:
        conn.execute(
            "INSERT INTO sessions (user_id, token_hash, created_at, expires_at)"
            " VALUES (?, ?, ?, ?)",
            (
                user_id,
                _token_hash(token),
                now.isoformat(),
                (now + SESSION_LIFETIME).isoformat(),
            ),
        )
        conn.commit()
    return token


def _delete_session(token: str) -> None:
    with _connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),)
        )
        conn.commit()


def _user_out(row: sqlite3.Row) -> UserOut:
    return UserOut(id=row["id"], full_name=row["full_name"], email=row["email"])


def get_user_from_token(token: str | None) -> UserOut | None:
    if not token:
        return None
    now = datetime.now(UTC)
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT users.id, users.full_name, users.email, sessions.expires_at"
            " FROM sessions JOIN users ON users.id = sessions.user_id"
            " WHERE sessions.token_hash = ?",
            (_token_hash(token),),
        ).fetchone()
        if row is None:
            return None
        expires_at = datetime.fromisoformat(row["expires_at"])
        if expires_at <= now:
            conn.execute(
                "DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),)
            )
            conn.commit()
            return None
        return _user_out(row)
    finally:
        conn.close()


def _get_current_user(request: Request) -> UserOut:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Not signed in.")
    user = get_user_from_token(token)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in or session expired.")
    return user


def get_optional_current_user(request: Request) -> UserOut | None:
    return get_user_from_token(request.cookies.get(COOKIE_NAME))


get_current_user = _get_current_user


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        path="/",
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
    )


# -------------------------------------------------------------------- routes

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", status_code=201)
async def signup(payload: SignupRequest) -> JSONResponse:
    with _connect() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (payload.email,)
        ).fetchone()
        if existing is not None:
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists. Try logging in.",
            )
        cursor = conn.execute(
            "INSERT INTO users (full_name, email, password_hash, created_at)"
            " VALUES (?, ?, ?, ?)",
            (
                payload.full_name,
                payload.email,
                hash_password(payload.password),
                datetime.now(UTC).isoformat(),
            ),
        )
        user_id = cursor.lastrowid
        if user_id is None:
            raise HTTPException(status_code=500, detail="Could not create account.")
        conn.commit()

    token = _create_session(user_id)
    response = JSONResponse(
        content={
            "id": user_id,
            "full_name": payload.full_name,
            "email": payload.email,
        },
        status_code=201,
    )
    _set_session_cookie(response, token)
    return response


@router.post("/login")
async def login(payload: LoginRequest) -> JSONResponse:
    with _connect() as conn:
        row = conn.execute(
            "SELECT id, full_name, email, password_hash FROM users WHERE email = ?",
            (payload.email,),
        ).fetchone()

    if row is None:
        verify_password(payload.password, _DUMMY_HASH)
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = _create_session(row["id"])
    response = JSONResponse(content=_user_out(row).model_dump())
    _set_session_cookie(response, token)
    return response


@router.get("/me")
async def me(
    current_user: Annotated[UserOut, Depends(_get_current_user)],
) -> UserOut:
    return current_user


@router.post("/logout", status_code=204)
async def logout(request: Request) -> Response:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        _delete_session(token)
    response = Response(status_code=204)
    response.delete_cookie(COOKIE_NAME, path="/")
    return response
