/* 中年修炼手册 / MidLife: 断舍离 decluttering. Things come out of the cupboard one at a time with a note of when
   they were last used. → (or A, or a tap on the right) throws it out, ← (or B, or the left) keeps it. Anything
   not used for a year goes. Now and then a thing off your shelf comes up too: there is no right answer for
   those, and what you throw out stays thrown out (it is how the shelf gets down to three). MIT License. */
(function () {
  var JUNK = [["快递盒", "A parcel box"], ["旧充电线", "An old cable"], ["赠品水杯", "A free mug"], ["说明书", "A manual"],
    ["会员卡", "A loyalty card"], ["没拆的筋膜枪", "A massage gun, boxed"], ["第二个保温杯", "A second thermos"], ["酒店拖鞋", "Hotel slippers"],
    ["没看完的书", "A half-read book"], ["旧手机", "An old phone"], ["一袋袋子", "A bag of bags"], ["跑鞋", "Running shoes"],
    ["钥匙", "Keys"], ["老花镜", "Reading glasses"], ["茶叶", "Tea leaves"], ["雨伞", "An umbrella"]];
  var WHEN = [["昨天", "yesterday", 1], ["上周", "last week", 1], ["上个月", "last month", 1], ["去年", "last year", 0], ["三年前", "3 years ago", 0], ["没用过", "never", 0]];
  var Y = 74, PER = 2.4;
  ML.round("declutter", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("东西一件件拿出来，写着上次用是什么时候。一年没用的扔掉，常用的留下。", "Things come out one by one, with when they were last used. A year unused, it goes."),
        t("→ 或 A 扔，← 或 B 留。架子上的东西也会出来，怎么选都行。A 开始", "Right or A throws, left or B keeps. Things from your shelf come up too: either is fine. A to start")];
    },
    start: function (R) {
      R.good = 0; R.bad = 0; R.n = 0; R.toss = []; R.keep = []; R.word = ""; R.wordT = 0; R.fly = 0; R.dir = 0;
      /* up to four things off the shelf, every other one */
      R.shelf = ML.S.shelf.slice(); for (var i = R.shelf.length - 1; i > 0; i--) { var j = Math.floor(ML.rnd.next() * (i + 1)), x = R.shelf[i]; R.shelf[i] = R.shelf[j]; R.shelf[j] = x; }
      R.shelf = R.shelf.slice(0, 4);
      next(R);
    },
    hud: function (R) { return t("断舍离 · 扔了 {n} 件", "Declutter · {n} out", { n: R.thrown || 0 }); },
    update: function (R, dt) {
      R.wordT -= dt;
      if (R.fly > 0) { R.fly -= dt; if (R.fly <= 0) next(R); return; }
      R.left -= dt;
      var d = 0;
      if (game.pressed("right") || game.pressed("a")) d = 1;
      else if (game.pressed("left") || game.pressed("b")) d = -1;
      else if (ML.worldTap()) d = game.pointer.x >= 80 ? 1 : -1;
      if (!d && R.left <= 0) { d = -1; R.late = true; }
      if (!d) return;
      var it = R.it, keepIt = d < 0;
      R.dir = d; R.fly = 0.35; R.thrown = (R.thrown || 0) + (keepIt ? 0 : 1);
      if (it.shelf) { (keepIt ? R.keep : R.toss).push(it.shelf); say(R, keepIt ? t("还是留着", "Kept, after all") : t("舍了", "Let go"), keepIt ? "tap" : "sigh"); }
      else if (R.late) { R.bad += it.used ? 0 : 1; R.good += it.used ? 1 : 0; say(R, t("又塞回去了", "Back in the cupboard"), "tick"); }
      else if (keepIt === !!it.used) { R.good += 1; say(R, keepIt ? t("常用，留下", "In use, kept") : t("扔", "Out"), "ok"); }
      else { R.bad += 1; say(R, keepIt ? t("一年没碰了", "Unused a year") : t("昨天还用了", "You used that"), "err"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 120, DARK, 1);
      /* the cupboard on the left, the box by the door on the right */
      g.rect(4, 52, 38, 74, INK); g.rect(6, 54, 34, 70, DARK); g.rect(6, 76, 34, 2, INK); g.rect(6, 100, 34, 2, INK);
      g.text(t("留", "Keep"), 23, 128, { align: "center", color: PAPER });
      g.rect(120, 92, 36, 34, INK); g.rect(122, 94, 32, 30, MID); g.line(120, 92, 112, 86, INK); g.line(156, 92, 160, 84, INK);
      g.text(t("扔", "Out"), 138, 128, { align: "center", color: PAPER });
      for (var k = 0; k < Math.min(6, R.thrown || 0); k++) g.rect(124 + (k % 3) * 9, 100 + Math.floor(k / 3) * 8, 7, 5, k % 2 ? DARK : PAPER);
      var it = R.it;
      if (!it) return;
      var x = 80, y = Y;
      if (R.fly > 0) { var f = 1 - R.fly / 0.35; x = 80 + R.dir * 56 * f; y = Y + (R.dir > 0 ? 20 : 4) * f - Math.sin(f * Math.PI) * 14; }
      x = Math.round(x); y = Math.round(y);
      g.rect(x - 12, y - 12, 24, 24, INK); g.rect(x - 11, y - 11, 22, 22, PAPER);
      if (it.shelf) g.sprite(ML.ICON[it.shelf], x - 10, y - 10);
      else g.sprite(ML.ICON.declutter, x - 10, y - 10, { color: DARK });
      if (R.fly <= 0) {
        g.window(6, HUD + 3, 148, 30);
        g.text(it.name, 80, HUD + 6, { align: "center", color: INK });
        g.text(it.note, 80, HUD + 19, { align: "center", color: DARK });
        g.rect(50, Y + 16, Math.round(60 * clamp(R.left / PER, 0, 1)), 2, PAPER);
      }
      if (R.wordT > 0) ML.word(g, R.word, 80, Y + 22);
    },
    end: function (R) {
      var S = ML.S, lines = [t("分对了 {n} 件", "{n} sorted right", { n: R.good })];
      S.best.declutter = Math.max(S.best.declutter || 0, R.good);
      R.toss.forEach(function (id) { var i = S.shelf.indexOf(id); if (i >= 0) S.shelf.splice(i, 1); if (S.thrown.indexOf(id) < 0) S.thrown.push(id); });
      if (R.toss.length) lines.push(t("架子上少了 {n} 件：{w}。", "{n} off the shelf: {w}.", { n: R.toss.length, w: R.toss.map(function (id) { return ML.name(ML.hobby(id)); }).join(t("、", ", ")) }));
      else lines.push(R.bad >= 3 ? t("扔掉的里面，有一件明天就要用。", "One of the things thrown out is needed tomorrow.") : t("柜子空了一格。过两天又满了。", "A shelf of the cupboard is empty. For a few days."));
      return { xp: R.good >= 9 ? 3 : R.good >= 5 ? 2 : 1, lines: lines };
    }
  });
  function next(R) {
    R.n += 1; R.late = false; R.left = Math.max(1.4, PER - R.n * 0.06);
    if (R.n % 2 === 0 && R.shelf.length) {
      var id = R.shelf.shift();
      R.it = { shelf: id, name: t("{h}的那件", "The {h} one", { h: ML.name(ML.hobby(id)) }), note: t("三星留下的", "Left by three stars") };
      return;
    }
    var j = JUNK[Math.floor(ML.rnd.next() * JUNK.length)], w = WHEN[Math.floor(ML.rnd.next() * WHEN.length)];
    R.it = { name: t(j[0], j[1]), note: t("上次用：{w}", "Last used {w}", { w: t(w[0], w[1]) }), used: w[2] };
  }
  function say(R, w, s) { R.word = w; R.wordT = 0.8; if (s) sfx(s); }
})();
