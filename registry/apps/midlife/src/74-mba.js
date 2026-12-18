/* 中年修炼手册 / MidLife: 商学院 the MBA class. Buzzword bingo: the lecturer's words go by in a bubble; when one is
   on your card, mark it (arrows and A, or tap it). Three in a row and you nearly shout. Marking a word he did
   not just say gets you a look from the next desk. MIT License. */
(function () {
  var WORDS = [["赋能", "Enable"], ["抓手", "Lever"], ["闭环", "Loop"], ["对齐", "Align"], ["颗粒度", "Grain"], ["护城河", "Moat"],
    ["赛道", "Track"], ["打通", "Connect"], ["沉淀", "Distil"], ["心智", "Mindset"], ["矩阵", "Matrix"], ["生态", "Ecology"],
    ["链路", "Chain"], ["复用", "Reuse"], ["拉通", "Sync"], ["痛点", "Pain"]];
  var CX = 11, CY = HUD + 40, CW = 46, CH = 26, SAY = 1.7, GRACE = 0.6;
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  ML.round("mba", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("老师说到你卡片上的词，就把它圈上：方向键加 A，或者直接点。", "When the lecturer says a word on your card, mark it: arrows and A, or tap it."),
        t("连成一行算一个。圈错了，旁边的人会看你。A 开始", "Three in a row counts. Mark a wrong one and the next desk looks at you. A to start")];
    },
    start: function (R) {
      var pool = WORDS.map(function (w, i) { return i; });
      for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(ML.rnd.next() * (i + 1)), x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
      R.card = pool.slice(0, 9); R.mark = [0, 0, 0, 0, 0, 0, 0, 0, 0]; R.cur = 4; R.lines = 0; R.wrong = 0; R.got = [];
      R.w = -1; R.prev = -1; R.wT = 0.4; R.since = 9; R.word = ""; R.wordT = 0; R.shout = 0;
    },
    hud: function (R) { return t("商学院 · 连了 {n} 行", "MBA · {n} lines", { n: R.lines }); },
    update: function (R, dt) {
      R.wordT -= dt; R.since += dt; R.shout -= dt;
      R.wT -= dt;
      if (R.wT <= 0) {
        R.prev = R.w; R.since = 0; R.wT = SAY;
        /* most of the time a word from the card that is still open, so a line can be made */
        var open = R.card.filter(function (w, i) { return !R.mark[i]; }), w;
        do { w = open.length && ML.rnd.next() < 0.6 ? open[Math.floor(ML.rnd.next() * open.length)] : Math.floor(ML.rnd.next() * WORDS.length); } while (w === R.prev);
        R.w = w; sfx("tick");
      }
      if (game.pressed("left")) R.cur = R.cur % 3 ? R.cur - 1 : R.cur + 2;
      if (game.pressed("right")) R.cur = R.cur % 3 < 2 ? R.cur + 1 : R.cur - 2;
      if (game.pressed("up")) R.cur = (R.cur + 6) % 9;
      if (game.pressed("down")) R.cur = (R.cur + 3) % 9;
      var pick = -1;
      if (game.pressed("a")) pick = R.cur;
      else if (ML.worldTap()) {
        var c = Math.floor((game.pointer.x - CX) / CW), r = Math.floor((game.pointer.y - CY) / CH);
        if (c >= 0 && c < 3 && r >= 0 && r < 3) { pick = r * 3 + c; R.cur = pick; }
      }
      if (pick >= 0 && !R.mark[pick]) {
        var said = R.card[pick] === R.w || (R.card[pick] === R.prev && R.since < GRACE);
        if (!said) { R.wrong += 1; say(R, t("他没说这个", "He did not say that"), "err"); return; }
        R.mark[pick] = 1; sfx("ok");
        var made = 0;
        LINES.forEach(function (l, k) { if (R.got.indexOf(k) < 0 && l.every(function (i) { return R.mark[i]; })) { R.got.push(k); made += 1; } });
        if (made) { R.lines += made; R.shout = 1.2; say(R, t("差点喊出声", "You almost shout it"), "star"); ML.burst(80, CY + 39, 14, PAPER, 50); }
      }
    },
    draw: function (g, R) {
      g.clear(DARK);
      /* the lecturer by the board, his words in a bubble */
      g.rect(4, HUD + 3, 70, 26, INK); g.rect(5, HUD + 4, 68, 24, DARK);
      g.text("2x2", 16, HUD + 8, { color: MID }); g.rect(40, HUD + 8, 1, 16, MID); g.rect(30, HUD + 16, 22, 1, MID);
      var bob = Math.floor(game.time * 3) % 2;
      g.rect(80, HUD + 14 + bob, 8, 18, INK); ML.disc(g, 84, HUD + 10 + bob, 4, 4, INK); g.line(80, HUD + 18, 72, HUD + 12 - bob * 3, INK);
      if (R.w >= 0) {
        g.rect(94, HUD + 4, 62, 20, PAPER); g.frame(94, HUD + 4, 62, 20, INK); g.line(94, HUD + 16, 89, HUD + 20, INK);
        g.text(t(WORDS[R.w][0], WORDS[R.w][1]), 125, HUD + 9, { align: "center", color: INK });
      }
      /* your card */
      g.rect(CX - 3, CY - 3, CW * 3 + 6, CH * 3 + 6, INK); g.rect(CX - 2, CY - 2, CW * 3 + 4, CH * 3 + 4, PAPER);
      for (var i = 0; i < 9; i++) {
        var x = CX + (i % 3) * CW, y = CY + Math.floor(i / 3) * CH, m = R.mark[i];
        if (m) g.rect(x + 1, y + 1, CW - 2, CH - 2, R.shout > 0 && Math.floor(game.time * 8) % 2 ? MID : DARK);
        g.frame(x, y, CW, CH, MID);
        g.text(t(WORDS[R.card[i]][0], WORDS[R.card[i]][1]), x + CW / 2, y + 7, { align: "center", color: m ? PAPER : INK });
        if (m) { g.line(x + 4, y + CH - 5, x + CW - 5, y + 4, PAPER); }
      }
      var cx = CX + (R.cur % 3) * CW, cy = CY + Math.floor(R.cur / 3) * CH;
      g.frame(cx - 1, cy - 1, CW + 2, CH + 2, INK); g.frame(cx, cy, CW, CH, INK);
      if (R.wordT > 0) ML.word(g, R.word, 80, CY - 12);
    },
    end: function (R) {
      var S = ML.S, lines = [t("连了 {n} 行", "{n} lines", { n: R.lines })];
      S.best.mba = Math.max(S.best.mba || 0, R.lines);
      lines.push(R.wrong >= 3 ? t("圈错了 {n} 个。同桌把你拉进了另一个群。", "{n} wrong marks. Your neighbour adds you to another group.", { n: R.wrong })
        : t("结业合影，站第二排。", "Class photo: second row."));
      return { xp: R.lines >= 3 ? 3 : R.lines >= 1 ? 2 : 1, lines: lines };
    }
  });
  function say(R, w, s) { R.word = w; R.wordT = 0.9; if (s) sfx(s); }
})();
