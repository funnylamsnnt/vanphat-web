#!/usr/bin/env python3
"""Mở, cập nhật hoặc đóng đúng một issue nhãn catalog-stale.

Không cần secret trong repo. Trên Actions dùng GITHUB_TOKEN mặc định.
Thoát 0 khi catalog cũ (đã mở hoặc cập nhật issue) và khi catalog tươi
(đã đóng issue). Thoát khác 0 chỉ khi gọi GitHub lỗi lúc Actions đang chạy.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from check_catalog_freshness import STATE_PATH, assess_path  # noqa: E402

LABEL = "catalog-stale"
TITLE = "Catalog chưa được kiểm quá 24 giờ"
LABEL_COLOR = "B60205"
LABEL_DESC = "Bot chưa đưa lastCheckAt lên main trong 24 giờ"


def plan_issue_actions(status: str, open_issues: list[dict]) -> list[dict]:
    """Một issue đang mở. Cũ thì tạo hoặc cập nhật issue số nhỏ nhất, đóng phần dư. Tươi thì đóng hết."""
    numbers = sorted(int(item["number"]) for item in open_issues if item.get("number") is not None)
    if status == "OK":
        return [{"op": "close", "number": number} for number in numbers]
    if not numbers:
        return [{"op": "create"}]
    keep = numbers[0]
    actions = [{"op": "update", "number": keep}]
    actions.extend({"op": "close", "number": number} for number in numbers[1:])
    return actions


def issue_body(line: str) -> str:
    return (
        "Kiểm tra không cần secret, đọc `scripts/sync_state.json` trường `lastCheckAt`.\n\n"
        f"Trạng thái: `{line}`\n\n"
        "Bot Bán hàng & Web cần ghi `lastCheckAt` mỗi lượt 8:09 và 14:09, kể cả khi catalog không đổi, "
        "rồi đưa mốc đó lên `main`. Khi mốc còn trong 24 giờ, workflow này đóng issue.\n"
    )


def _token() -> str:
    return (os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or "").strip()


def _repo() -> str:
    return (os.environ.get("GITHUB_REPOSITORY") or os.environ.get("REPO") or "").strip()


def _gh(args: list[str], token: str, repo: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["GH_TOKEN"] = token
    return subprocess.run(
        ["gh", *args, "--repo", repo],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
        env=env,
    )


def _fail(message: str) -> int:
    print(message, file=sys.stderr)
    if os.environ.get("GITHUB_ACTIONS") == "true":
        return 1
    return 0


def ensure_label(token: str, repo: str) -> int | None:
    listed = _gh(["label", "list", "--search", LABEL, "--limit", "20", "--json", "name"], token, repo)
    if listed.returncode != 0:
        return _fail(listed.stderr.strip() or "không đọc được nhãn")
    try:
        names = {item.get("name") for item in json.loads(listed.stdout or "[]")}
    except json.JSONDecodeError:
        return _fail("danh sách nhãn không phải JSON")
    if LABEL in names:
        return None
    created = _gh(
        ["label", "create", LABEL, "--color", LABEL_COLOR, "--description", LABEL_DESC],
        token,
        repo,
    )
    if created.returncode != 0:
        return _fail(created.stderr.strip() or "không tạo được nhãn")
    return None


def open_issues(token: str, repo: str) -> tuple[list[dict] | None, int | None]:
    listed = _gh(
        ["issue", "list", "--label", LABEL, "--state", "open", "--limit", "20", "--json", "number,title"],
        token,
        repo,
    )
    if listed.returncode != 0:
        return None, _fail(listed.stderr.strip() or "không đọc được issue")
    try:
        payload = json.loads(listed.stdout or "[]")
    except json.JSONDecodeError:
        return None, _fail("danh sách issue không phải JSON")
    if not isinstance(payload, list):
        return None, _fail("danh sách issue không phải mảng")
    return payload, None


def apply_actions(actions: list[dict], line: str, token: str, repo: str) -> int:
    body = issue_body(line)
    for action in actions:
        op = action["op"]
        if op == "create":
            result = _gh(["issue", "create", "--title", TITLE, "--label", LABEL, "--body", body], token, repo)
        elif op == "update":
            number = str(action["number"])
            result = _gh(["issue", "edit", number, "--title", TITLE, "--body", body], token, repo)
            if result.returncode == 0:
                result = _gh(["issue", "comment", number, "--body", f"Cập nhật: `{line}`"], token, repo)
        elif op == "close":
            number = str(action["number"])
            comment = "Catalog đã trong 24 giờ." if line.startswith("OK") else "Đóng vì đã có một issue catalog-stale."
            result = _gh(["issue", "close", number, "--comment", comment], token, repo)
        else:
            return _fail(f"việc không rõ: {op}")
        if result.returncode != 0:
            return _fail(result.stderr.strip() or f"gh {op} lỗi")
        print(result.stdout.strip())
    return 0


def main() -> int:
    report = assess_path(STATE_PATH)
    print(report.line)
    actions = plan_issue_actions(report.status, [])
    token = _token()
    repo = _repo()
    if not token or not repo:
        print("không có token hoặc repo, chỉ in trạng thái")
        print(json.dumps(actions, ensure_ascii=False))
        return 0 if os.environ.get("GITHUB_ACTIONS") != "true" else _fail("Actions thiếu GITHUB_TOKEN hoặc GITHUB_REPOSITORY")
    label_error = ensure_label(token, repo)
    if label_error:
        return label_error
    found, error = open_issues(token, repo)
    if error:
        return error
    actions = plan_issue_actions(report.status, found or [])
    if not actions:
        print("không có issue catalog-stale đang mở")
        return 0
    return apply_actions(actions, report.line, token, repo)


if __name__ == "__main__":
    raise SystemExit(main())
