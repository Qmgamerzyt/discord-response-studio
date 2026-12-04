"""Project & Custom Preset CRUD API routes."""
from __future__ import annotations
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from backend.deps import get_db
from backend.storage.database import StudioDatabase, strip_sensitive_fields

router = APIRouter(prefix="/api", tags=["projects"])


class SaveProjectRequest(BaseModel):
    id: str | None = None
    name: str = Field(default="Untitled Project", max_length=120)
    description: str = Field(default="", max_length=500)
    tags: list[str] = Field(default_factory=list)
    data: dict[str, Any]


class SavePresetRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    category: str = Field(default="Custom", max_length=40)
    description: str = Field(default="", max_length=200)
    component: dict[str, Any]


@router.get("/projects")
def list_projects(db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"projects": db.list_projects()}


@router.get("/projects/{project_id}")
def get_project(project_id: str, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    proj = db.get_project(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found.")
    return {"project": proj}


@router.post("/projects")
def save_project(req: SaveProjectRequest, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"project": db.save_project(name=req.name, data=strip_sensitive_fields(req.data), project_id=req.id, description=req.description, tags=req.tags)}


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    if not db.delete_project(project_id):
        raise HTTPException(status_code=404, detail="Project not found.")
    return {"deleted": True, "id": project_id}


@router.get("/presets")
def list_presets(db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"presets": db.list_presets()}


@router.post("/presets")
def create_preset(req: SavePresetRequest, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    return {"preset": db.save_preset(name=req.name, component=req.component, category=req.category, description=req.description)}


@router.delete("/presets/{preset_id}")
def delete_preset(preset_id: str, db: StudioDatabase = Depends(get_db)) -> dict[str, Any]:
    if not db.delete_preset(preset_id):
        raise HTTPException(status_code=404, detail="Preset not found.")
    return {"deleted": True, "id": preset_id}
