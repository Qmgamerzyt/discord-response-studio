"""SQLite persistence layer for projects, custom presets, credentials, and send history."""
from __future__ import annotations

import json
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any
from backend.config import DB_PATH

SENSITIVE_KEYS = {
    "bot_token", "botToken", "token", "webhook_url", "webhookUrl",
    "webhook_token", "secret", "authorization",
}


def strip_sensitive_fields(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: strip_sensitive_fields(v) for k, v in obj.items() if k not in SENSITIVE_KEYS}
    if isinstance(obj, list):
        return [strip_sensitive_fields(item) for item in obj]
    return obj


class StudioDatabase:
    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    tags_json TEXT NOT NULL DEFAULT '[]',
                    data_json TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS presets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Custom',
                    description TEXT NOT NULL DEFAULT '',
                    component_json TEXT NOT NULL,
                    created_at REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS credentials (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    kind TEXT NOT NULL CHECK(kind IN ('webhook', 'bot')),
                    masked_hint TEXT NOT NULL,
                    encrypted_secret TEXT NOT NULL,
                    default_channel_id TEXT NOT NULL DEFAULT '',
                    application_id TEXT NOT NULL DEFAULT '',
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS send_history (
                    id TEXT PRIMARY KEY,
                    target_type TEXT NOT NULL,
                    destination_label TEXT NOT NULL,
                    discord_message_id TEXT NOT NULL DEFAULT '',
                    channel_id TEXT NOT NULL DEFAULT '',
                    credential_id TEXT NOT NULL DEFAULT '',
                    status_code INTEGER NOT NULL,
                    ok INTEGER NOT NULL,
                    summary TEXT NOT NULL,
                    created_at REAL NOT NULL
                );
                """
            )

    def list_projects(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, description, tags_json, created_at, updated_at, data_json FROM projects ORDER BY updated_at DESC"
            ).fetchall()
        results = []
        for r in rows:
            try:
                data = json.loads(r["data_json"])
                msg_count = len(data.get("messages", []))
                modal_count = len(data.get("modals", []))
            except Exception:
                msg_count, modal_count = 0, 0
            results.append({
                "id": r["id"], "name": r["name"], "description": r["description"],
                "tags": json.loads(r["tags_json"] or "[]"), "messageCount": msg_count,
                "modalCount": modal_count, "createdAt": r["created_at"], "updatedAt": r["updated_at"],
            })
        return results

    def get_project(self, project_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not row:
            return None
        return {
            "id": row["id"], "name": row["name"], "description": row["description"],
            "tags": json.loads(row["tags_json"] or "[]"), "data": json.loads(row["data_json"]),
            "createdAt": row["created_at"], "updatedAt": row["updated_at"],
        }

    def save_project(
        self, name: str, data: dict[str, Any], project_id: str | None = None,
        description: str = "", tags: list[str] | None = None,
    ) -> dict[str, Any]:
        now = time.time()
        pid = project_id or str(uuid.uuid4())
        clean_data = strip_sensitive_fields(data)
        clean_data["id"] = pid
        clean_data["name"] = name.strip() or "Untitled Project"
        tags_list = tags if tags is not None else clean_data.get("tags", [])
        desc = description if description else clean_data.get("description", "")

        with self._connect() as conn:
            existing = conn.execute("SELECT created_at FROM projects WHERE id = ?", (pid,)).fetchone()
            created_at = existing["created_at"] if existing else now
            conn.execute(
                """
                INSERT INTO projects (id, name, description, tags_json, data_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name, description = excluded.description,
                    tags_json = excluded.tags_json, data_json = excluded.data_json, updated_at = excluded.updated_at
                """,
                (pid, clean_data["name"], desc, json.dumps(tags_list), json.dumps(clean_data, ensure_ascii=False), created_at, now),
            )
        return self.get_project(pid)  # type: ignore[return-value]

    def delete_project(self, project_id: str) -> bool:
        with self._connect() as conn:
            return conn.execute("DELETE FROM projects WHERE id = ?", (project_id,)).rowcount > 0

    def list_presets(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM presets ORDER BY created_at DESC").fetchall()
        return [
            {"id": r["id"], "name": r["name"], "category": r["category"], "description": r["description"], "component": json.loads(r["component_json"]), "createdAt": r["created_at"]}
            for r in rows
        ]

    def save_preset(self, name: str, component: dict[str, Any], category: str = "Custom", description: str = "") -> dict[str, Any]:
        pid = str(uuid.uuid4())
        now = time.time()
        clean_comp = strip_sensitive_fields(component)
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO presets (id, name, category, description, component_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (pid, name.strip() or "Custom Preset", category, description, json.dumps(clean_comp), now),
            )
        return {"id": pid, "name": name.strip() or "Custom Preset", "category": category, "description": description, "component": clean_comp, "createdAt": now}

    def delete_preset(self, preset_id: str) -> bool:
        with self._connect() as conn:
            return conn.execute("DELETE FROM presets WHERE id = ?", (preset_id,)).rowcount > 0

    def list_credentials(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, kind, masked_hint, default_channel_id, application_id, created_at, updated_at FROM credentials ORDER BY updated_at DESC"
            ).fetchall()
        return [
            {
                "id": r["id"], "name": r["name"], "kind": r["kind"], "maskedHint": r["masked_hint"],
                "defaultChannelId": r["default_channel_id"], "applicationId": r["application_id"],
                "createdAt": r["created_at"], "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def get_credential_record(self, cred_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM credentials WHERE id = ?", (cred_id,)).fetchone()
        return dict(row) if row else None

    def save_credential(
        self, name: str, kind: str, masked_hint: str, encrypted_secret: str,
        default_channel_id: str = "", application_id: str = "", cred_id: str | None = None,
    ) -> dict[str, Any]:
        cid = cred_id or str(uuid.uuid4())
        now = time.time()
        with self._connect() as conn:
            existing = conn.execute("SELECT created_at FROM credentials WHERE id = ?", (cid,)).fetchone()
            created_at = existing["created_at"] if existing else now
            conn.execute(
                """
                INSERT INTO credentials (id, name, kind, masked_hint, encrypted_secret, default_channel_id, application_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name, kind = excluded.kind, masked_hint = excluded.masked_hint,
                    encrypted_secret = excluded.encrypted_secret, default_channel_id = excluded.default_channel_id,
                    application_id = excluded.application_id, updated_at = excluded.updated_at
                """,
                (cid, name.strip() or f"Discord {kind.title()}", kind, masked_hint, encrypted_secret, default_channel_id.strip(), application_id.strip(), created_at, now),
            )
        return {
            "id": cid, "name": name.strip() or f"Discord {kind.title()}", "kind": kind,
            "maskedHint": masked_hint, "defaultChannelId": default_channel_id.strip(),
            "applicationId": application_id.strip(), "createdAt": created_at, "updatedAt": now,
        }

    def delete_credential(self, cred_id: str) -> bool:
        with self._connect() as conn:
            return conn.execute("DELETE FROM credentials WHERE id = ?", (cred_id,)).rowcount > 0

    def record_send(
        self, target_type: str, destination_label: str, status_code: int, ok: bool, summary: str,
        discord_message_id: str = "", channel_id: str = "", credential_id: str = "",
    ) -> dict[str, Any]:
        hid = str(uuid.uuid4())
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO send_history (id, target_type, destination_label, discord_message_id, channel_id, credential_id, status_code, ok, summary, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (hid, target_type, destination_label, discord_message_id, channel_id, credential_id, status_code, 1 if ok else 0, summary[:500], now),
            )
        return {
            "id": hid, "targetType": target_type, "destinationLabel": destination_label,
            "discordMessageId": discord_message_id, "channelId": channel_id,
            "credentialId": credential_id, "statusCode": status_code, "ok": ok,
            "summary": summary[:500], "createdAt": now,
        }

    def list_send_history(self, limit: int = 25) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM send_history ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        return [
            {
                "id": r["id"], "targetType": r["target_type"], "destinationLabel": r["destination_label"],
                "discordMessageId": r["discord_message_id"], "channelId": r["channel_id"],
                "credentialId": r["credential_id"], "statusCode": r["status_code"],
                "ok": bool(r["ok"]), "summary": r["summary"], "createdAt": r["created_at"],
            }
            for r in rows
        ]
