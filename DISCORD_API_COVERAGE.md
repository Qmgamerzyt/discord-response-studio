# Official Discord API v10 Feature Coverage & Technical Limitations

This studio was designed directly from the official [Discord Developer Documentation](https://discord.com/developers/docs) and [Discord.js Documentation](https://discord.js.org/). No proprietary or non-existent Discord fields are invented.

---

## 1. Component Types Coverage (`ComponentType` 1–23)

| Type ID | Official Name | Category | Supported Context | Builder | Preview | Validator | Discord.js Export |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `1` | **Action Row** | Layout | Message (Deprecated in Modal) | ✅ | ✅ | ✅ | ✅ `ActionRowBuilder` |
| `2` | **Button** (Styles 1–6) | Interactive | Message (Action Row / Section) | ✅ | ✅ | ✅ | ✅ `ButtonBuilder` |
| `3` | **String Select** | Interactive | Message & Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `StringSelectMenuBuilder` |
| `4` | **Text Input** (Short/Paragraph) | Interactive | Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `TextInputBuilder` |
| `5` | **User Select** | Interactive | Message & Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `UserSelectMenuBuilder` |
| `6` | **Role Select** | Interactive | Message & Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `RoleSelectMenuBuilder` |
| `7` | **Mentionable Select** | Interactive | Message & Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `MentionableSelectMenuBuilder` |
| `8` | **Channel Select** | Interactive | Message & Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `ChannelSelectMenuBuilder` |
| `9` | **Section** | Layout V2 | Message (`IS_COMPONENTS_V2`) | ✅ | ✅ | ✅ | ✅ `SectionBuilder` |
| `10` | **Text Display** | Content V2 | Message (`IS_COMPONENTS_V2`) & Modal | ✅ | ✅ | ✅ | ✅ `TextDisplayBuilder` |
| `11` | **Thumbnail** | Content V2 | Message (`Section.accessory`) | ✅ | ✅ | ✅ | ✅ `ThumbnailBuilder` |
| `12` | **Media Gallery** | Content V2 | Message (`IS_COMPONENTS_V2`) | ✅ | ✅ | ✅ | ✅ `MediaGalleryBuilder` |
| `13` | **File** | Content V2 | Message (`attachment://` only) | ✅ | ✅ | ✅ | ✅ `FileBuilder` |
| `14` | **Separator** | Layout V2 | Message (`IS_COMPONENTS_V2`) | ✅ | ✅ | ✅ | ✅ `SeparatorBuilder` |
| `17` | **Container** | Layout V2 | Top-level Message (`IS_COMPONENTS_V2`) | ✅ | ✅ | ✅ | ✅ `ContainerBuilder` |
| `18` | **Label** | Modal Layout | Top-level Modal | ✅ | ✅ | ✅ | ✅ `LabelBuilder` |
| `19` | **File Upload** | Modal Interactive | Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `FileUploadBuilder` |
| `21` | **Radio Group** | Modal Interactive | Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `RadioGroupBuilder` |
| `22` | **Checkbox Group** | Modal Interactive | Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `CheckboxGroupBuilder` |
| `23` | **Checkbox** | Modal Interactive | Modal (`Label`) | ✅ | ✅ | ✅ | ✅ `CheckboxBuilder` |

*(Note: Type IDs 15, 16, and 20 are internal/unreleased Discord client types such as `ContentInventoryEntry` and are intentionally excluded from user-authored bot payloads per Discord's API docs.)*

---

## 2. Message Resources, Flags & Interaction Callbacks Coverage

- **Classic Message Fields**: `content` (≤2000 chars), `tts`, `embeds` (≤10 embeds, ≤25 fields/embed, ≤6000 combined chars), `poll` (question ≤300, ≤10 answers ≤55 chars, duration ≤768h, multiselect), `attachments` + binary `multipart/form-data` `files[n]`, `allowed_mentions` (`parse`, `users`, `roles`, `replied_user`), `message_reference` (Reply `0` & Forward Snapshot `1`), `sticker_ids` (≤3).
- **Message Flags**:
  - `SUPPRESS_EMBEDS` (`1 << 2` = `4`)
  - `EPHEMERAL` (`1 << 6` = `64`)
  - `SUPPRESS_NOTIFICATIONS` (`1 << 12` = `4096`)
  - `IS_VOICE_MESSAGE` (`1 << 13` = `8192`)
  - `IS_COMPONENTS_V2` (`1 << 15` = `32768`)
- **Interaction Callback Types (`InteractionCallbackType`)**:
  - `4` `CHANNEL_MESSAGE_WITH_SOURCE`
  - `5` `DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE`
  - `6` `DEFERRED_UPDATE_MESSAGE`
  - `7` `UPDATE_MESSAGE`
  - `8` `APPLICATION_COMMAND_AUTOCOMPLETE_RESULT`
  - `9` `MODAL`
  - `12` `LAUNCH_ACTIVITY`

---

## 3. Genuine Discord Platform Rules & Endpoint Limitations

1. **Components V2 Exclusivity (`IS_COMPONENTS_V2`)**:
   - Official Discord API rule: Setting `flags: 32768` (`IS_COMPONENTS_V2`) forbids `content`, `embeds`, `poll`, and `sticker_ids` in the same payload (Discord returns `400 Bad Request`).
   - Total components per V2 message (including nested children) cannot exceed **40**, and combined `Text Display` content cannot exceed **4000 characters**.
   - Once a message is sent with `IS_COMPONENTS_V2`, the flag cannot be removed when editing that message.

2. **Incoming Webhooks vs. Application-Owned Webhooks / Bots**:
   - Standard channel-created Incoming Webhooks require `?with_components=true` to render non-interactive V2 components (`Container`, `Text Display`, `Media Gallery`, `Separator`, `File`), and **cannot** render interactive components (`Button` styles 1–4, `Select Menu`s) unless the webhook was created by an OAuth2/Bot Application (`application_id != null`). Bot Token channel messages (`POST /channels/{id}/messages`) support all interactive components natively.

3. **Live Interaction Callback Tokens (`3s` / `15m` Lifecycle)**:
   - Discord only issues an `interaction_token` when a user actively clicks a component or invokes a command on your live Gateway/HTTP-Interactions bot. Initial callbacks (`POST /interactions/{id}/{token}/callback`) expire in **3 seconds**, and follow-up webhooks (`POST /webhooks/{app_id}/{token}`) expire in **15 minutes**.
   - **How Studio Handles This**: You can test complete multi-step Modal/Ephemeral/Update workflows interactively inside Studio's **Live Preview Play Mode**, export ready-to-run `discord.js` `interactionCreate` handlers, and test visual rendering in real Discord servers immediately via **Bot Channel Send** or **Webhook Execute**.

4. **Ephemeral Messages (`EPHEMERAL = 64`)**:
   - Discord only supports Ephemeral visibility on Interaction Callbacks and Interaction Follow-up messages. Regular `POST /channels/{channel.id}/messages` and standard Incoming Webhooks ignore or reject `EPHEMERAL`; Studio automatically strips the flag when compiling for `bot_channel` or `webhook` targets and displays a clear diagnostic warning.
