# Sơ đồ phối hợp

Quy tắc áp mỗi lượt nằm ở `.cursor/rules/phoi-hop-bot.mdc`. Tài liệu đầy đủ nằm trên máy chung của các bot, Cursor không truy cập được: `/workspace/sodo/so-do-va-mo-hinh-hoat-dong-van-phat.docx`.

## Luồng danh mục

Từ 18/10/2026 nguồn mã, tên và giá là Google Sheet `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM`, sheet `Danh Mục Vật Tư`. Bản Excel `1xgIKFgdd1iki3uoeIRh29FMrOzxRfreR` là bản sao chỉ đọc, chỉ Apps Script `dong-bo-2-chieu` được ghi.

Một đường, anh Hà chốt 04/12/2026:

- Sheet nguồn → Apps Script `apps-script/dong-bo-2-chieu` → Excel bản sao → bot Bán hàng & Web (`scripts/sync_products_from_excel.py`, làm mới cầu nối LIVE) → `data/products.json`.
- Web bỏ nhóm «Không đưa lên web» và giữ ba lĩnh vực. Bot chạy 8:09 và 14:09, mở PR khi có đổi. Không có Action đẩy `main`.

Cursor không sửa tay giá hay tên sản phẩm, không ghi vào bản Excel sao, sổ công nợ v7, hay KiotViet.

## Nguyên tắc nguồn

Mỗi loại dữ liệu có một nguồn chuẩn. Mỗi nguồn chỉ một bot được ghi. Bot khác thấy sai thì nhắn bot chủ, không tự sửa. Ktra Seo Catolog thấy web lệch Excel thì báo QL Kiot, kèm mã VP, giá web và giá Excel.

## Cursor và pull request

Cursor nhận việc code qua cloud agent. Bot giao việc mô tả việc, Cursor mở một PR. Bot vận hành chỉ chạy script, không tự sửa code.

PR không conflict và CI xanh thì bot giao việc tự squash-merge. Anh Hà cho phép thường trực từ 14/10/2026. CI đỏ thì Cursor sửa trước. Không merge PR đỏ.

## Việc luôn cần anh Hà duyệt

Xác nhận đã thu tiền. Hủy hoặc sửa bill. Xuất hóa đơn. Gửi email hoặc Zalo ra ngoài. Xóa dữ liệu. Đổi cơ chế mã sản phẩm.
