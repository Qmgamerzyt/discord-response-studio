// Official Discord API v10 Specifications & Metadata Catalog
export const COMPONENT_TYPES = {
  ACTION_ROW: 1, BUTTON: 2, STRING_SELECT: 3, TEXT_INPUT: 4,
  USER_SELECT: 5, ROLE_SELECT: 6, MENTIONABLE_SELECT: 7, CHANNEL_SELECT: 8,
  SECTION: 9, TEXT_DISPLAY: 10, THUMBNAIL: 11, MEDIA_GALLERY: 12,
  FILE: 13, SEPARATOR: 14, CONTAINER: 17, LABEL: 18,
  FILE_UPLOAD: 19, RADIO_GROUP: 21, CHECKBOX_GROUP: 22, CHECKBOX: 23,
};

export const COMPONENT_CATALOG = [
  { type: 17, name: "Container", icon: "📦", category: "Layout V2", v2Only: true, context: "message", desc: "Visually grouped card with optional left accent color & spoiler." },
  { type: 9, name: "Section", icon: "📐", category: "Layout V2", v2Only: true, context: "message", desc: "1–3 Markdown Text Displays paired with a Button or Thumbnail accessory." },
  { type: 14, name: "Separator", icon: "➖", category: "Layout V2", v2Only: true, context: "message", desc: "Vertical padding (Small/Large) and optional horizontal divider line." },
  { type: 1, name: "Action Row", icon: "🎛️", category: "Layout", v2Only: false, context: "message", desc: "Row holding up to 5 Buttons or 1 Select Menu." },

  { type: 10, name: "Text Display", icon: "📝", category: "Content V2", v2Only: true, context: "both", desc: "Rich Discord Markdown text block (usable in V2 Messages & Modals)." },
  { type: 12, name: "Media Gallery", icon: "🖼️", category: "Content V2", v2Only: true, context: "message", desc: "Responsive grid of 1–10 images/media with alt text & spoiler support." },
  { type: 11, name: "Thumbnail", icon: "🏞️", category: "Content V2", v2Only: true, context: "accessory", desc: "Compact image accessory inside a Section component." },
  { type: 13, name: "File", icon: "📎", category: "Content V2", v2Only: true, context: "message", desc: "Inline attachment file card (attachment://filename)." },

  { type: 2, name: "Button", icon: "🔘", category: "Interactive", v2Only: false, context: "message", desc: "Clickable button (Primary, Secondary, Success, Danger, Link, Premium SKU)." },
  { type: 3, name: "String Select", icon: "📋", category: "Interactive", v2Only: false, context: "both", desc: "Custom dropdown menu with up to 25 rich text/emoji options." },
  { type: 5, name: "User Select", icon: "👤", category: "Interactive", v2Only: false, context: "both", desc: "Auto-populated server user picker." },
  { type: 6, name: "Role Select", icon: "🏷️", category: "Interactive", v2Only: false, context: "both", desc: "Auto-populated server role picker." },
  { type: 7, name: "Mentionable Select", icon: "📣", category: "Interactive", v2Only: false, context: "both", desc: "Combined User & Role mentionable picker." },
  { type: 8, name: "Channel Select", icon: "#️⃣", category: "Interactive", v2Only: false, context: "both", desc: "Server channel picker filterable by channel types." },

  { type: 18, name: "Label (Modal Wrapper)", icon: "🏷️", category: "Modal V2", v2Only: false, context: "modal", desc: "Associates a label & description with any modal input/select/upload." },
  { type: 4, name: "Text Input", icon: "⌨️", category: "Modal V2", v2Only: false, context: "modal", desc: "Short single-line or Paragraph multi-line text field for Modals." },
  { type: 19, name: "File Upload", icon: "📤", category: "Modal V2", v2Only: false, context: "modal", desc: "Allows users to upload 1–10 files directly inside a Modal." },
  { type: 21, name: "Radio Group", icon: "🔘", category: "Modal V2", v2Only: false, context: "modal", desc: "Single-choice radio option list (2–10 options) inside a Modal Label." },
  { type: 22, name: "Checkbox Group", icon: "☑️", category: "Modal V2", v2Only: false, context: "modal", desc: "Multi-choice checkbox group (1–10 options) inside a Modal Label." },
  { type: 23, name: "Checkbox", icon: "✅", category: "Modal V2", v2Only: false, context: "modal", desc: "Single boolean yes/no checkbox inside a Modal Label." },
];

export const COMPONENT_BY_TYPE = Object.fromEntries(COMPONENT_CATALOG.map((c) => [c.type, c]));

export const BUTTON_STYLES = [
  { value: 1, name: "Primary (Blurple)", desc: "Requires custom_id" },
  { value: 2, name: "Secondary (Grey)", desc: "Requires custom_id" },
  { value: 3, name: "Success (Green)", desc: "Requires custom_id" },
  { value: 4, name: "Danger (Red)", desc: "Requires custom_id" },
  { value: 5, name: "Link (External URL)", desc: "Requires url; no interaction fired" },
  { value: 6, name: "Premium (Store SKU)", desc: "Requires sku_id; renders Store purchase button" },
];

export const CHANNEL_TYPES = [
  { value: 0, name: "Guild Text (0)" },
  { value: 2, name: "Guild Voice (2)" },
  { value: 4, name: "Category (4)" },
  { value: 5, name: "Announcement (5)" },
  { value: 10, name: "Announcement Thread (10)" },
  { value: 11, name: "Public Thread (11)" },
  { value: 12, name: "Private Thread (12)" },
  { value: 13, name: "Stage Voice (13)" },
  { value: 14, name: "Directory (14)" },
  { value: 15, name: "Guild Forum (15)" },
  { value: 16, name: "Guild Media (16)" },
];

export const CALLBACK_TYPES = [
  { value: 4, name: "4 — CHANNEL_MESSAGE_WITH_SOURCE (Immediate Reply)" },
  { value: 5, name: "5 — DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE ('Thinking...' State)" },
  { value: 6, name: "6 — DEFERRED_UPDATE_MESSAGE (Silent Component ACK)" },
  { value: 7, name: "7 — UPDATE_MESSAGE (Edit Component's Message In-Place)" },
  { value: 8, name: "8 — APPLICATION_COMMAND_AUTOCOMPLETE_RESULT (Choices)" },
  { value: 9, name: "9 — MODAL (Popup Form Dialog)" },
  { value: 12, name: "12 — LAUNCH_ACTIVITY (Launch Embedded App)" },
];

export const SELECT_TYPES_SET = new Set([3, 5, 6, 7, 8]);
export const V2_ONLY_TYPES_SET = new Set([9, 10, 11, 12, 13, 14, 17]);
export const CONTAINER_CHILD_TYPES_SET = new Set([1, 9, 10, 12, 13, 14]);
export const LABEL_CHILD_TYPES_SET = new Set([3, 4, 5, 6, 7, 8, 19, 21, 22, 23]);
