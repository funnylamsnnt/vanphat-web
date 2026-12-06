# Website Vạn Phát

Site tĩnh (HTML/CSS/JS) cho **Công ty TNHH Tư vấn Đầu tư Thương mại Vạn Phát**.

## Cấu trúc

```
vanphat-website/
├── index.html          # Trang chủ
├── san-pham.html       # Catalog mọi lĩnh vực (lọc / tìm kiếm, JS)
├── linh-vuc/           # Trang lĩnh vực L1 (sinh bởi script)
├── san-pham/           # Trang nhóm + trang SKU tĩnh (sinh bởi script)
├── photocopy.html      # Dịch vụ photocopy & in màu
├── lien-he.html        # Liên hệ
├── khu-vuc.html        # Khu vực phục vụ Nam Nha Trang / Mỹ Gia
├── nhan-vien.html      # Nội bộ — nhân viên lập đơn (không có trên nav khách)
├── robots.txt
├── sitemap.xml
├── css/styles.css
├── js/main.js          # Nav, format giá, fallback ảnh
├── js/products.js      # Load JSON, filter/search, featured
├── js/catalog-paths.js # Map mã → URL tĩnh (sinh bởi script)
├── js/cart.js          # Giỏ hàng khách
├── js/staff-order.js   # Đơn NV (localStorage riêng, formsubmit + GAS tuỳ chọn)
├── gas/StaffOrderInbox.gs  # Apps Script ghi Sheet đơn NV
├── scripts/generate_catalog_pages.py
├── data/ia.json        # Cấu hình lĩnh vực → nhóm (không hardcode số lượng)
├── data/products.json  # Catalog (giá bán) + linh_vuc[] nhúng khi sync Excel
├── docs/SEO-SEMRUSH.md
└── README.md
```

## SEO — trang sản phẩm tĩnh

Catalog trên `san-pham.html` vẫn lọc bằng JavaScript. Google đọc thêm trang HTML tĩnh:

- Lĩnh vực: `linh-vuc/<slug>.html` (ví dụ `linh-vuc/vpp.html`, `linh-vuc/nuoc-banh.html`)
- Nhóm (canonical): `san-pham/nhom-<slug>.html` (ví dụ `san-pham/nhom-giay.html`, `san-pham/nhom-nuoc-uong.html`)
- Sản phẩm: `san-pham/<mã>-<tên>.html` (ví dụ `san-pham/vp063-bi-ho-so-a4-trang.html`)

Slug lấy từ mã (`VP063` → `vp063`) và tên đã bỏ dấu. Thẻ trên trang chủ và catalog trỏ tới các URL này; lightbox và thêm vào giỏ giữ nguyên.

### Chốt an toàn tên file Excel (từ 10/10/2026)

Bản Excel là bản sao chỉ đọc. Trước mỗi lượt sync, đọc metadata Drive của file `1xgIKFgdd1iki3uoeIRh29FMrOzxRfreR` (connector Drive `get_file_metadata` → `title`) và truyền vào:

```bash
python3 scripts/sync_products_from_excel.py /workspace/vanphat-sync/PHIEU_BAO_GIA_VAN_PHAT_2026.xlsx \
  --drive-title "PHIEU BAO GIA VAN PHAT - 2026.xlsx"
```

Nếu tên kết thúc bằng `.tmp` (lỗi lưu Excel/Drive for desktop, như `FB1DA4E5.tmp` ngày 10/10/2026) hoặc khác `PHIEU BAO GIA VAN PHAT - 2026.xlsx` (đã chuẩn hóa hoa/thường, dấu, khoảng trắng, đuôi), script thoát mã **3** trước khi ghi gì: không deploy web, không refresh cầu nối LIVE, báo anh Hà. Logic nằm ở `scripts/source_title_guard.py`.

### Đường ống catalog một chiều

Anh Hà chốt 04/12/2026: một đường, không còn GitHub Action đẩy `main`.

1. Google Sheet `1Hwslun92TLrhXAMgiVDdd6wyvVXP6sqOQbuTKiLKRrM` là nguồn từ 18/10/2026, sheet `Danh Mục Vật Tư`.
2. Apps Script `apps-script/dong-bo-2-chieu` (project **VanPhat Dong Bo 2 Chieu**) ghi bản sao Excel `1xgIKFgdd1iki3uoeIRh29FMrOzxRfreR`. Excel là bản chỉ đọc đối với bot. Không có chỗ nào khác được ghi file này.
3. Bot Bán hàng & Web chạy `scripts/sync_products_from_excel.py` trên bản Excel đó, rồi làm mới cầu nối LIVE. Id cầu nối không ghi vào repo.
4. Kết quả phát hành là `data/products.json` và các trang sinh tự động, qua pull request. Không có Action nào commit catalog lên `main`.

Bot ghi `lastCheckAt` (ISO) trong `scripts/sync_state.json` mỗi lượt 8:09 và 14:09, kể cả khi không đổi mã hay giá, và đưa mốc đó lên `main`. `scripts/check_catalog_freshness.py` đọc mốc này, in `OK` hoặc `STALE > 24h`, luôn thoát 0. Workflow `catalog-freshness` chạy mỗi ngày, mở hoặc cập nhật một issue nhãn `catalog-stale` khi cũ và đóng issue đó khi tươi. Workflow không cần secret.

Khi guard Apps Script chặn xuất hoặc một lượt lỗi, script ghi một dòng `MỚI` vào tab `SYNC_CanhBao` trên sổ `VanPhat SYNC Nhat Ky`. Bot đọc dòng `MỚI`, báo trong chat, rồi đổi trạng thái thành `ĐÃ BÁO`. Không gửi email.

