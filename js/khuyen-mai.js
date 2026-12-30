/* Vạn Phát — khuyến mãi theo ngày Việt Nam (UTC+7).
   HTML tĩnh giữ banner tháng đang chạy lúc build; JS đổi theo start/end
   trong data/khuyen-mai.json. ?kmNow=YYYY-MM-DD chỉ để xem trước. */
(function () {
  const TZ = "Asia/Bangkok";

  function vnToday() {
    try {
      const forced = new URLSearchParams(location.search).get("kmNow");
      if (forced && /^\d{4}-\d{2}-\d{2}$/.test(forced)) return forced;
    } catch (e) {}
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch (e2) {
      const d = new Date();
      const vn = new Date(d.getTime() + (7 * 60 - d.getTimezoneOffset()) * 60000);
      return vn.toISOString().slice(0, 10);
    }
  }

  function inRange(row, today) {
    if (!row || typeof row !== "object") return false;
    const start = String(row.start || "").trim();
    const end = String(row.end || "").trim();
    if (start && today < start) return false;
    if (end && today > end) return false;
    return true;
  }

  function campaignClass(today) {
    if (today >= "2026-12-01" && today <= "2026-12-31") return "km-dec";
    if (today >= "2027-01-01" && today <= "2027-01-31") return "km-jan";
    return "km-off";
  }

  function applyRootClass(today) {
    const root = document.documentElement;
    root.classList.remove("km-dec", "km-jan", "km-off");
    root.classList.add(campaignClass(today));
  }

  let PROMOS = null;
  let ready = null;

  function load() {
    if (ready) return ready;
    ready = fetch("/data/khuyen-mai.json")
      .then((res) => (res.ok ? res.json() : {}))
      .then((data) => {
        PROMOS = data && typeof data === "object" ? data : {};
        return PROMOS;
      })
      .catch(() => {
        PROMOS = {};
        return PROMOS;
      });
    return ready;
  }

  function rowFor(ma) {
    if (!PROMOS) return null;
    const row = PROMOS[String(ma || "").trim().toUpperCase()];
    return row && typeof row === "object" ? row : null;
  }

  function activeRow(ma, today) {
    const row = rowFor(ma);
    return row && inRange(row, today || vnToday()) ? row : null;
  }

  function homeRow(today) {
    if (!PROMOS) return null;
    const day = today || vnToday();
    let best = null;
    Object.keys(PROMOS).forEach((ma) => {
      const row = PROMOS[ma];
      if (!row || typeof row !== "object" || !row.home) return;
      if (!inRange(row, day)) return;
      if (!best || String(row.start || "") > String(best.start || "")) best = row;
    });
    return best;
  }

  function setHidden(el, hide) {
    if (!el) return;
    el.hidden = !!hide;
  }

  function applyHome(today) {
    const day = today || vnToday();
    applyRootClass(day);
    const homes = document.querySelectorAll("[data-km-home]");
    if (!homes.length) return;
    const active = homeRow(day);
    const key = active && active.start ? String(active.start).slice(0, 7) : "";
    homes.forEach((el) => {
      const mine = el.getAttribute("data-km-home") || "";
      const on = !!(key && mine === key);
      setHidden(el, !on);
      if (on) el.removeAttribute("hidden");
    });
  }

  function ensureBadge(card, row) {
    const img = card.querySelector(".product-img");
    if (!img) return;
    let badge = img.querySelector(".km-card-badge");
    const label = row && String(row.badge || "").trim();
    if (!label) {
      if (badge) badge.hidden = true;
      return;
    }
    if (!badge) {
      badge = document.createElement("span");
      img.appendChild(badge);
    }
    badge.className = "km-card-badge" + (row.theme === "tet" ? " km-card-badge-tet" : "");
    badge.setAttribute("data-km-ma", card.getAttribute("data-ma") || "");
    badge.textContent = label;
    badge.hidden = false;
  }

  function applyCards(today) {
    document.querySelectorAll(".product-card[data-ma]").forEach((card) => {
      const ma = card.getAttribute("data-ma") || "";
      const row = activeRow(ma, today);
      const badge = card.querySelector(".km-card-badge");
      if (row && row.badge) ensureBadge(card, row);
      else if (badge) badge.hidden = true;
    });
  }

  function applyDetail(today) {
    const article = document.querySelector("article.product-detail[data-ma]");
    if (!article) return;
    const ma = article.getAttribute("data-ma") || "";
    const row = activeRow(ma, today);
    document.querySelectorAll("[data-km-block]").forEach((el) => {
      const mine = (el.getAttribute("data-km-block") || "").toUpperCase();
      setHidden(el, !(row && mine === ma.toUpperCase()));
    });
    document.querySelectorAll("[data-km-copy]").forEach((copy) => {
      const mine = (copy.getAttribute("data-km-copy") || "").toUpperCase();
      const on = !!(activeRow(mine, today));
      setHidden(copy, !on);
    });
    const empty = document.querySelector("[data-km-copy-empty]");
    if (empty) setHidden(empty, !!row);
  }

  function applyAll() {
    const today = vnToday();
    applyRootClass(today);
    applyHome(today);
    applyCards(today);
    applyDetail(today);
    document.dispatchEvent(new CustomEvent("vp-km-ready", { detail: { today: today } }));
  }

  applyRootClass(vnToday());

  window.VanPhatKhuyenMai = {
    today: vnToday,
    inRange: inRange,
    load: load,
    rowFor: rowFor,
    activeRow: activeRow,
    homeRow: homeRow,
    applyAll: applyAll,
    promos: function () {
      return PROMOS || {};
    },
  };

  load().then(applyAll);
  document.addEventListener("DOMContentLoaded", function () {
    load().then(applyAll);
  });
})();
