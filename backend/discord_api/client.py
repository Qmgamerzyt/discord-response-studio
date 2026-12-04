"""Async Discord HTTP API v10 Client with multipart file uploads and rate-limit awareness."""
from __future__ import annotations

import asyncio
import base64
import json
from typing import Any
import httpx

from backend.config import DISCORD_API_BASE
from backend.discord_api.safe import coerce_int
from backend.storage.crypto import CredentialVault

USER_AGENT = "DiscordBot (https://localhost, 2.0.0) DiscordResponseStudio"


def _extract_data_url_bytes(data_url: str) -> tuple[bytes, str] | None:
    if not data_url or not data_url.startswith("data:"):
        return None
    try:
        header, b64_part = data_url.split(",", 1)
        mime = header.split(";")[0][5:] or "application/octet-stream"
        return base64.b64decode(b64_part), mime
    except Exception:
        return None


def _build_multipart_or_json(
    payload: dict[str, Any], attachments_raw: list[dict[str, Any]] | None
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, list[tuple[str, tuple[str, bytes, str]]] | None]:
    files_tuples: list[tuple[str, tuple[str, bytes, str]]] = []
    if attachments_raw:
        for idx, att in enumerate(attachments_raw):
            decoded = _extract_data_url_bytes(str(att.get("dataUrl") or ""))
            if decoded:
                raw_bytes, mime = decoded
                fname = str(att.get("filename") or f"file_{idx}.png").strip()
                if att.get("spoiler") and not fname.startswith("SPOILER_"):
                    fname = f"SPOILER_{fname}"
                att_id = coerce_int(att.get("id"), idx)
                files_tuples.append((f"files[{att_id}]", (fname, raw_bytes, mime)))

    if files_tuples:
        return None, {"payload_json": json.dumps(payload, ensure_ascii=False)}, files_tuples
    return payload, None, None


