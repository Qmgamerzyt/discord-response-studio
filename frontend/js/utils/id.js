let _seq = 1;

export function uid(prefix = "el") {
  _seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${_seq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function freshCustomId(prefix = "comp") {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function cloneWithFreshIds(obj, regenerateCustomIds = true) {
  if (Array.isArray(obj)) {
    return obj.map((item) => cloneWithFreshIds(item, regenerateCustomIds));
  }
  if (obj && typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === "_uid") {
        out[k] = uid("clone");
      } else if (k === "custom_id" && regenerateCustomIds && typeof v === "string" && v.trim()) {
        const base = v.replace(/_[a-z0-9]{4}$/i, "").slice(0, 90);
        out[k] = `${base}_${Math.random().toString(36).slice(2, 6)}`;
      } else if (k === "id" && typeof v === "number") {
        continue;
      } else {
        out[k] = cloneWithFreshIds(v, regenerateCustomIds);
      }
    }
    if (!out._uid) out._uid = uid("node");
    return out;
  }
  return obj;
}

export function intToHexColor(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "string") {
    if (val.startsWith("#")) return val;
    const parsed = parseInt(val.replace(/^0x/i, ""), 16);
    if (!Number.isNaN(parsed)) return `#${parsed.toString(16).padStart(6, "0")}`;
    return "";
  }
  if (typeof val === "number") {
    return `#${Math.max(0, Math.min(0xffffff, val)).toString(16).padStart(6, "0")}`;
  }
  return "";
}
