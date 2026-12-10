"""Environment-backed application settings used by API infrastructure."""

import os
from dataclasses import dataclass, field
from urllib.parse import urlparse


@dataclass(frozen=True)
class AssistantSettings:
    provider: str
    api_key: str = field(repr=False)
    base_url: str
    model: str
    timeout_seconds: float
    max_tokens: int


def assistant_settings() -> AssistantSettings | None:
    """Return validated provider configuration, or None when not configured."""
    provider = os.environ.get("AI_PROVIDER", "openai_compatible").strip().lower()
    api_key = os.environ.get("AI_API_KEY", "").strip()
    base_url = os.environ.get("AI_BASE_URL", "").strip().rstrip("/")
    model = os.environ.get("AI_MODEL", "").strip()
    if provider not in {"openrouter", "openai_compatible"} or not all((api_key, base_url, model)):
        return None

    parsed = urlparse(base_url)
    local_host = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    if parsed.scheme != "https" and not (parsed.scheme == "http" and local_host):
        return None
    if not parsed.netloc:
        return None

    try:
        timeout_seconds = float(os.environ.get("AI_TIMEOUT_SECONDS", "60"))
        max_tokens = int(os.environ.get("AI_MAX_TOKENS", "1000"))
    except ValueError:
        return None
    if not 1 <= timeout_seconds <= 120 or not 1 <= max_tokens <= 4000:
        return None
    return AssistantSettings(
        provider=provider,
        api_key=api_key,
        base_url=base_url,
        model=model,
        timeout_seconds=timeout_seconds,
        max_tokens=max_tokens,
    )


def cookie_secure() -> bool:
    configured = os.environ.get("LETSPEAK_COOKIE_SECURE")
    if configured is None and app_environment() == "production":
        return True
    return (configured or "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def app_name() -> str:
    return os.environ.get("APP_NAME", "letspeak").strip() or "letspeak"


def app_environment() -> str:
    return os.environ.get("APP_ENV", "development").strip().lower()


def debug_enabled() -> bool:
    return os.environ.get("DEBUG", "false").strip().lower() in {"1", "true", "yes"}


def api_v1_prefix() -> str:
    prefix = os.environ.get("API_V1_PREFIX", "/api/v1").strip().rstrip("/")
    if not prefix.startswith("/") or prefix == "/":
        raise RuntimeError("API_V1_PREFIX must be an absolute non-root path.")
    return prefix


def cors_origins() -> list[str]:
    configured = os.environ.get("LETSPEAK_CORS_ORIGINS") or os.environ.get("ALLOWED_ORIGINS")
    if not configured:
        configured = os.environ.get("FRONTEND_URL") or "http://localhost:3000,http://127.0.0.1:3000"
    if app_environment() == "production" and not (
        os.environ.get("LETSPEAK_CORS_ORIGINS") or os.environ.get("ALLOWED_ORIGINS")
    ):
        raise RuntimeError("Set explicit LETSPEAK_CORS_ORIGINS or ALLOWED_ORIGINS in production.")
    origins = [origin.strip() for origin in configured.split(",") if origin.strip()]
    if "*" in origins:
        raise RuntimeError("CORS origins must be explicit; wildcard origins are not allowed.")
    return origins
