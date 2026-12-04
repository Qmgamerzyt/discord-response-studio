"""Compiles Studio visual models into official Discord API v10 JSON payloads."""
from __future__ import annotations

import re
from typing import Any

from backend.discord_api.constants import (
    ButtonStyle,
    ComponentType,
    InteractionCallbackType,
    MessageFlags,
    SELECT_COMPONENT_TYPES,
)
from backend.discord_api.safe import coerce_float, coerce_int

CUSTOM_EMOJI_RE = re.compile(r"^<(a?):([A-Za-z0-9_]{2,32}):(\d{15,22})>$")


def parse_color_int(color_val: Any) -> int | None:
    if color_val is None or color_val == "":
        return None
    if isinstance(color_val, int):
        return max(0, min(0xFFFFFF, color_val))
    if isinstance(color_val, str):
        s = color_val.strip()
        if not s:
            return None
        if s.startswith("#"):
            s = s[1:]
        elif s.lower().startswith("0x"):
            s = s[2:]
        try:
            return max(0, min(0xFFFFFF, int(s, 16)))
        except ValueError:
            return None
    return None


def compile_emoji(emoji_input: Any) -> dict[str, Any] | None:
    if not emoji_input:
        return None
    if isinstance(emoji_input, dict):
        eid = str(emoji_input.get("id") or "").strip()
        name = str(emoji_input.get("name") or "").strip()
        animated = bool(emoji_input.get("animated", False))
        if eid:
            res: dict[str, Any] = {"id": eid}
            if name:
                res["name"] = name
            if animated:
                res["animated"] = True
            return res
        if name:
            return compile_emoji(name)
        return None
    if isinstance(emoji_input, str):
        raw = emoji_input.strip()
        if not raw:
            return None
        match = CUSTOM_EMOJI_RE.match(raw)
        if match:
            anim_flag, name, eid = match.group(1), match.group(2), match.group(3)
            out: dict[str, Any] = {"name": name, "id": eid}
            if anim_flag == "a":
                out["animated"] = True
            return out
        if raw.isdigit() and 15 <= len(raw) <= 22:
            return {"id": raw}
        return {"name": raw}
    return None


def compile_unfurled_media(media_input: Any) -> dict[str, Any]:
    if isinstance(media_input, dict):
        return {"url": str(media_input.get("url") or "").strip()}
    return {"url": str(media_input or "").strip()}


