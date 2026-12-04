"""Configuration management for Discord Response Studio."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
EXAMPLES_DIR = BASE_DIR / "examples"

DATA_DIR = Path(os.environ.get("STUDIO_DATA_DIR", str(BASE_DIR / ".studio_data"))).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.environ.get("STUDIO_DB_PATH", str(DATA_DIR / "studio.sqlite3"))).resolve()
VAULT_KEY_PATH = Path(os.environ.get("STUDIO_VAULT_KEY_PATH", str(DATA_DIR / ".vault_key"))).resolve()

HOST = os.environ.get("STUDIO_HOST", "0.0.0.0")
PORT = int(os.environ.get("STUDIO_PORT", "8000"))
DISCORD_API_BASE = os.environ.get("DISCORD_API_BASE", "https://discord.com/api/v10").rstrip("/")
MAX_UPLOAD_BYTES = int(os.environ.get("STUDIO_MAX_UPLOAD_BYTES", str(25 * 1024 * 1024)))
