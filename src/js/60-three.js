/* 3D runtime: lazy-loads three.js, runs each [data-scene] only while it is on screen,
   and gives scenes a small toolkit (orbit camera, pins, hover labels, studio reflections). */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  PF.Scenes = PF.Scenes || {};
  var stages = PF.$$('[data-scene]');
  var loading = null;

  function loadThree() {
    if (W.THREE) return Promise.resolve(W.THREE);
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      var s = D.createElement('script');
      var inline = D.getElementById('three-src');
      s.src = inline ? URL.createObjectURL(new Blob([inline.textContent], { type: 'text/javascript' })) : PF.cfg.three;
      s.onload = function () { res(W.THREE); };
      s.onerror = rej;
      D.head.appendChild(s);
    });
    return loading;
  }
  function webglOK() {
    try { var c = D.createElement('canvas'); return !!(W.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
  }

  /* ---------- toolkit ---------- */
  var K = PF.K = {};
  K.rbox = function (T, w, h, d, r, seg) {
    r = Math.min(r || 0.04, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    var s = new T.Shape(), x = -w / 2 + r, y = -h / 2 + r, W2 = w - 2 * r, H2 = h - 2 * r;
    s.moveTo(x, y - r); s.lineTo(x + W2, y - r); s.quadraticCurveTo(x + W2 + r, y - r, x + W2 + r, y);
    s.lineTo(x + W2 + r, y + H2); s.quadraticCurveTo(x + W2 + r, y + H2 + r, x + W2, y + H2 + r);
    s.lineTo(x, y + H2 + r); s.quadraticCurveTo(x - r, y + H2 + r, x - r, y + H2);
    s.lineTo(x - r, y); s.quadraticCurveTo(x - r, y - r, x, y - r);
    var g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.98, bevelSegments: seg || 3, curveSegments: 6 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    g.computeVertexNormals();
    return g;
  };
  // polyline with rounded corners -> CurvePath
  K.path = function (T, pts, r) {
    var cp = new T.CurvePath(), V = function (a) { return new T.Vector3(a[0], a[1], a[2]); };
    var P = pts.map(V), cur = P[0].clone();
    for (var i = 1; i < P.length; i++) {
      var c = P[i];
      if (i < P.length - 1) {
        var din = c.clone().sub(P[i - 1]).normalize(), dout = P[i + 1].clone().sub(c).normalize();
        var rr = Math.min(r, c.distanceTo(P[i - 1]) / 2, c.distanceTo(P[i + 1]) / 2);
        var a = c.clone().addScaledVector(din, -rr), b = c.clone().addScaledVector(dout, rr);
        if (cur.distanceTo(a) > 1e-4) cp.add(new T.LineCurve3(cur.clone(), a));
        cp.add(new T.QuadraticBezierCurve3(a, c.clone(), b));
        cur = b;
      } else cp.add(new T.LineCurve3(cur.clone(), c.clone()));
    }
    return cp;
  };
  // sampled lookup table for fast position along a path
  K.lut = function (T, path, n) {
    var pts = path.getSpacedPoints(n || 300);
    return { pts: pts, len: path.getLength(), at: function (u, out) { u = Math.max(0, Math.min(0.99999, u)); var f = u * (pts.length - 1), i = Math.floor(f); return out.copy(pts[i]).lerp(pts[i + 1], f - i); } };
  };
  K.canvasTex = function (T, w, h, draw) {
    var c = D.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d'), tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
    var api = { tex: tex, ctx: ctx, w: w, h: h, draw: function () { draw(ctx, w, h); tex.needsUpdate = true; } };
    api.draw();
    return api;
  };
  K.gauge = function (T, label, color) {
    return K.canvasTex(T, 128, 128, function (c, w, h) {
      c.fillStyle = '#F7F9FA'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
      c.strokeStyle = '#2B3A48'; c.lineWidth = 4; c.stroke();
      for (var i = 0; i <= 10; i++) {
        var a = Math.PI * (0.75 + 1.5 * i / 10);
        c.strokeStyle = i > 8 ? '#C8453B' : '#2B3A48'; c.lineWidth = i % 5 ? 2 : 3.5;
        c.beginPath(); c.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); c.lineTo(64 + Math.cos(a) * (i % 5 ? 43 : 39), 64 + Math.sin(a) * (i % 5 ? 43 : 39)); c.stroke();
      }
      c.fillStyle = color || '#0E8C99'; c.font = '600 15px Inter, sans-serif'; c.textAlign = 'center'; c.fillText(label || 'bar', 64, 96);
    });
  };
  // matte surfaces take less of the studio reflection so painted parts keep their colour
  K.mat = function (T, o) { if (o.envMapIntensity == null) o.envMapIntensity = (o.metalness || 0) > 0.5 ? 1 : 0.45; return new T.MeshStandardMaterial(o); };
  K.metal = function (T, color, rough) { return new T.MeshStandardMaterial({ color: color, metalness: 1, roughness: rough == null ? 0.3 : rough }); };

  // studio reflection; 'bright' is a pale pastel studio for the clay look in light mode
  function envMap(renderer, T, bright) {
    var pm = new T.PMREMGenerator(renderer), s = new T.Scene();
    s.add(new T.Mesh(new T.BoxGeometry(12, 12, 12), new T.MeshBasicMaterial({ color: bright ? 0xc9cfe2 : 0x5c6873, side: T.BackSide })));
    function panel(w, h, p, k, col) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col || 0xffffff).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(p[0], p[1], p[2]); m.lookAt(0, 0, 0); s.add(m);
    }
    panel(7, 2.2, [0, 5.8, 0.5], 4.2);
    panel(2.6, 5, [-5.8, 1, 1], 2.4);
    panel(2.6, 4, [5.8, 1.5, -1], 2, 0xd8f3f1);
    panel(8, 1.4, [0, 0.6, -5.8], 1.4);
    panel(12, 12, [0, -5.9, 0], bright ? 0.75 : 0.28, bright ? 0xd9d3ee : 0x3a4550);
    var rt = pm.fromScene(s, 0.035);
    pm.dispose();
    return rt.texture;
  }

  PF.three = { load: loadThree, ok: webglOK, envMap: envMap };

  function Orbit(el, camera, T) {
    var o = this;
    o.target = new T.Vector3(); o.goalT = new T.Vector3();
    o.th = 0; o.ph = 1.2; o.r = 10; o.gth = 0; o.gph = 1.2; o.gr = 10;
    o.minPh = 0.35; o.maxPh = 1.52; o.thRange = null; o.auto = 0; o.idle = 0; o.k = 0.07;
    o.dragging = false; o.listeners = { tap: [], drag: [] };
    var sx = 0, sy = 0, lx = 0, ly = 0, moved = 0, id = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('.pin, .hud, button')) return;
      id = e.pointerId; sx = lx = e.clientX; sy = ly = e.clientY; moved = 0; o.dragging = true;
      if (e.pointerType === 'mouse') el.setPointerCapture(id);
    });
    el.addEventListener('pointermove', function (e) {
      if (!o.dragging || e.pointerId !== id) return;
      var dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      moved = Math.max(moved, Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy));
      if (moved < 4) return;
      o.gth -= dx * 0.0065; o.gph = Math.max(o.minPh, Math.min(o.maxPh, o.gph - dy * 0.0055));
      if (o.thRange) o.gth = Math.max(o.thRange[0], Math.min(o.thRange[1], o.gth));
      o.idle = 0;
      o.listeners.drag.forEach(function (f) { f(); });
    });
    function up(e) {
      if (!o.dragging) return;
      o.dragging = false;
      if (moved < 6) {
        var r = el.getBoundingClientRect();
        var nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
        o.listeners.tap.forEach(function (f) { f(nx, ny); });
      }
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', function () { o.dragging = false; });
    o.on = function (k, f) { o.listeners[k].push(f); };
    o.set = function (v, instant) {
      if (v.target) o.goalT.set(v.target[0], v.target[1], v.target[2]);
      if (v.r != null) o.gr = v.r;
      if (v.th != null) {
        // keep the turn short
        var d = v.th - o.gth; d = Math.atan2(Math.sin(d), Math.cos(d)); o.gth += d;
      }
      if (v.ph != null) o.gph = v.ph;
      if (instant) { o.target.copy(o.goalT); o.th = o.gth; o.ph = o.gph; o.r = o.gr; o.apply(); }
    };
    o.update = function (dt) {
      o.idle += dt;
      if (o.auto && o.idle > 3 && !o.dragging) o.gth += o.auto * dt;
      var k = 1 - Math.pow(1 - o.k, dt * 60);
      o.target.lerp(o.goalT, k); o.th += (o.gth - o.th) * k; o.ph += (o.gph - o.ph) * k; o.r += (o.gr - o.r) * k;
      o.apply();
    };
    o.apply = function () {
      var sp = Math.sin(o.ph);
      camera.position.set(o.target.x + o.r * sp * Math.sin(o.th), o.target.y + o.r * Math.cos(o.ph), o.target.z + o.r * sp * Math.cos(o.th));
      camera.lookAt(o.target);
    };
  }

  function boot(stage, T) {
    var factory = PF.Scenes[stage.getAttribute('data-scene')];
    if (!factory) return;
    var canvas = stage.querySelector('canvas');
    var lite = PF.lite;
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: !lite, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { stage.querySelector('.scene-loading').textContent = '3D needs WebGL, which this browser has turned off.'; return; }
    var ratio = Math.min(W.devicePixelRatio || 1, lite ? 1.25 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = !lite;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    var scene = new T.Scene();
    var envs = { dark: envMap(renderer, T), light: envMap(renderer, T, true) };
    scene.environment = envs.dark;
    var camera = new T.PerspectiveCamera(36, 1, 0.05, 200);
    var orbit = new Orbit(stage, camera, T);
    var pinsEl = stage.querySelector('.scene-pins'), tipEl = stage.querySelector('.scene-tip');
    var pins = [];
    var ctx = {
      T: T, scene: scene, camera: camera, renderer: renderer, orbit: orbit, stage: stage, lite: lite, reduced: PF.reduced, K: K, isDark: PF.isDark,
      addPin: function (pos, label, onClick) {
        var b = D.createElement('button');
        b.type = 'button'; b.className = 'pin'; b.textContent = pins.length + 1; b.setAttribute('aria-label', label);
        b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
        pinsEl.appendChild(b);
        var p = { el: b, pos: new T.Vector3(pos[0], pos[1], pos[2]) };
        pins.push(p);
        return p;
      },
      setPin: function (i) { pins.forEach(function (p, j) { p.el.classList.toggle('on', j === i); }); },
      pickables: []
    };
    var api = factory(ctx) || {};
    var ray = new T.Raycaster(), ndc = new T.Vector2(), v3 = new T.Vector3(), camDir = new T.Vector3();
    function pick(nx, ny) {
      if (!ctx.pickables.length) return null;
      ndc.set(nx, ny); ray.setFromCamera(ndc, camera);
      var hit = ray.intersectObjects(ctx.pickables, true)[0];
      if (!hit) return null;
      var o = hit.object;
      while (o && !o.userData.pick) o = o.parent;
      return o ? o.userData.pick : null;
    }
    orbit.on('tap', function (nx, ny) { var p = pick(nx, ny); if (p && api.onPick) api.onPick(p); else if (api.onTap) api.onTap(); });
    if (PF.fine && tipEl) {
      var hoverE = null;
      stage.addEventListener('pointermove', function (e) { hoverE = e; });
      stage.addEventListener('pointerleave', function () { hoverE = null; tipEl.hidden = true; stage.style.cursor = ''; });
    }
    function hover() {
      if (!hoverE || orbit.dragging || !tipEl) return;
      var r = stage.getBoundingClientRect();
      var p = pick(((hoverE.clientX - r.left) / r.width) * 2 - 1, -((hoverE.clientY - r.top) / r.height) * 2 + 1);
      if (p && p.label) {
        tipEl.hidden = false; tipEl.textContent = p.label;
        tipEl.style.left = (hoverE.clientX - r.left) + 'px'; tipEl.style.top = (hoverE.clientY - r.top) + 'px';
        stage.style.cursor = 'pointer';
      } else { tipEl.hidden = true; stage.style.cursor = ''; }
      hoverE = null;
    }
    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      if (api.fit) api.fit(w / h);
      camera.updateProjectionMatrix();
    }
    resize();
    if ('ResizeObserver' in W) new ResizeObserver(resize).observe(stage); else W.addEventListener('resize', resize);
    var clock = new T.Clock(false), t = 0, raf = 0, on = false, adapt = PF.adapt(renderer, ratio, resize);
    function frame() {
      raf = requestAnimationFrame(frame);
      if (PF.scrolling && !orbit.dragging) { clock.getDelta(); return; }   // the picture moves with the page; drawing it again would only slow the scroll
      var real = clock.getDelta(), dt = Math.min(real, 0.05);
      if (real < 0.2) adapt(real);
      t += dt;
      orbit.update(dt);
      if (api.update) api.update(dt, t);
      renderer.render(scene, camera);
      // pins follow their 3D anchors
      if (pins.length) {
        camera.getWorldDirection(camDir);
        var w = stage.clientWidth, h = stage.clientHeight;
        for (var i = 0; i < pins.length; i++) {
          var p = pins[i];
          v3.copy(p.pos).project(camera);
          var x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h;
          p.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
          p.el.classList.toggle('behind', v3.z > 1 || x < 0 || x > w || y < 0 || y > h);
        }
      }
      hover();
    }
    function start() { if (on) return; on = true; clock.start(); clock.getDelta(); raf = requestAnimationFrame(frame); }
    function stop() { if (!on) return; on = false; cancelAnimationFrame(raf); clock.stop(); }
    var vis = false;
    PF.onView(stage, function (v) { vis = v; if (v && !D.hidden) start(); else stop(); }, { rootMargin: '80px 0px' });
    D.addEventListener('visibilitychange', function () { if (D.hidden) stop(); else if (vis) start(); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); stage.querySelector('.scene-loading').textContent = 'The 3D view paused. Reload the page to restart it.'; stage.classList.remove('ready'); });
    // pastel studio in light mode, dark studio in dark mode
    function applyTheme() {
      var dk = PF.isDark();
      renderer.toneMappingExposure = dk ? 1.0 : 0.92;
      scene.environment = dk ? envs.dark : envs.light;
      if (api.theme) api.theme(dk ? 'dark' : 'light');
      if (!on) renderer.render(scene, camera);
    }
    applyTheme();
    PF.onTheme(function () { applyTheme(); });
    renderer.render(scene, camera);
    stage.classList.add('ready');
  }

  if (!stages.length) return;
  if (!webglOK()) {
    stages.forEach(function (s) { var l = s.querySelector('.scene-loading'); if (l) l.textContent = '3D needs WebGL, which this browser has turned off.'; });
    return;
  }
  stages.forEach(function (st) {
    if (!('IntersectionObserver' in W)) { loadThree().then(function (T) { boot(st, T); }); return; }
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      loadThree().then(function (T) { PF.whenStill(function () { boot(st, T); }); }, function () { var l = st.querySelector('.scene-loading'); if (l) l.textContent = 'The 3D model could not load.'; });
    }, { rootMargin: '120% 0px' });
    io.observe(st);
  });
})();
