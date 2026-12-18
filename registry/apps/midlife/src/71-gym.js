/* 中年修炼手册 / MidLife: 健身 the gym. Curls in front of the mirror. The dumbbell swings up and down on its own
   beat; press A right at the top for a clean rep. Pressing on the way up is swinging it (借力). Every sixth
   clean rep you stop for a photo in the mirror. MIT License. */
(function () {
  var MX = 56, FOOT = 128;
  ML.round("gym", {
    time: 16, floor: DARK,
    tip: function () {
      return [t("哑铃自己一上一下。举到最高的那一下按 A，算一个标准的。", "The dumbbell goes up and down. Press A right at the top for a clean rep."),
        t("早按了是借力。A 开始", "Too early and you are swinging it. A to start")];
    },
    start: function (R) { R.ph = 0.1; R.per = 1.2; R.good = 0; R.swing = 0; R.done = false; R.pose = 0; R.word = ""; R.wordT = 0; },
    hud: function (R) { return t("健身 · {n} 个", "Gym · {n} reps", { n: R.good }); },
    update: function (R, dt) {
      R.wordT -= dt;
      if (R.pose > 0) { R.pose -= dt; return; }
      var was = R.ph;
      R.ph += dt / R.per;
      if (R.ph >= 1) { R.ph -= 1; R.done = false; }
      if (was < 0.5 && R.ph >= 0.5) sfx("tick");
      if (ML.hit() && !R.done) {
        R.done = true;
        if (Math.abs(R.ph - 0.5) < 0.09) {
          R.good += 1; R.per = Math.max(0.85, R.per - 0.03); say(R, t("标准", "Clean"), "ok");
          if (R.good % 6 === 0) { R.pose = 0.9; say(R, t("咔嚓", "Snap"), "click"); }
        } else { R.swing += 1; say(R, t("借力了", "Swung it"), "miss"); }
      }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 96, DARK, 1);
      /* the floor mat, the rack at the back */
      g.rect(0, FOOT, 160, 16, INK); g.dither(0, FOOT + 1, 160, 15, DARK, 2);
      g.rect(8, 60, 30, 3, INK); g.rect(8, 80, 30, 3, INK); g.rect(10, 60, 2, 68, INK); g.rect(34, 60, 2, 68, INK);
      for (var k = 0; k < 3; k++) { g.rect(14 + k * 7, 53, 5, 7, INK); g.rect(14 + k * 7, 73, 5, 7, INK); }
      /* the mirror on the right wall shows you back */
      g.rect(100, HUD + 6, 56, 108, INK); g.rect(102, HUD + 8, 52, 104, PAPER); g.dither(102, HUD + 8, 52, 104, MID, 1);
      var up = R.pose > 0 ? 1 : (1 - Math.cos(R.ph * Math.PI * 2)) / 2;
      me(g, MX, up, false);
      g.clip(102, HUD + 8, 52, 104); me(g, 128, up, true); g.clip();
      if (R.pose > 0) { g.rect(118, 52, 10, 7, INK); g.rect(120, 54, 3, 3, PAPER); }   /* the phone held up to the mirror */
      /* the gauge: where the top is */
      g.rect(44, HUD + 8, 6, 52, INK); g.rect(45, HUD + 9, 4, 9, PAPER);
      g.rect(42, Math.round(HUD + 58 - up * 48), 10, 2, R.pose > 0 ? DARK : PAPER);
      if (R.wordT > 0) ML.word(g, R.word, MX, 34);
    },
    end: function (R) {
      var S = ML.S, lines = [t("标准动作 {n} 个", "{n} clean reps", { n: R.good })];
      S.best.gym = Math.max(S.best.gym || 0, R.good);
      lines.push(R.swing >= 3 ? t("借了不少力。教练过来，问要不要买私教课。", "Lots of swinging. A trainer comes over about personal sessions.")
        : R.good < 6 ? t("家里那个健身架，现在挂满了衣服。", "The rack at home is full of laundry now.")
        : t("走前对镜子拍了一张。", "One more mirror photo on the way out."));
      return { xp: R.good >= 10 ? 3 : R.good >= 6 ? 2 : 1, lines: lines };
    }
  });
  /* you, side on, curling: the upper arm stays, the forearm comes up with the dumbbell */
  function me(g, x, up, flip) {
    ML.stand(g, ML.me("street", 2, 0, up > 0.8 ? "happy" : "calm"), x, FOOT, flip);
    var s = flip ? -1 : 1, ex = x + s * 3, ey = FOOT - 20, a = up * 2.5;
    var hx = Math.round(ex + s * Math.sin(a) * 9), hy = Math.round(ey + Math.cos(a) * 9);
    g.line(ex, ey, hx, hy, INK); g.line(ex + 1, ey, hx + 1, hy, INK);
    g.rect(hx - 4, hy - 1, 9, 3, INK); g.rect(hx - 5, hy - 3, 3, 7, INK); g.rect(hx + 3, hy - 3, 3, 7, INK);
  }
  function say(R, w, s) { R.word = w; R.wordT = 0.8; if (s) sfx(s); }
})();
