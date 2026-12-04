import { BUTTON_STYLES, CHANNEL_TYPES, COMPONENT_BY_TYPE, SELECT_TYPES_SET } from "../config/discordSpecs.js";
import { store } from "../state/store.js";
import { uid } from "../utils/id.js";
import { moveArrayItem } from "../utils/dragDrop.js";
import { esc } from "../utils/dom.js";

function markdownHelperBar(targetInputId) {
  return `
    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:5px;">
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="**bold**" data-md-target="${targetInputId}"><strong>B</strong></button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="*italic*" data-md-target="${targetInputId}"><em>I</em></button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="\`code\`" data-md-target="${targetInputId}">Code</button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="||spoiler||" data-md-target="${targetInputId}">Spoiler</button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="<t:${Math.floor(Date.now() / 1000)}:R>" data-md-target="${targetInputId}">🕒 Time</button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="<@112233445566778899>" data-md-target="${targetInputId}">@User</button>
      <button type="button" class="btn btn-subtle btn-xs" data-md-ins="<#112233445566778899>" data-md-target="${targetInputId}">#Chan</button>
    </div>
  `;
}

export function bindMarkdownHelpers(host) {
  host.querySelectorAll("[data-md-ins]").forEach((btn) => {
    btn.onclick = () => {
      const inp = host.querySelector(`#${btn.dataset.mdTarget}`);
      if (!inp) return;
      const snippet = btn.dataset.mdIns;
      const start = inp.selectionStart ?? inp.value.length;
      const end = inp.selectionEnd ?? inp.value.length;
      inp.value = inp.value.slice(0, start) + snippet + inp.value.slice(end);
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.focus();
    };
  });
}

