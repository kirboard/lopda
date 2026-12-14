/* 地板夜市 / Night Market: 小火车, the little train. It runs on a track just inside the market's lower fence, from the
   station at the far end of the lower lane all the way to the other end and back, over the way out to the gate, and
   waits at the station between trips (longer while someone stands at the station's window). Riding is free: you sit in
   the last car, the view follows the train, B gets off on the spot. It stops for anyone standing on the track ahead.
   The motion is pure (NM.trainStep, tested); 20-street.js draws it among the people and keeps the ride. MIT License. */
(function () {
  var LEN = 68, STATION = 934, END = 8, SPEED = 40, WAIT = 12, TURN = 2;
  var RAIL = 340;   /* the front rail: the wheels stand on it */
  NM.TRAIN = { LEN: LEN, STATION: STATION, END: END, RAIL: RAIL };
  NM.newTrain = function () { return { x: STATION, dir: -1, mode: "wait", t: 4, wheel: 0, trips: 0, blocked: 0 }; };
  /* one step: o.hold keeps it at the station, o.block(x0, x1) says someone stands on the track there */
  NM.trainStep = function (tr, dt, o) {
    o = o || {};
    if (tr.mode === "wait" || tr.mode === "turn") {
      tr.t -= dt;
      if (tr.mode === "wait" && o.hold) tr.t = Math.max(tr.t, 0.5);
      if (tr.t <= 0) { tr.dir = tr.mode === "wait" ? -1 : 1; tr.mode = "go"; }
      return;
    }
    var target = tr.dir < 0 ? END : STATION, d = Math.abs(target - tr.x);
    var front = tr.dir < 0 ? tr.x : tr.x + LEN;
    if (o.block && o.block(tr.dir < 0 ? front - 12 : front, tr.dir < 0 ? front : front + 12)) { tr.blocked += dt; return; }
    tr.blocked = 0;
    var v = SPEED * Math.min(1, 0.3 + d / 30), step = Math.min(d, v * dt);
    tr.x += tr.dir * step; tr.wheel += step;
    if (d - step <= 0.01) {
      tr.x = target;
      if (tr.dir < 0) { tr.mode = "turn"; tr.t = TURN; }
      else { tr.mode = "wait"; tr.t = WAIT; tr.trips++; }
    }
  };
  /* where the engine is: at the end the train is going to leave from */
  function engineSide(tr) { return tr.mode === "wait" ? -1 : tr.mode === "turn" ? 1 : tr.dir; }
  /* the middle of the car you ride in: the last one */
  NM.trainSeat = function (tr) { return engineSide(tr) < 0 ? tr.x + LEN - 10 : tr.x + 10; };
  NM.trainRunning = function (tr) { return tr.mode === "go" && !tr.blocked; };
  function wheels(g, x, n, w, spin) {
    for (var i = 0; i < n; i++) {
      var wx = x + 4 + i * ((w - 8) / Math.max(1, n - 1)), wy = RAIL - 3;
      NM.disc(g, Math.round(wx), wy, 3, 3, INK); NM.disc(g, Math.round(wx), wy, 2, 2, DARK);
      var a = spin + i; g.pixel(Math.round(wx + Math.cos(a) * 1.5), Math.round(wy + Math.sin(a) * 1.5), MID);
    }
  }
  /* the engine: a boiler with a chimney in front, a cab behind, a lamp; puffs of smoke while it runs */
  function engine(g, x, f, tr) {
    var nose = f < 0 ? x : x + 24, cab = f < 0 ? x + 15 : x;
    g.rect(x, RAIL - 14, 24, 9, DARK); g.rect(x, RAIL - 14, 24, 1, MID);
    for (var b = 0; b < 3; b++) g.rect(x + 5 + b * 5 + (f < 0 ? 0 : -2), RAIL - 13, 1, 8, INK);
    g.rect(cab, RAIL - 22, 9, 17, MID); g.rect(cab + 2, RAIL - 20, 5, 5, INK); g.rect(cab - 1, RAIL - 23, 11, 2, PAPER);
    var ch = f < 0 ? x + 3 : x + 18;
    g.rect(ch, RAIL - 20, 3, 6, INK); g.rect(ch - 1, RAIL - 21, 5, 2, MID);
    g.rect(f < 0 ? nose - 1 : nose - 1, RAIL - 12, 2, 3, PAPER);   /* the lamp */
    g.rect(f < 0 ? nose - 3 : nose + 1, RAIL - 7, 3, 2, MID);       /* the cow-catcher */
    if (NM.trainRunning(tr)) for (var p = 0; p < 3; p++) {
      var ph = (game.time * 1.5 + p / 3) % 1, px = ch + 1 - f * ph * 10, py = RAIL - 23 - ph * 12;
      NM.disc(g, Math.round(px), Math.round(py), 1 + ph * 3, 1 + ph * 2, ph < 0.5 ? MID : DARK);
    }
    wheels(g, x, 3, 24, -tr.wheel / 3 * f);
  }
  /* an open car with a bench, the rider sitting in it from the waist up */
  function car(g, x, rider, tr, f) {
    if (rider) {   /* sitting: the figure sunk into the car, cut off at its side */
      var fr = NM.walkFrames(NM.me(), 2), spr = fr[0], ax = f < 0 ? spr.w - 1 - fr[0].ax : fr[0].ax;
      rider(RAIL - 10);
      g.sprite(spr, Math.round(x + 10 - ax), RAIL + 6 - spr.h, { flip: f < 0 });
      rider(null);
    }
    g.rect(x, RAIL - 12, 20, 7, MID); g.rect(x, RAIL - 12, 20, 1, PAPER);
    g.rect(x + 2, RAIL - 10, 16, 3, DARK);
    wheels(g, x, 2, 20, -tr.wheel / 3 * f);
  }
  /* the whole train, its feet on the front rail; rider (a function that clips the drawing above a line, null to undo):
     you are in the last car */
  NM.drawTrain = function (g, tr, rider) {
    var f = engineSide(tr), x = Math.round(tr.x);
    if (f < 0) {
      engine(g, x, f, tr);
      g.rect(x + 24, RAIL - 8, 2, 1, INK); g.rect(x + 46, RAIL - 8, 2, 1, INK);
      car(g, x + 26, false, tr, f); car(g, x + 48, rider, tr, f);
    } else {
      car(g, x, rider, tr, f); car(g, x + 22, false, tr, f);
      g.rect(x + 20, RAIL - 8, 2, 1, INK); g.rect(x + 42, RAIL - 8, 2, 1, INK);
      engine(g, x + 44, f, tr);
    }
  };
  /* the track along the bottom of the market: two rails seen from above, the sleepers under them */
  NM.drawTrack = function (g, x0, x1) {
    for (var x = x0 - (x0 % 8); x < x1; x += 8) g.rect(x, RAIL - 6, 3, 8, DARK);
    g.rect(x0, RAIL - 5, x1 - x0, 1, MID);
    g.rect(x0, RAIL, x1 - x0, 1, MID);
  };
})();
