"""Secure local credential encryption using Fernet (AES-128-CBC + HMAC-SHA256)."""
from __future__ import annotations

import base64
import hashlib
import os
import re
from pathlib import Path
from cryptography.fernet import Fernet, InvalidToken
from backend.config import VAULT_KEY_PATH


def _load_or_create_key(key_path: Path | None = None) -> bytes:
    env_secret = os.environ.get("STUDIO_SECRET_KEY", "").strip()
    if env_secret:
        digest = hashlib.sha256(env_secret.encode("utf-8")).digest()
        return base64.urlsafe_b64encode(digest)

    target = key_path or VAULT_KEY_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        raw = target.read_bytes().strip()
        if raw:
            return raw

    generated = Fernet.generate_key()
    target.write_bytes(generated)
    try:
        os.chmod(target, 0o600)
    except OSError:
        pass
    return generated


class CredentialVault:
    """Encrypts, decrypts, and masks sensitive Discord credentials."""

    WEBHOOK_PATTERN = re.compile(
        r"^https://(?:ptb\.|canary\.)?(?:discord\.com|discordapp\.com)/api(?:/v\d+)?/webhooks/(\d{15,22})/([A-Za-z0-9_\-]+)$"
    )

    def __init__(self, key_path: Path | None = None) -> None:
        self._fernet = Fernet(_load_or_create_key(key_path))

    def encrypt(self, plaintext: str) -> str:
        if not plaintext:
            raise ValueError("Cannot encrypt an empty secret.")
        return self._fernet.encrypt(plaintext.strip().encode("utf-8")).decode("ascii")

    def decrypt(self, ciphertext: str) -> str:
        try:
            return self._fernet.decrypt(ciphertext.encode("ascii")).decode("utf-8")
        except InvalidToken as exc:
            raise ValueError("Stored credential could not be decrypted with the current vault key.") from exc

    @classmethod
    def mask_secret(cls, kind: str, secret: str) -> str:
        cleaned = secret.strip()
        if kind == "webhook":
            match = cls.WEBHOOK_PATTERN.match(cleaned.split("?")[0])
            if match:
                wh_id, wh_tok = match.group(1), match.group(2)
                tail = wh_tok[-4:] if len(wh_tok) >= 4 else "****"
                return f"Webhook {wh_id[:6]}.../{'•' * 8}{tail}"
        if cleaned.lower().startswith("bot "):
            cleaned = cleaned[4:].strip()
        tail = cleaned[-4:] if len(cleaned) >= 4 else "****"
        return f"{'•' * 10}{tail}"

    @classmethod
    def parse_webhook_url(cls, url: str) -> tuple[str, str]:
        base = url.strip().split("?")[0].rstrip("/")
        match = cls.WEBHOOK_PATTERN.match(base)
        if not match:
            raise ValueError(
                "Invalid Discord Webhook URL. Expected https://discord.com/api/webhooks/{id}/{token}"
            )
        return match.group(1), match.group(2)