def compile_component(comp: dict[str, Any], *, in_modal: bool = False) -> dict[str, Any]:
    if not isinstance(comp, dict):
        return {"type": 0}
    ctype = coerce_int(comp.get("type"), 0)
    out: dict[str, Any] = {"type": ctype}

    comp_id = comp.get("id")
    if isinstance(comp_id, int) and comp_id > 0:
        out["id"] = comp_id

    if ctype == ComponentType.ACTION_ROW:
        out["components"] = [compile_component(c, in_modal=in_modal) for c in (comp.get("components") or [])]
        return out

    if ctype == ComponentType.BUTTON:
        style = coerce_int(comp.get("style"), int(ButtonStyle.PRIMARY))
        out["style"] = style
        if style == ButtonStyle.PREMIUM:
            if comp.get("sku_id"):
                out["sku_id"] = str(comp["sku_id"]).strip()
        elif style == ButtonStyle.LINK:
            if comp.get("label"):
                out["label"] = str(comp["label"])
            if comp.get("url"):
                out["url"] = str(comp["url"]).strip()
            emoji = compile_emoji(comp.get("emoji"))
            if emoji:
                out["emoji"] = emoji
        else:
            if comp.get("custom_id"):
                out["custom_id"] = str(comp["custom_id"]).strip()
            if comp.get("label"):
                out["label"] = str(comp["label"])
            emoji = compile_emoji(comp.get("emoji"))
            if emoji:
                out["emoji"] = emoji
        if comp.get("disabled"):
            out["disabled"] = True
        return out

    if ctype in SELECT_COMPONENT_TYPES:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        if comp.get("placeholder"):
            out["placeholder"] = str(comp["placeholder"])
        if comp.get("min_values") is not None and comp.get("min_values") != "":
            out["min_values"] = coerce_int(comp["min_values"])
        if comp.get("max_values") is not None and comp.get("max_values") != "":
            out["max_values"] = coerce_int(comp["max_values"], 1)

        if ctype == ComponentType.STRING_SELECT:
            opts = []
            for opt in comp.get("options") or []:
                item: dict[str, Any] = {"label": str(opt.get("label") or ""), "value": str(opt.get("value") or "")}
                if opt.get("description"):
                    item["description"] = str(opt["description"])
                emoji = compile_emoji(opt.get("emoji"))
                if emoji:
                    item["emoji"] = emoji
                if opt.get("default"):
                    item["default"] = True
                opts.append(item)
            out["options"] = opts
        else:
            if ctype == ComponentType.CHANNEL_SELECT and comp.get("channel_types"):
                out["channel_types"] = [coerce_int(x) for x in comp["channel_types"] if isinstance(x, (int, float, str))]
            if comp.get("default_values"):
                defs = [{"id": str(dv["id"]).strip(), "type": str(dv["type"]).strip()} for dv in comp["default_values"] if dv.get("id") and dv.get("type")]
                if defs:
                    out["default_values"] = defs

        if in_modal:
            if "required" in comp and comp["required"] is not None:
                out["required"] = bool(comp["required"])
        else:
            if comp.get("disabled"):
                out["disabled"] = True
        return out

    if ctype == ComponentType.TEXT_INPUT:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        out["style"] = coerce_int(comp.get("style"), 1)
        if comp.get("label"):
            out["label"] = str(comp["label"])
        if comp.get("min_length") not in (None, ""):
            out["min_length"] = coerce_int(comp["min_length"])
        if comp.get("max_length") not in (None, ""):
            out["max_length"] = coerce_int(comp["max_length"], 1)
        if "required" in comp and comp["required"] is not None:
            out["required"] = bool(comp["required"])
        if comp.get("value"):
            out["value"] = str(comp["value"])
        if comp.get("placeholder"):
            out["placeholder"] = str(comp["placeholder"])
        return out

    if ctype == ComponentType.SECTION:
        out["components"] = [compile_component(c, in_modal=False) for c in (comp.get("components") or [])]
        if isinstance(comp.get("accessory"), dict):
            out["accessory"] = compile_component(comp["accessory"], in_modal=False)
        return out

    if ctype == ComponentType.TEXT_DISPLAY:
        out["content"] = str(comp.get("content") or "")
        return out

    if ctype == ComponentType.THUMBNAIL:
        media_url = comp.get("url") or (comp.get("media") or {}).get("url") or ""
        out["media"] = compile_unfurled_media(media_url)
        if comp.get("description"):
            out["description"] = str(comp["description"])
        if comp.get("spoiler"):
            out["spoiler"] = True
        return out

    if ctype == ComponentType.MEDIA_GALLERY:
        items = []
        for it in comp.get("items") or []:
            m_url = it.get("url") or (it.get("media") or {}).get("url") or ""
            g_item: dict[str, Any] = {"media": compile_unfurled_media(m_url)}
            if it.get("description"):
                g_item["description"] = str(it["description"])
            if it.get("spoiler"):
                g_item["spoiler"] = True
            items.append(g_item)
        out["items"] = items
        return out

    if ctype == ComponentType.FILE:
        f_url = comp.get("url") or (comp.get("file") or {}).get("url") or ""
        out["file"] = compile_unfurled_media(f_url)
        if comp.get("spoiler"):
            out["spoiler"] = True
        return out

    if ctype == ComponentType.SEPARATOR:
        out["divider"] = bool(comp.get("divider", True))
        out["spacing"] = coerce_int(comp.get("spacing"), 1)
        return out

    if ctype == ComponentType.CONTAINER:
        color_int = parse_color_int(comp.get("accent_color"))
        if color_int is not None:
            out["accent_color"] = color_int
        if comp.get("spoiler"):
            out["spoiler"] = True
        out["components"] = [compile_component(c, in_modal=False) for c in (comp.get("components") or [])]
        return out

    if ctype == ComponentType.LABEL:
        out["label"] = str(comp.get("label") or "")
        if comp.get("description"):
            out["description"] = str(comp["description"])
        inner = comp.get("component")
        if isinstance(inner, dict):
            inner_copy = dict(inner)
            if inner_copy.get("type") == ComponentType.TEXT_INPUT:
                inner_copy.pop("label", None)
            out["component"] = compile_component(inner_copy, in_modal=True)
        return out

    if ctype == ComponentType.FILE_UPLOAD:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        if comp.get("min_values") not in (None, ""):
            out["min_values"] = coerce_int(comp["min_values"])
        if comp.get("max_values") not in (None, ""):
            out["max_values"] = coerce_int(comp["max_values"], 1)
        if comp.get("file_types"):
            out["file_types"] = [str(ft).strip() for ft in comp["file_types"] if str(ft).strip()]
        if "required" in comp and comp["required"] is not None:
            out["required"] = bool(comp["required"])
        return out

    if ctype == ComponentType.RADIO_GROUP:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        opts = []
        for opt in comp.get("options") or []:
            ro: dict[str, Any] = {"label": str(opt.get("label") or ""), "value": str(opt.get("value") or "")}
            if opt.get("description"):
                ro["description"] = str(opt["description"])
            if opt.get("default"):
                ro["default"] = True
            opts.append(ro)
        out["options"] = opts
        if "required" in comp and comp["required"] is not None:
            out["required"] = bool(comp["required"])
        return out

    if ctype == ComponentType.CHECKBOX_GROUP:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        opts = []
        for opt in comp.get("options") or []:
            co: dict[str, Any] = {"label": str(opt.get("label") or ""), "value": str(opt.get("value") or "")}
            if opt.get("description"):
                co["description"] = str(opt["description"])
            if opt.get("default"):
                co["default"] = True
            opts.append(co)
        out["options"] = opts
        if comp.get("min_values") not in (None, ""):
            out["min_values"] = coerce_int(comp["min_values"])
        if comp.get("max_values") not in (None, ""):
            out["max_values"] = coerce_int(comp["max_values"], 1)
        if "required" in comp and comp["required"] is not None:
            out["required"] = bool(comp["required"])
        return out

    if ctype == ComponentType.CHECKBOX:
        out["custom_id"] = str(comp.get("custom_id") or "").strip()
        if "default" in comp and comp["default"] is not None:
            out["default"] = bool(comp["default"])
        return out

    return out


