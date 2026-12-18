/* 中年修炼手册 / MidLife: more added hobbies, 神级, and the icons of 熟练 to 神级. Light games, src/45-kit.js.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, room = ML.room, sky = ML.sky;
  /* a clock of the still games: how long you have kept still */
  function stillBar(g, R) { var f = Math.min(1, R.t / R.s.time); g.rect(20, 136, 120, 3, INK); g.rect(20, 136, Math.round(f * 120), 3, PAPER); }

  ML.light("aquarium", { kind: "fill", n: 3, band: [0.18, 0.3], rate: 0.5, floor: INK,
    tip: ["喂鱼。少喂一点，鱼才活得长。", "Feeding the fish. A little, so they live long."],
    how: ["按住 A 撒饲料，少一点就松开。", "Hold A to feed; let go early."],
    good: [["刚好", "Just right"]], bad: [["喂多了", "Too much"], ["太少", "Too little"]],
    art: function (g, R) {
      g.clear(INK); g.rect(14, 34, 118, 84, DARK); g.frame(13, 33, 120, 86, MID); g.dither(14, 34, 118, 84, MID, 2);
      for (var i = 0; i < 4; i++) { var x = Math.round(30 + ((R.t * (12 + i * 5) + i * 40) % 90)), y = 56 + i * 14; g.rect(x, y, 8, 4, PAPER); g.rect(x - 3, y, 3, 4, MID); }
      for (i = 0; i < Math.round(R.v * 20); i++) g.pixel(30 + (i * 37) % 90, 36 + (i * 13) % 30, PAPER);
      g.rect(30, 112, 6, 6, MID); g.rect(100, 108, 10, 10, MID);
    },
    out: [[["鱼吃撑了，换了一缸水。", "Overfed. A whole tank of new water."]], [["鱼还活着。", "The fish are alive."]],
      [["鱼都好好的。水比鱼贵。", "All fine. The water cost more than the fish."]]] });

  ML.light("philo", { kind: "pick", floor: INK,
    tip: ["睡不着，想点大问题。", "Can't sleep. Big questions."],
    qs: [
      [["人为什么要上班？", "Why do we work?"], [["为了钱", "For money"], ["为了不在家", "To be out of the house"], ["不知道", "Don't know"]], -1, ["想了半天，还是要上班。", "A long think. Still work tomorrow."]],
      [["我是谁？", "Who am I?"], [["一个中年人", "A middle-aged man"], ["一个儿子", "Someone's son"], ["都是", "All of these"]], -1, ["都是。也都不全是。", "All of these, and none quite."]],
      [["钱是什么？", "What is money?"], [["纸", "Paper"], ["数字", "Numbers"], ["老婆管着的东西", "Your wife's department"]], -1, ["想通了。睡吧。", "Got it. Sleep."]],
      [["时间去哪了？", "Where did the time go?"], [["上班了", "To work"], ["刷手机了", "To the phone"], ["孩子长大了", "Into the children"]], -1, ["时间就是这么去的。", "That's where it went."]],
      [["幸福是什么？", "What is happiness?"], [["有钱", "Money"], ["没病", "Health"], ["周末睡到自然醒", "A weekend lie-in"]], -1, ["周末睡到自然醒。", "A weekend lie-in."]],
      [["人生有意义吗？", "Does life mean anything?"], [["有", "Yes"], ["没有", "No"], ["先睡觉", "Sleep first"]], -1, ["先睡觉。明天再想。", "Sleep first. Think tomorrow."]]],
    art: function (g) { g.clear(INK); g.rect(0, 96, 160, 48, DARK); g.rect(30, 88, 100, 10, MID); g.circle(60, 84, 5, PAPER, true); for (var i = 0; i < 12; i++) g.pixel(10 + i * 13, 30 + (i * 7) % 24, MID); },
    out: [[["想了想，睡着了。", "You thought, then slept."]], [["问了几个为什么。", "A few whys."]],
      [["想通了。早上就忘了。", "It all made sense. Gone by morning."]]] });

  ML.light("quantum", { kind: "still", time: 14, floor: INK,
    tip: ["看量子纠缠的科普视频。", "A science video on quantum entanglement."],
    how: ["别看它。什么都别按。", "Don't look. Press nothing."],
    art: function (g, R) {
      g.clear(INK);
      var a = R.t * 2;
      [[50, 1], [110, -1]].forEach(function (p) {
        g.circle(p[0], 70, 12, DARK); g.circle(p[0], 70, 2, PAPER, true);
        g.circle(Math.round(p[0] + Math.cos(a * p[1]) * 12), Math.round(70 + Math.sin(a * p[1]) * 12), 3, PAPER, true);
      });
      for (var x = 64; x < 98; x += 4) g.pixel(x, 70 + Math.round(Math.sin(x / 4 + a) * 3), MID);
      stillBar(g, R);
    },
    out: [[["一看，它就定了。", "You looked; it settled."]], [["既在这里，又不在这里。", "Here and not here."]],
      [["你没观测，它也就一直在。看懂了吗？没有。", "You never looked, so it stayed. Understood? No."]]] });

})();
