/* 中年修炼手册 / MidLife: the ending. The night every Sage hobby has its first star, the next morning starts at
   the river instead: the same bank as the cover, the rod left leaning on the stool, no float on the water.
   Then the family group asks one last thing of you (mute it, or send a morning picture back), and the credits.
   After that the days go on as before. MIT License. */
(function () {
  var E = null;
  var OPTS = [["屏蔽这个群", "Mute the group"], ["也回一张早安图", "Send a picture back"]];
  var SAID = { mute: ["群还在，只是不响了。他们也挺好。", "Still there, just quiet. They are fine too."],
    morning: ["你回了一张荷花。妈回了个[强]。", "You send a lotus back. Mum sends a thumbs up."] };
  var CREDITS = [["中年修炼手册", "MidLife"], ["", ""],
    ["钓鱼 泡脚 盘串", "Fishing, foot soaks, beads"], ["喝茶 保温杯 戒烟", "Tea, a thermos, quitting"],
    ["白酒 腕表 高尔夫", "Baijiu, watches, golf"], ["摄影 自驾游", "Bird photos, road trips"],
    ["路亚 茶宠 越野", "Lures, a tea pet, off-road"], ["讲座 复盘", "Seminars, hindsight"],
    ["健身 马拉松 骑行", "Gym, marathons, cycling"], ["商学院 断舍离", "MBA class, decluttering"],
    ["沉默 下棋 观星", "Silence, go, the stars"], ["种菜 喝茶 不解释", "A garden, tea, no reason"], ["", ""],
    ["人物来自地板夜市", "Faces from Night Market"], ["Lo-PDA 商店游戏 · MIT", "A Lo-PDA store game · MIT"], ["", ""],
    ["修炼到这里，就算修完了。", "That is the training done."], ["明天还有三个空档。", "Three free slots tomorrow."]];
  /* the credits, with the forum people who walk in this game two to a line under the Night Market's */
  function credits() {
    var out = [], ids = ML.folk().map(function (p) { return p.id; });
    CREDITS.forEach(function (c) {
      out.push(c);
      if (c[0] === "人物来自地板夜市" && ids.length) {
        out.push(["论坛来客", "From the forum"]);
        for (var i = 0; i < ids.length; i += 2) { var s = ids.slice(i, i + 2).join("  "); out.push([s, s]); }
      }
    });
    return out;
  }
  game.scene("ending", { name: "ending",
    enter: function () { E = { page: 0, t: 0, pick: 0, chosen: "", cr: credits() }; game.music(ML.MUSIC.ending, { loop: false }); ML.bands = null; ML.floor = INK; ML.leave(finish); game.ambience("stream", 0.4); sfx("sigh"); },
    update: function (dt) {
      E.t += dt;
      if (E.page === 0) { if (E.t > 2.8 && game.ok()) { E.page = 1; E.t = 0; game.ambience(null); sfx("page"); } return; }
      if (E.page === 1) {
        if (E.chosen) { if (E.t > 1 && game.ok()) { E.page = 2; E.t = 0; sfx("star"); } return; }
        if (game.pressed("up") || game.pressed("down")) { E.pick = 1 - E.pick; sfx("move"); }
        var tap = ML.worldTap() ? (game.pointer.y >= 120 ? 1 : game.pointer.y >= 104 ? 0 : -1) : -1;
        if (tap >= 0) E.pick = tap;
        if ((game.pressed("a") || tap >= 0) && E.t > 0.5) { E.chosen = E.pick ? "morning" : "mute"; E.t = 0; sfx(E.pick ? "ok" : "tick"); }
        return;
      }
      if (E.t > 3 && game.ok() || E.t > E.cr.length * 1.4 + 9) finish();
    },
    draw: function (g) {
      if (E.page === 0) {
        ML.drawRiver(g, true);
        if (E.t > 1) { var ww = g.measure(t("今天没钓到。", "Caught nothing today.")) + 16; g.window(80 - (ww >> 1), 18, ww, E.t > 2.2 ? 32 : 18); g.text(t("今天没钓到。", "Caught nothing today."), 80, 22, { align: "center", color: INK }); }
        if (E.t > 2.2) g.text(t("挺好。", "Good."), 80, 35, { align: "center", color: INK });
        return;
      }
      if (E.page === 1) { drawGroup(g); return; }
      /* the credits go up over the dark */
      g.clear(INK);
      var CR = E.cr;
      for (var i = 0; i < CR.length; i++) {
        var y = Math.round(150 + i * 14 - E.t * 14);
        if (y < -10 || y > 150) continue;
        g.text(t(CR[i][0], CR[i][1]), 80, y, { align: "center", color: i === 0 || i >= CR.length - 2 ? PAPER : MID });
      }
    }
  });
  function drawGroup(g) {
    g.clear(INK);
    g.rect(40, 4, 80, 96, DARK); g.rect(42, 8, 76, 88, PAPER);
    g.rect(42, 8, 76, 12, MID); g.text(t("家庭群", "Family"), 80, 9, { align: "center", color: INK });
    g.text(t("妈", "Mum"), 46, 24, { color: DARK });
    /* her morning picture: a lotus on a pond, as every morning */
    g.rect(46, 36, 56, 40, MID); g.dither(46, 56, 56, 20, DARK, 1);
    ML.disc(g, 74, 52, 8, 5, PAPER); ML.disc(g, 70, 48, 3, 6, PAPER); ML.disc(g, 78, 48, 3, 6, PAPER); ML.disc(g, 74, 46, 3, 7, PAPER);
    g.rect(73, 57, 2, 12, DARK); ML.disc(g, 60, 66, 9, 3, DARK); ML.disc(g, 90, 70, 8, 3, DARK);
    g.text(t("早上好", "Morning!"), 74, 78, { align: "center", color: INK });
    if (E.chosen) {
      var s = SAID[E.chosen];
      g.window(6, 100, 148, 40); g.text(t(s[0], s[1]), 12, 104, { color: INK, width: 136 });
      return;
    }
    for (var i = 0; i < 2; i++) {
      var y = 104 + i * 16, on = E.pick === i;
      g.rect(10, y, 140, 14, on ? PAPER : DARK); g.frame(10, y, 140, 14, INK);
      g.text(t(OPTS[i][0], OPTS[i][1]), 80, y + 2, { align: "center", color: on ? INK : MID });
    }
  }
  function finish() {
    var S = ML.S;
    S.ended = 1; if (E && E.chosen) S.gend = E.chosen;
    ML.save(); game.ambience(null); game.musicStop(); sfx("tap");
    game.go("morning");
  }
})();
