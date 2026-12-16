/* 地板夜市 / Night Market: the market. A map seen from 45 degrees above: two lanes of stalls, each lane facing the aisle
   below it, and a middle aisle from the gate up between them. The D-pad walks every way, A at a stall goes in. The
   middle aisle goes on up between the balloons and the prize counter into the backyard (22-yard.js), where kids play
   and there are shows of its own. The fortune teller (28-fortune.js), the coin booth and the first three food stalls
   (19-keepers.js) are on the lower lane; some nights end in fireworks (27-fireworks.js). The coin pusher
   (34-pusher.js) stands on the upper lane; across from it the skate rental (21-wheels.js): on skates or a board you
   roll about twice as fast, and rolling fast into someone knocks you both down. Past them a fourth and fifth food
   stall on the lower lane and one or two carts on the upper lane (19-keepers.js).
   Further on: the RC cars and RC boats (35-rc.js), the small pets (36-pets.js) and the claw machine (39-claw.js); at the very
   end the stage (38-stage.js) on the upper lane and 糖画, the sugar painter's wheel (41-candy.js), on the lower one.
   The goldfish are out in the open, tubs on the ground right of the gate. The little train (37-train.js) goes round
   the whole market; its station and keeper are at the gate's left post, and you can ride it.
   The people walking the aisles are tonight's cast (18-crowd.js): forum people talk when you meet them, the rest
   walk by, and a cat or a dog sometimes crosses. MIT License. */
