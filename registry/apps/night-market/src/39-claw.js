/* 地板夜市 / Night Market: 抓娃娃, the claw machine (owner, 2026-12-15), in the upper lane's last empty spot. One coin,
   two goes. Left and right move the claw along its rail, A drops it (or drag a finger, let go to drop); after 15 s it
   drops by itself. The claw goes down until it meets a toy or the floor, closes, rises and carries what it holds to
   the chute on the left. Like a real one it is set to pay out now and then (owner, 2026-12-15): the claw swings on its
   cable when it moves and stops, so it comes down a little off where you aimed; most goes it closes weakly and the toy
   slips, on the way up or on the way over, and lands where it falls (over the chute, that counts); some goes it closes
   hard, and then a toy gripped in the middle holds. After PITY goes in a row with nothing won, the next go is a hard
   one, and a toy gripped right in the middle always holds: the machine remembers, across nights (save.clawMiss). Six soft toys; what you win goes on the prize
   shelf at home, on a page of its own, and can be squeezed there (45-toys.js). MIT License. */
NM.PLUSH = [
  { id: "p_duck", zh: "小黄鸭", en: "Duck" },
  { id: "p_rabbit", zh: "兔子", en: "Rabbit" },
  { id: "p_panda", zh: "熊猫", en: "Panda" },
  { id: "p_chick", zh: "小鸡", en: "Chick" },
  { id: "p_pig", zh: "小猪", en: "Piglet" },
  { id: "p_whale", zh: "鲸鱼", en: "Whale" }
];
(function () {
  var art = LoGame.sprites({
    p_duck: ["....0000....", "...033330...", "...030330...", "...0333311..", "...033330...", "....0330....",
      "..00333300..", ".0333333330.", "03333333330.", "03322223330.", ".033333330..", "..0000000..."],
    p_rabbit: ["..00....00..", ".0330..0330.", ".0320..0230.", ".0320..0230.", "..03000030..", ".0333333330.",
      ".0303333030.", ".0333113330.", ".0333333330.", "..03333330..", ".0333003330.", ".0000..0000."],
    p_panda: [".00......00.", "011000000110", ".0333333330.", "033113311330", "031013310130", "033113311330",
      "033330033330", ".0333333330.", "..01111110..", ".0110330110.", ".0110330110.", "..000..000.."],
    p_chick: ["............", ".....00.....", "....0330....", "...033330...", "..03303330..", "..033333110.",
      ".0333333330.", "032233333330", "032223333330", ".0333333330.", "..00010100..", "....01.01..."],
    p_pig: ["............", ".00......00.", ".0200000020.", "022222222220", "022022220220", "022233332220",
      "022231132220", "022233332220", ".0222222220.", ".0222222220.", "..02200220..", "..000..000.."],
    p_whale: ["....0.0.....", ".....0......", "...00000....", "..0111110.00", ".01111111010", "013111111110",
      "011111111110", "033311111110", ".0333333310.", "..00000000..", "............", "............"]
  });
  for (var k in art) NM.ART[k] = art[k];
})();
NM.plushOf = function (id) { for (var i = 0; i < NM.PLUSH.length; i++) if (NM.PLUSH[i].id === id) return NM.PLUSH[i]; return null; };
NM.CLAW = { FLOOR: 96, CHUTE: 31, HOME: 19, RAIL: 22, TIME: 15, W: 12, HARD: 0.25, WEAK: 0.08, PITY: 6 };
/* the chance a toy gripped dx pixels off the claw's middle stays in it all the way to the chute, when it closes hard */
NM.clawHold = function (dx) { var s = Math.max(0, 1 - Math.abs(dx) / 8); return 0.15 + 0.6 * s; };
/* one go's grip: hard or weak (r is a number in [0, 1)), after miss goes in a row with nothing won;
   returns the chance the toy stays in */
