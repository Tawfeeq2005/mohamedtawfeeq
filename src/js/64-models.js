/* Clay-style 3D models (soft pastel, rounded, matte with a light clear coat), shared by the hero and the section icons.
   Each builder returns a THREE.Group centred on the origin, about 1.5 units across. */
(function () {
  'use strict';
  var PF = window.PF;
  var C = PF.CLAY = {
    rose: 0xEC8398, peach: 0xF39E7C, mint: 0x63C9A9, lilac: 0x9F8BE8, sky: 0x7FAFEC, butter: 0xF0C552,
    white: 0xF7F8FC, slate: 0x3C4659, steel: 0xC9CFD8, wood: 0xF1D6AE, screen: 0x2A3350
  };
  var cache = {};

  function clay(T, col, o) {
    o = o || {};
    var key = col + '|' + JSON.stringify(o);
    if (cache[key]) return cache[key];
    // hex colours are sRGB; convert so the renderer's sRGB output shows them as picked (not bleached)
    var p = { color: new T.Color(col).convertSRGBToLinear(), roughness: o.r != null ? o.r : 0.48, metalness: o.m || 0, envMapIntensity: o.env != null ? o.env : 0.5 };
    if (o.vc) p.vertexColors = true;
    if (o.side) p.side = o.side;
    var m;
    if (PF.lite) m = new T.MeshStandardMaterial(p);
    else { p.clearcoat = o.cc != null ? o.cc : 0.3; p.clearcoatRoughness = 0.35; m = new T.MeshPhysicalMaterial(p); }
    return (cache[key] = m);
  }
  function mesh(T, g, m) { return new T.Mesh(g, m); }
  function seg() { return PF.lite ? 0.6 : 1; }

  var M = PF.Models = {};

  M.heart = function (T) {
    var s = new T.Shape(), x = 0, y = 0;
    s.moveTo(x + 5, y + 5);
    s.bezierCurveTo(x + 5, y + 5, x + 4, y, x, y);
    s.bezierCurveTo(x - 6, y, x - 6, y + 7, x - 6, y + 7);
    s.bezierCurveTo(x - 6, y + 11, x - 3, y + 15.4, x + 5, y + 19);
    s.bezierCurveTo(x + 12, y + 15.4, x + 16, y + 11, x + 16, y + 7);
    s.bezierCurveTo(x + 16, y + 7, x + 16, y, x + 10, y);
    s.bezierCurveTo(x + 7, y, x + 5, y + 5, x + 5, y + 5);
    var g = new T.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelThickness: 3.2, bevelSize: 2.6, bevelSegments: Math.round(8 * seg()), curveSegments: Math.round(28 * seg()) });
    g.center(); g.rotateZ(Math.PI); g.scale(0.062, 0.062, 0.062); g.computeVertexNormals();
    var grp = new T.Group();
    grp.add(mesh(T, g, clay(T, C.rose, { cc: 0.45 })));
    // a small soft highlight bead, like a sculpted heart
    var b = mesh(T, new T.SphereGeometry(0.11, 16, 12), clay(T, 0xF8B9C6, { cc: 0.6 }));
    b.position.set(-0.34, 0.3, 0.34); b.scale.set(1, 0.7, 0.5); grp.add(b);
    return grp;
  };

  M.capsule = function (T) {
    var g = new T.CapsuleGeometry(0.3, 0.78, Math.round(10 * seg()), Math.round(28 * seg()));
    var pos = g.attributes.position, cols = [], a = new T.Color(C.lilac).convertSRGBToLinear(), w = new T.Color(C.white).convertSRGBToLinear();
    for (var i = 0; i < pos.count; i++) { var c = pos.getY(i) > 0 ? a : w; cols.push(c.r, c.g, c.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    var grp = new T.Group();
    grp.add(mesh(T, g, clay(T, 0xffffff, { vc: true, cc: 0.6, r: 0.35 })));
    var ring = mesh(T, new T.TorusGeometry(0.302, 0.014, 8, 48), clay(T, 0x7E6CCB));
    ring.rotation.x = Math.PI / 2; grp.add(ring);
    grp.rotation.z = -0.7;
    return grp;
  };

  M.dna = function (T) {
    var N = 11, R = 0.42, step = 0.2, grp = new T.Group();
    var sg = new T.SphereGeometry(0.1, 16, 12), cg = new T.CylinderGeometry(0.028, 0.028, 1, 8);
    var A = new T.InstancedMesh(sg, clay(T, C.mint), N), B = new T.InstancedMesh(sg, clay(T, C.sky), N), Rg = new T.InstancedMesh(cg, clay(T, C.white), N);
    var m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3(), one = new T.Vector3(1, 1, 1);
    for (var i = 0; i < N; i++) {
      var a = i * 0.62, y = (i - (N - 1) / 2) * step;
      var p1 = new T.Vector3(Math.cos(a) * R, y, Math.sin(a) * R), p2 = p1.clone().multiply(new T.Vector3(-1, 1, -1));
      m4.makeTranslation(p1.x, p1.y, p1.z); A.setMatrixAt(i, m4);
      m4.makeTranslation(p2.x, p2.y, p2.z); B.setMatrixAt(i, m4);
      dir.subVectors(p2, p1).normalize(); q.setFromUnitVectors(up, dir);
      m4.compose(new T.Vector3(0, y, 0), q, new T.Vector3(1, R * 2, 1)); Rg.setMatrixAt(i, m4);
    }
    grp.add(A, B, Rg);
    // the two backbones
    [0, Math.PI].forEach(function (off, k) {
      var pts = [];
      for (var j = 0; j <= 40; j++) { var t = j / 40, aa = t * (N - 1) * 0.62 + off; pts.push(new T.Vector3(Math.cos(aa) * R, (t - 0.5) * (N - 1) * step, Math.sin(aa) * R)); }
      grp.add(mesh(T, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.035, 8), clay(T, k ? 0x6A9FE3 : 0x4FBE9C)));
    });
    grp.scale.setScalar(0.78); grp.rotation.z = 0.35;
    return grp;
  };

  M.gear = function (T, col) {
    var teeth = 10, r0 = 0.6, r1 = 0.78, s = new T.Shape();
    for (var i = 0; i < teeth; i++) {
      var a = i / teeth * Math.PI * 2, da = Math.PI * 2 / teeth;
      var pts = [[r0, a], [r1, a + da * 0.16], [r1, a + da * 0.4], [r0, a + da * 0.56]];
      pts.forEach(function (p, k) { var X = Math.cos(p[1]) * p[0], Y = Math.sin(p[1]) * p[0]; if (i === 0 && k === 0) s.moveTo(X, Y); else s.lineTo(X, Y); });
    }
    s.closePath();
    var h = new T.Path(); h.absarc(0, 0, 0.24, 0, Math.PI * 2, true); s.holes.push(h);
    var g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 3, curveSegments: Math.round(24 * seg()) });
    g.center(); g.computeVertexNormals();
    var grp = new T.Group(), body = mesh(T, g, clay(T, col || C.butter, { cc: 0.35 }));
    grp.add(body);
    var hub = mesh(T, new T.TorusGeometry(0.3, 0.05, 10, 40), clay(T, 0xDDAE3C));
    hub.position.z = 0.17; grp.add(hub);
    grp.userData.spinner = body;
    return grp;
  };

  M.chest = function (T) {
    var grp = new T.Group();
    var prof = [[0, 0], [0.5, 0], [0.57, 0.025], [0.61, 0.09], [0.61, 0.2], [0.55, 0.26], [0.32, 0.3], [0.17, 0.38], [0.12, 0.5], [0, 0.5]]
      .map(function (p) { return new T.Vector2(p[0], p[1]); });
    var body = mesh(T, new T.LatheGeometry(prof, Math.round(48 * seg())), clay(T, C.sky, { cc: 0.5 }));
    grp.add(body);
    var mem = mesh(T, new T.CircleGeometry(0.5, 48), clay(T, C.white, { r: 0.6 }));
    mem.rotation.x = Math.PI / 2; mem.position.y = -0.002; grp.add(mem);
    var ring = mesh(T, new T.TorusGeometry(0.585, 0.03, 10, 56), clay(T, C.steel, { m: 0.6, r: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; grp.add(ring);
    var stem = new T.CatmullRomCurve3([new T.Vector3(0, 0.45, 0), new T.Vector3(0, 0.72, 0.05), new T.Vector3(0.05, 0.95, 0.3), new T.Vector3(0.1, 1.05, 0.62)]);
    grp.add(mesh(T, new T.TubeGeometry(stem, 30, 0.06, 10), clay(T, C.steel, { m: 0.6, r: 0.3 })));
    var tubeC = new T.CatmullRomCurve3([new T.Vector3(0.1, 1.05, 0.62), new T.Vector3(0.16, 1.1, 0.95), new T.Vector3(0.3, 1.0, 1.2)]);
    grp.add(mesh(T, new T.TubeGeometry(tubeC, 20, 0.085, 10), clay(T, C.lilac)));
    var g2 = new T.Group(); g2.add(grp);
    grp.position.y = -0.4; grp.rotation.x = -Math.PI / 2 + 0.35;
    return g2;
  };

  M.cross = function (T) {
    var K = PF.K, grp = new T.Group(), m = clay(T, C.mint, { cc: 0.4 });
    var a = mesh(T, K.rbox(T, 0.42, 1.22, 0.42, 0.15, 4), m), b = mesh(T, K.rbox(T, 1.22, 0.42, 0.42, 0.15, 4), m);
    grp.add(a, b);
    return grp;
  };

  M.monitor = function (T) {
    var K = PF.K, grp = new T.Group();
    grp.add(mesh(T, K.rbox(T, 1.5, 1.04, 0.22, 0.1, 4), clay(T, C.white)));
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
    var c = cv.getContext('2d');
    c.fillStyle = '#2A3350'; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = '#8EF0CF'; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath();
    var pts = [[0, 92], [60, 92], [74, 80], [86, 92], [100, 92], [110, 30], [124, 128], [136, 92], [168, 92], [184, 74], [200, 92], [256, 92]];
    pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke();
    c.fillStyle = '#F7B596'; c.fillRect(196, 18, 40, 14);
    var tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
    var scr = mesh(T, new T.PlaneGeometry(1.28, 0.8), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    scr.position.z = 0.112; grp.add(scr);
    var neck = mesh(T, new T.CylinderGeometry(0.07, 0.09, 0.34, 16), clay(T, C.lilac));
    neck.position.y = -0.66; grp.add(neck);
    var base = mesh(T, K.rbox(T, 0.7, 0.1, 0.36, 0.05), clay(T, C.lilac));
    base.position.y = -0.84; grp.add(base);
    grp.position.y = 0.12;
    var g2 = new T.Group(); g2.add(grp); return g2;
  };

  M.chip = function (T) {
    var K = PF.K, grp = new T.Group();
    grp.add(mesh(T, K.rbox(T, 1.06, 0.2, 1.06, 0.06), clay(T, C.slate, { r: 0.55 })));
    var die = mesh(T, K.rbox(T, 0.5, 0.06, 0.5, 0.025), clay(T, C.lilac));
    die.position.y = 0.12; grp.add(die);
    var dot = mesh(T, new T.CylinderGeometry(0.05, 0.05, 0.02, 16), clay(T, C.mint));
    dot.position.set(-0.36, 0.11, -0.36); grp.add(dot);
    var pinG = new T.BoxGeometry(0.07, 0.05, 0.22), pins = new T.InstancedMesh(pinG, clay(T, C.steel, { m: 0.7, r: 0.3 }), 24), m4 = new T.Matrix4(), q = new T.Quaternion(), n = 0;
    for (var side = 0; side < 4; side++) {
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), side * Math.PI / 2);
      for (var i = 0; i < 6; i++) {
        var p = new T.Vector3(-0.375 + i * 0.15, -0.02, 0.6).applyQuaternion(q);
        m4.compose(p, q, new T.Vector3(1, 1, 1)); pins.setMatrixAt(n++, m4);
      }
    }
    grp.add(pins);
    grp.rotation.x = 0.62;
    var g2 = new T.Group(); g2.add(grp); return g2;
  };

  M.medal = function (T) {
    var grp = new T.Group();
    var disc = mesh(T, new T.CylinderGeometry(0.46, 0.46, 0.12, Math.round(48 * seg())), clay(T, C.butter, { m: 0.25, r: 0.35, cc: 0.6 }));
    disc.rotation.x = Math.PI / 2; disc.position.y = -0.28; grp.add(disc);
    var rim = mesh(T, new T.TorusGeometry(0.46, 0.04, 10, 56), clay(T, 0xD9A938, { m: 0.3, r: 0.3 }));
    rim.position.y = -0.28; grp.add(rim);
    var st = new T.Shape();
    for (var i = 0; i < 10; i++) { var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.12 : 0.27; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    var star = mesh(T, new T.ExtrudeGeometry(st, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 }), clay(T, C.white));
    star.position.set(0, -0.28, 0.06); grp.add(star);
    var K = PF.K;
    var r1 = mesh(T, K.rbox(T, 0.26, 0.72, 0.04, 0.02), clay(T, C.rose)); r1.position.set(-0.15, 0.32, -0.05); r1.rotation.z = 0.32; grp.add(r1);
    var r2 = mesh(T, K.rbox(T, 0.26, 0.72, 0.04, 0.02), clay(T, C.lilac)); r2.position.set(0.15, 0.32, -0.08); r2.rotation.z = -0.32; grp.add(r2);
    return grp;
  };

  M.pencil = function (T) {
    var grp = new T.Group();
    var body = mesh(T, new T.CylinderGeometry(0.15, 0.15, 1.1, 6), clay(T, C.peach)); grp.add(body);
    var fer = mesh(T, new T.CylinderGeometry(0.152, 0.152, 0.16, 20), clay(T, C.steel, { m: 0.6, r: 0.3 })); fer.position.y = 0.63; grp.add(fer);
    var er = mesh(T, new T.CylinderGeometry(0.15, 0.15, 0.16, 20), clay(T, C.rose)); er.position.y = 0.79; grp.add(er);
    var cap = mesh(T, new T.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), clay(T, C.rose)); cap.position.y = 0.87; grp.add(cap);
    var tip = mesh(T, new T.ConeGeometry(0.15, 0.32, 6), clay(T, C.wood)); tip.rotation.x = Math.PI; tip.position.y = -0.71; grp.add(tip);
    var lead = mesh(T, new T.ConeGeometry(0.05, 0.11, 12), clay(T, C.slate)); lead.rotation.x = Math.PI; lead.position.y = -0.83; grp.add(lead);
    grp.rotation.z = -0.75;
    var g2 = new T.Group(); g2.add(grp); return g2;
  };

  M.paper = function (T) {
    var grp = new T.Group();
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 180;
    var c = cv.getContext('2d');
    c.fillStyle = '#FBF8F1'; c.fillRect(0, 0, 256, 180);
    c.fillStyle = '#3C4659'; c.fillRect(18, 16, 220, 18);
    c.fillStyle = '#B6A5EF'; c.fillRect(18, 46, 100, 62);
    c.fillStyle = '#AEB5C4';
    for (var i = 0; i < 9; i++) { c.fillRect(132, 48 + i * 7, 106, 3); }
    for (var j = 0; j < 7; j++) { c.fillRect(18, 118 + j * 8, 220, 3); }
    var tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
    var mat = clay(T, 0xffffff, { r: 0.7, cc: 0 }), front = new T.MeshStandardMaterial({ map: tex, roughness: 0.7, envMapIntensity: 0.6 });
    var g = new T.BoxGeometry(1.36, 0.96, 0.03);
    var pageMats = [mat, mat, mat, mat, front, mat];
    var a = new T.Mesh(g, pageMats); a.rotation.y = 0.12; grp.add(a);
    var b = new T.Mesh(g, mat); b.position.set(0.05, -0.04, -0.05); b.rotation.set(0, 0.12, -0.05); grp.add(b);
    var fold = mesh(T, new T.CylinderGeometry(0.03, 0.03, 0.96, 10), clay(T, 0xEDE8DC)); fold.position.set(-0.68, 0, -0.02); grp.add(fold);
    var g2 = new T.Group(); g2.add(grp); g2.rotation.set(-0.25, 0.3, 0.08); return g2;
  };

  M.plane = function (T) {
    var nose = [0, 0, 0.95], lt = [-0.78, 0.06, -0.62], rt = [0.78, 0.06, -0.62], bt = [0, 0.04, -0.5], kl = [0, -0.26, -0.5];
    var tris = [nose, lt, bt, nose, bt, rt, nose, bt, kl, nose, kl, bt];
    var pos = [];
    tris.forEach(function (v) { pos.push(v[0], v[1], v[2]); });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    var grp = new T.Group();
    grp.add(new T.Mesh(g, clay(T, C.white, { side: T.DoubleSide, r: 0.6, cc: 0 })));
    var edge = new T.LineSegments(new T.EdgesGeometry(g, 20), new T.LineBasicMaterial({ color: 0x9CC2F2 }));
    grp.add(edge);
    grp.rotation.set(0.35, -0.6, 0.1);
    var g2 = new T.Group(); g2.add(grp); return g2;
  };
})();
