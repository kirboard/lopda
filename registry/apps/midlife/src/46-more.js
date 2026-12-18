/* 中年修炼手册 / MidLife: the hobbies added after the first play-through, 入门 and 进阶. Each is a light game
   (src/45-kit.js): its picture, its words and its one mechanic. Brands stay out: the earbuds are only cheap.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L;
  /* a wall and a floor, the backdrop most of the home ones share */
  function room(g, wall, floorY) { g.clear(wall); g.dither(0, HUD, 160, floorY - HUD, DARK, 1); g.rect(0, floorY, 160, 144 - floorY, DARK); g.rect(0, floorY, 160, 1, INK); }
  ML.room = room;
  function sky(g, y) { g.clear(MID); g.dither(0, HUD, 160, y - HUD, PAPER, 1); g.rect(0, y, 160, 144 - y, DARK); g.dither(0, y, 160, 144 - y, INK, 1); g.rect(0, y, 160, 1, INK); }
  ML.sky = sky;
  function me(g, x, y, mood) { ML.stand(g, ML.me("street", 0, 0, mood || "calm"), x, y); }
  ML.meAt = me;

  /* ---------------- 入门 ---------------- */

  ML.light("gacha", { kind: "bar", n: 10, zone: 0.07, speed: 1.2, floor: INK,
    tip: ["每天上线签到，顺手十连抽。", "Daily login, and a ten-pull while you're here."],
    how: ["A 停在金色的那一小格，十连。", "Stop on the little gold bit with A. Ten pulls."],
    good: [["出金了！", "Gold!"]], bad: [["蓝的", "Blue"], ["又是蓝的", "Blue again"], ["白的", "Common"]],
    rateBy: function (R) { return R.score >= 2 ? 3 : R.score ? 2 : 1; },
    art: function (g, R) {
      g.clear(INK);
      g.rect(10, 24, 140, 66, DARK); g.frame(9, 23, 142, 68, MID);
      for (var i = 0; i < 10; i++) {
        var x = 16 + (i % 5) * 27, y = 30 + Math.floor(i / 5) * 30, m = R.marks && R.marks[i];
        g.rect(x, y, 20, 26, i < R.n ? (m ? PAPER : MID) : INK); g.frame(x, y, 20, 26, MID);
        if (i < R.n && m) g.sprite(ML.STAR.on, x + 8, y + 10);
      }
    },
    out: [[["十连全蓝。第十抽保底，出了张重复的。", "Ten blues. The pity pull: a duplicate."]],
      [["出了一张金的。明天还来签到。", "One gold. You'll log in tomorrow."]],
      [["出了好几张金的，发到家庭群里。", "Several golds. Posted to the family group."], ["表弟回了个[强]。", "Your cousin: [thumbs up]."]]] });

  ML.light("novel", { kind: "pick", floor: INK,
    tip: ["睡前看两章网文。", "Two chapters of a web novel before sleep."],
    qs: [
      [["主角被退婚了。接下来？", "The hero is jilted. Next?"], [["三十年河东", "Thirty years on..."], ["他其实是隐藏高手", "He's secretly a master"], ["两个都有", "Both"]], 2, ["没错，两个都有。", "Right: both."]],
      [["第 300 章：下一章要付费。", "Chapter 300: the next one costs money."], [["看广告解锁", "Watch an ad"], ["充值", "Pay"], ["睡觉", "Sleep"]], -1, ["看了个广告，又看了一章。", "An ad, then one more chapter."]],
      [["反派出场，他会说？", "The villain says?"], [["你算什么东西", "Who are you?"], ["哈哈哈哈", "Hahaha"], ["两个都说", "Both"]], 2, ["没错，两个都说。", "Right: both."]],
      [["老婆问：几点了？", "Your wife: what time is it?"], [["十一点", "Eleven"], ["一点了", "One a.m."], ["再看一章", "One more chapter"]], 1, ["凌晨一点。明天还上班。", "One a.m. Work tomorrow."]],
      [["女主出场，她是？", "The heroine is?"], [["公主", "A princess"], ["神医", "A healer"], ["都是", "All of these"]], 2, ["没错，都是。", "Right: all of these."]],
      [["这本书一共几章？", "How many chapters?"], [["五百", "500"], ["一千", "1,000"], ["还在更", "Still going"]], 2, ["作者还在更，你也还在追。", "Still going, and so are you."]]],
    art: function (g) { g.clear(INK); g.rect(0, 70, 160, 30, DARK); g.rect(20, 62, 120, 10, MID); g.rect(70, 50, 22, 14, PAPER); g.dither(60, 46, 42, 24, PAPER, 1); },
    out: [[["看到一半睡着了，手机砸脸上。", "Asleep halfway. Phone on the face."]], [["追了几章，套路都猜对了。", "A few chapters. You saw every twist coming."]],
      [["猜什么都对。你也可以去写了。", "Every twist right. You could write one."]]] });

  /* ---------------- 进阶 ---------------- */

  ML.light("stock", { kind: "pick", floor: INK,
    tip: ["打开炒股软件，看一眼。", "Open the trading app. Just a look."],
    qs: [
      [["群里有人推荐一只票。", "Someone in a group tips a share."], [["满仓", "All in"], ["买一点", "A little"], ["不买", "Pass"]], 2, ["没买。它第二天涨，第三天跌回去了。", "You pass. Up the next day, back down the day after."]],
      [["账户一片绿。", "Everything is down."], [["割肉", "Sell at a loss"], ["补仓", "Buy more"], ["关掉不看", "Close the app"]], 2, ["关掉不看，就当没亏。", "Out of sight, no loss."]],
      [["专家说：明年是大年。", "An expert: next year is the big one."], [["信了", "Believe it"], ["他去年也这么说", "He said so last year"], ["转发到群里", "Forward it"]], 1, ["他去年也这么说。", "He said so last year too."]],
      [["老婆问：赚了吗？", "Your wife: made any money?"], [["赚了", "Yes"], ["没亏", "Not lost"], ["长期持有", "Holding long"]], 2, ["长期持有。她听懂了。", "Holding long. She understands."]],
      [["和银行定期比，谁赚得多？", "Against a bank deposit: who made more?"], [["我", "Me"], ["定期", "The deposit"], ["别比了", "Don't compare"]], 1, ["定期。年年都是。", "The deposit. Every year."]],
      [["半夜两点，外盘开了。", "2 a.m.: a market opens abroad."], [["起来看", "Get up and watch"], ["睡觉", "Sleep"], ["定个闹钟", "Set an alarm"]], 1, ["睡觉。反正也改变不了什么。", "Sleep. You change nothing anyway."]]],
    art: function (g) {
      g.clear(INK); g.rect(8, 52, 144, 44, DARK);
      for (var i = 0, y = 60; i < 28; i++) { var ny = clamp(y + (ML.seed(i * 5 + 1).next() * 12 - 5), 56, 92); g.line(10 + i * 5, y, 15 + i * 5, ny, PAPER); y = ny; }
    },
    out: [[["又亏了一点。交学费。", "A bit more lost. Call it tuition."]], [["没赚没亏，心态好了。", "Even. Calmer."]],
      [["不追不割，跑赢了定期。", "No chasing, no panic: you beat the deposit."]]] });

})();
