/* 地板夜市 / Night Market: 遥控车 and 遥控船, the RC cars and the RC boats. One coin buys DRIVE seconds on a little
   course seen from above: LEFT / RIGHT steer, A (or UP) runs, B (or DOWN) brakes and backs up. Every lap pays.
   The car grips the track and slows on the grass; the boat drifts on the water and slows in the reeds. A lap only
   counts once the car has gone past every quarter of the course in order, so cutting across pays nothing.
   The course is a closed curve sampled into points; where you are on it is the nearest point. MIT License. */
(function () {
  var DRIVE = 30, N = 96, HALF = 11;                 /* seconds a coin; samples round the course; half the track's width */
  var KIND = {
    rc: { max: 58, slow: 20, acc: 70, turn: 3.0, grip: 1, pay: 2, name: ["遥控车", "RC cars"] },
    boat: { max: 44, slow: 16, acc: 46, turn: 2.2, grip: 0.12, pay: 3, name: ["遥控船", "RC boats"] }
  };
  var CX = 80, CY = HUD + 66;
  /* the course's middle line, a bean that leans one way: long straights on top and bottom, a pinch on the right */
  function course() {
    var pts = [];
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2;
      pts.push({ x: CX + 60 * Math.cos(a) + 6 * Math.cos(2 * a), y: CY + 40 * Math.sin(a) - 8 * Math.sin(2 * a) * Math.cos(a) });
    }
    return pts;
  }
  var PTS = course();
  /* the nearest sample to (x, y) and how far away it is */
  function where(x, y) {
    var best = 0, bd = 1e9;
    for (var i = 0; i < N; i++) { var dx = PTS[i].x - x, dy = PTS[i].y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
    return { i: best, d: Math.sqrt(bd) };
  }
  /* one step of driving; pure on the state so the tests can drive a lap. in: {gas, brake, steer -1..1} */
  function drive(car, k, inp, dt) {
    var on = where(car.x, car.y).d <= HALF, top = on ? k.max : k.slow;
    var sp = Math.sqrt(car.vx * car.vx + car.vy * car.vy), fwd = car.vx * Math.cos(car.a) + car.vy * Math.sin(car.a);
    car.a += inp.steer * k.turn * dt * Math.min(1, Math.abs(fwd) / 18 + 0.15) * (fwd < -2 ? -1 : 1);
    var hx = Math.cos(car.a), hy = Math.sin(car.a);
    var push = inp.gas ? k.acc : inp.brake ? -k.acc * (fwd > 2 ? 1.6 : 0.6) : 0;
    car.vx += hx * push * dt; car.vy += hy * push * dt;
    /* grip: the sideways part of the speed dies off (fast for the car, slowly for the boat), then drag */
    var f2 = car.vx * hx + car.vy * hy, sx = car.vx - hx * f2, sy = car.vy - hy * f2, keep = Math.pow(1 - Math.min(0.999, k.grip), dt * 8);
    car.vx = hx * f2 + sx * keep; car.vy = hy * f2 + sy * keep;
    var drag = Math.pow(inp.gas || inp.brake ? 0.7 : 0.35, dt);
    car.vx *= drag; car.vy *= drag;
    sp = Math.sqrt(car.vx * car.vx + car.vy * car.vy);
    var lim = fwd < 0 ? top * 0.4 : top;
    if (sp > lim) { car.vx *= lim / sp; car.vy *= lim / sp; }
    car.x += car.vx * dt; car.y += car.vy * dt;
    /* the edges of the yard: a bump stops you */
    if (car.x < 6 || car.x > 154) { car.x = Math.max(6, Math.min(154, car.x)); car.vx *= -0.3; }
    if (car.y < HUD + 6 || car.y > 138) { car.y = Math.max(HUD + 6, Math.min(138, car.y)); car.vy *= -0.3; }
    /* the lap: each quarter of the course in turn, then back over the line at sample 0 */
    var at = where(car.x, car.y).i, q = Math.floor(at / (N / 4)), lap = false;
    if (q === (car.q + 1) % 4) {
      if (q === 0 && car.seen === 3) lap = true;
      car.seen = q === 0 ? 0 : car.seen + 1 === q ? q : car.seen;
      car.q = q;
    } else if (q === (car.q + 3) % 4) car.q = q;   /* backing up a quarter is allowed, it just doesn't count */
    return lap;
  }
  function newCar() { var s = PTS[0]; return { x: s.x, y: s.y, vx: 0, vy: 0, a: Math.PI / 2, q: 0, seen: 0 }; }
  NM.rc = { course: PTS, where: where, drive: drive, newCar: newCar, KIND: KIND, HALF: HALF, DRIVE: DRIVE };

  var kind = "rc", K = KIND.rc, car, left, laps, earned, lapT, best, done, tipT, ready, trail = [];
  function setup() {
    car = newCar(); left = DRIVE; laps = 0; earned = 0; lapT = 0; best = 0; done = false; ready = 1.2; trail = [];
  }
  async function finish() {
    if (done) return; done = true;
    var msg = laps ? t("跑了 {n} 圈，+{t} 票", "{n} laps, +{t} tickets", { n: laps, t: earned }) : t("一圈也没跑完", "Not one lap this time");
    if (await NM.roundOver(kind, msg, earned)) setup();
  }
  /* a little body turned to its heading: filled where a point falls inside the box */
  function body(g, x, y, a, L, W, tone, nose) {
    var c = Math.cos(a), s = Math.sin(a), r = Math.ceil(Math.max(L, W) / 2) + 1;
    for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
      var u = i * c + j * s, v = -i * s + j * c;
      if (Math.abs(u) > L / 2 || Math.abs(v) > W / 2) continue;
      if (nose && u > L / 2 - 3 && Math.abs(v) > (L / 2 - u) * 0.8) continue;
      g.pixel(Math.round(x + i), Math.round(y + j), tone);
    }
  }
  function drawYard(g) {
    var boat = kind === "boat";
    g.rect(0, HUD, 160, 144 - HUD, boat ? DARK : INK);
    if (boat) {
      /* reeds round the pond, open water in a ring, the island in the middle with its little pavilion */
      g.rect(0, HUD, 160, 144 - HUD, MID);
      for (var rx = 2; rx < 160; rx += 5) for (var ry = HUD + 3; ry < 144; ry += 7) g.rect(rx + (ry % 3), ry, 1, 3, DARK);
      for (var i = 0; i < N; i++) NM.disc(g, PTS[i].x, PTS[i].y, HALF + 1, HALF + 1, INK);
      for (var i2 = 0; i2 < N; i2++) NM.disc(g, PTS[i2].x, PTS[i2].y, HALF, HALF, DARK);
      for (var w = 0; w < 30; w++) {
        var p = PTS[(w * 7) % N], ph = (game.time * 0.6 + w * 0.37) % 1;
        if (ph < 0.6) g.rect(Math.round(p.x - 3 + (w % 3) * 2), Math.round(p.y - 5 + (w % 5) * 2), 3, 1, MID);
      }
      NM.disc(g, CX, CY - 2, 26, 12, DARK); NM.disc(g, CX, CY - 3, 24, 10, MID);
      for (var tr = 0; tr < 7; tr++) NM.disc(g, CX - 20 + tr * 7, CY - 6 + (tr % 3) * 4, 2, 2, DARK);
      g.rect(CX - 6, CY - 9, 12, 2, PAPER); g.rect(CX - 4, CY - 7, 8, 7, MID); g.rect(CX - 1, CY - 4, 2, 4, INK);
      for (var b = 0; b < 4; b++) {   /* a buoy either side of the course at each quarter */
        var bi = b * N / 4, q = PTS[bi], na = PTS[(bi + 1) % N], nb = PTS[(bi + N - 1) % N], tx = na.x - nb.x, ty = na.y - nb.y, tl = Math.sqrt(tx * tx + ty * ty);
        for (var sd = -1; sd <= 1; sd += 2) NM.disc(g, q.x - ty / tl * (HALF + 1) * sd, q.y + tx / tl * (HALF + 1) * sd, 2, 2, PAPER);
      }
    } else {
      g.dither(0, HUD, 160, 144 - HUD, DARK, 2);
      for (var k = 0; k < N; k++) NM.disc(g, PTS[k].x, PTS[k].y, HALF + 1, HALF + 1, MID);
      for (var m = 0; m < N; m++) NM.disc(g, PTS[m].x, PTS[m].y, HALF - 1, HALF - 1, DARK);
      for (var d = 0; d < N; d += 4) g.pixel(Math.round(PTS[d].x), Math.round(PTS[d].y), MID);
      /* a few tyres stacked at the corners */
      [[12, HUD + 14], [148, HUD + 14], [12, 132], [148, 132]].forEach(function (p) { NM.disc(g, p[0], p[1], 4, 3, INK); NM.ellipse(g, p[0], p[1], 4, 3, MID); });
    }
    /* the start line at sample 0, across the course */
    var s0 = PTS[0];
    for (var x = -HALF + 1; x < HALF; x += 2) { g.pixel(Math.round(s0.x + x), Math.round(s0.y), PAPER); g.pixel(Math.round(s0.x + x + 1), Math.round(s0.y) + 1, PAPER); }
  }
  function drawCar(g) {
    for (var i = 0; i < trail.length; i++) g.pixel(Math.round(trail[i].x), Math.round(trail[i].y), kind === "boat" ? PAPER : MID);
    if (kind === "boat") {
      body(g, car.x, car.y + 1, car.a, 11, 6, INK, true);
      body(g, car.x, car.y, car.a, 11, 6, PAPER, true);
      body(g, car.x - Math.cos(car.a) * 2, car.y - Math.sin(car.a) * 2, car.a, 4, 3, MID);
    } else {
      body(g, car.x, car.y + 1, car.a, 10, 7, INK);
      body(g, car.x, car.y, car.a, 10, 6, PAPER);
      body(g, car.x + Math.cos(car.a) * 1.5, car.y + Math.sin(car.a) * 1.5, car.a, 3, 4, DARK);
    }
  }
  function scene(id) {
    return {
      enter: function () {
        kind = id; K = KIND[id]; NM.current = id; NM.bands = null; NM.fxClear(); setup();
        game.musicStop();
        NM.leave(function () { NM.quitRound(); }, t("这一局剩下的时间会作废", "The time left would be lost"));
        tipT = NM.S.tips[id] ? 0 : 6;
      },
      update: function (dt) {
        NM.fxUpdate(dt);
        if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips[kind] = 1; NM.save(); } else return; }
        if (done || NM.busy) return;
        if (ready > 0) { ready -= dt; if (ready <= 0) sfx("charge"); return; }
        var inp = {
          gas: game.btn("a") || game.btn("up"), brake: game.btn("b") || game.btn("down"),
          steer: (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0)
        };
        lapT += dt; left -= dt;
        if (drive(car, K, inp, dt)) {
          laps++; earned += K.pay;
          if (!best || lapT < best) best = lapT;
          lapT = 0;
          sfx("ringed");
          NM.award(K.pay, car.x, car.y - 8);
          NM.burst(car.x, car.y, 8, PAPER, 40);
        }
        trail.push({ x: car.x - Math.cos(car.a) * 5, y: car.y - Math.sin(car.a) * 5 });
        if (trail.length > (kind === "boat" ? 14 : 6)) trail.shift();
        if (left <= 0) { left = 0; finish(); }
      },
      draw: function (g) {
        drawYard(g); drawCar(g);
        NM.fxDraw(g);
        g.text(t("剩 {s} 秒", "{s}s", { s: Math.ceil(left) }), 4, HUD + 2, { color: PAPER, shadow: INK });
        g.text(t("{n} 圈", "Lap {n}", { n: laps }), 156, HUD + 2, { align: "right", color: PAPER, shadow: INK });
        if (best) g.text(t("最快 {s} 秒", "Best {s}s", { s: best.toFixed(1) }), 156, 131, { align: "right", color: PAPER, shadow: INK });
        if (ready > 0 && !tipT) g.text(ready > 0.4 ? t("预备……", "Ready...") : t("开！", "Go!"), 80, CY - 6, { align: "center", color: PAPER, shadow: INK });
        NM.hud(g, t(K.name[0], K.name[1]));
        if (tipT > 0) {
          NM.tip(g, [t("左右转弯，A 或上开动，B 或下刹车倒退", "LEFT/RIGHT steer, A or UP go, B or DOWN brake"),
            t("每跑完一圈 {n} 票", "{n} tickets a lap", { n: K.pay }),
            id === "boat" ? t("船会漂，早点转弯", "Boats drift: turn early") : t("别开进草地，会慢", "Grass slows you down")]);
        }
      }
    };
  }
  game.scene("rc", scene("rc"));
  game.scene("boat", scene("boat"));
})();
