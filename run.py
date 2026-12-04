#!/usr/bin/env python3
"""Localhost & LAN launcher for Ultimate Discord Message & Response Builder Studio."""
from __future__ import annotations

import socket
import uvicorn
from backend.config import HOST, PORT


def _detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def main() -> None:
    lan_ip = _detect_lan_ip()
    print("=" * 68)
    print("  Ultimate Discord Message & Response Builder Studio (v2.0)")
    print("=" * 68)
    print(f"  Desktop URL : http://localhost:{PORT}")
    print(f"  Mobile/LAN  : http://{lan_ip}:{PORT}")
    print(f"  API Docs    : http://localhost:{PORT}/docs")
    print("=" * 68)
    uvicorn.run("backend.main:app", host=HOST, port=PORT, reload=False)


if __name__ == "__main__":
    main()
