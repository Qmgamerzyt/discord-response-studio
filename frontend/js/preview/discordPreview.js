import { SELECT_TYPES_SET } from "../config/discordSpecs.js";
import { store } from "../state/store.js";
import { esc, showToast } from "../utils/dom.js";
import { renderDiscordMarkdown, renderEmojiHtml } from "../utils/markdown.js";

function resolveMediaUrl(url, attachments = []) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (s.startsWith("attachment://")) {
    const fname = s.slice("attachment://".length);
    const found = (attachments || []).find((a) => a.filename === fname || `SPOILER_${a.filename}` === fname);
    if (found?.dataUrl) return found.dataUrl;
    return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="100%" height="100%" fill="#1e1f22"/><text x="50%" y="50%" fill="#949ba4" font-family="sans-serif" font-size="13" text-anchor="middle" dominant-baseline="middle">attachment://${fname}</text></svg>`)}`;
  }
  return s;
}

function logSimEvent(summary) {
  const sim = store.state.sim;
  sim.interactionLog.unshift({ time: new Date().toLocaleTimeString(), summary });
  if (sim.interactionLog.length > 15) sim.interactionLog.pop();
}

export function executeWorkflowInPreview(wf) {
  const proj = store.state.project;
  const sim = store.state.sim;
  const cb = Number(wf.callbackType || 4);

  if (cb === 9) {
    const md = (proj.modals || []).find((m) => m._uid === wf.targetModalUid) || proj.modals?.[0];
    if (md) {
      sim.activeModal = JSON.parse(JSON.stringify(md));
      logSimEvent(`MODAL (type 9) opened: "${md.title}" (${md.custom_id})`);
      store.notify("sim");
    } else showToast("Workflow points to a Modal, but no Modal exists.", "warning");
    return;
  }
  if (cb === 12) { logSimEvent(`LAUNCH_ACTIVITY (type 12)`); showToast("Simulated Embedded Activity Launch", "info"); store.notify("sim"); return; }
  if (cb === 8) { logSimEvent(`AUTOCOMPLETE_RESULT (type 8)`); showToast("Returned autocomplete suggestions", "info"); store.notify("sim"); return; }

  const targetIdx = (proj.messages || []).findIndex((m) => m._uid === wf.targetMessageUid);
  const targetMsg = targetIdx >= 0 ? proj.messages[targetIdx] : null;

  const finishReply = () => {
    sim.thinkingText = "";
    if (cb === 7 && targetIdx >= 0) {
      proj.activeMessageIndex = targetIdx;
      logSimEvent(`UPDATE_MESSAGE (type 7) -> "${targetMsg.name}"`);
      store.notify("sim");
      return;
    }
    if (targetMsg) {
      const cloned = JSON.parse(JSON.stringify(targetMsg));
      if (wf.ephemeral) cloned.flags = { ...(cloned.flags || {}), ephemeral: true };
      sim.ephemeralMessages = [cloned];
      logSimEvent(`Interaction Reply (type ${cb}) -> "${cloned.name}"`);
      store.notify("sim");
    }
  };

  if (cb === 5 || cb === 6) {
    if (cb === 5) {
      sim.thinkingText = `${proj.botProfile?.username || "Astra Bot"} is thinking...`;
      logSimEvent(`DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE (type 5)`);
      store.notify("sim");
    }
    setTimeout(finishReply, Math.max(250, Number(wf.deferDelayMs || 550)));
  } else finishReply();
}

window.__triggerStudioWorkflow = executeWorkflowInPreview;

function triggerByCustomId(triggerType, customId, extraDetail = "") {
  logSimEvent(`${triggerType.toUpperCase()} "${customId}" ${extraDetail}`);
  if (!store.state.playMode) { store.notify("sim"); return; }
  const wf = (store.state.project.workflows || []).find((w) => w.triggerType === triggerType && w.triggerId === customId);
  if (wf) executeWorkflowInPreview(wf);
  else {
    showToast(`Interaction fired: ${customId}`, "info", 2000);
    store.notify("sim");
  }
}

