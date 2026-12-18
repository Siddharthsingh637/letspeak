"""Email/password authentication, Google OAuth resolution, and explicit account linking."""

import hashlib
import re
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import IntegrityError

from app.core.rate_limit import (
    POLICY_GENERAL_READ,
    POLICY_GENERAL_WRITE,
    enforce_rate_limit,
    get_client_ip,
    policy_auth_link_user,
    policy_auth_login_email,
    policy_auth_login_ip,
    policy_auth_oauth_ip,
    policy_auth_password_user,
    policy_auth_signup_ip,
    rate_limit_dependency,
)
from app.core.security import (
    COOKIE_NAME,
    SESSION_MAX_AGE_SECONDS,
    UserOut,
    clear_session_cookie,
    create_session_record,
    get_current_user,
    hash_password,
    require_internal_auth,
    set_session_cookie,
    verify_dummy_password,
    verify_password,
)
from app.db import DatabaseRow, DatabaseSession, connect, immediate_transaction

_EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def _normalize_email(value: str) -> str:
    normalized = value.strip().lower()
    if len(normalized) > 254 or not _EMAIL_PATTERN.match(normalized):
        raise ValueError("Enter a valid email address.")
    return normalized


def _validate_full_name(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) < 2:
        raise ValueError("Please enter your full name (at least 2 characters).")
    if len(cleaned) > 100:
        raise ValueError("Full name must be 100 characters or fewer.")
    return cleaned


def _validate_password(password: str, *, email: str | None = None) -> str:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if len(password) > MAX_PASSWORD_LENGTH:
        raise ValueError(f"Password must be {MAX_PASSWORD_LENGTH} characters or fewer.")
    if not password.strip():
        raise ValueError("Password cannot be blank.")
    if email and password.strip().lower() == email:
        raise ValueError("Password cannot be the same as your email address.")
    return password


def _fallback_name_from_email(email: str) -> str:
    local = email.split("@", 1)[0]
    cleaned = re.sub(r"[^a-zA-Z0-9]+", " ", local).strip()
    if len(cleaned) >= 2:
        return cleaned.title()[:80]
    return "Learner"


class InternalUserOut(BaseModel):
    id: int
    full_name: str
    email: str
    email_verified_at: str | None = None
    avatar_url: str | None = None
    onboarding_completed: bool = False


def _internal_user_out(row: DatabaseRow) -> InternalUserOut:
    return InternalUserOut(
        id=int(row["id"]),
        full_name=str(row["full_name"]),
        email=str(row["email"]),
        email_verified_at=row["email_verified_at"],
        avatar_url=row["avatar_url"],
        onboarding_completed=bool(row["onboarding_completed"]),
    )


def _user_out(row: DatabaseRow) -> UserOut:
    return UserOut(
        id=int(row["id"]),
        full_name=str(row["full_name"]),
        email=str(row["email"]),
        onboarding_completed=bool(row["onboarding_completed"]),
    )


class SignupRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("full_name", mode="after")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        return _validate_full_name(value)

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)

    @field_validator("password", mode="after")
    @classmethod
    def _clean_password(cls, value: str) -> str:
        return _validate_password(value)


class InternalSignupRequest(SignupRequest):
    client_ip: str = Field(default="unknown", min_length=1, max_length=64)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)


class InternalVerifyCredentialsRequest(LoginRequest):
    client_ip: str = Field(default="unknown", min_length=1, max_length=64)


class UpdateUserRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    email_verified_at: str | None = Field(default=None, max_length=64)
    avatar_url: str | None = Field(default=None, max_length=512)


class OAuthRateCheckRequest(BaseModel):
    client_ip: str = Field(default="unknown", min_length=1, max_length=64)


class ResolveOAuthRequest(BaseModel):
    provider: str = Field(min_length=2, max_length=40)
    provider_account_id: str = Field(min_length=1, max_length=255)
    email: str = Field(min_length=3, max_length=254)
    email_verified: bool
    full_name: str | None = Field(default=None, max_length=100)
    avatar_url: str | None = Field(default=None, max_length=512)
    client_ip: str = Field(default="unknown", min_length=1, max_length=64)

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)


class ExplicitOAuthLinkRequest(BaseModel):
    user_id: int
    provider: str = Field(min_length=2, max_length=40)
    provider_account_id: str = Field(min_length=1, max_length=255)
    email: str = Field(min_length=3, max_length=254)
    email_verified: bool

    @field_validator("email", mode="after")
    @classmethod
    def _clean_email(cls, value: str) -> str:
        return _normalize_email(value)


class AuthMethodsOut(BaseModel):
    email: str
    has_password: bool
    providers: list[str]


