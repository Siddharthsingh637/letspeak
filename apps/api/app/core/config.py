"""Environment-backed application settings used by API infrastructure."""

import os


def cookie_secure() -> bool:
    return os.environ.get("LETSPEAK_COOKIE_SECURE", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def cors_origins() -> list[str]:
    configured = os.environ.get(
        "LETSPEAK_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    )
    return [origin.strip() for origin in configured.split(",") if origin.strip()]
