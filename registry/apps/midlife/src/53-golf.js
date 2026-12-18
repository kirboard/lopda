/* 中年修炼手册 / MidLife: 高尔夫 golf. One short hole seen from above. The aim arrow swings, A locks it; the
   power bar runs up and down, A locks it; the ball rolls and slows on the grass. A ball rolling over the cup
   drops if it is slow enough, else it lips out. Par 3, five strokes at most. MIT License. */
(function () {
  var FR = 115, VMIN = 35, VMAX = 205, CUP = 3, CATCH = 62, MAXS = 5;
  var X0 = 6, X1 = 154, Y0 = HUD + 4, Y1 = 138;
  function aimBase(R) { return Math.atan2(R.hy - R.by, R.hx - R.bx); }
  ML.round("golf", {
    time: 0, floor: DARK,
    tip: function () {
      return [t("箭头在摆，按 A 定方向；力量条在跑，再按 A 击球。", "The arrow swings: A to aim. The bar runs: A to hit."),
        t("球慢慢滚到洞上才会掉进去。标准杆三杆。A 开始", "Only a slow ball drops. Par three. A to start")];
    },
    start: function (R) {
      R.bx = 80; R.by = 128; R.vx = 0; R.vy = 0;
      R.hx = 44 + Math.round(ML.rnd.next() * 72); R.hy = 34 + Math.round(ML.rnd.next() * 22);
      R.step = "aim"; R.sw = ML.rnd.next() * 6; R.pw = 0; R.pd = 1; R.ang = 0; R.strokes = 0; R.inHole = false; R.end = 0; R.word = ""; R.wordT = 0; R.lip = 0;
    },
    hud: function (R) { return t("高尔夫 · 第 {n} 杆", "Golf · stroke {n}", { n: Math.min(MAXS, R.strokes + (R.step === "roll" || R.step === "done" ? 0 : 1)) }); },
    update: function (R, dt) {
      R.wordT -= dt;
      if (R.step === "done") { R.end -= dt; if (R.end <= 0) R.over = true; return; }
      if (R.step === "aim") {
        R.sw += dt * 2.6;
        R.ang = aimBase(R) + Math.sin(R.sw) * Math.PI / 4;
        if (ML.hit()) { R.step = "power"; R.pw = 0; R.pd = 1; sfx("tick"); }
        return;
      }
      if (R.step === "power") {
        R.pw += R.pd * dt * 1.25;
        if (R.pw >= 1) { R.pw = 1; R.pd = -1; } else if (R.pw <= 0) { R.pw = 0; R.pd = 1; }
        if (ML.hit()) {
          var v = VMIN + (VMAX - VMIN) * R.pw;
          R.vx = Math.cos(R.ang) * v; R.vy = Math.sin(R.ang) * v; R.strokes += 1; R.step = "roll"; R.lip = 0;
          sfx("click"); game.shake(1, 0.08);
        }
        return;
      }
      /* the roll: grass slows it, the fringe bounces it back, the cup takes it when slow */
      var sp = Math.sqrt(R.vx * R.vx + R.vy * R.vy), n = Math.max(1, Math.ceil(sp * dt / 1.5));
      for (var i = 0; i < n && R.step === "roll"; i++) {
        var h = dt / n;
        R.bx += R.vx * h; R.by += R.vy * h;
        if (R.bx < X0) { R.bx = X0; R.vx = -R.vx * 0.5; } if (R.bx > X1) { R.bx = X1; R.vx = -R.vx * 0.5; }
        if (R.by < Y0) { R.by = Y0; R.vy = -R.vy * 0.5; } if (R.by > Y1) { R.by = Y1; R.vy = -R.vy * 0.5; }
        var dx = R.hx - R.bx, dy = R.hy - R.by, d = Math.sqrt(dx * dx + dy * dy);
        sp = Math.sqrt(R.vx * R.vx + R.vy * R.vy);
        if (d < CUP) {
          if (sp < CATCH) { drop(R); return; }
          if (R.lip <= 0) {   /* too fast: it rattles round the rim and carries on, a little bent */
            R.lip = 0.4; sfx("tick"); var a = Math.atan2(R.vy, R.vx) + (dx * R.vy - dy * R.vx > 0 ? -0.5 : 0.5);
            R.vx = Math.cos(a) * sp * 0.7; R.vy = Math.sin(a) * sp * 0.7; say(R, t("滑过去了", "Lipped out"));
          }
        }
        var slow = FR * h;
        if (sp <= slow) { R.vx = 0; R.vy = 0; } else { R.vx *= (sp - slow) / sp; R.vy *= (sp - slow) / sp; }
      }
      R.lip -= dt;
      if (R.vx === 0 && R.vy === 0 && R.step === "roll") {
        if (R.strokes >= MAXS) { R.step = "done"; R.end = 1.4; say(R, t("捡起来吧", "Pick it up")); sfx("miss"); }
        else { R.step = "aim"; R.sw = 0; }
      }
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the green, mown in stripes, the rough round it */
      g.dither(0, HUD, 160, 144 - HUD, DARK, 2);
      ML.disc(g, 80, 86, 78, 56, MID);
      for (var s = 0; s < 8; s++) g.dither(0, HUD + 6 + s * 16, 160, 8, PAPER, 4);
      ML.ellipse(g, 80, 86, 78, 56, DARK);
      /* the cup and its flag */
      g.circle(R.hx, R.hy, CUP, INK, true);
      if (!R.inHole) {
        g.rect(R.hx, R.hy - 18, 1, 18, INK);
        var fl = Math.round(Math.sin(game.time * 4)); g.rect(R.hx + 1, R.hy - 18, 7, 4 + fl, PAPER); g.frame(R.hx + 1, R.hy - 18, 7, 4 + fl, INK);
      }
      /* the aim: a dotted line from the ball */
      if (R.step === "aim" || R.step === "power") {
        for (var k = 2; k < 9; k++) g.pixel(Math.round(R.bx + Math.cos(R.ang) * k * 4), Math.round(R.by + Math.sin(R.ang) * k * 4), k % 2 ? INK : PAPER);
        var ex = R.bx + Math.cos(R.ang) * 38, ey = R.by + Math.sin(R.ang) * 38;
        g.circle(Math.round(ex), Math.round(ey), 2, INK, true);
      }
      if (!R.inHole) { g.circle(Math.round(R.bx) + 1, Math.round(R.by) + 1, 2, DARK, true); g.circle(Math.round(R.bx), Math.round(R.by), 2, PAPER, true); g.pixel(Math.round(R.bx) - 1, Math.round(R.by) - 1, INK); }
      /* the power bar, standing at the right */
      if (R.step === "power") {
        g.rect(146, 48, 8, 70, INK); g.rect(147, 49 + Math.round(68 * (1 - R.pw)), 6, Math.round(68 * R.pw), PAPER);
      }
      if (R.wordT > 0) ML.word(g, R.word, 80, 22);
    },
    end: function (R) {
      var n = R.strokes, S = ML.S, lines;
      if (R.inHole) {
        S.best.golf = Math.min(S.best.golf || 9, n);
        lines = n > 1 ? [score(n), t("{n} 杆进洞", "Holed in {n}", { n: n })] : [score(n)];
        if (n <= 2) lines.push(t("回去讲了一个月。", "Told everyone for a month."));
      } else lines = [t("五杆没进", "Not in after five"), t("记分卡上写了个 X。", "An X on the scorecard.")];
      return { xp: !R.inHole ? 1 : n <= 2 ? 3 : n === 3 ? 2 : 1, lines: lines };
    }
  });
  function score(n) {
    return n === 1 ? t("一杆进洞！", "Hole in one!") : n === 2 ? t("小鸟球", "Birdie") : n === 3 ? t("标准杆", "Par") : n === 4 ? t("柏忌", "Bogey") : t("双柏忌", "Double bogey");
  }
  function drop(R) {
    R.inHole = true; R.vx = 0; R.vy = 0; R.bx = R.hx; R.by = R.hy; R.step = "done"; R.end = 1.4;
    say(R, score(R.strokes)); sfx(R.strokes <= 2 ? "star" : "ok"); ML.burst(R.hx, R.hy, 10, PAPER, 50);
  }
  function say(R, w) { R.word = w; R.wordT = 1.2; }
})();
