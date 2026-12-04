import { COMPONENT_BY_TYPE, COMPONENT_TYPES, CONTAINER_CHILD_TYPES_SET, LABEL_CHILD_TYPES_SET } from "../config/discordSpecs.js";
import { store } from "../state/store.js";
import { convertMessageToV2, createAttachment, createComponent, createEmbed, createMessage, createModal, createPoll } from "../components/factory.js";
import { renderWorkflowsCanvas } from "./actionWorkflowEditor.js";
import { openContextMenu } from "../components/contextMenu.js";
import { saveCustomPresetToServer } from "../projects/projectManager.js";
import { cloneWithFreshIds } from "../utils/id.js";
import { clearDragPayload, getDragPayload, moveArrayItem, setDragPayload } from "../utils/dragDrop.js";
import { esc, readFileAsDataUrl, showToast } from "../utils/dom.js";

function summarizeComponent(c) {
  const t = Number(c.type);
  if (t === 1) return `${(c.components || []).length} interactive item(s)`;
  if (t === 2) return `${c.emoji ? `${typeof c.emoji === "string" ? c.emoji : "😀"} ` : ""}${c.label || (c.style === 6 ? `SKU: ${c.sku_id}` : "(icon)")}`;
  if ([3, 5, 6, 7, 8].includes(t)) return `${c.placeholder || c.custom_id || "Select Menu"}`;
  if (t === 4) return `${c.style === 2 ? "Paragraph" : "Short"} • ${c.custom_id}`;
  if (t === 9) return `${(c.components || []).length} text(s) + ${c.accessory?.type === 11 ? "Thumbnail" : "Button"}`;
  if (t === 10) return (c.content || "").replace(/\s+/g, " ").slice(0, 60);
  if (t === 11) return c.url || "Thumbnail";
  if (t === 12) return `${(c.items || []).length} media item(s)`;
  if (t === 13) return c.url || "attachment://";
  if (t === 14) return `${c.divider !== false ? "Divider" : "Spacer"} (${c.spacing === 2 ? "Large" : "Small"})`;
  if (t === 17) return `${c.accent_color || "No accent"} • ${(c.components || []).length} child(ren)`;
  if (t === 18) return `${c.label || "Label"} → #${c.component?.type || "?"}`;
  if (t === 19) return `Max ${c.max_values || 1} file(s) • ${c.custom_id}`;
  if (t === 21 || t === 22) return `${(c.options || []).length} option(s) • ${c.custom_id}`;
  if (t === 23) return `${c.custom_id}`;
  return `Type ${t}`;
}

