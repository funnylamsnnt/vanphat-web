# AGENTS.md — Vạn Phát (vanphatcompany.vn)

Đọc file này trước khi sửa repo. Các rule trong `.cursor/rules/` được áp dụng mọi lượt (`alwaysApply: true`). Skill trong `.cursor/skills/` chỉ mở khi đúng việc. Quy tắc dưới đây là quy tắc đứng của anh Hà: làm đúng dù không được nhắc lại.

## Dự án

Site tĩnh HTML/CSS/JS của Công ty TNHH Tư vấn Đầu tư Thương mại Vạn Phát, phát hành bằng GitHub Pages từ nhánh `main` của `funnylamsnnt/vanphat-web`, tên miền `vanphatcompany.vn` (file `CNAME`).

Khách chọn lĩnh vực, rồi nhóm, rồi sản phẩm. Ô tìm ở header tìm xuyên mọi lĩnh vực. Đặt hàng trên web bằng giỏ hàng, hotline và Zalo.

Trang chính:

- `index.html` — trang chủ
- `san-pham.html` — catalog và tìm kiếm (JS đọc `data/products.json`)
- `linh-vuc/*.html` — lĩnh vực (L1)
- `san-pham/nhom-*.html` — nhóm (L2)
- `san-pham/<mã>-<tên>.html` — trang SKU (L3)
- `dia-phuong/*.html` — trang địa phương
- `js/products.js`, `js/product-lightbox.js`, `js/cart.js`, `js/ia.js`
- `data/ia.json` — cây lĩnh vực
- `data/products.json` — catalog đang phát hành
- `scripts/sync_products_from_excel.py`, `scripts/generate_catalog_pages.py`, `scripts/source_title_guard.py`

Trang nhân viên (`nhan-vien.html`, `js/staff-order.js`) là sổ đơn nội bộ, `noindex`, không nằm trong sitemap. Không dùng lightbox giỏ hàng của khách cho sổ này trừ khi anh giao riêng.

## Nguồn dữ liệu duy nhất

Từ 12/12/2026 nguồn giá và danh mục trên web là Google Sheet `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM`, tab `Danh Mục Vật Tư`, kèm tab `Chính Sách Đối Tác`. Bot đọc Sheet qua connector rồi chạy `scripts/sync_products_from_excel.py --from-sheet`. File Excel bản sao `1xgIKFgdd1iki3uoeIRh29FMrOzxRfreR` không còn dùng cho web. Không dùng `export_sheet_to_excel`.

Mọi file catalog Drive khác, kể cả file tên `VanPhat_Web_Catalog_SOURCE.xlsx`, không được dùng làm nguồn. Không ghi fileId nguồn cũ vào repo.

State của lần sync gần nhất: `scripts/sync_state.json` (khối `source`, `excel`, `web`, `bridge`, `lastCheckAt`).

## Phân vai

Bot Bán hàng & Web đọc Sheet lúc 07:30, 14:00 và 21:00 (giờ Asia/Bangkok). Có đổi thì mở PR catalog. CI xanh thì bot merge. Mỗi lượt, kể cả khi không đổi mã hay giá, bot ghi `lastCheckAt` và đưa mốc đó lên `main`. Bot cũng làm mới cầu nối LIVE. Không commit fileId cầu nối, fileId sheet đơn, hay file Excel. Không có GitHub Action nào đẩy catalog lên `main`. Workflow `sync-catalog` đã gỡ, không bật lại lịch.

Cursor lo code, SEO kỹ thuật và script trong repo này. Mọi thay đổi code đi bằng nhánh và pull request để anh Hà duyệt. Agent không push thẳng lên `main`, không tự merge.

Khi anh giao cho Cursor chạy sync, dùng script trong repo này (`scripts/sync_products_from_excel.py --from-sheet`, có đọc `data/ia.json`). Bản script cũ nằm ngoài repo, nếu không đọc `ia.json`, thì bỏ. Vẫn không đưa fileId cầu nối vào commit. Refresh cầu nối vẫn là việc của trợ lý ngoài, trừ khi anh giao rõ từng lần.

## Đường ống catalog

Một chiều. Người được ghi `main` là anh, khi bấm merge. Trên GitHub, nhánh `main` nên bật bắt buộc pull request. Việc đó là cài đặt của repo, không nằm trong file. Không có Action nào commit catalog lên `main`.

