/* 地板夜市 / Night Market: the toys. Every prize on the shelf at home opens as a toy to play with, the way it would on
   a table: the pinwheel spins when you blow, the rattle drum's beads swing and strike its skin, the top winds,
   spins, wobbles as it slows and falls over, the bell swings with a clapper of its own, the tin frog hops as many
   times as it was wound, the kaleidoscope's beads tumble as the tube turns, and the lucky cat, the cloth tiger and
   the big bear are small 3D figures (ellipsoids, ray cast a pixel at a time) to turn round and poke. Nothing here
   is kept or scored. MIT License. */
(function () {
  var A = NM.ART;
  var GY = 128;                                   /* the hint strip starts here */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function shade(x, y, lev) { var v = Math.floor(lev + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16); return v < 0 ? 0 : v > 3 ? 3 : v; }

  /* ---------------- drawing helpers ---------------- */
  function poly(g, pts, tone) {
    var y0 = 1e9, y1 = -1e9, n = pts.length, i, j;
    for (i = 0; i < n; i++) { if (pts[i][1] < y0) y0 = pts[i][1]; if (pts[i][1] > y1) y1 = pts[i][1]; }
    for (var y = Math.ceil(y0 - 0.5); y <= Math.floor(y1 - 0.5); y++) {
      var yc = y + 0.5, xs = [];
      for (i = 0, j = n - 1; i < n; j = i++) {
        var a = pts[i], b = pts[j];
        if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.ceil(xs[k] - 0.5), xb = Math.floor(xs[k + 1] - 0.5);
        if (xb >= xa) g.rect(xa, y, xb - xa + 1, 1, tone);
      }
    }
  }
  function outline(g, pts, tone) {
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) g.line(Math.round(pts[j][0]), Math.round(pts[j][1]), Math.round(pts[i][0]), Math.round(pts[i][1]), tone);
  }
  function hull(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  /* a sprite turned about a pivot (ox, oy in sprite pixels) placed at (px, py); rows limits how much of it is drawn */
  function spriteRot(g, spr, px, py, ang, sc, ox, oy, rows) {
    var c = Math.cos(ang), s = Math.sin(ang), R = Math.ceil(Math.sqrt(spr.w * spr.w + spr.h * spr.h) * sc) + 1, H = rows || spr.h;
    for (var y = -R; y <= R; y++) for (var x = -R; x <= R; x++) {
      var u = Math.floor((c * x + s * y) / sc + ox), v = Math.floor((-s * x + c * y) / sc + oy);
      if (u < 0 || v < 0 || u >= spr.w || v >= H) continue;
      var val = spr.px[v * spr.w + u];
      if (val !== 255) g.pixel(px + x, py + y, val);
    }
  }
  function table(g, y) {
    g.rect(0, y, 160, GY - y, DARK);
    g.rect(0, y, 160, 1, MID);
    g.dither(0, y + 3, 160, GY - y - 3, INK, 1);
  }

  /* ---------------- the 3D figures ---------------- */
  /* Each figure is a list of ellipsoids {c, r, b (base tone 0-3), g (group), pat(p) -> base}. The view turns about
     the vertical axis (yaw) and tips toward you (pitch); a group can bend about a pivot; the whole figure can be
     squashed from its feet. Each pixel casts a ray, the nearest ellipsoid wins, its normal lights it from the upper
     left and a 4 x 4 dither turns the light into the four tones; silhouettes and steps in depth get an ink line. */
  var FX0 = 0, FY0 = HUD, FW = 160, FH = GY - HUD;
  var fz = new Float32Array(FW * FH), ft = new Int8Array(FW * FH);
  var LX = -0.45, LY = 0.65, LZ = 0.6, LL = Math.sqrt(LX * LX + LY * LY + LZ * LZ); LX /= LL; LY /= LL; LZ /= LL;
  function rot3(axis, a, x, y, z) {
    var c = Math.cos(a), s = Math.sin(a);
    if (axis === "x") return [x, c * y - s * z, s * y + c * z];
    if (axis === "y") return [c * x + s * z, y, -s * x + c * z];
    return [c * x - s * y, s * x + c * y, z];
  }
  function renderFig(g, parts, v) {
    var cyw = Math.cos(v.yaw), syw = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    var k = v.k, hc = v.hc, sx = v.sx || 1, sy = v.sy || 1, ox = v.cx, oy = v.by - hc * k;
    fz.fill(-1e9); ft.fill(-1);
    /* camera (X, Y, Z) -> model (x, y, z), y measured from the turning height hc */
    function toModel(X, Y, Z) { var y = cp * Y + sp * Z, z1 = -sp * Y + cp * Z; return [cyw * X - syw * z1, y, syw * X + cyw * z1]; }
    var e0 = toModel(0, 0, 0), ex = toModel(1, 0, 0), ey = toModel(0, 1, 0), ez = toModel(0, 0, 1);
    for (var pi = 0; pi < parts.length; pi++) {
      var P = parts[pi], G = P.g && v.grp ? v.grp[P.g] : null;
      /* a point or a direction in the part's own frame, normalised by its radii */
      var frame = function (m, point) {
        var x = m[0] / sx, y = (m[1] + (point ? hc : 0)) / sy, z = m[2] / sx;
        if (G) {
          if (point) { x -= G.pivot[0]; y -= G.pivot[1]; z -= G.pivot[2]; }
          var q = rot3(G.axis, -G.ang, x, y, z); x = q[0]; y = q[1]; z = q[2];
          if (point) { x += G.pivot[0]; y += G.pivot[1]; z += G.pivot[2]; }
        }
        if (point) { x -= P.c[0]; y -= P.c[1]; z -= P.c[2]; }
        return [x / P.r[0], y / P.r[1], z / P.r[2]];
      };
      var q0 = frame(e0, true), qx = frame(ex, false), qy = frame(ey, false), dd = frame(ez, false);
      qx = [qx[0], qx[1], qx[2]];
      var aa = dd[0] * dd[0] + dd[1] * dd[1] + dd[2] * dd[2];
      /* where the part's centre lands on screen, for a box to scan */
      var c = [P.c[0], P.c[1], P.c[2]];
      if (G) { var cc = rot3(G.axis, G.ang, c[0] - G.pivot[0], c[1] - G.pivot[1], c[2] - G.pivot[2]); c = [cc[0] + G.pivot[0], cc[1] + G.pivot[1], cc[2] + G.pivot[2]]; }
      c = [c[0] * sx, c[1] * sy - hc, c[2] * sx];
      var x1 = cyw * c[0] + syw * c[2], z1 = -syw * c[0] + cyw * c[2], y2 = cp * c[1] - sp * z1;
      var scx = ox + x1 * k, scy = oy - y2 * k, rad = Math.max(P.r[0], P.r[1], P.r[2]) * Math.max(sx, sy) * k + 2;
      var bx0 = Math.max(FX0, Math.floor(scx - rad)), bx1 = Math.min(FX0 + FW - 1, Math.ceil(scx + rad));
      var by0 = Math.max(FY0, Math.floor(scy - rad)), by1 = Math.min(FY0 + FH - 1, Math.ceil(scy + rad));
      for (var py = by0; py <= by1; py++) {
        var Y = (oy - py) / k;
        for (var px = bx0; px <= bx1; px++) {
          var X = (px - ox) / k;
          var o0 = q0[0] + X * qx[0] + Y * qy[0], o1 = q0[1] + X * qx[1] + Y * qy[1], o2 = q0[2] + X * qx[2] + Y * qy[2];
          var b = 2 * (o0 * dd[0] + o1 * dd[1] + o2 * dd[2]), cq = o0 * o0 + o1 * o1 + o2 * o2 - 1, disc = b * b - 4 * aa * cq;
          if (disc < 0) continue;
          var tt = (-b + Math.sqrt(disc)) / (2 * aa), idx = (py - FY0) * FW + (px - FX0);
          if (tt <= fz[idx]) continue;
          /* the normal, back out to the camera */
          var h0 = o0 + tt * dd[0], h1 = o1 + tt * dd[1], h2 = o2 + tt * dd[2];
          var n0 = h0 / P.r[0], n1 = h1 / P.r[1], n2 = h2 / P.r[2];
          if (G) { var nn = rot3(G.axis, G.ang, n0, n1, n2); n0 = nn[0]; n1 = nn[1]; n2 = nn[2]; }
          n0 /= sx; n1 /= sy; n2 /= sx;
          var m1 = cyw * n0 + syw * n2, mz = -syw * n0 + cyw * n2, m2 = cp * n1 - sp * mz, m3 = sp * n1 + cp * mz;
          var nl = Math.sqrt(m1 * m1 + m2 * m2 + m3 * m3) || 1;
          var diff = (m1 * LX + m2 * LY + m3 * LZ) / nl; if (diff < 0) diff = 0;
          var base = P.pat ? P.pat(P.c[0] + h0 * P.r[0], P.c[1] + h1 * P.r[1], P.c[2] + h2 * P.r[2]) : P.b;
          fz[idx] = tt;
          ft[idx] = base <= 0 ? 0 : shade(px, py, base * (0.36 + 0.64 * diff) + (diff > 0.93 ? 0.6 : 0));
        }
      }
    }
    /* the ink line round the outside and wherever a part stands in front of another */
    for (var yy = 0; yy < FH; yy++) for (var xx = 0; xx < FW; xx++) {
      var i = yy * FW + xx; if (ft[i] < 0) continue;
      var d = fz[i] - 3 / k * 2, edge = false;
      if (xx === 0 || ft[i - 1] < 0 || fz[i - 1] < d) edge = true;
      else if (xx === FW - 1 || ft[i + 1] < 0 || fz[i + 1] < d) edge = true;
      else if (yy === 0 || ft[i - FW] < 0 || fz[i - FW] < d) edge = true;
      else if (yy === FH - 1 || ft[i + FW] < 0 || fz[i + FW] < d) edge = true;
      g.pixel(FX0 + xx, FY0 + yy, edge ? INK : ft[i]);
    }
  }
  function mirror(list) {
    var out = [];
    list.forEach(function (p) {
      out.push(p);
      if (p.m) { var q = {}; for (var key in p) q[key] = p[key]; q.c = [-p.c[0], p.c[1], p.c[2]]; out.push(q); }
    });
    return out;
  }
  /* 招财猫: white, sitting, a coin in the left paw and the right paw raised to beckon */
  var CAT = mirror([
    { c: [0, 18, 0], r: [16, 18, 13], b: 3 },
    { c: [0, 6, -12], r: [6, 3, 5], b: 3 },
    { c: [7, 3, 9], r: [5, 3, 4], b: 3, m: 1 },
    { c: [0, 44, 1], r: [15, 12, 12], b: 3 },
    { c: [9, 55, 0], r: [4, 6, 3], b: 3, m: 1 },
    { c: [9, 55, 2.2], r: [2.2, 3.4, 1], b: 1, m: 1 },
    { c: [5.5, 46, 11.6], r: [2.2, 1.4, 1.2], b: 0, m: 1 },
    { c: [0, 42, 13], r: [1.4, 1, 1], b: 1 },
    { c: [0, 33, 0], r: [14, 2.6, 11], b: 1 },
    { c: [0, 30.5, 11], r: [2.6, 2.6, 2.2], b: 2 },
    { c: [-7, 18, 13], r: [6, 8, 1.6], b: 2, pat: function (x, y) { var dx = (x + 7) / 6, dy = (y - 18) / 8, r2 = dx * dx + dy * dy; return r2 > 0.55 && r2 < 0.72 ? 1 : 2; } },
    { c: [-10, 22, 9], r: [4, 6, 4], b: 3 },
    { c: [12, 39, 5], r: [4, 8, 4], b: 3, g: "paw" },
    { c: [12, 48, 6.5], r: [4.6, 4, 4], b: 3, g: "paw" }
  ]);
  /* 布老虎: a cloth tiger, fat and low, 王 on its forehead and stripes on its back */
  var TIGER = mirror([
    { c: [0, 16, -6], r: [13, 11, 18], b: 2, pat: function (x, y, z) { if (y < 10) return 3; return Math.sin(z * 0.6) > 0.5 && y > 15 ? 1 : 2; } },
    { c: [0, 21, -25], r: [2.6, 2.6, 6], b: 1, g: "tail" },
    { c: [8, 5, 6], r: [4.5, 5.5, 4.5], b: 2, m: 1 },
    { c: [8, 5, -16], r: [4.5, 5.5, 4.5], b: 2, m: 1 },
    { c: [0, 27, 16], r: [14, 13, 11], b: 2, g: "head", pat: function (x, y, z) {
      if (z > 21) {
        var ax = Math.abs(x);
        if ((Math.abs(y - 38.5) < 0.7 && ax < 4) || (Math.abs(y - 36) < 0.7 && ax < 3) || (Math.abs(y - 33.5) < 0.7 && ax < 4) || (ax < 0.7 && y > 33 && y < 39)) return 0;
      }
      if (Math.abs(x) > 9 && Math.sin(y * 1.3) > 0.55) return 1;
      return 2;
    } },
    { c: [10, 38, 14], r: [4.4, 4.4, 2.6], b: 2, g: "head", m: 1 },
    { c: [10, 38, 15.8], r: [2.6, 2.6, 1], b: 3, g: "head", m: 1 },
    { c: [0, 20, 25], r: [7.5, 5, 4], b: 3, g: "head" },
    { c: [0, 23, 28.6], r: [2.2, 1.6, 1.2], b: 0, g: "head" },
    { c: [6, 29, 24.4], r: [3, 3, 1.6], b: 3, g: "head", m: 1 },
    { c: [6, 29, 25.9], r: [1.5, 1.9, 0.8], b: 0, g: "head", m: 1 }
  ]);
  /* 大熊: a sitting teddy bear with a bow tie */
  var BEAR = mirror([
    { c: [0, 18, 0], r: [16, 18, 13], b: 2 },
    { c: [0, 16, 8], r: [10, 11, 6], b: 3 },
    { c: [9, 6, 8], r: [6, 6, 8], b: 2, m: 1 },
    { c: [9, 6, 15.6], r: [4, 4, 1.2], b: 3, m: 1 },
    { c: [15, 24, 4], r: [5, 9, 5], b: 2, m: 1 },
    { c: [0, 44, 2], r: [14, 12, 12], b: 2 },
    { c: [11, 55, 0], r: [5, 5, 3], b: 2, m: 1 },
    { c: [11, 55, 2.2], r: [3, 3, 1.4], b: 1, m: 1 },
    { c: [0, 40, 12], r: [6, 5, 4], b: 3 },
    { c: [0, 42, 15.6], r: [2.4, 1.6, 1.2], b: 0 },
    { c: [5, 47, 12.4], r: [1.7, 1.7, 1.2], b: 0, m: 1 },
    { c: [0, 32, 10], r: [2.6, 2.6, 2.2], b: 1 },
    { c: [4.5, 32, 9.4], r: [4, 2.6, 1.8], b: 1, m: 1 }
  ]);

  function figureToy(parts, hc, action) {
    var S;
    return {
      init: function () { S = { yaw: 0.35, yv: 0, pitch: 0.22, t: 9, on: false, ph: 0, tick: 0 }; },
      hint: action.hint,
      update: function (dt, I) {
        S.yv += I.lx * 9 * dt;
        S.yv *= Math.exp(-2.4 * dt);
        if (I.drag) { S.yaw += I.drag * 0.045; S.yv = I.drag * 0.045 / Math.max(dt, 0.016); }
        else S.yaw += S.yv * dt;
        S.pitch = clamp(S.pitch - I.ly * 1.1 * dt, -0.15, 0.75);
        S.t += dt;
        if (I.aPress) action.press(S);
        action.step(S, dt);
      },
      draw: function (g) {
        g.clear(INK);
        var sp = Math.sin(S.pitch);
        NM.disc(g, 80, 116, 46, Math.max(2, 46 * sp), DARK);
        NM.ellipse(g, 80, 116, 46, Math.max(2, 46 * sp), MID);
        NM.disc(g, 80, 117, 26, Math.max(1.5, 22 * sp), INK);
        var v = { yaw: S.yaw, pitch: S.pitch, k: 1.45, hc: hc, cx: 80, by: 116, grp: {} };
        action.pose(S, v);
        renderFig(g, parts, v);
      }
    };
  }

  /* ---------------- the toys ---------------- */
  var TOYS = {};

  /* 纸风车: hold A to blow; the D-pad turns it by hand */
  TOYS.pinwheel = (function () {
    var a, w, last;
    return {
      hint: ["按住 A 吹 · ←→ 拨一下", "Hold A to blow · Left/right flick it"],
      init: function () { a = 0.3; w = 0; last = 0; },
      update: function (dt, I) {
        if (I.aDown) w += 26 * dt * (1 - w / 28);
        if (I.lPress) w -= 7; if (I.rPress) w += 7;
        if (I.drag) w += I.drag * 0.6;
        w -= (w * 0.32 + (w > 0 ? 0.6 : w < 0 ? -0.6 : 0)) * dt;
        if (Math.abs(w) < 0.3 && !I.aDown) w = 0;
        a += w * dt;
        var rev = Math.floor(a / (Math.PI * 2));
        if (rev !== last && Math.abs(w) > 3) { last = rev; game.sfx({ wave: "noise", from: 900, to: 700, ms: 18, vol: 0.08 + Math.min(0.12, Math.abs(w) / 200) }); }
        else if (rev !== last) last = rev;
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 118);
        g.rect(79, 64, 3, 62, DARK); g.rect(79, 64, 1, 62, MID);
        var cx = 80, cy = 62, R = 38, blur = Math.abs(w) > 14;
        for (var pass = blur ? 1 : 0; pass >= 0; pass--) {
          var off = pass ? -w * 0.025 : 0;
          for (var i = 0; i < 4; i++) {
            var b = a + off + i * Math.PI / 2;
            var tip = [cx + Math.cos(b) * R, cy + Math.sin(b) * R];
            var fold = [cx + Math.cos(b + 0.95) * R * 0.52, cy + Math.sin(b + 0.95) * R * 0.52];
            var back = [cx + Math.cos(b - 0.18) * R * 0.95, cy + Math.sin(b - 0.18) * R * 0.95];
            if (pass) { poly(g, [[cx, cy], tip, fold], DARK); continue; }
            poly(g, [[cx, cy], back, tip], i % 2 ? MID : DARK);
            poly(g, [[cx, cy], tip, fold], i % 2 ? PAPER : MID);
            outline(g, [[cx, cy], back, tip, fold], INK);
          }
        }
        g.circle(cx, cy, 3, MID, true); g.circle(cx, cy, 3, INK); g.pixel(cx - 1, cy - 1, PAPER);
        if (Math.abs(w) > 1) {
          var n = Math.min(6, Math.floor(Math.abs(w) / 4) + 1);
          for (var k = 0; k < n; k++) { var yy = 24 + k * 14, xx = (game.time * (60 + k * 13) + k * 37) % 190 - 15; g.rect(Math.round(160 - xx), yy, 6, 1, DARK); }
        }
      }
    };
  })();

  /* 拨浪鼓: twist it to and fro and the two beads on their strings swing round and strike the skin */
  TOYS.rattle = (function () {
    var al, av, s, sv, cool, R = 22, C = { x: 80, y: 56 }, Ls = 22;
    return {
      hint: ["←→ 来回搓 · 按住 A 一直摇", "Left/right twist · Hold A to keep going"],
      init: function () { al = 0; av = 0; s = 0; sv = 0; cool = 0; },
      update: function (dt, I) {
        var push = I.lx;
        if (I.aDown) push = Math.sin(game.time * 15) > 0 ? 1 : -1;
        if (I.drag) av += I.drag * 0.25;
        var acc = -70 * al - 4 * av + push * 110;
        av += acc * dt; al += av * dt;
        var bacc = -1.15 * acc - 18 * Math.sin(s) - 1.6 * sv;
        sv += bacc * dt; s += sv * dt;
        cool -= dt;
        if (Math.abs(s) > 1.45) {
          var hit = Math.abs(sv - av);
          s = s > 0 ? 1.45 : -1.45;
          if (hit > 2.5 && cool <= 0) {
            cool = 0.07;
            game.sfx({ wave: "triangle", from: 190, to: 105, ms: 110, vol: Math.min(0.55, 0.12 + hit / 30) });
          }
          sv = -0.35 * sv;
        }
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 118);
        var ca = Math.cos(al), sa = Math.sin(al), Th = 9;
        /* the handle, then the beads behind, the drum, the beads in front */
        g.rect(78, C.y + R - 2, 4, 128 - (C.y + R - 2), DARK); g.rect(78, C.y + R - 2, 1, 128 - (C.y + R - 2), MID);
        var beads = [];
        for (var side = -1; side <= 1; side += 2) {
          /* the string's end on the rim, sideways from the skin */
          var ex = C.x + side * R * ca, ez = -side * R * sa;
          var fx = sa, fz = ca;                                  /* the skin faces this way */
          var ang = s * side;                                    /* one bead swings to the front, one to the back */
          var bx = ex - side * Ls * 0.8 * Math.abs(Math.sin(ang)) * ca + fx * Ls * Math.sin(ang) * 0.35;
          var bz = ez + fz * Ls * Math.sin(ang);
          var by = C.y + Ls * Math.cos(ang) * 0.9;
          beads.push({ ex: ex, ey: C.y, bx: bx, by: by, bz: bz });
        }
        function bead(b) {
          g.line(Math.round(b.ex), b.ey, Math.round(b.bx), Math.round(b.by), MID);
          var r = b.bz > 0 ? 3 : 2;
          g.circle(Math.round(b.bx), Math.round(b.by), r, INK, true);
          g.circle(Math.round(b.bx), Math.round(b.by), r - 1, PAPER, true);
        }
        beads.forEach(function (b) { if (b.bz <= 0) bead(b); });
        var rx = Math.max(1, Math.abs(ca) * R), dx = sa * Th / 2;
        NM.disc(g, C.x - dx, C.y, rx, R, DARK);
        g.rect(Math.round(Math.min(C.x - dx, C.x + dx)), C.y - R, Math.max(1, Math.round(Math.abs(2 * dx))), 2 * R + 1, DARK);
        for (var k = 0; k < 5; k++) { var tx = Math.round(C.x - dx + (2 * dx) * k / 4); g.pixel(tx, C.y - R + 2, MID); g.pixel(tx, C.y + R - 2, MID); }
        NM.disc(g, C.x + dx, C.y, rx, R, ca >= 0 ? PAPER : MID);
        if (rx > 6) { NM.ellipse(g, C.x + dx, C.y, rx * 0.55, R * 0.55, MID); NM.disc(g, C.x + dx, C.y, rx * 0.2, R * 0.2, DARK); }
        NM.ellipse(g, C.x + dx, C.y, rx, R, INK);
        beads.forEach(function (b) { if (b.bz > 0) bead(b); });
      }
    };
  })();

  /* 陀螺: hold A to wind the string, let go to set it spinning; A again whips it; it slows, wobbles and falls */
  TOYS.top = (function () {
    var st, ch, w, x, vx, tilt, prec, ph, side, ft, ft0, spun, best, whip, cool, msg;
    var LIE = Math.atan2(0.62 * 44, 22);             /* lying on its side, the tip and the rim's edge on the table */
    function draw3d(g, tx, ty, lam, psi, spin, blur) {
      /* the axis leans by lam toward psi; seen a little from above */
      var cp = Math.cos(0.42), sp = Math.sin(0.42);
      var ax = Math.sin(lam) * Math.cos(psi), ay = Math.cos(lam), az = Math.sin(lam) * Math.sin(psi);
      function P(X, Y, Z) { return [tx + X, ty - (Y * cp - Z * sp)]; }
      var ux = -az, uy = 0, uz = ax, ul = Math.sqrt(ux * ux + uz * uz);
      if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; }
      ux /= ul; uz /= ul;
      var vx_ = ay * uz - az * uy, vy_ = az * ux - ax * uz, vz_ = ax * uy - ay * ux;
      var H = 44, Rr = 22, rh = 0.62 * H, rim = [], ring = [];
      for (var i = 0; i < 24; i++) {
        var th = i / 24 * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
        var X = ax * rh + Rr * (ux * c + vx_ * s), Y = ay * rh + Rr * (uy * c + vy_ * s), Z = az * rh + Rr * (uz * c + vz_ * s);
        rim.push(P(X, Y, Z)); ring.push(th);
      }
      var tip = P(0, 0, 0), crown = P(ax * H, ay * H, az * H), rc = P(ax * rh, ay * rh, az * rh);
      var body = hull(rim.concat([tip]));
      poly(g, body, DARK);
      /* a highlight down the cone's left */
      g.line(Math.round(tip[0]), Math.round(tip[1]), Math.round(rim[12][0] * 0.6 + rc[0] * 0.4), Math.round(rim[12][1] * 0.6 + rc[1] * 0.4), MID);
      outline(g, body, INK);
      /* the top face: six coloured sectors that turn, a blur when fast */
      var facing = (ay * sp + az * cp) > 0;
      if (facing) {
        if (blur) { poly(g, rim, MID); NM.disc(g, rc[0], rc[1], 4, 2, PAPER); }
        else for (var k = 0; k < 6; k++) {
          var pts = [rc];
          for (var j = 0; j <= 4; j++) { var idx = (k * 4 + j) % 24; pts.push(rim[idx]); }
          poly(g, pts, (k + Math.floor(spin / (Math.PI / 3))) % 2 ? PAPER : MID);
        }
        outline(g, rim, INK);
      }
      g.line(Math.round(rc[0]), Math.round(rc[1]), Math.round(crown[0]), Math.round(crown[1]), INK);
      g.line(Math.round(rc[0]) + 1, Math.round(rc[1]), Math.round(crown[0]) + 1, Math.round(crown[1]), INK);
      g.rect(Math.round(crown[0]) - 1, Math.round(crown[1]) - 1, 3, 2, MID);
    }
    return {
      hint: ["按住 A 绕绳，松手放 · 转着时 A 抽一鞭", "Hold A to wind, let go · A again to whip it"],
      init: function () { st = "rest"; ch = 0; w = 0; x = 80; vx = 0; side = 1; ft = 0; spun = 0; best = 0; whip = 0; cool = 0; msg = null; ph = 0; prec = 0; tilt = 0; },
      update: function (dt, I) {
        whip -= dt; cool -= dt;
        if (st === "rest") {
          if (I.aDown) { st = "wind"; ch = 0; msg = null; }
        } else if (st === "wind") {
          ch = Math.min(1, ch + dt / 1.2);
          if (Math.floor(ch * 10) !== Math.floor((ch - dt / 1.2) * 10)) sfx("charge");
          if (!I.aDown) { st = "spin"; w = 18 + 44 * ch; x = 80; vx = rand(-6, 6); spun = 0; prec = rand(0, 6.28); ph = 0; sfx("whoosh"); }
        } else if (st === "spin") {
          spun += dt;
          w -= (2 + 0.05 * w) * dt;
          if (I.aPress && cool <= 0) { cool = 0.35; whip = 0.14; w = Math.min(70, w + 9); vx += rand(-12, 12); game.sfx({ wave: "noise", from: 3000, to: 900, ms: 45, attack: 1, vol: 0.35 }); }
          vx += I.lx * 50 * dt; vx *= Math.exp(-0.6 * dt);
          x += vx * dt;
          if (x < 28 || x > 132) { x = clamp(x, 28, 132); vx = -vx * 0.6; sfx("clink"); }
          tilt = 0.04 + 0.5 * Math.pow(clamp((20 - w) / 14, 0, 1), 2);
          prec += (3 + 28 / Math.max(w, 1)) * dt;
          ph += w * dt;
          if (w < 6) { st = "fall"; ft = 0; ft0 = tilt; side = Math.cos(prec) >= 0 ? 1 : -1; }
        } else if (st === "fall") {
          ft += dt;
          if (ft > 0.35) {
            st = "rest"; sfx("thud");
            if (spun > best) best = spun;
            msg = t("转了 {s} 秒", "Spun {s} s", { s: spun.toFixed(1) });
          }
        }
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 96);
        var gy = 116;
        if (st === "rest" || st === "wind") {
          if (st === "rest") {
            draw3d(g, x, gy, LIE, side > 0 ? 0 : Math.PI, 0, false);
          } else {
            draw3d(g, 80, gy, 0, 0, 0, false);
            if (st === "wind") {
              /* the string, wound from near the tip upward round the cone, so each turn is wider than the one below
                 it; only the front half of a turn shows, bowed down as the top is seen a little from above */
              var cp = Math.cos(0.42), sp = Math.sin(0.42), rh = 0.62 * 44, turns = Math.max(1, Math.round(ch * 7));
              var end = null;
              for (var k = 0; k < turns; k++) {
                var prev = null;
                for (var j = 0; j <= 12; j++) {
                  var th = Math.PI - j / 12 * Math.PI, hh = 5 + k * 2.6 + (j / 12) * 1.3, r = 22 * hh / rh + 0.5;
                  var pt = [Math.round(80 + r * Math.cos(th)), Math.round(gy - hh * cp + r * Math.sin(th) * sp)];
                  if (prev) g.line(prev[0], prev[1], pt[0], pt[1], PAPER);
                  prev = pt;
                }
                end = prev;
              }
              g.line(end[0], end[1], 136, gy - 34 - Math.round(ch * 6), PAPER);
              NM.gauge(g, 150, 30, 4, 60, ch);
            }
          }
        } else if (st === "spin") {
          NM.disc(g, x, gy + 1, 14, 3, INK);
          draw3d(g, x, gy, tilt, prec, ph, w > 26);
          if (whip > 0) { g.line(Math.round(x) + 26, gy - 30, Math.round(x) + 4, gy - 14, PAPER); g.line(Math.round(x) + 50, gy - 56, Math.round(x) + 26, gy - 30, MID); }
        } else {
          var f = Math.min(1, ft / 0.35);
          draw3d(g, x, gy, ft0 + (LIE - ft0) * f * f, side > 0 ? 0 : Math.PI, 0, false);
        }
        if (st === "spin") g.text(spun.toFixed(1) + t(" 秒", " s"), 80, 20, { align: "center", color: MID });
        else if (msg) {
          g.text(msg, 80, 20, { align: "center", color: PAPER });
          if (best) g.text(t("这次最久 {s} 秒", "Longest now: {s} s", { s: best.toFixed(1) }), 80, 34, { align: "center", color: MID });
        }
      }
    };
  })();

  /* 塑料手镯: a bangle to turn in your fingers and toss up */
  TOYS.bracelet = (function () {
    var yaw, pitch, yv, pv, y, vy, spin, air;
    return {
      hint: ["十字键转 · A 抛起来", "D-pad turns it · A tosses it"],
      init: function () { yaw = 0.5; pitch = 0.9; yv = 0; pv = 0; y = 0; vy = 0; spin = 0; air = false; },
      update: function (dt, I) {
        yv += I.lx * 8 * dt; pv += I.ly * 8 * dt;
        if (I.drag) yv = I.drag * 3;
        if (I.aPress && !air) { air = true; vy = -190; spin = rand(-14, 14); pv += rand(-6, 6); sfx("whoosh"); }
        if (air) {
          vy += 420 * dt; y += vy * dt; yaw += spin * dt;
          if (y >= 0) { y = 0; air = false; sfx("clink"); yv = spin * 0.2; }
        }
        yv *= Math.exp(-2 * dt); pv *= Math.exp(-2 * dt);
        yaw += yv * dt; pitch += pv * dt;
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 108);
        var cx = 80, cy = 70 + y, R = 30, pts = [];
        var cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        NM.disc(g, cx, 118, Math.max(8, 30 - Math.abs(y) / 4), 3, INK);
        for (var i = 0; i < 56; i++) {
          var a = i / 56 * Math.PI * 2, X = Math.cos(a) * R, Y = Math.sin(a) * R, Z = 0;
          var x1 = cy_ * X + sy_ * Z, z1 = -sy_ * X + cy_ * Z;
          var y2 = cp * Y - sp * z1, z2 = sp * Y + cp * z1;
          /* light on the outward side of the tube */
          var nx = cy_ * Math.cos(a), nz1 = -sy_ * Math.cos(a), ny2 = cp * Math.sin(a) - sp * nz1, nz2 = sp * Math.sin(a) + cp * nz1;
          var lit = nx * LX + ny2 * LY + nz2 * LZ;
          pts.push({ x: cx + x1, y: cy - y2, z: z2, lit: lit, gem: i === 0 });
        }
        pts.sort(function (p, q) { return p.z - q.z; });
        pts.forEach(function (p) {
          var r = p.z > 0 ? 3 : 2.4, tone = p.z < -6 ? DARK : p.lit > 0.45 ? PAPER : MID;
          if (p.gem) { g.circle(Math.round(p.x), Math.round(p.y), 5, INK, true); g.circle(Math.round(p.x), Math.round(p.y), 4, p.z > -6 ? PAPER : MID, true); g.pixel(Math.round(p.x) - 1, Math.round(p.y) - 2, INK); return; }
          g.circle(Math.round(p.x), Math.round(p.y), Math.round(r), INK, true);
          g.circle(Math.round(p.x), Math.round(p.y), Math.round(r - 1), tone, true);
        });
      }
    };
  })();

  /* 厚纸网: a tub with four goldfish; dip the thick scoop and they scatter, hold it still and they come to look */
  TOYS.poi = (function () {
    /* a thick paper net does not tear: lift it while a fish is over it and the fish is yours for a moment,
       flapping in the net, then it drops back into the tub */
    var fish, p, ripples, still, caught, CX = 80, CY = 70, RX = 66, RY = 46, NR = 9;
    function inTub(x, y, m) { var ex = (x - CX) / (RX - m), ey = (y - CY) / (RY - m); return ex * ex + ey * ey <= 1; }
    function drawFish(g, f) {
      var c = Math.cos(f.h), s = Math.sin(f.h) * 0.75, L = f.len, W = f.w;
      for (var i = 0; i <= L; i++) {
        var u = i / L, half = W * Math.sin(Math.min(1, u * 1.4) * Math.PI) * (1 - u * 0.3);
        var bx = f.x + c * (L / 2 - i), by = f.y + s * (L / 2 - i), wave = Math.sin(f.wig - u * 3) * u * 1.2;
        for (var w = -Math.ceil(half); w <= Math.ceil(half); w++) g.pixel(Math.round(bx - s * (w + wave)), Math.round(by + c * (w + wave)), f.tone);
      }
      if (f.tone !== INK) g.pixel(Math.round(f.x + c * (L / 2 - 1)), Math.round(f.y + s * (L / 2 - 1)), INK);
    }
    function dropFish(f) {
      f.held = 0; f.flee = 1; f.h = rand(0, 6.28); f.look = 0;
      if (!inTub(f.x, f.y, 6)) { f.x = CX; f.y = CY; }
      ripples.push({ x: f.x, y: f.y, t: 0 }); sfx("splash");
    }
    return {
      hint: ["十字键移网 · 按住 A 放进水 · 等鱼游到网上 · 松手捞起来", "D-pad moves the scoop · Hold A to dip it · Wait for a fish · Let go to lift it"],
      init: function () {
        fish = [];
        for (var i = 0; i < 4; i++) fish.push({ x: CX + rand(-40, 40), y: CY + rand(-20, 20), h: rand(0, 6.28), sp: rand(8, 13), wig: rand(0, 6), flee: 0, len: i === 3 ? 11 : 7, w: i === 3 ? 3.4 : 2.2, tone: i === 2 ? INK : PAPER, look: 0, held: 0 });
        p = { x: 80, y: 100, down: false }; ripples = []; still = 0; caught = 0;
      },
      update: function (dt, I) {
        var mx = I.lx * 50 * dt, my = I.ly * 50 * dt;
        if (I.ptr) { mx = (I.ptr.x - p.x) * Math.min(1, dt * 10); my = (I.ptr.y - p.y) * Math.min(1, dt * 10); }
        var nx = p.x + mx, ny = p.y + my;
        if (inTub(nx, ny, 6)) { p.x = nx; p.y = ny; }
        var moving = Math.abs(mx) + Math.abs(my) > 0.05;
        if (I.aDown !== p.down) {
          var lifting = p.down && !I.aDown;
          p.down = I.aDown;
          /* dipping again lets go of a fish still in the net */
          if (p.down) fish.forEach(function (f) { if (f.held > 0) dropFish(f); });
          /* lifting: the fish whose body is over the net comes up with it, the nearest if two are */
          var got = null, best = NR;
          if (lifting) fish.forEach(function (f) { var d = Math.hypot((f.x - p.x), (f.y - p.y) / 0.85); if (d < best) { best = d; got = f; } });
          if (got) { got.h0 = Math.cos(got.h) >= 0 ? 0 : Math.PI; got.held = 1.6; caught++; sfx("catch"); NM.burst(p.x, p.y, 6, PAPER, 30); }
          else { ripples.push({ x: p.x, y: p.y, t: 0 }); sfx("splash"); }
          still = 0;
        }
        if (p.down && moving && Math.random() < dt * 4) ripples.push({ x: p.x, y: p.y, t: 0 });
        still = p.down && !moving ? still + dt : 0;
        ripples.forEach(function (r) { r.t += dt; });
        ripples = ripples.filter(function (r) { return r.t < 1.2; });
        fish.forEach(function (f) {
          if (f.held > 0) {
            f.wig += dt * 22; f.h = (f.h0 || 0) + Math.sin(game.time * 9) * 0.35;      /* lying on its side, flapping */
            f.x = p.x; f.y = p.y + 1; f.held -= dt;
            if (f.held <= 0) dropFish(f);
            return;
          }
          f.wig += dt * (6 + f.flee * 10);
          var dxp = p.x - f.x, dyp = p.y - f.y, dp = Math.sqrt(dxp * dxp + dyp * dyp);
          ripples.forEach(function (r) { var d = Math.hypot(r.x - f.x, r.y - f.y); if (r.t < 0.4 && d < 30) { f.flee = 1; f.h = Math.atan2(f.y - r.y, f.x - r.x) + rand(-0.4, 0.4); } });
          var target = null;
          if (still > 1 && dp < 90 && dp > 5 && f.flee < 0.2) target = Math.atan2(dyp, dxp);      /* a still net in a calm tub: any fish may come */
          if (target != null) { var dh = Math.atan2(Math.sin(target - f.h), Math.cos(target - f.h)); f.h += clamp(dh, -3 * dt, 3 * dt); }
          else f.h += Math.sin(game.time * 0.7 + f.wig * 0.1) * dt * 0.8;
          var sp = f.sp * (1 + f.flee * 3) * (target != null ? 0.6 : 1);
          if (still > 1 && dp <= 5) { sp = 0.5; f.look += dt; if (f.look > 0.8) { f.look = 0; sfx("plink"); ripples.push({ x: f.x, y: f.y, t: 0.6 }); } }
          f.flee = Math.max(0, f.flee - dt);
          var fx = f.x + Math.cos(f.h) * sp * dt, fy = f.y + Math.sin(f.h) * sp * dt * 0.75;
          if (inTub(fx, fy, 6)) { f.x = fx; f.y = fy; } else f.h += Math.PI * 0.6;
        });
      },
      draw: function (g) {
        g.clear(INK);
        if (caught) g.text(t("捞起 {n} 条", "Caught {n}", { n: caught }), 3, 16, { color: MID });
        NM.disc(g, CX, CY + 4, RX + 4, RY + 5, DARK);
        NM.disc(g, CX, CY, RX, RY, MID);
        NM.ellipse(g, CX, CY, RX, RY, PAPER);
        g.dither(CX - 50, CY - 30, 100, 60, DARK, 1);
        fish.forEach(function (f) { if (!(f.held > 0)) drawFish(g, f); });
        ripples.forEach(function (r) { var rr = 3 + r.t * 22; NM.ellipse(g, r.x, r.y, rr, rr * 0.7, r.t < 0.6 ? PAPER : DARK); });
        var x = Math.round(p.x), y = Math.round(p.y), R = 9;
        if (p.down) { g.dither(x - R + 1, y - R + 3, R * 2 - 1, R * 2 - 5, PAPER, 1); NM.ellipse(g, x, y, R, R * 0.85, INK, null, true); }
        else { NM.disc(g, x + 2, y + 3, R, R * 0.8, INK); NM.disc(g, x, y, R - 1, R * 0.85 - 1, PAPER); NM.ellipse(g, x, y, R, R * 0.85, INK, null, true); }
        g.line(x + 6, y + 6, x + 18, y + 18, INK); g.line(x + 7, y + 6, x + 19, y + 18, MID);
        /* a fish in the lifted net flaps on the wet paper */
        fish.forEach(function (f) {
          if (!(f.held > 0)) return;
          /* dark on the wet paper, with an ink edge, hopping as it flaps */
          var hop = Math.abs(Math.sin(game.time * 9)) * 2, tone = f.tone;
          var o = { x: f.x, y: f.y - hop, h: f.h, len: Math.max(11, f.len + 2), w: Math.max(3, f.w + 0.6), wig: f.wig, tone: INK };
          [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { o.x = f.x + d[0]; o.y = f.y - hop + d[1]; drawFish(g, o); });
          o.x = f.x; o.y = f.y - hop; o.tone = tone === INK ? INK : DARK; drawFish(g, o);
          if (o.tone === INK) { o.len -= 2; o.w -= 1; o.tone = DARK; drawFish(g, o); }
        });
      }
    };
  })();

  /* 护腕: a terry wristband; stretch it with the D-pad and let it snap back */
  TOYS.wrist = (function () {
    var W, H, wv, hv, prevStretch;
    return {
      hint: ["十字键拉长拉高，松手弹回 · A 捏一下", "D-pad stretches it, let go · A squeezes"],
      init: function () { W = 24; H = 14; wv = 0; hv = 0; prevStretch = false; },
      update: function (dt, I) {
        var wt = 24 + (I.lx ? 18 : 0), ht = 14 + (I.ly ? 9 : 0);
        if (I.drag) wv += I.drag * 2;
        var stretched = W > 34 || H > 19;
        if (prevStretch && !I.lx && !I.ly) { game.sfx({ wave: "noise", from: 1400, to: 300, ms: 60, attack: 1, vol: 0.3 }); }
        prevStretch = !!(I.lx || I.ly) && stretched;
        if (I.aPress) { wv -= 70; hv += 50; sfx("thud"); }
        wv += (110 * (wt - W) - 5 * wv) * dt; hv += (110 * (ht - H) - 5 * hv) * dt;
        W += wv * dt; H += hv * dt;
        W = clamp(W, 10, 50); H = clamp(H, 6, 30);
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 104);
        var cx = 80, cy = 70, ry = 7;
        NM.disc(g, cx, cy + H + 2, W + 3, ry, INK);
        NM.disc(g, cx, cy + H, W, ry, MID);
        g.rect(Math.round(cx - W), Math.round(cy - H), Math.round(2 * W) + 1, Math.round(2 * H), MID);
        g.dither(Math.round(cx - W + 2), Math.round(cy - H + 2), Math.round(2 * W) - 3, Math.round(2 * H) - 2, PAPER, 1);
        g.rect(Math.round(cx - W), Math.round(cy - H), 3, Math.round(2 * H), DARK);
        g.rect(Math.round(cx + W) - 2, Math.round(cy - H), 3, Math.round(2 * H), DARK);
        for (var x = -Math.floor(W); x <= Math.floor(W); x++) {
          var dy = ry * Math.sqrt(Math.max(0, 1 - (x * x) / (W * W)));
          [-H / 3, H / 3].forEach(function (o) { g.rect(Math.round(cx + x), Math.round(cy + o + dy - 1), 1, 2, DARK); });
        }
        NM.disc(g, cx, cy - H, W, ry, PAPER);
        NM.disc(g, cx, cy - H, W - 4, ry - 2.5, INK);
        NM.ellipse(g, cx, cy - H, W, ry, INK);
        g.line(Math.round(cx - W), Math.round(cy - H), Math.round(cx - W), Math.round(cy + H), INK);
        g.line(Math.round(cx + W), Math.round(cy - H), Math.round(cx + W), Math.round(cy + H), INK);
        NM.ellipse(g, cx, cy + H, W, ry, INK, "front");
      }
    };
  })();

  /* 小铃铛: push it and it swings; the clapper swings on its own and rings it where it strikes */
  TOYS.bell = (function () {
    var b, bv, c, cv, cool, LIM = 0.42, PX = 80, PY = 30;
    return {
      hint: ["←→ 推它 · A 敲一下", "Left/right push it · A taps it"],
      init: function () { b = 0; bv = 0; c = 0; cv = 0; cool = 0; },
      update: function (dt, I) {
        cool -= dt;
        var push = I.lx * 4.5;
        if (I.drag) bv += I.drag * 0.05;
        if (I.aPress) { bv += rand(-0.5, 0.5); cv += (Math.random() < 0.5 ? -1 : 1) * 4; }
        bv += (-9 * Math.sin(b) - 0.5 * bv + push) * dt; b += bv * dt;
        cv += (-12 * Math.sin(c) - 0.15 * cv) * dt; c += cv * dt;
        var rel = c - b;
        if (Math.abs(rel) > LIM) {
          var vr = cv - bv;
          c = b + (rel > 0 ? LIM : -LIM);
          if (vr * rel > 0) {
            if (Math.abs(vr) > 0.4 && cool <= 0) {
              cool = 0.09;
              var v = Math.min(0.5, 0.06 + Math.abs(vr) / 8);
              game.sfx({ wave: "triangle", from: 1568, to: 1555, ms: 700, attack: 2, decay: 650, vol: v, vibrato: { depth: 0.3, rate: 7 } });
            }
            cv = bv - 0.35 * vr; bv += 0.08 * vr;
          }
        }
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 118);
        g.rect(40, PY - 12, 80, 3, DARK); g.rect(40, PY - 12, 80, 1, MID);
        g.line(PX, PY - 9, PX, PY, MID);
        /* the clapper first: only its ball shows, at the mouth */
        var L = 44, kx = PX + Math.sin(c) * L, ky = PY + Math.cos(c) * L;
        g.line(PX, PY, Math.round(kx), Math.round(ky), INK);
        spriteRot(g, A.bell, PX, PY, -b, 4, 7.5, 0.5, 13);
        g.circle(Math.round(kx), Math.round(ky), 4, INK, true); g.circle(Math.round(kx), Math.round(ky), 3, MID, true); g.pixel(Math.round(kx) - 1, Math.round(ky) - 1, PAPER);
      }
    };
  })();

  /* 铁皮青蛙: press A to wind its key, a click a turn; it hops once a turn when you stop */
  TOYS.tinfrog = (function () {
    var winds, key, idle, x, dir, hop, hops, hy, squash;
    return {
      hint: ["连按 A 上弦 · 停手就跳 · ←→ 掉头", "Tap A to wind it · Stop, it hops · Left/right turn it"],
      init: function () { winds = 0; key = 0; idle = 0; x = 80; dir = 1; hop = -1; hops = 0; hy = 0; squash = 0; },
      update: function (dt, I) {
        if (I.lPress) dir = -1; if (I.rPress) dir = 1;
        if (I.aPress && hops === 0) { winds = Math.min(8, winds + 1); key += Math.PI / 2; idle = 0; sfx("pin"); }
        if (hops === 0 && winds > 0) { idle += dt; if (idle > 0.7) { hops = winds; winds = 0; hop = 0; squash = 0.15; } }
        if (hops > 0) {
          key -= dt * 6;
          if (squash > 0) { squash -= dt; hy = 0; return; }
          hop += dt / 0.32;
          hy = Math.sin(Math.min(1, hop) * Math.PI) * 16;
          x += dir * 34 * dt;
          if (x < 24) { x = 24; dir = 1; } if (x > 136) { x = 136; dir = -1; }
          if (hop >= 1) {
            hops--; hy = 0; hop = 0; sfx("plink");
            if (hops > 0) squash = 0.12; else game.sfx({ wave: "noise", from: 300, to: 120, ms: 60, vol: 0.2 });
          }
        }
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 100);
        var by = 125 - Math.round(hy), sq = squash > 0 && hops > 0;
        NM.disc(g, x, 117, 18 - hy / 3, 3, INK);
        NM.spriteScaled(g, A.tinfrog, Math.round(x), by + (sq ? 1 : 0), sq ? 2.6 : 3, { flip: dir < 0 });
        /* the key on its back */
        var kx = Math.round(x - dir * 2), ky = by - 34, kl = 6;
        g.line(kx, ky + 4, kx, ky, DARK);
        var ca = Math.cos(key);
        g.rect(Math.round(kx - Math.abs(ca) * kl), ky - 4, Math.max(1, Math.round(Math.abs(ca) * kl * 2)), 4, PAPER);
        g.frame(Math.round(kx - Math.abs(ca) * kl) - 1, ky - 5, Math.max(1, Math.round(Math.abs(ca) * kl * 2)) + 2, 6, INK);
        if (winds) for (var i = 0; i < winds; i++) g.rect(4 + i * 6, 20, 4, 4, PAPER);
      }
    };
  })();

  /* 万花筒: beads tumble in the cell at the end; two mirrors at 30 degrees make twelve of them */
  TOYS.scope = (function () {
    var beads, rot, rv, lut = null, tex = new Uint8Array(40 * 40), CX = 80, CY = 70, R = 50, dirty = true, moving = 0;
    var CC = [0.5, 0.25], CR = 0.62, T0x = -0.15, T0y = -0.4, TS = 1.3;
    function build() {
      lut = [];
      for (var y = -R; y <= R; y++) for (var x = -R; x <= R; x++) {
        var r2 = x * x + y * y; if (r2 > R * R) continue;
        lut.push(x, y, Math.sqrt(r2) / R, Math.atan2(y, x));
      }
    }
    function shake(k) { beads.forEach(function (b) { b.vx += rand(-k, k); b.vy += rand(-k, k); }); dirty = true; }
    return {
      hint: ["←→ 转筒 · A 摇一摇", "Left/right turn it · A shakes it"],
      init: function () {
        if (!lut) build();
        rot = 0; rv = 0; beads = [];
        var tones = [PAPER, PAPER, PAPER, INK, INK, DARK, PAPER, INK, PAPER, DARK, INK, PAPER, MID];
        for (var i = 0; i < 13; i++) beads.push({ x: CC[0] + rand(-0.3, 0.3), y: CC[1] + rand(-0.3, 0.3), vx: 0, vy: 0, r: rand(0.07, 0.15), tone: tones[i] });
        dirty = true;
      },
      update: function (dt, I) {
        rv += I.lx * 3 * dt; rv *= Math.exp(-3 * dt);
        if (I.drag) rv = I.drag * 0.7;
        rot += rv * dt;
        if (Math.abs(rv) > 0.01) dirty = true;
        if (I.aPress) { shake(1.6); game.sfx({ wave: "noise", from: 2500, to: 1500, ms: 80, vol: 0.18 }); }
        /* gravity in the tube's frame: down on the screen, turned back by the tube's angle */
        var gx = Math.sin(rot) * 2.2, gy = Math.cos(rot) * 2.2, energy = 0;
        beads.forEach(function (b) {
          b.vx += gx * dt; b.vy += gy * dt;
          b.vx *= Math.exp(-1.2 * dt); b.vy *= Math.exp(-1.2 * dt);
          b.x += b.vx * dt; b.y += b.vy * dt;
          var dx = b.x - CC[0], dy = b.y - CC[1], d = Math.sqrt(dx * dx + dy * dy), lim = CR - b.r;
          if (d > lim) { var nx = dx / d, ny = dy / d; b.x = CC[0] + nx * lim; b.y = CC[1] + ny * lim; var vn = b.vx * nx + b.vy * ny; if (vn > 0) { b.vx -= 1.4 * vn * nx; b.vy -= 1.4 * vn * ny; } }
        });
        for (var i = 0; i < beads.length; i++) for (var j = i + 1; j < beads.length; j++) {
          var p = beads[i], q = beads[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy), m = (p.r + q.r) * 0.9;
          if (d < m && d > 1e-4) { var push = (m - d) / 2, nx = dx / d, ny = dy / d; p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push; }
        }
        beads.forEach(function (b) { energy += b.vx * b.vx + b.vy * b.vy; });
        if (energy > 0.004) { dirty = true; moving += dt; if (moving > 0.12 && energy > 0.05) { moving = 0; game.sfx({ wave: "noise", from: 3000, to: 2500, ms: 15, vol: 0.06 }); } }
      },
      draw: function (g) {
        g.clear(INK);
        if (dirty) {
          tex.fill(MID);
          beads.forEach(function (b) {
            var x0 = Math.floor((b.x - b.r - T0x) / TS * 40), x1 = Math.ceil((b.x + b.r - T0x) / TS * 40);
            var y0 = Math.floor((b.y - b.r - T0y) / TS * 40), y1 = Math.ceil((b.y + b.r - T0y) / TS * 40);
            for (var y = Math.max(0, y0); y <= Math.min(39, y1); y++) for (var x = Math.max(0, x0); x <= Math.min(39, x1); x++) {
              var u = T0x + (x + 0.5) / 40 * TS, v = T0y + (y + 0.5) / 40 * TS, du = u - b.x, dv = v - b.y, d2 = du * du + dv * dv;
              if (d2 < b.r * b.r) tex[y * 40 + x] = d2 > b.r * b.r * 0.7 && b.tone !== INK ? INK : b.tone;
            }
          });
          dirty = false;
        }
        var seg = Math.PI / 6;
        for (var i = 0; i < lut.length; i += 4) {
          var a = lut[i + 3] - rot, r = lut[i + 2];
          a = ((a % (2 * seg)) + 2 * seg) % (2 * seg);
          if (a > seg) a = 2 * seg - a;
          var u = r * Math.cos(a), v = r * Math.sin(a);
          var tx = Math.floor((u - T0x) / TS * 40), ty = Math.floor((v - T0y) / TS * 40);
          g.pixel(CX + lut[i], CY + lut[i + 1], tex[clamp(ty, 0, 39) * 40 + clamp(tx, 0, 39)]);
        }
        g.circle(CX, CY, R + 1, INK); g.circle(CX, CY, R + 2, DARK); g.circle(CX, CY, R + 3, DARK); g.circle(CX, CY, R + 4, MID);
      }
    };
  })();

  /* the three figures */
  TOYS.cat = figureToy(CAT, 30, {
    hint: ["←→↑↓ 转着看 · A 招手 / 停下", "D-pad turns it · A waves / stops"],
    press: function (S) { S.on = !S.on; sfx(S.on ? "ticket" : "tap"); },
    step: function (S, dt) {
      if (S.on || Math.abs(Math.sin(S.ph * 4)) > 0.05) S.ph += dt;
      var c = Math.floor(S.ph * 4 / Math.PI);
      if (S.on && c !== S.tick) { S.tick = c; if (c % 2 === 0) game.sfx({ wave: "triangle", from: 2200, to: 2100, ms: 40, vol: 0.08 }); }
    },
    pose: function (S, v) { v.grp.paw = { axis: "x", ang: 0.85 * Math.pow(Math.sin(S.ph * 4), 2), pivot: [11, 31, 4] }; }
  });
  TOYS.tiger = figureToy(TIGER, 22, {
    hint: ["←→↑↓ 转着看 · A 让它点头", "D-pad turns it · A makes it nod"],
    press: function (S) { S.t = 0; game.sfx({ wave: "noise", from: 220, to: 90, ms: 380, attack: 30, vol: 0.35 }); },
    step: function () {},
    pose: function (S, v) {
      var nod = S.t < 1.4 ? 0.32 * Math.sin(S.t * 11) * Math.exp(-2.5 * S.t) : 0;
      v.grp.head = { axis: "x", ang: nod, pivot: [0, 24, 8] };
      v.grp.tail = { axis: "y", ang: 0.45 * Math.sin(game.time * 3), pivot: [0, 21, -19] };
    }
  });
  TOYS.bear = figureToy(BEAR, 30, {
    hint: ["←→↑↓ 转着看 · A 捏一下", "D-pad turns it · A gives it a squeeze"],
    press: function (S) { S.t = 0; game.sfx({ wave: "triangle", from: 900, to: 1400, ms: 140, vol: 0.3 }); },
    step: function () {},
    pose: function (S, v) {
      var sy = S.t < 2 ? 1 - 0.2 * Math.exp(-4.5 * S.t) * Math.cos(15 * S.t) : 1;
      v.sy = sy; v.sx = 1 / Math.sqrt(sy);
    }
  });

  /* a capsule toy: held up close, A turns it over */
  function capToy(C) {
    var flip, hop;
    return {
      hint: ["A 翻过来看看", "A turns it over"],
      init: function () { flip = false; hop = 0; },
      update: function (dt, I) { hop = Math.max(0, hop - dt); if (I.aPress) { flip = !flip; hop = 0.3; sfx("plink"); } },
      draw: function (g) {
        g.clear(INK);
        table(g, 108);
        NM.disc(g, 80, 117, 26, 4, INK);
        var by = 114 - Math.round(Math.sin(hop / 0.3 * Math.PI) * 12) + Math.round(Math.sin(game.time * 2) * 1);
        NM.spriteScaled(g, A[C.id], 80, by, 6, { flip: flip });
      }
    };
  }

  /* a soft toy from the claw machine: squeeze it and it squeaks, left and right turn it round */
  function plushToy(C) {
    var sq, flip;
    return {
      hint: ["A 捏一捏 · ←→ 转过来", "A squeezes · left/right turns"],
      init: function () { sq = 0; flip = false; },
      update: function (dt, I) {
        sq = Math.max(0, sq - dt * 3);
        if (I.aPress) { sq = 1; game.sfx({ wave: "square", duty: 1, from: 1500, to: 1900, ms: 90, vol: 0.2 }); }
        if (I.lPress || I.rPress || Math.abs(I.drag) > 6) flip = !flip;
      },
      draw: function (g) {
        g.clear(INK);
        table(g, 108);
        NM.disc(g, 80, 117, 30, 4, INK);
        var spr = A[C.id], sc = 7, w = Math.round(spr.w * sc * (1 + sq * 0.18)), h = Math.round(spr.h * sc * (1 - sq * 0.22));
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
          var sx = Math.floor(x * spr.w / w), sy = Math.floor(y * spr.h / h), v = spr.px[sy * spr.w + (flip ? spr.w - 1 - sx : sx)];
          if (v !== 255) g.pixel(80 - (w >> 1) + x, 116 - h + y, v);
        }
      }
    };
  }

  /* ---------------- the scene ---------------- */
  var cur = null, which = 0, back = null, ptr = null, hintT = 0;
  function leaveToy() { game.go("shelf", { sel: which, from: back ? "street" : null, x: back ? back.x : 0 }); }
  NM.toyFor = function (i) {
    if (i >= 20) return plushToy(NM.PLUSH[i - 20]);
    if (i < 12) return TOYS[NM.PRIZES[i].id] || null;
    return capToy(NM.CAPS[i - 12]);
  };
  game.scene("toy", {
    enter: function (args) {
      which = args.sel; back = args.from === "street" ? { x: args.x } : null;
      cur = NM.toyFor(which); cur.init(); ptr = null; hintT = 0;
      NM.bands = null; NM.leave(leaveToy);
    },
    update: function (dt) {
      dt = Math.min(dt, 0.05);
      hintT += dt;
      if (game.pressed("b")) { sfx("tap"); leaveToy(); return; }
      var I = { lx: (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0), ly: (game.btn("down") ? 1 : 0) - (game.btn("up") ? 1 : 0),
        lPress: game.pressed("left"), rPress: game.pressed("right"),
        aDown: game.btn("a"), aPress: game.pressed("a"), drag: 0, ptr: null };
      /* a finger: a tap or a hold is A, a sideways drag turns the toy */
      var p = game.pointer;
      if (NM.worldTap() && p.y < GY) ptr = { x0: p.x, lx: p.x, moved: false };
      if (ptr) {
        if (p.down) {
          var d = p.x - ptr.lx; ptr.lx = p.x;
          if (Math.abs(p.x - ptr.x0) > 4) ptr.moved = true;
          if (ptr.moved) I.drag = d; else { I.aDown = true; if (!ptr.pressedOnce) { ptr.pressedOnce = true; I.aPress = true; } }
          I.ptr = { x: p.x, y: p.y };
        } else ptr = null;
      }
      cur.update(dt, I);
    },
    draw: function (g) {
      cur.draw(g);
      var name = which >= 20 ? T(NM.PLUSH[which - 20]) : which < 12 ? T(NM.PRIZES[which]) : T(NM.CAPS[which - 12]);
      g.rect(0, 0, 160, HUD, INK); g.rect(0, HUD - 1, 160, 1, DARK);
      g.text(name, 3, 1, { color: PAPER });
      g.text(t("B 放回", "B: back"), 157, 1, { color: MID, align: "right" });
      g.rect(0, GY, 160, 144 - GY, INK); g.rect(0, GY, 160, 1, DARK);
      /* one part of the hint at a time when the whole does not fit */
      var h = T({ zh: cur.hint[0], en: cur.hint[1] }), show = h;
      if (g.measure(h) > 156) { var parts = h.split(" · "); show = parts[Math.floor(hintT / 2.5) % parts.length]; }
      g.text(show, 80, GY + 2, { align: "center", color: MID });
    }
  });
})();