function renderComponentTreeHtml(list, kind = "component", parentUid = "root") {
  if (!list || !list.length) return "";
  const selUid = store.state.selection?.uid;
  return list.map((comp, idx) => {
    const meta = COMPONENT_BY_TYPE[comp.type] || { name: `Type ${comp.type}`, icon: "🔹" };
    const isSelected = selUid === comp._uid;
    let childrenHtml = "";

    if (comp.type === 17) {
      childrenHtml = `
        <div class="tree-children">
          ${renderComponentTreeHtml(comp.components || [], kind, comp._uid)}
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="10">+ Text</button>
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="9">+ Section</button>
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="12">+ Gallery</button>
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="14">+ Separator</button>
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="1">+ Action Row</button>
            <button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="13">+ File</button>
          </div>
        </div>`;
    } else if (comp.type === 9) {
      const accMeta = COMPONENT_BY_TYPE[comp.accessory?.type] || { icon: "🎯", name: "Accessory" };
      const accSelected = comp.accessory && selUid === comp.accessory._uid;
      childrenHtml = `
        <div class="tree-children">
          ${renderComponentTreeHtml(comp.components || [], kind, comp._uid)}
          ${(comp.components || []).length < 3 ? `<button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="10" style="margin-bottom:6px;">+ Add Section Text</button>` : ""}
          ${comp.accessory ? `
            <div class="tree-node ${accSelected ? "selected" : ""}" data-select-uid="${esc(comp.accessory._uid)}" data-select-kind="${kind}">
              <div class="tree-node-row">
                <span class="node-type-tag">${accMeta.icon} Accessory: ${esc(accMeta.name)}</span>
                <span class="node-summary">${esc(summarizeComponent(comp.accessory))}</span>
                <button class="btn btn-subtle btn-xs" data-swap-accessory="${esc(comp._uid)}">Swap Btn/Thumb</button>
              </div>
            </div>` : ""}
        </div>`;
    } else if (comp.type === 1) {
      const hasSelect = (comp.components || []).some((x) => [3, 5, 6, 7, 8].includes(x.type));
      childrenHtml = `
        <div class="tree-children">
          ${renderComponentTreeHtml(comp.components || [], kind, comp._uid)}
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
            ${!hasSelect && (comp.components || []).length < 5 ? `<button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="2">+ Button</button>` : ""}
            ${(comp.components || []).length === 0 ? `<button class="btn btn-subtle btn-xs" data-add-child="${esc(comp._uid)}" data-child-type="3">+ String Select</button>` : ""}
          </div>
        </div>`;
    } else if (comp.type === 18 && comp.component) {
      const innerMeta = COMPONENT_BY_TYPE[comp.component.type] || { icon: "⌨️", name: "Input" };
      const innerSel = selUid === comp.component._uid;
      childrenHtml = `
        <div class="tree-children">
          <div class="tree-node ${innerSel ? "selected" : ""}" data-select-uid="${esc(comp.component._uid)}" data-select-kind="${kind}">
            <div class="tree-node-row">
              <span class="node-type-tag">${innerMeta.icon} ${esc(innerMeta.name)}</span>
              <span class="node-summary">${esc(summarizeComponent(comp.component))}</span>
              <select class="select-compact" data-change-label-child="${esc(comp._uid)}">
                ${[4, 3, 5, 6, 7, 8, 19, 21, 22, 23].map((t) => `<option value="${t}" ${comp.component.type === t ? "selected" : ""}>${esc(COMPONENT_BY_TYPE[t]?.name || t)}</option>`).join("")}
              </select>
            </div>
          </div>
        </div>`;
    }

    return `
      <div class="tree-node ${isSelected ? "selected" : ""}" draggable="true" data-tree-uid="${esc(comp._uid)}" data-parent-uid="${esc(parentUid)}" data-tree-idx="${idx}" data-select-uid="${esc(comp._uid)}" data-select-kind="${kind}">
        <div class="tree-node-row">
          <span class="drag-handle">⠿</span>
          <span class="node-type-tag">${meta.icon} ${esc(meta.name)}</span>
          <span class="node-summary">${esc(summarizeComponent(comp))}</span>
          <div class="node-actions">
            <button class="node-act-btn" data-move-dir="-1" data-node-uid="${esc(comp._uid)}">↑</button>
            <button class="node-act-btn" data-move-dir="1" data-node-uid="${esc(comp._uid)}">↓</button>
            <button class="node-act-btn" data-node-menu="${esc(comp._uid)}" data-node-kind="${kind}">⋮</button>
          </div>
        </div>
        ${childrenHtml}
      </div>`;
  }).join("");
}

function openNodeActionsMenu(x, y, nodeUid, kind) {
  const found = store.findNodeByUid(nodeUid);
  if (!found) return;
  const clip = store.state.clipboard;
  openContextMenu(x, y, [
    { label: "⚙️ Edit Properties", action: () => store.select(kind, nodeUid, true) },
    {
      label: "📑 Duplicate", disabled: !found.parentArray,
      action: () => store.mutateProject(() => {
        const cur = store.findNodeByUid(nodeUid);
        if (cur?.parentArray) {
          const copy = cloneWithFreshIds(cur.node, true);
          cur.parentArray.splice(cur.index + 1, 0, copy);
          store.state.selection = { kind, uid: copy._uid };
        }
      }),
    },
    { label: "📋 Copy Component", action: () => { store.copyToClipboard(kind, found.node); showToast("Copied component", "info"); } },
    {
      label: "📥 Paste After", disabled: !clip || !found.parentArray,
      action: () => store.mutateProject(() => {
        const cur = store.findNodeByUid(nodeUid);
        if (cur?.parentArray && store.state.clipboard) {
          const pasted = cloneWithFreshIds(store.state.clipboard.data, true);
          cur.parentArray.splice(cur.index + 1, 0, pasted);
          store.state.selection = { kind, uid: pasted._uid };
        }
      }),
    },
    {
      label: "⭐ Save as Custom Preset",
      action: () => {
        const meta = COMPONENT_BY_TYPE[found.node.type];
        saveCustomPresetToServer(meta ? `${meta.name} Preset` : "Custom Preset", found.node, meta?.category || "Custom");
      },
    },
    { separator: true },
    {
      label: "🗑️ Delete", danger: true, disabled: !found.parentArray && !found.parent,
      action: () => store.mutateProject(() => {
        const cur = store.findNodeByUid(nodeUid);
        if (cur?.parentArray) cur.parentArray.splice(cur.index, 1);
        else if (Array.isArray(cur?.parent)) {
          const idx = cur.parent.findIndex((x) => x._uid === nodeUid);
          if (idx >= 0) cur.parent.splice(idx, 1);
        }
      }),
    },
  ]);
}

