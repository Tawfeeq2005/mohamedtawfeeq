/* Brass part for MGPS products, rebuilt from my photos (shape and steps, not drawing sizes).
   A three-lobed flange with the raised UMed boss on top and a round boss underneath.
   Steps: raw blank -> turning (tool cuts the boss, faces the flange, bores the pocket) -> drilling (three lobe holes).
   "Cut in half" slices it with a clipping plane; inside faces are painted as a flat section colour.
   Units: 1 = 10 mm. Part axis is Y; the round boss points down (-Y) and the UMed boss up. */
(function () {
  'use strict';
  var PF = window.PF;
  PF.Scenes = PF.Scenes || {};
  var MM = 0.1, PI = Math.PI;
  var FT = 3.2, BOSS_R = 13.5, BOSS_L = 10, TOP_H = 4.6;
  var LOBES = [[0, 22, 7.6], [-19, -14, 8.6], [19, -14, 8.6]];   // x, y, r in mm (shape plane)
  var HOLE_R = 4.2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function sm(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // outline of a smooth union of circles, found by walking rays out from the centre
  function blobOutline(circles, k, n) {
    function f(x, y) {
      var s = 0;
      for (var i = 0; i < circles.length; i++) { var c = circles[i]; s += Math.exp(-(Math.hypot(x - c[0], y - c[1]) - c[2]) / k); }
      return -k * Math.log(s);
    }
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * 2 * PI, ca = Math.cos(a), sa = Math.sin(a), lo = 0, hi = 45;
      for (var j = 0; j < 30; j++) { var m = (lo + hi) / 2; if (f(ca * m, sa * m) < 0) lo = m; else hi = m; }
      pts.push([ca * lo, sa * lo]);
    }
    return pts;
  }
  function boxCircleOutline(r, hw, y1, n) {   // circle radius r unioned with a tab |x|<hw, y from 0 to y1 (y1 < 0)
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * 2 * PI, ca = Math.cos(a), sa = Math.sin(a), t = r;
      if (sa < 0) { var tb = Math.min(Math.abs(ca) > 1e-6 ? hw / Math.abs(ca) : 1e9, y1 / sa); t = Math.max(t, tb); }
      pts.push([ca * t, sa * t]);
    }
    // round the two outer tab corners a little
    return pts;
  }

  PF.Scenes.brass = function (ctx) {
    var T = ctx.T, K = ctx.K, scene = ctx.scene, orbit = ctx.orbit, stage = ctx.stage, renderer = ctx.renderer;
    var page = stage.closest('.subpage') || document;
    renderer.localClippingEnabled = true;
    var hemi = new T.HemisphereLight(0xffffff, 0x9aa0b8, 0.55); scene.add(hemi);
    var key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(-4, 9, 6); scene.add(key);
    var rimL = new T.DirectionalLight(0xffe6c2, 0.9); rimL.position.set(6, 3, -6); scene.add(rimL);
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); };

    /* ---------- textures ---------- */
    var noise = K.canvasTex(T, 256, 256, function (c, w, h) {
      var d = c.createImageData(w, h);
      for (var i = 0; i < w * h; i++) { var v = 150 + Math.random() * 80 | 0; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
      c.putImageData(d, 0, 0);
    });
    noise.tex.encoding = T.LinearEncoding; noise.tex.wrapS = noise.tex.wrapT = T.RepeatWrapping; noise.tex.repeat.set(3, 3);
    var lathe = K.canvasTex(T, 16, 512, function (c, w, h) {   // fine turning grooves along the profile
      for (var y = 0; y < h; y++) { var v = 60 + 40 * Math.sin(y * 1.9) + Math.random() * 30; c.fillStyle = 'rgb(' + (v | 0) + ',' + (v | 0) + ',' + (v | 0) + ')'; c.fillRect(0, y, w, 1); }
    });
    lathe.tex.encoding = T.LinearEncoding; lathe.tex.wrapS = lathe.tex.wrapT = T.RepeatWrapping; lathe.tex.repeat.set(1, 3);
    var rings = K.canvasTex(T, 512, 512, function (c, w, h) {   // concentric facing marks, centred on the axis
      c.fillStyle = '#4a4a4a'; c.fillRect(0, 0, w, h);
      for (var r = 2; r < 370; r += 1.6) { var v = 40 + 40 * Math.sin(r * 0.9) + Math.random() * 25 | 0; c.strokeStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; c.lineWidth = 1.2; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); }
    });
    rings.tex.encoding = T.LinearEncoding; rings.tex.repeat.set(1 / 60, 1 / 60); rings.tex.offset.set(0.5, 0.5);
    var logo = K.canvasTex(T, 512, 512, function (c, w, h) {   // raised UMed oval and letters (bump map), boss spans +-15 mm
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.save(); c.translate(w / 2, h / 2); c.rotate(PI);
      var s = w / 30;
      c.strokeStyle = '#fff'; c.lineWidth = 0.75 * s; c.beginPath(); c.ellipse(0, 0, 9.2 * s, 4.6 * s, 0, 0, 7); c.stroke();
      c.fillStyle = '#fff'; c.font = 'italic 800 ' + (5.2 * s) + 'px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('Umed', 0, 0.3 * s);
      c.lineWidth = 0.35 * s; c.beginPath(); c.arc(10.6 * s, 4.6 * s, 0.9 * s, 0, 7); c.stroke();
      c.restore();
    });
    logo.tex.encoding = T.LinearEncoding; logo.tex.repeat.set(1 / 30, 1 / 30); logo.tex.offset.set(0.5, 0.5);

    /* ---------- materials: every part material paints its inside faces as a flat section colour ---------- */
    var cutCol = { value: lin(0xd9b45e) }, clips = [];
    var secPlane = new T.Plane(new T.Vector3(-1, 0, 0), 99);
    function brassMat(o, extraClip) {
      var m = new T.MeshStandardMaterial(Object.assign({ metalness: 1, side: T.DoubleSide, envMapIntensity: 1.15 }, o));
      m.clippingPlanes = [secPlane].concat(extraClip || []);
      m.onBeforeCompile = function (sh) {
        sh.uniforms.cutCol = cutCol;
        sh.fragmentShader = 'uniform vec3 cutCol;\n' + sh.fragmentShader.replace(/}\s*$/, '  if (!gl_FrontFacing) gl_FragColor = vec4(cutCol * (0.86 + 0.14 * step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0))), 1.0);\n}');
      };
      return m;
    }
    var RAW = lin(0xc39a3e), BRIGHT = lin(0xe8c46a);
    var rawCut = new T.Plane(new T.Vector3(0, 1, 0), 99), turnCut = new T.Plane(new T.Vector3(0, -1, 0), -99);
    clips.push(rawCut, turnCut);
    var M = {
      raw: brassMat({ color: RAW, roughness: 0.52, roughnessMap: noise.tex, bumpMap: noise.tex, bumpScale: 0.004 }),
      rawBoss: brassMat({ color: RAW, roughness: 0.52, roughnessMap: noise.tex, bumpMap: noise.tex, bumpScale: 0.004 }, [rawCut]),
      top: brassMat({ color: RAW, roughness: 0.48, roughnessMap: noise.tex, bumpMap: logo.tex, bumpScale: 0.045 }),
      turned: brassMat({ color: BRIGHT, roughness: 0.13, roughnessMap: lathe.tex, bumpMap: lathe.tex, bumpScale: 0.0025 }, [turnCut]),
      faced: brassMat({ color: BRIGHT, roughness: 0.12, roughnessMap: rings.tex }),
      drilled: brassMat({ color: BRIGHT, roughness: 0.16 }),
      holeIn: new T.MeshStandardMaterial({ color: BRIGHT, metalness: 1, roughness: 0.18, side: T.BackSide, envMapIntensity: 1.15, clippingPlanes: [secPlane] }),
      steel: new T.MeshStandardMaterial({ color: lin(0x8c939b), metalness: 1, roughness: 0.32 }),
      carbide: new T.MeshStandardMaterial({ color: lin(0x3b4048), metalness: 0.6, roughness: 0.4 }),
      gold: new T.MeshStandardMaterial({ color: lin(0xd8b25a), metalness: 1, roughness: 0.3 }),
      chip: new T.MeshStandardMaterial({ color: BRIGHT, metalness: 1, roughness: 0.25 })
    };
    // facing reveal: the faced layer shows from the outside in as the tool moves across
    var facR = { value: 99 };
    M.faced.onBeforeCompile = (function (prev) {
      return function (sh) {
        prev(sh);
        sh.uniforms.facR = facR;
        sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
        sh.fragmentShader = 'uniform float facR;\nvarying vec3 vLoc;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (length(vLoc.xz) < facR) discard;');
      };
    })(M.faced.onBeforeCompile);

    /* ---------- geometry ---------- */
    function toShape(pts, scale) { var s = new T.Shape(); pts.forEach(function (p, i) { if (i) s.lineTo(p[0] * scale, p[1] * scale); else s.moveTo(p[0] * scale, p[1] * scale); }); s.closePath(); return s; }
    function circlePath(x, y, r) { var p = new T.Path(); p.absarc(x, y, r, 0, 2 * PI, true); return p; }
    var outline = blobOutline([[0, 0, 18.2]].concat(LOBES), 4.2, 240);
    var partG = new T.Group(); scene.add(partG);           // flips over
    var spinG = new T.Group(); partG.add(spinG);           // spins on the lathe
    partG.rotation.y = PI;                                 // tab away from the viewer, so the mark reads the right way

    // flange: one geometry per number of drilled holes (0 to 3), swapped in as the drill goes through
    var fGeos = [0, 1, 2, 3].map(function (k) {
      var sh = toShape(outline, MM);
      for (var h = 0; h < k; h++) sh.holes.push(circlePath(LOBES[h][0] * MM, LOBES[h][1] * MM, HOLE_R * MM));
      var g = new T.ExtrudeGeometry(sh, { depth: FT * MM - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 24 });
      g.rotateX(-PI / 2); g.translate(0, 0.02, 0); return g;
    });
    var flange = new T.Mesh(fGeos[0], M.raw); spinG.add(flange);
    flange.userData.pick = { label: 'Flange with three lobes' };
    function holes(k) { flange.geometry = fGeos[k]; faced.geometry = faceGeos[k]; holeWalls.forEach(function (h, i) { h.visible = i < k; }); }
    var holeWalls = LOBES.map(function (l) {
      var g = new T.Group(); g.position.set(l[0] * MM, 0, -l[1] * MM);
      var w = new T.Mesh(new T.CylinderGeometry(HOLE_R * MM - 0.003, HOLE_R * MM - 0.003, FT * MM + 0.004, 40, 1, true), M.holeIn); w.position.y = FT * MM / 2; g.add(w);
      var ch = new T.Mesh(new T.TorusGeometry(HOLE_R * MM + 0.01, 0.022, 8, 40), M.drilled); ch.rotation.x = PI / 2; ch.position.y = FT * MM + 0.004; g.add(ch);
      var ch2 = ch.clone(); ch2.position.y = -0.004; g.add(ch2);
      g.visible = false; g.userData.pick = { label: 'Drilled hole' }; spinG.add(g); return g;
    });
    // faced layer under the flange (ring around the boss), one per number of drilled holes like the flange
    var faceGeos = [0, 1, 2, 3].map(function (k) {
      var fs = toShape(outline, MM);
      for (var h = 0; h < k; h++) fs.holes.push(circlePath(LOBES[h][0] * MM, LOBES[h][1] * MM, HOLE_R * MM));
      fs.holes.push(circlePath(0, 0, BOSS_R * MM));
      var g = new T.ShapeGeometry(fs, 48);
      g.rotateX(-PI / 2); g.translate(0, -0.003, 0);
      var ix = g.index.array, nn = g.attributes.normal;   // turn it to face down, under the flange
      for (var t = 0; t < ix.length; t += 3) { var tmp = ix[t]; ix[t] = ix[t + 2]; ix[t + 2] = tmp; }
      for (var q = 0; q < nn.count; q++) nn.setY(q, -nn.getY(q));
      var uv = g.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / MM, uv.getY(i) / MM);   // rings texture is in mm
      return g;
    });
    var faced = new T.Mesh(faceGeos[0], M.faced); faced.visible = false; spinG.add(faced);

    // raised boss with the UMed mark (top)
    var tShape = toShape(boxCircleOutline(BOSS_R, 7.2, -17.8, 180), MM);
    var tGeo = new T.ExtrudeGeometry(tShape, { depth: TOP_H * MM - 0.09, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.05, bevelSegments: 3, curveSegments: 24 });
    tGeo.rotateX(-PI / 2); tGeo.translate(0, FT * MM + 0.045, 0);
    (function () { var uv = tGeo.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / MM, uv.getY(i) / MM); })();
    var topBoss = new T.Mesh(tGeo, [M.top, M.raw]); spinG.add(topBoss);
    topBoss.userData.pick = { label: 'Raised boss with the UMed mark' };

    // round boss underneath: raw (rough pocket) and turned (step, bore, centre point), both lathe profiles
    function lathePts(arr) { return arr.map(function (p) { return new T.Vector2(p[0] * MM, p[1] * MM); }); }
    var rawProf = lathePts([[0, -4.2], [6.6, -4.2], [7.2, -4.6], [8.1, -9.4], [8.6, -10.05], [12.6, -10.05], [13.55, -9.4], [13.7, -0.4], [13.9, 0.05]]);
    var turnProf = lathePts([[0, -1.25], [0.55, -1.45], [1.2, -1.6], [8.6, -1.6], [9.0, -2.0], [9.0, -9.55], [9.45, -10.0], [11.1, -10.0], [11.5, -9.6], [11.5, -8.75], [13.1, -8.75], [13.5, -8.35], [13.5, 0.05]]);
    var rawBoss = new T.Mesh(new T.LatheGeometry(rawProf, 72), M.rawBoss); spinG.add(rawBoss);
    var turnBoss = new T.Mesh(new T.LatheGeometry(turnProf, 96), M.turned); turnBoss.visible = false; spinG.add(turnBoss);
    rawBoss.userData.pick = turnBoss.userData.pick = { label: 'Round boss: turned outside, bored inside' };
    ctx.pickables.push(flange, topBoss, rawBoss, turnBoss); holeWalls.forEach(function (h) { ctx.pickables.push(h); });

    // turning tool (does not spin): holder and a diamond insert, tip at the group origin
    var tool = new T.Group(); tool.visible = false; partG.add(tool);
    var shank = new T.Mesh(K.rbox(T, 1.9, 0.5, 0.5, 0.04), M.carbide); shank.position.set(1.18, 0, 0); tool.add(shank);
    var ins = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.12, 4), M.gold); ins.scale.set(1, 1, 0.55); ins.position.set(0.14, 0, 0); tool.add(ins);
    // drill (does not spin with the part, spins on its own)
    var drill = new T.Group(); drill.visible = false; partG.add(drill);
    var flutes = K.canvasTex(T, 64, 256, function (c, w, h) { c.fillStyle = '#9aa1a8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3d434a'; c.lineWidth = 9; for (var i = -4; i < 12; i++) { c.beginPath(); c.moveTo(0, i * 32); c.lineTo(w, i * 32 + 40); c.stroke(); } });
    flutes.tex.wrapS = flutes.tex.wrapT = T.RepeatWrapping; flutes.tex.repeat.set(1, 3);
    var dm = new T.MeshStandardMaterial({ map: flutes.tex, metalness: 1, roughness: 0.3 });
    var bit = new T.Mesh(new T.CylinderGeometry(HOLE_R * MM - 0.01, HOLE_R * MM - 0.01, 3.2, 28), dm); bit.position.y = 0.25 + 1.6; drill.add(bit);
    var tipC = new T.Mesh(new T.ConeGeometry(HOLE_R * MM - 0.01, 0.25, 28), dm); tipC.rotation.x = PI; tipC.position.y = 0.125; drill.add(tipC);
    var collet = new T.Mesh(new T.CylinderGeometry(0.62, 0.7, 0.9, 32), M.steel); collet.position.y = 3.6; drill.add(collet);
    // chips
    var chipG = new T.TorusGeometry(0.06, 0.016, 5, 10, PI * 1.4), chipsArr = [];
    for (var ci = 0; ci < 26; ci++) { var cm = new T.Mesh(chipG, M.chip); cm.visible = false; partG.add(cm); chipsArr.push({ m: cm, v: new T.Vector3(), life: 0 }); }
    // soft contact shadow
    var sh = K.canvasTex(T, 128, 128, function (c, w, h) { var g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(30,26,20,.38)'); g.addColorStop(1, 'rgba(30,26,20,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    var shadow = new T.Mesh(new T.PlaneGeometry(7.5, 7.5), new T.MeshBasicMaterial({ map: sh.tex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -PI / 2; scene.add(shadow);

    /* ---------- state ---------- */
    var st = { stage: 0, anim: null, flip: 0, flipT: 0, cut: 0, cutT: 0, spin: 0 };
    var steps = PF.$$('[data-brass-steps] .lab-step', page), cutBtn = PF.$('[data-brass-cut]', page), flipBtn = PF.$('[data-brass-flip]', page);
    function setLook(n) {   // 0 raw, 1 turned, 2 drilled
      rawBoss.visible = n === 0; turnBoss.visible = n > 0; faced.visible = n > 0; facR.value = n > 0 ? 0 : 99;
      rawCut.constant = 99; turnCut.constant = 99;
      holes(n === 2 ? 3 : 0);
      tool.visible = false; drill.visible = false;
    }
    function markStep(i) {
      steps.forEach(function (el, j) { el.classList.toggle('on', j === i); var b = el.querySelector('button'); if (b) b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
    }
    var VIEW = {
      top: { target: [0, -0.1, 0], r: 11.2, th: 0.55, ph: 0.95 },
      turn: { target: [0, -0.1, 0], r: 10.4, th: -0.5, ph: 1.12 },
      drill: { target: [0, 0.2, 0], r: 11.6, th: 0.35, ph: 0.82 }
    };
    var HR = 1;
    function view(v) { orbit.set({ target: v.target, r: v.r * HR, th: v.th, ph: v.ph }); }
    function setFlip(v) { st.flip = v ? 1 : 0; if (flipBtn) flipBtn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
    function go(i) {
      orbit.auto = 0;
      var from = st.stage;
      markStep(i);
      if (i === 0) { st.anim = null; setLook(0); st.stage = 0; setFlip(0); view(VIEW.top); return; }
      if (i === 1) { if (from >= 1 || !st.anim) { setLook(0); } st.anim = { kind: 'turn', t: 0, dur: PF.reduced ? 0.01 : 5.2 }; setFlip(1); view(VIEW.turn); }
      if (i === 2) {
        if (from < 1) { setLook(1); } else setLook(1);
        st.anim = { kind: 'drill', t: 0, dur: PF.reduced ? 0.01 : 4.8 }; setFlip(0); view(VIEW.drill);
      }
      st.stage = i;
    }
    steps.forEach(function (el, i) { var b = el.querySelector('button'); if (b) b.addEventListener('click', function () { go(i); }); });
    if (cutBtn) cutBtn.addEventListener('click', function () {
      st.cut = st.cut ? 0 : 1; cutBtn.setAttribute('aria-pressed', st.cut ? 'true' : 'false');
      cutBtn.querySelector('span').textContent = st.cut ? 'Show whole' : 'Cut in half';
      if (st.cut) orbit.set({ th: 1.35, ph: 1.12 });
    });
    if (flipBtn) flipBtn.addEventListener('click', function () { setFlip(!st.flip); });

    /* ---------- animation ---------- */
    var tip = new T.Vector3(), tmpP = new T.Plane(), lp = new T.Plane();
    function emitChip(x, y, z) {
      for (var i = 0; i < chipsArr.length; i++) {
        var c = chipsArr[i]; if (c.life > 0) continue;
        c.life = 0.9; c.m.visible = true; c.m.position.set(x, y, z);
        c.v.set(0.6 + Math.random() * 1.2, (Math.random() - 0.3) * 1.2, (Math.random() - 0.5) * 2.2);
        c.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); return;
      }
    }
    var chipT = 0;
    function update(dt) {
      // flip and slice ease toward their goals
      st.flipT += (st.flip - st.flipT) * (1 - Math.exp(-dt * 5));
      partG.rotation.x = st.flipT * PI;
      partG.position.y = -0.05 - 0.22 * st.flipT;
      st.cutT += (st.cut - st.cutT) * (1 - Math.exp(-dt * 4));
      secPlane.constant = st.cutT > 0.002 ? 3.4 * (1 - st.cutT) : 99;
      shadow.position.y = -1.06;
      partG.updateMatrixWorld(true);
      var a = st.anim, spinning = false;
      if (a) {
        a.t += dt; var p = clamp(a.t / a.dur, 0, 1);
        if (a.kind === 'turn') {
          spinning = p < 1;
          tool.visible = p < 1;
          rawBoss.visible = true; turnBoss.visible = true; faced.visible = true;
          var yCut, tx, ty;
          if (p < 0.55) {            // outside diameter pass, end to flange
            var q = ease(p / 0.55); yCut = (-BOSS_L - 0.6 + (BOSS_L + 0.5) * q) * MM; tx = BOSS_R * MM; ty = yCut; facR.value = 99;
          } else if (p < 0.8) {      // face the flange, outside in
            var q2 = ease((p - 0.55) / 0.25); yCut = 0.2 * MM; facR.value = (29 - (29 - BOSS_R) * q2) * MM; tx = facR.value; ty = -0.02;
          } else {                   // bore the pocket
            var q3 = (p - 0.8) / 0.2, d = q3 < 0.6 ? q3 / 0.6 : 1 - (q3 - 0.6) / 0.4; yCut = 0.2 * MM; facR.value = BOSS_R * MM;
            tx = 9 * MM; ty = (-BOSS_L - 1 + (BOSS_L - 0.6) * ease(d)) * MM;
          }
          rawCut.constant = 99; turnCut.constant = 99;
          // raw keeps y > yCut, turned keeps y < yCut (part-local), moved into world space
          lp.set(new T.Vector3(0, 1, 0), -yCut); tmpP.copy(lp).applyMatrix4(partG.matrixWorld); rawCut.copy(tmpP);
          lp.set(new T.Vector3(0, -1, 0), yCut); tmpP.copy(lp).applyMatrix4(partG.matrixWorld); turnCut.copy(tmpP);
          tool.position.set(tx, ty, 0);
          chipT += dt; if (spinning && chipT > 0.05) { chipT = 0; emitChip(tx, ty, 0); }
          if (p >= 1) { st.anim = null; setLook(1); }
        } else if (a.kind === 'drill') {
          drill.visible = p < 1;
          var per = 1 / 3, k = Math.min(2, Math.floor(p / per)), f = (p - k * per) / per;
          var l = LOBES[k];
          drill.position.set(l[0] * MM, 0, -l[1] * MM);
          var depth = f < 0.15 ? 0 : f < 0.7 ? (f - 0.15) / 0.55 : 1 - (f - 0.7) / 0.3;
          drill.position.y = (FT + 6) * MM - (FT + 8.5) * MM * ease(clamp(depth, 0, 1));
          drill.rotation.y += dt * 40;
          var nd = k + (f > 0.55 ? 1 : 0); if (flange.geometry !== fGeos[nd]) holes(nd);
          chipT += dt; if (depth > 0.2 && f < 0.7 && chipT > 0.06) { chipT = 0; emitChip(l[0] * MM, FT * MM + 0.05, -l[1] * MM); }
          if (p >= 1) { st.anim = null; setLook(2); }
        }
      }
      st.spin += ((spinning ? 1 : 0) - st.spin) * (1 - Math.exp(-dt * 3));
      spinG.rotation.y += st.spin * dt * 26;
      if (!spinning) {   // the spindle coasts to a stop at its home angle, so the UMed mark ends up where it started
        var home = Math.round(spinG.rotation.y / (2 * PI)) * 2 * PI;
        spinG.rotation.y += (home - spinG.rotation.y) * (1 - Math.exp(-dt * 2.5));
      }
      for (var i = 0; i < chipsArr.length; i++) {
        var c = chipsArr[i]; if (c.life <= 0) continue;
        c.life -= dt; c.v.y -= (st.flipT > 0.5 ? -6 : 6) * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 9;
        if (c.life <= 0) c.m.visible = false;
      }
    }
    function theme(mode) {
      hemi.intensity = mode === 'dark' ? 0.45 : 0.6;
      cutCol.value.copy(mode === 'dark' ? lin(0xc9a24e) : lin(0xdcb963));
    }
    function fit(aspect) {
      HR = Math.max(1, Math.min(1.7, 1.15 / aspect));
    }
    setLook(0); markStep(0);
    orbit.minPh = 0.2; orbit.maxPh = 2.6;
    orbit.auto = PF.reduced ? 0 : 0.14;
    orbit.set({ target: VIEW.top.target, r: VIEW.top.r, th: VIEW.top.th, ph: VIEW.top.ph }, true);
    return {
      update: update, theme: theme,
      fit: function (aspect) { fit(aspect); if (!st.anim && st.stage === 0) orbit.gr = VIEW.top.r * HR; },
      onTap: function () {}
    };
  };
})();
