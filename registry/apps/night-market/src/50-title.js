/* 地板夜市 / Night Market: the title (sdk/lo-title.js), the prize shelf, the help pages and the start.
   The cover is drawn at start-up with lo-game's own drawing calls into the world buffer and read back as tone
   indices, so it is the same art as the street; its bulbs blink through lo-title's paint hook. MIT License. */
(function () {
  var A = NM.ART;
  var titleCanvas = null, titleMenu = null, titleActs = [], busy = false;
  var COVER = null, BULBS = [];

  /* ---------------- the cover ---------------- */
  function drawCover(g) {
    g.clear(INK);
    var r = LoGame.rng(11);
    for (var i = 0; i < 40; i++) g.pixel(Math.floor(r.next() * 160), Math.floor(r.next() * 40), r.next() < 0.3 ? MID : DARK);
    /* far roofs */
    for (var bx = -10; bx < 170; bx += 26) {
      var hh = 16 + Math.floor(r.next() * 14);
      g.rect(bx, 76 - hh, 24, hh, DARK);
      for (var wy = 76 - hh + 4; wy < 72; wy += 6) for (var wx = bx + 3; wx < bx + 21; wx += 6) if (r.next() < 0.35) g.rect(wx, wy, 2, 2, MID);
    }
    /* two strings of bulbs, the near one lower and bigger */
    function string(y0, sag, step, size, near) {
      for (var x = 0; x < 160; x++) {
        var yy = y0 + Math.round(Math.sin((x / 160) * Math.PI) * sag);
        g.pixel(x, yy, DARK);
        if (x % step === Math.floor(step / 2)) {
          g.rect(x - (size >> 1), yy + 1, size, size, PAPER);
          BULBS.push({ x: x - (size >> 1), y: yy + 1, s: size, k: BULBS.length, near: near });
        }
      }
    }
    string(4, 10, 10, 2, false);
    string(52, 8, 14, 3, true);
    /* three awnings across the lane */
    [[4, 52], [58, 46], [106, 52]].forEach(function (a, n) {
      var x0 = a[0], w = a[1], y = 74 + (n === 1 ? 4 : 0);
      g.rect(x0 + 2, y + 12, w - 4, 40, INK);
      for (var sx = 0; sx < w; sx += 6) {
        var tone = (sx / 6) % 2 ? DARK : PAPER;
        g.rect(x0 + sx, y, Math.min(6, w - sx), 10, tone);
        g.rect(x0 + sx + 1, y + 10, Math.min(4, w - sx - 1), 2, tone);
      }
      g.rect(x0, y - 1, w, 1, INK);
      g.rect(x0, y, 1, 52, DARK); g.rect(x0 + w - 1, y, 1, 52, DARK);
      var cx = x0 + Math.floor(w / 2);
      g.sprite(A.bulb, cx - 1, y + 13);
      g.dither(cx - 9, y + 18, 19, 8, DARK, 2);
    });
    /* what the stalls show: balloons, a goldfish tub, rings */
    for (var b = 0; b < 6; b++) NM.disc(g, 12 + b * 6, 100 + (b % 2) * 4, 2, 3, b % 3 ? PAPER : MID);
    NM.disc(g, 81, 112, 16, 4, MID); NM.disc(g, 81, 112, 14, 3, DARK);
    g.rect(74, 112, 3, 1, PAPER); g.rect(86, 111, 3, 1, PAPER);
    for (var k = 0; k < 4; k++) NM.ellipse(g, 116 + k * 8, 98, 3, 2, PAPER);
    /* the crowd in front, black on the dark lane */
    g.rect(0, 120, 160, 24, DARK);
    g.dither(0, 124, 160, 20, INK, 2);
    [[10, 2.2, "adult"], [34, 1.6, "child"], [60, 2.4, "adult2"], [128, 2.3, "adult"], [148, 1.5, "child"]].forEach(function (c) {
      NM.spriteScaled(g, A[c[2]], c[0], 150, c[1], { color: INK });
    });
    /* the kid, looking up at it all */
    NM.spriteScaled(g, A.kidBack, 96, 146, 2);
  }
  function buildCover() {
    var g = game.g;
    if (!g) return null;
    drawCover(g);
    var px = new Uint8Array(160 * 144);
    for (var y = 0; y < 144; y++) for (var x = 0; x < 160; x++) { var v = g.get(x, y); px[y * 160 + x] = 3 - (v == null ? 0 : v); }
    g.clear(INK);
    var base = new Uint8Array(px);
    var art = { w: 160, h: 144, px: px, fps: 8 };
    art.paint = function (p, tm) {
      p.set(base);
      for (var i = 0; i < BULBS.length; i++) {
        var b = BULBS[i], on = (Math.floor(tm * 3) + b.k) % 5 !== 0;
        if (!on) for (var yy = 0; yy < b.s; yy++) for (var xx = 0; xx < b.s; xx++) p[(b.y + yy) * 160 + b.x + xx] = 2;
      }
    };
    return art;
  }

  /* ---------------- the title menu ---------------- */
  function spec() {
    var S = NM.S, items = [], acts = [];
    var go = { label: S && S.night > 0 ? t("接着逛", "Back in") : t("逛夜市", "Go in") };
    if (S && S.night > 0) go.status = t("第 {n} 晚 · 币 {c} · 票 {t}", "Night {n} · {c} coins · {t} tickets", { n: S.night, c: S.coins, t: S.tix });
    items.push(go); acts.push("go");
    items.push({ label: t("奖品架", "My prizes") }); acts.push("shelf");
    items.push({ label: t("我的形象", "My look") }); acts.push("me");
    items.push({ label: t("怎么玩", "How to play") }); acts.push("help");
    var note = NM.saveMsg || (S && S.best ? t("最好的一晚 {b} 票", "Best night: {b} tickets", { b: S.best }) : t("套圈 打气球 捞金鱼 弹珠", "rings, balloons, fish, marbles"));
    return { items: items, acts: acts, note: note };
  }
  function mount() {
    if (titleMenu || typeof LoTitle === "undefined") return;
    if (!COVER) COVER = buildCover();
    titleCanvas = document.createElement("canvas");
    titleCanvas.className = "lotitle";
    document.body.appendChild(titleCanvas);
    var e = spec(); titleActs = e.acts;
    titleMenu = LoTitle.mount(titleCanvas, {
      layout: "full", theme: "dark", base: "plate", menu: "drum",
      art: COVER, focus: 100,
      title: { text: t("地板夜市", "NIGHT MARKET"), sub: t("小时候的那条街", "the street from when you were small"), y: 20 },
      items: e.items, index: 0, note: e.note, hint: t("选 · A 确定", "A picks"),
      onMove: function () { sfx("move"); },
      onPick: function (i) { sfx("tap"); pick(i); }
    });
  }
  function unmount() {
    if (titleMenu && titleMenu.destroy) titleMenu.destroy();
    titleMenu = null;
    if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
    titleCanvas = null;
  }
  function show(on) {
    if (!titleCanvas) return;
    titleCanvas.style.display = on ? "block" : "none";
    titleCanvas.style.pointerEvents = on ? "auto" : "none";
  }
  function refresh() { if (titleMenu) { var e = spec(); titleActs = e.acts; titleMenu.set({ items: e.items, note: e.note }); } }
  async function pick(i) {
    if (busy || !NM.S) return;
    var act = titleActs[i];
    if (act === "go") { game.go("street", { start: true }); return; }
    if (act === "shelf") { game.go("shelf", {}); return; }
    if (act === "me") { game.go("me", { from: "title" }); return; }
    if (act === "help") {
      busy = true; show(false);
      await NM.help();
      busy = false; show(true); if (titleMenu && titleMenu.redraw) titleMenu.redraw();
    }
  }
  NM.help = function () {
    return game.say([
      t("一晚发 20 个币。每个摊玩一局花 1 个币，赢的是票。", "Each night you get 20 coins. A round at a stall costs 1 coin and pays in tickets."),
      t("套圈：←→ 瞄准，按住 A 蓄力，松手扔。越远的越值钱。", "Rings: left/right aim, hold A for power, let go. Far prizes pay more."),
      t("打气球：十字键移准星，A 开枪。枪有点偏，看弹孔修正。", "Balloons: D-pad moves the sight, A shoots. Guns pull a little: watch the holes."),
      t("捞金鱼：按住 A 把纸网放进水，松手捞起。泡久了会破。", "Goldfish: hold A to dip the paper scoop, let go to lift. It tears if soaked."),
      t("弹珠台：按住 A 拉弹簧，松手放珠。←→ 可以拍两下台子。", "Marbles: hold A to pull the spring, let go. Left/right nudge the board twice."),
      t("票拿去中间过道顶上兑奖。有的奖品还有用处，扭蛋一套 8 个。", "Swap tickets at the counter up the middle aisle. Some prizes help you; 8 capsule toys to collect."),
      t("下面一排有三个小吃摊，每晚换。一份 1 个币，不给票，吃个开心。", "Three food stalls on the lower lane change every night. A dish is 1 coin and pays no tickets: just enjoy it."),
      t("街上按 START 打开菜单：看奖品架，换形象，或回到标题页。", "On the street, START opens the menu: your prizes, your look, or back to the title."),
      t("奖品架上选中一样，按 A 拿出来玩。", "On your shelf, pick a prize and press A to play with it.")
    ]);
  };

  game.scene("title", {
    enter: function () {
      NM.current = "title"; NM.leave(null); NM.bands = null; busy = false;
      game.ambience(null); game.music(NM.song("title"));
      unmount(); mount(); refresh();
    },
    update: function () {
      if (busy || !titleMenu) return;
      var keys = ["up", "down", "a", "start"];
      for (var i = 0; i < keys.length; i++) if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
    },
    draw: function (g) { g.clear(INK); },
    exit: function () { unmount(); }
  });

  /* ---------------- the prize shelf: what you have won ---------------- */
  var sel = 0, back = null, note = 0;
  /* back where the shelf was opened from: the title, or the same spot on the street */
  function shelfBack() { if (back) game.go("street", { x: back.x }); else game.go("title"); }
  /* A takes the prize down to play with; one not won yet only says so */
  function owns(i) { return i >= 20 ? !!NM.S.plush[NM.PLUSH[i - 20].id] : i < 12 ? NM.has(NM.PRIZES[i].id) : !!NM.S.caps[NM.CAPS[i - 12].id]; }
  function play() {
    if (!owns(sel)) { sfx("nope"); note = 1.5; return; }
    sfx("tap");
    game.go("toy", { sel: sel, from: back ? "street" : null, x: back ? back.x : 0 });
  }
  game.scene("shelf", {
    enter: function (args) {
      sel = args && args.sel != null ? args.sel : 0; note = 0;
      back = args && args.from === "street" ? { x: args.x } : null;
      NM.leave(shelfBack);
    },
    update: function (dt) {
      var d = game.dir();
      if (d.x || d.y) { var nx = NM.shelfNav(sel, d.x, d.y, true); if (nx !== sel) { sel = nx; sfx("move"); } }
      note = Math.max(0, note - dt);
      if (game.pressed("b")) { sfx("tap"); shelfBack(); return; }
      if (game.pressed("a")) { play(); return; }
      if (NM.worldTap()) {
        var hit = NM.shelfHit(game.pointer.x, game.pointer.y, true, sel);
        if (hit >= 0) { if (hit === sel) play(); else { sel = hit; sfx("move"); } }
      }
    },
    draw: function (g) {
      g.clear(INK);
      NM.drawShelf(g, sel, true);
      NM.hud(g, t("奖品架", "My prizes"));
      if (note > 0) { g.rect(0, 129, 160, 15, DARK); g.text(t("还没换到", "Not won yet"), 4, 130, { color: PAPER }); }
      else if (owns(sel)) g.text(t("A 玩一玩", "A: play"), 157, 117, { align: "right", color: MID });
    }
  });

  game.start("title");
  NM.load().then(function () { refresh(); });
})();
