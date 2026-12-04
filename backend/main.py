"""FastAPI Application Entrypoint for Ultimate Discord Message & Response Builder Studio."""
from __future__ import annotations

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.config import FRONTEND_DIR
from backend.discord_api.constants import ComponentType, InteractionCallbackType, LIMITS, MessageFlags
from backend.routes import compile as compile_routes
from backend.routes import credentials as credentials_routes
from backend.routes import discord_send as discord_send_routes
from backend.routes import projects as projects_routes
from backend.routes import templates as templates_routes

app = FastAPI(
    title="Discord Response Builder Studio",
    description="All-in-One Local Visual Designer for Discord Bot Messages, Components V2, Embeds, Modals, Polls & Interactions.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers_middleware(request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/api/health")
def healthcheck() -> dict:
    return {
        "status": "ok",
        "version": "2.0.0",
        "discordApiVersion": "v10",
        "supportedComponentTypes": {k.name: int(k.value) for k in ComponentType},
        "supportedMessageFlags": {k.name: int(k.value) for k in MessageFlags},
        "supportedCallbackTypes": {k.name: int(k.value) for k in InteractionCallbackType},
        "limits": LIMITS,
    }


app.include_router(projects_routes.router)
app.include_router(templates_routes.router)
app.include_router(compile_routes.router)
app.include_router(credentials_routes.router)
app.include_router(discord_send_routes.router)

if (FRONTEND_DIR / "styles").exists():
    app.mount("/styles", StaticFiles(directory=str(FRONTEND_DIR / "styles")), name="styles")
if (FRONTEND_DIR / "js").exists():
    app.mount("/js", StaticFiles(directory=str(FRONTEND_DIR / "js")), name="js")


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    return FileResponse(str(FRONTEND_DIR / "index.html"))

@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)
