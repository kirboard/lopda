/* 中年修炼手册 / MidLife: the hobbies that had borrowed a shared mechanic now play their own way: sorting the
   washed dishes into the rack, a cocktail from memory, leaning a motorbike through bends, filling the NAS's disks,
   a net for butterflies, flashing the router while the family needs the internet, untangling 9.9-yuan earbuds,
   the right cable off the drawer's belt, chargers by port, watts, protocol and heat, packing the camping gear into the
   boot, dialling in the coffee grinder, a socket wired breaker first, stool legs sawn to the plan, Twinkle on a
   saxophone with the breath to spare, copying the square-dance leader in the mirror, counting ten breaths past the
   thoughts, and stroking the old phone until it lights. Each round sets R.want, the
   key a player would press now ("hold" and "let" for A held and let go), which the tests' bot follows.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, one = ML.one;
  var ARROWS = ["left", "up", "right", "down"];
  /* an arrow pressed, or a tap on the world read as the side it fell on (from the world's middle at cx, cy) */
  function dirHit(cx, cy) {
    for (var i = 0; i < 4; i++) if (game.pressed(ARROWS[i])) return ARROWS[i];
    if (ML.worldTap()) {
      var p = game.pointer, dx = p.x - (cx || 80), dy = p.y - (cy || 79);
      return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    }
    return null;
  }
  function arrow(g, x, y, d, tone) {   /* a small arrow pointing d (its tip that way), centred on x, y */
    var ux = d === "left" ? -1 : d === "right" ? 1 : 0, uy = d === "up" ? -1 : d === "down" ? 1 : 0, k, a;
    for (k = 0; k < 4; k++) {
      a = 3 - k;
      if (ux) g.rect(x + ux * a, y - k, 1, k * 2 + 1, tone); else g.rect(x - k, y + uy * a, k * 2 + 1, 1, tone);
    }
    for (a = -4; a < 0; a++) { if (ux) g.rect(x + ux * a, y - 1, 1, 3, tone); else g.rect(x - 1, y + uy * a, 3, 1, tone); }
  }
  ML.arrow = arrow; ML.dirHit = dirHit;
  function rate(n, goal) { return n >= goal[2] ? 3 : n >= goal[1] ? 2 : 1; }
  function out(id, R, n, goal, lines) {
    var b = ML.S.best; b[id] = Math.max(b[id] || 0, n);
    var r = rate(n, goal);
    return { xp: r, lines: [lines[0]].concat(lines[r]) };
  }
  ML.ownOut = out;

  /* ---------------- 洗碗: the washed things go to their place in the rack; the pot soaks till tomorrow ---------------- */
  var DISH = [["盘子", "Plate", "left"], ["碗", "Bowl", "up"], ["杯子", "Cup", "right"], ["锅", "The pot", "down"]];
  function dishNext(R) { R.k = ML.rnd.next() < 0.16 && R.n > 1 ? 3 : Math.floor(ML.rnd.next() * 3); R.left = Math.max(0.9, 2 - R.n * 0.06); R.fly = 0; }
  function drawDish(g, k, x, y) {
    if (k === 0) { ML.disc(g, x, y, 9, 3, PAPER); ML.ellipse(g, x, y, 9, 3, INK); ML.ellipse(g, x, y, 5, 1, MID); }
    else if (k === 1) { ML.disc(g, x, y - 2, 8, 2, MID); g.rect(x - 7, y - 2, 15, 4, PAPER); ML.disc(g, x, y + 2, 7, 3, PAPER); ML.ellipse(g, x, y - 2, 8, 2, INK); g.rect(x - 8, y - 2, 1, 4, INK); g.rect(x + 8, y - 2, 1, 4, INK); g.rect(x - 3, y + 5, 7, 1, INK); }
    else if (k === 2) { g.rect(x - 5, y - 6, 10, 12, PAPER); g.frame(x - 5, y - 6, 10, 12, INK); g.frame(x + 5, y - 3, 4, 6, INK); }
    else { g.rect(x - 12, y - 4, 24, 10, DARK); g.frame(x - 12, y - 4, 24, 10, INK); g.rect(x - 16, y - 3, 4, 2, INK); g.rect(x + 12, y - 3, 4, 2, INK); g.rect(x - 8, y - 2, 16, 2, INK); }
  }
  ML.round("dishes", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("洗好的放回碗架：盘子左，碗上，杯子右。", "Washed things to the rack: plates left, bowls up, cups right."),
        t("锅放下面泡着，明天再说。A 开始", "The pot soaks below (down). Tomorrow. A to start")];
    },
    start: function (R) { R.n = 0; R.good = 0; R.bad = 0; R.word = ""; R.wt = 0; R.done = [0, 0, 0, 0]; dishNext(R); },
    hud: function (R) { return t("洗碗 · 放对 {n}", "Dishes · {n} right", { n: R.good }); },
    update: function (R, dt) {
      R.wt -= dt;
      if (R.fly > 0) { R.fly -= dt; if (R.fly <= 0) dishNext(R); R.want = null; return; }
      R.want = DISH[R.k][2];
      R.left -= dt;
      var d = dirHit(80, 96);
      if (!d && R.left > 0) return;
      R.n += 1; R.to = d || "none";
      if (d === DISH[R.k][2]) {
        R.good += 1; R.done[R.k] += 1; sfx(R.k === 3 ? "tap" : "ok");
        R.word = R.k === 3 ? t("泡着，明天再说", "Soak it. Tomorrow.") : one([t("放好了", "Put away"), t("叮", "Clink"), t("对", "Right")]);
      } else {
        R.bad += 1; sfx(d ? "err" : "miss");
        R.word = !d ? t("手上的水还在滴", "Still dripping in your hand") : R.k === 3 ? t("锅还油着，先泡上吧", "Still greasy. Soak it.") : t("老婆会重新放一遍", "Your wife will move it later");
      }
      R.wt = 0.9; R.fly = 0.25;
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 50, PAPER, 1);
      /* the rack: plates stand on the left, bowls lie on top, cups hang on the right */
      g.rect(10, 30, 140, 3, INK); g.rect(10, 62, 140, 3, INK); g.rect(10, 30, 3, 35, INK); g.rect(147, 30, 3, 35, INK);
      for (var x = 16; x < 56; x += 6) g.rect(x, 44, 1, 18, INK);
      for (var i = 0; i < Math.min(6, R.done[0]); i++) { g.rect(18 + i * 6, 40, 4, 22, PAPER); g.frame(18 + i * 6, 40, 4, 22, INK); }
      for (i = 0; i < Math.min(4, R.done[1]); i++) { ML.disc(g, 80, 54 - i * 4, 13, 4, PAPER); ML.ellipse(g, 80, 54 - i * 4, 13, 4, INK); }
      for (i = 0; i < Math.min(4, R.done[2]); i++) { g.rect(110 + i * 9, 36, 7, 10, PAPER); g.frame(110 + i * 9, 36, 7, 10, INK); }
      g.text(t("盘", "plate"), 35, 16, { align: "center", color: INK }); g.text(t("碗", "bowl"), 80, 16, { align: "center", color: INK }); g.text(t("杯", "cup"), 125, 16, { align: "center", color: INK });
      /* the sink, with the soaking pots */
      g.rect(30, 112, 100, 20, DARK); g.frame(30, 112, 100, 20, INK); g.rect(34, 116, 92, 4, MID);
      for (i = 0; i < Math.min(3, R.done[3]); i++) { g.rect(40 + i * 28, 118, 20, 8, INK); g.rect(42 + i * 28, 119, 16, 2, MID); }
      if (R.fly <= 0) {
        drawDish(g, R.k, 80, 92);
        g.text(L(DISH[R.k]), 80, 100, { align: "center", color: INK });
        g.rect(60, 108, Math.round(40 * Math.max(0, R.left) / 2), 2, INK);
        arrow(g, 60, 92, "left", DARK); arrow(g, 100, 92, "right", DARK); arrow(g, 80, 78, "up", DARK); arrow(g, 80, 106, "down", DARK);
      } else {
        var f = 1 - R.fly / 0.25, tx = R.to === "left" ? 35 : R.to === "right" ? 125 : 80, ty = R.to === "up" ? 48 : R.to === "down" ? 120 : R.to === "none" ? 92 : 48;
        drawDish(g, R.k, Math.round(80 + (tx - 80) * f), Math.round(92 + (ty - 92) * f));
      }
      if (R.wt > 0) g.text(R.word, 80, 68, { align: "center", color: PAPER, shadow: INK });
    },
    end: function (R) {
      return out("dishes", R, R.good, [10, 18, 26], [t("放对 {n} 件", "{n} put right", { n: R.good }),
        [t("放得乱七八糟。老婆又放了一遍。", "All over the place. Your wife redid it.")],
        [t("基本放对了。锅还在水池里泡着。", "Mostly right. The pot is still soaking.")],
        [t("碗架整整齐齐。锅？明天再说。", "A tidy rack. The pot? Tomorrow.")]]);
    }
  });

  /* ---------------- 调酒: a recipe shown, then hidden; take the bottles in that order ---------------- */
  var BOT = [["金酒", "Gin"], ["朗姆", "Rum"], ["伏特加", "Vodka"], ["汤力水", "Tonic"], ["柠檬汁", "Lemon"], ["糖浆", "Syrup"]];
  var DRINK = [["金汤力", "Gin and tonic"], ["莫吉托", "Mojito"], ["自创一杯", "House special"], ["老板推荐", "The usual"]];
  function mixNext(R) {
    var len = 2 + Math.min(2, R.n), all = [0, 1, 2, 3, 4, 5], r = [];
    for (var i = 0; i < len; i++) r.push(all.splice(Math.floor(ML.rnd.next() * all.length), 1)[0]);
    R.rec = r; R.got = 0; R.show = 1.4 + len * 0.5; R.wait = 0; R.drink = L(DRINK[R.n % DRINK.length]); R.pour = 0;
  }
  ML.round("cocktail", {
    time: 0, floor: INK,
    tip: function () {
      return [t("学调酒。先看配方，记住顺序。", "Mixing drinks. Read the recipe, keep the order."),
        t("配方收起来后，左右选瓶，A 倒。三杯。A 开始", "Then pick the bottles: left, right, A to pour. Three drinks. A to start")];
    },
    start: function (R) { R.n = 0; R.N = 3; R.good = 0; R.c = 0; R.miss = 0; mixNext(R); },
    hud: function (R) { return t("调酒 · 第 {n} 杯", "Cocktail · drink {n}", { n: Math.min(R.N, R.n + 1) }); },
    update: function (R, dt) {
      R.pour = Math.max(0, R.pour - dt);
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) { R.n += 1; if (R.n >= R.N) R.over = true; else mixNext(R); } return; }
      if (R.show > 0) { R.show -= dt; R.want = null; if (ML.hit()) R.show = 0; return; }
      var want = R.rec[R.got];
      R.want = R.c === want ? "a" : (want > R.c ? "right" : "left");
      if (game.pressed("left")) { R.c = (R.c + 5) % 6; sfx("move"); }
      if (game.pressed("right")) { R.c = (R.c + 1) % 6; sfx("move"); }
      var pick = game.pressed("a") ? R.c : -1;
      if (ML.worldTap()) { var p = game.pointer; if (p.y > 70 && p.y < 120) { R.c = Math.max(0, Math.min(5, Math.floor((p.x - 8) / 24))); pick = R.c; } }
      if (pick < 0) return;
      R.pour = 0.4;
      if (pick === want) { R.got += 1; sfx("tap"); if (R.got >= R.rec.length) { R.good += 1; sfx("ok"); ML.pop(one([t("像那么回事", "Looks the part"), t("好喝", "Tasty")]), 80, 52); R.wait = 1.1; R.ok = true; } }
      else { R.miss += 1; sfx("err"); ML.pop(t("顺序错了，这杯倒掉", "Wrong order. Pour it out."), 80, 52); R.wait = 1.1; R.ok = false; }
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(0, 66, 160, 4, INK); g.rect(0, 120, 160, 24, INK); g.rect(0, 120, 160, 2, MID);
      for (var i = 0; i < 6; i++) {
        var x = 20 + i * 24, on = i === R.c && R.show <= 0 && R.wait <= 0, h = 26 + (i % 3) * 4;
        g.rect(x - 5, 116 - h, 10, h, i % 2 ? MID : PAPER); g.rect(x - 2, 112 - h, 4, 5, INK); g.frame(x - 5, 116 - h, 10, h, INK);
        g.rect(x - 4, 104 - h / 2, 8, 6, INK);
        if (on) { arrow(g, x, 76 - (h - 26), "down", PAPER); g.frame(x - 8, 114 - h - 6, 16, h + 10, PAPER); }
      }
      if (R.show <= 0 && R.wait <= 0) g.text(L(BOT[R.c]), Math.max(24, Math.min(136, 20 + R.c * 24)), 124, { align: "center", color: PAPER });
      /* the glass, filling layer by layer */
      g.line(64, HUD + 8, 96, HUD + 8, PAPER); g.line(64, HUD + 8, 80, HUD + 30, PAPER); g.line(96, HUD + 8, 80, HUD + 30, PAPER);
      g.rect(79, HUD + 30, 2, 12, PAPER); g.rect(72, HUD + 42, 16, 2, PAPER);
      for (i = 0; i < R.got; i++) { var yy = HUD + 26 - i * 5, hw = Math.round((HUD + 30 - yy) * 0.7); g.rect(80 - hw, yy, hw * 2, 4, i % 2 ? MID : PAPER); }
      if (R.show > 0) {
        /* the recipe, one bottle a line, so a long name never runs out of the card */
        var wh = 20 + R.rec.length * 12;
        g.window(30, HUD + 2, 100, wh);
        g.text(R.drink, 80, HUD + 3, { align: "center", color: INK });
        for (i = 0; i < R.rec.length; i++) g.text((i + 1) + "  " + L(BOT[R.rec[i]]), 54, HUD + 16 + i * 12, { color: DARK });
        g.rect(40, HUD + wh - 2, Math.round(80 * R.show / (1.4 + R.rec.length * 0.5)), 2, INK);
      } else { g.text(R.drink, 3, HUD + 4, { color: PAPER }); g.text(t("第 {n} 步", "Step {n}", { n: R.got + 1 }), 157, HUD + 4, { align: "right", color: MID }); }
    },
    end: function (R) {
      return out("cocktail", R, R.good, [1, 2, 3], [t("调对 {n} 杯", "{n} mixed right", { n: R.good }),
        [t("调了三杯，自己喝了。还是白酒好。", "Three drinks, all yours. Baijiu is better.")],
        [t("有两杯像样。还是白酒好。", "Two decent ones. Baijiu is still better.")],
        [t("三杯都对。朋友夸你。你说还是白酒好。", "All three right. Friends praise you. You say baijiu is better.")]]);
    }
  });

  /* ---------------- 摩托: the road bends; lean the bike so it stays on the line ---------------- */
  ML.round("moto", {
    time: 22, floor: INK,
    tip: function () {
      return [t("周末骑摩托出去。山路弯多。", "A weekend ride. The hill road bends."),
        t("按住左右压弯，跟着路走，别出线。A 开始", "Hold left or right to lean with the road. A to start")];
    },
    start: function (R) { R.lean = 0; R.road = 0; R.bend = 0; R.next = 1.2; R.in = 0; R.out = 0; R.off = 0; R.z = 0; },
    hud: function (R) { return t("摩托 · 稳 {n} 秒", "Ride · {n} s smooth", { n: Math.floor(R.in) }); },
    update: function (R, dt) {
      R.z += dt;
      R.next -= dt;
      if (R.next <= 0) { R.bend = R.bend ? 0 : (ML.rnd.next() < 0.5 ? -1 : 1) * (0.5 + ML.rnd.next() * 0.5); R.next = R.bend ? 1.6 + ML.rnd.next() : 0.8 + ML.rnd.next() * 0.8; }
      R.road += (R.bend - R.road) * Math.min(1, dt * 1.6);
      var d = (game.btn("right") || (game.pointer.down && ML.worldTap(true) && game.pointer.x > 80) ? 1 : 0) - (game.btn("left") || (game.pointer.down && ML.worldTap(true) && game.pointer.x <= 80) ? 1 : 0);
      R.lean = Math.max(-1, Math.min(1, R.lean + d * dt * 2.2 - (d ? 0 : R.lean * dt * 1.5)));
      var err = R.lean - R.road;
      R.want = err < -0.12 ? "right" : err > 0.12 ? "left" : null;
      if (Math.abs(err) < 0.22) R.in += dt;
      else { R.out += dt; if (Math.abs(err) > 0.6 && R.off <= 0) { R.off = 1; sfx("err"); ML.pop(err > 0 ? t("压过了", "Too far in") : t("压不下去", "Not leaning"), 80, 60); } }
      if (R.off > 0) R.off -= dt;
    },
    draw: function (g, R) {
      var tilt = R.lean * 0.16, i, y;
      function hz(x) { return Math.round(56 + (x - 80) * tilt); }
      /* the hills and the horizon tilt a little with you; the sky stays up and the ground down */
      g.clear(MID);
      for (var x = 0; x < 160; x += 2) {
        var hy = hz(x);
        g.rect(x, HUD, 2, hy - HUD, PAPER);
        g.rect(x, hy - 3 - Math.round(3 * Math.abs(Math.sin(x / 13 + R.z * 0.3))), 2, 4 + Math.round(3 * Math.abs(Math.sin(x / 13 + R.z * 0.3))), DARK);
      }
      /* the road comes up from the horizon and runs to the bend's side; no row is drawn above the horizon */
      for (y = 46; y < 144; y += 2) {
        var f = Math.max(0, (y - 56) / 88), cx = Math.round(80 + R.road * 60 * (1 - f) * (1 - f)), hw = Math.round(4 + f * 62);
        if (y < hz(cx) + 1) continue;
        g.rect(cx - hw, y, hw * 2, 2, DARK);
        if ((Math.floor(y / 6 + R.z * 12) % 3) === 0) g.rect(cx - 1, y, 2, 2, PAPER);
        g.rect(cx - hw, y, 1, 2, INK); g.rect(cx + hw - 1, y, 1, 2, INK);
      }
      /* the bike from behind, leaning */
      var bx = 80, by = 132, lx = Math.round(R.lean * 10);
      g.line(bx, by, bx + lx, by - 22, INK); g.line(bx + 1, by, bx + lx + 1, by - 22, INK);
      g.rect(bx - 3, by - 4, 7, 6, INK);
      g.line(bx + lx - 9, by - 20, bx + lx + 9, by - 20, INK);
      g.rect(bx + lx - 5, by - 18, 10, 10, DARK); g.frame(bx + lx - 5, by - 18, 10, 10, INK);
      g.circle(bx + Math.round(lx * 1.3), by - 26, 4, INK, true);
      /* where the road wants you: a gauge */
      g.rect(40, 136, 80, 4, INK); g.rect(Math.round(80 + R.road * 36) - 6, 136, 12, 4, PAPER); g.rect(Math.round(80 + R.lean * 36) - 1, 134, 3, 8, PAPER); g.frame(Math.round(80 + R.lean * 36) - 2, 133, 5, 10, INK);
    },
    end: function (R) {
      var s = Math.round(R.in);
      return out("moto", R, s, [8, 13, 17], [t("顺着路骑了 {n} 秒", "{n} s with the road", { n: s }),
        [t("压弯压怂了。回家没敢说。", "Lost your nerve on the bends. Not mentioned at home.")],
        [t("骑了一圈，风很大。", "A loop. Windy.")],
        [t("弯道一个接一个，人车合一。回来在车库擦了半天车。", "Bend after bend, one with the bike. Then polishing it in the garage.")]]);
    }
  });

  /* ---------------- NAS: files come in; each to the left or right disk, and keep both from running out ---------------- */
  var FILES = [["电影", "Films", 5], ["照片", "Photos", 3], ["学习资料", "Study files", 4], ["备份的备份", "Backup of the backup", 6], ["孩子视频", "Kids", 4], ["游戏", "Games", 5], ["文档", "Documents", 1], ["音乐", "Music", 2]];
  function nasNext(R) { R.f = FILES[Math.floor(ML.rnd.next() * FILES.length)]; R.fall = 0; }
  ML.round("nas", {
    time: 24, floor: INK,
    tip: function () {
      return [t("NAS 到了，两块硬盘，每块 12T。", "The NAS is here: two disks, 12 TB each."),
        t("文件来了，左右选一块盘放。放不下就得再买盘。A 开始", "Files come in. Left or right disk. Too full and it's another disk. A to start")];
    },
    start: function (R) { R.d = [0, 0]; R.saved = 0; R.tb = 0; R.buy = 0; R.slide = 0; nasNext(R); },
    hud: function (R) { return t("NAS · 存了 {n}T", "NAS · {n} TB kept", { n: R.tb }); },
    update: function (R, dt) {
      if (R.slide > 0) { R.slide -= dt; R.want = null; return; }
      var sz = R.f[2], fit = [R.d[0] + sz <= 12, R.d[1] + sz <= 12];
      R.want = fit[0] && (!fit[1] || R.d[0] >= R.d[1]) ? "left" : fit[1] ? "right" : "left";   /* the fuller disk that still takes it */
      var k = -1, d = dirHit(80, 80);
      if (d === "left") k = 0; else if (d === "right") k = 1;
      if (k < 0) return;
      R.to = k; R.slide = 0.3;
      if (R.d[k] + sz <= 12) { R.d[k] += sz; R.saved += 1; R.tb += sz; sfx(R.d[k] === 12 ? "ok" : "tap"); if (R.d[k] === 12) ML.pop(t("正好装满", "Full to the byte"), k ? 120 : 40, 60); }
      else { R.buy += 1; R.d[k] = sz; sfx("err"); ML.pop(t("放不下，又买了一块", "No room. Another disk."), 80, 60); }
      if (R.d[k] === 12) R.d[k] = 0;   /* a full disk goes on the shelf, a new one in */
      nasNext(R);
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(30, 64, 100, 56, INK); g.rect(32, 66, 96, 52, MID);
      for (var k = 0; k < 2; k++) {
        var x = 38 + k * 46;
        g.rect(x, 70, 38, 46, INK); g.rect(x + 2, 72, 34, 42, PAPER);
        var h = Math.round(42 * R.d[k] / 12);
        g.rect(x + 2, 114 - h, 34, h, R.d[k] >= 10 ? DARK : MID);
        for (var s = 1; s < 12; s++) g.rect(x + 2, 114 - Math.round(42 * s / 12), 3, 1, INK);
        g.text(R.d[k] + "/12T", x + 19, 120, { align: "center", color: PAPER });
        arrow(g, x + 19, 92, k ? "right" : "left", INK);
      }
      g.rect(124, 68, 2, 2, PAPER);
      /* the file on its way */
      var fw = 30 + R.f[2] * 6, fx = 80 - fw / 2, fy = HUD + 14;
      g.window(fx, fy, fw, 30);
      g.text(L(R.f), 80, fy + 2, { align: "center", color: INK });
      g.text(R.f[2] + "T", 80, fy + 15, { align: "center", color: DARK });
      if (R.buy) g.text(t("多买了 {n} 块盘", "{n} extra disks", { n: R.buy }), 80, 132, { align: "center", color: MID });
    },
    end: function (R) {
      return out("nas", R, R.saved, [12, 20, 28], [t("存了 {n} 批，{t}T", "{n} batches, {t} TB", { n: R.saved, t: R.tb }),
        [t("盘又买了一块。资料是一眼没看。", "Another disk bought. Nothing in it watched.")],
        [t("文件都在了。打开过的不到十个。", "All filed. Fewer than ten ever opened.")],
        [t("两块盘码得整整齐齐。学习资料还是没学。", "Two disks packed neatly. The study files, unstudied.")]]);
    }
  });

  /* ---------------- 抓虫: a butterfly flutters; move the net under it and swoop ---------------- */
  ML.round("bugs", {
    time: 20, floor: DARK,
    tip: function () {
      return [t("带孩子去公园抓蝴蝶。孩子在玩手机。", "Butterflies in the park with the kid. The kid is on the phone."),
        t("方向键挪网，A 一扑。也可以直接点蝴蝶。A 开始", "Arrows move the net, A swoops. Or tap the butterfly. A to start")];
    },
    start: function (R) { R.x = 80; R.y = 90; R.bx = 80; R.by = 60; R.vx = 20; R.vy = 0; R.got = 0; R.sw = 0; R.wing = 0; R.tries = 0; },
    hud: function (R) { return t("抓虫 · 抓到 {n}", "Bugs · {n} caught", { n: R.got }); },
    update: function (R, dt) {
      R.wing += dt;
      if (ML.rnd.next() < dt * 2.5) { R.vx = (ML.rnd.next() - 0.5) * 90; R.vy = (ML.rnd.next() - 0.5) * 70; }
      R.bx = Math.max(14, Math.min(146, R.bx + R.vx * dt)); R.by = Math.max(HUD + 14, Math.min(110, R.by + R.vy * dt));
      if (R.bx <= 14 || R.bx >= 146) R.vx = -R.vx; if (R.by <= HUD + 14 || R.by >= 110) R.vy = -R.vy;
      if (R.sw > 0) { R.sw -= dt; R.want = null; return; }
      var sp = 90 * dt;
      if (game.btn("left")) R.x -= sp; if (game.btn("right")) R.x += sp; if (game.btn("up")) R.y -= sp; if (game.btn("down")) R.y += sp;
      R.x = Math.max(10, Math.min(150, R.x)); R.y = Math.max(HUD + 10, Math.min(118, R.y));
      var dx = R.bx - R.x, dy = R.by - R.y, near = Math.abs(dx) < 9 && Math.abs(dy) < 9;
      R.want = near ? "a" : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
      var swoop = game.pressed("a");
      if (ML.worldTap()) { R.x = game.pointer.x; R.y = game.pointer.y; swoop = true; dx = R.bx - R.x; dy = R.by - R.y; }
      if (!swoop) return;
      R.sw = 0.4; R.tries += 1;
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        R.got += 1; sfx("ok"); ML.pop(one([t("抓到了", "Got it"), t("孩子抬头看了一眼", "The kid looked up")]), R.x, R.y - 16);
        R.bx = ML.rnd.next() < 0.5 ? 10 : 150; R.by = HUD + 20 + ML.rnd.next() * 60;
      } else { sfx("miss"); ML.pop(t("扑空", "Missed"), R.x, R.y - 16); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 40, PAPER, 1);
      for (var i = 0; i < 9; i++) { g.rect(i * 19, 112 + (i % 3) * 2, 3, 6, DARK); g.rect(i * 19 + 8, 116, 2, 5, DARK); }
      g.rect(0, 120, 160, 24, DARK);
      /* the butterfly: wings open and shut */
      var bx = Math.round(R.bx), by = Math.round(R.by), w = Math.floor(R.wing * 10) % 2 ? 5 : 2;
      ML.disc(g, bx - 3, by - 2, w, 4, PAPER); ML.disc(g, bx + 3, by - 2, w, 4, PAPER);
      ML.ellipse(g, bx - 3, by - 2, w, 4, INK); ML.ellipse(g, bx + 3, by - 2, w, 4, INK);
      g.rect(bx, by - 5, 1, 8, INK);
      /* the net on its pole from the bottom right */
      var nx = Math.round(R.x), ny = Math.round(R.y + (R.sw > 0 ? 4 : 0));
      g.line(nx + 7, ny + 7, 158, 142, INK); g.line(nx + 8, ny + 7, 159, 142, DARK);
      g.circle(nx, ny, 9, INK, false); g.circle(nx, ny, 8, DARK, false);
      for (var k = -6; k <= 6; k += 3) g.rect(nx + k, ny - 6, 1, 12, DARK);
    },
    end: function (R) {
      return out("bugs", R, R.got, [3, 6, 9], [t("抓到 {n} 只", "{n} caught", { n: R.got }),
        [t("一只没抓着，自己玩得一身汗。", "Hardly one. You sweated, the kid didn't.")],
        [t("抓了几只，拍完照放了。", "A few, photographed, let go.")],
        [t("满满一盒。孩子说“爸你好厉害”，然后接着玩手机。", "A full box. The kid says \"wow\", then back to the phone.")]]);
    }
  });

  /* ---------------- 软路由: hold A to flash; when the family asks why the internet is down, let go and answer (B) ---------------- */
  var ASK = [["老婆：网怎么断了？", "Wife: Is the internet down?"], ["孩子：爸，网课卡了！", "Kid: Dad, my class froze!"], ["妈：电视怎么不动了", "Mum: The TV stopped"], ["老婆：你又在弄那个盒子？", "Wife: The box again?"]];
  ML.round("router", {
    time: 24, floor: INK,
    tip: function () {
      return [t("给软路由刷固件。按住 A 刷，进度满了算一台。", "Flashing the soft router. Hold A; a full bar is one flash."),
        t("家里人问网，松开 A，按 B 回一句“马上好”。A 开始", "When family ask about the net, let go and press B: \"In a minute\". A to start")];
    },
    start: function (R) { R.p = 0; R.done = 0; R.ask = null; R.at = 2.5 + ML.rnd.next() * 2; R.calm = 0; R.angry = 0; R.brick = 0; },
    hud: function (R) { return t("刷好 {n} 台", "{n} flashed", { n: R.done }); },
    update: function (R, dt) {
      var hold = game.btn("a") || (ML.worldTap(true) && game.pointer.y > 50);
      R.brick = Math.max(0, R.brick - dt);
      if (!R.ask) { R.at -= dt; if (R.at <= 0) { R.ask = { q: one(ASK), left: 1.8 }; sfx("err"); } }
      if (R.ask) {
        R.want = hold ? "let" : "b";
        R.ask.left -= dt;
        var said = game.pressed("b") || (ML.worldTap() && game.pointer.y <= 50);
        if (said && !hold) { R.calm += 1; sfx("ok"); ML.pop(t("马上好", "In a minute"), 80, 44); R.ask = null; R.at = 3 + ML.rnd.next() * 3; return; }
        if (R.ask.left <= 0) { R.angry += 1; R.ask = null; R.at = 3 + ML.rnd.next() * 3; R.p = 0; R.brick = 1.2; sfx("lose"); ML.pop(t("电源被拔了。重来。", "Someone pulled the plug. Again."), 80, 70); return; }
        if (hold) { R.p = Math.max(0, R.p - dt * 0.2); return; }   /* flashing while they wait: it slows, and they get crosser */
        return;
      }
      R.want = R.brick > 0 ? null : "hold";
      if (hold && R.brick <= 0) {
        R.p += dt * 0.34;
        if (R.p >= 1) { R.p = 0; R.done += 1; sfx("win"); ML.pop(one([t("刷好了，跑分满了", "Flashed. Benchmarks maxed."), t("又快了 2 毫秒", "2 ms faster")]), 80, 70); }
      }
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.dither(0, HUD, 160, 40, INK, 1);
      /* the little box, its lights, the cable to the laptop */
      g.rect(22, 76, 64, 24, INK); g.rect(24, 78, 60, 20, MID);
      for (var i = 0; i < 4; i++) g.rect(30 + i * 8, 84, 4, 4, R.p > 0 && Math.floor(R.p * 40 + i) % 2 ? PAPER : DARK);
      g.rect(70, 84, 8, 6, INK);
      g.line(78, 88, 104, 100, INK);
      g.rect(100, 88, 46, 28, INK); g.rect(102, 90, 42, 22, R.brick > 0 ? DARK : PAPER); g.rect(96, 116, 54, 4, INK);
      g.text(R.brick > 0 ? "×" : Math.floor(R.p * 100) + "%", 123, 94, { align: "center", color: INK });
      g.rect(20, 124, 120, 6, INK); g.rect(21, 125, Math.round(118 * R.p), 4, PAPER);
      g.text(t("A 按住刷机", "Hold A"), 80, 131, { align: "center", color: MID });
      if (R.ask) {
        g.window(6, HUD + 4, 148, 34);
        g.text(L(R.ask.q), 80, HUD + 6, { align: "center", color: INK });
        g.text(t("B 回：马上好", "B: in a minute"), 80, HUD + 20, { align: "center", color: DARK });
        g.rect(30, HUD + 34, Math.round(100 * R.ask.left / 1.8), 2, INK);
      }
    },
    end: function (R) {
      var n = R.done * 2 + R.calm - R.angry;
      return out("router", R, Math.max(0, n), [6, 10, 14], [t("刷好 {d} 台，回了 {c} 次“马上好”", "{d} flashed, \"in a minute\" {c} times", { d: R.done, c: R.calm }),
        [t("网断了一下午，家里人都知道是你。", "The net was down all afternoon. Everyone knew why.")],
        [t("刷好了。网速快了，家里人没感觉。", "Flashed. Faster, and nobody noticed.")],
        [t("刷好了，家里没人发现网断过。这是最高境界。", "Flashed, and nobody noticed it was ever down. Mastery.")]]);
    }
  });

  /* ---------------- 9.9 包邮耳机: the cable is in knots; each knot comes out with its arrows in order ---------------- */
  ML.round("earbuds", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("9.9 包邮的耳机到了，线已经缠成一团。", "The 9.9-yuan earbuds are here, already in a tangle."),
        t("照着箭头按，一个结一个结解开。按错了结会更紧。A 开始", "Press the arrows in order, knot by knot. A wrong one pulls it tighter. A to start")];
    },
    start: function (R) { R.knot = 0; R.N = 4; R.seq = []; R.at = 0; R.slip = 0; R.shake = 0; R.k = 0; R.mk = function () { var n = 3 + R.knot; R.seq = []; for (var i = 0; i < n; i++) R.seq.push(ARROWS[Math.floor(ML.rnd.next() * 4)]); R.at = 0; }; R.mk(); },
    hud: function (R) { return t("解开 {n} 个结", "{n} knots out", { n: R.knot }); },
    update: function (R, dt) {
      R.shake = Math.max(0, R.shake - dt); R.k += dt;
      if (R.knot >= R.N) { R.over = true; return; }
      R.want = R.seq[R.at];
      var d = dirHit(80, 60);
      if (!d) return;
      if (d === R.seq[R.at]) { R.at += 1; sfx("tick"); if (R.at >= R.seq.length) { R.knot += 1; sfx("ok"); ML.pop(t("解开一个", "One knot out"), 80, 54); if (R.knot < R.N) R.mk(); } }
      else { R.slip += 1; R.at = 0; R.shake = 0.3; sfx("err"); ML.pop(t("更紧了", "Tighter"), 80, 54); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.dither(0, HUD, 160, 120, DARK, 1);
      var sx = R.shake > 0 ? Math.round(Math.sin(R.k * 60) * 2) : 0;
      /* the cable: a tangle that loosens knot by knot */
      var left = R.N - R.knot;
      for (var i = 0; i < 40; i++) {
        var a = i * 0.7, rr = 6 + left * 5 + (i % 5);
        g.pixel(Math.round(80 + sx + Math.cos(a) * rr * (1 + (i % 3) * 0.1)), Math.round(64 + Math.sin(a * 1.3) * rr * 0.7), INK);
        g.pixel(Math.round(81 + sx + Math.cos(a + 0.2) * rr), Math.round(64 + Math.sin(a * 1.3 + 0.2) * rr * 0.7), DARK);
      }
      for (i = 0; i < left; i++) g.circle(70 + sx + i * 7, 60 + (i % 2) * 6, 3, INK, true);
      g.line(54, 46, 36, 28, INK); g.circle(34, 26, 4, PAPER, true); g.circle(34, 26, 4, INK, false);
      g.line(106, 46, 124, 28, INK); g.circle(126, 26, 4, PAPER, true); g.circle(126, 26, 4, INK, false);
      g.line(80, 82, 80, 96, INK); g.rect(77, 96, 7, 4, INK);
      /* the arrows to press */
      var n = R.seq.length, x0 = 80 - n * 8;
      g.rect(x0 - 4, 106, n * 16 + 8, 18, INK);
      for (i = 0; i < n; i++) { g.rect(x0 + i * 16 + 1, 108, 14, 14, i < R.at ? MID : PAPER); arrow(g, x0 + i * 16 + 8, 115, R.seq[i], i < R.at ? DARK : INK); }
      g.text(t("第 {k}/{n} 个结", "Knot {k} of {n}", { k: Math.min(R.N, R.knot + 1), n: R.N }), 80, 128, { align: "center", color: PAPER });
    },
    end: function (R) {
      var n = R.knot * 3 - R.slip;
      return out("earbuds", R, Math.max(0, n), [4, 8, 11], [t("解开 {n} 个结", "{n} knots out", { n: R.knot }),
        [t("还是一团。干脆又下单了一副，9.9 包邮。", "Still a ball. You ordered another pair. 9.9, free shipping.")],
        [t("解开了。戴上一听，左耳没声。", "Untangled. Put them in: the left one is silent.")],
        [t("解得干干净净。两边都响！这钱花得值。", "Clean. Both sides work! Money well spent.")]]);
    }
  });

  /* ---------------- 充电线: the phone needs one end; the drawer's cables go by on a belt; A takes the one in the frame ---------------- */
  var PLUG = [["C 口", "USB-C"], ["老安卓口", "Micro USB"], ["圆口", "Barrel"], ["扁口", "Flat"]];
  function plugNext(R) { R.need = Math.floor(ML.rnd.next() * 4); }
  function drawPlug(g, k, x, y, tone) {
    g.rect(x - 6, y - 8, 12, 12, tone); g.frame(x - 6, y - 8, 12, 12, INK);
    g.rect(x - 1, y + 4, 2, 6, INK);
    if (k === 0) { g.rect(x - 3, y - 13, 6, 5, INK); g.rect(x - 2, y - 12, 4, 2, MID); }
    else if (k === 1) { g.rect(x - 3, y - 12, 6, 4, INK); g.rect(x - 2, y - 13, 4, 1, INK); }
    else if (k === 2) g.circle(x, y - 11, 3, INK, true);
    else g.rect(x - 4, y - 11, 8, 3, INK);
  }
  ML.round("cable", {
    time: 22, floor: DARK,
    tip: function () {
      return [t("手机要没电了。抽屉里一大团充电线。", "The phone is dying. The drawer is a tangle of cables."),
        t("要哪种看手机。对的那个经过框里时按 A。A 开始", "The phone shows which. A when the right one is in the frame. A to start")];
    },
    start: function (R) { R.belt = []; R.off = 0; R.got = 0; R.bad = 0; R.drawer = 23; plugNext(R); for (var i = 0; i < 8; i++) R.belt.push(Math.floor(ML.rnd.next() * 4)); },
    hud: function (R) { return t("配对 {n} 个", "{n} matched", { n: R.got }); },
    update: function (R, dt) {
      R.off += dt * (26 + R.got * 3);
      if (R.off >= 24) { R.off -= 24; R.belt.shift(); R.belt.push(ML.rnd.next() < 0.35 ? R.need : Math.floor(ML.rnd.next() * 4)); }
      var inFrame = -1;
      for (var i = 0; i < R.belt.length; i++) if (Math.abs(160 - (i * 24 - R.off) - 12 - 80) < 8) inFrame = i;
      R.want = inFrame >= 0 && R.belt[inFrame] === R.need ? "a" : null;
      if (!ML.hit()) return;
      if (inFrame >= 0 && R.belt[inFrame] === R.need) { R.got += 1; sfx("ok"); ML.pop(t("充上了", "Charging"), 80, 52); R.belt[inFrame] = -1; plugNext(R); }
      else { R.bad += 1; sfx("err"); ML.pop(inFrame >= 0 && R.belt[inFrame] >= 0 ? t("插不进去", "Doesn't fit") : t("空的", "Nothing there"), 80, 52); }
    },
    draw: function (g, R) {
      g.clear(MID);
      /* the phone and the plug it wants */
      g.rect(62, HUD + 4, 36, 54, INK); g.rect(65, HUD + 8, 30, 42, PAPER);
      g.rect(66, HUD + 10, 8, 4, INK); g.rect(67, HUD + 11, 2, 2, PAPER);
      drawPlug(g, R.need, 80, HUD + 34, MID);
      g.text(L(PLUG[R.need]), 80, HUD + 58, { align: "center", color: INK });
      /* the belt */
      g.rect(0, 96, 160, 30, DARK); g.rect(0, 126, 160, 2, INK);
      for (var i = 0; i < R.belt.length; i++) {
        var x = Math.round(160 - (i * 24 - R.off) - 12);
        if (R.belt[i] >= 0 && x > -10 && x < 170) drawPlug(g, R.belt[i], x, 114, PAPER);
      }
      g.frame(70, 96, 20, 30, PAPER); g.frame(69, 95, 22, 32, INK);
      g.text(t("抽屉里还有 {n} 根", "{n} still in the drawer", { n: R.drawer }), 80, 130, { align: "center", color: DARK });
    },
    end: function (R) {
      var n = R.got * 2 - R.bad;
      return out("cable", R, Math.max(0, n), [6, 11, 16], [t("配上 {n} 根", "{n} matched", { n: R.got }),
        [t("找了半天，用了老婆的。", "In the end you used your wife's.")],
        [t("充上了。抽屉里还有 23 根线，一根都舍不得扔。", "Charging. 23 cables in the drawer, not one thrown out.")],
        [t("一插就对。抽屉里 23 根线，你知道每根是哪来的。", "Right first time. 23 in the drawer, and you know where each came from.")]]);
    }
  });

  /* ---------------- 抚摸旧手机: a slow stroke across the old phone, held and let go at the far side; it lights after five ---------------- */
  var SMS = [["妈：天冷，多穿点。", "Mum: It's cold, wrap up."], ["老同学：周末出来喝一杯？", "Old classmate: A drink this weekend?"],
    ["你：到家了。", "You: Home now."], ["话费余额不足，请及时充值。", "Your balance is low. Please top up."], ["她：我也是。", "Her: Me too."]];
  ML.round("oldphone", {
    time: 0, floor: INK,
    tip: function () {
      return [t("抽屉里翻出旧手机。慢慢摸一遍。", "The old phone from the drawer. Stroke it, slowly."),
        t("按住 A，手划过去，到另一头就松开。慢慢来。A 开始", "Hold A to stroke across; let go at the far end. Slowly. A to start")];
    },
    start: function (R) { R.x = 0; R.held = false; R.good = 0; R.slip = 0; R.N = 5; R.lit = 0; R.msg = one(SMS); R.tries = 0; },
    hud: function (R) { return t("旧手机 · {n}/5", "Old phone · {n}/5", { n: R.good }); },
    update: function (R, dt) {
      if (R.lit > 0) { R.lit += dt; R.want = null; if (R.lit > 3 && ML.hit()) R.over = true; if (R.lit > 6) R.over = true; return; }
      var hold = ML.holding();
      if (hold) { R.held = true; R.x += dt * 0.55; if (R.x > 1.15) { R.held = false; R.x = 0; R.slip += 1; R.tries += 1; sfx("miss"); ML.pop(t("滑出去了", "Slid off"), 80, 60); return; } }
      else if (R.held) {
        R.held = false; R.tries += 1;
        if (R.x >= 0.85) { R.good += 1; sfx("tick"); ML.pop(one([t("温的", "Warm"), t("嗯", "Mm")]), 80, 60); if (R.good >= R.N) { R.lit = 0.01; sfx("win"); } }
        else { R.slip += 1; sfx("miss"); ML.pop(t("还没到头", "Not to the end"), 80, 60); }
        R.x = 0;
      }
      R.want = R.x >= 0.92 ? "let" : "hold";
      if (R.tries >= 12 && !R.lit) R.over = true;
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(20, 110, 120, 34, INK);
      /* the old flip phone, open on the table */
      g.rect(56, HUD + 6, 48, 44, INK); g.rect(60, HUD + 10, 40, 32, R.lit ? PAPER : DARK);
      if (R.lit) { var w = g.wrap(L(R.msg), 36); for (var i = 0; i < w.length && i < 2; i++) g.text(w[i], 80, HUD + 14 + i * 13, { align: "center", color: INK }); }
      else for (i = 0; i < R.good; i++) g.rect(64 + i * 7, HUD + 36, 5, 3, MID);
      g.rect(56, HUD + 50, 48, 2, MID);
      g.rect(56, HUD + 52, 48, 44, INK); g.rect(58, HUD + 54, 44, 40, MID);
      for (var r = 0; r < 4; r++) for (var c = 0; c < 3; c++) g.rect(63 + c * 13, HUD + 58 + r * 9, 9, 6, PAPER);
      /* the hand, a thumb's width, moving across */
      var hx = Math.round(40 + Math.min(1.15, R.x) * 80);
      if (!R.lit) { g.rect(hx - 6, 62, 12, 20, R.held ? PAPER : MID); g.frame(hx - 6, 62, 12, 20, INK); g.rect(hx - 4, 58, 8, 5, R.held ? PAPER : MID); g.frame(hx - 4, 58, 8, 5, INK); }
      g.rect(40, 122, 80, 3, DARK); g.rect(108, 120, 12, 7, MID); g.rect(40 + Math.round(Math.min(1, R.x) * 80) - 1, 119, 3, 9, PAPER);
    },
    end: function (R) {
      return out("oldphone", R, R.good, [2, 4, 5], [R.lit ? L(R.msg) : t("摸了 {n} 下", "{n} strokes", { n: R.good }),
        [t("没亮。放回抽屉了。", "It didn't light. Back in the drawer.")],
        [t("屏幕闪了一下，又暗了。", "The screen flickered, then went dark.")],
        [t("亮了。一条旧短信。你看了很久，没有回。", "It lit: an old text. You looked a long while. No reply.")]]);
    }
  });
  /* ---------------- 充电头: each device wants a port, some watts and a protocol; four chargers on the desk, and the small ones get hot ---------------- */
  var CHG = [   /* name, watts, ports, protocols, how fast it heats */
    [["原装 5W 小白块", "The old 5W cube"], 5, "A", [], 0.3],
    [["20W 小方块", "20W cube"], 20, "C", ["PD"], 1],
    [["65W 氮化镓", "65W GaN"], 65, "CA", ["PD", "QC"], 1.4],
    [["100W 大砖头", "100W brick"], 100, "C", ["PD"], 0.35]];
  var DEV = [   /* name, its cable's port, the watts it takes, its protocol ("" takes anything) */
    [["手机", "Phone"], "C", 20, "PD"], [["笔记本", "Laptop"], "C", 65, "PD"], [["平板", "Tablet"], "C", 30, "PD"],
    [["安卓旗舰", "Android flagship"], "C", 33, "QC"], [["耳机盒", "Earbud case"], "C", 5, ""], [["老安卓", "Old Android"], "A", 10, "QC"],
    [["手表", "Watch"], "A", 5, ""], [["充电宝", "Power bank"], "C", 18, "PD"]];
  function chgTry(c, d) {   /* what charger c does for device d: watts and points, or -1 when the cable doesn't go in */
    var C = CHG[c], D = DEV[d];
    if (C[2].indexOf(D[1]) < 0) return { w: 0, p: -1 };
    var w = (!D[3] || C[3].indexOf(D[3]) >= 0) ? Math.min(C[1], D[2]) : Math.min(5, D[2]);
    return { w: w, p: w >= D[2] ? 2 : w * 2 >= D[2] ? 1 : 0 };
  }
  function chgBest(R) {
    var best = -1, bv = -9;
    for (var c = 0; c < 4; c++) {
      if (R.heat[c] >= 1) continue;
      var r = chgTry(c, R.d), v = r.p * 10 - (r.w / 30) * CHG[c][4];
      if (v > bv) { bv = v; best = c; }
    }
    return best;
  }
  ML.round("charger", {
    time: 26, floor: INK,
    tip: function () {
      return [t("桌上四个充电头。家里的东西排着队要充电。", "Four chargers on the desk, and the house's things queue up."),
        t("口要对，瓦数够，协议对上才快充。小的会烫。A 开始", "Right port, enough watts, the right protocol for speed. Small ones get hot. A to start")];
    },
    start: function (R) { R.heat = [0, 0, 0, 0]; R.c = 2; R.pts = 0; R.full = 0; R.miss = 0; R.gap = 0; R.d = Math.floor(ML.rnd.next() * DEV.length); R.left = 4; R.say = ""; R.sayT = 0; },
    hud: function (R) { return t("充电头 · {n} 分", "Chargers · {n} pts", { n: R.pts }); },
    update: function (R, dt) {
      R.sayT = Math.max(0, R.sayT - dt);
      for (var i = 0; i < 4; i++) R.heat[i] = Math.max(0, R.heat[i] - dt * 0.35);
      if (R.gap > 0) { R.gap -= dt; R.want = null; if (R.gap <= 0) { var n = Math.floor(ML.rnd.next() * (DEV.length - 1)); R.d = n >= R.d ? n + 1 : n; R.left = 4; } return; }
      R.left -= dt;
      if (R.left <= 0) { R.miss += 1; sfx("miss"); R.say = t("没等到，关机了", "It gave up and died"); R.sayT = 1.1; R.gap = 0.5; return; }
      var b = chgBest(R);
      R.want = b < 0 ? null : R.c === b ? "a" : b > R.c ? "right" : "left";
      if (game.pressed("left")) { R.c = (R.c + 3) % 4; sfx("move"); }
      if (game.pressed("right")) { R.c = (R.c + 1) % 4; sfx("move"); }
      var pick = game.pressed("a") ? R.c : -1;
      if (ML.worldTap()) { var p = game.pointer; if (p.y > 60 && p.y < 126) { R.c = Math.max(0, Math.min(3, Math.floor(p.x / 40))); pick = R.c; } }
      if (pick < 0) return;
      if (R.heat[pick] >= 1) { R.miss += 1; sfx("err"); R.say = t("烫手，换一个", "Too hot. Another one."); R.sayT = 1.1; return; }
      var r = chgTry(pick, R.d);
      if (r.p < 0) { R.miss += 1; sfx("err"); R.say = t("插不进去", "Doesn't go in"); R.sayT = 1.1; return; }
      R.pts += r.p; if (r.p === 2) R.full += 1;
      R.heat[pick] = Math.min(1.6, R.heat[pick] + r.w / 30 * CHG[pick][4]);
      sfx(r.p === 2 ? "ok" : r.p ? "tap" : "miss");
      R.say = r.p === 2 ? t("满速快充", "Full speed") : r.p ? t("能充，慢", "Charging, slowly") : t("协议不对，只有 5W", "No handshake: 5 W"); R.sayT = 1.1;
      R.gap = 0.5;
    },
    draw: function (g, R) {
      g.clear(DARK);
      /* the device that waits, and what it wants */
      var D = DEV[R.d];
      g.rect(0, HUD, 160, 44, INK);
      if (R.gap <= 0) {
        g.rect(6, HUD + 6, 16, 26, MID); g.frame(6, HUD + 6, 16, 26, PAPER); g.rect(9, HUD + 9, 10, 17, DARK);
        g.rect(9, HUD + 9, Math.round(10 * Math.max(0, R.left) / 4), 2, PAPER);
        g.text(L(D[0]), 28, HUD + 4, { color: PAPER });
        g.text(t("{p} 口 · {w}W · {pr}", "{p} port · {w} W · {pr}", { p: D[1], w: D[2], pr: D[3] || t("都行", "any") }), 28, HUD + 18, { color: MID });
      }
      /* the four chargers */
      for (var i = 0; i < 4; i++) {
        var x = i * 40 + 2, C = CHG[i], hot = R.heat[i] >= 1, sz = [8, 10, 12, 18][i];
        g.rect(x, 62, 36, 62, i === R.c ? MID : INK);
        g.rect(x + 18 - sz / 2, 78 - sz, sz, sz, hot ? INK : PAPER); g.frame(x + 18 - sz / 2, 78 - sz, sz, sz, hot ? PAPER : DARK);
        g.text(C[1] + "W", x + 18, 80, { align: "center", color: PAPER });
        g.text(C[2].split("").join(" "), x + 18, 92, { align: "center", color: i === R.c ? INK : MID });
        g.text(C[3].join(" ") || "-", x + 18, 104, { align: "center", color: i === R.c ? INK : MID });
        g.rect(x + 4, 119, 28, 3, DARK); g.rect(x + 4, 119, Math.round(28 * Math.min(1, R.heat[i])), 3, hot ? PAPER : INK);
        if (i === R.c) g.frame(x - 1, 61, 38, 64, PAPER);
      }
      /* the verdict stays put in the gap between the spec line and the chargers: a floating pop crossed both */
      if (R.sayT > 0 && (R.sayT > 0.2 || Math.floor(R.sayT * 20) % 2)) ML.word(g, R.say, 80, 46);
      g.text(L(CHG[R.c][0]) + (R.heat[R.c] >= 1 ? t(" · 烫", " · hot") : ""), 80, 128, { align: "center", color: PAPER });
    },
    end: function (R) {
      return out("charger", R, R.pts, [12, 20, 28], [t("{n} 分，满速 {f} 次", "{n} points, {f} at full speed", { n: R.pts, f: R.full }),
        [t("充了半天，手机还是 1%。", "After all that the phone says 1%.")],
        [t("都充上了。桌上又多了一个充电头。", "All charging. One more charger on the desk.")],
        [t("口、瓦数、协议全对上。你开始给同事讲 PD 和 QC。", "Port, watts, protocol, all right. You start explaining PD and QC to colleagues.")]]);
    }
  });

  /* ---------------- 露营: the gear goes into the boot; each piece drops into the columns it covers ---------------- */
  var GEAR = [[["帐篷", "Tent"], 3, 2, "篷"], [["天幕", "Tarp"], 4, 1, "幕"], [["折叠桌", "Table"], 2, 2, "桌"], [["椅子", "Chair"], 1, 2, "椅"], [["冰箱", "Cooler"], 2, 2, "冰"],
    [["炉子", "Stove"], 2, 1, "炉"], [["灯串", "Lights"], 1, 1, "灯"], [["咖啡壶", "Coffee kit"], 1, 1, "壶"], [["睡袋", "Sleeping bag"], 3, 1, "袋"], [["小推车", "Wagon"], 3, 2, "车"]];
  var BC = 8, BR = 5, BX = 32, BY = 62, CELL = 12;
  function gearNext(R) {
    var k = Math.floor(ML.rnd.next() * GEAR.length);
    R.k = k; R.w = GEAR[k][1]; R.h = GEAR[k][2]; R.col = Math.min(R.col || 0, BC - R.w); R.plan = null;
  }
  function gearRest(R, c, w) { var r = 0; for (var i = c; i < c + w; i++) r = Math.max(r, R.hgt[i]); return r; }
  function gearPlan(R) {   /* where a tidy packer would put it: the lowest top, then the fewest holes */
    var best = null;
    for (var rot = 0; rot < 2; rot++) {
      var w = rot ? R.h : R.w, h = rot ? R.w : R.h;
      if (w > BC) continue;
      for (var c = 0; c + w <= BC; c++) {
        var r = gearRest(R, c, w), holes = 0;
        if (r + h > BR) continue;
        for (var i = c; i < c + w; i++) holes += r - R.hgt[i];
        var v = (r + h) * 10 + holes * 4;
        if (!best || v < best.v) best = { v: v, c: c, rot: rot };
      }
    }
    return best;
  }
  ML.round("camp", {
    time: 30, floor: INK,
    tip: function () {
      return [t("露营。装备比车大。", "Camping. The gear is bigger than the car."),
        t("左右挪，上键转一下，A 放进后备箱。装得越满越好。A 开始", "Left and right move, up turns it, A drops it in the boot. Fill it. A to start")];
    },
    start: function (R) { R.hgt = []; for (var i = 0; i < BC; i++) R.hgt.push(0); R.pieces = []; R.cells = 0; R.miss = 0; R.col = 3; gearNext(R); },
    hud: function (R) { return t("露营 · 装了 {n} 格", "Camping · {n} cells", { n: R.cells }); },
    update: function (R, dt) {
      if (R.miss >= 3) { R.over = true; return; }
      if (!R.plan) R.plan = gearPlan(R) || { c: R.col, rot: 0, none: true };
      var P = R.plan, wantRot = R.w !== R.h && (R.w !== GEAR[R.k][1] ? 1 : 0) !== P.rot;
      R.want = P.none ? "a" : wantRot ? "up" : R.col < P.c ? "right" : R.col > P.c ? "left" : "a";
      if (game.pressed("left")) { R.col = Math.max(0, R.col - 1); sfx("move"); }
      if (game.pressed("right")) { R.col = Math.min(BC - R.w, R.col + 1); sfx("move"); }
      if (game.pressed("up")) { var w = R.w; R.w = R.h; R.h = w; R.col = Math.min(R.col, BC - R.w); sfx("tick"); }
      var drop = game.pressed("a") || game.pressed("down");
      if (ML.worldTap()) { var p = game.pointer; R.col = Math.max(0, Math.min(BC - R.w, Math.floor((p.x - BX) / CELL - R.w / 2 + 0.5))); drop = true; }
      if (!drop) return;
      var r = gearRest(R, R.col, R.w);
      if (r + R.h > BR) { R.miss += 1; sfx("err"); ML.pop(t("放不下，抱在腿上", "No room: on your lap"), 80, 40); gearNext(R); return; }
      R.pieces.push({ c: R.col, r: r, w: R.w, h: R.h, k: R.k });
      for (var i = R.col; i < R.col + R.w; i++) R.hgt[i] = r + R.h;
      R.cells += R.w * R.h; sfx("tap");
      gearNext(R);
    },
    draw: function (g, R) {
      g.clear(INK);
      for (var s = 0; s < 14; s++) g.pixel((s * 37) % 160, HUD + 3 + (s * 23) % 30, MID);
      /* the car from behind, its boot open */
      g.rect(BX - 10, BY - 8, BC * CELL + 20, 4, MID);   /* the lid */
      g.rect(BX - 6, BY - 2, BC * CELL + 12, BR * CELL + 4, DARK);
      g.rect(BX, BY, BC * CELL, BR * CELL, INK);
      g.rect(BX - 14, BY + BR * CELL + 2, BC * CELL + 28, 10, MID); g.rect(BX - 14, BY + BR * CELL + 12, 10, 4, DARK); g.rect(BX + BC * CELL + 4, BY + BR * CELL + 12, 10, 4, DARK);
      for (var i = 0; i < R.pieces.length; i++) {
        var q = R.pieces[i], x = BX + q.c * CELL, y = BY + (BR - q.r - q.h) * CELL;
        g.rect(x, y, q.w * CELL, q.h * CELL, i % 2 ? MID : PAPER); g.frame(x, y, q.w * CELL, q.h * CELL, INK);
        if (game.lang === "zh") g.text(GEAR[q.k][3], x + q.w * CELL / 2, y + q.h * CELL / 2 - 6, { align: "center", color: INK });
        else g.dither(x + 2, y + 2, q.w * CELL - 4, q.h * CELL - 4, i % 2 ? DARK : MID, 1);
      }
      /* the piece in your hands over the columns it would drop into (seen from above, so half as tall), and where it would land */
      var px = BX + R.col * CELL, ph = R.h * 6, py = BY - 10 - ph, land = gearRest(R, R.col, R.w);
      g.rect(px, py, R.w * CELL, ph, PAPER); g.frame(px, py, R.w * CELL, ph, DARK);
      if (land + R.h <= BR) g.frame(px, BY + (BR - land - R.h) * CELL, R.w * CELL, R.h * CELL, PAPER);
      else g.rect(px, BY - 1, R.w * CELL, 1, PAPER);
      g.text(L(GEAR[R.k][0]), 4, HUD + 2, { color: PAPER });
      for (i = 0; i < 3; i++) g.rect(150 - i * 7, HUD + 5, 5, 5, i < R.miss ? PAPER : DARK);
    },
    end: function (R) {
      return out("camp", R, R.cells, [18, 26, 32], [t("后备箱装了 {n} 格", "{n} of 40 cells packed", { n: R.cells }),
        [t("一半留在家。到了营地发现锅没带。", "Half of it stayed home. At the site: no pot.")],
        [t("塞满一后备箱。露营两小时，装车一小时。", "A full boot. Two hours camping, one hour packing.")],
        [t("严丝合缝，后视镜里还看得见路。", "Not a gap, and the mirror still shows the road.")]]);
    }
  });

  /* ---------------- 咖啡: dial in the shot; the taste says which way: bitter is too fine, sour too coarse, strong too much ---------------- */
  function beanNext(R) { R.tg = 1 + Math.floor(ML.rnd.next() * 9); R.td = 14 + Math.floor(ML.rnd.next() * 9); R.shots = 0; R.lo = [1, 14]; R.hi = [9, 22]; R.log = []; }
  ML.round("coffee", {
    time: 0, floor: INK,
    tip: function () {
      return [t("新买了一包豆子，要重新调磨。", "A new bag of beans: dial the grinder in again."),
        t("左右调研磨，上下调粉量，A 萃取尝一口。三包豆子。A 开始", "Left/right: grind. Up/down: dose. A pulls a shot to taste. Three bags. A to start")];
    },
    start: function (R) { R.g = 5; R.d = 18; R.n = 0; R.N = 3; R.pts = 0; R.ok = 0; R.pull = 0; R.wait = 0; beanNext(R); },
    hud: function (R) { return t("咖啡 · 第 {n} 包", "Coffee · bag {n}", { n: Math.min(R.N, R.n + 1) }); },
    update: function (R, dt) {
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) { R.n += 1; if (R.n >= R.N) R.over = true; else beanNext(R); } return; }
      if (R.pull > 0) {
        R.pull -= dt; R.want = null;
        if (R.pull <= 0) {
          var tg = R.g < R.tg ? t("苦", "bitter") : R.g > R.tg ? t("酸", "sour") : "", td = R.d > R.td ? t("浓", "strong") : R.d < R.td ? t("淡", "thin") : "";
          if (R.g < R.tg) R.lo[0] = R.g + 1; else if (R.g > R.tg) R.hi[0] = R.g - 1; else R.lo[0] = R.hi[0] = R.g;
          if (R.d < R.td) R.lo[1] = R.d + 1; else if (R.d > R.td) R.hi[1] = R.d - 1; else R.lo[1] = R.hi[1] = R.d;
          var good = !tg && !td;
          R.log.push(good ? t("好喝", "good") : [tg, td].filter(Boolean).join(t("、", ", ")));
          if (R.log.length > 4) R.log.shift();
          if (good) { R.ok += 1; R.pts += Math.max(1, 6 - R.shots); sfx("ok"); ML.pop(t("就是这个味", "That's the one"), 80, 46); R.wait = 1.2; }
          else if (R.shots >= 6) { sfx("miss"); ML.pop(t("豆子用完了", "Out of beans"), 80, 46); R.wait = 1.2; }
          else sfx("tick");
        }
        return;
      }
      var gt = Math.floor((R.lo[0] + R.hi[0]) / 2), dg = Math.floor((R.lo[1] + R.hi[1]) / 2);
      R.want = R.g < gt ? "right" : R.g > gt ? "left" : R.d < dg ? "up" : R.d > dg ? "down" : "a";
      if (game.pressed("left")) { R.g = Math.max(1, R.g - 1); sfx("move"); }
      if (game.pressed("right")) { R.g = Math.min(9, R.g + 1); sfx("move"); }
      if (game.pressed("up")) { R.d = Math.min(22, R.d + 1); sfx("move"); }
      if (game.pressed("down")) { R.d = Math.max(14, R.d - 1); sfx("move"); }
      if (ML.hit()) { R.shots += 1; R.pull = 1; sfx("tap"); }
    },
    draw: function (g, R) {
      g.clear(MID);
      g.rect(0, 112, 160, 32, DARK);
      /* the machine, the cup and the drip while it pulls */
      g.rect(8, HUD + 8, 50, 70, INK); g.rect(12, HUD + 12, 42, 14, DARK); g.rect(20, HUD + 30, 26, 6, MID); g.rect(30, HUD + 36, 6, 4, DARK);
      if (R.pull > 0) g.rect(32, HUD + 40, 2, Math.round(20 * (1 - R.pull)) + 2, DARK);
      g.rect(26, HUD + 62, 14, 12, PAPER); g.frame(26, HUD + 62, 14, 12, INK); g.frame(40, HUD + 65, 3, 5, INK);
      g.rect(4, HUD + 78, 58, 3, INK);
      /* the two settings */
      g.text(t("研磨", "Grind"), 70, HUD + 6, { color: INK });
      for (var i = 1; i <= 9; i++) g.rect(70 + (i - 1) * 9, HUD + 22, 7, 5, i === R.g ? INK : DARK);
      g.text(t("细", "fine"), 70, HUD + 28, { color: DARK }); g.text(t("粗", "coarse"), 150, HUD + 28, { align: "right", color: DARK });
      g.text(t("粉量 {d}g", "Dose {d} g", { d: R.d }), 70, HUD + 44, { color: INK });
      g.rect(70, HUD + 60, 80, 4, DARK); g.rect(70 + Math.round((R.d - 14) * 10) - 1, HUD + 57, 3, 10, INK);
      /* what the last shots tasted like */
      g.text(t("这一包：", "This bag:"), 4, 116, { color: PAPER });
      var lg = R.log.slice(-2);   /* the last two, the newest on the right */
      for (i = 0; i < lg.length; i++) g.text(lg[i], 4 + (lg.length === 1 ? 0 : i) * 78, 128, { color: i === lg.length - 1 ? PAPER : MID });
    },
    end: function (R) {
      return out("coffee", R, R.pts, [3, 6, 9], [t("调准 {n} 包豆子", "{n} bags dialled in", { n: R.ok }),
        [t("喝了十几口，还是酸的。手有点抖。", "A dozen sips, still sour. Your hands shake a little.")],
        [t("调出一杯好喝的，剩下的都倒了。豆子一百八一包。", "One good cup; the rest went down the sink. The beans were 180 a bag.")],
        [t("三包都调准了。你开始跟人讲风味。", "All three dialled in. You start talking about flavour notes.")]]);
    }
  });
  /* ---------------- 电工: breaker off first, check with the tester, then 左零右火上接地 ---------------- */
  var WIRE = [["零", "N", "left"], ["火", "L", "right"], ["地", "E", "up"]];
  function wireJob(R) { R.live = true; R.wrong = ML.rnd.next() < 0.45; R.left = [0, 1, 2].sort(function () { return ML.rnd.next() - 0.5; }); R.on = []; R.lit = 0; }
  ML.round("wire", {
    time: 26, floor: INK,
    tip: function () {
      return [t("自己换插座。左零右火上接地。", "A new socket. Neutral left, live right, earth on top."),
        t("先按 B 拉闸，电笔不亮再接。方向键接线。A 开始", "B pulls a breaker; wire only when the tester stays dark. Arrows wire. A to start")];
    },
    start: function (R) { R.jobs = 0; R.ok = 0; R.zap = 0; R.bad = 0; R.flash = 0; wireJob(R); },
    hud: function (R) { return t("电工 · 装好 {n} 个", "Wiring · {n} done", { n: R.jobs }); },
    update: function (R, dt) {
      R.flash = Math.max(0, R.flash - dt);
      if (R.lit > 0) { R.lit -= dt; R.want = null; if (R.lit <= 0) wireJob(R); return; }
      var w = WIRE[R.left[0]];
      R.want = R.live ? "b" : w[2];
      if (game.pressed("b") || (ML.worldTap() && game.pointer.x < 40 && game.pointer.y < 60)) {
        if (!R.live) return;
        sfx("tick");
        if (R.wrong) { R.wrong = false; ML.pop(t("关错了，冰箱停了", "Wrong one: fridge off"), 80, 40); }
        else { R.live = false; ML.pop(t("电笔不亮了", "Tester stays dark"), 80, 40); }
        return;
      }
      var d = dirHit(100, 82);
      if (!d || d === "down") return;
      if (R.live) { R.zap += 1; R.flash = 0.4; sfx("hot"); ML.pop(t("麻了一下", "Zap"), 100, 60); return; }
      if (d !== w[2]) { R.bad += 1; sfx("err"); ML.pop(t("接反了，拆下来", "Wrong one. Undo."), 100, 60); return; }
      R.on.push(R.left.shift()); R.ok += 1; sfx("tap");
      if (!R.left.length) { R.jobs += 1; R.lit = 0.8; sfx("ok"); ML.pop(t("合闸，亮了", "Breaker on: it works"), 100, 40); }
    },
    draw: function (g, R) {
      g.clear(R.flash > 0 ? PAPER : DARK);
      g.dither(0, HUD, 160, 130, MID, 1);
      /* the breaker box and the tester */
      g.rect(4, HUD + 4, 30, 40, INK); g.rect(6, HUD + 6, 26, 36, MID);
      for (var i = 0; i < 3; i++) g.rect(9 + i * 8, HUD + (R.live ? 10 : 22), 4, 12, R.live || i ? PAPER : INK);
      g.text("B", 19, HUD + 30, { align: "center", color: INK });
      g.text(t("电笔", "tester"), 4, 76, { color: INK });
      g.rect(10, 92, 4, 30, MID); g.frame(10, 92, 4, 30, INK); g.rect(10, 92, 4, 6, R.live && R.lit <= 0 ? PAPER : INK);
      /* the socket's back: three screws */
      g.rect(64, 44, 72, 76, INK); g.rect(66, 46, 68, 72, PAPER);
      var T = [[78, 92], [122, 92], [100, 58]];
      for (i = 0; i < 3; i++) {
        var done = R.on.indexOf(i) >= 0;
        g.circle(T[i][0], T[i][1], 7, done ? DARK : MID, true); g.circle(T[i][0], T[i][1], 7, INK, false);
        g.text(t(WIRE[i][0], WIRE[i][1]), T[i][0], T[i][1] + 9, { align: "center", color: DARK });
        if (done) g.line(T[i][0], T[i][1], 100, 128, INK);
      }
      /* the wire in your hand */
      if (R.left.length && R.lit <= 0) {
        var w = WIRE[R.left[0]];
        g.rect(96, 118, 8, 20, MID); g.frame(96, 118, 8, 20, INK);
        g.text(t(w[0], w[1]), 112, 124, { color: PAPER, shadow: INK });
      }
    },
    end: function (R) {
      return out("wire", R, R.jobs * 3 - R.zap - R.bad, [6, 12, 18], [t("装好 {n} 个插座，麻了 {z} 次", "{n} sockets, {z} zaps", { n: R.jobs, z: R.zap }),
        [t("屋里黑了一半。明天还是叫电工。", "Half the flat is dark. The electrician tomorrow.")],
        [t("插座能用了。手还有点麻。", "The sockets work. Your hand still tingles.")],
        [t("一次都没麻。左零右火，记牢了。", "Not one zap. Neutral left, live right.")]]);
    }
  });

  /* ---------------- 木工: four stool legs, each marked against the plan and sawn in even strokes ---------------- */
  var RX = 8, CM = 3;   /* the ruler starts at x 8, three pixels a centimetre, 0 to 48 */
  function woodLeg(R) { R.p = 4 + Math.floor(ML.rnd.next() * 40); R.stroke = 0; R.last = null; R.off = 0; R.cut = false; }
  ML.round("wood", {
    time: 30, floor: INK,
    tip: function () {
      return [t("阳台上做个小板凳，四条腿一样长。", "A stool on the balcony. Four legs, one length."),
        t("左右移铅笔对准图纸，A 画线，然后左右交替拉锯。A 开始", "Left/right puts the pencil on the plan's mark, A marks, then saw left-right-left. A to start")];
    },
    start: function (R) { R.goal = 28 + Math.floor(ML.rnd.next() * 14); R.legs = []; R.pts = 0; R.stools = 0; R.show = 0; woodLeg(R); },
    hud: function (R) { return t("木工 · 第 {n} 条腿", "Woodwork · leg {n}", { n: R.legs.length + 1 }); },
    update: function (R, dt) {
      if (R.show > 0) { R.show -= dt; R.want = null; if (R.show <= 0) { R.legs = []; R.goal = 28 + Math.floor(ML.rnd.next() * 14); woodLeg(R); } return; }
      if (!R.cut) {
        R.want = R.p < R.goal ? "right" : R.p > R.goal ? "left" : "a";
        if (game.pressed("left")) { R.p = Math.max(1, R.p - 1); sfx("tick"); }
        if (game.pressed("right")) { R.p = Math.min(47, R.p + 1); sfx("tick"); }
        if (ML.worldTap()) R.p = Math.max(1, Math.min(47, Math.round((game.pointer.x - RX) / CM)));
        if (game.pressed("a")) { R.cut = true; sfx("tap"); }
        return;
      }
      R.want = R.last === "left" ? "right" : "left";
      var d = game.pressed("left") ? "left" : game.pressed("right") ? "right" : ML.worldTap() ? (game.pointer.x < 80 ? "left" : "right") : null;
      if (!d) return;
      if (d === R.last) { R.off += ML.rnd.next() < 0.5 ? -1 : 1; sfx("err"); ML.pop(t("锯歪了", "It wanders"), 80, 54); }
      else sfx("move");
      R.last = d; R.stroke += 1;
      if (R.stroke < 6) return;
      var len = R.p + R.off, err = Math.abs(len - R.goal);
      R.legs.push(len); R.pts += Math.max(0, 3 - err); sfx(err ? "tap" : "ok");
      ML.pop(err ? t("差 {n} 厘米", "{n} cm out", { n: err }) : t("正好", "Spot on"), 80, 54);
      if (R.legs.length === 4) { R.stools += 1; R.show = 1.4; } else woodLeg(R);
    },
    draw: function (g, R) {
      g.clear(MID); g.rect(0, 112, 160, 32, DARK);
      /* the plan: a leg drawn to size */
      g.text(t("图纸：{n} 厘米", "Plan: {n} cm", { n: R.goal }), 80, HUD + 2, { align: "center", color: INK });
      g.rect(RX, HUD + 18, R.goal * CM, 4, PAPER); g.rect(RX + R.goal * CM, HUD + 14, 1, 12, INK);
      /* the board and the ruler under it */
      g.rect(RX - 2, 52, 48 * CM + 4, 16, PAPER); g.frame(RX - 2, 52, 48 * CM + 4, 16, INK);
      for (var c = 0; c <= 48; c++) g.rect(RX + c * CM, 68, 1, c % 10 ? (c % 5 ? 2 : 4) : 6, INK);
      for (c = 0; c <= 40; c += 10) g.text(String(c), RX + c * CM, 74, { align: "center", color: DARK });
      var x = RX + R.p * CM;
      if (R.show <= 0) {
        g.rect(x, 48, 1, 22, R.cut ? INK : DARK);
        if (R.cut) { var sx = x + R.off * CM + (R.stroke % 2 ? 3 : -3); g.rect(sx - 10, 34, 20, 12, INK); g.rect(sx - 2, 44, 4, 12, DARK); }
        else { g.rect(x - 1, 36, 3, 10, INK); g.pixel(x, 46, INK); }
      }
      /* the legs cut so far, and the stool once there are four */
      for (var i = 0; i < R.legs.length; i++) g.rect(12 + i * 8, 140 - R.legs[i] / 2, 4, R.legs[i] / 2, PAPER);
      if (R.show > 0) {
        var a = R.legs, tilt = Math.max.apply(null, a) - Math.min.apply(null, a), sw = tilt ? Math.round(Math.sin(R.show * 20) * Math.min(3, tilt)) : 0;
        g.rect(96, 112 + sw, 44, 5, PAPER); g.frame(96, 112 + sw, 44, 5, INK);
        g.rect(100, 117, 4, 18, PAPER); g.rect(132, 117, 4, 18, PAPER);
        g.text(tilt ? t("晃", "wobbles") : t("稳", "steady"), 118, 96, { align: "center", color: INK });
      }
    },
    end: function (R) {
      return out("wood", R, R.pts, [8, 14, 20], [t("锯了 {n} 条腿", "{n} legs sawn", { n: R.stools * 4 + R.legs.length }),
        [t("板凳四条腿四个长度，垫了张纸。", "Four legs, four lengths. A folded paper under one.")],
        [t("坐上去吱一声，能坐。", "It creaks, but it holds.")],
        [t("四条腿一样长。阳台全是锯末。", "Four legs, one length. Sawdust all over the balcony.")]]);
    }
  });

  /* ---------------- 学乐器: a saxophone and 小星星 (the folk tune, public domain). Hold A through each note, let go in
     the gaps; the breath only comes back while you are not blowing, so breathe at the rests ---------------- */
  var TUNE = [[1,1,5,5,6,6,5], [4,4,3,3,2,2,1], [5,5,4,4,3,3,2], [5,5,4,4,3,3,2]];   /* four phrases of 简谱, the last note held two beats */
  var HZ = [0, 262, 294, 330, 349, 392, 440];
  function saxNotes() {   /* [start beat, length, degree]; a beat's rest after each phrase */
    var n = [], b = 0;
    TUNE.forEach(function (ph) { ph.forEach(function (d, i) { var two = i === ph.length - 1; n.push([b, two ? 1.82 : 0.82, d]); b += two ? 2 : 1; }); b += 1; });
    return n;
  }
  var BPS = 1.6;   /* beats a second */
  ML.round("instr", {
    time: 0, floor: INK,
    tip: function () {
      return [t("中年学萨克斯，先吹小星星。", "A saxophone at your age. Twinkle twinkle first."),
        t("音符到线上按住 A，空的地方松开。休止处换气。A 开始", "Hold A while a note crosses the line, let go between. Breathe at the rests. A to start")];
    },
    start: function (R) { R.notes = saxNotes(); R.b = -3; R.good = 0; R.all = 0; R.air = 1; R.cut = 0; R.next = 0; R.honk = 0; },
    hud: function (R) { return t("萨克斯 · {n}%", "Saxophone · {n}%", { n: R.all ? Math.round(R.good * 100 / R.all) : 0 }); },
    update: function (R, dt) {
      R.b += dt * BPS;
      var end = R.notes[R.notes.length - 1], on = null, soon = null, i;
      if (R.b > end[0] + end[1] + 1) { R.over = true; return; }
      for (i = 0; i < R.notes.length; i++) { var n = R.notes[i]; if (R.b >= n[0] && R.b < n[0] + n[1]) on = n; if (R.b + 0.06 >= n[0] && R.b + 0.06 < n[0] + n[1]) soon = n; }
      R.want = soon ? "hold" : "let";
      var blow = ML.holding() && R.air > 0;
      if (ML.holding()) R.air = Math.max(0, R.air - dt * 0.25); else R.air = Math.min(1, R.air + dt * 0.7);
      if (ML.holding() && !R.air && !R.honk) { R.honk = 1; sfx({ wave: "noise", from: 400, to: 160, ms: 260, vol: 0.25 }); ML.pop(t("没气了", "Out of breath"), 80, 40); }
      if (!ML.holding()) R.honk = 0;
      if (R.b >= 0) { R.all += 1; if (on ? blow : !ML.holding()) R.good += 1; }
      R.next -= dt;
      if (blow && R.next <= 0) { R.next = 0.15; var f = on ? HZ[on[2]] : 180; sfx({ wave: "square", duty: 1, from: f, to: f, ms: 170, attack: 12, vol: on ? 0.16 : 0.1 }); }
    },
    draw: function (g, R) {
      g.clear(DARK); g.rect(0, 112, 160, 32, INK);
      /* the staff of 简谱 numbers scrolling to the line */
      g.rect(0, 30, 160, 60, MID);
      var LX = 36, PX = 26;
      for (var i = 0; i < R.notes.length; i++) {
        var n = R.notes[i], x = LX + (n[0] - R.b) * PX, w = n[1] * PX, y = 86 - n[2] * 6;
        if (x > 160 || x + w < 0) continue;
        g.rect(Math.round(x), y, Math.round(w), 5, R.b >= n[0] && R.b < n[0] + n[1] ? PAPER : INK);
        g.text(String(n[2]), Math.round(x) + 1, 32, { color: INK });
      }
      g.rect(LX, 30, 1, 60, PAPER);
      /* the player and the breath */
      g.circle(122, 96, 7, PAPER, true); g.rect(116, 103, 13, 9, PAPER);
      g.line(114, 98, 108, 112, MID); g.line(108, 112, 112, 116, MID); g.circle(112, 115, 3, MID, true);
      g.text(t("气", "air"), 6, 120, { color: MID });
      g.rect(28, 123, 60, 5, DARK); g.rect(28, 123, Math.round(60 * R.air), 5, R.air < 0.25 ? MID : PAPER);
    },
    end: function (R) {
      var p = R.all ? Math.round(R.good * 100 / R.all) : 0;
      return out("instr", R, p, [55, 75, 88], [t("吹准了 {n}%", "{n}% in time", { n: p }),
        [t("邻居敲墙了。", "The neighbour knocked on the wall.")],
        [t("吹完一首，能听出是小星星。", "A whole tune. It is recognisably Twinkle.")],
        [t("吹给自己听，挺好听。", "You play it for yourself. It sounds good.")]]);
    }
  });

  /* ---------------- 广场舞: copy the leader. Facing you, her left is your right; when she turns her back it is not ---------------- */
  var MOVE = ["left", "right", "up", "down"];
  function danceNext(R) { R.m = MOVE[Math.floor(ML.rnd.next() * 4)]; R.win = Math.max(0.7, 1.4 - R.n * 0.04); R.w = R.win; R.n += 1;
    if (R.n > 3 && ML.rnd.next() < 0.25) { R.back = !R.back; R.turn = 0.5; } }
  function danceKey(R) { return R.back || R.m === "up" || R.m === "down" ? R.m : R.m === "left" ? "right" : "left"; }
  ML.round("dance", {
    time: 26, floor: INK, ambience: function () { return ["wind", 0.2]; },
    tip: function () {
      return [t("晚饭后，小区广场。跟着领舞跳。", "After dinner in the square. Follow the leader."),
        t("她面对你时，她的左手是你的右边；她转过去就一样了。A 开始", "Facing you, her left is your right. Back to you, it's the same. A to start")];
    },
    start: function (R) { R.n = 0; R.back = false; R.turn = 0; R.ok = 0; R.bump = 0; R.gap = 0.6; R.m = null; R.you = null; },
    hud: function (R) { return t("广场舞 · 跟上 {n} 拍", "Dance · {n} moves", { n: R.ok }); },
    update: function (R, dt) {
      if (R.turn > 0) { R.turn -= dt; R.want = null; return; }
      if (R.gap > 0) { R.gap -= dt; R.want = null; if (R.gap <= 0) { danceNext(R); R.you = null; } return; }
      R.w -= dt;
      R.want = danceKey(R);
      var d = dirHit(80, 100);
      if (d) {
        R.you = d;
        if (d === danceKey(R)) { R.ok += 1; sfx("tick"); }
        else { R.bump += 1; sfx("err"); ML.pop(t("撞到张姐了", "Bumped into Auntie Zhang"), 80, 90); }
        R.gap = 0.35; return;
      }
      if (R.w <= 0) { R.bump += 1; sfx("miss"); ML.pop(t("慢了半拍", "Half a beat late"), 80, 90); R.gap = 0.35; R.you = null; }
    },
    draw: function (g, R) {
      ML.sky(g, 70);
      g.rect(50, 58, 60, 8, MID); g.frame(50, 58, 60, 8, INK);   /* the little stage */
      /* the leader: arm out on her own left or right, both up, or a squat */
      var x = 80, y = 26, back = R.back && R.turn <= 0, her = R.gap <= 0 && R.turn <= 0 ? R.m : null, sq = her === "down" ? 6 : 0;
      g.circle(x, y + sq, 5, back ? INK : PAPER, true); g.circle(x, y + sq, 5, INK, false);
      if (!back) { g.pixel(x - 2, y + sq - 1, INK); g.pixel(x + 2, y + sq - 1, INK); }
      g.rect(x - 5, y + 6 + sq, 11, 12, DARK); g.rect(x - 7, y + 18 + sq, 15, 6 - sq / 2, DARK); g.rect(x - 3, y + 24, 2, 6, INK); g.rect(x + 2, y + 24, 2, 6, INK);
      var sideOfScreen = her === "left" ? (back ? -1 : 1) : her === "right" ? (back ? 1 : -1) : 0;
      if (sideOfScreen) g.rect(sideOfScreen > 0 ? x + 6 : x - 18, y + 8, 13, 2, INK);
      else if (her === "up") { g.rect(x - 7, y - 8, 2, 14, INK); g.rect(x + 6, y - 8, 2, 14, INK); }
      else if (her === "down") { g.rect(x - 9, y + 14, 4, 2, INK); g.rect(x + 6, y + 14, 4, 2, INK); }
      if (R.turn > 0) g.text(t("转身", "turns"), x, y + 42, { align: "center", color: INK });
      /* the row: two aunties and you in the middle */
      for (var i = -1; i <= 1; i++) {
        var px = 80 + i * 40, py = 96, me = i === 0, d = me ? R.you : null;
        px += d === "left" ? -5 : d === "right" ? 5 : 0;
        g.circle(px, py, 5, me ? PAPER : MID, true); g.circle(px, py, 5, INK, false);
        g.rect(px - 5, py + 6, 11, 14, me ? PAPER : MID); g.frame(px - 5, py + 6, 11, 14, INK);
      }
      g.text(t("你", "you"), 80, 124, { align: "center", color: PAPER });
      if (R.gap <= 0 && R.turn <= 0) g.rect(40, 136, Math.round(80 * Math.max(0, R.w) / R.win), 3, PAPER);
    },
    end: function (R) {
      return out("dance", R, R.ok - R.bump, [8, 15, 21], [t("跟上 {n} 拍，撞人 {b} 次", "{n} moves, {b} bumps", { n: R.ok, b: R.bump }),
        [t("站在最后一排，没人发现。", "Back row. Nobody noticed.")],
        [t("跳完一曲，张姐夸你有进步。", "One song through. Auntie Zhang says you're improving.")],
        [t("明天你领舞，音响也归你管。", "Tomorrow you lead, and the speaker is yours.")]]);
    }
  });

  /* ---------------- 冥想: count your breaths to ten in your head and press A on the tenth out-breath. The thoughts
     that drift past have numbers in them ---------------- */
  var BREATH = 2.4;
  function thinkW(k) { var s = L(THINK[k]); return s.replace(/[\x20-\x7e]/g, "").length * 12 + s.replace(/[^\x20-\x7e]/g, "").length * 6; }
  var THINK = [["房贷还有 17 年", "17 years of mortgage left"], ["下午 3 点开会", "Meeting at 3"], ["群里 99 条未读", "99 unread in the group"],
    ["体检还有 6 项没做", "6 checkups to book"], ["孩子 8 点放学", "School's out at 8"], ["今天走了 4 千步", "4,000 steps today"],
    ["车险 12 号到期", "Car insurance due on the 12th"], ["还剩 5 天发工资", "5 days to payday"]];
  ML.round("zen", {
    time: 56, floor: INK,
    tip: function () {
      return [t("坐下来，冥想。数呼吸，一到十。", "Sit. Meditate. Count your breaths, one to ten."),
        t("圈缩小是呼气。第十次呼气时按 A。别跟着念头数。A 开始", "The ring shrinks on each out-breath. A on the tenth. Don't count the thoughts. A to start")];
    },
    start: function (R) { R.c = 0; R.sets = 0; R.pts = 0; R.th = []; R.nt = 3; R.rest = 0; },
    hud: function (R) { return t("冥想 · 数到十 {n} 次", "Meditation · {n}", { n: R.sets }); },
    update: function (R, dt) {
      if (R.rest > 0) { R.rest -= dt; R.want = null; if (R.rest <= 0) R.c = 0; return; }
      var was = Math.floor(R.c / BREATH); R.c += dt;
      var k = Math.floor(R.c / BREATH), outb = R.c % BREATH >= BREATH / 2;   /* breath k+1, its second half breathes out */
      if (k > was && k >= 12) { sfx("sigh"); ML.pop(t("数丢了，从一开始", "Lost count. Start again at one."), 80, 40); R.rest = 1; return; }
      R.want = k === 9 && outb ? "a" : null;
      R.nt -= dt;
      if (R.nt <= 0) {
        /* a thought drifts in on a row the last one has left, so two never run into each other */
        var k2 = Math.floor(ML.rnd.next() * THINK.length), row0 = Math.floor(ML.rnd.next() * 3);
        for (var j = 0; j < 3; j++) {
          var row = (row0 + j) % 3, y = HUD + 6 + row * 14;
          if (R.th.every(function (o) { return o.y !== y || o.x + thinkW(o.k) + 10 < 170; })) { R.th.push({ k: k2, x: 170, y: y }); break; }
        }
        R.nt = 3 + ML.rnd.next() * 3;
      }
      R.th.forEach(function (o) { o.x -= dt * 22; }); R.th = R.th.filter(function (o) { return o.x > -120; });
      if (!ML.hit()) return;
      var off = Math.abs(k - 9) + (outb ? 0 : 0.5);
      if (off === 0) { R.sets += 1; R.pts += 3; sfx("ok"); ML.pop(t("十", "Ten"), 80, 40); }
      else if (off <= 1) { R.pts += 1; sfx("tap"); ML.pop(t("差一口气", "One breath off"), 80, 40); }
      else { sfx("err"); ML.pop(k < 9 ? t("才数到 {n}", "Only at {n}", { n: k + 1 }) : t("早过十了", "Long past ten"), 80, 40); }
      R.rest = 1.2;
    },
    draw: function (g, R) {
      g.clear(DARK); g.dither(0, HUD, 160, 90, MID, 1); g.rect(0, 104, 160, 40, INK);
      for (var i = 0; i < R.th.length; i++) { var o = R.th[i]; g.text(L(THINK[o.k]), Math.round(o.x), o.y, { color: INK }); }
      var ph = (R.c % BREATH) / BREATH, r = R.rest > 0 ? 22 : Math.round(16 + 10 * Math.sin(ph * Math.PI));
      g.circle(80, 82, r, PAPER, false);
      g.circle(80, 74, 5, PAPER, true); g.rect(74, 80, 13, 14, PAPER); g.rect(66, 94, 29, 6, PAPER);
    },
    end: function (R) {
      return out("zen", R, R.pts, [2, 4, 6], [t("数到十 {n} 次", "Ten breaths {n} times", { n: R.sets }),
        [t("数着数着，想起了明天的会。", "Counting, then tomorrow's meeting.")],
        [t("一呼一吸，坐住了。", "In, out. You stayed.")],
        [t("空。腿麻了也没发现。", "Empty. You didn't notice your legs go numb.")]]);
    }
  });
})();
