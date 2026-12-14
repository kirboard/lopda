/* 夜市 / Night Market: the street. A side view of one night-market lane: bulbs strung overhead, five stalls and
   the coin booth, people walking past in front and behind. Left / right walk, up or A at a stall goes in.
   The people behind are tonight's cast (18-crowd.js): forum people talk when you meet them, the rest walk by,
   and a cat or a dog sometimes crosses the street.
   MIT License. */
NM.STREET_W = 548;
NM.STALLS = [
  { id: "booth", x: 6, w: 52, name: { zh: "换币", en: "Coins" } },
  { id: "hoop", x: 72, w: 80, name: { zh: "套圈", en: "Rings" }, scene: "hoop",
    ask: { zh: "套圈：1 币 {n} 个圈", en: "Ring toss: 1 coin, {n} rings" } },
  { id: "balloon", x: 164, w: 80, name: { zh: "打气球", en: "Balloons" }, scene: "balloon",
    ask: { zh: "打气球：1 币 {n} 发", en: "Balloons: 1 coin, {n} shots" } },
  { id: "fish", x: 256, w: 80, name: { zh: "捞金鱼", en: "Goldfish" }, scene: "fish",
    ask: { zh: "捞金鱼：1 币 2 张纸网", en: "Goldfish: 1 coin, 2 paper scoops" } },
  { id: "marble", x: 348, w: 80, name: { zh: "弹珠台", en: "Marbles" }, scene: "marble",
    ask: { zh: "弹珠台：1 币 {n} 颗珠", en: "Marble board: 1 coin, {n} marbles" } },
  { id: "counter", x: 440, w: 104, name: { zh: "兑奖", en: "Prizes" }, scene: "counter" }
];
NM.stall = function (id) { for (var i = 0; i < NM.STALLS.length; i++) if (NM.STALLS[i].id === id) return NM.STALLS[i]; return null; };
NM.rounds = {   /* what one coin buys at each stall, tonight's events and the prizes counted in */
  hoop: function () { return 5 + (NM.has("bracelet") ? 1 : 0); },
  balloon: function () { return 8 + (NM.ev("shots") ? 2 : 0); },
  marble: function () { return 5 + (NM.has("bell") ? 1 : 0); }
};

