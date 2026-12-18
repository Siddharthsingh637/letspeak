"""Unit tests for Argon2id password security, rate limiting, AI controls, proxy IP, and JWT auth."""

import asyncio
import os
import time
import unittest
from unittest.mock import patch

import httpx
from fastapi import FastAPI, HTTPException
from fastapi import Request as FastApiRequest
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.auth import _normalize_email, _validate_password
from app.core.rate_limit import (
    POLICY_AI_MINUTE,
    RateLimitExceededError,
    RateLimitPolicy,
    check_rate_limit,
    enforce_rate_limit,
    get_client_ip,
    reset_memory_rate_limits,
)
from app.core.security import (
    UserOut,
    get_current_user,
    get_optional_current_user,
    hash_password,
    sign_backend_token,
    verify_backend_token,
    verify_password,
)
from app.modules.assistant.provider import (
    AssistantRateLimitError,
    AssistantTimeoutError,
)
from app.modules.assistant.router import router as assistant_router
from app.modules.assistant.schemas import ChatRequest
from app.modules.assistant.service import chat
from app.modules.assistant.usage import (
    acquire_ai_lease,
    check_daily_ai_budget,
    get_daily_ai_usage,
    record_ai_usage,
    release_ai_lease,
    reset_memory_ai_usage,
)


def _fake_request(client_host: str, headers: dict[str, str] | None = None) -> Request:
    raw_headers = [
        (k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in (headers or {}).items()
    ]
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/",
        "headers": raw_headers,
        "client": (client_host, 12345),
    }
    return Request(scope)


