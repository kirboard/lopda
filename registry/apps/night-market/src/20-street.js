/* 地板夜市 / Night Market: the market. A map seen from 45 degrees above: two lanes of stalls, each lane facing the aisle
   below it, and a middle aisle down to the gate. The D-pad walks every way, A at a stall goes in. The prize counter
   stands at the top of the middle aisle; the fortune teller (28-fortune.js), the coin booth and the first three food stalls
   (19-keepers.js) are on the lower lane; some nights end in fireworks (27-fireworks.js). The coin pusher (34-pusher.js)
   stands on the upper lane; across from it the skate rental (21-wheels.js): on skates or a board you roll about twice
   as fast, and rolling fast into someone knocks you both down. Past them a fourth and fifth food stall on the lower
   lane and one or two carts on the upper lane (19-keepers.js).
   Further on: the RC cars and RC boats (35-rc.js), the small pets (36-pets.js) and the claw machine (39-claw.js); at the very
   end the stage (38-stage.js) on the upper lane and the train's station on the lower one. The little train (37-train.js)
   runs on a track along the bottom of the market, inside the fence, and you can ride it.
   The people walking the aisles are tonight's cast (18-crowd.js): forum people talk when you meet them, the rest
   walk by, and a cat or a dog sometimes crosses. MIT License. */
