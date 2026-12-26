/* Core: helpers, theme, nav, smooth scroll, live counters, filters, rails, small interactions. */
(function () {
  'use strict';
  var D = document, W = window, H = D.documentElement;
  var PF = W.PF = W.PF || {};
  var cfg = {};
  try { cfg = JSON.parse(D.getElementById('site-config').textContent); } catch (e) {}
  PF.cfg = cfg;
  var $ = PF.$ = function (s, r) { return (r || D).querySelector(s); };
  var $$ = PF.$$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  PF.reduced = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  PF.fine = W.matchMedia('(hover: hover) and (pointer: fine)').matches;
  PF.lite = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4) || false;
  PF.isDark = function () { return H.dataset.theme === 'dark'; };
  PF.store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  /* single-file build: every embedded file sits once in a JSON map; point links and lightbox items at it */
  var amapEl = D.getElementById('asset-map');
  if (amapEl) {
    var AM = {};
    try { AM = JSON.parse(amapEl.textContent); } catch (e) {}
    var toBlob = function (d) {
      var i = d.indexOf(','), mime = d.slice(5, d.indexOf(';')), bin = atob(d.slice(i + 1)), u = new Uint8Array(bin.length);
      for (var j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
      return URL.createObjectURL(new Blob([u], { type: mime }));
    };
    var blobs = {};
    $$('img[data-src-ref]').forEach(function (el) { var d = AM[el.getAttribute('data-src-ref')]; if (d) el.src = d; });
    $$('[data-full-ref]').forEach(function (el) { el.setAttribute('data-full', AM[el.getAttribute('data-full-ref')] || ''); });
    $$('[data-download-ref]').forEach(function (el) { el.setAttribute('data-download', AM[el.getAttribute('data-download-ref')] || ''); });
    $$('[data-href-ref]').forEach(function (el) {
      var k = el.getAttribute('data-href-ref');
      if (!AM[k]) return;
      el.href = blobs[k] || (blobs[k] = toBlob(AM[k]));
      if (el.hasAttribute('download') && !el.getAttribute('download')) el.setAttribute('download', k.split('/').pop());
    });
  }
  PF.onView = function (el, fn, opts) {
    if (!('IntersectionObserver' in W)) { fn(true); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { fn(en.isIntersecting, en); }); }, opts || { rootMargin: '0px' });
    io.observe(el);
    return io;
  };
  PF.once = function (el, fn, margin) {
    var io = PF.onView(el, function (v) { if (v) { fn(); if (io) io.disconnect(); } }, { rootMargin: margin || '0px 0px -12% 0px' });
  };

  /* ---------- toast ---------- */
  var toastEl = $('[data-toast]'), toastT;
  PF.toast = function (msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  };

  /* ---------- theme with circular reveal ---------- */
  var themeListeners = [];
  PF.onTheme = function (fn) { themeListeners.push(fn); };
  function setTheme(t) {
    H.dataset.theme = t;
    PF.store.set('theme', t);
    var m = $$('meta[name="theme-color"]');
    m.forEach(function (x) { x.setAttribute('content', t === 'dark' ? '#12151C' : '#F6F7FB'); });
    themeListeners.forEach(function (fn) { fn(t); });
  }
  // the next theme is read when the change runs, so two quick clicks (or a skipped transition) still toggle twice
  function flip() { setTheme(PF.isDark() ? 'light' : 'dark'); }
  PF.toggleTheme = function (ev) {
    if (D.startViewTransition && !PF.reduced) {
      if (ev && ev.clientX != null) {
        H.style.setProperty('--vt-x', ev.clientX + 'px');
        H.style.setProperty('--vt-y', ev.clientY + 'px');
      }
      D.startViewTransition(flip);
    } else flip();
  };
  $$('[data-theme-toggle]').forEach(function (b) {
    b.addEventListener('click', PF.toggleTheme);
  });
  var mq = W.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', function (e) { if (!PF.store.get('theme')) setTheme(e.matches ? 'dark' : 'light'); });

  /* ---------- smooth scroll ----------
     Wheel: frame-rate independent easing toward a target (mouse wheels glide, trackpads follow closely).
     Keyboard: arrows, Page Up/Down, Space, Home and End glide too.
     Jumps (nav links, 3D models): a timed ease-in-out tween that keeps following the target element
     if layout shifts under it. Any user scroll (touch, scrollbar drag) takes over at once. */
  var smooth = { on: PF.fine && !PF.reduced, cur: W.scrollY, target: W.scrollY, raf: 0, last: 0, k: 9, tween: null, expect: null };
  PF.smooth = smooth;
  if (!PF.reduced) H.classList.add('smooth');
  function maxScroll() { return Math.max(0, H.scrollHeight - W.innerHeight); }
  function clampY(y) { return Math.max(0, Math.min(maxScroll(), y)); }
  function canScroll(el, dy) {
    while (el && el !== D.body && el !== H) {
      if (el.nodeType === 1) {
        if (el.hasAttribute('data-native-scroll')) return true;
        var st = getComputedStyle(el), oy = st.overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
          if ((dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (dy < 0 && el.scrollTop > 0)) return true;
        }
      }
      el = el.parentNode;
    }
    return false;
  }
  function elTop(el) { return clampY(el.getBoundingClientRect().top + W.scrollY - (parseFloat(getComputedStyle(H).scrollPaddingTop) || 80)); }
  function easeIO(t) { return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; }
  function halt() { smooth.raf = 0; smooth.last = 0; smooth.tween = null; smooth.expect = null; smooth.cur = smooth.target = W.scrollY; }
  function put(y) { W.scrollTo(0, y); smooth.expect = W.scrollY; }
  function loop(now) {
    // the user scrolled some other way (scrollbar, touch, find-in-page): hand control back
    if (smooth.expect != null && Math.abs(W.scrollY - smooth.expect) > 3) { halt(); return; }
    var dt = smooth.last ? Math.min(0.05, (now - smooth.last) / 1000) : 1 / 60;
    smooth.last = now;
    var tw = smooth.tween;
    if (tw) {
      var p = Math.min(1, (now - tw.t0) / tw.dur), to = tw.el ? elTop(tw.el) : tw.to;
      smooth.cur = smooth.target = tw.from + (to - tw.from) * easeIO(p);
      put(smooth.cur);
      if (p >= 1) { smooth.raf = 0; smooth.last = 0; smooth.tween = null; return; }
    } else {
      var d = smooth.target - smooth.cur;
      if (Math.abs(d) < 0.35) { smooth.cur = smooth.target; put(smooth.cur); smooth.raf = 0; smooth.last = 0; return; }
      smooth.cur += d * (1 - Math.exp(-smooth.k * dt));
      put(smooth.cur);
    }
    smooth.raf = requestAnimationFrame(loop);
  }
  function run() { if (!smooth.raf) { smooth.last = 0; smooth.expect = null; smooth.raf = requestAnimationFrame(loop); } }
  function nudge(dy, k) {
    smooth.tween = null;
    if (!smooth.raf) smooth.cur = smooth.target = W.scrollY;
    smooth.k = k;
    smooth.target = clampY(smooth.target + dy);
    run();
  }
  if (smooth.on) {
    W.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented || D.querySelector('dialog[open]')) return;
      var dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? W.innerHeight : 1);
      if (Math.abs(e.deltaX) > Math.abs(dy)) return;
      if (canScroll(e.target, dy)) return;
      e.preventDefault();
      // trackpads send many small or fractional steps and carry their own momentum
      var pad = e.deltaMode === 0 && (Math.abs(dy) < 50 || dy % 1 !== 0);
      nudge(dy, pad ? 18 : 7.5);
    }, { passive: false });
    D.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || D.querySelector('dialog[open]')) return;
      var t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, button, [contenteditable], [role="tab"], [role="tablist"], [role="slider"], [data-rail], .lab-stage, .case-stage, summary')) return;
      var page = W.innerHeight - 120, dy = null;
      switch (e.key) {
        case 'ArrowDown': dy = 110; break;
        case 'ArrowUp': dy = -110; break;
        case 'PageDown': dy = page; break;
        case 'PageUp': dy = -page; break;
        case ' ': dy = e.shiftKey ? -page : page; break;
        case 'Home': e.preventDefault(); PF.scrollTo(0); return;
        case 'End': e.preventDefault(); PF.scrollTo(maxScroll()); return;
      }
      if (dy == null) return;
      e.preventDefault();
      nudge(dy, 9);
    });
  }
  W.addEventListener('scroll', function () { if (!smooth.raf) { smooth.cur = smooth.target = W.scrollY; } }, { passive: true });
  ['touchstart', 'pointerdown'].forEach(function (ev) {
    W.addEventListener(ev, function (e) { if (smooth.tween && !(e.target.closest && e.target.closest('a, button'))) { cancelAnimationFrame(smooth.raf); halt(); } }, { passive: true });
  });
  PF.scrollTo = function (y, el) {
    var to = clampY(y);
    if (PF.reduced) { W.scrollTo(0, to); return; }
    var from = W.scrollY, dist = Math.abs(to - from);
    if (dist < 2) return;
    smooth.cur = from;
    smooth.tween = { from: from, to: to, el: el || null, t0: performance.now(), dur: Math.min(1500, Math.max(560, 380 + Math.sqrt(dist) * 14)) };
    run();
  };
  PF.scrollToEl = function (el) { PF.scrollTo(elTop(el), el); };
  D.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    var id = a.getAttribute('href').slice(1);
    var el = id ? D.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    closeMenu();
    PF.scrollToEl(el);
    history.replaceState(null, '', '#' + id);
  });

  /* ---------- nav: scrolled state, progress, scrollspy, mobile menu ---------- */
  var nav = $('[data-nav-bar]'), bar = $('[data-progress]'), topBtn = $('[data-top]');
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = W.scrollY, m = maxScroll();
      if (nav) nav.classList.toggle('scrolled', y > 8);
      if (bar) bar.style.transform = 'scaleX(' + (m ? y / m : 0) + ')';
      if (topBtn) topBtn.classList.toggle('show', y > W.innerHeight * 0.9);
      ticking = false;
    });
  }
  W.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (topBtn) topBtn.addEventListener('click', function () { PF.scrollTo(0); });
  var links = $$('.nav-links a, .mobile-menu a[href^="#"]');
  var secs = $$('main > section[id]');
  if ('IntersectionObserver' in W) {
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        links.forEach(function (l) { l.setAttribute('aria-current', l.getAttribute('href') === '#' + id ? 'true' : 'false'); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach(function (s) { spy.observe(s); });
  }
  var menuBtn = $('[data-menu]'), menu = $('#mobile-menu');
  function closeMenu() { if (menu && !menu.hidden) { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); } }
  if (menuBtn) menuBtn.addEventListener('click', function () {
    var open = menu.hidden;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* ---------- reveal headings ---------- */
  $$('.reveal').forEach(function (el) { PF.once(el, function () { el.classList.add('in'); }, '0px 0px -8% 0px'); });
  /* 3D slide-in from the left corner (days box, 3D lab); replays when a lab tab opens its panel */
  $$('.slide3d').forEach(function (el) { PF.once(el, function () { el.classList.add('in'); }, '0px 0px -10% 0px'); });
  W.addEventListener('pf:tab', function (e) {
    var panel = D.getElementById('panel-' + e.detail);
    if (!panel || PF.reduced) return;
    $$('.slide3d', panel).forEach(function (el) { el.classList.remove('in'); void el.offsetWidth; requestAnimationFrame(function () { el.classList.add('in'); }); });
  });

  /* ---------- live: internship day counter and IST clock ---------- */
  function istNow() { var n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 330) * 60000); }
  PF.liveDay = function () {
    if (!cfg.start) return 0;
    var p = cfg.start.split('-').map(Number);
    var start = Date.UTC(p[0], p[1] - 1, p[2]);
    var t = istNow();
    var today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.max(1, Math.floor((today - start) / 86400000) + 1);
  };
  function paintDays() {
    var d = PF.liveDay();
    $$('[data-live-days]').forEach(function (el) { if (!el.dataset.counting) el.textContent = d; });
    var ring = $('[data-day-ring]');
    if (ring && ring.dataset.lit) ring.style.strokeDasharray = ((d % 7 || 7) / 7 * 100).toFixed(1) + ' 100';
    PF.day = d;
  }
  paintDays();
  var ring = $('[data-day-ring]');
  if (ring) PF.once(ring, function () { ring.dataset.lit = '1'; paintDays(); });
  function paintClock() {
    var t = istNow();
    var s = ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2);
    $$('[data-clock]').forEach(function (el) { el.textContent = s; });
  }
  paintClock();
  setInterval(function () { paintClock(); paintDays(); }, 15000);

  /* ---------- count-up numbers ---------- */
  function countUp(el, to, suffix) {
    if (PF.reduced) return;
    var t0 = performance.now(), dur = 1400;
    el.dataset.counting = '1';
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 4)));
      el.textContent = v.toLocaleString('en-IN') + suffix;
      if (k < 1) requestAnimationFrame(step); else delete el.dataset.counting;
    })(t0);
  }
  $$('[data-count]').forEach(function (el) {
    var raw = el.dataset.count, n = parseFloat(raw.replace(/,/g, '')), suf = raw.replace(/[\d,.]/g, '');
    if (isNaN(n) || n < 2) return;
    PF.once(el, function () { countUp(el, n, suf); });
  });
  $$('.stat [data-live-days], .day-num [data-live-days]').forEach(function (el) {
    PF.once(el, function () { countUp(el, PF.liveDay(), ''); });
  });

  /* ---------- bars and timeline that fill as they come into view ---------- */
  $$('.progress-bar, .clients, .proj').forEach(function (el) { PF.once(el, function () { el.classList.add('in'); }); });
  var tl = $('[data-timeline]');
  if (tl) {
    var items = $$('.xp', tl), tlTick = false;
    var tlUpdate = function () {
      tlTick = false;
      var r = tl.getBoundingClientRect(), mid = W.innerHeight * 0.6;
      var k = Math.max(0, Math.min(1, (mid - r.top) / r.height));
      tl.style.setProperty('--tl', k.toFixed(3));
      items.forEach(function (it) { it.classList.toggle('lit', it.getBoundingClientRect().top + 30 < mid); });
    };
    W.addEventListener('scroll', function () { if (!tlTick) { tlTick = true; requestAnimationFrame(tlUpdate); } }, { passive: true });
    tlUpdate();
  }

  /* ---------- copy to clipboard ---------- */
  D.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    var v = b.getAttribute('data-copy');
    var done = function () { PF.toast('Copied ' + v); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, function () { fallbackCopy(v); done(); });
    else { fallbackCopy(v); done(); }
  });
  function fallbackCopy(v) {
    var t = D.createElement('textarea'); t.value = v; t.style.position = 'fixed'; t.style.opacity = '0';
    D.body.appendChild(t); t.select(); try { D.execCommand('copy'); } catch (e) {} D.body.removeChild(t);
  }
  PF.copy = function (v) { var b = D.createElement('button'); b.setAttribute('data-copy', v); b.hidden = true; D.body.appendChild(b); b.click(); b.remove(); };

  /* ---------- tabs (generic: button[role=tab] controls a panel id) ---------- */
  $$('[role="tablist"]').forEach(function (list) {
    var tabs = $$('[role="tab"]', list);
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var p = D.getElementById(t.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
      if (focus) tab.focus();
      W.dispatchEvent(new CustomEvent('pf:tab', { detail: tab.dataset.tab }));
    }
    tabs.forEach(function (t, i) {
      t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
      });
    });
  });

  /* ---------- filters (chips that show/hide [data-tags] items) ---------- */
  $$('[data-filter-for]').forEach(function (group) {
    var target = D.getElementById(group.getAttribute('data-filter-for'));
    if (!target) return;
    group.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (!b) return;
      var f = b.getAttribute('data-filter');
      $$('[data-filter]', group).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $$(':scope > li', target).forEach(function (li) {
        var show = f === '*' || li.getAttribute('data-tags') === f;
        li.classList.toggle('is-hidden', !show);
      });
      if (f !== '*') {
        $$(':scope > li', target).forEach(function (li) { li.classList.remove('more-hidden'); });
        var mb = D.querySelector('[data-more-btn="' + target.id + '"]');
        if (mb) mb.hidden = true;
      }
      if (target.hasAttribute('data-rail')) target.scrollTo({ left: 0, behavior: PF.reduced ? 'auto' : 'smooth' });
    });
  });

  /* ---------- show more ---------- */
  $$('[data-more]').forEach(function (list) {
    var n = parseInt(list.getAttribute('data-more'), 10);
    var lis = $$(':scope > li', list);
    if (lis.length <= n) return;
    lis.forEach(function (li, i) { if (i >= n) li.classList.add('more-hidden'); });
    var b = D.querySelector('[data-more-btn="' + list.id + '"]');
    if (b) b.addEventListener('click', function () { lis.forEach(function (li) { li.classList.remove('more-hidden'); }); b.hidden = true; });
  });
  $$('[data-more-btn]').forEach(function (b) {
    var list = D.getElementById(b.getAttribute('data-more-btn'));
    if (!list || !list.hasAttribute('data-more') || $$(':scope > li', list).length <= parseInt(list.getAttribute('data-more'), 10)) b.hidden = true;
  });

  /* ---------- rails: drag to scroll + arrow buttons ---------- */
  $$('[data-rail]').forEach(function (rail) {
    var wrap = rail.closest('.rail-wrap');
    var step = function () { return rail.clientWidth * 0.8; };
    if (wrap && !rail.hasAttribute('data-auto')) {
      var p = $('[data-rail-prev]', wrap), n = $('[data-rail-next]', wrap);
      if (p) p.addEventListener('click', function () { rail.scrollBy({ left: -step(), behavior: 'smooth' }); });
      if (n) n.addEventListener('click', function () { rail.scrollBy({ left: step(), behavior: 'smooth' }); });
    }
    var down = false, sx = 0, sl = 0, moved = 0;
    rail.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = 0; sx = e.clientX; sl = rail.scrollLeft;
    });
    W.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 5) { rail.classList.add('dragging'); rail.scrollLeft = sl - dx; }
    });
    W.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      setTimeout(function () { rail.classList.remove('dragging'); }, 0);
    });
    rail.addEventListener('click', function (e) { if (moved > 5) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
  });

  /* ---------- pointer spotlight on cards ---------- */
  if (PF.fine) {
    var spotT = null, spotE = null;
    D.addEventListener('pointermove', function (e) {
      spotE = e;
      if (spotT) return;
      spotT = requestAnimationFrame(function () {
        spotT = null;
        var el = spotE.target.closest && spotE.target.closest('.spot');
        if (!el) return;
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (spotE.clientX - r.left) + 'px');
        el.style.setProperty('--my', (spotE.clientY - r.top) + 'px');
      });
    }, { passive: true });
  }

  /* ---------- 3D tilt toward the cursor ([data-tilt]) ---------- */
  if (PF.fine && !PF.reduced) {
    $$('[data-tilt]').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      });
      el.addEventListener('pointerleave', function () { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    });
  }

  /* ---------- floating contact dial ---------- */
  var dialBtn = $('[data-dial-btn]'), dialItems = $('#dial-items');
  if (dialBtn) {
    dialBtn.addEventListener('click', function () {
      var open = dialItems.hidden;
      dialItems.hidden = !open;
      dialBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    D.addEventListener('click', function (e) {
      if (!dialItems.hidden && !e.target.closest('[data-dial]')) { dialItems.hidden = true; dialBtn.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* ---------- compose form -> mailto ---------- */
  var form = $('[data-compose]');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements, err = $('.form-err', form);
    var missing = [];
    if (!f.name.value.trim()) missing.push('your name');
    if (!/^\S+@\S+\.\S+$/.test(f.email.value.trim())) missing.push('a valid email');
    if (!f.message.value.trim()) missing.push('a message');
    if (missing.length) { err.textContent = 'Add ' + missing.join(', ') + ' to compose the email.'; err.hidden = false; return; }
    err.hidden = true;
    var to = (D.querySelector('.cc-v[href^="mailto:"]') || {}).textContent || '';
    var body = f.message.value.trim() + '\n\nFrom: ' + f.name.value.trim() + ' (' + f.email.value.trim() + ')';
    W.location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(f.subject.value || 'Hello') + '&body=' + encodeURIComponent(body);
    PF.toast('Opening your email app');
  });

  /* ---------- tidy: external links ---------- */
  $$('a[target="_blank"]').forEach(function (a) { if (!/noopener/.test(a.rel)) a.rel = 'noopener'; });
})();
