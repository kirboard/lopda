/* 中年修炼手册 / MidLife: 盘串 the beads. A and B are your right and left hand; rubbing them in turn at an easy
   pace turns the bracelet one bead and adds to its patina (包浆), which stays in the save, so the beads grow darker
   and shinier day by day. The same hand twice slips; too fast strikes sparks; too slow and the beads lose their
   spirit (没灵性). MIT License. */
(function () {
  var ROUND = 15, FAST = 0.15, GOOD0 = 0.25, GOOD1 = 0.6, SLOW = 0.9;
  var CX = 80, CY = 70, RING = 26, N = 12;
  var B = null;
  function newRound() {
    B = { phase: "tip", time: ROUND, last: null, since: 0, good: 0, combo: 0, best: 0, angle: 0, target: 0,
      word: "", wordT: 0, dull: false, slips: 0, sparks: 0, rubA: 0, rubB: 0 };
  }
  function word(w) { B.word = w; B.wordT = 0.7; }
  function rub(hand) {
    var gap = B.since;
    if (hand === "a") B.rubA = 0.15; else B.rubB = 0.15;
    if (B.last === hand) {
      B.combo = 0; B.slips += 1; B.target -= 0.5; word(t("手滑", "Slipped")); sfx("slip");
    } else if (B.last && gap < FAST) {
      B.combo = 0; B.sparks += 1; word(t("盘出火星了", "Sparks!")); sfx("spark");
      ML.burst(CX + (hand === "a" ? RING : -RING), CY, 10, PAPER, 70, 60);
    } else if (!B.last || (gap >= GOOD0 && gap <= GOOD1)) {
      B.good += 1; B.combo += 1; B.best = Math.max(B.best, B.combo); B.target += 1;
      game.sfx({ wave: "triangle", from: 1500 + Math.min(B.combo, 12) * 40, to: 1400, ms: 25, vol: 0.18 });
      if (B.combo > 0 && B.combo % 8 === 0) word(t("有灵性了", "It's alive"));
    } else {
      B.target += 0.5; sfx("click");               /* a rub off the beat still turns it, but adds nothing */
    }
    B.last = hand; B.since = 0; B.dull = false;
  }
  function end() {
    var S = ML.S, before = Math.floor(S.gloss);
    S.gloss = clamp(S.gloss + B.good * 0.25 - B.sparks * 0.5, 0, 100);
    if (B.good > S.beads.best) S.beads.best = B.good;
    var lines = [t("盘了 {n} 下，最长连 {c} 下", "{n} good rubs, best run {c}", { n: B.good, c: B.best })];
    lines.push(t("包浆 {g}", "Patina {g}", { g: Math.floor(S.gloss) }) + (Math.floor(S.gloss) > before ? t("，又亮了一点", ", a bit shinier") : ""));
    ML.fxClear();
    ML.finish("beads", B.good >= 28 ? 3 : B.good >= 14 ? 2 : 1, lines);
  }
  /* one bead: its tone darkens and its shine grows with the patina */
  function bead(g, x, y, gloss) {
    var base = gloss >= 60 ? DARK : MID, hi = gloss >= 20 ? 2 : 1;
    g.circle(x, y, 5, INK, true);
    g.circle(x, y, 4, base, true);
    if (gloss >= 40) g.circle(x - 1, y - 1, 2, gloss >= 80 ? MID : base, true);
    g.rect(x - 2, y - 3, hi, hi, PAPER);
    if (gloss >= 80) g.pixel(x + 2, y + 1, MID);
  }
  /* a hand: a round mitt with three finger lines; down: pressed in for a rub */
  function hand(g, x, y, left, down) {
    var dx = down ? (left ? 3 : -3) : 0;
    ML.disc(g, x + dx, y, 13, 16, INK);
    ML.disc(g, x + dx, y, 12, 15, PAPER);
    for (var k = -1; k <= 1; k++) g.rect(x + dx + (left ? 2 : -9), y + k * 6, 8, 1, MID);
    g.rect(x + dx - 5, y + 14, 10, 16, PAPER); g.frame(x + dx - 6, y + 14, 12, 16, INK);   /* the wrist and sleeve */
    g.rect(x + dx - 7, y + 24, 14, 8, MID); g.frame(x + dx - 7, y + 24, 14, 8, INK);
  }
  ML.BUILT.beads = 1;
  game.scene("beads", { name: "beads",
    enter: function () { newRound(); ML.fxClear(); ML.bands = null; ML.floor = INK; ML.leave(ML.quitRound); game.ambience(null); },
    update: function (dt) {
      ML.fxUpdate(dt);
      B.wordT = Math.max(0, B.wordT - dt); B.rubA = Math.max(0, B.rubA - dt); B.rubB = Math.max(0, B.rubB - dt);
      B.angle += (B.target - B.angle) * Math.min(1, dt * 10);
      if (B.phase === "tip") { if (ML.ready()) { sfx("tap"); B.phase = "play"; } return; }
      B.time -= dt; B.since += dt;
      if (B.time <= 0) { end(); return; }
      if (game.pressed("a")) rub("a");
      if (game.pressed("b")) rub("b");
      if (ML.worldTap()) rub(game.pointer.x >= 80 ? "a" : "b");
      if (B.last && B.since > SLOW && !B.dull) { B.dull = true; B.combo = 0; word(t("没灵性", "No spirit")); }
    },
    draw: function (g) {
      var gl = ML.S.gloss;
      g.clear(DARK);
      g.dither(0, HUD, 160, 130, INK, 1);
      /* the ring of beads, a cord and a tassel */
      ML.ellipse(g, CX, CY, RING, RING, MID);
      for (var i = 0; i < N; i++) {
        var a = (i + B.angle) / N * Math.PI * 2 - Math.PI / 2;
        bead(g, Math.round(CX + Math.cos(a) * RING), Math.round(CY + Math.sin(a) * RING), gl);
      }
      g.rect(CX - 1, CY + RING + 4, 3, 6, MID); g.rect(CX - 3, CY + RING + 10, 7, 8, DARK); g.frame(CX - 3, CY + RING + 10, 7, 8, INK);
      hand(g, CX - RING - 10, CY + 2, true, B.rubB > 0);
      hand(g, CX + RING + 10, CY + 2, false, B.rubA > 0);
      /* the pace bar: the time since the last rub; the easy pace is marked */
      var bx = 20, bw = 120, by = 122, k = function (s) { return bx + Math.round(clamp(s / 1, 0, 1) * bw); };
      g.rect(bx, by, bw, 7, INK);
      g.rect(k(GOOD0), by + 1, k(GOOD1) - k(GOOD0), 5, MID);
      g.rect(bx + 1, by + 1, k(FAST) - bx - 1, 5, DARK);
      if (B.last) { var m = k(B.since); g.rect(m - 1, by - 2, 3, 11, PAPER); }
      g.text("B", 6, by - 3, { color: B.last === "a" ? PAPER : MID });
      g.text("A", 148, by - 3, { color: B.last === "b" ? PAPER : MID });
      if (B.wordT > 0) g.text(B.word, CX, CY - 6, { align: "center", color: PAPER, shadow: INK });
      else if (B.combo >= 3) g.text("×" + B.combo, CX, CY - 6, { align: "center", color: MID });
      ML.fxDraw(g);
      ML.hud(g, t("盘串 · {n} 下", "Beads · {n}", { n: B.good }), "", B.time / ROUND);
      if (B.phase === "tip") ML.tip(g, [
        t("A 是右手，B 是左手，轮流按。", "A is your right hand, B your left: take turns."),
        t("不快不慢，跟着下面的灰格。太快冒火星，太慢没灵性。", "Keep to the grey band: too fast sparks, too slow goes dull."),
        t("手串会越盘越亮。A 开始", "The beads shine more every day. A to start")
      ]);
    }
  });
})();