export function renderEmbedInspector(host, emb) {
  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">🪪 Rich Embed Properties</div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Accent Color</label>
        <div style="display:flex;gap:6px;">
          <input type="color" id="emb-color-picker" value="${esc(emb.color || "#5865f2")}" style="width:38px;height:32px;border:none;background:none;cursor:pointer;" />
          <input type="text" id="emb-color-hex" class="form-input" value="${esc(emb.color || "#5865f2")}" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Timestamp (ISO)</label>
        <div style="display:flex;gap:4px;">
          <input type="text" id="emb-timestamp" class="form-input" value="${esc(emb.timestamp || "")}" />
          <button type="button" id="btn-emb-now" class="btn btn-subtle btn-xs">Now</button>
        </div>
      </div>
    </div>
    <div class="form-group">
      <label class="form-label"><span>Title</span> <span class="char-counter">${(emb.title || "").length}/256</span></label>
      <input type="text" id="emb-title" class="form-input" value="${esc(emb.title || "")}" />
    </div>
    <div class="form-group">
      <label class="form-label">Title URL</label>
      <input type="url" id="emb-url" class="form-input" value="${esc(emb.url || "")}" placeholder="https://..." />
    </div>
    <div class="form-group">
      <label class="form-label"><span>Description</span> <span class="char-counter">${(emb.description || "").length}/4096</span></label>
      ${markdownHelperBar("emb-desc")}
      <textarea id="emb-desc" class="form-textarea">${esc(emb.description || "")}</textarea>
    </div>
    <div class="inspector-card">
      <div class="form-label"><strong>Author Header</strong></div>
      <div class="form-group"><input type="text" id="emb-author-name" class="form-input" value="${esc(emb.author?.name || "")}" placeholder="Author Name" /></div>
      <div class="form-row">
        <input type="text" id="emb-author-url" class="form-input" value="${esc(emb.author?.url || "")}" placeholder="Author URL" />
        <input type="text" id="emb-author-icon" class="form-input" value="${esc(emb.author?.icon_url || "")}" placeholder="Icon URL" />
      </div>
    </div>
    <div class="inspector-card">
      <div class="form-label"><strong>Media</strong></div>
      <div class="form-group"><input type="text" id="emb-thumb" class="form-input" value="${esc(emb.thumbnail?.url || "")}" placeholder="Thumbnail URL or attachment://..." /></div>
      <input type="text" id="emb-image" class="form-input" value="${esc(emb.image?.url || "")}" placeholder="Banner Image URL" />
    </div>
    <div class="inspector-card">
      <div class="form-label"><strong>Footer</strong></div>
      <div class="form-group"><input type="text" id="emb-footer-text" class="form-input" value="${esc(emb.footer?.text || "")}" placeholder="Footer text" /></div>
      <input type="text" id="emb-footer-icon" class="form-input" value="${esc(emb.footer?.icon_url || "")}" placeholder="Footer Icon URL" />
    </div>
    <div class="builder-section-header" style="margin-top:12px;">
      <span class="builder-section-title">Embed Fields (${(emb.fields || []).length}/25)</span>
      <button type="button" id="btn-add-emb-field" class="btn btn-primary btn-xs">+ Field</button>
    </div>
    ${(emb.fields || []).map((f, idx) => `
      <div class="inspector-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
          <strong style="font-size:11.5px;">Field #${idx + 1}</strong>
          <div style="display:flex;align-items:center;gap:6px;">
            <label style="font-size:11px;display:flex;align-items:center;gap:4px;"><input type="checkbox" data-ef-inline="${idx}" ${f.inline ? "checked" : ""} /> Inline</label>
            <button type="button" class="node-act-btn" data-ef-move="-1" data-ef-idx="${idx}">↑</button>
            <button type="button" class="node-act-btn" data-ef-move="1" data-ef-idx="${idx}">↓</button>
            <button type="button" class="node-act-btn" data-ef-del="${idx}">✕</button>
          </div>
        </div>
        <div class="form-group"><input type="text" class="form-input" data-ef-name="${idx}" value="${esc(f.name)}" placeholder="Field Name" /></div>
        <textarea class="form-textarea" style="min-height:54px;" data-ef-val="${idx}" placeholder="Field Value">${esc(f.value)}</textarea>
      </div>`).join("")}
  `;

  bindMarkdownHelpers(host);
  const updateEmb = (fn, rerender = false) => store.mutateProject(() => { const cur = store.findNodeByUid(emb._uid)?.node; if (cur) fn(cur); }, { recordHistory: rerender, reason: rerender ? "project" : "typing" });

  host.querySelector("#emb-color-picker").oninput = (e) => { host.querySelector("#emb-color-hex").value = e.target.value; updateEmb((c) => { c.color = e.target.value; }); };
  host.querySelector("#emb-color-hex").oninput = (e) => updateEmb((c) => { c.color = e.target.value; });
  host.querySelector("#emb-timestamp").oninput = (e) => updateEmb((c) => { c.timestamp = e.target.value; });
  host.querySelector("#btn-emb-now").onclick = () => updateEmb((c) => { c.timestamp = new Date().toISOString(); }, true);
  host.querySelector("#emb-title").oninput = (e) => updateEmb((c) => { c.title = e.target.value; });
  host.querySelector("#emb-url").oninput = (e) => updateEmb((c) => { c.url = e.target.value; });
  host.querySelector("#emb-desc").oninput = (e) => updateEmb((c) => { c.description = e.target.value; });
  host.querySelector("#emb-author-name").oninput = (e) => updateEmb((c) => { c.author = { ...(c.author || {}), name: e.target.value }; });
  host.querySelector("#emb-author-url").oninput = (e) => updateEmb((c) => { c.author = { ...(c.author || {}), url: e.target.value }; });
  host.querySelector("#emb-author-icon").oninput = (e) => updateEmb((c) => { c.author = { ...(c.author || {}), icon_url: e.target.value }; });
  host.querySelector("#emb-thumb").oninput = (e) => updateEmb((c) => { c.thumbnail = { url: e.target.value }; });
  host.querySelector("#emb-image").oninput = (e) => updateEmb((c) => { c.image = { url: e.target.value }; });
  host.querySelector("#emb-footer-text").oninput = (e) => updateEmb((c) => { c.footer = { ...(c.footer || {}), text: e.target.value }; });
  host.querySelector("#emb-footer-icon").oninput = (e) => updateEmb((c) => { c.footer = { ...(c.footer || {}), icon_url: e.target.value }; });
  host.querySelector("#btn-add-emb-field").onclick = () => updateEmb((c) => { c.fields = c.fields || []; if (c.fields.length < 25) c.fields.push({ _uid: uid("fld"), name: "New Field", value: "Value", inline: true }); }, true);
  host.querySelectorAll("[data-ef-name]").forEach((inp) => { inp.oninput = () => updateEmb((c) => { c.fields[Number(inp.dataset.efName)].name = inp.value; }); });
  host.querySelectorAll("[data-ef-val]").forEach((inp) => { inp.oninput = () => updateEmb((c) => { c.fields[Number(inp.dataset.efVal)].value = inp.value; }); });
  host.querySelectorAll("[data-ef-inline]").forEach((chk) => { chk.onchange = () => updateEmb((c) => { c.fields[Number(chk.dataset.efInline)].inline = chk.checked; }, true); });
  host.querySelectorAll("[data-ef-del]").forEach((btn) => { btn.onclick = () => updateEmb((c) => { c.fields.splice(Number(btn.dataset.efDel), 1); }, true); });
  host.querySelectorAll("[data-ef-move]").forEach((btn) => { btn.onclick = () => { const idx = Number(btn.dataset.efIdx); updateEmb((c) => { c.fields = moveArrayItem(c.fields, idx, idx + Number(btn.dataset.efMove)); }, true); }; });
}

export function renderPollInspector(host, msg) {
  const poll = msg.poll || {};
  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">📊 Native Discord Poll</div>
    <div class="form-group">
      <label class="form-label"><span>Question Text</span> <span class="char-counter">${(poll.question || "").length}/300</span></label>
      <input type="text" id="poll-question" class="form-input" value="${esc(poll.question || "")}" maxlength="300" />
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Duration (Hours, max 768)</label>
        <input type="number" id="poll-duration" class="form-input" min="1" max="768" value="${Number(poll.duration || 24)}" />
      </div>
      <div class="form-group" style="display:flex;align-items:flex-end;">
        <label class="toggle-row" style="width:100%;margin:0;"><span>Multi-Select</span><input type="checkbox" id="poll-multi" ${poll.allow_multiselect ? "checked" : ""} /></label>
      </div>
    </div>
    <div class="builder-section-header">
      <span class="builder-section-title">Answers (${(poll.answers || []).length}/10)</span>
      <button type="button" id="btn-add-poll-ans" class="btn btn-primary btn-xs">+ Answer</button>
    </div>
    ${(poll.answers || []).map((a, idx) => `
      <div class="inspector-card" style="display:flex;gap:6px;align-items:center;">
        <input type="text" class="form-input" style="width:54px;" data-pa-emoji="${idx}" value="${esc(typeof a.emoji === "string" ? a.emoji : a.emoji?.name || "")}" placeholder="🔥" />
        <input type="text" class="form-input" style="flex:1;" data-pa-text="${idx}" value="${esc(a.text || "")}" maxlength="55" />
        <button type="button" class="node-act-btn" data-pa-del="${idx}">✕</button>
      </div>`).join("")}
  `;
  const mut = (fn, rerender = false) => store.mutateProject((p) => { const m = p.messages.find((x) => x._uid === msg._uid); if (m?.poll) fn(m.poll); }, { recordHistory: rerender, reason: rerender ? "project" : "typing" });
  host.querySelector("#poll-question").oninput = (e) => mut((pl) => { pl.question = e.target.value; });
  host.querySelector("#poll-duration").oninput = (e) => mut((pl) => { pl.duration = Number(e.target.value || 24); });
  host.querySelector("#poll-multi").onchange = (e) => mut((pl) => { pl.allow_multiselect = e.target.checked; }, true);
  host.querySelector("#btn-add-poll-ans").onclick = () => mut((pl) => { if ((pl.answers || []).length < 10) pl.answers.push({ _uid: uid("pa"), text: `Option ${pl.answers.length + 1}`, emoji: "✨" }); }, true);
  host.querySelectorAll("[data-pa-emoji]").forEach((inp) => { inp.oninput = () => mut((pl) => { pl.answers[Number(inp.dataset.paEmoji)].emoji = inp.value; }); });
  host.querySelectorAll("[data-pa-text]").forEach((inp) => { inp.oninput = () => mut((pl) => { pl.answers[Number(inp.dataset.paText)].text = inp.value; }); });
  host.querySelectorAll("[data-pa-del]").forEach((btn) => { btn.onclick = () => mut((pl) => { pl.answers.splice(Number(btn.dataset.paDel), 1); }, true); });
}

