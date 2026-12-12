#!/usr/bin/env python3
"""Đường JSON Sheet và đường xlsx cùng dữ liệu phải ra cùng catalog."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from openpyxl import Workbook  # noqa: E402

from sync_products_from_excel import (  # noqa: E402
    SOURCE_SHEET_ID,
    SHEET_CATALOG,
    SHEET_PARTNER,
    export,
    export_from_sheets,
    note_sheet_source,
    parse_sheet_modified,
)

HEADER = [
    "Nhóm",
    "Mã SP",
    "Tên sản phẩm",
    "ĐVT",
    "Đơn giá",
    "Link hình ảnh",
    "",
    "",
    "",
    "",
    "Tồn kho",
    "Thương hiệu",
    "Quy cách",
]
CATALOG = [
    HEADER,
    ["Giấy", "VP9001", "Giấy A4 thử", "Ram", 69000, "", "", "", "", "", 5, "IK", "70gsm"],
    ["Giấy", "VP9002", "Giấy A5 thử", "Ram", "15.000", "https://example.com/a.jpg", "", "", "", "", 0, "", ""],
    ["Không đưa lên web", "VP9003", "Nội bộ", "Cái", 1000, "", "", "", "", "", 1, "", ""],
    ["Khác", "VP9004", "Linh tinh", "Cái", 0, "", "", "", "", "", 0, "", ""],
    ["", "VP9005", "Trống nhóm", "Cái", 1, "Không có hàng", "", "", "", "", 2, "", ""],
    [None, None, None, None, None, None, None, None, None, None, None, None, None],
]
POLICY = [["Hạng", "Chiết khấu"], ["Đối tác", "5%"]]
MODIFIED = "2026-12-12T02:46:38Z"


def write_xlsx(path: Path) -> None:
    wb = Workbook()
    catalog = wb.active
    catalog.title = SHEET_CATALOG
    for row in CATALOG:
        catalog.append(list(row))
    policy = wb.create_sheet(SHEET_PARTNER)
    for row in POLICY:
        policy.append(list(row))
    wb.save(path)


def body(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    data.pop("syncedFrom", None)
    return data


class SheetSyncTests(unittest.TestCase):
    def test_sheet_json_matches_xlsx_built_from_the_same_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            prev = {
                "sanpham": [
                    {
                        "ma": "VP9001",
                        "ten": "Giấy A4 thử",
                        "gia": 1000,
                        "anh": "https://example.com/old.jpg",
                    }
                ]
            }
            text = json.dumps(prev, ensure_ascii=False)
            xlsx = folder / "nguon.xlsx"
            write_xlsx(xlsx)
            out_xlsx = folder / "tu-xlsx.json"
            out_sheet = folder / "tu-sheet.json"
            out_xlsx.write_text(text, encoding="utf-8")
            out_sheet.write_text(text, encoding="utf-8")
            stats_xlsx = export(xlsx, out_xlsx)
            stats_sheet = export_from_sheets(
                {SHEET_CATALOG: CATALOG, SHEET_PARTNER: POLICY},
                out_sheet,
                sheet_modified=MODIFIED,
            )
            self.assertEqual(body(out_xlsx), body(out_sheet))
            web = body(out_sheet)["sanpham"]
            by_ma = {item["ma"]: item for item in web}
            self.assertEqual(list(by_ma), ["VP9001", "VP9002"])
            self.assertEqual(by_ma["VP9001"]["anh"], "https://example.com/old.jpg")
            self.assertEqual(by_ma["VP9001"]["gia"], 69000)
            self.assertEqual(by_ma["VP9001"]["thuongHieu"], "IK")
            self.assertEqual(by_ma["VP9001"]["quyCach"], "70gsm")
            self.assertEqual(by_ma["VP9002"]["gia"], 15000)
            self.assertEqual(by_ma["VP9002"]["anh"], "https://example.com/a.jpg")
            self.assertNotIn("VP9003", by_ma)
            self.assertNotIn("VP9004", by_ma)
            self.assertNotIn("VP9005", by_ma)
            self.assertEqual(stats_xlsx["excludedGroups"], stats_sheet["excludedGroups"])
            self.assertEqual(stats_xlsx["heldUnmappedGroups"], stats_sheet["heldUnmappedGroups"])
            self.assertEqual(stats_xlsx["priceChanges"], stats_sheet["priceChanges"])
            self.assertEqual(stats_xlsx["partnerPolicyRows"], 1)
            self.assertEqual(stats_sheet["partnerPolicyRows"], 1)
            self.assertEqual(stats_sheet["sourceFileId"], SOURCE_SHEET_ID)
            self.assertEqual(stats_sheet["sheetModifiedTime"], MODIFIED)
            self.assertEqual(body(out_sheet)["hotline"], "0398 269 399")

    def test_sheet_modified_and_state_note(self):
        self.assertEqual(parse_sheet_modified(MODIFIED), MODIFIED)
        with self.assertRaises(SystemExit):
            parse_sheet_modified("hom-qua")
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sync_state.json"
            path.write_text(
                json.dumps(
                    {
                        "source": {"kind": "google_sheet", "fileId": "cu", "sheet": "x"},
                        "excel": {"role": "giữ nguyên"},
                        "lastCheckAt": "2026-12-01T00:00:00Z",
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            note_sheet_source(MODIFIED, path=path)
            state = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(state["source"]["fileId"], SOURCE_SHEET_ID)
            self.assertEqual(state["source"]["sheetModifiedTime"], MODIFIED)
            self.assertEqual(state["source"]["sheet"], SHEET_CATALOG)
            self.assertEqual(state["excel"]["role"], "giữ nguyên")
            self.assertEqual(state["lastCheckAt"], "2026-12-01T00:00:00Z")


if __name__ == "__main__":
    unittest.main()
