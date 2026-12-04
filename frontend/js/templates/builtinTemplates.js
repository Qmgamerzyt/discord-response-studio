import { uid } from "../utils/id.js";

export const BUILTIN_PRESETS = [
  {
    id: "preset_confirm_bar",
    name: "Confirm / Cancel Action Row",
    category: "Interactive",
    description: "Success Confirm + Danger Cancel buttons",
    component: {
      type: 1,
      components: [
        { type: 2, style: 3, label: "Confirm", emoji: "✅", custom_id: "action_confirm" },
        { type: 2, style: 4, label: "Cancel", emoji: "✖️", custom_id: "action_cancel" },
      ],
    },
  },
  {
    id: "preset_pagination_bar",
    name: "Pagination Controls Row",
    category: "Interactive",
    description: "First, Prev, Page Indicator, Next, Last buttons",
    component: {
      type: 1,
      components: [
        { type: 2, style: 2, label: "«", custom_id: "page_first" },
        { type: 2, style: 1, label: "Prev", emoji: "◀️", custom_id: "page_prev" },
        { type: 2, style: 2, label: "1 / 10", custom_id: "page_status", disabled: true },
        { type: 2, style: 1, label: "Next", emoji: "▶️", custom_id: "page_next" },
        { type: 2, style: 2, label: "»", custom_id: "page_last" },
      ],
    },
  },
  {
    id: "preset_v2_alert_card",
    name: "V2 Security Alert Container",
    category: "Layout V2",
    description: "Red-accented V2 Container with Section + Audit Button",
    component: {
      type: 17, accent_color: "#da373c", spoiler: false,
      components: [
        {
          type: 9,
          components: [
            { type: 10, content: "### 🚨 AutoMod Security Alert\nSuspicious raid pattern blocked in <#112233445566778899>." },
            { type: 10, content: "-# Triggered <t:1764860400:R> • Rule #4 (Invite Spam)" },
          ],
          accessory: { type: 2, style: 4, label: "Lockdown", emoji: "🔒", custom_id: "mod_lockdown" },
        },
      ],
    },
  },
  {
    id: "preset_modal_bug_severity",
    name: "Modal V2 Severity Radio Label",
    category: "Modal V2",
    description: "Label wrapping a 3-tier Radio Group for Modals",
    component: {
      type: 18, label: "Bug Severity", description: "How severely does this affect users?",
      component: {
        type: 21, custom_id: "bug_severity_radio", required: true,
        options: [
          { label: "Low — Cosmetic", value: "low", description: "Minor UI alignment or typo", default: true },
          { label: "Medium — Functional", value: "medium", description: "Feature workaround available" },
          { label: "Critical — Blocker", value: "critical", description: "Data loss or crash" },
        ],
      },
    },
  },
];

export function getQuickStarterTemplates() {
  return [
    {
      id: "tpl_v2_welcome",
      name: "Server Onboarding Hub (Components V2)",
      badge: "V2",
      description: "Modern V2 Container with Role Select, Rules Section & Verification Button.",
      build: () => ({
        id: uid("proj"),
        name: "Server Onboarding V2",
        description: "Components V2 Server Welcome & Role Picker",
        targetMode: "bot_channel",
        botProfile: { username: "Gatekeeper", avatarUrl: "", verified: true, roleColor: "#5865F2", channelName: "welcome" },
        activeMessageIndex: 0,
        activeModalIndex: 0,
        messages: [
          {
            _uid: uid("msg"), name: "Onboarding Panel", useComponentsV2: true, content: "", tts: false,
            flags: { suppressEmbeds: false, ephemeral: false, suppressNotifications: false, isVoiceMessage: false, isComponentsV2: true },
            embeds: [],
            components: [
              {
                _uid: uid("cont"), type: 17, accent_color: "#5865f2", spoiler: false,
                components: [
                  {
                    _uid: uid("sec"), type: 9,
                    components: [
                      { _uid: uid("t1"), type: 10, content: "# 👋 Welcome to Nebula Devs!\nPick your notification roles below and verify your account to unlock all channels." },
                      { _uid: uid("t2"), type: 10, content: "-# Member #12,480 • Read <#100000000000000001> before posting" },
                    ],
                    accessory: { _uid: uid("th"), type: 11, url: "https://cdn.discordapp.com/embed/avatars/1.png", description: "Server Crest", spoiler: false },
                  },
                  { _uid: uid("sep"), type: 14, divider: true, spacing: 1 },
                  { _uid: uid("r1"), type: 1, components: [{ _uid: uid("rs"), type: 6, custom_id: "onboard_roles", placeholder: "🏷️ Choose up to 3 ping roles...", min_values: 0, max_values: 3 }] },
                  {
                    _uid: uid("r2"), type: 1,
                    components: [
                      { _uid: uid("b1"), type: 2, style: 3, label: "Verify Account", emoji: "✅", custom_id: "verify_member" },
                      { _uid: uid("b2"), type: 2, style: 5, label: "Guidelines", emoji: "📖", url: "https://discord.com/guidelines" },
                    ],
                  },
                ],
              },
            ],
            poll: null, attachments: [], sticker_ids: [],
            allowed_mentions: { enabled: true, parse: [], users: [], roles: [], replied_user: false },
            message_reference: { enabled: false, type: 0, message_id: "" },
            webhook_options: { with_components: true, wait: true },
            interaction_options: { callback_type: 4, autocomplete_choices: [] },
          },
        ],
        modals: [], workflows: [],
      }),
    },
  ];
}
