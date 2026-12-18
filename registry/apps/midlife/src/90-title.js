/* 中年修炼手册 / MidLife: the title (sdk/lo-title.js), the help pages and the start. The cover is drawn at
   start-up with lo-game's own drawing calls and read back as tone indices: a river at dusk, a man sitting on a
   folding stool seen from behind, his rod out over the water, a thermos beside him; the float bobs through lo-title's paint hook. MIT License. */
(function () {
  var titleCanvas = null, titleMenu = null, titleActs = [], busy = false, COVER = null, FLOAT = { x: 136, y: 90 };

  /* the man from behind, sitting: the engine draws him standing, so only his top half is drawn, hips on the
     stool and legs out in front of him where we cannot see them. The rod comes out at his right hip, where his
     hands are, and goes away from us up over the water, thinner as it goes; the line hangs from its tip. */
  function drawCover(g, bare) {
    var x, y, k;
    g.clear(PAPER);
    /* dusk: bands of evening above a low sun half behind the far hills */
    for (var b = 0; b < 6; b++) g.dither(0, b * 10, 160, 10, MID, b < 2 ? 3 : b < 4 ? 2 : 1);   /* darker overhead, light by the sun */
    g.circle(46, 60, 9, MID, true); g.circle(46, 60, 7, PAPER, true);
    for (x = 0; x < 160; x++) {
      var h = 5 + Math.round(3 * Math.sin(x * 0.05 + 1) + 2 * Math.sin(x * 0.17));
      g.rect(x, 66 - h, 1, h, DARK);
    }
    for (k = 0; k < 6; k++) { x = 96 + k * 11; g.rect(x, 54 - (k % 3) * 2, 3, 8, DARK); ML.disc(g, x + 1, 53 - (k % 3) * 2, 3, 4, DARK); }
    /* the water: ripples close together and short far off, longer and further apart near us */
    g.rect(0, 66, 160, 56, MID);
    for (k = 0; k < 14; k++) {
      y = Math.round(67 + k * 1.2 + k * k * 0.18); if (y > 118) break;
      var len = 3 + Math.round(k * 0.9), gap = 14 + k * 3;
      for (x = (k * 23) % gap - gap; x < 160; x += gap) g.rect(x, y, len, 1, k % 2 ? DARK : MID);
      /* the sun's path on the water, wider as it comes towards us */
      var half = 3 + Math.round(k * 1.4);
      for (x = 46 - half; x < 46 + half; x += 3 + (k % 2)) g.rect(x, y, 2, 1, PAPER);
    }
    /* the near bank, grass at its edge */
    g.rect(0, 118, 160, 26, DARK);
    g.dither(0, 124, 160, 20, INK, 2);
    for (x = 1; x < 160; x += 3) g.rect(x, 115 + (x * 7) % 4, 1, 4, DARK);
    /* the stool: a folding stool from behind, its legs crossed */
    var sx = 44, seat = 124;
    g.rect(sx - 11, seat, 22, 2, INK);
    g.line(sx - 10, seat + 2, sx + 9, 140, INK); g.line(sx + 10, seat + 2, sx - 9, 140, INK);
    /* the man: back view, only down to his hips */
    var f = ML.me("full", 1, 0, "calm"), hipY = 60, top = seat + 1 - hipY;
    g.clip(0, 0, 160, seat + 1);
    g.sprite(f, sx - f.ax, top);
    g.clip();
    if (bare) {   /* the ending: the rod leans on the stool, its line hanging short; nothing on the water */
      g.line(sx - 12, 141, sx - 30, 74, INK); g.line(sx - 11, 141, sx - 29, 74, INK);
      for (var q = 0; q < 10; q++) g.pixel(sx - 30 + Math.round(Math.sin(q / 3) * 1), 75 + q, DARK);
    } else {
    /* the rod: from his right hip up and away to the tip, two pixels thick near him, one far off, bending a little */
    var bx = sx + 13, by = seat - 6, tx = 132, ty = 40;
    for (var i = 0; i <= 60; i++) {
      var u = i / 60, px = bx + (tx - bx) * u, py = by + (ty - by) * u + Math.sin(u * Math.PI) * 6 * u;
      g.pixel(px, py, INK); if (u < 0.45) g.pixel(px + 1, py, INK);
    }
    g.rect(bx - 1, by - 1, 3, 3, INK);
    /* the line: hangs from the tip in a slack curve to the float on the water */
    for (var j = 0; j <= 30; j++) {
      var v = j / 30;
      g.pixel(Math.round(tx + (FLOAT.x - tx) * v + Math.sin(v * Math.PI) * 3), Math.round(ty + (FLOAT.y - 4 - ty) * v), DARK);
    }
    ML.ellipse(g, FLOAT.x, FLOAT.y + 1, 4, 1, PAPER);
    }
    /* the thermos on the grass beside him */
    g.rect(14, 127, 7, 13, MID); g.frame(14, 127, 7, 13, INK); g.rect(14, 125, 7, 3, INK); g.rect(16, 130, 1, 7, PAPER);
  }
  ML.coverArt = function () { return buildCover(); };   /* the tests and the smoke pictures read it */
  ML.drawRiver = function (g, bare) { drawCover(g, bare); };   /* the ending draws the same bank */
  function buildCover() {
    var g = game.g;
    if (!g) return null;
    drawCover(g);
    var px = new Uint8Array(160 * 144);
    for (var y = 0; y < 144; y++) for (var x = 0; x < 160; x++) { var v = g.get(x, y); px[y * 160 + x] = 3 - (v == null ? 0 : v); }
    g.clear(INK);
    var base = new Uint8Array(px);
    var art = { w: 160, h: 144, px: px, fps: 6 };
    /* the float: a dot of ink on the water that bobs, and now and then dips */
    art.paint = function (p, tm) {
      p.set(base);
      var dip = (tm % 7) > 6.4 ? 2 : Math.round(Math.sin(tm * 2));
      for (var yy = -3; yy < 2; yy++) {
        var y2 = FLOAT.y + yy + dip;
        if (y2 >= FLOAT.y + 1) continue;
        p[y2 * 160 + FLOAT.x] = yy < -1 ? 3 : 0;
      }
    };
    return art;
  }

  function spec() {
    var S = ML.S, items = [], acts = [];
    var go = { label: S && S.plays > 0 ? t("接着修炼", "Carry on") : t("开始修炼", "Begin") };
    if (S && S.plays > 0) go.status = t("第 {d} 天 · {t}", "Day {d} · {t}", { d: S.day, t: t(ML.TIERS[S.tier][0], ML.TIERS[S.tier][1]) });
    items.push(go); acts.push("go");
    items.push({ label: t("修炼册", "My book") }); acts.push("book");
    items.push({ label: t("怎么玩", "How to play") }); acts.push("help");
    var note = ML.saveMsg || t("你现在停在哪一级", "Which tier are you stuck on?");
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
      title: { text: t("中年修炼手册", "MIDLIFE"), sub: t("钓鱼 喝茶 泡脚，一级一级来", "fishing, tea, foot soaks: one tier at a time"), y: 14 },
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
    if (busy || !ML.S) return;
    var act = titleActs[i];
    if (act === "go") { ML.tune = ""; game.musicStop(); game.go(ML.S.slot >= 3 ? "night" : ML.S.morning !== ML.S.day ? "morning" : "home"); return; }
    if (act === "book") { game.go("hobbies", { from: "title" }); return; }
    if (act === "help") {
      busy = true; show(false);
      await ML.help();
      busy = false; show(true); if (titleMenu && titleMenu.redraw) titleMenu.redraw();
    }
  }
  ML.help = function () {
    return game.say([
      t("人到中年，一天有三个空档：上午、下午、晚上。", "In midlife a day has three free slots: morning, afternoon, evening."),
      t("每个空档挑一个爱好玩一局，得到心得。心得够了就升星，三星为止。", "Each slot is one round of a hobby, which pays experience. Enough of it earns a star, up to three."),
      t("早上翻黄历：今天宜什么，那个爱好的心得翻倍。", "Each morning the almanac names a hobby: today it pays double."),
      t("一级里挑 6 个爱好修出一星，就能突破到下一级。入门、进阶、熟练、高手、神级。", "Star any six hobbies of a tier to move up: Novice, Adept, Seasoned, Expert, Sage."),
      t("有时候空档会被别的事占掉：加班、家长会、逛家居店。", "Sometimes a slot goes to something else: overtime, a school meeting, a furniture shop."),
      t("家里四个图标：爱好、聊天、藏品、黄历。左右键挑，A 打开；START 打开菜单。", "Home has four tiles: Hobby, Chats, Shelf and Today, the almanac. Left and right pick, A opens; START opens the menu."),
      t("爱好是一张长单子，五级都在，后面的也看得到。上下键或手指滑，左右键跳一级，A 开玩。", "The hobbies are one long list, every tier, the ones ahead too. Up and down or a finger scroll it; left and right jump a tier; A plays."),
      t("单子会停在你上次挑的那一项。SELECT 回到你这一级。", "The list keeps the hobby you picked last. SELECT goes back to your tier."),
      t("聊天里几个群一直有人发东西：家庭群回个“收到”就行，红包一秒内要抢。", "In the chats the groups never stop: a reply will do for the family; grab red envelopes within a second."),
      t("爱好练满三星，藏品架上就多一件东西。", "A hobby at three stars puts one thing on the shelf."),
      t("五级七十个爱好都能玩，修到最后有结局。", "Seventy hobbies in five tiers, all playable, and an ending at the top.")
    ]);
  };

  game.scene("title", { name: "title",
    enter: function () {
      ML.leave(null); ML.bands = null; ML.floor = DARK; busy = false;
      game.ambience(null);
      if (ML.tune !== "title") { ML.tune = "title"; game.music(ML.MUSIC.title); }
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

  game.start("title");
  ML.load().then(function () { refresh(); });
})();
