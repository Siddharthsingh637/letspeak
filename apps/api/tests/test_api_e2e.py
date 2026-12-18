"""End-to-end backend tests against an isolated schema in the configured Prisma DB."""

import asyncio
import http.cookiejar
import json
import os
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import websockets
from sqlalchemy import Engine, create_engine, text

from app.core.security import sign_backend_token
from app.postgres import database_url


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class ApiClient:
    def __init__(self, base_url: str, bearer_token: str | None = None) -> None:
        self.base_url = base_url
        self.bearer_token = bearer_token
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def request(
        self,
        method: str,
        path: str,
        body: dict[str, object] | None = None,
        *,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, object] | list[object] | None]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req_headers = {"Accept": "application/json"}
        if self.bearer_token:
            req_headers["Authorization"] = f"Bearer {self.bearer_token}"
        if data is not None:
            req_headers["Content-Type"] = "application/json"
        if headers:
            req_headers.update(headers)
        req = urllib.request.Request(
            f"{self.base_url}{path}", data=data, headers=req_headers, method=method
        )
        try:
            with self.opener.open(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as err:
            with err:
                raw = err.read().decode("utf-8")
            return err.code, json.loads(raw) if raw else None

    def cookie_header(self) -> str:
        return "; ".join(f"{c.name}={c.value}" for c in self.jar)


class LetspeakApiTests(unittest.TestCase):
    proc: subprocess.Popen[str] | None
    _log_path: Path | None = None
    schema: str
    direct_engine: Engine
    base_url: str
    ws_base: str

    @classmethod
    def setUpClass(cls) -> None:
        if os.environ.get("LETSPEAK_RUN_DB_TESTS") != "1":
            raise unittest.SkipTest(
                "Set LETSPEAK_RUN_DB_TESTS=1 to use an isolated PostgreSQL schema."
            )
        if os.environ.get("APP_ENV", "development").lower() == "production":
            raise RuntimeError("Refusing to run destructive test cleanup against production.")

        cls.schema = f"letspeak_test_{uuid.uuid4().hex}"
        cls.direct_engine = create_engine(
            database_url(for_migrations=True), pool_pre_ping=True, hide_parameters=True
        )
        runtime_engine = create_engine(database_url(), pool_pre_ping=True, hide_parameters=True)
        api_root = Path(__file__).resolve().parent.parent
        env = os.environ.copy()
        env["LETSPEAK_DB_SCHEMA"] = cls.schema
        env["UV_CACHE_DIR"] = env.get("UV_CACHE_DIR", "/private/tmp/letspeak-uv-cache")
        for name in (
            "AI_PROVIDER",
            "AI_API_KEY",
            "AI_BASE_URL",
            "AI_MODEL",
            "AI_TIMEOUT_SECONDS",
            "AI_MAX_TOKENS",
        ):
            env[name] = "disabled" if name == "AI_PROVIDER" else ""
        env["AI_RATE_LIMIT_PER_MINUTE"] = "3"
        env["AI_IP_RATE_LIMIT_PER_MINUTE"] = "4"
        env["BACKEND_TOKEN_SIGNING_KEY"] = "test-e2e-signing-key-with-at-least-32-bytes"
        os.environ["BACKEND_TOKEN_SIGNING_KEY"] = env["BACKEND_TOKEN_SIGNING_KEY"]

        cls.proc = None
        try:
            with runtime_engine.connect() as runtime, cls.direct_engine.connect() as direct:
                runtime_identity = runtime.execute(
                    text("SELECT current_database(), current_user")
                ).one()
                direct_identity = direct.execute(
                    text("SELECT current_database(), current_user")
                ).one()
            if runtime_identity != direct_identity:
                raise RuntimeError(
                    "Runtime and direct PostgreSQL URLs do not target the same database identity."
                )

            with cls.direct_engine.begin() as connection:
                connection.execute(text(f'CREATE SCHEMA "{cls.schema}"'))

            migration = subprocess.run(
                ["uv", "run", "--env-file", ".env", "alembic", "upgrade", "head"],
                cwd=api_root,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            if migration.returncode != 0:
                raise RuntimeError("Alembic failed to prepare the isolated PostgreSQL test schema.")

            port = _free_port()
            cls.base_url = f"http://127.0.0.1:{port}"
            cls.ws_base = f"ws://127.0.0.1:{port}"
            fd, log_name = tempfile.mkstemp(prefix="letspeak-e2e-", suffix=".log")
            os.close(fd)
            cls._log_path = Path(log_name)
            with cls._log_path.open("w", encoding="utf-8") as log_handle:
                cls.proc = subprocess.Popen(
                    [
                        str(api_root / ".venv" / "bin" / "uvicorn"),
                        "app.main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        str(port),
                    ],
                    cwd=api_root,
                    env=env,
                    stdout=log_handle,
                    stderr=subprocess.STDOUT,
                    text=True,
                )

            deadline = time.time() + 25
            while time.time() < deadline:
                if cls.proc.poll() is not None:
                    raise RuntimeError(
                        f"Uvicorn test server exited early:\n{cls._log_path.read_text(encoding='utf-8')}"
                    )
                try:
                    with urllib.request.urlopen(f"{cls.base_url}/health", timeout=1) as response:
                        if response.status == 200:
                            return
                except (urllib.error.URLError, TimeoutError):
                    time.sleep(0.2)
            raise RuntimeError(
                f"Uvicorn test server failed to start:\n{cls._log_path.read_text(encoding='utf-8')}"
            )
        except BaseException:
            if cls.proc is not None:
                cls.proc.terminate()
                cls.proc.wait(timeout=5)
            cls._drop_test_schema()
            runtime_engine.dispose()
            raise
        finally:
            runtime_engine.dispose()

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.proc is not None:
            cls.proc.terminate()
            try:
                cls.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                cls.proc.kill()
        if cls._log_path is not None:
            cls._log_path.unlink(missing_ok=True)
        cls._drop_test_schema()

    @classmethod
    def _drop_test_schema(cls) -> None:
        if not getattr(cls, "schema", "").startswith("letspeak_test_"):
            return
        if not hasattr(cls, "direct_engine"):
            return
        with cls.direct_engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{cls.schema}" CASCADE'))
        cls.direct_engine.dispose()

    def _internal_client(self) -> ApiClient:
        token = sign_backend_token(
            "nextjs-auth",
            audience="letspeak-internal-auth",
            expires_in=120,
            extra_claims={"scope": "internal_auth"},
        )
        return ApiClient(self.base_url, bearer_token=token)

    _signup_counter = 0

    def _signup(self, name: str, email: str, password: str = "TestPass123!") -> tuple[ApiClient, int]:
        type(self)._signup_counter += 1
        ip_suffix = (type(self)._signup_counter % 200) + 10
        internal = self._internal_client()
        status, data = internal.request(
            "POST",
            "/internal/auth/signup",
            {
                "full_name": name,
                "email": email,
                "password": password,
                "client_ip": f"198.51.100.{ip_suffix}",
            },
        )
        self.assertEqual(status, 201, msg=f"Internal user signup failed: {data!r}")
        assert isinstance(data, dict)
        user_id = int(data["id"])  # type: ignore[arg-type]
        jwt_token = sign_backend_token(str(user_id), expires_in=300)
        return ApiClient(self.base_url, bearer_token=jwt_token), user_id

    def test_email_password_google_conflict_explicit_linking_and_rate_limits(self) -> None:
        raw_email = f"  Auth.{time.time_ns()}@Example.COM  "
        norm_email = raw_email.strip().lower()
        anonymous = ApiClient(self.base_url)

        # Internal auth routes and protected endpoints must reject anonymous callers.
        st, _ = anonymous.request("GET", f"/internal/auth/users/by-email?email={norm_email}")
        self.assertEqual(st, 401)
        st, _ = anonymous.request("GET", "/auth/me")
        self.assertEqual(st, 401)
        st, _ = anonymous.request("GET", "/auth/methods")
        self.assertEqual(st, 401)

        # Direct email + password signup stores normalized email and Argon2id hash, sets session cookie.
        pw_client = ApiClient(self.base_url)
        st, created = pw_client.request(
            "POST",
            "/auth/signup",
            {"full_name": "Auth Learner", "email": raw_email, "password": "Password123!"},
        )
        self.assertEqual(st, 201)
        assert isinstance(created, dict)
        self.assertEqual(created["email"], norm_email)
        pw_user_id = int(created["id"])  # type: ignore[arg-type]

        # Session cookie works on /auth/me immediately after signup.
        st, me_cookie = pw_client.request("GET", "/auth/me")
        self.assertEqual(st, 200)
        assert isinstance(me_cookie, dict)
        self.assertEqual(int(me_cookie["id"]), pw_user_id)  # type: ignore[arg-type]

        # Verify password_hash in DB is Argon2id (never plaintext).
        with self.direct_engine.connect() as conn:
            stored_hash = conn.execute(
                text(f'SELECT password_hash FROM "{self.schema}".users WHERE id = :uid'),
                {"uid": pw_user_id},
            ).scalar_one()
        self.assertTrue(str(stored_hash).startswith("$argon2id$"))

        # Duplicate email registration (different casing/whitespace) is rejected with 409.
        st, dup = anonymous.request(
            "POST",
            "/auth/signup",
            {"full_name": "Dup User", "email": norm_email.upper(), "password": "Password123!"},
        )
        self.assertEqual(st, 409)
        assert isinstance(dup, dict)
        self.assertIn("already exists", str(dup["detail"]).lower())

        # Invalid password rejected with 401; case-insensitive login succeeds with 200.
        st, _ = anonymous.request(
            "POST",
            "/auth/login",
            {"email": norm_email.upper(), "password": "WrongPassword!"},
        )
        self.assertEqual(st, 401)
        login_client = ApiClient(self.base_url)
        st, logged = login_client.request(
            "POST",
            "/auth/login",
            {"email": f"  {norm_email.upper()} ", "password": "Password123!"},
        )
        self.assertEqual(st, 200)
        assert isinstance(logged, dict)
        self.assertEqual(int(logged["id"]), pw_user_id)  # type: ignore[arg-type]

        internal = self._internal_client()

        # Google OAuth with unverified email is rejected (403).
        st, _ = internal.request(
            "POST",
            "/internal/auth/oauth/resolve",
            {
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": norm_email,
                "email_verified": False,
                "full_name": "Auth Learner",
            },
        )
        self.assertEqual(st, 403)

        # Google OAuth sharing the same email as an email/password account MUST NOT silently link (409).
        st, conflict = internal.request(
            "POST",
            "/internal/auth/oauth/resolve",
            {
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": norm_email,
                "email_verified": True,
                "full_name": "Auth Learner",
            },
        )
        self.assertEqual(st, 409)
        assert isinstance(conflict, dict)
        self.assertIn("password", str(conflict["detail"]).lower())

        # Explicit linking rejects mismatched Google email (409), succeeds when email matches.
        st, _ = internal.request(
            "POST",
            "/internal/auth/oauth/link",
            {
                "user_id": pw_user_id,
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": "someone.else@example.com",
                "email_verified": True,
            },
        )
        self.assertEqual(st, 409)
        st, linked = internal.request(
            "POST",
            "/internal/auth/oauth/link",
            {
                "user_id": pw_user_id,
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": norm_email,
                "email_verified": True,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(linked, dict)
        self.assertEqual(int(linked["id"]), pw_user_id)  # type: ignore[arg-type]

        # After explicit linking, Google OAuth resolves to the same canonical user ID.
        st, resolved_after_link = internal.request(
            "POST",
            "/internal/auth/oauth/resolve",
            {
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": norm_email,
                "email_verified": True,
                "full_name": "Auth Learner",
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(resolved_after_link, dict)
        self.assertEqual(int(resolved_after_link["id"]), pw_user_id)  # type: ignore[arg-type]

        # Google-first signup creates OAuth-only account; password signup/login conflicts (409) until password added.
        google_email = f"google.only.{time.time_ns()}@example.com"
        st, g_created = internal.request(
            "POST",
            "/internal/auth/oauth/resolve",
            {
                "provider": "google",
                "provider_account_id": f"google-sub-{time.time_ns()}",
                "email": google_email,
                "email_verified": True,
                "full_name": "Google Learner",
                "client_ip": "198.51.100.77",
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(g_created, dict)
        g_user_id = int(g_created["id"])  # type: ignore[arg-type]

        st, _ = anonymous.request(
            "POST",
            "/auth/signup",
            {"full_name": "Google Learner", "email": google_email, "password": "Password123!"},
        )
        self.assertEqual(st, 409)
        st, _ = anonymous.request(
            "POST",
            "/auth/login",
            {"email": google_email, "password": "Password123!"},
        )
        self.assertEqual(st, 409)

        # Google-only user explicitly adds a password via authenticated /auth/password.
        g_authed = ApiClient(self.base_url, bearer_token=sign_backend_token(str(g_user_id), expires_in=300))
        st, methods_before = g_authed.request("GET", "/auth/methods")
        self.assertEqual(st, 200)
        assert isinstance(methods_before, dict)
        self.assertFalse(methods_before["has_password"])
        self.assertEqual(methods_before["providers"], ["google"])

        st, methods_after = g_authed.request(
            "POST",
            "/auth/password",
            {"new_password": "AddedPassword123!"},
        )
        self.assertEqual(st, 200)
        assert isinstance(methods_after, dict)
        self.assertTrue(methods_after["has_password"])

        # Now Google user can log in with email + password too, and changing password requires current_password.
        st, _ = anonymous.request(
            "POST",
            "/auth/login",
            {"email": google_email, "password": "AddedPassword123!"},
        )
        self.assertEqual(st, 200)
        st, _ = g_authed.request(
            "POST",
            "/auth/password",
            {"current_password": "WrongCurrent123!", "new_password": "NewPassword456!"},
        )
        self.assertEqual(st, 401)

        # Rate-limit check on login email attempts (8 per email -> 9th returns 429).
        rl_email = f"ratelimit.{time.time_ns()}@example.com"
        for i in range(8):
            st, _ = internal.request(
                "POST",
                "/internal/auth/credentials/verify",
                {"email": rl_email, "password": "WrongPassword!", "client_ip": f"198.51.101.{i + 1}"},
            )
            self.assertEqual(st, 401)
        st, limited = internal.request(
            "POST",
            "/internal/auth/credentials/verify",
            {"email": rl_email, "password": "WrongPassword!", "client_ip": "198.51.101.99"},
        )
        self.assertEqual(st, 429)
        assert isinstance(limited, dict)
        self.assertEqual(limited.get("code"), "rate_limit_exceeded")

        # Onboarding + profile persistence for pw_client (using JWT)
        owner = ApiClient(self.base_url, bearer_token=sign_backend_token(str(pw_user_id), expires_in=300))
        st, me_before = owner.request("GET", "/auth/me")
        self.assertEqual(st, 200)
        assert isinstance(me_before, dict)
        self.assertFalse(me_before["onboarding_completed"])

        status, profile = owner.request(
            "PATCH",
            "/users/me/profile",
            {"bio": "PostgreSQL profile survives login.", "complete_onboarding": True},
        )
        self.assertEqual(status, 200)
        assert isinstance(profile, dict)
        self.assertEqual(profile["bio"], "PostgreSQL profile survives login.")
        self.assertTrue(profile["onboarding_completed"])

        # Forged / invalid Bearer token rejected with 401.
        forged = ApiClient(self.base_url, bearer_token="invalid.jwt.token")
        st, _ = forged.request("GET", "/auth/me")
        self.assertEqual(st, 401)

        # Returning Google user resolves same user with onboarding_completed=True.
        st, returning = internal.request(
            "POST",
            "/internal/auth/oauth/resolve",
            {
                "provider": "google",
                "provider_account_id": "google-sub-pw-1",
                "email": norm_email,
                "email_verified": True,
                "full_name": "Auth Learner",
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(returning, dict)
        self.assertEqual(int(returning["id"]), pw_user_id)  # type: ignore[arg-type]
        self.assertTrue(returning["onboarding_completed"])

    def test_versioned_health_and_assistant_configuration_errors(self) -> None:
        anonymous = ApiClient(self.base_url)
        status_code, health = anonymous.request("GET", "/api/v1/health")
        self.assertEqual(status_code, 200)
        self.assertEqual(health, {"status": "ok"})

        preflight = urllib.request.Request(
            f"{self.base_url}/api/v1/health",
            method="OPTIONS",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )
        with urllib.request.urlopen(preflight, timeout=3) as response:
            self.assertEqual(
                response.headers.get("access-control-allow-origin"), "http://localhost:3000"
            )
            self.assertEqual(response.headers.get("access-control-allow-credentials"), "true")

        status_code, assistant_status = anonymous.request("GET", "/api/v1/assistant/status")
        self.assertEqual(status_code, 200)
        self.assertEqual(assistant_status, {"configured": False})

        status_code, _ = anonymous.request(
            "POST", "/api/v1/assistant/chat", {"message": "Help me practice English."}
        )
        self.assertEqual(status_code, 401)

        user, _ = self._signup("Assistant Learner", f"assistant.{time.time_ns()}@example.com")
        status_code, _ = user.request("POST", "/api/v1/assistant/chat", {"message": "   "})
        self.assertEqual(status_code, 422)
        too_much_history = {
            "message": "Practice English",
            "history": [{"role": "user", "content": "x" * 4000}] * 4,
        }
        status_code, _ = user.request("POST", "/api/v1/assistant/chat", too_much_history)
        self.assertEqual(status_code, 422)
        status_code, response = user.request(
            "POST", "/api/v1/assistant/chat", {"message": "Help me practice English."}
        )
        self.assertEqual(status_code, 503)
        assert isinstance(response, dict)
        self.assertIn("not configured", str(response.get("detail", "")))

    def test_solo_session_and_progress(self) -> None:
        c1, _ = self._signup("Solo Speaker", f"solo.{time.time_ns()}@example.com")
        st, saved = c1.request(
            "POST",
            "/sessions/solo",
            {
                "topic_id": "technology-0",
                "topic_label": "Client supplied label",
                "topic_category": "Client supplied category",
                "topic_prompt": "Client supplied prompt",
                "duration_seconds": 125,
                "used_camera": True,
                "used_mic": True,
            },
        )
        self.assertEqual(st, 201)
        assert isinstance(saved, dict)
        self.assertEqual(saved["topic_label"], "Artificial Intelligence")
        self.assertEqual(saved["topic_category"], "Technology")
        st, _ = c1.request(
            "POST",
            "/sessions/solo",
            {
                "topic_id": "forged-topic",
                "topic_label": "Forged",
                "topic_category": "Technology",
                "duration_seconds": 125,
            },
        )
        self.assertEqual(st, 422)
        st, prog = c1.request("GET", "/sessions/progress")
        self.assertEqual(st, 200)
        assert isinstance(prog, dict)
        self.assertEqual(prog["total_sessions"], 1)
        self.assertEqual(prog["total_minutes"], 2)
        self.assertEqual(prog["topics_explored"], 1)

    def test_user_profile_defaults_updates_validation_and_isolation(self) -> None:
        ts = time.time_ns()
        owner, _ = self._signup("Profile Owner", f"profile.{ts}@example.com")
        other, _ = self._signup("Other User", f"other.{ts}@example.com")
        anonymous = ApiClient(self.base_url)

        status, _ = anonymous.request("GET", "/users/me/profile")
        self.assertEqual(status, 401)

        status, defaults = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(defaults, dict)
        self.assertEqual(defaults["interests"], ["Technology", "Travel", "Lifestyle"])
        self.assertEqual(defaults["speaking_goals"], ["Build speaking confidence"])
        self.assertEqual(defaults["preferred_duration"], 15)

        changes: dict[str, object] = {
            "full_name": " Updated Name ",
            "bio": "  Practicing every day.  ",
            "proficiency": "Advanced (C1–C2)",
            "speaking_goals": ["Think faster in English", "Travel & cultural exchange"],
            "interests": ["Science", "Business"],
            "preferred_duration": 30,
            "notify_session_reminders": False,
            "notify_partner_messages": True,
            "notify_weekly_summary": True,
            "privacy_show_online_status": False,
            "privacy_share_proficiency": False,
        }
        status, updated = owner.request("PATCH", "/users/me/profile", changes)
        self.assertEqual(status, 200)
        assert isinstance(updated, dict)
        self.assertEqual(updated["full_name"], "Updated Name")
        self.assertEqual(updated["bio"], "Practicing every day.")
        self.assertEqual(updated["interests"], ["Science", "Business"])
        self.assertEqual(updated["speaking_goals"], changes["speaking_goals"])
        self.assertFalse(updated["privacy_share_proficiency"])

        status, _ = owner.request("PATCH", "/users/me/profile", {"speaking_goals": []})
        self.assertEqual(status, 200)
        status, empty_goals = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(empty_goals, dict)
        self.assertEqual(empty_goals["speaking_goals"], [])

        for invalid in (
            {"full_name": " "},
            {"bio": "x" * 281},
            {"proficiency": "Fluent-ish"},
            {"interests": []},
            {"interests": ["Science", "Unknown"]},
            {"preferred_duration": 12},
            {"speaking_goals": ["Invented goal"]},
            {"privacy_share_proficiency": None},
        ):
            status, _ = owner.request("PATCH", "/users/me/profile", invalid)
            self.assertEqual(status, 422, msg=f"Expected 422 for {invalid!r}")

        status, _ = owner.request(
            "PATCH", "/users/me/profile", {"bio": "must not persist", "interests": []}
        )
        self.assertEqual(status, 422)
        status, after_invalid = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(after_invalid, dict)
        self.assertEqual(after_invalid["bio"], "Practicing every day.")

        status, other_profile = other.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(other_profile, dict)
        self.assertEqual(other_profile["full_name"], "Other User")
        self.assertNotEqual(other_profile["interests"], ["Science", "Business"])

    def test_rooms_capacity_invites_and_shared_wheel(self) -> None:
        ts = time.time_ns()
        u1, _ = self._signup("Host One", f"r1.{ts}@example.com")
        u2, u2_id = self._signup("Friend Two", f"r2.{ts}@example.com")
        u3, _ = self._signup("Friend Three", f"r3.{ts}@example.com")
        u4, _ = self._signup("Friend Four", f"r4.{ts}@example.com")
        u5, _ = self._signup("Friend Five", f"r5.{ts}@example.com")

        st, room = u1.request("POST", "/rooms", {"name": "Evening Chat"})
        self.assertEqual(st, 201)
        assert isinstance(room, dict)
        public_id = str(room["public_id"])
        invite_token = str(room["invite_token"])
        self.assertEqual(room["max_participants"], 4)

        # Invalid invite -> 404
        st, _ = u2.request("GET", "/rooms/invite/nonexistent-token")
        self.assertEqual(st, 404)

        # Unauthorized member -> 403
        st, _ = u5.request("GET", f"/rooms/{public_id}")
        self.assertEqual(st, 403)

        # Cannot spin wheel before meeting starts -> 409
        u1.request("POST", f"/rooms/{public_id}/enter")
        st, _ = u1.request("POST", f"/rooms/{public_id}/spin", {})
        self.assertEqual(st, 409)

        # Join 2nd, 3rd, 4th participants
        for client in (u2, u3, u4):
            st, _ = client.request("POST", f"/rooms/invite/{invite_token}/join")
            self.assertEqual(st, 200)
            st, _ = client.request("POST", f"/rooms/{public_id}/enter")
            self.assertEqual(st, 200)

        # 5th participant preview shows full & join returns 409
        st, preview = u5.request("GET", f"/rooms/invite/{invite_token}")
        self.assertEqual(st, 200)
        assert isinstance(preview, dict)
        self.assertFalse(preview["can_join"])
        self.assertEqual(preview["participant_count"], 4)

        st, _ = u5.request("POST", f"/rooms/invite/{invite_token}/join")
        self.assertEqual(st, 409)

        # Non-creator cannot start -> 403
        st, _ = u2.request("POST", f"/rooms/{public_id}/start")
        self.assertEqual(st, 403)

        # Real-time WS test for u1 & u2 + synchronized wheel + concurrent spin guard
        async def ws_flow() -> None:
            async with (
                websockets.connect(
                    f"{self.ws_base}/ws/rooms/{public_id}?token={u1.bearer_token}",
                ) as ws1,
                websockets.connect(
                    f"{self.ws_base}/ws/rooms/{public_id}?token={u2.bearer_token}",
                ) as ws2,
            ):
                # Drain initial snapshots/peer_joined
                snap1 = json.loads(await asyncio.wait_for(ws1.recv(), timeout=3))
                self.assertEqual(snap1["type"], "room_snapshot")
                # Start meeting as creator
                st_start, _ = u1.request("POST", f"/rooms/{public_id}/start")
                self.assertEqual(st_start, 200)

                async def next_of_type(
                    ws: websockets.ClientConnection, target: str
                ) -> dict[str, object]:
                    for _ in range(8):
                        msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=3))
                        if msg.get("type") == target:
                            return msg
                    raise AssertionError(f"Did not receive {target}")

                await next_of_type(ws1, "room_started")
                await next_of_type(ws2, "room_started")

                # Spin shared wheel
                st_spin, spin_res = u1.request(
                    "POST", f"/rooms/{public_id}/spin", {"categories": ["Technology", "Travel"]}
                )
                self.assertEqual(st_spin, 200)
                assert isinstance(spin_res, dict)

                ev1 = await next_of_type(ws1, "wheel_spin_started")
                ev2 = await next_of_type(ws2, "wheel_spin_started")
                self.assertEqual(ev1["selected_topic"], ev2["selected_topic"])
                self.assertEqual(ev1["selected_topic"], spin_res["selected_topic"])

                # Concurrent spin rejected -> 409
                st_conc, _ = u2.request("POST", f"/rooms/{public_id}/spin", {})
                self.assertEqual(st_conc, 409)

                # WebRTC offer relay from u1 to u2
                await ws1.send(
                    json.dumps(
                        {
                            "type": "rtc_offer",
                            "to_user_id": u2_id,
                            "sdp": {"type": "offer", "sdp": "v=0"},
                        }
                    )
                )
                offer_msg = await next_of_type(ws2, "rtc_offer")
                self.assertEqual(offer_msg["sdp"], {"type": "offer", "sdp": "v=0"})

        asyncio.run(ws_flow())

        # u2 leaves -> u5 can join (capacity freed)
        st, _ = u2.request("POST", f"/rooms/{public_id}/leave")
        self.assertEqual(st, 204)
        st, _ = u5.request("POST", f"/rooms/invite/{invite_token}/join")
        self.assertEqual(st, 200)

        # Creator ends room -> invite returns 410
        st, ended = u1.request("POST", f"/rooms/{public_id}/end")
        self.assertEqual(st, 200)
        assert isinstance(ended, dict)
        self.assertEqual(ended["status"], "ended")
        st, _ = u2.request("GET", f"/rooms/invite/{invite_token}")
        self.assertEqual(st, 410)

    def test_speak_and_match_rules(self) -> None:
        ts = time.time_ns()
        u1, u1_id = self._signup("Match One", f"m1.{ts}@example.com")
        u2, u2_id = self._signup("Match Two", f"m2.{ts}@example.com")
        u3, u3_id = self._signup("Blocked User", f"m3.{ts}@example.com")

        st, _ = u1.request("PATCH", "/users/me/profile", {"privacy_share_proficiency": False})
        self.assertEqual(st, 200)

        # u1 blocks u3
        st, _ = u1.request("POST", "/matching/block", {"blocked_user_id": u3_id})
        self.assertEqual(st, 204)

        # u1 starts matching
        st, s1 = u1.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Intermediate (B1–B2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s1, dict)
        self.assertEqual(s1["status"], "searching")
        self.assertIsNotNone(s1["selected_topic"])

        # Blocked u3 starts matching with same interest -> must NOT match u1
        st, s3 = u3.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Intermediate (B1–B2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s3, dict)
        self.assertEqual(s3["status"], "searching")
        st, _ = u3.request("POST", "/matching/cancel")
        self.assertEqual(st, 204)

        # u2 starts matching -> matches u1, both get exact same topic
        st, s2 = u2.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Intermediate (B1–B2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s2, dict)
        self.assertEqual(s2["status"], "matched")
        match_obj = s2["match"]
        assert isinstance(match_obj, dict)
        match_id = str(match_obj["match_id"])
        partner = match_obj["partner"]
        assert isinstance(partner, dict)
        self.assertEqual(partner["user_id"], u1_id)
        self.assertEqual(partner["proficiency"], "Prefer not to say")

        st, s1_poll = u1.request("GET", "/matching/status")
        self.assertEqual(st, 200)
        assert isinstance(s1_poll, dict)
        self.assertEqual(s1_poll["status"], "matched")
        self.assertEqual(s1_poll["match"]["topic"], match_obj["topic"])  # type: ignore[index]

        # End match cleanly
        st, ended = u1.request("POST", f"/matching/matches/{match_id}/end")
        self.assertEqual(st, 200)
        assert isinstance(ended, dict)
        self.assertEqual(ended["status"], "ended")

        st, s1_again = u1.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Advanced (C1–C2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s1_again, dict)
        self.assertEqual(s1_again["status"], "searching")
        st, s2_again = u2.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Intermediate (B1–B2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s2_again, dict)
        match_again = s2_again["match"]
        assert isinstance(match_again, dict)
        partner_again = match_again["partner"]
        assert isinstance(partner_again, dict)
        self.assertEqual(partner_again["proficiency"], "Prefer not to say")

        match_again_id = str(match_again["match_id"])

        async def block_active_call() -> None:
            async with (
                websockets.connect(
                    f"{self.ws_base}/ws/matches/{match_again_id}?token={u1.bearer_token}",
                ) as ws1,
                websockets.connect(
                    f"{self.ws_base}/ws/matches/{match_again_id}?token={u2.bearer_token}",
                ) as ws2,
            ):

                async def next_of_type(
                    ws: websockets.ClientConnection, target: str
                ) -> dict[str, object]:
                    for _ in range(8):
                        event = json.loads(await asyncio.wait_for(ws.recv(), timeout=3))
                        if event.get("type") == target:
                            return event
                    raise AssertionError(f"Did not receive {target}")

                await asyncio.gather(
                    next_of_type(ws1, "match_snapshot"),
                    next_of_type(ws2, "match_snapshot"),
                )
                block_status, _ = u1.request("POST", "/matching/block", {"blocked_user_id": u2_id})
                self.assertEqual(block_status, 204)
                ended_events = await asyncio.gather(
                    next_of_type(ws1, "match_ended"),
                    next_of_type(ws2, "match_ended"),
                )
                self.assertTrue(all(event.get("reason") == "blocked" for event in ended_events))

        asyncio.run(block_active_call())
        for client in (u1, u2):
            st, history = client.request("GET", "/sessions/progress")
            self.assertEqual(st, 200)
            assert isinstance(history, dict)
            self.assertEqual(history["total_sessions"], 2)

    def test_distributed_rate_limits_on_endpoints(self) -> None:
        ts = time.time_ns()
        u1, _ = self._signup("Rate Limit One", f"rl1.{ts}@example.com")
        u2, _ = self._signup("Rate Limit Two", f"rl2.{ts}@example.com")

        # Room creation short limit is 5 per 10 minutes per user.
        for i in range(5):
            st, _ = u1.request("POST", "/rooms", {"name": f"Room {i}"})
            self.assertEqual(st, 201)
        st, limited = u1.request("POST", "/rooms", {"name": "Room 6"})
        self.assertEqual(st, 429)
        assert isinstance(limited, dict)
        self.assertEqual(limited.get("code"), "rate_limit_exceeded")

        # User 2 is completely isolated from User 1's rate limit.
        st, r2 = u2.request("POST", "/rooms", {"name": "User 2 Room"})
        self.assertEqual(st, 201)
        assert isinstance(r2, dict)

        # AI chat minute limit is configured to 3 per user and 4 per IP in test env.
        seconds_into_minute = time.time() % 60
        if seconds_into_minute > 35:
            time.sleep(60 - seconds_into_minute + 0.5)
        for i in range(3):
            st, _ = u1.request("POST", "/api/v1/assistant/chat", {"message": f"Hello {i}"})
            self.assertEqual(st, 503)
        st, ai_limited = u1.request("POST", "/api/v1/assistant/chat", {"message": "Hello 4"})
        self.assertEqual(st, 429)
        assert isinstance(ai_limited, dict)
        self.assertEqual(ai_limited.get("code"), "rate_limit_exceeded")

        # User 2 from the same IP has 1 remaining IP slot (4th on IP), then hits per-IP 429.
        st, _ = u2.request("POST", "/api/v1/assistant/chat", {"message": "User 2 first"})
        self.assertEqual(st, 503)
        st, ip_limited = u2.request("POST", "/api/v1/assistant/chat", {"message": "User 2 second"})
        self.assertEqual(st, 429)
        assert isinstance(ip_limited, dict)
        self.assertEqual(ip_limited.get("code"), "rate_limit_exceeded")


if __name__ == "__main__":
    unittest.main()
