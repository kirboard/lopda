/* 中年修炼手册 / MidLife: 沉默 silence. Thirty seconds on the sofa while everyone wants your view: the family,
   a colleague on the phone, the group, the young ones. Any key at all, or a tap, and you said something. The
   less you do, the better it goes. MIT License. */
(function () {
  var ASK = [["你怎么看？", "What do you think?"], ["说两句呗", "Say a few words"], ["@你 出来说说", "@you, come on"], ["爸，这个怎么弄", "Dad, help with this"],
    ["你评评理", "You judge this"], ["你不说话是啥意思", "What does silence mean"], ["领导也在群里", "The boss is in the group"], ["表个态", "Take a side"],
    ["你当年不是这么说的", "Not what you said then"], ["就等你了", "We're waiting on you"]];
  var SPOTS = [[48, 18], [112, 34], [48, 50], [112, 66]];   /* one bubble to a row, so the long English ones never overlap */
  ML.round("silence", {
    time: 30, floor: DARK,
    tip: function () {
      return [t("坐着，什么都别按。三十秒。", "Sit. Press nothing. Thirty seconds."),
        t("大家都会来问你。按任何键，或者点一下，就是开口了。A 开始", "Everyone will ask you things. Any key or a tap and you have spoken. A to start")];
    },
    start: function (R) { R.b = []; R.next = 1.2; R.k = Math.floor(ML.rnd.next() * ASK.length); R.spoke = 0; },
    hud: function (R) { return t("沉默 · {n} 秒", "Silence · {n} s", { n: Math.floor(R.t) }); },
    update: function (R, dt) {
      if (ML.anyKey()) { R.spoke = R.t; R.over = true; sfx("err"); return; }
      R.next -= dt;
      R.b.forEach(function (b) { b.age += dt; });
      R.b = R.b.filter(function (b) { return b.age < 3.2; });
      if (R.next <= 0) {
        R.next = Math.max(0.7, 2 - R.t * 0.04);
        var free = SPOTS.filter(function (s) { return !R.b.some(function (b) { return b.s === s; }); });
        if (free.length) { R.k = (R.k + 1 + Math.floor(ML.rnd.next() * 3)) % ASK.length; R.b.push({ s: free[Math.floor(ML.rnd.next() * free.length)], k: R.k, age: 0 }); sfx("tick"); }
      }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 90, DARK, 1);
      /* the sofa and you on it, a cup on the low table */
      g.rect(0, 120, 160, 24, DARK); g.dither(0, 121, 160, 23, INK, 1);
      g.rect(42, 98, 76, 22, INK); g.rect(44, 100, 72, 12, DARK); g.rect(38, 92, 8, 28, INK); g.rect(114, 92, 8, 28, INK);
      ML.stand(g, ML.me("street", 0, 0, "calm"), 80, 118);
      g.rect(60, 124, 40, 4, INK); g.rect(74, 119, 6, 5, PAPER); g.frame(74, 119, 6, 5, INK);
      R.b.forEach(function (b) {
        var a = ASK[b.k], w = t(a[0], a[1]), x = b.s[0], y = b.s[1] + Math.round(Math.max(0, 0.3 - b.age) * 20);
        var tw = Math.min(148, g.measure(w)) + 8;
        var bx = clamp(Math.round(x - tw / 2), 2, 158 - tw);
        g.rect(bx, y, tw, 14, PAPER); g.frame(bx, y, tw, 14, INK);
        g.text(w, bx + tw / 2, y + 2, { align: "center", color: INK });
      });
    },
    end: function (R) {
      var S = ML.S, s = R.spoke ? Math.floor(R.spoke) : 30;
      S.best.silence = Math.max(S.best.silence || 0, s);
      var lines = R.spoke ? [t("第 {n} 秒，你开口了", "You spoke at {n} s", { n: s }), t("说完大家都不说话了。", "When you finish, nobody speaks.")]
        : [t("一句没说", "Not a word"), t("大家都觉得你说得对。", "Everyone agrees with you.")];
      return { xp: !R.spoke ? 3 : s >= 20 ? 2 : 1, lines: lines };
    }
  });
})();
