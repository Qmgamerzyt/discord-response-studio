import { CALLBACK_TYPES } from "../config/discordSpecs.js";
import { store } from "../state/store.js";
import { renderAttachmentInspector, renderComponentInspector, renderEmbedInspector, renderModalRootInspector, renderPollInspector } from "./componentEditors.js";
import { renderValidationPanel } from "./validationPanel.js";
import { copyTextToClipboard, downloadTextFile, esc } from "../utils/dom.js";

function renderMessageRootInspector(host, msg) {
  const targetMode = store.state.project.targetMode || "bot_channel";
  const flags = msg.flags || {};
  const am = msg.allowed_mentions || { enabled: false, parse: [], users: [], roles: [], replied_user: false };
  const mref = msg.message_reference || { enabled: false, type: 0, message_id: "" };
  const wh = msg.webhook_options || {};
  const io = msg.interaction_options || { callback_type: 4 };

  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">⚙️ Message Configuration</div>
    <div class="form-group"><label class="form-label">Message Tab Label</label><input type="text" id="m-tab-name" class="form-input" value="${esc(msg.name || "")}" /></div>
    <div class="inspector-card">
      <div class="form-label"><strong>Message Flags Bitfield</strong></div>
      <label class="toggle-row"><span>IS_COMPONENTS_V2 (32768)</span><input type="checkbox" id="m-flag-v2" ${msg.useComponentsV2 ? "checked" : ""} /></label>
      <label class="toggle-row"><span>EPHEMERAL (64) — Interaction Only</span><input type="checkbox" id="m-flag-eph" ${flags.ephemeral ? "checked" : ""} /></label>
      <label class="toggle-row"><span>SUPPRESS_NOTIFICATIONS (@silent)</span><input type="checkbox" id="m-flag-silent" ${flags.suppressNotifications ? "checked" : ""} /></label>
      ${!msg.useComponentsV2 ? `
        <label class="toggle-row"><span>SUPPRESS_EMBEDS (4)</span><input type="checkbox" id="m-flag-noemb" ${flags.suppressEmbeds ? "checked" : ""} /></label>
        <label class="toggle-row"><span>Text-to-Speech (TTS)</span><input type="checkbox" id="m-tts" ${msg.tts ? "checked" : ""} /></label>
      ` : ""}
    </div>
    ${targetMode === "interaction_callback" ? `
      <div class="inspector-card">
        <div class="form-label"><strong>Interaction Callback Type</strong></div>
        <select id="m-cb-type" class="form-select">${CALLBACK_TYPES.map((ct) => `<option value="${ct.value}" ${Number(io.callback_type || 4) === ct.value ? "selected" : ""}>${esc(ct.name)}</option>`).join("")}</select>
      </div>` : ""}
    ${targetMode === "webhook" ? `
      <div class="inspector-card">
        <div class="form-label"><strong>Webhook Overrides & Forum Threading</strong></div>
        <div class="form-group"><label class="form-label">Override Username</label><input type="text" id="wh-uname" class="form-input" value="${esc(wh.username || "")}" /></div>
        <div class="form-group"><label class="form-label">Override Avatar URL</label><input type="url" id="wh-avatar" class="form-input" value="${esc(wh.avatar_url || "")}" /></div>
        <div class="form-row">
          <input type="text" id="wh-thread-id" class="form-input" value="${esc(wh.thread_id || "")}" placeholder="Existing Thread ID" />
          <input type="text" id="wh-thread-name" class="form-input" value="${esc(wh.thread_name || "")}" placeholder="New Forum Thread Name" />
        </div>
      </div>` : ""}
    ${targetMode === "bot_channel" ? `
      <div class="inspector-card">
        <label class="toggle-row"><span><strong>Reply or Forward (message_reference)</strong></span><input type="checkbox" id="mref-enabled" ${mref.enabled ? "checked" : ""} /></label>
        ${mref.enabled ? `
          <div class="form-row" style="margin-bottom:6px;">
            <select id="mref-type" class="form-select"><option value="0" ${Number(mref.type || 0) === 0 ? "selected" : ""}>0 — Standard Reply</option><option value="1" ${Number(mref.type || 0) === 1 ? "selected" : ""}>1 — Forwarded Message</option></select>
            <input type="text" id="mref-msgid" class="form-input" value="${esc(mref.message_id || "")}" placeholder="Target message_id" />
          </div>
          <div class="form-row">
            <input type="text" id="mref-prev-author" class="form-input" value="${esc(mref.preview_author || "User")}" placeholder="Preview author" />
            <input type="text" id="mref-prev-text" class="form-input" value="${esc(mref.preview_content || "")}" placeholder="Preview text" />
          </div>` : ""}
      </div>` : ""}
    <div class="inspector-card">
      <label class="toggle-row"><span><strong>Allowed Mentions Control</strong></span><input type="checkbox" id="am-enabled" ${am.enabled ? "checked" : ""} /></label>
      ${am.enabled ? `
        <div class="chip-bar">${["users", "roles", "everyone"].map((p) => `<button type="button" class="filter-chip ${(am.parse || []).includes(p) ? "active" : ""}" data-am-parse="${p}">Parse: ${p}</button>`).join("")}</div>
        <label class="toggle-row" style="margin-bottom:0;"><span>Ping Replied User</span><input type="checkbox" id="am-reply-ping" ${am.replied_user ? "checked" : ""} /></label>
      ` : ""}
    </div>
  `;

  const mut = (fn, rerender = false) => store.mutateProject((p) => { const cur = p.messages.find((x) => x._uid === msg._uid); if (cur) fn(cur); }, { recordHistory: rerender, reason: rerender ? "project" : "typing" });
  host.querySelector("#m-tab-name").oninput = (e) => mut((m) => { m.name = e.target.value; });
  host.querySelector("#m-flag-v2").onchange = (e) => mut((m) => { m.useComponentsV2 = e.target.checked; m.flags = { ...(m.flags || {}), isComponentsV2: e.target.checked }; }, true);
  host.querySelector("#m-flag-eph").onchange = (e) => mut((m) => { m.flags = { ...(m.flags || {}), ephemeral: e.target.checked }; }, true);
  host.querySelector("#m-flag-silent").onchange = (e) => mut((m) => { m.flags = { ...(m.flags || {}), suppressNotifications: e.target.checked }; }, true);
  const noEmb = host.querySelector("#m-flag-noemb"); if (noEmb) noEmb.onchange = () => mut((m) => { m.flags = { ...(m.flags || {}), suppressEmbeds: noEmb.checked }; }, true);
  const tts = host.querySelector("#m-tts"); if (tts) tts.onchange = () => mut((m) => { m.tts = tts.checked; }, true);
  const cbSel = host.querySelector("#m-cb-type"); if (cbSel) cbSel.onchange = () => mut((m) => { m.interaction_options = { ...(m.interaction_options || {}), callback_type: Number(cbSel.value) }; }, true);
  const whU = host.querySelector("#wh-uname"); if (whU) whU.oninput = () => mut((m) => { m.webhook_options = { ...(m.webhook_options || {}), username: whU.value }; });
  const whA = host.querySelector("#wh-avatar"); if (whA) whA.oninput = () => mut((m) => { m.webhook_options = { ...(m.webhook_options || {}), avatar_url: whA.value }; });
  const whTid = host.querySelector("#wh-thread-id"); if (whTid) whTid.oninput = () => mut((m) => { m.webhook_options = { ...(m.webhook_options || {}), thread_id: whTid.value }; });
  const whTnm = host.querySelector("#wh-thread-name"); if (whTnm) whTnm.oninput = () => mut((m) => { m.webhook_options = { ...(m.webhook_options || {}), thread_name: whTnm.value }; });
  const mrEn = host.querySelector("#mref-enabled"); if (mrEn) mrEn.onchange = () => mut((m) => { m.message_reference = { ...(m.message_reference || {}), enabled: mrEn.checked }; }, true);
  const mrT = host.querySelector("#mref-type"); if (mrT) mrT.onchange = () => mut((m) => { m.message_reference.type = Number(mrT.value); }, true);
  const mrId = host.querySelector("#mref-msgid"); if (mrId) mrId.oninput = () => mut((m) => { m.message_reference.message_id = mrId.value; });
  const mrPa = host.querySelector("#mref-prev-author"); if (mrPa) mrPa.oninput = () => mut((m) => { m.message_reference.preview_author = mrPa.value; });
  const mrPt = host.querySelector("#mref-prev-text"); if (mrPt) mrPt.oninput = () => mut((m) => { m.message_reference.preview_content = mrPt.value; });
  const amEn = host.querySelector("#am-enabled"); if (amEn) amEn.onchange = () => mut((m) => { m.allowed_mentions = { ...(m.allowed_mentions || {}), enabled: amEn.checked }; }, true);
  host.querySelectorAll("[data-am-parse]").forEach((btn) => { btn.onclick = () => mut((m) => { const s = new Set(m.allowed_mentions?.parse || []); const v = btn.dataset.amParse; if (s.has(v)) s.delete(v); else s.add(v); m.allowed_mentions.parse = Array.from(s); }, true); });
  const amRp = host.querySelector("#am-reply-ping"); if (amRp) amRp.onchange = () => mut((m) => { m.allowed_mentions.replied_user = amRp.checked; }, true);
}

export function renderRightDrawer(reason = "update") {
  const host = document.getElementById("right-drawer-content");
  if (!host) return;
  const tab = store.state.rightTab;
  if (reason === "typing" && tab === "inspector" && host.contains(document.activeElement)) return;

  document.querySelectorAll("[data-right-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.rightTab === tab));

  if (tab === "issues") { renderValidationPanel(host); return; }

  if (tab === "json") {
    const isModalView = store.state.entityTab === "modals";
    const jsonObj = isModalView ? (store.state.compiled?.modalPayloads?.[store.state.project.activeModalIndex || 0] || {}) : (store.state.compiled?.payload || {});
    const formatted = JSON.stringify(jsonObj, null, 2);
    host.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;">
        <span class="lib-section-title" style="margin:0;">${isModalView ? "Modal Callback Payload" : `Payload (${store.state.project.targetMode})`}</span>
        <div style="display:flex;gap:4px;">
          <button id="btn-copy-live-json" class="btn btn-primary btn-xs">📋 Copy</button>
          <button id="btn-dl-live-json" class="btn btn-subtle btn-xs">⬇ JSON</button>
        </div>
      </div>
      <pre class="code-block-view">${esc(formatted)}</pre>
    `;
    host.querySelector("#btn-copy-live-json").onclick = () => copyTextToClipboard(formatted, "Copied Discord API JSON");
    host.querySelector("#btn-dl-live-json").onclick = () => downloadTextFile("discord-payload.json", formatted);
    return;
  }

  if (tab === "botprofile") {
    const bp = store.state.project.botProfile || {};
    host.innerHTML = `
      <div class="lib-section-title" style="margin-top:0;">🤖 Preview Bot Appearance</div>
      <div class="form-group"><label class="form-label">Bot Display Name</label><input type="text" id="bp-name" class="form-input" value="${esc(bp.username || "Astra Bot")}" /></div>
      <div class="form-group"><label class="form-label">Bot Avatar URL</label><input type="url" id="bp-avatar" class="form-input" value="${esc(bp.avatarUrl || "")}" /></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Role Color</label><input type="color" id="bp-color" value="${esc(bp.roleColor || "#5865f2")}" style="width:100%;height:34px;border:none;background:none;" /></div>
        <div class="form-group"><label class="form-label">#Channel Name</label><input type="text" id="bp-chan" class="form-input" value="${esc(bp.channelName || "general")}" /></div>
      </div>
      <label class="toggle-row"><span>Verified APP Badge</span><input type="checkbox" id="bp-verified" ${bp.verified !== false ? "checked" : ""} /></label>
    `;
    const mutBp = (fn) => store.mutateProject((p) => { p.botProfile = p.botProfile || {}; fn(p.botProfile); }, { recordHistory: false, reason: "typing" });
    host.querySelector("#bp-name").oninput = (e) => mutBp((b) => { b.username = e.target.value; });
    host.querySelector("#bp-avatar").oninput = (e) => mutBp((b) => { b.avatarUrl = e.target.value; });
    host.querySelector("#bp-color").oninput = (e) => mutBp((b) => { b.roleColor = e.target.value; });
    host.querySelector("#bp-chan").oninput = (e) => mutBp((b) => { b.channelName = e.target.value; });
    host.querySelector("#bp-verified").onchange = (e) => mutBp((b) => { b.verified = e.target.checked; });
    return;
  }

  const sel = store.state.selection;
  if (sel?.kind === "poll") {
    const activeMsg = store.getActiveMessage();
    if (activeMsg?.poll) { renderPollInspector(host, activeMsg); return; }
  }
  const found = sel?.uid ? store.findNodeByUid(sel.uid) : null;
  if (!found) {
    const fallbackMsg = store.getActiveMessage();
    if (fallbackMsg) renderMessageRootInspector(host, fallbackMsg);
    return;
  }
  if (found.kind === "message") renderMessageRootInspector(host, found.node);
  else if (found.kind === "embed") renderEmbedInspector(host, found.node);
  else if (found.kind === "attachment") renderAttachmentInspector(host, found.node);
  else if (found.kind === "modal") renderModalRootInspector(host, found.node);
  else if (found.kind === "component") renderComponentInspector(host, found.node, false);
  else if (found.kind === "modal_component") renderComponentInspector(host, found.node, true);
}
