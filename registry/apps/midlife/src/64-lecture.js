/* 中年修炼手册 / MidLife: 讲座 seminars. A paid weekend seminar in a hotel hall; the slides change, you get
   sleepy. When your head starts to nod, press A: it turns into a nod of agreement. Too late and your head hits
   the table; pressing when you are not nodding is a clap at the wrong moment. MIT License. */
(function () {
  var SLIDES = [["认知升级", "Upgrade your mind"], ["底层逻辑", "Underlying logic"], ["长期主义", "Long-termism"], ["第一性原理", "First principles"],
    ["格局", "Think bigger"], ["降维打击", "Hit from above"], ["做时间的朋友", "Befriend time"], ["破圈", "Break the circle"]];
  ML.round("lecture", {
    time: 16, floor: DARK,
    tip: function () {
      return [t("讲台上在讲，你开始犯困。", "The speaker talks. You get sleepy."),
        t("头往下点的那一下按 A，变成点头称是。A 开始", "When your head nods, press A: it becomes a nod of agreement. A to start")];
    },
    start: function (R) { R.nod = 0; R.st = "up"; R.wait = 1.2; R.good = 0; R.slept = 0; R.claps = 0; R.slide = Math.floor(ML.rnd.next() * SLIDES.length); R.sT = 0; R.word = ""; R.wordT = 0; R.k = 0; },
    hud: function (R) { return t("讲座 · 点头 {n} 次", "Seminar · {n} nods", { n: R.good }); },
    update: function (R, dt) {
      R.wordT -= dt; R.sT += dt;
      if (R.sT > 2.6) { R.sT = 0; R.slide = (R.slide + 1) % SLIDES.length; sfx("page"); }
      var hit = ML.hit();
      if (R.st === "up") {
        R.wait -= dt;
        if (hit) { R.claps += 1; say(R, t("鼓掌早了", "Clapped too soon")); sfx("tick"); }
        if (R.wait <= 0) { R.st = "nod"; R.nod = 0; R.k += 1; }
        return;
      }
      if (R.st === "nod") {
        R.nod += dt / Math.max(0.55, 0.9 - R.k * 0.03);
        if (hit && R.nod > 0.15) { R.good += 1; R.st = "agree"; R.at = 0; say(R, t("说得对", "So true"), "ok"); return; }
        if (R.nod >= 1) { R.slept += 1; R.st = "down"; R.at = 0; game.shake(1, 0.2); say(R, t("咚", "Thud"), "hit"); }
        return;
      }
      R.at += dt;
      if (R.at > (R.st === "down" ? 1 : 0.4)) { R.st = "up"; R.nod = 0; R.wait = 0.8 + ML.rnd.next() * 1.6; }
    },
    draw: function (g, R) {
      g.clear(DARK);
      /* the screen at the front, the speaker, rows of heads */
      g.rect(24, HUD + 4, 112, 44, INK); g.rect(26, HUD + 6, 108, 40, PAPER);
      var s = SLIDES[R.slide]; g.text(t(s[0], s[1]), 80, HUD + 18, { align: "center", color: INK });
      g.rect(40, HUD + 34, 80, 1, MID);
      var sp = Math.floor(game.time * 3) % 2;
      g.rect(140, 54, 8, 22, INK); ML.disc(g, 144, 50, 4, 4, INK); g.line(140, 60, 134 - sp * 2, 54 - sp * 3, INK);
      for (var r = 0; r < 2; r++) for (var c = 0; c < 6; c++) { var hx = 18 + c * 26 + r * 12, hy = 84 + r * 10; ML.disc(g, hx, hy, 5, 5, r ? INK : DARK); }
      g.dither(0, 96, 160, 48, INK, 2);
      /* you, at the front of your table: the head drops as you nod off */
      g.rect(40, 122, 80, 4, PAPER); g.rect(40, 126, 80, 1, INK);
      var drop = R.st === "nod" ? Math.round(R.nod * 12) : R.st === "down" ? 14 : R.st === "agree" ? Math.round(Math.sin(R.at / 0.4 * Math.PI) * 5) : 0;
      g.rect(66, 112, 28, 12, INK); g.rect(67, 113, 26, 10, MID);
      ML.disc(g, 80, 104 + drop, 9, 9, INK); ML.disc(g, 80, 104 + drop, 8, 8, PAPER);
      g.rect(74, 97 + drop, 12, 4, INK);
      var eyes = R.st === "nod" && R.nod > 0.4 || R.st === "down";
      g.rect(75, 104 + drop, 3, eyes ? 1 : 2, INK); g.rect(82, 104 + drop, 3, eyes ? 1 : 2, INK);
      if (R.st === "down") { g.text("z", 96, 98, { color: PAPER }); g.text("z", 102, 92, { color: PAPER }); }
      /* a notebook with nothing written in it */
      g.rect(98, 118, 14, 6, PAPER); g.frame(98, 118, 14, 6, INK);
      if (R.wordT > 0) ML.word(g, R.word, 120, 72);
    },
    end: function (R) {
      var S = ML.S, lines = [t("点头称是 {n} 次", "{n} nods of agreement", { n: R.good })];
      S.best.lecture = Math.max(S.best.lecture || 0, R.good);
      lines.push(R.slept ? t("磕了 {n} 次桌子。笔记本一个字没写。", "Hit the table {n} times. The notebook is empty.", { n: R.slept }) : t("讲完加了老师好友，拉进了群。", "Added the speaker. Joined his group."));
      return { xp: R.good >= 4 && !R.slept ? 3 : R.good >= 3 ? 2 : 1, lines: lines };
    }
  });
  function say(R, w, s) { R.word = w; R.wordT = 0.8; if (s) sfx(s); }
})();
