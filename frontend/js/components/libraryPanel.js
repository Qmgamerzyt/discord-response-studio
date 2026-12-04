import {
  COMPONENT_CATALOG, COMPONENT_TYPES, CONTAINER_CHILD_TYPES_SET,
  LABEL_CHILD_TYPES_SET, SELECT_TYPES_SET, V2_ONLY_TYPES_SET,
} from "../config/discordSpecs.js";
import { store } from "../state/store.js";
import { createAttachment, createComponent, createEmbed, createMessage, createModal, createPoll } from "./factory.js";
import { BUILTIN_PRESETS, getQuickStarterTemplates } from "../templates/builtinTemplates.js";
import {
  deleteCustomPresetFromServer, deleteProjectFromServer, exportProjectBundleFile,
  getCachedExamples, getCachedPresets, getCachedProjects, loadProjectFromServer,
  openImportJsonModal, saveCurrentProjectToServer,
} from "../projects/projectManager.js";
import { cloneWithFreshIds } from "../utils/id.js";
import { esc, showToast } from "../utils/dom.js";

const CATEGORIES = ["All", "Layout V2", "Content V2", "Interactive", "Modal V2", "Classic"];

export function insertComponentSmart(typeOrPresetObj, isPreset = false) {
  const comp = isPreset ? cloneWithFreshIds(typeOrPresetObj, true) : createComponent(Number(typeOrPresetObj));
  const ctype = Number(comp.type);

  const isModalComponent = ctype === 18 || (LABEL_CHILD_TYPES_SET.has(ctype) && store.state.entityTab === "modals") || [4, 19, 21, 22, 23].includes(ctype);
  if (isModalComponent || store.state.entityTab === "modals") {
    store.mutateProject((proj) => {
      if (!proj.modals.length) proj.modals.push(createModal("Interactive Modal"));
      const modal = proj.modals[proj.activeModalIndex || 0] || proj.modals[0];
      if (ctype === 18 || ctype === 10) {
        modal.components.push(comp);
        store.state.selection = { kind: "modal_component", uid: comp._uid };
      } else if (LABEL_CHILD_TYPES_SET.has(ctype)) {
        const wrapped = createComponent(COMPONENT_TYPES.LABEL);
        wrapped.label = `Select ${comp.custom_id || "Option"}`.slice(0, 45);
        wrapped.component = comp;
        modal.components.push(wrapped);
        store.state.selection = { kind: "modal_component", uid: wrapped._uid };
      }
    });
    store.setUI({ entityTab: "modals" });
    showToast("Added component to Modal", "success");
    return;
  }

  store.mutateProject((proj) => {
    const msg = proj.messages[proj.activeMessageIndex || 0] || proj.messages[0];
    if (!msg) return;

    if (V2_ONLY_TYPES_SET.has(ctype) && !msg.useComponentsV2) {
      msg.useComponentsV2 = true;
      msg.flags = { ...(msg.flags || {}), isComponentsV2: true };
      if (msg.content && msg.content.trim()) {
        msg.components.unshift({ _uid: cloneWithFreshIds({ type: 10 })._uid, type: 10, content: msg.content });
        msg.content = "";
      }
      msg.embeds = [];
      msg.poll = null;
      showToast("Switched message to Components V2 mode", "info");
    }

    const selUid = store.state.selection?.uid;
    const found = selUid ? store.findNodeByUid(selUid) : null;

    if (ctype === 11) {
      if (found?.node?.type === 9) {
        found.node.accessory = comp;
        store.state.selection = { kind: "component", uid: comp._uid };
        return;
      }
      const sec = createComponent(COMPONENT_TYPES.SECTION);
      sec.accessory = comp;
      msg.components.push(sec);
      store.state.selection = { kind: "component", uid: sec._uid };
      return;
    }

    if (ctype === 2) {
      if (found?.node?.type === 1 && (found.node.components || []).every((x) => x.type === 2) && found.node.components.length < 5) {
        found.node.components.push(comp);
        store.state.selection = { kind: "component", uid: comp._uid };
        return;
      }
      const row = { _uid: cloneWithFreshIds({})._uid, type: 1, components: [comp] };
      if (found?.node?.type === 17) found.node.components.push(row);
      else msg.components.push(row);
      store.state.selection = { kind: "component", uid: comp._uid };
      return;
    }

    if (SELECT_TYPES_SET.has(ctype)) {
      const row = { _uid: cloneWithFreshIds({})._uid, type: 1, components: [comp] };
      if (found?.node?.type === 17) found.node.components.push(row);
      else msg.components.push(row);
      store.state.selection = { kind: "component", uid: comp._uid };
      return;
    }

    if (found?.node?.type === 17 && CONTAINER_CHILD_TYPES_SET.has(ctype)) {
      found.node.components.push(comp);
      store.state.selection = { kind: "component", uid: comp._uid };
      return;
    }

    msg.components.push(comp);
    store.state.selection = { kind: "component", uid: comp._uid };
  });

  store.setUI({ entityTab: "messages" });
  showToast("Added component to message", "success");
}

