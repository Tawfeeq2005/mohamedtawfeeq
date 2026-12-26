/* Hero: the portrait is a 3D relief of the real photo (photo texture on a mesh shaped by a depth map), so it turns
   with drag, cursor and scroll. Clay 3D models float around it. They lean toward the cursor, drift apart as you scroll,
   the heart beats with the live heart-rate chip, and each model jumps to the part of the site it stands for. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  var fig = PF.$('[data-portrait]');
  if (!fig) return;
  var box = fig.parentNode, canvas = PF.$('[data-hero3d]', fig), tip = PF.$('.pt-tip', fig);
  var px = 0, py = 0;

  // portrait parallax (works without 3D too)
  if (PF.fine && !PF.reduced) {
    box.addEventListener('pointermove', function (e) {
      var r = fig.getBoundingClientRect();
      px = Math.max(-1.4, Math.min(1.4, ((e.clientX - r.left) / r.width) * 2 - 1));
      py = Math.max(-1.4, Math.min(1.4, ((e.clientY - r.top) / r.height) * 2 - 1));
      fig.style.setProperty('--px', px.toFixed(3)); fig.style.setProperty('--py', py.toFixed(3));
    });
    box.addEventListener('pointerleave', function () { px = py = 0; fig.style.setProperty('--px', 0); fig.style.setProperty('--py', 0); });
  }
  if (!canvas || !PF.three || !PF.Models || !PF.three.ok()) return;

  var ITEMS = [
    { m: 'heart', name: 'Heart', go: 'experience', to: 'Clinical experience', u: -0.86, v: 0.5, z: 0.8, s: 0.66, spin: 0.35 },
    { m: 'gear', name: 'Gear', go: 'internship', to: 'Internship at UMed', u: -0.9, v: -0.5, z: 0.3, s: 0.64, spin: 0 },
    { m: 'chip', name: 'ESP32 board', go: 'projects', to: 'NasoPulse AI project', u: 0.86, v: -0.74, z: 1.1, s: 0.62, spin: 0.3 },
    { m: 'capsule', name: 'Capsule', go: 'credentials', to: 'Certificates', u: 0.88, v: 0.6, z: 0.4, s: 0.72, spin: 0.45 },
    { m: 'dna', name: 'DNA helix', go: 'skills', to: 'Skills', u: 1.0, v: 0.2, z: -0.6, s: 0.6, spin: 0.6 },
    { m: 'cross', name: 'Medical cross', go: 'contact', to: 'Contact', u: -0.66, v: 0.86, z: -0.5, s: 0.4, spin: 0.4 }
  ];

  function idle(fn) { (W.requestIdleCallback || function (f) { setTimeout(f, 400); })(fn, { timeout: 2500 }); }
  function go() { PF.three.load().then(init, function () {}); }
  if (D.readyState === 'complete') idle(go); else W.addEventListener('load', function () { idle(go); });

  function init(T) {
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return; }
    var ratio = Math.min(W.devicePixelRatio || 1, PF.lite ? 1.25 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    var scene = new T.Scene();
    scene.environment = PF.three.envMap(renderer, T, true);
    var camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0, 14);
    var hemi = new T.HemisphereLight(0xffffff, 0xd8cff5, 0.65); scene.add(hemi);
    var key = new T.DirectionalLight(0xffffff, 1.25); key.position.set(-4, 6, 8); scene.add(key);
    var rim = new T.DirectionalLight(0xd7ecff, 0.75); rim.position.set(5, 2, -6); scene.add(rim);
    var warm = new T.DirectionalLight(0xffe4d6, 0.3); warm.position.set(6, -3, 5); scene.add(warm);

    var root = new T.Group(); scene.add(root);
    ITEMS.forEach(function (it, i) {
      var g = new T.Group(), model = PF.Models[it.m](T);
      g.add(model); g.scale.setScalar(it.s); g.userData.idx = i;
      it.g = g; it.model = model; it.ph = i * 1.7; it.boost = 0; it.k = it.s; it.base = new T.Vector3();
      it.rot = model.rotation.clone();
      root.add(g);
    });
    // soft pastel beads for depth
    var beadCols = [0xEC8398, 0x63C9A9, 0x9F8BE8, 0x7FAFEC, 0xF0C552, 0xF39E7C];
    var beads = [];
    for (var b = 0; b < 12; b++) {
      var bm = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshStandardMaterial({ color: new T.Color(beadCols[b % 6]).convertSRGBToLinear(), roughness: 0.4, envMapIntensity: 0.5 }));
      var r = 0.05 + ((b * 37) % 10) / 100;
      bm.scale.setScalar(r);
      // beads stay in the side bands so none crosses the face
      bm.userData = { u: (b % 2 ? 1 : -1) * (0.66 + ((b * 53) % 45) / 100), v: ((b * 71) % 100) / 50 - 1, z: ((b * 29) % 30) / 10 - 1.5, ph: b };
      beads.push(bm); root.add(bm);
    }

    /* ---------- 3D portrait: photo texture on a mesh displaced by the depth map ---------- */
    var rel = null, relG = new T.Group(), PIV = new T.Vector3(0, 0.06, 0.09), ASP = 1024 / 890;
    var rot = { y: 0, x: 0, dy: 0, dx: 0, vy: 0, idle: 9 };
    relG.visible = false; scene.add(relG);
    function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src; }); }
    var ptImg = PF.$('.pt-img', fig), depthSrc = canvas.getAttribute('data-depth');
    if (ptImg && depthSrc) {
      var photoP = ptImg.complete && ptImg.naturalWidth ? Promise.resolve(ptImg) : new Promise(function (res, rej) { ptImg.addEventListener('load', function () { res(ptImg); }); ptImg.addEventListener('error', rej); });
      Promise.all([photoP, loadImg(depthSrc)]).then(function (r) { try { buildRelief(r[0], r[1]); } catch (e) { /* file:// pages cannot read image pixels: the flat photo stays */ } }, function () {});
    }
    function buildRelief(photo, dmap) {
      var dc = D.createElement('canvas'); dc.width = dmap.width; dc.height = dmap.height;
      var dx2 = dc.getContext('2d'); dx2.drawImage(dmap, 0, 0);
      var dd = dx2.getImageData(0, 0, dc.width, dc.height).data, dw = dc.width, dh = dc.height;
      function depthAt(u, v) {
        var x = u * (dw - 1), y = v * (dh - 1), x0 = x | 0, y0 = y | 0, x1 = Math.min(x0 + 1, dw - 1), y1 = Math.min(y0 + 1, dh - 1), fx = x - x0, fy = y - y0;
        var a = dd[(y0 * dw + x0) * 4], b = dd[(y0 * dw + x1) * 4], c = dd[(y1 * dw + x0) * 4], d = dd[(y1 * dw + x1) * 4];
        return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 255;
      }
      var SX = PF.lite ? 96 : 150, SY = Math.round(SX * ASP), DEPTH = 220 / 890;
      var geo = new T.PlaneGeometry(1, ASP, SX, SY), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (var i = 0; i < pos.count; i++) pos.setZ(i, depthAt(uv.getX(i), 1 - uv.getY(i)) * DEPTH);
      geo.computeVertexNormals();
      // copy the photo at its real size: three.js would size an on-page <img> by its layout box
      var pc = D.createElement('canvas'); pc.width = photo.naturalWidth; pc.height = photo.naturalHeight; pc.getContext('2d').drawImage(photo, 0, 0);
      var tex = new T.CanvasTexture(pc);
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      // unlit photo at rest; turning it shades the surface by how much each part now faces the key light
      var mat = new T.ShaderMaterial({
        uniforms: { map: { value: tex }, L: { value: new T.Vector3(-0.42, 0.5, 1).normalize() }, k: { value: 0.62 }, rim: { value: 0 } },
        vertexShader: 'varying vec2 vUv; varying vec3 vN0; varying vec3 vNW; varying vec3 vV;' +
          'void main(){ vUv = uv; vN0 = normal; vNW = normalize(mat3(modelMatrix) * normal);' +
          'vec4 wp = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 L; uniform float k; uniform float rim; varying vec2 vUv; varying vec3 vN0; varying vec3 vNW; varying vec3 vV;' +
          'void main(){ vec3 n0 = normalize(vN0), nw = normalize(vNW); vec4 c = texture2D(map, vUv);' +
          'float a = c.a * smoothstep(0.0, 0.16, vUv.y) * smoothstep(0.07, 0.2, n0.z); if (a < 0.03) discard;' +
          'float s = 1.0 + k * (max(dot(nw, L), 0.0) - max(dot(n0, L), 0.0));' +
          'float r = rim * pow(1.0 - max(dot(nw, vV), 0.0), 3.0);' +
          'gl_FragColor = vec4(c.rgb * s + vec3(0.9, 0.95, 1.0) * r * 0.35, a); }',
        transparent: true, depthWrite: true
      });
      rel = new T.Mesh(geo, mat); rel.position.copy(PIV).multiplyScalar(-1); rel.renderOrder = 1;
      relG.add(rel); relG.visible = true;
      place(); step(0.016); renderer.render(scene, camera);
      fig.classList.add('has-relief');
      kick();
    }

    var hoverIdx = -1, lastTap = { i: -1, t: 0 }, beat = 0, scrollP = 0, ray = new T.Raycaster(), ndc = new T.Vector2();
    var tan = Math.tan(T.MathUtils.degToRad(15)), fr = null, cr = null;

    function place() {
      fr = fig.getBoundingClientRect(); cr = canvas.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      renderer.setSize(cr.width, cr.height, false);
      camera.aspect = cr.width / cr.height; camera.updateProjectionMatrix();
      function world(u, v, z, out) {
        var sx = fr.left + (u + 1) / 2 * fr.width, sy = fr.top + (1 - v) / 2 * fr.height;
        var nx = ((sx - cr.left) / cr.width) * 2 - 1, ny = -(((sy - cr.top) / cr.height) * 2 - 1);
        var hh = (camera.position.z - z) * tan;
        return out.set(nx * hh * camera.aspect, ny * hh, z);
      }
      ITEMS.forEach(function (it) { world(it.u, it.v, it.z, it.base); });
      // the relief sits on the photo's own rectangle, at z = 0
      var lb = world(-1, -1, 0, new T.Vector3()), rt = world(1, 1, 0, new T.Vector3()), W0 = rt.x - lb.x;
      relG.scale.setScalar(W0);
      relG.position.set((lb.x + rt.x) / 2 + PIV.x * W0, (lb.y + rt.y) / 2 + PIV.y * W0, PIV.z * W0);
      beads.forEach(function (bm) { var d = bm.userData; d.base = world(d.u, d.v * 1.05, d.z, d.base || new T.Vector3()); });
    }

    function pick(cx, cy) {
      cr = canvas.getBoundingClientRect();
      if (!cr.width) return -1;
      ndc.set(((cx - cr.left) / cr.width) * 2 - 1, -(((cy - cr.top) / cr.height) * 2 - 1));
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObjects(ITEMS.map(function (it) { return it.g; }), true);
      if (!hits.length) return -1;
      var o = hits[0].object;
      while (o && o.userData.idx == null) o = o.parent;
      return o ? o.userData.idx : -1;
    }
    function showTip(i, cx, cy, extra) {
      if (i < 0) { tip.hidden = true; fig.classList.remove('hot'); return; }
      var it = ITEMS[i], r = fig.getBoundingClientRect();
      tip.innerHTML = '<b>' + it.name + '</b><span>' + (extra || ('Go to ' + it.to)) + '</span>';
      tip.hidden = false;
      tip.style.left = (cx - r.left) + 'px'; tip.style.top = (cy - r.top) + 'px';
      fig.classList.add('hot');
    }
    function open(i) {
      var it = ITEMS[i], el = D.getElementById(it.go);
      it.boost = 9;
      if (!PF.reduced) kick();
      setTimeout(function () { if (el) PF.scrollToEl(el); }, 260);
    }

    var drag = null, dragMoved = false;
    box.addEventListener('pointerdown', function (e) {
      if (!rel || (e.button && e.button !== 0) || e.target.closest('a, button, .pt-chip')) return;
      if (pick(e.clientX, e.clientY) >= 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; dragMoved = false;
      if (e.pointerType === 'mouse') { try { box.setPointerCapture(e.pointerId); } catch (er) {} fig.classList.add('grabbing'); }
    });
    box.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
      if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 5) dragMoved = true;
      rot.dy = Math.max(-0.4, Math.min(0.4, rot.dy + dx * 0.0042));
      if (e.pointerType === 'mouse') rot.dx = Math.max(-0.14, Math.min(0.14, rot.dx + dy * 0.0026));
      rot.vy = dx * 0.0042 / Math.max(0.008, (now - drag.t) / 1000); drag.x = e.clientX; drag.y = e.clientY; drag.t = now; rot.idle = 0;
      kick();
    });
    function endDrag() { if (!drag) return; drag = null; fig.classList.remove('grabbing'); rot.idle = 0; }
    box.addEventListener('pointerup', endDrag); box.addEventListener('pointercancel', endDrag);
    box.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var i = pick(e.clientX, e.clientY);
      if (i !== hoverIdx) { hoverIdx = i; kick(); }
      showTip(i, e.clientX, e.clientY);
    });
    box.addEventListener('pointerleave', function () { hoverIdx = -1; showTip(-1); kick(); });
    box.addEventListener('click', function (e) {
      if (dragMoved) { dragMoved = false; return; }
      var i = pick(e.clientX, e.clientY);
      if (i < 0) return;
      if (e.pointerType === 'touch' || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents)) {
        var now = Date.now();
        if (lastTap.i === i && now - lastTap.t < 2500) { showTip(-1); open(i); lastTap.i = -1; return; }
        lastTap = { i: i, t: now }; ITEMS[i].boost = 6; kick();
        showTip(i, e.clientX, e.clientY, 'Tap again to open ' + ITEMS[i].to.toLowerCase());
        setTimeout(function () { if (lastTap.i === i) showTip(-1); }, 2500);
        return;
      }
      open(i);
    });
    W.addEventListener('pf:beat', function () { beat = 1; });
    W.addEventListener('scroll', function () { var h = fig.offsetHeight || 1; scrollP = Math.max(0, Math.min(1, W.scrollY / (h * 1.4))); }, { passive: true });
    var rt;
    W.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { place(); kick(); }, 120); });

    var adapt = PF.adapt(renderer, ratio, function () { place(); });
    var clock = new T.Clock(false), t = 0, raf = 0, on = false, vis = true, sp = 0, spx = 0, spy = 0;
    function step(dt) {
      t += dt;
      if (rel) {
        // fling, then ease back toward the cursor-and-scroll pose after a short rest
        rot.idle += dt;
        if (!drag) { rot.dy = Math.max(-0.4, Math.min(0.4, rot.dy + rot.vy * dt)); rot.vy *= Math.exp(-dt * 5); }
        if (!drag && rot.idle > 2.2) { var kb = 1 - Math.exp(-dt * 1.6); rot.dy -= rot.dy * kb; rot.dx -= rot.dx * kb; }
        var still2 = PF.reduced ? 0 : 1;
        var gy = Math.max(-0.46, Math.min(0.46, rot.dy + (spx * 0.14 + sp * 0.3) * still2)), gx = rot.dx + (spy * 0.05 - sp * 0.05) * still2;
        var kr = 1 - Math.exp(-dt * 7);
        rot.y += (gy - rot.y) * kr; rot.x += (gx - rot.x) * kr;
        relG.rotation.set(rot.x, rot.y, 0);
        rel.material.uniforms.rim.value = Math.min(1, Math.abs(rot.y) * 2.2);
      }
      var still = PF.reduced ? 0 : 1;
      spx += (px - spx) * Math.min(1, dt * 3); spy += (py - spy) * Math.min(1, dt * 3);
      sp += (scrollP - sp) * Math.min(1, dt * 4);
      beat *= Math.exp(-dt * 8);
      ITEMS.forEach(function (it, i) {
        var g = it.g, depth = 1 + it.z * 0.35, hov = i === hoverIdx;
        var spread = 1 + sp * 0.35;
        g.position.set(
          it.base.x * spread + Math.cos(t * 0.55 + it.ph) * 0.06 * still + spx * 0.28 * depth,
          it.base.y + Math.sin(t * 0.8 + it.ph) * 0.14 * still - spy * 0.2 * depth + sp * 1.2 * (it.base.y > 0 ? 1 : -0.6),
          it.base.z);
        it.boost *= Math.exp(-dt * 2.2);
        var spin = (it.spin + it.boost + (hov ? 1.6 : 0)) * still;
        if (it.m === 'gear') it.model.rotation.z -= dt * (0.5 * still + it.boost + (hov ? 2 : 0));
        else it.model.rotation.y += dt * spin;
        g.rotation.x += ((spy * 0.35 + (hov ? -0.15 : 0)) - g.rotation.x) * Math.min(1, dt * 4);
        g.rotation.z += ((-spx * 0.12) - g.rotation.z) * Math.min(1, dt * 4);
        var target = it.s * (hov ? 1.2 : 1) * (it.m === 'heart' ? 1 + beat * 0.13 : 1);
        it.k += (target - it.k) * Math.min(1, dt * (it.m === 'heart' ? 18 : 8));
        g.scale.setScalar(it.k);
      });
      beads.forEach(function (bm) {
        var d = bm.userData; if (!d.base) return;
        bm.position.set(d.base.x * (1 + sp * 0.5) + spx * 0.4 * (1 + d.z * 0.4), d.base.y + Math.sin(t * 0.6 + d.ph) * 0.2 * still - spy * 0.25 + sp * 1.6, d.base.z);
      });
    }
    function frame() {
      raf = requestAnimationFrame(frame);
      if (PF.scrolling && !drag) { clock.getDelta(); return; }
      var real = clock.getDelta();
      if (real < 0.2) adapt(real);
      step(Math.min(real, 0.05));
      renderer.render(scene, camera);
      if (PF.reduced && !drag && Math.abs(rot.vy) < 0.01 && rot.idle > 4 && !ITEMS.some(function (it) { return it.boost > 0.05; })) stop();
    }
    function start() { if (on) return; on = true; clock.start(); clock.getDelta(); raf = requestAnimationFrame(frame); }
    function stop() { if (!on) return; on = false; cancelAnimationFrame(raf); clock.stop(); }
    function kick() { if (vis && !D.hidden) { if (PF.reduced) { step(0.016); renderer.render(scene, camera); } else start(); } }

    place();
    step(0.016);
    renderer.render(scene, camera);
    canvas.classList.add('ready'); fig.classList.add('has3d');
    if (!PF.reduced) {
      PF.onView(fig, function (v) { vis = v; if (v && !D.hidden) start(); else stop(); }, { rootMargin: '60px 0px' });
      D.addEventListener('visibilitychange', function () { if (D.hidden) stop(); else if (vis) start(); });
    }
    if ('ResizeObserver' in W) new ResizeObserver(function () { place(); kick(); }).observe(fig);
    PF.onTheme(function () { hemi.intensity = PF.isDark() ? 0.55 : 0.65; renderer.toneMappingExposure = 1.0; kick(); });
    if (PF.isDark()) { hemi.intensity = 0.55; }
  }
})();
