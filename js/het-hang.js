/* Vạn Phát — nhãn hết hàng theo danh sách tay data/het-hang.json.
   Không đọc cột tồn. Thêm hoặc bớt mã trong file JSON đó. */
(function () {
  let ready = null;
  let codes = Object.create(null);
  let label = "Hết hàng";

  function apply(data) {
    codes = Object.create(null);
    label = "Hết hàng";
    const list = Array.isArray(data) ? data : data && Array.isArray(data.ma) ? data.ma : [];
    if (data && !Array.isArray(data) && data.nhan) {
      const text = String(data.nhan).trim();
      if (text) label = text;
    }
    list.forEach((ma) => {
      const key = String(ma || "")
        .trim()
        .toUpperCase();
      if (key) codes[key] = true;
    });
    return codes;
  }

  function load() {
    if (ready) return ready;
    ready = fetch("/data/het-hang.json")
      .then((res) => (res.ok ? res.json() : {}))
      .then(apply)
      .catch(() => apply({}));
    return ready;
  }

  function has(ma) {
    return !!codes[
      String(ma || "")
        .trim()
        .toUpperCase()
    ];
  }

  function text() {
    return label;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function badgeHtml(inline) {
    const cls = inline ? "product-oos product-oos-inline" : "product-oos";
    return '<span class="' + cls + '">' + escapeHtml(label) + "</span>";
  }

  window.VanPhatHetHang = { load: load, has: has, text: text, badgeHtml: badgeHtml };
  load();
})();
