"""Integration & security tests ensuring zero secret exposure in API, SQLite, or exports."""
from __future__ import annotations

from pathlib import Path
from fastapi.testclient import TestClient

from backend.deps import get_db, get_vault
from backend.main import app
from backend.storage.crypto import CredentialVault
from backend.storage.database import StudioDatabase


def test_encrypted_vault_never_exposes_raw_secrets(tmp_path: Path):
    test_db = StudioDatabase(tmp_path / "test.sqlite3")
    test_vault = CredentialVault(tmp_path / ".test_vault_key")

    app.dependency_overrides[get_db] = lambda: test_db
    app.dependency_overrides[get_vault] = lambda: test_vault

    try:
        client = TestClient(app)
        secret_bot_token = "MTIzNDU2Nzg5MDEyMzQ1Njc4.GhIjKl.SuperSecretBotTokenValue9988"
        secret_webhook = "https://discord.com/api/webhooks/123456789012345678/SecretWebhookToken_AbCdEf123456"

        # Save bot credential
        r1 = client.post(
            "/api/credentials",
            json={"name": "Prod Bot", "kind": "bot", "secret": secret_bot_token, "defaultChannelId": "999888777666555444"},
        )
        assert r1.status_code == 200
        assert secret_bot_token not in r1.text
        assert "SuperSecretBotTokenValue" not in r1.text

        # Save webhook credential
        r2 = client.post(
            "/api/credentials",
            json={"name": "Updates Hook", "kind": "webhook", "secret": secret_webhook},
        )
        assert r2.status_code == 200
        assert secret_webhook not in r2.text
        assert "SecretWebhookToken" not in r2.text

        # Listing credentials never leaks raw secrets
        listed = client.get("/api/credentials")
        assert listed.status_code == 200
        assert secret_bot_token not in listed.text
        assert secret_webhook not in listed.text
        assert len(listed.json()["credentials"]) == 2

        # Verify raw SQLite bytes do NOT contain plaintext token (encrypted with Fernet)
        raw_sqlite_bytes = (tmp_path / "test.sqlite3").read_bytes()
        assert secret_bot_token.encode("utf-8") not in raw_sqlite_bytes
        assert b"SecretWebhookToken" not in raw_sqlite_bytes

        # Saving a project automatically strips accidental token keys
        dirty_proj = {
            "name": "Sanitized Project",
            "data": {
                "messages": [{"useComponentsV2": False, "content": "Hello world"}],
                "bot_token": secret_bot_token,
                "webhookUrl": secret_webhook,
            },
        }
        saved_proj = client.post("/api/projects", json=dirty_proj)
        assert saved_proj.status_code == 200
        assert secret_bot_token not in saved_proj.text
        assert secret_webhook not in saved_proj.text
    finally:
        app.dependency_overrides.clear()


def test_compile_and_health_endpoints():
    client = TestClient(app)
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["supportedComponentTypes"]["CONTAINER"] == 17
    assert h.json()["supportedComponentTypes"]["RADIO_GROUP"] == 21

    comp = client.post(
        "/api/compile",
        json={
            "project": {
                "targetMode": "bot_channel",
                "messages": [{"useComponentsV2": True, "components": [{"type": 10, "content": "## Hello V2"}]}],
                "modals": [],
            },
            "messageIndex": 0,
        },
    )
    assert comp.status_code == 200
    body = comp.json()
    assert body["validation"]["valid"] is True
    assert body["payload"]["flags"] == 32768
    assert "TextDisplayBuilder" in body["exports"]["discordJs"]
