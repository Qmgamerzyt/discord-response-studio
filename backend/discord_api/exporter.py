"""Exports Studio designs into Discord.js v14/v15 Builders code, Python HTTPX code, and cURL."""
from __future__ import annotations

import json
from typing import Any

from backend.discord_api.compiler import compile_emoji, parse_color_int
from backend.discord_api.constants import (
    ButtonStyle,
    ComponentType,
    InteractionCallbackType,
    SeparatorSpacingSize,
    TextInputStyle,
)
from backend.discord_api.safe import coerce_int

BUTTON_STYLE_DJS = {
    ButtonStyle.PRIMARY: "ButtonStyle.Primary",
    ButtonStyle.SECONDARY: "ButtonStyle.Secondary",
    ButtonStyle.SUCCESS: "ButtonStyle.Success",
    ButtonStyle.DANGER: "ButtonStyle.Danger",
    ButtonStyle.LINK: "ButtonStyle.Link",
    ButtonStyle.PREMIUM: "ButtonStyle.Premium",
}

TEXT_INPUT_STYLE_DJS = {
    TextInputStyle.SHORT: "TextInputStyle.Short",
    TextInputStyle.PARAGRAPH: "TextInputStyle.Paragraph",
}


def _js_str(val: Any) -> str:
    return json.dumps(str(val if val is not None else ""), ensure_ascii=False)


