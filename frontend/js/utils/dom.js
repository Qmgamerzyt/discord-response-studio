export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function showToast(message, kind = "info", durationMs = 3000) {
  const container = document.getElementById("studio-toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.2s";
    setTimeout(() => el.remove(), 220);
  }, durationMs);
}

export function openStudioModal(title, bodyHtml, onMount) {
  const backdrop = document.getElementById("studio-modal-backdrop");
  const card = document.getElementById("studio-modal-card");
  if (!backdrop || !card) return;
  card.innerHTML = `
    <div class="studio-modal-header">
      <strong style="font-size:15px;">${esc(title)}</strong>
      <button id="studio-modal-close-btn" class="icon-btn" aria-label="Close Modal">✕</button>
    </div>
    <div class="studio-modal-body">${bodyHtml}</div>
  `;
  backdrop.classList.remove("hidden");
  const closeBtn = document.getElementById("studio-modal-close-btn");
  if (closeBtn) closeBtn.onclick = closeStudioModal;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeStudioModal();
  };
  if (typeof onMount === "function") onMount(card);
}

export function closeStudioModal() {
  const backdrop = document.getElementById("studio-modal-backdrop");
  if (backdrop) backdrop.classList.add("hidden");
}

export async function copyTextToClipboard(text, label = "Copied to clipboard") {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label, "success");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(label, "success");
  }
}

export function downloadTextFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export function debounce(fn, wait = 220) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}
