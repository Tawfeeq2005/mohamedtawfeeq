/* Not used on the page now (kept for reference): earlier stethoscope version of the final-year project. Demo phonocardiogram strip plus a 3D dual-head stethoscope with the clip-on sensor board.
   The waveform is generated in the browser (not a recording). The 3D scene pulses in time with it. */
(function () {
  'use strict';
  var PF = window.PF, W = window;
  var HP = 60 / 72, LP = 4.2, TAU = Math.PI * 2;
  var st = PF.steth = { mode: 'heart', t0: performance.now() };
  st.time = function () { return (performance.now() - st.t0) / 1000; };
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
  function vnoise(x) { var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f); return hash(i) * (1 - f) + hash(i + 1) * f; }
  function burst(ph, at, len) { var x = (ph - at) / len; return x < 0 || x > 1 ? 0 : Math.sin(Math.PI * x) * Math.exp(-2.2 * x); }
  st.env = function (t) {
    if (st.mode === 'heart') { var ph = ((t % HP) + HP) % HP; return Math.max(burst(ph, 0, 0.12), 0.72 * burst(ph, 0.31, 0.09)); }
    var p = ((t % LP) + LP) % LP;
    return p < 1.6 ? Math.sin(Math.PI * p / 1.6) * 0.9 : p < 3.8 ? Math.sin(Math.PI * (p - 1.6) / 2.2) * 0.38 : 0;
  };
  st.period = function () { return st.mode === 'heart' ? HP : LP; };
  st.phases = function () { return st.mode === 'heart' ? [0, 0.31] : [0.1, 0.6, 1.1]; };
  function sample(t) {
    if (st.mode === 'heart') {
      var ph = ((t % HP) + HP) % HP;
      var s1 = burst(ph, 0, 0.12), s2 = 0.72 * burst(ph, 0.31, 0.09);
      return s1 * Math.sin(TAU * 22 * ph) + s2 * Math.sin(TAU * 29 * (ph - 0.31)) + 0.025 * hash(Math.floor(t * 300));
    }
    var n = 0.62 * vnoise(t * 90) + 0.38 * vnoise(t * 210 + 50);
    return st.env(t) * n * 1.05 + 0.02 * hash(Math.floor(t * 400));
  }

  /* ---------- PCG strip ---------- */
  var cv = PF.$('[data-pcg]');
  var modeEl = PF.$('[data-steth-mode]');
  PF.$$('[data-steth]').forEach(function (b) {
    b.addEventListener('click', function () {
      st.mode = b.getAttribute('data-steth');
      PF.$$('[data-steth]').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (modeEl) modeEl.textContent = st.mode === 'heart' ? 'Heart sounds, demo signal' : 'Lung sounds, demo signal';
      if (PF.reduced && draw) draw();
    });
  });
  if (cv) {
    var g = cv.getContext('2d'), dpr = 1, w = 0, h = 0, raf = 0, on = false;
    var size = function () {
      dpr = Math.min(2, W.devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    var draw = function () {
      if (!w) size();
      if (!w) return;
      var t = PF.reduced ? 2.0 : st.time(), heart = st.mode === 'heart', win = heart ? 2.6 : 5.2;
      g.clearRect(0, 0, w, h);
      var mid = h / 2, amp = h * 0.42;
      g.strokeStyle = 'rgba(126,147,165,.14)'; g.lineWidth = 1; g.beginPath();
      for (var gx = 0; gx <= w; gx += w / 13) { g.moveTo(Math.round(gx) + 0.5, 0); g.lineTo(Math.round(gx) + 0.5, h); }
      g.moveTo(0, Math.round(mid) + 0.5); g.lineTo(w, Math.round(mid) + 0.5); g.stroke();
      var n = Math.max(60, Math.floor(w)), dt = win / n, k0 = Math.floor(t / dt);
      var grad = g.createLinearGradient(0, 0, w, 0), col = heart ? '79,201,194' : '120,190,255';
      grad.addColorStop(0, 'rgba(' + col + ',0.08)'); grad.addColorStop(0.7, 'rgba(' + col + ',0.75)'); grad.addColorStop(1, 'rgba(' + col + ',1)');
      g.strokeStyle = grad; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath();
      var lx = 0, ly = mid;
      for (var i = 0; i <= n; i++) {
        var tt = (k0 - n + i) * dt, x = (tt - (t - win)) / win * w, y = mid - sample(tt) * amp;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
        lx = x; ly = y;
      }
      g.stroke();
      g.fillStyle = 'rgb(' + col + ')'; g.beginPath(); g.arc(lx, ly, 2.6, 0, TAU); g.fill();
      g.font = '500 10px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(185,198,209,.75)';
      if (heart) {
        for (var b = Math.floor((t - win) / HP); b * HP <= t; b++) {
          [[0, 'S1'], [0.31, 'S2']].forEach(function (e) { var te = b * HP + e[0], xe = (te - (t - win)) / win * w; if (xe > 4 && xe < w - 18) g.fillText(e[1], xe + 3, 11); });
        }
      } else {
        for (var c = Math.floor((t - win) / LP); c * LP <= t; c++) {
          [[0.15, 'In'], [1.75, 'Out']].forEach(function (e) { var te = c * LP + e[0], xe = (te - (t - win)) / win * w; if (xe > 4 && xe < w - 24) g.fillText(e[1], xe + 3, 11); });
        }
      }
    };
    var loop = function () { raf = requestAnimationFrame(loop); draw(); };
    if ('ResizeObserver' in W) new ResizeObserver(function () { size(); if (PF.reduced || !on) draw(); }).observe(cv);
    if (PF.reduced) { draw(); }
    else {
      var vis = false;
      var startL = function () { if (on) return; on = true; raf = requestAnimationFrame(loop); };
      var stopL = function () { on = false; cancelAnimationFrame(raf); };
      PF.onView(cv, function (v) { vis = v; if (v && !document.hidden) startL(); else stopL(); });
      document.addEventListener('visibilitychange', function () { if (document.hidden) stopL(); else if (vis) startL(); });
    }
  }

  /* ---------- 3D stethoscope ---------- */
  PF.Scenes.steth = function (ctx) {
    var T = ctx.T, K = ctx.K, scene = ctx.scene, lite = ctx.lite, orbit = ctx.orbit;
    var root = new T.Group(); scene.add(root);
    var hemi = new T.HemisphereLight(0xffffff, 0x7f8c99, 0.6); scene.add(hemi);
    var key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(3, 7, 5); key.castShadow = !lite;
    key.shadow.mapSize.set(1024, 1024); var kc = key.shadow.camera; kc.left = -3; kc.right = 3; kc.top = 5; kc.bottom = -2; kc.near = 1; kc.far = 20; key.shadow.normalBias = 0.02;
    scene.add(key);
    var rim = new T.DirectionalLight(0x4FC9C2, 0.9); rim.position.set(-4, 3, -4); scene.add(rim);

    var M = {
      chrome: K.metal(T, 0xDCE1E6, 0.12),
      tube: K.mat(T, { color: 0x0F2235, roughness: 0.42, metalness: 0.05 }),
      membrane: K.mat(T, { color: 0x1B2026, roughness: 0.3, metalness: 0.1 }),
      tip: K.mat(T, { color: 0x2B3440, roughness: 0.75 }),
      pcb: K.mat(T, { color: 0x0D3B45, roughness: 0.55 }),
      shield: K.metal(T, 0xC9CED3, 0.3),
      gold: K.metal(T, 0xD8B34A, 0.3),
      batt: K.mat(T, { color: 0x8FA9C8, roughness: 0.32, metalness: 0.5 }),
      black: K.mat(T, { color: 0x15191E, roughness: 0.5 })
    };
    function mesh(geo, m, x, y, z) { var o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = !lite; o.receiveShadow = !lite; return o; }
    function V(x, y, z) { return new T.Vector3(x, y, z); }
    function tube(pts, r, m, seg) { return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), seg || 80, r, 14, false), m); }

    /* chest piece: diaphragm side faces the viewer, bell behind */
    var chest = new T.Group(); chest.position.set(0, 0.62, 0.25); chest.rotation.set(-0.42, 0.35, 0); root.add(chest);
    var cp = new T.Group(); cp.rotation.x = -Math.PI / 2; chest.add(cp);
    var prof = [[0, 0], [0.58, 0], [0.62, 0.03], [0.635, 0.09], [0.6, 0.15], [0.46, 0.19], [0.24, 0.22], [0.17, 0.25], [0.17, 0.32], [0.23, 0.35], [0.36, 0.43], [0.41, 0.52], [0.39, 0.565], [0.3, 0.57], [0, 0.57]].map(function (p) { return new T.Vector2(p[0], p[1]); });
    cp.add(mesh(new T.LatheGeometry(prof, 72), M.chrome));
    var memTex = K.canvasTex(T, 256, 256, function (c, w, h) {
      c.fillStyle = '#1B2026'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 2;
      for (var r = 18; r < 128; r += 14) { c.beginPath(); c.arc(128, 128, r, 0, TAU); c.stroke(); }
    });
    var memGeo = new T.CircleGeometry(0.565, 72); memGeo.rotateX(Math.PI / 2);
    var mem = mesh(memGeo, new T.MeshStandardMaterial({ map: memTex.tex, roughness: 0.32, metalness: 0.1 }), 0, -0.003, 0); cp.add(mem);
    var rimRing = new T.TorusGeometry(0.6, 0.032, 12, 72); rimRing.rotateX(Math.PI / 2); cp.add(mesh(rimRing, M.chrome, 0, 0.012, 0));
    var stemG = new T.CylinderGeometry(0.052, 0.052, 0.6, 20); stemG.rotateX(Math.PI / 2);
    cp.add(mesh(stemG, M.chrome, 0, 0.285, 0.46));
    var collar = new T.CylinderGeometry(0.075, 0.075, 0.08, 20); collar.rotateX(Math.PI / 2); cp.add(mesh(collar, M.chrome, 0, 0.285, 0.2));
    root.updateMatrixWorld(true);
    var stemTop = cp.localToWorld(V(0, 0.285, 0.76));
    var stemDir = cp.localToWorld(V(0, 0.285, 1.1)).sub(stemTop).normalize();

    /* tubing, yoke, binaurals, ear tips, spring */
    var mainPts = [stemTop.clone(), stemTop.clone().addScaledVector(stemDir, 0.35), V(0.62, 1.75, -0.12), V(0.3, 2.35, -0.32), V(0, 2.7, -0.35)];
    var mainCurve = new T.CatmullRomCurve3(mainPts);
    root.add(mesh(new T.TubeGeometry(mainCurve, 140, 0.075, 16, false), M.tube));
    root.add(mesh(new T.SphereGeometry(0.1, 20, 16), M.chrome, 0, 2.72, -0.35));
    root.add(mesh(new T.SphereGeometry(0.08, 16, 12), M.tube, stemTop.x, stemTop.y, stemTop.z));
    [-1, 1].forEach(function (s) {
      root.add(tube([V(0.06 * s, 2.76, -0.35), V(0.3 * s, 3.0, -0.36), V(0.46 * s, 3.27, -0.3)], 0.062, M.tube, 40));
      var fer = mesh(new T.CylinderGeometry(0.05, 0.05, 0.12, 16), M.chrome, 0.465 * s, 3.3, -0.3); root.add(fer);
      var bp = [V(0.465 * s, 3.3, -0.3), V(0.5 * s, 3.72, -0.22), V(0.4 * s, 4.15, -0.02), V(0.3 * s, 4.3, 0.1)];
      root.add(tube(bp, 0.034, M.chrome, 50));
      var tip = mesh(new T.SphereGeometry(0.1, 20, 16), M.tip, 0.29 * s, 4.32, 0.12); tip.scale.set(1, 0.85, 1.2); tip.rotation.z = -0.5 * s; root.add(tip);
    });
    root.add(tube([V(-0.49, 3.55, -0.25), V(0, 3.68, -0.5), V(0.49, 3.55, -0.25)], 0.022, M.chrome, 40));

    /* clip-on sensor board */
    var u0 = 0.36, P = mainCurve.getPointAt(u0), Tn = mainCurve.getTangentAt(u0).normalize();
    var Z = V(0.25, 0.1, 1).normalize(); Z.addScaledVector(Tn, -Z.dot(Tn)).normalize();
    var Y = new T.Vector3().crossVectors(Z, Tn).normalize();
    var board = new T.Group();
    board.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(Tn, Y, Z));
    board.position.copy(P).addScaledVector(Z, 0.17);
    root.add(board);
    board.add(mesh(K.rbox(T, 0.56, 0.3, 0.035, 0.012), M.pcb));
    board.add(mesh(new T.BoxGeometry(0.42, 0.24, 0.05), M.batt, 0, 0, -0.05));
    board.add(mesh(new T.BoxGeometry(0.22, 0.16, 0.028), M.shield, 0.05, 0, 0.03));
    board.add(mesh(new T.BoxGeometry(0.07, 0.17, 0.006), M.black, 0.215, 0, 0.021));
    var ant = [];
    for (var a = 0; a <= 8; a++) ant.push(V(0.19 + (a % 2) * 0.05, -0.07 + a * 0.0175, 0.026));
    var antLine = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(ant, false, 'catmullrom', 0), 40, 0.004, 4, false), M.gold); board.add(antLine);
    board.add(mesh(new T.BoxGeometry(0.05, 0.04, 0.02), M.shield, -0.17, 0.08, 0.027));
    board.add(mesh(new T.BoxGeometry(0.06, 0.036, 0.03), M.shield, -0.255, 0, 0.03));
    for (var rr = 0; rr < 5; rr++) board.add(mesh(new T.BoxGeometry(0.02, 0.01, 0.008), M.black, -0.12 + rr * 0.032, -0.105, 0.022));
    for (var pd = 0; pd < 4; pd++) board.add(mesh(new T.BoxGeometry(0.014, 0.03, 0.004), M.gold, -0.2 + pd * 0.025, 0.115, 0.019));
    var ledM = new T.MeshStandardMaterial({ color: 0x4FC9C2, emissive: 0x4FC9C2, emissiveIntensity: 1, roughness: 0.2 });
    var led = mesh(new T.SphereGeometry(0.018, 12, 10), ledM, -0.19, -0.07, 0.03); board.add(led);
    [-0.17, 0.17].forEach(function (x) {
      var cl = new T.TorusGeometry(0.095, 0.014, 8, 24, Math.PI * 1.4); cl.rotateY(Math.PI / 2);
      var clip = mesh(cl, M.black, x, 0, -0.17); clip.rotation.x = -Math.PI * 0.2; board.add(clip);
    });
    var arcs = [0, 1, 2].map(function (i) {
      var m = new T.MeshBasicMaterial({ color: 0x4FC9C2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      var ag = new T.TorusGeometry(1, 0.06, 6, 24, Math.PI / 2); ag.rotateZ(-Math.PI / 4);
      var o = new T.Mesh(ag, m); o.position.set(0.24, 0, 0.03); board.add(o);
      return { o: o, m: m, off: i / 3 };
    });

    /* sound rings across the diaphragm */
    var rings = [];
    for (var ri = 0; ri < 5; ri++) {
      var rg = new T.RingGeometry(0.96, 1.0, 72); rg.rotateX(Math.PI / 2);
      var rm = new T.MeshBasicMaterial({ color: 0x4FC9C2, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false });
      var ro = new T.Mesh(rg, rm); ro.position.y = -0.03; ro.visible = false; cp.add(ro);
      rings.push({ o: ro, m: rm, t: 9 });
    }
    var ringNext = 0;
    function pulse(strength) { var r = rings[ringNext]; ringNext = (ringNext + 1) % rings.length; r.t = 0; r.s = strength; r.o.visible = true; }

    var shadow = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShadowMaterial({ opacity: 0.16 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.02; shadow.receiveShadow = true; root.add(shadow);

    var VIEW = { target: [0, 2.0, 0], r: 9.0, th: 0.55, ph: 1.36 };
    orbit.auto = ctx.reduced ? 0 : 0.18; orbit.minPh = 0.7; orbit.maxPh = 1.6;
    orbit.set(VIEW, true);
    var last = st.time(), lastMode = st.mode, clock = 0;
    function update(dt) {
      clock += dt;
      var t = st.time();
      if (st.mode !== lastMode) { lastMode = st.mode; last = t; }
      var per = st.period(), ph = st.phases();
      ph.forEach(function (p, i) {
        if (Math.floor((t - p) / per) !== Math.floor((last - p) / per)) pulse(st.mode === 'heart' ? (i ? 0.75 : 1) : 0.6);
      });
      last = t;
      var env = st.env(t);
      mem.position.y = -0.003 - env * 0.012;
      rings.forEach(function (r) {
        if (r.t > 1.6) { r.o.visible = false; return; }
        r.t += dt;
        var k = r.t / 1.6, s = 0.62 + k * (st.mode === 'heart' ? 0.62 : 0.85);
        r.o.scale.set(s, 1, s); r.m.opacity = (1 - k) * 0.7 * r.s;
      });
      ledM.emissiveIntensity = 0.4 + env * 2.2 + (Math.sin(clock * 6.3) > 0.85 ? 1 : 0);
      arcs.forEach(function (ac) {
        var k = (clock * 0.7 + ac.off) % 1;
        ac.o.scale.setScalar(0.05 + k * 0.16); ac.m.opacity = Math.sin(k * Math.PI) * 0.85;
      });
    }
    function fit(aspect) { VIEW.r = 9.0 * Math.max(1, Math.min(1.6, 1 / aspect)); orbit.set(VIEW); }
    function theme(th) { shadow.material.opacity = th === 'dark' ? 0.3 : 0.16; hemi.intensity = th === 'dark' ? 0.5 : 0.6; }
    return { update: update, fit: fit, theme: theme };
  };
})();
