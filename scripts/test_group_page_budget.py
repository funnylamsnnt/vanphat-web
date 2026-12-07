#!/usr/bin/env python3
"""Trang nhóm dài không vượt 500 KB và không bỏ SKU.

Catalog đang phát hành phải ra đúng file HTML hiện có. Thêm sáu mã giả
vào Dụng cụ VP phải vẫn dưới ngưỡng. Mã giả có tiền tố VPTEST để không
trùng mã thật khi sheet thêm VP630–VP635. Nhóm nhân bản phải được tách
trang, mỗi trang còn lightbox và mục lục đủ mã.
"""
from __future__ import annotations

import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from generate_catalog_pages import (  # noqa: E402
    HTML_PAGE_MAX,
    REACH_RE,
    STATIC_HTML,
    annotate_product,
    build_group_pages,
    build_ia,
    category_filename,
    group_names,
    index_products,
    product_filename,
    refresh_static_chrome,
)

CARD_RE = re.compile(r"<article\b([^>]*)>(.*?)</article>", re.S)
MA_RE = re.compile(r'data-ma="([^"]+)"')


def load_catalog() -> tuple[dict, dict, dict[str, list[dict]], dict[str, str]]:
    data = json.loads((ROOT / "data" / "products.json").read_text(encoding="utf-8"))
    ia = build_ia(data)
    products = [dict(item) for item in data["sanpham"]]
    for product in products:
        annotate_product(product, ia)
    by_group, _used = index_products(products)
    groups = group_names(ia, list(by_group))
    for name in groups:
        by_group.setdefault(name, [])
    files = {name: category_filename(name) for name in groups}
    return data, ia, by_group, files


def unused_tool_codes(existing: set[str], count: int = 6) -> list[str]:
    """Sáu mã giả không nằm trong catalog đang phát hành.

    VP630–VP635 từng là mã giả. Khi sheet thêm đúng các mã đó, trang nhóm
    in mỗi mã hai lần và test đếm 2 thay vì 1. Tiền tố VPTEST không trùng
    dạng mã phát hành VP cộng số.
    """
    codes: list[str] = []
    n = 900001
    while len(codes) < count:
        code = f"VPTEST{n}"
        if code not in existing:
            codes.append(code)
        n += 1
        if n > 910000:
            raise AssertionError("hết dải mã giả")
    return codes


def pages_for(nhom: str, products: list[dict], ia: dict, groups: list[str], files: dict) -> list[tuple[str, str]]:
    return build_group_pages(nhom, products, groups, files, ia)


def card_blobs(html: str) -> list[str]:
    blobs = []
    for attrs, body in CARD_RE.findall(html):
        if "product-card" not in attrs:
            continue
        blobs.append(attrs + body)
    return blobs


def assert_lightbox(test: unittest.TestCase, html: str) -> None:
    blobs = card_blobs(html)
    test.assertGreater(len(blobs), 0)
    priced = 0
    for blob in blobs:
        test.assertIn("data-product-zoom", blob)
        test.assertIn("data-add-cart", blob)
        test.assertIn("data-qty-minus", blob)
        test.assertIn("data-qty-plus", blob)
        test.assertIn("data-qty-input", blob)
        if "Thêm vào giỏ" in blob:
            priced += 1
        else:
            test.assertIn("Chat Zalo", blob)
    test.assertGreater(priced, 0)


class GroupPageBudgetTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.data, cls.ia, cls.by_group, cls.files = load_catalog()
        cls.groups = group_names(cls.ia, list(cls.by_group))

    def test_published_group_page_matches_disk_and_stays_under_limit(self) -> None:
        slugs = [lv.get("slug") for lv in self.ia["linh_vuc"]]
        self.assertEqual(slugs, ["vpp", "nuoc-banh", "dien-gia-dung"])
        nhom = "Dụng cụ VP"
        pages = pages_for(nhom, self.by_group[nhom], self.ia, self.groups, self.files)
        self.assertEqual([name for name, _html in pages], ["nhom-dung-cu-vp.html"])
        html = pages[0][1]
        self.assertLessEqual(len(html.encode("utf-8")), HTML_PAGE_MAX)
        self.assertNotIn("group-pager", html)
        disk = (ROOT / "san-pham" / "nhom-dung-cu-vp.html").read_text(encoding="utf-8")
        self.assertEqual(html, disk)
        assert_lightbox(self, html)
        self.assertEqual(len(card_blobs(html)), len(self.by_group[nhom]))

    def test_six_new_tools_stay_on_one_page(self) -> None:
        nhom = "Dụng cụ VP"
        products = [dict(item) for item in self.by_group[nhom]]
        published = {str(item.get("ma") or "") for item in self.data["sanpham"]}
        new_codes = unused_tool_codes(published)
        self.assertTrue(all(code.startswith("VPTEST") for code in new_codes))
        self.assertTrue(all(code not in published for code in new_codes))
        template = products[0]
        for offset, code in enumerate(new_codes):
            item = dict(template)
            item["ma"] = code
            item["ten"] = f"Dụng cụ thử {code} cho văn phòng Mỹ Gia"
            item["gia"] = 12000 + offset * 1000
            item["_file"] = product_filename(item)
            products.append(item)
        pages = pages_for(nhom, products, self.ia, self.groups, self.files)
        self.assertEqual(len(pages), 1, [name for name, html in pages])
        name, html = pages[0]
        self.assertEqual(name, "nhom-dung-cu-vp.html")
        self.assertLessEqual(len(html.encode("utf-8")), HTML_PAGE_MAX)
        self.assertNotIn('class="group-pager"', html)
        assert_lightbox(self, html)
        found = MA_RE.findall(html)
        for code in new_codes:
            self.assertEqual(found.count(code), 1)
        for product in products:
            self.assertIn(f'href="{product["_file"]}"', html)
            self.assertIn(f'data-ma="{product["ma"]}"', html)
        self.assertNotIn("Không đưa lên web", html)

    def test_oversized_group_splits_without_dropping_skus(self) -> None:
        nhom = "Dụng cụ VP"
        source = self.by_group[nhom]
        products: list[dict] = []
        for copy in range(3):
            for product in source:
                item = dict(product)
                item["ma"] = f"{product['ma']}X{copy}"
                item["_file"] = product_filename(item)
                products.append(item)
        pages = pages_for(nhom, products, self.ia, self.groups, self.files)
        self.assertGreaterEqual(len(pages), 2)
        seen: list[str] = []
        titles: list[str] = []
        for name, html in pages:
            size = len(html.encode("utf-8"))
            self.assertLessEqual(size, HTML_PAGE_MAX, name)
            self.assertIn("CollectionPage", html)
            self.assertIn("ItemList", html)
            self.assertIn('class="group-pager-wrap"', html)
            self.assertIn('class="chip-row group-pager"', html)
            self.assertIn("data-product-zoom", html)
            assert_lightbox(self, html)
            seen.extend(MA_RE.findall(html))
            title = html.split("<title>", 1)[1].split("</title>", 1)[0]
            titles.append(title)
            self.assertLessEqual(len(title), 70)
        self.assertEqual(sorted(seen), sorted(item["ma"] for item in products))
        self.assertEqual(len(titles), len(set(titles)))
        first = pages[0][1]
        nav = first.split('class="sku-anchor-nav"', 1)[1].split("</nav>", 1)[0]
        for item in products:
            self.assertIn(f'href="{item["_file"]}"', nav)
        self.assertIn('href="nhom-dung-cu-vp-2.html"', first)
        self.assertNotIn("Không đưa lên web", first)


class CskhChromeIdempotentTest(unittest.TestCase):
    def test_refresh_does_not_nest_topbar_or_grow_blank_lines(self) -> None:
        from generate_catalog_pages import assert_cskh_chrome_idempotent

        assert_cskh_chrome_idempotent()
        for rel in STATIC_HTML:
            text = (ROOT / rel).read_text(encoding="utf-8")
            prefix = "../" if "/" in rel else ""
            once = refresh_static_chrome(text, prefix)
            if 'http-equiv="refresh"' in once:
                once = REACH_RE.sub("", once)
            twice = refresh_static_chrome(once, prefix)
            if 'http-equiv="refresh"' in twice:
                twice = REACH_RE.sub("", twice)
            self.assertEqual(once.count('class="topbar-phones"'), text.count('class="topbar-phones"'), rel)
            self.assertEqual(twice, once, rel)
            self.assertEqual(once, text, rel)


if __name__ == "__main__":
    unittest.main()
