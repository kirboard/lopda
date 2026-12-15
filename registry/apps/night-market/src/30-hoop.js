/* 地板夜市 / Night Market: 套圈, the ring toss. Seen from behind the thrower: the goods stand in five rows on a mat,
   the far ones small and worth more. Left / right turn the aim; hold A and the power swings up and down;
   let go to throw. A ring that drops clean round a prize wins it; one that catches an edge clinks off.
   Depth is a simple perspective: screen row and size both fall off as 1 / (z + 20).
   Some nights a goose walks round the mat (owner's plan, docs/design/floor-market.md): a ring dropped clean round
   its neck pays GOOSE tickets and it runs off with it; one that catches it on the edge only startles it. MIT License. */
(function () {
  var A = NM.ART;
  var R = 4.2;                                  /* the ring's radius, in mat units */
  var ROWS = [
    { z: 30, spr: "piggy", r: 2.6, pay: 2 },
    { z: 42, spr: "drum", r: 2.0, pay: 3 },
    { z: 56, spr: "duck", r: 1.8, pay: 5 },
    { z: 72, spr: "frog", r: 1.6, pay: 8 },
    { z: 90, spr: "bottle", r: 1.0, pay: 12 }
  ];
  var ZMIN = 24, ZMAX = 96, AIM = 24;
  function sy(z) { return 8 + 5376 / (z + 20); }
  function sc(z) { return 54.6 / (z + 20); }
  function sx(x, z) { return 80 + x * sc(z) * 3; }
  function rowP(z) { return (z - ZMIN) / (ZMAX - ZMIN); }

  var items, rings, fly, aim, power, pdir, charging, left, won, earned, wind, holdT, done, tipT, goose;
  var GOOSE = 30, GR = 1.5;                     /* the goose's pay and its neck's radius: a hard throw, and it moves */

  function board() {
    items = [];
    ROWS.forEach(function (row, ri) {
      var angs = ri % 2 ? [-15, -5, 5, 15] : [-20, -10, 0, 10, 20];
      angs.forEach(function (a) {
        var x = Math.tan(a * Math.PI / 180) * row.z + rand(-0.4, 0.4);
        items.push({ x: x, z: row.z + rand(-0.6, 0.6), row: ri, spr: A[row.spr], r: row.r, pay: row.pay, got: 0 });
      });
    });
    rings = []; fly = null; aim = 0; power = 0; pdir = 1; charging = false; holdT = 0;
    left = NM.rounds.hoop(); won = 0; earned = 0; done = false;
    wind = NM.ev("wind") ? (NM.rnd.next() < 0.5 ? -1 : 1) * Math.ceil(rand(0, 3)) : 0;
    goose = null;
    if (NM.S.goose) {
      var gz = rand(46, 70);
      goose = { x: (NM.rnd.next() < 0.5 ? -1 : 1) * Math.tan(16 * Math.PI / 180) * gz, z: gz, tx: 0, tz: gz, dir: 1,
        t: 0, step: 0, peck: 0, fast: 0, got: false, gone: false };
      goosePick(goose);
    }
  }

  /* the goose wanders from spot to spot between the rows, stops to peck now and then, and runs when a ring lands
     too near; with a ring round its neck it runs off the side of the mat for the rest of the round */
  function goosePick(gs, far) {
    var z = rand(36, 80), lim = Math.tan(20 * Math.PI / 180) * z;
    gs.tz = z; gs.tx = far ? (gs.x > 0 ? -lim : lim) * rand(0.5, 1) : rand(-lim, lim);
  }
  function gooseUpdate(dt) {
    var gs = goose; if (!gs || gs.gone) return;
    gs.t += dt; gs.fast = Math.max(0, gs.fast - dt);
    if (gs.got) {
      gs.x += gs.dir * 28 * dt; gs.step += dt * 14;
      if (Math.abs(gs.x) > Math.tan(34 * Math.PI / 180) * gs.z + 8) gs.gone = true;
      return;
    }
    if (gs.peck > 0) { gs.peck -= dt; return; }
    var dx = gs.tx - gs.x, dz = gs.tz - gs.z, d = Math.hypot(dx, dz), v = gs.fast > 0 ? 20 : 5;
    if (d < 0.5) { goosePick(gs); if (NM.rnd.next() < 0.5) gs.peck = rand(0.6, 1.6); return; }
    var k = Math.min(1, v * dt / d);
    gs.x += dx * k; gs.z += dz * k; gs.step += dt * (gs.fast > 0 ? 14 : 6);
    if (Math.abs(dx) > 0.05) gs.dir = dx > 0 ? 1 : -1;
  }
  /* for the tests: tonight's goose, and a ring that lands exactly where asked */
  NM.HOOP_GOOSE = GOOSE;
  NM.hoopGoose = function () { return goose; };
  NM.hoopThrowAt = function (x, z) { fly = { t: 0, dur: 0, x0: 0, z0: 8, x1: x, z1: z, h: 0, spin: 0 }; left--; land(); };
  function honk(gs) {
    sfx("honk");
    NM.pops.push({ text: t("嘎！", "Honk!"), x: sx(gs.x, gs.z), y: sy(gs.z) - 22, t: 0 });
  }

  function throwRing() {
    var p = power, z = ZMIN + p * (ZMAX - ZMIN), a = aim * Math.PI / 180;
    var x = Math.tan(a) * z + wind * 1.6 * (z / 60);
    /* it lands, then skids a little: luck's share of the throw */
    var lz = z + rand(0, 1.3), lx = x + rand(-0.5, 0.5);
    fly = { t: 0, dur: 0.55 + p * 0.35, x0: 0, z0: 8, x1: lx, z1: lz, h: 10 + p * 14, spin: 0 };
    left--; charging = false; power = 0;
    sfx("whoosh");
  }
  function land() {
    var f = fly, best = null, bestD = 99, edge = null;
    fly = null;
    var gs = goose && !goose.got && !goose.gone ? goose : null, gd = gs ? Math.hypot(gs.x - f.x1, gs.z - f.z1) : 99;
    if (gs && gd <= R - GR) {
      /* round the goose's neck: it honks, flaps and runs off wearing the ring */
      gs.got = true; gs.dir = gs.x >= 0 ? 1 : -1;
      var gpay = GOOSE * (NM.ev("hoop2") ? 2 : 1);
      won++; earned += gpay;
      sfx("ringed"); honk(gs); game.shake(2, 0.2);
      NM.burst(sx(gs.x, gs.z), sy(gs.z) - 8, 14, PAPER, 60);
      NM.award(gpay, sx(gs.x, gs.z), sy(gs.z) - 30);
      if (left <= 0) game.after(1.4, finish);
      return;
    }
    if (gs && gd < R + GR + 2) { gs.fast = 1.4; goosePick(gs, true); honk(gs); }
    for (var i = 0; i < items.length; i++) {
      var it = items[i]; if (it.got) continue;
      var d = Math.hypot(it.x - f.x1, it.z - f.z1);
      if (d <= R - it.r && d < bestD) { best = it; bestD = d; }
      else if (d < R + it.r && !edge) edge = { it: it, d: d };
    }
    var ring = { x: f.x1, z: f.z1, t: 0, on: null };
    if (best) {
      best.got = 1; ring.x = best.x; ring.z = best.z; ring.on = best;
      var pay = best.pay * (NM.ev("hoop2") ? 2 : 1);
      won++; earned += pay;
      sfx("ringed"); game.shake(1, 0.12);
      NM.burst(sx(best.x, best.z), sy(best.z) - 6, 10, PAPER, 50);
      NM.award(pay, sx(best.x, best.z), sy(best.z) - 20);
    } else if (edge) {
      /* caught an edge: it clinks off to the side */
      var side = f.x1 >= edge.it.x ? 1 : -1;
      ring.x = edge.it.x + side * (R + edge.it.r + 0.3); ring.z = f.z1 + 0.8;
      ring.clink = 0.5;
      sfx("clink");
      NM.pops.push({ text: t("差一点", "So close"), x: sx(ring.x, ring.z), y: sy(ring.z) - 10, t: 0 });
    } else sfx("thud");
    rings.push(ring);
    if (left <= 0) game.after(1.1, finish);
  }
  async function finish() {
    if (done) return; done = true;
    var gotGoose = goose && goose.got;
    var msg = gotGoose ? t("套中了鹅！+{t} 票", "Got the goose! +{t} tickets", { t: earned })
      : won ? t("套中 {n} 个，+{t} 票", "{n} ringed, +{t} tickets", { n: won, t: earned }) : t("一个也没套中", "Nothing ringed");
    if (await NM.roundOver("hoop", msg, earned, gotGoose ? NM.GOOSE_LINE : null)) board();
  }

  function drawMat(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    /* the back of the stall: a curtain, then the mat stretching to it */
    var back = Math.round(sy(130));
    for (var x = 0; x < 160; x += 6) g.rect(x, HUD, 3, back - HUD, DARK);
    g.rect(0, back, 160, 144 - back, DARK);
    for (var z = 20; z <= 130; z += 10) g.rect(0, Math.round(sy(z)), 160, 1, INK);
    [-30, -18, -6, 6, 18, 30].forEach(function (a) {
      var ta = Math.tan(a * Math.PI / 180);
      for (var zz = 18; zz <= 130; zz += 1.5) g.pixel(Math.round(sx(ta * zz, zz)), Math.round(sy(zz)), INK);
    });
    g.rect(0, back - 1, 160, 1, MID);
  }
  function drawItem(g, it) {
    var x = sx(it.x, it.z), y = sy(it.z), s = sc(it.z) * 1.15;
    if (it.got === 2) return;
    NM.disc(g, x, y, it.r * sc(it.z) * 3, it.r * sc(it.z) * 1.1, INK);
    NM.spriteScaled(g, it.spr, x, y + 1, s, it.got && Math.floor(game.time * 16) % 2 ? { color: PAPER } : null);
  }
  function drawRing(g, r, part) {
    var x = sx(r.x, r.z), y = sy(r.z), s = sc(r.z);
    var lift = r.on ? Math.max(0, 1 - r.t * 3) * 10 * s : 0;
    NM.ellipse(g, x, y - lift, R * s * 3, R * s * 1.1, PAPER, part, s > 0.8);
  }
  function drawFly(g) {
    var f = fly, k = f.t / f.dur, z = LoGame.lerp(f.z0, f.z1, k), x = LoGame.lerp(f.x0, f.x1, k);
    var h = 4 * f.h * k * (1 - k) + (1 - k) * 4, s = sc(z);
    var cx = sx(x, z), cy = sy(z) - h * s * 3;
    var flat = 0.3 + 0.7 * Math.abs(Math.cos(f.spin));
    NM.ellipse(g, cx, cy, R * s * 3, R * s * 3 * 0.38 * flat + 1, PAPER, null, s > 0.9);
    NM.disc(g, sx(x, z), sy(z), R * s * 2, R * s * 0.6, INK);
  }
  function drawGoose(g) {
    var gs = goose, x = sx(gs.x, gs.z), y = sy(gs.z), s = sc(gs.z) * 1.7;   /* a real goose stands taller than the toys */
    var run = gs.got || gs.fast > 0, spr = run ? (Math.floor(gs.t * 10) % 2 ? A.gooseFlap : A.goose) : (Math.floor(gs.step) % 2 ? A.goose2 : A.goose);
    var bob = gs.peck > 0 && Math.floor(gs.t * 6) % 2 ? 1 : 0;
    NM.disc(g, x, y, 5 * s, 1.6 * s, INK);
    NM.spriteScaled(g, spr, x, y + 1 + bob, s, { flip: gs.dir < 0 });
    if (gs.got) NM.ellipse(g, x + gs.dir * 3 * s, y - 11 * s, 3.4 * s, 1.3 * s, PAPER);
  }
  function drawHand(g) {
    if (fly) { g.rect(70, 136, 20, 8, INK); return; }
    var y = 128 + Math.round(power * 6);
    g.rect(72, y + 6, 16, 144 - y, INK);
    g.rect(74, y + 4, 12, 4, DARK);
    NM.ellipse(g, 80, y + 2, 13, 5, PAPER, null, true);
  }
  function drawAim(g) {
    if (fly || left <= 0) return;
    var ta = Math.tan(aim * Math.PI / 180);
    for (var z = 14; z <= 34; z += 2) {
      var x = Math.round(sx(ta * z, z)), y = Math.round(sy(z));
      if (y < 144) g.rect(x, y, 2, 1, z > 30 ? PAPER : MID);
    }
  }
  function drawGauge(g) {
    var ticks = ROWS.map(function (r) { return rowP(r.z); });
    NM.gauge(g, 151, 40, 5, 86, power, ticks);
  }
  function drawWind(g) {
    if (!wind) return;
    var x = 6, y = HUD + 4;
    g.rect(x, y, 1, 14, PAPER);
    var len = Math.abs(wind) * 4 + 2, flap = Math.floor(game.time * 8) % 2;
    if (wind > 0) g.rect(x + 1, y + flap, len, 4, MID); else g.rect(x - len, y + flap, len, 4, MID);
  }
  function drawRingsLeft(g) {
    for (var i = 0; i < left; i++) NM.ellipse(g, 10 + i * 9, 136, 3, 1.5, PAPER);
  }

  game.scene("hoop", {
    enter: function () {
      NM.current = "hoop"; NM.bands = null; NM.fxClear(); board();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("这一局的圈会作废", "The rings left would be lost"));
      tipT = NM.S.tips.hoop ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      gooseUpdate(dt);
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.hoop = 1; NM.save(); } else return; }
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i]; r.t += dt;
        if (r.on && r.t > 0.7 && r.on.got === 1) r.on.got = 2;
      }
      if (fly) {
        fly.t += dt; fly.spin += dt * 9;
        if (fly.t >= fly.dur) land();
        return;
      }
      if (NM.busy || left <= 0 || done) return;
      /* aim: a tap turns a degree, holding sweeps */
      var d = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      if (game.pressed("left") || game.pressed("right")) { aim = clamp(aim + d, -AIM, AIM); holdT = 0; sfx("tick"); }
      else if (d) { holdT += dt; if (holdT > 0.25) aim = clamp(aim + d * 26 * dt, -AIM, AIM); }
      var touch = NM.worldTap(true);
      if (touch && !charging && game.pointer.pressed) aim = clamp(Math.atan2((game.pointer.x - 80) / 3, 40) * 180 / Math.PI, -AIM, AIM);
      if (game.btn("a") || touch) {
        if (!charging) { charging = true; power = 0; pdir = 1; }
        power += pdir * dt * 0.72;
        if (power >= 1) { power = 1; pdir = -1; sfx("charge"); }
        if (power <= 0) { power = 0; pdir = 1; sfx("charge"); }
      } else if (charging) throwRing();
    },
    draw: function (g) {
      drawMat(g);
      var list = items.map(function (it) { return { z: it.z, item: it }; }).concat(rings.map(function (r) { return { z: r.z + 0.01, ring: r }; }));
      if (goose && !goose.gone) list.push({ z: goose.z - 0.02, goose: true });
      list.sort(function (a, b) { return b.z - a.z; });
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.goose) drawGoose(g);
        else if (e.item) drawItem(g, e.item);
        else { if (e.ring.on && e.ring.on.got === 2) continue; drawRing(g, e.ring); }
      }
      drawAim(g);
      if (fly) drawFly(g);
      drawHand(g);
      drawGauge(g);
      drawWind(g);
      drawRingsLeft(g);
      NM.fxDraw(g);
      NM.hud(g, NM.ev("hoop2") ? t("套圈 票翻倍", "Rings: 2x tix") : t("套圈", "Rings"));
      if (tipT > 0) {
        NM.tip(g, [t("←→ 瞄准", "Left/right: aim"), t("按住 A 蓄力，松手扔", "Hold A, let go to throw"), t("右边刻度对着每一排", "Gauge marks: each row")]);
      }
    }
  });
})();

/* ◂ in a stall: keep playing, or give up the rest of the round and walk out */
NM.quitRound = async function () {
  if (NM.busy) return;
  NM.busy = true;
  var top = game.top();
  var i = await game.choose([t("接着玩", "Keep playing"), t("回到街上", "Back to the street")], { title: t("这一局还没完", "This round isn't over") });
  NM.busy = false;
  if (i === 1 && game.top() === top) {
    var at = { hoop: "hoop", balloon: "balloon", fish: "fish", marble: "marble", pusher: "pusher", rc: "rc", boat: "boat", claw: "claw", candy: "candy" }[NM.current] || null;
    game.go("street", { at: at, from: at });
  }
};
