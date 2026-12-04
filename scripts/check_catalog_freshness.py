#!/usr/bin/env python3
"""Báo catalog còn tươi hay đã quá 24 giờ kể từ lastCheckAt.

Đọc scripts/sync_state.json. Luôn thoát 0. In một dòng:

    OK lastCheckAt=<iso> age_hours=<n>
    STALE > 24h lastCheckAt=<iso> age_hours=<n>

Không gọi mạng. Không cần secret.
"""
from __future__ import annotations

import json
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE_PATH = ROOT / "scripts" / "sync_state.json"
STALE_AFTER_SECONDS = 24 * 60 * 60

sys.path.insert(0, str(ROOT / "scripts"))
from sync_products_from_excel import state_last_check_at  # noqa: E402


@dataclass(frozen=True)
class Freshness:
    status: str
    last_check_at: str
    age_seconds: float | None

    @property
    def line(self) -> str:
        hours = "" if self.age_seconds is None else f"{self.age_seconds / 3600:.1f}"
        if self.status == "OK":
            return f"OK lastCheckAt={self.last_check_at} age_hours={hours}"
        return f"STALE > 24h lastCheckAt={self.last_check_at} age_hours={hours}"


def parse_iso(value: str) -> datetime | None:
    text = (value or "").strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def assess(state: dict, now: datetime | None = None) -> Freshness:
    moment = now or datetime.now(timezone.utc)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    moment = moment.astimezone(timezone.utc)
    raw = state_last_check_at(state if isinstance(state, dict) else {})
    parsed = parse_iso(raw)
    if parsed is None:
        return Freshness("STALE", raw, None)
    age = (moment - parsed).total_seconds()
    status = "OK" if age <= STALE_AFTER_SECONDS else "STALE"
    return Freshness(status, raw, age)


def assess_path(path: Path, now: datetime | None = None) -> Freshness:
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return Freshness("STALE", "", None)
    if not isinstance(state, dict):
        return Freshness("STALE", "", None)
    return assess(state, now)


def main() -> int:
    print(assess_path(STATE_PATH).line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
