/* A slowly spinning 3D planet, rendered on a canvas.
   A procedural texture is wrapped around a sphere and rotated, lit from the
   top-left so it keeps the same cyan-to-dark shading as the original flat planet. */
(function () {
  var canvas = document.querySelector('canvas.planet-3d');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SPIN_SECONDS = 70;          // time for one full revolution
  var TILT = 14 * Math.PI / 180;  // axial tilt
  var TEX_W = 384, TEX_H = 192;

  /* ---------- Textures (equirectangular, seamless) ----------
     genTexture is self-contained so it can run inside a Web Worker (off the main thread);
     if workers are unavailable it is simply called in small slices instead. */
  function genTexture(W, H, vStart, vEnd, surface, clouds) {
    function hash(x, y, z) {
      var h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
      h = (h ^ (h >>> 13)) * 1274126177 | 0;
      h = h ^ (h >>> 16);
      return (h & 0xffff) / 65535;
    }
    function smooth(t) { return t * t * (3 - 2 * t); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function noise(x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
      return lerp(
        lerp(lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), xf),
             lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), xf), yf),
        lerp(lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), xf),
             lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), xf), yf),
        zf);
    }
    function fbm(x, y, z, oct) {
      var sum = 0, amp = 0.5, f = 1, norm = 0;
      for (var i = 0; i < oct; i++) {
        sum += amp * noise(x * f, y * f, z * f);
        norm += amp; amp *= 0.5; f *= 2.03;
      }
      return sum / norm;
    }
    function sstep(a, b, x) {
      var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }
    var deep = [10, 52, 62], mid = [16, 150, 156], high = [96, 236, 226];
    for (var v = vStart; v < vEnd && v < H; v++) {
      var lat = (0.5 - (v + 0.5) / H) * Math.PI;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      for (var u = 0; u < W; u++) {
        var lon = (u / W) * Math.PI * 2;
        var px = cl * Math.cos(lon), py = sl, pz = cl * Math.sin(lon);

        var n = fbm(px * 1.7 + 3.1, py * 1.7, pz * 1.7, 5);
        n += 0.1 * Math.sin(lat * 8 + fbm(px * 3, py * 3, pz * 3, 3) * 4);
        var c1 = sstep(0.28, 0.5, n);
        var c2 = sstep(0.52, 0.72, n) * 0.75;
        var i = (v * W + u) * 3;
        for (var k = 0; k < 3; k++) {
          var c = deep[k] + (mid[k] - deep[k]) * c1;
          surface[i + k] = c + (high[k] - c) * c2;
        }

        var cn = fbm(px * 2.6 + 9.7, py * 3.6 + 2, pz * 2.6, 4);
        clouds[v * W + u] = sstep(0.52, 0.76, cn) * 255;
      }
    }
  }

  var surface = new Uint8ClampedArray(TEX_W * TEX_H * 3);
  var clouds = new Uint8ClampedArray(TEX_W * TEX_H);

  /* ---------- Per-pixel sphere geometry (computed once per size) ---------- */
  var size = 0, count = 0;
  var pxIndex, lonArr, rowArr, lightArr, rimArr, alphaArr, img;

  function setup() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    var css = canvas.clientWidth || 226;
    var s = Math.round(css * dpr);
    if (s === size) return;
    size = s;
    canvas.width = canvas.height = size;
    img = ctx.createImageData(size, size);

    var R = size / 2;
    var L = [-0.62, 0.62, 0.42];
    var ln = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
    L = [L[0] / ln, L[1] / ln, L[2] / ln];
    var ct = Math.cos(TILT), st = Math.sin(TILT);

    var total = size * size;
    pxIndex = new Uint32Array(total);
    lonArr = new Float32Array(total);
    rowArr = new Float32Array(total);
    lightArr = new Float32Array(total);
    rimArr = new Float32Array(total);
    alphaArr = new Uint8ClampedArray(total);
    count = 0;

    for (var py = 0; py < size; py++) {
      for (var px = 0; px < size; px++) {
        var x = (px + 0.5 - R) / R;
        var y = -(py + 0.5 - R) / R;
        var d2 = x * x + y * y;
        if (d2 >= 1) continue;
        var z = Math.sqrt(1 - d2);

        var diff = x * L[0] + y * L[1] + z * L[2];
        var lit = Math.max(0, diff);
        // soft terminator, like the original shading
        var light = 0.07 + 1.05 * Math.pow(lit, 0.85);
        var edge = Math.min(1, Math.max(0, (1 - Math.sqrt(d2)) * R));
        var rim = Math.pow(1 - z, 3) * Math.min(1, Math.max(0, diff + 0.35));

        // tilt the spin axis, then turn the point into lat / lon
        var tx = x * ct + y * st;
        var ty = -x * st + y * ct;
        var lat = Math.asin(Math.max(-1, Math.min(1, ty)));

        var i = count++;
        pxIndex[i] = py * size + px;
        lonArr[i] = Math.atan2(tx, z);
        rowArr[i] = (0.5 - lat / Math.PI) * TEX_H - 0.5;
        lightArr[i] = light;
        rimArr[i] = rim;
        alphaArr[i] = edge * 255;
      }
    }
  }

  /* ---------- Rendering ---------- */
  var TWO_PI = Math.PI * 2;
  var NIGHT = [12, 34, 41];

  function render(theta) {
    var data = img.data;
    var shift = theta, cshift = theta * 1.18; // clouds drift a little faster
    var uScale = TEX_W / TWO_PI;

    for (var i = 0; i < count; i++) {
      var row = rowArr[i];
      if (row < 0) row = 0; else if (row > TEX_H - 1.001) row = TEX_H - 1.001;
      var r0 = row | 0, rf = row - r0;

      // ---- surface ----
      var u = (lonArr[i] - shift) * uScale;
      u = ((u % TEX_W) + TEX_W) % TEX_W;
      var u0 = u | 0, uf = u - u0, u1 = (u0 + 1) % TEX_W;
      var a = (r0 * TEX_W + u0) * 3, b = (r0 * TEX_W + u1) * 3;
      var c = ((r0 + 1) * TEX_W + u0) * 3, d = ((r0 + 1) * TEX_W + u1) * 3;

      var w00 = (1 - uf) * (1 - rf), w10 = uf * (1 - rf), w01 = (1 - uf) * rf, w11 = uf * rf;
      var R = surface[a] * w00 + surface[b] * w10 + surface[c] * w01 + surface[d] * w11;
      var G = surface[a + 1] * w00 + surface[b + 1] * w10 + surface[c + 1] * w01 + surface[d + 1] * w11;
      var B = surface[a + 2] * w00 + surface[b + 2] * w10 + surface[c + 2] * w01 + surface[d + 2] * w11;

      // ---- clouds ----
      var cu = (lonArr[i] - cshift) * uScale;
      cu = ((cu % TEX_W) + TEX_W) % TEX_W;
      var cu0 = cu | 0, cuf = cu - cu0, cu1 = (cu0 + 1) % TEX_W;
      var cloud =
        clouds[r0 * TEX_W + cu0] * (1 - cuf) * (1 - rf) + clouds[r0 * TEX_W + cu1] * cuf * (1 - rf) +
        clouds[(r0 + 1) * TEX_W + cu0] * (1 - cuf) * rf + clouds[(r0 + 1) * TEX_W + cu1] * cuf * rf;
      var cm = (cloud / 255) * 0.42;
      R += (170 - R) * cm; G += (245 - G) * cm; B += (240 - B) * cm;

      // ---- lighting ----
      var light = lightArr[i];
      var night = light < 1 ? 1 - light : 0;
      var rim = rimArr[i] * 0.85;
      var o = pxIndex[i] * 4;
      data[o]     = R * light + NIGHT[0] * night + 0 * rim;
      data[o + 1] = G * light + NIGHT[1] * night + 255 * rim;
      data[o + 2] = B * light + NIGHT[2] * night + 240 * rim;
      data[o + 3] = alphaArr[i];
    }
    ctx.putImageData(img, 0, 0);
  }

  /* ---------- Loop ---------- */
  var theta = 0, last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!last) last = t;
    var dt = t - last;
    if (dt < 33) return;            // ~30fps is plenty for a slow spin
    last = t;
    if (document.body.classList.contains('menu-open')) return; // free the CPU while the menu animates
    theta += Math.min(dt, 100) / 1000 * (TWO_PI / SPIN_SECONDS);
    render(theta);
  }

  function ready() {
    setup();
    render(1.2);
    canvas.classList.add('ready');
    if (!reduceMotion) requestAnimationFrame(frame);
  }

  var built = false;
  function startBuild() {
    var worker = null;
    try {
      var src = genTexture.toString() +
        ';self.onmessage=function(e){var W=e.data.W,H=e.data.H,s=new Uint8ClampedArray(W*H*3),c=new Uint8ClampedArray(W*H);' +
        'genTexture(W,H,0,H,s,c);self.postMessage({s:s,c:c},[s.buffer,c.buffer]);};';
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    } catch (e) { worker = null; }

    if (worker) {
      worker.onmessage = function (e) {
        surface = e.data.s; clouds = e.data.c;
        built = true; worker.terminate(); ready();
      };
      worker.onerror = function () { worker.terminate(); sliced(); };
      worker.postMessage({ W: TEX_W, H: TEX_H });
    } else {
      sliced();
    }
  }
  function sliced() {
    var row = 0;
    (function step() {
      var t0 = performance.now();
      while (row < TEX_H && performance.now() - t0 < 6) { genTexture(TEX_W, TEX_H, row, row + 4, surface, clouds); row += 4; }
      if (row < TEX_H) requestAnimationFrame(step); else { built = true; ready(); }
    })();
  }

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!built) return;
      setup();
      if (reduceMotion) render(1.2);
    }, 150);
  });

  startBuild();
})();