export function renderLeftDrawer() {
  const host = document.getElementById("left-drawer-content");
  if (!host) return;
  const tab = store.state.leftTab;
  document.querySelectorAll("[data-left-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.leftTab === tab));

  if (tab === "library") {
    const q = (store.state.librarySearch || "").toLowerCase().trim();
    const cat = store.state.libraryCategory || "All";
    const classicItems = [
      { special: "embed", name: "Rich Embed", icon: "🪪", category: "Classic", desc: "Classic embed with author, title, color, 25 inline fields, images & footer." },
      { special: "poll", name: "Native Poll", icon: "📊", category: "Classic", desc: "Official Discord poll (up to 10 emoji answers & 32-day duration)." },
      { special: "attachment", name: "File Attachment", icon: "📁", category: "Classic", desc: "Upload local file or configure attachment:// reference." },
    ];

    const filteredComp = COMPONENT_CATALOG.filter((c) => {
      if (cat !== "All" && !(cat === "Layout V2" && (c.category === "Layout V2" || c.category === "Layout")) && c.category !== cat) return false;
      return !q || c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q) || String(c.type) === q;
    });
    const filteredClassic = classicItems.filter((c) => (cat === "All" || cat === "Classic") && (!q || c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)));

    host.innerHTML = `
      <input id="lib-search-input" type="search" class="search-input" placeholder="Search 20 components, embeds, polls..." value="${esc(store.state.librarySearch)}" />
      <div class="chip-bar">
        ${CATEGORIES.map((c) => `<button class="filter-chip ${cat === c ? "active" : ""}" data-lib-cat="${esc(c)}">${esc(c)}</button>`).join("")}
      </div>
      ${filteredClassic.length ? `
        <div class="lib-section-title">Message Blocks (Classic Mode)</div>
        <div class="lib-grid">
          ${filteredClassic.map((item) => `
            <div class="lib-card" data-add-special="${item.special}">
              <div class="lib-card-info">
                <div class="lib-card-title"><span>${item.icon}</span> <span>${esc(item.name)}</span></div>
                <div class="lib-card-desc">${esc(item.desc)}</div>
              </div>
              <span class="btn btn-subtle btn-xs">+ Add</span>
            </div>
          `).join("")}
        </div>
      ` : ""}
      <div class="lib-section-title">Discord Components (${filteredComp.length})</div>
      <div class="lib-grid">
        ${filteredComp.map((c) => `
          <div class="lib-card" data-add-comp-type="${c.type}" title="${esc(c.desc)}">
            <div class="lib-card-info">
              <div class="lib-card-title">
                <span>${c.icon}</span> <span>${esc(c.name)}</span>
                ${c.v2Only ? `<span class="badge-v2">V2</span>` : ""}
                <span style="font-size:10px;color:var(--studio-text-3);">#${c.type}</span>
              </div>
              <div class="lib-card-desc">${esc(c.desc)}</div>
            </div>
            <span class="btn btn-subtle btn-xs">+</span>
          </div>
        `).join("")}
      </div>
    `;

    const sInput = host.querySelector("#lib-search-input");
    if (sInput) {
      sInput.oninput = (e) => {
        store.state.librarySearch = e.target.value;
        renderLeftDrawer();
        const nextInp = document.getElementById("lib-search-input");
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length); }
      };
    }
    host.querySelectorAll("[data-lib-cat]").forEach((btn) => { btn.onclick = () => { store.state.libraryCategory = btn.dataset.libCat; renderLeftDrawer(); }; });
    host.querySelectorAll("[data-add-comp-type]").forEach((card) => { card.onclick = () => insertComponentSmart(Number(card.dataset.addCompType)); });
    host.querySelectorAll("[data-add-special]").forEach((card) => {
      card.onclick = () => {
        const sp = card.dataset.addSpecial;
        store.mutateProject((proj) => {
          const msg = proj.messages[proj.activeMessageIndex || 0];
          if (!msg) return;
          if (sp === "embed") {
            if (msg.useComponentsV2) { msg.useComponentsV2 = false; msg.flags.isComponentsV2 = false; msg.components = msg.components.filter((x) => x.type === 1); }
            const emb = createEmbed();
            msg.embeds.push(emb);
            store.state.selection = { kind: "embed", uid: emb._uid };
          } else if (sp === "poll") {
            if (msg.useComponentsV2) { msg.useComponentsV2 = false; msg.flags.isComponentsV2 = false; msg.components = msg.components.filter((x) => x.type === 1); }
            msg.poll = createPoll();
            store.state.selection = { kind: "poll", uid: msg._uid };
          } else if (sp === "attachment") {
            const att = createAttachment(msg.attachments.length, `asset_${msg.attachments.length + 1}.png`);
            msg.attachments.push(att);
            store.state.selection = { kind: "attachment", uid: att._uid };
          }
        });
        store.setUI({ entityTab: "messages" });
      };
    });
    return;
  }

  if (tab === "templates") {
    const starters = getQuickStarterTemplates();
    const examples = getCachedExamples();
    host.innerHTML = `
      <div class="lib-section-title">Example Bot Projects (${examples.length})</div>
      <div class="lib-grid">
        ${examples.map((ex, idx) => `
          <div class="lib-card" data-load-example="${idx}" style="align-items:flex-start;flex-direction:column;">
            <div class="lib-card-title">${esc(ex.name)}</div>
            <div style="font-size:11.5px;color:var(--studio-text-2);">${esc(ex.description)}</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
              ${(ex.tags || []).map((t) => `<span class="badge-v2">${esc(t)}</span>`).join("")}
            </div>
          </div>
        `).join("")}
      </div>
      <div class="lib-section-title">Quick Starter Blueprints</div>
      <div class="lib-grid">
        ${starters.map((st, idx) => `
          <div class="lib-card" data-load-starter="${idx}" style="align-items:flex-start;flex-direction:column;">
            <div class="lib-card-title">${esc(st.name)} <span class="badge-v2">${esc(st.badge)}</span></div>
            <div style="font-size:11.5px;color:var(--studio-text-2);">${esc(st.description)}</div>
          </div>
        `).join("")}
      </div>
    `;
    host.querySelectorAll("[data-load-example]").forEach((el) => {
      el.onclick = () => {
        const ex = examples[Number(el.dataset.loadExample)];
        if (ex?.data) { store.loadProjectData(ex.data); showToast(`Loaded template "${ex.name}"`, "success"); }
      };
    });
    host.querySelectorAll("[data-load-starter]").forEach((el) => {
      el.onclick = () => {
        const st = starters[Number(el.dataset.loadStarter)];
        if (st) { store.loadProjectData(st.build()); showToast(`Loaded blueprint "${st.name}"`, "success"); }
      };
    });
    return;
  }

  if (tab === "presets") {
    const customPresets = getCachedPresets();
    host.innerHTML = `
      <p style="margin-top:0;font-size:11.5px;color:var(--studio-text-3);">Click any preset to insert. Right-click any component in Builder to save custom presets.</p>
      ${customPresets.length ? `
        <div class="lib-section-title">Saved Presets (${customPresets.length})</div>
        <div class="lib-grid">
          ${customPresets.map((pr, idx) => `
            <div class="lib-card">
              <div class="lib-card-info" data-insert-custom-preset="${idx}">
                <div class="lib-card-title">⭐ ${esc(pr.name)}</div>
                <div class="lib-card-desc">${esc(pr.category)}</div>
              </div>
              <button class="node-act-btn" data-del-preset="${esc(pr.id)}">🗑️</button>
            </div>
          `).join("")}
        </div>
      ` : ""}
      <div class="lib-section-title">Built-in Component Presets</div>
      <div class="lib-grid">
        ${BUILTIN_PRESETS.map((bp, idx) => `
          <div class="lib-card" data-insert-builtin-preset="${idx}">
            <div class="lib-card-info">
              <div class="lib-card-title">⚡ ${esc(bp.name)}</div>
              <div class="lib-card-desc">${esc(bp.description)}</div>
            </div>
            <span class="btn btn-subtle btn-xs">Insert</span>
          </div>
        `).join("")}
      </div>
    `;
    host.querySelectorAll("[data-insert-builtin-preset]").forEach((el) => { el.onclick = () => insertComponentSmart(BUILTIN_PRESETS[Number(el.dataset.insertBuiltinPreset)].component, true); });
    host.querySelectorAll("[data-insert-custom-preset]").forEach((el) => { el.onclick = () => insertComponentSmart(customPresets[Number(el.dataset.insertCustomPreset)].component, true); });
    host.querySelectorAll("[data-del-preset]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); deleteCustomPresetFromServer(btn.dataset.delPreset); }; });
    return;
  }

  const projects = getCachedProjects();
  host.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
      <button id="btn-new-v2-proj" class="btn btn-primary btn-sm">+ New V2</button>
      <button id="btn-new-classic-proj" class="btn btn-secondary btn-sm">+ Classic</button>
      <button id="btn-proj-save-now" class="btn btn-subtle btn-sm">💾 Save</button>
      <button id="btn-proj-export-file" class="btn btn-subtle btn-sm">⬇️ Export</button>
    </div>
    <button id="btn-proj-import-file" class="btn btn-subtle btn-sm" style="width:100%;margin-bottom:12px;">📂 Import JSON / Project File</button>
    <div class="lib-section-title">Saved Local Projects (${projects.length})</div>
    ${projects.length === 0 ? `<div style="font-size:12px;color:var(--studio-text-3);">No saved projects yet. Click "Save" to persist in SQLite.</div>` : ""}
    <div class="lib-grid">
      ${projects.map((p) => `
        <div class="lib-card">
          <div class="lib-card-info" data-open-proj="${esc(p.id)}">
            <div class="lib-card-title">${esc(p.name)}</div>
            <div class="lib-card-desc">${p.messageCount} msg • ${p.modalCount} modal</div>
          </div>
          <button class="node-act-btn" data-del-proj="${esc(p.id)}">🗑️</button>
        </div>
      `).join("")}
    </div>
  `;
  host.querySelector("#btn-new-v2-proj").onclick = () => store.loadProjectData({ id: cloneWithFreshIds({})._uid, name: "New Components V2 Project", targetMode: "bot_channel", botProfile: { username: "Astra Bot", verified: true, roleColor: "#5865f2", channelName: "general" }, messages: [createMessage("Main V2 Response", true)], modals: [], workflows: [] });
  host.querySelector("#btn-new-classic-proj").onclick = () => store.loadProjectData({ id: cloneWithFreshIds({})._uid, name: "New Classic Embed Project", targetMode: "bot_channel", botProfile: { username: "Astra Bot", verified: true, roleColor: "#5865f2", channelName: "general" }, messages: [createMessage("Classic Response", false)], modals: [], workflows: [] });
  host.querySelector("#btn-proj-save-now").onclick = () => saveCurrentProjectToServer();
  host.querySelector("#btn-proj-export-file").onclick = () => exportProjectBundleFile();
  host.querySelector("#btn-proj-import-file").onclick = () => openImportJsonModal();
  host.querySelectorAll("[data-open-proj]").forEach((el) => { el.onclick = () => loadProjectFromServer(el.dataset.openProj); });
  host.querySelectorAll("[data-del-proj]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); deleteProjectFromServer(btn.dataset.delProj); }; });
}
