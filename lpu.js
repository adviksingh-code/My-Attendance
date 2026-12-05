/* LPU Campus layer: visual behaviour only. It never touches the app's data or logic.
   Loaded after app.js. If you delete this file the site still works, just without the extra motion. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  /* 1. floating embers and twinkling stars */
  var dots = $('#bgfx .dots'), stars = $('#bgfx .stars');
  if (dots && !reduce) {
    for (var i = 0; i < 24; i++) {
      var d = document.createElement('i');
      d.style.cssText = 'left:' + rnd(0, 100).toFixed(1) + '%;--s:' + rnd(2, 5).toFixed(1) + 'px;--d:' + rnd(11, 26).toFixed(1) + 's;--dl:-' + rnd(0, 24).toFixed(1) + 's;--x:' + rnd(-70, 70).toFixed(0) + 'px';
      dots.appendChild(d);
    }
  }
  if (stars) {
    for (var j = 0; j < 40; j++) {
      var s = document.createElement('i');
      s.style.cssText = 'left:' + rnd(0, 100).toFixed(1) + '%;top:' + rnd(0, 100).toFixed(1) + '%;--s:' + rnd(1, 2.6).toFixed(1) + 'px;--d:' + rnd(2.5, 6).toFixed(1) + 's;--dl:-' + rnd(0, 6).toFixed(1) + 's';
      stars.appendChild(s);
    }
  }

  /* 2. optional real campus photo: put a file called campus.jpg next to index.html */
  var photo = $('#bgfx .photo');
  if (photo) {
    var im = new Image();
    im.onload = function () { photo.style.backgroundImage = 'url(campus.jpg)'; photo.classList.add('on'); };
    im.src = 'campus.jpg';
  }

  /* 3. headline words rise one by one */
  var h1 = $('.pitch h1');
  if (h1 && !h1.querySelector('.w')) {
    h1.setAttribute('aria-label', h1.textContent.trim());
    h1.innerHTML = h1.textContent.trim().split(/\s+/).map(function (w, n) {
      return '<span class="w" aria-hidden="true" style="--i:' + n + '">' + w + '</span>';
    }).join(' ');
  }

  /* 4. pointer parallax for the skyline and the glow on cards */
  var raf = 0;
  addEventListener('pointermove', function (e) {
    var c = e.target && e.target.closest ? e.target.closest('.card') : null;
    if (c) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }
    if (reduce || raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      root.style.setProperty('--px', (e.clientX / innerWidth - 0.5).toFixed(3));
      root.style.setProperty('--py', (e.clientY / innerHeight - 0.5).toFixed(3));
    });
  }, { passive: true });

  /* 5. button ripple */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.btn,.sw') : null;
    if (!b || reduce) return;
    var r = b.getBoundingClientRect(), p = document.createElement('span');
    p.className = 'rip';
    p.style.left = (e.clientX - r.left) + 'px';
    p.style.top = (e.clientY - r.top) + 'px';
    b.appendChild(p);
    setTimeout(function () { p.remove(); }, 650);
  });

  /* 6. tab enter animation and number count-up (only when a tab opens, so typing is never disturbed) */
  var view = $('#view');
  function countUp() {
    if (reduce || !view) return;
    view.querySelectorAll('.kpi b').forEach(function (b) {
      var t = b.textContent.trim();
      if (!/^\d{1,5}$/.test(t) || +t < 2) return;
      var end = +t, t0 = performance.now(), D = 900;
      (function step(n) {
        var k = Math.min(1, (n - t0) / D);
        if (k < 1) { b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); requestAnimationFrame(step); }
        else b.textContent = t;
      })(t0);
    });
  }
  function enter() {
    if (!view) return;
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter');
    clearTimeout(enter.t);
    enter.t = setTimeout(function () { view.classList.remove('enter'); }, 1500);
  }
  if (typeof window.go === 'function') {
    var origGo = window.go;
    window.go = function () {
      enter();
      var out = origGo.apply(this, arguments);
      requestAnimationFrame(countUp);
      return out;
    };
  }
  var app = $('#app');
  if (app && 'MutationObserver' in window) {
    new MutationObserver(function () {
      if (!app.hidden) { enter(); requestAnimationFrame(countUp); }
    }).observe(app, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