class PasswordUpdateRequest(BaseModel):
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)

    @field_validator("new_password", mode="after")
    @classmethod
    def _clean_new_password(cls, value: str) -> str:
        return _validate_password(value)


def _conflict_detail_for_existing_email(conn: DatabaseSession, user_row: DatabaseRow) -> str:
    if user_row["password_hash"]:
        return "An account with this email already exists. Please log in with your email and password."
    oauth = conn.execute(
        "SELECT provider FROM oauth_accounts WHERE user_id = ? ORDER BY id LIMIT 1",
        (user_row["id"],),
    ).fetchone()
    if oauth is not None and str(oauth["provider"]).lower() == "google":
        return (
            "An account with this email already exists using Google sign-in. "
            "Continue with Google instead, then add a password in Settings if you'd like."
        )
    return "An account with this email already exists. Please sign in using your existing method."


def _signup_user_core(
    *,
    full_name: str,
    email: str,
    password: str,
    client_ip: str,
    response: Response,
    create_cookie_session: bool,
) -> tuple[DatabaseRow, str | None]:
    _validate_password(password, email=email)
    enforce_rate_limit(
        policy_auth_signup_ip(),
        f"ip:{client_ip}",
        response,
        detail="Too many signup attempts from this network. Please try again later.",
    )
    now_iso = datetime.now(UTC).isoformat()
    password_hash = hash_password(password)

    try:
        with immediate_transaction() as conn:
            existing = conn.execute(
                "SELECT id, password_hash FROM users WHERE lower(btrim(email)) = ?",
                (email,),
            ).fetchone()
            if existing is not None:
                raise HTTPException(
                    status_code=409,
                    detail=_conflict_detail_for_existing_email(conn, existing),
                )

            cur = conn.execute(
                "INSERT INTO users"
                " (full_name, email, password_hash, email_verified_at, avatar_url,"
                "  onboarding_completed, created_at, updated_at)"
                " VALUES (?, ?, ?, NULL, NULL, FALSE, ?, ?)",
                (full_name, email, password_hash, now_iso, now_iso),
            )
            user_id = cur.lastrowid
            if user_id is None:
                raise HTTPException(status_code=500, detail="Could not create user.")
            session_token = (
                create_session_record(conn, int(user_id), max_age_seconds=SESSION_MAX_AGE_SECONDS)
                if create_cookie_session
                else None
            )
            created = conn.execute(
                "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
                " FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            assert created is not None
            return created, session_token
    except IntegrityError as exc:
        with connect() as conn:
            existing = conn.execute(
                "SELECT id, password_hash FROM users WHERE lower(btrim(email)) = ?",
                (email,),
            ).fetchone()
            if existing is not None:
                raise HTTPException(
                    status_code=409,
                    detail=_conflict_detail_for_existing_email(conn, existing),
                ) from exc
        raise HTTPException(status_code=409, detail="An account with this email already exists.") from exc


def _verify_credentials_core(
    *,
    email: str,
    password: str,
    client_ip: str,
    response: Response,
    create_cookie_session: bool,
) -> tuple[DatabaseRow, str | None]:
    enforce_rate_limit(
        policy_auth_login_ip(),
        f"ip:{client_ip}",
        response,
        detail="Too many sign-in attempts from this network. Please wait before trying again.",
    )
    enforce_rate_limit(
        policy_auth_login_email(),
        f"email:{email}",
        response,
        detail="Too many sign-in attempts for this email. Please wait before trying again.",
    )

    # Fetch user record and run Argon2id outside the global write lock so logins
    # cannot serialize or starve unrelated writes under traffic spikes.
    with connect() as conn:
        row = conn.execute(
            "SELECT id, full_name, email, password_hash, email_verified_at, avatar_url,"
            " onboarding_completed"
            " FROM users WHERE lower(btrim(email)) = ?",
            (email,),
        ).fetchone()

    if row is None:
        verify_dummy_password(password)
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    stored_hash = row["password_hash"]
    if not stored_hash:
        verify_dummy_password(password)
        raise HTTPException(
            status_code=409,
            detail=(
                "This email is registered with Google sign-in. "
                "Please continue with Google, then add a password in Settings if you'd like."
            ),
        )

    valid, needs_rehash = verify_password(password, str(stored_hash))
    if not valid:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if not needs_rehash and not create_cookie_session:
        return row, None

    new_hash = hash_password(password) if needs_rehash else None
    with immediate_transaction() as conn:
        if new_hash is not None:
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (new_hash, datetime.now(UTC).isoformat(), row["id"]),
            )
        session_token = (
            create_session_record(conn, int(row["id"]), max_age_seconds=SESSION_MAX_AGE_SECONDS)
            if create_cookie_session
            else None
        )
        return row, session_token


