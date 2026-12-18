/* 中年修炼手册 / MidLife: 改装越野 off-road. First the part you spent the money on this month: big tires, a winch
   or a lift kit. Then a track up the hill, seen from the side: hold A for throttle. Over rocks go slowly or it
   bangs; through mud keep the speed or it sticks. The part makes one of them easier. MIT License. */
(function () {
  var LEN = 1150, GY = 112;
  var PARTS = [
    { zh: "大轮胎", en: "Big tires", say: ["过石头可以快一点", "Faster over rocks"] },
    { zh: "绞盘", en: "Winch", say: ["陷进泥里能拉出来", "Pulls you out of mud"] },
    { zh: "升高套件", en: "Lift kit", say: ["石头和泥都好一点", "A bit better at both"] }
  ];
  function track() {   /* rock and mud patches along the way, never two together */
    var out = [], x = 160;
    while (x < LEN - 80) { var kind = ML.rnd.next() < 0.5 ? "rock" : "mud", w = kind === "rock" ? 26 : 40; out.push({ x: x, w: w, kind: kind }); x += w + 60 + Math.round(ML.rnd.next() * 70); }
    return out;
  }
  ML.round("offroad", {
    time: 24, floor: DARK,
    tip: function () {
      return [t("先挑这个月改了什么，再上山。按住 A 给油。", "Pick this month's part, then up the hill. Hold A for throttle."),
        t("过石头要慢，过泥要快。A 开始", "Slow over rocks, quick through mud. A to start")];
    },
    start: function (R) { R.st = "pick"; R.pick = 0; R.x = 0; R.v = 0; R.bangs = 0; R.stuck = 0; R.stucks = 0; R.free = 0; R.word = ""; R.wordT = 0; R.bump = 0; R.patches = track(); R.done = 0; R.top = false; },
    hud: function (R) { return R.st === "pick" ? t("改装越野 · 挑配件", "Off-road · parts") : t("越野 · 还有 {m} 米", "Off-road · {m} m to go", { m: Math.max(0, Math.round((LEN - R.x) / 10)) }); },
    update: function (R, dt) {
      R.wordT -= dt; R.bump = Math.max(0, R.bump - dt);
      if (R.st === "pick") {
        if (game.pressed("left") || game.pressed("up")) { R.pick = (R.pick + 2) % 3; sfx("move"); }
        if (game.pressed("right") || game.pressed("down")) { R.pick = (R.pick + 1) % 3; sfx("move"); }
        if (ML.worldTap()) { var py = game.pointer.y; if (py > 30 && py < 114) { var k = Math.floor((py - 30) / 28); if (k === R.pick) { R.st = "go"; sfx("ok"); } else { R.pick = k; sfx("move"); } } return; }
        if (game.pressed("a")) { R.st = "go"; sfx("ok"); R.free = R.pick === 1 ? 2 : 0; }
        return;
      }
      if (R.done > 0) { R.done -= dt; R.v = Math.max(0, R.v - 60 * dt); R.x += R.v * dt; if (R.done <= 0) R.over = true; return; }
      var rockMax = R.pick === 0 ? 56 : R.pick === 2 ? 46 : 38, mudMin = R.pick === 2 ? 26 : 32;
      if (R.stuck > 0) {
        R.stuck -= dt; R.v = 0;
        if (ML.hit()) R.stuck -= 0.15;   /* rocking it back and forth helps a little */
        if (R.stuck <= 0) { R.v = 18; say(R, t("出来了", "Out")); }
        return;
      }
      var gas = ML.holding();
      R.v = gas ? Math.min(80, R.v + 45 * dt) : Math.max(0, R.v - 55 * dt);
      var here = null;
      R.patches.forEach(function (p) { if (R.x + 10 > p.x && R.x - 10 < p.x + p.w) here = p; });
      if (here && here.kind === "rock") {
        if (R.v > rockMax && !here.hit) { here.hit = true; R.bangs += 1; R.v *= 0.4; R.bump = 0.3; game.shake(2, 0.25); sfx("err"); say(R, t("哐！底盘", "Bang! The skid plate")); }
        R.v = Math.min(R.v, gas ? 70 : 60);
      }
      if (here && here.kind === "mud") {
        R.v = Math.max(0, R.v - 30 * dt);
        if (R.v < mudMin && !here.hit) {
          here.hit = true;
          if (R.free > 0) { R.free -= 1; R.v = mudMin + 4; say(R, t("绞盘拉出来了", "The winch pulls you out")); sfx("reel"); }
          else { R.stuck = 1.4; R.stucks += 1; sfx("miss"); say(R, t("陷住了", "Stuck")); }
        }
      }
      R.x += R.v * dt;
      if (gas) { R.et = (R.et || 0) - dt; if (R.et <= 0) { sfx("reel"); R.et = 0.12; } }
      if (R.x >= LEN) { R.top = true; R.done = 1.2; sfx("star"); say(R, t("上山了！", "At the top!")); }
    },
    draw: function (g, R) {
      g.clear(PAPER);
      if (R.st === "pick") {
        g.dither(0, HUD, 160, 130, MID, 3);
        for (var i = 0; i < 3; i++) {
          var y = 30 + i * 28, on = i === R.pick;
          g.rect(14, y, 132, 26, on ? INK : DARK); g.rect(15, y + 1, 130, 24, on ? PAPER : MID);
          g.text(t(PARTS[i].zh, PARTS[i].en), 22, y + 1, { color: INK });
          g.text(t(PARTS[i].say[0], PARTS[i].say[1]), 22, y + 13, { color: on ? DARK : INK });
        }
        g.text(t("A 选这个", "A: this one"), 80, 118, { align: "center", color: INK });
        return;
      }
      var cam = R.x - 50;
      /* the hill far behind, the slope */
      ML.disc(g, 120, 70, 70, 34, MID); g.dither(0, HUD, 160, 50, MID, 4);
      g.rect(0, GY, 160, 144 - GY, DARK); g.rect(0, GY, 160, 1, INK);
      for (var s = 0; s < 12; s++) { var gx = Math.round(s * 16 - (cam % 16)); g.pixel(gx, GY + 4, MID); g.pixel(gx + 7, GY + 9, MID); }
      R.patches.forEach(function (p) {
        var px = Math.round(p.x - cam); if (px > 170 || px + p.w < -10) return;
        if (p.kind === "rock") for (var r = 0; r < 4; r++) { ML.disc(g, px + 4 + r * 6, GY - 2, 4, 3 + (r % 2), INK); ML.disc(g, px + 4 + r * 6, GY - 3, 3, 2, MID); }
        else { g.rect(px, GY - 1, p.w, 6, INK); g.dither(px, GY - 1, p.w, 5, MID, 3); }
      });
      var fx = Math.round(LEN - cam); if (fx < 170) { g.rect(fx, GY - 26, 2, 26, INK); g.rect(fx + 2, GY - 26, 10, 6, PAPER); g.frame(fx + 2, GY - 26, 10, 6, INK); }
      /* the jeep: square, roof rack, spare wheel on the back */
      var cx = 50, cy = GY - 14 - (R.bump > 0 ? 3 : 0) - (R.v > 2 ? Math.round(Math.sin(game.time * 30)) : 0) + (R.stuck > 0 ? 3 : 0);
      g.rect(cx - 16, cy - 8, 32, 12, INK); g.rect(cx - 15, cy - 7, 30, 10, MID);
      g.rect(cx - 10, cy - 14, 18, 7, INK); g.rect(cx - 9, cy - 13, 7, 5, PAPER); g.rect(cx + 0, cy - 13, 7, 5, PAPER);
      g.rect(cx - 11, cy - 16, 20, 1, INK); g.rect(cx - 19, cy - 6, 3, 7, INK);
      var wr = R.pick === 0 ? 6 : 5, wl = cy + 6 + (R.pick === 2 ? 2 : 0);
      [cx - 10, cx + 10].forEach(function (wx) { g.circle(wx, wl, wr, INK, true); g.circle(wx, wl, 2, MID, true); });
      if (R.pick === 1) { g.rect(cx + 16, cy - 2, 3, 4, INK); g.pixel(cx + 19, cy, PAPER); }
      if (R.stuck > 0) for (var m = 0; m < 4; m++) g.pixel(cx - 16 + m * 4, wl + 4 - (Math.floor(game.time * 12 + m) % 3), MID);
      if (R.v > 30) for (var d = 0; d < 3; d++) g.pixel(cx - 22 - d * 4, cy + 4 - d, MID);
      if (R.wordT > 0) ML.word(g, R.word, 80, 30, true);
    },
    end: function (R) {
      var S = ML.S, lines;
      if (R.st === "pick") return null;   /* never left the garage: the slot stays free */
      if (R.top) {
        if (!R.bangs) S.best.offroad = Math.max(S.best.offroad || 0, 1);
        lines = [t("开上了山顶", "Made the top"), R.bangs ? t("底盘哐了 {n} 下，回去再改。", "{n} bangs underneath. More parts next month.", { n: R.bangs }) : t("拍照发群里，配了一句：说走就走。", "A photo for the group: just went.")];
      } else lines = [t("没上去", "Didn't make the top"), t("在半山腰合了影，也算来过。", "A photo halfway up. Counts.")];
      return { xp: R.top && !R.bangs && !R.stucks ? 3 : R.top ? 2 : 1, lines: lines };
    }
  });
  function say(R, w) { R.word = w; R.wordT = 1; }
})();
