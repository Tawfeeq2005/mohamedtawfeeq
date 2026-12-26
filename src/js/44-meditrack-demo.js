/* MediTrack live demo (sub-page #demos): a small hospital that runs only in the browser.
   Same rules as the prototype: the earliest of three dates is the deadline, six levels, five roles,
   a daily check at 7 am and a 4-hour escalation. All machines, people and dates are invented. Nothing is saved or sent. */
(function () {
  'use strict';
  var PF = window.PF, D = document, root = D.querySelector('[data-mt-demo]');
  if (!root) return;

  /* ---------- sample hospital ---------- */
  var MS = 86400000;
  function day(s) { var a = s.split('-'); return Date.UTC(+a[0], a[1] - 1, +a[2]) / MS; }
  var START = day('2026-12-26'), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmt(n) { var x = new Date(n * MS); return x.getUTCDate() + ' ' + MON[x.getUTCMonth()] + ' ' + x.getUTCFullYear(); }
  function clock(h) { var t = ((h % 24) + 24) % 24; return (t % 12 || 12) + ':00 ' + (t < 12 ? 'am' : 'pm'); }
  function stamp(h) { return fmt(Math.floor(h / 24)).replace(/ \d{4}$/, '') + ', ' + clock(h); }
  // code, kind, ward, critical
  var MACHINES = [
    ['VENT-01', 'Ventilator', 'ICU', 1], ['VENT-02', 'Ventilator', 'ICU', 1], ['VENT-03', 'Ventilator', 'ICU', 1],
    ['MON-01', 'Patient monitor', 'ICU', 1], ['SYR-01', 'Syringe pump', 'ICU', 1], ['ABG-01', 'Blood gas analyser', 'ICU lab', 1],
    ['INC-01', 'Infant incubator', 'NICU', 1], ['ANA-01', 'Anaesthesia machine', 'Operation theatre 1', 1], ['AED-01', 'AED', 'Main lobby', 1],
    ['DIA-01', 'Dialysis machine', 'Dialysis unit', 1], ['XR-01', 'X-ray unit', 'Radiology', 0], ['AUT-01', 'Autoclave', 'CSSD', 0],
    ['MON-05', 'Patient monitor', 'General ward', 0], ['OXY-02', 'Oxygen concentrator', 'General ward', 0]
  ].map(function (m) { return { id: m[0], kind: m[1], ward: m[2], crit: !!m[3] }; });
  // machine, part, task, interval in days, use limit, unit, use per day, last done, printed expiry, spare ready, delivery days
  var PARTS = [
    ['MON-05', 'Battery', 'Performance check', 60, 0, '', 0, '2026-10-20', '', 1, 0],
    ['VENT-03', 'General service', 'Service', 365, 5000, 'hours', 10, '2025-12-20', '', 1, 0],
    ['INC-01', 'Air intake microfilter', 'Replace', 90, 0, '', 0, '2026-10-01', '', 1, 5],
    ['VENT-01', 'Oxygen cell', 'Replace', 365, 5000, 'hours', 20, '2026-05-01', '', 1, 10],
    ['ABG-01', 'Sensor cartridge', 'Replace', 21, 0, '', 0, '2026-12-12', '', 0, 3],
    ['AED-01', 'Pads', 'Replace', 0, 0, '', 0, '2025-01-14', '2027-01-10', 0, 14],
    ['DIA-01', 'Dialysis fluid filter', 'Replace', 90, 100, 'cycles', 1, '2026-10-22', '', 0, 20],
    ['XR-01', 'Quality test', 'Test', 730, 0, '', 0, '2025-01-05', '', 1, 0],
    ['AUT-01', 'Air filter', 'Replace', 180, 1000, 'cycles', 4, '2026-07-19', '', 1, 7],
    ['MON-01', 'CO2 module', 'Calibrate', 365, 0, '', 0, '2026-02-01', '', 1, 0],
    ['ANA-01', 'Flow and pressure sensors', 'Accuracy check', 365, 0, '', 0, '2026-02-05', '', 1, 0],
    ['OXY-02', 'Intake filter', 'Inspect and replace', 365, 0, '', 0, '2026-01-20', '', 1, 6],
    ['VENT-02', 'Battery', 'Run-time check', 0, 0, '', 0, '2026-06-02', '', 1, 0],
    ['VENT-02', 'General service', 'Service', 365, 5000, 'hours', 12, '2026-08-10', '', 1, 0],
    ['INC-01', 'Weighing scale', 'Calibrate', 182, 0, '', 0, '2026-09-13', '', 1, 0],
    ['SYR-01', 'Drive and pressure sensor', 'Safety check', 730, 0, '', 0, '2025-06-10', '', 1, 0],
    ['AUT-01', 'Door gasket', 'Check', 365, 0, '', 0, '2026-06-30', '', 1, 0],
    ['MON-05', 'Electrical safety', 'Test', 730, 0, '', 0, '2025-03-03', '', 1, 0],
    ['ANA-01', 'Service kit', 'Replace', 365, 0, '', 0, '2026-09-01', '', 1, 12],
    ['AED-01', 'Battery', 'Replace', 1460, 0, '', 0, '2024-11-01', '', 1, 10]
  ];
  var ROLES = { manager: ['Manager', 'Meena R'], supervisor: ['Supervisor', 'Latha N'], engineer: ['Engineer', 'Kumar S'], store: ['Store', 'Ravi P'], nurse: ['Nurse', 'Asha K'] };
  var LV = {
    overdue: { t: 'Overdue', told: ['manager', 'supervisor', 'engineer'], every: 1 },
    urgent: { t: 'Urgent', told: ['supervisor', 'engineer'], every: 1 },
    order: { t: 'Order now', told: ['store', 'engineer'], every: 3 },
    soon: { t: 'Soon', told: ['engineer'], every: 7 },
    nodate: { t: 'No date', told: ['engineer'], every: 7 },
    ok: { t: 'OK', told: [], every: 0 }
  };
  var ORDER = ['overdue', 'urgent', 'order', 'soon', 'nodate', 'ok'];
  var SEES = { manager: ['overdue'], supervisor: ['overdue', 'urgent'], engineer: ['overdue', 'urgent', 'order', 'soon', 'nodate'], store: ['order'], nurse: [] };
  var CAN = {
    accept: ['manager', 'supervisor', 'engineer'], work: ['manager', 'engineer'], fault: ['manager', 'engineer'],
    spare: ['manager', 'engineer', 'store'], overview: ['manager', 'supervisor'], limits: ['manager']
  };
  var PROBLEMS = ['Alarm will not stop', 'Leak or low flow', 'Does not switch on', 'Strange reading', 'Visible damage'];
  var CHECKS = ['power', 'cables', 'battery', 'accessories'];
  var S;
  function can(a) { return CAN[a].indexOf(S.role) > -1; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function by(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function days(n) { n = Math.abs(n); return n + (n === 1 ? ' day' : ' days'); }
  function names(roles) { return roles.map(function (r) { return ROLES[r][0].toLowerCase(); }).join(', ').replace(/, ([^,]*)$/, ' and $1'); }

  function reset() {
    S = {
      role: 'engineer', view: 'alerts', h: START * 24 + 7, sel: null, form: '', filter: '', week: -1, msg: '',
      lim: { un: 7, uc: 14, sn: 30, sc: 45, extra: 7, esc: 4 }, alerts: {}, notes: [], seen: {}, faults: [], hist: {}, n: 0,
      parts: PARTS.map(function (p, i) {
        return { id: 'p' + i, m: p[0], part: p[1], task: p[2], every: p[3], limit: p[4], unit: p[5], per: p[6], last: p[7] ? day(p[7]) : null, exp: p[8] ? day(p[8]) : null, spare: !!p[9], ordered: null, del: p[10] };
      }),
      draft: { patient: '', m: '', problem: '', checks: [] }
    };
    check();
    S.h += 2;
    addFault('OXY-02', 'Leak or low flow', false, ['power'], 'nurse');
  }

  /* ---------- the deadline rule ---------- */
  function status(p) {
    var t = Math.floor(S.h / 24), m = by(MACHINES, p.m), r = { time: null, use: null, exp: p.exp, due: null, left: null, level: 'nodate', by: '' };
    var useDays = p.limit && p.per ? Math.floor(p.limit / p.per) : 0;
    if (p.last !== null && p.every) r.time = p.last + p.every;
    if (p.last !== null && useDays) r.use = p.last + useDays;
    ['time', 'use', 'exp'].forEach(function (k) { if (r[k] !== null && (r.due === null || r[k] < r.due)) { r.due = r[k]; r.by = k; } });
    if (r.due === null) return r;
    r.left = r.due - t;
    // short intervals: Urgent is at most the last quarter, Soon at most the last half
    var span = Math.min(p.every || Infinity, useDays || Infinity);
    var urgent = Math.min(m.crit ? S.lim.uc : S.lim.un, Math.floor(span / 4)), soon = Math.min(m.crit ? S.lim.sc : S.lim.sn, Math.floor(span / 2));
    r.level = r.left < 0 ? 'overdue' : r.left <= urgent ? 'urgent' : (!p.spare && p.ordered === null && r.left <= p.del + S.lim.extra) ? 'order' : r.left <= soon ? 'soon' : 'ok';
    r.used = p.last !== null && r.due > p.last ? Math.max(0, Math.min(1, (t - p.last) / (r.due - p.last))) : null;
    return r;
  }
  function leftText(st) { return st.left === null ? 'No date' : st.left < 0 ? days(st.left) + ' late' : days(st.left) + ' left'; }
  function note(roles, level, title, text, sel) { S.notes.unshift({ id: ++S.n, h: S.h, roles: roles, level: level, title: title, text: text, sel: sel }); }

  /* ---------- timed jobs: the daily check and the escalation ---------- */
  function check() {
    var t = Math.floor(S.h / 24);
    S.parts.forEach(function (p) {
      var st = status(p), a = S.alerts[p.id];
      if (st.level === 'ok') { delete S.alerts[p.id]; return; }
      var fresh = !a || a.level !== st.level;
      if (fresh) a = S.alerts[p.id] = { level: st.level, since: S.h, sent: t, acc: null, esc: null };
      if (fresh || t - a.sent >= LV[st.level].every) {
        a.sent = t;
        note(LV[st.level].told, st.level, p.part + ', ' + p.m, LV[st.level].t + (st.due === null ? '. The source gives no interval.' : '. ' + p.task + ' by ' + fmt(st.due) + '.'), { t: 'part', id: p.id });
      }
    });
  }
  function escalate() {
    var both = ['manager', 'supervisor'];
    S.parts.forEach(function (p) {
      var a = S.alerts[p.id];
      if (!a || a.acc || a.esc || (a.level !== 'overdue' && a.level !== 'urgent') || !by(MACHINES, p.m).crit || S.h - a.since < S.lim.esc) return;
      a.esc = S.h; note(both, a.level, p.part + ', ' + p.m, 'Nobody accepted this alert in ' + S.lim.esc + ' hours.', { t: 'part', id: p.id });
    });
    S.faults.forEach(function (f) {
      if (f.done || f.acc || f.esc || !(f.patient || by(MACHINES, f.m).crit) || S.h - f.h < S.lim.esc) return;
      f.esc = S.h; note(both, 'urgent', f.problem + ', ' + f.m, 'Nobody accepted this fault in ' + S.lim.esc + ' hours.', { t: 'fault', id: f.id });
    });
  }
  function advance(hours) {
    var before = S.n;
    for (var i = 0; i < hours; i++) { S.h++; if (S.h % 24 === 7) check(); escalate(); }
    var n = S.n - before;
    S.msg = 'It is now ' + stamp(S.h) + '. ' + (n ? n + (n === 1 ? ' new notice' : ' new notices') + ' went out.' : 'No new notices.');
  }
  function addFault(m, problem, patient, checks, role) {
    var f = { id: 'f' + (++S.n), m: m, problem: problem, patient: patient, checks: checks, h: S.h, by: ROLES[role][1], acc: null, done: null, what: '' };
    S.faults.unshift(f);
    note(patient ? ['manager', 'supervisor', 'engineer'] : ['supervisor', 'engineer'], 'urgent', problem + ', ' + m, 'Fault reported. Do not use until tested.' + (patient ? ' A patient was connected.' : ''), { t: 'fault', id: f.id });
    return f;
  }
  function openFaults() { return S.faults.filter(function (f) { return !f.done; }); }
  function down(id) { return openFaults().some(function (f) { return f.m === id; }); }
  function unread(role) { return S.notes.filter(function (n) { return n.roles.indexOf(role) > -1 && n.id > (S.seen[role] || 0); }).length; }

  /* ---------- views ---------- */
  function key(k) { return ' data-k="' + k + '"'; }
  function btn(act, val, label, cls, extra) { return '<button type="button" class="mtd-b ' + (cls || '') + '" data-a="' + act + '" data-v="' + val + '"' + key(act + val) + (extra || '') + '>' + label + '</button>'; }
  function partRow(p) {
    var st = status(p), m = by(MACHINES, p.m), on = S.sel && S.sel.id === p.id, a = S.alerts[p.id];
    return '<li><button type="button" class="mtd-row' + (on ? ' on' : '') + '" data-a="sel" data-v="part:' + p.id + '"' + key('row' + p.id) + '><span class="mtd-lv lv-' + st.level + '"><b>' + (st.left === null ? '?' : Math.abs(st.left)) + '</b><i>' +
      (st.left === null ? 'no date' : (Math.abs(st.left) === 1 ? 'day ' : 'days ') + (st.left < 0 ? 'late' : 'left')) + '</i></span><span class="mtd-tx"><b>' + esc(p.part) + '</b><span>' + p.m + ', ' + m.ward + (m.crit ? ', critical' : '') + '</span><span>' + LV[st.level].t +
      (st.due === null ? '. No interval in the source' : '. ' + p.task + ' by ' + fmt(st.due)) + (a && a.acc ? '. Accepted by ' + a.acc : '') + '</span>' +
      (st.used === null || st.used === undefined ? '' : '<span class="mtd-use" aria-hidden="true"><i style="width:' + Math.round(st.used * 100) + '%"></i></span>') + '</span></button></li>';
  }
  function faultRow(f) {
    var on = S.sel && S.sel.id === f.id;
    return '<li><button type="button" class="mtd-row' + (on ? ' on' : '') + '" data-a="sel" data-v="fault:' + f.id + '"' + key('row' + f.id) + '><span class="mtd-lv lv-overdue"><b>!</b><i>' + (f.acc ? 'accepted' : 'new fault') + '</i></span><span class="mtd-tx"><b>' + esc(f.problem) + '</b><span>' + f.m + ', ' + by(MACHINES, f.m).ward + ', ' + stamp(f.h) +
      '</span><span>Do not use until tested' + (f.patient ? '. A patient was connected' : '') + (f.acc ? '. Accepted by ' + f.acc : '') + '</span></span></button></li>';
  }
  var HINT = {
    manager: 'The manager sees the whole hospital. Red numbers are new notices.', supervisor: 'The supervisor sees what is overdue and urgent, and can accept alerts.',
    engineer: 'The engineer sees every level and records the work.', store: 'The store sees only the parts to order.', nurse: 'The nurse reports faults and reads the machines.'
  };
  var HEAD = { manager: 'Overdue in the hospital', supervisor: 'Alerts for the supervisor', engineer: 'Work for the engineer', store: 'Parts to order', nurse: 'Open faults' };
  function alertsView() {
    var lv = SEES[S.role], list = S.parts.map(function (p) { return { p: p, s: status(p) }; }).filter(function (x) { return lv.indexOf(x.s.level) > -1; });
    var tiles = lv.map(function (l) {
      var n = list.filter(function (x) { return x.s.level === l; }).length;
      return '<button type="button" class="mtd-tile lv-' + l + '" data-a="filter" data-v="' + l + '"' + key('tile' + l) + ' aria-pressed="' + (S.filter === l) + '"><b>' + n + '</b><span>' + LV[l].t + '</span></button>';
    }).join('');
    if (S.filter && lv.indexOf(S.filter) > -1) list = list.filter(function (x) { return x.s.level === S.filter; });
    list.sort(function (a, b) { return ORDER.indexOf(a.s.level) - ORDER.indexOf(b.s.level) || (a.s.left === null ? 1e6 : a.s.left) - (b.s.left === null ? 1e6 : b.s.left); });
    var fl = S.role === 'store' || S.filter ? [] : openFaults();
    var rows = fl.map(faultRow).join('') + list.map(function (x) { return partRow(x.p); }).join('');
    return '<h4>' + HEAD[S.role] + '</h4>' + (tiles ? '<div class="mtd-tiles">' + tiles + '</div>' : '') + (rows ? '<ul class="mtd-list">' + rows + '</ul>' : '<p class="mtd-empty">Nothing here right now.</p>');
  }
  function overview() {
    var up = MACHINES.filter(function (m) { return !down(m.id); }).length, c = {};
    ORDER.forEach(function (l) { c[l] = 0; });
    var weeks = []; for (var i = 0; i < 13; i++) weeks.push([]);
    S.parts.forEach(function (p) { var st = status(p); c[st.level]++; if (st.left !== null && st.left >= 0 && st.left < 91) weeks[Math.floor(st.left / 7)].push(p); });
    var max = Math.max(1, Math.max.apply(null, weeks.map(function (w) { return w.length; }))), t = Math.floor(S.h / 24);
    var bars = weeks.map(function (w, i) {
      var from = fmt(t + i * 7).replace(/ \d{4}$/, ''), what = w.length ? w.map(function (p) { return p.part + ' (' + p.m + ')'; }).join(', ') : 'nothing due';
      return '<button type="button" class="mtd-bar" data-a="week" data-v="' + i + '"' + key('week' + i) + ' aria-pressed="' + (S.week === i) + '" aria-label="Week from ' + from + ': ' + esc(what) + '" data-tip="From ' + from + ': ' + w.length + ' due"><i>' + (w.length || '') + '</i><span style="--f:' + (w.length / max).toFixed(3) + '"></span></button>';
    }).join('');
    var pick = S.week > -1 ? '<p class="mtd-week"><b>Week from ' + fmt(t + S.week * 7) + ':</b> ' + (weeks[S.week].length ? weeks[S.week].map(function (p) { return esc(p.part) + ', ' + p.m; }).join('; ') : 'nothing due') + '</p>' : '<p class="mtd-week">Choose a bar to see the parts. Overdue parts are not in the bars.</p>';
    var wards = {}; MACHINES.forEach(function (m) { var w = wards[m.ward] = wards[m.ward] || [0, 0]; w[1]++; if (!down(m.id)) w[0]++; });
    var L = [['un', 'Urgent, normal machine'], ['uc', 'Urgent, critical machine'], ['sn', 'Soon, normal machine'], ['sc', 'Soon, critical machine'], ['esc', 'Hours until escalation']];
    return '<h4>Hospital overview</h4><dl class="mtd-kpi"><div><dt>working now, ' + up + ' of ' + MACHINES.length + ' machines</dt><dd>' + Math.round(up / MACHINES.length * 100) + '%</dd></div><div><dt>overdue</dt><dd>' + c.overdue + '</dd></div><div><dt>urgent</dt><dd>' + c.urgent + '</dd></div><div><dt>to order now</dt><dd>' + c.order + '</dd></div></dl>' +
      '<h5>Work due in the next 13 weeks</h5><div class="mtd-bars">' + bars + '</div><p class="mtd-axis" aria-hidden="true"><span>' + fmt(t) + '</span><span>' + fmt(t + 90) + '</span></p>' + pick +
      '<h5>Machines working, by ward</h5><ul class="mtd-wards">' + Object.keys(wards).sort().map(function (w) { return '<li><span>' + w + '</span><i aria-hidden="true"><b style="width:' + wards[w][0] / wards[w][1] * 100 + '%"></b></i><em>' + wards[w][0] + ' of ' + wards[w][1] + '</em></li>'; }).join('') + '</ul>' +
      (can('limits') ? '<h5>Alert limits of this hospital, in days left</h5><div class="mtd-lim">' + L.map(function (l) { return '<label><span>' + l[1] + '</span><input type="number" min="1" max="90" inputmode="numeric" value="' + S.lim[l[0]] + '" data-lim="' + l[0] + '"' + key('lim' + l[0]) + '></label>'; }).join('') + '</div>' : '<p class="mtd-week">Only the manager can change the alert limits.</p>');
  }
  function machinesView() {
    return '<h4>Machines</h4><ul class="mtd-mach">' + MACHINES.map(function (m) {
      var ps = S.parts.filter(function (p) { return p.m === m.id; }), d = down(m.id);
      return '<li><div><b>' + m.id + '</b><span>' + m.kind + ', ' + m.ward + (m.crit ? ', critical' : '') + '</span></div><span class="mtd-badge ' + (d ? 'no' : 'yes') + '">' + (d ? 'Do not use' : 'Working') + '</span><div class="mtd-chips">' + ps.map(function (p) {
        var st = status(p); return '<button type="button" class="mtd-chip" data-a="sel" data-v="part:' + p.id + '"' + key('chip' + p.id) + '><i class="lv-' + st.level + '"></i>' + esc(p.part) + ', ' + leftText(st).toLowerCase() + '</button>';
      }).join('') + '</div></li>';
    }).join('') + '</ul>';
  }
  function reportView() {
    var f = S.draft;
    function radio(v, t) { return '<label class="mtd-radio"><input type="radio" name="mtd-patient" value="' + v + '"' + key('pat' + v) + (f.patient === v ? ' checked' : '') + '><span>' + t + '</span></label>'; }
    function opts(list, v) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (v === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
    return '<h4>Report a fault</h4><p class="mtd-sub">The engineer and the supervisor see it at once.</p><form data-f="report" novalidate><fieldset><legend>Is a patient connected to the machine now?</legend><div class="mtd-two">' + radio('yes', 'Yes') + radio('no', 'No') + '</div></fieldset>' +
      (f.patient === 'yes' ? '<p class="mtd-warn">Move the patient to a working backup and call the duty doctor now. Then finish this report.</p>' : '') +
      '<label class="mtd-field"><span>Machine</span><select data-d="m"' + key('selm') + '>' + opts([['', 'Choose the machine']].concat(MACHINES.map(function (m) { return [m.id, m.id + ', ' + m.kind + ', ' + m.ward]; })), f.m) + '</select></label>' +
      '<label class="mtd-field"><span>What is wrong?</span><select data-d="problem"' + key('selp') + '>' + opts([['', 'Choose the problem']].concat(PROBLEMS.map(function (p) { return [p, p]; })), f.problem) + '</select></label>' +
      '<fieldset><legend>I have checked</legend><div class="mtd-checks">' + CHECKS.map(function (c) { return '<label><input type="checkbox" value="' + c + '" data-c' + key('chk' + c) + (f.checks.indexOf(c) > -1 ? ' checked' : '') + '><span>' + c + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<button type="submit" class="mtd-b pri"' + key('send') + '>Send the report</button></form>';
  }
  function notesView() {
    var l = S.notes.filter(function (n) { return n.roles.indexOf(S.role) > -1; }).slice(0, 25);
    return '<h4>Notices for the ' + ROLES[S.role][0].toLowerCase() + '</h4>' + (l.length ? '<ul class="mtd-list">' + l.map(function (n) {
      return '<li><button type="button" class="mtd-row" data-a="sel" data-v="' + n.sel.t + ':' + n.sel.id + '"' + key('note' + n.id) + '><span class="mtd-lv lv-' + n.level + '"><i>' + LV[n.level].t + '</i></span><span class="mtd-tx"><b>' + esc(n.title) + '</b><span>' + esc(n.text) + '</span><span>' + stamp(n.h) + '</span></span></button></li>';
    }).join('') + '</ul>' : '<p class="mtd-empty">No notices for this role yet.</p>');
  }
  function dl(rows) { return '<dl class="mtd-dl">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>'; }
  function side() {
    if (!S.sel) return '<p class="mtd-hint">Choose an alert to see its deadline and what this role may do.</p>';
    var back = btn('back', '', ic('prev') + 'Back', 'mtd-back');
    if (S.sel.t === 'fault') {
      var f = by(S.faults, S.sel.id), acts = '';
      if (!f.done) {
        if (!can('fault')) acts = '<p class="mtd-no">The ' + ROLES[S.role][0].toLowerCase() + ' can read this. Only an engineer or the manager can accept and close a fault.</p>';
        else if (!f.acc) acts = '<div class="mtd-acts">' + btn('takefault', f.id, 'Accept this job', 'pri') + '</div>';
        else acts = '<form data-f="close" novalidate><label class="mtd-field"><span>What was done?</span><input type="text" name="what" maxlength="80" autocomplete="off" placeholder="For example: tube refitted"' + key('what') + '></label><label class="mtd-tick"><input type="checkbox" name="ok"' + key('okk') + '><span>Tested and safe to use again</span></label><button type="submit" class="mtd-b pri"' + key('closef') + '>Close the fault</button></form>';
      }
      return '<div class="mtd-hero ' + (f.done ? 'lv-ok' : 'lv-overdue') + '">' + back + '<h4 tabindex="-1">' + esc(f.problem) + '</h4><p>' + f.m + ', ' + by(MACHINES, f.m).ward + '</p></div><div class="mtd-in">' + (f.done ? '<p class="mtd-good">Closed after a test. The machine works again.</p>' : '<p class="mtd-warn">Do not use this machine until it is tested.</p>') + acts +
        dl([['Patient', f.patient ? 'Was connected. Backup and doctor come first' : 'Was not connected'], ['Checked', f.checks.length ? f.checks.join(', ') : 'nothing yet'], ['Reported', f.by + ', ' + stamp(f.h)]].concat(f.acc ? [['Accepted', f.acc]] : []).concat(f.done ? [['Repair', esc(f.what)], ['Closed', stamp(f.done)]] : [])) + '</div>';
    }
    var p = by(S.parts, S.sel.id), st = status(p), m = by(MACHINES, p.m), a = S.alerts[p.id], b = [], no = [];
    if (S.form === 'work') return '<div class="mtd-hero lv-' + st.level + '">' + btn('form', '', ic('prev') + 'Cancel', 'mtd-back show') + '<h4 tabindex="-1">Record the work</h4><p>' + esc(p.part) + ', ' + p.m + '</p></div><div class="mtd-in"><form data-f="work" novalidate><p class="mtd-sub">Date of the work: ' + fmt(Math.floor(S.h / 24)) + '</p><label class="mtd-field"><span>Serial or lot number of the new part, if any</span><input type="text" name="serial" maxlength="30" autocomplete="off"' + key('serial') + '></label>' +
      '<fieldset><legend>Test after the work</legend><div class="mtd-two"><label class="mtd-radio"><input type="radio" name="res" value="pass"' + key('rpass') + '><span>Passed</span></label><label class="mtd-radio"><input type="radio" name="res" value="fail"' + key('rfail') + '><span>Failed</span></label></div></fieldset><button type="submit" class="mtd-b pri"' + key('savework') + '>Save the record</button></form></div>';
    if (can('work')) b.push(btn('form', 'work', 'Record the work', 'pri')); else no.push('record work');
    if (a && (a.level === 'overdue' || a.level === 'urgent') && !a.acc) { if (can('accept')) b.push(btn('take', p.id, 'Accept alert')); else no.push('accept alerts'); }
    if (!p.spare) { if (can('spare')) b.push(p.ordered === null ? btn('order', p.id, 'Mark as ordered') : btn('arrive', p.id, 'Spare has arrived')); else no.push('order spares'); }
    function opt(k, label) { return st[k] === null ? '' : '<li' + (st.by === k ? ' class="on"' : '') + '><span>' + label + '</span><b>' + fmt(st[k]) + '</b></li>'; }
    var dates = opt('time', 'By time: ' + p.every + ' days after the last work') + opt('use', 'By use: ' + p.limit.toLocaleString('en-IN') + ' ' + p.unit + ' at ' + p.per + ' a day') + opt('exp', 'By the date printed on the part');
    return '<div class="mtd-hero lv-' + st.level + '">' + back + '<h4 tabindex="-1">' + esc(p.part) + '</h4><p>' + p.m + ', ' + m.kind + '<br>' + m.ward + (m.crit ? ', critical machine' : '') + '</p><p class="mtd-big"><b>' + (st.left === null ? '–' : Math.abs(st.left)) + '</b> ' + (st.left === null ? 'no date' : (Math.abs(st.left) === 1 ? 'day ' : 'days ') + (st.left < 0 ? 'late' : 'left') + ', ' + LV[st.level].t.toLowerCase()) + '</p></div><div class="mtd-in">' +
      (b.length ? '<div class="mtd-acts">' + b.join('') + '</div>' : '') + (no.length ? '<p class="mtd-no">The ' + ROLES[S.role][0].toLowerCase() + ' cannot ' + no.join(' or ').replace(/ or (?=.* or )/, ', ') + '. In the app, the database would refuse it.</p>' : '') +
      '<h5>' + (st.due === null ? 'No deadline' : 'Deadline ' + fmt(st.due)) + '</h5>' + (dates ? '<ul class="mtd-dates">' + dates + '</ul><p class="mtd-sub">The earliest date counts.</p>' : '<p class="mtd-sub">The source gives no interval. MediTrack does not guess a value.</p>') +
      dl([['Task', p.task], ['Last done', p.last === null ? 'not known' : fmt(p.last)], ['Spare', p.spare ? 'ready, or none needed' : p.ordered === null ? 'none, delivery takes ' + days(p.del) : 'ordered on ' + fmt(p.ordered)], ['Told', LV[st.level].told.length ? names(LV[st.level].told) : 'nobody']].concat(a && a.acc ? [['Accepted', a.acc]] : []).concat(a && a.esc ? [['Escalated', stamp(a.esc)]] : [])) +
      '<h5>History</h5>' + (S.hist[p.id] ? '<ul class="mtd-hist">' + S.hist[p.id].map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '<p class="mtd-sub">No work recorded in this demo yet.</p>') + '</div>';
  }

  /* ---------- drawing ---------- */
  root.innerHTML = '<div class="mtd-top"><p class="mtd-brand"><img src="' + root.getAttribute('data-icon') + '" alt="" width="30" height="30"><b>MediTrack</b><span>Simulation, sample hospital</span></p><div class="mtd-clock"><b data-r="time"></b><div class="mtd-steps">' +
    btn('go', '4', '+4 hours') + btn('go', 'day', 'Next morning') + btn('go', '168', '+1 week') + btn('reset', '', ic('reset') + '<span>Reset</span>', '', ' aria-label="Reset the sample hospital"') + '</div></div></div><div class="mtd-roles" role="group" aria-label="See it as" data-r="roles"></div><div class="mtd-nav" role="group" aria-label="Screen" data-r="nav"></div><p class="mtd-msg" role="status" data-r="msg"></p><div class="mtd-grid"><div class="mtd-main" data-r="main"></div><div class="mtd-side" data-r="side"></div></div>';
  function r(n) { return root.querySelector('[data-r="' + n + '"]'); }
  function render() {
    var ae = D.activeElement, k = ae && root.contains(ae) ? ae.getAttribute('data-k') : null;
    r('time').textContent = fmt(Math.floor(S.h / 24)) + ', ' + clock(S.h);
    r('roles').innerHTML = Object.keys(ROLES).map(function (x) {
      var n = unread(x);
      return '<button type="button" class="mtd-role" data-a="role" data-v="' + x + '"' + key('role' + x) + ' aria-pressed="' + (S.role === x) + '"><b>' + ROLES[x][0] + '</b><span>' + ROLES[x][1] + '</span>' + (n ? '<i aria-label="' + n + ' new notices">' + n + '</i>' : '') + '</button>';
    }).join('');
    var tabs = [['alerts', S.role === 'nurse' ? 'Faults' : 'Alerts', 'list']].concat(can('overview') ? [['overview', 'Overview', 'chart']] : []).concat([['report', 'Report', 'alert'], ['machines', 'Machines', 'layers'], ['notes', 'Notices', 'bell']]);
    r('nav').innerHTML = tabs.map(function (t) { return '<button type="button" class="mtd-tab" data-a="view" data-v="' + t[0] + '"' + key('view' + t[0]) + ' aria-pressed="' + (S.view === t[0]) + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    r('msg').textContent = S.msg || HINT[S.role];
    r('main').innerHTML = { alerts: alertsView, overview: overview, report: reportView, machines: machinesView, notes: notesView }[S.view]();
    r('side').innerHTML = side();
    root.classList.toggle('has-sel', !!S.sel);
    root.classList.toggle('is-wide', !S.sel && (S.view === 'overview' || S.view === 'report'));
    // on a phone the role and screen strips scroll sideways: keep the chosen one in sight
    ['roles', 'nav'].forEach(function (n) { var box = r(n), on = box.querySelector('[aria-pressed="true"]'); if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
    if (k) { var el = root.querySelector('[data-k="' + k + '"]'); if (el) el.focus({ preventScroll: true }); }
  }
  function showSide() {
    var h = r('side').querySelector('h4');
    if (h) h.focus({ preventScroll: true });
    if (root.clientWidth < 760) r('side').scrollIntoView({ block: 'start', behavior: PF.reduced ? 'auto' : 'smooth' });
  }
  function home(role) { return role === 'nurse' ? 'report' : role === 'manager' ? 'overview' : 'alerts'; }

  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), t = Math.floor(S.h / 24), p, focus = false;
    S.msg = '';
    if (a === 'role') { S.role = v; S.view = home(v); S.sel = null; S.form = ''; S.filter = ''; S.week = -1; }
    else if (a === 'view') { S.view = v; S.sel = null; S.form = ''; if (v === 'notes') S.seen[S.role] = S.n; }
    else if (a === 'filter') S.filter = S.filter === v ? '' : v;
    else if (a === 'week') S.week = S.week === +v ? -1 : +v;
    else if (a === 'sel') { v = v.split(':'); S.sel = { t: v[0], id: v[1] }; S.form = ''; focus = true; }
    else if (a === 'back') { var last = S.sel; S.sel = null; S.form = ''; render(); var row = last && root.querySelector('[data-k="row' + last.id + '"]'); if (row) row.focus(); return; }
    else if (a === 'form') { S.form = v; focus = true; }
    else if (a === 'go') advance(v === 'day' ? ((7 - S.h % 24 + 24) % 24 || 24) : +v);
    else if (a === 'reset') { reset(); S.msg = 'The sample hospital is back at the start.'; }
    else if (a === 'take') { S.alerts[v].acc = ROLES[S.role][1]; S.msg = 'Alert accepted. It stays open until the work is recorded.'; }
    else if (a === 'takefault') { by(S.faults, v).acc = ROLES[S.role][1]; S.msg = 'Fault accepted.'; }
    else if (a === 'order') { p = by(S.parts, v); p.ordered = t; check(); S.msg = 'Marked as ordered. The part leaves "Order now".'; }
    else if (a === 'arrive') { p = by(S.parts, v); p.spare = true; p.ordered = null; check(); S.msg = 'The spare is in stock.'; }
    render();
    if (focus) showSide();
  });
  root.addEventListener('change', function (ev) {
    var el = ev.target, f = S.draft;
    if (el.name === 'mtd-patient') { f.patient = el.value; S.msg = ''; render(); }
    else if (el.hasAttribute('data-d')) f[el.getAttribute('data-d')] = el.value;
    else if (el.hasAttribute('data-c')) { f.checks = f.checks.filter(function (c) { return c !== el.value; }); if (el.checked) f.checks.push(el.value); }
    else if (el.hasAttribute('data-lim')) {
      S.lim[el.getAttribute('data-lim')] = Math.max(1, Math.min(90, Math.round(+el.value) || 1));
      check(); S.msg = 'Limits saved. All deadlines were checked again.'; render();
    }
  });
  root.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var form = ev.target, kind = form.getAttribute('data-f'), t = Math.floor(S.h / 24);
    if (kind === 'report') {
      var f = S.draft;
      if (!f.patient || !f.m || !f.problem) { S.msg = !f.patient ? 'First answer the question about the patient.' : !f.m ? 'Choose the machine.' : 'Choose the problem.'; render(); return; }
      var n = addFault(f.m, f.problem, f.patient === 'yes', f.checks, S.role);
      S.draft = { patient: '', m: '', problem: '', checks: [] };
      S.view = 'alerts'; S.sel = { t: 'fault', id: n.id };
      S.msg = 'Report sent. ' + n.m + ' now shows "Do not use". Told: ' + names(n.patient ? ['manager', 'supervisor', 'engineer'] : ['supervisor', 'engineer']) + '.';
    } else if (kind === 'close') {
      var fa = by(S.faults, S.sel.id), what = form.elements.what.value.trim();
      if (!what || !form.elements.ok.checked) { S.msg = !what ? 'Write what was done.' : 'A fault can only be closed after a test.'; r('msg').textContent = S.msg; return; }
      fa.done = S.h; fa.what = what; S.msg = down(fa.m) ? 'Fault closed. Another fault on ' + fa.m + ' is still open.' : 'Fault closed. ' + fa.m + ' works again.';
    } else if (kind === 'work') {
      var p = by(S.parts, S.sel.id), res = form.elements.res.value, sn = form.elements.serial.value.trim();
      if (!res) { S.msg = 'Choose the test result.'; r('msg').textContent = S.msg; return; }
      (S.hist[p.id] = S.hist[p.id] || []).unshift(p.task + ' on ' + fmt(t) + ', test ' + (res === 'pass' ? 'passed' : 'failed') + (sn ? ', part ' + sn : '') + '. ' + ROLES[S.role][1]);
      if (res === 'pass') { p.last = t; if (p.exp !== null) p.exp = t + 730; delete S.alerts[p.id]; check(); S.msg = 'Saved. The test passed, so the next date is set.'; }
      else S.msg = 'Saved. The test failed, so the alert stays open.';
      S.form = '';
    }
    render(); showSide();
  });
  reset();
  render();
})();
