#!/usr/bin/env python3
"""Độ tươi catalog và kế hoạch một issue catalog-stale. Không gọi mạng."""
from __future__ import annotations

import json
import subprocess
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from check_catalog_freshness import STALE_AFTER_SECONDS, assess, assess_path  # noqa: E402
from update_catalog_stale_issue import plan_issue_actions  # noqa: E402

NOW = datetime(2026, 12, 4, 2, 0, tzinfo=timezone.utc)


class FreshnessTests(unittest.TestCase):
    def test_ok_inside_24h_and_stale_after(self):
        fresh = assess({"lastCheckAt": "2026-12-04T01:00:00Z"}, NOW)
        self.assertEqual(fresh.status, "OK")
        self.assertTrue(fresh.line.startswith("OK "))
        edge = assess({"lastCheckAt": (NOW - timedelta(seconds=STALE_AFTER_SECONDS)).strftime("%Y-%m-%dT%H:%M:%SZ")}, NOW)
        self.assertEqual(edge.status, "OK")
        late = assess({"lastCheckAt": "2026-12-02T01:59:59Z"}, NOW)
        self.assertEqual(late.status, "STALE")
        self.assertTrue(late.line.startswith("STALE > 24h "))

    def test_missing_or_bad_timestamp_is_stale_and_script_exits_0(self):
        self.assertEqual(assess({}, NOW).status, "STALE")
        self.assertEqual(assess({"lastCheckAt": "không phải giờ"}, NOW).status, "STALE")
        self.assertEqual(assess({"web": {"lastCheckAt": "2026-12-04T01:30:00Z"}}, NOW).status, "OK")
        missing = ROOT / "scripts" / "khong-co-sync-state.json"
        self.assertEqual(assess_path(missing, NOW).status, "STALE")
        proc = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "check_catalog_freshness.py")],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0)
        self.assertTrue(proc.stdout.startswith("OK ") or proc.stdout.startswith("STALE > 24h "))

    def test_one_issue_plan(self):
        self.assertEqual(plan_issue_actions("OK", []), [])
        self.assertEqual(
            plan_issue_actions("OK", [{"number": 5}, {"number": 2}]),
            [{"op": "close", "number": 2}, {"op": "close", "number": 5}],
        )
        self.assertEqual(plan_issue_actions("STALE", []), [{"op": "create"}])
        self.assertEqual(plan_issue_actions("STALE", [{"number": 9}]), [{"op": "update", "number": 9}])
        self.assertEqual(
            plan_issue_actions("STALE", [{"number": 9}, {"number": 3}]),
            [{"op": "update", "number": 3}, {"op": "close", "number": 9}],
        )

    def test_workflow_has_no_secrets_and_does_not_fail_on_stale(self):
        text = (ROOT / ".github" / "workflows" / "catalog-freshness.yml").read_text(encoding="utf-8")
        for banned in ("GDRIVE_SA_JSON", "LIVE_BRIDGE", "GH_PUSH_TOKEN", "BEGIN PRIVATE KEY", "secrets."):
            self.assertNotIn(banned, text)
        self.assertIn("catalog-stale", text)
        self.assertIn("check_catalog_freshness.py", text)
        self.assertIn("issues: write", text)
        script = (ROOT / "scripts" / "check_catalog_freshness.py").read_text(encoding="utf-8")
        self.assertIn("return 0", script)
        state = json.loads((ROOT / "scripts" / "sync_state.json").read_text(encoding="utf-8"))
        self.assertIn("lastCheckAt", state)


if __name__ == "__main__":
    unittest.main()