function getMockSelectItems(ctype) {
  if (ctype === 5) return [{ label: "NovaDev", value: "1001", description: "@novadev", emoji: "👩‍💻" }, { label: "Kairo", value: "1002", description: "@kairo", emoji: "🛡️" }];
  if (ctype === 6) return [{ label: "@Core Maintainer", value: "2001", description: "Role", emoji: "🟣" }, { label: "@Beta Testers", value: "2002", description: "Role", emoji: "🟢" }];
  if (ctype === 7) return [{ label: "NovaDev (User)", value: "1001", description: "@novadev", emoji: "👤" }, { label: "@Core Maintainer (Role)", value: "2001", description: "Role", emoji: "🏷️" }];
  if (ctype === 8) return [{ label: "#announcements", value: "3001", description: "Announcement Channel", emoji: "📢" }, { label: "#general-chat", value: "3002", description: "Text Channel", emoji: "#️⃣" }];
  return [];
}

function renderButtonHtml(btn) {
  const style = Number(btn.style || 1);
  if (style === 6) {
    return `<button type="button" class="dc-btn dc-btn-6" ${btn.disabled ? "disabled" : ""} data-prev-sku="${esc(btn.sku_id || "")}"><span>🛒</span> <span>Upgrade • SKU ${(btn.sku_id || "").slice(-4) || "Store"}</span></button>`;
  }
  const em = renderEmojiHtml(btn.emoji);
  if (style === 5) {
    return `<a class="dc-btn dc-btn-5" href="${esc(btn.url || "#")}" target="_blank" rel="noopener noreferrer" ${btn.disabled ? 'style="pointer-events:none;opacity:0.5;"' : ""}>${em} <span>${esc(btn.label || "Link")}</span> ↗</a>`;
  }
  return `<button type="button" class="dc-btn dc-btn-${style}" ${btn.disabled ? "disabled" : ""} data-prev-btn-cid="${esc(btn.custom_id || "")}">${em} ${btn.label ? `<span>${esc(btn.label)}</span>` : ""}</button>`;
}

function renderSelectHtml(sel) {
  const uidKey = sel._uid || sel.custom_id;
  const isOpen = Boolean(store.state.sim.openSelectUids[uidKey]);
  const chosen = store.state.sim.selectedValues[uidKey];
  const opts = sel.type === 3 ? (sel.options || []) : getMockSelectItems(sel.type);
  const defaultOpt = opts.find((o) => o.default);
  const displayLabel = chosen || defaultOpt?.label || sel.placeholder || "Make a selection";
  const isPh = !chosen && !defaultOpt;

  return `
    <div class="dc-select-wrap">
      <button type="button" class="dc-select-trigger ${isPh ? "placeholder" : ""}" ${sel.disabled ? "disabled" : ""} data-toggle-select="${esc(uidKey)}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(displayLabel)}</span>
        <span>${isOpen ? "▲" : "▼"}</span>
      </button>
      ${isOpen && !sel.disabled ? `
        <div class="dc-select-dropdown">
          ${opts.map((op) => `
            <div class="dc-select-option" data-pick-select="${esc(uidKey)}" data-select-cid="${esc(sel.custom_id || "")}" data-opt-label="${esc(op.label)}" data-opt-val="${esc(op.value)}">
              ${renderEmojiHtml(op.emoji)}
              <div>
                <div class="dc-select-opt-label">${esc(op.label)}</div>
                ${op.description ? `<div class="dc-select-opt-desc">${esc(op.description)}</div>` : ""}
              </div>
            </div>`).join("")}
        </div>` : ""}
    </div>
  `;
}

function wrapSpoilerIfNeeded(innerHtml, isSpoiler, spoilerKey) {
  if (!isSpoiler) return innerHtml;
  const revealed = Boolean(store.state.sim.revealedSpoilers[spoilerKey]);
  return `<div class="dc-spoiler-box ${revealed ? "" : "blurred"}">${!revealed ? `<button type="button" class="dc-spoiler-pill" data-reveal-spoiler="${esc(spoilerKey)}">SPOILER</button>` : ""}${innerHtml}</div>`;
}

