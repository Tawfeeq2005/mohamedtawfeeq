/* Bionic hand concept: a prosthetic hand and forearm housing that fits the parts of our EMG prototype
   (Arduino board, EMG sensor module, five micro servos pulling string tendons, two 9 V batteries).
   The muscle signal is simulated. Hold Flex (or Space): the EMG envelope rises past the threshold,
   the servos turn, the tendons pull and the fingers close in the chosen grip. Practice mode cues
   squeeze and relax like a first training session with a muscle-driven hand.
   Units: 1 = 1 cm. In the arm's own frame the hand points +Y, the palm faces +Z, the forearm runs down -Y. */
(function () {
  'use strict';
  var PF = window.PF;
  PF.Scenes = PF.Scenes || {};
  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  var L_ARM = 28, SOCK = -20, THR = 0.18, FULL = 0.7;
  function armR(y) { var t = clamp(-y / L_ARM, 0, 1), e = Math.pow(t, 0.85); return [3.6 + 1.5 * e, 2.7 + 1.9 * e]; }
  // finger order everywhere: thumb, index, middle, ring, little
  var GRIPS = { power: [0.86, 1, 1, 1, 1], pinch: [0.95, 0.66, 0.06, 0.05, 0.04], point: [0.9, 0.02, 1, 1, 1] };
  var GRIP_ORDER = ['power', 'pinch', 'point'];
  var NAMES = ['thumb', 'index', 'middle', 'ring', 'little'];

  PF.Scenes.bionic = function (ctx) {
    var T = ctx.T, K = ctx.K, scene = ctx.scene, orbit = ctx.orbit, stage = ctx.stage, D = document, W = window;
    var card = stage.closest('.bionic') || D.body;
    var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); };
    var hemi = new T.HemisphereLight(0xffffff, 0xa9b0c8, 0.55); scene.add(hemi);
    var key = new T.DirectionalLight(0xffffff, 1.3); key.position.set(-30, 50, 45); scene.add(key);
    var rimL = new T.DirectionalLight(0xd8f0ff, 0.85); rimL.position.set(45, 15, -40); scene.add(rimL);
    var fillL = new T.DirectionalLight(0xffeee4, 0.35); fillL.position.set(25, -30, 30); scene.add(fillL);
    var root = new T.Group(); scene.add(root);
    root.rotation.z = -0.95;   // lean the arm so the hand and the forearm both fit the frame

    /* ---------- materials ---------- */
    var see = [];   // [material, opacity when "See inside" is on]
    function shell(o, lo) { var m = new T.MeshStandardMaterial(Object.assign({ transparent: true, envMapIntensity: 0.6 }, o)); see.push([m, lo]); return m; }
    var carbon = K.canvasTex(T, 128, 128, function (c, w, h) {   // woven carbon look for the socket
      c.fillStyle = '#1d2025'; c.fillRect(0, 0, w, h);
      var s = 16;
      for (var y = 0; y < h; y += s) for (var x = 0; x < w; x += s) {
        var v = (Math.floor(x / s) + Math.floor(y / s)) % 2;
        var g = v ? c.createLinearGradient(x, y, x + s, y + s * 0.3) : c.createLinearGradient(x, y, x + s * 0.3, y + s);
        g.addColorStop(0, '#191b20'); g.addColorStop(0.5, '#41454e'); g.addColorStop(1, '#191b20');
        c.fillStyle = g; c.fillRect(x + 0.5, y + 0.5, s - 1, s - 1);
      }
    });
    carbon.tex.wrapS = carbon.tex.wrapT = T.RepeatWrapping; carbon.tex.repeat.set(9, 2.4);
    var pcbTex = K.canvasTex(T, 256, 330, function (c, w, h) {   // generic blue microcontroller board, no brand marks
      c.fillStyle = '#1c66ad'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(120,180,240,.35)'; c.lineWidth = 2;
      for (var i = 0; i < 26; i++) { var x = 20 + (i * 37) % 210, y = 30 + (i * 53) % 260; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30, y); c.lineTo(x + 44, y + 14); c.lineTo(x + 44, y + 50); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2;
      c.strokeRect(222, 40, 22, 190); c.strokeRect(12, 70, 22, 190); c.strokeRect(120, 120, 60, 120);
      c.fillStyle = '#e8c56a';
      for (var k = 0; k < 18; k++) { c.beginPath(); c.arc(233, 48 + k * 10.3, 3, 0, 7); c.fill(); c.beginPath(); c.arc(23, 78 + k * 10.3, 3, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(255,255,255,.9)'; [[22, 22], [234, 300], [22, 300]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.stroke(); });
    });
    pcbTex.tex.repeat.set(1 / 5.33, 1 / 6.86); pcbTex.tex.offset.set(0.5, 0.5);
    var M = {
      shell: shell({ color: lin(0xF1F2F5), roughness: 0.4 }, 0.1),
      palm: shell({ color: lin(0xF1F2F5), roughness: 0.4 }, 0.16),
      finger: shell({ color: lin(0xF1F2F5), roughness: 0.4 }, 0.45),
      pad: shell({ color: lin(0x4B515B), roughness: 0.88, envMapIntensity: 0.25 }, 0.45),
      accent: shell({ color: lin(0x7DCBB7), roughness: 0.38 }, 0.16),
      wrist: shell({ color: lin(0x2C3038), roughness: 0.4, metalness: 0.35 }, 0.18),
      carbon: shell({ map: carbon.tex, roughness: 0.3, metalness: 0.25, envMapIntensity: 1, side: T.DoubleSide }, 0.12),
      liner: shell({ color: lin(0x3B4048), roughness: 0.92, envMapIntensity: 0.2, side: T.BackSide }, 0.14),
      strap: shell({ color: lin(0x2F333A), roughness: 0.95, envMapIntensity: 0.15 }, 0.12),
      joint: new T.MeshStandardMaterial({ color: lin(0x2C3038), roughness: 0.42, metalness: 0.35 }),
      metal: new T.MeshStandardMaterial({ color: lin(0xC3C8CF), roughness: 0.24, metalness: 1 }),
      brass: new T.MeshStandardMaterial({ color: lin(0xD6B25E), roughness: 0.3, metalness: 1 }),
      servo: new T.MeshStandardMaterial({ color: lin(0x2F6FD6), roughness: 0.32 }),
      horn: new T.MeshStandardMaterial({ color: lin(0xF4F4F2), roughness: 0.5 }),
      pcb: new T.MeshStandardMaterial({ map: pcbTex.tex, roughness: 0.55 }),
      red: new T.MeshStandardMaterial({ color: lin(0xC8322E), roughness: 0.5 }),
      black: new T.MeshStandardMaterial({ color: lin(0x1E2024), roughness: 0.55 }),
      gold: new T.MeshStandardMaterial({ color: lin(0xE2BD62), roughness: 0.22, metalness: 1 }),
      chassis: new T.MeshStandardMaterial({ color: lin(0x9AA2AD), roughness: 0.5, metalness: 0.6 }),
      tube: new T.MeshStandardMaterial({ color: lin(0xF6F6F2), roughness: 0.4 }),
      tendon: new T.MeshStandardMaterial({ color: lin(0xF0C43A), roughness: 0.55, emissive: lin(0x3a2c00) }),
      led: new T.MeshStandardMaterial({ color: lin(0x9ADFCB), emissive: lin(0x34C6A0), emissiveIntensity: 0.3, roughness: 0.3 }),
      pot: new T.MeshStandardMaterial({ color: lin(0x2C64D6), roughness: 0.4 })
    };
    var wmats = {};
    function wireMat(col) { return wmats[col] || (wmats[col] = new T.MeshStandardMaterial({ color: lin(col), roughness: 0.55 })); }

    /* ---------- helpers ---------- */
    var shellPicks = [];
    function mesh(geo, mat, parent, x, y, z, label) {
      var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); (parent || root).add(m);
      if (label) { m.userData.pick = { label: label }; ctx.pickables.push(m); if (see.some(function (s) { return s[0] === mat; })) shellPicks.push(m); }
      return m;
    }
    function rbox(w, h, d, r) { return K.rbox(T, w, h, d, r); }
    function V(a) { return new T.Vector3(a[0], a[1], a[2]); }
    function wire(pts, r, col, parent) {
      var c = new T.CatmullRomCurve3(pts.map(V));
      return mesh(new T.TubeGeometry(c, Math.max(16, pts.length * 10), r, 6, false), wireMat(col), parent);
    }
    function ovalTube(y0, y1, prof, segY, segR, grow) {   // elliptical shell along Y, outward facing
      var pos = [], uv = [], idx = [], g = grow || 0;
      for (var j = 0; j <= segY; j++) {
        var v = j / segY, y = y0 + (y1 - y0) * v, r = prof(y);
        for (var i = 0; i <= segR; i++) {
          var a = -PI / 2 + i / segR * PI * 2;
          pos.push((r[0] + g) * Math.cos(a), y, (r[1] + g) * Math.sin(a)); uv.push(i / segR, v);
        }
      }
      for (j = 0; j < segY; j++) for (var i2 = 0; i2 < segR; i2++) {
        var a0 = j * (segR + 1) + i2, b0 = a0 + segR + 1;
        idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    }
    function ovalRing(y, thick, mat, grow, label) {
      var r = armR(y), avg = (r[0] + r[1]) / 2 + (grow || 0), g = new T.TorusGeometry(1, thick / avg, 10, 72);
      g.rotateX(PI / 2);
      var m = mesh(g, mat, root, 0, y, 0, label); m.scale.set(r[0] + (grow || 0), avg, r[1] + (grow || 0));
      return m;
    }

    /* ---------- forearm housing and socket ---------- */
    mesh(ovalTube(0.15, SOCK, armR, 30, 64), M.shell, root, 0, 0, 0, 'Forearm housing (concept)');
    mesh(ovalTube(SOCK, -L_ARM, armR, 10, 64), M.carbon, root, 0, 0, 0, 'Socket (concept)');
    mesh(ovalTube(SOCK - 0.6, -L_ARM, function (y) { var r = armR(y); return [r[0] * 0.93, r[1] * 0.92]; }, 8, 56), M.liner, root, 0, 0, 0);
    ovalRing(SOCK, 0.12, M.accent, 0.02);
    ovalRing(-L_ARM, 0.34, M.liner, -0.2, 'Soft liner edge');
    mesh(ovalTube(-24.6, -26.1, armR, 2, 64, 0.1), M.strap, root, 0, 0, 0, 'Strap');
    var bk = mesh(rbox(0.5, 1.7, 1.0, 0.1), M.metal, root, armR(-25.35)[0] + 0.2, -25.35, 0);
    bk.userData.pick = { label: 'Strap buckle' };
    // charging port and a status light on the side
    var portY = -8.5, pr0 = armR(portY);
    var port = mesh(rbox(0.3, 1.2, 0.6, 0.12), M.black, root, pr0[0] - 0.08, portY, 0, 'Charging port (concept)');
    // wrist: rotator ring, metal band and an LED ring that glows with the muscle signal
    var wristR = [3.48, 2.62];
    var wg = new T.CylinderGeometry(1, 1, 1.25, 56, 1, false); wg.scale(wristR[0], 1, wristR[1]);
    mesh(wg, M.wrist, root, 0, 0.75, 0, 'Wrist rotator (concept)');
    var mb = new T.TorusGeometry(1, 0.05, 8, 64); mb.rotateX(PI / 2);
    var band = mesh(mb, M.metal, root, 0, 0.18, 0); band.scale.set(wristR[0] + 0.06, 1, wristR[1] + 0.06);
    var lg = new T.TorusGeometry(1, 0.045, 8, 72); lg.rotateX(PI / 2);
    var led = mesh(lg, M.led, root, 0, -0.3, 0); led.scale.set(armR(-0.3)[0] + 0.03, 1, armR(-0.3)[1] + 0.03);
    led.userData.pick = { label: 'Status light: glows with the muscle signal' }; ctx.pickables.push(led);

    /* ---------- inside the forearm ---------- */
    mesh(rbox(5.0, 15.2, 0.2, 0.08), M.chassis, root, 0, -12.3, -1.2, 'Mounting plate');
    mesh(rbox(5.6, 0.3, 1.2, 0.1), M.joint, root, 0, 0.3, 1.0, 'Tendon guide plate');
    // five micro servos side by side, each with a round pulley that winds its tendon
    var SX = [-2.48, -1.24, 0, 1.24, 2.48], SY = -3.0;
    var pulleys = SX.map(function (x, i) {
      var g = new T.Group(); g.position.set(x, SY, 0); root.add(g);
      mesh(rbox(1.18, 2.22, 2.27, 0.08), M.servo, g, 0, 0, 0, 'Micro servo: ' + NAMES[i]);
      mesh(rbox(1.18, 3.22, 0.22, 0.04), M.servo, g, 0, 0, 0.55);
      var boss = mesh(new T.CylinderGeometry(0.36, 0.36, 0.3, 20), M.servo, g, 0, 0.55, 1.26); boss.rotation.x = PI / 2;
      var p = new T.Group(); p.position.set(0, 0.55, 1.47); g.add(p);
      var disc = mesh(new T.CylinderGeometry(0.55, 0.55, 0.14, 28), M.horn, p); disc.rotation.x = PI / 2;
      mesh(new T.BoxGeometry(0.12, 0.44, 0.04), M.joint, p, 0, 0.24, 0.08);
      var sc = mesh(new T.CylinderGeometry(0.1, 0.1, 0.06, 10), M.metal, p, 0, 0, 0.1); sc.rotation.x = PI / 2;
      // brown, red and orange leads to the board
      [0x6B3E26, 0xD23B2E, 0xF08A24].forEach(function (col, k) {
        var dx = (k - 1) * 0.12, ex = -1.9 + i * 0.95 + dx;
        wire([[x + dx, SY - 1.1, 0.3], [x + dx, SY - 1.8, 1.0], [x * 0.9 + dx, -6.0, 1.25], [ex, -9.6, 1.3], [ex, -10.9, 1.55]], 0.045, col);
      });
      return p;
    });
    // two 9 V batteries
    [-1.42, 1.42].forEach(function (x, i) {
      var g = new T.Group(); g.position.set(x, -7.6, -0.2); root.add(g);
      mesh(rbox(2.65, 4.85, 1.75, 0.12), M.black, g, 0, 0, 0, '9 V battery');
      mesh(rbox(2.7, 1.3, 1.8, 0.1), M.gold, g, 0, 0.9, 0);
      var t1 = mesh(new T.CylinderGeometry(0.32, 0.32, 0.3, 6), M.metal, g, -0.6, -2.55, 0);
      var t2 = mesh(new T.CylinderGeometry(0.28, 0.28, 0.3, 20), M.metal, g, 0.6, -2.55, 0);
      mesh(rbox(2.2, 0.45, 1.2, 0.1), M.black, g, 0, -2.85, 0);
      wire([[x + 0.3, -10.4, -0.1], [2.6 + i * 0.2, -11.6, 0.3], [3.0, -15.4, 0.8], [1.9, -17.1, 1.3]], 0.05, i ? 0x24262A : 0xD23B2E);
    });
    // microcontroller board on standoffs
    var ard = new T.Group(); ard.position.set(0, -14.03, 0.6); root.add(ard);
    mesh(rbox(5.33, 6.86, 0.16, 0.22), M.pcb, ard, 0, 0, 0, 'Arduino board: reads the sensor, drives the servos');
    mesh(rbox(1.2, 1.6, 1.1, 0.06), M.metal, ard, -1.5, -2.75, 0.63);
    mesh(rbox(0.9, 1.4, 1.1, 0.1), M.black, ard, 1.6, -2.8, 0.63);
    mesh(rbox(0.75, 3.5, 0.35, 0.04), M.black, ard, 0.75, 0.9, 0.26);
    mesh(rbox(1.0, 3.4, 0.1, 0.02), M.chassis, ard, 0.75, 0.9, 0.12);
    mesh(rbox(0.26, 4.2, 0.85, 0.03), M.black, ard, 2.38, 0.4, 0.5);
    mesh(rbox(0.26, 4.6, 0.85, 0.03), M.black, ard, -2.38, 0.6, 0.5);
    [[0.15, -2.55], [-0.45, -2.55]].forEach(function (p) { var c = mesh(new T.CylinderGeometry(0.28, 0.28, 0.6, 16), M.metal, ard, p[0], p[1], 0.38); c.rotation.x = PI / 2; });
    mesh(new T.BoxGeometry(0.4, 0.4, 0.2), M.black, ard, -1.9, 2.6, 0.16);
    var pwrLed = mesh(new T.BoxGeometry(0.18, 0.1, 0.1), M.led, ard, -0.9, 2.7, 0.13);
    [[-2.3, -3.0], [2.3, -3.0], [-2.3, 3.0], [2.3, 3.0]].forEach(function (p) { var s = mesh(new T.CylinderGeometry(0.14, 0.14, 1.6, 10), M.brass, ard, p[0], p[1], -0.88); s.rotation.x = PI / 2; });
    // bulkhead between the electronics bay and the socket, with the EMG module bolted to it
    var bh = new T.CircleGeometry(1, 56); bh.rotateX(-PI / 2);
    var bulk = mesh(bh, new T.MeshStandardMaterial({ color: lin(0x353A42), roughness: 0.6, side: T.DoubleSide }), root, 0, SOCK, 0, 'Bulkhead');
    bulk.scale.set(armR(SOCK)[0] - 0.05, 1, armR(SOCK)[1] - 0.05);
    var emg = new T.Group(); emg.position.set(0.2, SOCK + 0.12, 0.7); emg.rotation.x = -PI / 2; root.add(emg);
    mesh(rbox(2.6, 2.6, 0.12, 0.2), M.red, emg, 0, 0, 0.06, 'EMG sensor module: turns the muscle signal into a voltage');
    mesh(new T.BoxGeometry(0.7, 0.7, 0.18), M.black, emg, -0.4, 0.3, 0.2);
    var pot = mesh(new T.CylinderGeometry(0.3, 0.3, 0.25, 18), M.pot, emg, 0.65, 0.55, 0.25); pot.rotation.x = PI / 2;
    mesh(new T.BoxGeometry(0.85, 0.26, 0.6), M.black, emg, 0, -0.9, 0.4);
    wire([[0.3, SOCK + 0.7, 1.2], [0.0, -18.6, 1.6], [-1.4, -17.6, 1.7], [-2.38, -16.6, 1.6]], 0.045, 0xD23B2E);
    wire([[0.2, SOCK + 0.7, 1.05], [-0.1, -18.6, 1.45], [-1.5, -17.7, 1.55], [-2.38, -16.2, 1.5]], 0.045, 0x24262A);
    wire([[0.1, SOCK + 0.7, 0.9], [-0.2, -18.6, 1.3], [-1.6, -17.8, 1.4], [-2.38, -15.8, 1.4]], 0.045, 0xE8C02A);
    // skin electrodes built into the socket liner, two over the forearm muscle and one reference
    var ELs = [[-1.3, 1], [1.3, 1], [0, -1]], up = new T.Vector3(0, 1, 0);
    ELs.forEach(function (e, i) {
      var y = -24.2, r = armR(y), rx = r[0] * 0.93, rz = r[1] * 0.92, z = e[1] * (rz * Math.sqrt(1 - (e[0] / rx) * (e[0] / rx)) - 0.12);
      var g = new T.Group(); g.position.set(e[0], y, z); root.add(g);
      g.quaternion.setFromUnitVectors(up, new T.Vector3(-e[0] * 0.15, 0, -e[1]).normalize());
      mesh(new T.CylinderGeometry(0.72, 0.72, 0.16, 24), M.black, g, 0, 0, 0, i < 2 ? 'Skin electrode over the forearm muscle' : 'Reference electrode');
      var dome = mesh(new T.SphereGeometry(0.46, 20, 10, 0, PI * 2, 0, PI / 2), M.gold, g, 0, 0.08, 0);
      dome.scale.y = 0.55;
      wire([[e[0], y, z - e[1] * 0.25], [e[0] * 0.9, -22.2, z * 0.9 - e[1] * 0.3], [0.2 + e[0] * 0.3, SOCK - 0.3, 0.7 * e[1]], [0.2 + e[0] * 0.25, SOCK + 0.05, 0.55]], 0.04, 0x8A9099);
    });

    /* ---------- palm ---------- */
    var palmG = new T.Group(); palmG.position.set(0, 1.3, 0); root.add(palmG);
    var pg = rbox(8.0, 9.2, 3.0, 1.05);
    (function () {
      var p = pg.attributes.position;
      for (var i = 0; i < p.count; i++) { var t = (p.getY(i) + 4.6) / 9.2; p.setX(i, p.getX(i) * (0.85 + 0.15 * sm(0, 0.7, t))); p.setZ(i, p.getZ(i) * (1 - 0.12 * t)); }
      pg.computeVertexNormals();
    })();
    mesh(pg, M.palm, palmG, 0, 4.6, 0, 'Palm shell (concept)');
    var thenar = mesh(new T.SphereGeometry(1, 28, 18), M.palm, palmG, -2.6, 2.5, 0.35, 'Palm shell (concept)'); thenar.scale.set(1.9, 2.9, 1.5);
    var hyp = mesh(new T.SphereGeometry(1, 24, 16), M.palm, palmG, 2.75, 3.4, 0.15); hyp.scale.set(1.3, 2.8, 1.3);
    mesh(rbox(6.4, 3.4, 0.5, 0.24), M.pad, palmG, 0.35, 7.3, 1.28, 'Grip pad');
    var tp = mesh(new T.SphereGeometry(1, 24, 14), M.pad, palmG, -2.55, 2.6, 1.42); tp.scale.set(1.45, 2.3, 0.55);
    mesh(rbox(5.8, 5.6, 0.36, 0.3), M.accent, palmG, 0.25, 5.3, -1.33, 'Back cover (concept)');
    [[-2.3, 7.6], [2.7, 7.6], [-2.3, 3.0], [2.7, 3.0]].forEach(function (p) { var s = mesh(new T.CylinderGeometry(0.13, 0.13, 0.1, 12), M.metal, palmG, p[0], p[1], -1.52); s.rotation.x = PI / 2; });

    /* ---------- fingers ---------- */
    function joint(w, parent) {
      var a = mesh(new T.CylinderGeometry(w * 0.31, w * 0.31, w * 1.04, 18), M.joint, parent); a.rotation.z = PI / 2;
      var c = mesh(new T.CylinderGeometry(w * 0.18, w * 0.18, w * 1.12, 12), M.metal, parent); c.rotation.z = PI / 2;
    }
    function phalanx(w, len, parent, tip, label) {
      var r = w / 2, d = 0.8;
      var m = mesh(new T.CapsuleGeometry(r, Math.max(0.05, len - 1.4 * r), 6, 18), M.finger, parent, 0, len / 2, 0, label);
      m.scale.set(tip ? 0.94 : 1, 1, d);
      var pad = mesh(new T.CapsuleGeometry(r * 0.72, Math.max(0.05, len * 0.62 - r * 0.6), 4, 12), M.pad, parent, 0, len / 2 + (tip ? 0.1 : 0), r * d * 0.75);
      pad.scale.set(tip ? 0.9 : 1, 1, 0.42);
      return m;
    }
    var FING = [
      { n: 'Index', x: -2.85, y: 8.75, w: 1.74, L: [3.9, 2.35, 2.0], tz: 0.06 },
      { n: 'Middle', x: -0.95, y: 9.0, w: 1.8, L: [4.3, 2.75, 2.1], tz: 0.0 },
      { n: 'Ring', x: 0.95, y: 8.85, w: 1.72, L: [4.0, 2.55, 2.0], tz: -0.05 },
      { n: 'Little', x: 2.8, y: 8.3, w: 1.52, L: [3.25, 1.95, 1.8], tz: -0.12 }
    ];
    function buildDigit(base, L, ws, label) {
      var segs = [], anchors = [], par = base;
      for (var s = 0; s < 3; s++) {
        var g = new T.Group(); if (s) g.position.y = L[s - 1]; par.add(g);
        phalanx(ws[s], L[s], g, s === 2, label);
        joint(ws[s], g);
        segs.push(g); par = g;
        [0.3, 0.8].forEach(function (u) { var a = new T.Object3D(); a.position.set(0, L[s] * u, ws[s] * 0.5 * 0.8 * 0.5); g.add(a); anchors.push(a); });
      }
      return { segs: segs, anchors: anchors };
    }
    var digits = [];
    // thumb: base joint on the palm, then an abduction, a flex and a roll so it can oppose the fingers
    var tb = new T.Group(); tb.position.set(-3.1, 2.0, 0.9); palmG.add(tb);
    var tAbd = new T.Group(); tb.add(tAbd);
    var tFlex = new T.Group(); tAbd.add(tFlex);
    var tRoll = new T.Group(); tFlex.add(tRoll);
    digits.push(buildDigit(tRoll, [3.0, 2.7, 2.35], [2.0, 1.86, 1.72], 'Thumb'));
    FING.forEach(function (f) {
      var base = new T.Group(); base.position.set(f.x, f.y, 0.1); base.rotation.z = f.tz; palmG.add(base);
      digits.push(buildDigit(base, f.L, [f.w, f.w * 0.93, f.w * 0.86], f.n + ' finger'));
    });

    /* ---------- guide tubes and tendons ---------- */
    function P(x, y, z) { return new T.Vector3(x, y, z); }
    var routes = [[P(SX[0], SY + 1.1, 1.47), P(-1.9, -0.4, 1.2), P(-2.1, 2.3, 1.0), P(-2.9, 3.3, 1.15)]];
    FING.forEach(function (f, k) {
      var x = f.x, px = x * 0.55, s = SX[k + 1];
      routes.push([P(s, SY + 1.1, 1.47), P(s * 0.72, -0.4, 1.2), P(px, 2.4, 1.0), P(x * 0.85, 6.6, 1.05), P(x, 1.3 + f.y - 0.5, 0.95)]);
      var tube = new T.CatmullRomCurve3([P(px, 2.2, 1.0), P(x * 0.85, 6.6, 1.05), P(x, 1.3 + f.y - 0.8, 0.95)]);
      mesh(new T.TubeGeometry(tube, 24, 0.17, 8, false), M.tube, root, 0, 0, 0, 'Guide tube for the ' + f.n.toLowerCase() + ' tendon');
    });
    var segGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true), tA = new T.Vector3();
    var tendons = routes.map(function (st, i) {
      var an = digits[i].anchors, n = st.length + an.length, pts = [], segs = [];
      for (var k = 0; k < n; k++) pts.push(new T.Vector3());
      for (k = 0; k < n - 1; k++) { var m = new T.Mesh(segGeo, M.tendon); root.add(m); segs.push(m); }
      segs[Math.floor(st.length / 2)].userData.pick = { label: 'String tendon: ' + NAMES[i] }; ctx.pickables.push(segs[Math.floor(st.length / 2)]);
      return { st: st, an: an, pts: pts, segs: segs };
    });
    function updTendons() {
      root.updateMatrixWorld(true);
      tendons.forEach(function (td) {
        var k = 0, i;
        for (i = 0; i < td.st.length; i++) td.pts[k++].copy(td.st[i]);
        for (i = 0; i < td.an.length; i++) { td.an[i].getWorldPosition(td.pts[k]); root.worldToLocal(td.pts[k]); k++; }
        for (i = 0; i < td.segs.length; i++) {
          var a = td.pts[i], b = td.pts[i + 1], m = td.segs[i];
          tA.subVectors(b, a); var len = tA.length() || 0.001;
          m.position.copy(a).addScaledVector(tA, 0.5);
          m.scale.set(0.055, len, 0.055);
          m.quaternion.setFromUnitVectors(up, tA.divideScalar(len));
        }
      });
    }

    /* ---------- pose ---------- */
    function pose(i, f) {
      var s = digits[i].segs;
      if (i === 0) {
        tAbd.rotation.z = 0.85 - 0.62 * f; tFlex.rotation.x = 0.2 + 0.62 * f; tRoll.rotation.y = 0.3 + 0.75 * f;
        s[0].rotation.x = 0; s[1].rotation.x = 0.12 + 0.55 * f; s[2].rotation.x = 0.1 + 0.75 * f;
        return;
      }
      var g = 0.07 + 0.93 * f;
      s[0].rotation.x = 1.38 * g; s[1].rotation.x = 1.62 * g; s[2].rotation.x = 1.05 * g;
    }

    /* ---------- live controls ---------- */
    var $ = function (sel) { return card.querySelector(sel); };
    var flexBtn = $('[data-bh-flex]'), pracBtn = $('[data-bh-practice]'), xBtn = $('[data-bh-xray]'), coach = $('[data-bh-coach]'), levelEl = $('[data-bh-level]');
    var gripBtns = [].slice.call(card.querySelectorAll('[data-bh-grip]')), bars = [].slice.call(card.querySelectorAll('[data-bh-s]'));
    var trace = $('[data-bh-trace]'), tctx = trace ? trace.getContext('2d') : null, TW = 0, TH = 0, DPR = 1;
    var live = $('.bh-live') || card, hoverLive = false, lastFrame = 0;
    var grip = 'power', flexing = false, auto = !PF.reduced, autoT = 0, autoIdx = 0, pulse = 0, pr = null;
    var pos = [0, 0, 0, 0, 0], shownPos = [-1, -1, -1, -1, -1], shownLevel = -1, act = 0;
    var N = 320, raw = new Float32Array(N), envB = new Float32Array(N), head = 0, sig = { drive: 0, env: 0.04 };
    function setFlex(v) { flexing = v; if (flexBtn) { flexBtn.classList.toggle('on', v); flexBtn.setAttribute('aria-pressed', v ? 'true' : 'false'); } }
    function user() { auto = false; }
    function setGrip(g, fromUser) {
      grip = g;
      gripBtns.forEach(function (b) { var on = b.getAttribute('data-bh-grip') === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (fromUser) { user(); if (!flexing && !pr) pulse = 1.6; }
    }
    gripBtns.forEach(function (b) { b.addEventListener('click', function () { setGrip(b.getAttribute('data-bh-grip'), true); }); });
    if (flexBtn) {
      flexBtn.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); user(); setFlex(true); try { flexBtn.setPointerCapture(e.pointerId); } catch (er) {} });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { flexBtn.addEventListener(ev, function () { setFlex(false); }); });
      flexBtn.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { user(); setFlex(true); } } });
      flexBtn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlex(false); } });
      flexBtn.addEventListener('click', function (e) { e.preventDefault(); });
      flexBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    live.addEventListener('pointerenter', function () { hoverLive = true; });
    live.addEventListener('pointerleave', function () { hoverLive = false; });
    // Space flexes while the pointer is on the demo or practice is running (and the demo is on screen)
    W.addEventListener('keydown', function (e) {
      if (e.key !== ' ' || e.target === flexBtn || e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, button, a, summary, [contenteditable]')) return;
      if (!(hoverLive || pr) || performance.now() - lastFrame > 400 || D.querySelector('dialog[open]')) return;
      e.preventDefault(); if (!e.repeat) { user(); setFlex(true); }
    }, true);
    W.addEventListener('keyup', function (e) { if (e.key === ' ' && flexing && e.target !== flexBtn) { e.preventDefault(); setFlex(false); } }, true);
    W.addEventListener('blur', function () { setFlex(false); });

    var xr = 0, xrGoal = 0;
    var VIEWS = { hand: { t: [0.4, 6.5, 0], r: 44, th: 0.38, ph: 1.2 }, inside: { t: [0, -9.5, 0], r: 56, th: 0.55, ph: 1.12 } }, cur = VIEWS.hand, HR = 1;
    function view(v, instant) {
      cur = v; root.updateMatrixWorld(true);
      var w = root.localToWorld(new T.Vector3(v.t[0], v.t[1], v.t[2]));
      orbit.set({ target: [w.x, w.y, w.z], r: v.r * HR, th: v.th, ph: v.ph }, instant);
    }
    if (xBtn) xBtn.addEventListener('click', function () {
      xrGoal = xrGoal ? 0 : 1;
      xBtn.setAttribute('aria-pressed', xrGoal ? 'true' : 'false');
      var s = xBtn.querySelector('span'); if (s) s.textContent = xrGoal ? 'Hide inside' : 'See inside';
      // see-through shells stop catching the pointer, so the parts inside get the hover labels
      shellPicks.forEach(function (m) { var i = ctx.pickables.indexOf(m); if (xrGoal && i >= 0) ctx.pickables.splice(i, 1); else if (!xrGoal && i < 0) ctx.pickables.push(m); });
      view(xrGoal ? VIEWS.inside : VIEWS.hand);
    });

    /* ---------- practice: squeeze and relax on cue ---------- */
    var said = '';
    function say(txt, phase) { if (!coach) return; if (txt !== said) { coach.textContent = txt; said = txt; } coach.setAttribute('data-phase', phase || ''); }
    function startPractice() {
      user(); pr = { phase: 'ready', t: 0, rep: 1, ok: 0, rel: 0, good: 0, hit: false };
      if (coach) coach.hidden = false;
      if (pracBtn) { pracBtn.setAttribute('aria-pressed', 'true'); var s = pracBtn.querySelector('span'); if (s) s.textContent = 'Stop practice'; }
    }
    function stopPractice() {
      pr = null; said = '';
      if (coach) coach.hidden = true;
      if (pracBtn) { pracBtn.setAttribute('aria-pressed', 'false'); var s = pracBtn.querySelector('span'); if (s) s.textContent = 'Practice'; }
    }
    if (pracBtn) pracBtn.addEventListener('click', function () { if (pr) stopPractice(); else startPractice(); });
    function practice(dt) {
      pr.t += dt;
      var go = function (ph) { pr.phase = ph; pr.t = 0; pr.ok = 0; pr.rel = 0; };
      if (pr.phase === 'ready') { say('Get ready. Squeeze when it says squeeze.', 'ready'); if (pr.t > 2) go('squeeze'); }
      else if (pr.phase === 'squeeze') {
        say('Rep ' + pr.rep + ' of 5: squeeze and hold', 'squeeze');
        if (act > 0.6) pr.ok += dt;
        if (pr.t > 2.8) { pr.hit = pr.ok > 0.8; go('relax'); }
      } else if (pr.phase === 'relax') {
        say((pr.hit ? 'Good hold. ' : 'Hold it a little longer next time. ') + 'Now relax', 'relax');
        if (act < 0.08) pr.rel += dt;
        if (pr.t > 2.4) {
          if (pr.hit && pr.rel > 0.8) pr.good++;
          if (pr.rep >= 5) go('done'); else { pr.rep++; go('squeeze'); }
        }
      } else if (pr.phase === 'done') {
        say('Done: ' + pr.good + ' of 5 clean reps. ' + (pr.good >= 4 ? 'Steady control.' : 'Try again for a steadier hold.'), 'done');
        if (pr.t > 5) stopPractice();
      }
    }

    /* ---------- simulated EMG: noise burst, rectified and smoothed into an envelope ---------- */
    function gauss() { var u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * PI * v); }
    function emgStep(dt, on, t) {
      var want = on ? 0.8 + 0.1 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1) : 0;
      sig.drive += (want - sig.drive) * (1 - Math.exp(-dt * (want > sig.drive ? 8 : 5)));
      var n = Math.max(1, Math.round(dt * 480));
      for (var i = 0; i < n; i++) {
        var s = gauss() * (0.04 + sig.drive) * 0.42;
        sig.env += (Math.abs(s) * 2.95 - sig.env) * 0.018;
        raw[head] = s; envB[head] = sig.env; head = (head + 1) % N;
      }
    }
    function sizeTrace() {
      if (!trace) return;
      var r = trace.getBoundingClientRect(); DPR = Math.min(2, W.devicePixelRatio || 1);
      TW = Math.max(1, Math.round(r.width * DPR)); TH = Math.max(1, Math.round(r.height * DPR));
      trace.width = TW; trace.height = TH;
    }
    function drawTrace() {
      if (!tctx || TW < 2) return;
      var c = tctx, w = TW, h = TH, dk = ctx.isDark(), base = h - 2 * DPR, span = h - 6 * DPR;
      c.clearRect(0, 0, w, h);
      if (pr && pr.phase === 'squeeze') { c.fillStyle = dk ? 'rgba(154,223,203,.14)' : 'rgba(52,128,111,.12)'; c.fillRect(0, 0, w, base - 0.6 * span); }
      c.lineWidth = DPR; c.strokeStyle = dk ? 'rgba(186,192,206,.5)' : 'rgba(71,81,101,.42)';
      c.beginPath();
      for (var i = 0; i < N; i++) { var k = (head + i) % N, x = i / (N - 1) * w, y = h * 0.5 - raw[k] * h * 0.9; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      c.setLineDash([3 * DPR, 3 * DPR]); c.strokeStyle = dk ? 'rgba(255,138,128,.7)' : 'rgba(200,69,59,.65)';
      c.beginPath(); c.moveTo(0, base - THR * span); c.lineTo(w, base - THR * span); c.stroke(); c.setLineDash([]);
      c.lineWidth = 2 * DPR; c.strokeStyle = dk ? '#9ADFCB' : '#34806F';
      c.beginPath();
      for (i = 0; i < N; i++) { k = (head + i) % N; x = i / (N - 1) * w; y = base - clamp(envB[k], 0, 1) * span; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }

    /* ---------- frame ---------- */
    var xrShown = -1;
    function update(dt, t) {
      lastFrame = performance.now();
      // the demo runs by itself until someone touches it, showing each grip in turn
      var autoOn = false;
      if (auto) {
        autoT += dt;
        if (autoT > 4.8) { autoT = 0; autoIdx = (autoIdx + 1) % GRIP_ORDER.length; setGrip(GRIP_ORDER[autoIdx], false); }
        autoOn = autoT > 1.6 && autoT < 3.9;
      }
      if (pulse > 0) pulse -= dt;
      if (pr) practice(dt);
      emgStep(dt, flexing || pulse > 0 || autoOn, t);
      act = clamp((sig.env - THR) / (FULL - THR), 0, 1);
      var g = GRIPS[grip];
      for (var i = 0; i < 5; i++) {
        var want = g[i] * act, d = want - pos[i], vmax = 3.2 * dt;   // micro servos are quick, but not instant
        pos[i] += clamp(d, -vmax, vmax);
        pose(i, pos[i]);
        pulleys[i].rotation.z = -pos[i] * 2.6;
        if (bars[i] && Math.abs(pos[i] - shownPos[i]) > 0.004) { bars[i].style.setProperty('--v', pos[i].toFixed(3)); shownPos[i] = pos[i]; }
      }
      M.led.emissiveIntensity = 0.25 + act * 2.2;
      var lv = Math.round(clamp(sig.env, 0, 1) * 100);
      if (levelEl && lv !== shownLevel) { levelEl.textContent = lv + '%'; shownLevel = lv; }
      xr += (xrGoal - xr) * (1 - Math.exp(-dt * 5));
      if (Math.abs(xr - xrShown) > 0.002) {
        xrShown = xr;
        see.forEach(function (s) { s[0].opacity = 1 + (s[1] - 1) * xr; s[0].depthWrite = xr < 0.4; });
      }
      updTendons();   // the strings follow the fingers every frame, so they never stick out of a bent finger
      drawTrace();
    }
    function theme(mode) { hemi.intensity = mode === 'dark' ? 0.45 : 0.6; }

    orbit.minPh = 0.25; orbit.maxPh = 2.3; orbit.auto = 0;
    for (var i0 = 0; i0 < 5; i0++) pose(i0, 0);
    updTendons();
    view(VIEWS.hand, true);
    sizeTrace();
    if (W.ResizeObserver && trace) new ResizeObserver(sizeTrace).observe(trace);
    return {
      update: update, theme: theme,
      fit: function (aspect) { HR = clamp(1.25 / aspect, 1, 1.8); orbit.gr = cur.r * HR; }
    };
  };
})();
