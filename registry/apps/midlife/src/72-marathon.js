/* 中年修炼手册 / MidLife: 马拉松 the marathon. Hold A to run at pace, let go to jog. Pace burns your legs (the bar),
   jogging gives some back; empty, you hit the wall and walk. Jog past a water station to drink. Four hours is
   the line everyone talks about (破四). MIT License. */
(function () {
  var L = 42.195, FAST = 2.4, SLOW = 1.5, WALK = 0.6, WATER = [14, 28, 37], MIN_PER_S = 12, CUT = 32, RX = 52, ROAD = 104;
  ML.round("marathon", {
    time: 0, floor: DARK,
    tip: function () {
      return [t("按住 A 跑配速，松开慢跑。配速费腿，腿没劲了就撞墙，只能走。", "Hold A to run at pace, let go to jog. Pace costs legs; run out and you hit the wall."),
        t("慢跑经过补给站能喝上水。四小时内跑完是破四。A 开始", "Jog past a water station to drink. Under four hours is the goal. A to start")];
    },
    start: function (R) { R.d = 0; R.T = 0; R.leg = 1; R.wall = 0; R.walls = 0; R.drank = 0; R.missed = 0; R.next = 0; R.fast = false; R.word = ""; R.wordT = 0; R.step = 0; },
    hud: function (R) { return t("马拉松 · {k}km · {c}", "Run · {k} km · {c}", { k: Math.min(42.2, R.d).toFixed(1), c: clock(R.T) }); },
    update: function (R, dt) {
      R.wordT -= dt;
      R.T += dt;
      var v;
      if (R.wall > 0) { R.wall -= dt; v = WALK; R.fast = false; if (R.wall <= 0) R.leg = 0.25; }
      else {
        R.fast = ML.holding();
        v = R.fast ? FAST : SLOW;
        R.leg += (R.fast ? -0.1 : 0.05) * dt;
        if (R.leg <= 0) { R.leg = 0; R.wall = 2.2; R.walls += 1; say(R, t("撞墙了", "The wall"), "lose"); game.shake(1, 0.3); }
        R.leg = Math.min(1, R.leg);
      }
      R.d += v * dt;
      R.step += v * dt * 2.2;
      var w = WATER[R.next];
      if (w !== undefined && R.d >= w) {
        R.next += 1;
        if (!R.fast && R.wall <= 0) { R.leg = Math.min(1, R.leg + 0.3); R.drank += 1; say(R, t("喝上水了", "Got a drink"), "pour"); }
        else { R.missed += 1; say(R, t("没拿到水", "Missed the water"), "miss"); }
      }
      if (R.d >= L) { R.over = true; R.fin = true; sfx("win"); }
      else if (R.T >= CUT) { R.over = true; R.fin = false; sfx("lose"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the city at the back moves slowly, the crowd barrier and the road fast */
      g.dither(0, HUD, 160, 40, DARK, 1);
      for (var b = 0; b < 8; b++) {
        var bx = Math.round(((b * 41 - R.d * 6) % 328 + 328) % 328) - 20, bh = 16 + (b * 13) % 22;
        g.rect(bx, HUD + 50 - bh, 18, bh, DARK); for (var wy = 0; wy < bh - 6; wy += 6) g.rect(bx + 4, HUD + 50 - bh + 3 + wy, 3, 2, MID);
      }
      g.rect(0, HUD + 50, 160, 30, MID);
      for (var p = 0; p < 12; p++) {   /* people behind the barrier, cheering */
        var px = Math.round(((p * 17 - R.d * 40) % 204 + 204) % 204) - 12, hop = (Math.floor(game.time * 4 + p) % 2);
        ML.disc(g, px, HUD + 62 - hop, 3, 3, INK); g.rect(px - 3, HUD + 65 - hop, 7, 8, p % 3 ? DARK : INK);
      }
      g.rect(0, HUD + 72, 160, 3, PAPER); g.rect(0, HUD + 75, 160, 1, INK);
      g.rect(0, HUD + 76, 160, 54, DARK);
      for (var m = 0; m < 6; m++) { var mx = Math.round(((m * 34 - R.d * 120) % 204 + 204) % 204) - 20; g.rect(mx, ROAD + 8, 14, 2, PAPER); }
      /* the next water table comes in from the right */
      var w = WATER[R.next];
      if (w !== undefined) {
        var wx = Math.round(RX + (w - R.d) * 60);
        if (wx < 190) { g.rect(wx - 10, ROAD - 14, 20, 4, PAPER); g.rect(wx - 9, ROAD - 10, 2, 8, INK); g.rect(wx + 7, ROAD - 10, 2, 8, INK);
          for (var c = 0; c < 4; c++) g.rect(wx - 8 + c * 5, ROAD - 18, 3, 4, MID); }
      }
      /* you: the frame steps faster at pace, a walk at the wall */
      var f = R.wall > 0 ? Math.floor(R.step) % 2 : Math.floor(R.step) % 3;
      ML.stand(g, ML.me("street", 2, f, R.wall > 0 ? "hot" : R.fast ? "proud" : "calm"), RX, ROAD + 4);
      if (R.wall > 0) for (var s = 0; s < 3; s++) g.pixel(RX + 6 + s * 2, ROAD - 40 + ((game.time * 20 + s * 3) % 6), PAPER);
      /* the legs bar */
      g.text(t("腿", "Legs"), 6, 130, { color: PAPER });
      g.rect(34, 132, 56, 6, INK); g.rect(35, 133, Math.round(54 * R.leg), 4, R.leg < 0.25 ? MID : PAPER);
      g.text(Math.min(42.2, R.d).toFixed(1) + " / 42.2", 152, 130, { align: "right", color: PAPER });
      if (R.wordT > 0) ML.word(g, R.word, 80, 30);
    },
    end: function (R) {
      var S = ML.S, mins = Math.round(R.T * MIN_PER_S), lines;
      if (!R.fin) lines = [t("关门了，坐收容车回来的", "Cut off. Rode back on the sweep bus"), t("跑了 {k} 公里。", "{k} km run.", { k: R.d.toFixed(1) })];
      else {
        if (!S.best.marathon || mins < S.best.marathon) S.best.marathon = mins;
        lines = [t("完赛 {c}", "Finished in {c}", { c: clock(R.T) }),
          R.walls ? t("撞墙 {n} 次，最后两公里是走完的。", "Hit the wall {n} times, walked the end.", { n: R.walls }) : t("奖牌发了九张图。", "The medal got nine photos posted.")];
      }
      return { xp: R.fin && mins < 240 ? 3 : R.fin ? 2 : 1, lines: lines };
    }
  });
  function clock(T) { var m = Math.round(T * MIN_PER_S); return Math.floor(m / 60) + ":" + ("0" + (m % 60)).slice(-2); }
  function say(R, w, s) { R.word = w; R.wordT = 0.9; if (s) sfx(s); }
})();
