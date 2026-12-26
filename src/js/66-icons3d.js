/* Small clay 3D icon beside each section heading. One shared WebGL renderer draws every icon and copies the
   frame into each heading's own 2D canvas, so there is one GPU context however many icons are on the page.
   Icons turn slowly, follow the cursor over their heading, and spin when clicked. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  var slots = PF.$$('[data-ico3d]');
  if (!slots.length || !PF.three || !PF.Models || !PF.three.ok()) return;
  D.documentElement.classList.add('ico3d');

  function idle(fn) { (W.requestIdleCallback || function (f) { setTimeout(f, 600); })(fn, { timeout: 3000 }); }
  function go() { PF.three.load().then(init, function () {}); }
  if (D.readyState === 'complete') idle(go); else W.addEventListener('load', function () { idle(go); });

  function init(T) {
    var SIZE = Math.round(120 * Math.min(W.devicePixelRatio || 1, 2));
    var gl = D.createElement('canvas');
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: gl, antialias: true, alpha: true }); } catch (e) { return; }
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    var scene = new T.Scene();
    scene.environment = PF.three.envMap(renderer, T, true);
    scene.add(new T.HemisphereLight(0xffffff, 0xd8cff5, 0.65));
    var key = new T.DirectionalLight(0xffffff, 1.25); key.position.set(-3, 5, 7); scene.add(key);
    var rim = new T.DirectionalLight(0xd7ecff, 0.8); rim.position.set(4, 1, -5); scene.add(rim);
    var camera = new T.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(0, 0, 4.9);

    var icons = slots.map(function (el, i) {
      var name = el.getAttribute('data-ico3d');
      if (!PF.Models[name]) return null;
      var cv = D.createElement('canvas'); cv.width = SIZE; cv.height = SIZE;
      el.appendChild(cv);
      var g = new T.Group(); g.add(PF.Models[name](T)); g.visible = false; scene.add(g);
      var ic = { el: el, cv: cv, ctx: cv.getContext('2d'), g: g, name: name, vis: false, hx: 0, hy: 0, tx: 0, ty: 0, boost: 0, ph: i * 1.3, k: 1, hover: false };
      var head = el.closest('.sec-head') || el.parentNode;
      if (PF.fine) {
        head.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          ic.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 300));
          ic.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 200));
          ic.hover = true; kick();
        });
        head.addEventListener('pointerleave', function () { ic.tx = ic.ty = 0; ic.hover = false; });
      }
      el.addEventListener('click', function () { ic.boost = 10; kick(); });
      PF.onView(el, function (v) { ic.vis = v; if (v) kick(); }, { rootMargin: '40px 0px' });
      return ic;
    }).filter(Boolean);

    var clock = new T.Clock(false), t = 0, raf = 0, on = false;
    function draw(ic, dt) {
      var still = PF.reduced ? 0 : 1;
      ic.hx += (ic.tx - ic.hx) * Math.min(1, dt * 5); ic.hy += (ic.ty - ic.hy) * Math.min(1, dt * 5);
      ic.boost *= Math.exp(-dt * 2.4);
      var g = ic.g;
      g.rotation.y = Math.sin(t * 0.6 + ic.ph) * 0.45 * still + ic.hx * 0.9 + (g.userData.spin = (g.userData.spin || 0) + dt * ic.boost);
      g.rotation.x = ic.hy * 0.5 + Math.sin(t * 0.5 + ic.ph) * 0.08 * still;
      g.position.y = Math.sin(t * 1.1 + ic.ph) * 0.06 * still;
      ic.k += ((ic.hover ? 1.08 : 1) - ic.k) * Math.min(1, dt * 6);
      g.scale.setScalar(ic.k);
      g.visible = true;
      renderer.render(scene, camera);
      g.visible = false;
      ic.ctx.clearRect(0, 0, SIZE, SIZE);
      ic.ctx.drawImage(gl, 0, 0);
    }
    function frame() {
      if (PF.scrolling) { clock.getDelta(); raf = requestAnimationFrame(frame); return; }
      var dt = Math.min(clock.getDelta(), 0.05);
      t += dt;
      var any = false;
      icons.forEach(function (ic) { if (ic.vis) { any = true; draw(ic, dt); } });
      if (!any || PF.reduced && !icons.some(function (ic) { return ic.boost > 0.05 || Math.abs(ic.tx - ic.hx) > 0.01; })) { on = false; clock.stop(); return; }
      raf = requestAnimationFrame(frame);
    }
    function kick() { if (on || D.hidden) return; on = true; clock.start(); clock.getDelta(); raf = requestAnimationFrame(frame); }
    D.addEventListener('visibilitychange', function () { if (!D.hidden) kick(); });
    // first paint of every icon, so none is blank while scrolling into view
    icons.forEach(function (ic) { draw(ic, 0.016); ic.el.classList.add('ready'); });
    kick();
  }
})();
