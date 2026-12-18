/* 中年修炼手册 / MidLife: 复盘 hindsight. A finished price chart: everything that happened is already on it. The
   cursor runs along it; A marks where you would have bought, A again where you would have sold. Looking back,
   you are nearly always right. Then the next chart. MIT License. */
(function () {
  var N = 24, X0 = 12, CW = 5, Y0 = HUD + 18, CH = 70;
  function chart() {
    var c = [], p = 50, best = 0;
    for (var i = 0; i < N; i++) { p = clamp(p + (ML.rnd.next() - 0.48) * 14, 8, 92); c.push(p); }
    for (var a = 0; a < N; a++) for (var b = a + 1; b < N; b++) best = Math.max(best, c[b] - c[a]);
    if (best < 10) return chart();
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c);   /* fill the chart's height, as any chart app does */
    c = c.map(function (v) { return 4 + (v - lo) / (hi - lo) * 92; });
    best = best / (hi - lo) * 92;
    return { c: c, best: best };
  }
  ML.round("review", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("行情已经走完了。光标在走，按 A 记买点，再按 A 记卖点。", "The chart is done. The cursor moves: A marks your buy, A again your sell."),
        t("买在低处，卖在高处。A 开始", "Buy low, sell high. A to start")];
    },
    start: function (R) { R.ch = chart(); R.cur = 0; R.buy = -1; R.sell = -1; R.show = 0; R.good = 0; R.n = 0; R.word = ""; R.speed = 10; },
    hud: function (R) { return t("复盘 · 全对 {n} 张", "Hindsight · {n} perfect", { n: R.good }); },
    update: function (R, dt) {
      if (R.show > 0) { R.show -= dt; if (R.show <= 0) { R.ch = chart(); R.cur = 0; R.buy = -1; R.sell = -1; R.speed = 10 + R.n; } return; }
      R.cur += R.speed * dt;
      var i = Math.min(N - 1, Math.floor(R.cur));
      if (ML.hit()) {
        if (R.buy < 0) { R.buy = i; sfx("tick"); }
        else if (i > R.buy) { R.sell = i; judge(R); }
      }
      if (R.cur >= N) { if (R.buy >= 0 && R.sell < 0) { R.sell = N - 1; judge(R); } else if (R.buy < 0) { R.n += 1; R.show = 0.9; R.word = t("一直在看，没下手", "Just watched"); sfx("tick"); } }
    },
    draw: function (g, R) {
      g.clear(INK);
      g.rect(6, Y0 - 4, 148, CH + 8, DARK);
      for (var gy = 0; gy < 4; gy++) g.rect(8, Y0 + gy * 20, 144, 1, INK);
      var c = R.ch.c, prev = null;
      for (var i = 0; i < N; i++) {
        var x = X0 + i * 6, y = Math.round(Y0 + CH - c[i] / 100 * CH), up = i === 0 || c[i] >= c[i - 1];
        var y0 = prev == null ? y : prev, top = Math.min(y, y0), h = Math.max(2, Math.abs(y - y0));
        g.rect(x + 2, top - 3, 1, h + 6, MID);
        if (up) { g.rect(x, top, CW, h, PAPER); } else { g.rect(x, top, CW, h, MID); }
        prev = y;
      }
      var cx = X0 + Math.min(N - 1, Math.floor(R.cur)) * 6 + 2;
      if (R.show <= 0) g.rect(cx, Y0 - 4, 1, CH + 8, PAPER);
      [[R.buy, t("买", "B")], [R.sell, t("卖", "S")]].forEach(function (m) {
        if (m[0] < 0) return;
        var mx = X0 + m[0] * 6 + 2, my = Math.round(Y0 + CH - c[m[0]] / 100 * CH);
        g.circle(mx, my, 3, PAPER); g.text(m[1], mx, Y0 + CH + 6, { align: "center", color: PAPER });
      });
      if (R.show > 0) g.text(R.word, 80, HUD + 4, { align: "center", color: PAPER });
      else g.text(t("第 {n} 张", "Chart {n}", { n: R.n + 1 }), 80, HUD + 4, { align: "center", color: MID });
      g.text(t("复盘全对，实盘另说。", "Easy in hindsight."), 80, 128, { align: "center", color: DARK });
    },
    end: function (R) {
      var S = ML.S, lines = [t("复盘 {n} 张，全对 {g} 张", "{n} charts, {g} perfect", { n: R.n, g: R.good })];
      S.best.review = Math.max(S.best.review || 0, R.good);
      lines.push(t("实盘那边，今天没敢打开。", "The real account: didn't open it today."));
      return { xp: R.good >= 3 ? 3 : R.good >= 2 ? 2 : 1, lines: lines };
    }
  });
  function judge(R) {
    var c = R.ch.c, gain = c[R.sell] - c[R.buy], f = gain / R.ch.best;
    R.n += 1; R.show = 1.1;
    if (f >= 0.8) { R.good += 1; R.word = t("全对！", "Perfect!"); sfx("ok"); ML.burst(80, 60, 10, PAPER, 40); }
    else if (gain > 0) { R.word = t("吃到了 {p}%", "Got {p}% of the rise", { p: Math.round(f * 100) }); sfx("coin"); }
    else { R.word = t("亏了", "A loss"); sfx("err"); }
  }
})();