export function renderWorkspace() {
  const strip = document.getElementById("entity-strip");
  const canvas = document.getElementById("builder-canvas");
  if (!strip || !canvas) return;

  const proj = store.state.project;
  const entityTab = store.state.entityTab;
  document.querySelectorAll("[data-entity-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.entityTab === entityTab));

  if (entityTab === "workflows") {
    strip.innerHTML = `<span style="font-size:12px;color:var(--studio-text-2);">Configure commands, button clicks, select choices & modal submissions</span>`;
    renderWorkflowsCanvas(canvas);
    return;
  }

  if (entityTab === "modals") {
    const modals = proj.modals || [];
    const activeIdx = Math.max(0, Math.min(proj.activeModalIndex || 0, modals.length - 1));
    strip.innerHTML = `
      ${modals.map((m, i) => `<button class="entity-pill ${i === activeIdx ? "active" : ""}" data-select-modal-idx="${i}">🪟 ${esc(m.name || `Modal ${i + 1}`)}</button>`).join("")}
      <button id="btn-add-modal" class="btn btn-primary btn-xs">+ Modal</button>
    `;
    strip.querySelectorAll("[data-select-modal-idx]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.selectModalIdx);
        store.state.project.activeModalIndex = idx;
        store.select("modal", modals[idx]._uid);
        store.syncCompileWithBackend();
      };
    });
    strip.querySelector("#btn-add-modal").onclick = () => store.mutateProject((p) => {
      const md = createModal(`Modal ${p.modals.length + 1}`);
      p.modals.push(md);
      p.activeModalIndex = p.modals.length - 1;
      store.state.selection = { kind: "modal", uid: md._uid };
    });

    const modal = modals[activeIdx];
    if (!modal) {
      canvas.innerHTML = `<div class="inspector-card">No modals yet. Click <strong>+ Modal</strong> above to design a Discord Popup Form!</div>`;
      return;
    }

    canvas.innerHTML = `
      <div class="mode-banner v2-active" id="modal-root-banner" style="cursor:pointer;">
        <div>
          <strong>🪟 ${esc(modal.title || "Untitled Modal")}</strong>
          <div style="font-size:11.5px;color:var(--studio-text-2);">custom_id: <code>${esc(modal.custom_id)}</code> • ${(modal.components || []).length}/5 components</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button id="btn-test-modal-live" class="btn btn-primary btn-xs">👁️ Open in Preview</button>
          <button id="btn-del-active-modal" class="btn btn-danger btn-xs">Delete</button>
        </div>
      </div>
      <div class="builder-section">
        <div class="builder-section-header">
          <span class="builder-section-title">Modal V2 Components (1–5)</span>
          <div style="display:flex;gap:4px;">
            <button id="btn-modal-add-label" class="btn btn-subtle btn-xs">+ Label + Input</button>
            <button id="btn-modal-add-text" class="btn btn-subtle btn-xs">+ Text Display</button>
          </div>
        </div>
        ${renderComponentTreeHtml(modal.components || [], "modal_component", modal._uid)}
      </div>
    `;
    canvas.querySelector("#modal-root-banner").onclick = (e) => { if (!e.target.closest("button")) store.select("modal", modal._uid, true); };
    canvas.querySelector("#btn-test-modal-live").onclick = () => {
      store.state.sim.activeModal = JSON.parse(JSON.stringify(modal));
      if (window.innerWidth < 1024) store.state.mobilePane = "preview";
      store.notify("sim");
    };
    canvas.querySelector("#btn-del-active-modal").onclick = () => store.mutateProject((p) => { p.modals.splice(activeIdx, 1); p.activeModalIndex = 0; });
    canvas.querySelector("#btn-modal-add-label").onclick = () => {
      if ((modal.components || []).length >= 5) return showToast("Max 5 modal components.", "warning");
      store.mutateProject((p) => {
        const lbl = createComponent(COMPONENT_TYPES.LABEL);
        p.modals[activeIdx].components.push(lbl);
        store.state.selection = { kind: "modal_component", uid: lbl._uid };
      });
    };
    canvas.querySelector("#btn-modal-add-text").onclick = () => {
      if ((modal.components || []).length >= 5) return showToast("Max 5 modal components.", "warning");
      store.mutateProject((p) => {
        const td = createComponent(COMPONENT_TYPES.TEXT_DISPLAY);
        p.modals[activeIdx].components.push(td);
        store.state.selection = { kind: "modal_component", uid: td._uid };
      });
    };
    bindTreeInteractions(canvas);
    return;
  }

  const messages = proj.messages || [];
  const activeIdx = Math.max(0, Math.min(proj.activeMessageIndex || 0, messages.length - 1));
  const msg = messages[activeIdx];

  strip.innerHTML = `
    ${messages.map((m, i) => `<button class="entity-pill ${i === activeIdx ? "active" : ""}" data-select-msg-idx="${i}">${m.useComponentsV2 ? "⚡" : "💬"} ${esc(m.name || `Message ${i + 1}`)}</button>`).join("")}
    <button id="btn-add-msg-v2" class="btn btn-primary btn-xs">+ V2 Msg</button>
    <button id="btn-add-msg-classic" class="btn btn-subtle btn-xs">+ Classic Msg</button>
  `;
  strip.querySelectorAll("[data-select-msg-idx]").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.selectMsgIdx);
      store.state.project.activeMessageIndex = idx;
      store.select("message", messages[idx]._uid);
      store.syncCompileWithBackend();
    };
  });
  strip.querySelector("#btn-add-msg-v2").onclick = () => store.mutateProject((p) => {
    const m = createMessage(`Message ${p.messages.length + 1} (V2)`, true);
    p.messages.push(m);
    p.activeMessageIndex = p.messages.length - 1;
    store.state.selection = { kind: "message", uid: m._uid };
  });
  strip.querySelector("#btn-add-msg-classic").onclick = () => store.mutateProject((p) => {
    const m = createMessage(`Message ${p.messages.length + 1}`, false);
    p.messages.push(m);
    p.activeMessageIndex = p.messages.length - 1;
    store.state.selection = { kind: "message", uid: m._uid };
  });

  if (!msg) return;
  const isV2 = Boolean(msg.useComponentsV2);
  const selUid = store.state.selection?.uid;

  canvas.innerHTML = `
    <div class="mode-banner ${isV2 ? "v2-active" : ""}" id="msg-settings-banner" style="cursor:pointer;">
      <div>
        <div style="display:flex;align-items:center;gap:6px;">
          <strong>${isV2 ? "⚡ Components V2 Layout Mode" : "💬 Classic Content & Embeds Mode"}</strong>
          ${msg.flags?.ephemeral ? `<span class="badge-v2">EPHEMERAL</span>` : ""}
        </div>
        <div style="font-size:11.5px;color:var(--studio-text-2);">Click to inspect Message Flags, Mentions, Replies & Webhook options.</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${!isV2 ? `<button id="btn-convert-to-v2" class="btn btn-primary btn-xs">✨ Convert to V2</button>` : `<button id="btn-switch-classic" class="btn btn-subtle btn-xs">Switch to Classic</button>`}
        ${messages.length > 1 ? `<button id="btn-del-active-msg" class="btn btn-danger btn-xs">Delete Msg</button>` : ""}
      </div>
    </div>

    ${!isV2 ? `
      <div class="builder-section">
        <div class="builder-section-header">
          <span class="builder-section-title">Message Text Content (${(msg.content || "").length}/2000)</span>
          <button id="btn-edit-msg-root" class="btn btn-subtle btn-xs">⚙️ Message Settings</button>
        </div>
        <textarea id="quick-msg-content" class="form-textarea" placeholder="Write Discord markdown message content...">${esc(msg.content || "")}</textarea>
      </div>
      <div class="builder-section">
        <div class="builder-section-header">
          <span class="builder-section-title">Rich Embeds (${(msg.embeds || []).length}/10)</span>
          <button id="btn-add-embed" class="btn btn-subtle btn-xs">+ Add Embed</button>
        </div>
        ${(msg.embeds || []).map((emb, eIdx) => `
          <div class="tree-node ${selUid === emb._uid ? "selected" : ""}" data-select-uid="${esc(emb._uid)}" data-select-kind="embed">
            <div class="tree-node-row">
              <span style="width:10px;height:18px;border-radius:3px;background:${esc(emb.color || "#5865f2")};display:inline-block;"></span>
              <span class="node-type-tag">Embed #${eIdx + 1}</span>
              <span class="node-summary">${esc(emb.title || emb.description || "Untitled Embed")}</span>
              <div class="node-actions">
                <button class="node-act-btn" data-emb-move="-1" data-emb-idx="${eIdx}">↑</button>
                <button class="node-act-btn" data-emb-move="1" data-emb-idx="${eIdx}">↓</button>
                <button class="node-act-btn" data-node-menu="${esc(emb._uid)}" data-node-kind="embed">⋮</button>
              </div>
            </div>
          </div>`).join("")}
      </div>
      <div class="builder-section">
        <div class="builder-section-header">
          <span class="builder-section-title">Native Poll</span>
          ${msg.poll?.enabled ? `<button id="btn-remove-poll" class="btn btn-danger btn-xs">Remove Poll</button>` : `<button id="btn-enable-poll" class="btn btn-subtle btn-xs">+ Add Poll</button>`}
        </div>
        ${msg.poll?.enabled ? `<div class="tree-node ${store.state.selection?.kind === "poll" ? "selected" : ""}" id="poll-tree-node"><div class="tree-node-row"><span class="node-type-tag">📊 Poll</span><span class="node-summary">${esc(msg.poll.question)}</span></div></div>` : ""}
      </div>
    ` : ""}

    <div class="builder-section">
      <div class="builder-section-header">
        <span class="builder-section-title">${isV2 ? "Components V2 Layout Tree (Max 40)" : "Action Rows (Max 5)"}</span>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${isV2 ? `
            <button class="btn btn-primary btn-xs" data-root-add="17">+ Container</button>
            <button class="btn btn-subtle btn-xs" data-root-add="9">+ Section</button>
            <button class="btn btn-subtle btn-xs" data-root-add="10">+ Text</button>
            <button class="btn btn-subtle btn-xs" data-root-add="12">+ Gallery</button>
            <button class="btn btn-subtle btn-xs" data-root-add="14">+ Separator</button>
          ` : ""}
          <button class="btn btn-subtle btn-xs" data-root-add="1">+ Action Row</button>
          ${store.state.clipboard ? `<button id="btn-paste-root" class="btn btn-subtle btn-xs">📥 Paste</button>` : ""}
        </div>
      </div>
      ${(msg.components || []).length === 0 ? `<div class="inspector-card" style="color:var(--studio-text-3);">No components yet.</div>` : ""}
      ${renderComponentTreeHtml(msg.components || [], "component", msg._uid)}
    </div>

    <div class="builder-section">
      <div class="builder-section-header">
        <span class="builder-section-title">Attachments (${(msg.attachments || []).length})</span>
        <div style="display:flex;gap:4px;">
          <label class="btn btn-subtle btn-xs" style="cursor:pointer;">📤 Upload File<input type="file" id="upload-real-attachment" style="display:none;" multiple /></label>
          <button id="btn-add-virtual-att" class="btn btn-subtle btn-xs">+ Virtual Ref</button>
        </div>
      </div>
      ${(msg.attachments || []).map((att) => `
        <div class="tree-node ${selUid === att._uid ? "selected" : ""}" data-select-uid="${esc(att._uid)}" data-select-kind="attachment">
          <div class="tree-node-row">
            <span class="node-type-tag">📎 attachment://${esc(att.filename)}</span>
            <span class="node-summary">${att.dataUrl ? "Local binary ready" : "Metadata ref"}</span>
            <button class="node-act-btn" data-del-att="${esc(att._uid)}">✕</button>
          </div>
        </div>`).join("")}
    </div>
  `;

  canvas.querySelector("#msg-settings-banner").onclick = (e) => { if (!e.target.closest("button")) store.select("message", msg._uid, true); };
  const convBtn = canvas.querySelector("#btn-convert-to-v2");
  if (convBtn) convBtn.onclick = () => {
    store.mutateProject((p) => { p.messages[activeIdx] = convertMessageToV2(p.messages[activeIdx]); store.state.selection = { kind: "message", uid: p.messages[activeIdx]._uid }; });
    showToast("Converted message to Components V2!", "success");
  };
  const classicBtn = canvas.querySelector("#btn-switch-classic");
  if (classicBtn) classicBtn.onclick = () => store.mutateProject((p) => {
    const cur = p.messages[activeIdx];
    cur.useComponentsV2 = false;
    cur.flags.isComponentsV2 = false;
    cur.components = (cur.components || []).filter((c) => c.type === 1).slice(0, 5);
  });
  const delMsgBtn = canvas.querySelector("#btn-del-active-msg");
  if (delMsgBtn) delMsgBtn.onclick = () => store.mutateProject((p) => { p.messages.splice(activeIdx, 1); p.activeMessageIndex = Math.max(0, activeIdx - 1); });

  const qContent = canvas.querySelector("#quick-msg-content");
  if (qContent) {
    qContent.onfocus = () => store.pushHistory();
    qContent.oninput = (e) => store.mutateProject((p) => { p.messages[activeIdx].content = e.target.value; }, { recordHistory: false, reason: "typing" });
  }
  const editRootBtn = canvas.querySelector("#btn-edit-msg-root");
  if (editRootBtn) editRootBtn.onclick = () => store.select("message", msg._uid, true);

  const addEmbBtn = canvas.querySelector("#btn-add-embed");
  if (addEmbBtn) addEmbBtn.onclick = () => store.mutateProject((p) => { const emb = createEmbed(); p.messages[activeIdx].embeds.push(emb); store.state.selection = { kind: "embed", uid: emb._uid }; });
  canvas.querySelectorAll("[data-emb-move]").forEach((btn) => {
    btn.onclick = (e) => { e.stopPropagation(); const idx = Number(btn.dataset.embIdx); store.mutateProject((p) => { p.messages[activeIdx].embeds = moveArrayItem(p.messages[activeIdx].embeds, idx, idx + Number(btn.dataset.embMove)); }); };
  });

  const enablePollBtn = canvas.querySelector("#btn-enable-poll");
  if (enablePollBtn) enablePollBtn.onclick = () => store.mutateProject((p) => { p.messages[activeIdx].poll = createPoll(); store.state.selection = { kind: "poll", uid: p.messages[activeIdx]._uid }; });
  const removePollBtn = canvas.querySelector("#btn-remove-poll");
  if (removePollBtn) removePollBtn.onclick = () => store.mutateProject((p) => { p.messages[activeIdx].poll = null; });
  const pollNode = canvas.querySelector("#poll-tree-node");
  if (pollNode) pollNode.onclick = () => store.select("poll", msg._uid, true);

  canvas.querySelectorAll("[data-root-add]").forEach((btn) => {
    btn.onclick = () => store.mutateProject((p) => { const comp = createComponent(Number(btn.dataset.rootAdd)); p.messages[activeIdx].components.push(comp); store.state.selection = { kind: "component", uid: comp._uid }; });
  });

  const pasteBtn = canvas.querySelector("#btn-paste-root");
  if (pasteBtn) pasteBtn.onclick = () => {
    if (!store.state.clipboard) return;
    store.mutateProject((p) => { const pasted = cloneWithFreshIds(store.state.clipboard.data, true); p.messages[activeIdx].components.push(pasted); });
  };

  const fileInp = canvas.querySelector("#upload-real-attachment");
  if (fileInp) {
    fileInp.onchange = async () => {
      for (const f of Array.from(fileInp.files || [])) {
        const dataUrl = await readFileAsDataUrl(f);
        store.mutateProject((p) => {
          const cur = p.messages[activeIdx];
          const att = createAttachment(cur.attachments.length, f.name.replace(/\s+/g, "_"));
          att.size = f.size; att.content_type = f.type || "application/octet-stream"; att.dataUrl = dataUrl;
          cur.attachments.push(att);
        });
      }
      showToast("Attached file(s)", "success");
    };
  }
  const addVirtAtt = canvas.querySelector("#btn-add-virtual-att");
  if (addVirtAtt) addVirtAtt.onclick = () => store.mutateProject((p) => { const cur = p.messages[activeIdx]; cur.attachments.push(createAttachment(cur.attachments.length, `file_${cur.attachments.length + 1}.pdf`)); });
  canvas.querySelectorAll("[data-del-att]").forEach((btn) => {
    btn.onclick = (e) => { e.stopPropagation(); store.mutateProject((p) => { p.messages[activeIdx].attachments = p.messages[activeIdx].attachments.filter((a) => a._uid !== btn.dataset.delAtt); }); };
  });

  bindTreeInteractions(canvas);
}

