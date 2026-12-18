/* 中年修炼手册 / MidLife: twelve more hobbies that had borrowed a shared mechanic now play their own way: putting
   the phone down at bedtime, haggling at the market, tossing the wok, the volume against the neighbour, screws by
   their driver, painting the wall, copying a word to its meaning, strokes in their order with ink on the brush,
   copying a picture cell by cell, swinging the birdcage on the morning walk, a cricket held still for the gecko,
   and shuffling along the wall with the sun. Each round sets R.want for the tests' bot, as in src/50-own.js.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, one = ML.one, room = ML.room, sky = ML.sky, out = ML.ownOut, dirHit = ML.dirHit, arrow = ML.arrow;
  var DX = { left: -1, right: 1, up: 0, down: 0 }, DY = { left: 0, right: 0, up: -1, down: 1 };
  function toward(dx, dy) { return dx ? (dx < 0 ? "left" : "right") : dy ? (dy < 0 ? "up" : "down") : null; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /* left / right held (or the pointer held on that side of x) as -1, 0 or 1; a press alone is a small step */
  function lr(x) {
    if (game.pressed("left")) return -2;
    if (game.pressed("right")) return 2;
    if (game.btn("left")) return -1;
    if (game.btn("right")) return 1;
    if (ML.worldTap(true)) { var px = game.pointer.x; return px < x - 3 ? -1 : px > x + 3 ? 1 : 0; }
    return 0;
  }
  function thick(g, x1, y1, x2, y2, tone, w) {
    var n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (var i = 0; i <= n; i++) g.rect(Math.round(x1 + (x2 - x1) * i / n) - (w >> 1), Math.round(y1 + (y2 - y1) * i / n) - (w >> 1), w, w, tone);
  }

  /* ---------------- 短视频: the thumb swipes by itself; only an ad or a loading screen lets you put it down ---------------- */
  var CLIPS = [["一只猫在弹琴", "A cat at a piano"], ["三分钟看完一部电影", "A whole film in 3 min"], ["震惊！", "Shocking!"], ["教你做红烧肉", "Braised pork, fast"],
    ["中年人必看", "Must-see after 40"], ["猜猜后面发生了什么", "Guess what happens"], ["空军合集", "Fishing fails"], ["老歌新唱", "An old song, sung new"]];
  var DULL = [["广告", "Advert"], ["加载中", "Loading"]];
  function clipNext(R) { R.k += 1; R.age = 0; R.dull = R.k > 2 && ML.rnd.next() < 0.3 ? 1 + Math.floor(ML.rnd.next() * 2) : 0; }
  ML.round("video", {
    time: 0, floor: INK,
    tip: function () {
      return [t("睡前刷一会儿短视频，就一会儿。手指自己在划。", "A few clips before bed. Your thumb swipes by itself."),
        t("A 放下手机。只有广告和加载的时候放得下。A 开始", "A puts the phone down, but only on an advert or while loading. A to start")];
    },
    start: function (R) { R.min = 0; R.k = -1; R.seen = 0; clipNext(R); },
    hud: function (R) { var m = 23 * 60 + R.min; return t("短视频 · {h}:{m}", "Clips · {h}:{m}", { h: Math.floor(m / 60) % 24, m: ("0" + m % 60).slice(-2) }); },
    update: function (R, dt) {
      R.age += dt; R.min += dt * 6;
      R.want = R.dull && R.age > 0.15 ? "a" : null;
      if (R.age > (R.dull ? 1.1 : 1.6)) { R.seen += 1; clipNext(R); sfx("tick"); }
      if (ML.hit()) {
        if (R.dull) { R.over = true; sfx("ok"); return; }
        R.min += 10; sfx("err"); ML.pop(one([t("就看完这个", "Just this one"), t("下一个更好看", "The next one's better")]), 80, 60);
      }
      if (R.min >= 180) { R.min = 180; R.over = true; }
    },
    draw: function (g, R) {
      g.clear(INK); g.dither(0, 100, 160, 44, DARK, 1);
      g.rect(50, 20, 60, 110, DARK); g.frame(49, 19, 62, 112, MID);
      var off = Math.round(Math.max(0, 0.15 - R.age) / 0.15 * 98), y = 24 + off;
      g.clip(52, 24, 56, 98);
      if (R.dull) {
        g.rect(52, y, 56, 98, DARK);
        if (R.dull === 2) for (var i = 0; i < 3; i++) g.rect(70 + i * 8, y + 44, 4, 4, Math.floor(R.age * 4) % 3 === i ? PAPER : MID);
        else { g.rect(60, y + 20, 40, 30, MID); g.dither(60, y + 20, 40, 30, PAPER, 2); }
        g.text(L(DULL[R.dull - 1]), 80, y + 60, { align: "center", color: PAPER });
      } else {
        var c = CLIPS[R.k % CLIPS.length];
        g.rect(52, y, 56, 98, R.k % 2 ? MID : PAPER);
        g.circle(80, y + 30, 11, DARK, true); g.rect(70, y + 42, 20, 16, DARK);
        g.wrap(L(c), 52).forEach(function (l, j) { g.text(l, 80, y + 60 + j * 13, { align: "center", color: INK }); });
      }
      g.clip();
    },
    end: function (R) {
      var left = Math.round(180 - R.min), m = 23 * 60 + Math.round(R.min);
      return out("video", R, left, [0, 40, 100], [t("{h}:{m} 放下了手机", "Phone down at {h}:{m}", { h: Math.floor(m / 60) % 24, m: ("0" + m % 60).slice(-2) }),
        [t("天快亮了。一条都想不起来。", "Nearly dawn. Not one clip comes back.")],
        [t("过了零点才放下。眼睛有点干。", "Down after midnight. Dry eyes.")],
        [t("早早放下了，还睡了个整觉。", "Down early. A whole night's sleep.")]]);
    }
  });

  /* ---------------- 买菜: lower your offer while she smiles; push past her limit and she won't sell ---------------- */
  var GOODS = [["西瓜", "Melon", 12.8], ["一条鱼", "A fish", 35], ["青菜", "Greens", 6.5], ["土豆", "Potatoes", 9.6]];
  function vegNext(R) {
    var it = GOODS[R.n]; R.p = it[2]; R.offer = it[2]; R.step = Math.max(0.3, Math.round(it[2] * 0.05 * 10) / 10);
    R.lim = Math.round(it[2] * (0.7 + ML.rnd.next() * 0.15) * 10) / 10; R.wait = 0;
  }
  function yuan(v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ""); }
  ML.round("veg", {
    time: 0, floor: DARK,
    tip: function () {
      return [t("周末早上去菜市场，讲讲价。", "The market on a weekend morning. Haggle a bit."),
        t("↓ 再便宜点，A 成交。她不笑了就别再砍。A 开始", "Down: lower. A: deal. Stop when she stops smiling. A to start")];
    },
    start: function (R) { R.n = 0; R.saved = 0; R.onion = 0; R.lost = 0; vegNext(R); },
    hud: function (R) { return t("买菜 · 省了 {m} 块", "Groceries · {m} saved", { m: yuan(R.saved) }); },
    update: function (R, dt) {
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) { R.n += 1; if (R.n >= GOODS.length) R.over = true; else vegNext(R); } return; }
      R.want = R.offer - R.step >= R.lim ? "down" : "a";
      var down = game.pressed("down"), ok = game.pressed("a");
      if (ML.worldTap()) { if (game.pointer.x < 80) down = true; else ok = true; }
      if (down) {
        R.offer = Math.round((R.offer - R.step) * 10) / 10; sfx("move");
        if (R.offer < R.lim) { R.lost += 1; sfx("err"); ML.pop(t("不卖了！", "Not selling!"), 80, 66); R.wait = 1.2; R.mood = 3; }
      } else if (ok) {
        R.saved += R.p - R.offer; sfx("coin");
        if (R.offer > R.lim + (R.p - R.lim) * 0.5) { R.onion += 1; ML.pop(t("送你根葱", "Have a spring onion"), 80, 66); }
        else ML.pop(t("拿走拿走", "Take it, take it"), 80, 66);
        R.wait = 1.1;
      }
      var f = (R.p - R.offer) / Math.max(0.1, R.p - R.lim);
      if (R.wait <= 0) R.mood = f < 0.5 ? 0 : f < 0.85 ? 1 : 2;
    },
    draw: function (g, R) {
      sky(g, 104);
      g.rect(6, 76, 148, 30, MID); g.frame(6, 76, 148, 30, INK); g.rect(2, 70, 156, 6, INK); g.dither(2, 70, 156, 6, DARK, 2);
      for (var i = 0; i < 9; i++) g.circle(18 + i * 15, 88 + (i % 2) * 4, 6, [PAPER, DARK, MID][i % 3], true);
      /* the stallholder: her mouth says how far you can go */
      var fx = 122, fy = 46;
      g.circle(fx, fy, 12, PAPER, true); g.circle(fx, fy, 12, INK); g.rect(fx - 13, fy - 12, 26, 5, DARK);
      g.rect(fx - 6, fy - 2, 3, 2, INK); g.rect(fx + 3, fy - 2, 3, 2, INK);
      var m = R.mood | 0;
      if (m === 0) { g.rect(fx - 4, fy + 5, 8, 1, INK); g.rect(fx - 5, fy + 4, 1, 1, INK); g.rect(fx + 4, fy + 4, 1, 1, INK); }
      else if (m === 1) g.rect(fx - 4, fy + 5, 8, 1, INK);
      else { g.rect(fx - 4, fy + 6, 8, 1, INK); g.rect(fx - 5, fy + 7, 1, 1, INK); g.rect(fx + 4, fy + 7, 1, 1, INK); if (m === 2) g.rect(fx + 11, fy - 6, 2, 4, MID); }
      g.rect(fx - 10, fy + 12, 20, 12, DARK);
      if (R.n < GOODS.length) {
        g.window(8, 24, 92, 40);
        g.text(L(GOODS[R.n]), 54, 28, { align: "center", color: INK });
        g.text(t("{p} 块", "{p} yuan", { p: yuan(R.offer) }), 54, 44, { align: "center", color: R.offer < R.p ? INK : DARK });
        if (R.offer < R.p) g.rect(30, 49, 48, 1, MID);
      }
      arrow(g, 30, 126, "down", PAPER); g.text(t("再便宜点", "Lower"), 40, 120, { color: PAPER, shadow: INK });
      g.text(t("A 成交", "A deal"), 150, 120, { align: "right", color: PAPER, shadow: INK });
    },
    end: function (R) {
      var full = GOODS.reduce(function (a, x) { return a + x[2]; }, 0), share = Math.round(R.saved / full * 100);
      return out("veg", R, share, [0, 10, 17], [t("省了 {m} 块", "{m} yuan saved", { m: yuan(R.saved) }),
        [R.lost ? t("砍过头了，老板不卖了。原价买的。", "Too far. She wouldn't sell. Full price.") : t("没怎么砍。老板很高兴。", "Hardly haggled. She's happy.")],
        [t("省了几块，老板记住你了。", "A few yuan off. She knows you now.")],
        [R.onion ? t("抹了零，还送了根葱。打车回家花了十五。", "Rounded down, a spring onion thrown in. The taxi home was fifteen.") : t("砍到了底价。打车回家花了十五。", "Rock bottom. The taxi home was fifteen.")]]);
    }
  });

  /* ---------------- 做饭: A tosses the wok; move it under the pieces as they come down ---------------- */
  var WY = 102;
  ML.round("cook", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("学颠勺。A 把菜颠起来，", "Tossing the wok. A flips the food;"),
        t("左右挪锅接住落下来的。掉灶台上就没了。A 开始", "left and right to catch it. What hits the stove is gone. A to start")];
    },
    start: function (R) { R.x = 80; R.toss = 0; R.good = 0; R.lost = 0; R.ps = []; for (var i = 0; i < 6; i++) R.ps.push({ ox: -10 + i * 4, x: 0, y: WY, vx: 0, vy: 0, air: false }); },
    hud: function (R) { return t("做饭 · 颠了 {n} 下", "Cooking · {n} tosses", { n: R.toss }); },
    update: function (R, dt) {
      var m = lr(R.x);
      if (m === -2 || m === 2) R.x += m * 3; else R.x += m * 90 * dt;
      R.x = clamp(R.x, 22, 138);
      var air = R.ps.filter(function (p) { return p.air; }), inWok = R.ps.filter(function (p) { return !p.air; });
      if (!R.ps.length) { R.over = true; return; }
      if (air.length) {
        var low = air.sort(function (a, b) { return b.y - a.y; })[0];
        R.want = low.x < R.x - 3 ? "left" : low.x > R.x + 3 ? "right" : null;
      } else R.want = "a";
      var tossNow = game.pressed("a") || (ML.worldTap() && Math.abs(game.pointer.x - R.x) < 18 && game.pointer.y > 84);
      if (tossNow && inWok.length && !air.length) {
        R.toss += 1; sfx("tap");
        inWok.forEach(function (p) { p.air = true; p.x = R.x + p.ox; p.y = WY - 2; p.vy = -(95 + ML.rnd.next() * 30); p.vx = (ML.rnd.next() - 0.5) * 36; });
      }
      for (var i = R.ps.length - 1; i >= 0; i--) {
        var p = R.ps[i];
        if (!p.air) continue;
        p.vy += 200 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.vy > 0 && p.y >= WY - 2 && p.y < WY + 6 && Math.abs(p.x - R.x) <= 15) { p.air = false; p.ox = clamp(Math.round(p.x - R.x), -11, 11); R.good += 1; }
        else if (p.y > 124) { R.ps.splice(i, 1); R.lost += 1; sfx("miss"); ML.pop(one([t("掉灶台上了", "On the stove"), t("喂地板了", "Floor's dinner")]), clamp(p.x, 30, 130), 96); }
      }
    },
    draw: function (g, R) {
      room(g, MID, 112);
      g.rect(0, 112, 160, 32, DARK); g.rect(20, 114, 120, 4, INK);
      if (R.phase === "play") for (var k = 0; k < 4; k++) g.rect(Math.round(R.x) - 8 + k * 5, 108 - ((R.t * 20 + k * 3) % 4), 3, 4, k % 2 ? PAPER : MID);
      var x = Math.round(R.x);
      g.rect(x - 16, WY + 2, 33, 2, INK); g.rect(x - 14, WY + 4, 29, 2, INK); g.rect(x - 11, WY + 6, 23, 2, INK); g.rect(x + 16, WY, 16, 2, INK);
      R.ps.forEach(function (p, i) { var px = Math.round(p.air ? p.x : x + p.ox), py = Math.round(p.air ? p.y : WY); g.rect(px - 2, py - 2, 5, 4, i % 2 ? PAPER : MID); g.frame(px - 2, py - 2, 5, 4, INK); });
    },
    end: function (R) {
      return out("cook", R, R.good, [0, 12, 22], [t("颠了 {n} 下，锅里还剩 {c} 块", "{n} tosses, {c} pieces left in the wok", { n: R.toss, c: R.ps.length }),
        [t("一半在灶台上。老婆说还是她来。", "Half on the stove. Your wife says she'll do it.")],
        [t("颠得有模有样，盐忘放了。", "Looked the part. Forgot the salt.")],
        [t("颠出了火苗。老婆说今晚你做饭。", "Flames off the wok. Your wife says you're cooking tonight.")]]);
    }
  });

  /* ---------------- 音响: louder is better, until the neighbour comes down ---------------- */
  ML.round("hifi", {
    time: 20, floor: INK,
    tip: function () {
      return [t("晚上一个人听音响。越大声越过瘾，", "Alone with the hi-fi tonight. Louder is better,"),
        t("可楼上有人。↑ 开大，↓ 关小，听见动静就收着点。A 开始", "but there are neighbours. Up louder, down quieter. A to start")];
    },
    start: function (R) { R.v = 3; R.joy = 0; R.mad = 0; R.knock = 0; R.shake = 0; },
    hud: function (R) { return t("音响 · 过瘾 {n}", "Hi-fi · {n} bliss", { n: Math.floor(R.joy) }); },
    update: function (R, dt) {
      var d = dirHit(80, 79);
      if (d === "up" || d === "right") { R.v = Math.min(10, R.v + 1); sfx("tick"); }
      if (d === "down" || d === "left") { R.v = Math.max(0, R.v - 1); sfx("tick"); }
      R.joy += R.v * R.v * dt * 0.12;
      R.mad = Math.max(0, R.mad + (R.v > 5 ? (R.v - 5) * 0.32 : -0.5) * dt);
      R.shake = Math.max(0, R.shake - dt);
      if (R.mad > 3) { R.knock += 1; R.mad = 0; R.v = 2; R.shake = 0.8; sfx("hit"); ML.pop(t("邻居敲门了", "The neighbour knocks"), 80, 40); }
      R.want = R.mad > 1.7 && R.v > 3 ? "down" : R.mad < 1 && R.v < 9 ? "up" : null;
    },
    draw: function (g, R) {
      room(g, DARK, 104);
      var j = R.shake > 0 ? (Math.floor(R.t * 30) % 2) * 2 - 1 : 0, pulse = R.phase === "play" ? Math.round(Math.abs(Math.sin(R.t * 8)) * R.v / 4) : 0;
      [[16, 42], [122, 42]].forEach(function (p) { g.rect(p[0] + j, p[1], 22, 58, INK); g.circle(p[0] + 11 + j, p[1] + 16, 5 + (pulse >> 1), MID); g.circle(p[0] + 11 + j, p[1] + 40, 7 + pulse, MID); g.circle(p[0] + 11 + j, p[1] + 40, 2, PAPER, true); });
      /* the ceiling: the lamp swings and the neighbour's steps show as they get cross */
      g.rect(0, HUD, 160, 6, INK);
      var sw = Math.round(Math.sin(R.t * 6) * Math.min(4, R.mad * 1.5));
      g.line(80, HUD + 6, 80 + sw, HUD + 16, MID); g.rect(76 + sw, HUD + 16, 9, 4, PAPER);
      g.rect(56, 82, 48, 18, INK); g.rect(60, 86, 40, 4, DARK); g.rect(60, 86, R.v * 4, 4, PAPER);
      g.text(t("音量 {v}", "Vol {v}", { v: R.v }), 80, 64, { align: "center", color: PAPER, shadow: INK });
      for (var i = 0; i < Math.min(4, R.v >> 1); i++) g.text("♪", Math.round(44 + i * 24 + Math.sin(R.t * 3 + i) * 4), Math.round(54 - ((R.t * 12 + i * 9) % 20)), { color: PAPER });
      if (R.mad > 1) ML.word(g, R.mad > 2 ? t("咚咚咚", "Thump thump") : t("楼上拖椅子", "Chairs upstairs"), 80, HUD + 22);
    },
    end: function (R) {
      var n = Math.floor(R.joy);
      return out("hifi", R, n, [0, 55, 80], [t("过瘾 {n}，敲门 {k} 次", "{n} bliss, {k} knocks", { n: n, k: R.knock }),
        [R.knock ? t("邻居下来敲了门。说了半天才走。", "The neighbour came down. A long chat at the door.") : t("开得太小，跟没开一样。", "So quiet it might as well be off.")],
        [t("开到七，邻居没下来。", "Up to seven. The neighbour stayed put.")],
        [t("低音在心里。邻居没听见，你都听见了。", "The bass is in you. The neighbour heard nothing.")]]);
    }
  });

  /* ---------------- 维修: each screw wants its own driver; the wrong one strips it ---------------- */
  var BITS = [["十字", "Plus"], ["一字", "Flat"], ["六角", "Hex"], ["梅花", "Star"]];
  function head(g, x, y, k, tone) {
    if (k === 0) { g.rect(x - 3, y, 7, 1, tone); g.rect(x, y - 3, 1, 7, tone); }
    else if (k === 1) g.rect(x - 3, y, 7, 1, tone);
    else if (k === 2) { g.frame(x - 2, y - 2, 5, 5, tone); }
    else { g.rect(x - 3, y, 7, 1, tone); g.rect(x, y - 3, 1, 7, tone); g.pixel(x - 2, y - 2, tone); g.pixel(x + 2, y - 2, tone); g.pixel(x - 2, y + 2, tone); g.pixel(x + 2, y + 2, tone); }
  }
  function fixNext(R) { R.sc = []; for (var i = 0; i < 4; i++) R.sc.push({ k: Math.floor(ML.rnd.next() * 4), st: 0 }); R.at = 0; R.box += 1; }
  ML.round("fix", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("家里的东西坏了，先拆开。", "Something broke. Open it up first."),
        t("左右换批头，对上螺丝再按 A。不对就滑丝。A 开始", "Left and right change the bit; A turns it. The wrong one strips the screw. A to start")];
    },
    start: function (R) { R.bit = 0; R.good = 0; R.strip = 0; R.box = -1; R.wt = 0; fixNext(R); },
    hud: function (R) { return t("维修 · 拧下 {n} 颗", "Repairs · {n} out", { n: R.good }); },
    update: function (R, dt) {
      R.wt -= dt;
      if (R.wt > 0) { R.want = null; return; }
      if (R.at >= 4) { fixNext(R); return; }
      var k = R.sc[R.at].k, d = (k - R.bit + 4) % 4;
      R.want = d === 0 ? "a" : d <= 2 ? "right" : "left";
      if (game.pressed("left")) { R.bit = (R.bit + 3) % 4; sfx("move"); }
      if (game.pressed("right")) { R.bit = (R.bit + 1) % 4; sfx("move"); }
      var go = game.pressed("a");
      if (ML.worldTap()) { var p = game.pointer; if (p.y > 108) { R.bit = clamp(Math.floor((p.x - 16) / 32), 0, 3); } else go = true; }
      if (!go) return;
      var s = R.sc[R.at];
      if (R.bit === s.k) { s.st = 1; R.good += 1; sfx("ok"); }
      else { s.st = 2; R.strip += 1; sfx("err"); ML.pop(t("滑丝了", "Stripped"), 80, 40); }
      R.at += 1; R.wt = 0.35;
      if (R.at >= 4) { R.wt = 0.9; ML.pop(one([t("插头松了", "A loose plug"), t("里面全是灰", "Just dust inside"), t("修好了", "Fixed")]), 80, 58); }
    },
    draw: function (g, R) {
      room(g, MID, 104);
      g.rect(30, 30, 100, 64, PAPER); g.frame(30, 30, 100, 64, INK); g.circle(80, 62, 14, DARK); g.circle(80, 62, 8, MID, true);
      var pos = [[38, 38], [122, 38], [38, 86], [122, 86]];
      (R.sc || []).forEach(function (s, i) {
        var x = pos[i][0], y = pos[i][1];
        if (s.st === 1) { g.rect(x - 1, y - 1, 3, 3, DARK); return; }
        g.circle(x, y, 5, s.st === 2 ? MID : DARK, true); head(g, x, y, s.k, s.st === 2 ? DARK : PAPER);
        if (i === R.at && R.wt <= 0) g.frame(x - 7, y - 7, 15, 15, INK);
      });
      /* the bits in their case */
      g.rect(12, 110, 136, 26, INK);
      for (var i = 0; i < 4; i++) {
        var bx = 16 + i * 32, on = i === R.bit;
        g.rect(bx, 113, 28, 20, on ? PAPER : DARK); head(g, bx + 14, 117, i, on ? INK : MID);
        g.text(L(BITS[i]), bx + 14, 121, { align: "center", color: on ? INK : MID });
      }
    },
    end: function (R) {
      return out("fix", R, R.good, [0, 10, 16], [t("拧下 {n} 颗，滑丝 {s} 颗", "{n} out, {s} stripped", { n: R.good, s: R.strip }),
        [t("滑了好几颗丝。找了表弟。", "Several stripped. You called your cousin.")],
        [t("拆开又装好，多出两颗螺丝。能用就行。", "Apart and back. Two screws left over. It works.")],
        [t("一颗没滑。工具箱比修的东西贵。", "Not one stripped. The toolbox cost more than the repairs.")]]);
    }
  });

  /* ---------------- 装修: roll the paint over every cell of the wall; dip again when it runs dry; mind the window ---------------- */
  var CW = 7, CH = 4, WIN = [2, 3, 1, 2];   /* window cells: columns 2-3, rows 1-2 */
  function isWin(c, r) { return c >= WIN[0] && c <= WIN[1] && r >= WIN[2] && r <= WIN[3]; }
  function paint(R) {
    var i = R.cy * CW + R.cx;
    if (R.done[i]) return;
    if (R.paint <= 0) { R.dry += 1; return; }
    R.paint -= 1; R.done[i] = 1;
    if (isWin(R.cx, R.cy)) { R.glass += 1; sfx("err"); ML.pop(t("玻璃刷上了", "Paint on the glass"), 80, 40); }
    else { R.good += 1; sfx("tap"); }
  }
  ML.round("reno", {
    time: 24, floor: DARK,
    tip: function () {
      return [t("装修，自己刷墙。方向键滚过去就刷上，", "Painting the wall yourself. Roll over a patch to paint it;"),
        t("没漆了按 B 蘸。别刷到窗户。A 开始", "B dips the roller when it's dry. Not the window. A to start")];
    },
    start: function (R) { R.cx = 0; R.cy = 3; R.paint = 6; R.done = []; R.good = 0; R.glass = 0; R.dry = 0; R.dip = 0; paint(R); },
    hud: function (R) { return t("装修 · 刷了 {n} 块", "Reno · {n} done", { n: R.good }); },
    update: function (R, dt) {
      R.dip = Math.max(0, R.dip - dt);
      if (R.good >= CW * CH - 4) { R.over = true; return; }
      if (game.pressed("b") || (ML.worldTap() && game.pointer.y > 116 && game.pointer.x < 40)) { R.paint = 6; R.dip = 0.3; sfx("tick"); return; }
      /* the bot's next step: dip when dry, else toward the nearest bare patch, around the window */
      var best = null, bd = 99;
      for (var r = 0; r < CH; r++) for (var c = 0; c < CW; c++) if (!R.done[r * CW + c] && !isWin(c, r)) { var dd = Math.abs(c - R.cx) + Math.abs(r - R.cy); if (dd < bd) { bd = dd; best = [c, r]; } }
      R.want = null;
      if (R.paint <= 0) R.want = "b";
      else if (best) {
        var tx = best[0] - R.cx, ty = best[1] - R.cy, opts = [];
        if (tx) opts.push(tx < 0 ? "left" : "right");
        if (ty) opts.push(ty < 0 ? "up" : "down");
        var safe = opts.filter(function (o) { return !isWin(R.cx + DX[o], R.cy + DY[o]); });
        if (!safe.length) safe = ["up", "down", "left", "right"].filter(function (o) { var nx = R.cx + DX[o], ny = R.cy + DY[o]; return nx >= 0 && nx < CW && ny >= 0 && ny < CH && !isWin(nx, ny); });
        R.want = safe[0] || opts[0];
      }
      var d = dirHit(80, 62);
      if (ML.worldTap() && game.pointer.y > 116) d = null;
      if (!d) return;
      var nx = clamp(R.cx + DX[d], 0, CW - 1), ny = clamp(R.cy + DY[d], 0, CH - 1);
      if (nx === R.cx && ny === R.cy) return;
      R.cx = nx; R.cy = ny; paint(R);
    },
    draw: function (g, R) {
      g.clear(DARK); g.rect(0, 112, 160, 32, INK); g.rect(0, 112, 160, 1, MID);
      for (var r = 0; r < CH; r++) for (var c = 0; c < CW; c++) {
        var x = 24 + c * 16, y = 36 + r * 18, i = r * CW + c;
        if (isWin(c, r)) { g.rect(x, y, 16, 18, R.done[i] ? MID : INK); if (!R.done[i]) g.dither(x, y, 16, 18, DARK, 2); }
        else { g.rect(x, y, 16, 18, R.done[i] ? PAPER : MID); if (!R.done[i]) g.dither(x, y, 16, 18, DARK, 1); }
      }
      g.frame(23, 35, CW * 16 + 2, CH * 18 + 2, INK); g.frame(56, 54, 32, 36, INK); g.rect(71, 54, 2, 36, INK);
      var rx = 24 + R.cx * 16, ry = 36 + R.cy * 18;
      g.rect(rx + 1, ry + 6, 14, 6, R.paint > 0 ? PAPER : MID); g.frame(rx + 1, ry + 6, 14, 6, INK); g.rect(rx + 7, ry + 12, 2, 6, INK);
      /* the tray and what's left on the roller */
      g.rect(6, 120, 30, 12, MID); g.frame(6, 120, 30, 12, PAPER); g.text("B", 21, 121, { align: "center", color: INK });
      for (var k = 0; k < 6; k++) g.rect(46 + k * 8, 124, 6, 4, k < R.paint ? PAPER : DARK);
    },
    end: function (R) {
      return out("reno", R, R.good, [0, 18, 24], [t("刷了 {n} 块", "{n} patches painted", { n: R.good }),
        [t("一块花一块白。老婆说找工人吧。", "Patchy. Your wife says get a builder.")],
        [R.glass ? t("刷得差不多，窗户也刷了一点。", "Mostly done. A bit of window too.") : t("刷得差不多，墙角漏了几块。", "Mostly done. A few corners missed.")],
        [R.glass ? t("全刷上了，窗户上也有。", "All painted. The window too.") : t("一面墙刷得整整齐齐。工人省下了。", "One wall, even and clean. No builder needed.")]]);
    }
  });

  /* ---------------- 学外语: turn two cards at a time; a word stays up with its meaning ---------------- */
  var PAIRS = { zh: [["cat", "猫"], ["tea", "茶"], ["milk", "牛奶"], ["hi", "你好"], ["book", "书"], ["fish", "鱼"]],
    en: [["chat", "cat"], ["oui", "yes"], ["non", "no"], ["pain", "bread"], ["eau", "water"], ["lait", "milk"]] };
  function cardXY(i) { return [6 + (i % 4) * 38, HUD + 8 + Math.floor(i / 4) * 38]; }
  ML.round("lang", {
    time: 32, floor: INK,
    tip: function () {
      return [t("学外语，今天背单词。", "Languages: today's words."),
        t("方向键选牌，A 翻。词和意思翻到一起就留下。A 开始", "Arrows to choose, A to turn. A word with its meaning stays up. A to start")];
    },
    start: function (R) {
      var ids = [], i; for (i = 0; i < 12; i++) ids.push(i);
      for (i = 11; i > 0; i--) { var j = Math.floor(ML.rnd.next() * (i + 1)), x = ids[i]; ids[i] = ids[j]; ids[j] = x; }
      R.cards = ids.map(function (id) { return { p: id >> 1, s: id & 1, up: false, ok: false }; });
      R.c = 0; R.open = []; R.wt = 0; R.good = 0; R.turns = 0;
    },
    hud: function (R) { return t("学外语 · 配对 {n}", "Words · {n} pairs", { n: R.good }); },
    update: function (R, dt) {
      if (R.wt > 0) { R.wt -= dt; R.want = null; if (R.wt <= 0) { R.open.forEach(function (k) { if (!R.cards[k].ok) R.cards[k].up = false; }); R.open = []; if (R.good >= 6) R.over = true; } return; }
      var target = -1, i;
      if (R.open.length === 1) { var a = R.cards[R.open[0]]; for (i = 0; i < 12; i++) if (i !== R.open[0] && R.cards[i].p === a.p) target = i; }
      else for (i = 0; i < 12 && target < 0; i++) if (!R.cards[i].ok && !R.cards[i].up) target = i;
      var tdx = (target % 4) - (R.c % 4), tdy = Math.floor(target / 4) - Math.floor(R.c / 4);
      R.want = target < 0 ? null : (tdx || tdy) ? toward(tdx, tdy) : "a";
      var d = null, flip = game.pressed("a");
      for (var k = 0; k < 4; k++) if (game.pressed(["left", "up", "right", "down"][k])) d = ["left", "up", "right", "down"][k];
      if (ML.worldTap()) { var p = game.pointer; for (i = 0; i < 12; i++) { var q = cardXY(i); if (p.x >= q[0] && p.x < q[0] + 36 && p.y >= q[1] && p.y < q[1] + 34) { R.c = i; flip = true; } } }
      if (d) { var cx = clamp(R.c % 4 + DX[d], 0, 3), cy = clamp(Math.floor(R.c / 4) + DY[d], 0, 2); R.c = cy * 4 + cx; sfx("move"); }
      if (!flip) return;
      var cd = R.cards[R.c];
      if (cd.up) return;
      cd.up = true; R.open.push(R.c); sfx("tap");
      if (R.open.length === 2) {
        R.turns += 1;
        var x = R.cards[R.open[0]], y = R.cards[R.open[1]];
        if (x.p === y.p) { x.ok = y.ok = true; R.good += 1; sfx("ok"); R.wt = 0.3; }
        else { sfx("miss"); R.wt = 0.8; }
      }
    },
    draw: function (g, R) {
      g.clear(MID); g.dither(0, HUD, 160, 130, PAPER, 1);
      var set = PAIRS[t("zh", "en")];
      R.cards.forEach(function (cd, i) {
        var q = cardXY(i);
        if (cd.up) { g.rect(q[0], q[1], 36, 34, cd.ok ? PAPER : MID); g.frame(q[0], q[1], 36, 34, INK); g.text(set[cd.p][cd.s], q[0] + 18, q[1] + 11, { align: "center", color: INK }); }
        else { g.rect(q[0], q[1], 36, 34, DARK); g.frame(q[0], q[1], 36, 34, INK); g.dither(q[0] + 3, q[1] + 3, 30, 28, MID, 2); }
        if (i === R.c && R.phase === "play") g.frame(q[0] - 2, q[1] - 2, 40, 38, INK);
      });
    },
    end: function (R) {
      return out("lang", R, R.good, [0, 4, 6], [t("配上 {n} 对，翻了 {k} 次", "{n} pairs in {k} turns", { n: R.good, k: R.turns }),
        [t("一对没记住。打卡断了，从头再来。", "Hardly any. The streak broke. Day one again.")],
        [t("记住了几个词，明天还记得一半。", "A few words. Half will be there tomorrow.")],
        [t("全配上了。打卡第一百天。", "Every pair. Day 100 of the streak.")]]);
    }
  });

  /* ---------------- 练书法: write each character's strokes in order; the brush runs dry, B dips it ---------------- */
  /* strokes in a 60 x 60 box: key, x1, y1, x2, y2. right 横, down 竖, left 撇, up 捺 */
  var CHARS = [
    ["十", [["right", 6, 30, 54, 30], ["down", 30, 4, 30, 58]]],
    ["人", [["left", 32, 4, 8, 56], ["up", 28, 24, 54, 56]]],
    ["大", [["right", 6, 22, 54, 22], ["left", 30, 4, 8, 56], ["up", 30, 24, 54, 56]]],
    ["土", [["right", 12, 26, 48, 26], ["down", 30, 8, 30, 52], ["right", 6, 52, 54, 52]]],
    ["木", [["right", 6, 20, 54, 20], ["down", 30, 4, 30, 58], ["left", 30, 22, 8, 46], ["up", 30, 22, 52, 46]]],
    ["天", [["right", 12, 10, 48, 10], ["right", 6, 26, 54, 26], ["left", 30, 10, 8, 56], ["up", 30, 30, 54, 56]]],
    ["王", [["right", 10, 8, 50, 8], ["right", 14, 30, 46, 30], ["down", 30, 8, 30, 52], ["right", 6, 52, 54, 52]]]];
  var BX = 50, BY = 24;
  function brushNext(R) { R.ch = (R.ch + 1) % CHARS.length; R.st = []; R.idle = 0; }
  ML.round("brush", {
    time: 26, floor: DARK,
    tip: function () {
      return [t("练书法。按笔顺写：→ 横 ↓ 竖 ← 撇 ↑ 捺。", "Calligraphy, stroke by stroke in order (the keys are shown)."),
        t("写两三笔墨就干了，按 B 蘸墨。A 开始", "The brush dries after a few strokes: B to dip. A to start")];
    },
    start: function (R) { R.ch = -1; R.ink = 3; R.good = 0; R.dry = 0; R.err = 0; R.wt = 0; R.fin = 0; brushNext(R); },
    hud: function (R) { return t("练书法 · {n} 笔", "Calligraphy · {n}", { n: R.good }); },
    update: function (R, dt) {
      R.idle += dt;
      if (R.wt > 0) { R.wt -= dt; R.want = null; if (R.wt <= 0) brushNext(R); return; }
      var ch = CHARS[R.ch][1], want = ch[R.st.length];
      R.want = R.ink <= 0 ? "b" : want[0];
      if (game.pressed("b") || (ML.worldTap() && game.pointer.x < 40 && game.pointer.y > 100)) { R.ink = 3; sfx("tick"); return; }
      var d = null;
      for (var k = 0; k < 4; k++) if (game.pressed(["left", "up", "right", "down"][k])) d = ["left", "up", "right", "down"][k];
      if (!d) return;
      R.idle = 0;
      if (d !== want[0]) { R.err += 1; sfx("err"); ML.pop(t("笔顺不对", "Wrong order"), 80, 96); return; }
      var dry = R.ink <= 0;
      R.st.push(dry ? 2 : 1); R.ink = Math.max(0, R.ink - 1);
      if (dry) { R.dry += 1; sfx("miss"); ML.pop(t("飞白了", "Dry brush"), 80, 96); } else { R.good += 1; sfx("tap"); }
      if (R.st.length >= ch.length) { R.fin += 1; R.wt = 0.8; sfx("ok"); }
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(BX - 6, BY - 6, 72, 72, PAPER); g.frame(BX - 6, BY - 6, 72, 72, INK);
      for (var i = 0; i < 60; i += 4) { g.pixel(BX + 30, BY + i, MID); g.pixel(BX + i, BY + 30, MID); g.pixel(BX + i, BY + i, MID); g.pixel(BX + 60 - i, BY + i, MID); }
      var ch = CHARS[R.ch][1], hint = R.idle > 1.5 && Math.floor(R.t * 3) % 2 && R.wt <= 0;
      ch.forEach(function (s, j) {
        var st = R.st[j];
        if (st) thick(g, BX + s[1], BY + s[2], BX + s[3], BY + s[4], st === 1 ? INK : MID, st === 1 ? 4 : 3);
        else thick(g, BX + s[1], BY + s[2], BX + s[3], BY + s[4], j === R.st.length && hint ? DARK : MID, 1);
      });
      /* the inkstone, and the keys with the stroke each one writes */
      g.rect(6, 108, 30, 24, INK); g.rect(10, 112, 22, 10, R.ink ? MID : DARK); g.text("B", 21, 121, { align: "center", color: PAPER });
      for (i = 0; i < 3; i++) g.rect(10 + i * 8, 126, 6, 3, i < R.ink ? PAPER : DARK);
      var keys = [["right", 6, 0, 18, 0], ["down", 12, -6, 12, 6], ["left", 18, -6, 6, 6], ["up", 6, -6, 18, 6]];
      keys.forEach(function (k, j) { var x = 50 + j * 26, y = 122; arrow(g, x, y, k[0], PAPER); thick(g, x + 3 + k[1], y + k[2], x + 3 + k[3], y + k[4], INK, 2); });
    },
    end: function (R) {
      return out("brush", R, R.good, [0, 12, 20], [t("写了 {c} 个字，{n} 笔", "{c} characters, {n} strokes", { c: R.fin, n: R.good }),
        [R.err > 2 ? t("笔顺老错。像个木头人。", "The order kept slipping. Stick figures.") : t("墨老是干，一片飞白。", "The brush kept drying. All dry strokes.")],
        [t("横平竖直，写了个福。", "Level and straight. A 'fortune' for the door.")],
        [t("自成一体，别人看不懂。", "Your own style. Nobody else can read it.")]]);
    }
  });

  /* ---------------- 学绘画: copy the little picture cell by cell; A inks or clears a cell ---------------- */
  var PICS = [   /* an egg, a fish, a cup, a tree */
    ["......", "..##..", ".#..#.", ".#..#.", "..##..", "......"],
    ["......", "..##.#", ".#..##", "..##.#", "......", "......"],
    ["......", ".###..", ".#.##.", ".###..", "......", "......"],
    ["..#...", ".###..", "..#...", "..#...", "......", "......"]];
  function pic(R) { return PICS[R.k % PICS.length]; }
  function drawNext(R) { R.k += 1; R.cv = []; for (var i = 0; i < 36; i++) R.cv.push(0); }
  ML.round("draw", {
    time: 30, floor: DARK,
    tip: function () {
      return [t("学画画，先临摹。左边是样子，右边是你的纸。", "Drawing: copy first. The model on the left, your paper on the right."),
        t("方向键走，A 涂一格（再按擦掉）。A 开始", "Arrows to move, A to fill a square (again to clear). A to start")];
    },
    start: function (R) { R.k = -1; R.cx = 0; R.cy = 0; R.fin = 0; R.marks = 0; drawNext(R); },
    hud: function (R) { return t("学绘画 · {n} 张", "Drawing · {n} done", { n: R.fin }); },
    update: function (R) {
      var p = pic(R), best = -1, bd = 99, i;
      for (i = 0; i < 36; i++) if ((p[Math.floor(i / 6)][i % 6] === "#") !== !!R.cv[i]) { var d = Math.abs(i % 6 - R.cx) + Math.abs(Math.floor(i / 6) - R.cy); if (d < bd) { bd = d; best = i; } }
      if (best < 0) { R.fin += 1; sfx("ok"); ML.pop(one([t("像了", "That's it"), t("有点意思", "Not bad")]), 80, 30); drawNext(R); return; }
      R.want = bd ? toward(best % 6 - R.cx, Math.floor(best / 6) - R.cy) : "a";
      var k, mv = null, go = game.pressed("a");
      for (k = 0; k < 4; k++) if (game.pressed(["left", "up", "right", "down"][k])) mv = ["left", "up", "right", "down"][k];
      if (ML.worldTap()) { var q = game.pointer, cx = Math.floor((q.x - 62) / 14), cy = Math.floor((q.y - 26) / 14); if (cx >= 0 && cx < 6 && cy >= 0 && cy < 6) { R.cx = cx; R.cy = cy; go = true; } }
      if (mv) { R.cx = clamp(R.cx + DX[mv], 0, 5); R.cy = clamp(R.cy + DY[mv], 0, 5); sfx("move"); }
      if (go) { var j = R.cy * 6 + R.cx; R.cv[j] = R.cv[j] ? 0 : 1; R.marks += 1; sfx("tap"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      var p = pic(R), i;
      g.rect(8, 40, 44, 44, PAPER); g.frame(8, 40, 44, 44, INK);
      for (i = 0; i < 36; i++) if (p[Math.floor(i / 6)][i % 6] === "#") g.rect(12 + (i % 6) * 6, 44 + Math.floor(i / 6) * 6, 6, 6, INK);
      g.rect(28, 84, 4, 30, DARK); g.rect(18, 112, 24, 3, DARK);
      g.rect(60, 24, 88, 88, PAPER); g.frame(60, 24, 88, 88, INK);
      for (i = 0; i < 36; i++) { var x = 62 + (i % 6) * 14, y = 26 + Math.floor(i / 6) * 14; if (R.cv[i]) g.rect(x, y, 14, 14, INK); else g.dither(x, y, 14, 14, MID, 3); }
      g.frame(61 + R.cx * 14, 25 + R.cy * 14, 16, 16, R.phase === "play" && Math.floor(R.t * 4) % 2 ? DARK : INK);
    },
    end: function (R) {
      return out("draw", R, R.fin, [0, 2, 3], [t("临摹了 {n} 张", "{n} pictures copied", { n: R.fin }),
        [t("一张没画完。鸡蛋画成了土豆。", "None finished. The egg came out a potato.")],
        [t("画得有点像了。老师说多画鸡蛋。", "Getting there. Teacher says: more eggs.")],
        [t("画什么像什么。挂在了客厅。", "Everything looks like itself. It's up in the living room.")]]);
    }
  });

  /* ---------------- 养鸟: walk the birdcage to the park, swinging it just enough; A gives it a push ---------------- */
  ML.round("bird", {
    time: 18, floor: DARK, ambience: function () { return ["wind", 0.2]; },
    tip: function () {
      return [t("早上提着鸟笼去公园。笼子要一路晃着，鸟才精神。", "Walking the birdcage to the park. It has to swing all the way."),
        t("A 推一下。晃小了鸟不叫，晃大了鸟掉杠。A 开始", "A gives it a push. Too little and it won't sing; too much and it falls off the perch. A to start")];
    },
    start: function (R) { R.a = 0.2; R.w = 0; R.sing = 0; R.fall = 0; R.wt = 0; R.walk = 0; },
    hud: function (R) { return t("养鸟 · 叫了 {n} 秒", "Songbird · {n} s", { n: Math.floor(R.sing) }); },
    update: function (R, dt) {
      R.walk += dt * 18; R.wt = Math.max(0, R.wt - dt);
      R.w += (-9 * Math.sin(R.a) - 0.45 * R.w) * dt; R.a += R.w * dt;
      var amp = Math.sqrt(R.a * R.a + R.w * R.w / 9);
      R.want = amp < 0.42 && R.wt <= 0 ? "a" : null;
      if (ML.hit()) { R.w += (R.w >= 0 ? 1 : -1) * 0.7; sfx("tick"); }
      if (amp > 0.95) { R.fall += 1; R.a = 0.1; R.w = 0; R.wt = 1; sfx("miss"); ML.pop(t("掉杠了", "Off the perch"), 80, 40); }
      else if (amp > 0.35 && R.wt <= 0) R.sing += dt;
      R.amp = amp;
    },
    draw: function (g, R) {
      sky(g, 112);
      for (var i = 0; i < 4; i++) { var tx = Math.round(((i * 52 - R.walk) % 208 + 208) % 208) - 24; g.rect(tx + 8, 62, 4, 50, INK); g.circle(tx + 10, 54, 14, DARK, true); }
      ML.meAt(g, 58, 118, R.amp > 0.35 ? "happy" : "calm");
      var px = 70, py = 84, cx = Math.round(px + Math.sin(R.a) * 22), cy = Math.round(py + Math.cos(R.a) * 22);
      g.line(px - 6, 92, px, py, INK); g.line(px, py, cx, cy - 8, INK);
      g.rect(cx - 8, cy - 8, 17, 18, MID); g.frame(cx - 8, cy - 8, 17, 18, INK);
      for (var x = cx - 5; x < cx + 8; x += 4) g.rect(x, cy - 7, 1, 16, INK);
      if (R.wt > 0) g.circle(cx, cy + 6, 3, PAPER, true); else { g.circle(cx, cy, 3, PAPER, true); g.rect(cx + 3, cy - 1, 2, 1, INK); }
      if (R.amp > 0.35 && R.wt <= 0) g.text("♪", cx + 10, Math.round(cy - 18 - (R.t * 10) % 8), { color: PAPER });
      g.rect(30, 132, 100, 3, INK); g.rect(30 + 100 * 0.35 / 1, 132, 100 * 0.6, 3, MID); g.rect(30 + Math.round(Math.min(1, R.amp) * 100), 130, 2, 7, PAPER);
    },
    end: function (R) {
      var n = Math.floor(R.sing);
      return out("bird", R, n, [0, 7, 12], [t("一路叫了 {n} 秒", "{n} seconds of song on the way", { n: n }),
        [R.fall ? t("鸟掉了两回杠，到公园就不叫了。", "Off the perch twice. Silent in the park.") : t("笼子没怎么晃，鸟一路没吭声。", "Barely swung. Not a peep.")],
        [t("叫了几声。公园里的老头点了点头。", "A few songs. The old men in the park nod.")],
        [t("一路叫到公园。你的鸟今天最响。", "Singing all the way. The loudest bird in the park.")]]);
    }
  });

  /* ---------------- 爬宠: hold the cricket at its eye level and keep still until it strikes ---------------- */
  ML.round("gecko", {
    time: 20, floor: INK,
    tip: function () {
      return [t("喂你的爬宠。夹着蟋蟀，送到它眼前。", "Feeding your reptile. A cricket in the tweezers, to its eyes."),
        t("↑ ↓ 对准它看的高度，然后别动，等它扑。A 开始", "Up and down to where it's looking, then keep still till it strikes. A to start")];
    },
    start: function (R) { R.ty = 60; R.hy = 80; R.lock = 0; R.eat = 0; R.wt = 0; R.next = 2; },
    hud: function (R) { return t("爬宠 · 吃了 {n} 只", "Reptile · {n} eaten", { n: R.eat }); },
    update: function (R, dt) {
      R.next -= dt;
      if (R.wt > 0) { R.wt -= dt; R.want = null; if (R.wt <= 0) { R.hy = 50 + Math.floor(ML.rnd.next() * 50); R.ty = R.hy > 75 ? 50 : 100; R.lock = 0; } return; }
      if (R.next <= 0 && R.lock < 0.3) { R.hy = clamp(R.hy + (ML.rnd.next() < 0.5 ? -14 : 14), 46, 104); R.next = 2.5; }
      var mv = 0;
      if (game.pressed("up")) mv = -3; else if (game.pressed("down")) mv = 3;
      else if (game.btn("up")) mv = -50 * dt; else if (game.btn("down")) mv = 50 * dt;
      else if (ML.worldTap(true)) mv = clamp(game.pointer.y - R.ty, -1, 1) * 40 * dt;
      R.ty = clamp(R.ty + mv, 40, 110);
      var near = Math.abs(R.ty - R.hy) < 5;
      R.want = near ? null : R.ty < R.hy ? "down" : "up";
      if (!near) R.lock = 0; else if (mv) R.lock = Math.max(0, R.lock - 0.4); else R.lock += dt;
      if (R.lock >= 1) { R.eat += 1; R.wt = 0.6; sfx("ok"); ML.pop(one([t("吧唧", "Snap"), t("吃了", "Gone")]), 80, R.hy - 20); }
    },
    draw: function (g, R) {
      g.clear(INK); g.rect(10, HUD + 8, 140, 104, DARK); g.frame(9, HUD + 7, 142, 106, MID);
      g.rect(10, 112, 140, 14, MID); g.dither(10, 112, 140, 14, DARK, 2); g.rect(30, 104, 30, 8, INK);
      /* the gecko on its branch, its head at the height it looks */
      var hy = Math.round(R.hy), hx = 96 - (R.wt > 0.3 ? 14 : 0);
      /* it clings to the glass at the height it looks */
      g.rect(hx + 10, hy - 3, 26, 7, PAPER); g.rect(hx + 36, hy - 1, 12, 3, PAPER);
      g.rect(hx + 14, hy - 6, 2, 3, PAPER); g.rect(hx + 14, hy + 4, 2, 3, PAPER); g.rect(hx + 30, hy - 6, 2, 3, PAPER); g.rect(hx + 30, hy + 4, 2, 3, PAPER);
      g.rect(hx, hy - 4, 12, 9, PAPER); g.frame(hx, hy - 4, 12, 9, MID);
      g.rect(hx + 2, hy - 2, 2, R.lock > 0.3 ? 1 : 2, INK);
      if (R.wt > 0.3) g.rect(hx - 8, hy, 8, 1, MID);
      /* the tweezers and the cricket */
      var ty = Math.round(R.ty);
      g.line(10, ty - 3, 62, ty, MID); g.line(10, ty + 3, 62, ty, MID);
      if (R.wt <= 0) { g.rect(63, ty - 2, 8, 4, DARK); g.frame(63, ty - 2, 8, 4, PAPER); g.line(70, ty - 2, 76, ty - 5, PAPER); }
      if (R.lock > 0) g.rect(60, 130, Math.round(Math.min(1, R.lock) * 40), 3, PAPER);
    },
    end: function (R) {
      return out("gecko", R, R.eat, [0, 3, 5], [t("吃了 {n} 只蟋蟀", "{n} crickets eaten", { n: R.eat }),
        [t("你手一直在抖。它看了你一眼，回窝了。", "Your hand kept shaking. It gave you a look and went home.")],
        [t("吃了几只。它还是不理你。", "A few. It still ignores you.")],
        [t("吃饱了。它看你的眼神，好像认识你了。", "Full. It looks at you like it knows you.")]]);
    }
  });

  /* ---------------- 晒太阳: the patch of sun creeps along the wall; move the stool with it ---------------- */
  ML.round("sun", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("冬天下午，在墙根晒太阳。太阳会挪。", "A winter afternoon by the wall. The sun moves."),
        t("左右挪地方，一直待在太阳里。A 开始", "Left and right to shuffle along. Stay in the sun. A to start")];
    },
    start: function (R) { R.x = 120; R.sx = 120; R.to = 120; R.warm = 0; R.hop = 3; },
    hud: function (R) { return t("晒太阳 · {n} 秒", "Sun · {n} s warm", { n: Math.floor(R.warm) }); },
    update: function (R, dt) {
      R.hop -= dt;
      if (R.hop <= 0) { R.to = clamp(R.sx + (ML.rnd.next() < 0.6 ? -1 : 1) * (24 + ML.rnd.next() * 30), 24, 136); R.hop = 2.5 + ML.rnd.next() * 2; }
      R.sx += clamp(R.to - R.sx, -14 * dt, 14 * dt);
      var m = lr(R.x);
      if (m === -2 || m === 2) R.x += m * 2; else R.x += m * 40 * dt;
      R.x = clamp(R.x, 14, 146);
      var dx = R.sx - R.x;
      R.want = dx < -4 ? "left" : dx > 4 ? "right" : null;
      R.inSun = Math.abs(dx) < 12;
      if (R.inSun) R.warm += dt;
    },
    draw: function (g, R) {
      g.clear(MID); g.rect(0, HUD, 160, 100, DARK);
      for (var y = HUD + 4; y < 114; y += 10) g.rect(0, y, 160, 1, INK);
      var sx = Math.round(R.sx);
      g.rect(sx - 14, HUD, 28, 100, MID); g.dither(sx - 14, HUD, 28, 100, PAPER, 1);
      g.rect(0, 114, 160, 30, DARK); g.rect(sx - 16, 114, 32, 30, MID); g.dither(sx - 16, 114, 32, 30, PAPER, 2);
      var x = Math.round(R.x);
      ML.meAt(g, x, 116, R.inSun ? "happy" : "cold");
    },
    end: function (R) {
      var n = Math.floor(R.warm);
      return out("sun", R, n, [0, 9, 14], [t("晒了 {n} 秒", "{n} seconds in the sun", { n: n }),
        [t("一直在阴里，冻得回屋了。", "Stuck in the shade. Back inside, cold.")],
        [t("晒了一会，背也晒了。", "Front and back, warm.")],
        [t("太阳挪，你也跟着挪。一下午就过去了。", "The sun moved and you moved with it. The afternoon went.")]]);
    }
  });
})();