Sau khi Excel cập nhật `data/products.json`, `scripts/sync_products_from_excel.py` tự gọi generator. Nếu chỉ sửa JSON:

```bash
python3 scripts/generate_catalog_pages.py
```

Script ghi `san-pham/*.html`, `sitemap.xml`, `robots.txt`, `js/catalog-paths.js`, và xóa trang SKU cũ do chính nó sinh ra. Commit các file đó rồi merge `main` để GitHub Pages phát hành. Sitemap: https://vanphatcompany.vn/sitemap.xml. Các bước Semrush và Search Console: [docs/SEO-SEMRUSH.md](docs/SEO-SEMRUSH.md).

## Bán chạy 4 tuần

Khối «Bán chạy 4 tuần qua» và nhãn **Hot** lấy thứ hạng đã tính. Repo này public, nên **không commit file hóa đơn**. Mẫu định dạng (không phải số liệu) nằm ở `data/hoa-don-gtgt/mau/`.

CSV ngoài repo, ngày `YYYY-MM-DD`:

```text
so_hd,ngay,ma_vp,so_luong,don_gia,thanh_tien
MAU-1,2026-01-15,VP049,1,14000,14000
```

JSON cùng khóa, dạng mảng hoặc `{"dong":[...]}`. `thanh_tien` đã gồm VAT. Không ghi tên khách hay nhân viên.

Cách chấm, chỉ chạy trên máy có file nguồn: cửa sổ 28 ngày tính cả ngày chốt. Bỏ dòng không dương, mã không có trang, giá web bằng 0, nhóm «Không đưa lên web». Điểm = 50% hạng phần trăm số lượng + 50% hạng phần trăm doanh thu, vì cái, xấp, ram, hộp không cùng đơn vị. Hòa điểm thì ưu tiên doanh thu, rồi số lượng, rồi mã. Lấy tối đa 10.

`data/ban-chay.json` chỉ có `items[]` với `hang`, `ma`, `ten`, `href`, `gia` (giá bán lẻ trên web). Không có số lượng, doanh thu, điểm, số hóa đơn. Cùng lúc script ghi lại khối HTML tĩnh và schema `ItemList` trên `index.html` để Google đọc được khi JSON đổi. Bốn ảnh đầu của khối dùng `loading="eager"`, không `fetchpriority`. Nhãn máy rộng là «Hot · Bán chạy»; điện thoại chỉ hiện «Hot», aria-label giữ đủ cụm. Script ghi lại `index.html` khi thứ tự mã đổi, hoặc khi tên, link, `data-gia` hay chữ giá đang hiện (ví dụ «69.000 ₫») lệch JSON. Điện thoại: nhãn «Hot» có `title="Hot · Bán chạy"`. Máy rộng không gắn title đó.

```bash
python3 scripts/rank_ban_chay.py --csv /duong/dan/ngoai/hoadon.csv --as-of 2026-10-31
```

Hoặc `BAN_CHAY_CSV` trỏ cùng file. Script từ chối đường dẫn nằm trong repo, và từ chối file bill KiotViet (`bills_thang*`, tên có `kiot`). Không có GitHub Action cho việc này: máy ngoài chạy script mỗi tuần, lịch thứ Hai giờ Việt Nam, rồi chỉ commit JSON và khối trang chủ. Test không khóa danh sách mã của một tuần cũ; vẫn bắt schema công khai, trang chủ khớp JSON, và không lộ số lượng hay doanh thu. Trang chủ không ghi nguồn chứng từ.

## Preview local

**Cách 1 — Python (khuyến nghị, vì `fetch` JSON cần HTTP):**

```bash
cd /workspace
python3 -m http.server 8080
```

Mở trình duyệt: http://localhost:8080  
Trang nhân viên: http://localhost:8080/nhan-vien.html

**Cách 2 — mở file trực tiếp** (`file://`): HTML/CSS chạy được; catalog/featured cần server vì `fetch('data/products.json')`.

## Trang nhân viên

- URL: [`/nhan-vien.html`](https://vanphatcompany.vn/nhan-vien.html) (staff-only — không gắn vào menu khách trên các trang khác)
- Chỉ hiện **giá bán**; không có giá vốn / LN trên file công khai
- Gửi đơn: formsubmit.co → `congtytnhhvanphat999@gmail.com` (tiêu đề `[NV]…`)
- Tuỳ chọn Sheet: deploy `gas/StaffOrderInbox.gs`, dán URL vào `STAFF_INBOX_GAS_URL` trong `js/staff-order.js`
- Sheet đơn NV: [1Nq_Ts5j579y_lJud3JtYO0m2b9hvtRuqDle8DMm7Zyg](https://docs.google.com/spreadsheets/d/1Nq_Ts5j579y_lJud3JtYO0m2b9hvtRuqDle8DMm7Zyg)

## Thông tin công ty

- **Tên:** Công ty TNHH Tư vấn Đầu tư Thương mại Vạn Phát
- **Địa chỉ:** LK 19-06 Đường số 20 KĐT Mỹ Gia, Phường Nam Nha Trang
- **Hotline / CSKH:** 0398 269 399
- **Đặt hàng:** thêm vào giỏ trên web, rồi chốt đơn bằng email. Hotline và Zalo vẫn dùng để báo giá.

## Thiết kế

- Màu: navy `#1F4E78`, kem, nhấn vàng `#C9A227`
- Font: Be Vietnam Pro (Google Fonts)
- Mobile-first, vanilla JS — không framework
