"""Encrypted Credential Vault routes."""
from __future__ import annotations
from typing import Any, Literal
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from backend.deps import get_db, get_discord_client, get_vault
from backend.discord_api.client import DiscordRestClient
from backend.storage.crypto import CredentialVault
from backend.storage.database import StudioDatabase

router = APIRouter(prefix="/api/credentials", tags=["credentials"])


class SaveCredentialRequest(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=80)
    kind: Literal["webhook", "bot"]
    secret: str = Field(..., min_length=8, max_length=512)
    defaultChannelId: str = Field(default="", max_length=30)
    applicationId: str = Field(default="", max_length=30)


@router.get("")
def list_credentials(db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"credentials": db.list_credentials()}


@router.post("")
def save_credential(
    req: SaveCredentialRequest,
    db: StudioDatabase = Depends(get_db),
    vault: CredentialVault = Depends(get_vault),
) -> dict[str, Any]:
    secret_clean = req.secret.strip()
    if req.kind == "webhook":
        try:
            CredentialVault.parse_webhook_url(secret_clean)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    encrypted = vault.encrypt(secret_clean)
    masked = vault.mask_secret(req.kind, secret_clean)
    saved = db.save_credential(
        name=req.name, kind=req.kind, masked_hint=masked, encrypted_secret=encrypted,
        default_channel_id=req.defaultChannelId, application_id=req.applicationId, cred_id=req.id,
    )
    return {"credential": saved}


@router.delete("/{cred_id}")
def delete_credential(cred_id: str, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    if not db.delete_credential(cred_id):
        raise HTTPException(status_code=404, detail="Credential profile not found.")
    return {"deleted": True, "id": cred_id}


@router.post("/{cred_id}/test")
async def test_credential(
    cred_id: str,
    db: StudioDatabase = Depends(get_db),
    vault: CredentialVault = Depends(get_vault),
    client: DiscordRestClient = Depends(get_discord_client),
) -> dict[str, Any]:
    rec = db.get_credential_record(cred_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Credential profile not found.")
    secret = vault.decrypt(rec["encrypted_secret"])
    try:
        return await (client.test_webhook(secret) if rec["kind"] == "webhook" else client.test_bot_token(secret))
    except httpx.HTTPError as exc:
        return {"ok": False, "statusCode": 502, "error": f"Network error: {exc}"}
    except Exception as exc:
        return {"ok": False, "statusCode": 502, "error": f"Connection error: {type(exc).__name__}"}