def compile_embed(embed: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if embed.get("title"):
        out["title"] = str(embed["title"])
    if embed.get("url"):
        out["url"] = str(embed["url"]).strip()
    if embed.get("description"):
        out["description"] = str(embed["description"])
    color_int = parse_color_int(embed.get("color"))
    if color_int is not None:
        out["color"] = color_int
    if embed.get("timestamp"):
        out["timestamp"] = str(embed["timestamp"]).strip()

    author = embed.get("author") or {}
    if author.get("name"):
        a_obj: dict[str, Any] = {"name": str(author["name"])}
        if author.get("url"):
            a_obj["url"] = str(author["url"]).strip()
        if author.get("icon_url"):
            a_obj["icon_url"] = str(author["icon_url"]).strip()
        out["author"] = a_obj

    if (embed.get("thumbnail") or {}).get("url"):
        out["thumbnail"] = {"url": str(embed["thumbnail"]["url"]).strip()}
    if (embed.get("image") or {}).get("url"):
        out["image"] = {"url": str(embed["image"]["url"]).strip()}

    footer = embed.get("footer") or {}
    if footer.get("text"):
        f_obj: dict[str, Any] = {"text": str(footer["text"])}
        if footer.get("icon_url"):
            f_obj["icon_url"] = str(footer["icon_url"]).strip()
        out["footer"] = f_obj

    fields = []
    for f in embed.get("fields") or []:
        if f.get("name") or f.get("value"):
            f_item: dict[str, Any] = {"name": str(f.get("name") or ""), "value": str(f.get("value") or "")}
            if f.get("inline"):
                f_item["inline"] = True
            fields.append(f_item)
    if fields:
        out["fields"] = fields
    return out


def compile_poll(poll: dict[str, Any] | None) -> dict[str, Any] | None:
    if not poll or not poll.get("enabled", True):
        return None
    q_text = str((poll.get("question") if isinstance(poll.get("question"), str) else (poll.get("question") or {}).get("text")) or "")
    answers = []
    for ans in poll.get("answers") or []:
        media_src = ans.get("poll_media") if isinstance(ans.get("poll_media"), dict) else ans
        pm: dict[str, Any] = {"text": str(media_src.get("text") or "")}
        em = compile_emoji(media_src.get("emoji"))
        if em:
            pm["emoji"] = em
        answers.append({"poll_media": pm})
    return {
        "question": {"text": q_text},
        "answers": answers,
        "duration": coerce_int(poll.get("duration"), 24),
        "allow_multiselect": bool(poll.get("allow_multiselect", False)),
        "layout_type": coerce_int(poll.get("layout_type"), 1),
    }


def compile_modal_payload(modal: dict[str, Any], *, wrap_callback: bool = True) -> dict[str, Any]:
    modal_data = {
        "custom_id": str(modal.get("custom_id") or "").strip(),
        "title": str(modal.get("title") or ""),
        "components": [compile_component(c, in_modal=True) for c in (modal.get("components") or [])],
    }
    return {"type": int(InteractionCallbackType.MODAL), "data": modal_data} if wrap_callback else modal_data


def compute_message_flags(message: dict[str, Any], target_mode: str) -> int:
    flags_cfg = message.get("flags") or {}
    is_v2 = bool(message.get("useComponentsV2") or flags_cfg.get("isComponentsV2"))
    bitfield = 0
    if flags_cfg.get("suppressEmbeds") and not is_v2:
        bitfield |= int(MessageFlags.SUPPRESS_EMBEDS)
    if flags_cfg.get("suppressNotifications"):
        bitfield |= int(MessageFlags.SUPPRESS_NOTIFICATIONS)
    if flags_cfg.get("isVoiceMessage") and target_mode in ("bot_channel", "interaction_callback", "interaction_followup"):
        bitfield |= int(MessageFlags.IS_VOICE_MESSAGE)
    if flags_cfg.get("ephemeral") and target_mode in ("interaction_callback", "interaction_followup"):
        bitfield |= int(MessageFlags.EPHEMERAL)
    if is_v2:
        bitfield |= int(MessageFlags.IS_COMPONENTS_V2)
    return bitfield


def compile_message_payload(message: dict[str, Any], target_mode: str = "bot_channel", modal_override: dict[str, Any] | None = None) -> dict[str, Any]:
    interaction_opts = message.get("interaction_options") or {}
    cb_type = coerce_int(interaction_opts.get("callback_type"), int(InteractionCallbackType.CHANNEL_MESSAGE_WITH_SOURCE))

    if target_mode == "interaction_callback":
        if cb_type == InteractionCallbackType.MODAL and modal_override:
            return compile_modal_payload(modal_override, wrap_callback=True)
        if cb_type == InteractionCallbackType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE:
            d_flags = int(MessageFlags.EPHEMERAL) if (message.get("flags") or {}).get("ephemeral") else 0
            return {"type": cb_type, "data": {"flags": d_flags}} if d_flags else {"type": cb_type}
        if cb_type in (InteractionCallbackType.DEFERRED_UPDATE_MESSAGE, InteractionCallbackType.LAUNCH_ACTIVITY):
            return {"type": cb_type}
        if cb_type == InteractionCallbackType.APPLICATION_COMMAND_AUTOCOMPLETE_RESULT:
            choices = [{"name": str(ch.get("name") or ""), "value": ch.get("value", "")} for ch in (interaction_opts.get("autocomplete_choices") or [])]
            return {"type": cb_type, "data": {"choices": choices}}

    is_v2 = bool(message.get("useComponentsV2") or (message.get("flags") or {}).get("isComponentsV2"))
    body: dict[str, Any] = {}

    if not is_v2:
        if message.get("content"):
            body["content"] = str(message["content"])
        if message.get("tts"):
            body["tts"] = True
        embeds = [e for e in (compile_embed(x) for x in (message.get("embeds") or [])) if e]
        if embeds:
            body["embeds"] = embeds
        poll_obj = compile_poll(message.get("poll"))
        if poll_obj and not (target_mode == "interaction_callback" and cb_type == InteractionCallbackType.UPDATE_MESSAGE):
            body["poll"] = poll_obj
        if target_mode == "bot_channel":
            stickers = [str(s).strip() for s in (message.get("sticker_ids") or []) if str(s).strip()]
            if stickers:
                body["sticker_ids"] = stickers

    comps = [compile_component(c, in_modal=False) for c in (message.get("components") or [])]
    if comps:
        body["components"] = comps

    attachments_out = []
    for idx, att in enumerate(message.get("attachments") or []):
        filename = str(att.get("filename") or f"file_{idx}.png").strip()
        if att.get("spoiler") and not filename.startswith("SPOILER_"):
            filename = f"SPOILER_{filename}"
        att_item: dict[str, Any] = {"id": coerce_int(att.get("id"), idx), "filename": filename}
        if att.get("description"):
            att_item["description"] = str(att["description"])
        if att.get("duration_secs") not in (None, ""):
            att_item["duration_secs"] = coerce_float(att["duration_secs"])
        if att.get("waveform"):
            att_item["waveform"] = str(att["waveform"])
        attachments_out.append(att_item)
    if attachments_out:
        body["attachments"] = attachments_out

    am = message.get("allowed_mentions") or {}
    if am.get("enabled"):
        am_payload: dict[str, Any] = {"parse": [p for p in (am.get("parse") or []) if p in ("users", "roles", "everyone")]}
        if am.get("users") and "users" not in am_payload["parse"]:
            am_payload["users"] = [str(u).strip() for u in am["users"] if str(u).strip()]
        if am.get("roles") and "roles" not in am_payload["parse"]:
            am_payload["roles"] = [str(r).strip() for r in am["roles"] if str(r).strip()]
        if am.get("replied_user"):
            am_payload["replied_user"] = True
        body["allowed_mentions"] = am_payload

    mref = message.get("message_reference") or {}
    if target_mode == "bot_channel" and mref.get("enabled") and mref.get("message_id"):
        ref_obj: dict[str, Any] = {"type": coerce_int(mref.get("type")), "message_id": str(mref["message_id"]).strip()}
        if mref.get("channel_id"):
            ref_obj["channel_id"] = str(mref["channel_id"]).strip()
        if mref.get("guild_id"):
            ref_obj["guild_id"] = str(mref["guild_id"]).strip()
        if "fail_if_not_exists" in mref:
            ref_obj["fail_if_not_exists"] = bool(mref["fail_if_not_exists"])
        body["message_reference"] = ref_obj

    if target_mode == "webhook":
        wh = message.get("webhook_options") or {}
        if wh.get("username"):
            body["username"] = str(wh["username"]).strip()
        if wh.get("avatar_url"):
            body["avatar_url"] = str(wh["avatar_url"]).strip()
        if wh.get("thread_name"):
            body["thread_name"] = str(wh["thread_name"]).strip()
        if wh.get("applied_tags"):
            tags = [str(t).strip() for t in wh["applied_tags"] if str(t).strip()]
            if tags:
                body["applied_tags"] = tags

    flags_val = compute_message_flags(message, target_mode)
    if flags_val:
        body["flags"] = flags_val

    if target_mode == "interaction_callback":
        effective_cb = cb_type if cb_type in (InteractionCallbackType.CHANNEL_MESSAGE_WITH_SOURCE, InteractionCallbackType.UPDATE_MESSAGE) else InteractionCallbackType.CHANNEL_MESSAGE_WITH_SOURCE
        return {"type": int(effective_cb), "data": body}

    return body
