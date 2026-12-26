/* Rails that move on their own ([data-rail][data-auto], the LinkedIn posters).
   The rail drifts left in an endless loop: when the first card has scrolled out of view it moves to the end, so no
   copies are needed (the lightbox and filters see each poster once). It pauses while the pointer is over it, while
   something inside has focus, while it is dragged or off screen, and while a dialog is open. The arrows step one card.
   With reduced motion it stays still and works like a normal rail. */
(function () {
  'use strict';
  var PF = window.PF, D = document, W = window;
  var SPEED = 30;            // px per second
  PF.$$('[data-rail][data-auto]').forEach(function (rail) {
    var wrap = rail.closest('.rail-wrap') || rail.parentNode;
    var hover = false, focus = false, drag = false, seen = false, holdUntil = 0, last = 0, pos = 0;
    function gap() { return parseFloat(getComputedStyle(rail).columnGap) || 12; }
    function cards() { return PF.$$(':scope > li:not(.is-hidden)', rail); }
    function cardW() { var c = cards()[0]; return c ? c.offsetWidth + gap() : 200; }
    function hold(ms) { holdUntil = performance.now() + ms; pos = rail.scrollLeft; }
    // keep cards on both sides of the view: first card to the end once it is out of sight, and back again for the prev arrow
    function recycleFront() {
      var c = cards(), w;
      while (c.length > 2 && rail.scrollLeft >= (w = c[0].offsetWidth + gap())) {
        rail.appendChild(c[0]); rail.scrollLeft -= w; pos -= w; c = cards();
      }
    }
    function recycleBack(need) {
      var c = cards(), w;
      while (c.length > 2 && rail.scrollLeft < need) {
        var lastC = c[c.length - 1]; w = lastC.offsetWidth + gap();
        rail.insertBefore(lastC, c[0]); rail.scrollLeft += w; pos += w; c = cards();
      }
    }
    var prev = PF.$('[data-rail-prev]', wrap), next = PF.$('[data-rail-next]', wrap);
    if (next) next.addEventListener('click', function () { hold(2600); recycleFront(); rail.scrollBy({ left: cardW(), behavior: PF.reduced ? 'auto' : 'smooth' }); });
    if (prev) prev.addEventListener('click', function () { hold(2600); recycleBack(cardW() + 4); rail.scrollBy({ left: -cardW(), behavior: PF.reduced ? 'auto' : 'smooth' }); });
    if (PF.reduced) return;

    wrap.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
    wrap.addEventListener('pointerleave', function () { hover = false; hold(500); });
    rail.addEventListener('focusin', function () { focus = true; });
    rail.addEventListener('focusout', function () { focus = false; hold(800); });
    rail.addEventListener('pointerdown', function () { drag = true; });
    W.addEventListener('pointerup', function () { if (drag) { drag = false; hold(1800); } });
    rail.addEventListener('wheel', function () { hold(1800); }, { passive: true });
    rail.addEventListener('touchstart', function () { hold(2600); }, { passive: true });
    rail.addEventListener('scroll', function () { if (performance.now() < holdUntil || hover || drag) pos = rail.scrollLeft; }, { passive: true });
    if ('IntersectionObserver' in W) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; }).observe(rail);
    else seen = true;

    function frame(t) {
      var dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
      var paused = hover || focus || drag || !seen || D.hidden || t < holdUntil || rail.classList.contains('dragging') || D.querySelector('dialog[open]');
      rail.classList.toggle('auto-on', !paused || t < holdUntil);
      if (!paused && rail.scrollWidth > rail.clientWidth + 4) {
        pos += SPEED * dt;
        rail.scrollLeft = pos;
        if (Math.abs(rail.scrollLeft - pos) > 2) pos = rail.scrollLeft;   // the browser clamped it
        recycleFront();
      }
      requestAnimationFrame(frame);
    }
    pos = rail.scrollLeft;
    requestAnimationFrame(frame);
  });
})();
