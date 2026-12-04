import { store } from "../state/store.js";
import { exportProjectBundleFile } from "../projects/projectManager.js";
import { copyTextToClipboard, downloadTextFile, esc, openStudioModal, showToast } from "../utils/dom.js";

export async function openExportHubModal() {
  await store.syncCompileWithBackend();
  let activeFormat = "json";

  const renderBody = (card) => {
    const comp = store.state.compiled;
    const targetMode = store.state.project.targetMode || "bot_channel";
    let codeText = ""; let filename = "payload.json"; let mime = "application/json";

    if (activeFormat === "json") { codeText = JSON.stringify(comp.payload || {}, null, 2); filename = `discord-${targetMode}.json`; }
    else if (activeFormat === "modal_json") { codeText = JSON.stringify(comp.modalPayloads || [], null, 2); filename = "discord-modals.json"; }
    else if (activeFormat === "djs") { codeText = comp.exports?.discordJs || ""; filename = "discordResponse.js"; mime = "text/javascript"; }
    else if (activeFormat === "python") { codeText = comp.exports?.pythonHttpx || ""; filename = "send_discord_response.py"; mime = "text/x-python"; }
    else if (activeFormat === "curl") { codeText = comp.exports?.curl || ""; filename = "send_discord.sh"; mime = "text/plain"; }

    const bodyEl = card.querySelector(".studio-modal-body");
    bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div class="chip-bar" style="margin:0;">
          <button class="filter-chip ${activeFormat === "json" ? "active" : ""}" data-exp-fmt="json">Discord API JSON</button>
          <button class="filter-chip ${activeFormat === "djs" ? "active" : ""}" data-exp-fmt="djs">Discord.js v14/v15</button>
          <button class="filter-chip ${activeFormat === "python" ? "active" : ""}" data-exp-fmt="python">Python (HTTPX)</button>
          <button class="filter-chip ${activeFormat === "curl" ? "active" : ""}" data-exp-fmt="curl">cURL</button>
          ${(comp.modalPayloads || []).length ? `<button class="filter-chip ${activeFormat === "modal_json" ? "active" : ""}" data-exp-fmt="modal_json">Modals JSON</button>` : ""}
        </div>
        <select id="exp-target-select" class="select-compact">
          <option value="bot_channel" ${targetMode === "bot_channel" ? "selected" : ""}>Target: Bot Channel</option>
          <option value="webhook" ${targetMode === "webhook" ? "selected" : ""}>Target: Webhook</option>
          <option value="interaction_callback" ${targetMode === "interaction_callback" ? "selected" : ""}>Target: Interaction Callback</option>
          <option value="interaction_followup" ${targetMode === "interaction_followup" ? "selected" : ""}>Target: Interaction Follow-up</option>
        </select>
      </div>
      <pre class="code-block-view" style="max-height:48dvh;margin-bottom:12px;">${esc(codeText)}</pre>
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <button id="btn-exp-project-bundle" class="btn btn-subtle btn-md">📦 Export Project (.studio.json)</button>
        <div style="display:flex;gap:8px;">
          <button id="btn-exp-download" class="btn btn-secondary btn-md">⬇ Download ${esc(filename)}</button>
          <button id="btn-exp-copy" class="btn btn-primary btn-md">📋 Copy to Clipboard</button>
        </div>
      </div>
    `;
    bodyEl.querySelectorAll("[data-exp-fmt]").forEach((btn) => { btn.onclick = () => { activeFormat = btn.dataset.expFmt; renderBody(card); }; });
    bodyEl.querySelector("#exp-target-select").onchange = async (e) => { store.state.project.targetMode = e.target.value; await store.syncCompileWithBackend(); store.notify("ui"); renderBody(card); };
    bodyEl.querySelector("#btn-exp-copy").onclick = () => copyTextToClipboard(codeText, `Copied ${filename}`);
    bodyEl.querySelector("#btn-exp-download").onclick = () => downloadTextFile(filename, codeText, mime);
    bodyEl.querySelector("#btn-exp-project-bundle").onclick = () => exportProjectBundleFile();
  };

  openStudioModal("Export Payload, Code & Project Bundle", `<div>Loading...</div>`, (card) => renderBody(card));
}

export async function openSendToDiscordModal() {
  await store.syncCompileWithBackend();
  let credentials = []; let sendHistory = [];
  let sendTab = store.state.project.targetMode === "webhook" ? "webhook" : "bot_channel";
  let lastResultHtml = ""; let guilds = []; let channels = []; let selectedCredId = ""; let selectedChannelId = "";

  async function loadVaultAndHistory() {
    const [cRes, hRes] = await Promise.all([fetch("/api/credentials"), fetch("/api/discord/history")]);
    if (cRes.ok) credentials = (await cRes.json()).credentials || [];
    if (hRes.ok) sendHistory = (await hRes.json()).history || [];
    const matching = credentials.filter((c) => c.kind === (sendTab === "webhook" ? "webhook" : "bot"));
    if (matching.length && !matching.some((x) => x.id === selectedCredId)) {
      selectedCredId = matching[0].id;
      if (matching[0].defaultChannelId && !selectedChannelId) selectedChannelId = matching[0].defaultChannelId;
    }
  }
  await loadVaultAndHistory();

  const renderSendModal = (card) => {
    const bodyEl = card.querySelector(".studio-modal-body");
    const whCreds = credentials.filter((c) => c.kind === "webhook");
    const botCreds = credentials.filter((c) => c.kind === "bot");

    bodyEl.innerHTML = `
      <div style="background:rgba(88,101,242,0.12);border:1px solid rgba(88,101,242,0.35);padding:9px 12px;border-radius:8px;margin-bottom:12px;font-size:12px;">
        🔒 <strong>Zero-Exposure Local Vault:</strong> Bot tokens & webhook URLs are encrypted with Fernet on localhost and never exposed to frontend JS, logs, or exported projects.
      </div>
      <div class="chip-bar">
        <button class="filter-chip ${sendTab === "webhook" ? "active" : ""}" data-send-tab="webhook">🪝 Send via Webhook</button>
        <button class="filter-chip ${sendTab === "bot_channel" ? "active" : ""}" data-send-tab="bot_channel">🤖 Send via Bot Token</button>
        <button class="filter-chip ${sendTab === "vault" ? "active" : ""}" data-send-tab="vault">🔐 Credential Vault (${credentials.length})</button>
      </div>

      ${sendTab === "webhook" ? `
        <div class="inspector-card">
          <div class="form-group"><label class="form-label">Saved Webhook Profile</label><select id="send-wh-cred" class="form-select"><option value="">-- Or paste one-time Webhook URL below --</option>${whCreds.map((c) => `<option value="${esc(c.id)}" ${selectedCredId === c.id ? "selected" : ""}>${esc(c.name)} (${esc(c.maskedHint)})</option>`).join("")}</select></div>
          <div class="form-group"><label class="form-label">One-Time Webhook URL</label><input type="password" id="send-wh-inline" class="form-input" placeholder="https://discord.com/api/webhooks/{id}/{token}" autocomplete="off" /></div>
          <div class="form-row">
            <div class="form-group"><label class="form-label">Optional Thread ID</label><input type="text" id="send-wh-thread" class="form-input" /></div>
            <div class="form-group"><label class="form-label">Edit Message ID (Optional)</label><input type="text" id="send-edit-msgid" class="form-input" /></div>
          </div>
          <div style="display:flex;justify-content:flex-end;"><button id="btn-exec-webhook" class="btn btn-primary btn-md">🚀 Execute Webhook</button></div>
        </div>
      ` : sendTab === "bot_channel" ? `
        <div class="inspector-card">
          <div class="form-row" style="margin-bottom:8px;">
            <div><label class="form-label">Saved Bot Profile</label><select id="send-bot-cred" class="form-select"><option value="">-- Or paste one-time Bot Token --</option>${botCreds.map((c) => `<option value="${esc(c.id)}" ${selectedCredId === c.id ? "selected" : ""}>${esc(c.name)} (${esc(c.maskedHint)})</option>`).join("")}</select></div>
            <div style="display:flex;align-items:flex-end;"><button id="btn-fetch-guilds" class="btn btn-secondary btn-sm" style="width:100%;">🔍 Browse Servers</button></div>
          </div>
          ${guilds.length ? `<div class="form-row" style="margin-bottom:8px;"><select id="send-guild-select" class="form-select"><option value="">-- Server --</option>${guilds.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</select><select id="send-chan-select" class="form-select"><option value="">-- Channel --</option>${channels.map((ch) => `<option value="${esc(ch.id)}" ${selectedChannelId === ch.id ? "selected" : ""}>#${esc(ch.name)}</option>`).join("")}</select></div>` : ""}
          <div class="form-group"><label class="form-label">One-Time Bot Token</label><input type="password" id="send-bot-inline" class="form-input" placeholder="Bot token" autocomplete="off" /></div>
          <div class="form-row">
            <div class="form-group"><label class="form-label">Target Channel ID</label><input type="text" id="send-bot-chanid" class="form-input" value="${esc(selectedChannelId)}" placeholder="112233445566778899" /></div>
            <div class="form-group"><label class="form-label">Edit Message ID (Optional)</label><input type="text" id="send-bot-editid" class="form-input" /></div>
          </div>
          <div style="display:flex;justify-content:flex-end;"><button id="btn-exec-bot-send" class="btn btn-primary btn-md">🚀 Send via Bot API</button></div>
        </div>
      ` : `
        <div class="inspector-card">
          <div class="form-label"><strong>Add Encrypted Credential Profile</strong></div>
          <div class="form-row" style="margin-bottom:8px;">
            <input type="text" id="vault-name" class="form-input" placeholder="Profile Name" />
            <select id="vault-kind" class="form-select"><option value="webhook">Discord Webhook URL</option><option value="bot">Discord Bot Token</option></select>
          </div>
          <div class="form-group"><input type="password" id="vault-secret" class="form-input" placeholder="Paste Webhook URL or Bot Token..." autocomplete="off" /></div>
          <div class="form-row"><input type="text" id="vault-def-chan" class="form-input" placeholder="Default Channel ID (optional)" /><button id="btn-vault-save" class="btn btn-primary btn-sm">🔐 Encrypt & Save</button></div>
        </div>
        <div class="lib-section-title">Stored Encrypted Profiles (${credentials.length})</div>
        ${credentials.map((c) => `
          <div class="inspector-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div><strong>${c.kind === "webhook" ? "🪝" : "🤖"} ${esc(c.name)}</strong><div style="font-size:11.5px;color:var(--studio-text-3);font-family:var(--font-mono);">${esc(c.maskedHint)}</div></div>
            <div style="display:flex;gap:6px;"><button class="btn btn-subtle btn-xs" data-test-cred="${esc(c.id)}">Test API</button><button class="btn btn-danger btn-xs" data-del-cred="${esc(c.id)}">Delete</button></div>
          </div>`).join("")}
      `}
      ${lastResultHtml}
      ${sendHistory.length ? `<div class="lib-section-title">Recent Send History</div>${sendHistory.slice(0, 4).map((h) => `<div style="font-size:11.5px;color:var(--studio-text-2);padding:4px 0;display:flex;justify-content:space-between;"><span>${h.ok ? "✅" : "❌"} <strong>${esc(h.destinationLabel)}</strong> — ${esc(h.summary)}</span><code>HTTP ${h.statusCode}</code></div>`).join("")}` : ""}
    `;

    bodyEl.querySelectorAll("[data-send-tab]").forEach((btn) => { btn.onclick = () => { sendTab = btn.dataset.sendTab; renderSendModal(card); }; });
    const whBtn = bodyEl.querySelector("#btn-exec-webhook");
    if (whBtn) {
      whBtn.onclick = async () => {
        const credId = bodyEl.querySelector("#send-wh-cred").value;
        const inlineUrl = bodyEl.querySelector("#send-wh-inline").value.trim();
        const threadId = bodyEl.querySelector("#send-wh-thread").value.trim();
        const editId = bodyEl.querySelector("#send-edit-msgid").value.trim();
        whBtn.disabled = true;
        const resp = await fetch(editId ? `/api/discord/messages/${encodeURIComponent(editId)}` : "/api/discord/send", {
          method: editId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetMode: "webhook", credentialId: credId || null, webhookUrl: inlineUrl || null, threadId, message: store.getActiveMessage() }),
        });
        const res = await resp.json();
        if (res.ok) { showToast("Delivered to Discord!", "success"); lastResultHtml = `<div class="inspector-card" style="border-left:3px solid var(--success);margin-top:8px;"><strong>✅ Delivered (HTTP ${res.statusCode})</strong></div>`; }
        else { showToast(res.detail || res.data?.message || "Send failed", "error"); lastResultHtml = `<div class="inspector-card" style="border-left:3px solid var(--danger);margin-top:8px;"><strong>❌ Error</strong><pre class="code-block-view">${esc(JSON.stringify(res.data || res, null, 2))}</pre></div>`; }
        await loadVaultAndHistory(); renderSendModal(card);
      };
    }

    const fetchGuildsBtn = bodyEl.querySelector("#btn-fetch-guilds");
    if (fetchGuildsBtn) {
      fetchGuildsBtn.onclick = async () => {
        const cid = bodyEl.querySelector("#send-bot-cred").value;
        if (!cid) return showToast("Select a saved Bot Profile first.", "warning");
        selectedCredId = cid;
        const resp = await fetch(`/api/discord/bot/${encodeURIComponent(cid)}/guilds`);
        const data = await resp.json();
        if (data.ok && Array.isArray(data.data)) { guilds = data.data; renderSendModal(card); }
        else showToast(data.detail || "Failed to load servers", "error");
      };
    }
    const guildSel = bodyEl.querySelector("#send-guild-select");
    if (guildSel) {
      guildSel.onchange = async () => {
        if (!guildSel.value || !selectedCredId) return;
        const resp = await fetch(`/api/discord/bot/${encodeURIComponent(selectedCredId)}/guilds/${encodeURIComponent(guildSel.value)}/channels`);
        const data = await resp.json();
        if (data.ok && Array.isArray(data.data)) { channels = data.data; if (channels[0]) selectedChannelId = channels[0].id; renderSendModal(card); }
      };
    }
    const chanSel = bodyEl.querySelector("#send-chan-select");
    if (chanSel) chanSel.onchange = () => { selectedChannelId = chanSel.value; const inp = bodyEl.querySelector("#send-bot-chanid"); if (inp) inp.value = selectedChannelId; };

    const botSendBtn = bodyEl.querySelector("#btn-exec-bot-send");
    if (botSendBtn) {
      botSendBtn.onclick = async () => {
        const credId = bodyEl.querySelector("#send-bot-cred").value;
        const inlineTok = bodyEl.querySelector("#send-bot-inline").value.trim();
        const chId = bodyEl.querySelector("#send-bot-chanid").value.trim();
        const editId = bodyEl.querySelector("#send-bot-editid").value.trim();
        botSendBtn.disabled = true;
        const resp = await fetch(editId ? `/api/discord/messages/${encodeURIComponent(editId)}` : "/api/discord/send", {
          method: editId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetMode: "bot_channel", credentialId: credId || null, botToken: inlineTok || null, channelId: chId, message: store.getActiveMessage() }),
        });
        const res = await resp.json();
        if (res.ok) { showToast("Delivered via Bot API!", "success"); lastResultHtml = `<div class="inspector-card" style="border-left:3px solid var(--success);margin-top:8px;"><strong>✅ Sent (HTTP ${res.statusCode})</strong></div>`; }
        else { showToast(res.detail || res.data?.message || "Failed", "error"); lastResultHtml = `<div class="inspector-card" style="border-left:3px solid var(--danger);margin-top:8px;"><strong>❌ Error</strong><pre class="code-block-view">${esc(JSON.stringify(res.data || res, null, 2))}</pre></div>`; }
        await loadVaultAndHistory(); renderSendModal(card);
      };
    }

    const vSave = bodyEl.querySelector("#btn-vault-save");
    if (vSave) {
      vSave.onclick = async () => {
        const name = bodyEl.querySelector("#vault-name").value.trim();
        const kind = bodyEl.querySelector("#vault-kind").value;
        const secret = bodyEl.querySelector("#vault-secret").value.trim();
        const defaultChannelId = bodyEl.querySelector("#vault-def-chan").value.trim();
        if (!name || !secret) return showToast("Provide name and secret.", "warning");
        const resp = await fetch("/api/credentials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, kind, secret, defaultChannelId }) });
        const res = await resp.json();
        if (!resp.ok) return showToast(res.detail || "Invalid credential", "error");
        showToast(`Encrypted & saved "${name}"`, "success");
        await loadVaultAndHistory(); renderSendModal(card);
      };
    }
    bodyEl.querySelectorAll("[data-del-cred]").forEach((btn) => { btn.onclick = async () => { await fetch(`/api/credentials/${encodeURIComponent(btn.dataset.delCred)}`, { method: "DELETE" }); await loadVaultAndHistory(); renderSendModal(card); }; });
    bodyEl.querySelectorAll("[data-test-cred]").forEach((btn) => {
      btn.onclick = async () => {
        const resp = await fetch(`/api/credentials/${encodeURIComponent(btn.dataset.testCred)}/test`, { method: "POST" });
        const res = await resp.json();
        if (res.ok) showToast("Verified Discord API connection!", "success");
        else showToast(`Test failed (HTTP ${res.statusCode})`, "error");
      };
    });
  };

  openStudioModal("🚀 Send to Discord & Encrypted Credential Vault", `<div>Loading...</div>`, (card) => renderSendModal(card));
}
