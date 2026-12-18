/* 中年修炼手册 / MidLife: 下棋 a game against yourself. Under the tree in the park you play both sides of a board
   of go; you place a black stone, then a white one. A stone placed after a long look is a good one; a quick one
   is not. However it goes, you win, and you lose. MIT License. */
(function () {
  var N = 9, BX = 44, BY = HUD + 14, C = 11, THINK = 2.4;
  ML.round("chess", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("黑白都是你。方向键选位置，A 落子，也可以直接点。", "Black and white are both you. Arrows pick a point, A places a stone, or tap it."),
        t("落子前多想一会儿。A 开始", "Think a while before each stone. A to start")];
    },
    start: function (R) { R.stones = {}; R.n = 0; R.good = 0; R.quick = 0; R.cx = 4; R.cy = 4; R.since = 0; R.word = ""; R.wordT = 0; },
    hud: function (R) { return t("下棋 · 好棋 {n} 手", "Chess · {n} good", { n: R.good }); },
    update: function (R, dt) {
      R.wordT -= dt; R.since += dt;
      if (game.pressed("left")) R.cx = Math.max(0, R.cx - 1);
      if (game.pressed("right")) R.cx = Math.min(N - 1, R.cx + 1);
      if (game.pressed("up")) R.cy = Math.max(0, R.cy - 1);
      if (game.pressed("down")) R.cy = Math.min(N - 1, R.cy + 1);
      var place = game.pressed("a");
      if (ML.worldTap()) {
        var x = Math.round((game.pointer.x - BX) / C), y = Math.round((game.pointer.y - BY) / C);
        if (x >= 0 && x < N && y >= 0 && y < N) { R.cx = x; R.cy = y; place = true; }
      }
      if (!place) return;
      var key = R.cx + "," + R.cy;
      if (R.stones[key] != null) { say(R, t("这里有子了", "Taken"), "err"); return; }
      R.stones[key] = R.n % 2; R.n += 1;
      if (R.since >= THINK) { R.good += 1; say(R, t("好棋", "Good move"), "ok"); }
      else { R.quick += 1; say(R, t("快了点", "A bit quick"), "tap"); }
      R.since = 0;
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the stone table in the park, leaves overhead */
      g.dither(0, HUD, 160, 20, DARK, 2);
      for (var l = 0; l < 9; l++) ML.disc(g, 8 + l * 19, HUD + 2 + (l % 2) * 4, 10, 5, DARK);
      g.rect(BX - 10, BY - 8, N * C - C + 20, N * C - C + 16, INK); g.rect(BX - 9, BY - 7, N * C - C + 18, N * C - C + 14, PAPER);
      for (var i = 0; i < N; i++) { g.rect(BX, BY + i * C, (N - 1) * C + 1, 1, DARK); g.rect(BX + i * C, BY, 1, (N - 1) * C + 1, DARK); }
      for (var k in R.stones) {
        var p = k.split(","), sx = BX + p[0] * C, sy = BY + p[1] * C;
        ML.disc(g, sx, sy, 4, 4, INK); if (R.stones[k]) ML.disc(g, sx, sy, 3, 3, PAPER);
      }
      var cx = BX + R.cx * C, cy = BY + R.cy * C, blink = Math.floor(game.time * 3) % 2;
      g.frame(cx - 5, cy - 5, 11, 11, blink ? INK : DARK);
      /* whose turn, and how long you have looked */
      ML.disc(g, 20, 70, 6, 6, INK); if (R.n % 2) ML.disc(g, 20, 70, 5, 5, PAPER);
      g.rect(12, 84, 16, 40, INK); g.rect(13, 85 + Math.round(38 * (1 - Math.min(1, R.since / THINK))), 14, Math.round(38 * Math.min(1, R.since / THINK)), R.since >= THINK ? PAPER : MID);
      if (R.wordT > 0) ML.word(g, R.word, 80, BY + 36);
    },
    end: function (R) {
      var S = ML.S;
      S.best.chess = Math.max(S.best.chess || 0, R.good);
      return { xp: R.good >= 4 ? 3 : R.good >= 2 ? 2 : 1, lines: [t("你赢了。你也输了。", "You won. You also lost."),
        R.quick > R.good ? t("下得太快，旁边看棋的大爷都急了。", "Too quick: the old men watching got restless.") : t("看棋的大爷说：这盘有意思。", "An old man watching: an interesting one.")] };
    }
  });
  function say(R, w, s) { R.word = w; R.wordT = 0.7; if (s) sfx(s); }
})();
