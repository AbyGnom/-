/* enhance.js — плавные якоря, подсветка меню, аккордеоны, поиск по прайсу */
(function () {
  "use strict";
  var reduce = false; // плавность не отключаем: системная настройка «меньше анимации» у многих включена по умолчанию
  var header = document.getElementById("header");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- 1. Плавная прокрутка по якорям (easeInOutCubic) ---------- */
  var rafId = null;
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function offset() { return (header ? header.getBoundingClientRect().bottom : 80) + 14; }
  function scrollToY(y, done) {
    cancelAnimationFrame(rafId);
    var from = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
    y = Math.max(0, Math.min(y, max));
    var dist = y - from;
    if (reduce || Math.abs(dist) < 2) { window.scrollTo(0, y); done && done(); return; }
    var dur = Math.min(1400, Math.max(650, Math.abs(dist) * .55)), t0 = performance.now();
    function stop() { cancelAnimationFrame(rafId); cleanup(); }
    function cleanup() { ["wheel", "touchstart", "keydown"].forEach(function (e) { window.removeEventListener(e, stop); }); }
    ["wheel", "touchstart", "keydown"].forEach(function (e) { window.addEventListener(e, stop, { passive: true }); });
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + dist * ease(p));
      if (p < 1) rafId = requestAnimationFrame(step); else { cleanup(); done && done(); }
    })(t0);
  }
  function goTo(hash, push) {
    var el = hash === "#" || hash === "#top" ? null : $(hash);
    if (hash !== "#" && hash !== "#top" && !el) return false;
    var y = el ? el.getBoundingClientRect().top + window.scrollY - (el.matches(".hero") ? 0 : offset() - 12) : 0;
    scrollToY(y);
    if (push && history.pushState && hash !== "#") history.pushState(null, "", hash);
    return true;
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href").length < 2) return;
    var hash = a.getAttribute("href");
    if (!$(hash)) return;
    e.preventDefault();
    requestAnimationFrame(function () { goTo(hash, true); });  // даём меню закрыться и вернуть прокрутку
  });
  var stb = $(".scroll-to-top");
  if (stb) stb.addEventListener("click", function (e) { e.stopImmediatePropagation(); scrollToY(0); }, true);

  /* ---------- 2. Подсветка активного пункта меню + прогресс ---------- */
  var links = $$(".linki_txt"), sections = links.map(function (l) { return $(l.getAttribute("href")); });
  var bar = $("#scrollProgress"), ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.transform = "scaleX(" + (h > 0 ? window.scrollY / h : 0) + ")";
      var pos = window.scrollY + offset() + window.innerHeight * .25, cur = -1;
      sections.forEach(function (s, i) { if (s && s.offsetTop <= pos) cur = i; });
      links.forEach(function (l, i) { l.classList.toggle("is-active", i === cur); });
      var hero = $(".slider");
      if (hero && !reduce && window.scrollY < window.innerHeight) hero.style.transform = "translate3d(0," + window.scrollY * .15 + "px,0)";
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();


  /* ---------- Скользящая «таблетка» в меню (десктоп) ---------- */
  var navList = $(".linki"), pill = document.createElement("span");
  pill.className = "nav-pill"; pill.setAttribute("aria-hidden", "true");
  if (navList) {
    navList.insertBefore(pill, navList.firstChild);
    var movePill = function (a) {
      if (!a || window.innerWidth <= 1024) { pill.classList.remove("show"); return; }
      var r = a.getBoundingClientRect(), n = navList.getBoundingClientRect();
      pill.style.width = r.width + "px"; pill.style.height = r.height + "px";
      pill.style.transform = "translate(" + (r.left - n.left) + "px," + (r.top - n.top) + "px)";
      pill.classList.add("show");
    };
    var mark = function (a) { links.forEach(function (l) { l.classList.toggle("pill-on", l === a); }); };
    var _move = movePill;
    movePill = function (a) { mark(a); _move(a); };
    var restore = function () { movePill($(".linki_txt.is-active")); };
    links.forEach(function (l) {
      l.addEventListener("mouseenter", function () { movePill(l); });
      l.addEventListener("focus", function () { movePill(l); });
    });
    navList.addEventListener("mouseleave", restore);
    navList.addEventListener("focusout", restore);
    window.addEventListener("scroll", function () { requestAnimationFrame(function () { if (!navList.matches(":hover")) restore(); }); }, { passive: true });
    window.addEventListener("resize", restore);
  }

  /* ---------- Слайдер ---------- */
  (function () {
    var root = $("#heroSlider"); if (!root) return;
    var slides = $$(".slide", root), dotsBox = $("#sliderDots"), count = $("#sliderCount");
    var TIME = 2000, cur = 0, timer = null, hovering = false, left = TIME, started = 0;
    root.style.setProperty("--slide-time", TIME + "ms");
    var dots = slides.map(function (_, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "slider-dot"; b.setAttribute("role", "tab");
      b.setAttribute("aria-label", "Слайд " + (i + 1)); b.addEventListener("click", function () { go(i, true); });
      dotsBox.appendChild(b); return b;
    });
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function go(i, manual) {
      i = (i + slides.length) % slides.length;
      if (i === cur && slides[cur].classList.contains("is-active")) { schedule(TIME); return; }
      var prev = slides[cur]; prev.classList.remove("is-active"); prev.classList.add("is-leaving");
      setTimeout(function () { prev.classList.remove("is-leaving"); }, 1200);
      cur = i; slides[cur].classList.add("is-active");
      var img = $("img", slides[cur]); if (img && img.loading === "lazy") img.loading = "eager";
      dots.forEach(function (d, k) {
        d.classList.remove("is-active", "is-done"); d.setAttribute("aria-selected", k === cur);
        if (k < cur) d.classList.add("is-done");
      });
      void dots[cur].offsetWidth; dots[cur].classList.add("is-active");   // перезапуск анимации
      if (count) count.textContent = pad(cur + 1) + " / " + pad(slides.length);
      schedule(TIME);
    }
    function schedule(ms) { clearTimeout(timer); left = ms; started = performance.now(); if (!hovering && !document.hidden && !reduce) timer = setTimeout(function () { go(cur + 1); }, ms); }
    function pause() { if (hovering) return; hovering = true; clearTimeout(timer); left = Math.max(300, left - (performance.now() - started)); root.classList.add("paused"); }
    function resume() { hovering = false; root.classList.remove("paused"); schedule(left); }
    var hero = root.closest(".hero");
    hero.addEventListener("mouseenter", pause); hero.addEventListener("mouseleave", resume);
    document.addEventListener("visibilitychange", function () { document.hidden ? (clearTimeout(timer), left = Math.max(300, left - (performance.now() - started)), root.classList.add("paused")) : (root.classList.remove("paused"), schedule(left)); });
    $("#sliderPrev").addEventListener("click", function () { go(cur - 1, true); });
    $("#sliderNext").addEventListener("click", function () { go(cur + 1, true); });
    var x0 = null;                                                      // свайп на телефоне
    hero.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    hero.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1), true); });
    // стартовое состояние
    dots[0].classList.add("is-active"); dots[0].setAttribute("aria-selected", "true"); schedule(TIME);
  })();

  /* ---------- 3. Каскадное появление ---------- */
  $$(".columns, .why_h3, .cooperation-grid, .services-grid").forEach(function (g) {
    $$(".animate-on-scroll, .cooperation-card, .service-card", g).forEach(function (c, i) {
      c.style.setProperty("--d", (i % 4) * 0.08 + "s");
      if (!c.classList.contains("animate-on-scroll")) c.classList.add("animate-on-scroll");
    });
  });
  $$(".animate-on-scroll").forEach(function (el) { el.style.animationDelay = ""; });
  // элементы, добавленные выше, ещё не под наблюдателем из index.html
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("visible"); io.unobserve(x.target); } });
    }, { threshold: .08, rootMargin: "0px 0px -40px 0px" });
    $$(".animate-on-scroll:not(.visible)").forEach(function (el) { io.observe(el); });
  } else $$(".animate-on-scroll").forEach(function (el) { el.classList.add("visible"); });

  /* ---------- 4. Аккордеоны ---------- */
  function setOpen(acc, open) {
    acc.classList.toggle("open", open);
    $$(":scope > .acc-head, :scope > .acc-link", acc).forEach(function (b) { b.setAttribute("aria-expanded", open); });
    var panel = $(":scope > .acc-panel", acc);
    if (panel) panel.inert = !open;
  }
  $$("[data-acc]").forEach(function (acc) {
    var panel = $(":scope > .acc-panel", acc); if (panel) panel.inert = true;
    var btn = $(":scope > .acc-head, :scope > .acc-link", acc);
    if (!btn) return;
    btn.addEventListener("click", function () {
      var willOpen = !acc.classList.contains("open");
      setOpen(acc, willOpen);
      if (willOpen && acc.classList.contains("price-acc")) {          // не даём заголовку уехать под шапку
        setTimeout(function () {
          var r = acc.getBoundingClientRect();
          if (r.top < offset()) scrollToY(window.scrollY + r.top - offset() - 8);
        }, 60);
      }
    });
  });
  var first = $(".price-acc"); // первый раздел открыт, чтобы было видно, как это работает
  if (first) setOpen(first, true);

  var allBtn = $("#accToggleAll"), prices = $$(".price-acc");
  function syncAll() {
    var all = prices.every(function (a) { return a.classList.contains("open"); });
    if (allBtn) allBtn.textContent = all ? "Свернуть все разделы" : "Раскрыть все разделы";
  }
  if (allBtn) allBtn.addEventListener("click", function () {
    var all = prices.every(function (a) { return a.classList.contains("open"); });
    prices.forEach(function (a) { if (!a.classList.contains("is-hidden")) setOpen(a, !all); }); syncAll();
  });
  prices.forEach(function (a) { $(".acc-head", a).addEventListener("click", syncAll); });

  /* ---------- 5. Подписи ячеек для мобильных карточек ---------- */
  $$("#prices table").forEach(function (t) {
    var heads = $$("thead th", t).map(function (h) { return h.textContent.trim(); });
    $$("tbody tr", t).forEach(function (tr) {
      $$("td", tr).forEach(function (td, i) { if (i > 0 && heads[i]) td.setAttribute("data-label", heads[i]); });
    });
  });

  /* ---------- 6. Поиск по прайсу ---------- */
  var input = $("#priceSearch"), empty = $("#priceEmpty");
  if (input) {
    var rows = $$("#prices tbody tr");
    rows.forEach(function (r) { r._txt = r.textContent.toLowerCase().replace(/\s+/g, " "); });
    var openBefore = null;
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase(), found = 0;
      if (q && !openBefore) openBefore = prices.map(function (a) { return a.classList.contains("open"); });
      prices.forEach(function (a, i) {
        var n = 0;
        $$("tbody tr", a).forEach(function (r) {
          var ok = !q || r._txt.indexOf(q) > -1; r.classList.toggle("is-hidden", !ok); if (ok) n++;
        });
        a.classList.toggle("is-hidden", !!q && n === 0);
        if (q) setOpen(a, n > 0); else if (openBefore) setOpen(a, openBefore[i]);
        found += n;
      });
      if (!q) openBefore = null;
      if (empty) empty.hidden = !q || found > 0;
      syncAll();
    });
  }

  /* ---------- 7. «Создать КП»: если анкета пуста — открываем её, а не alert ---------- */
  var form = $("#kpForm");
  if (typeof window.generateKP === "function" && form) {
    var orig = window.generateKP;
    window.generateKP = function (cat) {
      var legal = $("#clientTypeLegal") && $("#clientTypeLegal").checked;
      var need = legal ? ["companyName"] : ["clientLastName", "clientFirstName"];
      need.push("clientPhone");
      var miss = need.map(function (id) { return document.getElementById(id); }).filter(function (f) { return f && !f.value.trim(); })[0];
      if (miss) {
        setOpen(form, true);
        setTimeout(function () {
          scrollToY(form.getBoundingClientRect().top + window.scrollY - offset() - 8, function () { miss.focus({ preventScroll: true }); });
        }, 120);
        miss.style.borderColor = "var(--primary)";
        return;
      }
      return orig.apply(this, arguments);
    };
  }

  /* ---------- 8. Открытая ссылка с #якорем при загрузке ---------- */
  if (location.hash.length > 1) window.addEventListener("load", function () { setTimeout(function () { goTo(location.hash, false); }, 150); });
})();