def _load_auth_methods(conn: DatabaseSession, user_id: int) -> AuthMethodsOut:
    user_row = conn.execute(
        "SELECT email, password_hash FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if user_row is None:
        raise HTTPException(status_code=404, detail="User not found.")
    provider_rows = conn.execute(
        "SELECT provider FROM oauth_accounts WHERE user_id = ? ORDER BY provider",
        (user_id,),
    ).fetchall()
    return AuthMethodsOut(
        email=str(user_row["email"]),
        has_password=bool(user_row["password_hash"]),
        providers=[str(r["provider"]) for r in provider_rows],
    )


router = APIRouter(prefix="/auth", tags=["auth"])
internal_router = APIRouter(
    prefix="/internal/auth",
    tags=["internal-auth"],
    dependencies=[Depends(require_internal_auth)],
)


@router.post("/signup", response_model=UserOut, status_code=201)
async def signup(payload: SignupRequest, request: Request, response: Response) -> UserOut:
    client_ip = get_client_ip(request)
    user_row, session_token = _signup_user_core(
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        client_ip=client_ip,
        response=response,
        create_cookie_session=True,
    )
    if session_token:
        set_session_cookie(response, session_token, SESSION_MAX_AGE_SECONDS)
    return _user_out(user_row)


@router.post("/login", response_model=UserOut)
async def login(payload: LoginRequest, request: Request, response: Response) -> UserOut:
    client_ip = get_client_ip(request)
    user_row, session_token = _verify_credentials_core(
        email=payload.email,
        password=payload.password,
        client_ip=client_ip,
        response=response,
        create_cookie_session=True,
    )
    if session_token:
        set_session_cookie(response, session_token, SESSION_MAX_AGE_SECONDS)
    return _user_out(user_row)


@router.get(
    "/me",
    response_model=UserOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def me(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> UserOut:
    return current_user


@router.post(
    "/logout",
    status_code=204,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE))],
)
async def logout(request: Request) -> Response:
    token = request.cookies.get(COOKIE_NAME)
    if token and token.count(".") != 2:
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        with connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
            conn.commit()
    response = Response(status_code=204)
    clear_session_cookie(response)
    return response