export function renderAttachmentInspector(host, att) {
  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">📎 Attachment Metadata</div>
    <div class="form-group"><label class="form-label">Filename</label><input type="text" id="att-filename" class="form-input" value="${esc(att.filename || "")}" /></div>
    <div class="form-group"><label class="form-label">Alt Text / Description</label><input type="text" id="att-desc" class="form-input" value="${esc(att.description || "")}" /></div>
    <label class="toggle-row"><span>Mark as Spoiler (SPOILER_ prefix)</span><input type="checkbox" id="att-spoiler" ${att.spoiler ? "checked" : ""} /></label>
  `;
  const mut = (fn, rerender = false) => store.mutateProject(() => { const node = store.findNodeByUid(att._uid)?.node; if (node) fn(node); }, { recordHistory: rerender, reason: rerender ? "project" : "typing" });
  host.querySelector("#att-filename").oninput = (e) => mut((a) => { a.filename = e.target.value; });
  host.querySelector("#att-desc").oninput = (e) => mut((a) => { a.description = e.target.value; });
  host.querySelector("#att-spoiler").onchange = (e) => mut((a) => { a.spoiler = e.target.checked; }, true);
}

export function renderModalRootInspector(host, modal) {
  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">🪟 Modal Dialog Settings</div>
    <div class="form-group"><label class="form-label">Editor Tab Name</label><input type="text" id="md-editor-name" class="form-input" value="${esc(modal.name || "")}" /></div>
    <div class="form-group"><label class="form-label">Modal Title (${(modal.title || "").length}/45)</label><input type="text" id="md-title" class="form-input" value="${esc(modal.title || "")}" maxlength="45" /></div>
    <div class="form-group"><label class="form-label">Modal custom_id</label><input type="text" id="md-cid" class="form-input" value="${esc(modal.custom_id || "")}" maxlength="100" /></div>
    <button type="button" id="btn-preview-modal-ins" class="btn btn-primary btn-sm" style="width:100%;">👁️ Test Popup Modal in Preview</button>
  `;
  const mut = (fn) => store.mutateProject(() => { const node = store.findNodeByUid(modal._uid)?.node; if (node) fn(node); }, { recordHistory: false, reason: "typing" });
  host.querySelector("#md-editor-name").oninput = (e) => mut((m) => { m.name = e.target.value; });
  host.querySelector("#md-title").oninput = (e) => mut((m) => { m.title = e.target.value; });
  host.querySelector("#md-cid").oninput = (e) => mut((m) => { m.custom_id = e.target.value; });
  host.querySelector("#btn-preview-modal-ins").onclick = () => { store.state.sim.activeModal = JSON.parse(JSON.stringify(modal)); if (window.innerWidth < 1024) store.state.mobilePane = "preview"; store.notify("sim"); };
}

