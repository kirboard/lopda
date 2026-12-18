/* 中年修炼手册 / MidLife: 喝茶 tea. Hold A (or tap and hold) to tip the pot; let go and the spout still drips a
   moment. A cup is judged once the pouring stops: about seven tenths full is right (七分满). Over the brim is
   "茶满欺人", a full cup is rude, and it goes back to be poured out. The cups come one after another. MIT License. */
(function () {
  var LAG = 0.18, RATE = 0.62, LO = 0.62, HI = 0.8;
  var CX = 62, CTOP = 92, CH = 30, CW = 28;   /* the glass: its middle, its rim, its height, its width */
  ML.round("tea", {
    time: 15, floor: DARK,
    tip: function () {
      return [t("按住 A 斟茶，松手后壶嘴还会滴一下。", "Hold A to pour; the spout drips a moment after."),
        t("七分满刚好，倒满了算失礼。", "Seven tenths is right; to the brim is rude."),
        t("一杯接一杯，越多越好。A 开始", "Cup after cup. A to start")];
    },
    start: function (R) { R.fill = 0; R.flow = 0; R.held = 0; R.still = 0; R.good = 0; R.full = 0; R.cups = 0; R.slide = 0; R.word = ""; R.wordT = 0; R.pourT = 0; },
    hud: function (R) { return t("喝茶 · 七分满 {n} 杯", "Tea · {n} good", { n: R.good }); },
    update: function (R, dt) {
      if (R.slide > 0) {
        var was = R.slide; R.slide -= dt; R.wordT -= dt;
        if (was > 0.3 && R.slide <= 0.3) { R.fill = 0; R.flow = 0; R.still = 0; }   /* the old glass is gone, a fresh one comes in */
        if (R.slide <= 0) R.held = 0;
        return;
      }
      var hold = ML.holding();
      R.held = hold ? R.held + dt : 0;
      /* the stream: starts a little after the pot tips, stops a little after it rights */
      R.flow = hold ? (R.held > LAG ? 1 : 0) : Math.max(0, R.flow - dt / LAG);
      if (R.flow > 0) {
        R.fill += RATE * R.flow * dt; R.still = 0;
        R.pourT -= dt; if (R.pourT <= 0) { sfx("pour"); R.pourT = 0.14; }
      } else if (R.fill > 0.05) R.still += dt;
      R.wordT -= dt;
      if (R.fill >= 1) { judge(R, "full"); return; }
      if (R.still > 0.45) judge(R, R.fill >= LO && R.fill <= HI ? "good" : "off");
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 70, DARK, 2);
      /* the tea table: a slab of wood with its grain */
      g.rect(0, 112, 160, 32, DARK); g.rect(0, 112, 160, 1, INK);
      for (var k = 0; k < 5; k++) g.rect(6 + k * 31, 118 + (k % 2) * 6, 18, 1, INK);
      /* the glass, sliding away when judged and the next one in */
      var dx = R.slide > 0.3 ? Math.round((0.6 - R.slide) / 0.3 * -100) : R.slide > 0 ? Math.round(R.slide / 0.3 * 100) : 0;
      var x0 = CX - CW / 2 + dx, lv = Math.round(Math.min(1.05, R.fill) * CH);
      g.rect(x0, CTOP, CW, CH, PAPER);
      if (lv > 0) { g.rect(x0 + 1, CTOP + CH - lv, CW - 2, lv, MID); g.dither(x0 + 1, CTOP + CH - lv, CW - 2, lv, DARK, 2); g.rect(x0 + 1, CTOP + CH - lv, CW - 2, 1, DARK); }
      g.rect(x0, CTOP, 1, CH, INK); g.rect(x0 + CW - 1, CTOP, 1, CH, INK); g.rect(x0, CTOP + CH, CW, 2, INK);
      g.rect(x0 + 3, CTOP + 3, 1, CH - 8, PAPER);
      /* a hair line on the glass at seven tenths: where a careful hand stops */
      g.rect(x0 + CW - 4, CTOP + CH - Math.round(0.7 * CH), 3, 1, DARK);
      if (R.fill >= 1 && R.slide > 0.3) for (var d = 0; d < 6; d++) g.pixel(x0 - 2 - d * 2, CTOP + CH - 2 + (d % 2), MID);
      /* the pot, held over the glass, tipping while you hold */
      var tip = R.flow > 0 || ML.holding() ? 1 : 0, px = 96, py = 52 + tip * 4;
      ML.disc(g, px, py, 17, 12, INK); ML.disc(g, px, py, 15, 10, DARK);
      g.rect(px - 6, py - 15, 12, 4, INK); g.rect(px - 2, py - 18, 4, 3, INK);
      g.line(px - 15, py - 2, px - 26, py - 10 + tip * 10, INK); g.line(px - 15, py - 1, px - 26, py - 9 + tip * 10, INK);
      g.rect(px + 15, py - 6, 5, 2, INK); g.rect(px + 19, py - 6, 2, 10, INK); g.rect(px + 15, py + 3, 5, 2, INK);
      if (R.flow > 0 && R.slide <= 0) {
        var sy = py - 9 + tip * 10, top = CTOP + CH - lv;
        for (var s = sy; s < top; s++) g.pixel(px - 27 - Math.round((s - sy) * 0.15), s, s % 3 ? MID : PAPER);
        ML.burst(CX, top, 1, PAPER, 20, 60);
      }
      /* steam over the glass */
      for (var j = 0; j < 3; j++) { var st = (game.time * 0.8 + j / 3) % 1; if (R.fill > 0.2) g.pixel(Math.round(x0 + 8 + j * 6 + Math.sin(st * 6 + j) * 2), Math.round(CTOP - 4 - st * 14), st < 0.5 ? PAPER : MID); }
      if (R.wordT > 0) ML.word(g, R.word, 120, 88);
      g.text(t("{n} 杯", "Cup {n}", { n: R.cups + 1 }), 120, 128, { align: "center", color: MID });
    },
    end: function (R) {
      var S = ML.S;
      S.best.tea = Math.max(S.best.tea || 0, R.good);
      var lines = [t("七分满 {n} 杯", "{n} cups just right", { n: R.good })];
      if (R.full) lines.push(t("倒满 {n} 杯。茶满欺人。", "{n} to the brim: rude.", { n: R.full }));
      else if (R.good >= 3) lines.push(t("手稳，茶香。", "Steady hand, good tea."));
      return { xp: R.good >= 3 ? 3 : R.good >= 2 ? 2 : 1, lines: lines };
    }
  });
  function judge(R, how) {
    R.cups += 1; R.slide = 0.6; R.wordT = 0.9;
    if (how === "good") { R.good += 1; R.word = t("七分满", "Just right"); sfx("ok"); ML.burst(CX, CTOP - 4, 8, PAPER, 40); }
    else if (how === "full") { R.full += 1; R.word = t("满了！", "Too full!"); sfx("err"); game.shake(1, 0.2); }
    else { R.word = R.fill < LO ? t("少了点", "A bit short") : t("多了点", "A bit much"); sfx("tick"); }
  }
})();
