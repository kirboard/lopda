/* 中年修炼手册 / MidLife: 摄影 bird photos. A long lens on a branch. A bird flies in, lands, sits a moment and
   goes. A (or a tap) is the shutter: on a sitting bird the picture is sharp; while it lands, a little soft; in
   the air, a blur; on the empty branch, just the branch. The last frame shows in the corner. MIT License. */
(function () {
  var PX = 92, PY = 82;   /* where the bird sits on the branch */
  function next(R) {
    var from = ML.rnd.next() < 0.5 ? -1 : 1;
    R.b = { st: "gap", t: 0, gap: 0.4 + ML.rnd.next() * 0.9, sit: 0.5 + ML.rnd.next() * 0.7, from: from, to: ML.rnd.next() < 0.5 ? -1 : 1, kind: Math.floor(ML.rnd.next() * 3) };
  }
  function pos(R) {   /* the bird's place and how it is moving */
    var b = R.b, f;
    if (b.st === "in") { f = Math.min(1, b.t / 0.9); return { x: PX + b.from * (110 * (1 - f)), y: PY - 50 * (1 - f) * (1 - f), fly: true }; }
    if (b.st === "land" || b.st === "sit") return { x: PX, y: PY, fly: b.st === "land" };
    if (b.st === "off") { f = Math.min(1, b.t / 0.8); return { x: PX + b.to * 120 * f, y: PY - 60 * f, fly: true }; }
    return null;
  }
  ML.round("photo", {
    time: 16, floor: DARK,
    tip: function () {
      return [t("鸟落在枝头、站稳的那一下，按 A 拍。", "When the bird has landed and sits still, press A."),
        t("飞着拍是糊的。快门按下要等一下。A 开始", "In flight it blurs. The shutter needs a moment. A to start")];
    },
    start: function (R) { R.sharp = 0; R.soft = 0; R.shots = 0; R.busy = 0; R.flash = 0; R.last = null; R.word = ""; R.wordT = 0; next(R); },
    hud: function (R) { return t("摄影 · 清楚 {n} 张", "Photos · {n} sharp", { n: R.sharp }); },
    update: function (R, dt) {
      var b = R.b; b.t += dt; R.busy -= dt; R.flash -= dt; R.wordT -= dt;
      if (b.st === "gap" && b.t > b.gap) { b.st = "in"; b.t = 0; }
      else if (b.st === "in" && b.t > 0.9) { b.st = "land"; b.t = 0; sfx("click"); }
      else if (b.st === "land" && b.t > 0.28) { b.st = "sit"; b.t = 0; }
      else if (b.st === "sit" && b.t > b.sit) { b.st = "off"; b.t = 0; }
      else if (b.st === "off" && b.t > 0.8) next(R);
      if (ML.hit() && R.busy <= 0) {
        R.busy = 0.4; R.flash = 0.08; R.shots += 1; sfx("spark");
        var p = pos(R), how = !p ? "empty" : b.st === "sit" ? "sharp" : b.st === "land" ? "soft" : (p.x > 40 && p.x < 150 && p.y > HUD) ? "blur" : "empty";
        R.last = { how: how, kind: b.kind, x: p ? p.x : 0, y: p ? p.y : 0 };
        if (how === "sharp") { R.sharp += 1; say(R, t("清楚！", "Sharp!"), "ok"); }
        else if (how === "soft") { R.soft += 1; say(R, t("有点糊", "A bit soft"), "tick"); }
        else if (how === "blur") say(R, t("糊了", "Blurred"), "tick");
        else say(R, t("空枝", "Empty branch"), "tick");
      }
    },
    draw: function (g, R) {
      g.clear(PAPER);
      /* far trees, soft; the branch close and dark */
      g.dither(0, HUD, 160, 60, MID, 4);
      for (var k = 0; k < 6; k++) ML.disc(g, 10 + k * 30, 70, 18, 22, MID);
      g.dither(0, 60, 160, 84, MID, 2);
      g.line(160, 96, 70, 86, INK); g.line(160, 97, 70, 87, INK); g.line(160, 98, 72, 88, DARK);
      g.line(70, 86, 58, 80, INK); g.line(110, 91, 120, 104, INK);
      ML.disc(g, 66, 82, 4, 2, DARK); ML.disc(g, 124, 104, 5, 2, DARK);
      var p = pos(R);
      if (p) bird(g, Math.round(p.x), Math.round(p.y), p.fly, R.b.kind, R.b.st === "in" ? R.b.from : R.b.to);
      /* the viewfinder marks */
      g.frame(8, HUD + 4, 144, 108, INK); g.rect(78, 74, 5, 1, INK); g.rect(80, 72, 1, 5, INK);
      if (R.flash > 0) g.rect(0, HUD, 160, 144 - HUD, PAPER);
      /* the last picture in the corner, like the camera's review screen */
      if (R.last) {
        var x0 = 112, y0 = 118, w = 40, h = 22;
        g.rect(x0 - 1, y0 - 1, w + 2, h + 2, INK); g.rect(x0, y0, w, h, PAPER);
        g.line(x0 + w, y0 + 15, x0 + 10, y0 + 12, DARK);
        if (R.last.how === "sharp") bird(g, x0 + 22, y0 + 10, false, R.last.kind, 1, true);
        else if (R.last.how === "soft") { g.dither(x0 + 16, y0 + 5, 12, 8, DARK, 2); g.rect(x0 + 19, y0 + 7, 6, 4, DARK); }
        else if (R.last.how === "blur") g.dither(x0 + 8, y0 + 4, 26, 6, MID, 2);
      }
      if (R.busy > 0) g.text(t("咔", "Click"), 20, HUD + 8, { color: INK });
      if (R.wordT > 0) ML.word(g, R.word, 60, HUD + 8, true);
    },
    end: function (R) {
      var S = ML.S, lines = [t("拍了 {m} 张，清楚 {n} 张", "{n} sharp of {m}", { n: R.sharp, m: R.shots })];
      S.best.photo = Math.max(S.best.photo || 0, R.sharp);
      lines.push(R.sharp >= 1 ? t("回家修图到半夜。", "Edited them till midnight.") : t("回家把照片全删了。", "Deleted them all at home."));
      return { xp: R.sharp >= 3 ? 3 : R.sharp >= 2 ? 2 : 1, lines: lines };
    }
  });
  /* three small birds that differ by their markings; small = the thumbnail */
  function bird(g, x, y, fly, kind, dir, small) {
    var d = dir < 0 ? -1 : 1;
    if (small) { ML.disc(g, x, y, 4, 3, INK); g.pixel(x + d * 5, y - 1, INK); g.rect(x - d * 6, y, 3, 1, INK); return; }
    var wing = fly ? (Math.floor(game.time * 14) % 2 ? -6 : 4) : 0;
    ML.disc(g, x, y, 6, 4, INK); ML.disc(g, x + d * 5, y - 4, 3, 3, INK);
    g.pixel(x + d * 6, y - 5, PAPER);
    g.rect(x + d * 8, y - 4, 2, 1, DARK);
    if (kind === 1) ML.disc(g, x, y + 1, 4, 2, DARK);
    if (kind === 2) g.rect(x - 2, y - 3, 4, 1, PAPER);
    g.line(x - d * 6, y, x - d * 11, y + 2, INK); g.line(x - d * 6, y + 1, x - d * 11, y + 3, INK);
    if (fly) { g.line(x, y - 1, x - d * 3, y + wing, INK); g.line(x + 1, y - 1, x - d * 2, y + wing, INK); }
    else { g.pixel(x - 1, y + 4, INK); g.pixel(x + 1, y + 4, INK); }
  }
  function say(R, w, s) { R.word = w; R.wordT = 0.8; sfx(s); }
})();
