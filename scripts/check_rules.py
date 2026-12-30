#!/usr/bin/env python3
"""Kiểm tra quy tắc web trên cây đang có.

1. Mã thuộc nhóm «Không đưa lên web» (sổ trong scripts/sync_state.json và
   mọi sản phẩm có nhóm bị cấm trong data/products.json) không xuất hiện ở
   products.json, catalog-paths, sitemap, HTML.
2. Mọi thẻ sản phẩm khách (article.product-card trong HTML, cardHTML trong
   js/products.js, card_html trong generator) có data-product-zoom.
3. CNAME đúng vanphatcompany.vn và chữ «Đặt hàng online» không trở lại HTML/JS.
4. Hằng công ty trong generator: tên, địa chỉ Mỹ Gia (không Phước Hải),
   hotline duy nhất 0398269399, nhãn Hotline / CSKH, trên bề mặt
   liên hệ, tọa độ 12.2378974 / 109.1662073, Street View đã chốt.
5. Tìm chat (`scripts/test_chat_search.js`) lọc từ hỏi còn dấu, không
   gợi ý món giá 0 (kể cả món đầu nhóm), và không báo khách 0đ.
   Giỏ và sổ đơn (`scripts/test_cart_quote.js`) hiện «Liên hệ báo giá»
   thay cho giá 0, tổng ghi món chưa gồm.
   Xóa chat (`scripts/test_chat_reset.js`) xóa hội thoại và session,
   giữ giỏ và bill. Mọi trang khách dùng cùng `chat-widget.js?v` với `sw.js`.
   Service worker (`scripts/test_sw_strategy.js`) lấy chat-widget.js
   network-first theo pathname, bỏ qua query, timeout 3 giây.
6. Trang HTML không chứa «0đ» hay schema price 0.
7. Mô tả dài trong data/descriptions.json chỉ khi trang_thai là da_xac_minh
   và nguon_url là http(s). Câu đệm không nguồn không được vào file hay trang SKU.
8. State catalog (`scripts/test_sync_state.py`) và độ tươi
   (`scripts/test_catalog_freshness.py`): khối source, excel, web, bridge,
   lastCheckAt. Kiểm tươi luôn thoát 0. Không còn Action sync-catalog.
9. Nhãn «Hết hàng» chỉ theo danh sách tay `data/het-hang.json`. VP648 và
   VP675 phải có nhãn trên trang nhóm, trang SKU, cardHTML và generator.
   Không gắn nhãn theo cột tồn.

Sổ đơn nhân viên (js/staff-order.js) không dùng lightbox giỏ khách nên không
nằm trong hạng mục 2. Chạy: python3 scripts/check_rules.py
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from sync_products_from_excel import (  # noqa: E402
    exclude_group_folds,
    is_excluded_nhom,
    load_ia,
    state_excluded_nhom,
)

SKIP_DIRS = {".git", "node_modules", "__pycache__"}
ARTICLE_RE = re.compile(r"<article\b([^>]*)>(.*?)</article>", re.I | re.S)
PRODUCT_CARD_RE = re.compile(r"\bproduct-card\b", re.I)
BANNED_CTA = "Đặt hàng online"
DESCRIPTION_FILLER = (
    "Dùng để viết hoặc châm mực",
    "Phù hợp cho văn phòng, cơ quan",
    "Liên hệ để giao hàng tại Nha Trang.",
    "Đồ dùng trên bàn làm việc.",
    "Đồ uống cho văn phòng và khách.",
    "Dùng để in, photo và lưu hồ sơ",
    "Dùng để đựng và phân loại tài liệu.",
    "Dùng để dán thùng, tem và đồ văn phòng.",
    "Thiết bị điện nhỏ cho bàn làm việc.",
    "Đồ ăn nhẹ cho văn phòng.",
    "Mặt hàng khác đang bán tại cửa hàng.",
    "Đang bán tại cửa hàng Vạn Phát.",
    "Hãng ghi trên tên:",
    "Quy cách lấy từ tên:",
)


def description_problem(ma: str, rec) -> str | None:
    """Mô tả dài không có nguồn, hoặc còn câu đệm, thì trả về lỗi."""
    if not isinstance(rec, dict):
        return f"{ma}: mô tả phải là object mo_ta, nguon_url, trang_thai"
    status = str(rec.get("trang_thai") or "").strip()
    if status not in {"da_xac_minh", "cho_xac_minh"}:
        return f"{ma}: trang_thai phải là da_xac_minh hoặc cho_xac_minh"
    text = re.sub(r"\s+", " ", str(rec.get("mo_ta") or "")).strip()
    url = str(rec.get("nguon_url") or "").strip()
    for phrase in DESCRIPTION_FILLER:
        if phrase in text:
            return f"{ma}: mô tả còn câu đệm «{phrase}»"
    if text and (status != "da_xac_minh" or not url.startswith(("http://", "https://"))):
        return f"{ma}: mô tả dài không có nguồn"
    return None


def fail(errors: list[str]) -> None:
    print(f"KHÔNG ĐẠT: {len(errors)} lỗi")
    for item in errors:
        print(f"- {item}")
    raise SystemExit(1)


def sku_pattern(skus: list[str]) -> re.Pattern[str]:
    alts = "|".join(re.escape(sku) for sku in sorted(skus, key=len, reverse=True))
    return re.compile(rf"(?i)(?<![A-Za-z0-9])(?:{alts})(?![A-Za-z0-9])")


def load_excluded_skus() -> list[str]:
    path = ROOT / "scripts" / "sync_state.json"
    if not path.is_file():
        fail([f"thiếu {path.relative_to(ROOT)}"])
    state = json.loads(path.read_text(encoding="utf-8"))
    groups = state_excluded_nhom(state)
    if not isinstance(groups, dict):
        fail(["scripts/sync_state.json thiếu lastSyncResult.excluded_nhom"])
    skus: list[str] = []
    for name, codes in groups.items():
        if not isinstance(codes, list):
            fail([f"excluded_nhom[{name!r}] phải là danh sách mã"])
        for code in codes:
            text = str(code or "").strip().upper()
            if text:
                skus.append(text)
    return sorted(set(skus))


def iter_html() -> list[Path]:
    found: list[Path] = []
    for path in ROOT.rglob("*.html"):
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if "vp-generated-redirect" in path.read_text(encoding="utf-8", errors="ignore")[:200]:
            continue
        found.append(path)
    return found


def line_of(text: str, index: int) -> int:
    return text.count("\n", 0, index) + 1


PUBLIC_DATA = (
    "data/products.json",
    "data/ban-chay.json",
    "data/descriptions.json",
    "data/redirects.json",
    "data/local-pages.json",
    "js/catalog-paths.js",
    "js/products.js",
    "sitemap.xml",
    "sw.js",
)
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
SKIP_PUBLIC = {".git", "node_modules", "__pycache__", "scripts", "apps-script", ".github", ".cursor"}


def public_output_files() -> list[Path]:
    """File khách tải được: JSON giá/ảnh, trang, sitemap, chỉ mục tìm, bán chạy, cache SW."""
    found: list[Path] = []
    seen: set[str] = set()

    def add(path: Path) -> None:
        if not path.is_file():
            return
        rel = path.relative_to(ROOT).as_posix()
        if rel in seen or any(part in SKIP_PUBLIC for part in path.parts):
            return
        seen.add(rel)
        found.append(path)

    for rel in PUBLIC_DATA:
        add(ROOT / rel)
    js_dir = ROOT / "js"
    if js_dir.is_dir():
        for path in js_dir.glob("*.js"):
            add(path)
    for path in ROOT.rglob("*"):
        if not path.is_file() or any(part in SKIP_PUBLIC for part in path.parts):
            continue
        if path.suffix.lower() == ".html" or path.suffix.lower() in IMAGE_EXT:
            add(path)
    return found


def check_excluded(errors: list[str], skus: list[str]) -> int:
    ia = load_ia()
    folds = exclude_group_folds(ia)
    if not is_excluded_nhom("Không đưa lên web", folds):
        errors.append("data/ia.json không còn chốt nhóm Không đưa lên web")

    products_path = ROOT / "data" / "products.json"
    data = json.loads(products_path.read_text(encoding="utf-8"))
    leaked_nhom = []
    for product in data.get("sanpham") or []:
        ma = str(product.get("ma") or "").strip().upper()
        nhom = str(product.get("nhom") or "")
        if ma in skus or is_excluded_nhom(nhom, folds):
            leaked_nhom.append(f"{ma or '?'} (nhóm {nhom or 'trống'})")
    if leaked_nhom:
        errors.append("products.json còn mã bị cấm: " + ", ".join(leaked_nhom))

    if not skus:
        return len(data.get("sanpham") or [])

    pat = sku_pattern(skus)
    for path in public_output_files():
        rel = path.relative_to(ROOT).as_posix()
        name_hit = pat.search(path.name)
        if name_hit:
            errors.append(f"{rel}: tên file chứa mã {name_hit.group(0).upper()}")
        if path.suffix.lower() in IMAGE_EXT:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        hit = pat.search(text)
        if hit:
            errors.append(
                f"{rel}:{line_of(text, hit.start())}: mã loại trừ {hit.group(0).upper()} trên bản công khai"
            )
    return len(data.get("sanpham") or [])


def py_function(text: str, name: str) -> str:
    match = re.search(rf"^def {re.escape(name)}\(", text, re.M)
    if not match:
        raise SystemExit(f"không thấy def {name}")
    rest = text[match.start() :]
    nxt = re.search(r"\ndef ", rest[1:])
    return rest if nxt is None else rest[: nxt.start() + 1]


def js_function(text: str, name: str) -> str:
    match = re.search(rf"function {re.escape(name)}\s*\(", text)
    if not match:
        raise SystemExit(f"không thấy function {name}")
    start = text.find("{", match.end())
    if start < 0:
        raise SystemExit(f"function {name} thiếu thân")
    depth = 0
    for index in range(start, len(text)):
        char = text[index]
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return text[match.start() : index + 1]
    raise SystemExit(f"function {name} không đóng ngoặc")


def check_lightbox(errors: list[str]) -> int:
    cards = 0
    for path in iter_html():
        text = path.read_text(encoding="utf-8", errors="replace")
        rel = path.relative_to(ROOT).as_posix()
        found = 0
        for attrs, body in ARTICLE_RE.findall(text):
            if not PRODUCT_CARD_RE.search(attrs):
                continue
            found += 1
            blob = attrs + body
            if "data-product-zoom" not in blob:
                errors.append(f"{rel}: thẻ product-card thiếu data-product-zoom")
            if "data-add-cart" not in blob:
                errors.append(f"{rel}: thẻ product-card thiếu data-add-cart")
        if found and "product-lightbox.js" not in text:
            errors.append(f"{rel}: có thẻ sản phẩm nhưng không nạp product-lightbox.js")
        cards += found

    products_js = (ROOT / "js" / "products.js").read_text(encoding="utf-8")
    card_js = js_function(products_js, "cardHTML")
    if "data-product-zoom" not in card_js or "data-add-cart" not in card_js:
        errors.append("js/products.js cardHTML thiếu móc lightbox hoặc thêm giỏ")

    generator = (ROOT / "scripts" / "generate_catalog_pages.py").read_text(encoding="utf-8")
    card_py = py_function(generator, "card_html")
    if "cart_control(" in card_py:
        card_py += py_function(generator, "cart_control")
    if "data-product-zoom" not in card_py or "data-add-cart" not in card_py:
        errors.append("scripts/generate_catalog_pages.py card_html thiếu móc lightbox hoặc thêm giỏ")

    lightbox = (ROOT / "js" / "product-lightbox.js").read_text(encoding="utf-8")
    required = {
        "nút đóng": "data-lb-close",
        "số lượng": "data-lb-qty",
        "thêm giỏ": "data-lb-add",
        "Escape": "Escape",
        "nhãn thêm giỏ": "Thêm vào giỏ",
    }
    for label, needle in required.items():
        if needle not in lightbox:
            errors.append(f"js/product-lightbox.js thiếu {label} ({needle})")
    if not re.search(r"overlay\.addEventListener\(\s*[\"']click[\"']\s*,\s*close\s*\)", lightbox):
        errors.append("js/product-lightbox.js thiếu đóng bằng click lớp phủ")

    if cards == 0:
        errors.append("không thấy article.product-card nào — catalog trống hoặc bộ quét hỏng")
    return cards


def fold_vn(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in text if unicodedata.category(ch) != "Mn").lower()


def assigned(text: str, name: str) -> str | None:
    match = re.search(rf'^{re.escape(name)}\s*=\s*"([^"]*)"', text, re.M)
    return match.group(1) if match else None


def check_company(errors: list[str]) -> None:
    gen = ROOT / "scripts" / "generate_catalog_pages.py"
    text = gen.read_text(encoding="utf-8")
    expect = {
        "COMPANY": "CÔNG TY TNHH TƯ VẤN ĐẦU TƯ THƯƠNG MẠI VẠN PHÁT",
        "HOTLINE_TEL": "0398269399",
        "STREETVIEW_PANO": "g-5g616SRGZtJMjpFNK1Jg",
        "STREETVIEW_HEADING": "67.85",
        "STREETVIEW_PITCH": "-2.16",
    }
    for name, wanted in expect.items():
        got = assigned(text, name)
        if got is None:
            errors.append(f"generate_catalog_pages.py thiếu hằng {name}")
        elif got != wanted:
            errors.append(f"{name} sai: {got}")
    address = assigned(text, "ADDRESS") or ""
    if not address:
        errors.append("generate_catalog_pages.py thiếu ADDRESS")
    else:
        for needle in ("LK 19-06", "Mỹ Gia", "Nam Nha Trang"):
            if needle not in address:
                errors.append(f"ADDRESS thiếu {needle}")
        if "phuoc hai" in fold_vn(address):
            errors.append("ADDRESS đang dùng Phước Hải")
    display = assigned(text, "HOTLINE_DISPLAY") or ""
    if re.sub(r"\D", "", display) != "0398269399":
        errors.append(f"HOTLINE_DISPLAY không còn số 0398 269 399: {display or 'trống'}")
    if assigned(text, "HOTLINE_TEL") != "0398269399":
        errors.append("HOTLINE_TEL không còn 0398269399")
    if assigned(text, "HOTLINE_E164") != "+84398269399":
        errors.append("HOTLINE_E164 không còn +84398269399")
    if assigned(text, "ZALO_URL") != "https://zalo.me/0398269399":
        errors.append("ZALO_URL không còn zalo.me/0398269399")
    if assigned(text, "HOTLINE_LABEL") != "Hotline / CSKH":
        errors.append("HOTLINE_LABEL phải là Hotline / CSKH")
    lat = assigned(text, "GEO_LAT") or ""
    lng = assigned(text, "GEO_LNG") or ""
    if not lat.startswith("12.2378974"):
        errors.append(f"GEO_LAT sai: {lat or 'trống'}")
    if not lng.startswith("109.1662073"):
        errors.append(f"GEO_LNG sai: {lng or 'trống'}")
    if "LocalBusiness" not in text:
        errors.append("generator thiếu schema LocalBusiness")
    if "CSKH_2_" in text or "Hoàng Anh" in text:
        errors.append("generator còn số CSKH riêng hoặc tên cá nhân trên hotline")
    if ' "telephone": HOTLINE_E164' not in text and '"telephone": HOTLINE_E164' not in text:
        errors.append("schema LocalBusiness phải giữ telephone hotline")
    if "contact_points()" not in text and "contactPoint" not in text:
        errors.append("generator thiếu contactPoint cho số chăm sóc khách hàng")


def check_retired_cskh(errors: list[str]) -> None:
    """Số đã ngừng không được còn trong repo. Kim ghép bằng mã ký tự để file này không chứa dãy số."""
    needles = (
        "".join(chr(n) for n in (48, 51, 57, 51, 50, 54, 56, 51, 57, 57)),
        "".join(chr(n) for n in (56, 52, 51, 57, 51, 50, 54, 56, 51, 57, 57)),
        "".join(chr(n) for n in (51, 57, 51, 50, 54, 56, 51, 57, 57)),
        "".join(chr(n) for n in (48, 51, 51, 53, 54, 53, 50, 56, 51, 50)),
        "".join(chr(n) for n in (56, 52, 51, 51, 53, 54, 53, 50, 56, 51, 50)),
        "".join(chr(n) for n in (51, 51, 53, 54, 53, 50, 56, 51, 50)),
    )
    suffixes = {".html", ".js", ".css", ".json", ".py", ".md", ".mdc", ".txt", ".xml", ".yml", ".yaml"}
    for path in ROOT.rglob("*"):
        if not path.is_file() or any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.suffix.lower() not in suffixes:
            continue
        digits = re.sub(r"\D", "", path.read_text(encoding="utf-8", errors="ignore"))
        for needle in needles:
            if needle in digits:
                errors.append(f"{path.relative_to(ROOT).as_posix()}: còn số CSKH đã ngừng")
                break


def check_cskh_surfaces(errors: list[str]) -> None:
    """Một số Hotline / CSKH trên trang khách có cụm gọi."""
    hotline_bits = ("tel:0398269399", "0398 269 399", "Hotline / CSKH")
    for path in iter_html():
        rel = path.relative_to(ROOT).as_posix()
        if rel in STAFF_HTML:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if "vp-reach" not in text:
            continue
        for bit in hotline_bits:
            if bit not in text:
                errors.append(f"{rel}: mất hotline ({bit})")
                break
        if "CSKH 2" in text or "Hoàng Anh" in text:
            errors.append(f"{rel}: còn nhãn CSKH riêng hoặc tên cá nhân")
        if text.count('"@type":"ContactPoint"') + text.count('"@type": "ContactPoint"') > 1:
            errors.append(f"{rel}: schema có hơn một contactPoint")
    for rel in ("index.html", "lien-he.html"):
        text = (ROOT / rel).read_text(encoding="utf-8")
        if '"telephone": "+84398269399"' not in text and '"telephone":"+84398269399"' not in text:
            errors.append(f"{rel}: schema mất telephone hotline")
        if "phuoc hai" in fold_vn(text):
            errors.append(f"{rel}: còn địa chỉ Phước Hải")
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    reach = re.search(r"<!-- vp-reach -->.*?<!-- /vp-reach -->", home, re.S)
    reach_text = reach.group(0) if reach else ""
    if "tel:0398269399" not in reach_text or "Hotline / CSKH" not in reach_text or "vp-reach-cskh" in reach_text:
        errors.append("index.html: cụm gọi nổi chưa gộp một số Hotline / CSKH")
    if "vp-cskh-nav" in home or "vp-cskh-top" in home:
        errors.append("index.html: còn khối CSKH trùng hotline")
    check_retired_cskh(errors)
    if "Gọi hotline" not in home or "btn-zalo" not in home:
        errors.append("index.html: mất nút Gọi hotline hoặc Zalo")


def check_boundaries(errors: list[str]) -> None:
    cname = (ROOT / "CNAME").read_text(encoding="utf-8").strip()
    if cname != "vanphatcompany.vn":
        errors.append(f"CNAME đang là {cname!r}, phải là vanphatcompany.vn")
    old_address = re.compile(r"phuoc\s*hai")
    for path in [*iter_html(), *ROOT.joinpath("js").glob("*.js")]:
        text = path.read_text(encoding="utf-8", errors="replace")
        rel = path.relative_to(ROOT).as_posix()
        if BANNED_CTA in text:
            errors.append(f"{rel}: có lại «{BANNED_CTA}»")
        if old_address.search(fold_vn(text)):
            errors.append(f"{rel}: còn địa chỉ Phước Hải")


def self_test() -> None:
    folds = exclude_group_folds({"excludeGroups": ["Không đưa lên web"]})
    for sample in (
        "Không đưa lên web",
        "  không đưa lên web ",
        "KHÔNG ĐƯA LÊN WEB",
        "Không đưa lên web (nội bộ)",
        "Không-đưa-lên-web",
    ):
        if not is_excluded_nhom(sample, folds):
            raise SystemExit(f"self-test: bỏ sót {sample!r}")
    for sample in ("Giấy", "Khác", "", "  "):
        if is_excluded_nhom(sample, folds):
            raise SystemExit(f"self-test: dương tính giả {sample!r}")
    pat = sku_pattern(["VP415"])
    if not pat.search("san-pham/vp415-bi-mat.html"):
        raise SystemExit("self-test: không bắt tên file vp415")
    if pat.search("VP4150") or pat.search("san-pham/vp4150-khac.html"):
        raise SystemExit("self-test: bắt nhầm mã dài hơn")
    for rel in ("data/products.json", "data/ban-chay.json", "sitemap.xml", "js/catalog-paths.js", "sw.js"):
        if rel not in PUBLIC_DATA:
            raise SystemExit(f"self-test: bản công khai thiếu {rel}")
    for sample in (
        '{"ma":"VP415","gia":1000,"anh":"vp415.jpg"}',
        'SHELL_URLS = ["/san-pham/vp415-noi-bo.html"]',
        '"href": "san-pham/vp415-noi-bo.html"',
    ):
        if not pat.search(sample):
            raise SystemExit("self-test: không bắt mã nội bộ trên JSON, cache hoặc chỉ mục")
    html = '<article class="product-card product-detail" data-ma="VP1"><div class="product-img"></div></article>'
    attrs, body = ARTICLE_RE.findall(html)[0]
    if "data-product-zoom" in attrs + body:
        raise SystemExit("self-test: thẻ mẫu không được coi là đã có lightbox")
    if description_problem("VP0", "Dùng để viết hoặc châm mực") is None:
        raise SystemExit("self-test: chuỗi mô tả cũ phải bị chặn")
    if description_problem(
        "VP0",
        {"mo_ta": "Có chữ nhưng không nguồn.", "nguon_url": "", "trang_thai": "da_xac_minh"},
    ) is None:
        raise SystemExit("self-test: mô tả dài không nguồn phải bị chặn")
    if description_problem(
        "VP0",
        {
            "mo_ta": "Dùng để viết hoặc châm mực.",
            "nguon_url": "https://example.com/pen",
            "trang_thai": "da_xac_minh",
        },
    ) is None:
        raise SystemExit("self-test: câu đệm phải bị chặn dù có URL")
    if description_problem(
        "VP0",
        {"mo_ta": "", "nguon_url": "", "trang_thai": "cho_xac_minh"},
    ) is not None:
        raise SystemExit("self-test: bản ghi chờ xác minh bị chặn nhầm")
    if description_problem(
        "VP0",
        {"mo_ta": "Kim bấm 24/6.", "nguon_url": "https://example.com/kim", "trang_thai": "da_xac_minh"},
    ) is not None:
        raise SystemExit("self-test: mô tả đã có nguồn bị chặn nhầm")


def check_zero_price_pages(errors: list[str]) -> None:
    needles = ('"price": "0"', '"price":"0"')
    # «0đ» đứng riêng, không bắt nhầm số tiền như 1.000.000đ.
    zero_dong = re.compile(r"(?<![\d.])0đ")
    price_zero = re.compile(r"Giá</span>\s*0\s*₫")
    for path in iter_html():
        text = path.read_text(encoding="utf-8", errors="replace")
        rel = path.relative_to(ROOT).as_posix()
        if zero_dong.search(text):
            errors.append(f"{rel}: còn 0đ")
        for needle in needles:
            if needle in text:
                errors.append(f"{rel}: còn {needle}")
        if price_zero.search(text):
            errors.append(f"{rel}: giá hiện 0 ₫")


def check_product_descriptions(errors: list[str]) -> None:
    path = ROOT / "data" / "descriptions.json"
    if not path.is_file():
        errors.append("thiếu data/descriptions.json")
        return
    try:
        records = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"data/descriptions.json không đọc được: {exc}")
        return
    if not isinstance(records, dict):
        errors.append("data/descriptions.json phải là object mã → bản ghi")
        return
    products = json.loads((ROOT / "data" / "products.json").read_text(encoding="utf-8"))
    published = {
        str(item.get("ma") or "").strip()
        for item in products.get("sanpham") or []
        if str(item.get("ma") or "").strip()
    }
    for ma, rec in records.items():
        problem = description_problem(str(ma), rec)
        if problem:
            errors.append("data/descriptions.json: " + problem)
    missing = sorted(published - set(records))
    if missing:
        errors.append("data/descriptions.json thiếu mã: " + ", ".join(missing[:12]))
    extra = sorted(set(records) - published)
    if extra:
        errors.append("data/descriptions.json có mã không phát hành: " + ", ".join(extra[:12]))
    for page in (ROOT / "san-pham").glob("vp*.html"):
        text = page.read_text(encoding="utf-8", errors="replace")
        for phrase in DESCRIPTION_FILLER:
            if phrase in text:
                errors.append(f"{page.relative_to(ROOT).as_posix()}: còn câu đệm «{phrase}»")
                break


def check_node_script(errors: list[str], name: str, label: str) -> None:
    script = ROOT / "scripts" / name
    if not script.is_file():
        errors.append(f"thiếu scripts/{name}")
        return
    try:
        proc = subprocess.run(
            ["node", str(script)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    except FileNotFoundError:
        errors.append(f"không có node để chạy scripts/{name}")
        return
    except subprocess.TimeoutExpired:
        errors.append(f"scripts/{name} quá thời gian")
        return
    if proc.returncode != 0:
        detail = ((proc.stdout or "") + (proc.stderr or "")).strip()
        errors.append(f"{label} lỗi:\n" + (detail or f"exit {proc.returncode}"))


def check_py_script(errors: list[str], name: str, label: str) -> None:
    script = ROOT / "scripts" / name
    if not script.is_file():
        errors.append(f"thiếu scripts/{name}")
        return
    try:
        proc = subprocess.run(
            [sys.executable, str(script)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    except subprocess.TimeoutExpired:
        errors.append(f"scripts/{name} quá thời gian")
        return
    if proc.returncode != 0:
        detail = ((proc.stdout or "") + (proc.stderr or "")).strip()
        errors.append(f"{label} lỗi:\n" + (detail or f"exit {proc.returncode}"))


def check_apps_script_sync(errors: list[str]) -> None:
    script = ROOT / "apps-script" / "dong-bo-2-chieu" / "test" / "chay_thu.js"
    if not script.is_file():
        errors.append("thiếu apps-script/dong-bo-2-chieu/test/chay_thu.js")
        return
    try:
        proc = subprocess.run(
            ["node", "--test", str(script)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
    except FileNotFoundError:
        errors.append("không có node để chạy test đồng bộ hai chiều")
        return
    except subprocess.TimeoutExpired:
        errors.append("test đồng bộ hai chiều quá thời gian")
        return
    if proc.returncode != 0:
        detail = ((proc.stdout or "") + (proc.stderr or "")).strip()
        errors.append("test đồng bộ hai chiều lỗi:\n" + (detail or f"exit {proc.returncode}"))


def check_catalog_sync(errors: list[str]) -> None:
    gone = [
        ".github/workflows/sync-catalog.yml",
        "scripts/run_scheduled_sync.py",
        "scripts/sync_schedule.py",
        "scripts/test_sync_schedule.py",
    ]
    for rel in gone:
        if (ROOT / rel).exists():
            errors.append(f"còn file lịch 14:35: {rel}")
    if not (ROOT / "scripts" / "source_title_guard.py").is_file():
        errors.append("thiếu scripts/source_title_guard.py")
    check_py_script(errors, "test_sync_state.py", "test state catalog")
    check_py_script(errors, "test_sync_from_sheet.py", "test sync từ Sheet")
    check_py_script(errors, "test_price_markup.py", "test giá không gắn mã cứng")
    check_py_script(errors, "test_catalog_freshness.py", "test độ tươi catalog")
    check_py_script(errors, "test_group_page_budget.py", "test trang nhóm")
    check_apps_script_sync(errors)


BAN_CHAY_PUBLIC_KEYS = {"hang", "ma", "ten", "href", "gia"}
BAN_CHAY_FORBIDDEN_KEYS = {
    "so_hd",
    "sohd",
    "so_luong",
    "soluong",
    "doanh_thu",
    "doanhthu",
    "thanh_tien",
    "thanhtien",
    "don_gia",
    "dongia",
    "diem",
    "pctsoluong",
    "pctdoanhthu",
    "sodongdoc",
    "sohoadontrongcuaso",
    "tep",
}
INVOICE_NAME_RE = re.compile(r"^(hoadon_lines_|bills_thang)", re.I)


def _walk_keys(node, found: list[str]) -> None:
    if isinstance(node, dict):
        for key, value in node.items():
            if str(key).replace("_", "").lower() in BAN_CHAY_FORBIDDEN_KEYS or str(key).lower() in BAN_CHAY_FORBIDDEN_KEYS:
                found.append(str(key))
            _walk_keys(value, found)
    elif isinstance(node, list):
        for item in node:
            _walk_keys(item, found)


def check_ban_chay(errors: list[str]) -> None:
    """Repo public: không file hóa đơn thật, JSON bán chạy không có số lượng hay doanh thu."""
    skip = {".git", "node_modules", "__pycache__"}
    for path in ROOT.rglob("*"):
        if not path.is_file() or any(part in skip for part in path.parts):
            continue
        if "mau" in path.parts:
            continue
        rel = path.relative_to(ROOT).as_posix()
        if INVOICE_NAME_RE.match(path.name):
            errors.append(f"không commit hóa đơn: {rel}")
        if rel.startswith("data/hoa-don-gtgt/"):
            errors.append(f"không commit hóa đơn thật: {rel}")
    data_root = ROOT / "data"
    if data_root.is_dir():
        for path in data_root.rglob("*"):
            if not path.is_file() or "mau" in path.parts:
                continue
            rel = path.relative_to(ROOT).as_posix()
            if path.suffix.lower() == ".csv":
                header = ""
                for line in path.read_text(encoding="utf-8-sig", errors="replace").splitlines():
                    if line.strip() and not line.strip().startswith("#"):
                        header = line
                        break
                cols = {part.strip().lower() for part in header.split(",")}
                hit = cols & {"so_hd", "so_luong", "doanh_thu", "thanh_tien", "don_gia"}
                if hit:
                    errors.append(f"{rel}: cột hóa đơn {', '.join(sorted(hit))}")
            if path.suffix.lower() == ".json":
                try:
                    payload = json.loads(path.read_text(encoding="utf-8"))
                except json.JSONDecodeError:
                    errors.append(f"{rel}: JSON không đọc được")
                    continue
                bad: list[str] = []
                _walk_keys(payload, bad)
                if bad:
                    errors.append(f"{rel}: lộ trường bán hàng {', '.join(sorted(set(bad)))}")
    public = ROOT / "data" / "ban-chay.json"
    if not public.is_file():
        errors.append("thiếu data/ban-chay.json")
    else:
        payload = json.loads(public.read_text(encoding="utf-8"))
        if set(payload) != {"items"}:
            errors.append(f"data/ban-chay.json chỉ được có khóa items, đang có {sorted(payload)}")
        items = payload.get("items")
        if not isinstance(items, list) or not items:
            errors.append("data/ban-chay.json thiếu items")
        else:
            for item in items:
                if not isinstance(item, dict) or set(item) != BAN_CHAY_PUBLIC_KEYS:
                    errors.append(f"mục bán chạy sai khóa: {item!r}")
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    if "<!-- vp-ban-chay -->" not in index:
        errors.append("index.html thiếu khối bán chạy")
    else:
        block = index.split("<!-- vp-ban-chay -->", 1)[1].split("<!-- /vp-ban-chay -->", 1)[0]
        folded = block.lower()
        if "hóa đơn" in folded or "gtgt" in folded:
            errors.append("trang chủ không được nêu hóa đơn GTGT")
        if "đã bán" in folded:
            errors.append("trang chủ không hiện số đã bán")
        if "Hot · Bán chạy" not in block:
            errors.append("nhãn bán chạy phải là «Hot · Bán chạy»")
        cards = block.count('class="product-card"')
        eager = block.count('loading="eager"')
        if cards >= 4 and eager < 4:
            errors.append("bốn ảnh đầu khối bán chạy phải tải ngay, không lazy")
        if "fetchpriority" in block.lower():
            errors.append("ảnh bán chạy không dùng fetchpriority")
        if "product-hot-short" not in block or "product-hot-full" not in block:
            errors.append("điện thoại hiện Hot, máy rộng hiện Hot · Bán chạy")
        if 'class="product-hot-short" title="Hot · Bán chạy"' not in block:
            errors.append("nhãn Hot trên điện thoại thiếu title Hot · Bán chạy")
        if re.search(r'<span class="product-hot" [^>]*\btitle=', block):
            errors.append("máy rộng không gắn title trùng chữ Hot · Bán chạy")
    if 'id="ban-chay-ld"' not in index or '"@type": "ItemList"' not in index:
        errors.append("trang chủ thiếu schema ItemList của khối bán chạy")
    workflow = ROOT / ".github" / "workflows" / "ban-chay.yml"
    if workflow.is_file():
        errors.append("không giữ GitHub Action xếp hạng; máy ngoài chạy script rồi commit JSON")
    check_py_script(errors, "test_rank_ban_chay.py", "test bán chạy")


def check_chat_search(errors: list[str]) -> None:
    check_node_script(errors, "test_chat_search.js", "test tìm chat")
    check_node_script(errors, "test_cart_quote.js", "test giỏ giá 0")
    check_node_script(errors, "test_chat_reset.js", "test xóa chat")
    check_node_script(errors, "test_sw_strategy.js", "test chiến lược service worker")


CHAT_WIDGET_RE = re.compile(r"chat-widget\.js\?v=(\d+)")
STAFF_HTML = {"nhan-vien.html", "nhan-vien/index.html"}


def check_chat_widget_cache(errors: list[str]) -> None:
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    version_m = re.search(r'const VERSION = "(\d+)"', sw)
    if not version_m:
        errors.append("sw.js thiếu const VERSION")
        return
    version = version_m.group(1)
    if 'const SHELL = "vp-shell-" + VERSION' not in sw:
        errors.append("sw.js SHELL không gắn VERSION")
    if 'const PAGES = "vp-pages-" + VERSION' not in sw or 'const IMAGES = "vp-img-" + VERSION' not in sw:
        errors.append("sw.js PAGES/IMAGES không gắn VERSION")
    if "keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))" not in sw:
        errors.append("sw.js activate không xóa cache ngoài bộ keep")
    keep = {f"vp-shell-{version}", f"vp-pages-{version}", f"vp-img-{version}"}
    previous = "2026101727" if version != "2026101727" else "2026101726"
    if version == "2026101727":
        errors.append("sw.js VERSION cần tăng sau khi chat-widget.js chuyển network-first")
    if "chooseFetchStrategy" not in sw or "chat-network-first" not in sw:
        errors.append("sw.js thiếu chiến lược network-first cho chat-widget.js")
    if "CHAT_NETWORK_TIMEOUT_MS = 3000" not in sw:
        errors.append("sw.js timeout chat phải khoảng 3 giây")
    if "ignoreSearch: true" not in sw:
        errors.append("sw.js chưa khớp chat-widget.js theo pathname, bỏ query")
    if 'CHAT_NETWORK_FIRST_PATHS = ["/js/chat-widget.js", "/css/chat-widget.css"]' not in sw:
        errors.append("sw.js phải network-first cho chat-widget.js và css/chat-widget.css")
    if '"/css/chat-widget.css"' not in sw:
        errors.append("sw.js chưa precache css/chat-widget.css")
    stale = [f"vp-shell-{previous}", f"vp-pages-{previous}", f"vp-img-{previous}"]
    if [name for name in stale if name not in keep] != stale:
        errors.append("SW mới không xóa cache VERSION cũ khi activate")
    chat_versions = CHAT_WIDGET_RE.findall(sw)
    if len(set(chat_versions)) != 1:
        errors.append("sw.js phải có đúng một chat-widget.js?v")
        return
    expected = chat_versions[0]
    missing: list[str] = []
    mismatched: list[str] = []
    for path in iter_html():
        rel = path.relative_to(ROOT).as_posix()
        found = set(CHAT_WIDGET_RE.findall(path.read_text(encoding="utf-8", errors="replace")))
        if not found:
            if rel not in STAFF_HTML:
                missing.append(rel)
            continue
        if found != {expected}:
            mismatched.append(f"{rel} ({', '.join(sorted(found))})")
    if missing:
        errors.append("trang thiếu chat-widget.js?v: " + ", ".join(missing[:8]))
    if mismatched:
        errors.append(f"chat-widget.js?v lệch sw.js ({expected}): " + ", ".join(mismatched[:8]))
    widget = (ROOT / "js" / "chat-widget.js").read_text(encoding="utf-8")
    if '"aria-label": "Xóa nội dung chat"' not in widget:
        errors.append("js/chat-widget.js thiếu aria-label Xóa nội dung chat")
    if "/css/chat-widget.css" not in widget or "ensureChatCss" not in widget:
        errors.append("js/chat-widget.js chưa tự nạp css/chat-widget.css")
    shared = (ROOT / "css" / "styles.css").read_text(encoding="utf-8")
    if ".vp-chat-panel {" in shared or ".vp-chat-header {" in shared:
        errors.append("style khung chat còn trong css/styles.css")
    css_path = ROOT / "css" / "chat-widget.css"
    if not css_path.is_file():
        errors.append("thiếu css/chat-widget.css")
        return
    css = css_path.read_text(encoding="utf-8")
    block = re.search(r"\.vp-chat-clear\s*\{([^}]+)\}", css)
    if not block or "min-height: 40px" not in block.group(1) or "min-width: 40px" not in block.group(1):
        errors.append("nút .vp-chat-clear chưa đủ vùng bấm 40px")
    if ".vp-chat-panel {" not in css or ".vp-chat-dock {" not in css:
        errors.append("css/chat-widget.css thiếu khung chat")


def check_redirects(errors: list[str]) -> int:
    """Old product slugs in data/redirects.json must be redirect stubs to the live page of the same mã."""
    path = ROOT / "data" / "redirects.json"
    if not path.is_file():
        return 0
    entries = json.loads(path.read_text(encoding="utf-8")).get("redirects") or []
    paths_js = (ROOT / "js" / "catalog-paths.js").read_text(encoding="utf-8")
    product_map = json.loads(paths_js.split("=", 1)[1].strip().rstrip(";"))["product"]
    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    for item in entries:
        old = str(item.get("old") or "")
        code = str(item.get("ma") or "").upper()
        target = product_map.get(code)
        stub = ROOT / old
        if not target or not (ROOT / target).is_file():
            errors.append(f"redirect {old}: mã {code} không có trang hiện tại")
            continue
        if not stub.is_file():
            errors.append(f"redirect {old}: thiếu trang chuyển hướng (404)")
            continue
        text = stub.read_text(encoding="utf-8")
        url = "/" + target
        need = [
            "vp-generated-redirect",
            f'http-equiv="refresh" content="0; url={url}"',
            f'rel="canonical" href="https://vanphatcompany.vn{url}"',
            f'location.replace("{url}"',
            'name="robots" content="noindex',
        ]
        for n in need:
            if n not in text:
                errors.append(f"redirect {old}: thiếu {n!r}")
        if f"/{old}<" in sitemap:
            errors.append(f"redirect {old}: không được có trong sitemap")
    return len(entries)


def check_het_hang(errors: list[str]) -> None:
    path = ROOT / "data" / "het-hang.json"
    if not path.is_file():
        errors.append("thiếu data/het-hang.json")
        return
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"data/het-hang.json không đọc được: {exc}")
        return
    if isinstance(raw, list):
        rows = raw
        label = "Hết hàng"
    elif isinstance(raw, dict):
        rows = raw.get("ma") or []
        label = str(raw.get("nhan") or "Hết hàng").strip() or "Hết hàng"
    else:
        errors.append("data/het-hang.json phải là danh sách mã hoặc object có khóa ma")
        return
    codes = [str(ma).strip().upper() for ma in rows if str(ma).strip()]
    if "VP648" not in codes or "VP675" not in codes:
        errors.append("data/het-hang.json phải có VP648 và VP675")
    generator = (ROOT / "scripts" / "generate_catalog_pages.py").read_text(encoding="utf-8")
    if "het-hang.json" not in generator or "def het_hang_badge(" not in generator:
        errors.append("generator phải đọc data/het-hang.json")
    products_js = (ROOT / "js" / "products.js").read_text(encoding="utf-8")
    if "VanPhatHetHang" not in products_js or "product-oos" not in products_js:
        errors.append("js/products.js cardHTML thiếu nhãn hết hàng")
    lightbox = (ROOT / "js" / "product-lightbox.js").read_text(encoding="utf-8")
    if "data-lb-oos" not in lightbox:
        errors.append("js/product-lightbox.js thiếu nhãn hết hàng")
    group = ROOT / "san-pham" / "nhom-but-muc.html"
    group_text = group.read_text(encoding="utf-8") if group.is_file() else ""
    products = json.loads((ROOT / "data" / "products.json").read_text(encoding="utf-8"))
    by_ma = {
        str(item.get("ma") or "").strip().upper(): item
        for item in products.get("sanpham") or []
    }
    for ma in ("VP648", "VP675"):
        item = by_ma.get(ma)
        if not item:
            errors.append(f"{ma} không còn trên catalog")
            continue
        pages = list((ROOT / "san-pham").glob(ma.lower() + "-*.html"))
        pages = [page for page in pages if "redirect" not in page.read_text(encoding="utf-8", errors="ignore")[:240]]
        if not pages:
            errors.append(f"thiếu trang SKU {ma}")
            continue
        detail = pages[0].read_text(encoding="utf-8")
        if label not in detail or "product-oos" not in detail:
            errors.append(f"{pages[0].name}: thiếu nhãn {label}")
        if "data-add-cart" not in detail or "zalo.me/0398269399" not in detail or "tel:0398269399" not in detail:
            errors.append(f"{pages[0].name}: mất nút giỏ, Zalo hoặc hotline")
        marker = f'data-ma="{ma}"'
        start = group_text.find(marker)
        if start < 0:
            errors.append(f"nhom-but-muc.html thiếu thẻ {ma}")
            continue
        end = group_text.find("</article>", start)
        card = group_text[start : end if end > start else start + 4000]
        if label not in card or "product-oos" not in card:
            errors.append(f"nhom-but-muc.html: thẻ {ma} thiếu nhãn {label}")
        if "data-add-cart" not in card:
            errors.append(f"nhom-but-muc.html: thẻ {ma} mất nút thêm giỏ")
    listed = set(codes)
    for item in products.get("sanpham") or []:
        ma = str(item.get("ma") or "").strip().upper()
        if not ma or ma in listed:
            continue
        try:
            ton = float(item.get("ton"))
        except (TypeError, ValueError):
            continue
        if ton > 0:
            continue
        pages = [
            page
            for page in (ROOT / "san-pham").glob(ma.lower() + "-*.html")
            if "vp-generated-redirect" not in page.read_text(encoding="utf-8", errors="ignore")[:240]
        ]
        if not pages:
            continue
        text = pages[0].read_text(encoding="utf-8")
        if "product-oos" in text or "data-het-hang" in text:
            errors.append(f"{pages[0].name}: gắn Hết hàng theo tồn, mã {ma} không có trong het-hang.json")
            break
    check_py_script(errors, "test_het_hang.py", "test nhãn hết hàng")


def check_khuyen_mai(errors: list[str]) -> None:
    path = ROOT / "data" / "khuyen-mai.json"
    if not path.is_file():
        errors.append("thiếu data/khuyen-mai.json")
        return
    data = json.loads(path.read_text(encoding="utf-8"))
    dec = data.get("VP626") or {}
    jan = data.get("VP336") or {}
    case = data.get("VP346") or {}
    if dec.get("end") != "2026-12-31":
        errors.append("VP626 phải hết hạn 2026-12-31")
    sentence = (
        "Khuyến mãi tháng 01/2027: Tặng 02 chai nước suối Vikoda 350ml cho đơn hàng "
        "từ 1.000.000đ trở lên (đã gồm VAT). Áp dụng 01/01 – 31/01/2027."
    )
    for ma, row in (("VP336", jan), ("VP346", case)):
        if row.get("start") != "2027-01-01" or row.get("end") != "2027-01-31":
            errors.append(f"{ma} phải chạy 2027-01-01 đến 2027-01-31")
        if row.get("sentence") != sentence:
            errors.append(f"{ma} sai câu khuyến mãi đã chốt")
        if row.get("hotline") != "0398 269 399":
            errors.append(f"{ma} hotline phải là 0398 269 399")
        blob = json.dumps(row, ensure_ascii=False)
        if "từ trên 1.000.000" in blob:
            errors.append(f"{ma} còn câu cũ «từ trên 1.000.000đ»")
    for rel in (
        "assets/km-thang-01/PA-B-tet-desktop-1920x640.png",
        "assets/km-thang-01/PA-B-tet-desktop-1920x640.webp",
        "assets/km-thang-12/PA-B-navy-hero-1920x640.png",
    ):
        if not (ROOT / rel).is_file():
            errors.append(f"thiếu {rel}")
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    if 'data-km-home="2026-12"' not in home or 'data-km-home="2027-01"' not in home:
        errors.append("index.html thiếu banner KM tháng 12 hoặc tháng 01")
    if "0398 269 399" not in home:
        errors.append("index.html thiếu hotline 0398 269 399")


def main() -> None:
    self_test()
    errors: list[str] = []
    skus = load_excluded_skus()
    product_count = check_excluded(errors, skus)
    cards = check_lightbox(errors)
    check_boundaries(errors)
    check_company(errors)
    check_het_hang(errors)
    check_khuyen_mai(errors)
    check_cskh_surfaces(errors)
    check_zero_price_pages(errors)
    check_product_descriptions(errors)
    check_chat_search(errors)
    check_catalog_sync(errors)
    check_ban_chay(errors)
    check_chat_widget_cache(errors)
    redirects = check_redirects(errors)
    if errors:
        fail(errors)
    print(
        f"OK: {product_count} sản phẩm trên web, {len(skus)} mã loại trừ không xuất hiện, "
        f"{cards} thẻ có lightbox, {redirects} trang chuyển hướng."
    )


if __name__ == "__main__":
    main()
