"""Comprehensive Discord API v10 Payload & Component Validator."""
from __future__ import annotations

import re
from typing import Any

from backend.discord_api.constants import (
    ButtonStyle,
    CONTAINER_ALLOWED_CHILDREN,
    ComponentType,
    LABEL_ALLOWED_CHILDREN,
    LIMITS,
    MODAL_TOP_LEVEL_TYPES,
    SELECT_COMPONENT_TYPES,
    V2_ONLY_MESSAGE_COMPONENT_TYPES,
)
from backend.discord_api.safe import coerce_int

URL_RE = re.compile(r"^(https?://|discord://|attachment://)\S+$", re.IGNORECASE)
EXTERNAL_OR_DISCORD_URL_RE = re.compile(r"^(https?://|discord://)\S+$", re.IGNORECASE)
SNOWFLAKE_RE = re.compile(r"^\d{15,22}$")


def _issue(severity: str, path: str, message: str, code: str) -> dict[str, str]:
    return {"severity": severity, "path": path, "message": message, "code": code}


def _int_or_issue(raw: Any, default: Any, path: str, issues: list[dict[str, str]], code: str) -> Any:
    """Coerce raw to int; report an error issue instead of raising on garbage input."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return default
    try:
        return int(raw)
    except (TypeError, ValueError):
        issues.append(_issue("error", path, "Expected an integer value.", code))
        return default


def _child_type(child: Any) -> int:
    return coerce_int(child.get("type", 0)) if isinstance(child, dict) else 0


def validate_message(message: dict[str, Any], target_mode: str = "bot_channel") -> list[dict[str, str]]:
    issues: list[dict[str, str]] = []
    flags_cfg = message.get("flags") or {}
    is_v2 = bool(message.get("useComponentsV2") or flags_cfg.get("isComponentsV2"))
    content = str(message.get("content") or "")
    embeds = message.get("embeds") or []
    components = message.get("components") or []
    poll = message.get("poll") if (message.get("poll") or {}).get("enabled", False) and message.get("poll") else None
    stickers = [s for s in (message.get("sticker_ids") or []) if str(s).strip()]
    attachments = message.get("attachments") or []
    mref = message.get("message_reference") or {}
    mref_type = _int_or_issue(mref.get("type"), 0, "message_reference.type", issues, "MREF_TYPE_INT")
    is_forward = bool(target_mode == "bot_channel" and mref.get("enabled") and mref_type == 1 and mref.get("message_id"))

    if flags_cfg.get("ephemeral") and target_mode not in ("interaction_callback", "interaction_followup"):
        issues.append(_issue("warning", "flags.ephemeral", "EPHEMERAL (1 << 6) is only supported on Interaction Callbacks and Follow-ups.", "EPHEMERAL_UNSUPPORTED_ENDPOINT"))

    if mref.get("enabled") and target_mode != "bot_channel":
        issues.append(_issue("warning", "message_reference", "Replies and Forwarded Snapshots are only supported on Bot Channel Messages.", "MESSAGE_REFERENCE_BOT_ONLY"))

    if stickers and target_mode != "bot_channel":
        issues.append(_issue("warning", "sticker_ids", "Stickers are only supported on Bot Channel Messages.", "STICKERS_BOT_ONLY"))

    if target_mode == "webhook":
        wh = message.get("webhook_options") or {}
        uname = str(wh.get("username") or "").strip()
        if uname:
            if len(uname) > LIMITS["WEBHOOK_USERNAME_MAX"]:
                issues.append(_issue("error", "webhook_options.username", f"Webhook username cannot exceed {LIMITS['WEBHOOK_USERNAME_MAX']} characters.", "WEBHOOK_USERNAME_LEN"))
            lower_u = uname.lower()
            if "discord" in lower_u or "clyde" in lower_u:
                issues.append(_issue("error", "webhook_options.username", "Discord API forbids 'discord' and 'clyde' in webhook usernames.", "WEBHOOK_USERNAME_FORBIDDEN"))

    if is_v2:
        if content.strip():
            issues.append(_issue("error", "content", "IS_COMPONENTS_V2 disables top-level 'content'. Move text into a Text Display (type 10) component.", "V2_DISALLOWS_CONTENT"))
        if embeds:
            issues.append(_issue("error", "embeds", "IS_COMPONENTS_V2 disables 'embeds'. Use a Container (type 17) component instead.", "V2_DISALLOWS_EMBEDS"))
        if poll:
            issues.append(_issue("error", "poll", "IS_COMPONENTS_V2 disables 'poll' on the same message.", "V2_DISALLOWS_POLL"))
        if stickers:
            issues.append(_issue("error", "sticker_ids", "IS_COMPONENTS_V2 disables 'sticker_ids'.", "V2_DISALLOWS_STICKERS"))
        if not components and not is_forward:
            issues.append(_issue("error", "components", "A Components V2 message must include at least 1 component.", "V2_EMPTY_COMPONENTS"))
    else:
        if not (content.strip() or embeds or components or poll or stickers or attachments or is_forward):
            issues.append(_issue("error", "message", "Message is empty. Provide content, embeds, components, poll, attachments, stickers, or a forward reference.", "EMPTY_MESSAGE"))
        if len(content) > LIMITS["CONTENT_MAX"]:
            issues.append(_issue("error", "content", f"Content length ({len(content)}) exceeds {LIMITS['CONTENT_MAX']} characters.", "CONTENT_TOO_LONG"))

    if not is_v2 and embeds:
        if len(embeds) > LIMITS["EMBEDS_MAX"]:
            issues.append(_issue("error", "embeds", f"Maximum of {LIMITS['EMBEDS_MAX']} embeds per message.", "EMBEDS_COUNT"))
        total_embed_chars = 0
        seen_urls: set[str] = set()
        for idx, emb in enumerate(embeds):
            ep = f"embeds[{idx}]"
            title = str(emb.get("title") or "")
            desc = str(emb.get("description") or "")
            author_name = str((emb.get("author") or {}).get("name") or "")
            footer_text = str((emb.get("footer") or {}).get("text") or "")
            fields = emb.get("fields") or []
            e_url = str(emb.get("url") or "").strip()

            if e_url:
                if e_url in seen_urls:
                    issues.append(_issue("warning", f"{ep}.url", "Duplicate embed URL detected; Discord deduplicates embeds sharing the same URL.", "EMBED_DUPLICATE_URL"))
                seen_urls.add(e_url)

            if len(title) > LIMITS["EMBED_TITLE_MAX"]:
                issues.append(_issue("error", f"{ep}.title", f"Embed title exceeds {LIMITS['EMBED_TITLE_MAX']} chars.", "EMBED_TITLE_LEN"))
            if len(desc) > LIMITS["EMBED_DESCRIPTION_MAX"]:
                issues.append(_issue("error", f"{ep}.description", f"Embed description exceeds {LIMITS['EMBED_DESCRIPTION_MAX']} chars.", "EMBED_DESC_LEN"))
            if len(author_name) > LIMITS["EMBED_AUTHOR_NAME_MAX"]:
                issues.append(_issue("error", f"{ep}.author.name", f"Embed author name exceeds {LIMITS['EMBED_AUTHOR_NAME_MAX']} chars.", "EMBED_AUTHOR_LEN"))
            if len(footer_text) > LIMITS["EMBED_FOOTER_TEXT_MAX"]:
                issues.append(_issue("error", f"{ep}.footer.text", f"Embed footer text exceeds {LIMITS['EMBED_FOOTER_TEXT_MAX']} chars.", "EMBED_FOOTER_LEN"))
            if len(fields) > LIMITS["EMBED_FIELDS_MAX"]:
                issues.append(_issue("error", f"{ep}.fields", f"Embed cannot exceed {LIMITS['EMBED_FIELDS_MAX']} fields.", "EMBED_FIELDS_COUNT"))

            total_embed_chars += len(title) + len(desc) + len(author_name) + len(footer_text)
            for f_i, fld in enumerate(fields):
                fname = str(fld.get("name") or "")
                fval = str(fld.get("value") or "")
                total_embed_chars += len(fname) + len(fval)
                if not fname.strip():
                    issues.append(_issue("error", f"{ep}.fields[{f_i}].name", "Embed field name is required.", "EMBED_FIELD_NAME_EMPTY"))
                elif len(fname) > LIMITS["EMBED_FIELD_NAME_MAX"]:
                    issues.append(_issue("error", f"{ep}.fields[{f_i}].name", f"Embed field name exceeds {LIMITS['EMBED_FIELD_NAME_MAX']} chars.", "EMBED_FIELD_NAME_LEN"))
                if not fval.strip():
                    issues.append(_issue("error", f"{ep}.fields[{f_i}].value", "Embed field value is required.", "EMBED_FIELD_VAL_EMPTY"))
                elif len(fval) > LIMITS["EMBED_FIELD_VALUE_MAX"]:
                    issues.append(_issue("error", f"{ep}.fields[{f_i}].value", f"Embed field value exceeds {LIMITS['EMBED_FIELD_VALUE_MAX']} chars.", "EMBED_FIELD_VAL_LEN"))

            has_any_embed_body = bool(
                title or desc or author_name or footer_text or fields
                or (emb.get("image") or {}).get("url")
                or (emb.get("thumbnail") or {}).get("url")
            )
            if not has_any_embed_body:
                issues.append(_issue("error", ep, "Embed must contain at least one populated text or image property.", "EMBED_EMPTY"))

        if total_embed_chars > LIMITS["EMBED_TOTAL_CHARS_MAX"]:
            issues.append(_issue("error", "embeds", f"Combined embed text ({total_embed_chars} chars) exceeds {LIMITS['EMBED_TOTAL_CHARS_MAX']}.", "EMBED_TOTAL_CHARS"))

    if not is_v2 and poll:
        q_text = str((poll.get("question") if isinstance(poll.get("question"), str) else (poll.get("question") or {}).get("text")) or "")
        if not q_text.strip():
            issues.append(_issue("error", "poll.question", "Poll question text is required.", "POLL_QUESTION_EMPTY"))
        elif len(q_text) > LIMITS["POLL_QUESTION_MAX"]:
            issues.append(_issue("error", "poll.question", f"Poll question exceeds {LIMITS['POLL_QUESTION_MAX']} chars.", "POLL_QUESTION_LEN"))
        answers = poll.get("answers") or []
        if not (LIMITS["POLL_ANSWERS_MIN"] <= len(answers) <= LIMITS["POLL_ANSWERS_MAX"]):
            issues.append(_issue("error", "poll.answers", f"Poll must have 1 to {LIMITS['POLL_ANSWERS_MAX']} answers.", "POLL_ANSWERS_COUNT"))
        for a_i, ans in enumerate(answers):
            a_txt = str((ans.get("poll_media") or ans).get("text") or "")
            if not a_txt.strip():
                issues.append(_issue("error", f"poll.answers[{a_i}]", "Poll answer text cannot be empty.", "POLL_ANS_EMPTY"))
            elif len(a_txt) > LIMITS["POLL_ANSWER_TEXT_MAX"]:
                issues.append(_issue("error", f"poll.answers[{a_i}]", f"Poll answer exceeds {LIMITS['POLL_ANSWER_TEXT_MAX']} chars.", "POLL_ANS_LEN"))
        dur = _int_or_issue(poll.get("duration"), 24, "poll.duration", issues, "POLL_DURATION_INT")
        if dur < 1 or dur > LIMITS["POLL_DURATION_HOURS_MAX"]:
            issues.append(_issue("error", "poll.duration", f"Poll duration must be 1..{LIMITS['POLL_DURATION_HOURS_MAX']} hours.", "POLL_DURATION_RANGE"))

    seen_custom_ids: set[str] = set()
    seen_comp_ids: set[int] = set()
    referenced_attachments: set[str] = set()
    state = {"total_count": 0, "text_display_chars": 0, "has_interactive": False, "only_separators": True}

    if not is_v2 and len(components) > LIMITS["LEGACY_ACTION_ROWS_MAX"]:
        issues.append(_issue("error", "components", f"Legacy messages allow at most {LIMITS['LEGACY_ACTION_ROWS_MAX']} top-level Action Rows.", "LEGACY_MAX_ROWS"))

    def walk_message_component(comp: dict[str, Any], path: str, parent_type: int | None) -> None:
        if not isinstance(comp, dict):
            issues.append(_issue("error", path, "Component must be an object.", "COMPONENT_NOT_OBJECT"))
            return
        state["total_count"] += 1
        ctype = _int_or_issue(comp.get("type"), 0, f"{path}.type", issues, "COMPONENT_TYPE_INT")
        if ctype != ComponentType.SEPARATOR:
            state["only_separators"] = False

        cid = comp.get("id")
        if isinstance(cid, int) and cid > 0:
            if cid in seen_comp_ids:
                issues.append(_issue("error", f"{path}.id", f"Duplicate component id '{cid}'.", "DUPLICATE_COMP_ID"))
            seen_comp_ids.add(cid)

        if not is_v2 and ctype in V2_ONLY_MESSAGE_COMPONENT_TYPES:
            issues.append(_issue("error", path, f"Component type {ctype} requires Components V2 (IS_COMPONENTS_V2 = 1 << 15).", "V2_FLAG_REQUIRED"))

        if not is_v2 and parent_type is None and ctype != ComponentType.ACTION_ROW:
            issues.append(_issue("error", path, "Top-level components in Legacy mode must be Action Rows (type 1).", "LEGACY_TOP_LEVEL_ACTION_ROW"))

        if ctype in (ComponentType.LABEL, ComponentType.TEXT_INPUT, ComponentType.FILE_UPLOAD, ComponentType.RADIO_GROUP, ComponentType.CHECKBOX_GROUP, ComponentType.CHECKBOX):
            issues.append(_issue("error", path, f"Component type {ctype} is only valid inside Modals.", "MODAL_ONLY_COMPONENT"))
            return

        if ctype == ComponentType.ACTION_ROW:
            children = comp.get("components") or []
            if not children:
                issues.append(_issue("error", f"{path}.components", "Action Row must contain at least 1 interactive component.", "EMPTY_ACTION_ROW"))
            buttons = [c for c in children if _child_type(c) == ComponentType.BUTTON]
            selects = [c for c in children if _child_type(c) in SELECT_COMPONENT_TYPES]
            others = [c for c in children if _child_type(c) not in ({ComponentType.BUTTON} | SELECT_COMPONENT_TYPES)]
            if others:
                issues.append(_issue("error", f"{path}.components", "Action Rows in messages can only contain Buttons or a Select Menu.", "INVALID_ACTION_ROW_CHILD"))
            if buttons and selects:
                issues.append(_issue("error", f"{path}.components", "An Action Row cannot mix Buttons and a Select Menu.", "MIXED_ACTION_ROW"))
            if len(buttons) > LIMITS["ACTION_ROW_BUTTONS_MAX"]:
                issues.append(_issue("error", f"{path}.components", f"Action Row allows max {LIMITS['ACTION_ROW_BUTTONS_MAX']} Buttons.", "MAX_ROW_BUTTONS"))
            if len(selects) > 1:
                issues.append(_issue("error", f"{path}.components", "Action Row allows max 1 Select Menu.", "MAX_ROW_SELECTS"))
            for i, ch in enumerate(children):
                walk_message_component(ch, f"{path}.components[{i}]", ComponentType.ACTION_ROW)

        elif ctype == ComponentType.BUTTON:
            state["has_interactive"] = True
            if parent_type not in (ComponentType.ACTION_ROW, ComponentType.SECTION):
                issues.append(_issue("error", path, "Buttons must be inside an Action Row or Section accessory.", "BUTTON_INVALID_PARENT"))
            style = _int_or_issue(comp.get("style"), int(ButtonStyle.PRIMARY), f"{path}.style", issues, "BUTTON_STYLE_INT")
            label = str(comp.get("label") or "")
            has_emoji = bool(comp.get("emoji") and (isinstance(comp.get("emoji"), str) and comp["emoji"].strip() or isinstance(comp.get("emoji"), dict) and (comp["emoji"].get("name") or comp["emoji"].get("id"))))
            if style == ButtonStyle.PREMIUM:
                sku = str(comp.get("sku_id") or "").strip()
                if not SNOWFLAKE_RE.match(sku):
                    issues.append(_issue("error", f"{path}.sku_id", "Premium buttons (style 6) require a valid snowflake sku_id.", "BUTTON_SKU_REQUIRED"))
                if comp.get("custom_id") or label or comp.get("url") or has_emoji:
                    issues.append(_issue("error", path, "Premium buttons cannot define custom_id, label, url, or emoji.", "BUTTON_PREMIUM_EXTRA_FIELDS"))
            elif style == ButtonStyle.LINK:
                url = str(comp.get("url") or "").strip()
                if not url or not EXTERNAL_OR_DISCORD_URL_RE.match(url):
                    issues.append(_issue("error", f"{path}.url", "Link buttons require a valid http(s):// or discord:// URL.", "BUTTON_LINK_URL"))
                elif len(url) > LIMITS["BUTTON_URL_MAX"]:
                    issues.append(_issue("error", f"{path}.url", f"Button URL exceeds {LIMITS['BUTTON_URL_MAX']} chars.", "BUTTON_URL_LEN"))
                if comp.get("custom_id"):
                    issues.append(_issue("error", f"{path}.custom_id", "Link buttons cannot have a custom_id.", "BUTTON_LINK_CUSTOM_ID"))
                if not label and not has_emoji:
                    issues.append(_issue("error", path, "Button requires a label or emoji.", "BUTTON_NO_LABEL_OR_EMOJI"))
            else:
                _validate_custom_id(comp.get("custom_id"), f"{path}.custom_id", seen_custom_ids, issues)
                if not label and not has_emoji:
                    issues.append(_issue("error", path, "Button requires a label or emoji.", "BUTTON_NO_LABEL_OR_EMOJI"))
                if len(label) > LIMITS["BUTTON_LABEL_MAX"]:
                    issues.append(_issue("error", f"{path}.label", f"Button label exceeds {LIMITS['BUTTON_LABEL_MAX']} chars.", "BUTTON_LABEL_LEN"))

        elif ctype in SELECT_COMPONENT_TYPES:
            state["has_interactive"] = True
            if parent_type != ComponentType.ACTION_ROW:
                issues.append(_issue("error", path, "Select Menus in messages must be inside an Action Row.", "SELECT_INVALID_PARENT"))
            _validate_select_common(comp, path, seen_custom_ids, issues, in_modal=False)

        elif ctype == ComponentType.SECTION:
            children = comp.get("components") or []
            if not (LIMITS["SECTION_TEXT_CHILDREN_MIN"] <= len(children) <= LIMITS["SECTION_TEXT_CHILDREN_MAX"]):
                issues.append(_issue("error", f"{path}.components", "Section must contain 1 to 3 Text Display components.", "SECTION_CHILDREN_COUNT"))
            for i, ch in enumerate(children):
                if _child_type(ch) != ComponentType.TEXT_DISPLAY:
                    issues.append(_issue("error", f"{path}.components[{i}]", "Section children must be Text Display (type 10).", "SECTION_CHILD_TYPE"))
                walk_message_component(ch, f"{path}.components[{i}]", ComponentType.SECTION)
            acc = comp.get("accessory")
            if not isinstance(acc, dict) or _child_type(acc) not in (ComponentType.BUTTON, ComponentType.THUMBNAIL):
                issues.append(_issue("error", f"{path}.accessory", "Section requires an accessory of type Button (2) or Thumbnail (11).", "SECTION_ACCESSORY_REQUIRED"))
            else:
                walk_message_component(acc, f"{path}.accessory", ComponentType.SECTION)

        elif ctype == ComponentType.TEXT_DISPLAY:
            txt = str(comp.get("content") or "")
            state["text_display_chars"] += len(txt)
            if not txt.strip():
                issues.append(_issue("error", f"{path}.content", "Text Display content cannot be empty.", "TEXT_DISPLAY_EMPTY"))

        elif ctype == ComponentType.THUMBNAIL:
            if parent_type != ComponentType.SECTION:
                issues.append(_issue("error", path, "Thumbnail (type 11) is only usable inside a Section.", "THUMBNAIL_PARENT"))
            m_url = str(comp.get("url") or (comp.get("media") or {}).get("url") or "").strip()
            if not m_url or not URL_RE.match(m_url):
                issues.append(_issue("error", f"{path}.media.url", "Thumbnail requires a valid URL or attachment:// URI.", "THUMBNAIL_URL"))
            elif m_url.startswith("attachment://"):
                referenced_attachments.add(m_url[len("attachment://"):])

        elif ctype == ComponentType.MEDIA_GALLERY:
            items = comp.get("items") or []
            if not (LIMITS["MEDIA_GALLERY_ITEMS_MIN"] <= len(items) <= LIMITS["MEDIA_GALLERY_ITEMS_MAX"]):
                issues.append(_issue("error", f"{path}.items", "Media Gallery requires 1 to 10 items.", "GALLERY_ITEMS_COUNT"))
            for i, it in enumerate(items):
                m_url = str(it.get("url") or (it.get("media") or {}).get("url") or "").strip()
                if not m_url or not URL_RE.match(m_url):
                    issues.append(_issue("error", f"{path}.items[{i}].media.url", "Media Gallery item requires a valid URL.", "GALLERY_ITEM_URL"))
                elif m_url.startswith("attachment://"):
                    referenced_attachments.add(m_url[len("attachment://"):])

        elif ctype == ComponentType.FILE:
            f_url = str(comp.get("url") or (comp.get("file") or {}).get("url") or "").strip()
            if not f_url.startswith("attachment://") or len(f_url) <= len("attachment://"):
                issues.append(_issue("error", f"{path}.file.url", "File component (type 13) only supports 'attachment://<filename>'.", "FILE_REQUIRES_ATTACHMENT_URI"))
            else:
                referenced_attachments.add(f_url[len("attachment://"):])

        elif ctype == ComponentType.CONTAINER:
            if parent_type is not None:
                issues.append(_issue("error", path, "Container (type 17) cannot be nested inside another component.", "CONTAINER_NESTED"))
            children = comp.get("components") or []
            if not children:
                issues.append(_issue("error", f"{path}.components", "Container must contain at least 1 child component.", "CONTAINER_EMPTY"))
            for i, ch in enumerate(children):
                ch_type = _child_type(ch)
                if ch_type not in CONTAINER_ALLOWED_CHILDREN:
                    issues.append(_issue("error", f"{path}.components[{i}]", f"Component type {ch_type} is not allowed inside a Container.", "CONTAINER_INVALID_CHILD"))
                walk_message_component(ch, f"{path}.components[{i}]", ComponentType.CONTAINER)

    for idx, top_c in enumerate(components):
        walk_message_component(top_c, f"components[{idx}]", None)

    if is_v2:
        if state["total_count"] > LIMITS["V2_TOTAL_COMPONENTS_MAX"]:
            issues.append(_issue("error", "components", f"Components V2 allows max {LIMITS['V2_TOTAL_COMPONENTS_MAX']} total components; found {state['total_count']}.", "V2_COMPONENT_COUNT_LIMIT"))
        if state["text_display_chars"] > LIMITS["V2_TOTAL_TEXT_DISPLAY_CHARS_MAX"]:
            issues.append(_issue("error", "components", f"Combined Text Display characters ({state['text_display_chars']}) exceed {LIMITS['V2_TOTAL_TEXT_DISPLAY_CHARS_MAX']}.", "V2_TEXT_DISPLAY_CHAR_LIMIT"))
        if components and state["only_separators"]:
            issues.append(_issue("warning", "components", "A message with only Separators has no visible content.", "ONLY_SEPARATORS"))
        for idx, att in enumerate(attachments):
            fname = str(att.get("filename") or "").strip()
            spoiler_fname = f"SPOILER_{fname}" if att.get("spoiler") and not fname.startswith("SPOILER_") else fname
            if fname and fname not in referenced_attachments and spoiler_fname not in referenced_attachments:
                issues.append(_issue("warning", f"attachments[{idx}]", f"In V2, attachment '{fname}' must be referenced via 'attachment://{fname}' in a component.", "V2_UNREFERENCED_ATTACHMENT"))

    return issues


def validate_modal(modal: dict[str, Any]) -> list[dict[str, str]]:
    issues: list[dict[str, str]] = []
    seen_custom_ids: set[str] = set()
    _validate_custom_id(modal.get("custom_id"), "modal.custom_id", seen_custom_ids, issues)

    title = str(modal.get("title") or "")
    if not title.strip():
        issues.append(_issue("error", "modal.title", "Modal title is required.", "MODAL_TITLE_EMPTY"))
    elif len(title) > LIMITS["MODAL_TITLE_MAX"]:
        issues.append(_issue("error", "modal.title", f"Modal title exceeds {LIMITS['MODAL_TITLE_MAX']} chars.", "MODAL_TITLE_LEN"))

    comps = modal.get("components") or []
    if not (LIMITS["MODAL_COMPONENTS_MIN"] <= len(comps) <= LIMITS["MODAL_COMPONENTS_MAX"]):
        issues.append(_issue("error", "modal.components", f"Modals require 1 to {LIMITS['MODAL_COMPONENTS_MAX']} top-level components.", "MODAL_COMP_COUNT"))

    field_custom_ids: set[str] = set()
    for idx, comp in enumerate(comps):
        p = f"modal.components[{idx}]"
        ctype = _int_or_issue(comp.get("type"), 0, f"{p}.type", issues, "MODAL_COMPONENT_TYPE_INT")
        if ctype not in MODAL_TOP_LEVEL_TYPES:
            issues.append(_issue("error", p, f"Top-level modal components must be Label (18) or Text Display (10); got {ctype}.", "MODAL_INVALID_TOP"))
            continue

        if ctype == ComponentType.ACTION_ROW:
            issues.append(_issue("warning", p, "Action Rows in Modals are deprecated; wrap modal controls in Label (type 18).", "MODAL_ACTION_ROW_DEPRECATED"))
            children = comp.get("components") or []
            if len(children) != 1 or not isinstance(children[0], dict) or _child_type(children[0]) != ComponentType.TEXT_INPUT:
                issues.append(_issue("error", f"{p}.components", "Legacy Modal Action Row must contain 1 Text Input.", "MODAL_ROW_TEXT_INPUT"))
            else:
                _validate_modal_leaf(children[0], f"{p}.components[0]", field_custom_ids, issues)
        elif ctype == ComponentType.TEXT_DISPLAY:
            if not str(comp.get("content") or "").strip():
                issues.append(_issue("error", f"{p}.content", "Modal Text Display content cannot be empty.", "MODAL_TEXT_EMPTY"))
        elif ctype == ComponentType.LABEL:
            lbl = str(comp.get("label") or "")
            desc = str(comp.get("description") or "")
            if not lbl.strip():
                issues.append(_issue("error", f"{p}.label", "Label text is required.", "LABEL_EMPTY"))
            elif len(lbl) > LIMITS["LABEL_TEXT_MAX"]:
                issues.append(_issue("error", f"{p}.label", f"Label text exceeds {LIMITS['LABEL_TEXT_MAX']} chars.", "LABEL_LEN"))
            if len(desc) > LIMITS["LABEL_DESC_MAX"]:
                issues.append(_issue("error", f"{p}.description", f"Label description exceeds {LIMITS['LABEL_DESC_MAX']} chars.", "LABEL_DESC_LEN"))
            inner = comp.get("component")
            if not isinstance(inner, dict) or _child_type(inner) not in LABEL_ALLOWED_CHILDREN:
                issues.append(_issue("error", f"{p}.component", "Label must wrap a valid modal interactive component.", "LABEL_CHILD_INVALID"))
            else:
                _validate_modal_leaf(inner, f"{p}.component", field_custom_ids, issues)

    return issues


def _validate_modal_leaf(comp: dict[str, Any], path: str, seen_ids: set[str], issues: list[dict[str, str]]) -> None:
    if not isinstance(comp, dict):
        issues.append(_issue("error", path, "Component must be an object.", "COMPONENT_NOT_OBJECT"))
        return
    ctype = _int_or_issue(comp.get("type"), 0, f"{path}.type", issues, "MODAL_LEAF_TYPE_INT")
    if comp.get("disabled"):
        issues.append(_issue("error", f"{path}.disabled", "Modals cannot contain disabled components.", "MODAL_DISABLED_FORBIDDEN"))

    if ctype in SELECT_COMPONENT_TYPES:
        _validate_select_common(comp, path, seen_ids, issues, in_modal=True)
        return

    _validate_custom_id(comp.get("custom_id"), f"{path}.custom_id", seen_ids, issues)

    if ctype == ComponentType.TEXT_INPUT:
        min_l = _int_or_issue(comp.get("min_length"), None, f"{path}.min_length", issues, "TEXT_INPUT_MIN_INT")
        max_l = _int_or_issue(comp.get("max_length"), None, f"{path}.max_length", issues, "TEXT_INPUT_MAX_INT")
        if min_l is not None and (min_l < 0 or min_l > LIMITS["TEXT_INPUT_MAX_LENGTH"]):
            issues.append(_issue("error", f"{path}.min_length", "min_length must be 0..4000.", "TEXT_INPUT_MIN"))
        if max_l is not None and (max_l < 1 or max_l > LIMITS["TEXT_INPUT_MAX_LENGTH"]):
            issues.append(_issue("error", f"{path}.max_length", "max_length must be 1..4000.", "TEXT_INPUT_MAX"))
        if min_l is not None and max_l is not None and min_l > max_l:
            issues.append(_issue("error", f"{path}.min_length", "min_length cannot exceed max_length.", "TEXT_INPUT_MIN_GT_MAX"))
    elif ctype == ComponentType.FILE_UPLOAD:
        min_v = _int_or_issue(comp.get("min_values"), 1, f"{path}.min_values", issues, "FILE_UPLOAD_MIN_INT")
        max_v = _int_or_issue(comp.get("max_values"), 1, f"{path}.max_values", issues, "FILE_UPLOAD_MAX_INT")
        if min_v < 0 or max_v < 1 or max_v > LIMITS["FILE_UPLOAD_VALUES_MAX"] or min_v > max_v:
            issues.append(_issue("error", path, "File Upload min_values (0..10) must be <= max_values (1..10).", "FILE_UPLOAD_BOUNDS"))
    elif ctype == ComponentType.RADIO_GROUP:
        opts = comp.get("options") or []
        if not (LIMITS["RADIO_GROUP_OPTIONS_MIN"] <= len(opts) <= LIMITS["RADIO_GROUP_OPTIONS_MAX"]):
            issues.append(_issue("error", f"{path}.options", "Radio Group requires 2 to 10 options.", "RADIO_OPTS_COUNT"))
        if sum(1 for o in opts if o.get("default")) > 1:
            issues.append(_issue("error", f"{path}.options", "Radio Group allows max 1 default option.", "RADIO_MULTI_DEFAULT"))
        _validate_choice_options(opts, f"{path}.options", issues)
    elif ctype == ComponentType.CHECKBOX_GROUP:
        opts = comp.get("options") or []
        if not (LIMITS["CHECKBOX_GROUP_OPTIONS_MIN"] <= len(opts) <= LIMITS["CHECKBOX_GROUP_OPTIONS_MAX"]):
            issues.append(_issue("error", f"{path}.options", "Checkbox Group requires 1 to 10 options.", "CHECKBOX_OPTS_COUNT"))
        _validate_choice_options(opts, f"{path}.options", issues)


def _validate_choice_options(opts: list[dict[str, Any]], path: str, issues: list[dict[str, str]]) -> None:
    vals: set[str] = set()
    for i, opt in enumerate(opts):
        lbl = str(opt.get("label") or "")
        val = str(opt.get("value") or "")
        if not lbl.strip() or len(lbl) > 100:
            issues.append(_issue("error", f"{path}[{i}].label", "Option label must be 1..100 chars.", "OPT_LABEL"))
        if not val.strip() or len(val) > 100:
            issues.append(_issue("error", f"{path}[{i}].value", "Option value must be 1..100 chars.", "OPT_VALUE"))
        elif val in vals:
            issues.append(_issue("error", f"{path}[{i}].value", f"Duplicate option value '{val}'.", "OPT_DUP_VALUE"))
        vals.add(val)


def _validate_custom_id(raw_id: Any, path: str, seen: set[str], issues: list[dict[str, str]]) -> None:
    cid = str(raw_id or "").strip()
    if not cid:
        issues.append(_issue("error", path, "custom_id is required.", "CUSTOM_ID_EMPTY"))
        return
    if len(cid) > LIMITS["CUSTOM_ID_MAX"]:
        issues.append(_issue("error", path, f"custom_id exceeds {LIMITS['CUSTOM_ID_MAX']} chars.", "CUSTOM_ID_LEN"))
    if cid in seen:
        issues.append(_issue("error", path, f"Duplicate custom_id '{cid}'.", "CUSTOM_ID_DUPLICATE"))
    seen.add(cid)


def _validate_select_common(comp: dict[str, Any], path: str, seen_ids: set[str], issues: list[dict[str, str]], *, in_modal: bool) -> None:
    _validate_custom_id(comp.get("custom_id"), f"{path}.custom_id", seen_ids, issues)
    min_v = _int_or_issue(comp.get("min_values"), 1, f"{path}.min_values", issues, "SELECT_MIN_INT")
    max_v = _int_or_issue(comp.get("max_values"), 1, f"{path}.max_values", issues, "SELECT_MAX_INT")
    if min_v < 0 or min_v > 25 or max_v < 1 or max_v > 25 or min_v > max_v:
        issues.append(_issue("error", path, "Select min_values (0..25) must be <= max_values (1..25).", "SELECT_BOUNDS"))
    if in_modal and comp.get("required", True) and min_v == 0:
        issues.append(_issue("error", f"{path}.min_values", "In Modals, min_values must be >= 1 when required is true.", "MODAL_SELECT_REQUIRED_MIN"))
    if _child_type(comp) == ComponentType.STRING_SELECT:
        opts = comp.get("options") or []
        if not (1 <= len(opts) <= LIMITS["SELECT_OPTIONS_MAX"]):
            issues.append(_issue("error", f"{path}.options", f"String Select requires 1 to {LIMITS['SELECT_OPTIONS_MAX']} options.", "STRING_SELECT_OPTS"))
        _validate_choice_options(opts, f"{path}.options", issues)


def validate_project(project_data: dict[str, Any]) -> dict[str, Any]:
    target_mode = str(project_data.get("targetMode") or "bot_channel")
    messages = project_data.get("messages") or []
    modals = project_data.get("modals") or []

    msg_results = [{"index": i, "name": m.get("name", f"Message {i+1}"), "issues": validate_message(m, target_mode=target_mode)} for i, m in enumerate(messages)]
    modal_results = [{"index": i, "name": md.get("name", f"Modal {i+1}"), "issues": validate_modal(md)} for i, md in enumerate(modals)]

    all_issues = [it for r in msg_results for it in r["issues"]] + [it for r in modal_results for it in r["issues"]]
    error_count = sum(1 for x in all_issues if x["severity"] == "error")
    warning_count = sum(1 for x in all_issues if x["severity"] == "warning")
    return {
        "valid": error_count == 0,
        "errorCount": error_count,
        "warningCount": warning_count,
        "messages": msg_results,
        "modals": modal_results,
    }
