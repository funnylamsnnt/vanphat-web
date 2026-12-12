# Sơ đồ phối hợp

Quy tắc áp mỗi lượt nằm ở `.cursor/rules/phoi-hop-bot.mdc`. Tài liệu đầy đủ nằm trên máy chung của các bot, Cursor không truy cập được: `/workspace/sodo/so-do-va-mo-hinh-hoat-dong-van-phat.docx`.

## Luồng danh mục

Từ 12/12/2026 web đọc thẳng Google Sheet `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM`, tab `Danh Mục Vật Tư` và tab `Chính Sách Đối Tác`. File Excel bản sao không còn là nguồn web.

- Sheet → bot (connector, JSON hai tab) → `scripts/sync_products_from_excel.py --from-sheet` → `data/products.json` và trang sinh tự động.
- Web bỏ nhóm «Không đưa lên web» và giữ ba lĩnh vực. Bot chạy 07:30, 14:00 và 21:00, mở PR khi có đổi. CI xanh thì bot merge. Không có Action đẩy `main`.

Cursor không sửa tay giá hay tên sản phẩm, không ghi vào bản Excel sao, sổ công nợ v7, hay KiotViet.

## Nguyên tắc nguồn

Mỗi loại dữ liệu có một nguồn chuẩn. Mỗi nguồn chỉ một bot được ghi. Bot khác thấy sai thì nhắn bot chủ, không tự sửa. Ktra Seo Catolog thấy web lệch Sheet thì báo QL Kiot, kèm mã VP, giá web và giá Sheet.

## Cursor và pull request

Cursor nhận việc code qua cloud agent. Bot giao việc mô tả việc, Cursor mở một PR. Bot vận hành chỉ chạy script, không tự sửa code.

PR không conflict và CI xanh thì bot giao việc tự squash-merge. Anh Hà cho phép thường trực từ 14/10/2026. CI đỏ thì Cursor sửa trước. Không merge PR đỏ.

## Việc luôn cần anh Hà duyệt

Xác nhận đã thu tiền. Hủy hoặc sửa bill. Xuất hóa đơn. Gửi email hoặc Zalo ra ngoài. Xóa dữ liệu. Đổi cơ chế mã sản phẩm.
