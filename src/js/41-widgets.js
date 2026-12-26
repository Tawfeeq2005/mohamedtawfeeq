/* Learning widgets: chuck pressure gauge (Day 77), M-code finder and cycle player (Day 79),
   and a vernier caliper you can drag and read (Day 78). */
(function () {
  'use strict';
  var PF = window.PF, D = document, $ = PF.$, $$ = PF.$$;
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent) {
    var n = D.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function press(btns, on) { btns.forEach(function (b) { var v = b === on; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v ? 'true' : 'false'); }); }

  /* ---------- chuck pressure gauge ---------- */
  $$('[data-gauge]').forEach(function (w) {
    var mats = JSON.parse(w.getAttribute('data-gauge')), svg = $('.gauge-svg', w);
    var barEl = $('[data-g-bar]', w), psiEl = $('[data-g-psi]', w), btns = $$('[data-g-mat]', w);
    var MAX = 35, cx = 120, cy = 128, R = 100;
    function pt(v, r) { var a = Math.PI - (v / MAX) * Math.PI; return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; }
    function arc(v0, v1, r) { var p0 = pt(v0, r), p1 = pt(v1, r); return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2); }
    el('path', { d: arc(0, MAX, R), class: 'g-track' }, svg);
    el('path', { d: arc(18, 31, R - 15), class: 'g-limit' }, svg);
    for (var v = 0; v <= MAX; v++) {
      var big = v % 5 === 0, a = pt(v, R - 4), b = pt(v, R - (big ? 13 : 8));
      el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: big ? 'g-tick big' : 'g-tick' }, svg);
      if (big) { var l = pt(v, R - 25), t = el('text', { x: l[0], y: l[1] + 4, class: 'g-num' }, svg); t.textContent = v; }
    }
    var band = el('path', { class: 'g-band' }, svg);
    var unit = el('text', { x: cx, y: cy - 46, class: 'g-unit' }, svg); unit.textContent = 'bar';
    var lim = el('text', { x: cx, y: cy + 19, class: 'g-limtxt' }, svg); lim.textContent = 'dashed: chuck limit 18–31 bar';
    var needle = el('g', { class: 'g-needle' }, svg);
    el('path', { d: 'M' + (cx - 3.5) + ' ' + cy + 'L' + cx + ' ' + (cy - R + 18) + 'L' + (cx + 3.5) + ' ' + cy + 'Z' }, needle);
    el('circle', { cx: cx, cy: cy, r: 7, class: 'g-hub' }, svg);
    var cur = { lo: 0, hi: 0, n: 0 }, goal = { lo: 0, hi: 0, n: 0 }, raf = 0;
    function draw() {
      band.setAttribute('d', arc(cur.lo, Math.max(cur.lo + 0.01, cur.hi), R - 4));
      needle.setAttribute('transform', 'rotate(' + ((cur.n / MAX) * 180 - 90).toFixed(2) + ' ' + cx + ' ' + cy + ')');
    }
    function tick() {
      var k = 0.16, done = true;
      ['lo', 'hi', 'n'].forEach(function (key) { cur[key] += (goal[key] - cur[key]) * k; if (Math.abs(goal[key] - cur[key]) > 0.01) done = false; });
      draw();
      raf = done ? 0 : requestAnimationFrame(tick);
    }
    function pick(i) {
      var m = mats[i];
      goal = { lo: m.lo, hi: m.hi, n: (m.lo + m.hi) / 2 };
      barEl.textContent = m.lo + '–' + m.hi; psiEl.textContent = m.psi;
      press(btns, btns[i]);
      if (PF.reduced) { cur = { lo: goal.lo, hi: goal.hi, n: goal.n }; draw(); } else if (!raf) raf = requestAnimationFrame(tick);
    }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { pick(i); }); });
    var first = btns.findIndex(function (b) { return b.classList.contains('on'); });
    pick(first < 0 ? 0 : first);
  });

  /* ---------- M-code finder and cycle ---------- */
  $$('[data-mcodes]').forEach(function (w) {
    var q = $('[data-mc-q]', w), lis = $$('[data-mc-grid] li', w), none = $('[data-mc-none]', w), gbtns = $$('[data-mc-g]', w), group = '*';
    function filter() {
      var words = (q.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean), shown = 0;
      lis.forEach(function (li) {
        var k = li.getAttribute('data-k'), ok = (group === '*' || li.getAttribute('data-g') === group) && words.every(function (x) { return k.indexOf(x) >= 0; });
        li.hidden = !ok; if (ok) shown++;
      });
      none.hidden = shown > 0;
    }
    q.addEventListener('input', filter);
    gbtns.forEach(function (b) { b.addEventListener('click', function () { group = b.getAttribute('data-mc-g'); press(gbtns, b); filter(); }); });
    var play = $('[data-mc-play]', w), steps = $$('[data-mc-steps] li', w), timer = 0, at = -1;
    function show(i) { steps.forEach(function (s, j) { s.classList.toggle('on', j === i); s.classList.toggle('done', j < i); }); }
    function setBtn(on) { play.querySelector('span').textContent = on ? 'Stop' : 'Play the cycle'; var u = play.querySelector('use'); if (u) u.setAttribute('href', on ? '#i-pause' : '#i-play'); }
    function stop() { clearTimeout(timer); timer = 0; setBtn(false); }
    function next() {
      at++;
      if (at >= steps.length) { show(-1); steps.forEach(function (s) { s.classList.add('done'); }); stop(); return; }
      show(at); timer = setTimeout(next, PF.reduced ? 1400 : 950);
    }
    play.addEventListener('click', function () { if (timer) { stop(); show(-1); return; } at = -1; setBtn(true); next(); });
  });

  /* ---------- vernier caliper (least count 0.02 mm: 50 vernier lines over 49 mm) ---------- */
  $$('[data-caliper]').forEach(function (w) {
    var svg = $('.cal-svg', w), input = $('[data-cal-in]', w), outMain = $('[data-cal-main]', w), outV = $('[data-cal-v]', w), outT = $('[data-cal-total]', w);
    var X0 = 64, PX = 7, MAXMM = 30, Y = 86;
    // beam and main scale
    el('rect', { x: 18, y: Y - 38, width: 648, height: 38, rx: 3, class: 'c-beam' }, svg);
    for (var m = 0; m <= 85; m++) {
      var x = X0 + m * PX; if (x > 660) break;
      var hgt = m % 10 === 0 ? 16 : m % 5 === 0 ? 11 : 7;
      el('line', { x1: x, y1: Y, x2: x, y2: Y - hgt, class: 'c-tick', 'data-m': m }, svg);
      if (m % 10 === 0) { var t = el('text', { x: x, y: Y - 21, class: 'c-num' }, svg); t.textContent = m / 10; }
    }
    var unitT = el('text', { x: 650, y: Y - 26, class: 'c-unit' }, svg); unitT.textContent = 'cm';
    // fixed jaw
    el('path', { d: 'M18 ' + (Y - 38) + 'H' + X0 + 'V' + (Y + 82) + 'L' + (X0 - 16) + ' ' + (Y + 96) + 'H40V' + Y + 'H18Z', class: 'c-jaw' }, svg);
    // part being measured (shown in test mode)
    var part = el('rect', { x: X0, y: Y + 22, width: 0, height: 54, rx: 4, class: 'c-part' }, svg);
    // sliding jaw with the vernier plate
    var slide = el('g', { class: 'c-slide' }, svg);
    // slider frame with a window, so the main scale shows through it like on a real caliper
    var SW = 49 * PX + 30;
    el('path', { d: 'M0 ' + (Y - 46) + 'H' + SW + 'V' + (Y + 30) + 'H18V' + (Y + 82) + 'L16 ' + (Y + 96) + 'H0Z' +
      'M6 ' + (Y - 39) + 'H' + (SW - 18) + 'V' + (Y - 0.5) + 'H6Z', class: 'c-slider', 'fill-rule': 'evenodd' }, slide);
    el('rect', { x: -2, y: Y, width: 49 * PX + 12, height: 28, class: 'c-plate' }, slide);
    var vt = [];
    for (var n = 0; n <= 50; n++) {
      var vx = n * 0.98 * PX, vh = n % 5 === 0 ? 13 : 7;
      vt.push(el('line', { x1: vx, y1: Y, x2: vx, y2: Y + vh, class: 'c-vtick' }, slide));
      if (n % 5 === 0) { var vtxt = el('text', { x: vx, y: Y + 25, class: 'c-vnum' }, slide); vtxt.textContent = n / 5; }
    }
    el('rect', { x: 49 * PX - 16, y: Y - 44, width: 46, height: 74, class: 'c-grip', rx: 4 }, slide);
    var mainTicks = $$('.c-tick', svg), val = parseFloat(input.value) || 0, quiz = null;
    function fmt(v) { return v.toFixed(2); }
    function render() {
      var r = Math.round(val / 0.02) * 0.02, M = Math.floor(r + 1e-6), n = Math.round((r - M) / 0.02);
      slide.setAttribute('transform', 'translate(' + (X0 + r * PX).toFixed(2) + ' 0)');
      vt.forEach(function (l, i) { l.classList.toggle('hit', !quiz && i === n); });
      mainTicks.forEach(function (l) { l.classList.toggle('hit', !quiz && +l.getAttribute('data-m') === M + n); });
      part.setAttribute('width', quiz ? Math.max(0, r * PX) : 0);
      if (!quiz) {
        outMain.textContent = M + ' mm';
        outV.textContent = 'line ' + n + ' × 0.02 = ' + fmt(n * 0.02) + ' mm';
        outT.textContent = fmt(M + n * 0.02) + ' mm';
      }
      input.setAttribute('aria-valuetext', fmt(r) + ' millimetres');
    }
    function set(v) { val = Math.max(0, Math.min(MAXMM, v)); input.value = fmt(val); render(); }
    input.addEventListener('input', function () { if (!quiz) set(parseFloat(input.value)); });
    var drag = null;
    function vbX(e) { var r = svg.getBoundingClientRect(); return (e.clientX - r.left) * 680 / r.width; }
    svg.addEventListener('pointerdown', function (e) {
      if (quiz) return;
      var x = vbX(e), face = X0 + val * PX;
      drag = { x: x, v: x > face - 6 ? val : (x - X0) / PX };      // grab the slider, or jump the jaw to a point left of it
      try { svg.setPointerCapture(e.pointerId); } catch (er) {}
      if (x <= face - 6) set(drag.v);
    });
    svg.addEventListener('pointermove', function (e) { if (drag) set(drag.v + (vbX(e) - drag.x) / PX); });
    svg.addEventListener('pointerup', function () { drag = null; });
    svg.addEventListener('pointercancel', function () { drag = null; });
    // test mode: a part sits in the jaws, the reading is hidden
    var newBtn = $('[data-cal-new]', w), form = $('[data-cal-form]', w), guess = $('[data-cal-guess]', w), out = $('[data-cal-out]', w), read = $('[data-cal-read]', w);
    newBtn.addEventListener('click', function () {
      var v = Math.round((4 + Math.random() * 22) / 0.02) * 0.02;
      quiz = { v: v }; val = v; input.value = fmt(v); input.disabled = true;
      read.classList.add('hidden'); outMain.textContent = outV.textContent = outT.textContent = '?';
      form.hidden = false; out.textContent = ''; out.className = ''; guess.value = ''; guess.focus();
      render();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!quiz) return;
      var g = parseFloat(String(guess.value).replace(',', '.')), v = quiz.v, M = Math.floor(v + 1e-6), n = Math.round((v - M) / 0.02);
      var ok = Math.abs(g - v) < 0.005;
      out.className = ok ? 'ok' : 'no';
      out.textContent = ok ? 'Correct: ' + fmt(v) + ' mm.' : 'Not quite. It reads ' + fmt(v) + ' mm: ' + M + ' mm on the main scale, plus line ' + n + ' × 0.02.';
      quiz = null; input.disabled = false; read.classList.remove('hidden'); render();
      newBtn.querySelector('span').textContent = 'Test me again';
    });
    render();
  });
})();
