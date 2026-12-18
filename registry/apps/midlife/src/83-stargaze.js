/* 中年修炼手册 / MidLife: 观星 looking at the stars. Lie on the grass and do nothing. The longer you keep still,
   the more stars your eyes find; any key or tap and you have looked at your phone, and the sky goes dark again.
   Keep still long enough and one falls. MIT License. */
(function () {
  var STARS = null, METEOR = 17;
  function stars() {
    if (STARS) return STARS;
    var r = ML.seed(4242); STARS = [];
    for (var i = 0; i < 70; i++) STARS.push({ x: Math.floor(r.next() * 158) + 1, y: HUD + 2 + Math.floor(r.next() * 84), at: 0.4 + Math.pow(r.next(), 1.4) * 15, big: r.next() < 0.12 });
    return STARS;
  }
  ML.round("stargaze", {
    time: 24, floor: INK,
    tip: function () {
      return [t("躺在草地上，什么都别按。眼睛适应了，星星就多了。", "Lie on the grass and press nothing. As your eyes adjust, more stars come out."),
        t("一按就是看了眼手机，又得重新适应。A 开始", "A press is a look at your phone: your eyes start over. A to start")];
    },
    start: function (R) { R.still = 0; R.most = 0; R.looks = 0; R.met = 0; R.glow = 0; },
    hud: function (R) { return t("观星 · {n} 颗", "Stars · {n}", { n: seen(R) }); },
    update: function (R, dt) {
      R.glow -= dt;
      if (ML.anyKey()) { R.still = 0; R.looks += 1; R.glow = 0.8; sfx("click"); }
      else R.still += dt;
      R.most = Math.max(R.most, seen(R));
      if (R.still >= METEOR && !R.met) { R.met = 0.001; sfx("star"); }
      if (R.met) R.met += dt;
    },
    draw: function (g, R) {
      g.clear(INK);
      stars().forEach(function (s) {
        if (R.still < s.at) return;
        var on = R.still - s.at;
        g.pixel(s.x, s.y, on < 0.6 ? DARK : (Math.floor(game.time * 2 + s.x) % 9 ? PAPER : MID));
        if (s.big && on > 1) { g.pixel(s.x - 1, s.y, DARK); g.pixel(s.x + 1, s.y, DARK); g.pixel(s.x, s.y - 1, DARK); g.pixel(s.x, s.y + 1, DARK); }
      });
      if (R.met && R.met < 1.2) { var u = R.met / 1.2, mx = Math.round(130 - u * 70), my = Math.round(HUD + 10 + u * 30); g.line(mx, my, mx + 8, my - 4, PAPER); g.pixel(mx, my, PAPER); }
      /* the hill against the sky, you lying on it with your hands behind your head */
      for (var x = 0; x < 160; x++) { var h = 30 + Math.round(4 * Math.sin(x * 0.04) + 2 * Math.sin(x * 0.13)); g.rect(x, 144 - h, 1, h, DARK); }
      g.dither(0, 122, 160, 22, INK, 1);
      g.rect(56, 116, 34, 5, MID); ML.disc(g, 92, 115, 5, 4, MID); g.rect(86, 110, 8, 3, MID);
      g.line(56, 118, 48, 121, MID); g.line(56, 117, 47, 119, MID);
      if (R.glow > 0) { g.rect(70, 109, 6, 8, PAPER); g.dither(64, 100, 20, 14, MID, 1); }
    },
    end: function (R) {
      var S = ML.S;
      S.best.stars = Math.max(S.best.stars || 0, R.most);
      return { xp: R.met ? 3 : R.most >= 30 ? 2 : 1, lines: [t("看到了 {n} 颗", "{n} stars seen", { n: R.most }),
        R.met ? t("还看到一颗流星，没许愿，就看着。", "And a falling star. No wish, just watched it.") : t("看了 {n} 次手机，没有新消息。", "Looked at the phone {n} times. Nothing new.", { n: R.looks })] };
    }
  });
  function seen(R) { return stars().filter(function (s) { return R.still >= s.at; }).length; }
})();
