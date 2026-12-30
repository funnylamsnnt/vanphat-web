#!/usr/bin/env python3
"""Ngày hiệu lực khuyến mãi và chữ đã chốt tháng 01/2027."""
from __future__ import annotations

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "khuyen-mai.json").read_text(encoding="utf-8"))

JAN_SENTENCE = (
    "Khuyến mãi tháng 01/2027: Tặng 02 chai nước suối Vikoda 350ml cho đơn hàng "
    "từ 1.000.000đ trở lên (đã gồm VAT). Áp dụng 01/01 – 31/01/2027."
)


def active(row: dict, day: str) -> bool:
    start = str(row.get("start") or "").strip()
    end = str(row.get("end") or "").strip()
    if start and day < start:
        return False
    if end and day > end:
        return False
    return True


class KhuyenMaiTest(unittest.TestCase):
    def test_thang_12_con_den_het_31(self) -> None:
        row = DATA["VP626"]
        self.assertTrue(active(row, "2026-12-31"))
        self.assertFalse(active(row, "2027-01-01"))
        self.assertEqual(row["headline"], "MUA 2 THÙNG TẶNG 1 REAM")

    def test_thang_01_tu_01_den_het_31(self) -> None:
        for ma in ("VP336", "VP346"):
            row = DATA[ma]
            self.assertFalse(active(row, "2026-12-31"))
            self.assertTrue(active(row, "2027-01-01"))
            self.assertTrue(active(row, "2027-01-31"))
            self.assertFalse(active(row, "2027-02-01"))
            self.assertEqual(row["hotline"], "0398 269 399")
            self.assertEqual(row["sentence"], JAN_SENTENCE)
            self.assertEqual(row["detail"], "Cho đơn hàng từ 1.000.000đ trở lên")
            self.assertNotIn("từ trên 1.000.000", json.dumps(row, ensure_ascii=False))
            self.assertEqual(row["theme"], "tet")

    def test_anh_desktop_dung_file_da_duyet(self) -> None:
        png = ROOT / "assets/km-thang-01/PA-B-tet-desktop-1920x640.png"
        webp = ROOT / "assets/km-thang-01/PA-B-tet-desktop-1920x640.webp"
        self.assertTrue(png.is_file() and png.stat().st_size > 1000)
        self.assertTrue(webp.is_file() and webp.stat().st_size > 1000)
        self.assertEqual(DATA["VP336"]["desktop_png"], "assets/km-thang-01/PA-B-tet-desktop-1920x640.png")
        self.assertTrue(DATA["VP336"].get("home") is True)
        self.assertFalse(DATA["VP346"].get("home"))


if __name__ == "__main__":
    unittest.main()
