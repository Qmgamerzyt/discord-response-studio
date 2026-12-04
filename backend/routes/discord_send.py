"""Authenticated Discord API Send, Edit, Delete, and Guild/Channel Discovery routes."""
from __future__ import annotations
from typing import Any, Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from backend.deps import get_db, get_discord_client, get_vault
from backend.discord_api.client import DiscordRestClient
from backend.discord_api.compiler import compile_message_payload
from backend.discord_api.validator import validate_message
from backend.storage.crypto import CredentialVault
from backend.storage.database import StudioDatabase

router = APIRouter(prefix="/api/discord", tags=["discord"])


class SendDiscordRequest(BaseModel):
    targetMode: Literal["webhook", "bot_channel", "interaction_callback", "interaction_followup"]
    message: dict[str, Any]
    modalOverride: dict[str, Any] | None = None
    credentialId: str | None = None
    webhookUrl: str | None = None
    botToken: str | None = None
    channelId: str = ""
    threadId: str = ""
    interactionId: str = ""
    interactionToken: str = ""
    applicationId: str = ""
    skipValidationErrors: bool = False


class EditOrDeleteMessageRequest(BaseModel):
    targetMode: Literal["webhook", "bot_channel"]
    credentialId: str | None = None
    webhookUrl: str | None = None
    botToken: str | None = None
    channelId: str = ""
    threadId: str = ""
    message: dict[str, Any] | None = None


def _resolve_secret(kind: str, credential_id: str | None, inline_secret: str | None, db: StudioDatabase, vault: CredentialVault):
    if credential_id:
        rec = db.get_credential_record(credential_id)
        if not rec:
            raise HTTPException(status_code=404, detail="Selected credential profile not found.")
        if rec["kind"] != kind:
            raise HTTPException(status_code=400, detail=f"Credential is '{rec['kind']}', expected '{kind}'.")
        return vault.decrypt(rec["encrypted_secret"]), rec["name"], rec
    if inline_secret and inline_secret.strip():
        s = inline_secret.strip()
        return s, CredentialVault.mask_secret(kind, s), None
    raise HTTPException(status_code=400, detail=f"No {kind} credential profile or inline secret provided.")


@router.get("/bot/{cred_id}/guilds")
async def get_bot_guilds(cred_id: str, db: StudioDatabase = Depends(get_db), vault: CredentialVault = Depends(get_vault), client: DiscordRestClient = Depends(get_discord_client)) -> dict[str, Any]:
    secret, _, _ = _resolve_secret("bot", cred_id, None, db, vault)
    return await client.list_bot_guilds(secret)


@router.get("/bot/{cred_id}/guilds/{guild_id}/channels")
async def get_guild_channels(cred_id: str, guild_id: str, db: StudioDatabase = Depends(get_db), vault: CredentialVault = Depends(get_vault), client: DiscordRestClient = Depends(get_discord_client)) -> dict[str, Any]:
    secret, _, _ = _resolve_secret("bot", cred_id, None, db, vault)
    return await client.list_guild_channels(secret, guild_id)


@router.get("/history")
def get_send_history(db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"history": db.list_send_history()}


