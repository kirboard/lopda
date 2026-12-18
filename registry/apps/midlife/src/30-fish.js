/* 中年修炼手册 / MidLife: 钓鱼 fishing. A slot is half a minute on the river bank: A casts, the float sits, little
   nibbles bob it, and a real bite pulls it right under for a moment; A then hooks the fish. Too early and the fish
   is gone, too late and the bait is gone; either way you cast again. Most rounds end with nothing (空军), which
   still counts. MIT License. */
(function () {
  var ROUND = 30;                      /* seconds on the bank */
  var WIN = 0.55;                      /* how long a real bite keeps the float under */
  var ROD = { x: 30, y: 100 }, TIP = { x: 66, y: 62 };
  var WATER = 52, BANK = 120;
  var FISH = [
    { id: "crucian", zh: "鲫鱼", en: "crucian", w: 55, n: 1 },
    { id: "sharp", zh: "白条", en: "sharpbelly", w: 30, n: 1 },
    { id: "carp", zh: "鲤鱼", en: "carp", w: 12, n: 1 },
    { id: "big", zh: "大物", en: "a big one", w: 3, n: 0 }
  ];
  var SPR = LoGame.sprites({
    float: [".0.", ".0.", "030", "030", "030", ".1.", ".1."],
    fish: ["....0000......", "..00333300..00", ".0303333330300", "03333333333300", ".0333333330.00", "..00000000...."]
  });

  var S0 = null;                       /* the round */
  ML.fishNow = function () { return S0; };   /* for the tests */
  function newRound() {
    S0 = { phase: "tip", time: ROUND, fx: 0, fy: 0, fly: 0, from: null, to: null, events: [], bite: -1, wait: 0,
      catches: [], lost: 0, big: 0, msg: "", msgT: 0, dip: 0, held: null, heldT: 0, ripples: [], rain: ML.weather(ML.S.day) === 2 };
  }
  function say(m) { S0.msg = m; S0.msgT = 1.6; }
  function cast() {
    sfx("cast");
    S0.phase = "fly"; S0.fly = 0;
    S0.from = { x: TIP.x, y: TIP.y };
    S0.to = { x: Math.round(rand(80, 140)), y: Math.round(rand(WATER + 14, BANK - 12)) };
  }
  /* once the float sits: a few nibbles, then (maybe) the bite. Rain brings them a little sooner. */
  function settle() {
    S0.phase = "wait"; S0.wait = 0; S0.events = []; S0.dip = 0;
    var k = S0.rain ? 0.8 : 1, at = rand(5, 13) * k, n = Math.floor(rand(1, 4));
    for (var i = 0; i < n; i++) S0.events.push(rand(1.2, at - 0.4));
    S0.events.sort(function (a, b) { return a - b; });
    S0.bite = at;
    ring(S0.fx, S0.fy);
    sfx("plop");
  }
  function ring(x, y) { S0.ripples.push({ x: x, y: y, t: 0 }); }
  function pickFish() {
    var tot = 0, i, r;
    for (i = 0; i < FISH.length; i++) tot += FISH[i].w;
    r = ML.rnd.next() * tot;
    for (i = 0; i < FISH.length; i++) { r -= FISH[i].w; if (r < 0) return FISH[i]; }
    return FISH[0];
  }
  function hook() {
    var f = pickFish();
    S0.phase = "reel"; S0.heldT = 0; S0.held = f;
    sfx("reel");
  }
  function landed() {
    var f = S0.held;
    if (f.n) { S0.catches.push(f); sfx("catch"); ML.pop("+" + t(f.zh, f.en), 40, 70); ML.burst(S0.fx, S0.fy, 8, PAPER, 50); }
    else { S0.big += 1; sfx("miss"); say(t("大物！……脱钩了", "A big one! ...gone")); }
    S0.held = null; S0.phase = "ready";
  }
  function end() {
    var S = ML.S, n = S0.catches.length;
    S.fish.n += n; if (!n) S.fish.kong += 1; S.fish.big += S0.big;
    var lines = [];
    if (!n) lines.push(S0.big ? t("空军。刚才那条，起码三斤。", "Skunked. That one was three pounds at least.") : t("空军。也挺好。", "Skunked. That's fine too."));
    else {
      var names = {}, order = [];
      S0.catches.forEach(function (f) { if (!names[f.id]) { names[f.id] = 0; order.push(f); } names[f.id] += 1; });
      lines.push(order.map(function (f) { return t(f.zh, f.en) + " ×" + names[f.id]; }).join(game.lang === "zh" ? "，" : ", "));
    }
    ML.fxClear(); game.ambience(null);
    ML.finish("fish", n === 0 ? 1 : n === 1 ? 2 : 3, lines);
  }
  function press() {
    if (S0.phase === "ready") { cast(); return; }
    if (S0.phase !== "wait") return;
    if (S0.dip >= 2) { hook(); return; }
    /* too early: the float comes back, the fish has gone */
    sfx("miss"); say(t("提早了，鱼跑了", "Too early: it's gone"));
    S0.phase = "ready"; S0.ripples.length = 0;
  }

  ML.BUILT.fish = 1;
  game.scene("fish", { name: "fish",
    enter: function () {
      newRound(); ML.fxClear(); ML.bands = null; ML.floor = DARK;
      ML.leave(ML.quitRound);
      game.ambience(S0.rain ? "rain" : "stream", S0.rain ? 0.45 : 0.25);
    },
    update: function (dt) {
      var a = game.pressed("a") || ML.worldTap();
      ML.fxUpdate(dt);
      for (var r = S0.ripples.length - 1; r >= 0; r--) { S0.ripples[r].t += dt; if (S0.ripples[r].t > 1.2) S0.ripples.splice(r, 1); }
      S0.msgT = Math.max(0, S0.msgT - dt);
      if (S0.phase === "tip") { if (ML.ready()) { sfx("tap"); S0.phase = "ready"; } return; }
      if (S0.phase !== "reel") S0.time -= dt;
      if (S0.time <= 0 && S0.phase !== "reel") { end(); return; }
      if (a) press();
      if (S0.phase === "fly") {
        S0.fly += dt / 0.6;
        var k = Math.min(1, S0.fly);
        S0.fx = S0.from.x + (S0.to.x - S0.from.x) * k;
        S0.fy = S0.from.y + (S0.to.y - S0.from.y) * k - Math.sin(k * Math.PI) * 30;
        if (k >= 1) settle();
      } else if (S0.phase === "wait") {
        S0.wait += dt;
        S0.dip = 0;
        for (var i = 0; i < S0.events.length; i++) {
          var e = S0.wait - S0.events[i];
          if (e >= 0 && e < 0.18) { S0.dip = 1; if (e < dt) { sfx("nibble"); ring(S0.fx, S0.fy); } }
        }
        var b = S0.wait - S0.bite;
        if (b >= 0 && b < WIN) { S0.dip = 2; if (b < dt) { sfx("bite"); ring(S0.fx, S0.fy); ML.burst(S0.fx, S0.fy, 5, PAPER, 30, 80); } }
        else if (b >= WIN) { sfx("miss"); say(t("饵被吃了", "The bait's gone")); S0.phase = "ready"; }
      } else if (S0.phase === "reel") {
        S0.heldT += dt;
        if (Math.floor(S0.heldT * 12) !== Math.floor((S0.heldT - dt) * 12)) sfx("reel");
        if (S0.heldT >= 0.9) landed();
      }
    },
    draw: function (g) {
      var tm = game.time;
      /* sky, the far bank, the water */
      g.clear(PAPER);
      g.dither(0, HUD, 160, 12, MID, 1);
      if (S0.rain) g.dither(0, HUD, 160, WATER - HUD, MID, 2);
      for (var hx = 0; hx < 160; hx += 1) {
        var hh = 4 + Math.round(3 * Math.sin(hx * 0.11) + 2 * Math.sin(hx * 0.37 + 1));
        g.rect(hx, WATER - hh, 1, hh, DARK);
      }
      g.rect(0, WATER, 160, BANK - WATER, MID);
      for (var w = 0; w < 14; w++) {
        var wy = WATER + 4 + w * 5, off = Math.floor(tm * (6 + w % 3 * 3) + w * 13) % 40;
        for (var wx = -40 + off; wx < 160; wx += 40) g.rect(wx, wy, 10 + (w % 4) * 3, 1, DARK);
      }
      if (S0.rain) for (var d = 0; d < 24; d++) {
        var rx = (d * 37 + Math.floor(tm * 50)) % 160, ry = HUD + (d * 23 + Math.floor(tm * 140)) % (BANK - HUD);
        g.rect(rx, ry, 1, 3, DARK);
      }
      /* ripples on the water round the float */
      S0.ripples.forEach(function (r) { ML.ellipse(g, r.x, r.y + 1, 2 + r.t * 10, 1 + r.t * 3, r.t < 0.6 ? PAPER : DARK); });
      /* the near bank, you on a stool from behind, the rod and the line */
      g.rect(0, BANK, 160, 144 - BANK, DARK);
      g.dither(0, BANK + 3, 160, 21, INK, 1);
      for (var gx = 2; gx < 160; gx += 5) g.rect(gx, BANK - 2 + (gx % 3), 1, 3, DARK);
      g.rect(14, 128, 22, 3, INK); g.rect(16, 131, 2, 8, INK); g.rect(32, 131, 2, 8, INK);
      ML.stand(g, ML.me("street", 1, 0, "calm"), 25, 132);
      g.rect(42, 126, 5, 10, MID); g.frame(42, 126, 5, 10, INK);          /* the thermos */
      g.rect(48, 128, 10, 8, DARK); g.frame(48, 128, 10, 8, INK);         /* the bucket */
      var tipY = TIP.y + (S0.phase === "reel" ? 6 : S0.dip === 2 ? 3 : 0);
      g.line(ROD.x, ROD.y, TIP.x, tipY, INK); g.line(ROD.x + 1, ROD.y, TIP.x, tipY, INK);
      if (S0.phase === "wait" || S0.phase === "fly") {
        var fy = S0.fy, under = S0.phase === "wait" ? S0.dip : 0;
        g.line(TIP.x, tipY, Math.round(S0.fx), Math.round(fy) - 2, DARK);
        if (S0.phase === "wait") fy += Math.round(Math.sin(tm * 3) * 0.6) + (under === 1 ? 2 : under === 2 ? 5 : 0);
        g.clip(0, 0, 160, S0.phase === "wait" ? Math.round(S0.fy) + 3 : 144);
        g.sprite(SPR.float, Math.round(S0.fx) - 1, Math.round(fy) - 5);
        g.clip();
      } else if (S0.phase === "reel" && S0.held) {
        var k = Math.min(1, S0.heldT / 0.9), fx2 = S0.fx + (TIP.x - S0.fx) * k, fy2 = S0.fy + (TIP.y + 10 - S0.fy) * k - Math.sin(k * Math.PI) * 18;
        g.line(TIP.x, tipY, Math.round(fx2), Math.round(fy2), DARK);
        g.sprite(SPR.fish, Math.round(fx2) - 7, Math.round(fy2), Math.floor(S0.heldT * 10) % 2 ? { flip: true } : null);
      } else {
        g.line(TIP.x, tipY, TIP.x, tipY + 20, DARK);
      }
      ML.fxDraw(g);
      ML.hud(g, t("钓鱼 · 鱼 {n}", "Fishing · {n} fish", { n: S0.catches.length }), "", S0.time / ROUND);
      if (S0.msgT > 0) g.text(S0.msg, 80, 34, { align: "center", color: INK, shadow: PAPER });
      else if (S0.phase === "ready") g.text(t("A 甩竿", "A: cast"), 80, 34, { align: "center", color: DARK });
      if (S0.phase === "tip") ML.tip(g, [
        t("A 甩竿。浮漂轻轻点两下是鱼在试，别动。", "A casts. Little bobs are the fish testing: wait."),
        t("浮漂一下沉到底，赶紧按 A。", "When the float goes right under, press A."),
        t("半分钟。钓不到也算心得。A 开始", "Half a minute. Nothing caught still counts. A to start")
      ]);
    }
  });
})();
