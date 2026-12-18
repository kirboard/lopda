/* 中年修炼手册 / MidLife: more added hobbies, 熟练 and 高手. Light games, src/45-kit.js.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, room = ML.room, sky = ML.sky;

  /* ---------------- 熟练 ---------------- */

  ML.light("plane", { kind: "fly", time: 20, floor: DARK,
    tip: ["周末去空地飞航模。", "Model planes in the field on a weekend."],
    art: function (g, R) {
      sky(g, 128);
      R.obs.forEach(function (o) { var x = Math.round(o.x); g.rect(x - 1, 128 - o.h, 3, o.h, INK); g.circle(x, 128 - o.h, 6, DARK, true); g.circle(x, 128 - o.h, 6, INK); });
      var y = Math.round(R.y);
      g.rect(38, y - 1, 16, 3, PAPER); g.rect(44, y - 5, 4, 11, MID); g.rect(38, y - 3, 3, 3, MID); g.frame(38, y - 1, 16, 3, INK);
      g.text(t("{n} 棵", "{n} trees", { n: R.score }), 156, HUD + 3, { align: "right", color: INK });
    },
    out: [[["炸机了。捡了半天零件。", "Crashed. Picking up pieces for ages."]], [["飞了一会儿，挂树上了。", "A good flight, then a tree."]],
      [["飞满了一整箱电。", "A whole battery, still flying."]]] });

  /* ---------------- 高手 ---------------- */
  ML.light("forum", { kind: "pick", floor: INK,
    tip: ["晚上逛军事论坛。", "The military forum, in the evening."],
    qs: [
      [["有人说他错了。", "Someone says he's wrong."], [["回一千字", "A thousand-word reply"], ["点个踩", "Downvote"], ["不回", "Let it go"]], 2, ["不回。睡觉。", "Let it go. Sleep."]],
      [["帖子：如果打起来……", "Thread: if war came..."], [["写个推演", "Post a war game"], ["看看就好", "Just read"], ["转发", "Share it"]], 1, ["看看就好。打起来你也去不了。", "Just read. You wouldn't be going."]],
      [["有人问你：你当过兵吗？", "Someone asks: did you serve?"], [["当过", "Yes"], ["没有", "No"], ["换个话题", "Change the subject"]], 1, ["没有。大家也都没有。", "No. Nobody here did."]],
      [["新型号发布了。", "A new model is unveiled."], [["记参数", "Learn the specs"], ["看看图", "Look at the pictures"], ["跟老婆讲", "Tell your wife"]], 1, ["看看图，挺好看。", "Pictures. Handsome."]],
      [["吵到半夜十二点。", "Arguing at midnight."], [["接着吵", "Keep going"], ["睡觉", "Sleep"], ["拉黑", "Block him"]], 1, ["睡觉。明天他也还在。", "Sleep. He'll be there tomorrow."]]],
    art: function (g) {
      g.clear(INK); g.rect(10, 48, 140, 60, DARK);
      for (var i = 0; i < 6; i++) g.rect(16, 54 + i * 9, 60 + (i * 37) % 70, 3, i % 3 ? MID : PAPER);
    },
    out: [[["吵了一晚上，没吵赢。", "Argued all night. Didn't win."]], [["看了很多，回了很少。", "Read a lot, replied little."]],
      [["运筹帷幄，一句没回。", "A master strategist. Not one reply."]]] });

  var CODE = ["print", "if", "for", "def", "else", "return", "while", "import", "try", "pass"];
  ML.light("code", { kind: "mash", time: 15, goal: [24, 45, 65], floor: INK,
    tip: ["报了个网课，学编程。", "An online course: coding."],
    how: ["一直按 A 敲代码。", "Keep pressing A to type."],
    art: function (g, R) {
      g.clear(INK); g.rect(12, HUD + 6, 136, 92, DARK); g.frame(12, HUD + 6, 136, 92, MID);
      var lines = Math.floor(R.score / 4), show = Math.max(0, lines - 6);
      for (var i = show; i <= lines; i++) {
        var w = i < lines ? CODE[i % CODE.length] + " " + "xxxxxxx".slice(0, i % 5 + 2) : (CODE[i % CODE.length] + " " + "xxxxxxx".slice(0, i % 5 + 2)).slice(0, R.score % 4 * 3);
        g.text(w, 18 + (i % 3) * 8, HUD + 10 + (i - show) * 12, { color: i % 4 === 3 ? PAPER : MID });
      }
      if (R.t % 1 < 0.5) g.rect(18, HUD + 10 + (lines - show) * 12 + 10, 6, 1, PAPER);
    },
    lines: function (R, r) {
      return [t("敲了 {n} 下。", "{n} keystrokes.", { n: R.score }),
        L([["报错了，复制到网上一查，好了。", "An error. Searched it, pasted the fix."], ["能跑了。不知道为什么能跑。", "It runs. No idea why."], ["能跑，谁也别动它。", "It runs. Nobody touch it."]][r - 1])];
    } });

  ML.light("taichi", { kind: "beat", bpm: 40, n: 8, rest: 0, floor: DARK, px: 30,
    tip: ["清早公园，打一套太极。", "Early morning, tai chi in the park."], amb: ["wind", 0.25],
    how: ["慢。圆点到圈里再按 A。", "Slowly. A when each dot reaches the ring."],
    art: function (g, R) {
      sky(g, 104);
      var a = R.clock * 0.6, x = 80;
      g.circle(x, 52, 6, PAPER, true); g.rect(x - 5, 58, 11, 24, PAPER);
      g.line(x - 5, 62, Math.round(x - 14 - Math.sin(a) * 6), Math.round(70 - Math.cos(a) * 8), PAPER);
      g.line(x + 5, 62, Math.round(x + 14 + Math.sin(a) * 6), Math.round(70 + Math.cos(a) * 8), PAPER);
      g.rect(x - 5, 82, 3, 22, PAPER); g.rect(x + 2, 82, 3, 22, PAPER);
    },
    out: [[["打了一半，忘了下一招。", "Halfway, the next move is gone."]], [["一套打完，出了点汗。", "The whole form. A light sweat."]],
      [["起势到收势，鸟都没飞。", "Start to finish. Not even the birds took off."]]] });
})();
