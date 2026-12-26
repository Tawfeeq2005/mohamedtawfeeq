/* The Biomedical Bulletin: drag or tap the folded corner to turn the page, with an optional paper sound. */
(function () {
  'use strict';
  var PF = window.PF, D = document;
  var paper = PF.$('[data-paper]');
  if (!paper) return;
  var pages = PF.$$('.np-page', paper), corner = PF.$('[data-paper-turn]', paper), sndBtn = PF.$('[data-paper-sound]', paper);
  var cur = 0, busy = false, sound = PF.store.get('np-sound') !== 'off', ac = null;
  function setSoundUI() {
    if (!sndBtn) return;
    sndBtn.setAttribute('aria-pressed', sound ? 'true' : 'false');
    sndBtn.querySelector('span').textContent = sound ? 'Paper sound on' : 'Paper sound off';
    var u = sndBtn.querySelector('use'); if (u) u.setAttribute('href', sound ? '#i-sound' : '#i-mute');
  }
  setSoundUI();
  if (sndBtn) sndBtn.addEventListener('click', function () { sound = !sound; PF.store.set('np-sound', sound ? 'on' : 'off'); setSoundUI(); if (sound) rustle(); });
  function rustle() {
    if (!sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var sr = ac.sampleRate, len = Math.floor(sr * 0.5), buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.1 * w) / 1.1; d[i] = (w * 0.5 + last * 2.5) * Math.pow(1 - i / len, 1.6); }
      var s = ac.createBufferSource(); s.buffer = buf;
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7;
      var g = ac.createGain(); g.gain.value = 0.22;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
    } catch (e) {}
  }
  function clip(u) {
    // u: 0 (flat) .. 100 (fully turned), fold from the bottom-right corner
    var a = u * 2;
    if (a <= 100) return 'polygon(0 0, 100% 0, 100% ' + (100 - a) + '%, ' + (100 - a) + '% 100%, 0 100%)';
    var b = Math.max(0, 200 - a);
    return 'polygon(0 0, ' + b + '% 0, 0 ' + b + '%)';
  }
  function show(next) {
    pages.forEach(function (p, i) { p.classList.toggle('on', i === next); p.classList.remove('under', 'turning'); p.style.clipPath = ''; });
    cur = next;
    corner.setAttribute('aria-label', cur === 0 ? 'Turn to page 2' : 'Back to page 1');
    corner.querySelector('span').textContent = cur === 0 ? 'Page 2' : 'Page 1';
  }
  function turn(from) {
    if (busy) return;
    var next = (cur + 1) % pages.length;
    if (PF.reduced) { show(next); rustle(); return; }
    busy = true;
    var top = pages[cur], under = pages[next];
    under.classList.add('under'); top.classList.add('turning');
    var u0 = from || 0, t0 = performance.now(), dur = 650 * (1 - u0 / 100);
    rustle();
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3), u = u0 + (100 - u0) * e;
      top.style.clipPath = clip(u);
      if (k < 1) requestAnimationFrame(step); else { show(next); busy = false; }
    })(t0);
  }
  // drag the corner
  var drag = null;
  corner.addEventListener('pointerdown', function (e) {
    if (busy) return;
    drag = { x: e.clientX, y: e.clientY, u: 0, moved: false };
    corner.setPointerCapture(e.pointerId);
    pages[(cur + 1) % pages.length].classList.add('under');
    pages[cur].classList.add('turning');
  });
  corner.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var r = paper.getBoundingClientRect();
    var d = Math.max(drag.x - e.clientX, drag.y - e.clientY);
    drag.u = Math.max(0, Math.min(100, d / Math.min(r.width, r.height) * 140));
    if (drag.u > 2) drag.moved = true;
    pages[cur].style.clipPath = clip(drag.u);
  });
  function end() {
    if (!drag) return;
    var u = drag.u, moved = drag.moved;
    drag = null;
    if (!moved || u > 22) turn(u);
    else {
      var top = pages[cur];
      top.style.transition = 'clip-path .3s';
      top.style.clipPath = clip(0);
      setTimeout(function () { top.style.transition = ''; show(cur); }, 320);
    }
  }
  corner.addEventListener('pointerup', end);
  corner.addEventListener('pointercancel', end);
  corner.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(0); } });
})();
