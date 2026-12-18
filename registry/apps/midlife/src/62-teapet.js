/* 中年修炼手册 / MidLife: 茶宠 tea pet. A small clay toad on the tea tray. ← → move the kettle (or drag), hold A
   to pour: each spot of its back darkens when the hot water hits it, and water on the tray is wasted. Every
   round leaves the toad a little darker for good: the patina is kept (best.tpet, 0-100). MIT License. */
(function () {
  var PX = 80, PY = 98, SPOTS = [62, 71, 80, 89, 98];
  ML.round("teapet", {
    time: 14, floor: DARK,
    tip: function () {
      return [t("← → 移动水壶，按住 A 浇。", "Left and right move the kettle; hold A to pour."),
        t("把茶宠的背浇匀，五处都变深。浇到盘子上的都浪费了。A 开始", "Wet its back evenly till all five spots darken. Water on the tray is wasted. A to start")];
    },
    start: function (R) { R.x = 40; R.wet = [0, 0, 0, 0, 0]; R.waste = 0; R.rounds = 0; R.word = ""; R.wordT = 0; R.pt = 0; },
    hud: function (R) { return t("茶宠 · 包浆 {n}", "Tea pet · patina {n}", { n: Math.round(ML.S.best.tpet || 0) }); },
    update: function (R, dt) {
      R.wordT -= dt;
      var mv = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      R.x = clamp(R.x + mv * 70 * dt, 30, 130);
      if (ML.worldTap(true) && !game.btn("a")) R.x += clamp(game.pointer.x - R.x, -100 * dt, 100 * dt);
      var pour = game.btn("a") || (ML.worldTap(true) && Math.abs(game.pointer.x - R.x) < 6);
      R.pouring = pour;
      if (pour) {
        R.pt -= dt; if (R.pt <= 0) { sfx("pour"); R.pt = 0.15; }
        var sx = R.x - 10, hit = -1;
        for (var i = 0; i < 5; i++) if (Math.abs(sx - SPOTS[i]) < 5) hit = i;
        if (hit >= 0) R.wet[hit] = Math.min(1, R.wet[hit] + dt * 1.6); else R.waste += dt;
        if (R.wet.every(function (w) { return w >= 1; })) {
          R.rounds += 1; R.wet = [0, 0, 0, 0, 0]; sfx("ok"); say(R, t("浇匀了", "Even"));
          ML.S.best.tpet = Math.min(100, (ML.S.best.tpet || 0) + 1); ML.burst(PX, PY - 14, 10, PAPER, 40, 40);
        }
      }
      for (var j = 0; j < 5; j++) if (R.wet[j] < 1) R.wet[j] = Math.max(0, R.wet[j] - dt * 0.06);   /* a spot half done dries a little; a dark one stays */
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 70, DARK, 2);
      /* the tray: slats with gaps where the water drains */
      g.rect(14, 106, 132, 22, INK); g.rect(15, 107, 130, 20, DARK);
      for (var k = 0; k < 13; k++) g.rect(18 + k * 10, 108, 6, 18, MID);
      /* the toad: its tone is the patina it has built up over the days */
      var pat = ML.S.best.tpet || 0, base = pat >= 60 ? INK : pat >= 20 ? DARK : MID;
      ML.disc(g, PX, PY, 22, 10, INK); ML.disc(g, PX, PY, 21, 9, base);
      ML.disc(g, PX + 16, PY - 6, 7, 5, INK); ML.disc(g, PX + 16, PY - 6, 6, 4, base);
      g.rect(PX + 13, PY - 11, 3, 3, PAPER); g.pixel(PX + 14, PY - 10, INK); g.rect(PX + 18, PY - 11, 3, 3, PAPER); g.pixel(PX + 19, PY - 10, INK);
      g.rect(PX + 14, PY - 3, 7, 1, INK);
      g.rect(PX - 16, PY + 8, 6, 3, INK); g.rect(PX + 10, PY + 8, 6, 3, INK);
      /* a coin in its mouth: a 金蟾 holds one */
      g.circle(PX + 22, PY - 4, 2, PAPER, true); g.circle(PX + 22, PY - 4, 2, INK);
      for (var i = 0; i < 5; i++) {
        var w = R.wet[i];
        if (w > 0.05) { ML.disc(g, SPOTS[i], PY - 6, 4, 3, w >= 1 ? INK : DARK); if (w >= 1) g.pixel(SPOTS[i] - 1, PY - 8, MID); }
        else ML.disc(g, SPOTS[i], PY - 6, 3, 2, pat >= 60 ? DARK : MID);
      }
      /* the kettle over it, the stream when pouring */
      var kx = Math.round(R.x), ky = 46;
      ML.disc(g, kx, ky, 12, 9, INK); ML.disc(g, kx, ky, 11, 8, DARK); g.rect(kx - 4, ky - 12, 8, 3, INK);
      g.line(kx - 11, ky, kx - 10 - (R.pouring ? 2 : 0), ky + 8, INK); g.rect(kx + 10, ky - 6, 3, 10, INK);
      if (R.pouring) {
        var sx = kx - 10, hit = SPOTS.some(function (s) { return Math.abs(sx - s) < 5; }), bot = hit ? PY - 8 : 108;
        for (var y = ky + 8; y < bot; y++) g.pixel(sx + (y % 2), y, y % 3 ? PAPER : MID);
        ML.burst(sx, bot, 1, PAPER, 20, 60);
        for (var st = 0; st < 3; st++) g.pixel(sx - 4 + st * 4, bot - 6 - Math.round((game.time * 30 + st * 5) % 10), PAPER);
      }
      if (R.wordT > 0) ML.word(g, R.word, 80, 24);
    },
    end: function (R) {
      var lines = [t("浇匀了 {n} 遍", "Evened out {n} times", { n: R.rounds })];
      lines.push(R.waste > 4 ? t("一半浇到了盘子上。", "Half of it went on the tray.") : t("它看起来更亮了一点。", "It looks a little glossier."));
      return { xp: R.rounds >= 3 ? 3 : R.rounds >= 2 ? 2 : 1, lines: lines };
    }
  });
  function say(R, w) { R.word = w; R.wordT = 0.9; }
})();
