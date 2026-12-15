/* 地板夜市 / Night Market: 糖画, the sugar painter's wheel, at the far end of the lower lane (owner, 2026-12-15, in
   the train station's old place). One coin, one spin: hold A to wind the bamboo pointer up, let go and it spins over
   a wheel of eight pictures; where it stops, the painter pours that picture in hot sugar on the slab, line by line,
   and presses a stick on. The dragon's slice is thin and pays the most, as on a real wheel. The pictures are
   polylines in a 40 x 40 box; the wheel shows each one small. MIT License. */
(function () {
  /* the slices, clockwise from the right; w in degrees, adding up to 360 */
  var FIGS = [
    { id: "dragon", w: 10, tix: 15, name: ["龙", "a dragon"],
      lines: [[4, 30, 8, 24, 14, 22, 20, 26, 26, 30, 32, 28, 36, 22, 36, 16, 32, 12], [32, 12, 28, 8, 32, 4, 38, 6, 36, 12, 32, 12],
        [32, 4, 30, 0], [36, 5, 38, 1], [8, 24, 8, 20, 11, 23], [14, 22, 15, 18, 17, 23], [20, 26, 22, 22, 23, 27], [26, 30, 28, 26, 30, 29],
        [10, 25, 8, 31], [24, 29, 24, 35], [34, 25, 38, 30], [4, 30, 0, 34, 3, 37]] },
    { id: "fish", w: 50, tix: 4, name: ["鱼", "a fish"],
      lines: [[4, 20, 12, 12, 24, 10, 32, 16, 32, 24, 24, 30, 12, 28, 4, 20], [32, 18, 38, 12, 38, 28, 32, 22], [18, 10, 20, 6, 24, 10],
        [18, 30, 20, 34, 24, 30], [16, 16, 18, 20, 16, 24], [22, 16, 24, 20, 22, 24], [10, 18, 11, 18]] },
    { id: "butterfly", w: 50, tix: 3, name: ["蝴蝶", "a butterfly"],
      lines: [[20, 10, 20, 32], [20, 14, 10, 6, 4, 10, 6, 20, 20, 20], [20, 22, 10, 24, 8, 32, 14, 34, 20, 26],
        [20, 14, 30, 6, 36, 10, 34, 20, 20, 20], [20, 22, 30, 24, 32, 32, 26, 34, 20, 26], [20, 10, 16, 4], [20, 10, 24, 4]] },
    { id: "rooster", w: 50, tix: 3, name: ["公鸡", "a rooster"],
      lines: [[10, 20, 14, 30, 26, 32, 32, 24, 30, 16], [10, 20, 10, 10, 14, 6, 18, 8, 16, 14, 14, 18], [12, 6, 13, 2, 15, 5, 17, 2, 18, 7],
        [10, 9, 6, 10, 10, 11], [30, 16, 34, 6, 38, 12], [30, 18, 38, 18, 36, 26], [18, 32, 18, 38, 15, 39], [24, 32, 24, 38, 27, 39],
        [16, 22, 22, 20, 26, 26, 18, 26]] },
    { id: "phoenix", w: 50, tix: 6, name: ["凤凰", "a phoenix"],
      lines: [[8, 8, 12, 6, 14, 10, 10, 12, 8, 8], [8, 8, 4, 9], [12, 12, 16, 20, 24, 22, 30, 18], [16, 16, 20, 6, 26, 4, 24, 12, 18, 18],
        [30, 18, 38, 14], [30, 19, 38, 24], [30, 20, 34, 32], [12, 6, 12, 2], [13, 6, 16, 2]] },
    { id: "rabbit", w: 50, tix: 3, name: ["兔子", "a rabbit"],
      lines: [[10, 34, 8, 26, 14, 20, 24, 20, 30, 26, 30, 34, 10, 34], [14, 20, 12, 14, 16, 10, 22, 12, 22, 18], [14, 11, 12, 0, 16, 10],
        [18, 10, 20, 0, 21, 11], [30, 28, 34, 28, 32, 32], [17, 14, 18, 14]] },
    { id: "basket", w: 50, tix: 2, name: ["花篮", "a flower basket"],
      lines: [[6, 22, 34, 22, 30, 36, 10, 36, 6, 22], [10, 26, 30, 26], [12, 31, 28, 31], [8, 22, 10, 8, 20, 4, 30, 8, 32, 22],
        [14, 22, 12, 17, 16, 16, 18, 21], [22, 21, 24, 16, 28, 18, 26, 22]] },
    { id: "sword", w: 50, tix: 2, name: ["宝剑", "a sword"],
      lines: [[20, 2, 22, 6, 22, 26, 18, 26, 18, 6, 20, 2], [12, 26, 28, 26], [20, 26, 20, 34], [18, 34, 22, 34, 22, 37, 18, 37, 18, 34],
        [20, 37, 24, 40], [20, 37, 16, 40]] }
  ];
  var a0 = 0;
  FIGS.forEach(function (f) { f.from = a0; a0 += f.w; f.to = a0; });
  /* which slice the pointer's angle (degrees, clockwise from the right) is over */
  function sliceAt(deg) {
    var d = ((deg % 360) + 360) % 360;
    for (var i = 0; i < FIGS.length; i++) if (d >= FIGS[i].from && d < FIGS[i].to) return i;
    return FIGS.length - 1;
  }
  /* how a spin slows: a pull of 0-1 and a little luck give the start; it stops by itself */
  var FRICTION = 0.35, DRAG = 0.6;
  function spinStep(sp, dt) {
    sp.v = Math.max(0, sp.v - (DRAG + FRICTION * sp.v) * dt);
    sp.a += sp.v * dt * 180 / Math.PI;
    return sp.v > 0;
  }
  NM.candy = { FIGS: FIGS, sliceAt: sliceAt, spinStep: spinStep };

  var CX = 58, CY = 82, R = 44;
  var mode, pull, sp, fig, drawn, total, tipT, lastTick, done, held;
  function setup() { mode = "wind"; pull = 0; sp = { a: rand(0, 360), v: 0 }; fig = null; drawn = 0; done = false; held = false; lastTick = -1; }
  function length(f) {
    var L = 0;
    f.lines.forEach(function (l) { for (var i = 2; i < l.length; i += 2) L += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); });
    return L;
  }
  /* a picture's lines, scaled about (ox, oy), drawn up to a length k of the way (the ladle's tip returned) */
  function picture(g, f, ox, oy, sc, k, tone, shade) {
    var left = k == null ? 1e9 : k, tip = null;
    for (var j = 0; j < f.lines.length && left > 0; j++) {
      var l = f.lines[j];
      for (var i = 2; i < l.length && left > 0; i += 2) {
        var x0 = l[i - 2], y0 = l[i - 1], x1 = l[i], y1 = l[i + 1], d = Math.hypot(x1 - x0, y1 - y0), q = d > 0 ? Math.min(1, left / d) : 1;
        var ex = x0 + (x1 - x0) * q, ey = y0 + (y1 - y0) * q;
        var ax = Math.round(ox + x0 * sc), ay = Math.round(oy + y0 * sc), bx = Math.round(ox + ex * sc), by = Math.round(oy + ey * sc);
        if (shade != null) { g.line(ax + 1, ay + 1, bx + 1, by + 1, shade); }
        g.line(ax, ay, bx, by, tone);
        if (sc >= 2) g.line(ax + 1, ay, bx + 1, by, tone);
        left -= d; tip = { x: bx, y: by };
      }
    }
    return tip;
  }
  function wheel(g) {
    NM.disc(g, CX, CY, R + 3, R + 3, MID); NM.disc(g, CX, CY, R, R, DARK);
    for (var i = 0; i < FIGS.length; i++) {
      var f = FIGS[i], b = f.from * Math.PI / 180;
      g.line(CX, CY, Math.round(CX + Math.cos(b) * R), Math.round(CY + Math.sin(b) * R), INK);
      if (f.id === "dragon") { var e = f.to * Math.PI / 180; g.line(CX, CY, Math.round(CX + Math.cos(e) * R), Math.round(CY + Math.sin(e) * R), INK); }
      /* the picture small in its slice; the dragon's, brighter, spills over its thin slice */
      var m = (f.from + f.w / 2) * Math.PI / 180, rr = f.id === "dragon" ? R * 0.76 : R * 0.66, sc = 0.32;
      picture(g, f, Math.round(CX + Math.cos(m) * rr - 20 * sc), Math.round(CY + Math.sin(m) * rr - 20 * sc), sc, null, f.id === "dragon" ? PAPER : MID);
    }
    var pa = sp.a * Math.PI / 180, px = CX + Math.cos(pa) * (R - 4), py = CY + Math.sin(pa) * (R - 4);
    g.line(CX, CY, Math.round(px), Math.round(py), PAPER); g.line(CX + 1, CY, Math.round(px) + 1, Math.round(py), PAPER);
    NM.disc(g, Math.round(px), Math.round(py), 2, 2, PAPER);
    NM.disc(g, CX, CY, 3, 3, MID); g.pixel(CX, CY, INK);
  }
  function legend(g) {
    var x = 112;
    g.text(t("龙", "Dragon"), x + 10, 24, { align: "center", color: PAPER });
    g.text("15", x + 10, 37, { align: "center", color: PAPER });
    g.text(t("凤凰", "Phoenix"), x + 10, 54, { align: "center", color: MID });
    g.text("6", x + 10, 67, { align: "center", color: MID });
    g.text(t("其他", "Others"), x + 10, 84, { align: "center", color: DARK });
    g.text("2-4", x + 10, 97, { align: "center", color: DARK });
    if (mode === "wind") NM.gauge(g, 146, 106, 5, 30, pull, null);
  }
  function slab(g, k) {
    g.rect(0, HUD, 160, 144 - HUD, DARK); g.dither(0, HUD, 160, 144 - HUD, INK, 2);
    g.rect(28, 20, 104, 104, DARK); g.frame(27, 19, 106, 106, MID);
    var tip = picture(g, fig, 40, 30, 2, k, PAPER, MID);
    if (tip && k < total) { g.rect(tip.x - 1, tip.y - 7, 3, 6, MID); g.rect(tip.x - 2, tip.y - 9, 5, 3, PAPER); }   /* the ladle */
    if (k >= total) { g.rect(79, 104, 2, 18, MID); g.rect(79, 104, 2, 1, PAPER); }   /* the stick */
  }

  var chargeT = 0;
  function sfxCharge() { if (game.time - chargeT > 0.12) { chargeT = game.time; sfx("charge"); } }
  function release() {
    mode = "spin"; held = false;
    sp.v = 7 + pull * 9 + rand(0, 3);
    sfx("whoosh");
  }
  async function landed() {
    mode = "paint"; fig = FIGS[sliceAt(sp.a)]; total = length(fig); drawn = 0;
    sfx(fig.id === "dragon" ? "jackpot" : "ok");
    if (fig.id === "dragon") game.shake(2, 0.3);
  }
  async function finish() {
    if (done) return; done = true;
    NM.award(fig.tix, 80, 60);
    var msg = t("画了{n}，+{t} 票", "You got {n}, +{t} tickets", { n: fig.name[game.lang === "en" ? 1 : 0], t: fig.tix });
    var said = fig.id === "dragon" ? ["龙都被你转走了……", "There goes my dragon..."] : null;
    game.after(0.8, async function () { if (await NM.roundOver("candy", msg, fig.tix, said)) setup(); });
  }

  game.scene("candy", {
    enter: function () {
      NM.current = "candy"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("这一次转盘会作废", "This spin would be lost"));
      tipT = NM.S.tips.candy ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.candy = 1; NM.save(); } return; }
      if (NM.busy) return;
      if (mode === "wind") {
        if (!held && (game.pressed("a") || NM.worldTap(false))) held = true;
        if (held && (game.btn("a") || NM.worldTap(true))) { pull = Math.min(1, pull + dt * 0.9); sfxCharge(); }
        else if (held) release();
      } else if (mode === "spin") {
        var before = sliceAt(sp.a);
        if (!spinStep(sp, dt)) { landed(); return; }
        var now = sliceAt(sp.a);
        if (now !== before && game.time - lastTick > 0.06) { lastTick = game.time; sfx("tick"); }
      } else if (mode === "paint" && drawn < total) {
        drawn = Math.min(total, drawn + dt * 90);
        if (drawn >= total) { sfx("ok"); finish(); }
      }
    },
    draw: function (g) {
      if (mode === "paint") slab(g, drawn);
      else {
        g.rect(0, HUD, 160, 144 - HUD, INK);
        g.rect(0, HUD + 2, 108, 144 - HUD - 2, DARK); g.dither(0, HUD + 2, 108, 144 - HUD - 2, INK, 2);
        wheel(g);
        legend(g);
      }
      NM.fxDraw(g);
      NM.hud(g, t("糖画", "Sugar art"));
      if (tipT > 0) NM.tip(g, [t("按住 A 上劲，松开就转", "Hold A to wind, let go to spin"), t("转到什么画什么", "It paints where it stops"), t("龙最难转到", "The dragon is the hardest")]);
    }
  });
  /* for the tests */
  NM.candyState = function () { return { mode: mode, sp: sp, fig: fig, pull: pull }; };
})();
