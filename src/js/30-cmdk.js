/* Command palette: Ctrl+K (or /) to jump to a section or run an action. */
(function () {
  'use strict';
  var PF = window.PF, D = document, $ = PF.$, $$ = PF.$$;
  var dlg = $('#cmdk');
  if (!dlg) return;
  var input = $('[data-cmdk-input]', dlg), list = $('[data-cmdk-list]', dlg);
  var email = ($('.cc-v[href^="mailto:"]') || {}).textContent || '';
  var cv = ($('a[download][href*="Resume"]') || {}).href;
  var li = ($('.cc-ic.li') ? $('.cc-ic.li').parentNode.querySelector('a') : null);
  var wa = $('a[href^="https://wa.me"]');
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  var cmds = [];
  $$('main > section[id]').forEach(function (s) {
    var h = s.querySelector('h2, h1');
    var label = s.getAttribute('data-nav') || (h ? h.textContent : s.id);
    cmds.push({ t: label, sub: h ? h.textContent.trim() : '', icon: 'right', kind: 'Section', run: function () { PF.scrollToEl(s); } });
  });
  $$('dialog.subpage').forEach(function (d) {
    var h = d.querySelector('.sub-head h2'), id = d.getAttribute('data-sub-id');
    if (h && PF.openSub) cmds.push({ t: h.textContent.trim(), icon: 'doc', kind: 'Page', run: function () { PF.openSub(id); } });
  });
  [['lab', '3D lab: medical gas pipeline and CNC', 'cube'], ['case-title', 'NasoPulse AI project', 'heart']].forEach(function (x) {
    var el = D.getElementById(x[0]);
    if (el) cmds.push({ t: x[1], icon: x[2], kind: 'Jump', run: function () { PF.scrollToEl(el); } });
  });
  if (cv) cmds.push({ t: 'Download CV', icon: 'download', kind: 'Action', run: function () { var a = D.createElement('a'); a.href = cv; a.download = ''; D.body.appendChild(a); a.click(); a.remove(); } });
  if (email) {
    cmds.push({ t: 'Copy email address', sub: email, icon: 'copy', kind: 'Action', run: function () { PF.copy(email); } });
    cmds.push({ t: 'Email me', sub: email, icon: 'mail', kind: 'Action', run: function () { location.href = 'mailto:' + email; } });
  }
  if (wa) cmds.push({ t: 'Message on WhatsApp', icon: 'whatsapp', kind: 'Action', run: function () { window.open(wa.href, '_blank', 'noopener'); } });
  if (li) cmds.push({ t: 'Open LinkedIn', icon: 'linkedin', kind: 'Action', run: function () { window.open(li.href, '_blank', 'noopener'); } });
  cmds.push({ t: 'Work with me', icon: 'briefcase', kind: 'Action', run: function () { PF.openDialog(D.getElementById('wwm')); } });
  cmds.push({ t: 'View project slides', icon: 'slides', kind: 'Action', run: function () { var f = $('[data-lb="slides"]'); if (f) PF.lightbox('slides', f); } });
  cmds.push({ t: 'Switch light or dark theme', icon: 'moon', kind: 'Action', run: function () { PF.toggleTheme(); } });

  var shown = [], sel = 0;
  function render() {
    var q = input.value.trim().toLowerCase();
    shown = cmds.filter(function (c) { return !q || (c.t + ' ' + (c.sub || '') + ' ' + c.kind).toLowerCase().indexOf(q) > -1; });
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    if (!shown.length) { list.innerHTML = '<li class="cmdk-empty">No match. Try "projects", "CV" or "email".</li>'; return; }
    list.innerHTML = shown.map(function (c, i) {
      return '<li role="option" id="cmd-' + i + '" aria-selected="' + (i === sel) + '" data-i="' + i + '">' + ic(c.icon) + '<span>' + c.t + '</span><small>' + c.kind + '</small></li>';
    }).join('');
    input.setAttribute('aria-activedescendant', 'cmd-' + sel);
  }
  function run(i) { var c = shown[i]; if (!c) return; PF.closeDialog(dlg); setTimeout(c.run, 60); }
  function open() { input.value = ''; sel = 0; render(); PF.openDialog(dlg); setTimeout(function () { input.focus(); }, 20); }
  PF.openCmdk = open;
  input.addEventListener('input', function () { sel = 0; render(); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, shown.length); render(); scrollSel(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + shown.length) % Math.max(1, shown.length); render(); scrollSel(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
  });
  function scrollSel() { var el = D.getElementById('cmd-' + sel); if (el) el.scrollIntoView({ block: 'nearest' }); }
  list.addEventListener('click', function (e) { var l = e.target.closest('[data-i]'); if (l) run(+l.getAttribute('data-i')); });
  list.addEventListener('mousemove', function (e) { var l = e.target.closest('[data-i]'); if (l && +l.dataset.i !== sel) { sel = +l.dataset.i; $$('[data-i]', list).forEach(function (x) { x.setAttribute('aria-selected', +x.dataset.i === sel); }); } });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) PF.closeDialog(dlg); });
  $$('[data-open-cmdk]').forEach(function (b) { b.addEventListener('click', open); });
  D.addEventListener('keydown', function (e) {
    var typing = /INPUT|TEXTAREA|SELECT/.test((D.activeElement || {}).tagName || '');
    if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (dlg.open) PF.closeDialog(dlg); else open(); }
    else if (e.key === '/' && !typing && !D.querySelector('dialog[open]')) { e.preventDefault(); open(); }
  });
  var kbd = $('.nav-search kbd');
  if (kbd && /Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = '⌘K';
})();
