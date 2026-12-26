/* Project sub-pages: links that open the right demo tab, the "On this page" buttons, and videos that stop when a page closes. */
(function () {
  'use strict';
  var PF = window.PF, D = document;
  D.addEventListener('click', function (e) {
    var a = e.target.closest('[data-demo]');
    if (a) { var tab = D.getElementById('tab-demo-' + a.getAttribute('data-demo')); if (tab) tab.click(); return; }
    var j = e.target.closest('[data-jump]');
    if (!j) return;
    var t = D.getElementById(j.getAttribute('data-jump'));
    if (t) { t.scrollIntoView({ block: 'start', behavior: PF.reduced ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); }
  });
  PF.$$('dialog.subpage').forEach(function (dlg) {
    dlg.addEventListener('close', function () { PF.$$('video', dlg).forEach(function (v) { v.pause(); }); });
  });
})();
