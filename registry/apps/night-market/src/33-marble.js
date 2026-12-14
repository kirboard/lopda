/* 地板夜市 / Night Market: 弹珠台, the marble board. Hold A to pull the spring, let go: the harder the pull, the
   further left the marble comes over the top before it falls through the pins. Left / right give the board a
   knock, twice a marble. Nine slots at the bottom; the narrow one in the middle pays 10. MIT License. */
(function () {
  /* The board stands like a real one: a round rail over the top, a launch lane on the right, the pins inside the
     round and nine slots at the bottom. The marble is one particle under gravity the whole way: the spring gives it
     a speed up the lane, the rail holds it while it is fast enough to press against it, and it leaves the rail where
     gravity wins, so a harder pull carries it further round to the left. */
  var G = 240, BR = 1.5;
  var CX = 80, CY = 86, RB = 62;            /* the rail's centre and the radius the marble's centre runs at */
  var L = 18, Rt = 138, TOP = CY - RB - 2;  /* the field's walls; TOP is the rail's highest line */
  var LANE_X = CX + RB, LANE_IN = Rt + 1.5, LANE_BOT = 122, SLOT_Y = 114, BOT = 128;
  var VMIN = 198, VMAX = 232;               /* the spring: pull 0 to 1 */
  var VALUES = [2, 0, 3, 1, 10, 1, 3, 0, 2];
  /* the slots' edges: the middle one is narrow, the rest share what is left */
  var MIDW = 6, EDGES = [];
  (function () { var w = (Rt - L - MIDW) / 8, x = L; for (var i = 0; i <= 9; i++) { EDGES.push(x); x += i === 4 ? MIDW : w; } })();
  function slotAt(x) { for (var i = 0; i < 9; i++) if (x < EDGES[i + 1]) return i; return 8; }
  var PINS = [];
  (function () {
    for (var r = 0; r < 11; r++) {
      var y = 26 + r * 8, off = r % 2 ? 5 : 0;
      for (var x = L + 5 + off; x < Rt - 3; x += 10) {
        /* only inside the round, with room for a marble to pass the rail */
        if (y < CY && Math.hypot(x - CX, y - CY) > RB - 4) continue;
        PINS.push({ x: x, y: y });
      }
    }
    /* two guard pins and a gate pin over the 10 slot make it hard to reach */
    var c = (L + Rt) / 2;
    PINS.push({ x: c - 6, y: SLOT_Y - 4 }); PINS.push({ x: c + 6, y: SLOT_Y - 4 }); PINS.push({ x: c, y: SLOT_Y - 10 });
  })();

  /* a new marble at the foot of the lane, the spring released at pull p (0-1) */
  function shoot(p) { return { x: LANE_X, y: LANE_BOT, vx: 0, vy: -(VMIN + p * (VMAX - VMIN)), lane: true }; }

  /* one step of the marble; pure so the tests (and tuning) can run it */
  function step(b, dt, rnd) {
    var n = 8, h = dt / n;
    for (var s = 0; s < n; s++) {
      b.vy += G * h;
      b.x += b.vx * h; b.y += b.vy * h;
      if (b.y < CY) {
        /* the rail: the marble can't leave the round; it keeps the speed along the rail and loses the push into it */
        var rx = b.x - CX, ry = b.y - CY, d = Math.hypot(rx, ry);
        if (d > RB) {
          var ux = rx / d, uy = ry / d, vr = b.vx * ux + b.vy * uy;
          b.x = CX + ux * RB; b.y = CY + uy * RB;
          if (vr > 0) { b.vx -= 1.1 * vr * ux; b.vy -= 1.1 * vr * uy; }
          b.vx *= 0.9995; b.vy *= 0.9995;
          b.rail = true;
        } else b.rail = false;
      } else if (b.lane || b.x > Rt) {
        /* the lane: between the inner wall and the rail's straight side */
        b.lane = b.x > Rt;
        if (b.lane) {
          if (b.x > LANE_X) { b.x = LANE_X; b.vx = -Math.abs(b.vx) * 0.2; }
          if (b.y > CY + 4 && b.x < LANE_IN) { b.x = LANE_IN; b.vx = Math.abs(b.vx) * 0.2; }
          if (b.y >= LANE_BOT && b.vy > 0) { b.y = LANE_BOT; b.vy = 0; b.vx = 0; b.back = true; return; }
        }
      }
      if (!b.lane) {
        for (var i = 0; i < PINS.length; i++) {
          var p = PINS[i], dx = b.x - p.x, dy = b.y - p.y, dd = Math.hypot(dx, dy), min = BR + 1;
          if (dd < min && dd > 0.0001) {
            var nx = dx / dd, ny = dy / dd, dot = b.vx * nx + b.vy * ny;
            b.x = p.x + nx * min; b.y = p.y + ny * min;
            if (dot < 0) {
              /* a brass pin gives back about half; the tangent keeps a little less, as the marble scrubs it */
              b.vx -= 1.5 * dot * nx; b.vy -= 1.5 * dot * ny;
              b.vx *= 0.96; b.vy *= 0.96;
              b.vx += (rnd() - 0.5) * 8;
              b.hit = (b.hit || 0) + 1;
            }
          }
        }
        if (b.y >= CY) {
          if (b.x < L + BR) { b.x = L + BR; b.vx = Math.abs(b.vx) * 0.4; }
          if (b.y > CY + 4 && b.x > Rt - BR) { b.x = Rt - BR; b.vx = -Math.abs(b.vx) * 0.4; }
        }
      }
      if (b.y >= SLOT_Y && !b.lane) {
        /* between the slot walls it only falls */
        if (b.slot == null) b.slot = slotAt(b.x);
        var lo = EDGES[b.slot] + BR, hi = EDGES[b.slot + 1] - BR;
        if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; }
        if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; }
        if (b.y > BOT - BR) { b.y = BOT - BR; b.vy = 0; b.vx = 0; b.rest = true; return; }
      }
    }
  }
  NM.marble = { step: step, shoot: shoot, VALUES: VALUES, PINS: PINS, slotAt: slotAt };

  var ball, pull, pulling, left, earned, done, nudges, tipT, wins, flashSlot, knock, kick;

  function setup() {
    ball = null; pull = 0; pulling = false; nudges = 2; knock = 0; kick = 0;
    left = NM.rounds.marble(); earned = 0; done = false; wins = []; flashSlot = -1;
  }
  function value(k) { return VALUES[k] * (k === 4 && NM.ev("lucky") ? 2 : 1); }
  function fire() {
    /* the hand is never quite the same twice */
    var p = clamp(pull + rand(-0.04, 0.04), 0, 1);
    pulling = false; kick = pull; pull = 0; left--; nudges = 2;
    ball = shoot(p);
    sfx("spring");
  }
  function settle() {
    var k = ball.slot, v = value(k);
    wins.push(v); flashSlot = k;
    if (v >= 10) { sfx("jackpot"); game.shake(2, 0.3); NM.burst(ball.x, ball.y - 4, 18, PAPER, 70); }
    else if (v > 0) sfx("catch"); else sfx("nope");
    if (v > 0) { earned += v; NM.award(v, ball.x, ball.y - 10); }
    ball = null;
    game.after(0.6, function () { flashSlot = -1; });
    if (left <= 0) game.after(1.0, finish);
  }
  /* too soft a pull: the marble rolls back down the lane onto the spring, and it is still yours */
  function rolledBack() {
    ball = null; left++;
    NM.pops.push({ text: t("再拉满点", "Pull harder"), x: LANE_X - 22, y: LANE_BOT - 20, t: 0 });
    sfx("nope");
  }
  async function finish() {
    if (done) return; done = true;
    var msg = earned ? t("{n} 颗珠子，+{t} 票", "{n} marbles, +{t} tickets", { n: wins.length, t: earned }) : t("一颗也没进分", "No score this time");
    if (await NM.roundOver("marble", msg, earned)) setup();
  }

  function drawBoard(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    var kx = Math.round(knock * 2), R = RB + 2;
    g.origin(kx, 0);
    /* the face: the round top and the straight sides down to the slots */
    for (var y = TOP; y <= BOT; y++) {
      var half = y < CY ? Math.sqrt(Math.max(0, R * R - (CY - y) * (CY - y))) : R;
      var x0 = Math.ceil(CX - half), x1 = Math.floor(CX + half);
      g.rect(x0, y, x1 - x0 + 1, 1, DARK);
      g.pixel(x0, y, MID); g.pixel(x1, y, MID);
    }
    /* the rail's top edge, smooth all the way round */
    for (var a = 0; a <= 96; a++) {
      var ang = Math.PI * a / 96;
      g.pixel(Math.round(CX + Math.cos(ang) * R), Math.round(CY - Math.sin(ang) * R), MID);
    }
    /* the lane's inner wall */
    g.rect(Rt, CY + 4, 1, BOT - CY - 4, MID);
    for (var i = 0; i < PINS.length; i++) { g.pixel(PINS[i].x, PINS[i].y, PAPER); g.pixel(PINS[i].x, PINS[i].y + 1, MID); }
    for (var k = 0; k <= VALUES.length; k++) g.rect(Math.round(EDGES[k]), SLOT_Y, 1, BOT - SLOT_Y, MID);
    for (var s = 0; s < VALUES.length; s++) {
      var sx = Math.round(EDGES[s]), sw = Math.round(EDGES[s + 1]) - sx;
      if (s === flashSlot && Math.floor(game.time * 12) % 2) g.rect(sx + 1, SLOT_Y, sw - 1, BOT - SLOT_Y, MID);
      if (s === 4) g.dither(sx + 1, SLOT_Y, sw - 1, BOT - SLOT_Y, INK, 1);
    }
    g.rect(CX - R, BOT, 2 * R + 1, 2, MID);
    /* the plunger under the lane: it goes down as you pull and snaps back when you let go */
    var py = LANE_BOT + 3 + Math.round((pulling ? pull : kick) * 8);
    g.rect(LANE_X - 2, py, 5, 2, PAPER);
    g.rect(LANE_X, py + 2, 1, 144 - py, MID);
    g.origin(0, 0);
    /* the slot values under the board */
    for (var v = 0; v < VALUES.length; v++) {
      var val = value(v);
      /* the slots beside the narrow middle one put their number at their outer side, so the three never touch */
      var lx = v === 3 ? EDGES[3] + 3 : v === 5 ? EDGES[6] - 3 : (EDGES[v] + EDGES[v + 1]) / 2;
      g.text(String(val), Math.round(lx) + kx, BOT + 2, { align: "center", color: val >= 10 ? PAPER : val ? MID : DARK });
    }
  }
  function drawBall(g) {
    var kx = Math.round(knock * 2), x, y;
    if (ball) { x = ball.x; y = ball.y; }
    else if (left > 0 && !done) { x = LANE_X; y = LANE_BOT + Math.round(pull * 8); }
    else return;
    g.rect(Math.round(x - 1) + kx, Math.round(y - 1), 3, 3, PAPER);
    g.pixel(Math.round(x - 1) + kx, Math.round(y - 1), MID);
  }
  function drawSide(g) {
    for (var i = 0; i < left - (ball ? 0 : 1); i++) g.rect(4, 120 - i * 6, 3, 3, PAPER);
    NM.gauge(g, 151, 30, 4, 60, pull, null);
    for (var n = 0; n < nudges; n++) g.rect(4, 22 + n * 6, 4, 2, ball ? MID : DARK);
  }

  game.scene("marble", {
    enter: function () {
      NM.current = "marble"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("剩下的珠子会作废", "The marbles left would be lost"));
      tipT = NM.S.tips.marble ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      knock = knock * Math.pow(0.001, dt);
      kick = Math.max(0, kick - dt * 12);
      if (Math.abs(knock) < 0.05) knock = 0;
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.marble = 1; NM.save(); } else return; }
      if (ball) {
        var before = ball.hit || 0;
        /* a knock on the cabinet: the board jumps under the marble, so it feels the opposite push */
        if (nudges > 0 && !ball.lane && (game.pressed("left") || game.pressed("right"))) {
          var d = game.pressed("left") ? -1 : 1;
          ball.vx += d * 35; ball.vy -= 12; nudges--; knock = d; sfx("thud"); game.shake(1, 0.08);
        }
        step(ball, dt, function () { return NM.rnd.next(); });
        if ((ball.hit || 0) > before) sfx("pin");
        if (ball.back) rolledBack();
        else if (ball.rest) settle();
        return;
      }
      if (NM.busy || done || left <= 0) return;
      var touch = NM.worldTap(true);
      if (game.btn("a") || touch) {
        if (!pulling) { pulling = true; pull = 0; }
        var was = pull;
        pull = Math.min(1, pull + dt / 1.3);
        if (Math.floor(was * 8) !== Math.floor(pull * 8)) sfx("charge");
      } else if (pulling) fire();
    },
    draw: function (g) {
      drawBoard(g);
      drawBall(g);
      drawSide(g);
      NM.fxDraw(g);
      NM.hud(g, NM.ev("lucky") ? t("弹珠 中间翻倍", "Marbles: mid 2x") : t("弹珠", "Marbles"));
      if (tipT > 0) {
        NM.tip(g, [t("按住 A 拉弹簧，松手放", "Hold A to pull, let go"), t("拉得越满，绕得越远", "Harder goes further"), t("←→ 拍台子，每颗两次", "L/R: knock, twice")]);
      }
    }
  });
})();