class DiscordRestClient:
    def __init__(self, base_url: str = DISCORD_API_BASE) -> None:
        self.base_url = base_url.rstrip("/")

    @staticmethod
    def _bot_headers(bot_token: str) -> dict[str, str]:
        tok = bot_token.strip()
        if tok.lower().startswith("bot "):
            tok = tok[4:].strip()
        return {"Authorization": f"Bot {tok}", "User-Agent": USER_AGENT}

    async def _request_with_ratelimit(
        self, method: str, url: str, *, headers: dict[str, str] | None = None,
        params: dict[str, str] | None = None, json_body: dict[str, Any] | None = None,
        form_data: dict[str, Any] | None = None, files: list[tuple[str, tuple[str, bytes, str]]] | None = None,
    ) -> dict[str, Any]:
        req_headers = {"User-Agent": USER_AGENT, **(headers or {})}
        async with httpx.AsyncClient(timeout=20.0) as client:
            for attempt in range(2):
                resp = await client.request(method, url, headers=req_headers, params=params, json=json_body, data=form_data, files=files)
                if resp.status_code == 429 and attempt == 0:
                    try:
                        retry_after = float(resp.json().get("retry_after", 1.0))
                    except Exception:
                        retry_after = float(resp.headers.get("Retry-After", "1.0"))
                    if retry_after <= 5.0:
                        await asyncio.sleep(retry_after)
                        continue
                try:
                    data = resp.json() if resp.content else {}
                except Exception:
                    data = {"raw": resp.text[:500]}
                return {
                    "ok": 200 <= resp.status_code < 300,
                    "statusCode": resp.status_code,
                    "rateLimit": {
                        "remaining": resp.headers.get("X-RateLimit-Remaining"),
                        "resetAfter": resp.headers.get("X-RateLimit-Reset-After"),
                    },
                    "data": data,
                }
        return {"ok": False, "statusCode": 429, "data": {"message": "Rate limited by Discord API."}}

    async def test_webhook(self, webhook_url: str) -> dict[str, Any]:
        wh_id, wh_token = CredentialVault.parse_webhook_url(webhook_url)
        res = await self._request_with_ratelimit("GET", f"{self.base_url}/webhooks/{wh_id}/{wh_token}")
        if res["ok"] and isinstance(res["data"], dict):
            res["data"].pop("token", None)
            res["data"].pop("url", None)
        return res

    async def send_webhook_message(
        self, webhook_url: str, payload: dict[str, Any], *, thread_id: str = "",
        with_components: bool = True, wait: bool = True, attachments_raw: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        wh_id, wh_token = CredentialVault.parse_webhook_url(webhook_url)
        params: dict[str, str] = {"wait": "true" if wait else "false"}
        if with_components or payload.get("components"):
            params["with_components"] = "true"
        if thread_id.strip():
            params["thread_id"] = thread_id.strip()
        jbody, fdata, files = _build_multipart_or_json(payload, attachments_raw)
        return await self._request_with_ratelimit("POST", f"{self.base_url}/webhooks/{wh_id}/{wh_token}", params=params, json_body=jbody, form_data=fdata, files=files)

    async def edit_webhook_message(
        self, webhook_url: str, message_id: str, payload: dict[str, Any], *,
        thread_id: str = "", attachments_raw: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        wh_id, wh_token = CredentialVault.parse_webhook_url(webhook_url)
        params: dict[str, str] = {"with_components": "true"}
        if thread_id.strip():
            params["thread_id"] = thread_id.strip()
        jbody, fdata, files = _build_multipart_or_json(payload, attachments_raw)
        return await self._request_with_ratelimit("PATCH", f"{self.base_url}/webhooks/{wh_id}/{wh_token}/messages/{message_id.strip()}", params=params, json_body=jbody, form_data=fdata, files=files)

    async def delete_webhook_message(self, webhook_url: str, message_id: str, *, thread_id: str = "") -> dict[str, Any]:
        wh_id, wh_token = CredentialVault.parse_webhook_url(webhook_url)
        params = {"thread_id": thread_id.strip()} if thread_id.strip() else None
        return await self._request_with_ratelimit("DELETE", f"{self.base_url}/webhooks/{wh_id}/{wh_token}/messages/{message_id.strip()}", params=params)

    async def test_bot_token(self, bot_token: str) -> dict[str, Any]:
        return await self._request_with_ratelimit("GET", f"{self.base_url}/users/@me", headers=self._bot_headers(bot_token))

    async def list_bot_guilds(self, bot_token: str) -> dict[str, Any]:
        return await self._request_with_ratelimit("GET", f"{self.base_url}/users/@me/guilds", headers=self._bot_headers(bot_token))

    async def list_guild_channels(self, bot_token: str, guild_id: str) -> dict[str, Any]:
        res = await self._request_with_ratelimit("GET", f"{self.base_url}/guilds/{guild_id.strip()}/channels", headers=self._bot_headers(bot_token))
        if res["ok"] and isinstance(res["data"], list):
            sendable_types = {0, 2, 5, 13, 15, 16}
            res["data"] = [
                {"id": ch.get("id"), "name": ch.get("name"), "type": ch.get("type"), "position": ch.get("position", 0), "parent_id": ch.get("parent_id")}
                for ch in res["data"] if ch.get("type") in sendable_types
            ]
            res["data"].sort(key=lambda x: (x.get("position") or 0, x.get("name") or ""))
        return res

    async def send_bot_channel_message(self, bot_token: str, channel_id: str, payload: dict[str, Any], *, attachments_raw: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        jbody, fdata, files = _build_multipart_or_json(payload, attachments_raw)
        return await self._request_with_ratelimit("POST", f"{self.base_url}/channels/{channel_id.strip()}/messages", headers=self._bot_headers(bot_token), json_body=jbody, form_data=fdata, files=files)

    async def edit_bot_channel_message(self, bot_token: str, channel_id: str, message_id: str, payload: dict[str, Any], *, attachments_raw: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        jbody, fdata, files = _build_multipart_or_json(payload, attachments_raw)
        return await self._request_with_ratelimit("PATCH", f"{self.base_url}/channels/{channel_id.strip()}/messages/{message_id.strip()}", headers=self._bot_headers(bot_token), json_body=jbody, form_data=fdata, files=files)

    async def delete_bot_channel_message(self, bot_token: str, channel_id: str, message_id: str) -> dict[str, Any]:
        return await self._request_with_ratelimit("DELETE", f"{self.base_url}/channels/{channel_id.strip()}/messages/{message_id.strip()}", headers=self._bot_headers(bot_token))

    async def send_interaction_callback(self, interaction_id: str, interaction_token: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request_with_ratelimit("POST", f"{self.base_url}/interactions/{interaction_id.strip()}/{interaction_token.strip()}/callback", params={"with_response": "true"}, json_body=payload)

    async def send_interaction_followup(self, application_id: str, interaction_token: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request_with_ratelimit("POST", f"{self.base_url}/webhooks/{application_id.strip()}/{interaction_token.strip()}", params={"wait": "true"}, json_body=payload)
