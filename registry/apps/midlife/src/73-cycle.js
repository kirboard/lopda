/* 中年修炼手册 / MidLife: 骑行 cycling. A club ride round the lake. Hold A to pedal harder, let go to ease off.
   Sit in the wheel of the rider in front, out of the wind: too far back and you are in the wind, too close
   and you touch wheels. The rider in front keeps changing pace. MIT License. */
(function () {
  var LX = 112, Y = 98, NEAR = 3, ZONE = 14, DROP = 46;
  ML.round("cycle", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("按住 A 用力蹬，松开歇一下。跟在前车后面那一小段，风最小。", "Hold A to pedal hard, let go to ease off. Just behind the wheel in front, there is no wind."),
        t("太近会碰轮，太远就吃风。A 开始", "Too close and you touch wheels; too far and you are in the wind. A to start")];
    },
    start: function (R) { R.gap = 12; R.v = 40; R.vL = 40; R.tv = 40; R.chg = 1.5; R.draft = 0; R.touch = 0; R.drops = 0; R.wob = 0; R.wait = 0; R.d = 0; R.word = ""; R.wordT = 0; },
    hud: function (R) { return t("骑行 · 跟车 {n} 秒", "Drafting · {n} s", { n: Math.floor(R.draft) }); },
    update: function (R, dt) {
      R.wordT -= dt; R.wob -= dt;
      R.chg -= dt;
      if (R.chg <= 0) { R.chg = 1.2 + ML.rnd.next() * 1.6; R.tv = 30 + ML.rnd.next() * 22; }
      R.vL += clamp(R.tv - R.vL, -14 * dt, 14 * dt);
      if (R.wait > 0) {   /* dropped: the rider in front eases up and waits for you */
        R.wait -= dt; R.v += clamp(R.vL + 10 - R.v, -20 * dt, 20 * dt);
        if (R.wait <= 0) { R.gap = 26; say(R, t("前面的等了你一下", "They waited for you")); }
      } else {
        var push = ML.holding() && R.wob <= 0;
        R.v = clamp(R.v + (push ? 30 : -18) * dt, 15, 62);
        R.gap += (R.vL - R.v) * dt;
        var inZone = R.gap >= NEAR && R.gap <= ZONE;
        if (inZone) R.draft += dt;
        if (R.gap < NEAR) { R.touch += 1; R.gap = NEAR + 6; R.v = R.vL - 12; R.wob = 0.8; game.shake(1, 0.25); say(R, t("碰轮了", "Touched wheels"), "hit"); }
        if (R.gap > DROP) { R.drops += 1; R.wait = 1.4; say(R, t("掉队了", "Dropped"), "sigh"); }
      }
      R.d += R.vL * dt;
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the lake and the hills on the far shore, the road along it */
      g.dither(0, HUD, 160, 34, PAPER, 2);
      for (var h = 0; h < 5; h++) { var hx = Math.round(((h * 47 - R.d * 0.2) % 235 + 235) % 235) - 40; ML.disc(g, hx, HUD + 36, 30, 10, DARK); }
      g.rect(0, HUD + 36, 160, 30, PAPER); g.dither(0, HUD + 36, 160, 30, MID, 1);
      for (var r = 0; r < 6; r++) { var rx = Math.round(((r * 31 - R.d * 0.6) % 186 + 186) % 186) - 10; g.rect(rx, HUD + 44 + (r % 3) * 7, 8, 1, PAPER); }
      g.rect(0, Y + 8, 160, 30, DARK); g.rect(0, Y + 8, 160, 1, INK);
      for (var m = 0; m < 6; m++) { var mx = Math.round(((m * 34 - R.d * 2) % 204 + 204) % 204) - 20; g.rect(mx, Y + 20, 12, 2, MID); }
      /* the still air behind the rider in front */
      var you = Math.round(LX - 22 - (R.wait > 0 ? DROP : R.gap));
      g.dither(LX - 22 - ZONE, Y - 16, ZONE - NEAR, 22, PAPER, 1);
      if (R.gap > ZONE || R.wait > 0) for (var w = 0; w < 4; w++) { var wx = Math.round(160 - ((game.time * 90 + w * 40) % 170)); g.rect(wx, Y - 20 + w * 6, 8, 1, PAPER); }
      bike(g, LX, Y, R.d, DARK);
      bike(g, you, Y + (R.wob > 0 ? Math.round(Math.sin(game.time * 30)) : 0), R.d * 1.02, INK);
      if (R.wordT > 0) ML.word(g, R.word, 80, 26);
    },
    end: function (R) {
      var S = ML.S, s = Math.floor(R.draft), lines = [t("跟车 {n} 秒", "{n} s in the wheel", { n: s })];
      S.best.cycle = Math.max(S.best.cycle || 0, s);
      lines.push(R.touch ? t("碰了 {n} 次轮。先看车，再看人。", "Touched wheels {n} times. Checked the bike, then yourself.", { n: R.touch })
        : R.drops ? t("掉队 {n} 次。到了终点拍了张车的照片。", "Dropped {n} times. At the end, a photo of the bike.", { n: R.drops })
        : t("一圈下来没掉队，到了终点拍了张车的照片。", "Never dropped. At the end, a photo of the bike."));
      return { xp: R.draft >= 12 && !R.touch ? 3 : R.draft >= 7 ? 2 : 1, lines: lines };
    }
  });
  /* a road bike and a rider bent low over it, side on: wheels turning with the distance */
  function bike(g, x, y, d, tone) {
    var a = d / 6;
    [x - 8, x + 9].forEach(function (cx) {
      g.circle(cx, y, 6, tone);
      g.line(cx, y, Math.round(cx + Math.cos(a) * 5), Math.round(y + Math.sin(a) * 5), tone);
    });
    g.line(x - 8, y, x - 2, y - 7, tone); g.line(x - 2, y - 7, x + 7, y - 7, tone); g.line(x + 7, y - 7, x + 9, y, tone); g.line(x - 2, y - 7, x + 1, y, tone);
    /* the rider: helmet, back flat over the bar, a leg going round */
    var k = Math.round(Math.sin(a) * 3);
    g.line(x - 3, y - 9, x + 6, y - 14, tone); g.line(x - 3, y - 10, x + 6, y - 15, tone);
    ML.disc(g, x + 8, y - 16, 3, 2, tone); g.rect(x + 6, y - 19, 5, 2, tone);
    g.line(x + 6, y - 13, x + 9, y - 8, tone);
    g.line(x - 3, y - 9, x + 1 + k, y - 3, tone); g.line(x + 1 + k, y - 3, x + 1 - k, y + 1, tone);
  }
  function say(R, w, s) { R.word = w; R.wordT = 0.9; if (s) sfx(s); }
})();
