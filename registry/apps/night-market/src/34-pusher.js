/* 地板夜市 / Night Market: 推币机, the coin pusher. Seen from the front and above: a chute slides along the back wall,
   A drops a token, and the shelf behind the floor slides back and forth, pushing the pile forward. A token pushed
   off the front lip pays a ticket (the one silver token pays SILVER); off the sides past the walls it is lost.
   The pile stays all night: what one round leaves at the lip, the next round can push off. MIT License. */
(function () {
  /* the floor in its own units: x 0 to W across, y 0 at the back wall to FRONT at the lip */
  var W = 100, FRONT = 100, TR = 5, SIDE = 70;   /* token radius; the walls stop at SIDE, the corners are open */
  var P0 = 8, PA = 18, PER = 2.4;                 /* the shelf's front runs P0 to P0 + PA, there and back in PER s */
  var SILVER = 8, LAND = 0.28;                    /* the silver token's pay; a dropped token's fall, in seconds */
  var X0 = 20, KX = 1.2, Y0 = HUD + 16, KY = 0.8; /* floor to screen */
  function scx(x) { return X0 + x * KX; }
  function scy(y) { return Y0 + y * KY; }
  function shelf(t) { return P0 + PA * (0.5 - 0.5 * Math.cos(t / PER * Math.PI * 2)); }

  /* tonight's pile: a bed of tokens up to the lip, a few holes in it, one of them silver; pure so the tests can run it */
  function pile(seed) {
    var r = LoGame.rng(seed), toks = [];
    for (var y = 32, row = 0; y < 99; y += TR * 1.74, row++) {
      for (var x = TR + (row % 2 ? TR : 0); x <= W - TR; x += TR * 2) {
        if (r.next() < (y > 88 ? 0.35 : 0.12)) continue;
        toks.push({ x: x + (r.next() - 0.5) * 1.6, y: y + (r.next() - 0.5) * 1.6, v: 1 });
      }
    }
    var mid = toks.filter(function (k) { return k.y > 56 && k.y < 80; });
    (mid.length ? mid : toks)[Math.floor(r.next() * (mid.length || toks.length))].v = SILVER;
    var st = { t: 0, p: shelf(0), toks: toks };
    for (var i = 0; i < 30; i++) relax(st);
    /* the machine has been running since the market opened: what earlier players dropped is in the pile, packed up
       to the lip, so the first round already pays like the rest */
    for (var w = 0; w < 18; w++) {
      drop(st, TR + r.next() * (W - TR * 2));
      for (var k = 0; k < 40; k++) step(st, 1 / 60);
    }
    st.t = 0; st.p = shelf(0);
    return st;
  }
  /* push overlapping tokens apart; one held against the shelf can't move back, so its neighbour takes the push */
  function relax(st) {
    var toks = st.toks, n = toks.length, D = TR * 2, back = st.p + TR;
    for (var it = 0; it < 6; it++) {
      for (var i = 0; i < n; i++) {
        var a = toks[i];
        for (var j = i + 1; j < n; j++) {
          var b = toks[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= D * D) continue;
          var d = Math.sqrt(d2) || 0.01, o = (D - d) / d;
          if (d2 < 0.0001) { dx = 0; dy = 1; o = D; }
          var pa = a.y <= back + 0.01 ? 0 : 0.5, pb = b.y <= back + 0.01 ? 0 : 0.5;
          if (!pa && !pb) { pa = pb = 0.5; } else if (!pa) pb = 1; else if (!pb) pa = 1;
          a.x -= dx * o * pa; a.y -= dy * o * pa;
          b.x += dx * o * pb; b.y += dy * o * pb;
        }
      }
      for (var k = 0; k < n; k++) {
        var c = toks[k];
        if (c.y < back) c.y = back;
        if (c.y < SIDE) c.x = clamp(c.x, TR, W - TR);
      }
    }
  }
  /* one tick: the shelf moves, the pile gives way, and whatever passed an edge falls.
     Returns {front: [tokens off the lip], side: [tokens off the sides]} */
  function step(st, dt) {
    st.t += dt;
    var np = shelf(st.t), out = { front: [], side: [] };
    if (np > st.p) for (var i = 0; i < st.toks.length; i++) if (st.toks[i].y < np + TR) st.toks[i].y = np + TR;
    st.p = np;
    relax(st);
    for (var k = st.toks.length - 1; k >= 0; k--) {
      var c = st.toks[k];
      if (c.y > FRONT + TR * 0.2) out.front.push(st.toks.splice(k, 1)[0]);
      else if (c.y >= SIDE && (c.x < -TR * 0.2 || c.x > W + TR * 0.2)) out.side.push(st.toks.splice(k, 1)[0]);
    }
    return out;
  }
  /* a dropped token lands just in front of the shelf, under the chute */
  function drop(st, x) { st.toks.push({ x: clamp(x, TR, W - TR), y: st.p + TR + 0.5, v: 1 }); }
  NM.pusher = { pile: pile, step: step, drop: drop, shelf: shelf, W: W, FRONT: FRONT, TR: TR, SIDE: SIDE, SILVER: SILVER };

  var st, left, fall, earned, fell, lost, quiet, done, tipT, cool, chute, tray;

  function setup() {
    /* the same pile all night: a new night lays a new one */
    if (!NM.pile || NM.pile.night !== NM.S.night) NM.pile = { night: NM.S.night, st: pile(NM.S.night * 6007 + 41) };
    st = NM.pile.st;
    left = NM.rounds.pusher(); fall = []; tray = []; earned = 0; fell = 0; lost = 0; quiet = 0; done = false; cool = 0; chute = 0;
  }
  function chuteX() { return W / 2 + (W / 2 - TR) * Math.sin(chute * 1.5); }
  function dropOne() {
    left--; cool = 0.3; quiet = 0;
    fall.push({ x: chuteX(), t: 0 });
    sfx("drop");
  }
  function spilled(out) {
    for (var i = 0; i < out.front.length; i++) {
      var c = out.front[i], pay = c.v;
      fell++; earned += pay; quiet = 0;
      tray.push({ x: scx(c.x), y: scy(FRONT), vy: 20, t: 0, v: c.v });
      if (pay >= SILVER) { sfx("jackpot"); game.shake(2, 0.25); NM.burst(scx(c.x), scy(FRONT) - 4, 16, PAPER, 60); }
      else sfx("spill");
      NM.award(pay, scx(c.x), scy(FRONT) - 8);
    }
    for (var j = 0; j < out.side.length; j++) {
      lost++; quiet = 0;
      tray.push({ x: scx(clamp(out.side[j].x, -6, W + 6)), y: scy(out.side[j].y), vy: 30, t: 0, v: 0 });
      sfx("thud");
    }
    /* the night's silver one has gone: a new one turns up in the pile, somewhere it takes a while to reach */
    if (out.front.some(function (c) { return c.v >= SILVER; }) || out.side.some(function (c) { return c.v >= SILVER; })) {
      var back = st.toks.filter(function (c) { return c.y < 60; });
      if (back.length) back[Math.floor(NM.rnd.next() * back.length)].v = SILVER;
    }
  }
  async function finish() {
    if (done) return; done = true;
    var msg = fell ? t("推下 {n} 个，+{t} 票", "{n} pushed off, +{t} tickets", { n: fell, t: earned }) : t("一个也没推下来", "Nothing fell this time");
    if (await NM.roundOver("pusher", msg, earned)) setup();
  }

  function token(g, x, y, v) {
    var cx = scx(x), cy = scy(y);
    NM.disc(g, cx, cy + 1, TR * KX, TR * KY * 0.9, INK);
    NM.disc(g, cx, cy, TR * KX, TR * KY * 0.9, v >= SILVER ? DARK : PAPER);
    if (v >= SILVER) { NM.ellipse(g, cx, cy, TR * KX - 1, TR * KY * 0.9 - 1, MID); if (Math.floor(game.time * 3) % 3) g.rect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 1, PAPER); }
    else g.rect(Math.round(cx) - 2, Math.round(cy), 4, 1, MID);
  }
  function drawCabinet(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    /* the floor, its walls as far as SIDE, then the open corners */
    g.rect(scx(0), scy(0), W * KX, FRONT * KY, DARK);
    for (var y = 6; y < FRONT; y += 12) g.rect(scx(0), Math.round(scy(y)), W * KX, 1, INK);
    g.rect(scx(0) - 4, HUD + 2, 4, scy(SIDE) - HUD - 2, MID);
    g.rect(scx(W), HUD + 2, 4, scy(SIDE) - HUD - 2, MID);
    /* the back wall and the chute running along it */
    g.rect(scx(0) - 4, HUD + 2, W * KX + 8, Y0 - HUD - 2, MID);
    g.rect(scx(0), HUD + 5, W * KX, 1, INK);
    if (left > 0 && !done) {
      var cx = Math.round(scx(chuteX()));
      g.rect(cx - 5, HUD + 2, 10, 7, cool > 0 ? DARK : PAPER);
      g.rect(cx - 3, HUD + 9, 6, 2, INK);
    }
    /* the shelf, sliding: its top stripes and its front face */
    var py = Math.round(scy(st.p));
    g.rect(scx(0), Y0, W * KX, py - Y0, MID);
    for (var sx = 0; sx < W * KX; sx += 8) g.rect(scx(0) + sx, Y0, 4, py - Y0, DARK);
    g.rect(scx(0), py - 2, W * KX, 2, PAPER);
    /* the lip and the tray under it */
    g.rect(scx(0), Math.round(scy(FRONT)) + 1, W * KX, 2, PAPER);
    g.rect(0, 126, 160, 18, DARK);
    g.rect(0, 126, 160, 1, MID);
  }
  function drawSide(g) {
    for (var i = 0; i < left; i++) NM.disc(g, 8 + i * 9, 136, 3, 2, PAPER);
  }

  game.scene("pusher", {
    enter: function () {
      NM.current = "pusher"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("剩下的筹码会作废", "The tokens left would be lost"));
      tipT = NM.S.tips.pusher ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      for (var k = tray.length - 1; k >= 0; k--) { var q = tray[k]; q.t += dt; q.vy += 200 * dt; q.y += q.vy * dt; if (q.t > 0.5) tray.splice(k, 1); }
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.pusher = 1; NM.save(); } else return; }
      chute += dt; cool = Math.max(0, cool - dt); quiet += dt;
      for (var i = fall.length - 1; i >= 0; i--) {
        fall[i].t += dt;
        if (fall[i].t >= LAND) { drop(st, fall[i].x); fall.splice(i, 1); sfx("plink"); }
      }
      spilled(step(st, dt));
      if (done || NM.busy) return;
      /* the round ends once the last token is in and the pile has gone quiet for a moment */
      if (left <= 0 && !fall.length) { if (quiet > 3) finish(); return; }
      if (left > 0 && cool <= 0 && (game.pressed("a") || NM.worldTap(false))) dropOne();
    },
    draw: function (g) {
      drawCabinet(g);
      var list = st.toks.slice().sort(function (a, b) { return a.y - b.y; });
      for (var i = 0; i < list.length; i++) token(g, list[i].x, list[i].y, list[i].v);
      for (var f = 0; f < fall.length; f++) {
        var k = fall[f].t / LAND, y = HUD + 9 + (scy(st.p + TR) - HUD - 9) * k * k;
        NM.disc(g, scx(fall[f].x), y, 4, 2 + k, PAPER);
      }
      for (var q = 0; q < tray.length; q++) NM.disc(g, tray[q].x, tray[q].y, 4, 2, tray[q].v >= SILVER ? MID : tray[q].v ? PAPER : DARK);
      drawSide(g);
      if (fell || lost) g.text(t("推下 {n}", "Off {n}", { n: fell }), 156, 131, { align: "right", color: PAPER });
      NM.fxDraw(g);
      NM.hud(g, t("推币机", "Pusher"));
      if (tipT > 0) {
        NM.tip(g, [t("A 投一个筹码，看准滑槽", "A: drop a token from the chute"), t("推下前沿的得票，银的 8 票", "Off the front pays, silver pays 8"),
          t("没推下的留到下一局", "The pile stays all night")]);
      }
    }
  });
})();
