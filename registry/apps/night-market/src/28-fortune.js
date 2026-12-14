/* 地板夜市 / Night Market: the fortune teller's stall. MIT License. Copyright (c) 2026 Haowei Wu.
   One coin shakes a bamboo cup until a stick falls out; its slip only ever says something good (owner, 2026-12-13: no
   unlucky lines). One stick a night, and the night's number picks it, so every night reads differently; asking again
   the same night shows the same slip for free. No tickets: it is for fun. The save keeps {night, i} as `fortune`. */
(function () {
  NM.FORTUNES = [
    ["近日有贵人相助。", "Someone kind will help you soon."],
    ["今晚手气正旺。", "Your luck is hot tonight."],
    ["心里想的事，慢慢会成。", "What you wish for is on its way."],
    ["出门总遇好天气。", "Fine weather when you go out."],
    ["有一顿好饭在等你。", "A good meal is waiting for you."],
    ["老朋友会来消息。", "An old friend will write."],
    ["今天做的事，明天有回报。", "Today's work pays off tomorrow."],
    ["走路留心，会捡到好东西。", "Watch the ground: luck turns up."],
    ["你笑一笑，别人也会笑。", "Smile, and others will too."],
    ["小小的愿望，这周就实现。", "A small wish comes true soon."],
    ["睡个好觉，明天更顺。", "Sleep well, wake up lucky."],
    ["有人在偷偷夸你。", "Someone praises you quietly."],
    ["套圈会套中大的。", "Your ring lands on the big one."],
    ["金鱼会往你网里游。", "Goldfish swim toward your scoop."],
    ["学的东西，很快就用上。", "What you learn helps soon."],
    ["下个路口，有好事。", "Good news round the next corner."]
  ];
  NM.GRADES = [["上上签", "Best luck"], ["上签", "Good luck"]];
  NM.fortuneOf = function (night) { return ((night * 37 + 11) % NM.FORTUNES.length + NM.FORTUNES.length) % NM.FORTUNES.length; };

  /* the cup shakes, a stick drops, then the slip; A, B or a tap closes it */
  function slipScene(i, shake) {
    var t0 = 0, f = NM.FORTUNES[i], grade = NM.GRADES[i % 3 === 0 ? 0 : 1];
    return {
      update: function (dt) {
        t0 += dt;
        if (shake && t0 < 1.3) { if (Math.floor(t0 * 10) !== Math.floor((t0 - dt) * 10)) sfx("plink"); return; }
        if (game.pressed("a") || game.pressed("b") || NM.worldTap()) { sfx("tap"); game.pop(); }
      },
      draw: function (g) {
        g.dither(0, HUD, 160, 144 - HUD, INK, 3);
        if (shake && t0 < 1.3) {
          /* the bamboo cup, rocking, sticks rattling up out of it */
          var dx = Math.round(Math.sin(t0 * 28) * 3), cx = 80 + dx;
          for (var k = 0; k < 7; k++) g.rect(cx - 9 + k * 3, 60 - (k % 3) * 3 - (t0 > 1 && k === 3 ? Math.round((t0 - 1) * 60) : 0), 2, 18, PAPER);
          g.rect(cx - 12, 74, 24, 34, DARK); g.frame(cx - 12, 74, 24, 34, INK);
          for (var b = 0; b < 3; b++) g.rect(cx - 12, 80 + b * 10, 24, 1, MID);
          return;
        }
        var w = 118, x = 80 - w / 2, lines = g.wrap(t(f[0], f[1]), w - 16);
        g.window(x, HUD + 10, w, 50 + lines.length * 13);
        g.text(t("第 {n} 签", "Stick {n}", { n: i + 1 }), 80, HUD + 15, { align: "center", color: DARK });
        g.text(t(grade[0], grade[1]), 80, HUD + 30, { align: "center" });
        g.rect(x + 10, HUD + 45, w - 20, 1, MID);
        for (var j = 0; j < lines.length; j++) g.text(lines[j], 80, HUD + 50 + j * 13, { align: "center" });
      }
    };
  }
  NM.slipScene = slipScene;
  NM.tellFortune = async function (s) {
    var S = NM.S;
    if (S.fortune && S.fortune.night === S.night) {
      game.push(NM.keeperBox(s, t("今晚的签抽过了，明晚再来。", "One stick a night. Come back tomorrow.")));
      await game.say(t("再看一眼今晚的签。", "Another look at tonight's slip."));
      game.pop();
      await game.push(slipScene(S.fortune.i, false));
      return;
    }
    if (S.coins <= 0) {
      await game.say(t("今晚的币用完了。去兑奖，或去换币摊开下一晚。", "No coins left tonight. Swap tickets, or start a new night at the coin booth."));
      return;
    }
    game.push(NM.keeperBox(s, t("1 币抽一支签，只有好签。", "1 coin a stick. Only good ones here.")));
    var c = await game.choose([t("抽一支（1 币）", "Draw one (1 coin)"), t("算了", "Not now")], { cancel: true, y: NM.MENU_Y });
    game.pop();
    if (c !== 0 || !NM.payCoin()) return;
    sfx("coin");
    var i = NM.fortuneOf(S.night);
    S.fortune = { night: S.night, i: i }; NM.save();
    await game.push(slipScene(i, true));
  };
})();