NM.MAP_W = 1016;
NM.MAP_H = 372;
NM.ROWS = [124, 280];              /* where each lane's counters meet the aisle below them */
NM.STALLS = [
  { id: "hoop", row: 0, x: 12, w: 80, name: { zh: "套圈", en: "Rings" }, scene: "hoop",
    ask: { zh: "套圈：1 币 {n} 个圈", en: "Ring toss: 1 coin, {n} rings" } },
  { id: "balloon", row: 0, x: 100, w: 80, name: { zh: "打气球", en: "Balloons" }, scene: "balloon",
    ask: { zh: "打气球：1 币 {n} 发", en: "Balloons: 1 coin, {n} shots" } },
  { id: "counter", row: 0, x: 188, w: 104, name: { zh: "兑奖", en: "Prizes" }, scene: "counter" },
  { id: "fish", row: 0, x: 300, w: 80, name: { zh: "捞金鱼", en: "Goldfish" }, scene: "fish",
    ask: { zh: "捞金鱼：1 币 2 张纸网", en: "Goldfish: 1 coin, 2 paper scoops" } },
  { id: "marble", row: 0, x: 388, w: 80, name: { zh: "弹珠台", en: "Marbles" }, scene: "marble",
    ask: { zh: "弹珠台：1 币 {n} 颗珠", en: "Marble board: 1 coin, {n} marbles" } },
  { id: "pusher", row: 0, x: 476, w: 80, name: { zh: "推币机", en: "Pusher" }, scene: "pusher",
    ask: { zh: "推币机：1 币 {n} 个筹码", en: "Coin pusher: 1 coin, {n} tokens" } },
  { id: "food1", food: 0, row: 1, x: 10, w: 80, name: { zh: "小吃", en: "Snacks" } },
  { id: "fortune", row: 1, x: 96, w: 42, name: { zh: "算命", en: "Luck" } },
  { id: "booth", row: 1, x: 144, w: 52, name: { zh: "换币", en: "Coins" } },
  { id: "food2", food: 1, row: 1, x: 284, w: 80, name: { zh: "小吃", en: "Snacks" } },
  { id: "food3", food: 2, row: 1, x: 380, w: 80, name: { zh: "小吃", en: "Snacks" } },
  { id: "skate", row: 1, x: 468, w: 80, name: { zh: "轮滑滑板", en: "Skates" } },
  { id: "food4", food: 3, row: 1, x: 556, w: 80, name: { zh: "小吃", en: "Snacks" } },
  { id: "food5", food: 4, row: 1, x: 644, w: 80, name: { zh: "小吃", en: "Snacks" } },
  { id: "cart1", cart: 0, row: 0, x: 572, w: 72, name: { zh: "推车", en: "Cart" } },
  { id: "cart2", cart: 1, row: 0, x: 660, w: 72, name: { zh: "推车", en: "Cart" } },
  { id: "rc", row: 0, x: 744, w: 80, name: { zh: "遥控车", en: "RC cars" }, scene: "rc",
    ask: { zh: "遥控车：1 币开 {n} 秒", en: "RC cars: 1 coin, {n} seconds" } },
  { id: "claw", row: 0, x: 832, w: 80, name: { zh: "抓娃娃", en: "Claw" }, scene: "claw",
    ask: { zh: "抓娃娃：1 币抓 {n} 次", en: "Claw machine: 1 coin, {n} goes" } },
  { id: "boat", row: 1, x: 732, w: 88, name: { zh: "遥控船", en: "RC boats" }, scene: "boat",
    ask: { zh: "遥控船：1 币开 {n} 秒", en: "RC boats: 1 coin, {n} seconds" } },
  { id: "pets", row: 1, x: 828, w: 80, name: { zh: "小宠物", en: "Pets" } },
  { id: "stage", row: 0, x: 920, w: 88, name: { zh: "戏台", en: "Stage" } },
  { id: "train", row: 1, x: 916, w: 92, name: { zh: "小火车", en: "Train" } }
];
/* where feet may go: the two aisles under the lanes and the middle aisle down to the gate */
NM.WALK = [
  { x: 6, y: 134, w: 1004, h: 42 },
  { x: 6, y: 290, w: 1004, h: 42 },
  { x: 216, y: 134, w: 48, h: 226 }
];
NM.GATE = { x: 240, y: 354 };
NM.FENCE = 352;   /* the market's lower edge, open where the middle aisle goes out; the train's track runs inside it */
NM.stall = function (id) { for (var i = 0; i < NM.STALLS.length; i++) if (NM.STALLS[i].id === id) return NM.STALLS[i]; return null; };
NM.rounds = {   /* what one coin buys at each stall, tonight's events and the prizes counted in */
  hoop: function () { return 5 + (NM.has("bracelet") ? 1 : 0); },
  balloon: function () { return 8 + (NM.ev("shots") ? 2 : 0); },
  marble: function () { return 5 + (NM.has("bell") ? 1 : 0); },
  pusher: function () { return 10; },
  rc: function () { return NM.rc.DRIVE; },
  boat: function () { return NM.rc.DRIVE; },
  claw: function () { return 2; }
};
NM.walkable = function (x, y) {
  for (var i = 0; i < NM.WALK.length; i++) {
    var r = NM.WALK[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  }
  return false;
};

(function () {
  var A = NM.ART;
  var VIEW_H = 144 - HUD, OLD_GROUND = 114;   /* a stall is drawn as it stood on the old street, moved to its lane */
  var MW = NM.MAP_W, MH = NM.MAP_H, MIDX = 240, LANE = [NM.WALK[0], NM.WALK[1]], MIDA = NM.WALK[2];
  var p = { x: NM.GATE.x, y: NM.GATE.y, face: "up", step: 0, moving: false, v: { x: 0, y: 0 }, fall: 0, safe: 0, ouch: 0 };
  var cam = { x: 0, y: 0 }, crowd = [], spawnT = 0, banner = 0, here = null;
  var cast = null, near = null, talk = null, petCool = 0;
  var train = null, ride = false, RAIL = 340, TLEN = 68;   /* the train lives as long as the app is open */

  function base(s) { return NM.ROWS[s.row]; }
  function stallCenter(s) { return s.x + s.w / 2; }
  /* the stall whose counter you stand at: in its aisle, close to the counter, in front of its middle */
  function nearStall() {
    for (var i = 0; i < NM.STALLS.length; i++) {
      var s = NM.STALLS[i], b = base(s);
      if (p.y >= b && p.y < b + 26 && Math.abs(p.x - stallCenter(s)) < s.w / 2 - 6) return s;
    }
    return null;
  }
  function camTo(x, y, snap) {
    var tx = clamp(x - 80, 0, MW - 160), ty = clamp(y - 112, 0, MH - VIEW_H);   /* you low on the screen: the stalls are above */
    cam.x = snap ? Math.round(tx) : Math.round(LoGame.lerp(cam.x, tx, 0.14));
    cam.y = snap ? Math.round(ty) : Math.round(LoGame.lerp(cam.y, ty, 0.14));
  }

  /* ---- the people ---- */
  /* someone of tonight's cast who is not walking already */
  function freeWalker() {
    var on = [], i;
    for (i = 0; i < crowd.length; i++) if (crowd[i].who) on.push(crowd[i].who);
    var free = cast.filter(function (w) { return on.indexOf(w) < 0; });
    return free.length ? free[Math.floor(NM.rnd.next() * free.length)] : null;
  }
  function laneY(l) { return Math.round(rand(l.y + 6, l.y + l.h - 2)); }
  /* first: anywhere on the map; later: in from a side of a lane, or up from the gate */
  function spawn(first) {
    var w = { ph: rand(0, 1), turned: 0 };
    var r = NM.rnd.next(), dir = NM.rnd.next() < 0.5 ? -1 : 1;
    if (r < 0.8) {
      var l = LANE[NM.rnd.next() < 0.5 ? 0 : 1];
      w.y = laneY(l); w.vy = 0; w.vx = dir;
      w.x = first ? rand(20, MW - 20) : (dir > 0 ? -16 : MW + 16);
    } else {
      w.x = Math.round(rand(MIDA.x + 6, MIDA.x + MIDA.w - 6)); w.vx = 0; w.mx = w.x;
      w.vy = first ? (dir) : -1;
      w.y = first ? rand(MIDA.y + 50, MIDA.y + MIDA.h - 4) : MH + 14;
    }
    /* now and then a cat or a dog along a lane, never two at once */
    var pets = crowd.some(function (c) { return c.pet; });
    if (!first && !pets && petCool <= 0 && w.vx && NM.rnd.next() < 0.12) {
      petCool = rand(40, 80);
      w.pet = NM.rnd.next() < 0.5 ? "cat" : "dog"; w.sp = rand(20, 30); w.say = 0;
      crowd.push(w); return;
    }
    var who = freeWalker();
    if (!who) return;
    w.who = who; w.sp = rand(12, 22);
    crowd.push(w);
  }
  /* a walker reaching the middle aisle may turn into it; one walking it may turn into a lane. A turn happens where
     the walker already is, never by moving them, and not again for a while after it, so nobody jumps at a corner. */
  function steer(w, ox, oy, dt) {
    if (w.pet) return;
    if (w.cool > 0) { w.cool -= dt; return; }
    if (w.mx == null) w.mx = MIDX + Math.round((w.ph - 0.5) * 32);   /* where in the middle aisle this one walks */
    if (w.vx && (ox - w.mx) * (w.x - w.mx) <= 0 && w.y > MIDA.y) {
      w.cool = 2;
      if (NM.rnd.next() < 0.3) { w.vx = 0; w.vy = w.y < MIDA.y + 60 ? 1 : (NM.rnd.next() < 0.5 ? -1 : 1); }
      return;
    }
    if (w.vy) {
      for (var i = 0; i < 2; i++) {
        var l = LANE[i], ly = l.y + 6 + w.ph * (l.h - 8);
        if ((oy - ly) * (w.y - ly) <= 0 && (i === 0 && w.vy < 0 || NM.rnd.next() < 0.4)) {
          w.vy = 0; w.vx = NM.rnd.next() < 0.5 ? -1 : 1; w.cool = 2; return;
        }
      }
    }
  }
  /* someone or an animal close enough to talk to, when no stall is in front of you */
  function nearTalker() {
    if (here) return null;
    var best = null, bd = 30;
    for (var i = 0; i < crowd.length; i++) {
      var w = crowd[i];
      if (!(w.pet || w.who)) continue;
      var dx = Math.abs(w.x - p.x), dy = Math.abs(w.y - p.y);
      if (dy < 16 && dx < 22 && dx + dy < bd) { bd = dx + dy; best = w; }
    }
    return best;
  }

  /* ---- drawing, in map coordinates (g.origin puts the camera on the screen) ---- */
  function world(g) { g.origin(-cam.x, HUD - cam.y); g.clip(cam.x, cam.y, 160, VIEW_H); }
  function screen(g) { g.origin(0, 0); g.clip(); }
  function drawGround(g) {
    var x0 = cam.x, y0 = cam.y;
    g.rect(x0, y0, 160, VIEW_H, INK);
    /* behind the top lane: the next lanes' roofs, dark and far */
    for (var bx = 0; bx < MW; bx += 40) {
      var k = bx / 40, hh = 12 + ((k * 37) & 7) * 2;
      g.rect(bx + 2, 40 - hh, 36, hh, DARK);
      for (var wy = 40 - hh + 3; wy < 38; wy += 5) for (var wx = bx + 6; wx < bx + 34; wx += 7)
        if (((wx + wy + k * 3) & 5) === 1) g.rect(wx, wy, 2, 2, MID);
    }
    /* the paving of every aisle, one grid of 16 x 12 slabs over the whole map so the aisles meet in line;
       the middle aisle runs on to the gate */
    for (var i = 0; i < NM.WALK.length; i++) {
      var r = NM.WALK[i], ry = i < 2 ? r.y - 10 : r.y, rh = i < 2 ? r.h + 12 : MH - r.y;
      var rx = i < 2 ? 0 : r.x - 8, rw = i < 2 ? MW : r.w + 16;   /* 208 to 272: whole slabs either side of 240 */
      g.rect(rx, ry, rw, rh, DARK);
      g.dither(rx, ry, rw, rh, INK, 1);
      for (var sx = rx + ((16 - rx % 16) % 16); sx < rx + rw; sx += 16) g.rect(sx, ry, 1, rh, INK);
      for (var sy = ry + ((12 - ry % 12) % 12); sy < ry + rh; sy += 12) g.rect(rx, sy, rw, 1, INK);
    }
    /* the edge of the market past the lower aisle, either side of the way out */
    var F = NM.FENCE;
    for (var fx = 0; fx < MW; fx += 6) {
      if (fx > MIDA.x - 8 && fx < MIDA.x + MIDA.w + 4) continue;
      g.rect(fx, F - 10, 2, 10, MID); g.pixel(fx, F - 11, PAPER);
    }
    g.rect(0, F - 8, MIDA.x - 8, 1, MID); g.rect(MIDA.x + MIDA.w + 6, F - 8, MW, 1, MID);
    NM.drawTrack(g, Math.max(0, x0 - 8), Math.min(MW, x0 + 168));
  }
  /* the two lantern posts at the way out */
  function drawGate(g) {
    var xs = [MIDA.x - 8, MIDA.x + MIDA.w + 6];
    for (var i = 0; i < 2; i++) {
      var x = xs[i];
      var F = NM.FENCE;
      g.rect(x, F - 32, 3, 32, MID); g.rect(x - 1, F - 2, 5, 2, PAPER);
      var on = Math.floor(game.time * 2 + i) % 7 !== 0;
      g.rect(x - 2, F - 34, 7, 8, on ? PAPER : MID); g.frame(x - 2, F - 34, 7, 8, INK);
      if (on) g.dither(x - 6, F - 24, 15, 6, MID, 1);
    }
  }
  function awning(g, sx, w, y) {
    for (var i = 0; i < w; i += 8) {
      var tone = (i / 8) % 2 ? DARK : PAPER;
      g.rect(sx + i, y, Math.min(8, w - i), 12, tone);
      /* the scalloped edge */
      g.rect(sx + i + 1, y + 12, Math.min(6, w - i - 1), 2, tone);
      g.rect(sx + i + 2, y + 14, Math.min(4, w - i - 2), 1, tone);
    }
    g.rect(sx, y - 1, w, 1, INK);
  }
  /* the awning seen from above: the roof slopes back from its scalloped front edge */
  function roof(g, sx, w, y) {
    for (var r = 0; r < 10; r++) {
      var inset = Math.floor((10 - r) / 3);
      for (var i = 0; i < w; i += 8) {
        var tone = (i / 8) % 2 ? DARK : MID;
        g.rect(sx + i + (i === 0 ? inset : 0), y + r, Math.min(8, w - i) - (i + 8 >= w ? inset : 0), 1, tone);
      }
    }
  }
  /* a cart slot with no cart tonight: two benches and a little table under a string of bulbs, a place to sit */
  function benches(g, sx, w) {
    var y = OLD_GROUND, cx = sx + Math.floor(w / 2);
    for (var i = sx + 4; i < sx + w - 4; i += 6) g.pixel(i, 60 + ((i - sx) % 12 < 6 ? 0 : 1), DARK);
    for (var b = sx + 6; b < sx + w - 6; b += 12) { g.sprite(A.bulb, b, 61); g.dither(b - 6, 66, 13, 5, DARK, 2); }
    g.rect(sx + 3, 58, 2, y - 58, DARK); g.rect(sx + w - 5, 58, 2, y - 58, DARK);
    /* the table: a round top seen from the side, one leg */
    g.rect(cx - 8, y - 16, 17, 3, PAPER); g.rect(cx - 8, y - 13, 17, 1, DARK); g.rect(cx - 1, y - 13, 3, 11, MID);
    g.rect(cx - 5, y - 2, 11, 2, DARK);
    /* a bench either side: seat, back, legs */
    for (var k = 0; k < 2; k++) {
      var bx = k ? cx + 13 : sx + 8, bw = Math.min(20, cx - 12 - (sx + 8));
      g.rect(bx, y - 20, bw, 2, MID); g.rect(bx, y - 11, bw, 3, PAPER); g.rect(bx, y - 8, bw, 1, DARK);
      g.rect(bx + 1, y - 18, 1, 7, DARK); g.rect(bx + bw - 2, y - 18, 1, 7, DARK);
      g.rect(bx + 1, y - 8, 2, 8, DARK); g.rect(bx + bw - 3, y - 8, 2, 8, DARK);
    }
    sign(g, cx, 29, t("长椅", "Benches"));
  }
  function glow(g, cx, cy) {
    g.sprite(A.bulb, cx - 1, cy);
    var on = Math.floor(game.time * 2 + cx) % 9 !== 0;
    if (on) g.dither(cx - 8, cy + 5, 17, 6, DARK, 2);
  }
  function sign(g, cx, y, text) {
    var w = g.measure(text) + 8;
    g.rect(cx - w / 2 - 1, y - 1, w + 2, 15, MID);
    g.rect(cx - w / 2, y, w, 13, INK);
    g.text(text, cx, y, { align: "center", color: PAPER });
  }
  function display(g, s, sx) {
    var cx = sx + s.w / 2, t = game.time;
    if (s.id === "skate") NM.drawRental(g, sx, s.w, t);
    else if (s.id === "claw") {   /* a glass box on legs, toys heaped inside, the claw hanging over them */
      g.rect(cx - 22, 54, 44, 38, DARK); g.frame(cx - 23, 53, 46, 40, MID);
      for (var pk = 0; pk < 4; pk++) g.sprite(NM.ART[NM.PLUSH[(pk + Math.floor(cx)) % 6].id], cx - 20 + pk * 10, 78 + (pk % 2) * 2);
      var clx = cx + Math.round(Math.sin(t * 0.7) * 12);
      g.rect(clx, 55, 1, 8, MID); g.rect(clx - 2, 63, 5, 2, PAPER); g.pixel(clx - 2, 65, MID); g.pixel(clx + 2, 65, MID);
      g.rect(cx - 22, 92, 44, 1, PAPER);
    }
    else if (s.id === "hoop") {
      for (var r = 0; r < 3; r++) for (var c = 0; c < 5; c++) {
        var ix = sx + 12 + c * 12 + (r % 2) * 6, iy = 72 + r * 6;
        g.rect(ix, iy, 4, 4 - (r === 0 ? 1 : 0), r === 1 ? MID : PAPER);
      }
      for (var k = 0; k < 4; k++) NM.ellipse(g, sx + 10 + k * 5, 64, 4, 2, PAPER);
      if (NM.S && NM.S.goose) {
        /* tonight's goose pacing in front of the prizes */
        var gx = sx + 30 + Math.round(Math.sin(t * 0.6) * 16), gd = Math.cos(t * 0.6) > 0 ? 1 : -1;
        g.rect(gx - 2, 87, 6, 3, PAPER); g.rect(gx + (gd > 0 ? 3 : -2), 83, 1, 4, PAPER);
        g.pixel(gx + (gd > 0 ? 4 : -3), 83, MID); g.pixel(gx - 1 + (Math.floor(t * 6) % 2), 90, DARK);
      }
    } else if (s.id === "balloon") {
      g.rect(sx + 8, 60, s.w - 16, 30, DARK);
      for (var by = 0; by < 3; by++) for (var bx = 0; bx < 7; bx++) {
        var x = sx + 13 + bx * 9, y = 63 + by * 9 + Math.round(Math.sin(t * 2 + bx + by) * 0.6);
        NM.disc(g, x, y, 3, 3, (bx + by) % 3 === 0 ? MID : PAPER);
      }
    } else if (s.id === "fish") {
      NM.disc(g, cx, 86, 30, 6, MID);
      NM.disc(g, cx, 86, 28, 5, DARK);
      for (var f = 0; f < 4; f++) {
        var fx = cx + Math.round(Math.sin(t * 0.8 + f * 1.7) * 20), fy = 85 + (f % 2) * 2;
        g.rect(fx, fy, 3, 1, PAPER);
      }
      for (var b = 0; b < 3; b++) { g.rect(sx + 10 + b * 6, 66, 4, 6, MID); g.pixel(sx + 11 + b * 6, 68, PAPER); }
    } else if (s.id === "marble") {
      g.rect(cx - 16, 58, 32, 34, DARK);
      g.frame(cx - 17, 57, 34, 36, MID);
      for (var py = 0; py < 5; py++) for (var px = 0; px < 5; px++) g.pixel(cx - 12 + px * 6 + (py % 2) * 3, 61 + py * 5, PAPER);
      var my = 58 + ((t * 30) % 30);
      g.rect(cx - 2 + Math.round(Math.sin(t * 5) * 8), Math.floor(my), 2, 2, PAPER);
    } else if (s.id === "counter") {
      for (var sh = 0; sh < 2; sh++) {
        g.rect(sx + 34, 66 + sh * 13, s.w - 40, 1, MID);
        var keys = sh ? ["tinfrog", "luckycat", "drum"] : ["bear", "tiger", "top"];
        for (var q = 0; q < keys.length; q++) { var spr = A[keys[q]] || A.top; NM.spriteScaled(g, spr, sx + 44 + q * 20, 66 + sh * 13, 0.6); }
      }
      /* the capsule machine stands in front, left */
      NM.disc(g, sx + 16, 70, 11, 11, MID);
      NM.disc(g, sx + 16, 70, 9, 9, PAPER);
      for (var cc = 0; cc < 5; cc++) NM.disc(g, sx + 11 + (cc % 3) * 5, 70 + Math.floor(cc / 3) * 5 - 2, 2, 2, cc % 2 ? DARK : MID);
      g.rect(sx + 8, 81, 17, 22, DARK); g.frame(sx + 8, 81, 17, 22, INK);
      g.rect(sx + 13, 86, 7, 4, INK); g.rect(sx + 14, 95, 5, 4, INK);
    } else if (s.id === "booth") {
      g.rect(sx + 8, 62, s.w - 16, 22, DARK);
      g.frame(sx + 8, 62, s.w - 16, 22, MID);
      for (var cn = 0; cn < 4; cn++) NM.disc(g, sx + 18 + cn * 6, 78, 2, 1, PAPER);
    } else if (s.id === "pusher") {
      /* the machine: a glass front, the shelf sliding back and forth, a pile of tokens at its lip */
      g.rect(sx + 14, 56, s.w - 28, 36, DARK); g.frame(sx + 13, 55, s.w - 26, 38, MID);
      var sh = Math.round((1 - Math.cos(t * 2.4)) * 3);
      g.rect(sx + 16, 60, s.w - 32, 6 + sh, MID); g.rect(sx + 16, 66 + sh, s.w - 32, 1, PAPER);
      for (var pk = 0; pk < 9; pk++) NM.disc(g, sx + 20 + (pk % 5) * 9 + (pk > 4 ? 4 : 0), 76 + (pk > 4 ? 6 : 0), 3, 1, pk % 3 ? PAPER : MID);
      g.rect(sx + 14, 90, s.w - 28, 2, INK);
    } else if (s.id === "fortune") {
      /* a cloth-covered table, the bamboo cup of sticks and a paper lantern */
      g.rect(sx + 3, 82, s.w - 6, 10, DARK); g.rect(sx + 3, 82, s.w - 6, 1, PAPER);
      for (var fk = 0; fk < 4; fk++) g.rect(sx + 5 + fk * 2, 70 - (fk % 2) * 2, 1, 8, PAPER);
      g.rect(sx + 4, 76, 8, 8, MID); g.frame(sx + 4, 76, 8, 8, INK);
      NM.disc(g, sx + 8, 62, 4, 5, Math.floor(t * 2) % 5 ? PAPER : MID);
      g.rect(sx + 8, 55, 1, 2, INK);
    } else if (s.id === "rc") {
      /* a little track on the counter, a car going round it */
      NM.ellipse(g, cx, 74, 26, 11, MID); NM.ellipse(g, cx, 74, 18, 6, MID);
      var ra = t * 2.2;
      g.rect(Math.round(cx + Math.cos(ra) * 22) - 2, Math.round(74 + Math.sin(ra) * 8.5) - 1, 4, 3, PAPER);
      g.rect(sx + 8, 58, 10, 6, DARK); g.rect(sx + 10, 56, 2, 2, MID);   /* the remote on its hook */
    } else if (s.id === "boat") {
      /* a long tub of water, a boat or two making rings */
      g.rect(sx + 6, 66, s.w - 12, 24, MID); g.rect(sx + 8, 68, s.w - 16, 20, DARK);
      for (var bb = 0; bb < 2; bb++) {
        var bxx = sx + 14 + ((t * 14 + bb * 37) % (s.w - 30)), byy = 73 + bb * 8;
        g.rect(Math.round(bxx), byy, 6, 2, PAPER); g.pixel(Math.round(bxx) - 2, byy + 1, MID); g.pixel(Math.round(bxx) - 4, byy + 1, MID);
      }
    } else if (s.id === "pets") {
      /* little cages on the counter: a wheel, a chick, a rabbit's ears */
      for (var pc = 0; pc < 3; pc++) { g.frame(sx + 6 + pc * 22, 66, 20, 24, MID); g.rect(sx + 7 + pc * 22, 84, 18, 5, DARK); }
      NM.ellipse(g, sx + 16, 76, 6, 6, PAPER); g.sprite(A.pet_chick, sx + 34, 80 - (Math.floor(t * 2) % 2));
      g.sprite(A.pet_bunny, sx + 56, 79);
    } else if (s.id === "train") {
      /* the station's window: a clock over it, a picture of the engine, the times chalked on a board */
      NM.disc(g, sx + 16, 64, 6, 6, PAPER); NM.ellipse(g, sx + 16, 64, 6, 6, MID);
      var ha = t * 0.2, ma = t * 2.4;
      g.line(sx + 16, 64, Math.round(sx + 16 + Math.sin(ha) * 3), Math.round(64 - Math.cos(ha) * 3), INK);
      g.line(sx + 16, 64, Math.round(sx + 16 + Math.sin(ma) * 5), Math.round(64 - Math.cos(ma) * 5), INK);
      g.rect(sx + 6, 74, 22, 16, DARK); for (var tl = 0; tl < 3; tl++) g.rect(sx + 9, 77 + tl * 4, 10 + (tl % 2) * 6, 1, MID);
      g.rect(sx + 34, 76, 14, 7, MID); g.rect(sx + 44, 72, 5, 11, MID); g.rect(sx + 36, 73, 2, 3, MID);
      NM.disc(g, sx + 37, 84, 2, 2, PAPER); NM.disc(g, sx + 45, 84, 2, 2, PAPER);
    } else if (NM.isShop(s)) {
      /* tonight's dish on the counter's left, steam curling up off the stove behind it; a goods cart has no stove */
      var dish = NM.dishAt(s), spr = dish && (A[(dish.goods ? "goods_" : "food_") + dish.id] || A.goods_check);
      g.rect(sx + 6, 84, 40, 8, DARK); g.rect(sx + 6, 84, 40, 1, MID);
      if (dish && !dish.goods) for (var st = 0; st < 3; st++) for (var sy = 0; sy < 18; sy += 2) {
        var ph = (t * 12 + sy + st * 5) % 18;
        g.pixel(sx + 14 + st * 10 + Math.round(Math.sin((sy + t * 4 + st) * 0.7) * 2), 82 - ph, ph < 12 ? MID : DARK);
      }
      if (spr) g.sprite(spr, sx + 26 - Math.round(spr.w / 2), 84 - spr.h);
    }
  }
  /* a stall drawn as on the old street (its counter's foot at y 114), shifted down onto its lane */
  function drawStall(g, s) {
    var dy = base(s) - OLD_GROUND, sx = s.x;
    if (sx > cam.x + 160 || sx + s.w < cam.x || base(s) - 104 > cam.y + VIEW_H || base(s) < cam.y) return;
    g.origin(-cam.x, HUD - cam.y + dy);
    if (NM.benches(s)) { benches(g, sx, s.w); world(g); return; }
    if (s.id === "stage") { NM.drawStage(g, sx, s.w, NM.S.show); sign(g, sx + s.w / 2, 29, NM.stallName(s)); world(g); return; }
    roof(g, sx, s.w, 32);
    g.rect(sx + 2, 52, s.w - 4, OLD_GROUND - 52, INK);
    g.rect(sx, 40, 2, OLD_GROUND - 40, DARK); g.rect(sx + s.w - 2, 40, 2, OLD_GROUND - 40, DARK);
    var shut = s.closed || (NM.isShop(s) && !NM.dishAt(s)), kp = NM.keeperPic(s, "street");
    if (shut) {
      /* tonight this stall stays shut: the shutter is down */
      for (var k = sx + 3; k < sx + s.w - 3; k += 4) g.rect(k, 54, 3, OLD_GROUND - 56, k % 8 < 4 ? MID : DARK);
      g.rect(sx + 3, 54, s.w - 6, 1, INK);
      awning(g, sx, s.w, 42);
      sign(g, sx + s.w / 2, 29, NM.stallName(s));
    } else {
      display(g, s, sx);
      /* the keeper stands at the back, right; the counter hides them below the shoulders */
      if (kp) g.sprite(kp, sx + s.w - 30, 76);
      g.rect(sx, 92, s.w, OLD_GROUND - 92, MID);
      for (var c = sx + 4; c < sx + s.w; c += 8) g.rect(c, 94, 1, OLD_GROUND - 94, DARK);
      g.rect(sx, 92, s.w, 2, PAPER);
      g.rect(sx, OLD_GROUND - 2, s.w, 2, DARK);
      awning(g, sx, s.w, 42);
      glow(g, sx + Math.floor(s.w / 2), 57);
      sign(g, sx + s.w / 2, 29, NM.stallName(s));
      if (s.cart != null) for (var wh = 0; wh < 2; wh++) {   /* a cart: two wheels under its counter */
        var wx = sx + 12 + wh * (s.w - 24);
        NM.disc(g, wx, OLD_GROUND - 3, 5, 5, INK); NM.disc(g, wx, OLD_GROUND - 3, 3, 3, DARK); g.pixel(wx, OLD_GROUND - 3, MID);
      }
    }
    world(g);
  }
  /* a string of bulbs along each lane, sagging between the stalls' front poles */
  function drawLights(g, row) {
    var y0 = NM.ROWS[row] - OLD_GROUND + 41, span = 48, lamps = NM.lamps();
    for (var x = Math.max(0, cam.x - 2); x < Math.min(MW, cam.x + 162); x++) {
      var ph = (x % span) / span, sag = Math.round(Math.sin(ph * Math.PI) * 5);
      g.pixel(x, y0 + sag, DARK);
      if (x % 12 === 6) {
        var on = (Math.floor(game.time * 3) + Math.floor(x / 12)) % 4 !== 0;
        if (lamps) NM.lantern(g, x, y0 + sag + 1, on); else g.rect(x - 1, y0 + sag + 1, 3, 3, on ? PAPER : DARK);
      }
    }
  }
  function facing(w) { return NM.fw.on || w.look ? 1 : w.vy > 0 ? 0 : w.vy < 0 ? 1 : 2; }
  /* a person of the cast by their feet; the walk is step, stand, other step, stand */
  function drawPerson(g, w) {
    if (w.down > 0) { lie(g, w.who, w.x, w.y, w.fellRight); return; }
    var d = facing(w), fr = NM.walkFrames(w.who, d), k = w.stop ? 0 : [1, 0, 2, 0][Math.floor((game.time * w.sp) / 4 + w.ph * 4) % 4];
    var spr = fr[k], flip = d === 2 && w.vx < 0, ax = flip ? spr.w - 1 - fr[0].ax : fr[0].ax;
    g.sprite(spr, Math.round(w.x - ax), Math.round(w.y) - spr.h, { flip: flip });
  }
  function drawPet(g, w) {
    var A2 = NM.ANIMALS[w.pet], spr = !w.stop && Math.floor(game.time * w.sp / 5 + w.ph * 2) % 2 ? A2.frames.b : A2.frames.a;
    g.sprite(spr, Math.round(w.x - spr.w / 2), Math.round(w.y) - spr.h, { flip: w.vx < 0 });
  }
  /* someone knocked over: lying along the lane where they stood, head the way they fell */
  function lie(g, who, x, y, right) {
    var spr = NM.lying(NM.walkFrames(who, 2)[0]);
    g.sprite(spr, Math.round(x - spr.w / 2), Math.round(y) - spr.h + 1, { flip: !right });
  }
  /* you: a grown-up like everyone else, the same walk as theirs; on wheels you stand and roll */
  function drawKid(g) {
    if (ride) return;   /* in the train's last car */
    if (p.fall > 0) { lie(g, NM.me(), p.x, p.y, p.fellRight); return; }
    var wh = NM.onWheels(), d = p.face === "down" ? 0 : p.face === "up" ? 1 : 2, fr = NM.walkFrames(NM.me(), d);
    var spr = fr[p.moving && !wh ? [1, 0, 2, 0][Math.floor(p.step * 6) % 4] : 0], flip = p.face === "left";
    var ax = flip ? spr.w - 1 - fr[0].ax : fr[0].ax, lift = wh ? 2 : 0;
    g.sprite(spr, Math.round(p.x - ax), Math.round(p.y) - spr.h - lift, { flip: flip });
    if (wh) NM.drawWheels(g, wh, Math.round(p.x), Math.round(p.y), p.face, game.time);
    /* a small marker over your head, so you find yourself in the crowd; the name of what A opens takes its place */
    if (here || (near && !(near.say > 0)) || talk) return;
    var mx = Math.round(p.x), my = Math.round(p.y) - spr.h - lift - 7 + (Math.floor(game.time * 2) % 2);
    g.rect(mx - 3, my - 1, 7, 1, INK); g.rect(mx - 2, my, 5, 1, PAPER); g.rect(mx - 1, my + 1, 3, 1, PAPER); g.pixel(mx, my + 2, PAPER);
    g.pixel(mx - 3, my, INK); g.pixel(mx + 3, my, INK); g.pixel(mx - 2, my + 1, INK); g.pixel(mx + 2, my + 1, INK); g.pixel(mx - 1, my + 2, INK); g.pixel(mx + 1, my + 2, INK); g.pixel(mx, my + 3, INK);
  }
  /* everything that stands on the map, back to front by where its feet are */
  function drawStanding(g) {
    var list = [];
    for (var i = 0; i < NM.STALLS.length; i++) list.push({ y: base(NM.STALLS[i]), s: NM.STALLS[i] });
    for (var j = 0; j < crowd.length; j++) list.push({ y: crowd[j].y, w: crowd[j] });
    list.push({ y: p.y + 0.5, kid: true });
    list.push({ y: NM.FENCE, gate: true });
    if (train) list.push({ y: RAIL, train: true });
    list.sort(function (a, b) { return a.y - b.y; });
    var lit = [false, false];
    for (var k = 0; k < list.length; k++) {
      var o = list[k];
      for (var r = 0; r < 2; r++) if (!lit[r] && o.y > NM.ROWS[r]) { drawLights(g, r); lit[r] = true; }
      if (o.s) drawStall(g, o.s);
      else if (o.w) { if (o.w.pet) drawPet(g, o.w); else drawPerson(g, o.w); }
      else if (o.kid) drawKid(g);
      else if (o.train) NM.drawTrain(g, train, ride ? function (y) { if (y == null) world(g); else g.clip(cam.x, cam.y, 160, Math.max(0, y - cam.y)); } : null);
      else drawGate(g);
    }
    for (var r2 = 0; r2 < 2; r2++) if (!lit[r2]) drawLights(g, r2);
  }
  /* what a cat or a dog says, over everything else */
  function drawSays(g) {
    for (var i = 0; i < crowd.length; i++) {
      var w = crowd[i];
      if (w.pet && w.say > 0) bubble(g, Math.round(w.x - cam.x), Math.round(w.y - cam.y + HUD) - 10, T(NM.ANIMALS[w.pet].says));
      if (w.ouch > 0) bubble(g, Math.round(w.x - cam.x), Math.round(w.y - cam.y + HUD) - 22, t("哎哟！", "Ow!"));
    }
    if (p.ouch > 0 && !ride) bubble(g, Math.round(p.x - cam.x), Math.round(p.y - cam.y + HUD) - 8, t("哎呀……", "Oops..."));
  }
  function bubble(g, cx, by, text) {
    var w = g.measure(text) + 8, x = clamp(Math.round(cx - w / 2), 2, 158 - w), y = clamp(by - 16, HUD + 1, 128);
    g.window(x, y, w, 15, { thin: true });
    g.text(text, x + 4, y + 1);
    g.pixel(clamp(cx, x + 3, x + w - 4), y + 15, INK);
  }
  /* talking to a forum person: the whole figure from the front, the line in the box with their name on its tab */
  function drawTalk(g) {
    if (!talk) return;
    g.dither(0, HUD, 160, 144 - HUD, INK, 3);
    NM.disc(g, 38, 76, 30, 40, DARK);
    var pic = NM.talkPicture(talk.who);
    g.sprite(pic, 38 - pic.ax, 124 - pic.h);
    var name = NM.whoName(talk.who), nw = Math.min(140, g.measure(name) + 8), nx = 150 - nw;
    g.window(nx, 98, nw, 16, { thin: true });
    g.text(name, nx + 4, 99);
    g.window(4, 112, 152, 30);
    g.text(talk.line, 10, 120);
    if (Math.floor(game.time * 2) % 2) g.arrow(146, 134, "down");
  }
  /* the name of what A would open, over your head */
  function drawPrompt(g) {
    if (ride) {
      var hint = train.mode === "go" && train.dir > 0 && train.x > NM.TRAIN.STATION - 60 ? t("快到站了", "Nearly back") : t("B 下车", "B: get off");
      var hw = g.measure(hint) + 12;
      g.window(80 - hw / 2, HUD + 3, hw, 16, { thin: true }); g.text(hint, 80, HUD + 4, { align: "center" });
      return;
    }
    if (NM.busy || talk) return;
    var text;
    if (here) text = NM.promptName(g, here);
    else if (near && !(near.say > 0)) text = near.pet ? T(NM.ANIMALS[near.pet].name) : NM.whoName(near.who);
    if (!text) return;
    var w = g.measure(text) + 16, x = clamp(Math.round(p.x - cam.x - w / 2), 2, 158 - w);
    var y = clamp(Math.round(p.y - cam.y + HUD) - 60, HUD + 1, 126);
    g.window(x, y, w, 16, { thin: true });
    g.arrow(x + 4, y + 5, "down");
    g.text(text, x + 12, y + 1);
  }
  /* the night's opening word under its title: its two events, tonight's dishes and carts, the goose, the show and the
     fireworks */
  NM.bannerRows = function (g) {
    var S = NM.S, rows = S.events.map(function (e) { return NM.eventText(e); }).concat(NM.bannerFood(g), NM.bannerFood(g, true)), fwt = NM.fwText();
    if (S.goose) rows.push(t("套圈摊来了一只鹅", "Goose at the ring toss"));
    if (S.show) rows.push(t(NM.SHOWS[S.show].banner[0], NM.SHOWS[S.show].banner[1]));
    if (fwt) rows.push(fwt);
    return rows;
  };
  function drawBanner(g) {
    if (banner <= 0) return;
    var rows = NM.bannerRows(g), fwt = NM.fwText();
    /* the busiest nights have eight lines under the title: they sit a pixel closer so the word stays on the screen */
    var lh = rows.length > 6 ? 12 : 13, h = 24 + rows.length * lh, y = Math.round(HUD + 6 - Math.max(0, banner - 3.6) * 120);
    g.window(8, y, 144, h);
    var fn = NM.festName();
    g.text(t("第 {n} 晚", "Night {n}", { n: NM.S.night }) + (fn ? " · " + fn : ""), 80, y + 5, { align: "center" });
    for (var i = 0; i < rows.length; i++) g.text(rows[i], 80, y + 19 + i * lh, { align: "center", color: rows[i] === fwt ? INK : DARK });
  }

  /* ---- meeting someone ---- */
  function meet(w) {
    if (w.pet) { w.say = 1.6; w.stop = 1.6; sfx("tap"); return; }
    w.stop = true;
    talk = { w: w, who: w.who, line: NM.nextLine(w.who) };
    sfx("tap");
  }
  function endTalk() { if (talk) { talk.w.stop = false; talk = null; sfx("tap"); } }

  /* ---- entering a stall ---- */
  async function interact() {
    var s = here; if (!s || NM.busy) return;
    NM.busy = true;
    if (NM.benches(s)) { await game.say(t("两条长椅一张小桌，逛累了坐一会儿。", "Two benches and a table. Sit a while.")); NM.busy = false; return; }
    if (s.closed || (NM.isShop(s) && !NM.dishAt(s))) {
      await game.say(s.closed ? t("空摊位，招租中。还没有人来开张。", "An empty stall, for rent. Nobody has opened it yet.")
        : t("这个摊今晚没开。", "This stall is closed tonight."));
      NM.busy = false; return;
    }
    if (NM.isShop(s)) { await NM.eat(s); NM.busy = false; return; }
    if (s.id === "stage") {
      if (!NM.S.show) { await game.say(t("今晚戏台没有演出，大幕拉着。", "No show tonight. The curtain is drawn.")); NM.busy = false; return; }
      NM.busy = false; sfx("tap"); game.go("show", {}); return;
    }
    if (s.id === "train") {
      if (train.mode !== "wait") { await game.say(t("小火车还在跑，等它回站。", "The train is out. Wait for it to come back.")); NM.busy = false; return; }
      var r = await game.choose([t("坐一趟", "Ride"), t("算了", "Not now")], { title: t("小火车：跑一趟，免费", "Train: one ride, free") });
      NM.busy = false;
      if (r === 0 && train.mode === "wait") { ride = true; ride0 = train.trips; train.t = 1.2; here = null; sfx("ok"); }
      return;
    }
    if (s.id === "fortune") { await NM.tellFortune(s); NM.busy = false; return; }
    if (s.id === "skate") { await NM.rentWheels(); NM.busy = false; return; }
    if (s.id === "pets") { NM.busy = false; sfx("tap"); game.go("pets", {}); return; }
    if (s.id === "booth") {
      if (NM.S.coins > 0) {
        await game.say(t("还有 {n} 个币，先去玩吧。", "{n} coins left. Go and play.", { n: NM.S.coins }));
      } else {
        var c = await game.choose([t("开始", "Start"), t("再逛逛", "Not yet")], { title: t("开始第 {n} 晚？", "Start night {n}?", { n: NM.S.night + 1 }) });
        if (c === 0) newNight();
      }
      NM.busy = false; return;
    }
    if (s.id === "counter") { NM.busy = false; sfx("tap"); game.go("counter", {}); return; }
    if (NM.S.coins <= 0) {
      await game.say(t("今晚的币用完了。去兑奖，或去换币摊开下一晚。", "No coins left tonight. Swap tickets, or start a new night at the coin booth."));
      NM.busy = false; return;
    }
    var n = NM.rounds[s.id] ? NM.rounds[s.id]() : 1;
    var i = await game.choose([t("玩（1 币）", "Play (1 coin)"), t("算了", "Not now")], { title: T(s.ask, { n: n }) });
    NM.busy = false;
    if (i === 0 && NM.payCoin()) { sfx("coin"); game.go(s.scene, {}); }
  }
  function newNight() {
    NM.startNight();
    banner = 4.2;
    game.music(NM.MUSIC.night, { loop: false });
    game.after(2.6, function () { if (game.top() === STREET) game.music(NM.song("street")); });
  }
  async function nightOver() {
    NM.busy = true;
    var S = NM.S;
    S.endShown = S.night; NM.save();
    sfx("ringed");
    await game.say([
      t("第 {n} 晚的币花完了。今晚赢了 {t} 票。", "Night {n} is spent. You won {t} tickets.", { n: S.night, t: S.nightTix }),
      S.nightTix >= S.best && S.nightTix > 0 ? t("这是你最好的一晚！", "Your best night yet!") : t("最好的一晚：{b} 票。", "Best night: {b} tickets.", { b: S.best }),
      t("票可以去中间过道顶上兑奖。想再来，去下面的换币摊开下一晚。", "Swap tickets at the prize counter up the middle aisle. The coin booth below starts a new night.")
    ]);
    NM.busy = false;
  }

  /* START: keep walking, look at the prize shelf, change how you look, or go back to the title */
  async function pauseMenu() {
    NM.busy = true; sfx("tap");
    var i = await game.choose([t("继续逛", "Keep walking"), t("奖品架", "My prizes"), t("我的形象", "My look"), t("回标题页", "Title screen")], { title: t("菜单", "Menu") });
    NM.busy = false;
    if (i === 1) game.go("shelf", { from: "street", x: p.x });
    else if (i === 2) game.go("me", {});
    else if (i === 3) game.go("title");
  }

  /* one step, each axis on its own so you slide along an edge */
  /* on the track where the train stands */
  function underTrain(x, y) { return train && y > RAIL - 6 && y < RAIL + 8 && x > train.x - 3 && x < train.x + TLEN + 3; }
  function free(x, y) { return NM.walkable(x, y) && !underTrain(x, y); }
  function walk(dx, dy, dt) {
    var len = Math.sqrt(dx * dx + dy * dy) || 1, sp = 52 * dt / len;
    var nx = p.x + dx * sp, ny = p.y + dy * sp;
    if (free(nx, p.y)) p.x = nx;
    if (free(p.x, ny)) p.y = ny;
    p.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
  }
  /* on wheels: speed up, coast, and stop dead against an edge */
  function roll(dx, dy, dt, kind) {
    p.v = NM.glide(p.v, dx, dy, dt, kind);
    var nx = p.x + p.v.x * dt, ny = p.y + p.v.y * dt;
    if (free(nx, p.y)) p.x = nx; else p.v.x = 0;
    if (free(p.x, ny)) p.y = ny; else p.v.y = 0;
    if (dx || dy) p.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    p.moving = NM.speed(p.v) > 2;
    /* too fast into someone: you both go down */
    if (p.safe > 0) { p.safe -= dt; return; }
    var w = NM.bump(p, crowd);
    if (!w) return;
    var right = p.v.x > 0 || (p.v.x === 0 && p.face !== "left");
    w.down = NM.DOWN_TIME; w.ouch = 1.4; w.fellRight = right; w.say = 0;
    p.fall = NM.FALL_TIME; p.ouch = 1.4; p.fellRight = right; p.v = { x: 0, y: 0 }; p.moving = false;
    sfx("thud"); game.shake(2, 0.2);
  }
  /* someone (you, unless you ride, or a walker) on the track between x0 and x1 */
  function blocked(x0, x1) {
    function on(x, y) { return y > RAIL - 6 && y < RAIL + 8 && x >= x0 - 4 && x <= x1 + 4; }
    if (!ride && on(p.x, p.y)) return true;
    for (var i = 0; i < crowd.length; i++) if (on(crowd[i].x, crowd[i].y)) return true;
    return false;
  }
  /* on a show night about half the people walking past the stage stop a while and watch */
  function watch(w) {
    if (!NM.S.show || !w.who || !w.vx || w.watched || w.y > LANE[0].y + LANE[0].h) return;
    var st = NM.stall("stage");
    if (Math.abs(w.x - stallCenter(st)) > 30) return;
    w.watched = true;
    if (NM.rnd.next() < 0.5) { w.stop = rand(4, 8); w.look = true; }
  }
  /* on the train: the view follows your car; B gets off where you are, the station ends the ride */
  function riding(dt) {
    var seat = NM.trainSeat(train);
    p.x = seat; p.y = LANE[1].y + LANE[1].h - 4; p.moving = false;
    camTo(seat, RAIL - 12, false);
    if (train.mode === "wait") {
      if (train.trips > ride0) {   /* back at the station */
        ride = false; p.face = "down";
        var st = NM.stall("train"); p.x = stallCenter(st); p.y = base(st) + 12; sfx("ok");
      }
      return;
    }
    if (game.pressed("b")) { ride = false; p.face = "down"; sfx("tap"); }
  }
  var ride0 = 0;
  /* the map spot under a touch */
  function touchAt() { return { x: game.pointer.x + cam.x, y: game.pointer.y - HUD + cam.y }; }

  var STREET = {
    enter: function (args) {
      args = args || {};
      NM.bands = null; NM.fxClear(); NM.fwStop();
      NM.leave(function () { game.go("title"); });
      var at = args.at ? NM.stall(args.at) : null;
      if (at) { p.x = stallCenter(at); p.y = base(at) + 12; p.face = "down"; }
      else if (args.start) { p.x = NM.GATE.x; p.y = NM.GATE.y; p.face = "up"; }
      /* from the prize shelf: back where you stood */
      camTo(p.x, p.y, true);
      if (!cast) cast = NM.pickCast();   /* once each time the app opens */
      if (!train) train = NM.newTrain();
      if (ride) { ride = false; train.x = NM.TRAIN.STATION; train.mode = "wait"; train.t = 4; }
      talk = null; near = null; p.v = { x: 0, y: 0 }; p.fall = 0; p.ouch = 0;
      crowd = []; for (var i = 0; i < 10; i++) spawn(true);
      here = nearStall(); banner = 0;
      game.ambience(null);
      if (NM.S.night === 0) { newNight(); return; }
      game.music(NM.song("street"));
      if (args.from && NM.S.coins <= 0 && NM.S.endShown !== NM.S.night) game.after(0.5, nightOver);
    },
    update: function (dt) {
      NM.fxUpdate(dt); NM.fwUpdate(dt);
      if (banner > 0) { banner -= dt; if (banner > 0.4 && banner < 3.6 && (game.pressed("a") || game.pressed("b"))) banner = 0.4; }
      for (var i = crowd.length - 1; i >= 0; i--) {
        var w = crowd[i];
        if (w.say > 0) w.say -= dt;
        if (w.ouch > 0) w.ouch -= dt;
        if (w.down > 0) { w.down -= dt; continue; }   /* lying where they fell, then up and on their way */
        if (typeof w.stop === "number") { w.stop -= dt; if (w.stop <= 0) { w.stop = false; w.look = false; } }
        if (!w.stop && !(NM.fw.on && !w.pet)) {   /* in a fireworks show people stand and look up */
          var ox = w.x, oy = w.y;
          w.x += w.vx * w.sp * dt; w.y += w.vy * w.sp * dt;
          steer(w, ox, oy, dt);
          watch(w);
        }
        if (w.x < -30 || w.x > MW + 30 || w.y > MH + 30) crowd.splice(i, 1);
      }
      NM.trainStep(train, dt, { hold: !ride && here && here.id === "train", block: blocked });
      if (ride) { riding(dt); return; }
      petCool -= dt;
      spawnT -= dt; if (spawnT <= 0) { spawnT = rand(1.2, 3); if (crowd.length < 12) spawn(false); }
      if (talk) {
        if (game.pressed("a") || game.pressed("b") || NM.worldTap()) endTalk();
        return;
      }
      if (NM.fwDue() && !NM.busy) NM.fwStart();
      if (p.ouch > 0) p.ouch -= dt;
      if (p.fall > 0) {   /* down for a moment, then up again; no bumping straight into someone else */
        p.fall -= dt; p.moving = false; camTo(p.x, p.y, false);
        if (p.fall <= 0) p.safe = 0.8;
        return;
      }
      if (NM.busy) { p.moving = false; p.v = { x: 0, y: 0 }; return; }
      if (game.pressed("start")) { pauseMenu(); return; }
      var dx = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      var dy = (game.btn("down") ? 1 : 0) - (game.btn("up") ? 1 : 0);
      if (!dx && !dy && NM.worldTap(true)) {
        var to = touchAt();
        if (Math.abs(to.x - p.x) > 4) dx = to.x - p.x;
        if (Math.abs(to.y - p.y) > 4) dy = to.y - p.y;
        if (dx || dy) { var m = Math.max(Math.abs(dx), Math.abs(dy)); dx /= m; dy /= m; }
      }
      var wh = NM.onWheels();
      if (wh) {
        roll(dx, dy, dt, wh);
        if (p.moving) { var b0 = Math.floor(p.step * 4); p.step += dt; if (Math.floor(p.step * 4) !== b0) sfx("roll"); }
      } else p.v = { x: 0, y: 0 };
      if (!wh) p.moving = !!(dx || dy);
      if (p.moving && !wh) {
        walk(dx, dy, dt);
        var before = Math.floor(p.step * 6); p.step += dt; if (Math.floor(p.step * 6) !== before && Math.floor(p.step * 6) % 2 === 0) sfx("step");
      }
      camTo(p.x, p.y, false);
      var was = here; here = nearStall();
      if (here && here !== was) sfx("tick");
      near = nearTalker();
      var tapped = NM.worldTap() ? touchAt() : null;
      if (near && !here && (game.pressed("a") || (tapped && Math.abs(tapped.x - near.x) <= 14 && Math.abs(tapped.y - near.y + 20) <= 24))) { meet(near); return; }
      if (here && (game.pressed("a") || (tapped && Math.abs(tapped.x - p.x) <= 12 && Math.abs(tapped.y - p.y + 20) <= 22) ||
        (tapped && tapped.y < base(here) && Math.abs(tapped.x - stallCenter(here)) < here.w / 2))) interact();
    },
    draw: function (g) {
      world(g);
      drawGround(g);
      drawStanding(g);
      screen(g);
      NM.fwDraw(g);
      NM.fxDraw(g);
      drawSays(g);
      drawPrompt(g);
      drawTalk(g);
      NM.hud(g, t("第{n}晚", "Night {n}", { n: NM.S.night }));
      drawBanner(g);
    }
  };
  /* for the tests: who is walking, where you stand, whom you are talking to */
  NM.streetState = function () { return { crowd: crowd, p: p, talk: talk, cast: cast, cam: cam, train: train, ride: ride }; };
  game.scene("street", STREET);
})();
