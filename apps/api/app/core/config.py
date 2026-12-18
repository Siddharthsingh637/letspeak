"""Environment-backed application settings used by API infrastructure."""

import ipaddress
import os
from dataclasses import dataclass, field
from urllib.parse import urlparse

_DEV_FALLBACK_SIGNING_KEY = "letspeak-local-dev-signing-key-change-in-production-0000"


@dataclass(frozen=True)
class AssistantSettings:
    provider: str
    api_key: str = field(repr=False)
    base_url: str
    model: str
    timeout_seconds: float
    max_tokens: int


def _int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    try:
        value = int(os.environ.get(name, str(default)))
    except ValueError:
        value = default
    return max(minimum, min(value, maximum))


def assistant_settings() -> AssistantSettings | None:
    """Return validated provider configuration, or None when not configured."""
    raw_provider = os.environ.get("AI_PROVIDER", "").strip().lower()
    api_key = (os.environ.get("AI_API_KEY") or os.environ.get("OPENROUTER_API_KEY") or "").strip()
    provider = raw_provider or ("openrouter" if api_key else "openai_compatible")
    base_url = os.environ.get("AI_BASE_URL", "").strip().rstrip("/")
    if not base_url and provider == "openrouter":
        base_url = "https://openrouter.ai/api/v1"
    model = os.environ.get("AI_MODEL", "").strip()
    if not model and provider == "openrouter":
        model = "openrouter/free"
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


def ai_daily_request_limit() -> int:
    return _int_env("AI_DAILY_REQUEST_LIMIT", 150, 1, 10_000)


def ai_daily_token_limit() -> int:
    return _int_env("AI_DAILY_TOKEN_LIMIT", 50_000, 100, 5_000_000)


def ai_max_concurrent_requests() -> int:
    return _int_env("AI_MAX_CONCURRENT_REQUESTS", 2, 1, 10)


def ai_rate_limit_per_minute() -> int:
    return _int_env("AI_RATE_LIMIT_PER_MINUTE", 10, 1, 1_000)


def ai_rate_limit_per_hour() -> int:
    return _int_env("AI_RATE_LIMIT_PER_HOUR", 60, 1, 10_000)


def ai_ip_rate_limit_per_minute() -> int:
    return _int_env("AI_IP_RATE_LIMIT_PER_MINUTE", 20, 1, 1_000)


def ai_ip_rate_limit_per_hour() -> int:
    return _int_env("AI_IP_RATE_LIMIT_PER_HOUR", 120, 1, 10_000)


def ai_ip_daily_request_limit() -> int:
    return _int_env("AI_IP_DAILY_REQUEST_LIMIT", 300, 1, 50_000)


def auth_signup_per_hour() -> int:
    return _int_env("AUTH_SIGNUP_PER_HOUR", 5, 1, 1_000)


def auth_login_ip_limit() -> int:
    return _int_env("AUTH_LOGIN_IP_LIMIT", 15, 1, 1_000)


def auth_login_email_limit() -> int:
    return _int_env("AUTH_LOGIN_EMAIL_LIMIT", 8, 1, 1_000)


def auth_oauth_ip_limit() -> int:
    return _int_env("AUTH_OAUTH_IP_LIMIT", 20, 1, 1_000)


def auth_password_user_limit() -> int:
    return _int_env("AUTH_PASSWORD_USER_LIMIT", 5, 1, 1_000)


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


def backend_token_signing_key() -> str:
    """Return signing key for Next.js <-> FastAPI short-lived HS256 service tokens."""
    configured = os.environ.get("BACKEND_TOKEN_SIGNING_KEY", "").strip()
    if configured:
        if app_environment() == "production" and len(configured) < 32:
            raise RuntimeError("BACKEND_TOKEN_SIGNING_KEY must be at least 32 characters.")
        return configured
    if app_environment() == "production":
        raise RuntimeError("BACKEND_TOKEN_SIGNING_KEY is required in production.")
    return _DEV_FALLBACK_SIGNING_KEY


def backend_token_issuer() -> str:
    return os.environ.get("BACKEND_TOKEN_ISSUER", "letspeak").strip() or "letspeak"


def backend_token_audience() -> str:
    return os.environ.get("BACKEND_TOKEN_AUDIENCE", "letspeak-api").strip() or "letspeak-api"


def backend_token_expire_seconds() -> int:
    return _int_env("BACKEND_TOKEN_EXPIRE_SECONDS", 300, 30, 900)


def trusted_proxy_headers() -> bool:
    return os.environ.get("TRUST_PROXY_HEADERS", "false").strip().lower() in {"1", "true", "yes"}


def trusted_proxy_networks() -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    raw = os.environ.get("TRUSTED_PROXY_CIDRS", "").strip()
    if not raw:
        return []
    networks: list[ipaddress.IPv4Network | ipaddress.IPv6Network] = []
    for item in raw.split(","):
        candidate = item.strip()
        if not candidate:
            continue
        networks.append(ipaddress.ip_network(candidate, strict=False))
    return networks


def rate_limit_backend() -> str:
    backend = os.environ.get("RATE_LIMIT_BACKEND", "postgres").strip().lower()
    if backend not in {"postgres", "memory"}:
        raise RuntimeError("RATE_LIMIT_BACKEND must be 'postgres' or 'memory'.")
    if app_environment() == "production" and backend == "memory":
        raise RuntimeError("In-memory rate limiting is not allowed in production.")
    return backend


def redis_url() -> str | None:
    value = os.environ.get("REDIS_URL", "").strip()
    return value or None