class SecurityAndRateLimitTests(unittest.TestCase):
    def setUp(self) -> None:
        reset_memory_rate_limits()
        reset_memory_ai_usage()

    def test_argon2id_hashing_verification_and_input_validation(self) -> None:
        hashed = hash_password("StrongPass123!")
        self.assertTrue(hashed.startswith("$argon2id$"))
        self.assertNotIn("StrongPass123!", hashed)

        ok, needs_rehash = verify_password("StrongPass123!", hashed)
        self.assertTrue(ok)
        self.assertFalse(needs_rehash)

        bad_ok, _ = verify_password("WrongPass123!", hashed)
        self.assertFalse(bad_ok)

        invalid_ok, _ = verify_password("StrongPass123!", "not-a-valid-hash")
        self.assertFalse(invalid_ok)

        self.assertEqual(_normalize_email("  Alice.Example@EXAMPLE.COM "), "alice.example@example.com")
        with self.assertRaises(ValueError):
            _normalize_email("not-an-email")

        with self.assertRaises(ValueError):
            _validate_password("short")
        with self.assertRaises(ValueError):
            _validate_password("        ")
        with self.assertRaises(ValueError):
            _validate_password("alice@example.com", email="alice@example.com")

    def test_rate_limit_enforces_and_isolates_subjects(self) -> None:
        with patch.dict(os.environ, {"RATE_LIMIT_BACKEND": "memory"}, clear=False):
            policy = RateLimitPolicy("test_policy", limit=2, window_seconds=60)
            now = 1_765_000_020

            d1 = check_rate_limit(policy, "user:1", now=now)
            d2 = check_rate_limit(policy, "user:1", now=now)
            d3 = check_rate_limit(policy, "user:1", now=now)
            self.assertTrue(d1.allowed)
            self.assertEqual(d1.remaining, 1)
            self.assertTrue(d2.allowed)
            self.assertEqual(d2.remaining, 0)
            self.assertFalse(d3.allowed)
            self.assertGreaterEqual(d3.retry_after, 1)

            # Different user is isolated.
            other = check_rate_limit(policy, "user:2", now=now)
            self.assertTrue(other.allowed)
            self.assertEqual(other.remaining, 1)

            # Window rollover resets count.
            next_window = check_rate_limit(policy, "user:1", now=now + 60)
            self.assertTrue(next_window.allowed)

            with self.assertRaises(RateLimitExceededError) as exc:
                enforce_rate_limit(POLICY_AI_MINUTE, "user:99")
                for _ in range(POLICY_AI_MINUTE.limit):
                    enforce_rate_limit(POLICY_AI_MINUTE, "user:99")
            self.assertEqual(exc.exception.decision.limit, POLICY_AI_MINUTE.limit)

    def test_proxy_headers_only_trusted_when_configured(self) -> None:
        req = _fake_request("203.0.113.10", {"x-forwarded-for": "198.51.100.7"})
        with patch.dict(os.environ, {"TRUST_PROXY_HEADERS": "false"}, clear=False):
            self.assertEqual(get_client_ip(req), "203.0.113.10")

        trusted_req = _fake_request("10.0.0.5", {"x-forwarded-for": "198.51.100.7, 10.0.0.5"})
        with patch.dict(
            os.environ,
            {"TRUST_PROXY_HEADERS": "true", "TRUSTED_PROXY_CIDRS": "10.0.0.0/8"},
            clear=False,
        ):
            self.assertEqual(get_client_ip(trusted_req), "198.51.100.7")

        # Spoofed XFF from untrusted direct client must be ignored even if TRUST_PROXY_HEADERS=true
        spoofed_req = _fake_request("203.0.113.55", {"x-forwarded-for": "1.2.3.4"})
        with patch.dict(
            os.environ,
            {"TRUST_PROXY_HEADERS": "true", "TRUSTED_PROXY_CIDRS": "10.0.0.0/8"},
            clear=False,
        ):
            self.assertEqual(get_client_ip(spoofed_req), "203.0.113.55")

        # Empty TRUSTED_PROXY_CIDRS must fail closed outside Vercel runtime.
        empty_cidrs_req = _fake_request(
            "203.0.113.55",
            {"x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": "5.6.7.8"},
        )
        with patch.dict(
            os.environ,
            {"TRUST_PROXY_HEADERS": "true", "TRUSTED_PROXY_CIDRS": "", "VERCEL": ""},
            clear=False,
        ):
            self.assertEqual(get_client_ip(empty_cidrs_req), "203.0.113.55")

        # Spoofed x-vercel-forwarded-for must be ignored on non-Vercel trusted proxies.
        non_vercel_req = _fake_request(
            "10.0.0.5",
            {"x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": "198.51.100.9, 10.0.0.5"},
        )
        with patch.dict(
            os.environ,
            {"TRUST_PROXY_HEADERS": "true", "TRUSTED_PROXY_CIDRS": "10.0.0.0/8", "VERCEL": ""},
            clear=False,
        ):
            self.assertEqual(get_client_ip(non_vercel_req), "198.51.100.9")

        # On Vercel runtime, x-vercel-forwarded-for is trusted.
        vercel_req = _fake_request(
            "10.0.0.5",
            {"x-vercel-forwarded-for": "198.51.100.42", "x-forwarded-for": "1.2.3.4"},
        )
        with patch.dict(
            os.environ,
            {"TRUST_PROXY_HEADERS": "true", "TRUSTED_PROXY_CIDRS": "", "VERCEL": "1"},
            clear=False,
        ):
            self.assertEqual(get_client_ip(vercel_req), "198.51.100.42")

    def test_backend_jwt_validation_rejects_tampered_or_expired(self) -> None:
        with patch.dict(
            os.environ,
            {
                "BACKEND_TOKEN_SIGNING_KEY": "test-signing-key-with-plenty-of-length-123456",
                "BACKEND_TOKEN_ISSUER": "letspeak",
                "BACKEND_TOKEN_AUDIENCE": "letspeak-api",
            },
            clear=False,
        ):
            token = sign_backend_token("42", expires_in=60)
            claims = verify_backend_token(token)
            self.assertEqual(claims["sub"], "42")

            # Tamper payload
            h, p, s = token.split(".")
            tampered = f"{h}.{p[:-2]}AA.{s}"
            with self.assertRaises(HTTPException) as ctx:
                verify_backend_token(tampered)
            self.assertEqual(ctx.exception.status_code, 401)

            # Wrong audience
            wrong_aud = sign_backend_token("42", audience="other-api", expires_in=60)
            with self.assertRaises(HTTPException) as ctx_aud:
                verify_backend_token(wrong_aud)
            self.assertEqual(ctx_aud.exception.status_code, 401)

            # Expired token
            expired = sign_backend_token("42", expires_in=1)
            with (
                patch("app.core.security.time.time", return_value=time.time() + 120),
                self.assertRaises(HTTPException) as ctx_exp,
            ):
                verify_backend_token(expired)
            self.assertEqual(ctx_exp.exception.status_code, 401)

    def test_ai_concurrency_and_daily_token_limits(self) -> None:
        with patch.dict(
            os.environ,
            {
                "RATE_LIMIT_BACKEND": "memory",
                "AI_MAX_CONCURRENT_REQUESTS": "2",
                "AI_DAILY_REQUEST_LIMIT": "3",
                "AI_DAILY_TOKEN_LIMIT": "100",
            },
            clear=False,
        ):
            l1 = acquire_ai_lease(101)
            l2 = acquire_ai_lease(101)
            with self.assertRaises(RateLimitExceededError):
                acquire_ai_lease(101)
            release_ai_lease(l1)
            release_ai_lease(l2)

            # Different user is unaffected
            l_other = acquire_ai_lease(202)
            release_ai_lease(l_other)

            check_daily_ai_budget(101, 20)
            record_ai_usage(101, prompt_tokens=40, completion_tokens=50, total_tokens=90)
            usage = get_daily_ai_usage(101)
            self.assertEqual(usage["requests_today"], 1)
            self.assertEqual(usage["tokens_today"], 90)
            with self.assertRaises(RateLimitExceededError):
                check_daily_ai_budget(101, 20)  # 90 + 20 > 100

    def test_assistant_service_records_provider_usage_and_releases_lease(self) -> None:
        transport = httpx.MockTransport(
            lambda _req: httpx.Response(
                200,
                json={
                    "choices": [{"message": {"content": "Great phrasing!"}}],
                    "usage": {"prompt_tokens": 18, "completion_tokens": 7, "total_tokens": 25},
                },
            )
        )
        real_async_client = httpx.AsyncClient

        def mock_client(**kwargs: object) -> httpx.AsyncClient:
            return real_async_client(transport=transport, **kwargs)

        with (
            patch.dict(
                os.environ,
                {
                    "RATE_LIMIT_BACKEND": "memory",
                    "AI_PROVIDER": "openrouter",
                    "AI_API_KEY": "secret-key",
                    "AI_BASE_URL": "https://openrouter.ai/api/v1",
                    "AI_MODEL": "openrouter/free",
                    "AI_DAILY_TOKEN_LIMIT": "205",
                },
                clear=False,
            ),
            patch("app.modules.assistant.provider.httpx.AsyncClient", side_effect=mock_client),
        ):
            res = asyncio.run(chat(500, ChatRequest(message="How is this sentence?")))
            self.assertEqual(res.reply, "Great phrasing!")
            # 25 tokens recorded; next call (~195 input tokens) exceeds 205
            with self.assertRaises(RateLimitExceededError):
                check_daily_ai_budget(500, 195)
            # Lease was released in finally so user can acquire again if budget allowed
            lease = acquire_ai_lease(500)
            release_ai_lease(lease)

    def test_assistant_service_maps_provider_429_timeout_and_releases_lease(self) -> None:
        real_async_client = httpx.AsyncClient

        def mock_rate_limit_client(**kwargs: object) -> httpx.AsyncClient:
            transport = httpx.MockTransport(
                lambda _req: httpx.Response(429, headers={"Retry-After": "12"}, text="rate limited")
            )
            return real_async_client(transport=transport, **kwargs)

        def mock_timeout_client(**kwargs: object) -> httpx.AsyncClient:
            def raise_timeout(_req: httpx.Request) -> httpx.Response:
                raise httpx.ReadTimeout("timed out")

            return real_async_client(transport=httpx.MockTransport(raise_timeout), **kwargs)

        with patch.dict(
            os.environ,
            {
                "RATE_LIMIT_BACKEND": "memory",
                "AI_PROVIDER": "openrouter",
                "OPENROUTER_API_KEY": "secret-openrouter-key",
                "AI_MODEL": "openrouter/free",
                "AI_MAX_CONCURRENT_REQUESTS": "1",
            },
            clear=False,
        ):
            with patch(
                "app.modules.assistant.provider.httpx.AsyncClient",
                side_effect=mock_rate_limit_client,
            ):
                with self.assertRaises(AssistantRateLimitError) as rl_exc:
                    asyncio.run(chat(501, ChatRequest(message="Hello")))
                self.assertEqual(rl_exc.exception.retry_after, 12)
                self.assertNotIn("secret-openrouter-key", str(rl_exc.exception))

            with (
                patch(
                    "app.modules.assistant.provider.httpx.AsyncClient",
                    side_effect=mock_timeout_client,
                ),
                self.assertRaises(AssistantTimeoutError),
            ):
                asyncio.run(chat(501, ChatRequest(message="Hello")))

            # Lease must be released even after upstream errors
            lease = acquire_ai_lease(501)
            release_ai_lease(lease)

    def test_assistant_router_enforces_per_user_and_per_ip_limits(self) -> None:
        test_app = FastAPI()

        @test_app.exception_handler(RateLimitExceededError)
        async def _rl_handler(_req: FastApiRequest, exc: RateLimitExceededError) -> JSONResponse:
            return JSONResponse(
                status_code=429,
                content={"detail": exc.detail, "code": "rate_limit_exceeded"},
                headers={"Retry-After": str(exc.decision.retry_after)},
            )

        test_app.include_router(assistant_router)
        active_user = {"id": 1}

        def override_user() -> UserOut:
            return UserOut(
                id=active_user["id"],
                full_name="Test Learner",
                email=f"u{active_user['id']}@example.com",
                onboarding_completed=True,
            )

        test_app.dependency_overrides[get_current_user] = override_user
        test_app.dependency_overrides[get_optional_current_user] = override_user
        client = TestClient(test_app)

        real_async_client = httpx.AsyncClient

        def mock_ok_client(**kwargs: object) -> httpx.AsyncClient:
            transport = httpx.MockTransport(
                lambda _req: httpx.Response(
                    200,
                    json={
                        "choices": [{"message": {"content": "Try saying it this way."}}],
                        "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
                    },
                )
            )
            return real_async_client(transport=transport, **kwargs)

        with (
            patch.dict(
                os.environ,
                {
                    "RATE_LIMIT_BACKEND": "memory",
                    "AI_PROVIDER": "openrouter",
                    "AI_API_KEY": "secret-key",
                    "AI_BASE_URL": "https://openrouter.ai/api/v1",
                    "AI_MODEL": "openrouter/free",
                    "AI_RATE_LIMIT_PER_MINUTE": "2",
                    "AI_IP_RATE_LIMIT_PER_MINUTE": "3",
                },
                clear=False,
            ),
            patch("app.modules.assistant.provider.httpx.AsyncClient", side_effect=mock_ok_client),
        ):
            # User 1 makes 2 allowed calls; 3rd hits per-user minute limit (429).
            r1 = client.post("/api/v1/assistant/chat", json={"message": "One"})
            r2 = client.post("/api/v1/assistant/chat", json={"message": "Two"})
            r3 = client.post("/api/v1/assistant/chat", json={"message": "Three"})
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(r3.status_code, 429)

            # Usage endpoint reflects the 2 completed requests and 30 tokens.
            usage_res = client.get("/api/v1/assistant/usage")
            self.assertEqual(usage_res.status_code, 200)
            self.assertEqual(usage_res.json()["requests_today"], 2)
            self.assertEqual(usage_res.json()["tokens_today"], 30)

            # Switch to User 2 from the SAME IP: 1st request allowed (3rd on IP), 2nd hits per-IP limit (429).
            active_user["id"] = 2
            r4 = client.post("/api/v1/assistant/chat", json={"message": "Four"})
            r5 = client.post("/api/v1/assistant/chat", json={"message": "Five"})
            self.assertEqual(r4.status_code, 200)
            self.assertEqual(r5.status_code, 429)

            # Unauthenticated check without dependency overrides rejects with 401.
            test_app.dependency_overrides.clear()
            unauth = client.get("/api/v1/assistant/usage")
            self.assertEqual(unauth.status_code, 401)


if __name__ == "__main__":
    unittest.main()
