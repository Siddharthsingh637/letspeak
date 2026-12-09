"""Shared authenticated user and cookie-session security helpers."""

import hashlib
import sqlite3
from datetime import UTC, datetime

from fastapi import HTTPException, Request, Response
from pydantic import BaseModel

from app.core.config import cookie_secure
from app.db import connect

COOKIE_NAME = "letspeak_session"


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _user_out(row: sqlite3.Row) -> UserOut:
    return UserOut(id=row["id"], full_name=row["full_name"], email=row["email"])


def get_user_from_token(token: str | None) -> UserOut | None:
    if not token:
        return None
    conn = connect()
    try:
        row = conn.execute(
            "SELECT users.id, users.full_name, users.email, sessions.expires_at"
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
            conn.execute(
                "DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),)
            )
            conn.commit()
            return None
        return _user_out(row)
    finally:
        conn.close()


def get_current_user(request: Request) -> UserOut:
    user = get_user_from_token(request.cookies.get(COOKIE_NAME))
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in or session expired.")
    return user


def get_optional_current_user(request: Request) -> UserOut | None:
    return get_user_from_token(request.cookies.get(COOKIE_NAME))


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