NM.clawGrip = function (dx, miss, r) {
  var C = NM.CLAW, pity = miss >= C.PITY;
  if (!pity && r >= C.HARD) return C.WEAK;
  return pity && Math.abs(dx) <= 3 ? 1 : NM.clawHold(dx);
};
/* where a toy dropped at x comes to rest: on the floor, or on top of the toys under it */
NM.clawLand = function (toys, x, skip) {
  var y = NM.CLAW.FLOOR;
  for (var i = 0; i < toys.length; i++) {
    var o = toys[i];
    if (o === skip || o.gone || o.held || o.fall) continue;
    if (Math.abs(o.x - x) < NM.CLAW.W - 2 && o.y - NM.CLAW.W < y) y = o.y - NM.CLAW.W;
  }
  return y;
};
/* a new heap: a row of eight on the floor and a few on top, kinds at random */
NM.clawHeap = function (rnd) {
  var toys = [], P = NM.PLUSH;
  function kind() { return P[Math.floor(rnd.next() * P.length)].id; }
  for (var i = 0; i < 8; i++) toys.push({ k: kind(), x: 41 + i * 14 + Math.round(rnd.next() * 2), y: NM.CLAW.FLOOR });
  for (var j = 0; j < 3; j++) {
    var x = 48 + Math.round(rnd.next() * 84), t = { k: kind(), x: x };
    t.y = NM.clawLand(toys, x); toys.push(t);
  }
  return toys;
};
/* the toy the claw meets coming down at x: the highest one under it */
NM.clawUnder = function (toys, x) {
  var best = null;
  for (var i = 0; i < toys.length; i++) {
    var o = toys[i];
    if (o.gone || o.held || o.fall || Math.abs(o.x - x) > 7) continue;
    if (!best || o.y < best.y) best = o;
  }
  return best;
};

