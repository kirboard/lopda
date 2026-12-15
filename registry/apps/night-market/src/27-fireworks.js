/* 地板夜市 / Night Market: fireworks. MIT License. Copyright (c) 2026 Haowei Wu.
   The owner's rule (2026-12-13): fireworks go up on real Saturdays and Sundays, and on 元旦, 除夕 and 初一, by the phone's
   own date when the night starts. The night's opening word says so; the show itself starts once you have spent half the
   night's coins, about fifteen seconds of rockets over the roofs. The people in the aisles stop and look up; you can keep
   walking. On a tall phone the sky above the street lights up too.
   The Spring Festival dates (初一) come from the runtime's lunar table (runtime/lunar.js); 除夕 is the day before. */
(function () {
  /* 初一 of each year, MMDD, from 2026 */
  var SPRING = [217, 206, 126, 213, 203, 123, 211, 131, 219, 208, 128, 215, 204, 124, 212];
  NM.SPRING = SPRING;   /* 29-festivals.js reads it for the New Year music's weeks */
  NM.FW_TEXT = {
    weekend: ["今晚有烟花！", "Fireworks tonight!"],
    newyear: ["元旦有烟花！", "New Year fireworks!"],
    eve: ["除夕有烟花！", "Lunar Eve fireworks!"],
    spring: ["初一有烟花！", "Spring Fest fireworks!"]
  };
  NM.today = function () { return new Date(); };   /* the tests set their own day */
  NM.fwReason = function (d) {
    var y = d.getFullYear(), md = (d.getMonth() + 1) * 100 + d.getDate(), sp = SPRING[y - 2026];
    if (md === 101) return "newyear";
    if (sp) {
      if (md === sp) return "spring";
      var next = new Date(y, Math.floor(sp / 100) - 1, sp % 100 - 1);   /* the day before 初一, across a month */
      if (d.getMonth() === next.getMonth() && d.getDate() === next.getDate()) return "eve";
    }
    var wd = d.getDay();
    return wd === 0 || wd === 6 ? "weekend" : null;
  };
  NM.fwText = function () { var r = NM.S && NM.S.fw; return r && NM.FW_TEXT[r] ? t(NM.FW_TEXT[r][0], NM.FW_TEXT[r][1]) : ""; };

  /* ---- the show ---- */
  var SHOW = 15, fw = { on: false, t: 0, next: 0, rockets: [], sparks: [], flash: 0 };
  NM.fw = fw;
  NM.fwDue = function () {
    var S = NM.S;
    return !!(S && S.fw && S.fwShown !== S.night && S.coins <= Math.floor(NM.coinsPerNight() / 2));
  };
  NM.fwStart = function () {
    fw.on = true; fw.t = 0; fw.next = 0.4; fw.rockets.length = 0; fw.sparks.length = 0; fw.flash = 0;
    NM.S.fwShown = NM.S.night; NM.save();
    NM.bands = function (s, st) { NM.nightBands(s, st); bandSky(s, st); };
  };
  function stop() { fw.on = false; fw.rockets.length = 0; fw.sparks.length = 0; NM.bands = null; }
  NM.fwStop = stop;
  /* rockets rise from behind the roofs and burst in the top half of the view; sparks fall and fade */
  NM.fwUpdate = function (dt) {
    if (!fw.on) return;
    fw.t += dt; fw.flash = Math.max(0, fw.flash - dt * 3);
    if (fw.t < SHOW - 2) {
      fw.next -= dt;
      if (fw.next <= 0) {
        fw.next = rand(0.35, 1.1);
        fw.rockets.push({ x: rand(16, 144), y: HUD + 92, top: rand(HUD + 14, HUD + 52), v: rand(90, 120), big: NM.rnd.next() < 0.3 });
        sfx("whoosh");
      }
    }
    for (var i = fw.rockets.length - 1; i >= 0; i--) {
      var r = fw.rockets[i];
      r.y -= r.v * dt;
      if (r.y <= r.top) { burst(r); fw.rockets.splice(i, 1); }
    }
    for (var j = fw.sparks.length - 1; j >= 0; j--) {
      var p = fw.sparks[j];
      p.life -= dt; p.vy += 26 * dt; p.vx *= 1 - dt * 0.8; p.vy *= 1 - dt * 0.8;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) fw.sparks.splice(j, 1);
    }
    if (fw.t >= SHOW && !fw.sparks.length && !fw.rockets.length) stop();
  };
  function burst(r) {
    var n = r.big ? 28 : 18, sp = r.big ? 56 : 42, ring = NM.rnd.next() < 0.5;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + rand(-0.1, 0.1), v = ring ? sp : rand(sp * 0.4, sp);
      fw.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1, 1.6), max: 1.6 });
    }
    fw.flash = r.big ? 1 : 0.6;
    sfx("pop");
  }
  function sparkTone(p) { return p.life > 1 ? PAPER : p.life > 0.5 ? MID : DARK; }
  /* over the street: a dimmed sky over the roofs, the rockets' trails and the sparks */
  NM.fwDraw = function (g) {
    if (!fw.on) return;
    /* the street's lights go low for the show, so the sparks read against it */
    /* and come up for a moment when a big one bursts */
    var dim = fw.t < 0.8 || fw.t > SHOW || fw.flash > 0.5 ? 1 : 2;
    g.dither(0, HUD, 160, 144 - HUD, INK, dim);
    for (var i = 0; i < fw.rockets.length; i++) {
      var r = fw.rockets[i];
      g.rect(Math.round(r.x), Math.round(r.y), 1, 2, PAPER);
      g.pixel(Math.round(r.x), Math.round(r.y) + 3, MID);
      g.pixel(Math.round(r.x), Math.round(r.y) + 5, DARK);
    }
    for (var j = 0; j < fw.sparks.length; j++) {
      var p = fw.sparks[j];
      if (p.life < 0.3 && Math.floor(p.life * 30) % 2) continue;
      if (p.life > 0.7) g.rect(Math.round(p.x), Math.round(p.y), 2, 2, PAPER);
      else g.pixel(Math.round(p.x), Math.round(p.y), sparkTone(p));
    }
    if (fw.t < 2.4) {
      var text = t("放烟花了！", "Fireworks!"), w = g.measure(text) + 12;
      g.window(80 - w / 2, HUD + 4, w, 16, { thin: true });
      g.text(text, 80, HUD + 5, { align: "center" });
    }
  };
  /* the night sky above the world on a tall phone: the same sparks, spread over it, twice as big */
  function bandSky(s, st) {
    if (st.y < 24) return;
    var sky = st.y - 12, k = st.w / 160;
    for (var j = 0; j < fw.sparks.length; j++) {
      var p = fw.sparks[j], x = Math.round(p.x * k), y = Math.round((p.y - HUD) / 92 * sky);
      if (y >= 0 && y < sky) s.rect(x, y, 2, 2, sparkTone(p));
    }
    for (var i = 0; i < fw.rockets.length; i++) {
      var r = fw.rockets[i], ry = Math.round((r.y - HUD) / 92 * sky);
      if (ry >= 0 && ry < sky) s.rect(Math.round(r.x * k), ry, 1, 3, PAPER);
    }
  }
})();
