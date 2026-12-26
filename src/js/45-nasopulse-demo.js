/* NasoPulse AI view on the #demos sub-page: two made-up signals, a pulse and a breath, with their rates.
   General idea only: this is not the device's software, and no recordings are used. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window, root = D.querySelector('[data-np-demo]');
  if (!root) return;
  function q(s) { return root.querySelector(s); }
  var set = { hr: 72, br: 14 }, WIN = 8, HIST = 60, STEP = 1 / 60;
  var cv = { a: q('[data-np-pulse]'), b: q('[data-np-breath]'), ta: q('[data-np-hr-trend]'), tb: q('[data-np-br-trend]') };
  var t = 0, pa = 0, pb = 0, va = [], vb = [], beats = [], breaths = [], ha = [], hb = [], nextSec = 1, wa = 0, wb = 0;
  var playing = !PF.reduced, seen = false, raf = 0, last = 0, hover = null;

  function gauss(x, m, s) { var d = (x - m) / s; return Math.exp(-d * d / 2); }
  function pulse(p) { return gauss(p, .2, .075) + .36 * gauss(p, .47, .1) + .04; }          // main bump and a small second one
  function breath(p) { return p < .4 ? .5 - .5 * Math.cos(Math.PI * p / .4) : .5 + .5 * Math.cos(Math.PI * (p - .4) / .6); } // in, then a slower way out
  function rate(list, n) { return list.length < 2 ? 0 : 60 * (Math.min(n, list.length) - 1) / (list[list.length - 1] - list[Math.max(0, list.length - n)]); }

  function step() {
    t += STEP;
    // small, separate drifts so the rates look alive; the two signals are independent of each other
    wa = (wa + (Math.random() - .5) * .02) * .995; wb = (wb + (Math.random() - .5) * .02) * .995;
    pa += STEP * set.hr / 60 * (1 + wa * .25);
    pb += STEP * set.br / 60 * (1 + wb * .3);
    if (pa >= 1) { pa -= 1; beats.push(t); if (beats.length > 9) beats.shift(); }
    if (pb >= 1) { pb -= 1; breaths.push(t); if (breaths.length > 5) breaths.shift(); }
    va.push(pulse(pa) + (Math.random() - .5) * .015); vb.push(breath(pb) + (Math.random() - .5) * .02);
    var n = Math.round(WIN / STEP);
    if (va.length > n) { va.shift(); vb.shift(); }
    if (t >= nextSec) {
      nextSec++;
      ha.push(rate(beats, 8) || set.hr); hb.push(rate(breaths, 4) || set.br);
      if (ha.length > HIST) { ha.shift(); hb.shift(); }
      q('[data-np-hr]').textContent = Math.round(ha[ha.length - 1]);
      q('[data-np-br]').textContent = Math.round(hb[hb.length - 1]);
    }
  }
  function fit(c) {
    var d = Math.min(2, W.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (!w) return null;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    var g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    return { g: g, w: w, h: h };
  }
  function trace(c, data, color) {
    var o = fit(c); if (!o) return;
    var g = o.g, n = Math.round(WIN / STEP), x0 = o.w - 8, i;
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath();
    for (i = 1; i < WIN; i++) { var gx = Math.round(o.w * i / WIN) + .5; g.moveTo(gx, 0); g.lineTo(gx, o.h); }
    g.stroke();
    if (data.length < 2) return;
    g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    for (i = 0; i < data.length; i++) { var x = x0 - (data.length - 1 - i) / n * x0, y = o.h - 10 - Math.min(1.1, data[i]) * (o.h - 22); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(x0, y, 4, 0, 7); g.fill();
  }
  function trend(c, data, color, lo, hi, out) {
    var o = fit(c); if (!o) return;
    var g = o.g, L = 30, pw = o.w - L - 8, i;
    function yy(v) { return 8 + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (o.h - 16); }
    function xx(k) { return L + (k + HIST - data.length) / (HIST - 1) * pw; }
    g.font = '11px Inter, system-ui, sans-serif'; g.fillStyle = '#A9B4C8'; g.textBaseline = 'middle';
    [lo, hi].forEach(function (v) { g.fillText(v, 2, yy(v)); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, yy(v) + .5); g.lineTo(o.w - 8, yy(v) + .5); g.stroke(); });
    if (!data.length) { out.textContent = ''; return; }
    g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    for (i = 0; i < data.length; i++) { if (i) g.lineTo(xx(i), yy(data[i])); else g.moveTo(xx(i), yy(data[i])); }
    g.stroke();
    var k = data.length - 1, ago = 0;
    if (hover && hover.c === c) { k = Math.max(0, Math.min(data.length - 1, Math.round((hover.x - L) / pw * (HIST - 1) - (HIST - data.length)))); ago = data.length - 1 - k;
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(xx(k), 4); g.lineTo(xx(k), o.h - 4); g.stroke(); }
    g.fillStyle = color; g.beginPath(); g.arc(xx(k), yy(data[k]), 4, 0, 7); g.fill();
    out.textContent = Math.round(data[k]) + ' per minute' + (ago ? ', ' + ago + ' s ago' : ', now');
  }
  function draw() {
    trace(cv.a, va, '#4FC9C2'); trace(cv.b, vb, '#F2C94C');
    trend(cv.ta, ha, '#4FC9C2', 40, 150, q('[data-np-hr-at]')); trend(cv.tb, hb, '#F2C94C', 0, 35, q('[data-np-br-at]'));
  }
  function loop(now) {
    raf = 0;
    if (!playing || !seen) return;
    var dt = Math.min(.1, (now - last) / 1000); last = now;
    for (var n = Math.max(1, Math.round(dt / STEP)); n--;) step();
    draw();
    raf = requestAnimationFrame(loop);
  }
  function wake() { if (playing && seen && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function mark() {
    q('[data-np-hr-in]').value = set.hr; q('[data-np-br-in]').value = set.br;
    q('[data-np-hr-out]').textContent = set.hr; q('[data-np-br-out]').textContent = set.br;
    [].forEach.call(root.querySelectorAll('[data-np-set]'), function (b) { var on = b.getAttribute('data-np-set') === set.hr + ',' + set.br; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }
  function playUI() {
    var b = q('[data-np-play]');
    b.setAttribute('aria-pressed', playing ? 'true' : 'false');
    b.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-' + (playing ? 'pause' : 'play') + '"/></svg><span>' + (playing ? 'Pause' : 'Play') + '</span>';
  }
  q('[data-np-play]').addEventListener('click', function () { playing = !playing; playUI(); wake(); });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-np-set]'); if (!b) return;
    var v = b.getAttribute('data-np-set').split(','); set.hr = +v[0]; set.br = +v[1]; mark();
  });
  q('[data-np-hr-in]').addEventListener('input', function () { set.hr = +this.value; mark(); });
  q('[data-np-br-in]').addEventListener('input', function () { set.br = +this.value; mark(); });
  [cv.ta, cv.tb].forEach(function (c) {
    c.addEventListener('pointermove', function (e) { hover = { c: c, x: e.clientX - c.getBoundingClientRect().left }; if (!playing) draw(); });
    c.addEventListener('pointerleave', function () { hover = null; if (!playing) draw(); });
  });
  // start with 40 seconds already on the screen, so the view is never empty
  for (var i = 0; i < 40 / STEP; i++) step();
  mark(); playUI();
  PF.onView(root, function (v) { seen = v; if (v) { draw(); wake(); } });
  W.addEventListener('resize', function () { if (seen) draw(); });
})();
