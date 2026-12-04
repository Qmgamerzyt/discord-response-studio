import { createMessage, createModal, createWorkflow } from "../components/factory.js";
import { cloneWithFreshIds, uid } from "../utils/id.js";
import { debounce } from "../utils/dom.js";

const MAX_HISTORY = 60;
const LOCAL_AUTOSAVE_KEY = "discord_response_studio_autosave_v2";

function createInitialProject() {
  const msg = createMessage("Main Response", true);
  const modal = createModal("Support Modal V2");
  return {
    id: uid("proj"),
    name: "Astra V2 Bot Response",
    description: "Designed in Ultimate Discord Response Studio",
    tags: ["Components V2"],
    targetMode: "bot_channel",
    botProfile: { username: "Astra Bot", avatarUrl: "", verified: true, roleColor: "#5865f2", channelName: "bot-commands" },
    activeMessageIndex: 0,
    activeModalIndex: 0,
    messages: [msg],
    modals: [modal],
    workflows: [createWorkflow(msg._uid, "")],
  };
}

class StudioStore {
  constructor() {
    let initial = createInitialProject();
    try {
      const cached = localStorage.getItem(LOCAL_AUTOSAVE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.messages) && parsed.messages.length > 0) initial = parsed;
      }
    } catch {}

    this.state = {
      project: initial,
      dirty: false,
      leftTab: "library",
      rightTab: "inspector",
      entityTab: "messages",
      centerView: "split",
      mobilePane: "builder",
      previewDevice: "pc",
      discordTheme: "dark",
      playMode: true,
      librarySearch: "",
      libraryCategory: "All",
      selection: { kind: "message", uid: initial.messages[0]?._uid || "" },
      sim: {
        activeModal: null, ephemeralMessages: [], openSelectUids: {},
        selectedValues: {}, pollVotes: {}, revealedSpoilers: {}, thinkingText: "", interactionLog: [],
      },
      compiled: {
        payload: {}, modalPayloads: [],
        validation: { valid: true, errorCount: 0, warningCount: 0, messages: [], modals: [] },
        exports: { discordJs: "", pythonHttpx: "", curl: "" },
      },
      clipboard: null,
    };

    this.undoStack = [];
    this.redoStack = [];
    this.listeners = new Set();
    this._debouncedCompile = debounce(() => this.syncCompileWithBackend(), 160);
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  notify(reason = "update") {
    for (const fn of this.listeners) {
      try { fn(this.state, reason); } catch (err) { console.error(err); }
    }
  }

  _snapshotProject() { return JSON.parse(JSON.stringify(this.state.project)); }

  pushHistory() {
    this.undoStack.push(this._snapshotProject());
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (!this.canUndo()) return;
    this.redoStack.push(this._snapshotProject());
    this.state.project = this.undoStack.pop();
    this.state.dirty = true;
    this._persistLocal();
    this.notify("undo");
    this._debouncedCompile();
  }

  redo() {
    if (!this.canRedo()) return;
    this.undoStack.push(this._snapshotProject());
    this.state.project = this.redoStack.pop();
    this.state.dirty = true;
    this._persistLocal();
    this.notify("redo");
    this._debouncedCompile();
  }

  _persistLocal() {
    try { localStorage.setItem(LOCAL_AUTOSAVE_KEY, JSON.stringify(this.state.project)); } catch {}
  }

  mutateProject(mutatorFn, { recordHistory = true, reason = "project" } = {}) {
    if (recordHistory) this.pushHistory();
    mutatorFn(this.state.project);
    this.state.dirty = true;
    this._persistLocal();
    this.notify(reason);
    this._debouncedCompile();
  }

  loadProjectData(projectData, { markSaved = false } = {}) {
    this.pushHistory();
    this.state.project = JSON.parse(JSON.stringify(projectData));
    if (!Array.isArray(this.state.project.messages) || !this.state.project.messages.length) {
      this.state.project.messages = [createMessage("Main Response", false)];
    }
    if (!Array.isArray(this.state.project.modals)) this.state.project.modals = [];
    if (!Array.isArray(this.state.project.workflows)) this.state.project.workflows = [];
    this.state.project.activeMessageIndex = 0;
    this.state.project.activeModalIndex = 0;
    this.state.selection = { kind: "message", uid: this.state.project.messages[0]._uid };
    this.state.sim.activeModal = null;
    this.state.sim.ephemeralMessages = [];
    this.state.dirty = !markSaved;
    this._persistLocal();
    this.notify("load_project");
    this.syncCompileWithBackend();
  }

  setUI(patch, reason = "ui") {
    Object.assign(this.state, patch);
    this.notify(reason);
  }

  select(kind, nodeUid, switchMobileInspect = false) {
    this.state.selection = { kind, uid: nodeUid };
    if (switchMobileInspect && window.innerWidth < 1024) {
      this.state.mobilePane = "inspect";
      this.state.rightTab = "inspector";
    }
    this.notify("select");
  }

  getActiveMessage() {
    const msgs = this.state.project.messages || [];
    return msgs[Math.max(0, Math.min(this.state.project.activeMessageIndex || 0, msgs.length - 1))] || null;
  }

  getActiveModal() {
    const modals = this.state.project.modals || [];
    if (!modals.length) return null;
    return modals[Math.max(0, Math.min(this.state.project.activeModalIndex || 0, modals.length - 1))] || null;
  }

  copyToClipboard(kind, data) {
    this.state.clipboard = { kind, data: cloneWithFreshIds(data, true) };
    this.notify("clipboard");
  }

  findNodeByUid(targetUid) {
    const proj = this.state.project;
    for (const m of proj.messages || []) {
      if (m._uid === targetUid) return { kind: "message", node: m, parent: proj.messages };
      for (const e of m.embeds || []) if (e._uid === targetUid) return { kind: "embed", node: e, parent: m.embeds, message: m };
      for (const a of m.attachments || []) if (a._uid === targetUid) return { kind: "attachment", node: a, parent: m.attachments, message: m };
      const fc = this._walkFindComp(m.components || [], targetUid, m.components);
      if (fc) return { kind: "component", ...fc, message: m };
    }
    for (const md of proj.modals || []) {
      if (md._uid === targetUid) return { kind: "modal", node: md, parent: proj.modals };
      const fmc = this._walkFindComp(md.components || [], targetUid, md.components);
      if (fmc) return { kind: "modal_component", ...fmc, modal: md };
    }
    for (const wf of proj.workflows || []) if (wf._uid === targetUid) return { kind: "workflow", node: wf, parent: proj.workflows };
    return null;
  }

  _walkFindComp(list, targetUid, parentArray, parentComp = null) {
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c._uid === targetUid) return { node: c, parentArray, index: i, parentComp };
      if (Array.isArray(c.components)) {
        const sub = this._walkFindComp(c.components, targetUid, c.components, c);
        if (sub) return sub;
      }
      if (c.accessory && c.accessory._uid === targetUid) return { node: c.accessory, parentArray: null, index: -1, parentComp: c, isAccessory: true };
      if (c.component && c.component._uid === targetUid) return { node: c.component, parentArray: null, index: -1, parentComp: c, isLabelChild: true };
    }
    return null;
  }

  async syncCompileWithBackend() {
    try {
      const resp = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: this.state.project,
          messageIndex: this.state.project.activeMessageIndex || 0,
          modalIndex: this.state.project.activeModalIndex || 0,
          targetMode: this.state.project.targetMode || "bot_channel",
        }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      this.state.compiled = { payload: data.payload, modalPayloads: data.modalPayloads || [], validation: data.validation, exports: data.exports };
      this.notify("compiled");
    } catch (err) {
      console.warn("Compile sync warning:", err);
    }
  }
}

export const store = new StudioStore();
