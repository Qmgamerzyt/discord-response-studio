import { store } from "../state/store.js";
import { esc } from "../utils/dom.js";

export function updateValidationBadges() {
  const val = store.state.compiled?.validation || { valid: true, errorCount: 0, warningCount: 0 };
  const pill = document.getElementById("btn-validation-badge");
  const icon = document.getElementById("validation-icon");
  const label = document.getElementById("validation-label");
  const tabCount = document.getElementById("issues-tab-count");

  const total = (val.errorCount || 0) + (val.warningCount || 0);
  if (tabCount) {
    tabCount.textContent = String(total);
    tabCount.classList.toggle("hidden", total === 0);
  }
  if (!pill || !icon || !label) return;
  pill.classList.remove("valid", "warning", "error");
  if (val.errorCount > 0) {
    pill.classList.add("error"); icon.textContent = "✕"; label.textContent = `${val.errorCount} Error${val.errorCount > 1 ? "s" : ""}`;
  } else if (val.warningCount > 0) {
    pill.classList.add("warning"); icon.textContent = "⚠"; label.textContent = `${val.warningCount} Warning${val.warningCount > 1 ? "s" : ""}`;
  } else {
    pill.classList.add("valid"); icon.textContent = "✓"; label.textContent = "API Valid";
  }
}

export function renderValidationPanel(host) {
  const val = store.state.compiled?.validation || { messages: [], modals: [] };
  const rows = [];
  for (const mr of val.messages || []) for (const iss of mr.issues || []) rows.push({ scope: `Message: ${mr.name}`, entityTab: "messages", idx: mr.index, ...iss });
  for (const mdr of val.modals || []) for (const iss of mdr.issues || []) rows.push({ scope: `Modal: ${mdr.name}`, entityTab: "modals", idx: mdr.index, ...iss });

  if (!rows.length) {
    host.innerHTML = `<div class="inspector-card" style="border-left:3px solid var(--success);"><strong>✅ All Discord API v10 Checks Passed</strong><div style="font-size:12px;color:var(--studio-text-2);margin-top:4px;">Payload structure, nesting rules, custom_ids & character limits are valid.</div></div>`;
    return;
  }

  host.innerHTML = `
    <div class="lib-section-title" style="margin-top:0;">Validation Diagnostics (${rows.length})</div>
    ${rows.map((r, i) => `
      <div class="inspector-card" data-jump-issue="${i}" style="border-left:3px solid ${r.severity === "error" ? "var(--danger)" : "var(--warning)"};cursor:pointer;">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--studio-text-3);margin-bottom:3px;"><strong>${esc(r.scope)}</strong><code>${esc(r.path)}</code></div>
        <div style="font-size:12px;color:var(--studio-text-1);">${esc(r.message)}</div>
      </div>`).join("")}
  `;
  host.querySelectorAll("[data-jump-issue]").forEach((card) => {
    card.onclick = () => {
      const r = rows[Number(card.dataset.jumpIssue)];
      if (r.entityTab === "messages") store.state.project.activeMessageIndex = r.idx;
      else store.state.project.activeModalIndex = r.idx;
      store.setUI({ entityTab: r.entityTab, mobilePane: "builder" });
    };
  });
}
