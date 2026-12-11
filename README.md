# Ultimate Discord Message & Response Builder Studio

A complete, production-quality, localhost **Discord Bot Response & Interaction Designer** built on **FastAPI + SQLite + Fernet Credential Encryption** and a modular **ES2024 Visual Studio Frontend**.

Design, preview, validate, simulate, export, and send virtually every Discord API v10 message, **Components V2** layout, **Modal V2** form, **Rich Embed**, **Native Poll**, **Webhook**, and **Interaction Callback** workflow on both **Desktop (PC)** and **Mobile (Android/iOS)** browsers.

[![Discord](https://img.shields.io/badge/Discord-server-5865F2?logo=discord&logoColor=white)](https://discord.gg/RJX8XNt53h)

---

## Quick Start (Localhost & Mobile LAN)

### 1. Prerequisites
- **Python 3.10+** (tested on Python 3.12)

### 2. Install Dependencies
```bash
pip install -r requirements.txt
```

### 3. Start the Local Studio Server
```bash
python run.py
```
*(Or run `./start.sh` on macOS/Linux, or `start.bat` on Windows.)*

Once started, open:
- **Desktop Browser**: `http://localhost:8000`
- **Mobile Browser (Android / iOS on same Wi-Fi)**: `http://<YOUR_LAN_IP>:8000` (printed automatically in the terminal on startup)
- **Interactive OpenAPI Docs**: `http://localhost:8000/docs`

---

## Key Studio Capabilities

### 1. Complete Discord API v10 & Components V2 Visual Builder
- **Components V2 (`IS_COMPONENTS_V2 = 1 << 15`)**:
  - `Container` (`type: 17`) with customizable RGB `accent_color` and `spoiler` blur
  - `Section` (`type: 9`) pairing 1–3 Markdown `Text Display` blocks with a `Button` (`type: 2`) or `Thumbnail` (`type: 11`) accessory
  - `Text Display` (`type: 10`) with full Discord Markdown (`# H1`–`### H3`, `-# subtext`, masked links, code blocks, spoilers, timestamps `<t:...:R>`, mentions, custom emojis)
  - `Media Gallery` (`type: 12`) with 1–10 items, alt-text `ALT` badges, and per-item spoilers
  - `File` (`type: 13`) inline `attachment://` file cards
  - `Separator` (`type: 14`) with Small/Large spacing and optional divider line
  - **One-Click Classic → Components V2 Converter**
- **Interactive Message Components**:
  - `Action Row` (`type: 1`)
  - `Button` (`type: 2`) — all 6 official styles: Primary (`1`), Secondary (`2`), Success (`3`), Danger (`4`), Link (`5`), and Monetization Store Premium SKU (`6`)
  - All 5 Select Menus: `String Select` (`3`), `User Select` (`5`), `Role Select` (`6`), `Mentionable Select` (`7`), and `Channel Select` (`8`) with `channel_types` filtering
- **Modal V2 Popup Designer (`InteractionCallbackType.MODAL = 9`)**:
  - `Label` (`type: 18`) with `label` + `description` wrapping:
    - `Text Input` (`type: 4` — Short & Paragraph)
    - `String / User / Role / Mentionable / Channel Select` (`types 3, 5, 6, 7, 8`)
    - `File Upload` (`type: 19` with `min_values`, `max_values`, `file_types`)
    - `Radio Group` (`type: 21`)
    - `Checkbox Group` (`type: 22`)
    - `Checkbox` (`type: 23`)
  - Top-level `Text Display` (`type: 10`) inside Modals
- **Classic Message Features**:
  - Multi-Embeds (up to 10 rich embeds, 25 inline/block fields per embed, 6000-character combined budget validation)
  - Native Discord Polls (`poll` object with emoji answers, 1–768h duration, single/multi-select)
  - Local binary File Uploads (`multipart/form-data` `files[n]` + `payload_json`) and `attachment://` references
  - `allowed_mentions` granular ping safety controls
  - `message_reference` Standard Replies (`type: 0`) and Forwarded Message Snapshots (`type: 1`)
  - Server `sticker_ids`, `tts`, `@silent` (`SUPPRESS_NOTIFICATIONS`), `SUPPRESS_EMBEDS`, and `EPHEMERAL` (`1 << 6`)

### 2. Live PC & Mobile Discord Preview + Interactive Simulator
- Instant toggle between **Desktop Discord Frame** and **Mobile Discord Frame**
- 4 Discord client themes: **Dark (Ash)**, **Slate**, **Midnight (AMOLED)**, and **Light**
- **Interactive Play Mode**: Click buttons, open dropdown selects, vote on polls, reveal spoilers, trigger `/slash` commands, test live Modal V2 overlays, and inspect simulated `MESSAGE_COMPONENT` / `MODAL_SUBMIT` events!

### 3. Multi-Format Export & Secure Local Sending
- **Export**: Exact endpoint-tailored Discord API JSON, **Discord.js v14/v15 Builders** code (including `ContainerBuilder`, `SectionBuilder`, `LabelBuilder`, `FileUploadBuilder`, `RadioGroupBuilder`, `CheckboxGroupBuilder`, `ModalBuilder`, and `interactionCreate` workflow router), **Python (`httpx`)**, **cURL**, and sanitized `.studio.json` project bundles.
- **Zero-Exposure Encrypted Vault**: Bot tokens and Webhook URLs are encrypted at rest in `.studio_data/` using `cryptography.fernet.Fernet` (`0600` local key). Secrets are never returned to frontend JS, logs, or exported projects.
- **Direct Sending, Editing & Server Discovery**: Send and edit real messages via Webhook (including Forum `thread_name` / `thread_id` and `?with_components=true`) or Bot Token (with live Guild & Channel picker).

---

## Project Architecture

```text
discord-response-studio/
├── run.py                              # Localhost + LAN launcher
├── requirements.txt                    # Python dependencies
├── DISCORD_API_COVERAGE.md             # Official Discord API v10 coverage & limitations
├── backend/
│   ├── main.py                         # FastAPI app, static mount & health route
│   ├── config.py                       # Environment & paths configuration
│   ├── deps.py                         # Dependency injection singletons
│   ├── storage/
│   │   ├── crypto.py                   # Fernet credential encryption & secret masking
│   │   └── database.py                 # SQLite CRUD for projects, presets, vault & send history
│   ├── discord_api/
│   │   ├── constants.py                # Official ComponentType (1–23), Flags, CallbackTypes & Limits
│   │   ├── compiler.py                 # Endpoint-specific Discord API v10 JSON payload compiler
│   │   ├── validator.py                # Full Discord API v10 rule & character/component limit validator
│   │   ├── exporter.py                 # Discord.js v14/v15, Python HTTPX & cURL code generators
│   │   └── client.py                   # Async HTTPX Discord REST client + multipart uploads & rate limits
│   └── routes/                         # Modular API routers (projects, templates, compile, credentials, discord_send)
├── frontend/
│   ├── index.html                      # Studio responsive shell
│   ├── styles/                         # Modular CSS (variables, layout, components, discord-preview)
│   └── js/                             # Modular ES2024 frontend (config, state, utils, components, editors, preview, export, projects, templates)
├── examples/                           # Pre-built V2, Multi-Embed & Poll example projects
└── tests/                              # Automated pytest suite for validator, compiler, API & vault security
```
