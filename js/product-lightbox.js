/* Vạn Phát — product image lightbox (zoom preview + add to cart) */
(function () {
  let current = null;
  let lastFocus = null;
  let promos = null;
  let promosReady = null;
  let hetHangReady = null;

  function loadPromos() {
    if (promosReady) return promosReady;
    const loader =
      window.VanPhatKhuyenMai && window.VanPhatKhuyenMai.load
        ? window.VanPhatKhuyenMai.load()
        : fetch("/data/khuyen-mai.json").then((res) => (res.ok ? res.json() : {}));
    promosReady = loader
      .then((data) => {
        promos = data && typeof data === "object" ? data : {};
        return promos;
      })
      .catch(() => {
        promos = {};
        return promos;
      });
    return promosReady;
  }

  function ensurePromoCss() {
    if (document.querySelector("link[data-km-lb-css]")) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/km-thang-12.css?v=20261230";
    link.setAttribute("data-km-lb-css", "1");
    document.head.appendChild(link);
    if (!document.querySelector("link[data-km-lb-css-01]")) {
      const tet = document.createElement("link");
      tet.rel = "stylesheet";
      tet.href = "/css/km-thang-01.css?v=20261230";
      tet.setAttribute("data-km-lb-css-01", "1");
      document.head.appendChild(tet);
    }
  }

  function formatPrice(n) {
    if (window.VanPhat && window.VanPhat.formatPrice) {
      return window.VanPhat.formatPrice(n);
    }
    return (Number(n) || 0).toLocaleString("vi-VN") + " ₫";
  }

  function placeholder() {
    if (window.VanPhat && window.VanPhat.placeholderSvg) {
      return window.VanPhat.placeholderSvg();
    }
    return "";
  }

  function loadHetHang() {
    if (hetHangReady) return hetHangReady;
    hetHangReady =
      window.VanPhatHetHang && window.VanPhatHetHang.load
        ? window.VanPhatHetHang.load()
        : Promise.resolve();
    return hetHangReady;
  }

  function productFromCard(card) {
    return {
      ma: card.getAttribute("data-ma") || "",
      ten: card.getAttribute("data-ten") || "",
      gia: Number(card.getAttribute("data-gia")) || 0,
      dvt: card.getAttribute("data-dvt") || "",
      anh: card.getAttribute("data-anh") || "",
      nhom: card.getAttribute("data-nhom") || "",
      thuongHieu: card.getAttribute("data-thuong-hieu") || "",
      quyCach: card.getAttribute("data-quy-cach") || "",
      hetHang: card.getAttribute("data-het-hang") === "1" || !!card.querySelector(".product-oos"),
    };
  }

  function isHetHang(product) {
    if (product && product.hetHang) return true;
    return !!(window.VanPhatHetHang && window.VanPhatHetHang.has && window.VanPhatHetHang.has(product && product.ma));
  }

  function applyHetHang(dialog, product) {
    const badge = dialog.querySelector("[data-lb-oos]");
    if (!badge) return;
    const on = isHetHang(product);
    badge.hidden = !on;
    badge.textContent = on
      ? window.VanPhatHetHang && window.VanPhatHetHang.text
        ? window.VanPhatHetHang.text()
        : "Hết hàng"
      : "";
  }

  function isOpen() {
    return document.body.classList.contains("lightbox-open");
  }

  function setFact(dialog, wrapSel, valueSel, value) {
    const text = String(value || "").trim();
    const wrap = dialog.querySelector(wrapSel);
    const node = dialog.querySelector(valueSel);
    if (node) node.textContent = text;
    if (wrap) wrap.hidden = !text;
  }

  function promoRow(ma) {
    if (!promos) return null;
    const row = promos[String(ma || "").trim().toUpperCase()];
    if (!row || typeof row !== "object") return null;
    if (window.VanPhatKhuyenMai && window.VanPhatKhuyenMai.inRange) {
      if (!window.VanPhatKhuyenMai.inRange(row, window.VanPhatKhuyenMai.today())) return null;
    }
    const kicker = String(row.label || "").trim();
    const detail = String(row.detail || "").trim();
    const period = String(row.period || "").trim();
    if (!kicker && !detail) return null;
    return {
      kicker: kicker,
      detail: period ? detail + (detail ? " · " : "") + period : detail,
      tet: row.theme === "tet",
    };
  }

  function applyPromo(dialog, ma) {
    const box = dialog.querySelector("[data-lb-km]");
    if (!box) return;
    const row = promoRow(ma);
    const kicker = dialog.querySelector("[data-lb-km-kicker]");
    const detail = dialog.querySelector("[data-lb-km-detail]");
    if (!row) {
      box.hidden = true;
      if (kicker) kicker.textContent = "";
      if (detail) detail.textContent = "";
      return;
    }
    if (kicker) {
      kicker.textContent = row.kicker;
      kicker.hidden = !row.kicker;
    }
    if (detail) {
      detail.textContent = row.detail;
      detail.hidden = !row.detail;
    }
    box.hidden = false;
    box.classList.toggle("km-offer-tet", !!row.tet);
  }

  function ensureModal() {
    if (document.getElementById("product-lightbox")) return;
    ensurePromoCss();

    const overlay = document.createElement("div");
    overlay.id = "product-lightbox-overlay";
    overlay.className = "product-lightbox-overlay";
    overlay.setAttribute("aria-hidden", "true");

    const dialog = document.createElement("div");
    dialog.id = "product-lightbox";
    dialog.className = "product-lightbox";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "product-lightbox-title");
    dialog.setAttribute("aria-hidden", "true");
    dialog.innerHTML = `
      <button type="button" class="product-lightbox-close" data-lb-close aria-label="Đóng">×</button>
      <div class="product-lightbox-scroll">
        <div class="product-lightbox-media">
          <img data-lb-img alt="" width="960" height="960" />
        </div>
        <div class="product-lightbox-body">
          <div class="product-nhom" data-lb-nhom></div>
          <h2 id="product-lightbox-title" class="product-lightbox-title"></h2>
          <div class="product-lightbox-meta">
            <span>Mã: <strong data-lb-ma></strong></span>
            <span>ĐVT: <strong data-lb-dvt></strong></span>
            <span data-lb-brand-wrap hidden>Thương hiệu: <strong data-lb-brand></strong></span>
            <span data-lb-spec-wrap hidden>Quy cách: <strong data-lb-spec></strong></span>
          </div>
          <div class="km-offer km-offer-lb" data-lb-km hidden>
            <p class="km-offer-kicker" data-lb-km-kicker></p>
            <p class="km-offer-detail" data-lb-km-detail></p>
          </div>
          <div class="product-lightbox-price" data-lb-price></div>
          <span class="product-oos product-oos-inline" data-lb-oos hidden>Hết hàng</span>
          <div class="product-actions">
            <div class="qty-control">
              <button type="button" class="qty-btn" data-lb-minus aria-label="Giảm số lượng">−</button>
              <input type="number" class="qty-input" value="1" min="1" max="999" data-lb-qty aria-label="Số lượng" />
              <button type="button" class="qty-btn" data-lb-plus aria-label="Tăng số lượng">+</button>
            </div>
            <button type="button" class="btn btn-add-cart" data-lb-add>Thêm vào giỏ</button>
          </div>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    document.body.appendChild(dialog);

    overlay.addEventListener("click", close);

    dialog.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest("[data-lb-close]")) {
        close();
        return;
      }
      const qty = dialog.querySelector("[data-lb-qty]");
      if (e.target.closest("[data-lb-minus]") && qty) {
        qty.value = Math.max(1, (Number(qty.value) || 1) - 1);
        return;
      }
      if (e.target.closest("[data-lb-plus]") && qty) {
        qty.value = Math.min(999, (Number(qty.value) || 1) + 1);
        return;
      }
      if (e.target.closest("[data-lb-add]")) {
        addCurrent();
      }
    });

    dialog.addEventListener("change", (e) => {
      const input = e.target.closest("[data-lb-qty]");
      if (!input) return;
      const q = Math.max(1, Math.min(999, Number(input.value) || 1));
      input.value = String(q);
    });
  }

  function usable(url) {
    if (window.VanPhat && window.VanPhat.usableImage) return window.VanPhat.usableImage(url);
    const src = String(url || "").trim();
    return /^(https?:|data:)/i.test(src) ? src : "";
  }

  function imageSrc(card, product) {
    const img = card.querySelector(".product-img img");
    const live = usable(img && img.getAttribute("src"));
    if (live) return live;
    const stored = usable(product.anh);
    if (stored) return stored;
    return placeholder();
  }

  function showProduct(product, src, trigger) {
    if (!product || (!product.ma && !product.ten)) return;
    ensureModal();

    const dialog = document.getElementById("product-lightbox");
    const overlay = document.getElementById("product-lightbox-overlay");
    current = product;
    lastFocus = trigger || document.activeElement;

    const img = dialog.querySelector("[data-lb-img]");
    img.alt = product.ten || "Sản phẩm";
    const original = usable(product.anh) || usable(src) || "";
    const drive = window.VanPhat && window.VanPhat.driveImage;
    const webp = drive ? drive(original, 960, true) : original;
    const jpeg = drive ? drive(original, 960, false) : original;
    img.onerror = function () {
      if (webp && jpeg && this.getAttribute("src") === webp && jpeg !== webp) {
        this.onerror = function () {
          this.onerror = null;
          const fallback = placeholder();
          if (fallback) this.src = fallback;
        };
        this.src = jpeg;
        return;
      }
      this.onerror = null;
      const fallback = placeholder();
      if (fallback) this.src = fallback;
    };
    img.src = webp || jpeg || src || placeholder();

    const nhom = dialog.querySelector("[data-lb-nhom]");
    nhom.textContent = product.nhom || "";
    nhom.hidden = !product.nhom;
    dialog.querySelector("#product-lightbox-title").textContent =
      product.ten || product.ma || "Sản phẩm";
    dialog.querySelector("[data-lb-ma]").textContent = product.ma || "—";
    dialog.querySelector("[data-lb-dvt]").textContent = product.dvt || "—";
    setFact(dialog, "[data-lb-brand-wrap]", "[data-lb-brand]", product.thuongHieu);
    setFact(dialog, "[data-lb-spec-wrap]", "[data-lb-spec]", product.quyCach);
    const priced = Number(product.gia) > 0;
    dialog.querySelector("[data-lb-price]").textContent = priced ? formatPrice(product.gia) : "Liên hệ báo giá";
    const addBtn = dialog.querySelector("[data-lb-add]");
    if (addBtn) addBtn.textContent = priced ? "Thêm vào giỏ" : "Chat Zalo";

    const qty = dialog.querySelector("[data-lb-qty]");
    if (qty) qty.value = "1";
    applyPromo(dialog, product.ma);
    applyHetHang(dialog, product);
    if (!promos) {
      const openedMa = product.ma;
      loadPromos().then(() => {
        if (!isOpen() || !current || current.ma !== openedMa) return;
        applyPromo(dialog, openedMa);
      });
    }
    const openedHetMa = product.ma;
    loadHetHang().then(() => {
      if (!isOpen() || !current || current.ma !== openedHetMa) return;
      applyHetHang(dialog, current);
    });
    const scroller = dialog.querySelector(".product-lightbox-scroll");
    if (scroller) scroller.scrollTop = 0;

    overlay.classList.add("open");
    dialog.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    dialog.setAttribute("aria-hidden", "false");
    document.body.classList.add("lightbox-open");

    const closeBtn = dialog.querySelector("[data-lb-close]");
    if (closeBtn) closeBtn.focus();
  }

  function open(card, trigger) {
    if (!card) return;
    const product = productFromCard(card);
    showProduct(product, imageSrc(card, product), trigger);
  }

  function openProduct(raw, trigger) {
    if (!raw) return;
    showProduct(
      {
        ma: raw.ma || "",
        ten: raw.ten || "",
        gia: Number(raw.gia) || 0,
        dvt: raw.dvt || "",
        anh: raw.anh || "",
        nhom: raw.nhom || "",
        thuongHieu: raw.thuongHieu || "",
        quyCach: raw.quyCach || "",
        hetHang: !!raw.hetHang,
      },
      raw.anh || placeholder(),
      trigger
    );
  }

  function close() {
    const dialog = document.getElementById("product-lightbox");
    const overlay = document.getElementById("product-lightbox-overlay");
    if (dialog) {
      dialog.classList.remove("open");
      dialog.setAttribute("aria-hidden", "true");
    }
    if (overlay) {
      overlay.classList.remove("open");
      overlay.setAttribute("aria-hidden", "true");
    }
    document.body.classList.remove("lightbox-open");
    current = null;
    const back = lastFocus;
    lastFocus = null;
    if (back && typeof back.focus === "function" && document.contains(back)) {
      back.focus();
    }
  }

  function addCurrent() {
    if (!current || !window.VanPhatCart || !window.VanPhatCart.add) return;
    const dialog = document.getElementById("product-lightbox");
    const input = dialog && dialog.querySelector("[data-lb-qty]");
    let qty = input ? Number(input.value) || 1 : 1;
    qty = Math.max(1, Math.min(999, qty));
    if (input) input.value = String(qty);
    window.VanPhatCart.add(current, qty);
  }

  function focusables(dialog) {
    return Array.from(
      dialog.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.disabled && el.offsetParent !== null);
  }

  function onKeydown(e) {
    if (e.key === "Escape" && isOpen()) {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }

    if (e.key === "Tab" && isOpen()) {
      const dialog = document.getElementById("product-lightbox");
      if (!dialog) return;
      const list = focusables(dialog);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    const zoom =
      e.target && e.target.closest ? e.target.closest("[data-product-zoom]") : null;
    if (!zoom) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = zoom.closest(".product-card");
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    open(card, zoom);
  }

  function onClick(e) {
    const zoom = e.target.closest("[data-product-zoom]");
    if (!zoom) return;
    const card = zoom.closest(".product-card");
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    open(card, zoom);
  }

  window.VanPhatLightbox = { openProduct: openProduct };

  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeydown, true);

  document.addEventListener("DOMContentLoaded", function () {
    loadPromos();
    ensureModal();
  });
})();
