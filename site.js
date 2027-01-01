/* Shared behaviour: star field, shooting stars, side menu */
(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Star field ---------- */
  function createStars() {
    var container = document.querySelector('.star-container');
    if (!container) return;
    var count = parseInt(container.getAttribute('data-stars'), 10) || 40;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var star = document.createElement('div');
      star.className = i % 4 === 0 ? 'star twinkle' : 'star';
      star.style.left = Math.random() * 100 + 'vw';
      star.style.top = Math.random() * 100 + 'vh';
      star.style.animationDelay = (Math.random() * -3).toFixed(2) + 's';
      frag.appendChild(star);
    }
    container.appendChild(frag);
  }

  /* ---------- Star flares: now and then one star blazes for a couple of seconds ---------- */
  function startStarFlares() {
    if (reduceMotion) return;
    var container = document.querySelector('.star-container');
    if (!container) return;

    function flare() {
      var stars = container.children;
      if (!document.hidden && !document.body.classList.contains('menu-open') && stars.length) {
        var star = stars[Math.floor(Math.random() * stars.length)];
        var f = document.createElement('div');
        f.className = 'star-flare';
        f.style.left = star.style.left;
        f.style.top = star.style.top;
        f.innerHTML = '<i class="sf-glow"></i><i class="sf-h"></i><i class="sf-v"></i><i class="sf-d1"></i><i class="sf-d2"></i><i class="sf-core"></i>';
        f.querySelector('.sf-core').addEventListener('animationend', function () { f.remove(); });
        container.appendChild(f);
      }
      setTimeout(flare, 7000 + Math.random() * 8000); // a calm, occasional rhythm
    }
    setTimeout(flare, 3500);
  }

  /* ---------- Shooting stars ---------- */
  function startShootingStars() {
    if (reduceMotion) return;
    var layer = document.createElement('div');
    layer.className = 'shooting-stars';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);

    function spawn() {
      if (!document.hidden) {
        var w = window.innerWidth;
        var h = window.innerHeight;
        var s = document.createElement('div');
        s.className = 'shooting-star';

        // Mostly travels down-right or down-left, at a shallow angle
        var tilt = 18 + Math.random() * 22;
        var leftward = Math.random() < 0.5;
        var angle = leftward ? 180 - tilt : tilt;
        var travel = Math.min(w, 900) * (0.45 + Math.random() * 0.4);
        var startX = leftward ? w * (0.35 + Math.random() * 0.65) : w * Math.random() * 0.65;

        s.style.left = startX + 'px';
        s.style.top = Math.random() * h * 0.55 + 'px';
        s.style.setProperty('--angle', angle + 'deg');
        s.style.setProperty('--distance', travel.toFixed(0) + 'px');
        s.style.setProperty('--length', (70 + Math.random() * 70).toFixed(0) + 'px');
        s.style.animationDuration = (0.9 + Math.random() * 0.7).toFixed(2) + 's';

        s.addEventListener('animationend', function () { s.remove(); });
        layer.appendChild(s);
      }
      setTimeout(spawn, 2800 + Math.random() * 4500);
    }

    setTimeout(spawn, 1200);
  }

  /* ---------- Side menu ---------- */
  var menu, backdrop, hamburger;

  function setMenu(open) {
    if (!menu) return;
    menu.classList.toggle('open', open);
    if (backdrop) backdrop.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (hamburger) hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  window.toggleNavLinks = function () { setMenu(!menu.classList.contains('open')); };
  window.closeNavLinks = function () { setMenu(false); };

  var ICONS = {
    home: '<path d="M3 11.5L12 4l9 7.5M5.5 10v9.5h4.5v-5.5h4v5.5h4.5V10" />',
    gate: '<path d="M4 21V11a8 8 0 0116 0v10M9 21v-8a3 3 0 016 0v8M2.5 21h19" />',
    resume: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />'
  };
  function iconFor(href) {
    if (/web-gate/.test(href)) return ICONS.gate;
    if (/cv/.test(href)) return ICONS.resume;
    return ICONS.home;
  }
  function pageName(path) {
    var seg = path.split('?')[0].split('#')[0].split('/').pop().replace(/\.html$/, '');
    return seg === '' || seg === 'index' ? 'home' : seg;
  }
  function samePage(href) {
    return pageName(location.pathname) === pageName(href);
  }
  // Turn the plain list items into icon + label + arrow rows
  function enhanceItems() {
    var links = menu.querySelectorAll('a.link');
    for (var i = 0; i < links.length; i++) {
      var a = links[i], li = a.querySelector('li');
      if (!li) continue;
      var href = a.getAttribute('href') || '';
      var label = li.textContent.trim();
      li.style.setProperty('--i', i);
      li.innerHTML =
        '<span class="mi-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconFor(href) + '</svg></span>' +
        '<span class="mi-label">' + label + '</span>' +
        '<svg class="mi-arrow" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11H17M12 5.5L17.5 11L12 16.5"/></svg>';
      if (samePage(href)) { a.classList.add('current'); a.setAttribute('aria-current', 'page'); }
    }
  }

  function initMenu() {
    menu = document.getElementById('menu');
    if (!menu) return;
    hamburger = document.querySelector('.hamburger');
    if (hamburger) {
      hamburger.setAttribute('role', 'button');
      hamburger.setAttribute('aria-label', 'Open menu');
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.setAttribute('tabindex', '0');
      hamburger.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); window.toggleNavLinks(); }
      });
    }
    menu.setAttribute('aria-hidden', 'true');

    enhanceItems();

    backdrop = document.createElement('div');
    backdrop.className = 'menu-backdrop';
    backdrop.addEventListener('click', window.closeNavLinks);
    document.body.appendChild(backdrop);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setMenu(false);
    });
  }

  function init() {
    createStars();
    startStarFlares();
    startShootingStars();
    initMenu();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
