/* 地板夜市 / Night Market: 小火车, the little train. It goes round the whole market on one loop of track (owner,
   2026-12-15): from its station at the gate's left post along the bottom, inside the fence, up the left side, along the
   top behind the backyard, down the right side and back along the bottom to the station. Its keeper stands at the
   left post and asks you in; the train waits there between laps (longer while you stand with the keeper). Riding is
   free: you sit in the last car and the view follows the train; passers-by ride too, up to three a lap (20-street.js); B gets off on the bottom stretch (onto the lower
   aisle) or the top one (into the backyard). It stops for anyone standing on the track ahead.
   The motion is pure (NM.trainStep, tested); 20-street.js draws it among the people and keeps the ride. MIT License. */
(function () {
  var XL = -12, XR = 1028, RT = -72, RB = 340, STOP = 140;   /* the loop's corners; STOP: the engine's nose at the station */
  var LEN = 68, SPEED = 46, WAIT = 12;
  var SEGS = [], LAP = 0;
  function seg(x, y, dx, dy, len) { SEGS.push({ x: x, y: y, dx: dx, dy: dy, len: len, s: LAP }); LAP += len; }
  seg(STOP, RB, -1, 0, STOP - XL);
  seg(XL, RB, 0, -1, RB - RT);
  seg(XL, RT, 1, 0, XR - XL);
  seg(XR, RT, 0, 1, RB - RT);
  seg(XR, RB, -1, 0, XR - STOP);
  NM.TRAIN = { LEN: LEN, LAP: LAP, STOP: STOP, XL: XL, XR: XR, RT: RT, RB: RB, RAIL: RB };
  /* the point s along the loop (0 = the engine's nose at the station) and which way the track runs there */
  NM.trainAt = function (s) {
    s = ((s % LAP) + LAP) % LAP;
    for (var i = SEGS.length - 1; i >= 0; i--) if (s >= SEGS[i].s) {
      var g = SEGS[i], k = s - g.s;
      return { x: g.x + g.dx * k, y: g.y + g.dy * k, dx: g.dx, dy: g.dy };
    }
    return null;
  };
  NM.newTrain = function () { return { s: 0, mode: "wait", t: 4, wheel: 0, trips: 0, blocked: 0 }; };
  /* one step: o.hold keeps it at the station, o.block(tr) says someone stands on the track just ahead */
  NM.trainStep = function (tr, dt, o) {
    o = o || {};
    if (tr.mode === "wait") {
      tr.t -= dt;
      if (o.hold) tr.t = Math.max(tr.t, 0.5);
      if (tr.t <= 0) tr.mode = "go";
      return;
    }
    if (o.block && o.block(tr)) { tr.blocked += dt; return; }
    tr.blocked = 0;
    var d = LAP - tr.s, v = SPEED * Math.min(1, 0.3 + d / 30, 0.3 + tr.s / 20), step = Math.min(d, v * dt);
    tr.s += step; tr.wheel += step;
    if (d - step <= 0.01) { tr.s = 0; tr.mode = "wait"; tr.t = WAIT; tr.trips++; }
  };
  /* the engine and two cars, each with its middle on the loop: the last car is yours when you ride */
  NM.trainPieces = function (tr) {
    return [{ car: false, half: 12, c: tr.s - 12 }, { car: true, half: 10, c: tr.s - 36 }, { car: true, half: 10, c: tr.s - 58, last: true }]
      .map(function (pc) { pc.at = NM.trainAt(pc.c); return pc; });
  };
  NM.trainSeat = function (tr) { return NM.trainAt(tr.s - 58); };
  NM.trainRunning = function (tr) { return tr.mode === "go" && !tr.blocked; };
  /* is the spot (someone's feet) under the train? */
  NM.trainCovers = function (tr, x, y) {
    var ps = NM.trainPieces(tr);
    for (var i = 0; i < ps.length; i++) {
      var a = ps[i].at, h = ps[i].half + 3;
      if (a.dy === 0 ? Math.abs(x - a.x) <= h && y > a.y - 6 && y < a.y + 8 : Math.abs(x - a.x) < 8 && Math.abs(y - a.y) <= h) return true;
    }
    return false;
  };
  /* is the spot just ahead of the engine, where it would run someone over? */
  NM.trainAhead = function (tr, x, y) {
    var f = NM.trainAt(tr.s);
    if (f.dy === 0) { var al = (x - f.x) * f.dx; return y > f.y - 6 && y < f.y + 8 && al >= -2 && al <= 14; }
    var av = (y - f.y) * f.dy; return Math.abs(x - f.x) < 8 && av >= -2 && av <= 18;
  };

  /* ---- drawing: along the top and the bottom the train is seen from the side, up and down the sides from above ---- */
  function wheels(g, x, n, w, spin, R) {
    for (var i = 0; i < n; i++) {
      var wx = x + 4 + i * ((w - 8) / Math.max(1, n - 1)), wy = R - 3;
      NM.disc(g, Math.round(wx), wy, 3, 3, INK); NM.disc(g, Math.round(wx), wy, 2, 2, DARK);
      var a = spin + i; g.pixel(Math.round(wx + Math.cos(a) * 1.5), Math.round(wy + Math.sin(a) * 1.5), MID);
    }
  }
  function smoke(g, x, y, dx, dy) {
    for (var p = 0; p < 3; p++) {
      var ph = (game.time * 1.5 + p / 3) % 1, px = x - dx * ph * 10, py = y - ph * 12 - dy * ph * 4;
      NM.disc(g, Math.round(px), Math.round(py), 1 + ph * 3, 1 + ph * 2, ph < 0.5 ? MID : DARK);
    }
  }
  /* the engine from the side: a boiler with a chimney in front, a cab behind, a lamp */
  function engine(g, x, f, tr, R) {
    var nose = f < 0 ? x : x + 24, cab = f < 0 ? x + 15 : x;
    g.rect(x, R - 14, 24, 9, DARK); g.rect(x, R - 14, 24, 1, MID);
    for (var b = 0; b < 3; b++) g.rect(x + 5 + b * 5 + (f < 0 ? 0 : -2), R - 13, 1, 8, INK);
    g.rect(cab, R - 22, 9, 17, MID); g.rect(cab + 2, R - 20, 5, 5, INK); g.rect(cab - 1, R - 23, 11, 2, PAPER);
    var ch = f < 0 ? x + 3 : x + 18;
    g.rect(ch, R - 20, 3, 6, INK); g.rect(ch - 1, R - 21, 5, 2, MID);
    g.rect(nose - 1, R - 12, 2, 3, PAPER);                     /* the lamp */
    g.rect(f < 0 ? nose - 3 : nose + 1, R - 7, 3, 2, MID);      /* the cow-catcher */
    if (NM.trainRunning(tr)) smoke(g, ch + 1, R - 23, f, 0);
    wheels(g, x, 3, 24, -tr.wheel / 3 * f, R);
  }
  /* an open car with a bench, its riders (one or two, who to draw) sitting in it from the waist up; clip(y) hides what
     is below the car's side, clip(null) undoes it */
  function car(g, x, ppl, clip, tr, f, R) {
    if (ppl && ppl.length && clip) {
      clip(R - 10);
      for (var i = 0; i < ppl.length; i++) {
        var fr = NM.walkFrames(ppl[i], 2), spr = fr[0], ax = f < 0 ? spr.w - 1 - fr[0].ax : fr[0].ax;
        var sx = ppl.length > 1 ? x + 5 + i * 10 : x + 10;
        g.sprite(spr, Math.round(sx - ax), R + 6 - spr.h, { flip: f < 0 });
      }
      clip(null);
    }
    g.rect(x, R - 12, 20, 7, MID); g.rect(x, R - 12, 20, 1, PAPER);
    g.rect(x + 2, R - 10, 16, 3, DARK);
    wheels(g, x, 2, 20, -tr.wheel / 3 * f, R);
  }
  /* up or down a side: the engine's roof and chimney, a car's bench, seen from above */
  function engineTop(g, x, y, dy, tr) {
    var nose = y + dy * 12, cab = y - dy * 7;
    g.rect(x - 5, y - 12, 11, 24, DARK); g.rect(x - 5, y - 12, 1, 24, MID); g.rect(x + 5, y - 12, 1, 24, MID);
    g.rect(x - 5, cab - 5, 11, 10, MID); g.rect(x - 4, cab - 4, 9, 1, PAPER);
    NM.disc(g, x, nose - dy * 5, 2, 2, INK);                    /* the chimney */
    g.rect(x - 1, nose - (dy < 0 ? 0 : 1), 3, 2, PAPER);       /* the lamp */
    if (NM.trainRunning(tr)) smoke(g, x, nose - dy * 5, 0, dy);
  }
  function carTop(g, x, y, ppl, clip, dy) {
    g.rect(x - 5, y - 10, 11, 20, MID); g.rect(x - 3, y - 8, 7, 16, DARK); g.rect(x - 3, y, 7, 2, MID);
    if (!ppl || !ppl.length || !clip) return;
    var seats = ppl.length > 1 ? [y - 3, y + 5] : [y + 4];
    for (var i = 0; i < ppl.length; i++) {
      var spr = NM.walkFrames(ppl[i], dy < 0 ? 1 : 0)[0], sy = seats[i];
      clip(sy);
      g.sprite(spr, Math.round(x - spr.ax), sy + 14 - spr.h);
      clip(null);
    }
  }
  /* one piece where it stands; ppl: who sits in it (a car only), clip: a function that clips the drawing above a line,
     null to undo */
  NM.drawTrainPiece = function (g, tr, pc, clip, ppl) {
    var a = pc.at, f = a.dx;
    if (a.dy === 0) {
      var x = Math.round(a.x) - pc.half;
      if (pc.car) car(g, x, ppl, clip, tr, f, a.y); else engine(g, x, f, tr, a.y);
    } else if (pc.car) carTop(g, a.x, Math.round(a.y), ppl, clip, a.dy);
    else engineTop(g, a.x, Math.round(a.y), a.dy, tr);
  };
  /* the loop of track: two rails and the sleepers under them, drawn where the view is */
  NM.drawTrack = function (g, x0, y0, x1, y1) {
    var R = [RT, RB];
    for (var i = 0; i < 2; i++) {
      var y = R[i], a = Math.max(x0, XL - 5), b = Math.min(x1, XR + 6);
      if (y + 4 < y0 || y - 8 > y1 || b <= a) continue;
      for (var x = a - (((a % 8) + 8) % 8); x < b; x += 8) g.rect(x, y - 6, 3, 8, DARK);
      g.rect(a, y - 5, b - a, 1, MID); g.rect(a, y, b - a, 1, MID);
    }
    var X = [XL, XR];
    for (var j = 0; j < 2; j++) {
      var xx = X[j], c = Math.max(y0, RT - 5), d = Math.min(y1, RB + 1);
      if (xx + 6 < x0 || xx - 6 > x1 || d <= c) continue;
      for (var yy = c - (((c % 6) + 6) % 6); yy < d; yy += 6) g.rect(xx - 5, yy, 11, 2, DARK);
      g.rect(xx - 3, c, 1, d - c, MID); g.rect(xx + 3, c, 1, d - c, MID);
    }
  };
})();
