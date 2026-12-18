/* 中年修炼手册 / MidLife: 保温杯 the thermos. Goji berries fall, and now and then an ice cube. Move the open
   thermos with ← → (or drag it) to catch them. Seven goji is a proper cup; the eighth and you have stopped
   being healthy about it. An ice cube in a thermos is wrong in every way. MIT License. */
(function () {
  var MOUTH = 100, SPEED = 96;
  ML.round("cup", {
    time: 15, floor: DARK,
    tip: function () {
      return [t("← → 或拖动接枸杞。", "← → or drag to catch the goji."),
        t("七颗刚好，多一颗就不养生了。冰块别接。", "Seven is right; one more and it stops being healthy. No ice."),
        t("A 开始", "A to start")];
    },
    start: function (R) { R.x = 80; R.goji = 0; R.ice = 0; R.drops = []; R.next = 0.3; R.lid = 0; R.n = 0; },
    hud: function (R) { return t("保温杯 · 枸杞 {n}", "Thermos · goji {n}", { n: R.goji }); },
    update: function (R, dt) {
      var d = game.btn("left") ? -1 : game.btn("right") ? 1 : 0;
      R.x += d * SPEED * dt;
      if (ML.worldTap(true)) R.x += clamp(game.pointer.x - R.x, -SPEED * dt * 1.5, SPEED * dt * 1.5);
      R.x = clamp(R.x, 14, 146);
      /* what falls: mostly goji, one in five an ice cube; a little faster as the round goes */
      R.next -= dt;
      if (R.next <= 0) {
        R.n += 1;
        var ice = R.n > 2 && ML.rnd.next() < 0.22;
        R.drops.push({ x: rand(12, 148), y: HUD + 2, vy: rand(34, 50) + R.t * 2, ice: ice, spin: rand(0, 6) });
        R.next = rand(0.32, 0.58);
      }
      for (var i = R.drops.length - 1; i >= 0; i--) {
        var o = R.drops[i];
        o.y += o.vy * dt; o.spin += dt * 5;
        if (o.y >= MOUTH - 2 && o.y < MOUTH + 4 && Math.abs(o.x - R.x) < 9) {
          R.drops.splice(i, 1);
          if (o.ice) { R.ice += 1; sfx("miss"); ML.pop(t("冰？！", "Ice?!"), R.x, MOUTH - 10); game.shake(1, 0.2); }
          else {
            R.goji += 1; sfx(R.goji === 7 ? "ok" : "plop"); ML.burst(R.x, MOUTH, 4, DARK, 30);
            if (R.goji === 7) ML.pop(t("七颗！", "Seven!"), R.x, MOUTH - 10);
            else if (R.goji === 8) { ML.pop(t("不养生了", "Not healthy now"), R.x, MOUTH - 10); sfx("sigh"); }
          }
        } else if (o.y > 128) R.drops.splice(i, 1);
      }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 104, DARK, 2);
      g.rect(0, 118, 160, 26, DARK); g.rect(0, 118, 160, 1, INK);
      R.drops.forEach(function (o) {
        var x = Math.round(o.x), y = Math.round(o.y);
        if (o.ice) { g.rect(x - 3, y - 3, 6, 6, PAPER); g.frame(x - 3, y - 3, 6, 6, INK); g.pixel(x - 1, y - 1, MID); }
        else { g.rect(x - 1, y - 2, 3, 5, DARK); g.rect(x - 2, y - 1, 5, 3, DARK); g.pixel(x, y - 1, MID); g.pixel(x + Math.round(Math.sin(o.spin)), y - 3, INK); }
      });
      /* the thermos: open, its lid hanging on the strap */
      var x = Math.round(R.x);
      g.rect(x - 8, MOUTH, 16, 20, MID); g.frame(x - 8, MOUTH, 16, 20, INK);
      g.rect(x - 8, MOUTH + 5, 16, 2, INK); g.rect(x - 6, MOUTH + 9, 2, 8, PAPER);
      g.rect(x - 7, MOUTH, 14, 2, R.goji > 8 ? DARK : R.goji ? MID : PAPER);
      g.rect(x + 9, MOUTH + 4, 4, 6, DARK); g.frame(x + 9, MOUTH + 4, 4, 6, INK);
      /* how many are in: seven pips, the eighth a cross */
      for (var i = 0; i < 7; i++) g.rect(6 + i * 5, 124, 3, 3, i < R.goji ? DARK : PAPER);
      if (R.goji > 7) g.text("+" + (R.goji - 7), 44, 121, { color: INK });
      if (R.ice) g.text(t("冰 {n}", "Ice {n}", { n: R.ice }), 154, 121, { color: PAPER, align: "right" });
    },
    end: function (R) {
      var S = ML.S, lines = [];
      S.best.cup = (S.best.cup || 0) + (R.goji === 7 ? 1 : 0);
      if (R.goji === 7) lines.push(t("七颗，刚刚好。", "Seven goji: a proper cup."));
      else if (R.goji > 7) lines.push(t("泡了 {n} 颗，不养生了。", "{n} goji: no longer healthy.", { n: R.goji }));
      else lines.push(t("才 {n} 颗，没什么味道。", "Only {n}: hardly a taste.", { n: R.goji }));
      if (R.ice) lines.push(t("保温杯里进了 {n} 块冰。", "{n} ice cubes in a thermos.", { n: R.ice }));
      var xp = R.goji === 7 ? (R.ice ? 2 : 3) : R.goji >= 5 && R.goji <= 9 ? 2 : 1;
      return { xp: xp, lines: lines };
    }
  });
})();
