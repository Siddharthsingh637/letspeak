"""Deterministic tests for the OpenAI-compatible assistant transport."""

import json
import os
import unittest
from unittest.mock import patch

import httpx

from app.core.config import assistant_settings
from app.modules.assistant.provider import AssistantUnavailableError, _request_completion
from app.modules.assistant.schemas import HistoryMessage


class AssistantProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_openrouter_request_and_reply_parsing(self) -> None:
        requests: list[httpx.Request] = []

        def respond(request: httpx.Request) -> httpx.Response:
            requests.append(request)
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": "A natural alternative is…"}}]},
            )

        real_async_client = httpx.AsyncClient
        transport = httpx.MockTransport(respond)

        def mock_async_client(**kwargs: object) -> httpx.AsyncClient:
            return real_async_client(transport=transport, **kwargs)

        with (
            patch.dict(
                os.environ,
                {
                    "AI_PROVIDER": "openrouter",
                    "AI_API_KEY": "test-only-key",
                    "AI_BASE_URL": "https://openrouter.ai/api/v1",
                    "AI_MODEL": "openrouter/free",
                    "AI_TIMEOUT_SECONDS": "10",
                    "AI_MAX_TOKENS": "250",
                },
                clear=True,
            ),
            patch(
                "app.modules.assistant.provider.httpx.AsyncClient",
                side_effect=mock_async_client,
            ),
        ):
            settings = assistant_settings()
            self.assertIsNotNone(settings)
            assert settings is not None
            reply = await _request_completion(
                settings,
                "How can I say this naturally?",
                [HistoryMessage(role="user", content="I like travel.")],
            )

        self.assertEqual(reply, "A natural alternative is…")
        self.assertEqual(len(requests), 1)
        request = requests[0]
        self.assertEqual(request.url.path, "/api/v1/chat/completions")
        self.assertEqual(request.headers["authorization"], "Bearer test-only-key")
        self.assertNotIn("test-only-key", request.url.query.decode())
        request_body = json.loads(request.content.decode("utf-8"))
        self.assertEqual(request_body["model"], "openrouter/free")

    async def test_provider_failure_is_sanitized(self) -> None:
        transport = httpx.MockTransport(
            lambda _request: httpx.Response(502, text="upstream private diagnostic")
        )
        real_async_client = httpx.AsyncClient

        def mock_async_client(**kwargs: object) -> httpx.AsyncClient:
            return real_async_client(transport=transport, **kwargs)

        with (
            patch.dict(
                os.environ,
                {
                    "AI_PROVIDER": "openai_compatible",
                    "AI_API_KEY": "test-only-key",
                    "AI_BASE_URL": "https://provider.example/v1",
                    "AI_MODEL": "test-model",
                },
                clear=True,
            ),
            patch(
                "app.modules.assistant.provider.httpx.AsyncClient",
                side_effect=mock_async_client,
            ),
        ):
            settings = assistant_settings()
            self.assertIsNotNone(settings)
            assert settings is not None
            with self.assertRaises(AssistantUnavailableError) as raised:
                await _request_completion(settings, "Help me practice.", [])

        self.assertIn("temporarily unavailable", str(raised.exception))
        self.assertNotIn("upstream private diagnostic", str(raised.exception))
        self.assertNotIn("test-only-key", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
