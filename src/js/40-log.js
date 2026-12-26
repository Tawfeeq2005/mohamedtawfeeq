/* Learning log: one square per internship day, laid out by week (Mon to Sun), posted days marked. */
(function () {
  'use strict';
  var PF = window.PF, D = document;
  var log = PF.$('[data-log]');
  if (!log) return;
  var grid = PF.$('.log-grid', log);
  var posted = (log.getAttribute('data-posted') || '').split(',').map(function (x) { return parseInt(x, 10); }).filter(Boolean);
  var titles = {};
  PF.$$('[data-lb="posters"]').forEach(function (b) {
    var m = /^Day (\d+)/.exec(b.getAttribute('data-meta') || '');
    if (m) titles[+m[1]] = (titles[+m[1]] ? titles[+m[1]] + ' + ' : '') + b.getAttribute('data-title');
  });
  var startParts = (PF.cfg.start || '2026-10-07').split('-').map(Number);
  var start = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2]));
  var fmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  function paint() {
    var today = PF.liveDay();
    var lead = (start.getUTCDay() + 6) % 7;          // Monday-first offset
    var total = today + (6 - ((lead + today - 1) % 7)); // finish the current week
    var html = '';
    for (var i = 0; i < lead; i++) html += '<i class="pre" aria-hidden="true"></i>';
    for (var d = 1; d <= total; d++) {
      var date = new Date(start.getTime() + (d - 1) * 86400000);
      var cls = d > today ? 'future' : d === today ? 'today' : '';
      if (posted.indexOf(d) > -1) cls += ' post';
      var tip = 'Day ' + d + ', ' + fmt.format(date) + (posted.indexOf(d) > -1 ? ': posted' + (titles[d] ? ' "' + titles[d] + '"' : '') : d === today ? ': today' : '');
      html += '<i class="' + cls + '" data-tip="' + tip.replace(/"/g, '&quot;') + '"></i>';
    }
    grid.innerHTML = html;
    var pc = PF.$('[data-log-posts]', log);
    if (pc) pc.textContent = posted.filter(function (x) { return x <= today; }).length;
  }
  paint();
  setInterval(paint, 60000);
})();
