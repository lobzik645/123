(function () {
  "use strict";

  if (window.location.hash && window.location.hash.length > 1) {
    var scrollToHash = function () {
      var target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!target) return;
      var h = document.querySelector(".site-header");
      var offset = h ? h.offsetHeight + 12 : 84;
      var top = target.getBoundingClientRect().top + window.scrollY - offset;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, Math.max(0, top));
      document.documentElement.style.scrollBehavior = "";
      target.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("is-visible"); });
    };
    scrollToHash();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scrollToHash);
    }
    window.addEventListener("load", function () {
      scrollToHash();
      setTimeout(scrollToHash, 150);
    });
  }

  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  if (header && toggle) {
    var setMenu = function (open) {
      header.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Закрыть" : "Меню";
    };
    toggle.addEventListener("click", function () {
      setMenu(!header.classList.contains("open"));
    });
    header.addEventListener("click", function (e) {
      if (e.target.closest(".site-nav a")) setMenu(false);
    });
    document.addEventListener("click", function (e) {
      if (header.classList.contains("open") && !e.target.closest(".site-header")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && header.classList.contains("open")) setMenu(false);
    });
  }

  var lb = document.createElement("div");
  lb.className = "lb";
  lb.innerHTML =
    '<button class="close" type="button" aria-label="Закрыть">✕</button>' +
    '<button class="prev" type="button" aria-label="Предыдущее">‹</button>' +
    '<button class="next" type="button" aria-label="Следующее">›</button>' +
    '<span class="idx"></span>' +
    '<img src="" alt="" draggable="false">' +
    '<p class="cap"></p>' +
    '<p class="hint">Колесо или щипок — масштаб · двойное нажатие — приблизить · тянуть — передвинуть</p>';
  document.body.appendChild(lb);

  var lbImg = lb.querySelector("img");
  var lbCap = lb.querySelector(".cap");
  var lbIdx = lb.querySelector(".idx");
  var group = [];
  var current = 0;

  var SCALE_MAX = 5;
  var scale = 1, tx = 0, ty = 0;
  var baseCx = 0, baseCy = 0;
  var pointers = new Map();
  var pinchPrev = null;
  var swipeStart = null;
  var moved = false;
  var lastTap = 0, lastTapX = 0, lastTapY = 0;
  var lastPointerType = "";
  var animTimer = 0;

  function apply() {
    lbImg.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
  }

  function noAnim() {
    lbImg.style.transition = "none";
    clearTimeout(animTimer);
    animTimer = setTimeout(function () { lbImg.style.transition = ""; }, 180);
  }

  function animZoom(cx, cy, f) {
    clearTimeout(animTimer);
    lbImg.style.transition = "";
    zoomAt(cx, cy, f);
  }

  function measureBase() {
    var r = lbImg.getBoundingClientRect();
    baseCx = r.left + r.width / 2;
    baseCy = r.top + r.height / 2;
  }

  function clampPan() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var hx = lbImg.offsetWidth * scale / 2;
    var hy = lbImg.offsetHeight * scale / 2;
    var lo = Math.min(hx - baseCx, vw - hx - baseCx);
    var hi = Math.max(hx - baseCx, vw - hx - baseCx);
    tx = Math.min(hi, Math.max(lo, tx));
    lo = Math.min(hy - baseCy, vh - hy - baseCy);
    hi = Math.max(hy - baseCy, vh - hy - baseCy);
    ty = Math.min(hi, Math.max(lo, ty));
  }

  function zoomAt(cx, cy, factor) {
    var ns = Math.min(SCALE_MAX, Math.max(1, scale * factor));
    if (ns === scale) return;
    var k = ns / scale;
    var qx = cx - baseCx, qy = cy - baseCy;
    tx = qx * (1 - k) + tx * k;
    ty = qy * (1 - k) + ty * k;
    scale = ns;
    if (scale <= 1.001) { tx = 0; ty = 0; }
    lb.classList.toggle("is-zoomed", scale > 1.001);
    clampPan();
    apply();
  }

  function resetZoom() {
    scale = 1; tx = 0; ty = 0; pinchPrev = null;
    lb.classList.remove("is-zoomed", "is-dragging");
    lbImg.style.transition = "";
    apply();
  }

  function show(i) {
    current = (i + group.length) % group.length;
    var fig = group[current];
    var full = fig.getAttribute("data-full");
    var cap = fig.getAttribute("data-cap") || "";
    resetZoom();
    lbImg.src = full;
    lbImg.alt = cap;
    lbCap.textContent = cap;
    lbIdx.textContent = (current + 1) + " / " + group.length;
  }

  lbImg.addEventListener("load", function () {
    if (scale === 1 && tx === 0 && ty === 0) measureBase();
  });

  function openLb(fig) {
    var album = fig.closest("[data-album]") || document;
    group = Array.prototype.slice.call(album.querySelectorAll("[data-full]"));
    show(group.indexOf(fig));
    lb.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeLb() {
    lb.classList.remove("open");
    document.body.style.overflow = "";
    resetZoom();
    moved = false;
    lbImg.src = "";
  }

  lb.addEventListener("wheel", function (e) {
    if (!lb.classList.contains("open")) return;
    e.preventDefault();
    noAnim();
    var d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    zoomAt(e.clientX, e.clientY, Math.pow(1.0022, -d));
  }, { passive: false });

  lb.addEventListener("pointerdown", function (e) {
    if (!lb.classList.contains("open") || e.target.closest(".lb button")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pointers.size === 2) {
      swipeStart = null;
      var pts = Array.prototype.slice.call(pointers.values());
      pinchPrev = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        mx: (pts[0].x + pts[1].x) / 2,
        my: (pts[0].y + pts[1].y) / 2
      };
    } else if (scale > 1) {
      swipeStart = null;
      lb.classList.add("is-dragging");
    } else if (e.pointerType !== "mouse") {
      swipeStart = { x: e.clientX, y: e.clientY, t: Date.now() };
    }
  });

  lb.addEventListener("pointermove", function (e) {
    var prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2 && pinchPrev) {
      var pts = Array.prototype.slice.call(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      var mx = (pts[0].x + pts[1].x) / 2;
      var my = (pts[0].y + pts[1].y) / 2;
      moved = true;
      noAnim();
      tx += mx - pinchPrev.mx;
      ty += my - pinchPrev.my;
      if (dist > 0 && pinchPrev.dist > 0) zoomAt(mx, my, dist / pinchPrev.dist);
      else { clampPan(); apply(); }
      pinchPrev = { dist: dist, mx: mx, my: my };
    } else if (pointers.size === 1 && scale > 1) {
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (dx || dy) {
        moved = true;
        noAnim();
        tx += dx;
        ty += dy;
        clampPan();
        apply();
      }
    }
  });

  function endPointer(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size < 2) pinchPrev = null;
    if (pointers.size === 0) lb.classList.remove("is-dragging");
    lastPointerType = e.pointerType;
    if (swipeStart && scale === 1 && group.length > 1) {
      var dx = e.clientX - swipeStart.x;
      var dy = e.clientY - swipeStart.y;
      var dt = Date.now() - swipeStart.t;
      swipeStart = null;
      if (dt < 500 && Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        moved = true;
        show(current + (dx < 0 ? 1 : -1));
        return;
      }
    }
    swipeStart = null;

    if (!moved && e.pointerType !== "mouse") {
      var now = Date.now();
      var dbl = now - lastTap < 350 &&
        Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 44;
      lastTap = dbl ? 0 : now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
      if (dbl) {
        if (scale > 1) animZoom(e.clientX, e.clientY, 1 / scale);
        else animZoom(e.clientX, e.clientY, 2.6);
      }
    }
  }
  lb.addEventListener("pointerup", endPointer);
  lb.addEventListener("pointercancel", endPointer);

  lb.addEventListener("dblclick", function (e) {
    if (!lb.classList.contains("open")) return;
    if (!e.target.closest(".lb img")) return;
    if (lastPointerType === "touch" || lastPointerType === "pen") return;
    if (scale > 1) animZoom(e.clientX, e.clientY, 1 / scale);
    else animZoom(e.clientX, e.clientY, 2.6);
  });

  window.addEventListener("resize", function () {
    if (!lb.classList.contains("open")) return;
    if (scale === 1) { tx = 0; ty = 0; apply(); measureBase(); }
    else { clampPan(); apply(); }
  });

  document.addEventListener("click", function (e) {
    var fig = e.target.closest("[data-full]");
    if (fig) { openLb(fig); return; }
    if (e.target.closest(".lb .close")) closeLb();
    if (e.target.closest(".lb .prev")) show(current - 1);
    if (e.target.closest(".lb .next")) show(current + 1);
    if (moved) { moved = false; return; }
    if (e.target === lb) closeLb();
  });

  document.addEventListener("keydown", function (e) {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowLeft") show(current - 1);
    if (e.key === "ArrowRight") show(current + 1);
    if (e.key === "+" || e.key === "=") animZoom(baseCx, baseCy, 1.45);
    if (e.key === "-") animZoom(baseCx, baseCy, 1 / 1.45);
    if (e.key === "0" && scale > 1) animZoom(baseCx, baseCy, 1 / scale);
  });

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var revealTargets = Array.prototype.slice.call(document.querySelectorAll([
    ".hero .inner",
    ".hero-facts .cell",
    ".sec-head",
    ".cards .card",
    ".split > div",
    ".split > figure",
    ".ph-row > figure",
    ".timeline .event",
    ".dl .item",
    ".route",
    ".dir .row",
    "figure.fig",
    ".album > h3",
    ".album > .count",
    ".masonry > figure",
    ".table",
    ".form-note",
    ".poi .item"
  ].join(",")));

  var seen = new Set();
  revealTargets = revealTargets.filter(function (el) {
    if (seen.has(el)) return false;
    seen.add(el);
    return true;
  });

  if (!reduceMotion && "IntersectionObserver" in window) {
    var byParent = new Map();
    revealTargets.forEach(function (el) {
      var fadeOnly = el.closest(".masonry") !== null;
      el.classList.add("reveal");
      if (fadeOnly) el.classList.add("reveal-fade");
      var parent = el.parentElement;
      var idx = byParent.get(parent) || 0;
      byParent.set(parent, idx + 1);
      el.style.setProperty("--rd", Math.min(idx, 7) * 75 + "ms");
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -7% 0px", threshold: 0.06 });

    revealTargets.forEach(function (el) { io.observe(el); });
  }

  var visitForm = document.getElementById("visit-form");
  if (visitForm) {
    var MAX_PROFILE_URL = "";
    var visitStatus = visitForm.querySelector(".form-status");

    var fieldVal = function (sel) {
      var node = visitForm.querySelector(sel);
      return node ? node.value.trim() : "";
    };

    visitForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var wants = Array.prototype.map.call(
        visitForm.querySelectorAll('input[name="visit"]:checked'),
        function (cb) { return cb.value; }
      );
      var lines = ["Здравствуйте! Хочу приехать в Михайловск."];
      var name = fieldVal('[name="name"]');
      var phone = fieldVal('[name="phone"]');
      var when = fieldVal('[name="when"]');
      var msg = fieldVal('[name="msg"]');
      if (name) lines.push("Имя: " + name);
      if (phone) lines.push("Телефон: " + phone);
      if (wants.length) lines.push("Хотим посетить: " + wants.join(", "));
      if (when) lines.push("Даты: " + when);
      if (msg) lines.push("Комментарий: " + msg);

      var text = lines.join("\n");
      var url = MAX_PROFILE_URL || ("https://max.ru/:share?text=" + encodeURIComponent(text));

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () {});
      }

      window.open(url, "_blank", "noopener");
      if (visitStatus) {
        visitStatus.textContent = "";
        visitStatus.appendChild(document.createTextNode(
          "Анкета открылась в MAX (текст также скопирован) — выберите контакт +7 (950) 633-91-50 и нажмите «отправить». "));
        var manual = document.createElement("a");
        manual.href = url;
        manual.target = "_blank";
        manual.rel = "noopener";
        manual.textContent = "Не открылось? Открыть MAX вручную.";
        visitStatus.appendChild(manual);
        visitStatus.appendChild(document.createTextNode(
          " Или позвоните: +7 (950) 633-91-50."));
      }
    });
  }
})();
