/* 中年修炼手册 / MidLife: 泡脚 the foot soak. The water in the wooden tub cools; holding A (or ▲) pours hot water
   from the kettle, which takes about a second to mix in, so the thermometer keeps climbing after you stop.
   40 to 44 ℃ is just right; past 47 you jump out; under 36 it has gone cold. The score is the time spent
   just right. MIT License. */
(function () {
  var ROUND = 18, LO = 40, HI = 44, OUCH = 47, COLD = 36;
  var TMIN = 30, TMAX = 50;
  var F = null;
  function newRound() { F = { phase: "tip", time: ROUND, temp: 42, pend: 0, good: 0, jump: 0, pour: 0, steam: [], pourT: 0, said: 0 }; }
  function y(temp) { return 118 - Math.round((clamp(temp, TMIN, TMAX) - TMIN) / (TMAX - TMIN) * 90); }   /* on the thermometer */
  function end() {
    var S = ML.S, sec = Math.round(F.good * 10) / 10;
    if (sec > S.foot.best) S.foot.best = Math.floor(sec);
    var lines = [t("刚刚好的时候：{s} 秒", "Just right for {s} s", { s: sec })];
    if (F.jump) lines.push(t("烫得跳起来 {n} 次", "Jumped out {n} times", { n: F.jump }));
    else if (sec >= 11) lines.push(t("脚底发热，浑身通透。", "Warm to the bones."));
    ML.fxClear();
    ML.finish("foot", sec >= 11 ? 3 : sec >= 6 ? 2 : 1, lines);
  }
  ML.BUILT.foot = 1;
  game.scene("foot", { name: "foot",
    enter: function () { newRound(); ML.fxClear(); ML.bands = null; ML.floor = DARK; ML.leave(ML.quitRound); game.ambience(null); },
    update: function (dt) {
      ML.fxUpdate(dt);
      if (F.phase === "tip") { if (ML.ready()) { sfx("tap"); F.phase = "play"; } return; }
      F.time -= dt;
      if (F.time <= 0) { end(); return; }
      var hold = game.btn("a") || game.btn("up") || ML.worldTap(true);
      if (F.jump > 0 && F.said > 0) { F.said -= dt; hold = false; }   /* out of the tub: nothing to pour into */
      F.pour = hold ? 1 : 0;
      if (hold) {
        F.pend += 5 * dt;
        F.pourT -= dt; if (F.pourT <= 0) { sfx("pour"); F.pourT = 0.13; }
      }
      /* what was poured mixes in over about a second; the tub loses heat faster the hotter it is */
      var mix = F.pend * Math.min(1, dt * 1.3);
      F.pend -= mix; F.temp += mix;
      F.temp -= (0.35 + (F.temp - 30) * 0.03) * dt;
      if (F.said <= 0 && F.temp >= OUCH) {
        F.jump += 1; F.said = 1.2; F.pend = 0; F.temp = 45;
        sfx("hot"); game.shake(2, 0.3); ML.pop(t("烫！", "Hot!"), 60, 40);
      }
      if (F.said <= 0 && F.temp >= LO && F.temp <= HI) F.good += dt;
      /* steam: more the hotter */
      if (ML.rnd.next() < (F.temp - 36) * dt * 2) F.steam.push({ x: rand(44, 82), y: 80, t: 0 });
      for (var i = F.steam.length - 1; i >= 0; i--) { var s = F.steam[i]; s.t += dt; s.y -= dt * 14; s.x += Math.sin(s.t * 4 + i) * dt * 6; if (s.t > 1.6) F.steam.splice(i, 1); }
    },
    draw: function (g) {
      var out = F.said > 0, mood = out ? "hot" : F.temp < COLD ? "cold" : F.temp >= LO && F.temp <= HI ? "happy" : "calm";
      g.clear(MID);
      g.dither(0, HUD, 160, 104, DARK, 1);
      g.rect(0, 118, 160, 26, DARK); g.rect(0, 118, 160, 1, INK);
      /* the chair, you on it (from the waist up; the tub hides the rest), then the tub in front */
      g.rect(36, 40, 48, 52, DARK); g.frame(36, 40, 48, 52, INK);
      var f = ML.me("full", 0, 0, mood), lift = out ? -8 : 0;
      g.clip(0, 0, 160, 86 + lift);
      ML.stand(g, f, 60, 110 + lift);
      g.clip();
      g.rect(34, 82, 52, 46, DARK);
      for (var sx = 38; sx < 86; sx += 6) g.rect(sx, 84, 1, 44, INK);
      g.rect(34, 90, 52, 2, INK); g.rect(34, 116, 52, 2, INK);
      g.frame(34, 82, 52, 46, INK);
      g.rect(36, 82, 48, 3, out ? DARK : MID);
      F.steam.forEach(function (s) { if (s.t < 1.4) g.pixel(Math.round(s.x), Math.round(s.y), s.t < 0.7 ? PAPER : MID); });
      if (out) { g.rect(32, 124, 10, 4, PAPER); g.rect(78, 124, 10, 4, PAPER); g.frame(32, 124, 10, 4, INK); g.frame(78, 124, 10, 4, INK); }
      /* the kettle, tipping while you pour, and its stream */
      var tip = F.pour ? 1 : 0, kx = 100, ky = 40 + tip * 2;
      g.rect(kx, ky, 22, 16, INK); g.rect(kx + 2, ky + 2, 18, 12, DARK);
      g.rect(kx + 6, ky - 4, 10, 4, INK); g.rect(kx + 8, ky - 6, 6, 2, DARK);
      g.line(kx, ky + 4, kx - 8 + tip * -2, ky - 2 + tip * 6, INK);
      g.rect(kx + 22, ky + 4, 3, 8, INK);
      if (F.pour) {
        var sx0 = kx - 10, sy0 = ky + 4;
        for (var k = 0; k < 14; k++) { var px = Math.round(sx0 - k * 1.2), py = sy0 + k * 2; g.pixel(px, py, PAPER); g.pixel(px + 1, py, MID); }
      }
      /* the thermometer, with just right marked */
      var tx = 140;
      g.rect(tx - 2, 24, 7, 98, INK); g.rect(tx, 26, 3, 94, PAPER);
      g.rect(tx, y(HI), 3, y(LO) - y(HI), MID);
      g.rect(tx - 5, y(HI), 3, 1, INK); g.rect(tx - 5, y(LO), 3, 1, INK);
      g.rect(tx - 5, y(OUCH), 3, 1, DARK); g.rect(tx + 6, y(OUCH), 3, 1, DARK);
      g.rect(tx, y(F.temp), 3, 120 - y(F.temp), INK);
      g.circle(tx + 1, 123, 5, INK, true);
      g.text(Math.round(F.temp) + "℃", tx + 1, 130, { align: "center", color: PAPER });
      var word = out ? t("烫！", "Hot!") : F.temp < COLD ? t("凉了", "Cold") : F.temp > HI ? t("有点烫", "A bit hot") : F.temp >= LO ? t("刚刚好", "Just right") : t("温吞", "Lukewarm");
      g.text(word, 60, 131, { align: "center", color: PAPER });
      ML.fxDraw(g);
      ML.hud(g, t("泡脚 · {s} 秒", "Soak · {s} s", { s: Math.floor(F.good) }), "", F.time / ROUND);
      if (F.phase === "tip") ML.tip(g, [
        t("水会慢慢变凉。按住 A 或 ▲ 加热水。", "The water cools. Hold A or ▲ to add hot water."),
        t("热水要一会儿才匀开，别加过头：过了 47℃ 会跳起来。", "It takes a moment to mix: past 47 you jump out."),
        t("40 到 44℃ 刚刚好，待得越久越好。A 开始", "40 to 44 is just right. A to start")
      ]);
    }
  });
})();
