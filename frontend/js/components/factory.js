import { COMPONENT_TYPES } from "../config/discordSpecs.js";
import { uid, freshCustomId, intToHexColor } from "../utils/id.js";

export function createComponent(type) {
  const t = Number(type);
  switch (t) {
    case COMPONENT_TYPES.ACTION_ROW:
      return { _uid: uid("row"), type: 1, components: [createComponent(COMPONENT_TYPES.BUTTON)] };
    case COMPONENT_TYPES.BUTTON:
      return { _uid: uid("btn"), type: 2, style: 1, label: "Click Me", emoji: "✨", custom_id: freshCustomId("btn"), url: "", sku_id: "", disabled: false };
    case COMPONENT_TYPES.STRING_SELECT:
      return {
        _uid: uid("ssel"), type: 3, custom_id: freshCustomId("select"), placeholder: "Choose an option...",
        min_values: 1, max_values: 1, required: true, disabled: false,
        options: [
          { _uid: uid("opt"), label: "Option One", value: "option_1", description: "First choice description", emoji: "1️⃣", default: false },
          { _uid: uid("opt"), label: "Option Two", value: "option_2", description: "Second choice description", emoji: "2️⃣", default: false },
        ],
      };
    case COMPONENT_TYPES.TEXT_INPUT:
      return { _uid: uid("tinp"), type: 4, custom_id: freshCustomId("input"), style: 1, min_length: 0, max_length: 1000, required: true, value: "", placeholder: "Enter text here..." };
    case COMPONENT_TYPES.USER_SELECT:
      return { _uid: uid("usel"), type: 5, custom_id: freshCustomId("user_sel"), placeholder: "Select user(s)...", min_values: 1, max_values: 1, required: true, disabled: false, default_values: [] };
    case COMPONENT_TYPES.ROLE_SELECT:
      return { _uid: uid("rsel"), type: 6, custom_id: freshCustomId("role_sel"), placeholder: "Select role(s)...", min_values: 1, max_values: 1, required: true, disabled: false, default_values: [] };
    case COMPONENT_TYPES.MENTIONABLE_SELECT:
      return { _uid: uid("msel"), type: 7, custom_id: freshCustomId("mention_sel"), placeholder: "Select user or role...", min_values: 1, max_values: 1, required: true, disabled: false, default_values: [] };
    case COMPONENT_TYPES.CHANNEL_SELECT:
      return { _uid: uid("csel"), type: 8, custom_id: freshCustomId("chan_sel"), placeholder: "Select channel...", channel_types: [0], min_values: 1, max_values: 1, required: true, disabled: false, default_values: [] };
    case COMPONENT_TYPES.SECTION:
      return {
        _uid: uid("sec"), type: 9,
        components: [{ _uid: uid("txt"), type: 10, content: "### Section Heading\nPair rich markdown text alongside a contextual Button or Thumbnail." }],
        accessory: { _uid: uid("btn"), type: 2, style: 2, label: "Action", emoji: "⚡", custom_id: freshCustomId("sec_btn"), disabled: false },
      };
    case COMPONENT_TYPES.TEXT_DISPLAY:
      return { _uid: uid("txt"), type: 10, content: "**Markdown Text Display** — Supports headings, `code`, links, timestamps <t:1764860400:R>, and mentions!" };
    case COMPONENT_TYPES.THUMBNAIL:
      return { _uid: uid("thumb"), type: 11, url: "https://cdn.discordapp.com/embed/avatars/0.png", description: "Thumbnail image", spoiler: false };
    case COMPONENT_TYPES.MEDIA_GALLERY:
      return {
        _uid: uid("gal"), type: 12,
        items: [
          { _uid: uid("gitem"), url: "https://cdn.discordapp.com/embed/avatars/1.png", description: "Gallery Image 1", spoiler: false },
          { _uid: uid("gitem"), url: "https://cdn.discordapp.com/embed/avatars/2.png", description: "Gallery Image 2", spoiler: false },
        ],
      };
    case COMPONENT_TYPES.FILE:
      return { _uid: uid("filec"), type: 13, url: "attachment://report.pdf", spoiler: false };
    case COMPONENT_TYPES.SEPARATOR:
      return { _uid: uid("sep"), type: 14, divider: true, spacing: 1 };
    case COMPONENT_TYPES.CONTAINER:
      return {
        _uid: uid("cont"), type: 17, accent_color: "#5865f2", spoiler: false,
        components: [
          { _uid: uid("txt"), type: 10, content: "## 📦 Container Card\nGroup Sections, Text Displays, Galleries, Files, Separators, and Action Rows together." },
          { _uid: uid("sep"), type: 14, divider: true, spacing: 1 },
          createComponent(COMPONENT_TYPES.ACTION_ROW),
        ],
      };
    case COMPONENT_TYPES.LABEL:
      return { _uid: uid("lbl"), type: 18, label: "Your Response", description: "Provide a concise answer below.", component: createComponent(COMPONENT_TYPES.TEXT_INPUT) };
    case COMPONENT_TYPES.FILE_UPLOAD:
      return { _uid: uid("fup"), type: 19, custom_id: freshCustomId("upload"), min_values: 1, max_values: 3, file_types: ["image", ".pdf"], required: true };
    case COMPONENT_TYPES.RADIO_GROUP:
      return {
        _uid: uid("rad"), type: 21, custom_id: freshCustomId("radio"), required: true,
        options: [
          { _uid: uid("ropt"), label: "Standard Tier", value: "standard", description: "Default processing speed", default: true },
          { _uid: uid("ropt"), label: "Priority Tier", value: "priority", description: "Expedited review queue", default: false },
        ],
      };
    case COMPONENT_TYPES.CHECKBOX_GROUP:
      return {
        _uid: uid("chkg"), type: 22, custom_id: freshCustomId("checks"), min_values: 1, max_values: 2, required: true,
        options: [
          { _uid: uid("copt"), label: "API Updates", value: "api_updates", description: "Receive breaking-change alerts", default: true },
          { _uid: uid("copt"), label: "Security Advisories", value: "security", description: "Critical CVE notifications", default: false },
        ],
      };
    case COMPONENT_TYPES.CHECKBOX:
      return { _uid: uid("chk"), type: 23, custom_id: freshCustomId("agree_checkbox"), default: false };
    default:
      return { _uid: uid("txt"), type: 10, content: "New component" };
  }
}

