#!/usr/bin/env python3
"""Giá 0 và giá có số không gắn vào một mã thật trên Sheet."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from generate_catalog_pages import (  # noqa: E402
    annotate_product,
    assert_priced_markup,
    assert_unpriced_markup,
    build_ia,
    build_product_page,
)


def page(gia, ton=4):
    ia = build_ia(
        {
            "linh_vuc": [
                {"id": "vpp", "ten": "Văn phòng phẩm", "slug": "vpp", "sort": 1, "nhomIds": ["giay"]}
            ],
            "nhom": [
                {"TenNhom": "Giấy", "id": "giay", "slug": "giay", "linhVucId": "vpp", "STT": 1}
            ],
        }
    )
    product = {
        "ma": "TEST1",
        "ten": "Giấy thử không có trên Sheet",
        "nhom": "Giấy",
        "gia": gia,
        "dvt": "Ram",
        "ton": ton,
        "thuongHieu": "Hãng thử",
        "quyCach": "70gsm",
        "anh": "",
        "_file": "test1-giay-thu.html",
    }
    annotate_product(product, ia)
    html = build_product_page(product, ["Giấy"], {"Giấy": "nhom-giay.html"}, [], ia)
    return product, html


class PriceMarkupTests(unittest.TestCase):
    def test_zero_price_omits_offer_and_uses_contact_label(self):
        product, html = page(0)
        assert_unpriced_markup(product, html)
        self.assertIn("Khánh Hòa", html)

    def test_blank_price_matches_zero(self):
        product, html = page("")
        assert_unpriced_markup(product, html)

    def test_priced_offer_follows_the_amount_on_the_product(self):
        product, html = page(18000)
        assert_priced_markup(product, html)
        self.assertIn("18.000 ₫ / Ram", html)
        self.assertNotIn('"price":"0"', html)


if __name__ == "__main__":
    unittest.main()
