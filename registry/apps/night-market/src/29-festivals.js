/* 地板夜市 / Night Market: festivals. MIT License. Copyright (c) 2026 Haowei Wu.
   The owner's plan (2026-12-13): festivals as the budget allows. A night started on a festival, by the phone's own date,
   keeps that festival all night (S.fest): its name next to the night's number, a festival dish on the first food stall,
   lanterns for bulbs on 过年 (除夕 and 初一), 元宵 and 中秋, and on 元宵 and 中秋 a full moon in the sky above the screen
   where a tall phone shows sky (the street itself has none: the far roofs fill its top).
   The dishes are counted on their own: "Tasted k of n" stays the everyday dishes.
   Lunar dates for 2026-2040 come from the runtime's lunar table (runtime/lunar.js), as MMDD. */
(function () {
  var DAYS = {
    yuanxiao: [303, 220, 209, 227, 217, 206, 225, 214, 305, 222, 211, 301, 218, 207, 226],
    duanwu: [619, 609, 528, 616, 605, 624, 612, 601, 620, 610, 530, 618, 607, 527, 614],
    qixi: [819, 808, 826, 816, 805, 824, 812, 801, 820, 810, 828, 817, 807, 826, 814],
    zhongqiu: [925, 915, 1003, 922, 912, 1001, 919, 908, 927, 916, 1004, 924, 913, 1002, 920]
  };
  function dish(id, seed, zh, en, ask, a, b) { return { id: id, fest: true, seed: seed, name: { zh: zh, en: en[0] }, dish: { zh: zh, en: en[1] }, ask: ask, opts: [a, b] }; }
  var WHICH = { zh: "什么馅的？", en: "Which filling?" };
  NM.FESTS = {
    spring: { name: ["过年", "New Year"], lamps: true, food: dish("jiaozi", 5221, "饺子", ["Dumplings", "dumplings"], WHICH,
      [["猪肉白菜", "Pork"], ["过年就吃这个。", "The New Year classic."]], [["韭菜鸡蛋", "Chive"], ["素馅也香。", "Veggie, just as good."]]) },
    yuanxiao: { name: ["元宵节", "Yuanxiao"], lamps: true, moon: true, food: dish("tangyuan", 5222, "汤圆", ["Tangyuan", "tangyuan"], WHICH,
      [["黑芝麻", "Sesame"], ["一咬就流出来。", "It runs when you bite."]], [["花生", "Peanut"], ["甜甜的，团团圆圆。", "Sweet, and all together."]]) },
    duanwu: { name: ["端午节", "Duanwu"], food: dish("zongzi", 5223, "粽子", ["Zongzi", "zongzi"], { zh: "甜的咸的？", en: "Sweet or savoury?" },
      [["甜粽", "Sweet"], ["红枣的，蘸点糖。", "Red dates. Dip it in sugar."]], [["咸粽", "Savoury"], ["蛋黄肉粽，管饱。", "Yolk and pork. Very filling."]]) },
    qixi: { name: ["七夕", "Qixi"], food: dish("qiaoguo", 5224, "巧果", ["Qiaoguo", "fried knots"], { zh: "要什么花样？", en: "Which shape?" },
      [["小花", "Flower"], ["炸得酥酥的。", "Crisp and fried."]], [["小鸟", "Bird"], ["手巧的人才捏得出。", "It takes clever hands."]]) },
    zhongqiu: { name: ["中秋节", "Zhongqiu"], lamps: true, moon: true, food: dish("mooncake", 5225, "月饼", ["Mooncakes", "mooncake"], WHICH,
      [["莲蓉", "Lotus"], ["里面有个蛋黄。", "There's a yolk inside."]], [["五仁", "Five-nut"], ["五仁也有人爱。", "Somebody loves five-nut."]]) }
  };
  NM.festOf = function (d) {
    var r = NM.fwReason(d);
    if (r === "eve" || r === "spring") return "spring";
    var md = (d.getMonth() + 1) * 100 + d.getDate(), i = d.getFullYear() - 2026;
    for (var k in DAYS) if (DAYS[k][i] === md) return k;
    return "";
  };
  /* the New Year weeks, by the phone's date: from 除夕 to 元宵 (正月十五), both days in. The title and the street play the
     New Year tune then (15-music.js, owner 2026-12-15). Read when the music starts, not kept in the save. */
  NM.newYearWeeks = function (d) {
    var i = d.getFullYear() - 2026, sp = NM.SPRING[i], yx = DAYS.yuanxiao[i];
    if (!sp || !yx) return false;
    var day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var eve = new Date(d.getFullYear(), Math.floor(sp / 100) - 1, sp % 100 - 1).getTime();
    var end = new Date(d.getFullYear(), Math.floor(yx / 100) - 1, yx % 100).getTime();
    return day >= eve && day <= end;
  };
  NM.fest = function () { var f = NM.S && NM.S.fest; return (f && NM.FESTS[f]) || null; };
  NM.festName = function () { var f = NM.fest(); return f ? t(f.name[0], f.name[1]) : ""; };
  NM.lamps = function () { var f = NM.fest(); return !!(f && f.lamps); };
  /* a red paper lantern in four tones, hung by its top at (x, y): 5 wide, 7 tall with the tassel */
  NM.lantern = function (g, x, y, on) {
    g.rect(x - 1, y, 3, 1, INK);
    g.rect(x - 2, y + 1, 5, 4, on ? MID : DARK);
    g.rect(x - 1, y + 2, 3, 2, on ? PAPER : MID);
    g.rect(x - 1, y + 5, 3, 1, INK);
    g.pixel(x, y + 6, DARK);
  };
  /* the full moon, PAPER with two soft shadows */
  NM.moon = function (g, x, y) {
    NM.disc(g, x, y, 7, 7, PAPER);
    g.dither(x - 3, y - 2, 4, 3, MID, 2); g.dither(x + 1, y + 2, 3, 2, MID, 2);
  };
})();
