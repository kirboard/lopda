/* 中年修炼手册 / MidLife: 不解释 no reason given. People come by with questions. There is one answer on the menu,
   "……", and it always works: press A, or wait, and they nod and go on their way. Forum people who said yes to
   other apps (18-folk.js) come by too, under their name, and go off saying one of their own lines. MIT License. */
(function () {
  var Q = [["这事你怎么看？", "What do you make of it?"], ["孩子报哪个班好？", "Which class for the kid?"], ["要不要换车？", "New car or not?"],
    ["那只股还拿着吗？", "Still holding that stock?"], ["今年回老家吗？", "Home for the holiday?"], ["你当年怎么想的？", "What were you thinking then?"],
    ["这个项目还做吗？", "Is the project still on?"], ["钓到了吗？", "Catch anything?"], ["你变了。", "You've changed."], ["后悔吗？", "Any regrets?"]];
  var WAIT = 3.2;
  ML.round("shrug", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("有人来问你事。能选的只有一个：“……”", "People come with questions. There is one answer: \"...\""),
        t("按 A 选它，或者不按，都行。A 开始", "Press A for it, or do not. Either works. A to start")];
    },
    start: function (R) { R.n = 0; R.k = Math.floor(ML.rnd.next() * Q.length); R.st = "in"; R.at = 0; R.x = 170; R.tone = 0; R.by = 0; R.seed = ML.S.day * 5 + Math.floor(ML.rnd.next() * 5); R.p = ML.visitor(0, R.seed); },
    hud: function (R) { return t("不解释 · 送走 {n}", "No reason · {n}", { n: R.n }); },
    update: function (R, dt) {
      R.at += dt;
      if (R.st === "in") { R.x = Math.max(112, R.x - dt * 90); if (R.x <= 112) { R.st = "ask"; R.at = 0; } return; }
      if (R.st === "ask") {
        if (ML.hit() || R.at > WAIT) { R.by = R.at > WAIT ? 1 : 0; R.st = "nod"; R.at = 0; sfx(R.by ? "tick" : "ok"); }
        return;
      }
      if (R.st === "nod") { if (R.at > 0.8) { R.st = "out"; R.at = 0; } return; }
      R.x += dt * 110;
      if (R.x > 175) { R.n += 1; R.p = ML.visitor(R.n, R.seed); R.k = (R.k + 1 + Math.floor(ML.rnd.next() * 3)) % Q.length; R.tone = (R.tone + 1) % 3; R.st = "in"; R.at = 0; }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 90, DARK, 1);
      g.rect(0, 112, 160, 32, DARK); g.dither(0, 113, 160, 31, INK, 1);
      /* you on a bench under the tree; they stand in front of you */
      g.rect(20, 104, 50, 4, INK); g.rect(22, 108, 3, 8, INK); g.rect(64, 108, 3, 8, INK);
      ML.disc(g, 30, HUD + 18, 26, 16, DARK); g.rect(28, HUD + 30, 5, 74, INK);
      ML.stand(g, ML.me("street", 2, 0, "calm"), 46, 114);
      var w = ML.folkPic(R.p, "street", 2, (Math.floor(game.time * 6) % 3), R.tone === 1 ? "hot" : "calm");
      ML.stand(g, w, Math.round(R.x), 114, true);
      if (R.p.forum && R.st !== "nod" && R.x < 150) g.text(R.p.id, clamp(Math.round(R.x), 30, 130), 114 - w.h - 12, { align: "center", color: PAPER, shadow: INK });
      var q = Q[R.k];
      if (R.st === "ask") {
        var qs = t(q[0], q[1]), qw = Math.min(150, g.measure(qs)) + 8, bx = clamp(Math.round(R.x - qw / 2), 4, 156 - qw);
        g.rect(bx, HUD + 8, qw, 14, PAPER); g.frame(bx, HUD + 8, qw, 14, INK); g.text(qs, bx + qw / 2, HUD + 10, { align: "center", color: INK });
        g.window(10, 120, 62, 20); g.text(">", 16, 125, { color: INK }); g.text(t("……", "..."), 44, 125, { align: "center", color: INK });
      }
      if (R.st === "nod") {
        g.rect(30, HUD + 34, 34, 14, PAPER); g.frame(30, HUD + 34, 34, 14, INK); g.text(t("……", "..."), 47, HUD + 36, { align: "center", color: INK });
        var said = R.p.forum && R.p.lines.length ? R.p.lines[R.n % R.p.lines.length] : t("也是", "Fair enough"), sw = g.measure(said);
        g.text(said, clamp(Math.round(R.x), (sw >> 1) + 2, 158 - (sw >> 1)), HUD + 12, { align: "center", color: PAPER, shadow: INK });
      }
    },
    end: function (R) {
      var S = ML.S;
      S.best.shrug = Math.max(S.best.shrug || 0, R.n);
      return { xp: R.n >= 4 ? 3 : R.n >= 2 ? 2 : 1, lines: [t("送走了 {n} 位", "{n} seen off", { n: R.n }), t("一句也没解释，大家都懂了。", "Nothing explained. Everyone understood.")] };
    }
  });
})();
