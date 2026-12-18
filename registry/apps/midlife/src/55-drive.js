/* 中年修炼手册 / MidLife: 自驾游 road trip. Three lanes of highway and the 服务区 (service area) somewhere ahead.
   ← → change lanes (or tap a side); hitting the car in front means 急刹, a hard brake. The tea from this morning
   fills a meter: get to the service area before it does. MIT License. */
(function () {
  var LANES = [52, 80, 108], CY = 118, DIST = 1100, VMAX = 70, BLAD = 24;
  ML.round("drive", {
    time: 0, floor: DARK,
    tip: function () {
      return [t("← → 换道，别追尾。早上那壶茶还在肚子里。", "Left and right change lanes. Mind the car ahead. The morning tea is still in you."),
        t("憋住，开到服务区。A 出发", "Hold on till the service area. A to go")];
    },
    start: function (R) { R.lane = 1; R.x = LANES[1]; R.v = 40; R.dist = 0; R.blad = 0; R.cars = []; R.spawn = 1; R.bumps = 0; R.brake = 0; R.road = 0; R.done = 0; R.arrived = false; R.word = ""; R.wordT = 0; },
    hud: function (R) { return t("自驾 · 还有 {k} 公里", "Drive · {k} km to go", { k: Math.max(0, Math.ceil((DIST - R.dist) / 100)) }); },
    update: function (R, dt) {
      R.wordT -= dt;
      if (R.done > 0) { R.done -= dt; R.v = Math.max(0, R.v - 80 * dt); R.road += R.v * dt; if (R.done <= 0) R.over = true; return; }
      var want = 0;
      if (game.pressed("left")) want = -1; else if (game.pressed("right")) want = 1;
      else if (ML.worldTap()) want = game.pointer.x < R.x ? -1 : 1;
      if (want) { var nl = Math.max(0, Math.min(2, R.lane + want)); if (nl !== R.lane) { R.lane = nl; sfx("tick"); } }
      R.x += (LANES[R.lane] - R.x) * Math.min(1, dt * 12);
      R.brake -= dt;
      R.v = R.brake > 0 ? Math.max(12, R.v - 160 * dt) : Math.min(VMAX, R.v + 24 * dt);
      R.dist += R.v * dt; R.road += R.v * dt;
      R.blad += dt / BLAD * (R.brake > 0 ? 1.6 : 1);   /* a hard brake does not help */
      /* traffic: slower cars ahead in the lanes, they come down the screen as you close on them */
      R.spawn -= dt;
      if (R.spawn <= 0 && R.dist < DIST - 120) {
        /* never a wall: a new car only where two lanes stay open across the top of the road */
        var free = [0, 1, 2].filter(function (l) { return !R.cars.some(function (c) { return c.lane === l && c.y < 70; }); });
        if (free.length >= 2 && R.cars.length < 5) R.cars.push({ lane: free[Math.floor(ML.rnd.next() * free.length)], y: HUD - 18, v: 14 + ML.rnd.next() * 18, kind: Math.floor(ML.rnd.next() * 3) });
        R.spawn = 0.55 + ML.rnd.next() * 0.6;
      }
      for (var i = R.cars.length - 1; i >= 0; i--) {
        var c = R.cars[i];
        c.y += (R.v - c.v) * dt;
        if (c.y > 160 || c.y < HUD - 40) { R.cars.splice(i, 1); continue; }
        if (Math.abs(LANES[c.lane] - R.x) < 12 && c.y + 18 > CY - 9 && c.y < CY + 9 && R.brake <= 0) {
          R.bumps += 1; R.brake = 0.9; game.shake(2, 0.25); sfx("err"); say(R, t("急刹！", "Brakes!"));
          c.y = CY - 44; c.v = Math.max(c.v, 46);   /* the car in front speeds off; you are left to pick up speed */
        }
      }
      if (R.dist >= DIST) { R.arrived = true; R.done = 1.4; sfx("star"); say(R, t("到服务区了", "Service area")); }
      else if (R.blad >= 1) { R.done = 1.4; sfx("miss"); say(R, t("憋不住了，应急车道", "Can't wait: hard shoulder")); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 144 - HUD, DARK, 3);
      g.rect(36, HUD, 88, 144 - HUD, DARK);
      g.rect(37, HUD, 1, 144 - HUD, PAPER); g.rect(122, HUD, 1, 144 - HUD, PAPER);
      var off = Math.floor(R.road) % 16;
      for (var y = HUD - 16 + off; y < 144; y += 16) { g.rect(65, y, 2, 8, PAPER); g.rect(93, y, 2, 8, PAPER); }
      /* the roadside posts and, near the end, the service area's sign */
      for (var py = HUD - 32 + Math.floor(R.road * 1) % 32; py < 144; py += 32) { g.rect(28, py, 2, 6, PAPER); g.rect(130, py + 10, 2, 6, PAPER); }
      var left = DIST - R.dist;
      if (left < 300) {
        var sy = Math.round(CY - left * 0.4) - 20;
        if (sy > HUD - 20) { g.rect(126, sy, 30, 16, INK); g.rect(127, sy + 1, 28, 14, DARK); g.text(t("服务区", "Rest"), 141, sy + 2, { align: "center", color: PAPER }); g.rect(140, sy + 16, 2, 8, INK); }
      }
      for (var i = 0; i < R.cars.length; i++) car(g, LANES[R.cars[i].lane], Math.round(R.cars[i].y), R.cars[i].kind, false);
      car(g, Math.round(R.x), CY - 9, 0, true, R.brake > 0);
      /* the bladder meter: a small cup at the left */
      g.rect(6, 46, 12, 52, INK); g.rect(7, 47 + Math.round(50 * (1 - Math.min(1, R.blad))), 10, Math.round(50 * Math.min(1, R.blad)), R.blad > 0.8 && Math.floor(game.time * 6) % 2 ? PAPER : MID);
      g.text(t("憋", "Tea"), 12, 100, { align: "center", color: PAPER });
      if (R.wordT > 0) ML.word(g, R.word, 80, 34);
    },
    end: function (R) {
      var S = ML.S, lines;
      if (R.arrived) {
        if (!R.bumps) S.best.drive = Math.max(S.best.drive || 0, 1);
        lines = [t("到了服务区", "Made the service area"), R.bumps ? t("急刹 {n} 次。", "{n} hard brakes.", { n: R.bumps }) : t("一路平稳，全家都睡着了。", "Smooth all the way. Everyone slept.")];
      } else lines = [t("没到服务区", "Didn't make it"), t("下次出门前少喝两杯。", "Fewer cups before the next trip.")];
      return { xp: R.arrived && !R.bumps ? 3 : R.arrived ? 2 : 1, lines: lines };
    }
  });
  function car(g, x, y, kind, me, brake) {
    g.rect(x - 7, y, 14, 18, INK);
    g.rect(x - 6, y + 1, 12, 16, me ? PAPER : kind === 1 ? MID : kind === 2 ? DARK : PAPER);
    g.rect(x - 5, y + (me ? 3 : 11), 10, 4, INK);
    g.rect(x - 8, y + 3, 1, 4, INK); g.rect(x + 7, y + 3, 1, 4, INK); g.rect(x - 8, y + 12, 1, 4, INK); g.rect(x + 7, y + 12, 1, 4, INK);
    if (me && brake) { g.rect(x - 6, y + 17, 3, 1, DARK); g.rect(x + 3, y + 17, 3, 1, DARK); }
  }
  function say(R, w) { R.word = w; R.wordT = 1.1; }
})();