NM.MAP_W = 1016;                   /* the stalls and aisles; the train's loop runs just outside them */
NM.MAP_X0 = -24; NM.MAP_X1 = 1040; /* what the view may show, the train's loop and the yard included */
NM.MAP_Y0 = -110;
NM.MAP_H = 424;
NM.ROWS = [124, 280];              /* where each lane's counters meet the aisle below them */
NM.STALLS = [
  { id: "hoop", row: 0, x: 12, w: 80, name: { zh: "套圈", en: "Rings" }, scene: "hoop",
    ask: { zh: "套圈：1 币 {n} 个圈", en: "Ring toss: 1 coin, {n} rings" } },
  { id: "balloon", row: 0, x: 100, w: 80, name: { zh: "打气球", en: "Balloons" }, scene: "balloon",
    ask: { zh: "打气球：1 币 {n} 发", en: "Balloons: 1 coin, {n} shots" } },
  { id: "counter", row: 0, x: 276, w: 104, name: { zh: "兑奖", en: "Prizes" }, scene: "counter" },
  /* out in the open right of the gate: tubs on the ground, nothing over them */
  { id: "fish", open: true, base: 396, x: 284, w: 80, name: { zh: "捞金鱼", en: "Goldfish" }, scene: "fish",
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
  { id: "candy", row: 1, x: 916, w: 92, name: { zh: "糖画", en: "Sugar art" }, scene: "candy",
    ask: { zh: "糖画：1 币转一次", en: "Sugar art: 1 coin, one spin" } },
  /* the train's station: its keeper at the gate's left post, the train waiting in front of them */
  { id: "train", station: true, base: 330, x: 150, w: 66, name: { zh: "小火车", en: "Train" } }
];
/* where feet may go: the two aisles under the lanes, the middle aisle from the gate up to the top lane, its way on
   up into the backyard, the yard itself, and the strip in front of the goldfish tubs outside the gate */
NM.YARD = { x: 20, y: -54, w: 976, h: 78 };   /* the backyard (22-yard.js), behind the upper lane's stalls */
NM.WALK = [
  { x: 6, y: 134, w: 1004, h: 42 },
  { x: 6, y: 290, w: 1004, h: 42 },
  { x: 216, y: 134, w: 48, h: 286 },
  { x: 216, y: 18, w: 48, h: 120 },
  NM.YARD,
  { x: 216, y: 396, w: 152, h: 24 }
];
NM.GATE = { x: 240, y: 404 };
NM.FENCE = 352;   /* the market's lower edge, open where the middle aisle goes out; the train's track runs inside it */
NM.stall = function (id) { for (var i = 0; i < NM.STALLS.length; i++) if (NM.STALLS[i].id === id) return NM.STALLS[i]; return null; };
NM.rounds = {   /* what one coin buys at each stall, tonight's events and the prizes counted in */
  hoop: function () { return 5 + (NM.has("bracelet") ? 1 : 0); },
  balloon: function () { return 8 + (NM.ev("shots") ? 2 : 0); },
  marble: function () { return 5 + (NM.has("bell") ? 1 : 0); },
  pusher: function () { return 10; },
  rc: function () { return NM.rc.DRIVE; },
  boat: function () { return NM.rc.DRIVE; },
  claw: function () { return 2; },
  candy: function () { return 1; }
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
  var MW = NM.MAP_W, MH = NM.MAP_H, X0 = NM.MAP_X0, X1 = NM.MAP_X1, Y0 = NM.MAP_Y0;
  var MIDX = 240, LANE = [NM.WALK[0], NM.WALK[1]], MIDA = NM.WALK[2];
  var p = { x: NM.GATE.x, y: NM.GATE.y, face: "up", step: 0, moving: false, v: { x: 0, y: 0 }, fall: 0, safe: 0, ouch: 0 };
  var cam = { x: 0, y: 0 }, crowd = [], spawnT = 0, banner = 0, here = null;
  var cast = null, castNight = -1, near = null, talk = null, petCool = 0;
  var train = null, ride = false;   /* the train lives as long as the app is open */
  /* passers-by riding the train (who), up to three a lap (owner, 2026-12-15: riding alone is no fun); boarded: the
     lap they got on for; lastTrips: laps seen, to let them off when it comes back */
  var riders = [], boarded = -1, lastTrips = 0;
  var yard = [], yardNear = null, KEEP = { x: 196, y: 330 };   /* KEEP: where the train's keeper stands */
  /* a forum owner calling out one of their own lines as you come up to their stall (owner, 2026-12-16):
     call = {s, text, t}; calledAt: stall id -> game.time of its last call, so walking past again is quiet for a while */
  var call = null, calledAt = {}, CALL_FOR = 2.6, CALL_AGAIN = 15;

  function base(s) { return s.base != null ? s.base : NM.ROWS[s.row]; }
  function stallCenter(s) { return s.x + s.w / 2; }
  /* the stall whose counter you stand at: in its aisle, close to the counter, in front of its middle */
  function nearStall() {
    for (var i = 0; i < NM.STALLS.length; i++) {
      var s = NM.STALLS[i], b = base(s);
      if (s.station) { if (Math.abs(p.x - KEEP.x) < 18 && p.y > KEEP.y - 18 && p.y < KEEP.y + 22) return s; continue; }
      if (p.y >= b && p.y < b + 26 && Math.abs(p.x - stallCenter(s)) < s.w / 2 - 6) return s;
    }
    return null;
  }
  /* the forum person keeping this stall tonight, when they wrote any lines */
  function talker(s) {
    if (!s || s.closed || (NM.isShop(s) && !NM.dishAt(s))) return null;
    var k = NM.keeperOf(s);
    return k && k.who && k.who.lines && k.who.lines.length ? k.who : null;
  }
  NM.stallTalker = talker;
  /* where the keeper's head is on screen: behind the counter, or the train's keeper by the station; a stall that
     draws no keeper (the fish tubs) gets the bubble over you */
  function keeperHead(s) {
    if (s.station) return { x: Math.round(KEEP.x - cam.x), y: Math.round(KEEP.y - cam.y + HUD) - 40 };
    if (s.open) return { x: Math.round(p.x - cam.x), y: Math.round(p.y - cam.y + HUD) - 44 };
    return { x: Math.round(s.x + s.w - 17 - cam.x), y: Math.round(base(s) - OLD_GROUND + 76 - cam.y + HUD) - 1 };
  }
  function callOut(s) {
    var w = talker(s);
    if (!w || NM.busy || (calledAt[s.id] != null && game.time - calledAt[s.id] < CALL_AGAIN)) return;
    calledAt[s.id] = game.time;
    call = { s: s, text: NM.nextLine(w), t: CALL_FOR };
  }
  function camTo(x, y, snap) {
    var tx = clamp(x - 80, X0, X1 - 160), ty = clamp(y - 112, Y0, MH - VIEW_H);   /* you low on the screen: the stalls are above */
    cam.x = snap ? Math.round(tx) : Math.round(LoGame.lerp(cam.x, tx, 0.14));
    cam.y = snap ? Math.round(ty) : Math.round(LoGame.lerp(cam.y, ty, 0.14));
  }

  /* ---- the people ---- */
  /* someone of tonight's cast who is not walking already */
  function freeWalker() {
    var on = [], i;
    for (i = 0; i < crowd.length; i++) if (crowd[i].who) on.push(crowd[i].who);
    on = on.concat(riders);
    var free = cast.filter(function (w) { return on.indexOf(w) < 0; });
    return free.length ? free[Math.floor(NM.rnd.next() * free.length)] : null;
  }
  function laneY(l) { return Math.round(rand(l.y + 6, l.y + l.h - 2)); }
  /* first: anywhere on the map; later: in from a side of a lane, or up from the gate */
  function spawn(first) {
    var w = { ph: rand(0, 1), turned: 0 };
    var r = NM.rnd.next(), dir = NM.rnd.next() < 0.5 ? -1 : 1;
    if (first && r >= 0.8 && r < 0.9) {   /* someone already strolling in the backyard */
      w.x = Math.round(rand(NM.YARD.x + 20, NM.YARD.x + NM.YARD.w - 20)); w.y = Math.round(rand(NM.YARD.y + 10, NM.YARD.y + NM.YARD.h - 4));
      w.vx = dir; w.vy = 0; w.yard = rand(8, 30);
    } else if (r < 0.8) {
      var l = LANE[NM.rnd.next() < 0.5 ? 0 : 1];
      w.y = laneY(l); w.vy = 0; w.vx = dir;
      w.x = first ? rand(20, MW - 20) : (dir > 0 ? X0 - 14 : X1 + 14);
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
    /* up the path from the top lane: into the backyard for a stroll (owner, 2026-12-15) */
    if (w.up && w.y <= NM.YARD.y + NM.YARD.h - 4) { w.up = false; w.yard = rand(10, 25); w.tx = null; }
    if (w.yard != null) { yardWalk(w, dt); return; }
    if (w.cool > 0) { w.cool -= dt; return; }
    if (w.mx == null) w.mx = MIDX + Math.round((w.ph - 0.5) * 32);   /* where in the middle aisle this one walks */
    if (w.vx && (ox - w.mx) * (w.x - w.mx) <= 0 && w.y > MIDA.y) {
      w.cool = 2;
      if (NM.rnd.next() < 0.3) {
        w.vx = 0; w.vy = w.y < MIDA.y + 60 ? (NM.rnd.next() < 0.4 ? -1 : 1) : (NM.rnd.next() < 0.5 ? -1 : 1);
        if (w.vy < 0 && w.y < MIDA.y + 60) w.up = true;
      }
      return;
    }
    if (w.vy) {
      for (var i = 0; i < 2; i++) {
        var l = LANE[i], ly = l.y + 6 + w.ph * (l.h - 8);
        if ((oy - ly) * (w.y - ly) > 0 || w.up) continue;
        if (i === 0 && w.vy < 0 && NM.rnd.next() < 0.35) { w.up = true; return; }   /* on up the path to the yard */
        if (i === 0 && w.vy < 0 || NM.rnd.next() < 0.4) {
          w.vy = 0; w.vx = NM.rnd.next() < 0.5 ? -1 : 1; w.cool = 2; return;
        }
      }
    }
  }
  /* a stroll in the backyard: to a free spot, across then up or down, a pause there, again until the time is up,
     then back to the top of the path and down it */
  function yardSpot(w) {
    var Yd = NM.YARD;
    for (var k = 0; k < 8; k++) {
      var x = clamp(Math.round(w.x + rand(-80, 80)), Yd.x + 14, Yd.x + Yd.w - 14), y = Math.round(rand(Yd.y + 10, Yd.y + Yd.h - 4)), ok = true;
      for (var i = 0; i < yard.length; i++) if (Math.abs(yard[i].x - x) < 24 && Math.abs(yard[i].y - y) < 16) ok = false;
      if (ok || k === 7) { w.tx = x; w.ty = y; return; }
    }
  }
  function yardWalk(w, dt) {
    if (w.yard > 0) w.yard -= dt;
    if (w.tx == null) yardSpot(w);
    var dx = w.tx - w.x, dy = w.ty - w.y;
    if (Math.abs(dx) > 1) { w.vx = dx > 0 ? 1 : -1; w.vy = 0; return; }
    if (Math.abs(dy) > 1) { w.vx = 0; w.vy = dy > 0 ? 1 : -1; return; }
    w.x = w.tx; w.y = w.ty; w.tx = null;
    if (w.home) { w.yard = null; w.home = false; w.vx = 0; w.vy = 1; w.mx = w.x; w.cool = 3; return; }   /* down the path */
    if (w.yard <= 0) { w.home = true; w.tx = MIDX + Math.round((w.ph - 0.5) * 24); w.ty = NM.YARD.y + NM.YARD.h - 2; return; }
    w.vx = 0; w.vy = 0.01; w.stop = rand(1, 4);   /* a look round, facing the market */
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

  /* something in the backyard close enough for a word, when nothing else is */
  function nearYard() {
    if (here || near) return null;
    for (var i = 0; i < yard.length; i++) {
      var o = yard[i];
      if (o.name && !o.leaving && Math.abs(o.x - p.x) < 26 && Math.abs(o.y - p.y) < 20) return o;
    }
    return null;
  }

  /* ---- drawing, in map coordinates (g.origin puts the camera on the screen) ---- */
  function world(g) { g.origin(-cam.x, HUD - cam.y); g.clip(cam.x, cam.y, 160, VIEW_H); }
  function screen(g) { g.origin(0, 0); g.clip(); }
  /* slabs of paving: one grid of 16 x 12 over the whole map, so the aisles meet in line */
  function pave(g, rx, ry, rw, rh) {
    g.rect(rx, ry, rw, rh, DARK);
    g.dither(rx, ry, rw, rh, INK, 1);
    for (var sx = rx + ((16 - ((rx % 16) + 16) % 16) % 16); sx < rx + rw; sx += 16) g.rect(sx, ry, 1, rh, INK);
    for (var sy = ry + ((12 - ((ry % 12) + 12) % 12) % 12); sy < ry + rh; sy += 12) g.rect(rx, sy, rw, 1, INK);
  }
  function drawGround(g) {
    var x0 = cam.x, y0 = cam.y, Yd = NM.YARD;
    g.rect(x0, y0, 160, VIEW_H, INK);
    /* the sky over the back: on 中秋 the full moon, then the roofs of the next streets, dark and far */
    NM.yardMoon(g);
    for (var bx = X0 - 8; bx < X1; bx += 40) {
      var k = Math.floor((bx + 400) / 40), hh = 12 + ((k * 37) & 7) * 2, by = Y0 + 32;
      g.rect(bx + 2, by - hh, 36, hh, DARK);
      for (var wy = by - hh + 3; wy < by - 2; wy += 5) for (var wx = bx + 6; wx < bx + 34; wx += 7)
        if (((wx + wy + k * 3) & 5) === 1) g.rect(wx, wy, 2, 2, MID);
    }
    /* the backyard's trodden earth, on behind the top lane's stalls */
    g.rect(X0, Yd.y - 12, X1 - X0, 120, DARK);
    for (var ey = Yd.y - 10; ey < Yd.y + 104; ey += 5) for (var ex = X0 + ((ey * 7) & 15); ex < X1; ex += 19) g.pixel(ex, ey, (ex + ey) % 3 ? INK : MID);
    /* sand everywhere nobody walks: around the stalls, past the fence, round the goldfish tubs (owner, 2026-12-15: no
       bare black ground); light, with pebbles and tufts of grass, so it reads as off the path */
    var sy0 = Math.max(y0, Yd.y + Yd.h + 2), sy1 = y0 + VIEW_H;
    if (sy1 > sy0) {
      g.rect(x0, sy0, 160, sy1 - sy0, MID);
      for (var gy = sy0 - (((sy0 % 4) + 4) % 4); gy < sy1; gy += 4)
        for (var gx = x0 - (((x0 % 4) + 4) % 4); gx < x0 + 160; gx += 4) {
          var hsh = ((gx * 73856093) ^ (gy * 19349663)) >>> 0, v = hsh % 23;
          if (v === 0) g.pixel(gx + (hsh >> 5) % 3, gy + (hsh >> 7) % 3, PAPER);
          else if (v === 1) g.pixel(gx + (hsh >> 5) % 3, gy + (hsh >> 7) % 3, DARK);
          else if (v === 2 && hsh % 5 === 0) { g.pixel(gx, gy, DARK); g.pixel(gx + 2, gy, DARK); g.pixel(gx + 1, gy - 1, DARK); }
        }
    }
    /* the aisles, the middle one on up into the yard and down past the gate, and the strip by the goldfish */
    pave(g, -6, NM.WALK[0].y - 10, MW + 12, NM.WALK[0].h + 12);
    pave(g, -6, NM.WALK[1].y - 10, MW + 12, NM.WALK[1].h + 12);
    pave(g, MIDA.x - 8, NM.WALK[3].y, MIDA.w + 16, MH - NM.WALK[3].y);
    var St = NM.WALK[5];
    pave(g, St.x, St.y - 6, St.w + 8, MH - St.y + 6);
    /* the edge of the market past the lower aisle, either side of the way out */
    var F = NM.FENCE;
    for (var fx = X0; fx < X1; fx += 6) {
      if (fx > MIDA.x - 8 && fx < MIDA.x + MIDA.w + 4) continue;
      g.rect(fx, F - 10, 2, 10, MID); g.pixel(fx, F - 11, PAPER);
    }
    g.rect(X0, F - 8, MIDA.x - 8 - X0, 1, MID); g.rect(MIDA.x + MIDA.w + 6, F - 8, X1, 1, MID);
    NM.drawTrack(g, x0 - 8, y0 - 8, x0 + 168, y0 + VIEW_H + 8);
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
    } else if (s.id === "candy") {
      /* the painter's wheel flat on the counter, its pointer turning slowly; finished pictures stuck in a straw post */
      NM.ellipse(g, cx - 6, 80, 22, 9, MID); NM.disc(g, cx - 6, 80, 20, 8, DARK);
      for (var sp = 0; sp < 8; sp++) { var sa = sp * Math.PI / 4; g.line(cx - 6, 80, Math.round(cx - 6 + Math.cos(sa) * 19), Math.round(80 + Math.sin(sa) * 7.5), INK); }
      var pa = t * 0.8;
      g.line(cx - 6, 80, Math.round(cx - 6 + Math.cos(pa) * 16), Math.round(80 + Math.sin(pa) * 6), PAPER);
      g.rect(sx + s.w - 14, 58, 5, 26, MID);
      for (var st2 = 0; st2 < 3; st2++) {
        var px = sx + s.w - 18 + st2 * 5, py = 54 - (st2 % 2) * 4;
        g.line(px + 2, py + 8, sx + s.w - 12, 66, DARK);
        NM.ellipse(g, px + 2, py + 3, 3, 3, PAPER);
      }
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
    if (s.station) { drawStation(g, s); return; }
    if (s.open) { drawTubs(g, s); return; }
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
  /* a stall's keeper standing, the whole figure, feet at (x, y) */
  var figs = {};
  function keeperFigure(g, s, x, y) {
    var k = NM.keeperOf(s); if (!k) return;
    var key = k.seed + (NM.sour[s.id] ? "s" : "");
    if (!figs[key]) figs[key] = NMPeople.render(k.look, { size: "street", dir: 0, frame: 0, mood: NM.sour[s.id] ? "sour" : "" });
    var f = figs[key];
    g.sprite(f, Math.round(x - f.ax), Math.round(y) - f.h);
  }
  /* the train's station: a sign on a low post by the gate's left post, the keeper beside it; the sign stays below the
     lower lane's counters (owner, 2026-12-15) */
  function drawStation(g, s) {
    var x = KEEP.x, y = KEEP.y;
    g.rect(x - 33, y - 24, 2, 24, MID); g.rect(x - 34, y - 1, 4, 1, PAPER);
    sign(g, x - 32, y - 38, NM.stallName(s));
    keeperFigure(g, s, x, y);
  }
  /* the goldfish out in the open: three big tubs on the ground, the keeper behind them, a lamp on a pole */
  function drawTubs(g, s) {
    var by = base(s), cx = s.x + s.w / 2, tt = game.time;
    /* the pole stands clear of the gate's right lantern post (owner, 2026-12-15) */
    g.rect(s.x + 20, by - 54, 2, 38, MID);
    glow(g, s.x + 21, by - 56);
    sign(g, s.x + 21, by - 72, NM.stallName(s));
    keeperFigure(g, s, cx + 20, by - 26);
    for (var i = 0; i < 3; i++) {
      var tx = s.x + 18 + i * 24, ty = by - 12 + (i % 2) * 2;
      NM.disc(g, tx, ty, 11, 5, MID); NM.disc(g, tx, ty, 9, 4, DARK); NM.ellipse(g, tx, ty, 11, 5, PAPER, "back");
      for (var f = 0; f < 3; f++) {
        var fx = tx + Math.round(Math.sin(tt * 0.9 + f * 2.1 + i) * 6), fy = ty - 1 + f;
        g.rect(fx, fy, 2, 1, (f + i) % 3 ? PAPER : MID);
      }
    }
    /* the bucket of paper scoops by the first tub */
    g.rect(s.x + 4, by - 10, 6, 7, DARK); g.frame(s.x + 4, by - 10, 6, 7, MID);
    for (var k = 0; k < 3; k++) g.pixel(s.x + 5 + k * 2, by - 12 - (k % 2), PAPER);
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
  /* who sits in a car: the middle car takes the first two passers-by, the last car you or the third */
  function seated(pc) {
    if (!pc.last) return riders.slice(0, 2);
    return ride ? [NM.me()] : riders.slice(2, 3);
  }
  var gNow = null;
  function seatClip(y) { if (y == null) world(gNow); else gNow.clip(cam.x, cam.y, 160, Math.max(0, y - cam.y)); }
  /* everything that stands on the map, back to front by where its feet are */
  function drawStanding(g) {
    var list = [];
    gNow = g;
    for (var i = 0; i < NM.STALLS.length; i++) list.push({ y: base(NM.STALLS[i]), s: NM.STALLS[i] });
    for (var j = 0; j < crowd.length; j++) list.push({ y: crowd[j].y, w: crowd[j] });
    list.push({ y: p.y + 0.5, kid: true });
    list.push({ y: NM.FENCE, gate: true });
    if (train) NM.trainPieces(train).forEach(function (pc) { list.push({ y: pc.at.dy ? pc.at.y + pc.half : pc.at.y, pc: pc }); });
    for (var yi = 0; yi < yard.length; yi++) if (yard[yi].x > cam.x - 80 && yard[yi].x < cam.x + 240) list.push({ y: yard[yi].y, yd: yard[yi] });
    list.sort(function (a, b) { return a.y - b.y; });
    var lit = [false, false];
    for (var k = 0; k < list.length; k++) {
      var o = list[k];
      for (var r = 0; r < 2; r++) if (!lit[r] && o.y > NM.ROWS[r]) { drawLights(g, r); lit[r] = true; }
      if (o.s) drawStall(g, o.s);
      else if (o.w) { if (o.w.pet) drawPet(g, o.w); else drawPerson(g, o.w); }
      else if (o.kid) drawKid(g);
      else if (o.pc) NM.drawTrainPiece(g, train, o.pc, seatClip, o.pc.car ? seated(o.pc) : null);
      else if (o.yd) o.yd.draw(g, o.yd, game.time);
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
    for (var j = 0; j < yard.length; j++) if (yard[j].say > 0) bubble(g, Math.round(yard[j].x - cam.x), Math.round(yard[j].y - cam.y + HUD) - 34, t((yard[j].sayLine || yard[j].line)[0], (yard[j].sayLine || yard[j].line)[1]));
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
      var hint = train.mode === "go" && train.s > NM.TRAIN.LAP - 160 ? t("快到站了", "Nearly back") : offAt() ? t("B 下车", "B: get off") : t("坐稳了", "Hold on");
      var hw = g.measure(hint) + 12;
      /* the hint goes where it does not cover you: at the bottom when your car is in the top half of the view (owner,
         2026-12-15) */
      var sy = NM.trainSeat(train).y - cam.y + HUD, hy = sy < 80 ? 144 - 20 : HUD + 3;
      g.window(80 - hw / 2, hy, hw, 16, { thin: true }); g.text(hint, 80, hy + 1, { align: "center" });
      return;
    }
    if (NM.busy || talk) return;
    if (call && here === call.s) { var hd = keeperHead(here); bubble(g, hd.x, hd.y, call.text); return; }
    var text;
    if (here) text = NM.promptName(g, here);
    else if (near && !(near.say > 0)) text = near.pet ? T(NM.ANIMALS[near.pet].name) : NM.whoName(near.who);
    else if (yardNear && !(yardNear.say > 0)) text = t(yardNear.name[0], yardNear.name[1]);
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
    var yb = NM.yardBanner();
    if (yb) rows.push(yb);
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
  function word(o) { o.say = 2.2; sfx("tap"); }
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
    call = null;
    await NM.greet(s);
    if (NM.isShop(s)) { await NM.eat(s); NM.busy = false; return; }
    if (s.id === "stage") {
      if (!NM.S.show) { await game.say(t("今晚戏台没有演出，大幕拉着。", "No show tonight. The curtain is drawn.")); NM.busy = false; return; }
      NM.busy = false; sfx("tap"); game.go("show", {}); return;
    }
    if (s.id === "train") {
      if (train.mode !== "wait") { await game.say(t("小火车绕夜市跑一圈，等它回站。", "The train is going round the market. Wait for it to come back.")); NM.busy = false; return; }
      var r = await game.choose([t("坐一圈", "Ride"), t("算了", "Not now")], { title: t("小火车：绕一圈，免费", "Train: once round, free") });
      NM.busy = false;
      if (r === 0 && train.mode === "wait") {
        ride = true; ride0 = train.trips; train.t = 1.2; here = null; sfx("ok");
        if (riders.length > 2) letOff(riders.splice(2));   /* the last car's seat is yours */
      }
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
    yard = NM.yardThings();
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
      t("票可以去中间过道顶上右手边兑奖。想再来，去下面的换币摊开下一晚。", "Swap tickets at the prize counter, top of the middle aisle on the right. The coin booth below starts a new night.")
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
  function underTrain(x, y) { return train && NM.trainCovers(train, x, y); }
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
    var kd = NM.bumpKid(p, yard);
    if (kd) { kidBump(kd); return; }
    var w = NM.bump(p, crowd);
    if (!w) return;
    var right = p.v.x > 0 || (p.v.x === 0 && p.face !== "left");
    w.down = NM.DOWN_TIME; w.ouch = 1.4; w.fellRight = right; w.say = 0;
    p.fall = NM.FALL_TIME; p.ouch = 1.4; p.fellRight = right; p.v = { x: 0, y: 0 }; p.moving = false;
    sfx("thud"); game.shake(2, 0.2);
  }
  /* a kid in the yard you ran into: kids never fall. The yo-yo kid takes your wheels ("拿来吧你！"), so the rental
     counts you as not having rented tonight; the others cry and go home to mum, not back tonight (owner, 2026-12-15) */
  function kidBump(o) {
    p.v = { x: 0, y: 0 }; p.moving = false; p.safe = 1.2;
    if (o.kid.does === "grab") {
      NM.S.wheels = ""; NM.S.wheelsOn = false; NM.save();
      o.say = 2.6; o.sayLine = ["拿来吧你！", "Mine now!"]; o.line = ["这是我的了！", "They're mine now!"];
      sfx("nope");
    } else {
      o.leaving = 4; o.say = 2.6; o.sayLine = ["呜……我要找妈妈！", "Waaah! I want my mum!"]; o.draw = NM.yardHome;
      NM.S.home[o.id] = 1; NM.save();
      sfx("thud");
    }
  }
  /* someone (you, unless you ride, or a walker) on the track just ahead of the engine */
  function blocked(tr) {
    if (!ride && NM.trainAhead(tr, p.x, p.y)) return true;
    for (var i = 0; i < crowd.length; i++) if (NM.trainAhead(tr, crowd[i].x, crowd[i].y)) return true;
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
  /* where B would set you down from the train: the lower aisle along the bottom, the backyard along the top */
  function offAt() {
    var a = NM.trainSeat(train), Tr = NM.TRAIN;
    if (a.dy) return null;
    if (a.y === Tr.RB && a.x > 10 && a.x < MW - 10) return { x: a.x, y: LANE[1].y + LANE[1].h - 4 };
    if (a.y === Tr.RT && a.x > NM.YARD.x + 4 && a.x < NM.YARD.x + NM.YARD.w - 4) return { x: a.x, y: NM.YARD.y + 2 };
    return null;
  }
  /* on the train: the view follows your car; B gets off where it can, the station ends the ride */
  function riding(dt) {
    var seat = NM.trainSeat(train);
    p.x = seat.x; p.y = seat.y - 4; p.moving = false;
    camTo(seat.x, seat.y - 12, false);
    if (train.mode === "wait") {
      if (train.trips > ride0) {   /* back at the station */
        ride = false; p.face = "down";
        p.x = KEEP.x - 20; p.y = KEEP.y - 4; sfx("ok");
      }
      return;
    }
    var off = game.pressed("b") && offAt();
    if (off) { ride = false; p.x = off.x; p.y = off.y; p.face = "down"; sfx("tap"); }
  }
  var ride0 = 0;
  /* a passer-by gets off at the station and walks on along the lower aisle */
  function letOff(list) {
    list.forEach(function (who, i) {
      crowd.push({ ph: rand(0, 1), turned: 0, who: who, sp: rand(12, 22), x: KEEP.x - 12 - i * 10, y: KEEP.y - 6 - i * 3,
        vx: NM.rnd.next() < 0.5 ? -1 : 1, vy: 0, stop: 0.5 + i * 0.5 });
    });
  }
  /* before the train leaves, people from near the station get on, and others who were waiting in line; when it is back
     they get off */
  function trainPeople() {
    if (train.trips !== lastTrips) { lastTrips = train.trips; letOff(riders); riders = []; }
    if (train.mode !== "wait" || train.t > 2.5 || boarded === train.trips) return;
    boarded = train.trips;
    var seats = (ride ? 2 : 3) - riders.length, want = Math.min(seats, 1 + Math.floor(NM.rnd.next() * 3));
    for (var i = crowd.length - 1; i >= 0 && want > 0; i--) {
      var w = crowd[i];
      if (!w.who || w.pet || w.stop || w.down > 0 || (talk && talk.w === w)) continue;
      if (Math.abs(w.x - KEEP.x) > 80 || Math.abs(w.y - KEEP.y) > 40) continue;
      crowd.splice(i, 1); riders.push(w.who); want--;
    }
    while (want-- > 0) { var who = freeWalker(); if (!who) break; riders.push(who); }
  }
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
      if (!cast || castNight !== NM.S.night) { cast = NM.pickCast(); castNight = NM.S.night; }   /* once each time the app opens, and on a new night: who keeps a stall changes with tonight's food */
      if (!train) train = NM.newTrain();
      if (ride) { ride = false; train.s = 0; train.mode = "wait"; train.t = 4; riders = []; boarded = -1; }
      lastTrips = train.trips;
      yard = NM.yardThings();
      talk = null; near = null; p.v = { x: 0, y: 0 }; p.fall = 0; p.ouch = 0;
      crowd = []; for (var i = 0; i < 10; i++) spawn(true);
      here = nearStall(); banner = 0; call = null;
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
        if (w.x < X0 - 30 || w.x > X1 + 30 || w.y > MH + 30 || w.y < NM.YARD.y - 30) crowd.splice(i, 1);
      }
      NM.trainStep(train, dt, { hold: !ride && here && here.id === "train", block: blocked });
      trainPeople();
      for (var yi = yard.length - 1; yi >= 0; yi--) {
        var yo = yard[yi];
        if (yo.say > 0) { yo.say -= dt; if (yo.say <= 0) yo.sayLine = null; }
        if (yo.leaving > 0) { yo.x -= 26 * dt; yo.leaving -= dt; if (yo.leaving <= 0) yard.splice(yi, 1); }   /* off home to mum */
      }
      if (ride) { riding(dt); return; }
      petCool -= dt;
      if (call) { call.t -= dt; if (call.t <= 0 || here !== call.s) call = null; }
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
      if (here && here !== was) { sfx("tick"); callOut(here); }
      near = nearTalker();
      yardNear = nearYard();
      var tapped = NM.worldTap() ? touchAt() : null;
      if (yardNear && game.pressed("a")) { if (yardNear.photo) NM.photoAsk(yardNear); else word(yardNear); return; }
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
  NM.streetState = function () { return { crowd: crowd, p: p, talk: talk, cast: cast, cam: cam, train: train, ride: ride, riders: riders, yard: yard, call: call }; };
  game.scene("street", STREET);
})();