export function createEmbed() {
  return {
    _uid: uid("emb"),
    title: "Rich Embed Title",
    url: "",
    description: "Design rich embeds with full Markdown, inline fields, author headers, thumbnails, banners, and footers.",
    color: "#5865f2",
    timestamp: new Date().toISOString(),
    author: { name: "Astra Bot", url: "", icon_url: "" },
    thumbnail: { url: "" },
    image: { url: "" },
    footer: { text: "Powered by Discord Response Studio", icon_url: "" },
    fields: [
      { _uid: uid("fld"), name: "Status", value: "🟢 Operational", inline: true },
      { _uid: uid("fld"), name: "Latency", value: "`18ms`", inline: true },
    ],
  };
}

export function createPoll() {
  return {
    enabled: true,
    question: "What should our community build next?",
    duration: 24,
    allow_multiselect: false,
    layout_type: 1,
    answers: [
      { _uid: uid("pa"), text: "Tournament System", emoji: "🏆" },
      { _uid: uid("pa"), text: "Custom Leveling Cards", emoji: "🎨" },
      { _uid: uid("pa"), text: "Voice Channel Quests", emoji: "🎙️" },
    ],
  };
}

export function createAttachment(idx = 0, filename = "report.pdf") {
  return { _uid: uid("att"), id: idx, filename, description: "", spoiler: false, content_type: "application/octet-stream", size: 42800, dataUrl: "", duration_secs: "", waveform: "" };
}

