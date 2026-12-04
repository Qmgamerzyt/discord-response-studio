"""Validation, Payload Compilation, and Multi-Format Code Generation routes."""
from __future__ import annotations
from typing import Any
from fastapi import APIRouter
from pydantic import BaseModel
from backend.discord_api.compiler import compile_message_payload, compile_modal_payload
from backend.discord_api.exporter import generate_curl_command, generate_discordjs_code, generate_python_httpx_code
from backend.discord_api.validator import validate_modal, validate_project

router = APIRouter(prefix="/api", tags=["compile"])


class CompileRequest(BaseModel):
    project: dict[str, Any]
    messageIndex: int = 0
    modalIndex: int | None = None
    targetMode: str | None = None


@router.post("/compile")
def compile_and_validate(req: CompileRequest) -> dict[str, Any]:
    proj = req.project
    target_mode = req.targetMode or str(proj.get("targetMode") or "bot_channel")
    messages = proj.get("messages") or []
    modals = proj.get("modals") or []

    msg_idx = max(0, min(req.messageIndex, len(messages) - 1)) if messages else 0
    msg = messages[msg_idx] if messages else {}
    modal_override = modals[req.modalIndex] if (req.modalIndex is not None and 0 <= req.modalIndex < len(modals)) else (modals[0] if modals else None)

    payload = compile_message_payload(msg, target_mode=target_mode, modal_override=modal_override)
    modal_payloads = [compile_modal_payload(m, wrap_callback=True) for m in modals]
    proj_copy = {**proj, "targetMode": target_mode}
    validation = validate_project(proj_copy)

    return {
        "targetMode": target_mode,
        "payload": payload,
        "modalPayloads": modal_payloads,
        "validation": validation,
        "exports": {
            "discordJs": generate_discordjs_code(proj_copy, message_index=msg_idx, target_mode=target_mode),
            "pythonHttpx": generate_python_httpx_code(payload, target_mode=target_mode),
            "curl": generate_curl_command(payload, target_mode=target_mode),
        },
    }


class ValidateModalRequest(BaseModel):
    modal: dict[str, Any]


@router.post("/validate/modal")
def validate_single_modal(req: ValidateModalRequest) -> dict[str, Any]:
    issues = validate_modal(req.modal)
    return {
        "valid": not any(i["severity"] == "error" for i in issues),
        "issues": issues,
        "payload": compile_modal_payload(req.modal, wrap_callback=True),
    }
