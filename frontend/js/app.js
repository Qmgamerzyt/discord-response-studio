import { store } from "./state/store.js";
import { renderLeftDrawer } from "./components/libraryPanel.js";
import { renderWorkspace } from "./editors/workspaceEditor.js";
import { renderRightDrawer } from "./editors/propertyInspector.js";
import { updateValidationBadges } from "./editors/validationPanel.js";
import { renderDiscordPreview } from "./preview/discordPreview.js";
import { openExportHubModal, openSendToDiscordModal } from "./export/exportModal.js";
import { openImportJsonModal, refreshProjectsAndPresets, saveCurrentProjectToServer } from "./projects/projectManager.js";
import { cloneWithFreshIds } from "./utils/id.js";
import { closeStudioModal, openStudioModal, showToast } from "./utils/dom.js";

function syncTopbarAndShell(state) {
  const shell = document.getElementById("studio-app");
  if (shell) shell.dataset.mobilePane = state.mobilePane;

  const pName = document.getElementById("project-name-input");
  if (pName && document.activeElement !== pName) pName.value = state.project.name || "Untitled Project";

  const dot = document.getElementById("save-status-dot");
  const txt = document.getElementById("save-status-text");
  if (dot && txt) { dot.className = `status-dot ${state.dirty ? "dirty" : "saved"}`; txt.textContent = state.dirty ? "Save*" : "Saved"; }

  const undoBtn = document.getElementById("btn-undo");
  const redoBtn = document.getElementById("btn-redo");
  if (undoBtn) undoBtn.disabled = !store.canUndo();
  if (redoBtn) redoBtn.disabled = !store.canRedo();

  const tMode = document.getElementById("target-mode-select");
  if (tMode && tMode.value !== state.project.targetMode) tMode.value = state.project.targetMode || "bot_channel";

  document.getElementById("btn-device-pc")?.classList.toggle("active", state.previewDevice === "pc");
  document.getElementById("btn-device-mobile")?.classList.toggle("active", state.previewDevice === "mobile");

  const themeSel = document.getElementById("discord-theme-select");
  if (themeSel && themeSel.value !== state.discordTheme) themeSel.value = state.discordTheme;

  const playState = document.getElementById("play-mode-state");
  if (playState) playState.textContent = state.playMode ? "ON" : "OFF";

  const splitEl = document.getElementById("center-split-container");
  if (splitEl) splitEl.dataset.view = state.centerView;
  document.querySelectorAll("[data-center-view]").forEach((btn) => btn.classList.toggle("active", btn.dataset.centerView === state.centerView));
  document.querySelectorAll("[data-mob-target]").forEach((btn) => btn.classList.toggle("active", btn.dataset.mobTarget === state.mobilePane));

  updateValidationBadges();
}

