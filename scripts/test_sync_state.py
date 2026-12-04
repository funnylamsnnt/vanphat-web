#!/usr/bin/env python3
"""Schema scripts/sync_state.json và cách đọc tương thích khóa cũ."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from sync_products_from_excel import (  # noqa: E402
    state_excluded_nhom,
    state_last_check_at,
    state_web_runs,
)

STATE_PATH = ROOT / "scripts" / "sync_state.json"
SCHEMA_PATH = ROOT / "scripts" / "sync_state.schema.json"
OLD_SOURCE_ID = "1XaaO5_qTTAdyj8YNBHXOPOuzUbkeXgiK"


def validate(state: dict, schema: dict, path: str = "") -> list[str]:
    errors: list[str] = []
    if schema.get("type") == "object":
        if not isinstance(state, dict):
            return [f"{path or 'gốc'} phải là object"]
        for key in schema.get("required") or []:
            if key not in state:
                errors.append(f"thiếu {path}{key}")
        props = schema.get("properties") or {}
        for key, rule in props.items():
            if key not in state:
                continue
            here = f"{path}{key}"
            value = state[key]
            kind = rule.get("type")
            if kind == "object" and not isinstance(value, dict):
                errors.append(f"{here} phải là object")
                continue
            if kind == "string" and not isinstance(value, str):
                errors.append(f"{here} phải là chuỗi")
                continue
            if isinstance(value, str) and "minLength" in rule and len(value) < rule["minLength"]:
                errors.append(f"{here} quá ngắn")
            if "const" in rule and value != rule["const"]:
                errors.append(f"{here} phải là {rule['const']!r}")
            if kind == "object":
                errors.extend(validate(value, rule, here + "."))
    return errors


class SyncStateTests(unittest.TestCase):
    def test_committed_file_matches_schema(self):
        state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        self.assertEqual(validate(state, schema), [])
        self.assertNotIn("previousDriveFileId", state)
        self.assertNotIn(OLD_SOURCE_ID, STATE_PATH.read_text(encoding="utf-8"))
        self.assertIn("20261119_1435", state["web"]["runs"])
        self.assertNotIn("webSync_20261119_1435", state)
        groups = state_excluded_nhom(state)
        self.assertIn("VP415", groups["Không đưa lên web"])
        self.assertEqual(state_last_check_at(state), state["lastCheckAt"])
        self.assertGreaterEqual(len(state_web_runs(state)), 20)
        self.assertIn("chỉ đọc", state["excel"]["role"].lower())

    def test_old_shape_still_reads(self):
        old = {
            "lastCheckAt": "2026-12-01T00:00:00Z",
            "lastSyncResult": {"excluded_nhom": {"Không đưa lên web": ["VP415"]}},
            "webSync_20261019": {"count": 1},
        }
        self.assertEqual(state_excluded_nhom(old)["Không đưa lên web"], ["VP415"])
        self.assertEqual(state_web_runs(old)["20261019"]["count"], 1)
        self.assertEqual(state_last_check_at(old), "2026-12-01T00:00:00Z")

    def test_web_block_wins_over_legacy_run_key(self):
        both = {
            "web": {
                "lastCheckAt": "2026-12-02T00:00:00Z",
                "lastSyncResult": {"excluded_nhom": {"Không đưa lên web": ["VP642"]}},
                "runs": {"20261019": {"count": 2}},
            },
            "lastSyncResult": {"excluded_nhom": {"Không đưa lên web": ["VP415"]}},
            "webSync_20261019": {"count": 1},
            "webSync_20261204": {"count": 3},
        }
        self.assertEqual(state_excluded_nhom(both)["Không đưa lên web"], ["VP642"])
        self.assertEqual(state_web_runs(both)["20261019"]["count"], 2)
        self.assertEqual(state_web_runs(both)["20261204"]["count"], 3)
        self.assertEqual(state_last_check_at({"web": {"lastCheckAt": "2026-12-02T00:00:00Z"}}), "2026-12-02T00:00:00Z")


if __name__ == "__main__":
    unittest.main()
