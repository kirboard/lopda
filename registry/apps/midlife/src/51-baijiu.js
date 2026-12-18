/* 中年修炼手册 / MidLife: 白酒 baijiu. The old way to judge a bottle: shake it and read the bubbles (酒花). Hold A
   to shake, let go, and the bubbles climb the neck, hang there a moment, then go. Press A while they hang. Shake
   too long and it is all froth. A plain bottle with no label: no brand. MIT License. */
(function () {
  var BX = 80, NECK = 40, BODY = 70, FLOOR = 118;
  function bubbles(R) {   /* how high the bead stands in the neck, 0 gone to 1 at the top, and whether it hangs */
    var s = R.since, m = R.meter;
    if (R.state !== "rise") return { h: 0, hang: false };
    var top = 0.45 + m * 0.55;
    if (s < 0.5) return { h: s / 0.5 * top, hang: false };
    if (s < 0.82) return { h: top, hang: true };
    return { h: Math.max(0, top * (1 - (s - 0.82) / 0.7)), hang: false };
  }
  ML.round("baijiu", {
    time: 16, floor: DARK,
    tip: function () {
      return [t("按住 A 摇瓶，松手看酒花往上冒。", "Hold A to shake the bottle; let go and the bead climbs."),
        t("酒花停在最高处的那一下，按 A。摇太久全是沫。", "Press A the moment it hangs at the top. Shake too long: froth."),
        t("A 开始", "A to start")];
    },
    start: function (R) { R.state = "idle"; R.meter = 0; R.since = 0; R.good = 0; R.tries = 0; R.word = ""; R.wordT = 0; R.wob = 0; },
    hud: function (R) { return t("白酒 · 酒花 {n}", "Baijiu · bead {n}", { n: R.good }); },
    update: function (R, dt) {
      R.wordT -= dt; R.since += dt;
      var held = ML.holding();
      if (R.state === "idle" || R.state === "done") {
        if (R.state === "done" && R.since < 0.5) return;
        if (held) { R.state = "shake"; R.meter = 0; R.since = 0; }
        return;
      }
      if (R.state === "shake") {
        R.meter += dt * 0.85; R.wob += dt * 30;
        R.snd = (R.snd || 0) - dt; if (R.snd <= 0) { sfx("pour"); R.snd = 0.16; }
        if (R.meter > 1.15) { say(R, t("全是沫", "All froth"), "err"); R.tries += 1; R.state = "done"; R.since = 0; return; }
        if (!held) { R.state = "rise"; R.since = 0; if (R.meter < 0.3) { say(R, t("没摇开", "Too gentle"), "tick"); R.state = "done"; R.tries += 1; } }
        return;
      }
      /* rise: read the bead */
      var b = bubbles(R);
      if (ML.hit()) {
        R.tries += 1; R.state = "done"; R.since = 0;
        if (b.hang) { R.good += 1; say(R, t("酒花如珠", "A fine bead"), "ok"); ML.burst(BX, NECK + 4, 8, PAPER, 30); }
        else say(R, b.h < 0.3 ? t("散了", "Gone") : t("早了", "Too soon"), "tick");
        return;
      }
      if (R.since > 1.6) { R.tries += 1; R.state = "done"; R.since = 0; say(R, t("散了", "Gone"), "tick"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 104, DARK, 2);
      g.rect(0, FLOOR, 160, 26, DARK); g.rect(0, FLOOR, 160, 1, INK);
      /* two small cups beside it, waiting */
      [[34, 108], [126, 108]].forEach(function (c) { g.rect(c[0] - 5, c[1], 10, 9, PAPER); g.frame(c[0] - 5, c[1], 10, 9, INK); g.rect(c[0] - 4, c[1] + 2, 8, 6, MID); });
      var wob = R.state === "shake" ? Math.round(Math.sin(R.wob) * 3) : 0, x = BX + wob;
      /* the bottle: a plain glass body, a long neck, a cap; the spirit inside is clear */
      g.rect(x - 14, BODY, 28, FLOOR - BODY, PAPER); g.frame(x - 14, BODY, 28, FLOOR - BODY, INK);
      g.rect(x - 13, BODY + 10, 26, FLOOR - BODY - 11, MID);
      g.rect(x - 11, BODY - 6, 22, 7, PAPER); g.frame(x - 11, BODY - 6, 22, 7, INK);
      g.rect(x - 5, NECK, 10, BODY - NECK - 5, PAPER); g.rect(x - 5, NECK, 1, BODY - NECK - 5, INK); g.rect(x + 4, NECK, 1, BODY - NECK - 5, INK);
      g.rect(x - 6, NECK - 8, 12, 8, INK); g.rect(x - 5, NECK - 7, 10, 2, DARK);
      g.rect(x - 4, NECK, 8, BODY - NECK - 5, MID);
      g.rect(x - 10, BODY + 14, 2, 26, PAPER);
      if (R.state === "shake") for (var f = 0; f < 10; f++) g.pixel(x - 12 + ((f * 7 + Math.floor(R.wob)) % 24), BODY + 12 + (f * 5) % 34, PAPER);
      /* the bead: little rings climbing the neck */
      var b = bubbles(R);
      if (b.h > 0) {
        var top = Math.round(BODY - 6 - b.h * (BODY - NECK - 6)), n = 3 + Math.round(R.meter * 5);
        for (var i = 0; i < n; i++) {
          var by = top + i * 4 + (b.hang ? 0 : Math.round(Math.sin(game.time * 20 + i) * 1));
          if (by > BODY + 30) break;
          g.circle(x - 2 + (i % 2) * 3, by, R.meter > 0.75 && i % 3 === 0 ? 2 : 1, PAPER);
        }
      }
      if (R.state === "shake") { g.rect(118, 40, 6, 60, INK); g.rect(119, 41 + Math.round(58 * (1 - Math.min(1, R.meter))), 4, Math.round(58 * Math.min(1, R.meter)), R.meter > 1 ? PAPER : MID); }
      if (R.wordT > 0) ML.word(g, R.word, 80, 22);
    },
    end: function (R) {
      ML.S.best.baijiu = Math.max(ML.S.best.baijiu || 0, R.good);
      var lines = [t("看准酒花 {n} 次", "Read the bead {n} times", { n: R.good })];
      lines.push(R.good >= 3 ? t("挂杯持久，好酒。", "It clings to the glass: good stuff.") : t("抿了一口，辣。", "A sip. It burns."));
      return { xp: R.good >= 3 ? 3 : R.good >= 2 ? 2 : 1, lines: lines };
    }
  });
  function say(R, w, s) { R.word = w; R.wordT = 0.9; sfx(s); }
})();
