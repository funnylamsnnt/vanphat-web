---
name: sync-catalog
description: >-
  Dùng khi đồng bộ giá và danh mục Vạn Phát lên vanphatcompany.vn, hoặc khi
  sửa script sync. Nguồn duy nhất là Google Sheet
  1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM, đọc trực tiếp. Không đăng nhóm
  Không đưa lên web, giữ ba lĩnh vực trong data/ia.json.
---

# Đồng bộ catalog Sheet → web

Anh Hà chốt 12/12/2026: web đọc thẳng Google Sheet, không qua file Excel bản sao.

- Sheet: `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM`, tên `PHIEU BAO GIA VAN PHAT - 2026`
- Tab catalog: `Danh Mục Vật Tư`. Tab kèm theo: `Chính Sách Đối Tác` (không sinh SKU)
- Lệnh: `scripts/sync_products_from_excel.py --from-sheet <json> --sheet-modified <iso>`

File Excel `1xgIKFgdd1iki3uoeIRh29FMrOzxRfreR` không còn là nguồn web. Không dùng `export_sheet_to_excel`. Không dùng catalog Drive khác. Không có GitHub Action đẩy `main`. Workflow `sync-catalog` đã gỡ và không được bật lại; `scripts/check_rules.py` chặn các file lịch 14:35.

Bot Bán hàng & Web chạy 07:30, 14:00 và 21:00 (Asia/Bangkok). Bot đọc Sheet qua connector, ghi JSON hai tab, chạy lệnh trên, mở PR. CI xanh thì bot merge. Mỗi lượt ghi `lastCheckAt` dù catalog không đổi. Bot làm mới cầu nối LIVE. Id cầu nối không commit. Khi anh nói `sync giá` cho Cursor làm tay, vẫn mở PR, không push `main`.

Trong repo này:

- Script: `scripts/sync_products_from_excel.py` (đọc `data/ia.json`)
- Đường xlsx cũ vẫn có, và vẫn bắt `--drive-title`. Đường Sheet không dùng guard tên file
- Sinh trang: `scripts/generate_catalog_pages.py`
- State: `scripts/sync_state.json`

Bản script nằm ngoài repo mà không đọc `ia.json` là bản cũ, không dùng. File Excel mirror và script refresh cầu nối không có trong repo. Ý định của bước cầu nối: trợ lý ngoài thay toàn bộ sheet native bằng dữ liệu nguồn rồi đối soát số dòng bằng đúng số SKU, lệch bằng 0. Không convert file master. Không commit fileId cầu nối hay sheet đơn.

## Không đưa lên web

Nhóm khớp `Không đưa lên web` (bỏ dấu, hoa thường, khoảng trắng) thì loại khỏi `data/products.json`, trang SKU, trang nhóm, trang lĩnh vực, tìm kiếm, sitemap. Danh sách cụm loại trừ là `excludeGroups` trong `data/ia.json`; script còn chốt cứng cụm gốc. Mã đã lên web mà bị gán nhóm này thì gỡ trong cùng lượt và ghi mã trong PR. Cầu nối LIVE vẫn giữ đủ mã.

## Lĩnh vực

Giữ cây `data/ia.json`. `autoPlaceNewGroups` đang bật: script tự xếp nhóm có tên mới vào một trong ba lĩnh vực, ghi vào `ia.json`, và phát hành. Không nhét vào Dụng cụ VP. Ô trống và nhãn `Khác` ở ngoài web, có tên trong PR. Nước uống phải ở `nuoc-banh`. Chi tiết cách chấm ở `classify_new_nhom` trong script, và ở skill `web-ia-linh-vuc`.

## Các bước khi anh giao sync

0. Bot đọc hai tab bằng connector Google Sheets (`values.get`), ghi một file JSON. Hàng 1 là tiêu đề. So `modifiedTime` của Sheet với `scripts/sync_state.json`. Không đổi thì dừng, không báo rỗng. Vẫn ghi `lastCheckAt`.

```bash
python3 scripts/sync_products_from_excel.py \
  --from-sheet /tmp/phieu-bao-gia.json \
  --sheet-modified 2026-12-12T02:46:38Z
```

`--sheet-modified` là ISO 8601. Script ghi `sourceFileId` và `sheetModifiedTime`, không kiểm tên file Excel. JSON có dạng `{"Danh Mục Vật Tư": [[...]], "Chính Sách Đối Tác": [[...]]}`.

1. Đường xlsx chỉ còn khi có file Excel thật trong tay. Lúc đó vẫn bắt `--drive-title` và `scripts/source_title_guard.py`. Web hàng ngày không đi đường này.
2. Đọc tab `Danh Mục Vật Tư`. Đối chiếu thêm, xóa, đổi tên, giá, ảnh, tồn. Tab `Chính Sách Đối Tác` đi cùng payload, không tạo SKU.
3. Loại nhóm cấm. Nhóm tên mới do script xếp và ghi vào `ia.json`. Script tự gọi generator: `products.json`, trang lĩnh vực, nhóm, SKU, sitemap, `js/catalog-paths.js`.
4. Khi làm tay: mở PR, không push `main`. Điền mẫu `.github/PULL_REQUEST_TEMPLATE.md` từ JSON script in ra (`added`, `removed`, `priceChanges`, `slugChanges`, `zeroPrice`, `autoPlacedGroups`, `heldUnmappedGroups`, `excludedGroups`). Không tự sửa Sheet nguồn hay file Excel trên Drive.
5. Nhờ bot Bán hàng & Web refresh cầu nối sau khi web đúng, trừ khi anh giao riêng. Vẫn không ghi fileId cầu nối vào commit.
6. Cập nhật `scripts/sync_state.json` trong cùng PR khi lượt này do Cursor chạy, gồm `lastCheckAt`. Chạy `python3 scripts/check_rules.py`.

## Giữ nguyên

Lightbox mọi ảnh sản phẩm phía khách. Không thêm lại «Đặt hàng online» hay form Apps Script. Giữ giỏ, Zalo, hotline. Không ghi đè `CNAME`. Không commit khóa API. Không tải ngược file nguồn lên Drive đè bản của anh.

## Chất lượng dữ liệu, chỉ báo không tự sửa nguồn

- Giá trống hoặc giá 0.
- Đổi tên làm đổi slug: trang cũ sẽ 404. Hỏi anh nếu cần redirect.
- Mã cũ bị dùng cho sản phẩm khác (ví dụ một mã từng là bút rồi thành thước): ghi rõ trong PR.
