/* 中年修炼手册 / MidLife: 路亚 lure fishing. From the bank: the power bar runs, A casts; a lure that lands near a
   swirl gets a strike. Then hold A to reel. The line has a tension meter: reel while the fish runs and it snaps,
   let go and the fish takes line back. Bring it to the bank. MIT License. */
(function () {
  var BANK = 22, WATER = 78, FAR = 150;
  function swirl(R) { R.sx = 60 + Math.round(ML.rnd.next() * 80); R.sw = 0; }
  ML.round("lure", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("力量条在跑，按 A 抛竿。落在水花旁边才有鱼咬。", "The bar runs: A casts. Land near the swirl for a strike."),
        t("中鱼后按住 A 收线。鱼冲的时候松手，不然线断。A 开始", "Then hold A to reel. Let go when it runs, or the line snaps. A to start")];
    },
    start: function (R) { R.st = "power"; R.pw = 0; R.pd = 1; R.lx = BANK; R.ten = 0; R.run = 0; R.landed = 0; R.snaps = 0; R.big = 0; R.word = ""; R.wordT = 0; R.wait = 0; swirl(R); },
    hud: function (R) { return t("路亚 · 上岸 {n} 条", "Lure · {n} landed", { n: R.landed }); },
    update: function (R, dt) {
      R.wordT -= dt; R.sw += dt;
      if (R.st === "power") {
        R.pw += R.pd * dt * 1.1; if (R.pw >= 1) { R.pw = 1; R.pd = -1; } else if (R.pw <= 0) { R.pw = 0; R.pd = 1; }
        if (ML.hit()) { R.st = "fly"; R.fly = 0; R.to = BANK + 14 + R.pw * (FAR - BANK - 14); sfx("cast"); }
        return;
      }
      if (R.st === "fly") {
        R.fly += dt / 0.6; R.lx = BANK + (R.to - BANK) * Math.min(1, R.fly);
        if (R.fly >= 1) {
          sfx("plop"); ML.burst(R.lx, WATER, 5, PAPER, 30, 80);
          if (Math.abs(R.lx - R.sx) < 14) { R.st = "bite"; R.wait = 0.3 + ML.rnd.next() * 0.5; } else { R.st = "back"; say(R, t("没鱼，收回来", "Nothing. Reel in")); }
        }
        return;
      }
      if (R.st === "back") {   /* reel the empty lure in, then cast again */
        if (ML.holding()) R.lx -= 90 * dt;
        if (R.lx <= BANK) { R.st = "power"; R.pw = 0; R.pd = 1; R.lx = BANK; }
        return;
      }
      if (R.st === "bite") { R.wait -= dt; if (R.wait <= 0) { R.st = "fight"; R.ten = 0.2; R.run = 0; R.next = 0.6 + ML.rnd.next(); R.fish = ML.rnd.next() < 0.25 ? 2 : 1; sfx("bite"); say(R, t("中鱼！", "Fish on!")); game.shake(1, 0.2); } return; }
      if (R.st === "fight") {
        var reel = ML.holding();
        R.next -= dt;
        if (R.run <= 0 && R.next <= 0) { R.run = 0.5 + ML.rnd.next() * 0.5 * R.fish; R.next = 1.0 + ML.rnd.next() * 1.0; }
        if (R.run > 0) { R.run -= dt; R.lx = Math.min(FAR, R.lx + 26 * R.fish * dt); }
        if (reel) { R.lx -= (R.run > 0 ? 8 : 62) * dt; R.ten += (R.run > 0 ? 1.3 : 0.18) * dt; R.rt = (R.rt || 0) - dt; if (R.rt <= 0) { sfx("reel"); R.rt = 0.09; } }
        else { R.ten -= 0.7 * dt; if (R.run > 0) R.lx += 10 * dt; }
        R.ten = clamp(R.ten + (R.run > 0 ? 0.25 * dt * R.fish : 0), 0, 2);
        if (R.ten >= 1) { R.snaps += 1; R.st = "back"; R.lx = BANK; say(R, t("线断了", "Snapped")); sfx("miss"); game.shake(1, 0.2); swirl(R); R.st = "power"; R.pw = 0; R.pd = 1; return; }
        if (R.lx <= BANK + 2) {
          R.landed += 1; if (R.fish === 2) R.big += 1;
          say(R, R.fish === 2 ? t("大鲈鱼！", "A big bass!") : t("一条鲈鱼", "A bass")); sfx("catch"); ML.burst(BANK + 4, WATER - 6, 10, PAPER, 50);
          R.st = "power"; R.pw = 0; R.pd = 1; R.lx = BANK; R.ten = 0; swirl(R);
        }
      }
    },
    draw: function (g, R) {
      g.clear(PAPER);
      g.dither(0, HUD, 160, 40, MID, 4);
      ML.disc(g, 120, 60, 40, 10, MID); ML.disc(g, 40, 64, 30, 6, MID);
      g.rect(0, WATER, 160, 144 - WATER, MID); g.dither(0, WATER + 8, 160, 60, DARK, 3);
      for (var k = 0; k < 5; k++) g.rect((k * 37 + Math.floor(game.time * 10)) % 170 - 10, WATER + 4 + k * 9, 12, 1, PAPER);
      /* the bank, you on it, the rod */
      g.rect(0, WATER - 6, BANK, 144 - WATER + 6, DARK); g.rect(0, WATER - 6, BANK, 1, INK);
      ML.stand(g, ML.me("street", 2, 0, "calm"), 9, WATER - 6);
      var tipx = BANK + 8, tipy = WATER - 36 + (R.st === "fight" ? Math.round(R.ten * 8) : 0);
      g.line(12, WATER - 20, tipx, tipy, INK);
      /* the swirl: rings where the fish is waiting */
      if (R.st === "power" || R.st === "fly") { var r = 2 + Math.floor(R.sw * 6) % 6; ML.ellipse(g, R.sx, WATER + 2, r + 2, 1 + r / 3, PAPER); }
      /* the line and the lure */
      var ly = R.st === "fly" ? WATER - Math.sin(Math.min(1, R.fly) * Math.PI) * 40 : WATER + 1;
      if (R.st !== "power") {
        g.line(tipx, tipy, Math.round(R.lx), Math.round(ly), R.st === "fight" && R.ten > 0.75 ? PAPER : DARK);
        g.rect(Math.round(R.lx) - 1, Math.round(ly) - 1, 3, 2, INK);
      }
      if (R.st === "fight") {
        if (R.run > 0) for (var s = 0; s < 3; s++) g.pixel(Math.round(R.lx) + s * 3 - 3, WATER - 2 - (s % 2), PAPER);
        g.rect(146, 30, 8, 44, INK); g.rect(147, 31 + Math.round(42 * (1 - Math.min(1, R.ten))), 6, Math.round(42 * Math.min(1, R.ten)), R.ten > 0.75 ? PAPER : MID);
        g.text(t("张力", "Line"), 150, 76, { align: "center", color: INK });
      }
      if (R.st === "power") { g.rect(40, 30, 80, 6, INK); g.rect(41, 31, Math.round(78 * R.pw), 4, PAPER); }
      if (R.wordT > 0) ML.word(g, R.word, 80, 42, true);
    },
    end: function (R) {
      var S = ML.S, lines = [t("上岸 {n} 条", "{n} landed", { n: R.landed })];
      S.best.lure = Math.max(S.best.lure || 0, R.landed);
      if (R.big) lines.push(t("其中大的 {n} 条，拍了照片到处发。", "{n} big ones: photos sent to everyone.", { n: R.big }));
      else if (R.snaps) lines.push(t("断了 {n} 次线，饵比鱼贵。", "{n} snapped lines. The lures cost more than fish.", { n: R.snaps }));
      else if (!R.landed) lines.push(t("装备很好，鱼不知道。", "Great gear. The fish didn't know."));
      return { xp: R.landed >= 3 ? 3 : R.landed >= 2 ? 2 : 1, lines: lines };
    }
  });
  function say(R, w) { R.word = w; R.wordT = 1; }
})();
