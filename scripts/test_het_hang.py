#!/usr/bin/env python3
"""Nhãn Hết hàng chỉ theo data/het-hang.json, không theo cột tồn."""
from __future__ import annotations

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIST_PATH = ROOT / "data" / "het-hang.json"
PRODUCTS_PATH = ROOT / "data" / "products.json"


def load_codes() -> list[str]:
    raw = json.loads(LIST_PATH.read_text(encoding="utf-8"))
    if isinstance(raw, list):
        rows = raw
    elif isinstance(raw, dict):
        rows = raw.get("ma") or []
    else:
        rows = []
    return [str(ma).strip().upper() for ma in rows if str(ma).strip()]


class HetHangTest(unittest.TestCase):
    def test_manual_list_has_requested_codes(self) -> None:
        codes = load_codes()
        self.assertIn("VP648", codes)
        self.assertIn("VP675", codes)
        self.assertEqual(len(codes), len(set(codes)))

    def test_label_is_not_driven_by_ton(self) -> None:
        products = json.loads(PRODUCTS_PATH.read_text(encoding="utf-8")).get("sanpham") or []
        listed = set(load_codes())
        zero = [
            str(item.get("ma") or "").strip().upper()
            for item in products
            if item.get("ton") is not None and float(item.get("ton") or 0) <= 0
        ]
        unmarked = [ma for ma in zero if ma and ma not in listed]
        self.assertGreater(len(unmarked), 10)
        sample = unmarked[0]
        pages = list((ROOT / "san-pham").glob(sample.lower() + "-*.html"))
        self.assertTrue(pages, sample)
        text = pages[0].read_text(encoding="utf-8")
        self.assertNotIn('class="product-oos', text)
        self.assertNotIn("data-het-hang", text)

    def test_listed_pages_keep_cart_and_label(self) -> None:
        products = {
            str(item.get("ma") or "").strip().upper(): item
            for item in json.loads(PRODUCTS_PATH.read_text(encoding="utf-8")).get("sanpham") or []
        }
        group = (ROOT / "san-pham" / "nhom-but-muc.html").read_text(encoding="utf-8")
        for ma in ("VP648", "VP675"):
            item = products[ma]
            pages = list((ROOT / "san-pham").glob(ma.lower() + "-*.html"))
            self.assertTrue(pages, ma)
            detail = pages[0].read_text(encoding="utf-8")
            self.assertIn("Hết hàng", detail)
            self.assertIn('class="product-oos', detail)
            self.assertIn("data-add-cart", detail)
            self.assertIn("Chat Zalo", detail)
            self.assertIn("tel:0398269399", detail)
            self.assertIn(f'data-ma="{ma}"', group)
            self.assertIn("Hết hàng", group)
            self.assertGreater(float(item.get("gia") or 0), 0)


if __name__ == "__main__":
    unittest.main()
