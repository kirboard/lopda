/* 中年修炼手册 / MidLife: 喝茶 again, at the top. The same tea as at the start, and now any amount is right:
   hold A to pour, let go when you like. Half a cup, a full one, one that runs over: all just right. A hill is
   a hill again. MIT License. */
(function () {
  var CUPS = [44, 80, 116];
  ML.round("tea2", {
    time: 12, floor: DARK,
    tip: function () {
      return [t("按住 A 倒茶，想停就停。", "Hold A to pour, stop when you like."), t("倒多少都对。A 开始", "Any amount is right. A to start")];
    },
    start: function (R) { R.c = 0; R.lvl = [0, 0, 0]; R.done = 0; R.word = ""; R.wordT = 0; R.pt = 0; R.was = false; },
    hud: function (R) { return t("喝茶 · {n} 杯", "Tea · {n} cups", { n: R.done }); },
    update: function (R, dt) {
      R.wordT -= dt;
      var on = ML.holding() && R.c < CUPS.length;
      if (on) { R.lvl[R.c] = Math.min(1.3, R.lvl[R.c] + dt * 0.8); R.pt -= dt; if (R.pt <= 0) { sfx("pour"); R.pt = 0.18; } }
      if (R.was && !on && R.c < CUPS.length) { R.done += 1; R.c += 1; say(R, R.lvl[R.c - 1] > 1 ? t("溢了，也刚好", "Over the top: just right") : t("刚好", "Just right"), "ok"); }
      R.was = on;
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 56, DARK, 1);
      for (var m = 0; m < 3; m++) { var hx = 20 + m * 56; ML.disc(g, hx, HUD + 50, 30, 14, DARK); }
      g.rect(0, 92, 160, 52, DARK); g.rect(10, 96, 140, 30, INK); g.rect(12, 98, 136, 26, DARK);
      for (var i = 0; i < CUPS.length; i++) {
        var x = CUPS[i], lv = R.lvl[i];
        g.rect(x - 8, 102, 16, 14, INK); g.rect(x - 7, 103, 14, 12, PAPER);
        var fill = Math.round(Math.min(1, lv) * 11); if (fill) g.rect(x - 7, 115 - fill, 14, fill, MID);
        if (lv > 1) { g.rect(x - 9, 114, 2, 4, MID); g.rect(x + 7, 113, 2, 5, MID); }
      }
      var k = Math.min(R.c, CUPS.length - 1), px = CUPS[k] + 16, pouring = ML.holding() && R.c < CUPS.length;
      ML.disc(g, px, 80, 10, 8, INK); ML.disc(g, px, 80, 9, 7, DARK); g.line(px - 9, 78, px - 15, 84 + (pouring ? 4 : 0), INK); g.rect(px + 8, 74, 3, 9, INK);
      if (pouring) for (var y = 88; y < 102; y++) g.pixel(px - 15 + (y % 2), y, PAPER);
      if (R.wordT > 0) ML.word(g, R.word, 80, 34);
    },
    end: function (R) {
      var S = ML.S;
      S.best.tea2 = Math.max(S.best.tea2 || 0, R.done);
      return { xp: R.done ? 3 : 2, lines: R.done ? [t("倒了 {n} 杯，都刚好", "{n} cups, each just right", { n: R.done }), t("看山还是山。", "A hill is a hill.")]
        : [t("一杯没倒", "Not a cup poured"), t("看了一会儿山，也挺好。", "Looked at the hills a while. Fine too.")] };
    }
  });
  function say(R, w, s) { R.word = w; R.wordT = 0.8; if (s) sfx(s); }
})();