def _djs_component_expr(comp: dict[str, Any], imports: set[str], indent: int = 2) -> str:
    pad = " " * indent
    if not isinstance(comp, dict):
        return json.dumps({}, ensure_ascii=False)
    ctype = coerce_int(comp.get("type"))

    if ctype == ComponentType.BUTTON:
        imports.update(["ButtonBuilder", "ButtonStyle"])
        style = coerce_int(comp.get("style"), 1)
        parts = [f"new ButtonBuilder().setStyle({BUTTON_STYLE_DJS.get(style, 'ButtonStyle.Primary')})"]
        em_obj = compile_emoji(comp.get("emoji"))
        if style == ButtonStyle.PREMIUM:
            if comp.get("sku_id"):
                parts.append(f".setSKUId({_js_str(comp['sku_id'])})")
        elif style == ButtonStyle.LINK:
            if comp.get("label"):
                parts.append(f".setLabel({_js_str(comp['label'])})")
            if comp.get("url"):
                parts.append(f".setURL({_js_str(comp['url'])})")
            if em_obj:
                parts.append(f".setEmoji({json.dumps(em_obj, ensure_ascii=False)})")
        else:
            if comp.get("custom_id"):
                parts.append(f".setCustomId({_js_str(comp['custom_id'])})")
            if comp.get("label"):
                parts.append(f".setLabel({_js_str(comp['label'])})")
            if em_obj:
                parts.append(f".setEmoji({json.dumps(em_obj, ensure_ascii=False)})")
        if comp.get("disabled"):
            parts.append(".setDisabled(true)")
        return "".join(parts)

    if ctype == ComponentType.STRING_SELECT:
        imports.update(["StringSelectMenuBuilder", "StringSelectMenuOptionBuilder"])
        lines = [f"new StringSelectMenuBuilder().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if comp.get("placeholder"):
            lines.append(f".setPlaceholder({_js_str(comp['placeholder'])})")
        if comp.get("min_values") not in (None, ""):
            lines.append(f".setMinValues({coerce_int(comp['min_values'])})")
        if comp.get("max_values") not in (None, ""):
            lines.append(f".setMaxValues({coerce_int(comp['max_values'], 1)})")
        if comp.get("disabled"):
            lines.append(".setDisabled(true)")
        if "required" in comp and comp["required"] is not None:
            lines.append(f".setRequired({'true' if comp['required'] else 'false'})")
        opt_exprs = []
        for opt in comp.get("options") or []:
            op = [f"new StringSelectMenuOptionBuilder().setLabel({_js_str(opt.get('label', ''))}).setValue({_js_str(opt.get('value', ''))})"]
            if opt.get("description"):
                op.append(f".setDescription({_js_str(opt['description'])})")
            em_obj = compile_emoji(opt.get("emoji"))
            if em_obj:
                op.append(f".setEmoji({json.dumps(em_obj, ensure_ascii=False)})")
            if opt.get("default"):
                op.append(".setDefault(true)")
            opt_exprs.append("".join(op))
        if opt_exprs:
            joined = f",\n{pad}  ".join(opt_exprs)
            lines.append(f".addOptions(\n{pad}  {joined}\n{pad})")
        return "".join(lines)

    select_builder_map = {
        ComponentType.USER_SELECT: "UserSelectMenuBuilder",
        ComponentType.ROLE_SELECT: "RoleSelectMenuBuilder",
        ComponentType.MENTIONABLE_SELECT: "MentionableSelectMenuBuilder",
        ComponentType.CHANNEL_SELECT: "ChannelSelectMenuBuilder",
    }
    if ctype in select_builder_map:
        bname = select_builder_map[ctype]
        imports.add(bname)
        parts = [f"new {bname}().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if comp.get("placeholder"):
            parts.append(f".setPlaceholder({_js_str(comp['placeholder'])})")
        if comp.get("min_values") not in (None, ""):
            parts.append(f".setMinValues({coerce_int(comp['min_values'])})")
        if comp.get("max_values") not in (None, ""):
            parts.append(f".setMaxValues({coerce_int(comp['max_values'], 1)})")
        if ctype == ComponentType.CHANNEL_SELECT and comp.get("channel_types"):
            parts.append(f".setChannelTypes({', '.join(str(coerce_int(x)) for x in comp['channel_types'] if isinstance(x, (int, float, str)))})")
        if comp.get("disabled"):
            parts.append(".setDisabled(true)")
        if "required" in comp and comp["required"] is not None:
            parts.append(f".setRequired({'true' if comp['required'] else 'false'})")
        return "".join(parts)

    if ctype == ComponentType.ACTION_ROW:
        imports.add("ActionRowBuilder")
        children = [_djs_component_expr(c, imports, indent + 2) for c in (comp.get("components") or [])]
        return f"new ActionRowBuilder().addComponents(\n{pad}  {f',\\n{pad}  '.join(children)}\n{pad})"

    if ctype == ComponentType.TEXT_DISPLAY:
        imports.add("TextDisplayBuilder")
        return f"new TextDisplayBuilder().setContent({_js_str(comp.get('content', ''))})"

    if ctype == ComponentType.THUMBNAIL:
        imports.add("ThumbnailBuilder")
        url = comp.get("url") or (comp.get("media") or {}).get("url") or ""
        parts = [f"new ThumbnailBuilder().setURL({_js_str(url)})"]
        if comp.get("description"):
            parts.append(f".setDescription({_js_str(comp['description'])})")
        if comp.get("spoiler"):
            parts.append(".setSpoiler(true)")
        return "".join(parts)

    if ctype == ComponentType.SECTION:
        imports.add("SectionBuilder")
        parts = ["new SectionBuilder()"]
        texts = [_djs_component_expr(c, imports, indent + 2) for c in (comp.get("components") or [])]
        if texts:
            parts.append(f".addTextDisplayComponents({', '.join(texts)})")
        acc = comp.get("accessory")
        if isinstance(acc, dict):
            acc_expr = _djs_component_expr(acc, imports, indent + 2)
            parts.append(f".{'setButtonAccessory' if coerce_int(acc.get('type')) == ComponentType.BUTTON else 'setThumbnailAccessory'}({acc_expr})")
        return "".join(parts)

    if ctype == ComponentType.MEDIA_GALLERY:
        imports.update(["MediaGalleryBuilder", "MediaGalleryItemBuilder"])
        item_exprs = []
        for it in comp.get("items") or []:
            url = it.get("url") or (it.get("media") or {}).get("url") or ""
            ip = [f"new MediaGalleryItemBuilder().setURL({_js_str(url)})"]
            if it.get("description"):
                ip.append(f".setDescription({_js_str(it['description'])})")
            if it.get("spoiler"):
                ip.append(".setSpoiler(true)")
            item_exprs.append("".join(ip))
        return f"new MediaGalleryBuilder().addItems(\n{pad}  {f',\\n{pad}  '.join(item_exprs)}\n{pad})"

    if ctype == ComponentType.FILE:
        imports.add("FileBuilder")
        url = comp.get("url") or (comp.get("file") or {}).get("url") or ""
        parts = [f"new FileBuilder().setURL({_js_str(url)})"]
        if comp.get("spoiler"):
            parts.append(".setSpoiler(true)")
        return "".join(parts)

    if ctype == ComponentType.SEPARATOR:
        imports.update(["SeparatorBuilder", "SeparatorSpacingSize"])
        div = "true" if comp.get("divider", True) else "false"
        sp = "SeparatorSpacingSize.Large" if coerce_int(comp.get("spacing"), 1) == SeparatorSpacingSize.LARGE else "SeparatorSpacingSize.Small"
        return f"new SeparatorBuilder().setDivider({div}).setSpacing({sp})"

    if ctype == ComponentType.CONTAINER:
        imports.add("ContainerBuilder")
        parts = ["new ContainerBuilder()"]
        c_int = parse_color_int(comp.get("accent_color"))
        if c_int is not None:
            parts.append(f".setAccentColor(0x{c_int:06X})")
        if comp.get("spoiler"):
            parts.append(".setSpoiler(true)")
        method_map = {
            ComponentType.TEXT_DISPLAY: "addTextDisplayComponents",
            ComponentType.SECTION: "addSectionComponents",
            ComponentType.ACTION_ROW: "addActionRowComponents",
            ComponentType.MEDIA_GALLERY: "addMediaGalleryComponents",
            ComponentType.FILE: "addFileComponents",
            ComponentType.SEPARATOR: "addSeparatorComponents",
        }
        for ch in comp.get("components") or []:
            mname = method_map.get(coerce_int(ch.get("type")) if isinstance(ch, dict) else None)
            if mname:
                parts.append(f"\n{pad}  .{mname}({_djs_component_expr(ch, imports, indent + 2)})")
        return "".join(parts)

    if ctype == ComponentType.TEXT_INPUT:
        imports.update(["TextInputBuilder", "TextInputStyle"])
        st = TEXT_INPUT_STYLE_DJS.get(coerce_int(comp.get("style"), 1), "TextInputStyle.Short")
        parts = [f"new TextInputBuilder().setCustomId({_js_str(comp.get('custom_id', ''))}).setStyle({st})"]
        if comp.get("min_length") not in (None, ""):
            parts.append(f".setMinLength({coerce_int(comp['min_length'])})")
        if comp.get("max_length") not in (None, ""):
            parts.append(f".setMaxLength({coerce_int(comp['max_length'], 1)})")
        if "required" in comp and comp["required"] is not None:
            parts.append(f".setRequired({'true' if comp['required'] else 'false'})")
        if comp.get("value"):
            parts.append(f".setValue({_js_str(comp['value'])})")
        if comp.get("placeholder"):
            parts.append(f".setPlaceholder({_js_str(comp['placeholder'])})")
        return "".join(parts)

    if ctype == ComponentType.FILE_UPLOAD:
        imports.add("FileUploadBuilder")
        parts = [f"new FileUploadBuilder().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if comp.get("min_values") not in (None, ""):
            parts.append(f".setMinValues({coerce_int(comp['min_values'])})")
        if comp.get("max_values") not in (None, ""):
            parts.append(f".setMaxValues({coerce_int(comp['max_values'], 1)})")
        if comp.get("file_types"):
            parts.append(f".setFileTypes({', '.join(_js_str(f) for f in comp['file_types'])})")
        if "required" in comp and comp["required"] is not None:
            parts.append(f".setRequired({'true' if comp['required'] else 'false'})")
        return "".join(parts)

    if ctype == ComponentType.RADIO_GROUP:
        imports.update(["RadioGroupBuilder", "RadioGroupOptionBuilder"])
        parts = [f"new RadioGroupBuilder().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if "required" in comp and comp["required"] is not None:
            parts.append(f".setRequired({'true' if comp['required'] else 'false'})")
        opts = []
        for opt in comp.get("options") or []:
            op = [f"new RadioGroupOptionBuilder().setLabel({_js_str(opt.get('label', ''))}).setValue({_js_str(opt.get('value', ''))})"]
            if opt.get("description"):
                op.append(f".setDescription({_js_str(opt['description'])})")
            if opt.get("default"):
                op.append(".setDefault(true)")
            opts.append("".join(op))
        if opts:
            parts.append(f".addOptions({', '.join(opts)})")
        return "".join(parts)

    if ctype == ComponentType.CHECKBOX_GROUP:
        imports.update(["CheckboxGroupBuilder", "CheckboxGroupOptionBuilder"])
        parts = [f"new CheckboxGroupBuilder().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if comp.get("min_values") not in (None, ""):
            parts.append(f".setMinValues({coerce_int(comp['min_values'])})")
        if comp.get("max_values") not in (None, ""):
            parts.append(f".setMaxValues({coerce_int(comp['max_values'], 1)})")
        if "required" in comp and comp["required"] is not None:
            parts.append(f".setRequired({'true' if comp['required'] else 'false'})")
        opts = []
        for opt in comp.get("options") or []:
            op = [f"new CheckboxGroupOptionBuilder().setLabel({_js_str(opt.get('label', ''))}).setValue({_js_str(opt.get('value', ''))})"]
            if opt.get("description"):
                op.append(f".setDescription({_js_str(opt['description'])})")
            if opt.get("default"):
                op.append(".setDefault(true)")
            opts.append("".join(op))
        if opts:
            parts.append(f".addOptions({', '.join(opts)})")
        return "".join(parts)

    if ctype == ComponentType.CHECKBOX:
        imports.add("CheckboxBuilder")
        parts = [f"new CheckboxBuilder().setCustomId({_js_str(comp.get('custom_id', ''))})"]
        if comp.get("default"):
            parts.append(".setDefault(true)")
        return "".join(parts)

    if ctype == ComponentType.LABEL:
        imports.add("LabelBuilder")
        parts = [f"new LabelBuilder().setLabel({_js_str(comp.get('label', ''))})"]
        if comp.get("description"):
            parts.append(f".setDescription({_js_str(comp['description'])})")
        inner = comp.get("component")
        if isinstance(inner, dict):
            setter_map = {
                ComponentType.TEXT_INPUT: "setTextInputComponent",
                ComponentType.STRING_SELECT: "setStringSelectMenuComponent",
                ComponentType.USER_SELECT: "setUserSelectMenuComponent",
                ComponentType.ROLE_SELECT: "setRoleSelectMenuComponent",
                ComponentType.MENTIONABLE_SELECT: "setMentionableSelectMenuComponent",
                ComponentType.CHANNEL_SELECT: "setChannelSelectMenuComponent",
                ComponentType.FILE_UPLOAD: "setFileUploadComponent",
                ComponentType.RADIO_GROUP: "setRadioGroupComponent",
                ComponentType.CHECKBOX_GROUP: "setCheckboxGroupComponent",
                ComponentType.CHECKBOX: "setCheckboxComponent",
            }
            setter = setter_map.get(coerce_int(inner.get("type")))
            if setter:
                parts.append(f".{setter}({_djs_component_expr(inner, imports, indent + 2)})")
        return "".join(parts)

    return json.dumps(comp, ensure_ascii=False)


def _djs_embed_expr(emb: dict[str, Any], imports: set[str]) -> str:
    imports.add("EmbedBuilder")
    parts = ["new EmbedBuilder()"]
    if emb.get("title"):
        parts.append(f"\n    .setTitle({_js_str(emb['title'])})")
    if emb.get("url"):
        parts.append(f"\n    .setURL({_js_str(emb['url'])})")
    if emb.get("description"):
        parts.append(f"\n    .setDescription({_js_str(emb['description'])})")
    c_int = parse_color_int(emb.get("color"))
    if c_int is not None:
        parts.append(f"\n    .setColor(0x{c_int:06X})")
    if emb.get("timestamp"):
        parts.append(f"\n    .setTimestamp(new Date({_js_str(emb['timestamp'])}))")
    author = emb.get("author") or {}
    if author.get("name"):
        a_obj = {"name": author["name"]}
        if author.get("url"):
            a_obj["url"] = author["url"]
        if author.get("icon_url"):
            a_obj["iconURL"] = author["icon_url"]
        parts.append(f"\n    .setAuthor({json.dumps(a_obj, ensure_ascii=False)})")
    if (emb.get("thumbnail") or {}).get("url"):
        parts.append(f"\n    .setThumbnail({_js_str(emb['thumbnail']['url'])})")
    if (emb.get("image") or {}).get("url"):
        parts.append(f"\n    .setImage({_js_str(emb['image']['url'])})")
    footer = emb.get("footer") or {}
    if footer.get("text"):
        f_obj = {"text": footer["text"]}
        if footer.get("icon_url"):
            f_obj["iconURL"] = footer["icon_url"]
        parts.append(f"\n    .setFooter({json.dumps(f_obj, ensure_ascii=False)})")
    fields = [{"name": f.get("name", ""), "value": f.get("value", ""), "inline": bool(f.get("inline", False))} for f in (emb.get("fields") or []) if f.get("name") or f.get("value")]
    if fields:
        parts.append(f"\n    .addFields({', '.join(json.dumps(x, ensure_ascii=False) for x in fields)})")
    return "".join(parts)


def generate_discordjs_code(project_data: dict[str, Any], message_index: int = 0, target_mode: str = "bot_channel") -> str:
    messages = project_data.get("messages") or []
    modals = project_data.get("modals") or []
    workflows = project_data.get("workflows") or []
    msg = messages[message_index] if 0 <= message_index < len(messages) else (messages[0] if messages else {})

    imports: set[str] = set()
    body_lines: list[str] = []

    is_v2 = bool(msg.get("useComponentsV2") or (msg.get("flags") or {}).get("isComponentsV2"))
    flags_cfg = msg.get("flags") or {}
    flag_exprs: list[str] = []
    if is_v2:
        imports.add("MessageFlags")
        flag_exprs.append("MessageFlags.IsComponentsV2")
    if flags_cfg.get("ephemeral") and target_mode in ("interaction_callback", "interaction_followup"):
        imports.add("MessageFlags")
        flag_exprs.append("MessageFlags.Ephemeral")
    if flags_cfg.get("suppressEmbeds") and not is_v2:
        imports.add("MessageFlags")
        flag_exprs.append("MessageFlags.SuppressEmbeds")
    if flags_cfg.get("suppressNotifications"):
        imports.add("MessageFlags")
        flag_exprs.append("MessageFlags.SuppressNotifications")

    atts = msg.get("attachments") or []
    if atts:
        imports.add("AttachmentBuilder")
        for idx, att in enumerate(atts):
            fname = att.get("filename") or f"file_{idx}.png"
            body_lines.append(f"const file{idx} = new AttachmentBuilder('./assets/{fname}');")
        body_lines.append("")

    payload_props: list[str] = []
    if not is_v2:
        if msg.get("content"):
            payload_props.append(f"  content: {_js_str(msg['content'])},")
        if msg.get("tts"):
            payload_props.append("  tts: true,")
        embs = msg.get("embeds") or []
        if embs:
            payload_props.append(f"  embeds: [\n  {',\\n  '.join(_djs_embed_expr(e, imports) for e in embs)}\n  ],")
        poll = msg.get("poll")
        if poll and poll.get("enabled", True):
            q_txt = (poll.get("question") if isinstance(poll.get("question"), str) else (poll.get("question") or {}).get("text")) or ""
            p_ans = []
            for a in poll.get("answers") or []:
                msrc = a.get("poll_media") or a
                item: dict[str, Any] = {"text": msrc.get("text", "")}
                em_obj = compile_emoji(msrc.get("emoji"))
                if em_obj:
                    item["emoji"] = em_obj
                p_ans.append(json.dumps(item, ensure_ascii=False))
            payload_props.append(
                "  poll: {\n"
                f"    question: {{ text: {_js_str(q_txt)} }},\n"
                f"    answers: [{', '.join(p_ans)}],\n"
                f"    duration: {coerce_int(poll.get('duration'), 24)},\n"
                f"    allowMultiselect: {'true' if poll.get('allow_multiselect') else 'false'},\n"
                "  },"
            )

    comps = msg.get("components") or []
    if comps:
        payload_props.append(f"  components: [\n    {',\\n    '.join(_djs_component_expr(c, imports, 4) for c in comps)}\n  ],")
    if atts:
        payload_props.append(f"  files: [{', '.join(f'file{i}' for i in range(len(atts)))}],")
    if flag_exprs:
        payload_props.append(f"  flags: {' | '.join(flag_exprs)},")

    if target_mode == "webhook":
        wh = msg.get("webhook_options") or {}
        if wh.get("username"):
            payload_props.append(f"  username: {_js_str(wh['username'])},")
        if wh.get("avatar_url"):
            payload_props.append(f"  avatarURL: {_js_str(wh['avatar_url'])},")
        if is_v2 or comps:
            payload_props.append("  withComponents: true,")

    body_lines.append("const responsePayload = {")
    body_lines.extend(payload_props)
    body_lines.append("};\n")

    if modals:
        imports.add("ModalBuilder")
        for m_i, md in enumerate(modals):
            m_parts = [
                f"const modal{m_i} = new ModalBuilder()",
                f"  .setCustomId({_js_str(md.get('custom_id', f'modal_{m_i}'))})",
                f"  .setTitle({_js_str(md.get('title', 'Modal'))})",
            ]
            for mc in md.get("components") or []:
                mc_t = coerce_int(mc.get("type")) if isinstance(mc, dict) else 0
                mc_expr = _djs_component_expr(mc, imports, 4)
                if mc_t == ComponentType.LABEL:
                    m_parts.append(f"  .addLabelComponents({mc_expr})")
                elif mc_t == ComponentType.TEXT_DISPLAY:
                    m_parts.append(f"  .addTextDisplayComponents({mc_expr})")
                else:
                    m_parts.append(f"  .addActionRowComponents({mc_expr})")
            body_lines.append("\n".join(m_parts) + ";\n")

    if target_mode == "webhook":
        imports.add("WebhookClient")
        body_lines.extend([
            "const webhookClient = new WebhookClient({ url: process.env.DISCORD_WEBHOOK_URL });",
            "await webhookClient.send(responsePayload);",
        ])
    elif target_mode == "interaction_callback":
        body_lines.append("await interaction.reply(responsePayload);")
    elif target_mode == "interaction_followup":
        body_lines.append("await interaction.followUp(responsePayload);")
    else:
        body_lines.extend([
            "const channel = await client.channels.fetch(process.env.DISCORD_CHANNEL_ID);",
            "await channel.send(responsePayload);",
        ])

    if workflows:
        modals_uid_idx = {m.get("_uid"): i for i, m in enumerate(modals)}
        body_lines.extend(["", "export async function handleStudioInteractions(interaction) {"])
        for wf in workflows:
            trig_type = wf.get("triggerType")
            trig_id = wf.get("triggerId", "")
            cb_t = coerce_int(wf.get("callbackType"), 4)
            if trig_type == "slash_command":
                cond = f"interaction.isChatInputCommand() && interaction.commandName === {_js_str(trig_id.lstrip('/'))}"
            elif trig_type == "button":
                cond = f"interaction.isButton() && interaction.customId === {_js_str(trig_id)}"
            elif trig_type == "select_menu":
                cond = f"interaction.isAnySelectMenu() && interaction.customId === {_js_str(trig_id)}"
            elif trig_type == "modal_submit":
                cond = f"interaction.isModalSubmit() && interaction.customId === {_js_str(trig_id)}"
            else:
                cond = f"interaction.customId === {_js_str(trig_id)}"
            body_lines.append(f"  if ({cond}) {{")
            if cb_t == InteractionCallbackType.MODAL and wf.get("targetModalUid") in modals_uid_idx:
                body_lines.append(f"    return await interaction.showModal(modal{modals_uid_idx[wf['targetModalUid']]});")
            elif cb_t == InteractionCallbackType.UPDATE_MESSAGE:
                body_lines.append("    return await interaction.update(responsePayload);")
            else:
                body_lines.append("    return await interaction.reply(responsePayload);")
            body_lines.append("  }")
        body_lines.append("}")

    sorted_imports = ",\n  ".join(sorted(imports))
    header = f"import {{\n  {sorted_imports},\n}} from 'discord.js';\n\n" if imports else ""
    return header + "\n".join(body_lines) + "\n"


def generate_python_httpx_code(payload: dict[str, Any], target_mode: str = "bot_channel") -> str:
    payload_json_literal = json.dumps(json.dumps(payload, ensure_ascii=False))
    if target_mode == "webhook":
        endpoint_line = 'url = f"{os.environ[\'DISCORD_WEBHOOK_URL\']}?wait=true&with_components=true"'
        headers_line = 'headers = {"Content-Type": "application/json"}'
    elif target_mode == "interaction_callback":
        endpoint_line = 'url = f"https://discord.com/api/v10/interactions/{interaction_id}/{interaction_token}/callback"'
        headers_line = 'headers = {"Content-Type": "application/json"}'
    elif target_mode == "interaction_followup":
        endpoint_line = 'url = f"https://discord.com/api/v10/webhooks/{application_id}/{interaction_token}"'
        headers_line = 'headers = {"Content-Type": "application/json"}'
    else:
        endpoint_line = 'url = f"https://discord.com/api/v10/channels/{os.environ[\'DISCORD_CHANNEL_ID\']}/messages"'
        headers_line = 'headers = {"Authorization": f"Bot {os.environ[\'DISCORD_BOT_TOKEN\']}", "Content-Type": "application/json"}'

    return (
        "import json\nimport os\nimport httpx\n\n"
        f"payload = json.loads({payload_json_literal})\n\n"
        "async def send_discord_response() -> dict:\n"
        f"    {endpoint_line}\n"
        f"    {headers_line}\n"
        "    async with httpx.AsyncClient(timeout=15.0) as client:\n"
        "        resp = await client.post(url, headers=headers, json=payload)\n"
        "        resp.raise_for_status()\n"
        "        return resp.json() if resp.content else {}\n"
    )


def generate_curl_command(payload: dict[str, Any], target_mode: str = "bot_channel") -> str:
    compact = json.dumps(payload, ensure_ascii=False).replace("'", "'\\''")
    if target_mode == "webhook":
        return f"curl -X POST \"${{DISCORD_WEBHOOK_URL}}?wait=true&with_components=true\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{compact}'"
    if target_mode == "interaction_callback":
        return f"curl -X POST \"https://discord.com/api/v10/interactions/${{INTERACTION_ID}}/${{INTERACTION_TOKEN}}/callback\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{compact}'"
    if target_mode == "interaction_followup":
        return f"curl -X POST \"https://discord.com/api/v10/webhooks/${{APPLICATION_ID}}/${{INTERACTION_TOKEN}}\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{compact}'"
    return f"curl -X POST \"https://discord.com/api/v10/channels/${{DISCORD_CHANNEL_ID}}/messages\" \\\n  -H \"Authorization: Bot ${{DISCORD_BOT_TOKEN}}\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{compact}'"