(function () {
  var A = NM.ART;
  var GROUND = 114, FEET = 132;
  var p = { x: 30, dir: 1, step: 0, moving: false };
  var cam = 0, crowd = [], spawnT = 0, banner = 0, here = null;
  var cast = null, near = null, talk = null, petCool = 0;

  function stallCenter(s) { return s.x + s.w / 2; }
  function nearStall() {
    for (var i = 0; i < NM.STALLS.length; i++) {
      var s = NM.STALLS[i];
      if (Math.abs(p.x - stallCenter(s)) < s.w / 2 - 6) return s;
    }
    return null;
  }
  /* someone of tonight's cast who is not on the street already */
  function freeWalker() {
    var on = [], i;
    for (i = 0; i < crowd.length; i++) if (crowd[i].who) on.push(crowd[i].who);
    var free = cast.filter(function (w) { return on.indexOf(w) < 0; });
    return free.length ? free[Math.floor(NM.rnd.next() * free.length)] : null;
  }
  function spawn(first) {
    var fg = !first && NM.rnd.next() < 0.18, dir = NM.rnd.next() < 0.5 ? -1 : 1;
    var x = first ? rand(0, NM.STREET_W) : (dir > 0 ? cam - 30 : cam + 190);
    if (fg) { crowd.push({ x: x, dir: dir, sp: rand(34, 44), kind: NM.rnd.next() < 0.25 ? "child" : "adult", fg: true, ph: rand(0, 1) }); return; }
    /* now and then a cat or a dog, never two at once */
    var pets = crowd.some(function (w) { return w.pet; });
    if (!first && !pets && petCool <= 0 && NM.rnd.next() < 0.12) {
      petCool = rand(40, 80);
      crowd.push({ x: x, dir: dir, sp: rand(20, 30), pet: NM.rnd.next() < 0.5 ? "cat" : "dog", ph: rand(0, 1), say: 0 });
      return;
    }
    var who = freeWalker();
    if (who) crowd.push({ x: x, dir: dir, sp: rand(12, 22), who: who, ph: rand(0, 1) });
  }
  /* a forum person or an animal close enough to talk to, when no stall is in front of you */
  function nearTalker() {
    if (here) return null;
    var best = null, bd = 14;
    for (var i = 0; i < crowd.length; i++) {
      var w = crowd[i];
      if (w.fg || !(w.pet || (w.who && w.who.forum))) continue;
      var d = Math.abs(w.x - p.x);
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  }

  /* ---- drawing ---- */
  function drawSky(g) {
    g.rect(0, HUD, 160, GROUND - HUD, INK);
    /* far roofs, half speed */
    var off = Math.floor(cam * 0.5);
    for (var bx = -((off) % 48) - 48; bx < 160; bx += 48) {
      var k = Math.floor((bx + off) / 48), hh = 10 + ((k * 37) & 7) * 2;
      g.rect(bx, 44 - hh, 44, hh, DARK);
      for (var wy = 44 - hh + 3; wy < 42; wy += 5) for (var wx = bx + 4; wx < bx + 40; wx += 7)
        if (((wx + wy + k * 3) & 5) === 1) g.rect(wx, wy, 2, 2, MID);
    }
    g.rect(0, 44, 160, GROUND - 44, INK);
  }
  function drawLights(g) {
    var y0 = HUD + 3, span = 60;
    for (var x = 0; x < 160; x++) {
      var wx = x + cam, ph = ((wx % span) + span) % span / span, sag = Math.round(Math.sin(ph * Math.PI) * 6);
      g.pixel(x, y0 + sag, DARK);
      if (((wx % 12) + 12) % 12 === 6) {
        var on = (Math.floor(game.time * 3) + Math.floor(wx / 12)) % 4 !== 0;
        g.rect(x - 1, y0 + sag + 1, 3, 3, on ? PAPER : DARK);
        if (on) { g.pixel(x - 2, y0 + sag + 2, MID); g.pixel(x + 2, y0 + sag + 2, MID); g.pixel(x, y0 + sag + 4, MID); }
      }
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
    if (s.id === "hoop") {
      for (var r = 0; r < 3; r++) for (var c = 0; c < 5; c++) {
        var ix = sx + 12 + c * 12 + (r % 2) * 6, iy = 72 + r * 6;
        g.rect(ix, iy, 4, 4 - (r === 0 ? 1 : 0), r === 1 ? MID : PAPER);
      }
      for (var k = 0; k < 4; k++) NM.ellipse(g, sx + 10 + k * 5, 64, 4, 2, PAPER);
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
    }
  }
  function drawStall(g, s) {
    var sx = Math.round(s.x - cam);
    if (sx > 160 || sx + s.w < 0) return;
    /* the dark inside and the posts */
    g.rect(sx + 2, 52, s.w - 4, GROUND - 52, INK);
    g.rect(sx, 40, 2, GROUND - 40, DARK); g.rect(sx + s.w - 2, 40, 2, GROUND - 40, DARK);
    display(g, s, sx);
    if (s.id !== "booth") g.sprite(A.keeper, sx + s.w - 22, 81);
    /* the counter front */
    g.rect(sx, 92, s.w, GROUND - 92, MID);
    for (var k = sx + 4; k < sx + s.w; k += 8) g.rect(k, 94, 1, GROUND - 94, DARK);
    g.rect(sx, 92, s.w, 2, PAPER);
    g.rect(sx, GROUND - 2, s.w, 2, DARK);
    awning(g, sx, s.w, 42);
    glow(g, sx + Math.floor(s.w / 2), 57);
    sign(g, sx + s.w / 2, 26, T(s.name));
  }
  function drawWalker(g, w, ground) {
    if (w.pet) return drawPet(g, w, ground + 4);
    if (w.who) return drawPerson(g, w, ground);
    var spr = w.kind === "child" ? A.child : (Math.floor(game.time * w.sp / 8 + w.ph * 4) % 2 ? A.adult2 : A.adult);
    var x = Math.round(w.x - cam - spr.w / 2), y = ground - spr.h;
    if (w.fg) { NM.spriteScaled(g, spr, w.x - cam, ground, 2.2, { color: INK }); return; }
    g.sprite(spr, x, y, { flip: w.dir < 0, color: DARK });
    if (w.balloon) {
      var bx = x + (w.dir > 0 ? spr.w : -2), by = y - 14 + Math.round(Math.sin(game.time * 2 + w.ph * 6));
      g.line(bx + 1, by + 6, bx + 1, y + 4, DARK);
      NM.disc(g, bx + 1, by + 2, 3, 4, MID);
    }
  }
  /* a person of the cast at street size, by their feet; the walk is step, stand, other step, stand */
  function drawPerson(g, w, ground) {
    var fr = NM.walkFrames(w.who), k = w.stop ? 0 : [1, 0, 2, 0][Math.floor((game.time * w.sp) / 4 + w.ph * 4) % 4];
    var spr = fr[k], flip = w.dir < 0, ax = flip ? spr.w - 1 - fr[0].ax : fr[0].ax;
    g.sprite(spr, Math.round(w.x - cam - ax), ground - spr.h, { flip: flip });
  }
  function drawPet(g, w, ground) {
    var A2 = NM.ANIMALS[w.pet], spr = !w.stop && Math.floor(game.time * w.sp / 5 + w.ph * 2) % 2 ? A2.frames.b : A2.frames.a;
    var x = Math.round(w.x - cam - spr.w / 2), y = ground - spr.h;
    g.sprite(spr, x, y, { flip: w.dir < 0 });
  }
  /* what a cat or a dog says, over everything on the street */
  function drawSays(g) {
    for (var i = 0; i < crowd.length; i++) {
      var w = crowd[i];
      if (w.pet && w.say > 0) bubble(g, Math.round(w.x - cam), GROUND + 1, T(NM.ANIMALS[w.pet].says));
    }
  }
  function bubble(g, cx, by, text) {
    var w = g.measure(text) + 8, x = clamp(Math.round(cx - w / 2), 2, 158 - w), y = by - 16;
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
    var name = talk.who.id, nw = Math.min(140, g.measure(name) + 8), nx = 150 - nw;
    g.window(nx, 98, nw, 16, { thin: true });
    g.text(name, nx + 4, 99);
    g.window(4, 112, 152, 30);
    g.text(talk.line, 10, 120);
    if (Math.floor(game.time * 2) % 2) g.arrow(146, 134, "down");
  }
  function drawRoad(g) {
    g.rect(0, GROUND, 160, 144 - GROUND, DARK);
    g.rect(0, GROUND, 160, 1, MID);
    for (var x = -((Math.floor(cam)) % 16); x < 160; x += 16) g.rect(x, GROUND + 1, 1, 144 - GROUND, INK);
    g.dither(0, GROUND + 6, 160, 144 - GROUND - 6, INK, 1);
  }
  function drawKid(g) {
    var spr = here && !p.moving ? A.kidBack : p.moving && Math.floor(p.step * 6) % 2 ? A.kid2 : A.kid;
    g.sprite(spr, Math.round(p.x - cam - 5), FEET - 16, { flip: p.dir < 0 });
  }
  function drawPrompt(g) {
    if (NM.busy || talk) return;
    if (!here && near) {
      if (near.say > 0) return;
      var who = near.pet ? T(NM.ANIMALS[near.pet].name) : near.who.id;
      var tw = g.measure(who) + 16, tx = clamp(Math.round(p.x - cam - tw / 2), 2, 158 - tw);
      g.window(tx, FEET - 34, tw, 16, { thin: true });
      g.arrow(tx + 4, FEET - 29, "down");
      g.text(who, tx + 12, FEET - 33);
      return;
    }
    if (!here) return;
    var text = T(here.name), w = g.measure(text) + 16, x = Math.round(p.x - cam - w / 2), y = FEET - 34;
    x = clamp(x, 2, 158 - w);
    g.window(x, y, w, 16, { thin: true });
    g.arrow(x + 4, y + 5, "down");
    g.text(text, x + 12, y + 1);
  }
  function drawBanner(g) {
    if (banner <= 0) return;
    var S = NM.S, h = 50, y = Math.round(HUD + 6 - Math.max(0, banner - 3.6) * 120);
    g.window(8, y, 144, h);
    g.text(t("第 {n} 晚", "Night {n}", { n: S.night }), 80, y + 5, { align: "center" });
    for (var i = 0; i < S.events.length; i++) g.text(NM.eventText(S.events[i]), 80, y + 19 + i * 13, { align: "center", color: DARK });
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
      await game.say(t("今晚的币用完了。去兑奖，或回入口开下一晚。", "No coins left tonight. Swap tickets, or start a new night at the booth."));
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
    game.after(2.6, function () { if (game.top() === STREET) game.music(NM.MUSIC.street); });
  }
  async function nightOver() {
    NM.busy = true;
    var S = NM.S;
    S.endShown = S.night; NM.save();
    sfx("ringed");
    await game.say([
      t("第 {n} 晚的币花完了。今晚赢了 {t} 票。", "Night {n} is spent. You won {t} tickets.", { n: S.night, t: S.nightTix }),
      S.nightTix >= S.best && S.nightTix > 0 ? t("这是你最好的一晚！", "Your best night yet!") : t("最好的一晚：{b} 票。", "Best night: {b} tickets.", { b: S.best }),
      t("票可以去右边兑奖。想再来，回入口开下一晚。", "Swap tickets at the counter on the right. The booth starts a new night.")
    ]);
    NM.busy = false;
  }

  /* START on the street: keep walking, look at the prize shelf, or go back to the title */
  async function pauseMenu() {
    NM.busy = true; sfx("tap");
    var i = await game.choose([t("继续逛", "Keep walking"), t("奖品架", "My prizes"), t("回标题页", "Title screen")], { title: t("菜单", "Menu") });
    NM.busy = false;
    if (i === 1) game.go("shelf", { from: "street", x: p.x });
    else if (i === 2) game.go("title");
  }

  var STREET = {
    enter: function (args) {
      args = args || {};
      NM.bands = null; NM.fxClear();
      NM.leave(function () { game.go("title"); });
      var at = args.at ? NM.stall(args.at) : null;
      if (at) { p.x = stallCenter(at); p.dir = 1; }
      else if (args.x != null) p.x = args.x;
      else if (args.start) p.x = 34;
      cam = clamp(p.x - 80, 0, NM.STREET_W - 160);
      if (!cast) cast = NM.pickCast();   /* once each time the app opens */
      talk = null; near = null;
      crowd = []; for (var i = 0; i < 7; i++) spawn(true);
      here = nearStall(); banner = 0;
      game.ambience(null);
      if (NM.S.night === 0) { newNight(); return; }
      game.music(NM.MUSIC.street);
      if (args.from && NM.S.coins <= 0 && NM.S.endShown !== NM.S.night) game.after(0.5, nightOver);
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      if (banner > 0) { banner -= dt; if (banner > 0.4 && banner < 3.6 && (game.pressed("a") || game.pressed("b"))) banner = 0.4; }
      for (var i = crowd.length - 1; i >= 0; i--) {
        var w = crowd[i];
        if (w.say > 0) w.say -= dt;
        if (typeof w.stop === "number") { w.stop -= dt; if (w.stop <= 0) w.stop = false; }
        if (!w.stop) w.x += w.dir * w.sp * dt;
        if (w.x < cam - 60 || w.x > cam + 220) crowd.splice(i, 1);
      }
      petCool -= dt;
      spawnT -= dt; if (spawnT <= 0) { spawnT = rand(0.8, 2.4); if (crowd.length < 10) spawn(false); }
      if (talk) {
        if (game.pressed("a") || game.pressed("b") || NM.worldTap()) endTalk();
        return;
      }
      if (NM.busy) return;
      if (game.pressed("start")) { pauseMenu(); return; }
      var dx = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      var tap = NM.worldTap(true) && !here ? game.pointer.x + cam : null;
      if (!dx && NM.worldTap(true)) {
        var tx = game.pointer.x + cam;
        if (Math.abs(tx - p.x) > 8) dx = tx > p.x ? 1 : -1;
      }
      p.moving = !!dx;
      if (dx) {
        p.dir = dx; p.x = clamp(p.x + dx * 52 * dt, 14, NM.STREET_W - 14);
        var before = Math.floor(p.step * 6); p.step += dt; if (Math.floor(p.step * 6) !== before && Math.floor(p.step * 6) % 2 === 0) sfx("step");
      }
      cam = clamp(Math.round(LoGame.lerp(cam, p.x - 80, 0.12)), 0, NM.STREET_W - 160);
      var was = here; here = nearStall();
      if (here && here !== was) sfx("tick");
      near = nearTalker();
      if (near && !here && (game.pressed("a") || game.pressed("up") || (NM.worldTap() && Math.abs(game.pointer.x + cam - near.x) <= 14))) { meet(near); return; }
      if (here && (game.pressed("a") || game.pressed("up") || (NM.worldTap() && Math.abs(game.pointer.x + cam - p.x) <= 12))) interact();
      void tap;
    },
    draw: function (g) {
      drawSky(g);
      drawLights(g);
      for (var i = 0; i < NM.STALLS.length; i++) drawStall(g, NM.STALLS[i]);
      drawRoad(g);
      for (var j = 0; j < crowd.length; j++) if (!crowd[j].fg) drawWalker(g, crowd[j], GROUND + 6);
      drawKid(g);
      drawSays(g);
      for (var k = 0; k < crowd.length; k++) if (crowd[k].fg) drawWalker(g, crowd[k], 168);
      NM.fxDraw(g);
      drawPrompt(g);
      drawTalk(g);
      NM.hud(g, t("第{n}晚", "Night {n}", { n: NM.S.night }));
      drawBanner(g);
    }
  };
  /* for the tests: who is on the street, where you stand, whom you are talking to */
  NM.streetState = function () { return { crowd: crowd, p: p, talk: talk, cast: cast }; };
  game.scene("street", STREET);
})();
