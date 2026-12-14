/* 地板夜市 / Night Market: 打气球, the balloon wall. Seven by four balloons on a board, three with a star.
   The D-pad moves the sight, A fires (on a phone: drag to aim, let go to fire). The sight drifts a little with
   your breath, and every round's gun pulls a few pixels one way: the holes it leaves in the board show which.
   One ticket a balloon, three for a star, two more for three in a row. MIT License. */
(function () {
  var A = NM.ART;
  var COLS = 7, ROWS = 4, BX = 20, BY = 22, DX = 20, DY = 18;
  var balloons, holes, cx, cy, vx, vy, bias, shots, streak, popped, earned, done, recoil, tipT, aimT, touchAim;

  function board() {
    balloons = [];
    var stars = [];
    while (stars.length < 3) { var s = Math.floor(rand(0, COLS * ROWS)); if (stars.indexOf(s) < 0) stars.push(s); }
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var i = r * COLS + c;
      balloons.push({ x: BX + c * DX, y: BY + r * DY + 6, ph: rand(0, 6.28), star: stars.indexOf(i) >= 0, up: 1, tone: (r + c) % 3 === 0 ? MID : PAPER });
    }
    holes = [];
    cx = 80; cy = 56; vx = vy = 0; recoil = 0; aimT = 0; touchAim = false;
    /* this gun pulls: never zero, never more than 3 px, the player learns it from the holes */
    bias = { x: (NM.rnd.next() < 0.5 ? -1 : 1) * Math.round(rand(1, 3)), y: Math.round(rand(-2, 2)) };
    shots = NM.rounds.balloon(); streak = 0; popped = 0; earned = 0; done = false;
  }
  function pos(b) { return { x: b.x, y: b.y + Math.sin(game.time * 1.6 + b.ph) * 0.8 }; }
  function sway() {
    var amp = NM.has("wrist") ? 1.0 : 2.2;
    return { x: Math.sin(game.time * 1.3) * amp + Math.sin(game.time * 3.1) * amp * 0.3, y: Math.cos(game.time * 1.7) * amp * 0.8 };
  }
  function fire() {
    if (shots <= 0 || done) return;
    shots--; recoil = 0.15;
    var w = sway(), hx = cx + w.x + bias.x, hy = cy + w.y + bias.y, hit = null;
    for (var i = 0; i < balloons.length; i++) {
      var b = balloons[i]; if (!b.up) continue;
      var p = pos(b), ex = (hx - p.x) / 5, ey = (hy - p.y) / 6.2;
      if (ex * ex + ey * ey <= 1) { hit = b; break; }
    }
    if (hit) {
      hit.up = 0; popped++; streak++;
      var pay = hit.star ? 3 : 1;
      if (streak % 3 === 0) pay += 2;
      earned += pay;
      sfx("pop"); game.shake(1, 0.08);
      var p0 = pos(hit);
      NM.burst(p0.x, p0.y, 9, hit.tone, 60, 120);
      NM.burst(p0.x, p0.y, 4, INK, 40, 160);
      NM.award(pay, p0.x, p0.y - 6);
      if (streak % 3 === 0) NM.pops.push({ text: t("三连 +2", "3 in a row +2"), x: 80, y: 104, t: 0 });
    } else {
      streak = 0;
      sfx("shot");
      if (hx > 8 && hx < 152 && hy > 16 && hy < 96) holes.push({ x: Math.round(hx), y: Math.round(hy) });
      NM.burst(hx, hy, 3, MID, 20, 60);
    }
    if (shots <= 0 || popped === balloons.length) game.after(1.0, finish);
  }
  async function finish() {
    if (done) return; done = true;
    var msg = popped ? t("打爆 {n} 个，+{t} 票", "{n} popped, +{t} tickets", { n: popped, t: earned }) : t("一个也没打中", "Nothing popped");
    if (await NM.roundOver("balloon", msg, earned)) board();
  }

  function drawBoard(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    g.rect(6, 16, 148, 82, DARK);
    g.dither(6, 16, 148, 82, INK, 1);
    g.frame(5, 15, 150, 84, MID);
    for (var x = 12; x < 154; x += 20) g.rect(x, 16, 1, 82, INK);
    for (var i = 0; i < holes.length; i++) { g.pixel(holes[i].x, holes[i].y, INK); g.pixel(holes[i].x + 1, holes[i].y, PAPER); }
    for (var j = 0; j < balloons.length; j++) {
      var b = balloons[j], p = pos(b);
      if (!b.up) { g.pixel(p.x, p.y + 6, MID); g.rect(p.x - 1, p.y + 2, 3, 1, MID); continue; }
      g.line(Math.round(p.x), Math.round(p.y + 6), Math.round(p.x), Math.round(p.y + 10), MID);
      NM.spriteScaled(g, b.star ? A.balloonStar : A.balloon, Math.round(p.x), Math.round(p.y + 7), 1, b.tone === MID ? null : null);
    }
    /* the counter and the keeper's shelf of pellets */
    g.rect(0, 100, 160, 44, DARK);
    g.rect(0, 100, 160, 2, MID);
    for (var k = 0; k < shots; k++) NM.disc(g, 8 + k * 7, 110, 2, 2, PAPER);
  }
  function drawSight(g) {
    if (done) return;
    var w = sway(), x = Math.round(cx + w.x), y = Math.round(cy + w.y);
    g.rect(x - 6, y, 4, 1, PAPER); g.rect(x + 3, y, 4, 1, PAPER);
    g.rect(x, y - 6, 1, 4, PAPER); g.rect(x, y + 3, 1, 4, PAPER);
    g.pixel(x, y, MID);
  }
  function drawGun(g) {
    /* the air gun on the counter, seen from behind: a long barrel leaning toward the sight, the stock in your hands */
    var bx = 80 + (cx - 80) * 0.3, by = 146 + recoil * 20;
    var ang = Math.atan2(cy - by, cx - bx), len = 40, c = Math.cos(ang), sn = Math.sin(ang);
    for (var k = 0; k <= len; k++) {
      var r = k < 14 ? 4 : 2, x = bx + c * k, y = by + sn * k;
      NM.disc(g, x, y, r, r, INK);
      g.pixel(Math.round(x - sn * (r - 1) * -1), Math.round(y + c * (r - 1) * -1), k < 14 ? DARK : MID);
    }
    g.rect(Math.round(bx + c * len) - 1, Math.round(by + sn * len) - 2, 3, 2, PAPER);   /* the front sight */
    NM.disc(g, bx - c * 2 - 8, by + sn * 2 - 8, 4, 3, MID);                              /* the hands */
    NM.disc(g, bx + c * 18 + 5, by + sn * 18 + 2, 4, 3, MID);
  }

  game.scene("balloon", {
    enter: function () {
      NM.current = "balloon"; NM.bands = null; NM.fxClear(); board();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("剩下的子弹会作废", "The shots left would be lost"));
      tipT = NM.S.tips.balloon ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      recoil = Math.max(0, recoil - dt);
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.balloon = 1; NM.save(); } else return; }
      if (NM.busy || done) return;
      var dx = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      var dy = (game.btn("down") ? 1 : 0) - (game.btn("up") ? 1 : 0);
      if (dx || dy) aimT += dt; else aimT = 0;
      var sp = aimT < 0.2 ? 30 : 70;           /* slow first, so a tap nudges a pixel or two */
      cx = clamp(cx + dx * sp * dt, 8, 152);
      cy = clamp(cy + dy * sp * dt, 18, 96);
      if (game.pressed("a")) fire();
      var p = game.pointer;
      if (NM.worldTap(true)) { touchAim = true; cx = clamp(p.x, 8, 152); cy = clamp(p.y - 14, 18, 96); }
      else if (touchAim && p.released) { touchAim = false; fire(); }
      else if (!p.down) touchAim = false;
    },
    draw: function (g) {
      drawBoard(g);
      drawGun(g);
      drawSight(g);
      NM.fxDraw(g);
      NM.hud(g, t("气球", "Balloons") + (streak >= 2 ? " " + t("连{n}", "x{n}", { n: streak }) : ""));
      if (tipT > 0) {
        NM.tip(g, [t("十字键瞄准，A 开枪", "D-pad aims, A fires"), t("星星气球 3 票", "Star balloons: 3"), t("枪有点偏，看弹孔", "Guns pull: watch holes")]);
      }
    }
  });
})();