function bindTreeInteractions(canvas) {
  canvas.querySelectorAll("[data-select-uid]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      if (e.target.closest("button") || e.target.closest("select")) return;
      store.select(el.dataset.selectKind, el.dataset.selectUid, false);
    };
    el.oncontextmenu = (e) => {
      e.preventDefault(); e.stopPropagation();
      store.select(el.dataset.selectKind, el.dataset.selectUid, false);
      openNodeActionsMenu(e.clientX, e.clientY, el.dataset.selectUid, el.dataset.selectKind);
    };
  });
  canvas.querySelectorAll("[data-node-menu]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const rect = btn.getBoundingClientRect();
      openNodeActionsMenu(rect.left, rect.bottom + 4, btn.dataset.nodeMenu, btn.dataset.nodeKind);
    };
  });
  canvas.querySelectorAll("[data-move-dir]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      store.mutateProject(() => {
        const found = store.findNodeByUid(btn.dataset.nodeUid);
        if (found?.parentArray) {
          const moved = moveArrayItem(found.parentArray, found.index, found.index + Number(btn.dataset.moveDir));
          found.parentArray.splice(0, found.parentArray.length, ...moved);
        }
      });
    };
  });
  canvas.querySelectorAll("[data-add-child]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      store.mutateProject(() => {
        const found = store.findNodeByUid(btn.dataset.addChild);
        if (found?.node) {
          found.node.components = found.node.components || [];
          const child = createComponent(Number(btn.dataset.childType));
          found.node.components.push(child);
          store.state.selection = { kind: store.state.entityTab === "modals" ? "modal_component" : "component", uid: child._uid };
        }
      });
    };
  });
  canvas.querySelectorAll("[data-swap-accessory]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      store.mutateProject(() => {
        const found = store.findNodeByUid(btn.dataset.swapAccessory);
        if (found?.node?.type === 9) {
          found.node.accessory = createComponent(found.node.accessory?.type === 11 ? COMPONENT_TYPES.BUTTON : COMPONENT_TYPES.THUMBNAIL);
          store.state.selection = { kind: "component", uid: found.node.accessory._uid };
        }
      });
    };
  });
  canvas.querySelectorAll("[data-change-label-child]").forEach((sel) => {
    sel.onchange = (e) => {
      e.stopPropagation();
      const nextType = Number(sel.value);
      store.mutateProject(() => {
        const found = store.findNodeByUid(sel.dataset.changeLabelChild);
        if (found?.node?.type === 18 && LABEL_CHILD_TYPES_SET.has(nextType)) {
          found.node.component = createComponent(nextType);
          store.state.selection = { kind: "modal_component", uid: found.node.component._uid };
        }
      });
    };
  });

  canvas.querySelectorAll("[draggable='true']").forEach((nodeEl) => {
    nodeEl.ondragstart = (e) => {
      e.stopPropagation();
      setDragPayload({ uid: nodeEl.dataset.treeUid, parentUid: nodeEl.dataset.parentUid, idx: Number(nodeEl.dataset.treeIdx) });
      e.dataTransfer.effectAllowed = "move";
    };
    nodeEl.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); nodeEl.classList.add("drag-over"); };
    nodeEl.ondragleave = () => nodeEl.classList.remove("drag-over");
    nodeEl.ondrop = (e) => {
      e.preventDefault(); e.stopPropagation(); nodeEl.classList.remove("drag-over");
      const drag = getDragPayload();
      clearDragPayload();
      if (!drag || drag.uid === nodeEl.dataset.treeUid) return;
      store.mutateProject(() => {
        const src = store.findNodeByUid(drag.uid);
        const dst = store.findNodeByUid(nodeEl.dataset.treeUid);
        if (!src?.parentArray || !dst) return;
        if (src.parentArray === dst.parentArray) {
          const moved = moveArrayItem(src.parentArray, src.index, dst.index);
          src.parentArray.splice(0, src.parentArray.length, ...moved);
        } else if (dst.node?.type === 17 && CONTAINER_CHILD_TYPES_SET.has(src.node.type)) {
          const [removed] = src.parentArray.splice(src.index, 1);
          dst.node.components = dst.node.components || [];
          dst.node.components.push(removed);
        }
      });
    };
  });
}