@router.get(
    "/methods",
    response_model=AuthMethodsOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def get_auth_methods(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> AuthMethodsOut:
    conn = connect()
    try:
        return _load_auth_methods(conn, current_user.id)
    finally:
        conn.close()


@router.post(
    "/password",
    response_model=AuthMethodsOut,
    dependencies=[
        Depends(
            rate_limit_dependency(
                policy_auth_password_user,
                scope_by="user",
                detail="Too many password changes. Please wait before trying again.",
            )
        )
    ],
)
async def update_or_set_password(
    payload: PasswordUpdateRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> AuthMethodsOut:
    _validate_password(payload.new_password, email=current_user.email)
    now_iso = datetime.now(UTC).isoformat()
    with immediate_transaction() as conn:
        user_row = conn.execute(
            "SELECT id, email, password_hash FROM users WHERE id = ?",
            (current_user.id,),
        ).fetchone()
        if user_row is None:
            raise HTTPException(status_code=404, detail="User not found.")

        existing_hash = user_row["password_hash"]
        if existing_hash:
            if not payload.current_password:
                raise HTTPException(status_code=422, detail="Enter your current password.")
            valid, _ = verify_password(payload.current_password, str(existing_hash))
            if not valid:
                raise HTTPException(status_code=401, detail="Current password is incorrect.")

        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (hash_password(payload.new_password), now_iso, current_user.id),
        )
        # Revoke existing opaque FastAPI session tokens after a password change.
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (current_user.id,))
        return _load_auth_methods(conn, current_user.id)


@internal_router.post("/signup", response_model=InternalUserOut, status_code=201)
async def internal_signup(
    payload: InternalSignupRequest, response: Response
) -> InternalUserOut:
    user_row, _ = _signup_user_core(
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        client_ip=payload.client_ip,
        response=response,
        create_cookie_session=False,
    )
    return _internal_user_out(user_row)


@internal_router.post("/credentials/verify", response_model=InternalUserOut)
async def internal_verify_credentials(
    payload: InternalVerifyCredentialsRequest, response: Response
) -> InternalUserOut:
    user_row, _ = _verify_credentials_core(
        email=payload.email,
        password=payload.password,
        client_ip=payload.client_ip,
        response=response,
        create_cookie_session=False,
    )
    return _internal_user_out(user_row)


@internal_router.post("/oauth/rate-check", status_code=204)
async def internal_oauth_rate_check(
    payload: OAuthRateCheckRequest, response: Response
) -> None:
    enforce_rate_limit(
        policy_auth_oauth_ip(),
        f"ip:{payload.client_ip}",
        response,
        detail="Too many Google authentication attempts. Please wait before trying again.",
    )


@internal_router.get("/users/by-email", response_model=InternalUserOut)
async def get_user_by_email(
    email: Annotated[str, Query(min_length=3, max_length=254)],
) -> InternalUserOut:
    try:
        normalized = _normalize_email(email)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
            " FROM users WHERE lower(btrim(email)) = ?",
            (normalized,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found.")
        return _internal_user_out(row)
    finally:
        conn.close()


@internal_router.get("/users/by-account", response_model=InternalUserOut)
async def get_user_by_account(
    provider: Annotated[str, Query(min_length=2, max_length=40)],
    provider_account_id: Annotated[str, Query(min_length=1, max_length=255)],
) -> InternalUserOut:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT u.id, u.full_name, u.email, u.email_verified_at, u.avatar_url,"
            " u.onboarding_completed"
            " FROM oauth_accounts oa JOIN users u ON u.id = oa.user_id"
            " WHERE oa.provider = ? AND oa.provider_account_id = ?",
            (provider.strip().lower(), provider_account_id.strip()),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Linked account not found.")
        return _internal_user_out(row)
    finally:
        conn.close()


@internal_router.get("/users/{user_id}", response_model=InternalUserOut)
async def get_user_by_id(user_id: int) -> InternalUserOut:
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
            " FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found.")
        return _internal_user_out(row)
    finally:
        conn.close()


@internal_router.patch("/users/{user_id}", response_model=InternalUserOut)
async def update_user(user_id: int, payload: UpdateUserRequest) -> InternalUserOut:
    now_iso = datetime.now(UTC).isoformat()
    with immediate_transaction() as conn:
        existing = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="User not found.")
        if payload.full_name is not None:
            conn.execute(
                "UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?",
                (_validate_full_name(payload.full_name), now_iso, user_id),
            )
        if payload.email_verified_at is not None:
            conn.execute(
                "UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?",
                (payload.email_verified_at, now_iso, user_id),
            )
        if payload.avatar_url is not None:
            conn.execute(
                "UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?",
                (payload.avatar_url, now_iso, user_id),
            )
        updated = conn.execute(
            "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
            " FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        assert updated is not None
        return _internal_user_out(updated)


@internal_router.post("/oauth/resolve", response_model=InternalUserOut)
async def resolve_oauth_sign_in(
    payload: ResolveOAuthRequest, response: Response
) -> InternalUserOut:
    """Resolve an existing OAuth user or create a new OAuth-only user without silent linking."""
    if not payload.email_verified:
        raise HTTPException(
            status_code=403,
            detail="Your Google account must have a verified email address.",
        )
    enforce_rate_limit(
        policy_auth_oauth_ip(),
        f"ip:{payload.client_ip}",
        response,
        detail="Too many Google authentication attempts. Please wait before trying again.",
    )
    provider = payload.provider.strip().lower()
    provider_account_id = payload.provider_account_id.strip()
    now_iso = datetime.now(UTC).isoformat()

    try:
        with immediate_transaction() as conn:
            linked = conn.execute(
                "SELECT u.id, u.full_name, u.email, u.email_verified_at, u.avatar_url,"
                " u.onboarding_completed"
                " FROM oauth_accounts oa JOIN users u ON u.id = oa.user_id"
                " WHERE oa.provider = ? AND oa.provider_account_id = ?",
                (provider, provider_account_id),
            ).fetchone()
            if linked is not None:
                if not linked["email_verified_at"] or (payload.avatar_url and not linked["avatar_url"]):
                    conn.execute(
                        "UPDATE users"
                        " SET email_verified_at = COALESCE(email_verified_at, ?),"
                        "     avatar_url = COALESCE(avatar_url, ?),"
                        "     updated_at = ?"
                        " WHERE id = ?",
                        (now_iso, payload.avatar_url, now_iso, linked["id"]),
                    )
                refreshed = conn.execute(
                    "SELECT id, full_name, email, email_verified_at, avatar_url,"
                    " onboarding_completed FROM users WHERE id = ?",
                    (linked["id"],),
                ).fetchone()
                assert refreshed is not None
                return _internal_user_out(refreshed)

            existing = conn.execute(
                "SELECT id, password_hash FROM users WHERE lower(btrim(email)) = ?",
                (payload.email,),
            ).fetchone()
            if existing is not None:
                # Never silently link a Google sign-in to an existing account with the same email.
                if existing["password_hash"]:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            "An account with this email already exists using email and password. "
                            "Sign in with your password first, then link Google from Settings."
                        ),
                    )
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "An account with this email already exists. "
                        "Please sign in using your existing authentication method."
                    ),
                )

            enforce_rate_limit(
                policy_auth_signup_ip(),
                f"ip:{payload.client_ip}",
                response,
                detail="Too many accounts created from this network. Please try again later.",
            )
            display_name = (payload.full_name or "").strip()
            if len(display_name) < 2:
                display_name = _fallback_name_from_email(payload.email)
            cur = conn.execute(
                "INSERT INTO users"
                " (full_name, email, password_hash, email_verified_at, avatar_url,"
                "  onboarding_completed, created_at, updated_at)"
                " VALUES (?, ?, NULL, ?, ?, FALSE, ?, ?)",
                (
                    display_name[:100],
                    payload.email,
                    now_iso,
                    payload.avatar_url,
                    now_iso,
                    now_iso,
                ),
            )
            user_id = cur.lastrowid
            if user_id is None:
                raise HTTPException(status_code=500, detail="Could not create user.")
            conn.execute(
                "INSERT INTO oauth_accounts (user_id, provider, provider_account_id, created_at)"
                " VALUES (?, ?, ?, ?)",
                (user_id, provider, provider_account_id, now_iso),
            )
            created = conn.execute(
                "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
                " FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            assert created is not None
            return _internal_user_out(created)
    except IntegrityError as exc:
        raise HTTPException(
            status_code=409,
            detail=(
                "An account with this email already exists. "
                "Please sign in with your existing method."
            ),
        ) from exc


@internal_router.post("/oauth/link", response_model=InternalUserOut)
async def explicit_link_oauth_account(
    payload: ExplicitOAuthLinkRequest, response: Response
) -> InternalUserOut:
    """Explicitly link a verified OAuth identity to an already-authenticated user."""
    if not payload.email_verified:
        raise HTTPException(
            status_code=403,
            detail="Your Google account must have a verified email address before linking.",
        )
    enforce_rate_limit(
        policy_auth_link_user(),
        f"user:{payload.user_id}",
        response,
        detail="Too many account-linking attempts. Please wait before trying again.",
    )
    provider = payload.provider.strip().lower()
    provider_account_id = payload.provider_account_id.strip()
    now_iso = datetime.now(UTC).isoformat()

    try:
        with immediate_transaction() as conn:
            user = conn.execute(
                "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
                " FROM users WHERE id = ?",
                (payload.user_id,),
            ).fetchone()
            if user is None:
                raise HTTPException(status_code=404, detail="User not found.")

            user_email = str(user["email"]).strip().lower()
            if payload.email != user_email:
                raise HTTPException(
                    status_code=409,
                    detail=f"Select the Google account matching your letspeak email ({user_email}).",
                )

            existing_provider_owner = conn.execute(
                "SELECT user_id FROM oauth_accounts"
                " WHERE provider = ? AND provider_account_id = ?",
                (provider, provider_account_id),
            ).fetchone()
            if existing_provider_owner is not None:
                if int(existing_provider_owner["user_id"]) != payload.user_id:
                    raise HTTPException(
                        status_code=409,
                        detail="This Google account is already linked to another letspeak account.",
                    )
                return _internal_user_out(user)

            existing_user_provider = conn.execute(
                "SELECT provider_account_id FROM oauth_accounts"
                " WHERE user_id = ? AND provider = ?",
                (payload.user_id, provider),
            ).fetchone()
            if existing_user_provider is not None:
                raise HTTPException(
                    status_code=409,
                    detail="A Google account is already linked to your letspeak account.",
                )

            conn.execute(
                "INSERT INTO oauth_accounts (user_id, provider, provider_account_id, created_at)"
                " VALUES (?, ?, ?, ?)",
                (payload.user_id, provider, provider_account_id, now_iso),
            )
            if not user["email_verified_at"]:
                conn.execute(
                    "UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?",
                    (now_iso, now_iso, payload.user_id),
                )
            refreshed = conn.execute(
                "SELECT id, full_name, email, email_verified_at, avatar_url, onboarding_completed"
                " FROM users WHERE id = ?",
                (payload.user_id,),
            ).fetchone()
            assert refreshed is not None
            return _internal_user_out(refreshed)
    except IntegrityError as exc:
        raise HTTPException(
            status_code=409,
            detail="Could not link this Google account because it conflicts with an existing link.",
        ) from exc