export function createMessage(name = "Main Response", v2 = false) {
  if (v2) {
    return {
      _uid: uid("msg"), name, useComponentsV2: true, content: "", tts: false,
      flags: { suppressEmbeds: false, ephemeral: false, suppressNotifications: false, isVoiceMessage: false, isComponentsV2: true },
      embeds: [], components: [createComponent(COMPONENT_TYPES.CONTAINER)], poll: null, attachments: [], sticker_ids: [],
      allowed_mentions: { enabled: true, parse: ["users"], users: [], roles: [], replied_user: false },
      message_reference: { enabled: false, type: 0, message_id: "", channel_id: "", guild_id: "", fail_if_not_exists: true, preview_author: "User", preview_content: "/command" },
      webhook_options: { username: "", avatar_url: "", thread_id: "", thread_name: "", applied_tags: [], with_components: true, wait: true },
      interaction_options: { callback_type: 4, autocomplete_choices: [] },
    };
  }
  return {
    _uid: uid("msg"), name, useComponentsV2: false,
    content: "👋 **Hello from Discord Response Studio!** Customize this message or switch to **Components V2** for next-gen layouts.",
    tts: false,
    flags: { suppressEmbeds: false, ephemeral: false, suppressNotifications: false, isVoiceMessage: false, isComponentsV2: false },
    embeds: [createEmbed()], components: [createComponent(COMPONENT_TYPES.ACTION_ROW)], poll: null, attachments: [], sticker_ids: [],
    allowed_mentions: { enabled: true, parse: ["users"], users: [], roles: [], replied_user: false },
    message_reference: { enabled: false, type: 0, message_id: "", channel_id: "", guild_id: "", fail_if_not_exists: true, preview_author: "User", preview_content: "/help" },
    webhook_options: { username: "", avatar_url: "", thread_id: "", thread_name: "", applied_tags: [], with_components: true, wait: true },
    interaction_options: { callback_type: 4, autocomplete_choices: [] },
  };
}

export function createModal(name = "Feedback Modal") {
  return {
    _uid: uid("modal"), name, custom_id: freshCustomId("modal"), title: "Submit Feedback",
    components: [
      { _uid: uid("txt"), type: 10, content: "-# Your feedback helps us improve our bot experience." },
      createComponent(COMPONENT_TYPES.LABEL),
    ],
  };
}

export function createWorkflow(targetMessageUid = "", targetModalUid = "") {
  return {
    _uid: uid("wf"), name: "Component Interaction Handler", triggerType: "button", triggerId: "btn_example",
    callbackType: targetModalUid ? 9 : 4, targetMessageUid, targetModalUid, ephemeral: true, deferDelayMs: 600,
    followupMessageUids: [], autocompleteChoices: [{ name: "Option Alpha", value: "alpha" }], notes: "",
  };
}

export function convertMessageToV2(msg) {
  const next = JSON.parse(JSON.stringify(msg));
  const v2Comps = [];
  if (next.content && next.content.trim()) {
    v2Comps.push({ _uid: uid("txt"), type: 10, content: next.content });
  }
  for (const emb of next.embeds || []) {
    const cChildren = [];
    const lines = [];
    if (emb.author?.name) lines.push(`-# ${emb.author.name}`);
    if (emb.title) lines.push(emb.url ? `### [${emb.title}](${emb.url})` : `### ${emb.title}`);
    if (emb.description) lines.push(emb.description);
    for (const f of emb.fields || []) lines.push(`**${f.name}**\n${f.value}`);
    const textBody = lines.join("\n\n").trim() || "Container Content";

    if (emb.thumbnail?.url) {
      cChildren.push({
        _uid: uid("sec"), type: 9,
        components: [{ _uid: uid("txt"), type: 10, content: textBody.slice(0, 3800) }],
        accessory: { _uid: uid("thumb"), type: 11, url: emb.thumbnail.url, description: emb.title || "Thumbnail", spoiler: false },
      });
    } else {
      cChildren.push({ _uid: uid("txt"), type: 10, content: textBody.slice(0, 3800) });
    }
    if (emb.image?.url) {
      cChildren.push({ _uid: uid("gal"), type: 12, items: [{ _uid: uid("gitem"), url: emb.image.url, description: emb.title || "", spoiler: false }] });
    }
    if (emb.footer?.text) {
      cChildren.push({ _uid: uid("sep"), type: 14, divider: true, spacing: 1 });
      cChildren.push({ _uid: uid("txt"), type: 10, content: `-# ${emb.footer.text}` });
    }
    v2Comps.push({ _uid: uid("cont"), type: 17, accent_color: emb.color || "#5865f2", spoiler: false, components: cChildren });
  }
  for (const existingComp of next.components || []) v2Comps.push(existingComp);
  if (v2Comps.length === 0) v2Comps.push(createComponent(COMPONENT_TYPES.CONTAINER));

  next.useComponentsV2 = true;
  next.flags = { ...(next.flags || {}), isComponentsV2: true };
  next.content = "";
  next.embeds = [];
  next.poll = null;
  next.sticker_ids = [];
  next.components = v2Comps;
  return next;
}

