/* 中年修炼手册 / MidLife: 种菜 the vegetable patch. The one hobby on real days: the patch grows one step for each
   day of the calendar you come, not for each day in the game. Water it once (A) and leave it; more water does
   not make it grow faster, it drowns it for the day. Come back tomorrow. Six steps and you pick it, and it starts
   again. MIT License. */
(function () {
  var STEPS = 6;
  /* today on the phone's own calendar, in days */
  ML.realDay = function () { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
  ML.round("garden", {
    time: 10, floor: DARK,
    tip: function (R) {
      if (R.same) return [t("今天来过了。菜在长，明天再来。", "You came today. It is growing; come back tomorrow."), t("A 回家", "A to go home")];
      return [t("浇一次水（A），然后就别管了。", "Water it once (A), then leave it alone."),
        t("菜按日历上的天长，一天只长一次。A 开始", "It grows by calendar days, once a day. A to start")];
    },
    start: function (R) {
      var G = ML.S.garden;
      R.today = ML.realDay(); R.same = G.seen === R.today; R.water = 0; R.pour = 0;
      R.step = (ML.S.best.garden || 0) % STEPS;
    },
    hud: function (R) { return t("种菜 · 第 {n} 天", "Garden · day {n}", { n: (ML.S.best.garden || 0) + 1 }); },
    update: function (R, dt) {
      if (R.same) { R.over = true; return; }
      R.pour -= dt;
      if (ML.hit()) { R.water += 1; R.pour = 0.6; sfx("pour"); if (R.water === 2) sfx("err"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 50, PAPER, 1);
      /* the patch by the wall: earth, the plant at its step, a watering can */
      g.rect(0, 64, 160, 80, DARK); g.dither(0, 64, 160, 80, INK, 1);
      g.rect(30, 96, 100, 22, INK); g.rect(32, 98, 96, 18, DARK);
      for (var r = 0; r < 4; r++) g.rect(36 + r * 24, 99, 16, 1, MID);
      var s = R.step, wet = R.water > 0;
      for (var p = 0; p < 4; p++) plant(g, 44 + p * 24, 104, s, wet && R.water > 1);
      if (wet) for (var d = 0; d < 4; d++) g.rect(38 + d * 24, 107, 14, 2, R.water > 1 ? PAPER : MID);
      var tilt = R.pour > 0 ? 1 : 0, cx = 118, cy = 74;
      g.rect(cx, cy, 16, 12, INK); g.rect(cx + 1, cy + 1, 14, 10, MID); g.line(cx, cy + 3, cx - 10, cy - 3 + tilt * 8, INK); g.rect(cx + 14, cy - 4, 2, 10, INK);
      if (R.pour > 0) for (var w = 0; w < 6; w++) g.pixel(cx - 10 - (w % 2), cy + 6 + w * 3 + Math.round(game.time * 20) % 3, PAPER);
      if (R.water > 1) g.text(t("水多了", "Too much water"), 80, 44, { align: "center", color: INK });
    },
    end: function (R) {
      var S = ML.S, G = S.garden;
      if (R.same) return null;
      G.seen = R.today; if (!G.at) G.at = R.today;
      if (R.water > 1) return { xp: 1, lines: [t("水浇多了，今天没长", "Too much water: no growth today"), t("明天少浇点。", "Less tomorrow.")] };
      S.best.garden = (S.best.garden || 0) + 1;
      var picked = S.best.garden % STEPS === 0;
      return { xp: picked ? 3 : 2, lines: picked ? [t("摘了一把青菜", "Picked a handful of greens"), t("比买的贵，比买的好吃。", "Dearer than the shop's, and better.")]
        : [t("长了一点", "It grew a little"), R.water ? t("浇完就回屋了。", "Watered it and went in.") : t("没浇。今天有露水。", "No water. There was dew.")] };
    }
  });
  /* one plant at step 0 (seed) to 5 (ready to pick) */
  function plant(g, x, y, s, droop) {
    if (s <= 0) { g.rect(x - 1, y - 1, 3, 2, MID); return; }
    var h = 2 + s * 3, lean = droop ? 2 : 0;
    g.line(x, y, x + lean, y - h, PAPER);
    for (var l = 1; l <= Math.min(4, s); l++) {
      var ly = y - Math.round(h * l / (Math.min(4, s) + 1)), lw = 2 + Math.min(3, s);
      g.line(x, ly, x - lw, ly - 2 + lean, PAPER); g.line(x, ly, x + lw, ly - 2 + lean, PAPER);
    }
    if (s >= 5) { ML.disc(g, x + lean, y - h, 3, 2, PAPER); }
  }
})();
