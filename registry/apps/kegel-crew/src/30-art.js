/* 劲肛团 / Kegel Crew: the office, drawn with lo-game's primitives so the squeeze can lift the figure smoothly.
   Tones: 0 ink, 1 dark, 2 mid, 3 paper. */
var ART = (function () {
  "use strict";
  var INK = 0, DARK = 1, MID = 2, PAPER = 3;
  var CREW_X = [10, 28, 120, 138, 154];
  function lerp(a, b, t) { return a + (b - a) * t; }
  function thick(g, x0, y0, x1, y1, r, c) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (var i = 0; i <= n; i++) {
      var x = Math.round(lerp(x0, x1, i / n)), y = Math.round(lerp(y0, y1, i / n));
      g.rect(x - r, y - r, r * 2 + 1, r * 2 + 1, c);
    }
  }
  function disc(g, cx, cy, r, c, keep) {
    for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r + r && (!keep || keep(x, y))) g.pixel(cx + x, cy + y, c);
    }
  }

  /* a coworker behind the partition: the back of a head while busy, a face once in the crew, eyes shut tight on a squeeze */
  function coworker(g, i, x, y, inCrew, sq, pop) {
    var cy = y - Math.round(2 * sq);
    disc(g, x, cy, 4, INK);
    if (inCrew) {
      disc(g, x, cy, 3, PAPER, function (dx, dy) { return dy >= -1 || (i === 2 && dy >= -3); });
      if (sq > 0.5) { g.rect(x - 2, cy, 2, 1, INK); g.rect(x + 1, cy, 2, 1, INK); g.rect(x - 1, cy + 2, 3, 1, INK); }
      else { g.pixel(x - 1, cy, INK); g.pixel(x + 1, cy, INK); g.pixel(x, cy + 2, INK); }
      if (i === 4) { g.rect(x - 3, cy - 1, 7, 1, INK); }
    } else {
      g.pixel(x + (i % 2 ? 3 : -3), cy + 1, PAPER);          /* an ear: they face their screen */
    }
    if (i === 0) disc(g, x, cy - 5, 1, INK);                  /* a bun */
    if (i === 1) g.rect(x - 5, cy - 3, 4, 1, INK);            /* a cap's brim */
    if (i === 3) { g.rect(x - 4, cy, 1, 5, INK); g.rect(x + 4, cy, 1, 5, INK); }
    if (pop > 0) { g.rect(x, cy - 12, 1, 4, INK); g.pixel(x, cy - 7, INK); }
  }

  /* the office, 160 x 56 from row oy. st: {t, sq 0-1 (the player), crew n, crewSq 0-1, pops [5], holdT} */
  function office(g, oy, st) {
    var t = st.t || 0, sq = st.sq || 0;
    g.rect(0, oy, 160, 48, PAPER);
    /* the clock on the wall runs with the song */
    disc(g, 82, oy + 7, 5, INK); disc(g, 82, oy + 7, 4, PAPER);
    var a = (st.clock || 0) * Math.PI * 2;
    g.line(82, oy + 7, Math.round(82 + Math.sin(a) * 3), Math.round(oy + 7 - Math.cos(a) * 3), INK);
    g.line(82, oy + 7, 82, oy + 5, INK);
    /* a plant on the far partition */
    g.rect(98, oy + 17, 5, 5, DARK);
    disc(g, 100, oy + 13, 3, MID); g.pixel(99, oy + 11, DARK); g.pixel(102, oy + 13, DARK);
    for (var i = 0; i < 5; i++) {
      var inC = i < (st.crew || 0);
      coworker(g, (i + (st.seed || 0)) % 5, CREW_X[i], oy + 18, inC, inC ? (st.crewSq || 0) : 0, st.pops ? st.pops[i] : 0);
    }
    g.rect(0, oy + 22, 160, 14, MID);
    g.rect(0, oy + 22, 160, 1, INK);
    for (var p = 19; p < 160; p += 36) g.rect(p, oy + 23, 1, 13, DARK);
    g.rect(0, oy + 48, 160, 8, DARK);
    g.rect(0, oy + 48, 160, 1, INK);
    g.dither(0, oy + 50, 160, 6, INK, 1);

    /* the desk, the laptop and a mug */
    g.rect(60, oy + 33, 60, 3, INK);
    g.rect(114, oy + 36, 2, 12, INK);
    g.rect(88, oy + 32, 14, 1, INK);
    thick(g, 102, oy + 31, 105, oy + 21, 1, DARK);
    g.frame(109, oy + 27, 5, 6, INK); g.rect(110, oy + 28, 3, 4, PAPER); g.pixel(114, oy + 29, INK);
    if (sq < 0.3 && (Math.floor(t * 2) % 2 === 0)) { g.pixel(111, oy + 25, MID); g.pixel(112, oy + 23, MID); }

    /* the chair */
    g.rect(38, oy + 20, 4, 13, DARK);
    g.rect(41, oy + 20, 1, 17, INK);
    g.rect(40, oy + 37, 18, 3, INK);
    g.rect(48, oy + 40, 2, 6, INK);
    g.rect(42, oy + 46, 14, 2, INK);

    /* the player: slumped when relaxed, sitting up straight on a squeeze */
    var sx = Math.round(lerp(56, 50, sq)), sy = Math.round(lerp(17, 13, sq));
    g.rect(46, oy + 31, 17, 6, DARK);                    /* thigh */
    g.rect(58, oy + 35, 5, 11, DARK);                    /* shin */
    g.rect(57, oy + 45, 9, 3, INK);                      /* shoe */
    thick(g, 48, oy + 31, sx, oy + sy + 3, 4, INK);
    thick(g, 48, oy + 31, sx, oy + sy + 3, 3, MID);
    var hx = sx + Math.round(lerp(5, 2, sq)), hy = oy + sy - Math.round(lerp(5, 7, sq));
    thick(g, sx + 1, oy + sy + 3, 86, oy + 30, 1, DARK);  /* arm to the keyboard */
    g.rect(85, oy + 29, 3, 2, PAPER);
    disc(g, hx, hy, 5, INK);
    disc(g, hx, hy, 4, PAPER, function (dx, dy) { return dx > -2 && dy > -2; });
    if (sq > 0.5) {
      g.rect(hx + 1, hy, 3, 1, INK); g.rect(hx + 1, hy - 2, 3, 1, INK); g.rect(hx + 2, hy + 2, 2, 1, INK);
      if ((st.holdT || 0) > 1.6) { var d = Math.floor(t * 5) % 4; g.pixel(hx - 6, hy - 2 + d, INK); g.pixel(hx - 6, hy - 1 + d, MID); }
      var k = Math.floor(t * 10) % 4;                     /* lifting: little chevrons rise under the seat */
      for (var c = 0; c < 2; c++) {
        var yy = oy + 46 - ((k + c * 2) % 4) * 2;
        g.pixel(46, yy + 1, INK); g.pixel(47, yy, INK); g.pixel(48, yy - 1, INK); g.pixel(49, yy, INK); g.pixel(50, yy + 1, INK);
      }
    } else {
      g.pixel(hx + 2, hy, INK); g.pixel(hx + 3, hy + 2, INK);
    }
  }

  /* the scenery around the world: a ceiling with lamps above, the office carpet below. Every pixel on every call. */
  function bands(s, st) {
    s.clear(DARK);
    var top = st.y, bot = st.y + st.worldH, bh = st.h - bot;
    s.rect(0, 0, st.w, top, INK);
    s.dither(0, Math.max(0, top - 12), st.w, Math.min(12, top), DARK, 2);
    if (top >= 6) for (var x = 8; x < st.w; x += 40) { s.rect(x, top - 5, 18, 2, PAPER); s.rect(x + 2, top - 3, 14, 1, MID); }
    s.rect(0, bot, st.w, bh, DARK);
    s.rect(0, bot, st.w, 2, INK);
    for (var cy = bot + 10; cy < st.h; cy += 14) s.dither(0, cy, st.w, 2, INK, 2);
    if (st.x > 0) { s.rect(0, top, st.x, st.worldH, DARK); s.rect(st.x + st.worldW, top, st.w - st.x - st.worldW, st.worldH, DARK); }
  }

  /* the title's picture: Coach Lift in front, the whole crew sitting up together behind. 160 x 240, tall enough to
     cover a phone edge to edge; the name goes on the wall, the menu on the calm floor */
  var COVER_W = 160, COVER_H = 240;
  function cover(g, t) {
    var beat = t * 100 / 60, on = Math.floor(beat) % 2 === 0, ph = beat - Math.floor(beat);
    var sq = on ? Math.min(1, ph * 4) : Math.max(0, 1 - ph * 4);
    g.rect(0, 0, COVER_W, COVER_H, PAPER);
    office(g, 80, { t: t, sq: sq, crew: 5, crewSq: sq, clock: t / 60, holdT: 0 });
    g.rect(0, 136, COVER_W, COVER_H - 136, PAPER);
    for (var y = 150; y < COVER_H; y += 18) g.rect(0, y, COVER_W, 1, MID);
    coach(g, 100, 100, on ? "up" : "hold", on && ph < 0.4);
  }

  /* Coach Lift: a headband, a headset and a tank top, in the cue box. pose: "up" (a fist up on a squeeze), "hold"
     (both arms flexed), "relax" (arms loose and open) or "idle"; shout opens the mouth. 40 x 52 from x, y. */
  function coach(g, x, y, pose, shout) {
    var cx = x + 20, cy = y + 12;
    var arms = {
      up: [[x + 11, y + 25, x + 5, y + 38], [x + 29, y + 25, x + 36, y + 4]],
      hold: [[x + 11, y + 25, x + 2, y + 24, x + 3, y + 14], [x + 29, y + 25, x + 38, y + 24, x + 37, y + 14]],
      relax: [[x + 11, y + 25, x + 1, y + 40], [x + 29, y + 25, x + 39, y + 40]],
      idle: [[x + 11, y + 25, x + 7, y + 44], [x + 29, y + 25, x + 33, y + 44]]
    }[pose] || [];
    g.rect(x + 17, y + 19, 6, 5, PAPER); g.frame(x + 17, y + 19, 6, 5, INK);
    g.rect(x + 10, y + 23, 20, 26, INK);
    g.rect(x + 12, y + 25, 16, 22, MID);
    g.rect(x + 17, y + 31, 6, 1, PAPER); g.rect(x + 18, y + 30, 4, 1, PAPER); g.rect(x + 19, y + 29, 2, 1, PAPER);
    arms.forEach(function (a) {
      for (var i = 0; i + 3 < a.length; i += 2) thick(g, a[i], a[i + 1], a[i + 2], a[i + 3], 1, INK);
      disc(g, a[a.length - 2], a[a.length - 1], 2, INK);
    });
    disc(g, cx, cy, 8, INK);
    disc(g, cx, cy, 7, PAPER, function (dx, dy) { return dy > -4; });
    g.rect(cx - 7, cy - 4, 15, 2, DARK);                          /* the headband */
    for (var k = -6; k <= 6; k += 3) { g.pixel(cx + k, cy - 9, INK); g.pixel(cx + k + 1, cy - 10, INK); }
    g.rect(cx - 4, cy, 2, 1, INK); g.rect(cx + 3, cy, 2, 1, INK);
    if (pose === "up" || pose === "hold") { g.pixel(cx - 5, cy - 2, INK); g.pixel(cx + 5, cy - 2, INK); }
    if (shout) { g.rect(cx - 2, cy + 3, 5, 3, INK); g.pixel(cx, cy + 4, DARK); }
    else g.rect(cx - 1, cy + 4, 3, 1, INK);
    g.line(cx + 8, cy - 2, cx + 4, cy + 4, INK);                   /* the headset's mic */
    g.rect(cx + 3, cy + 4, 2, 2, INK);
  }

  return { office: office, coach: coach, bands: bands, cover: cover, COVER_W: COVER_W, COVER_H: COVER_H, disc: disc, thick: thick, CREW_X: CREW_X };
})();
