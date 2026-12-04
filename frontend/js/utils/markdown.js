import { esc } from "./dom.js";

function formatDiscordTimestamp(unixSec, style = "f") {
  const d = new Date(Number(unixSec) * 1000);
  if (Number.isNaN(d.getTime())) return `<t:${unixSec}:${style}>`;
  switch (style) {
    case "t": return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    case "T": return d.toLocaleTimeString();
    case "d": return d.toLocaleDateString();
    case "D": return d.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" });
    case "F": return d.toLocaleString([], { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
    case "R": {
      const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
      const abs = Math.abs(diffSec);
      if (abs < 60) return diffSec >= 0 ? `in ${abs} seconds` : `${abs} seconds ago`;
      const mins = Math.round(abs / 60);
      if (mins < 60) return diffSec >= 0 ? `in ${mins} minutes` : `${mins} minutes ago`;
      const hrs = Math.round(mins / 60);
      if (hrs < 48) return diffSec >= 0 ? `in ${hrs} hours` : `${hrs} hours ago`;
      const days = Math.round(hrs / 24);
      return diffSec >= 0 ? `in ${days} days` : `${days} days ago`;
    }
    case "f":
    default:
      return d.toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
}

function renderInlineMarkdown(escapedLine) {
  const codeTokens = [];
  let s = escapedLine.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code class="dc-inline-code">${code}</code>`);
    return `@@CODE_${idx}@@`;
  });

  s = s.replace(/\[([^\]]+)\]\(&lt;(https?:\/\/[^\s&]+)&gt;\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  s = s.replace(/&lt;(a?):([A-Za-z0-9_]{2,32}):(\d{15,22})&gt;/g, (_, anim, name, id) => {
    const ext = anim === "a" ? "gif" : "webp";
    return `<img src="https://cdn.discordapp.com/emojis/${id}.${ext}?size=44" alt=":${name}:" title=":${name}:" style="width:1.3em;height:1.3em;vertical-align:-0.25em;display:inline-block;" />`;
  });

  s = s.replace(/&lt;t:(-?\d+)(?::([tTdDfFR]))?&gt;/g, (_, ts, st) => `<span class="dc-timestamp-pill">${esc(formatDiscordTimestamp(ts, st || "f"))}</span>`);
  s = s.replace(/&lt;@!?(\d{5,22})&gt;/g, (_, id) => `<span class="dc-mention">@User(${id.slice(-4)})</span>`);
  s = s.replace(/&lt;@&amp;(\d{5,22})&gt;/g, (_, id) => `<span class="dc-mention">@Role(${id.slice(-4)})</span>`);
  s = s.replace(/&lt;#(\d{5,22})&gt;/g, (_, id) => `<span class="dc-mention">#channel-${id.slice(-4)}</span>`);
  s = s.replace(/&lt;\/([a-z0-9_\-\s]+):(\d{5,22})&gt;/gi, (_, cmd) => `<span class="dc-mention">/${cmd}</span>`);
  s = s.replace(/(^|\s)(@everyone|@here)(?=\s|$|[.,!?])/g, '$1<span class="dc-mention">$2</span>');

  s = s.replace(/\|\|(.+?)\|\|/g, '<span class="dc-spoiler-inline" data-spoiler-inline="1" title="Click to reveal spoiler">$1</span>');
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__(.+?)__/g, "<u>$1</u>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/~~(.+?)~~/g, "<del>$1</del>");
  s = s.replace(/@@CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || "");
  return s;
}

export function renderDiscordMarkdown(rawText) {
  if (!rawText) return "";
  const text = String(rawText).replace(/\r\n/g, "\n");
  const blocks = [];
  const segmented = text.replace(/```(?:([a-zA-Z0-9_+-]+)\n)?([\s\S]*?)```/g, (_, _lang, code) => {
    const idx = blocks.length;
    blocks.push(`<pre class="dc-codeblock"><code>${esc(code.replace(/\n$/, ""))}</code></pre>`);
    return `@@FENCE_${idx}@@`;
  });

  const lines = segmented.split("\n");
  const htmlLines = [];
  let inList = false;

  for (const line of lines) {
    const fenceMatch = line.trim().match(/^@@FENCE_(\d+)@@$/);
    if (fenceMatch) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(blocks[Number(fenceMatch[1])] || "");
      continue;
    }
    const escaped = esc(line);
    if (/^###\s+(.+)/.test(escaped)) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(`<h3>${renderInlineMarkdown(escaped.replace(/^###\s+/, ""))}</h3>`);
    } else if (/^##\s+(.+)/.test(escaped)) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(`<h2>${renderInlineMarkdown(escaped.replace(/^##\s+/, ""))}</h2>`);
    } else if (/^#\s+(.+)/.test(escaped)) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(`<h1>${renderInlineMarkdown(escaped.replace(/^#\s+/, ""))}</h1>`);
    } else if (/^-#\s+(.+)/.test(escaped)) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(`<span class="dc-subtext">${renderInlineMarkdown(escaped.replace(/^-#\s+/, ""))}</span>`);
    } else if (/^&gt;\s?(.*)/.test(escaped)) {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(`<blockquote>${renderInlineMarkdown(escaped.replace(/^&gt;\s?/, ""))}</blockquote>`);
    } else if (/^\s*[-*]\s+(.+)/.test(escaped)) {
      if (!inList) { htmlLines.push("<ul>"); inList = true; }
      htmlLines.push(`<li>${renderInlineMarkdown(escaped.replace(/^\s*[-*]\s+/, ""))}</li>`);
    } else {
      if (inList) { htmlLines.push("</ul>"); inList = false; }
      htmlLines.push(escaped ? `<div>${renderInlineMarkdown(escaped)}</div>` : `<div style="height:6px;"></div>`);
    }
  }
  if (inList) htmlLines.push("</ul>");
  return `<div class="dc-markdown">${htmlLines.join("")}</div>`;
}

export function renderEmojiHtml(emojiInput) {
  if (!emojiInput) return "";
  if (typeof emojiInput === "string") {
    const trimmed = emojiInput.trim();
    if (!trimmed) return "";
    const m = trimmed.match(/^<(a?):([A-Za-z0-9_]{2,32}):(\d{15,22})>$/);
    if (m) {
      const ext = m[1] === "a" ? "gif" : "webp";
      return `<img src="https://cdn.discordapp.com/emojis/${m[3]}.${ext}?size=32" alt=":${esc(m[2])}:" style="width:16px;height:16px;vertical-align:middle;" />`;
    }
    return `<span>${esc(trimmed)}</span>`;
  }
  if (typeof emojiInput === "object") {
    if (emojiInput.id) {
      const ext = emojiInput.animated ? "gif" : "webp";
      return `<img src="https://cdn.discordapp.com/emojis/${esc(emojiInput.id)}.${ext}?size=32" alt="emoji" style="width:16px;height:16px;vertical-align:middle;" />`;
    }
    if (emojiInput.name) return `<span>${esc(emojiInput.name)}</span>`;
  }
  return "";
}