function renderComponentPreview(comp, attachments) {
  const t = Number(comp.type);
  if (t === 1) {
    const children = comp.components || [];
    if (children.length === 1 && SELECT_TYPES_SET.has(Number(children[0].type))) return renderSelectHtml(children[0]);
    return `<div class="dc-action-row">${children.map(renderButtonHtml).join("")}</div>`;
  }
  if (t === 10) return renderDiscordMarkdown(comp.content || "");
  if (t === 14) return `<div class="dc-v2-separator spacing-${Number(comp.spacing || 1)} ${comp.divider !== false ? "has-divider" : ""}"></div>`;
  if (t === 9) {
    const texts = (comp.components || []).map((c) => renderDiscordMarkdown(c.content || "")).join("");
    let accHtml = "";
    if (comp.accessory) {
      if (Number(comp.accessory.type) === 2) accHtml = renderButtonHtml(comp.accessory);
      else if (Number(comp.accessory.type) === 11) {
        const src = resolveMediaUrl(comp.accessory.url || comp.accessory.media?.url, attachments);
        accHtml = wrapSpoilerIfNeeded(`<img class="dc-v2-thumbnail" src="${esc(src)}" alt="${esc(comp.accessory.description || "thumbnail")}" />`, comp.accessory.spoiler, comp.accessory._uid || "th");
      }
    }
    return `<div class="dc-v2-section"><div class="dc-v2-section-texts">${texts}</div>${accHtml ? `<div class="dc-v2-section-accessory">${accHtml}</div>` : ""}</div>`;
  }
  if (t === 12) {
    const items = comp.items || [];
    const cls = items.length === 1 ? "count-1" : (items.length === 2 || items.length === 4) ? `count-${items.length}` : "count-many";
    return `<div class="dc-v2-gallery ${cls}">${items.map((it, idx) => wrapSpoilerIfNeeded(`<div class="dc-gallery-item"><img src="${esc(resolveMediaUrl(it.url || it.media?.url, attachments))}" alt="${esc(it.description || "")}" />${it.description ? `<span class="dc-alt-pill">ALT</span>` : ""}</div>`, it.spoiler, it._uid || `gal_${idx}`)).join("")}</div>`;
  }
  if (t === 13) {
    const fname = (comp.url || comp.file?.url || "attachment://file.bin").replace(/^attachment:\/\//, "");
    const att = (attachments || []).find((a) => a.filename === fname);
    const kb = att?.size ? `${(att.size / 1024).toFixed(1)} KB` : "42.0 KB";
    return wrapSpoilerIfNeeded(`<div class="dc-v2-file"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="font-size:20px;">📄</span><div style="min-width:0;"><div class="dc-v2-file-name">${esc(fname)}</div><div class="dc-v2-file-meta">${esc(kb)}</div></div></div><span>⬇</span></div>`, comp.spoiler, comp._uid || fname);
  }
  if (t === 17) {
    const accent = comp.accent_color ? `style="border-left-color:${esc(comp.accent_color)};"` : "";
    return wrapSpoilerIfNeeded(`<div class="dc-v2-container ${comp.accent_color ? "has-accent" : ""}" ${accent}>${(comp.components || []).map((ch) => renderComponentPreview(ch, attachments)).join("")}</div>`, comp.spoiler, comp._uid || "cont");
  }
  return "";
}

function renderEmbedPreview(emb, attachments) {
  const borderStyle = emb.color ? `style="border-left-color:${esc(emb.color)};"` : "";
  const thumbUrl = resolveMediaUrl(emb.thumbnail?.url, attachments);
  const imgUrl = resolveMediaUrl(emb.image?.url, attachments);
  const tsText = emb.timestamp ? new Date(emb.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

  return `
    <div class="dc-embed" ${borderStyle}>
      <div class="dc-embed-top">
        <div class="dc-embed-body">
          ${emb.author?.name ? `<div class="dc-embed-author">${emb.author.icon_url ? `<img src="${esc(resolveMediaUrl(emb.author.icon_url, attachments))}" alt="" />` : ""}${emb.author.url ? `<a href="${esc(emb.author.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;">${esc(emb.author.name)}</a>` : `<span>${esc(emb.author.name)}</span>`}</div>` : ""}
          ${emb.title ? `<div class="dc-embed-title">${emb.url ? `<a href="${esc(emb.url)}" target="_blank" rel="noopener noreferrer">${esc(emb.title)}</a>` : esc(emb.title)}</div>` : ""}
          ${emb.description ? renderDiscordMarkdown(emb.description) : ""}
          ${(emb.fields || []).length ? `<div class="dc-embed-fields">${emb.fields.map((f) => `<div class="dc-embed-field ${f.inline ? "inline" : ""}"><div class="dc-embed-field-name">${esc(f.name)}</div><div class="dc-embed-field-val">${renderDiscordMarkdown(f.value)}</div></div>`).join("")}</div>` : ""}
        </div>
        ${thumbUrl ? `<img class="dc-embed-thumb" src="${esc(thumbUrl)}" alt="thumbnail" />` : ""}
      </div>
      ${imgUrl ? `<img class="dc-embed-image" src="${esc(imgUrl)}" alt="embed banner" />` : ""}
      ${(emb.footer?.text || tsText) ? `<div class="dc-embed-footer">${emb.footer?.icon_url ? `<img src="${esc(resolveMediaUrl(emb.footer.icon_url, attachments))}" alt="" />` : ""}<span>${esc([emb.footer?.text, tsText].filter(Boolean).join(" • "))}</span></div>` : ""}
    </div>`;
}

function renderPollPreview(poll, msgUid) {
  if (!poll || !poll.enabled) return "";
  const votesMap = store.state.sim.pollVotes[msgUid] || {};
  const answers = poll.answers || [];
  const totalVotes = answers.reduce((acc, _, idx) => acc + (votesMap[idx] ? 1 : 0) + (idx === 0 ? 3 : idx === 1 ? 2 : 1), 0);
  return `
    <div class="dc-poll-card">
      <div><div class="dc-poll-question">${esc(poll.question || "Poll")}</div><div class="dc-poll-sub">${poll.allow_multiselect ? "Select one or more answers" : "Select one answer"}</div></div>
      ${answers.map((ans, idx) => {
        const voted = Boolean(votesMap[idx]);
        const count = (idx === 0 ? 3 : idx === 1 ? 2 : 1) + (voted ? 1 : 0);
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        return `<div class="dc-poll-answer ${voted ? "voted" : ""}" data-vote-poll="${esc(msgUid)}" data-ans-idx="${idx}" data-multi="${poll.allow_multiselect ? "1" : "0"}"><div class="dc-poll-bar" style="width:${pct}%;"></div><div class="dc-poll-ans-content">${renderEmojiHtml(ans.emoji)}<span>${esc(ans.text)}</span></div><span style="position:relative;z-index:1;font-size:12px;font-weight:700;">${pct}% (${count})</span></div>`;
      }).join("")}
      <div class="dc-poll-footer"><span>${totalVotes} votes • ${Number(poll.duration || 24)}h left</span><span style="color:var(--dc-link);font-weight:600;">Interactive Poll</span></div>
    </div>`;
}

function renderSingleMessageBlock(msg, proj, isFollowupEphemeral = false) {
  const bp = proj.botProfile || {};
  const targetMode = proj.targetMode || "bot_channel";
  const wh = msg.webhook_options || {};
  const displayName = (targetMode === "webhook" && wh.username) ? wh.username : (bp.username || "Astra Bot");
  const avatarUrl = (targetMode === "webhook" && wh.avatar_url) ? wh.avatar_url : (bp.avatarUrl || "");
  const nameColor = targetMode === "webhook" ? "var(--dc-text-heading)" : (bp.roleColor || "#5865f2");
  const mref = msg.message_reference || {};
  const isReply = targetMode === "bot_channel" && mref.enabled && Number(mref.type || 0) === 0;
  const isForward = targetMode === "bot_channel" && mref.enabled && Number(mref.type || 0) === 1;
  const isEphemeral = isFollowupEphemeral || (msg.flags?.ephemeral && ["interaction_callback", "interaction_followup"].includes(targetMode));
  const attachments = msg.attachments || [];

  return `
    <div>
      ${isReply ? `<div class="dc-reply-bar"><span class="dc-reply-spine"></span><strong style="color:var(--dc-mention-fg);">@${esc(mref.preview_author || "User")}</strong><span class="dc-reply-text">${esc(mref.preview_content || "Original message")}</span></div>` : ""}
      <div class="dc-msg-group">
        <div class="dc-avatar">${avatarUrl ? `<img src="${esc(avatarUrl)}" alt="bot" />` : esc(displayName.slice(0, 2).toUpperCase())}</div>
        <div class="dc-msg-main">
          <div class="dc-msg-header">
            <span class="dc-username" style="color:${esc(nameColor)};">${esc(displayName)}</span>
            <span class="dc-app-tag">${bp.verified !== false && targetMode !== "webhook" ? "✓ " : ""}${targetMode === "webhook" ? "WEBHOOK" : "APP"}</span>
            <span class="dc-timestamp">Today at 3:00 PM</span>
            ${msg.flags?.suppressNotifications ? `<span class="dc-silent-badge">🔕 @silent</span>` : ""}
          </div>
          ${isForward ? `<div class="dc-forward-card"><div class="dc-forward-label">↪ Forwarded</div><div>${esc(mref.preview_content || "Snapshot")}</div></div>` : ""}
          ${msg.useComponentsV2 ? `<div class="dc-v2-stack">${(msg.components || []).map((c) => renderComponentPreview(c, attachments)).join("")}</div>` : `
            ${msg.content ? renderDiscordMarkdown(msg.content) : ""}
            ${!msg.flags?.suppressEmbeds ? (msg.embeds || []).map((e) => renderEmbedPreview(e, attachments)).join("") : ""}
            ${renderPollPreview(msg.poll, msg._uid)}
            ${attachments.length ? `<div style="display:flex;flex-direction:column;gap:6px;">${attachments.map((a) => renderComponentPreview({ type: 13, url: `attachment://${a.filename}`, spoiler: a.spoiler, _uid: a._uid }, attachments)).join("")}</div>` : ""}
            ${(msg.components || []).length ? `<div class="dc-v2-stack">${msg.components.map((c) => renderComponentPreview(c, attachments)).join("")}</div>` : ""}
          `}
          ${isEphemeral ? `<div class="dc-ephemeral-note"><span>👁️ Only you can see this</span> • <span class="dc-ephemeral-dismiss" data-dismiss-ephemeral="${isFollowupEphemeral ? "sim" : "none"}">Dismiss message</span></div>` : ""}
        </div>
      </div>
    </div>`;
}

function renderModalOverlayHtml(modal) {
  if (!modal) return "";
  return `
    <div class="dc-modal-overlay" id="dc-live-modal-overlay">
      <form class="dc-modal-dialog" id="dc-live-modal-form">
        <div class="dc-modal-head"><span>${esc(modal.title || "Modal")}</span><button type="button" id="btn-close-dc-modal" class="node-act-btn">✕</button></div>
        <div class="dc-modal-body">
          ${(modal.components || []).map((mc) => {
            const mt = Number(mc.type);
            if (mt === 10) return renderDiscordMarkdown(mc.content || "");
            if (mt === 18) {
              const ch = mc.component || {};
              const ct = Number(ch.type);
              let controlHtml = "";
              if (ct === 4) {
                controlHtml = Number(ch.style) === 2
                  ? `<textarea class="dc-modal-input" rows="3" placeholder="${esc(ch.placeholder || "")}" ${ch.required !== false ? "required" : ""}>${esc(ch.value || "")}</textarea>`
                  : `<input type="text" class="dc-modal-input" value="${esc(ch.value || "")}" placeholder="${esc(ch.placeholder || "")}" ${ch.required !== false ? "required" : ""} />`;
              } else if (SELECT_TYPES_SET.has(ct)) controlHtml = renderSelectHtml(ch);
              else if (ct === 19) controlHtml = `<div class="dc-modal-upload-zone">📤 Upload files (${ch.min_values ?? 1}–${ch.max_values ?? 1})</div>`;
              else if (ct === 21 || ct === 22) {
                const inputType = ct === 21 ? "radio" : "checkbox";
                controlHtml = `<div class="dc-modal-choice-list">${(ch.options || []).map((op) => `<label class="dc-modal-choice-item"><input type="${inputType}" name="${esc(ch.custom_id || "grp")}" ${op.default ? "checked" : ""} /><div><div style="font-weight:600;font-size:13px;color:var(--dc-text-heading);">${esc(op.label)}</div>${op.description ? `<div style="font-size:11.5px;color:var(--dc-text-muted);">${esc(op.description)}</div>` : ""}</div></label>`).join("")}</div>`;
              } else if (ct === 23) {
                controlHtml = `<label class="dc-modal-choice-item"><input type="checkbox" ${ch.default ? "checked" : ""} /><span style="font-size:13px;">Confirm (${esc(ch.custom_id)})</span></label>`;
              }
              return `<div><div class="dc-modal-label-title">${esc(mc.label || "Label")}</div>${mc.description ? `<div class="dc-modal-label-desc">${esc(mc.description)}</div>` : ""}${controlHtml}</div>`;
            }
            return "";
          }).join("")}
        </div>
        <div class="dc-modal-foot"><button type="button" id="btn-cancel-dc-modal" class="dc-btn dc-btn-2">Cancel</button><button type="submit" class="dc-btn dc-btn-1">Submit</button></div>
      </form>
    </div>`;
}

export function renderDiscordPreview() {
  const stage = document.getElementById("discord-preview-stage");
  if (!stage) return;
  stage.dataset.device = store.state.previewDevice;
  stage.dataset.discordTheme = store.state.discordTheme;

  const proj = store.state.project;
  const activeMsg = store.getActiveMessage();
  const sim = store.state.sim;
  const chanName = proj.botProfile?.channelName || "bot-commands";
  const slashWfs = (proj.workflows || []).filter((w) => w.triggerType === "slash_command");

  stage.innerHTML = `
    <div class="dc-client-frame">
      <div class="dc-mobile-statusbar"><span>9:41</span><span>5G • 100% 🔋</span></div>
      <div class="dc-channel-header">
        <div class="dc-channel-name"><span class="dc-hash">#</span><span>${esc(chanName)}</span></div>
        <div style="display:flex;gap:6px;align-items:center;">
          ${slashWfs.map((sw, idx) => `<button type="button" class="btn btn-subtle btn-xs" data-run-slash="${idx}">/${esc(sw.triggerId.replace(/^\//, ""))}</button>`).join("")}
          ${sim.ephemeralMessages.length ? `<button type="button" id="btn-reset-sim" class="btn btn-subtle btn-xs">Reset</button>` : ""}
        </div>
      </div>
      <div class="dc-messages-viewport">
        ${activeMsg ? renderSingleMessageBlock(activeMsg, proj, false) : ""}
        ${sim.thinkingText ? `<div style="font-size:12.5px;color:var(--dc-text-muted);font-style:italic;">⏳ ${esc(sim.thinkingText)}</div>` : ""}
        ${sim.ephemeralMessages.map((em) => renderSingleMessageBlock(em, proj, true)).join("")}
      </div>
      ${renderModalOverlayHtml(sim.activeModal)}
    </div>
    ${sim.interactionLog.length > 0 ? `<div style="width:100%;margin-top:10px;" class="inspector-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong style="font-size:11px;color:var(--studio-text-2);">📡 Simulated Interaction Log</strong><button type="button" id="btn-clear-sim-log" class="btn btn-subtle btn-xs">Clear</button></div>${sim.interactionLog.slice(0, 4).map((l) => `<div style="font-size:11.5px;font-family:var(--font-mono);color:var(--studio-text-2);">[${esc(l.time)}] ${esc(l.summary)}</div>`).join("")}</div>` : ""}
  `;

  stage.querySelectorAll("[data-prev-btn-cid]").forEach((btn) => { btn.onclick = () => triggerByCustomId("button", btn.dataset.prevBtnCid); });
  stage.querySelectorAll("[data-prev-sku]").forEach((btn) => { btn.onclick = () => showToast(`Simulated Store SKU Checkout (${btn.dataset.prevSku})`, "info"); });
  stage.querySelectorAll("[data-toggle-select]").forEach((btn) => { btn.onclick = () => { sim.openSelectUids[btn.dataset.toggleSelect] = !sim.openSelectUids[btn.dataset.toggleSelect]; store.notify("sim"); }; });
  stage.querySelectorAll("[data-pick-select]").forEach((opt) => { opt.onclick = () => { const k = opt.dataset.pickSelect; sim.selectedValues[k] = opt.dataset.optLabel; sim.openSelectUids[k] = false; triggerByCustomId("select_menu", opt.dataset.selectCid, `-> ["${opt.dataset.optVal}"]`); }; });
  stage.querySelectorAll("[data-vote-poll]").forEach((ansEl) => {
    ansEl.onclick = () => {
      const mUid = ansEl.dataset.votePoll; const idx = Number(ansEl.dataset.ansIdx);
      sim.pollVotes[mUid] = sim.pollVotes[mUid] || {};
      if (ansEl.dataset.multi !== "1") sim.pollVotes[mUid] = { [idx]: !sim.pollVotes[mUid][idx] };
      else sim.pollVotes[mUid][idx] = !sim.pollVotes[mUid][idx];
      store.notify("sim");
    };
  });
  stage.querySelectorAll("[data-reveal-spoiler]").forEach((btn) => { btn.onclick = () => { sim.revealedSpoilers[btn.dataset.revealSpoiler] = true; store.notify("sim"); }; });
  stage.querySelectorAll("[data-spoiler-inline]").forEach((sp) => { sp.onclick = () => sp.classList.toggle("revealed"); });
  stage.querySelectorAll("[data-dismiss-ephemeral]").forEach((el) => { el.onclick = () => { if (el.dataset.dismissEphemeral === "sim") { sim.ephemeralMessages = []; store.notify("sim"); } }; });
  stage.querySelectorAll("[data-run-slash]").forEach((btn) => { btn.onclick = () => executeWorkflowInPreview(slashWfs[Number(btn.dataset.runSlash)]); });
  const resetBtn = stage.querySelector("#btn-reset-sim"); if (resetBtn) resetBtn.onclick = () => { sim.ephemeralMessages = []; sim.activeModal = null; store.notify("sim"); };
  const clearLog = stage.querySelector("#btn-clear-sim-log"); if (clearLog) clearLog.onclick = () => { sim.interactionLog = []; store.notify("sim"); };
  const closeMd = stage.querySelector("#btn-close-dc-modal"); const cancelMd = stage.querySelector("#btn-cancel-dc-modal"); const modalForm = stage.querySelector("#dc-live-modal-form");
  if (closeMd) closeMd.onclick = () => { sim.activeModal = null; store.notify("sim"); };
  if (cancelMd) cancelMd.onclick = () => { sim.activeModal = null; store.notify("sim"); };
  if (modalForm) modalForm.onsubmit = (e) => { e.preventDefault(); const cid = sim.activeModal?.custom_id || ""; sim.activeModal = null; triggerByCustomId("modal_submit", cid, "submitted"); };
}
