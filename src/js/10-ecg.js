/* Live heart-rate chip in the hero: synthetic ECG drawn with a sweep cursor. Each R peak fires 'pf:beat' (the 3D heart beats with it). */
(function () {
  'use strict';
  var PF = window.PF, D = document;
  var mon = PF.$('[data-ecg]');
  if (!mon) return;
  var canv = { ecg: PF.$('[data-trace="ecg"]', mon), pleth: PF.$('[data-trace="pleth"]', mon), resp: PF.$('[data-trace="resp"]', mon) };
  var COL = { ecg: '#E0607E', pleth: '#4FC9C2', resp: '#F2C94C' }, DOT = '#1D2433';
  function readCols() {
    var cs = getComputedStyle(mon);
    COL.ecg = (cs.getPropertyValue('--trace') || COL.ecg).trim();
    DOT = (cs.getPropertyValue('--ink') || DOT).trim();
  }
  readCols();
  if (PF.onTheme) PF.onTheme(function () { setTimeout(readCols, 30); });
  var hrEl = PF.$('[data-hr]', mon), spEl = PF.$('[data-spo2]', mon), rrEl = PF.$('[data-rr]', mon), beat = PF.$('.mv-beat', mon);
  var beepBtn = PF.$('[data-beep]', mon);
  var SPEED = 110;                 // px per second (about 25 mm/s on a laptop screen)
  var GAP = 14;                    // erase gap ahead of the cursor
  var tr = {};
  var hr = 72, hrTarget = 72, spo2 = 98, rr = 16;
  var phase = 0, rphase = 0, t = 0, last = 0, running = false, visible = false;
  var audio = null, beepOn = false;

  function g(x, mu, s, a) { var d = (x - mu) / s; return a * Math.exp(-0.5 * d * d); }
  // one heartbeat, phase 0..1: P, Q, R, S, T waves
  function ecgAt(p) {
    return g(p, 0.16, 0.026, 0.11) + g(p, 0.355, 0.010, -0.11) + g(p, 0.385, 0.012, 1.0) + g(p, 0.415, 0.011, -0.24) + g(p, 0.64, 0.05, 0.28) + g(p, 0.82, 0.03, 0.02);
  }
  function plethAt(p) { var q = (p + 0.75) % 1; return g(q, 0.22, 0.08, 1) + g(q, 0.45, 0.07, 0.38) - 0.05; }
  function respAt(p) { return Math.sin(p * Math.PI * 2) * 0.5 + Math.sin(p * Math.PI * 4) * 0.04; }

  function setup() {
    Object.keys(canv).forEach(function (k) {
      var c = canv[k];
      if (!c) return;
      var r = c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
      c.width = w * dpr; c.height = h * dpr;
      var ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var old = tr[k];
      tr[k] = { c: c, ctx: ctx, w: w, h: h, buf: new Float32Array(w).fill(NaN), x: old ? Math.min(old.x, w - 1) : 0 };
    });
  }

  function sample(k) {
    if (k === 'ecg') return ecgAt(phase) + (Math.random() - 0.5) * 0.012;
    if (k === 'pleth') return plethAt(phase);
    return respAt(rphase);
  }
  function draw(k) {
    var s = tr[k]; if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h, b = s.buf;
    ctx.clearRect(0, 0, w, h);
    var top = h * 0.14, span = h * 0.72;
    var map = k === 'ecg' ? function (v) { return top + span * (0.78 - v * 0.68); } :
      k === 'pleth' ? function (v) { return top + span * (0.95 - v * 0.8); } :
        function (v) { return top + span * (0.5 - v * 0.8); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      var pen = false;
      for (var x = 0; x < w; x++) {
        var v = b[x];
        var inGap = (x > s.x && x <= s.x + GAP) || (s.x + GAP >= w && x <= (s.x + GAP) - w);
        if (isNaN(v) || inGap) { pen = false; continue; }
        var y = map(v);
        if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
      }
      if (pass === 0) { ctx.globalAlpha = 0.2; ctx.strokeStyle = COL[k]; ctx.lineWidth = 5; }
      else { ctx.globalAlpha = 1; ctx.strokeStyle = COL[k]; ctx.lineWidth = k === 'ecg' ? 1.8 : 1.5; }
      ctx.stroke();
    }
    // cursor dot
    var cy = isNaN(b[s.x]) ? h / 2 : map(b[s.x]);
    ctx.fillStyle = DOT;
    ctx.beginPath(); ctx.arc(s.x, cy, 2.2, 0, 7); ctx.fill();
  }

  function beep() {
    if (!beepOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), gn = audio.createGain(), now = audio.currentTime;
      o.type = 'sine'; o.frequency.value = 880 + (spo2 - 97) * 40;
      gn.gain.setValueAtTime(0.0001, now);
      gn.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      o.connect(gn); gn.connect(audio.destination); o.start(now); o.stop(now + 0.1);
    } catch (e) {}
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    var steps = SPEED * dt;
    var acc = (tr.ecg && tr.ecg.acc) || 0;
    acc += steps;
    var n = Math.floor(acc);
    if (tr.ecg) tr.ecg.acc = acc - n;
    for (var i = 0; i < n; i++) {
      var prev = phase;
      phase += (hr / 60) / SPEED;
      rphase += (rr / 60) / SPEED;
      if (rphase >= 1) rphase -= 1;
      if (phase >= 1) {
        phase -= 1;
        hrTarget = 68 + Math.random() * 10;
        if (Math.random() < 0.3) spo2 = Math.max(96, Math.min(99, spo2 + (Math.random() < 0.5 ? -1 : 1)));
      }
      if (prev < 0.385 && phase >= 0.385) {
        if (hrEl) hrEl.textContent = Math.round(hr);
        if (spEl) spEl.textContent = spo2;
        if (beat) { beat.classList.add('on'); setTimeout(function () { beat.classList.remove('on'); }, 140); }
        mon.classList.add('beat'); setTimeout(function () { mon.classList.remove('beat'); }, 140);
        try { window.dispatchEvent(new CustomEvent('pf:beat', { detail: { hr: hr } })); } catch (e) {}
        beep();
      }
      Object.keys(tr).forEach(function (k) {
        var s = tr[k];
        s.x = (s.x + 1) % s.w;
        s.buf[s.x] = sample(k);
      });
    }
    hr += (hrTarget - hr) * 0.02;
    Object.keys(tr).forEach(draw);
    requestAnimationFrame(frame);
  }
  function start() { if (running || PF.reduced && running) return; running = true; last = 0; requestAnimationFrame(frame); }
  function stop() { running = false; }

  setup();
  if (PF.reduced) {
    // draw one static strip
    Object.keys(tr).forEach(function (k) {
      var s = tr[k];
      for (var x = 0; x < s.w; x++) { phase = (x / SPEED * hr / 60) % 1; rphase = (x / SPEED * rr / 60) % 1; s.buf[x] = sample(k); }
      s.x = s.w - 1; draw(k);
    });
  } else {
    PF.onView(mon, function (v) { visible = v; if (v && !D.hidden) start(); else stop(); });
    D.addEventListener('visibilitychange', function () { if (D.hidden) stop(); else if (visible) start(); });
  }
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(setup, 150); });

  if (beepBtn) beepBtn.addEventListener('click', function () {
    beepOn = !beepOn;
    beepBtn.setAttribute('aria-pressed', beepOn ? 'true' : 'false');
    beepBtn.querySelector('span').textContent = beepOn ? 'Beep on' : 'Beep off';
    var u = beepBtn.querySelector('use');
    if (u) u.setAttribute('href', beepOn ? '#i-sound' : '#i-mute');
    if (beepOn) { beep(); }
  });
  if (rrEl) rrEl.textContent = rr;
})();
