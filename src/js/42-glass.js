/* Liquid Glass behaviour: the pointer acts as a light, so every glass card on screen lights the edge that faces it
   (--lx/--ly feed the inner edge highlight in .spot), and buttons, chips and cards squeeze and spring back when pressed,
   with a glow spreading from the press point. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  if (PF.lite) D.documentElement.classList.add('lite');

  /* ---------- pointer light on visible glass cards ---------- */
  if (PF.fine && 'IntersectionObserver' in W) {
    var vis = new Set(), px = -1, py = -1, raf = 0;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) vis.add(e.target); else vis.delete(e.target); }); }, { rootMargin: '60px 0px' });
    PF.$$('.spot').forEach(function (el) { io.observe(el); });
    function light() {
      raf = 0;
      vis.forEach(function (el) {
        var r = el.getBoundingClientRect(), dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1;
        // nearer cards get a stronger, more directional edge light
        var k = Math.max(0.35, Math.min(1, 900 / (d + 300)));
        el.style.setProperty('--lx', (-dx / d * k).toFixed(3));
        el.style.setProperty('--ly', (-dy / d * k).toFixed(3));
      });
    }
    D.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(light); }, { passive: true });
    W.addEventListener('scroll', function () { if (px >= 0 && !raf) raf = requestAnimationFrame(light); }, { passive: true });
  }

  /* ---------- liquid press ---------- */
  if (PF.reduced || !Element.prototype.animate) return;
  var SEL = '.btn, .filter, .icon-btn, .sc-chip, .hud-btn, .fab, .lab-step > button, .sub-link, .tabs [role="tab"], .topic > summary, .bh-cover, .shot, .topic-poster';
  D.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    var el = e.target.closest(SEL);
    if (!el || el.disabled) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty('--px', (e.clientX - r.left) + 'px');
    el.style.setProperty('--py', (e.clientY - r.top) + 'px');
    var big = r.width > 220;   // large cards squeeze less
    var sx = big ? 0.985 : 0.95, sy = big ? 0.98 : 0.92;
    if (el._lgA) el._lgA.cancel();
    el._lgA = el.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + sx + ',' + sy + ')' }], { duration: 160, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
    if (!big) { el.classList.add('lg-glow'); requestAnimationFrame(function () { el.style.setProperty('--pr', Math.max(r.width, r.height) * 1.6); }); }
    function release() {
      el.removeEventListener('pointerup', release); el.removeEventListener('pointerleave', release); el.removeEventListener('pointercancel', release);
      if (el._lgA) el._lgA.cancel();
      el._lgA = el.animate([{ transform: 'scale(' + sx + ',' + sy + ')' }, { transform: 'scale(' + (2 - sx * 0.985) + ',' + (2 - sy * 0.99) + ')' }, { transform: 'scale(.995)' }, { transform: 'scale(1)' }],
        { duration: 560, easing: 'cubic-bezier(.2,.9,.25,1)' });
      el._lgA.onfinish = function () { el._lgA = null; };
      setTimeout(function () { el.style.setProperty('--pr', 0); setTimeout(function () { el.classList.remove('lg-glow'); }, 420); }, 120);
    }
    el.addEventListener('pointerup', release); el.addEventListener('pointerleave', release); el.addEventListener('pointercancel', release);
  }, { passive: true });
})();
