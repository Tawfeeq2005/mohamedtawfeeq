/* Sub-pages: full-screen pages under a section (for example #brass-part under the internship).
   They open from [data-sub] links, get their own address, and the Back button or Esc returns to the main page. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  var pushed = false;
  function dlgFor(id) { return id ? D.getElementById('sub-' + id) : null; }
  function open(id, push) {
    var dlg = dlgFor(id);
    if (!dlg) return;
    if (push && location.hash !== '#' + id) { history.pushState({ sub: id }, '', '#' + id); pushed = true; }
    // one sub-page at a time: the hash already moved on, so the one being left does not step history back
    PF.$$('dialog.subpage[open]').forEach(function (o) { if (o !== dlg) PF.closeDialog(o); });
    if (!dlg.open) PF.openDialog(dlg);
    dlg.scrollTop = 0;
  }
  PF.openSub = function (id) { open(id, true); };
  // a link inside a sub-page to a section of the main page closes the sub-page first, then glides there
  D.addEventListener('click', function (e) {
    var a = e.target.closest('dialog.subpage a[href^="#"]:not([data-sub])');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var t = D.getElementById(a.getAttribute('href').slice(1));
    if (!t || t.closest('dialog')) return;
    e.preventDefault(); e.stopPropagation();
    PF.closeDialog(a.closest('dialog'));
    setTimeout(function () { PF.scrollToEl(t); }, 160);
  }, true);
  D.addEventListener('click', function (e) {
    var a = e.target.closest('[data-sub]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    open(a.getAttribute('data-sub'), true);
  });
  PF.$$('dialog.subpage').forEach(function (dlg) {
    var id = dlg.getAttribute('data-sub-id');
    dlg.addEventListener('close', function () {
      if (location.hash !== '#' + id) return;
      if (pushed) { pushed = false; history.back(); } else history.replaceState(null, '', location.pathname + location.search);
    });
  });
  W.addEventListener('popstate', function () {
    PF.$$('dialog.subpage[open]').forEach(function (dlg) {
      if (location.hash !== '#' + dlg.getAttribute('data-sub-id')) { pushed = false; PF.closeDialog(dlg); }
    });
    var h = location.hash.slice(1), d = dlgFor(h);
    if (d && !d.open) open(h, false);
  });
  var h0 = location.hash.slice(1);
  if (dlgFor(h0)) open(h0, false);
})();
