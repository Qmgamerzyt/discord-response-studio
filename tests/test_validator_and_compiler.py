"""Tests for Discord API v10 payload compilation, validation constraints, and code export."""
from __future__ import annotations

import json
from pathlib import Path

from backend.discord_api.compiler import compile_message_payload, compile_modal_payload
from backend.discord_api.constants import MessageFlags
from backend.discord_api.exporter import generate_discordjs_code
from backend.discord_api.validator import validate_message, validate_modal, validate_project


def test_examples_are_100_percent_valid():
    ex_dir = Path(__file__).resolve().parent.parent / "examples"
    files = list(ex_dir.glob("*.json"))
    assert len(files) >= 3
    for f in files:
        proj = json.loads(f.read_text(encoding="utf-8"))
        res = validate_project(proj)
        assert res["valid"] is True, f"{f.name} had errors: {res}"
        assert res["errorCount"] == 0


def test_components_v2_disallows_content_and_embeds():
    bad_v2 = {
        "useComponentsV2": True,
        "content": "Illegal content with V2 flag",
        "embeds": [{"title": "Illegal embed"}],
        "components": [{"type": 10, "content": "Valid text display"}],
    }
    issues = validate_message(bad_v2, target_mode="bot_channel")
    codes = {i["code"] for i in issues}
    assert "V2_DISALLOWS_CONTENT" in codes
    assert "V2_DISALLOWS_EMBEDS" in codes


def test_duplicate_custom_id_and_component_40_limit():
    dup_msg = {
        "useComponentsV2": False,
        "content": "Hi",
        "components": [
            {
                "type": 1,
                "components": [
                    {"type": 2, "style": 1, "label": "A", "custom_id": "same_id"},
                    {"type": 2, "style": 2, "label": "B", "custom_id": "same_id"},
                ],
            }
        ],
    }
    issues = validate_message(dup_msg, target_mode="bot_channel")
    assert any(i["code"] == "CUSTOM_ID_DUPLICATE" for i in issues)

    # 41 components in V2 -> exceeds 40 max
    many_v2 = {
        "useComponentsV2": True,
        "components": [{"type": 10, "content": f"Item {i}"} for i in range(41)],
    }
    issues_many = validate_message(many_v2, target_mode="bot_channel")
    assert any(i["code"] == "V2_COMPONENT_COUNT_LIMIT" for i in issues_many)


def test_webhook_username_forbidden_substrings_and_endpoint_differences():
    msg = {
        "useComponentsV2": False,
        "content": "Hello",
        "flags": {"ephemeral": True},
        "sticker_ids": ["123456789012345678"],
        "message_reference": {"enabled": True, "type": 0, "message_id": "123456789012345678"},
        "webhook_options": {"username": "Official Discord Helper"},
    }
    wh_issues = validate_message(msg, target_mode="webhook")
    wh_codes = {i["code"] for i in wh_issues}
    assert "WEBHOOK_USERNAME_FORBIDDEN" in wh_codes
    assert "EPHEMERAL_UNSUPPORTED_ENDPOINT" in wh_codes

    # Compiled webhook payload omits ephemeral flag, stickers, and message_reference
    wh_payload = compile_message_payload(msg, target_mode="webhook")
    assert "sticker_ids" not in wh_payload
    assert "message_reference" not in wh_payload
    assert (wh_payload.get("flags", 0) & int(MessageFlags.EPHEMERAL)) == 0

    # Compiled interaction_callback wraps in {type: 4, data: {...}} and preserves EPHEMERAL (64)
    ic_payload = compile_message_payload(msg, target_mode="interaction_callback")
    assert ic_payload["type"] == 4
    assert (ic_payload["data"]["flags"] & int(MessageFlags.EPHEMERAL)) == 64


def test_modal_v2_components_compile_and_validate():
    modal = {
        "custom_id": "survey_modal",
        "title": "Developer Survey",
        "components": [
            {"type": 10, "content": "-# Please complete all fields."},
            {
                "type": 18,
                "label": "Experience Level",
                "description": "Years using Discord API",
                "component": {
                    "type": 21,
                    "custom_id": "exp_radio",
                    "required": True,
                    "options": [
                        {"label": "1-2 years", "value": "1_2", "default": True},
                        {"label": "3+ years", "value": "3_plus"},
                    ],
                },
            },
            {
                "type": 18,
                "label": "Upload Log",
                "component": {
                    "type": 19,
                    "custom_id": "log_upload",
                    "min_values": 0,
                    "max_values": 2,
                    "file_types": [".txt", "image"],
                    "required": False,
                },
            },
        ],
    }
    assert validate_modal(modal) == []
    compiled = compile_modal_payload(modal, wrap_callback=True)
    assert compiled["type"] == 9
    assert compiled["data"]["custom_id"] == "survey_modal"
    assert compiled["data"]["components"][1]["type"] == 18
    assert compiled["data"]["components"][1]["component"]["type"] == 21