function bindGlobalEvents() {
  document.getElementById("project-name-input").oninput = (e) => {
    store.state.project.name = e.target.value;
    store.state.dirty = true;
    syncTopbarAndShell(store.state);
  };
  document.getElementById("btn-save-project").onclick = () => saveCurrentProjectToServer();
  document.getElementById("btn-undo").onclick = () => store.undo();
  document.getElementById("btn-redo").onclick = () => store.redo();
  document.getElementById("target-mode-select").onchange = (e) => store.mutateProject((p) => { p.targetMode = e.target.value; });
  document.getElementById("btn-device-pc").onclick = () => store.setUI({ previewDevice: "pc" });
  document.getElementById("btn-device-mobile").onclick = () => store.setUI({ previewDevice: "mobile" });
  document.getElementById("discord-theme-select").onchange = (e) => store.setUI({ discordTheme: e.target.value });
  document.getElementById("btn-validation-badge").onclick = () => store.setUI({ rightTab: "issues", mobilePane: "inspect" });
  document.getElementById("btn-import-json").onclick = () => openImportJsonModal();
  document.getElementById("btn-open-export").onclick = () => openExportHubModal();
  document.getElementById("btn-open-send").onclick = () => openSendToDiscordModal();
  document.getElementById("btn-play-mode").onclick = () => store.setUI({ playMode: !store.state.playMode });

  document.querySelectorAll("[data-left-tab]").forEach((btn) => { btn.onclick = () => store.setUI({ leftTab: btn.dataset.leftTab }); });
  document.querySelectorAll("[data-right-tab]").forEach((btn) => { btn.onclick = () => store.setUI({ rightTab: btn.dataset.rightTab }); });
  document.querySelectorAll("[data-entity-tab]").forEach((btn) => {
    btn.onclick = () => {
      const next = btn.dataset.entityTab;
      store.setUI({ entityTab: next });
      if (next === "modals" && store.getActiveModal()) store.select("modal", store.getActiveModal()._uid);
      else if (next === "messages" && store.getActiveMessage()) store.select("message", store.getActiveMessage()._uid);
    };
  });
  document.querySelectorAll("[data-center-view]").forEach((btn) => { btn.onclick = () => store.setUI({ centerView: btn.dataset.centerView }); });
  document.querySelectorAll("[data-mob-target]").forEach((btn) => {
    btn.onclick = () => {
      const target = btn.dataset.mobTarget;
      if (target === "send") {
        openStudioModal("Export, Import & Send Actions", `
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button id="mob-act-send" class="btn btn-primary btn-md">🚀 Send via Webhook or Bot Token</button>
            <button id="mob-act-export" class="btn btn-secondary btn-md">💻 Export JSON / Discord.js / Python / cURL</button>
            <button id="mob-act-import" class="btn btn-subtle btn-md">📂 Import Discord JSON or Studio Project</button>
            <button id="mob-act-save" class="btn btn-subtle btn-md">💾 Save Project to Local SQLite</button>
          </div>`, (card) => {
          card.querySelector("#mob-act-send").onclick = () => { closeStudioModal(); openSendToDiscordModal(); };
          card.querySelector("#mob-act-export").onclick = () => { closeStudioModal(); openExportHubModal(); };
          card.querySelector("#mob-act-import").onclick = () => { closeStudioModal(); openImportJsonModal(); };
          card.querySelector("#mob-act-save").onclick = () => { closeStudioModal(); saveCurrentProjectToServer(); };
        });
        return;
      }
      store.setUI({ mobilePane: target });
    };
  });

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveCurrentProjectToServer(); return; }
    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey && !isTyping) { e.preventDefault(); store.undo(); return; }
    if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) && !isTyping) { e.preventDefault(); store.redo(); return; }
    if (mod && e.key.toLowerCase() === "c" && !isTyping) {
      const found = store.findNodeByUid(store.state.selection?.uid);
      if (found && ["component", "modal_component", "embed"].includes(found.kind)) { e.preventDefault(); store.copyToClipboard(found.kind, found.node); showToast("Copied element", "info"); }
      return;
    }
    if (mod && e.key.toLowerCase() === "v" && !isTyping && store.state.clipboard) {
      e.preventDefault();
      store.mutateProject((p) => {
        const pasted = cloneWithFreshIds(store.state.clipboard.data, true);
        const msg = p.messages[p.activeMessageIndex || 0];
        if (store.state.clipboard.kind === "embed" && msg && !msg.useComponentsV2) msg.embeds.push(pasted);
        else if (msg) msg.components.push(pasted);
      });
      showToast("Pasted element", "success");
    }
  });
}

async function initStudio() {
  bindGlobalEvents();
  store.subscribe((state, reason) => {
    syncTopbarAndShell(state);
    if (reason !== "typing" && reason !== "sim" && reason !== "compiled") {
      renderLeftDrawer();
      renderWorkspace();
    }
    renderRightDrawer(reason);
    renderDiscordPreview();
  });
  syncTopbarAndShell(store.state);
  renderLeftDrawer();
  renderWorkspace();
  renderRightDrawer("init");
  renderDiscordPreview();
  await refreshProjectsAndPresets();
  await store.syncCompileWithBackend();
}

initStudio();
