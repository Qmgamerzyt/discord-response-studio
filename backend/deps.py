"""Singleton service providers for FastAPI routes."""
from __future__ import annotations

from functools import lru_cache
from backend.discord_api.client import DiscordRestClient
from backend.storage.crypto import CredentialVault
from backend.storage.database import StudioDatabase


@lru_cache(maxsize=1)
def get_db() -> StudioDatabase:
    return StudioDatabase()


@lru_cache(maxsize=1)
def get_vault() -> CredentialVault:
    return CredentialVault()


@lru_cache(maxsize=1)
def get_discord_client() -> DiscordRestClient:
    return DiscordRestClient()
