/* 中年修炼手册 / MidLife: 戒烟 quitting. You are quitting, again. Friends hold out a cigarette from the left, the
   right or over your shoulder; press that way (or tap that side) to wave it off before your hand takes it. The
   round counts the ones you turned down; a quit that slips adds one to how many times you have quit. MIT License. */
(function () {
  var DIRS = ["left", "right", "up"];
  var WHO = [["老同学", "Classmate"], ["同事", "Colleague"], ["表弟", "Cousin"], ["客户", "Client"], ["邻居", "Neighbour"]];
  var ASK = [["来一根？", "Have one?"], ["就一根。", "Just one."], ["给个面子。", "Come on."], ["好烟。", "Good stuff."]];
  function hand(o) {   /* where the offered hand ends up */
    return o.d === "left" ? { x: 22 + o.reach * 26, y: 74 } : o.d === "right" ? { x: 138 - o.reach * 26, y: 74 } : { x: 80, y: HUD + 4 + o.reach * 26 };
  }
  ML.round("quit", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("有人递烟：从哪边来，就按哪边（← → ▲），或点那一边。", "Someone offers: press that way (← → ▲), or tap that side."),
        t("慢了手就接过来了。A 开始", "Too slow and your hand takes it. A to start")];
    },
    start: function (R) { ML._quit = function () { return R.o; };   /* for the tests: the offer in front of you */
      R.o = null; R.wait = 0.8; R.no = 0; R.took = 0; R.smoke = 0; R.k = 0; R.say = null; },
    hud: function (R) { return t("戒烟 · 推掉 {n} 根", "Quit · said no {n}", { n: R.no }); },
    update: function (R, dt) {
      R.smoke = Math.max(0, R.smoke - dt);
      if (!R.o) {
        R.wait -= dt;
        if (R.wait <= 0) {
          R.k += 1;
          R.o = { d: DIRS[Math.floor(ML.rnd.next() * 3)], t: 0, life: Math.max(0.85, 1.35 - R.k * 0.04), reach: 0,
            who: WHO[Math.floor(ML.rnd.next() * WHO.length)], ask: ASK[Math.floor(ML.rnd.next() * ASK.length)], gone: 0 };
          sfx("tick");
        }
        return;
      }
      var o = R.o;
      if (o.gone) { o.gone -= dt; o.reach = Math.max(0, o.reach - dt * 4); if (o.gone <= 0) { R.o = null; R.wait = rand(0.35, 0.8); } return; }
      o.t += dt; o.reach = Math.min(1, o.t / 0.35);
      var said = null;
      DIRS.forEach(function (d) { if (game.pressed(d)) said = d; });
      if (ML.worldTap()) { var p = game.pointer; said = p.y < 56 && p.x > 50 && p.x < 110 ? "up" : p.x < 80 ? "left" : "right"; }
      if (said) {
        if (said === o.d) { R.no += 1; o.gone = 0.3; sfx("ok"); var h = hand(o); ML.pop(t("不了不了", "No thanks"), h.x, h.y - 6); }
        else sfx("err");
        return;
      }
      if (o.t > o.life) { R.took += 1; o.gone = 0.3; R.smoke = 1.6; sfx("sigh"); game.shake(1, 0.2); ML.pop(t("……就一根", "...just one"), 80, 44); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 104, DARK, 1);
      g.rect(0, 118, 160, 26, DARK); g.rect(0, 118, 160, 1, INK);
      var mood = R.took ? "cold" : R.no > 4 ? "proud" : "calm";
      ML.stand(g, ML.me("full", 0, 0, mood), 80, 140);
      if (R.smoke > 0) {
        /* in the mouth, outlined: paper on the paper shirt vanished */
        g.frame(81, 83, 12, 4, INK); g.rect(82, 84, 10, 2, PAPER); g.rect(90, 84, 2, 2, DARK);
        for (var s = 0; s < 4; s++) g.pixel(92 + Math.round(Math.sin(game.time * 3 + s) * 2), 79 - s * 4, s % 2 ? MID : PAPER);
      }
      var o = R.o;
      if (o) {
        var h = hand(o), x = Math.round(h.x), y = Math.round(h.y);
        /* the sleeve and the hand, the cigarette between two fingers */
        if (o.d === "left") { g.rect(0, y - 3, x - 4, 8, DARK); g.frame(-1, y - 3, x - 3, 8, INK); }
        else if (o.d === "right") { g.rect(x + 4, y - 3, 160 - x, 8, DARK); g.frame(x + 4, y - 3, 160 - x, 8, INK); }
        else { g.rect(x - 4, HUD, 8, y - HUD - 4, DARK); g.frame(x - 4, HUD - 1, 8, y - HUD - 3, INK); }
        g.rect(x - 4, y - 3, 8, 7, PAPER); g.frame(x - 4, y - 3, 8, 7, INK);
        g.rect(x - 1, y - 9, 2, 7, PAPER); g.rect(x - 1, y - 9, 2, 2, DARK); g.frame(x - 2, y - 10, 4, 9, INK);
        if (!o.gone) {
          /* two 12-dot lines need 30 rows; the box sits above the cigarette and inside the screen */
          var bx = o.d === "left" ? 4 : o.d === "right" ? 82 : 86, by = o.d === "up" ? HUD + 6 : 33;
          g.window(bx, by, 74, 30);
          g.text(t(o.who[0], o.who[1]), bx + 37, by + 3, { align: "center", color: DARK });
          g.text(t(o.ask[0], o.ask[1]), bx + 37, by + 16, { align: "center", color: INK });
        }
      }
      if (R.took) g.text(t("接了 {n} 根", "took {n}", { n: R.took }), 156, 130, { color: PAPER, align: "right" });
    },
    end: function (R) {
      var S = ML.S, n = S.best.quitn || 1, lines = [];
      if (R.took) {
        S.best.quitn = n + 1;
        lines.push(t("推掉 {a} 根，接了 {b} 根。", "Said no to {a}, took {b}.", { a: R.no, b: R.took }));
        lines.push(t("明天开始，戒烟第 {n} 次。", "From tomorrow: quit number {n}.", { n: n + 1 }));
      } else {
        S.best.quitn = n;
        lines.push(t("一根没接，推掉 {a} 根。", "Took none, said no to {a}.", { a: R.no }));
        lines.push(t("戒烟第 {n} 次，这次是真的。", "Quit number {n}. This time for real.", { n: n }));
      }
      return { xp: R.took ? (R.took === 1 ? 2 : 1) : 3, lines: lines };
    }
  });
})();