(function () {
  var A = NM.ART, C = NM.CLAW;
  var toys, cx, L, open, mode, held, tries, won, timer, tipT, touch, plan, carry0, earned, sw, sv, lastV, goWon;

  function setup() {
    toys = NM.clawHeap(NM.rnd);
    tries = NM.rounds.claw(); won = []; earned = 0;
    reset();
  }
  function reset() { cx = C.HOME; L = 0; open = 1; mode = "move"; held = null; timer = C.TIME; touch = false; plan = null; sw = 0; sv = 0; lastV = 0; goWon = false; }
  /* how far the swinging head is off the carriage: more on a long cable */
  function off() { return sw * (0.4 + 0.6 * Math.min(1, L / 60)); }
  function headX() { return cx + off(); }
  function swing(dt) {
    var v = dt > 0 ? (cx - (swing.x == null ? cx : swing.x)) / dt : 0; swing.x = cx;
    sv -= 0.2 * (v - lastV); lastV = v;              /* starting or stopping kicks it */
    sv += (-9 * sw - 0.8 * sv) * dt; sw = clamp(sw + sv * dt, -6, 6);
  }
  function bottom() { return C.RAIL + 6 + L + 8; }   /* the tips of the claw */
  function drop() { if (mode !== "move") return; mode = "down"; tries--; sv += (NM.rnd.next() - 0.5) * 6; sfx("whoosh"); }
  function land(o) {
    o.held = false;
    if (o.x <= C.CHUTE) { o.fall = { vy: 0, to: 130 }; return; }
    o.fall = { vy: 0, to: NM.clawLand(toys, o.x, o) };
  }
  function slip() { if (!held) return; sfx("drop"); land(held); held = null; }
  async function finish() {
    var names = won.map(function (id) { return T(NM.plushOf(id)); });
    var msg = won.length ? t("抓到{n}！", "Got: {n}!", { n: names.join(t("、", ", ")) }) : t("一个也没抓到", "Nothing this time");
    if (await NM.roundOver("claw", msg, won.length)) setup();
  }
  function next() {
    var S = NM.S; S.clawMiss = goWon ? 0 : (S.clawMiss || 0) + 1; NM.save();
    if (tries > 0) { reset(); return; }
    mode = "over"; game.after(0.8, finish);
  }

  function update(dt) {
    /* toys falling: back onto the heap, or down the chute */
    for (var i = 0; i < toys.length; i++) {
      var o = toys[i];
      if (!o.fall) continue;
      o.fall.vy += 400 * dt; o.y += o.fall.vy * dt;
      if (o.y >= o.fall.to) {
        if (o.fall.to >= 130) { o.gone = true; o.fall = null; caught(o); }
        else { o.y = o.fall.to; o.fall = null; sfx("thud"); }
      }
    }
    if (mode === "move") {
      timer -= dt;
      var d = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      cx = clamp(cx + d * 46 * dt, 14, 146);
      var p = game.pointer;
      if (NM.worldTap(true) && p.y < 100) { touch = true; cx += clamp(p.x - cx, -46 * dt, 46 * dt); cx = clamp(cx, 14, 146); }
      else if (touch && p.released) { touch = false; drop(); }
      else if (!p.down) touch = false;
      if (game.pressed("a") || timer <= 0) drop();
    } else if (mode === "down") {
      L += 55 * dt;
      var under = NM.clawUnder(toys, headX()), stop = under ? under.y - C.W + 4 : C.FLOOR;
      if (bottom() >= stop) { mode = "grab"; plan = { t: 0, toy: under }; sfx("crank"); }
    } else if (mode === "grab") {
      plan.t += dt; open = Math.max(0, 1 - plan.t / 0.4);
      if (plan.t >= 0.5) {
        var o2 = plan.toy;
        var hx = headX();
        if (o2 && Math.abs(o2.x - hx) <= 7) {
          held = o2; o2.held = true; o2.dx = o2.x - hx;
          /* decided now: it holds, or it slips somewhere between here and the chute (a weak grip lets go sooner) */
          var r = NM.rnd.next(), hold = NM.clawGrip(o2.dx, NM.S.clawMiss || 0, r);
          plan.slip = NM.rnd.next() < hold ? -1 : r >= C.HARD ? 0.05 + NM.rnd.next() * 0.8 : 0.1 + NM.rnd.next() * 1.3;
        } else plan.slip = -1;
        plan.L0 = L; mode = "up";
      }
    } else if (mode === "up") {
      L = Math.max(0, L - 40 * dt);
      if (held && plan.slip >= 0 && plan.slip < 1 && L <= plan.L0 * (1 - plan.slip)) slip();
      if (L <= 0) { mode = "carry"; carry0 = cx; }
    } else if (mode === "carry") {
      cx = Math.max(C.HOME, cx - 46 * dt);
      var done = carry0 > C.HOME ? (carry0 - cx) / (carry0 - C.HOME) : 1;
      if (held && plan.slip >= 1 && done >= plan.slip - 1) slip();
      if (cx <= C.HOME) { mode = "open"; plan.t = 0; }
    } else if (mode === "open") {
      plan.t += dt; open = Math.min(1, plan.t / 0.3);
      if (held && plan.t > 0.15) { sfx("drop"); land(held); held = null; }
      if (plan.t >= 0.9 && !toys.some(function (o) { return o.fall; })) next();
    }
    if (mode === "move" || mode === "carry" || mode === "down" || mode === "up") swing(dt);
    if (held) { held.x = headX() + held.dx * 0.5; held.y = bottom() + C.W - 4; }
  }
  function caught(o) {
    var S = NM.S, first = !S.plush[o.k];
    S.plush[o.k] = (S.plush[o.k] || 0) + 1; NM.save();
    won.push(o.k); earned++; goWon = true;
    sfx("ringed"); game.flash(0.06);
    NM.burst(19, 104, 12, PAPER, 60);
    NM.pops.push({ text: first ? t("新的！", "New!") : T(NM.plushOf(o.k)), x: 40, y: 104, t: 0 });
  }

  function drawToy(g, o) {
    var y = Math.round(o.y), x = Math.round(o.x);
    if (o.gone) return;
    g.sprite(A[o.k], x - 6, y - C.W, { flip: (o.x * 7) % 2 > 1 });
  }
  function drawClaw(g) {
    var c = Math.round(cx), x = Math.round(headX()), top = C.RAIL + 6 + Math.round(L);
    g.rect(c - 5, C.RAIL - 4, 11, 4, MID); g.rect(c - 5, C.RAIL - 4, 11, 1, PAPER);   /* the carriage on the rail */
    g.line(c, C.RAIL, x, top, DARK);                                                 /* the cable, swinging */
    g.rect(x - 3, top, 7, 3, PAPER); g.rect(x - 3, top + 2, 7, 1, MID);
    for (var s = -1; s <= 1; s += 2) for (var k = 0; k < 6; k++) {
      var px = x + s * (2 + Math.round(open * k * 0.6)) - (k === 5 ? s : 0);
      g.pixel(px, top + 3 + k, k === 5 ? PAPER : MID);
    }
  }
  function drawMachine(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    /* the glass box */
    g.rect(6, 15, 148, 85, DARK); g.dither(6, 15, 148, 85, INK, 2);
    g.rect(6, C.RAIL - 5, 148, 2, MID);
    g.rect(6, C.FLOOR, 148, 4, MID);
    /* the chute: a hole in the floor behind a low glass wall */
    g.rect(8, 70, 23, 30, INK); g.rect(C.CHUTE, 70, 2, 30, MID); g.dither(8, 70, 23, 30, DARK, 3);
    g.text(t("出口", "OUT"), 19, 82, { align: "center", color: MID });
    for (var gl = 0; gl < 3; gl++) g.line(110 + gl * 6, 18, 140 + gl * 6, 60, gl === 1 ? MID : DARK);   /* light on the glass */
    g.frame(5, 14, 150, 87, MID);
  }
  function drawPanel(g) {
    g.rect(0, 101, 160, 43, DARK); g.rect(0, 101, 160, 1, MID);
    /* the flap the prize comes out of */
    g.rect(8, 106, 23, 14, INK); g.frame(8, 106, 23, 14, MID);
    /* the stick and the button */
    var lean = mode === "move" ? (game.btn("right") ? 2 : 0) - (game.btn("left") ? 2 : 0) : 0;
    NM.disc(g, 66, 126, 7, 3, INK); g.line(66, 126, 66 + lean, 115, MID); NM.disc(g, 66 + lean, 114, 3, 3, PAPER);
    NM.disc(g, 94, 122, 6, 5, game.btn("a") && mode === "move" ? MID : PAPER); NM.ellipse(g, 94, 122, 6, 5, INK);
    /* goes left, and the time */
    for (var i = 0; i < tries; i++) { g.rect(118 + i * 8, 110, 5, 3, PAPER); g.pixel(118 + i * 8, 113, PAPER); g.pixel(122 + i * 8, 113, PAPER); }
    if (mode === "move") g.text(String(Math.max(0, Math.ceil(timer))), 154, 117, { align: "right", color: timer < 5 ? PAPER : MID });
    for (var w = 0; w < won.length && w < 6; w++) g.sprite(A[won[w]], 4 + w * 13, 130);
  }

  game.scene("claw", {
    enter: function () {
      NM.current = "claw"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      NM.leave(function () { NM.quitRound(); }, t("剩下的次数会作废", "The goes left would be lost"));
      tipT = NM.S.tips.claw ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.claw = 1; NM.save(); } return; }   /* the A that closes the tip drops nothing */
      if (NM.busy) return;
      update(dt);
    },
    draw: function (g) {
      drawMachine(g);
      var list = toys.slice().sort(function (a, b) { return a.y - b.y; });
      for (var i = 0; i < list.length; i++) if (list[i] !== held) drawToy(g, list[i]);
      if (held) drawToy(g, held);
      drawClaw(g);
      drawPanel(g);
      NM.fxDraw(g);
      NM.hud(g, t("抓娃娃", "Claw"));
      if (tipT > 0) NM.tip(g, [t("←→ 移爪子，A 放下", "Left/right, A drops"), t("送到左边出口才算", "Into the chute to win"), t("爪子会晃，稳了再放", "It swings: wait, then drop")]);
    }
  });
  /* for the tests */
  NM.clawState = function () { return { toys: toys, cx: cx, sw: sw, mode: mode, held: held, tries: tries, won: won, set: function (x) { cx = x; swing.x = x; sw = 0; sv = 0; lastV = 0; } }; };
})();