@router.post("/send")
async def send_discord_payload(req: SendDiscordRequest, db: StudioDatabase = Depends(get_db), vault: CredentialVault = Depends(get_vault), client: DiscordRestClient = Depends(get_discord_client)) -> dict[str, Any]:
    issues = validate_message(req.message, target_mode=req.targetMode)
    errors = [i for i in issues if i["severity"] == "error"]
    if errors and not req.skipValidationErrors:
        return {"ok": False, "statusCode": 422, "validationErrors": errors, "data": {"message": "Payload failed pre-flight Discord API validation.", "errors": errors}}

    payload = compile_message_payload(req.message, target_mode=req.targetMode, modal_override=req.modalOverride)
    attachments_raw = req.message.get("attachments") or []

    try:
        if req.targetMode == "webhook":
            wh_url, label, _ = _resolve_secret("webhook", req.credentialId, req.webhookUrl, db, vault)
            wh_opts = req.message.get("webhook_options") or {}
            thread_id = req.threadId.strip() or str(wh_opts.get("thread_id") or "").strip()
            res = await client.send_webhook_message(wh_url, payload, thread_id=thread_id, with_components=bool(wh_opts.get("with_components", True)), wait=bool(wh_opts.get("wait", True)), attachments_raw=attachments_raw)
            db.record_send("webhook", label, res["statusCode"], res["ok"], "Sent via Webhook" if res["ok"] else str((res.get("data") or {}).get("message", "Error")), discord_message_id=str((res.get("data") or {}).get("id") or ""), channel_id=str((res.get("data") or {}).get("channel_id") or ""), credential_id=req.credentialId or "")
            return {**res, "compiledPayload": payload}

        if req.targetMode == "bot_channel":
            bot_tok, label, rec = _resolve_secret("bot", req.credentialId, req.botToken, db, vault)
            ch_id = req.channelId.strip() or (rec["default_channel_id"] if rec else "")
            if not ch_id:
                raise HTTPException(status_code=400, detail="Target Channel ID is required for Bot Channel messages.")
            res = await client.send_bot_channel_message(bot_tok, ch_id, payload, attachments_raw=attachments_raw)
            db.record_send("bot_channel", f"{label} -> #{ch_id}", res["statusCode"], res["ok"], "Sent to Channel" if res["ok"] else str((res.get("data") or {}).get("message", "Error")), discord_message_id=str((res.get("data") or {}).get("id") or ""), channel_id=ch_id, credential_id=req.credentialId or "")
            return {**res, "compiledPayload": payload}

        if req.targetMode == "interaction_callback":
            if not req.interactionId.strip() or not req.interactionToken.strip():
                raise HTTPException(status_code=400, detail="Interaction Callbacks require a live interaction_id and interaction_token (valid for 3 seconds from Discord).")
            res = await client.send_interaction_callback(req.interactionId, req.interactionToken, payload)
            return {**res, "compiledPayload": payload}

        if req.targetMode == "interaction_followup":
            if not req.applicationId.strip() or not req.interactionToken.strip():
                raise HTTPException(status_code=400, detail="Interaction Follow-ups require application_id and an active interaction_token.")
            res = await client.send_interaction_followup(req.applicationId, req.interactionToken, payload)
            return {**res, "compiledPayload": payload}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        return {"ok": False, "statusCode": 502, "compiledPayload": payload, "data": {"message": f"Network error ({type(exc).__name__})."}}

    raise HTTPException(status_code=400, detail="Unsupported targetMode.")


@router.patch("/messages/{message_id}")
async def edit_sent_message(message_id: str, req: EditOrDeleteMessageRequest, db: StudioDatabase = Depends(get_db), vault: CredentialVault = Depends(get_vault), client: DiscordRestClient = Depends(get_discord_client)) -> dict[str, Any]:
    if not req.message:
        raise HTTPException(status_code=400, detail="Message payload is required.")
    payload = compile_message_payload(req.message, target_mode=req.targetMode)
    attachments_raw = req.message.get("attachments") or []
    if req.targetMode == "webhook":
        wh_url, _, _ = _resolve_secret("webhook", req.credentialId, req.webhookUrl, db, vault)
        return await client.edit_webhook_message(wh_url, message_id, payload, thread_id=req.threadId, attachments_raw=attachments_raw)
    bot_tok, _, rec = _resolve_secret("bot", req.credentialId, req.botToken, db, vault)
    ch_id = req.channelId.strip() or (rec["default_channel_id"] if rec else "")
    if not ch_id:
        raise HTTPException(status_code=400, detail="Channel ID is required.")
    return await client.edit_bot_channel_message(bot_tok, ch_id, message_id, payload, attachments_raw=attachments_raw)


@router.delete("/messages/{message_id}")
async def delete_sent_message(message_id: str, targetMode: Literal["webhook", "bot_channel"], credentialId: str | None = None, channelId: str = "", threadId: str = "", db: StudioDatabase = Depends(get_db), vault: CredentialVault = Depends(get_vault), client: DiscordRestClient = Depends(get_discord_client)) -> dict[str, Any]:
    if targetMode == "webhook":
        wh_url, _, _ = _resolve_secret("webhook", credentialId, None, db, vault)
        return await client.delete_webhook_message(wh_url, message_id, thread_id=threadId)
    bot_tok, _, rec = _resolve_secret("bot", credentialId, None, db, vault)
    ch_id = channelId.strip() or (rec["default_channel_id"] if rec else "")
    if not ch_id:
        raise HTTPException(status_code=400, detail="Channel ID is required.")
    return await client.delete_bot_channel_message(bot_tok, ch_id, message_id)