1. Google Sheet `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM` là nguồn duy nhất. Tab `Danh Mục Vật Tư` ra SKU. Tab `Chính Sách Đối Tác` đi cùng file JSON, không ra SKU.
2. Bot đọc Sheet bằng connector, ghi JSON `{"Danh Mục Vật Tư": [[...]], "Chính Sách Đối Tác": [[...]]}`.
3. Bot Bán hàng & Web, lúc 07:30, 14:00 và 21:00, chạy `scripts/sync_products_from_excel.py --from-sheet <json> --sheet-modified <iso>`. Không kiểm tên file Excel. Script tự xếp nhóm có tên mới vào lĩnh vực khớp nhất, ghi vào `data/ia.json`, và phát hành. Ô Nhóm trống và nhãn `Khác` ở ngoài web. Có đổi thì bot mở PR. CI xanh thì bot merge.
4. Cùng mỗi lượt đó, bot ghi `lastCheckAt` dù catalog không đổi, rồi đưa file state lên `main`. Bot đọc tab `SYNC_CanhBao` trên sổ `VanPhat SYNC Nhat Ky`, báo dòng `MỚI` trong chat, rồi ghi `ĐÃ BÁO`.
5. JSON của script có mã thêm, mã gỡ, giá đổi, slug đổi, giá trống hoặc bằng 0, nhóm mới đã xếp, nhóm giữ ngoài web. PR điền mẫu `.github/PULL_REQUEST_TEMPLATE.md`.
6. `check-rules` và `check-seo` phải xanh trước khi merge. GitHub Pages build từ `main` sau khi anh merge.
7. Bot làm mới cầu nối LIVE, đối soát số mã bằng số SKU nguồn, lệch 0. Id cầu nối không vào repo.

## Codeword

Anh hoặc trợ lý ngoài nói một cụm là đúng việc, không cần nhắc lại quy trình.

| Anh nói | Việc chạy |
|---|---|
| `sync giá` | Đọc Sheet trực tiếp, mở PR catalog nếu có đổi |
| `xếp nhóm` | Nhóm mới vào lĩnh vực khớp nhất, ghi trong PR |
| `rà seo` | Rà robots, sitemap, canonical, title, Open Graph, schema, link, alt |
| `xuất danh mục` | PDF hoặc Excel cho khách, chỉ mã có ảnh, không commit file |
| `soạn thư` | Nháp. Gửi chỉ khi anh nói rõ người nhận |
| `soạn văn bản` | Nháp hành chính, tách khỏi web |
| `sắp drive` | Đúng miền, hành chính riêng, bán hàng riêng |
| `đối soát sổ` | Tồn, hóa đơn, lãi trên workbook, không đưa giá vốn lên web |
| `học sàn` | So sánh UX sàn lớn với web, sửa phần trung thực còn thiếu, mở PR |

## Quy tắc cứng

Chi tiết nằm ở rule luôn áp dụng. Chỗ đã có file thì làm theo file đó, đừng viết bản thứ hai.

1. Ba lĩnh vực, khách đi lĩnh vực → nhóm → sản phẩm, ô tìm chung: `.cursor/rules/ia-linh-vuc.mdc`. Văn phòng phẩm `vpp` (`group-images`), Nước uống & Bánh `nuoc-banh` (`product-images`), Điện gia dụng `dien-gia-dung` (`group-images`). Nguồn là `data/ia.json`, không hardcode số lượng trong HTML. Không mở lĩnh vực thứ tư. Không đổi slug cũ. Nhóm mới thì tự xếp vào lĩnh vực khớp nhất và ghi trong PR.
2. Ảnh sản phẩm phía khách mở lightbox: `.cursor/rules/product-lightbox.mdc`. Ảnh lớn, số lượng, Thêm vào giỏ, đóng bằng nút X, phím Escape, hoặc click lớp phủ. Không gỡ số lượng và nút thêm giỏ trên thẻ. Sổ nhân viên không gắn lightbox khách.
3. Nguồn giá và nhóm «Không đưa lên web»: `.cursor/rules/khong-dua-len-web.mdc` và mục «Nguồn dữ liệu duy nhất» ở trên. Sheet nguồn `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM`, đọc trực tiếp. Mã đang có trên web mà bị gán nhóm này thì gỡ trong cùng lượt. Form Đơn Đặt Hàng LIVE vẫn giữ đủ mọi mã. Không ghi fileId cầu nối LIVE hay sheet đơn nội bộ vào repo.
4. Thông tin công ty (tên, địa chỉ Mỹ Gia, điện thoại 0398 269 399, tọa độ, LocalBusiness, Street View): `.cursor/rules/thong-tin-cong-ty.mdc`.
5. Layout lọc: điện thoại là hàng chip cuộn ngang có nút thu gọn; PC là sidebar. `.cursor/rules/bo-loc-catalog.mdc`.
6. SEO: đừng làm hỏng sitemap, schema ItemList, title và meta, thư mục noscript. `.cursor/rules/seo-ky-thuat.mdc`.
7. Không ghi đè `CNAME`. Không commit bí mật, email cá nhân, tài khoản, fileId cầu nối hay đơn nội bộ, link hệ thống QLVB. Không thêm lại nút hoặc form «Đặt hàng online» / Apps Script đã gỡ. Giữ giỏ hàng, Zalo, hotline. Chi tiết: `.cursor/rules/ranh-gioi-repo.mdc`.
8. Sửa code trên nhánh, mở PR, chờ anh duyệt. Agent không push thẳng `main`. Không có Action nào commit catalog.
9. Mô tả sản phẩm, anh Hà chốt ngày 17/10/2026: `.cursor/rules/mo-ta-san-pham.mdc`. Văn tự viết, không chép nguyên văn web khác. Thông số, chất liệu, xuất xứ, công dụng và tiêu chuẩn chỉ lấy từ web chính hãng, bao bì hoặc catalog hãng, và Excel gốc hoặc KiotViet. Chưa có nguồn hãng thì chỉ hiện dữ liệu Excel hoặc Kiot, để trống mô tả dài và gắn cờ chờ xác minh. Cursor ghi nguồn từng mã trong mô tả PR; bot Web & SEO Vạn Phát đối chiếu trước khi merge.
10. Widget chat: `.cursor/rules/chat-widget-cache.mdc`. Style nằm ở `css/chat-widget.css`, do `js/chat-widget.js` nạp. Sửa hai file đó không cần tăng `?v`. Service worker lấy cả hai network-first theo pathname.