export function renderComponentInspector(host, comp, inModal = false) {
  const t = Number(comp.type);
  const meta = COMPONENT_BY_TYPE[t] || { name: `Component #${t}`, icon: "🔹", desc: "" };
  const mut = (fn, rerender = false) => store.mutateProject(() => { const found = store.findNodeByUid(comp._uid); if (found?.node) fn(found.node); }, { recordHistory: rerender, reason: rerender ? "project" : "typing" });
  let fieldsHtml = "";

  if (t === 2) {
    const style = Number(comp.style || 1);
    const emojiStr = typeof comp.emoji === "string" ? comp.emoji : (comp.emoji?.id ? `<${comp.emoji.animated ? "a" : ""}:${comp.emoji.name || "e"}:${comp.emoji.id}>` : comp.emoji?.name || "");
    fieldsHtml = `
      <div class="form-group"><label class="form-label">Button Style</label><select id="c-btn-style" class="form-select">${BUTTON_STYLES.map((s) => `<option value="${s.value}" ${style === s.value ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
      ${style === 6 ? `
        <div class="form-group"><label class="form-label">Store SKU ID (Snowflake)</label><input type="text" id="c-btn-sku" class="form-input" value="${esc(comp.sku_id || "")}" /></div>
      ` : `
        <div class="form-row">
          <div class="form-group"><label class="form-label">Label</label><input type="text" id="c-btn-label" class="form-input" value="${esc(comp.label || "")}" maxlength="80" /></div>
          <div class="form-group"><label class="form-label">Emoji</label><input type="text" id="c-btn-emoji" class="form-input" value="${esc(emojiStr)}" placeholder="🚀" /></div>
        </div>
        ${style === 5 ? `<div class="form-group"><label class="form-label">Target Link URL</label><input type="url" id="c-btn-url" class="form-input" value="${esc(comp.url || "")}" /></div>` : `<div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-btn-cid" class="form-input" value="${esc(comp.custom_id || "")}" maxlength="100" /></div>`}
      `}
      <label class="toggle-row"><span>Disabled State</span><input type="checkbox" id="c-btn-disabled" ${comp.disabled ? "checked" : ""} /></label>
    `;
  } else if (SELECT_TYPES_SET.has(t)) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-sel-cid" class="form-input" value="${esc(comp.custom_id || "")}" maxlength="100" /></div>
      <div class="form-group"><label class="form-label">Placeholder</label><input type="text" id="c-sel-ph" class="form-input" value="${esc(comp.placeholder || "")}" maxlength="150" /></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">min_values</label><input type="number" id="c-sel-min" class="form-input" min="0" max="25" value="${comp.min_values ?? 1}" /></div>
        <div class="form-group"><label class="form-label">max_values</label><input type="number" id="c-sel-max" class="form-input" min="1" max="25" value="${comp.max_values ?? 1}" /></div>
      </div>
      ${inModal ? `<label class="toggle-row"><span>Required in Modal</span><input type="checkbox" id="c-sel-req" ${comp.required !== false ? "checked" : ""} /></label>` : `<label class="toggle-row"><span>Disabled</span><input type="checkbox" id="c-sel-dis" ${comp.disabled ? "checked" : ""} /></label>`}
      ${t === 8 ? `<div class="form-group"><label class="form-label">Channel Types</label><div class="chip-bar">${CHANNEL_TYPES.map((ct) => `<button type="button" class="filter-chip ${(comp.channel_types || []).includes(ct.value) ? "active" : ""}" data-toggle-chtype="${ct.value}">${esc(ct.name)}</button>`).join("")}</div></div>` : ""}
      ${t === 3 ? `
        <div class="builder-section-header"><span class="builder-section-title">Options (${(comp.options || []).length}/25)</span><button type="button" id="btn-add-sel-opt" class="btn btn-primary btn-xs">+ Option</button></div>
        ${(comp.options || []).map((op, idx) => `
          <div class="inspector-card">
            <div style="display:flex;gap:6px;margin-bottom:5px;">
              <input type="text" class="form-input" style="width:50px;" data-so-emoji="${idx}" value="${esc(typeof op.emoji === "string" ? op.emoji : op.emoji?.name || "")}" placeholder="🔹" />
              <input type="text" class="form-input" style="flex:1;" data-so-label="${idx}" value="${esc(op.label || "")}" placeholder="Label" />
              <button type="button" class="node-act-btn" data-so-del="${idx}">✕</button>
            </div>
            <div class="form-row" style="margin-bottom:4px;">
              <input type="text" class="form-input" data-so-val="${idx}" value="${esc(op.value || "")}" placeholder="Value" />
              <input type="text" class="form-input" data-so-desc="${idx}" value="${esc(op.description || "")}" placeholder="Description" />
            </div>
            <label style="font-size:11px;display:flex;align-items:center;gap:5px;"><input type="checkbox" data-so-def="${idx}" ${op.default ? "checked" : ""} /> Default</label>
          </div>`).join("")}
      ` : ""}
    `;
  } else if (t === 10) {
    fieldsHtml = `<div class="form-group"><label class="form-label">Markdown Content</label>${markdownHelperBar("c-td-content")}<textarea id="c-td-content" class="form-textarea" style="min-height:130px;">${esc(comp.content || "")}</textarea></div>`;
  } else if (t === 17) {
    const hasAccent = Boolean(comp.accent_color);
    fieldsHtml = `
      <label class="toggle-row"><span>Enable Accent Color Bar</span><input type="checkbox" id="c-cont-has-accent" ${hasAccent ? "checked" : ""} /></label>
      ${hasAccent ? `<div class="form-group"><div style="display:flex;gap:6px;"><input type="color" id="c-cont-picker" value="${esc(comp.accent_color || "#5865f2")}" style="width:38px;height:32px;border:none;background:none;" /><input type="text" id="c-cont-hex" class="form-input" value="${esc(comp.accent_color || "#5865f2")}" /></div></div>` : ""}
      <label class="toggle-row"><span>Spoiler Blur Container</span><input type="checkbox" id="c-cont-spoiler" ${comp.spoiler ? "checked" : ""} /></label>
    `;
  } else if (t === 14) {
    fieldsHtml = `
      <label class="toggle-row"><span>Show Divider Line</span><input type="checkbox" id="c-sep-div" ${comp.divider !== false ? "checked" : ""} /></label>
      <div class="form-group"><label class="form-label">Spacing</label><select id="c-sep-space" class="form-select"><option value="1" ${Number(comp.spacing || 1) === 1 ? "selected" : ""}>1 — Small</option><option value="2" ${Number(comp.spacing || 1) === 2 ? "selected" : ""}>2 — Large</option></select></div>
    `;
  } else if (t === 11) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">Media URL</label><input type="text" id="c-th-url" class="form-input" value="${esc(comp.url || comp.media?.url || "")}" /></div>
      <div class="form-group"><label class="form-label">Alt Description</label><input type="text" id="c-th-desc" class="form-input" value="${esc(comp.description || "")}" /></div>
      <label class="toggle-row"><span>Spoiler</span><input type="checkbox" id="c-th-sp" ${comp.spoiler ? "checked" : ""} /></label>
    `;
  } else if (t === 12) {
    fieldsHtml = `
      <div class="builder-section-header"><span class="builder-section-title">Gallery Items (${(comp.items || []).length}/10)</span><button type="button" id="btn-add-gal-item" class="btn btn-primary btn-xs">+ Item</button></div>
      ${(comp.items || []).map((it, idx) => `
        <div class="inspector-card">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><strong style="font-size:11px;">Item #${idx + 1}</strong><button type="button" class="node-act-btn" data-gi-del="${idx}">✕</button></div>
          <div class="form-group"><input type="text" class="form-input" data-gi-url="${idx}" value="${esc(it.url || it.media?.url || "")}" placeholder="https://... or attachment://..." /></div>
          <div class="form-group"><input type="text" class="form-input" data-gi-desc="${idx}" value="${esc(it.description || "")}" placeholder="Alt text" /></div>
          <label style="font-size:11px;display:flex;align-items:center;gap:5px;"><input type="checkbox" data-gi-sp="${idx}" ${it.spoiler ? "checked" : ""} /> Spoiler</label>
        </div>`).join("")}
    `;
  } else if (t === 13) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">Attachment URI (attachment://...)</label><input type="text" id="c-file-url" class="form-input" value="${esc(comp.url || comp.file?.url || "attachment://")}" /></div>
      <label class="toggle-row"><span>Spoiler</span><input type="checkbox" id="c-file-sp" ${comp.spoiler ? "checked" : ""} /></label>
    `;
  } else if (t === 18) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">Label Heading (max 45)</label><input type="text" id="c-lbl-text" class="form-input" value="${esc(comp.label || "")}" maxlength="45" /></div>
      <div class="form-group"><label class="form-label">Description (max 100)</label><input type="text" id="c-lbl-desc" class="form-input" value="${esc(comp.description || "")}" maxlength="100" /></div>
    `;
  } else if (t === 4) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-ti-cid" class="form-input" value="${esc(comp.custom_id || "")}" maxlength="100" /></div>
      <div class="form-group"><label class="form-label">Style</label><select id="c-ti-style" class="form-select"><option value="1" ${Number(comp.style || 1) === 1 ? "selected" : ""}>1 — Short</option><option value="2" ${Number(comp.style || 1) === 2 ? "selected" : ""}>2 — Paragraph</option></select></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">min_length</label><input type="number" id="c-ti-min" class="form-input" min="0" max="4000" value="${comp.min_length ?? 0}" /></div>
        <div class="form-group"><label class="form-label">max_length</label><input type="number" id="c-ti-max" class="form-input" min="1" max="4000" value="${comp.max_length ?? 1000}" /></div>
      </div>
      <div class="form-group"><label class="form-label">Placeholder</label><input type="text" id="c-ti-ph" class="form-input" value="${esc(comp.placeholder || "")}" maxlength="100" /></div>
      <div class="form-group"><label class="form-label">Default Value</label><textarea id="c-ti-val" class="form-textarea" style="min-height:50px;">${esc(comp.value || "")}</textarea></div>
      <label class="toggle-row"><span>Required</span><input type="checkbox" id="c-ti-req" ${comp.required !== false ? "checked" : ""} /></label>
    `;
  } else if (t === 19) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-fu-cid" class="form-input" value="${esc(comp.custom_id || "")}" /></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">min_values</label><input type="number" id="c-fu-min" class="form-input" min="0" max="10" value="${comp.min_values ?? 1}" /></div>
        <div class="form-group"><label class="form-label">max_values</label><input type="number" id="c-fu-max" class="form-input" min="1" max="10" value="${comp.max_values ?? 3}" /></div>
      </div>
      <div class="form-group"><label class="form-label">Allowed File Types</label><input type="text" id="c-fu-types" class="form-input" value="${esc((comp.file_types || []).join(", "))}" /></div>
      <label class="toggle-row"><span>Required</span><input type="checkbox" id="c-fu-req" ${comp.required !== false ? "checked" : ""} /></label>
    `;
  } else if (t === 21 || t === 22) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-rg-cid" class="form-input" value="${esc(comp.custom_id || "")}" /></div>
      <label class="toggle-row"><span>Required</span><input type="checkbox" id="c-rg-req" ${comp.required !== false ? "checked" : ""} /></label>
      <div class="builder-section-header"><span class="builder-section-title">Options (${(comp.options || []).length}/10)</span><button type="button" id="btn-add-rg-opt" class="btn btn-primary btn-xs">+ Option</button></div>
      ${(comp.options || []).map((op, idx) => `
        <div class="inspector-card">
          <div style="display:flex;gap:6px;margin-bottom:5px;">
            <input type="text" class="form-input" data-rgo-label="${idx}" value="${esc(op.label || "")}" placeholder="Label" />
            <input type="text" class="form-input" data-rgo-val="${idx}" value="${esc(op.value || "")}" placeholder="Value" />
            <button type="button" class="node-act-btn" data-rgo-del="${idx}">✕</button>
          </div>
          <input type="text" class="form-input" style="margin-bottom:4px;" data-rgo-desc="${idx}" value="${esc(op.description || "")}" placeholder="Description" />
          <label style="font-size:11px;display:flex;align-items:center;gap:5px;"><input type="checkbox" data-rgo-def="${idx}" ${op.default ? "checked" : ""} /> Default</label>
        </div>`).join("")}
    `;
  } else if (t === 23) {
    fieldsHtml = `
      <div class="form-group"><label class="form-label">custom_id</label><input type="text" id="c-chk-cid" class="form-input" value="${esc(comp.custom_id || "")}" /></div>
      <label class="toggle-row"><span>Checked by Default</span><input type="checkbox" id="c-chk-def" ${comp.default ? "checked" : ""} /></label>
    `;
  }

  host.innerHTML = `<div class="lib-section-title" style="margin-top:0;">${meta.icon} ${esc(meta.name)} (Type ${t})</div><p style="margin-top:0;font-size:11.5px;color:var(--studio-text-3);">${esc(meta.desc)}</p>${fieldsHtml}`;
  bindMarkdownHelpers(host);

  if (t === 2) {
    host.querySelector("#c-btn-style").onchange = (e) => mut((c) => { c.style = Number(e.target.value); }, true);
    const sku = host.querySelector("#c-btn-sku"); if (sku) sku.oninput = () => mut((c) => { c.sku_id = sku.value; });
    const lbl = host.querySelector("#c-btn-label"); if (lbl) lbl.oninput = () => mut((c) => { c.label = lbl.value; });
    const em = host.querySelector("#c-btn-emoji"); if (em) em.oninput = () => mut((c) => { c.emoji = em.value; });
    const url = host.querySelector("#c-btn-url"); if (url) url.oninput = () => mut((c) => { c.url = url.value; });
    const cid = host.querySelector("#c-btn-cid"); if (cid) cid.oninput = () => mut((c) => { c.custom_id = cid.value; });
    host.querySelector("#c-btn-disabled").onchange = (e) => mut((c) => { c.disabled = e.target.checked; }, true);
  } else if (SELECT_TYPES_SET.has(t)) {
    host.querySelector("#c-sel-cid").oninput = (e) => mut((c) => { c.custom_id = e.target.value; });
    host.querySelector("#c-sel-ph").oninput = (e) => mut((c) => { c.placeholder = e.target.value; });
    host.querySelector("#c-sel-min").oninput = (e) => mut((c) => { c.min_values = Number(e.target.value); });
    host.querySelector("#c-sel-max").oninput = (e) => mut((c) => { c.max_values = Number(e.target.value); });
    const req = host.querySelector("#c-sel-req"); if (req) req.onchange = () => mut((c) => { c.required = req.checked; }, true);
    const dis = host.querySelector("#c-sel-dis"); if (dis) dis.onchange = () => mut((c) => { c.disabled = dis.checked; }, true);
    host.querySelectorAll("[data-toggle-chtype]").forEach((btn) => { btn.onclick = () => mut((c) => { const s = new Set(c.channel_types || []); const v = Number(btn.dataset.toggleChtype); if (s.has(v)) s.delete(v); else s.add(v); c.channel_types = Array.from(s); }, true); });
    const addOpt = host.querySelector("#btn-add-sel-opt"); if (addOpt) addOpt.onclick = () => mut((c) => { c.options = c.options || []; if (c.options.length < 25) c.options.push({ _uid: uid("opt"), label: `Option ${c.options.length + 1}`, value: `opt_${c.options.length + 1}` }); }, true);
    host.querySelectorAll("[data-so-emoji]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.soEmoji)].emoji = inp.value; }); });
    host.querySelectorAll("[data-so-label]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.soLabel)].label = inp.value; }); });
    host.querySelectorAll("[data-so-val]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.soVal)].value = inp.value; }); });
    host.querySelectorAll("[data-so-desc]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.soDesc)].description = inp.value; }); });
    host.querySelectorAll("[data-so-def]").forEach((chk) => { chk.onchange = () => mut((c) => { c.options[Number(chk.dataset.soDef)].default = chk.checked; }, true); });
    host.querySelectorAll("[data-so-del]").forEach((btn) => { btn.onclick = () => mut((c) => { c.options.splice(Number(btn.dataset.soDel), 1); }, true); });
  } else if (t === 10) {
    host.querySelector("#c-td-content").oninput = (e) => mut((c) => { c.content = e.target.value; });
  } else if (t === 17) {
    host.querySelector("#c-cont-has-accent").onchange = (e) => mut((c) => { c.accent_color = e.target.checked ? "#5865f2" : null; }, true);
    const cp = host.querySelector("#c-cont-picker"); const ch = host.querySelector("#c-cont-hex");
    if (cp && ch) { cp.oninput = () => { ch.value = cp.value; mut((c) => { c.accent_color = cp.value; }); }; ch.oninput = () => mut((c) => { c.accent_color = ch.value; }); }
    host.querySelector("#c-cont-spoiler").onchange = (e) => mut((c) => { c.spoiler = e.target.checked; }, true);
  } else if (t === 14) {
    host.querySelector("#c-sep-div").onchange = (e) => mut((c) => { c.divider = e.target.checked; }, true);
    host.querySelector("#c-sep-space").onchange = (e) => mut((c) => { c.spacing = Number(e.target.value); }, true);
  } else if (t === 11) {
    host.querySelector("#c-th-url").oninput = (e) => mut((c) => { c.url = e.target.value; });
    host.querySelector("#c-th-desc").oninput = (e) => mut((c) => { c.description = e.target.value; });
    host.querySelector("#c-th-sp").onchange = (e) => mut((c) => { c.spoiler = e.target.checked; }, true);
  } else if (t === 12) {
    host.querySelector("#btn-add-gal-item").onclick = () => mut((c) => { c.items = c.items || []; if (c.items.length < 10) c.items.push({ _uid: uid("gi"), url: "https://cdn.discordapp.com/embed/avatars/3.png", description: "", spoiler: false }); }, true);
    host.querySelectorAll("[data-gi-url]").forEach((inp) => { inp.oninput = () => mut((c) => { c.items[Number(inp.dataset.giUrl)].url = inp.value; }); });
    host.querySelectorAll("[data-gi-desc]").forEach((inp) => { inp.oninput = () => mut((c) => { c.items[Number(inp.dataset.giDesc)].description = inp.value; }); });
    host.querySelectorAll("[data-gi-sp]").forEach((chk) => { chk.onchange = () => mut((c) => { c.items[Number(chk.dataset.giSp)].spoiler = chk.checked; }, true); });
    host.querySelectorAll("[data-gi-del]").forEach((btn) => { btn.onclick = () => mut((c) => { c.items.splice(Number(btn.dataset.giDel), 1); }, true); });
  } else if (t === 13) {
    host.querySelector("#c-file-url").oninput = (e) => mut((c) => { c.url = e.target.value; });
    host.querySelector("#c-file-sp").onchange = (e) => mut((c) => { c.spoiler = e.target.checked; }, true);
  } else if (t === 18) {
    host.querySelector("#c-lbl-text").oninput = (e) => mut((c) => { c.label = e.target.value; });
    host.querySelector("#c-lbl-desc").oninput = (e) => mut((c) => { c.description = e.target.value; });
  } else if (t === 4) {
    host.querySelector("#c-ti-cid").oninput = (e) => mut((c) => { c.custom_id = e.target.value; });
    host.querySelector("#c-ti-style").onchange = (e) => mut((c) => { c.style = Number(e.target.value); }, true);
    host.querySelector("#c-ti-min").oninput = (e) => mut((c) => { c.min_length = Number(e.target.value); });
    host.querySelector("#c-ti-max").oninput = (e) => mut((c) => { c.max_length = Number(e.target.value); });
    host.querySelector("#c-ti-ph").oninput = (e) => mut((c) => { c.placeholder = e.target.value; });
    host.querySelector("#c-ti-val").oninput = (e) => mut((c) => { c.value = e.target.value; });
    host.querySelector("#c-ti-req").onchange = (e) => mut((c) => { c.required = e.target.checked; }, true);
  } else if (t === 19) {
    host.querySelector("#c-fu-cid").oninput = (e) => mut((c) => { c.custom_id = e.target.value; });
    host.querySelector("#c-fu-min").oninput = (e) => mut((c) => { c.min_values = Number(e.target.value); });
    host.querySelector("#c-fu-max").oninput = (e) => mut((c) => { c.max_values = Number(e.target.value); });
    host.querySelector("#c-fu-types").oninput = (e) => mut((c) => { c.file_types = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); });
    host.querySelector("#c-fu-req").onchange = (e) => mut((c) => { c.required = e.target.checked; }, true);
  } else if (t === 21 || t === 22) {
    host.querySelector("#c-rg-cid").oninput = (e) => mut((c) => { c.custom_id = e.target.value; });
    host.querySelector("#c-rg-req").onchange = (e) => mut((c) => { c.required = e.target.checked; }, true);
    host.querySelector("#btn-add-rg-opt").onclick = () => mut((c) => { c.options = c.options || []; if (c.options.length < 10) c.options.push({ _uid: uid("ro"), label: `Choice ${c.options.length + 1}`, value: `choice_${c.options.length + 1}` }); }, true);
    host.querySelectorAll("[data-rgo-label]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.rgoLabel)].label = inp.value; }); });
    host.querySelectorAll("[data-rgo-val]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.rgoVal)].value = inp.value; }); });
    host.querySelectorAll("[data-rgo-desc]").forEach((inp) => { inp.oninput = () => mut((c) => { c.options[Number(inp.dataset.rgoDesc)].description = inp.value; }); });
    host.querySelectorAll("[data-rgo-def]").forEach((chk) => { chk.onchange = () => mut((c) => { const idx = Number(chk.dataset.rgoDef); if (t === 21 && chk.checked) c.options.forEach((o, i) => { o.default = i === idx; }); else c.options[idx].default = chk.checked; }, true); });
    host.querySelectorAll("[data-rgo-del]").forEach((btn) => { btn.onclick = () => mut((c) => { c.options.splice(Number(btn.dataset.rgoDel), 1); }, true); });
  } else if (t === 23) {
    host.querySelector("#c-chk-cid").oninput = (e) => mut((c) => { c.custom_id = e.target.value; });
    host.querySelector("#c-chk-def").onchange = (e) => mut((c) => { c.default = e.target.checked; }, true);
  }
}
