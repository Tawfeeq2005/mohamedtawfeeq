/* 3D CNC lathe with a bar feeder. One full simulated cycle: feed, clamp, OD turn, peck drill, part off, eject.
   Live HUD: G-code line, DRO (X diameter, Z, spindle speed, tool), part count. Bars reload from the magazine. */
(function () {
  'use strict';
  var PF = window.PF;
  var MAT = [
    { n: 'Brass', c: 0xD6A445, ch: 0xE8B957, m: 0.95, r: 0.26, S: 1800, F: '0.12', P: '15-21' },
    { n: 'Aluminium', c: 0xC9CFD5, ch: 0xE3E7EA, m: 0.9, r: 0.3, S: 2200, F: '0.15', P: '12-18' },
    { n: 'Stainless steel', c: 0x98A1AA, ch: 0xB9C1C9, m: 0.95, r: 0.2, S: 900, F: '0.08', P: '21-28' },
    { n: 'Teflon', c: 0xF2F1EC, ch: 0xFFFFFF, m: 0, r: 0.62, S: 1500, F: '0.10', P: '5-10' }
  ];
  function gcode(m) {
    return ['O1001 (MGPS FITTING)', 'N10 M10 (CHUCK DECLAMP)', 'N20 M65 (BAR FEEDER ON)', 'N30 M11 (CHUCK CLAMP)', 'N40 G97 S' + m.S + ' M03',
      'N50 T0101 M07 (OD TURN, COOLANT)', 'N60 G00 X11.0 Z2.0', 'N70 G01 Z-30.0 F' + m.F, 'N80 T0303 (DRILL 6MM)', 'N90 G00 X0 Z2.0',
      'N100 G83 Z-25.0 Q3000 F0.08', 'N110 T0505 (PARTING)', 'N120 G00 X18.0 Z-46.0', 'N130 G01 X0 F0.05', 'N140 G00 X50.0 Z50.0 M09', 'N150 M30'];
  }
  // name, seconds, step, g-code line
  var SEG = [['feed', 1.5, 0, 2], ['clamp', 0.8, 1, 4], ['toTurn', 0.7, 2, 6], ['turn', 2.6, 2, 7], ['toDrill', 0.7, 3, 9],
    ['drill', 1.9, 3, 10], ['toPart', 0.7, 4, 12], ['part', 1.6, 4, 13], ['eject', 1.5, 5, 14]];
  var FIRST = [0, 1, 2, 4, 6, 8];
  var MM = 0.03, AX = 1.7, R0 = 8 * MM, R1 = 5.5 * MM, DR = 3 * MM, DD = 25 * MM, TL = 30 * MM, PW = 3 * MM, STICK = 1.65, XP = 0.27;
  var SAFE = 3.12, HOME_X = 2.6, PUSH_HOME = -7.45, NEW_LEN = 5.0, MIN_LEN = 1.7, FX0 = -7.6, FX1 = -2.55;
  var TIP = { 0: [0, -1.0], 2: [-1.07, -1.0], 4: [0, -1.05] };
  var PI = Math.PI;
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  PF.Scenes.cnc = function (ctx) {
    var T = ctx.T, K = ctx.K, scene = ctx.scene, lite = ctx.lite, orbit = ctx.orbit, stage = ctx.stage;
    var panel = stage.closest('.lab-panel');
    var root = new T.Group(); scene.add(root);
    var hemi = new T.HemisphereLight(0xffffff, 0x8899aa, 0.55); scene.add(hemi);
    var sun = new T.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-3, 10, 7); sun.castShadow = !lite; sun.shadow.mapSize.set(2048, 1024);
    var sc = sun.shadow.camera; sc.left = -9; sc.right = 6.5; sc.top = 5.5; sc.bottom = -3.5; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    var fill = new T.DirectionalLight(0xd6f2ff, 0.4); fill.position.set(6, 4, 7); scene.add(fill);
    var inner = new T.PointLight(0xEAF6FF, 0.55, 7, 2); inner.position.set(0.8, 3.9, 0.3); scene.add(inner);

    var M = {
      floor: K.mat(T, { color: 0xB4C1CC, roughness: 0.9 }),
      paint: K.mat(T, { color: 0xD5DDE4, roughness: 0.45, metalness: 0.08 }),
      paint2: K.mat(T, { color: 0x1F3142, roughness: 0.5, metalness: 0.15 }),
      inner: K.mat(T, { color: 0x9AA6B0, roughness: 0.6, metalness: 0.1 }),
      accent: K.mat(T, { color: 0x0E8C99, roughness: 0.45 }),
      dark: K.mat(T, { color: 0x1A232C, roughness: 0.7 }),
      steel: K.metal(T, 0xC2CAD2, 0.25),
      chuck: K.metal(T, 0x8E989F, 0.32),
      black: K.mat(T, { color: 0x2A2F35, roughness: 0.55, metalness: 0.3 }),
      gold: K.metal(T, 0xD8B34A, 0.28),
      turret: K.mat(T, { color: 0xB8C1C9, roughness: 0.35, metalness: 0.6 }),
      glass: new T.MeshStandardMaterial({ color: 0xCFEAF5, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false, side: T.DoubleSide }),
      bore: new T.MeshBasicMaterial({ color: 0x0B0F14 }),
      coolant: new T.MeshBasicMaterial({ color: 0x9AD8F0, transparent: true, opacity: 0.5, depthWrite: false })
    };
    function mesh(g, m, x, y, z, cast) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); if (cast !== false) { o.castShadow = !lite; o.receiveShadow = !lite; } return o; }
    function box(w, h, d, m, x, y, z, par) { var o = mesh(new T.BoxGeometry(w, h, d), m, x, y, z); (par || root).add(o); return o; }
    function rb(w, h, d, r, m, x, y, z, par) { var o = mesh(K.rbox(T, w, h, d, r), m, x, y, z); (par || root).add(o); return o; }
    function cylAx(r, len, m, x, y, z, par, seg) { var g = new T.CylinderGeometry(r, r, len, seg || 32); g.rotateZ(PI / 2); var o = mesh(g, m, x, y, z); (par || root).add(o); return o; }
    function pickable(obj, label, view) { obj.userData.pick = { label: label, view: view }; ctx.pickables.push(obj); return obj; }

    /* ----- floor, base, enclosure ----- */
    var BX0 = -2.4, BX1 = 3.9, BZ0 = -1.25, BZ1 = 1.1, BTOP = 1.05, ROOF = 4.35, bw = BX1 - BX0, bcx = (BX0 + BX1) / 2, bcz = (BZ0 + BZ1) / 2;
    rb(13.4, 0.2, 3.7, 0.08, M.floor, -1.55, -0.1, 0.1);
    var lathe = new T.Group(); root.add(lathe);
    rb(bw, BTOP, BZ1 - BZ0, 0.05, M.paint2, bcx, BTOP / 2, bcz, lathe);
    box(bw - 0.1, 0.04, 0.01, M.accent, bcx, 0.86, BZ1 + 0.006, lathe);
    box(bw - 0.3, 0.1, 0.02, M.dark, bcx, 0.06, BZ1 - 0.02, lathe);
    box(5.9, 0.02, 2.2, M.dark, 0.95, BTOP + 0.01, -0.08, lathe);
    rb(bw, ROOF - BTOP, 0.08, 0.02, M.inner, bcx, (ROOF + BTOP) / 2, BZ0 + 0.04, lathe);
    rb(bw, 0.08, BZ1 - BZ0, 0.02, M.paint, bcx, ROOF, bcz, lathe);
    rb(0.08, ROOF - BTOP, BZ1 - BZ0, 0.02, M.inner, BX1 - 0.04, (ROOF + BTOP) / 2, bcz, lathe);
    // left wall with the bar entry hole
    var lw = BX0 + 0.04, zl = BZ1 - BZ0;
    box(0.08, 0.35, zl, M.paint, lw, BTOP + 0.175, bcz, lathe);
    box(0.08, ROOF - 2.0, zl, M.paint, lw, (ROOF + 2.0) / 2, bcz, lathe);
    box(0.08, 0.6, 0.95, M.paint, lw, 1.7, -0.775, lathe);
    box(0.08, 0.6, 0.8, M.paint, lw, 1.7, 0.7, lathe);
    // front frame and the sliding door, slid open to the right
    box(0.1, ROOF - BTOP, 0.1, M.paint, BX0 + 0.05, (ROOF + BTOP) / 2, BZ1, lathe);
    box(0.1, ROOF - BTOP, 0.1, M.paint, BX1 - 0.05, (ROOF + BTOP) / 2, BZ1, lathe);
    box(bw, 0.2, 0.12, M.paint, bcx, ROOF - 0.1, BZ1, lathe);
    box(bw, 0.12, 0.14, M.paint, bcx, BTOP + 0.06, BZ1, lathe);
    var doorG = new T.Group(); doorG.position.set(2.75, 0, BZ1 + 0.1); lathe.add(doorG);
    var dg = new T.Mesh(new T.PlaneGeometry(1.95, 2.85), M.glass); dg.position.set(0, 2.68, 0); doorG.add(dg);
    box(2.05, 0.08, 0.06, M.paint, 0, 1.22, 0, doorG); box(2.05, 0.08, 0.06, M.paint, 0, 4.12, 0, doorG);
    box(0.08, 2.95, 0.06, M.paint, -1.0, 2.67, 0, doorG); box(0.08, 2.95, 0.06, M.paint, 1.0, 2.67, 0, doorG);
    box(0.05, 0.7, 0.05, M.steel, -0.88, 2.6, 0.07, doorG);
    var strip = new T.Mesh(new T.BoxGeometry(4.6, 0.03, 0.14), new T.MeshBasicMaterial({ color: 0xF2FBFF, toneMapped: false })); strip.position.set(0.8, ROOF - 0.07, -0.25); lathe.add(strip);
    // light tower
    var tower = new T.Group(); tower.position.set(3.5, ROOF + 0.04, -0.7); lathe.add(tower);
    tower.add(mesh(new T.CylinderGeometry(0.03, 0.03, 0.22, 10), M.dark, 0, 0.11, 0));
    var lamps = [0x43C58C, 0xF2B233, 0xE5484D].map(function (c, i) {
      var m = new T.MeshStandardMaterial({ color: c, roughness: 0.3, transparent: true, opacity: 0.9, emissive: c, emissiveIntensity: 0.05 });
      tower.add(mesh(new T.CylinderGeometry(0.075, 0.075, 0.13, 20), m, 0, 0.29 + i * 0.14, 0));
      return m;
    });
    tower.add(mesh(new T.CylinderGeometry(0.075, 0.075, 0.04, 20), M.dark, 0, 0.73, 0));
    pickable(tower, 'Light tower: green running, amber paused', 'panel');

    /* ----- headstock and chuck ----- */
    var head = new T.Group(); lathe.add(head);
    rb(1.5, 1.55, 1.3, 0.06, M.paint, -1.15, BTOP + 0.775, -0.1, head);
    box(1.52, 0.05, 0.02, M.accent, -1.15, 2.3, 0.555, head);
    cylAx(0.5, 0.1, M.steel, -0.45, AX, 0, head, 40);
    pickable(head, 'Headstock and spindle', 'chuck');
    var chuck = new T.Group(); chuck.position.set(0, AX, 0); lathe.add(chuck);
    cylAx(0.62, 0.4, M.chuck, -0.2, 0, 0, chuck, 56);
    cylAx(0.56, 0.02, M.black, 0.005, 0, 0, chuck, 56);
    var jaws = [];
    for (var j = 0; j < 3; j++) {
      var jp = new T.Group(); jp.rotation.x = j * 2 * PI / 3 + PI / 2; chuck.add(jp);
      box(0.02, 0.34, 0.06, M.dark, 0.012, 0.36, 0, jp);
      var jaw = new T.Group(); jp.add(jaw);
      box(0.13, 0.2, 0.15, M.steel, 0.065, 0.1, 0, jaw);
      box(0.07, 0.08, 0.15, M.steel, 0.035, 0.24, 0, jaw);
      for (var s = 0; s < 3; s++) jaw.add(mesh(new T.BoxGeometry(0.135, 0.008, 0.152), M.black, 0.065, 0.02 + s * 0.022, 0, false));
      jaws.push(jaw);
    }
    pickable(chuck, '3-jaw chuck', 'chuck');

    /* ----- workpiece (bar), built from unit cylinders scaled every frame ----- */
    var UC = new T.CylinderGeometry(1, 1, 1, 48, 1, false); UC.rotateZ(PI / 2);
    var DISC = new T.CircleGeometry(1, 32); DISC.rotateY(PI / 2);
    var mats = {};
    function matSet(i) {
      if (mats[i]) return mats[i];
      var m = MAT[i];
      return (mats[i] = {
        stock: K.mat(T, { color: m.c, metalness: m.m, roughness: Math.min(1, m.r + 0.12) }),
        turned: K.mat(T, { color: m.ch, metalness: m.m, roughness: Math.max(0.08, m.r - 0.1) }),
        chip: K.mat(T, { color: m.ch, metalness: m.m, roughness: m.r, side: T.DoubleSide })
      });
    }
    var matIdx = 0, ms = matSet(0);
    var barM = mesh(UC, ms.stock, 0, AX, 0), neckM = mesh(UC, ms.stock, 0, AX, 0), stockM = mesh(UC, ms.stock, 0, AX, 0), turnM = mesh(UC, ms.turned, 0, AX, 0);
    var loadM = mesh(UC, ms.stock, 0, AX, 0); loadM.visible = false;
    var bore = new T.Mesh(DISC, M.bore); bore.scale.setScalar(DR); bore.position.set(STICK + 0.002, AX, 0);
    [barM, neckM, stockM, turnM, loadM, bore].forEach(function (m) { root.add(m); });
    function cylX(m, x0, x1, r) {
      var L = x1 - x0;
      if (L <= 0.0005 || r <= 0.0005) { m.visible = false; return; }
      m.visible = true; m.position.x = (x0 + x1) / 2; m.scale.set(L, r, r);
    }

    /* ----- turret ----- */
    var saddle = new T.Group(); lathe.add(saddle);
    box(1.0, 1.7, 0.14, M.paint2, 0.45, 3.05, BZ0 + 0.24, saddle);
    [2.35, 3.75].forEach(function (y) { box(4.2, 0.08, 0.1, M.steel, 1.65, y, BZ0 + 0.13, lathe); });
    var carrier = new T.Group(); lathe.add(carrier);
    rb(0.6, 0.7, 0.9, 0.04, M.paint, 0.45, 0, -0.72, carrier);
    rb(0.56, 0.86, 0.86, 0.05, M.paint, 0.45, 0, 0, carrier);
    box(0.57, 0.05, 0.87, M.accent, 0.45, 0.3, 0, carrier);
    var disc = new T.Group(); carrier.add(disc);
    var dgeo = new T.CylinderGeometry(0.55, 0.55, 0.3, 8); dgeo.rotateZ(PI / 2); dgeo.rotateX(PI / 8);
    disc.add(mesh(dgeo, M.turret));
    cylAx(0.22, 0.04, M.dark, -0.17, 0, 0, disc, 24);
    for (var b = 0; b < 8; b++) { var ba = b * PI / 4; cylAx(0.025, 0.03, M.steel, -0.16, Math.cos(ba) * 0.36, Math.sin(ba) * 0.36, disc, 10); }
    function holder(p, h) { box(0.26, h || 0.3, 0.3, M.steel, 0, -0.51 - (h || 0.3) / 2, 0, p); }
    for (var i = 0; i < 8; i++) {
      var pv = new T.Group(); pv.rotation.x = -i * PI / 4; disc.add(pv);
      if (i === 0 || i === 7) {
        holder(pv);
        box(0.09, 0.22, 0.09, M.black, 0, -0.9, 0, pv);
        var ins = i === 0 ? mesh(new T.BoxGeometry(0.075, 0.075, 0.02), M.gold, -0.01, -0.95, 0.03) : mesh(new T.CylinderGeometry(0.035, 0.035, 0.02, 16), M.gold, 0, -0.99, 0.03);
        if (i === 0) ins.rotation.z = PI / 4; else ins.rotation.x = PI / 2;
        pv.add(ins);
      } else if (i === 2) {
        box(0.3, 0.62, 0.3, M.steel, 0, -0.81, 0, pv);
        cylAx(0.1, 0.14, M.black, -0.22, -1.0, 0, pv, 24);
        var drill = cylAx(DR, 0.7, M.gold, -0.64, -1.0, 0, pv, 20);
        var cone = new T.ConeGeometry(DR, 0.08, 20); cone.rotateZ(PI / 2);
        pv.add(mesh(cone, M.gold, -1.03, -1.0, 0));
        [0, PI].forEach(function (ph) {
          var hp = [];
          for (var k = 0; k <= 60; k++) { var t = k / 60, an = t * 6 * PI + ph; hp.push(new T.Vector3(-0.29 - 0.7 * t, -1.0 + DR * 1.01 * Math.cos(an), DR * 1.01 * Math.sin(an))); }
          pv.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(hp), 90, 0.011, 4, false), M.black, 0, 0, 0, false));
        });
      } else if (i === 3) {
        holder(pv); box(0.08, 0.2, 0.08, M.black, 0, -0.9, 0, pv);
        var tri = new T.ConeGeometry(0.04, 0.07, 3); tri.rotateX(PI); pv.add(mesh(tri, M.gold, 0, -1.02, 0));
      } else if (i === 4) {
        holder(pv, 0.26);
        box(0.05, 0.36, 0.26, M.black, 0, -0.86, 0, pv);
        box(0.07, 0.04, 0.05, M.gold, 0, -1.03, 0, pv);
      } else if (i === 5) {
        box(0.3, 0.5, 0.3, M.steel, 0, -0.75, 0, pv);
        cylAx(0.05, 0.55, M.black, -0.42, -0.92, 0, pv, 16);
      } else {
        holder(pv, 0.18); box(0.2, 0.04, 0.24, M.dark, 0, -0.71, 0, pv);
      }
    }
    // coolant hose (segmented) and nozzle ride on the carrier
    var hose = new T.CatmullRomCurve3([new T.Vector3(0.4, 0.38, 0.38), new T.Vector3(0.32, 0.2, 0.62), new T.Vector3(0.22, -0.2, 0.62), new T.Vector3(0.12, -0.46, 0.52)]);
    for (var hs = 0; hs <= 9; hs++) { var hpnt = hose.getPoint(hs / 9); carrier.add(mesh(new T.SphereGeometry(0.035, 10, 8), M.accent, hpnt.x, hpnt.y, hpnt.z, false)); }
    var streamG = new T.CylinderGeometry(1, 1, 1, 6, 1, true); streamG.translate(0, 0.5, 0);
    var stream = new T.Mesh(streamG, M.coolant); stream.visible = false; root.add(stream);
    pickable(carrier, 'Tool turret: 8 stations, T01 turn, T03 drill, T05 part off', 'work');

    /* ----- parts chute and bin ----- */
    var chute = box(1.6, 0.025, 0.55, M.steel, 1.05, 1.36, 0.22); chute.rotation.x = 0.35;
    var binG = new T.Group(); root.add(binG);
    box(1.8, 0.03, 0.62, M.accent, 1.05, BTOP + 0.04, 0.76, binG);
    box(1.8, 0.32, 0.03, M.accent, 1.05, BTOP + 0.2, 0.46, binG);
    box(1.8, 0.32, 0.03, M.accent, 1.05, BTOP + 0.2, 1.06, binG);
    box(0.03, 0.32, 0.62, M.accent, 0.16, BTOP + 0.2, 0.76, binG);
    box(0.03, 0.32, 0.62, M.accent, 1.94, BTOP + 0.2, 0.76, binG);
    pickable(binG, 'Finished parts bin', 'bin');

    /* ----- control panel ----- */
    var pend = new T.Group(); pend.position.set(4.35, 2.85, 0.9); pend.rotation.y = -0.45; root.add(pend);
    root.add(mesh(new T.CylinderGeometry(0.04, 0.04, 0.9, 10), M.steel, 4.2, 3.85, 0.85));
    rb(0.78, 1.05, 0.14, 0.04, M.paint2, 0, 0, 0, pend);
    var scr = K.canvasTex(T, 320, 240, function () {});
    var scrM = new T.Mesh(new T.PlaneGeometry(0.6, 0.45), new T.MeshBasicMaterial({ map: scr.tex, toneMapped: false })); scrM.position.set(0, 0.2, 0.075); pend.add(scrM);
    [[-0.22, 0x43C58C], [-0.08, 0xF2B233], [0.06, 0xDDE3E8]].forEach(function (bt) { var o = mesh(new T.CylinderGeometry(0.035, 0.035, 0.03, 16), K.mat(T, { color: bt[1], roughness: 0.4 }), bt[0], -0.3, 0.08); o.rotation.x = PI / 2; pend.add(o); });
    var es = mesh(new T.CylinderGeometry(0.07, 0.06, 0.05, 20), K.mat(T, { color: 0xD93A36, roughness: 0.35 }), 0.24, -0.3, 0.09); es.rotation.x = PI / 2; pend.add(es);
    pickable(pend, 'CNC control panel', 'panel');

    /* ----- bar feeder ----- */
    var feeder = new T.Group(); root.add(feeder);
    var FL = FX1 - FX0, FC = (FX0 + FX1) / 2;
    rb(FL, 0.55, 0.9, 0.05, M.paint, FC, 1.15, -0.15, feeder);
    box(FL - 0.1, 0.04, 0.01, M.accent, FC, 1.0, 0.305, feeder);
    [FX0 + 0.3, FC, FX1 - 0.3].forEach(function (x) {
      [-0.42, 0.12].forEach(function (z) { box(0.12, 0.88, 0.12, M.paint2, x, 0.44, z, feeder); feeder.add(mesh(new T.CylinderGeometry(0.08, 0.09, 0.04, 14), M.dark, x, 0.02, z)); });
    });
    var trough = new T.CylinderGeometry(0.3, 0.3, FL, 28, 1, true, PI, PI); trough.rotateZ(PI / 2);
    var tm = new T.Mesh(trough, new T.MeshStandardMaterial({ color: 0xC2CAD2, metalness: 1, roughness: 0.3, side: T.DoubleSide })); tm.position.set(FC, AX, 0); tm.receiveShadow = !lite; feeder.add(tm);
    var cover = new T.CylinderGeometry(0.31, 0.31, FL, 28, 1, true, 0, PI); cover.rotateZ(PI / 2);
    var cm = new T.Mesh(cover, M.glass); cm.position.set(FC, AX, 0); feeder.add(cm);
    [FX0 + 0.05, FX1 - 0.05].forEach(function (x) { var rg = new T.Mesh(new T.TorusGeometry(0.31, 0.02, 8, 32), M.steel); rg.rotation.y = PI / 2; rg.position.set(x, AX, 0); feeder.add(rg); });
    // magazine of spare bars on a sloped rack behind the channel
    var rack = box(FL - 0.3, 0.03, 1.0, M.steel, FC, 1.86, -0.88, feeder); rack.rotation.x = 0.15;
    var magPos = [[-0.64, 2.08], [-1.14, 2.155]];
    var magBars = magPos.map(function (p) { var o = mesh(UC, ms.stock, PUSH_HOME + NEW_LEN / 2, p[1], p[0]); o.scale.set(NEW_LEN, R0, R0); feeder.add(o); return o; });
    // pusher
    var pusher = cylAx(0.2, 0.08, M.paint2, 0, AX, 0, feeder, 24);
    var rod = mesh(UC, M.steel, 0, AX, 0); feeder.add(rod);
    var fbox = new T.Group(); fbox.position.set(FX0 + 0.62, 1.12, 0.36); feeder.add(fbox);
    rb(0.66, 0.46, 0.1, 0.03, M.paint2, 0, 0, 0, fbox);
    var fscr = K.canvasTex(T, 256, 128, function () {});
    var fsm = new T.Mesh(new T.PlaneGeometry(0.52, 0.26), new T.MeshBasicMaterial({ map: fscr.tex, toneMapped: false })); fsm.position.set(0, 0.04, 0.053); fbox.add(fsm);
    pickable(feeder, 'Bar feeder: magazine, channel and pusher', 'feed');

    /* ----- chips ----- */
    var NCH = lite ? 40 : 90;
    var chipGeo = new T.TorusGeometry(0.028, 0.007, 4, 10, PI * 1.5);
    var chips = new T.InstancedMesh(chipGeo, ms.chip, NCH); chips.frustumCulled = false; root.add(chips);
    var CH = [];
    for (var c = 0; c < NCH; c++) CH.push({ on: false, p: new T.Vector3(), v: new T.Vector3(), e: new T.Euler(), w: new T.Vector3(), life: 0, rest: false });
    var chipNext = 0, emitAcc = 0;
    var dm = new T.Object3D();
    function emit(x, y, z, spread) {
      var ch = CH[chipNext]; chipNext = (chipNext + 1) % NCH;
      ch.on = true; ch.rest = false; ch.life = 5 + Math.random() * 3;
      ch.p.set(x, y, z);
      ch.v.set((Math.random() - 0.3) * 0.9, 0.6 + Math.random() * 0.9, (Math.random() - 0.2) * spread);
      ch.e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      ch.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
    }

    /* ----- state ----- */
    var segI = 0, segT = 0, dur = SEG.map(function (s) { return s[1]; }), route = null, tool = 0;
    var pose = { tx: HOME_X, ty: SAFE, a: 0 };
    var face = XP - PW / 2, barLen = 3.575, xf0 = face, reload = false, reloaded = false, magCount = 6;
    var jaw = 0, spin = 0, cool = 0, paused = !!ctx.reduced, count = 0, clock = 0, drops = [], follow = false, curView = 'def', depthMax = 0;
    var gcEl = PF.$('[data-gcode]', panel), gcLis = [], partsEl = PF.$('[data-cnc-parts]', panel), pauseBtn = PF.$('[data-cnc-pause]', panel);
    var dro = { x: PF.$('[data-dro="x"]', panel), z: PF.$('[data-dro="z"]', panel), s: PF.$('[data-dro="s"]', panel), t: PF.$('[data-dro="t"]', panel) };
    var stepEls = PF.$$('.lab-step', panel), stepOn = -1;

    var VIEW = {
      def: { target: [-0.9, 2.05, 0], r: 11.5, th: -0.16, ph: 1.2 },
      feed: { target: [-4.9, 1.7, 0], r: 6.4, th: -0.42, ph: 1.25 },
      chuck: { target: [0.25, 1.9, 0], r: 3.9, th: -0.3, ph: 1.36 },
      work: { target: [1.1, 1.95, 0], r: 4.4, th: -0.22, ph: 1.34 },
      bin: { target: [1.1, 1.35, 0.5], r: 3.7, th: -0.12, ph: 1.05 },
      panel: { target: [4.1, 2.7, 0.8], r: 3.6, th: -0.38, ph: 1.42 }
    };
    var STEP_VIEW = ['feed', 'chuck', 'work', 'work', 'work', 'bin'];
    function view(n) { curView = n; orbit.set(VIEW[n]); }
    orbit.minPh = 0.5; orbit.maxPh = 1.5; orbit.thRange = [-1.15, 1.0];

    function makeRoute(from, to) {
      var w = [{ tx: from.tx, ty: from.ty, a: from.a }], last = w[0];
      function push(p) { w.push(p); last = p; }
      if (tool === 2) { var tipX = from.tx + TIP[2][0]; if (tipX < STICK + 0.1) push({ tx: from.tx + (STICK + 0.12 - tipX), ty: from.ty, a: from.a }); }
      if (Math.abs(last.ty - SAFE) > 1e-3) push({ tx: last.tx, ty: SAFE, a: last.a });
      if (Math.abs(to.a - last.a) > 1e-3) { push({ tx: HOME_X, ty: SAFE, a: last.a }); push({ tx: HOME_X, ty: SAFE, a: to.a }); }
      push({ tx: to.tx, ty: SAFE, a: to.a });
      push({ tx: to.tx, ty: to.ty, a: to.a });
      var L = [0];
      for (var i = 1; i < w.length; i++) L.push(L[i - 1] + Math.hypot(w[i].tx - w[i - 1].tx, w[i].ty - w[i - 1].ty) + Math.abs(w[i].a - w[i - 1].a) * 0.35 + 0.001);
      return { w: w, L: L };
    }
    function evalRoute(R, p) {
      var s = ease(p) * R.L[R.L.length - 1], i = 0;
      while (i < R.L.length - 2 && R.L[i + 1] < s) i++;
      var f = clamp((s - R.L[i]) / (R.L[i + 1] - R.L[i]), 0, 1), A = R.w[i], B = R.w[i + 1];
      pose.tx = A.tx + (B.tx - A.tx) * f; pose.ty = A.ty + (B.ty - A.ty) * f; pose.a = A.a + (B.a - A.a) * f;
    }
    function poseTurn(p) { return { tx: STICK + 0.05 - (TL + 0.05) * p, ty: AX + R1 + 1.0, a: 0 }; }
    function drillDepth(p) {
      var u = p * 4, i = Math.min(3, Math.floor(u)), f = u - i;
      var lo = i === 0 ? -0.05 : DD * i / 4 - 0.02, hi = DD * (i + 1) / 4;
      if (f < 0.78) return lo + (hi - lo) * (f / 0.78);
      var g = (f - 0.78) / 0.22;
      if (i === 3) return hi + (-0.05 - hi) * Math.min(1, g * 2);
      return hi + (-0.05 - hi) * Math.sin(PI * g);
    }
    function poseDrill(p) { var d = p <= 0 ? -0.05 : drillDepth(p); return { tx: STICK - d + 1.07, ty: AX + 1.0, a: PI / 2, d: d }; }
    function posePart(p) { var tipY = AX + R0 + 0.06 - (R0 + 0.07) * p; return { tx: XP, ty: tipY + 1.05, a: PI, tipY: tipY }; }

    function setStep(n) {
      if (n === stepOn) return;
      stepOn = n;
      stepEls.forEach(function (el, i) { el.classList.toggle('on', i === n); });
      var list = stepEls[0] && stepEls[0].parentNode;
      if (list && list.scrollWidth > list.clientWidth + 4 && stepEls[n]) list.scrollTo({ left: stepEls[n].offsetLeft - list.offsetLeft, behavior: 'smooth' });
      if (follow) view(STEP_VIEW[n]);
    }
    function setG(n) {
      gcLis.forEach(function (li, i) { li.classList.toggle('on', i === n); });
      var li = gcLis[n];
      if (li && gcEl) gcEl.scrollTop = Math.max(0, li.offsetTop - gcEl.offsetTop - gcEl.clientHeight / 2 + li.offsetHeight / 2);
    }
    function fillG() {
      if (!gcEl) return;
      gcEl.textContent = '';
      gcode(MAT[matIdx]).forEach(function (l) { var li = document.createElement('li'); li.textContent = l; gcEl.appendChild(li); });
      gcLis = PF.$$('li', gcEl);
      setG(SEG[segI][3]);
    }
    function updateCount() { if (partsEl) partsEl.textContent = count + (count === 1 ? ' part' : ' parts'); }

    function startSeg(i) {
      if (i === 0 && pose.a > 2 * PI - 0.01) pose.a -= 2 * PI;
      segI = i; segT = 0;
      var name = SEG[i][0];
      dur[3] = 2.6 * 0.12 / parseFloat(MAT[matIdx].F);
      route = null;
      if (name === 'feed') { xf0 = face; reload = barLen < MIN_LEN; reloaded = false; dur[0] = reload ? 3.4 : 1.5; route = makeRoute(pose, { tx: HOME_X, ty: SAFE, a: pose.a }); }
      else if (name === 'clamp') route = makeRoute(pose, { tx: HOME_X, ty: SAFE, a: pose.a });
      else if (name === 'toTurn') route = makeRoute(pose, poseTurn(0));
      else if (name === 'toDrill') route = makeRoute(pose, poseDrill(0));
      else if (name === 'toPart') route = makeRoute(pose, posePart(0));
      else if (name === 'eject') route = makeRoute(pose, { tx: HOME_X, ty: SAFE, a: 2 * PI });
      tool = name === 'toDrill' || name === 'drill' ? 2 : name === 'toPart' || name === 'part' ? 4 : 0;
      if (name === 'drill') depthMax = 0;
      setStep(SEG[i][2]);
      setG(SEG[i][3]);
    }
    function makePart(mi) {
      var g = new T.Group(), s = matSet(mi), Lp = STICK - (XP + PW / 2);
      var a = mesh(UC, s.stock, -Lp / 2 + (Lp - TL) / 2, 0, 0); a.scale.set(Lp - TL, R0, R0); g.add(a);
      var b2 = mesh(UC, s.turned, Lp / 2 - TL / 2, 0, 0); b2.scale.set(TL, R1, R1); g.add(b2);
      var c2 = new T.Mesh(DISC, M.bore); c2.scale.setScalar(DR); c2.position.x = Lp / 2 + 0.002; g.add(c2);
      return g;
    }
    function finishPart() {
      var g = makePart(matIdx);
      var x0 = (XP + PW / 2 + STICK) / 2;
      g.position.set(x0, AX, 0); root.add(g);
      var layer = drops.length % 3;
      drops.push({ g: g, t: 0, x0: x0, x1: 1.05 + (Math.random() - 0.5) * 0.25, y1: BTOP + 0.06 + R0 + layer * 0.36, z1: 0.76 + (Math.random() - 0.5) * 0.1, ry: (Math.random() - 0.5) * 0.25 });
      if (drops.length > 3) { var old = drops.shift(); root.remove(old.g); }
      count++; updateCount();
      face = XP - PW / 2; barLen -= STICK - face;
    }
    function endSeg(i) {
      var name = SEG[i][0];
      if (name === 'part') finishPart();
      if (name === 'feed') face = STICK;
    }
    function jumpStep(n) {
      if (n === 5 && face > STICK - 0.01) finishPart();
      if (n >= 1 && n <= 4 && face < STICK - 0.01) face = STICK;
      startSeg(FIRST[n]);
    }

    stepEls.forEach(function (el, i) {
      el.querySelector('button').addEventListener('click', function () { follow = true; view(STEP_VIEW[i]); jumpStep(i); });
    });
    orbit.on('drag', function () { follow = false; curView = ''; });
    if (pauseBtn) {
      var setPause = function (v) {
        paused = v;
        pauseBtn.setAttribute('aria-pressed', v ? 'true' : 'false');
        pauseBtn.querySelector('span').textContent = v ? (count || segT > 0 ? 'Resume' : 'Play') : 'Pause';
        var u = pauseBtn.querySelector('use'); if (u) u.setAttribute('href', v ? '#i-play' : '#i-pause');
      };
      pauseBtn.addEventListener('click', function () { setPause(!paused); });
      setPause(paused);
    }
    PF.$$('[data-mat]', panel).forEach(function (b2) {
      b2.addEventListener('click', function () {
        matIdx = +b2.getAttribute('data-mat'); ms = matSet(matIdx);
        PF.$$('[data-mat]', panel).forEach(function (x) { var on = x === b2; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        [barM, neckM, stockM, loadM].concat(magBars).forEach(function (m) { m.material = ms.stock; });
        turnM.material = ms.turned; chips.material = ms.chip;
        fillG();
      });
    });

    function drawScreen() {
      var c = scr.ctx, w = scr.w, h = scr.h, m = MAT[matIdx];
      c.fillStyle = '#0B1620'; c.fillRect(0, 0, w, h);
      c.fillStyle = paused ? '#F2B233' : '#43C58C'; c.fillRect(0, 0, w, 34);
      c.fillStyle = '#0B1620'; c.font = '700 18px Inter, sans-serif'; c.fillText(paused ? 'FEED HOLD' : 'AUTO  RUNNING', 12, 23);
      c.font = '500 17px JetBrains Mono, monospace'; c.fillStyle = '#E7EDF2';
      var rows = [['PROG', 'O1001'], ['MAT', m.n.toUpperCase().slice(0, 10)], ['S', Math.round(m.S * spin) + ' rpm'], ['F', m.F + ' mm/rev'], ['CHUCK', m.P + ' bar'], ['TOOL', 'T0' + (tool + 1)], ['PARTS', String(count)]];
      rows.forEach(function (r, i) { c.fillStyle = '#7E93A5'; c.fillText(r[0], 14, 58 + i * 26); c.fillStyle = '#E7EDF2'; c.fillText(r[1], 110, 58 + i * 26); });
      scr.tex.needsUpdate = true;
      var f = fscr.ctx;
      f.fillStyle = '#0B1620'; f.fillRect(0, 0, 256, 128);
      f.fillStyle = '#4FC9C2'; f.font = '700 18px Inter, sans-serif'; f.fillText('BAR FEEDER', 12, 26);
      f.font = '500 17px JetBrains Mono, monospace'; f.fillStyle = '#E7EDF2';
      f.fillText('BARS  ' + magCount, 12, 60);
      f.fillText(SEG[segI][0] === 'feed' ? (reload && segT < 2 ? 'LOADING' : 'PUSHING') : 'READY', 12, 92);
      f.fillStyle = '#7E93A5'; f.fillText(Math.round(barLen / MM) + ' mm', 150, 60);
      fscr.tex.needsUpdate = true;
    }

    var q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3(), nz = new T.Vector3(), tip = new T.Vector3(), hud = 0;
    function update(dt) {
      clock += dt;
      if (!paused) {
        segT += dt;
        var guard = 0;
        while (segT >= dur[segI] && guard++ < 4) { var over = segT - dur[segI], was = segI; endSeg(was); startSeg((was + 1) % SEG.length); segT = Math.min(over, 0.05); }
      }
      var name = SEG[segI][0], p = clamp(segT / dur[segI], 0, 1), cutting = false;
      var turnP = segI > 3 ? 1 : 0, partP = 0, drillVis = segI > 5, d = 0;
      if (route) evalRoute(route, p);
      if (name === 'turn') { var pt = poseTurn(p); pose.tx = pt.tx; pose.ty = pt.ty; pose.a = 0; turnP = clamp((STICK - pt.tx) / TL, 0, 1); cutting = pt.tx < STICK; }
      if (name === 'drill') { var pd = poseDrill(p); pose.tx = pd.tx; pose.ty = pd.ty; pose.a = PI / 2; d = pd.d; depthMax = Math.max(depthMax, d); drillVis = depthMax > 0.01; cutting = d > 0; }
      if (name === 'part') { var pp = posePart(p); pose.tx = pp.tx; pose.ty = pp.ty; pose.a = PI; partP = clamp((AX + R0 - pp.tipY) / R0, 0, 1); cutting = pp.tipY < AX + R0; }
      carrier.position.set(pose.tx, pose.ty, 0);
      saddle.position.x = pose.tx;
      disc.rotation.x = pose.a;

      // bar, feed and reload
      var machining = segI >= 1 && segI <= 7;
      barM.position.y = AX; loadM.visible = false;
      var xBack = face - barLen, pushX = xBack;
      magBars[0].visible = magCount >= 1; magBars[1].visible = magCount >= 2;
      if (name === 'feed') {
        if (!reload) { face = xf0 + (STICK - xf0) * ease(p); xBack = face - barLen; pushX = xBack; }
        else {
          var t = segT, back0 = xf0 - barLen;
          if (t < 2.0) {
            var k = ease(clamp(t / 1.0, 0, 1)), shift = back0 - PUSH_HOME;
            face = xf0 - shift * k; xBack = face - barLen; pushX = t < 1.0 ? xBack : PUSH_HOME - 0.02;
            if (t > 1.2) {
              var u = ease(clamp((t - 1.2) / 0.8, 0, 1));
              magBars[0].visible = false;
              loadM.visible = true; cylX(loadM, PUSH_HOME, PUSH_HOME + NEW_LEN, R0);
              loadM.position.z = magPos[0][0] * (1 - u); loadM.position.y = magPos[0][1] + (AX - magPos[0][1]) * u + Math.sin(u * PI) * 0.06;
              loadM.rotation.x = u * 4;
            }
          } else {
            if (!reloaded) { reloaded = true; barLen = NEW_LEN; magCount = magCount > 1 ? magCount - 1 : 6; }
            var f0 = PUSH_HOME + NEW_LEN;
            face = f0 + (STICK - f0) * ease(clamp((t - 2.0) / 1.4, 0, 1)); xBack = face - barLen; pushX = xBack;
          }
        }
      }
      if (machining) {
        cylX(barM, xBack, XP - PW / 2, R0);
        cylX(neckM, XP - PW / 2, XP + PW / 2, Math.max(0.004, R0 * (1 - partP)));
        var xs = STICK - TL * turnP;
        cylX(stockM, XP + PW / 2, xs, R0);
        cylX(turnM, xs, STICK, R1);
        bore.visible = drillVis;
      } else {
        cylX(barM, xBack, face, R0);
        if (name === 'feed' && reload && segT > 1.0 && segT < 2.0) {
          var fall = clamp((segT - 1.0) / 0.45, 0, 1);
          barM.position.y = AX - fall * fall * 0.7;
          if (fall >= 1) barM.visible = false;
        }
        neckM.visible = stockM.visible = turnM.visible = bore.visible = false;
      }
      pusher.position.x = pushX - 0.04;
      cylX(rod, FX0 + 0.05, pushX - 0.08, 0.05);

      // jaws and spindle
      var jt = name === 'feed' ? 1 : name === 'clamp' ? 1 - ease(p) : 0;
      jaw += (jt - jaw) * Math.min(1, dt * 12);
      jaws.forEach(function (jw) { jw.position.y = R0 + jaw * 0.14; });
      var st = paused ? 0 : (segI >= 2 && segI <= 7) || (segI === 1 && p > 0.5) ? 1 : 0;
      spin += (st - spin) * Math.min(1, dt * 2.5);
      chuck.rotation.x += spin * Math.min(28, MAT[matIdx].S / 60 * 2 * PI) * dt;

      // tool tip, chips, coolant
      var to = TIP[tool];
      tip.set(pose.tx + to[0], pose.ty + to[1], 0);
      if (name === 'drill') tip.set(STICK + 0.02, AX, 0);
      if (cutting && !paused) {
        emitAcc += dt * (lite ? 18 : 38);
        while (emitAcc >= 1) { emitAcc -= 1; emit(tip.x, tip.y + (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.06, name === 'drill' ? 1.2 : 0.7); }
      }
      var ct = !paused && (segI === 3 || segI === 5 || segI === 7) ? 1 : 0;
      cool += (ct - cool) * Math.min(1, dt * 6);
      if (cool > 0.02) {
        nz.set(pose.tx + 0.12, pose.ty - 0.48, 0.52);
        dir.copy(tip).sub(nz);
        var len = dir.length(); dir.normalize();
        stream.visible = true; stream.position.copy(nz); q.setFromUnitVectors(up, dir); stream.quaternion.copy(q);
        stream.scale.set(0.016 * cool, len, 0.016 * cool);
        M.coolant.opacity = 0.35 + 0.15 * Math.sin(clock * 40);
      } else stream.visible = false;
      for (var ci = 0; ci < NCH; ci++) {
        var ch = CH[ci];
        if (!ch.on) { dm.position.set(0, -10, 0); dm.scale.setScalar(0.0001); dm.updateMatrix(); chips.setMatrixAt(ci, dm.matrix); continue; }
        if (!ch.rest) {
          ch.v.y -= 7 * dt; ch.p.addScaledVector(ch.v, dt);
          ch.e.x += ch.w.x * dt; ch.e.y += ch.w.y * dt; ch.e.z += ch.w.z * dt;
          if (ch.p.y < BTOP + 0.03) { ch.p.y = BTOP + 0.03; ch.rest = true; }
        } else ch.life -= dt;
        if (ch.life <= 0) ch.on = false;
        dm.position.copy(ch.p); dm.rotation.copy(ch.e); dm.scale.setScalar(Math.min(1, ch.life) * (MAT[matIdx].n === 'Brass' ? 0.7 : 1)); dm.updateMatrix();
        chips.setMatrixAt(ci, dm.matrix);
      }
      chips.instanceMatrix.needsUpdate = true;

      // finished parts fall, slide down the chute and settle in the bin
      drops.forEach(function (dp) {
        if (dp.t > 1.2) return;
        dp.t += dt;
        var g = dp.g, tt = dp.t;
        if (tt < 0.32) { var u1 = tt / 0.32; g.position.set(dp.x0, AX - (AX - 1.45) * u1 * u1, 0.12 * u1); g.rotation.z = -0.1 * u1; }
        else {
          var u2 = 1 - Math.pow(1 - clamp((tt - 0.32) / 0.65, 0, 1), 3);
          g.position.set(dp.x0 + (dp.x1 - dp.x0) * u2, 1.45 + (dp.y1 - 1.45) * u2, 0.12 + (dp.z1 - 0.12) * u2);
          g.rotation.z = -0.1 * (1 - u2); g.rotation.y = dp.ry * u2; g.rotation.x += dt * 6 * (1 - u2);
        }
      });

      // lamps, HUD, screens
      lamps[0].emissiveIntensity = paused ? 0.05 : 1.4; lamps[1].emissiveIntensity = paused ? 1.4 * (0.6 + 0.4 * Math.sin(clock * 6)) : 0.05;
      hud += dt;
      if (hud > 0.1) {
        hud = 0;
        var tipX = pose.tx + to[0], tipY = pose.ty + to[1];
        if (dro.x) dro.x.textContent = ((tipY - AX) * 2 / MM).toFixed(3);
        if (dro.z) dro.z.textContent = ((tipX - STICK) / MM).toFixed(3);
        if (dro.s) dro.s.textContent = String(Math.round(MAT[matIdx].S * spin));
        if (dro.t) dro.t.textContent = '0' + (tool + 1);
        if (Math.floor(clock * 4) !== Math.floor((clock - 0.1) * 4)) drawScreen();
      }
    }

    function theme(th) {
      var dk = th === 'dark';
      // light: pastel sky floor, porcelain machine; dark: deep slate studio
      // pastel hex values are sRGB, so convert them; the dark values were tuned without conversion
      function set(m, d, l) { m.color.setHex(dk ? d : l); if (!dk) m.color.convertSRGBToLinear(); }
      set(M.floor, 0x161B27, 0xC6D3EA);
      set(M.paint, 0xC9D2DA, 0xE9ECF4);
      set(M.inner, 0x5B6670, 0x9EA9C0);
      set(M.accent, 0x4FC9B5, 0x5CC2A8);
      hemi.intensity = dk ? 0.42 : 0.4;
      sun.intensity = dk ? 1.4 : 1.1;
    }
    function fit(aspect) {
      VIEW.def.r = 11.5 * clamp(1.45 / aspect, 1, 1.35);
      VIEW.feed.r = 6.4 * clamp(1.45 / aspect, 1, 1.7);
      if (curView) orbit.set(VIEW[curView]);
    }
    orbit.set(VIEW.def, true);
    fillG(); startSeg(0); updateCount(); drawScreen();
    return {
      update: update, theme: theme, fit: fit,
      onPick: function (pk) { follow = false; view(pk.view); },
      onTap: function () { follow = false; view('def'); }
    };
  };
})();
