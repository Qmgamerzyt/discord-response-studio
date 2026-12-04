import { CALLBACK_TYPES } from "../config/discordSpecs.js";
import { createWorkflow } from "../components/factory.js";
import { store } from "../state/store.js";
import { esc, showToast } from "../utils/dom.js";

export function collectProjectCustomIds(project) {
  const ids = [];
  const walk = (list) => {
    for (const c of list || []) {
      if (c.custom_id) ids.push({ id: c.custom_id, type: c.type });
      if (c.components) walk(c.components);
      if (c.accessory?.custom_id) ids.push({ id: c.accessory.custom_id, type: c.accessory.type });
      if (c.component?.custom_id) ids.push({ id: c.component.custom_id, type: c.component.type });
    }
  };
  for (const m of project.messages || []) walk(m.components);
  for (const md of project.modals || []) if (md.custom_id) ids.push({ id: md.custom_id, type: "modal" });
  return ids;
}

export function renderWorkflowsCanvas(canvasHost) {
  const proj = store.state.project;
  const workflows = proj.workflows || [];
  const knownIds = collectProjectCustomIds(proj);

  canvasHost.innerHTML = `
    <div class="mode-banner v2-active">
      <div>
        <strong>⚡ Bot Interaction & Command Workflows</strong>
        <div style="font-size:11.5px;color:var(--studio-text-2);">Bind Slash Commands, Component custom_ids & Modal Submissions to Discord Callbacks.</div>
      </div>
      <button id="btn-add-workflow" class="btn btn-primary btn-xs">+ Add Interaction Flow</button>
    </div>
    <datalist id="project-custom-ids-list">${knownIds.map((x) => `<option value="${esc(x.id)}"></option>`).join("")}</datalist>
    ${workflows.map((wf, idx) => {
      const cb = Number(wf.callbackType || 4);
      return `
        <div class="inspector-card" style="border-left:3px solid var(--blurple);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
            <input type="text" class="form-input" data-wf-field="name" data-wf-idx="${idx}" value="${esc(wf.name)}" style="font-weight:700;" />
            <div style="display:flex;gap:4px;">
              <button class="btn btn-subtle btn-xs" data-sim-wf="${idx}">▶ Test</button>
              <button class="btn btn-danger btn-xs" data-del-wf="${idx}">✕</button>
            </div>
          </div>
          <div class="form-row" style="margin-bottom:8px;">
            <div>
              <label class="form-label">Trigger Source</label>
              <select class="form-select" data-wf-field="triggerType" data-wf-idx="${idx}">
                <option value="slash_command" ${wf.triggerType === "slash_command" ? "selected" : ""}>Slash Command (/cmd)</option>
                <option value="button" ${wf.triggerType === "button" ? "selected" : ""}>Button (custom_id)</option>
                <option value="select_menu" ${wf.triggerType === "select_menu" ? "selected" : ""}>Select Menu (custom_id)</option>
                <option value="modal_submit" ${wf.triggerType === "modal_submit" ? "selected" : ""}>Modal Submit (custom_id)</option>
                <option value="autocomplete" ${wf.triggerType === "autocomplete" ? "selected" : ""}>Command Autocomplete</option>
              </select>
            </div>
            <div>
              <label class="form-label">Command / custom_id</label>
              <input type="text" list="project-custom-ids-list" class="form-input" data-wf-field="triggerId" data-wf-idx="${idx}" value="${esc(wf.triggerId)}" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Discord Interaction Callback Type</label>
            <select class="form-select" data-wf-field="callbackType" data-wf-idx="${idx}">
              ${CALLBACK_TYPES.map((ct) => `<option value="${ct.value}" ${cb === ct.value ? "selected" : ""}>${esc(ct.name)}</option>`).join("")}
            </select>
          </div>
          ${cb === 9 ? `
            <div class="form-group">
              <label class="form-label">Target Popup Modal</label>
              <select class="form-select" data-wf-field="targetModalUid" data-wf-idx="${idx}">
                <option value="">-- Choose Modal --</option>
                ${(proj.modals || []).map((m) => `<option value="${esc(m._uid)}" ${wf.targetModalUid === m._uid ? "selected" : ""}>${esc(m.name)}</option>`).join("")}
              </select>
            </div>
          ` : cb === 8 ? `
            <div class="form-group">
              <label class="form-label">Autocomplete Choices (JSON)</label>
              <textarea class="form-textarea" data-wf-autocomplete="${idx}" style="font-family:var(--font-mono);font-size:11.5px;min-height:60px;">${esc(JSON.stringify(wf.autocompleteChoices || []))}</textarea>
            </div>
          ` : cb === 12 ? `<div style="font-size:12px;color:var(--studio-text-3);">Launches Embedded Activity.</div>` : `
            <div class="form-row">
              <div>
                <label class="form-label">Response / Updated Message</label>
                <select class="form-select" data-wf-field="targetMessageUid" data-wf-idx="${idx}">
                  <option value="">-- Choose Message --</option>
                  ${(proj.messages || []).map((m) => `<option value="${esc(m._uid)}" ${wf.targetMessageUid === m._uid ? "selected" : ""}>${esc(m.name)}</option>`).join("")}
                </select>
              </div>
              <div style="display:flex;align-items:flex-end;">
                <label class="toggle-row" style="width:100%;margin:0;">
                  <span>Ephemeral (64)</span>
                  <input type="checkbox" data-wf-check="ephemeral" data-wf-idx="${idx}" ${wf.ephemeral ? "checked" : ""} />
                </label>
              </div>
            </div>
          `}
        </div>
      `;
    }).join("")}
  `;

  canvasHost.querySelector("#btn-add-workflow").onclick = () => store.mutateProject((p) => p.workflows.push(createWorkflow(p.messages[0]?._uid || "", "")));
  canvasHost.querySelectorAll("[data-del-wf]").forEach((btn) => { btn.onclick = () => store.mutateProject((p) => p.workflows.splice(Number(btn.dataset.delWf), 1)); });
  canvasHost.querySelectorAll("[data-wf-field]").forEach((inp) => {
    const fn = () => store.mutateProject((p) => {
      const idx = Number(inp.dataset.wfIdx);
      const fld = inp.dataset.wfField;
      if (p.workflows[idx]) p.workflows[idx][fld] = fld === "callbackType" ? Number(inp.value) : inp.value;
    }, { recordHistory: fld === "callbackType" });
    const fld = inp.dataset.wfField;
    inp.onchange = fn;
    if (inp.tagName === "INPUT") inp.oninput = fn;
  });
  canvasHost.querySelectorAll("[data-wf-check]").forEach((chk) => { chk.onchange = () => store.mutateProject((p) => { p.workflows[Number(chk.dataset.wfIdx)][chk.dataset.wfCheck] = chk.checked; }); });
  canvasHost.querySelectorAll("[data-wf-autocomplete]").forEach((ta) => {
    ta.onchange = () => {
      try { store.mutateProject((p) => { p.workflows[Number(ta.dataset.wfAutocomplete)].autocompleteChoices = JSON.parse(ta.value); }); }
      catch { showToast("Invalid JSON array", "error"); }
    };
  });
  canvasHost.querySelectorAll("[data-sim-wf]").forEach((btn) => {
    btn.onclick = () => {
      const wf = store.state.project.workflows[Number(btn.dataset.simWf)];
      if (wf && window.__triggerStudioWorkflow) window.__triggerStudioWorkflow(wf);
    };
  });
}
