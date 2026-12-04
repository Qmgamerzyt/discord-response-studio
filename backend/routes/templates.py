"""Serves example project files from the examples/ directory."""
from __future__ import annotations
import json
from typing import Any
from fastapi import APIRouter
from backend.config import EXAMPLES_DIR

router = APIRouter(prefix="/api/examples", tags=["examples"])


@router.get("")
def list_examples() -> dict[str, Any]:
    items = []
    if EXAMPLES_DIR.exists():
        for p in sorted(EXAMPLES_DIR.glob("*.json")):
            try:
                content = json.loads(p.read_text(encoding="utf-8"))
                items.append({
                    "filename": p.name,
                    "name": content.get("name", p.stem),
                    "description": content.get("description", ""),
                    "tags": content.get("tags", []),
                    "data": content,
                })
            except Exception:
                continue
    return {"examples": items}
