/* 中年修炼手册 / MidLife: 腕表 watches. Setting a mechanical watch: the seconds hand sweeps, press A (or tap) to
   hack it right on twelve. Each try says how far off you were, in the dial's seconds. MIT License. */
(function () {
  var CX = 80, CY = 74, RAD = 38;
  ML.round("watch", {
    time: 16, floor: DARK,
    tip: function () {
      return [t("秒针在走。正好走到 12 点的时候按 A 停表。", "The seconds hand sweeps. Stop it right on twelve with A."),
        t("差一秒以内算准。A 开始", "Within a second counts. A to start")];
    },
    start: function (R) { R.a = 0.55; R.speed = 0.42; R.stop = 0; R.good = 0; R.best = 99; R.tries = 0; R.err = null; R.k = 0; },
    hud: function (R) { return t("腕表 · 准 {n} 次", "Watch · {n} on time", { n: R.good }); },
    update: function (R, dt) {
      if (R.stop > 0) {
        R.stop -= dt;
        if (R.stop <= 0) { R.k += 1; R.a = 0.3 + ML.rnd.next() * 0.5; R.speed = 0.38 + ML.rnd.next() * 0.16 + R.k * 0.02; R.err = null; }
        return;
      }
      var was = R.a;
      R.a = (R.a + R.speed * dt) % 1;
      if (Math.floor(was * 12) !== Math.floor(R.a * 12)) sfx("click");   /* a tick every five seconds of dial: fewer than 20 a second */
      if (ML.hit()) {
        var off = R.a > 0.5 ? R.a - 1 : R.a, sec = off * 60;   /* in the dial's seconds: minus is before twelve */
        R.err = sec; R.tries += 1; R.stop = 0.8; R.best = Math.min(R.best, Math.abs(sec));
        if (Math.abs(sec) <= 1) { R.good += 1; sfx("ok"); ML.burst(CX, CY - RAD + 4, 8, PAPER, 30); } else sfx("tick");
      }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 104, DARK, 1);
      g.rect(0, 118, 160, 26, DARK); g.rect(0, 118, 160, 1, INK);
      /* the strap, the case, the dial */
      g.rect(CX - 14, HUD, 28, 130 - HUD, DARK); g.frame(CX - 14, HUD - 1, 28, 132 - HUD, INK);
      for (var sy = HUD + 4; sy < 128; sy += 6) g.rect(CX - 13, sy, 26, 1, INK);
      g.circle(CX, CY, RAD + 4, INK, true); g.circle(CX, CY, RAD + 2, MID, true); g.circle(CX, CY, RAD, PAPER, true);
      g.rect(CX + RAD + 3, CY - 3, 4, 6, INK);
      for (var i = 0; i < 60; i++) {
        var a = i / 60 * Math.PI * 2, big = i % 5 === 0, r0 = big ? RAD - 6 : RAD - 3;
        for (var r = r0; r < RAD - 1; r++) g.pixel(Math.round(CX + Math.sin(a) * r), Math.round(CY - Math.cos(a) * r), i === 0 ? INK : big ? DARK : MID);
      }
      g.rect(CX - 1, CY - RAD + 1, 3, 7, INK);
      g.text("12", CX, CY - RAD + 9, { align: "center", color: DARK });
      /* hour and minute hands stay put; the seconds hand sweeps */
      g.line(CX, CY, CX - 14, CY + 10, INK); g.line(CX, CY, CX + 4, CY - 26, DARK);
      var s = R.a * Math.PI * 2;
      g.line(CX, CY, Math.round(CX + Math.sin(s) * (RAD - 4)), Math.round(CY - Math.cos(s) * (RAD - 4)), INK);
      g.line(CX, CY, Math.round(CX - Math.sin(s) * 8), Math.round(CY + Math.cos(s) * 8), INK);
      g.circle(CX, CY, 2, INK, true);
      if (R.err != null) {
        var e = Math.round(Math.abs(R.err) * 10) / 10, w = Math.abs(R.err) <= 0.3 ? t("分秒不差", "Spot on") : Math.abs(R.err) <= 1 ? t("准", "On time") : R.err < 0 ? t("早了 {s} 秒", "{s} s early", { s: e }) : t("晚了 {s} 秒", "{s} s late", { s: e });
        g.text(w, CX, 124, { align: "center", color: PAPER, shadow: INK });
      }
    },
    end: function (R) {
      var S = ML.S, lines = [t("对准 12 点 {n} 次", "{n} times right on twelve", { n: R.good })];
      if (R.best < 99) S.best.watch = Math.min(S.best.watch == null ? 99 : S.best.watch, Math.round(R.best * 10) / 10);
      lines.push(R.good >= 3 ? t("对完表，又看了一眼手机确认。", "Then checked the phone, just to be sure.") : t("日差还行，就是你差点。", "The watch keeps time. You, less so."));
      return { xp: R.good >= 3 ? 3 : R.good >= 2 ? 2 : 1, lines: lines };
    }
  });
})();