def test_discordjs_code_generator_includes_v2_and_modal_builders():
    ex_path = Path(__file__).resolve().parent.parent / "examples" / "support-ticket-v2-project.json"
    proj = json.loads(ex_path.read_text(encoding="utf-8"))
    code = generate_discordjs_code(proj, message_index=0, target_mode="interaction_callback")
    assert "ContainerBuilder" in code
    assert "SectionBuilder" in code
    assert "ModalBuilder" in code
    assert "LabelBuilder" in code
    assert "RadioGroupBuilder" in code
    assert "FileUploadBuilder" in code
    assert "MessageFlags.IsComponentsV2" in code


def test_malformed_numeric_fields_return_issues_not_crashes():
    """Garbage types (str where int expected) must yield validation errors, never exceptions."""
    bad_msg = {
        "useComponentsV2": False,
        "content": "hello",
        "message_reference": {"enabled": True, "type": "forward?", "message_id": "123456789012345678"},
        "poll": {"enabled": True, "question": "Q?", "answers": [{"text": "a"}], "duration": "tomorrow"},
        "components": [
            {"type": "row", "components": [{"type": 2, "style": "blue", "label": "Go", "custom_id": "go"}]}
        ],
    }
    issues = validate_message(bad_msg, target_mode="bot_channel")
    codes = {i["code"] for i in issues}
    assert "MREF_TYPE_INT" in codes
    assert "POLL_DURATION_INT" in codes
    assert "COMPONENT_TYPE_INT" in codes

    bad_modal = {
        "custom_id": "m1",
        "title": "T",
        "components": [
            {"type": 18, "label": "L", "component": {"type": "text", "custom_id": "x", "min_length": "long", "max_length": 4000}},
            {"type": 18, "label": "M", "component": {"type": 4, "custom_id": "y", "min_length": "long", "max_length": 4000}},
        ],
    }
    modal_issues = validate_modal(bad_modal)
    modal_codes = {i["code"] for i in modal_issues}
    assert "LABEL_CHILD_INVALID" in modal_codes   # non-int child type rejected safely
    assert "TEXT_INPUT_MIN_INT" in modal_codes    # valid type, garbage min_length


def test_malformed_numeric_fields_compile_without_exceptions():
    """Compiler and exporter must coerce garbage numerics instead of raising ValueError."""
    msg = {
        "useComponentsV2": False,
        "content": "hello",
        "message_reference": {"enabled": True, "type": "nope", "message_id": "123456789012345678"},
        "poll": {"enabled": True, "question": "Q?", "answers": [{"text": "a"}], "duration": "soon"},
        "components": [
            {"type": 1, "components": [
                {"type": 2, "style": "blue", "label": "Go", "custom_id": "go"},
                {"type": 3, "custom_id": "sel", "min_values": "one", "max_values": "5",
                 "options": [{"label": "A", "value": "a"}]},
                "not-a-component",
            ]}
        ],
    }
    payload = compile_message_payload(msg, target_mode="bot_channel")
    row = payload["components"][0]
    assert row["components"][0]["style"] == 1       # garbage style -> default, not crash
    assert row["components"][1]["max_values"] == 5  # numeric string accepted
    assert row["components"][2] == {"type": 0}      # non-dict child tolerated
    assert payload["poll"]["duration"] == 24        # garbage -> default

    code = generate_discordjs_code({"messages": [msg], "modals": [], "workflows": []}, message_index=0)
    assert "ButtonBuilder" in code

    # top-level non-int component type must not raise
    weird = {"useComponentsV2": True, "components": ["just-a-string", 42, {"type": 10, "content": "ok"}]}
    issues = validate_message(weird, target_mode="bot_channel")
    assert any(i["code"] == "COMPONENT_NOT_OBJECT" for i in issues)
    compile_message_payload(weird, target_mode="bot_channel")
