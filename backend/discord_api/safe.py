"""Safe numeric coercion for untrusted Discord payload input. Never raises."""
from __future__ import annotations

from typing import Any


def coerce_int(value: Any, default: int = 0) -> int:
    """Return int(value), or default when value is missing or non-numeric."""
    try:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                return default
        return int(value)
    except (TypeError, ValueError):
        return default


def coerce_float(value: Any, default: float = 0.0) -> float:
    """Return float(value), or default when value is missing or non-numeric."""
    try:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                return default
        return float(value)
    except (TypeError, ValueError):
        return default
