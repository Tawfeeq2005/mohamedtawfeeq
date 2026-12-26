/* 3D medical gas pipeline: cylinder manifold -> copper lines -> zone valve box -> area alarm -> bed-head outlets.
   Live details: bank changeover on the manifold screen, flowing gas, a closable zone valve that trips the alarm. */
(function () {
  'use strict';
  var PF = window.PF;
  var GAS = [
    { name: 'Oxygen', short: 'O\u2082', col: 0x00A651, css: '#00A651', bar: 4.1 },
    { name: 'Medical air', short: 'AIR', col: 0xE8CF00, css: '#D9B900', bar: 4.0 },
    { name: 'Nitrous oxide', short: 'N\u2082O', col: 0x2F6FD6, css: '#2F6FD6', bar: 4.1 },
    { name: 'Vacuum', short: 'VAC', col: 0xE9EEF2, css: '#9AA6B2', kpa: -40 }
  ];
  var STEPS = ['Cylinder manifold', 'Copper pipeline', 'Zone valve box', 'Area alarm', 'Wall outlets'];
  var VIEWS = [
    { target: [-6.0, 1.45, -0.6], r: 6.4, th: 0.42, ph: 1.28 },
    { target: [-1.3, 2.95, -0.9], r: 5.6, th: -0.32, ph: 1.36 },
    { target: [1.25, 2.2, -0.95], r: 3.4, th: 0.22, ph: 1.42 },
    { target: [2.55, 2.35, -1.0], r: 2.7, th: -0.18, ph: 1.45 },
    { target: [5.2, 1.35, -0.35], r: 4.6, th: -0.38, ph: 1.2 }
  ];
  var OVER = { target: [-1.1, 2.0, -0.3], r: 15.5, th: 0.0, ph: 1.24 };

  PF.Scenes.mgps = function (ctx) {
    var T = ctx.T, K = ctx.K, scene = ctx.scene, lite = ctx.lite, orbit = ctx.orbit;
    var root = new T.Group(); scene.add(root);
    var hemi = new T.HemisphereLight(0xffffff, 0x8899aa, 0.55); scene.add(hemi);
    var sun = new T.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-4, 9, 7); sun.castShadow = !lite;
    sun.shadow.mapSize.set(1536, 1536);
    var sc = sun.shadow.camera; sc.left = -11; sc.right = 10; sc.top = 7; sc.bottom = -4; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    var fill = new T.DirectionalLight(0xd6f2ff, 0.45); fill.position.set(7, 4, 6); scene.add(fill);

    var M = {
      wall: K.mat(T, { color: 0xC9D4DD, roughness: 0.95 }),
      floor: K.mat(T, { color: 0xB4C1CC, roughness: 0.9 }),
      trim: K.mat(T, { color: 0xA9B7C3, roughness: 0.8 }),
      white: K.mat(T, { color: 0xF4F6F8, roughness: 0.42 }),
      grey: K.mat(T, { color: 0x9AA6B2, roughness: 0.5, metalness: 0.2 }),
      dark: K.mat(T, { color: 0x1E2A36, roughness: 0.55 }),
      navy: K.mat(T, { color: 0x0F2235, roughness: 0.5 }),
      brass: K.metal(T, 0xC9A24A, 0.3),
      steel: K.metal(T, 0xBAC3CB, 0.22),
      glass: new T.MeshStandardMaterial({ color: 0xCFEAF5, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }),
      water: new T.MeshStandardMaterial({ color: 0x86CFF5, roughness: 0.1, transparent: true, opacity: 0.55 })
    };
    function mesh(g, m, x, y, z, cast) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); if (cast !== false) { o.castShadow = !lite; o.receiveShadow = !lite; } return o; }
    function tube(pts, r, m) { var c = new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); })); return mesh(new T.TubeGeometry(c, 20, r, 8, false), m); }
    function pickGroup(idx) { var g = new T.Group(); g.userData.pick = { idx: idx, label: STEPS[idx] }; root.add(g); ctx.pickables.push(g); return g; }

    /* ----- room: a diorama slab and back wall ----- */
    var floor = mesh(K.rbox(T, 17.8, 0.24, 3.7, 0.1), M.floor, -0.9, -0.12, 0.4); root.add(floor);
    var wall = mesh(K.rbox(T, 17.8, 4.2, 0.22, 0.08), M.wall, -0.9, 2.1, -1.34); root.add(wall);
    var plantTile = mesh(new T.BoxGeometry(6.4, 0.02, 2.0), M.trim, -5.85, 0.012, -0.25); root.add(plantTile);
    var skirting = mesh(new T.BoxGeometry(17.6, 0.12, 0.04), M.trim, -0.9, 0.06, -1.21, false); root.add(skirting);

    /* ----- 1. cylinder manifold (plant room) ----- */
    var gMan = pickGroup(0);
    function cylinder(x, z, body, sh, h, parent) {
      var g = new T.Group();
      var bm = K.mat(T, { color: body, roughness: 0.32, metalness: 0.25 }), smt = K.mat(T, { color: sh, roughness: 0.32, metalness: 0.2 });
      g.add(mesh(new T.CylinderGeometry(0.2, 0.2, h, 28), bm, 0, h / 2 + 0.02, 0));
      var s = mesh(new T.SphereGeometry(0.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), smt, 0, h + 0.02, 0); s.scale.y = 0.8; g.add(s);
      g.add(mesh(new T.CylinderGeometry(0.045, 0.055, 0.12, 12), M.brass, 0, h + 0.24, 0));
      g.add(mesh(new T.BoxGeometry(0.1, 0.08, 0.08), M.brass, 0, h + 0.33, 0));
      var w = mesh(new T.TorusGeometry(0.05, 0.012, 6, 16), M.navy, 0, h + 0.39, 0); w.rotation.x = Math.PI / 2; g.add(w);
      g.position.set(x, 0, z); parent.add(g);
      return h + 0.33;
    }
    var bankX = [-8.2, -7.75, -7.3, -6.4, -5.95, -5.5], cylTop = 0;
    bankX.forEach(function (x) {
      cylTop = cylinder(x, -0.95, 0x2B2B2B, 0xFFFFFF, 1.45, gMan);
      gMan.add(tube([[x, cylTop, -0.95], [x, cylTop + 0.12, -0.99], [x + 0.02, 2.05, -1.0]], 0.014, K.metal(T, 0xC8794C, 0.35)));
    });
    var copperMan = K.metal(T, 0xC8794C, 0.32);
    var header = mesh(new T.CylinderGeometry(0.035, 0.035, 2.95, 12), copperMan, -6.85, 2.05, -1.0); header.rotation.z = Math.PI / 2; gMan.add(header);
    [-8.45, -5.25].forEach(function (x) {
      gMan.add(mesh(new T.BoxGeometry(0.05, 1.3, 0.05), M.grey, x, 0.65, -1.15));
      var rail = mesh(new T.BoxGeometry(1.25, 0.04, 0.03), M.grey, x < -7 ? -7.75 : -5.95, 1.05, -0.74); gMan.add(rail);
    });
    // controller with live screen and two gauges
    gMan.add(mesh(K.rbox(T, 0.66, 0.9, 0.22, 0.04), M.white, -6.85, 1.42, -1.08));
    var lcd = K.canvasTex(T, 256, 128, function () {});
    var lcdMesh = new T.Mesh(new T.PlaneGeometry(0.5, 0.25), new T.MeshBasicMaterial({ map: lcd.tex, toneMapped: false }));
    lcdMesh.position.set(-6.85, 1.66, -0.965); gMan.add(lcdMesh);
    var needles = [];
    [-6.99, -6.71].forEach(function (x, i) {
      var gt = K.gauge(T, 'bar');
      var face = new T.Mesh(new T.CircleGeometry(0.095, 32), new T.MeshBasicMaterial({ map: gt.tex, toneMapped: false }));
      face.position.set(x, 1.31, -0.963); gMan.add(face);
      var rim = mesh(new T.TorusGeometry(0.097, 0.012, 8, 32), M.steel, x, 1.31, -0.965, false); gMan.add(rim);
      var pv = new T.Group(); pv.position.set(x, 1.31, -0.958);
      var nd = new T.Mesh(new T.BoxGeometry(0.008, 0.075, 0.004), new T.MeshBasicMaterial({ color: 0xC8453B })); nd.position.y = 0.032; pv.add(nd);
      gMan.add(pv); needles.push(pv);
    });
    // N2O pair with regulator
    [-4.85, -4.45].forEach(function (x) {
      var top = cylinder(x, -0.95, 0x2E5FA8, 0x2E5FA8, 1.2, gMan);
      gMan.add(tube([[x, top, -0.95], [x, top + 0.08, -0.99], [-4.65, 1.62, -1.0]], 0.013, K.metal(T, 0xC8794C, 0.35)));
    });
    gMan.add(mesh(K.rbox(T, 0.32, 0.22, 0.14, 0.03), M.grey, -4.65, 1.64, -1.06));
    // air compressor
    gMan.add(mesh(K.rbox(T, 0.72, 0.95, 0.5, 0.05), M.white, -3.85, 0.5, -0.92));
    gMan.add(mesh(new T.BoxGeometry(0.74, 0.07, 0.52), K.mat(T, { color: GAS[1].col, roughness: 0.5 }), -3.85, 0.82, -0.92));
    var grille = K.canvasTex(T, 128, 128, function (c) { c.fillStyle = '#26323e'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#8796a4'; c.lineWidth = 3; for (var r = 12; r < 62; r += 10) { c.beginPath(); c.arc(64, 64, r, 0, 7); c.stroke(); } });
    var gr = new T.Mesh(new T.CircleGeometry(0.2, 32), new T.MeshBasicMaterial({ map: grille.tex })); gr.position.set(-3.85, 0.45, -0.665); gMan.add(gr);
    // vacuum pump
    gMan.add(mesh(K.rbox(T, 0.66, 0.42, 0.5, 0.05), M.white, -3.0, 0.23, -0.92));
    var motor = mesh(new T.CylinderGeometry(0.16, 0.16, 0.5, 24), M.grey, -3.0, 0.6, -0.9); motor.rotation.z = Math.PI / 2; gMan.add(motor);
    for (var f = 0; f < 6; f++) { var fin = mesh(new T.TorusGeometry(0.165, 0.008, 6, 24), M.steel, -3.18 + f * 0.07, 0.6, -0.9, false); fin.rotation.y = Math.PI / 2; gMan.add(fin); }

    /* ----- 2. copper pipelines ----- */
    var z = -0.98;
    var ROUTES = [
      [[-6.85, 1.88, z], [-6.85, 3.32, z], [1.55, 3.32, z], [1.55, 1.695, z], [4.55, 1.695, z]],
      [[-3.85, 0.98, z], [-3.85, 3.02, z], [1.15, 3.02, z], [1.15, 1.525, z], [5.0, 1.525, z]],
      [[-4.65, 1.75, z], [-4.65, 3.17, z], [1.35, 3.17, z], [1.35, 1.61, z], [5.45, 1.61, z]],
      [[-3.0, 0.78, z], [-3.0, 2.87, z], [0.95, 2.87, z], [0.95, 1.44, z], [5.9, 1.44, z]]
    ];
    var DROP = [1.55, 1.15, 1.35, 0.95];
    var gPipe = pickGroup(1);
    var lines = GAS.map(function (gas, i) {
      var path = K.path(T, ROUTES[i], 0.14);
      var lut = K.lut(T, path, 420);
      var r = i === 3 ? 0.045 : 0.035;
      var mat = K.metal(T, 0xC8794C, 0.3);
      mat.transparent = true;
      var m = mesh(new T.TubeGeometry(path, Math.round(lut.len * 14), r, 10, false), mat);
      gPipe.add(m);
      // identification bands along the line
      var bandMat = K.mat(T, { color: gas.col, roughness: 0.45, transparent: true });
      var bands = [];
      [0.12, 0.3, 0.45, 0.62, 0.86].forEach(function (u) {
        var p = path.getPointAt(u), tg = path.getTangentAt(u);
        var b = mesh(new T.CylinderGeometry(r + 0.012, r + 0.012, 0.09, 14), bandMat, p.x, p.y, p.z, false);
        b.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), tg.normalize());
        gPipe.add(b); bands.push(b);
      });
      // where the zone valve sits on this line
      var vp = new T.Vector3(DROP[i], 2.25, z), best = 0, bd = 1e9;
      lut.pts.forEach(function (p, j) { var d = p.distanceToSquared(vp); if (d < bd) { bd = d; best = j; } });
      // flowing gas
      var n = lite ? 14 : 26;
      var pm = new T.MeshBasicMaterial({ color: i === 3 ? 0xffffff : gas.col, toneMapped: false, transparent: true });
      var inst = new T.InstancedMesh(new T.SphereGeometry(i === 3 ? 0.03 : 0.026, 8, 6), pm, n);
      inst.frustumCulled = false;
      root.add(inst);
      var us = []; for (var k = 0; k < n; k++) us.push(k / n + Math.random() * 0.01);
      return { path: path, lut: lut, mat: mat, bandMat: bandMat, inst: inst, pm: pm, us: us, uValve: best / (lut.pts.length - 1), dir: i === 3 ? -1 : 1, speed: 1, show: 1, down: 1 };
    });
    // brackets on the wall
    [-5.6, -3.4, -1.9, -0.4, 0.6].forEach(function (x) { gPipe.add(mesh(new T.BoxGeometry(0.05, 0.62, 0.16), M.grey, x, 3.1, -1.12)); });
    [2.2, 3.2].forEach(function (x) { gPipe.add(mesh(new T.BoxGeometry(0.05, 0.4, 0.16), M.grey, x, 1.57, -1.12)); });

    /* ----- 3. zone valve box ----- */
    var gZvb = pickGroup(2);
    gZvb.add(mesh(K.rbox(T, 1.0, 0.86, 0.06, 0.02), M.white, 1.25, 2.25, -1.17));
    [[1.25, 2.67, 1.0, 0.04], [1.25, 1.83, 1.0, 0.04]].forEach(function (b) { gZvb.add(mesh(new T.BoxGeometry(b[2], b[3], 0.22), M.white, b[0], b[1], -1.06)); });
    [0.76, 1.74].forEach(function (x) { gZvb.add(mesh(new T.BoxGeometry(0.04, 0.86, 0.22), M.white, x, 2.25, -1.06)); });
    var glass = new T.Mesh(new T.PlaneGeometry(0.94, 0.8), M.glass); glass.position.set(1.25, 2.25, -0.95); gZvb.add(glass);
    var zplate = K.canvasTex(T, 256, 48, function (c, w, h) { c.fillStyle = '#C8453B'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 22px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('ZONE VALVES  WARD 1', w / 2, 32); });
    var zp = new T.Mesh(new T.PlaneGeometry(0.62, 0.11), new T.MeshBasicMaterial({ map: zplate.tex, toneMapped: false })); zp.position.set(1.25, 2.79, -1.05); gZvb.add(zp);
    var handles = [];
    GAS.forEach(function (gas, i) {
      var x = DROP[i];
      gZvb.add(mesh(new T.SphereGeometry(0.055, 16, 12), M.brass, x, 2.25, z));
      var hp = new T.Group(); hp.position.set(x, 2.25, z + 0.07);
      var h = mesh(new T.BoxGeometry(0.026, 0.17, 0.022), K.mat(T, { color: gas.col === 0xE9EEF2 ? 0xCCD3DA : gas.col, roughness: 0.4 }), 0, 0.075, 0); hp.add(h);
      gZvb.add(hp); handles.push(hp);
      var tag = K.canvasTex(T, 64, 32, function (c) { c.fillStyle = gas.css; c.fillRect(0, 0, 64, 32); c.fillStyle = i === 1 || i === 3 ? '#1E2A36' : '#fff'; c.font = '700 18px Inter, sans-serif'; c.textAlign = 'center'; c.fillText(gas.short, 32, 23); });
      if (i === 3) { tag.ctx.fillStyle = '#E9EEF2'; }
      var tg = new T.Mesh(new T.PlaneGeometry(0.15, 0.075), new T.MeshBasicMaterial({ map: tag.tex, toneMapped: false })); tg.position.set(x, 2.5, -1.12); gZvb.add(tg);
    });

    /* ----- 4. area alarm ----- */
    var gAl = pickGroup(3);
    gAl.add(mesh(K.rbox(T, 0.84, 0.54, 0.1, 0.03), M.white, 2.55, 2.36, -1.14));
    var alarm = K.canvasTex(T, 512, 320, function () {});
    var alMesh = new T.Mesh(new T.PlaneGeometry(0.74, 0.46), new T.MeshBasicMaterial({ map: alarm.tex, toneMapped: false })); alMesh.position.set(2.55, 2.36, -1.087); gAl.add(alMesh);
    var beacon = mesh(new T.SphereGeometry(0.035, 16, 12), new T.MeshBasicMaterial({ color: 0x43C58C, toneMapped: false }), 2.55, 2.66, -1.1, false); gAl.add(beacon);

    /* ----- 5. bed-head unit, outlets, flowmeter, suction, bed ----- */
    var gOut = pickGroup(4);
    gOut.add(mesh(K.rbox(T, 2.72, 0.38, 0.2, 0.06), M.white, 5.3, 1.56, -1.02));
    var strip = new T.Mesh(new T.BoxGeometry(2.5, 0.025, 0.02), new T.MeshBasicMaterial({ color: 0xDFFBF8, toneMapped: false })); strip.position.set(5.3, 1.745, -0.93); gOut.add(strip);
    var OUTX = [4.55, 5.0, 5.45, 5.9], outRings = [];
    GAS.forEach(function (gas, i) {
      var x = OUTX[i];
      var base = mesh(new T.CylinderGeometry(0.08, 0.08, 0.035, 28), M.white, x, 1.53, -0.905); base.rotation.x = Math.PI / 2; gOut.add(base);
      var ringM = K.mat(T, { color: gas.col === 0xE9EEF2 ? 0xD5DCE2 : gas.col, roughness: 0.35, emissive: gas.col, emissiveIntensity: 0.0 });
      var ring = mesh(new T.TorusGeometry(0.06, 0.014, 10, 28), ringM, x, 1.53, -0.885, false); gOut.add(ring); outRings.push(ringM);
      gOut.add(mesh(new T.CircleGeometry(0.03, 20), M.dark, x, 1.53, -0.884, false));
    });
    // oxygen flowmeter + humidifier
    gOut.add(tube([[4.55, 1.53, -0.88], [4.55, 1.5, -0.8], [4.55, 1.45, -0.78]], 0.018, M.steel));
    var fmGreen = K.metal(T, 0x0E8A46, 0.35);
    gOut.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 20), fmGreen, 4.55, 1.43, -0.78));
    gOut.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 20), fmGreen, 4.55, 1.07, -0.78));
    var fmTube = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.32, 20), M.glass); fmTube.position.set(4.55, 1.25, -0.78); gOut.add(fmTube);
    var float = mesh(new T.SphereGeometry(0.022, 14, 10), M.steel, 4.55, 1.2, -0.78, false); gOut.add(float);
    var knob = mesh(new T.CylinderGeometry(0.03, 0.03, 0.05, 16), fmGreen, 4.62, 1.43, -0.78); knob.rotation.z = Math.PI / 2; gOut.add(knob);
    gOut.add(mesh(new T.CylinderGeometry(0.065, 0.065, 0.24, 24), M.glass, 4.55, 0.9, -0.78));
    var water = mesh(new T.CylinderGeometry(0.058, 0.058, 0.14, 24), M.water, 4.55, 0.85, -0.78, false); gOut.add(water);
    // suction regulator + jar
    gOut.add(tube([[5.9, 1.53, -0.88], [5.9, 1.48, -0.8], [5.9, 1.42, -0.78]], 0.018, M.steel));
    gOut.add(mesh(K.rbox(T, 0.14, 0.12, 0.1, 0.02), M.white, 5.9, 1.36, -0.78));
    gOut.add(mesh(new T.CylinderGeometry(0.085, 0.085, 0.28, 24), M.glass, 5.9, 1.08, -0.78));
    gOut.add(mesh(new T.CylinderGeometry(0.088, 0.088, 0.03, 24), M.dark, 5.9, 1.235, -0.78));
    // bed
    var bed = new T.Group(); bed.position.set(5.3, 0, 0.95);
    bed.add(mesh(K.rbox(T, 1.12, 0.22, 2.1, 0.05), M.grey, 0, 0.42, 0));
    bed.add(mesh(K.rbox(T, 1.02, 0.17, 2.0, 0.07), K.mat(T, { color: 0xD9EAF2, roughness: 0.8 }), 0, 0.62, 0));
    bed.add(mesh(K.rbox(T, 0.62, 0.1, 0.34, 0.05), M.white, 0, 0.75, -0.75));
    bed.add(mesh(K.rbox(T, 1.16, 0.62, 0.07, 0.03), M.white, 0, 0.74, -1.06));
    bed.add(mesh(K.rbox(T, 1.16, 0.4, 0.07, 0.03), M.white, 0, 0.62, 1.06));
    [[-0.5, -0.95], [0.5, -0.95], [-0.5, 0.95], [0.5, 0.95]].forEach(function (p) { bed.add(mesh(new T.CylinderGeometry(0.035, 0.035, 0.32, 10), M.steel, p[0], 0.16, p[1])); bed.add(mesh(new T.CylinderGeometry(0.045, 0.045, 0.04, 14), M.dark, p[0], 0.03, p[1])); });
    root.add(bed);

    /* ----- pins ----- */
    var PINS = [[-6.85, 2.42, -0.8], [-1.4, 3.55, -0.9], [1.25, 2.95, -0.9], [2.55, 2.85, -1.0], [5.2, 2.0, -0.85]];
    var stage = ctx.stage, panel = stage.closest('.lab-panel');
    var stepEls = PF.$$('.lab-step', panel);
    PINS.forEach(function (p, i) { ctx.addPin(p, STEPS[i], function () { userFocus(i); }); });

    /* ----- state ----- */
    var focusIdx = -1, sel = -1, closed = false, lastUser = -99, tourT = 0, clock = 0;
    var bankA = 150, bankB = 150, active = 0, swapT = 0, pressure = [4.1, 4.0, 4.1, -40], live = [1, 1, 1, 1];
    var statusEl = PF.$('[data-mgps-status]', panel), valveBtn = PF.$('[data-zone-valve]', panel), hud = statusEl ? statusEl.parentNode : null;

    function focus(i) {
      focusIdx = i;
      orbit.set(i < 0 ? OVER : VIEWS[i]);
      ctx.setPin(i);
      stepEls.forEach(function (el, j) { el.classList.toggle('on', j === i); });
      if (i >= 0 && stepEls[i] && window.innerWidth <= 980) {
        var list = stepEls[i].parentNode;
        list.scrollTo({ left: stepEls[i].offsetLeft - list.offsetLeft, behavior: 'smooth' });
      }
    }
    function userFocus(i) { lastUser = clock; focus(focusIdx === i ? -1 : i); }
    stepEls.forEach(function (el, i) { el.querySelector('button').addEventListener('click', function () { userFocus(i); }); });
    orbit.on('drag', function () { lastUser = clock; });
    PF.$$('[data-gas]', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        sel = +b.getAttribute('data-gas');
        PF.$$('[data-gas]', panel).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        lastUser = clock;
      });
    });
    if (valveBtn) valveBtn.addEventListener('click', function () {
      closed = !closed;
      valveBtn.setAttribute('aria-pressed', closed ? 'true' : 'false');
      valveBtn.querySelector('span').textContent = closed ? 'Open zone valve' : 'Close zone valve';
      lastUser = clock;
      if (closed) focus(3);
    });

    function drawLcd() {
      var c = lcd.ctx, w = lcd.w, h = lcd.h;
      c.fillStyle = '#0B1A14'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#7CF0B4'; c.font = '700 17px Inter, sans-serif'; c.fillText('O\u2082 MANIFOLD', 12, 24);
      c.font = '500 15px JetBrains Mono, monospace';
      var a = active === 0, empty = (a ? bankB : bankA) < 15;
      c.fillStyle = a ? '#7CF0B4' : '#6F8F80'; c.fillText('A ' + (a ? 'RUNNING' : (bankA < 15 ? 'EMPTY  ' : 'READY  ')) + ' ' + Math.round(bankA) + ' bar', 12, 54);
      c.fillStyle = !a ? '#7CF0B4' : '#6F8F80'; c.fillText('B ' + (!a ? 'RUNNING' : (bankB < 15 ? 'EMPTY  ' : 'READY  ')) + ' ' + Math.round(bankB) + ' bar', 12, 80);
      c.fillStyle = '#E7EDF2'; c.fillText('LINE ' + Math.max(0, pressure[0]).toFixed(1) + ' bar', 12, 108);
      if (empty && Math.floor(clock * 2) % 2) { c.fillStyle = '#F2C94C'; c.fillText('REPLACE', 168, 108); }
      lcd.tex.needsUpdate = true;
    }
    function drawAlarm() {
      var c = alarm.ctx, w = alarm.w, h = alarm.h;
      var anyLow = live.some(function (v) { return v < 0.5; });
      c.fillStyle = '#0D1720'; c.fillRect(0, 0, w, h);
      c.fillStyle = anyLow && Math.floor(clock * 3) % 2 ? '#C8453B' : '#16222D'; c.fillRect(0, 0, w, 52);
      c.fillStyle = '#E7EDF2'; c.font = '700 24px Inter, sans-serif'; c.fillText(anyLow ? 'LOW PRESSURE  WARD 1' : 'AREA ALARM  WARD 1', 18, 35);
      c.font = '500 26px JetBrains Mono, monospace';
      GAS.forEach(function (g, i) {
        var y = 96 + i * 58, ok = live[i] > 0.5;
        c.fillStyle = ok ? '#43C58C' : (Math.floor(clock * 3) % 2 ? '#FF5A4E' : '#5a1f1a');
        c.beginPath(); c.arc(32, y - 9, 11, 0, 7); c.fill();
        c.fillStyle = '#E7EDF2'; c.fillText(g.short.padEnd(4, ' '), 56, y);
        var v = i === 3 ? (pressure[3]).toFixed(0) + ' kPa' : pressure[i].toFixed(2) + ' bar';
        c.fillText(v.padStart(10, ' '), 150, y);
        c.fillStyle = ok ? '#7E93A5' : '#FF8A80'; c.font = '600 20px Inter, sans-serif'; c.fillText(ok ? 'NORMAL' : 'LOW', 400, y); c.font = '500 26px JetBrains Mono, monospace';
      });
      alarm.tex.needsUpdate = true;
    }

    var tmp = new T.Vector3(), dummy = new T.Object3D(), redraw = 0;
    function update(dt) {
      clock += dt;
      // auto tour while nobody is interacting
      if (!ctx.reduced && clock - lastUser > 14) {
        tourT += dt;
        if (tourT > (focusIdx < 0 ? 4.5 : 5.5)) { tourT = 0; focus(focusIdx >= 4 ? -1 : focusIdx + 1); }
      } else tourT = 0;
      // manifold: active bank drains, then switches over and the empty bank is replaced
      var draw = 2.6 * dt;
      if (active === 0) { bankA -= draw; if (bankA < 14) { active = 1; swapT = 0; } }
      else { bankB -= draw; if (bankB < 14) { active = 0; swapT = 0; } }
      swapT += dt;
      if (swapT > 7) { if (active === 1 && bankA < 15) bankA = 150; if (active === 0 && bankB < 15) bankB = 150; }
      needles[0].rotation.z = Math.PI * 0.75 - (bankA / 200) * Math.PI * 1.5;
      needles[1].rotation.z = Math.PI * 0.75 - (bankB / 200) * Math.PI * 1.5;
      // zone valve and line pressures
      lines.forEach(function (L, i) {
        var target = closed ? 0 : 1;
        L.down += (target - L.down) * Math.min(1, dt * 1.6);
        live[i] = L.down;
        var base = i === 3 ? GAS[3].kpa : GAS[i].bar;
        pressure[i] = i === 3 ? base * L.down + (Math.random() - 0.5) * 0.6 * L.down : base * L.down + (Math.random() - 0.5) * 0.04 * L.down;
        var vis = sel < 0 || sel === i ? 1 : 0;
        L.show += (vis - L.show) * Math.min(1, dt * 6);
        L.mat.opacity = 0.15 + 0.85 * L.show; L.mat.depthWrite = L.show > 0.6;
        L.bandMat.opacity = L.mat.opacity;
        outRings[i].emissiveIntensity = sel === i ? 0.5 + 0.3 * Math.sin(clock * 4) : 0;
        var hd = handles[i];
        hd.rotation.z += ((closed ? Math.PI / 2 : 0) - hd.rotation.z) * Math.min(1, dt * 6);
        L.speed += ((closed ? 0 : 1) - L.speed) * Math.min(1, dt * 1.2);
        var n = L.us.length, sp = (0.85 / L.lut.len) * dt * L.speed;
        for (var k = 0; k < n; k++) {
          var u = L.us[k] + sp * L.dir;
          if (u > 1) u -= 1; if (u < 0) u += 1;
          L.us[k] = u;
          L.lut.at(u, tmp);
          var downstream = u > L.uValve;
          var s = L.show * (downstream ? L.down : 1) * (0.75 + 0.25 * Math.sin(clock * 6 + k));
          if (u < 0.015 || u > 0.985) s *= 0.3;
          dummy.position.copy(tmp); dummy.scale.setScalar(Math.max(0.0001, s)); dummy.updateMatrix();
          L.inst.setMatrixAt(k, dummy.matrix);
        }
        L.inst.instanceMatrix.needsUpdate = true;
      });
      // flowmeter float bobs with the oxygen flow
      float.position.y = 1.12 + 0.12 * live[0] + Math.sin(clock * 9) * 0.006 * live[0];
      var lowAny = live.some(function (v) { return v < 0.5; });
      beacon.material.color.setHex(lowAny ? (Math.floor(clock * 3) % 2 ? 0xFF5A4E : 0x5a1f1a) : 0x43C58C);
      if (hud) hud.classList.toggle('alarm', lowAny);
      if (statusEl) statusEl.textContent = lowAny ? 'Zone isolated: low pressure alarm' : (sel >= 0 ? 'Following ' + GAS[sel].name.toLowerCase() : 'All zones supplied');
      redraw += dt;
      if (redraw > 0.25) { redraw = 0; drawLcd(); drawAlarm(); }
    }

    function theme(th) {
      var d = th === 'dark';
      // light: pastel lilac wall, sky floor; dark: deep slate studio
      // pastel hex values are sRGB, so convert them; the dark values were tuned without conversion
      function set(m, dk, lt) { m.color.setHex(d ? dk : lt); if (!d) m.color.convertSRGBToLinear(); }
      set(M.wall, 0x1A2030, 0xD3CAF0);
      set(M.floor, 0x141925, 0xC3D3EC);
      set(M.trim, 0x262E40, 0xAEBBD8);
      hemi.color.setHex(d ? 0xffffff : 0xffffff); hemi.groundColor.setHex(d ? 0x8899aa : 0xd9d0f2);
      hemi.intensity = d ? 0.4 : 0.42;
      sun.intensity = d ? 1.2 : 1.05;
    }
    function fit(aspect) {
      OVER.r = 15.5 * Math.max(1, Math.min(1.3, 1.45 / aspect));
      if (focusIdx < 0) orbit.set(OVER);
    }
    orbit.set(OVER, true);
    focus(-1);
    drawLcd(); drawAlarm();
    return {
      update: update, theme: theme, fit: fit,
      onPick: function (p) { userFocus(p.idx); },
      onTap: function () { if (focusIdx >= 0) userFocus(focusIdx); }
    };
  };
})();