function hydrateRawComponent(raw) {
  const c = { ...raw, _uid: uid("c") };
  if (c.accent_color !== undefined && c.accent_color !== null) c.accent_color = intToHexColor(c.accent_color);
  if (c.media?.url && !c.url) c.url = c.media.url;
  if (c.file?.url && !c.url) c.url = c.file.url;
  if (Array.isArray(c.items)) c.items = c.items.map((it) => ({ ...it, _uid: uid("gi"), url: it.url || it.media?.url || "" }));
  if (Array.isArray(c.options)) c.options = c.options.map((op) => ({ ...op, _uid: uid("op") }));
  if (Array.isArray(c.components)) c.components = c.components.map(hydrateRawComponent);
  if (c.accessory) c.accessory = hydrateRawComponent(c.accessory);
  if (c.component) c.component = hydrateRawComponent(c.component);
  return c;
}

export function importRawDiscordPayload(rawObj) {
  if (Array.isArray(rawObj.messages) && rawObj.botProfile) return { kind: "project", project: rawObj };
  const inner = rawObj.type === 9 && rawObj.data ? rawObj.data : rawObj;
  if (rawObj.type === 9 || (inner.title && inner.custom_id && Array.isArray(inner.components))) {
    return {
      kind: "modal",
      modal: {
        _uid: uid("modal"), name: inner.title || "Imported Modal",
        custom_id: inner.custom_id || freshCustomId("modal"),
        title: inner.title || "Modal",
        components: (inner.components || []).map(hydrateRawComponent),
      },
    };
  }
  const msgData = (rawObj.type === 4 || rawObj.type === 7) && rawObj.data ? rawObj.data : rawObj;
  const flagsInt = Number(msgData.flags || 0);
  const isV2 = Boolean(flagsInt & (1 << 15));
  const msg = createMessage("Imported Message", isV2);
  msg.content = msgData.content || "";
  msg.tts = Boolean(msgData.tts);
  msg.useComponentsV2 = isV2;
  msg.flags = {
    suppressEmbeds: Boolean(flagsInt & (1 << 2)),
    ephemeral: Boolean(flagsInt & (1 << 6)),
    suppressNotifications: Boolean(flagsInt & (1 << 12)),
    isVoiceMessage: Boolean(flagsInt & (1 << 13)),
    isComponentsV2: isV2,
  };
  msg.embeds = (msgData.embeds || []).map((e) => ({
    _uid: uid("emb"), title: e.title || "", url: e.url || "", description: e.description || "",
    color: intToHexColor(e.color) || "#5865f2", timestamp: e.timestamp || "",
    author: { name: e.author?.name || "", url: e.author?.url || "", icon_url: e.author?.icon_url || "" },
    thumbnail: { url: e.thumbnail?.url || "" }, image: { url: e.image?.url || "" },
    footer: { text: e.footer?.text || "", icon_url: e.footer?.icon_url || "" },
    fields: (e.fields || []).map((f) => ({ _uid: uid("fld"), name: f.name || "", value: f.value || "", inline: Boolean(f.inline) })),
  }));
  msg.components = (msgData.components || []).map(hydrateRawComponent);
  if (msgData.poll) {
    msg.poll = {
      enabled: true, question: msgData.poll.question?.text || "", duration: msgData.poll.duration || 24,
      allow_multiselect: Boolean(msgData.poll.allow_multiselect), layout_type: msgData.poll.layout_type || 1,
      answers: (msgData.poll.answers || []).map((a) => ({ _uid: uid("pa"), text: a.poll_media?.text || a.text || "", emoji: a.poll_media?.emoji || a.emoji || "" })),
    };
  }
  return { kind: "message", message: msg };
}
