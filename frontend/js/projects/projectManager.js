import { store } from "../state/store.js";
import { downloadTextFile, openStudioModal, closeStudioModal, showToast, esc } from "../utils/dom.js";
import { importRawDiscordPayload } from "../components/factory.js";

let _cachedProjects = [];
let _cachedPresets = [];
let _cachedExamples = [];

export function getCachedProjects() { return _cachedProjects; }
export function getCachedPresets() { return _cachedPresets; }
export function getCachedExamples() { return _cachedExamples; }

export async function refreshProjectsAndPresets() {
  try {
    const [pRes, prRes, exRes] = await Promise.all([fetch("/api/projects"), fetch("/api/presets"), fetch("/api/examples")]);
    if (pRes.ok) _cachedProjects = (await pRes.json()).projects || [];
    if (prRes.ok) _cachedPresets = (await prRes.json()).presets || [];
    if (exRes.ok) _cachedExamples = (await exRes.json()).examples || [];
    store.notify("catalog_loaded");
  } catch (err) { console.warn(err); }
}

export async function saveCurrentProjectToServer() {
  const proj = store.state.project;
  try {
    const resp = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: proj.id, name: proj.name || "Untitled Project", description: proj.description || "", tags: proj.tags || [], data: proj }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const saved = (await resp.json()).project;
    store.state.project.id = saved.id;
    store.state.dirty = false;
    await refreshProjectsAndPresets();
    store.notify("saved");
    showToast(`Saved project "${saved.name}"`, "success");
  } catch (err) { showToast(`Save failed: ${err.message}`, "error"); }
}

export async function loadProjectFromServer(projectId) {
  try {
    const resp = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
    if (!resp.ok) throw new Error("Project not found");
    const { project } = await resp.json();
    store.loadProjectData(project.data, { markSaved: true });
    showToast(`Loaded "${project.name}"`, "success");
  } catch (err) { showToast(`Could not load project: ${err.message}`, "error"); }
}

export async function deleteProjectFromServer(projectId) {
  const resp = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
  if (resp.ok) { await refreshProjectsAndPresets(); showToast("Project deleted", "info"); }
}

export async function saveCustomPresetToServer(name, component, category = "Custom") {
  const resp = await fetch("/api/presets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, category, description: "Saved custom component preset", component }),
  });
  if (resp.ok) { await refreshProjectsAndPresets(); showToast(`Saved preset "${name}"`, "success"); }
}

export async function deleteCustomPresetFromServer(presetId) {
  await fetch(`/api/presets/${encodeURIComponent(presetId)}`, { method: "DELETE" });
  await refreshProjectsAndPresets();
  showToast("Preset removed", "info");
}

export function exportProjectBundleFile() {
  const proj = JSON.parse(JSON.stringify(store.state.project));
  const safeSlug = (proj.name || "discord-project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
  downloadTextFile(`${safeSlug}.studio.json`, JSON.stringify(proj, null, 2));
  showToast("Exported sanitized project file", "success");
}

export function openImportJsonModal() {
  const html = `
    <p style="margin-top:0;color:var(--studio-text-2);font-size:12.5px;">
      Paste any official <strong>Discord API Message JSON</strong>, <strong>Modal Callback JSON</strong>, or <strong>Studio Project (.studio.json)</strong> below — or upload a JSON file.
    </p>
    <div class="form-group"><input type="file" id="import-json-file" accept=".json,application/json" class="form-input" /></div>
    <div class="form-group">
      <textarea id="import-json-textarea" class="form-textarea" style="min-height:200px;font-family:var(--font-mono);font-size:12px;" placeholder='{\n  "flags": 32768,\n  "components": [...]\n}'></textarea>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;">
      <button id="btn-cancel-import" class="btn btn-subtle btn-md">Cancel</button>
      <button id="btn-confirm-import" class="btn btn-primary btn-md">Import into Studio</button>
    </div>
  `;
  openStudioModal("Import Discord JSON Payload or Project", html, (card) => {
    const fileInp = card.querySelector("#import-json-file");
    const ta = card.querySelector("#import-json-textarea");
    fileInp.onchange = async () => { const f = fileInp.files?.[0]; if (f) ta.value = await f.text(); };
    card.querySelector("#btn-cancel-import").onclick = closeStudioModal;
    card.querySelector("#btn-confirm-import").onclick = () => {
      try {
        const parsed = JSON.parse(ta.value.trim());
        const res = importRawDiscordPayload(parsed);
        if (res.kind === "project") {
          store.loadProjectData(res.project);
          showToast(`Imported project "${esc(res.project.name || "Project")}"`, "success");
        } else if (res.kind === "modal") {
          store.mutateProject((p) => { p.modals.push(res.modal); p.activeModalIndex = p.modals.length - 1; });
          store.setUI({ entityTab: "modals" });
          store.select("modal", res.modal._uid);
          showToast(`Imported modal "${res.modal.title}"`, "success");
        } else {
          store.mutateProject((p) => { p.messages.push(res.message); p.activeMessageIndex = p.messages.length - 1; });
          store.setUI({ entityTab: "messages" });
          store.select("message", res.message._uid);
          showToast("Imported Discord message payload", "success");
        }
        closeStudioModal();
      } catch (err) { showToast(`Invalid JSON: ${err.message}`, "error"); }
    };
  });
}
