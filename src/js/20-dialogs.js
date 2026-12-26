/* Lightbox (certificates, posters, photos, slides), equipment drawer and the Work with me panel. */
(function () {
  'use strict';
  var PF = window.PF, D = document, $ = PF.$, $$ = PF.$$;

  function openDialog(dlg) {
    if (!dlg || dlg.open) return;
    dlg._ret = D.activeElement;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    D.documentElement.style.overflow = 'hidden';
  }
  function closeDialog(dlg) {
    if (!dlg || !dlg.open) return;
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
  }
  PF.openDialog = openDialog; PF.closeDialog = closeDialog;
  $$('dialog').forEach(function (dlg) {
    dlg.addEventListener('close', function () {
      if (!D.querySelector('dialog[open]')) D.documentElement.style.overflow = '';
      if (dlg._ret && dlg._ret.focus) dlg._ret.focus({ preventScroll: true });
    });
    dlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeDialog(dlg); return; }
      if (e.target === dlg && !dlg.classList.contains('lb') && !dlg.classList.contains('subpage')) closeDialog(dlg);   // backdrop click
    });
  });

  /* ---------- lightbox ---------- */
  var lb = $('#lightbox');
  if (lb) {
    var img = $('[data-lb-img]', lb), title = $('[data-lb-title]', lb), meta = $('[data-lb-meta]', lb), count = $('[data-lb-count]', lb);
    var dl = $('[data-lb-dl]', lb), thumbs = $('[data-lb-thumbs]', lb), prev = $('[data-lb-prev]', lb), next = $('[data-lb-next]', lb);
    var list = [], idx = 0;
    var visibleItems = function (group) {
      return $$('[data-lb="' + group + '"]').filter(function (el) { return !el.closest('.is-hidden'); });
    };
    var show = function (i) {
      idx = (i + list.length) % list.length;
      var el = list[idx];
      img.classList.remove('zoom');
      img.classList.add('loading');
      var full = el.getAttribute('data-full');
      var pre = new Image();
      pre.onload = pre.onerror = function () { if (list[idx] === el) { img.src = full; img.classList.remove('loading'); } };
      pre.src = full;
      img.alt = el.getAttribute('data-title') || '';
      title.textContent = el.getAttribute('data-title') || '';
      meta.textContent = el.getAttribute('data-meta') || '';
      count.textContent = list.length > 1 ? (idx + 1) + ' / ' + list.length : '';
      var d = el.getAttribute('data-download');
      dl.hidden = !d; if (d) dl.href = d;
      prev.hidden = next.hidden = list.length < 2;
      $$('button', thumbs).forEach(function (b, j) { b.setAttribute('aria-current', j === idx ? 'true' : 'false'); if (j === idx) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      // warm the next image
      if (list.length > 1) { var nx = new Image(); nx.src = list[(idx + 1) % list.length].getAttribute('data-full'); }
    };
    PF.lightbox = function (group, start) {
      list = visibleItems(group);
      if (!list.length) return;
      thumbs.innerHTML = '';
      thumbs.hidden = list.length < 2;
      list.forEach(function (el, j) {
        var b = D.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', 'Show ' + (el.getAttribute('data-title') || 'image ' + (j + 1)));
        var src = (el.querySelector('img') || {}).src || el.getAttribute('data-full');
        b.innerHTML = '<img alt="" loading="lazy" src="' + src + '">';
        b.addEventListener('click', function () { show(j); });
        thumbs.appendChild(b);
      });
      openDialog(lb);
      show(Math.max(0, list.indexOf(start)));
    };
    D.addEventListener('click', function (e) {
      var el = e.target.closest('[data-lb]');
      if (!el || e.defaultPrevented) return;
      e.preventDefault();
      PF.lightbox(el.getAttribute('data-lb'), el);
    });
    prev.addEventListener('click', function () { show(idx - 1); });
    next.addEventListener('click', function () { show(idx + 1); });
    img.addEventListener('click', function () { img.classList.toggle('zoom'); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    });
    // swipe
    var sx = null;
    img.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') sx = e.clientX; });
    img.addEventListener('pointerup', function (e) {
      if (sx == null) return;
      var dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
    });
    lb.addEventListener('click', function (e) { if (e.target.classList.contains('lb-stage') || e.target.classList.contains('lb-fig')) closeDialog(lb); });
  }

  /* ---------- equipment drawer ---------- */
  var drawer = $('#eq-drawer');
  if (drawer) {
    var body = $('[data-eq-body]', drawer);
    D.addEventListener('click', function (e) {
      var b = e.target.closest('[data-eq]');
      if (!b) return;
      var tpl = D.getElementById('eq-' + b.getAttribute('data-eq'));
      if (!tpl) return;
      body.innerHTML = '';
      body.appendChild(tpl.content.cloneNode(true));
      openDialog(drawer);
      drawer.querySelector('.dr-inner').scrollTop = 0;
    });
  }

  /* ---------- any [data-open="id"] opens that dialog ---------- */
  D.addEventListener('click', function (e) {
    var b = e.target.closest('[data-open]');
    if (!b) return;
    var dlg = D.getElementById(b.getAttribute('data-open'));
    if (dlg) { e.preventDefault(); openDialog(dlg); }
  });
})();