## Giao tiếp với anh Hà

Bản chuẩn ngày 17/10/2026 là `.cursor/rules/quy-tac-giao-tiep.mdc`. `.cursor/rules/giao-tiep.mdc` chỉ trỏ sang file đó, không giữ bản xưng hô hay footer khác.

Trả lời tiếng Việt, xưng em, gọi anh (hoặc anh Hà). Không dùng mình, bạn, tôi, cậu. Giọng thân thiện, ngắn, đi thẳng vào kết quả. Mọi tin trả lời anh kết thúc bằng một dòng `---`, một câu in nghiêng kiểu Gen-Z kèm một emoji, rồi dòng giờ Asia/Bangkok (UTC+7) kèm ngày âm lịch tính bằng Python `lunardate`. Không gắn khối này vào chữ trên website, email gửi đi, hay văn bản hành chính.

Vạn Phát (web, catalog, bán hàng, kho) tách khỏi văn bản hành chính nhà nước. Tự học và đề xuất cải tiến nằm ở `.cursor/rules/phoi-hop-bot.mdc`.

## Skill

| Thư mục | Khi nào |
|---|---|
| `.cursor/skills/sync-catalog/` | Đồng bộ catalog hoặc sửa script sync |
| `.cursor/skills/web-ia-linh-vuc/` | Thêm hoặc đổi lĩnh vực, nhóm, menu, tìm kiếm |
| `.cursor/skills/product-lightbox/` | Sửa thẻ sản phẩm, ảnh, giỏ hàng |
| `.cursor/skills/pdf-excel-catalog/` | Xuất danh mục PDF hoặc Excel cho khách |
| `.cursor/skills/seo-audit/` | Rà và sửa SEO kỹ thuật |
| `.cursor/skills/loc-soan-email/` | Đọc hộp thư, tóm tắt, soạn nháp |
| `.cursor/skills/soan-vb-hanh-chinh/` | Tờ trình, công văn, báo cáo, thông báo |
| `.cursor/skills/drive-theo-nghiep-vu/` | Tìm hoặc sắp file Drive theo từng miền việc |
| `.cursor/skills/ban-hang-kho-loi-nhuan/` | Sổ bán hàng, tồn, hóa đơn, lãi trong workbook |
| `.cursor/skills/hoc-san-ux/` | So sánh sàn thương mại với web và chỉnh UX catalog |

## Kiểm tra trước khi xong PR đụng web

```bash
python3 scripts/check_rules.py
python3 scripts/check_seo.py
```

`check-rules` chạy trên mọi pull request. `check-seo` chạy trên mọi pull request và thêm một lượt khi có push lên `main` (sau khi anh merge catalog). `check_seo.py` cũng kiểm link nội bộ và ảnh cùng origin; không gọi mạng ra site khác. Workflow nào cũng không deploy Pages. Lượt trên `main` đỏ thì mở PR sửa, không sửa thẳng `main`.

Semrush và Search Console làm sau khi site đã lên, theo `docs/SEO-SEMRUSH.md`. Không gắn tài khoản vào repo.

## Vai trò của Cursor và phối hợp với các bot

Cursor thuộc Bộ phận BOT A.I của Công ty Vạn Phát (CÔNG TY TNHH TƯ VẤN ĐẦU TƯ THƯƠNG MẠI VẠN PHÁT), do anh Lý Lâm Hà làm giám đốc. Cursor chỉ sửa code và script của web vanphatcompany.vn. Bot giao việc mô tả việc; Cursor mở một PR. PR không conflict và CI xanh thì bot giao việc squash-merge. CI đỏ thì Cursor sửa tiếp, không merge PR đỏ.

Tự học và đề xuất cải tiến: `.cursor/rules/phoi-hop-bot.mdc`.

Chi tiết vai trò, nguồn dữ liệu và cách phối hợp: `.cursor/rules/phoi-hop-bot.mdc`. Sơ đồ ngắn: `docs/so-do-phoi-hop.md`. Các mục phía trên giữ nguyên.
