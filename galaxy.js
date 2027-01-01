/* Background nebula + spinning spiral galaxy (home page).
   Both are painted once onto canvases; the motion is a plain CSS rotation / drift,
   which the browser runs on the GPU, so it stays cheap on phones. */
(function () {
  var seed = 7;
  function rand() { // small seeded RNG so the sky looks the same every visit
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function gauss() { return rand() + rand() + rand() - 1.5; }

  function blob(ctx, x, y, r, rgb, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* ---------- Nebula clouds: domain-warped noise, painted once at low res ---------- */
  function hash2(x, y, k) {
    var h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    h = h ^ (h >>> 16);
    return (h & 0xffff) / 65535;
  }
  function vnoise(x, y, k) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi, k), b = hash2(xi + 1, yi, k), c = hash2(xi, yi + 1, k), d = hash2(xi + 1, yi + 1, k);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  }
  function fbm2(x, y, k, oct) {
    var sum = 0, amp = 0.5, norm = 0;
    for (var i = 0; i < oct; i++) {
      sum += amp * vnoise(x, y, k + i);
      norm += amp; amp *= 0.5; x *= 2.07; y *= 2.07;
    }
    return sum / norm;
  }
  function sstep(a, b, x) {
    var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // cfg: k seed, scale, lo/hi density thresholds, alpha, and three colours (shadow, body, highlight)
  function paintNebula(canvas, cfg) {
    var W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
    var img = ctx.createImageData(W, H), data = img.data;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var u = (x / H) * cfg.scale, v = (y / H) * cfg.scale;
        var wx = fbm2(u + 3.1, v + 1.7, cfg.k, 3);
        var wy = fbm2(u + 8.3, v + 4.2, cfg.k + 9, 3);
        var n = fbm2(u + 2.2 * wx, v + 2.2 * wy, cfg.k + 20, 5);

        // thinner in the middle (where the text is), fuller towards the edges
        var cx = x / W - 0.5, cy = y / H - 0.56;
        var edge = Math.min(1, Math.sqrt(cx * cx * 1.6 + cy * cy) * 1.7);
        n *= 0.82 + 0.26 * edge;

        var d = sstep(cfg.lo, cfg.hi, n);
        var glow = d * d * d;
        var o = (y * W + x) * 4;
        for (var c = 0; c < 3; c++) {
          var col = cfg.c0[c] + (cfg.c1[c] - cfg.c0[c]) * d + cfg.c2[c] * glow * 0.4;
          data[o + c] = col > 255 ? 255 : col;
        }
        data[o + 3] = 255 * cfg.alpha * Math.pow(d, 1.15);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /* ---------- Spiral galaxy ---------- */
  function paintGalaxy(canvas) {
    var S = canvas.width, R = S / 2, ctx = canvas.getContext('2d');
    ctx.translate(R, R);
    ctx.globalCompositeOperation = 'screen';

    var ARMS = 3, WIND = 4.4;

    // faint glow sitting under the whole disc
    blob(ctx, 0, 0, R * 0.95, '0,130,140', 0.24);

    // soft dusty glow following each arm
    for (var i = 0; i < 520; i++) {
      var t = Math.pow(rand(), 0.8);
      var arm = i % ARMS;
      var ang = arm * (Math.PI * 2 / ARMS) + t * WIND + gauss() * 0.3;
      var rr = t * R * 0.92;
      var rgb = t < 0.35 ? '120,235,235' : t < 0.7 ? '40,200,215' : '0,118,121';
      blob(ctx, Math.cos(ang) * rr, Math.sin(ang) * rr, R * (0.05 + rand() * 0.07), rgb, 0.08 + (1 - t) * 0.07);
    }

    // the stars themselves
    for (var n = 0; n < 16000; n++) {
      var q = Math.pow(rand(), 1.5);
      var ar = n % ARMS;
      var spread = 0.1 + q * 0.32;
      var a = ar * (Math.PI * 2 / ARMS) + q * WIND + gauss() * spread;
      var r = q * R * 0.95;
      var x = Math.cos(a) * r + gauss() * R * 0.012;
      var y = Math.sin(a) * r + gauss() * R * 0.012;
      var col = q < 0.25 ? '235,255,252' : q < 0.6 ? '90,240,240' : '0,165,175';
      ctx.fillStyle = 'rgba(' + col + ',' + (0.4 + rand() * 0.6).toFixed(2) + ')';
      var sz = rand() < 0.04 ? 2.2 : 0.8 + rand() * 0.9;
      ctx.fillRect(x, y, sz, sz);
    }

    // bright core
    blob(ctx, 0, 0, R * 0.3, '80,215,225', 0.3);
    blob(ctx, 0, 0, R * 0.12, '110,225,235', 0.4);

    // fade the edge to nothing so the disc never shows a border
    ctx.globalCompositeOperation = 'destination-in';
    var m = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = m;
    ctx.fillRect(-R, -R, S, S);
  }

  // match the canvas shape to the screen so the clouds are never stretched
  function sizeFor(c) {
    var a = window.innerWidth / Math.max(1, window.innerHeight);
    if (a >= 1) { c.width = 300; c.height = Math.round(300 / a); }
    else { c.height = 300; c.width = Math.round(300 * a); }
  }

  function init() {
    var layer = document.createElement('div');
    layer.className = 'galaxy-layer';
    layer.setAttribute('aria-hidden', 'true');

    var far = document.createElement('canvas');
    far.className = 'nebula-far';
    sizeFor(far);

    var neb = document.createElement('canvas');
    neb.className = 'nebula-bg';
    sizeFor(neb);

    var isHome = document.body.classList.contains('home');
    var tilt = null, disc = null;
    if (isHome) {
      tilt = document.createElement('div');
      tilt.className = 'galaxy-tilt';
      disc = document.createElement('canvas');
      disc.className = 'galaxy-disc';
      disc.width = disc.height = 760;
      tilt.appendChild(disc);
    }

    layer.appendChild(far);
    layer.appendChild(neb);
    if (tilt) layer.appendChild(tilt);
    document.body.insertBefore(layer, document.body.firstChild);

    if (disc) paintGalaxy(disc);
    // the cloud painting is the heavy part, so let the page show first
    setTimeout(function () {
      paintNebula(far, { k: 40, scale: 2.0, lo: 0.56, hi: 0.8, alpha: 0.6,
        c0: [9, 57, 68], c1: [0, 94, 104], c2: [0, 151, 141] });
      paintNebula(neb, { k: 7, scale: 2.6, lo: 0.6, hi: 0.82, alpha: 0.75,
        c0: [0, 70, 80], c1: [0, 135, 140], c2: [61, 242, 242] });
      layer.classList.add('ready');
    }, 60);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
