import { esc } from "../utils/dom.js";
let _activeCleanup = null;

export function closeContextMenu() {
  const menu = document.getElementById("studio-context-menu");
  if (menu) menu.classList.add("hidden");
  if (_activeCleanup) { _activeCleanup(); _activeCleanup = null; }
}

export function openContextMenu(x, y, items) {
  closeContextMenu();
  const menu = document.getElementById("studio-context-menu");
  if (!menu) return;
  menu.innerHTML = items.map((it, idx) => it.separator ? `<div class="ctx-sep"></div>` : `
    <button class="ctx-item ${it.danger ? "danger" : ""}" data-ctx-idx="${idx}" ${it.disabled ? "disabled" : ""}>
      <span>${esc(it.label)}</span>
      ${it.shortcut ? `<span style="opacity:0.55;font-size:11px;">${esc(it.shortcut)}</span>` : ""}
    </button>
  `).join("");

  menu.classList.remove("hidden");
  const rect = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;

  menu.querySelectorAll("[data-ctx-idx]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const item = items[Number(btn.dataset.ctxIdx)];
      closeContextMenu();
      if (item && typeof item.action === "function") item.action();
    };
  });

  const onDocClick = () => closeContextMenu();
  const onEsc = (e) => { if (e.key === "Escape") closeContextMenu(); };
  setTimeout(() => {
    document.addEventListener("click", onDocClick, { once: true });
    document.addEventListener("keydown", onEsc);
  }, 10);
  _activeCleanup = () => {
    document.removeEventListener("click", onDocClick);
    document.removeEventListener("keydown", onEsc);
  };
}
