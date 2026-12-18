/* 中年修炼手册 / MidLife: home. The almanac page that opens a day, the living room with the hobbies to pick from,
   the card after a slot, the night's summary, and the book of stars and titles. MIT License. */
(function () {
  /* ---------------- the living room ---------------- */
  /* slot 0-2 sets the light through the window; weather 0 sun, 1 cloud, 2 rain */
  ML.drawRoom = function (g, slot, weather, used) {
    var night = slot >= 2;
    g.rect(0, HUD, 160, 70, MID);
    g.dither(0, HUD, 160, 70, DARK, 1);
    g.rect(0, 70, 160, 14, DARK);                    /* the floor */
    g.rect(0, 70, 160, 1, INK);
    for (var fx = 6; fx < 160; fx += 22) g.rect(fx, 71, 1, 13, INK);
    /* the window: what the day looks like */
    var wx = 100, wy = 20, ww = 40, wh = 30;
    g.rect(wx, wy, ww, wh, night ? INK : PAPER);
    if (night) {
      g.circle(wx + 30, wy + 8, 4, PAPER, true); g.circle(wx + 32, wy + 7, 3, INK, true);
      g.pixel(wx + 6, wy + 5, MID); g.pixel(wx + 14, wy + 11, MID); g.pixel(wx + 21, wy + 4, MID);
    } else if (weather === 0) {
      g.circle(wx + (slot ? 28 : 10), wy + 9, 5, MID, true);
    } else {
      g.circle(wx + 12, wy + 10, 6, MID, true); g.circle(wx + 20, wy + 8, 7, MID, true); g.circle(wx + 28, wy + 11, 5, MID, true);
      g.rect(wx + 6, wy + 11, 28, 5, MID);
    }
    if (weather === 2) for (var r = 0; r < 9; r++) {
      var rx = wx + 3 + ((r * 9 + Math.floor(game.time * 40)) % (ww - 4)), ry = wy + 14 + (r * 5 + Math.floor(game.time * 60)) % 14;
      g.rect(rx, ry, 1, 3, night ? DARK : DARK);
    }
    g.frame(wx - 2, wy - 2, ww + 4, wh + 4, INK); g.frame(wx - 1, wy - 1, ww + 2, wh + 2, DARK);
    g.rect(wx + ww / 2 - 1, wy, 2, wh, INK); g.rect(wx, wy + wh / 2 - 1, ww, 2, INK);
    g.rect(wx - 4, wy + wh + 2, ww + 8, 3, INK);       /* the sill */
    /* the tear-off calendar on the wall: today's number */
    g.rect(14, 22, 22, 26, PAPER); g.frame(13, 21, 24, 28, INK); g.rect(14, 22, 22, 5, INK);
    g.text(String(ML.S.day % 100), 25, 30, { align: "center", color: INK });
    /* the slots left today, three pips on the wall */
    for (var i = 0; i < 3; i++) {
      var px = 50 + i * 9, done = i < used;
      g.circle(px, 26, 3, INK, true);
      g.circle(px, 26, 2, done ? DARK : PAPER, true);
    }
    /* the sofa, a side table and the thermos on it */
    g.rect(40, 52, 50, 20, DARK); g.frame(40, 52, 50, 20, INK);
    g.rect(36, 58, 8, 14, DARK); g.frame(36, 58, 8, 14, INK);
    g.rect(86, 58, 8, 14, DARK); g.frame(86, 58, 8, 14, INK);
    g.rect(44, 60, 20, 6, MID); g.rect(66, 60, 20, 6, MID);
    g.rect(8, 60, 20, 3, INK); g.rect(10, 63, 2, 9, INK); g.rect(24, 63, 2, 9, INK);
    g.rect(15, 52, 5, 8, MID); g.frame(15, 52, 5, 8, INK); g.rect(15, 51, 5, 2, INK);
  };
  function drawMe(g, x) { ML.stand(g, ML.me("street", 0, 0, "calm"), x, 82); }

  /* ---------------- big digits for the almanac page: 3 x 5 cells ---------------- */
  var DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
    "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
  function bigNumber(g, n, cx, y, cell, tone) {
    var s = String(n), w = s.length * 4 * cell - cell, x0 = Math.round(cx - w / 2);
    for (var i = 0; i < s.length; i++) {
      var d = DIG[s.charCodeAt(i) - 48];
      for (var k = 0; k < 15; k++) if (d.charAt(k) === "1") g.rect(x0 + i * 4 * cell + (k % 3) * cell, y + Math.floor(k / 3) * cell, cell, cell, tone);
    }
  }

  /* ---------------- the morning: the almanac page ---------------- */
  var mt = 0;
  game.scene("morning", { name: "morning",
    enter: function () {
      ML.bands = null; ML.floor = INK; mt = 0;
      ML.leave(function () { game.go("title"); });
      game.ambience(null); sfx("page");
    },
    update: function (dt) {
      mt += dt;
      if (mt > 0.3 && (game.ok() || game.pressed("b"))) {
        ML.S.morning = ML.S.day; ML.save(); sfx("tap"); game.go("home");
      }
    },
    draw: function (g) {
      var S = ML.S, lucky = ML.lucky(S.day), drop = Math.round(Math.max(0, 1 - mt * 4) * -30);
      g.clear(INK);
      g.origin(0, drop);
      g.rect(14, 8, 132, 128, PAPER); g.frame(13, 7, 134, 130, DARK);
      g.rect(14, 8, 132, 14, INK);
      g.text(t("黄历", "ALMANAC"), 80, 9, { align: "center", color: PAPER });
      g.circle(26, 15, 2, DARK, true); g.circle(134, 15, 2, DARK, true);
      bigNumber(g, S.day, 80, 25, S.day > 99 ? 4 : 5, INK);
      g.text(t("第 {n} 天", "Day {n}", { n: S.day }), 80, 52, { align: "center", color: DARK });
      /* 宜 and 忌 as two rows: the label in a column of its own, the words wrapped beside it, so a long line
         pushes the rows under it down instead of running into them */
      var lx = 22, vx = lx + Math.max(g.measure(t("宜", "Do")), g.measure(t("忌", "Skip"))) + 6, vw = 138 - vx, y = 67;
      g.rect(22, y, 116, 1, MID); y += 3;
      g.text(t("宜", "Do"), lx, y, { color: INK });
      y += g.text(lucky ? ML.name(ML.hobby(lucky)) : t("发呆", "nothing"), vx, y, { color: INK, width: vw }) + 3;
      g.text(t("忌", "Skip"), lx, y, { color: DARK });
      y += g.text(ML.avoid(S.day), vx, y, { color: DARK, width: vw }) + 3;
      g.rect(22, y, 116, 1, MID); y += 3;
      var w = ML.WEATHER[ML.weather(S.day)];
      g.text(t("天气 {w}", "Weather: {w}", { w: t(w[0], w[1]) }), 80, y, { align: "center", color: DARK });
      g.origin(0, 0);
      if (mt > 0.6 && Math.floor(mt * 2) % 2 === 0) g.text(t("A 开始这一天", "A: start the day"), 80, Math.max(123, y + 16), { align: "center", color: MID });
    }
  });

  /* ---------------- home: the room, and four things to open under it ----------------
     爱好 (the hobbies, one long list), 聊天 (the chats on the phone), the shelf (later the bookcase) and today's
     almanac page. The phone on the side table opens the chats too. The tile you used last stays picked. */
  var tile = 0, busy = false, TILES = 4;
  ML.tile = function () { return tile; };
  function tileBox(i) { return { x: 1 + i * 40, y: 99, w: 38, h: 44 }; }
  var PHONE = { x: 16, y: 48, w: 16, h: 14 };
  function slotsLeft() { return Math.max(0, 3 - ML.S.slot); }
  async function menu() {
    busy = true;
    var i = await game.choose([t("怎么玩", "How to play"), t("回到标题", "Title screen")], { title: t("菜单", "Menu"), cancel: true });
    busy = false;
    if (i === 0) { busy = true; await ML.help(); busy = false; }
    else if (i === 1) game.go("title");
  }
  function open(i) {
    sfx("ok");
    if (i === 0) game.go("hobbies", { from: "home" });
    else if (i === 1) game.go("chats");
    else if (i === 2) game.go("shelf", { from: "home" });
    else game.go("morning", { again: true });
  }
  function inBox(p, c) { return p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h; }
  ML.inBox = inBox;
  game.scene("home", { name: "home",
    enter: function () {
      var S = ML.S;
      ML.bands = null; ML.floor = DARK; busy = false;
      if (S.slot >= 3) { game.go("night", null, { fade: false }); return; }
      if (S.morning !== S.day) { game.go("morning", null, { fade: false }); return; }
      var ev = ML.event(S.day);
      if (ev && ev.slot === S.slot && S.today.length === S.slot) { game.go("event", ev, { fade: false }); return; }
      ML.leave(function () { if (!busy) game.go("title"); });
      game.ambience(null);
    },
    update: function (dt) {
      if (busy) return;
      ML.live(dt);
      var d = game.dir();
      if (d.x) { tile = (tile + d.x + TILES) % TILES; sfx("move"); }
      if (game.pressed("start")) { sfx("tap"); menu(); return; }
      if (game.pressed("a")) { open(tile); return; }
      if (ML.worldTap()) {
        var p = game.pointer;
        for (var i = 0; i < TILES; i++) if (inBox(p, tileBox(i))) { tile = i; open(i); return; }
        if (inBox(p, PHONE)) { tile = 1; open(1); return; }
        if (p.y < HUD) { sfx("tap"); menu(); }
      }
    },
    draw: function (g) {
      var S = ML.S, lucky = ML.lucky(S.day), unread = ML.unreadAll(), books = S.tier >= 2;
      g.clear(DARK);
      ML.drawRoom(g, S.slot, ML.weather(S.day), S.slot);
      drawPhone(g, unread, tile === 1);
      drawMe(g, 112);
      ML.hud(g, t("第{d}天 · {s}", "Day {d} · {s}", { d: S.day, s: ML.slotName(S.slot) }), t(ML.TIERS[S.tier][0], ML.TIERS[S.tier][1]));
      /* the strip: what the picked tile holds */
      g.rect(0, 84, 160, 14, INK);
      var left = "", right = "";
      if (tile === 0) {
        /* the long words when they fit side by side, shorter ones when today's hobby has a long name */
        var n = slotsLeft(), hn = lucky ? ML.name(ML.hobby(lucky)) : "";
        var ls = [t("还有 {n} 个空档", n === 1 ? "1 slot left" : "{n} slots left", { n: n }), t("空档 {n}", "{n} left", { n: n })];
        var rs = lucky ? [t("今日宜{h}", "Lucky: {h}", { h: hn }), t("宜{h}", "Do: {h}", { h: hn }), hn] : [""];
        left = ls[0]; right = rs[0];
        for (var a = 0, fit = false; a < rs.length && !fit; a++) for (var b = 0; b < ls.length && !fit; b++)
          if (g.measure(ls[b]) + g.measure(rs[a]) + 8 <= 153) { left = ls[b]; right = rs[a]; fit = true; }
      }
      else if (tile === 1) { left = t("聊天", "Chats"); right = unread ? t("{n} 条未读", "{n} unread", { n: unread > 99 ? "99+" : unread }) : t("没有新消息", "Nothing new"); }
      else if (tile === 2) { left = books ? t("书柜", "The bookcase") : t("藏品架", "The shelf"); right = t("{n} 件", "{n} things", { n: S.shelf.length }); }
      else { left = t("黄历", "Almanac"); right = t("宜忌、天气", "Do, skip, weather"); }
      g.text(left, 4, 85, { color: PAPER });
      if (right) g.text(right, 157, 85, { color: MID, align: "right" });
      var names = [t("爱好", "Hobby"), t("聊天", "Chats"), books ? t("书柜", "Books") : t("藏品", "Shelf"), t("黄历", "Today")];
      var icons = ["hobbies", "chats", books ? "books" : "shelf", "almanac"];
      for (var i = 0; i < TILES; i++) {
        var c = tileBox(i), on = i === tile;
        g.rect(c.x, c.y, c.w, c.h, on ? PAPER : MID);
        if (on) { g.frame(c.x, c.y, c.w, c.h, INK); g.frame(c.x + 1, c.y + 1, c.w - 2, c.h - 2, INK); }
        g.sprite(ML.UI[icons[i]], c.x + 9, c.y + 4);
        g.text(names[i], c.x + c.w / 2, c.y + 28, { align: "center", color: INK });
        if (i === 1 && unread) badge(g, c.x + c.w - 3, c.y + 2, unread);
        if (i === 0) for (var k = 0; k < 3; k++) g.rect(c.x + 4, c.y + 5 + k * 5, 3, 3, k < slotsLeft() ? INK : on ? MID : DARK);
      }
    }
  });
  /* a red-dot count, right-aligned at x */
  function badge(g, x, y, n) {
    var s = n > 99 ? "99+" : String(n), w = Math.max(9, g.measure(s) + 4);
    g.rect(x - w, y, w, 11, INK); g.text(s, x - w / 2, y - 1, { align: "center", color: PAPER });
  }
  ML.badge = badge;

  /* ---------------- the hobbies: every tier in one list you swipe ----------------
     A header row for each tier (how far you are, or the tier it opens at), then its hobbies: the icon, the name and
     stars, the title. Tiers ahead are in the list too, dark and closed. ↑ ↓ walk, ← → jump a tier, A plays; a finger
     drags the list and flings it, a tap picks, a tap on the picked row plays. The pick is kept in the save. */
  var HROW = 16, ROW = 24, LT = HUD, LB = 144;
  var L = { rows: null, sel: 0, y: 0, vy: 0, drag: null, from: "home" };
  function build() {
    var rows = [], y = 0;
    ML.TIERS.forEach(function (tn, k) {
      rows.push({ head: true, k: k, y: y, h: HROW }); y += HROW;
      ML.inTier(k).forEach(function (h) { rows.push({ h: h, k: k, y: y, h2: ROW }); y += ROW; });
    });
    rows.total = y;
    return rows;
  }
  function rowH(r) { return r.head ? HROW : ROW; }
  /* the list always comes to rest on a row's top edge, so no half-cut row sits right under the top strip's words */
  function edge(y) {
    var best = 0, d = 1e9;
    for (var i = 0; i < L.rows.length; i++) { var e = Math.abs(L.rows[i].y - y); if (e < d) { d = e; best = L.rows[i].y; } }
    return best;
  }
  function edgeUp(y) { for (var i = 0; i < L.rows.length; i++) if (L.rows[i].y >= y) return L.rows[i].y; return y; }
  function maxY() { return edgeUp(Math.max(0, L.rows.total - (LB - LT))); }
  function firstOf(k) { for (var i = 0; i < L.rows.length; i++) if (!L.rows[i].head && L.rows[i].k === k) return i; return 1; }
  function show(i, mid) {
    var r = L.rows[i], top = r.y, bot = r.y + ROW, view = LB - LT;
    if (mid) L.y = clamp(edge(top - view / 2 + ROW / 2), 0, maxY());
    else {
      if (i > 0 && L.rows[i - 1].head) top -= HROW;   /* keep the tier's header with its first hobby */
      if (top < L.y) L.y = top; else if (bot > L.y + view) L.y = edgeUp(bot - view);
      L.y = clamp(L.y, 0, maxY());
    }
  }
  function pickIdx(id) { for (var i = 0; i < L.rows.length; i++) if (!L.rows[i].head && L.rows[i].h.id === id) return i; return -1; }
  function step(d) {
    var i = L.sel + d;
    while (i >= 0 && i < L.rows.length && L.rows[i].head) i += d;
    if (i < 0 || i >= L.rows.length) { sfx("tick"); return; }
    L.sel = i; sfx("move"); show(i);
  }
  function jump(d) {
    var k = clamp(L.rows[L.sel].k + d, 0, ML.TIERS.length - 1);
    if (k === L.rows[L.sel].k) { sfx("tick"); return; }
    L.sel = firstOf(k); sfx("page");
    L.y = clamp(L.rows[L.sel - 1].y, 0, maxY());   /* the tier's header at the top, so the page is that tier */
  }
  /* for the tests: the hobby picked in the list and a hobby's place in it */
  ML.listSel = function () { var r = L.rows && L.rows[L.sel]; return r && !r.head ? r.h.id : null; };
  ML.listIdx = function (id) { return L.rows ? pickIdx(id) : -1; };
  function keep() { var r = L.rows[L.sel]; if (r && !r.head && ML.S.pick !== r.h.id) { ML.S.pick = r.h.id; ML.save(); } }
  function playRow(i) {
    var r = L.rows[i];
    if (!r || r.head) return;
    if (r.k > ML.S.tier) { sfx("err"); ML.pop(t("到{t}开放", "Opens at {t}", { t: t(ML.TIERS[r.k][0], ML.TIERS[r.k][1]) }), 80, Math.round(LT + r.y - L.y + 4)); return; }
    keep();
    if (L.from !== "home") { sfx("tick"); ML.pop(t("回家再玩", "Play it at home"), 80, Math.round(LT + r.y - L.y + 4)); return; }
    sfx("ok"); game.go(r.h.scene);
  }
  function rowAt(py) {
    var y = py - LT + L.y;
    for (var i = 0; i < L.rows.length; i++) if (y >= L.rows[i].y && y < L.rows[i].y + rowH(L.rows[i])) return i;
    return -1;
  }
  game.scene("hobbies", { name: "hobbies",
    enter: function (a) {
      L.from = (a && a.from) || "home";
      L.rows = build(); L.vy = 0; L.drag = null;
      var i = ML.S.pick ? pickIdx(ML.S.pick) : -1;
      L.sel = i >= 0 ? i : firstOf(ML.S.tier);
      show(L.sel, true);
      ML.bands = null; ML.floor = DARK; ML.fxClear();
      ML.leave(function () { game.go(L.from); });
    },
    update: function (dt) {
      ML.fxUpdate(dt); ML.live(dt);
      var p = game.pointer;
      /* a finger on the list: drag it, fling it, or tap a row */
      if (ML.worldTap() && p.y >= LT) L.drag = { y0: p.y, at: L.y, last: p.y, moved: false, v: 0 };
      if (L.drag) {
        if (p.down) {
          var dy = p.y - L.drag.last;
          if (Math.abs(p.y - L.drag.y0) > 4) L.drag.moved = true;
          if (L.drag.moved) { L.y = clamp(L.drag.at - (p.y - L.drag.y0), -24, maxY() + 24); L.drag.v = dt > 0 ? -dy / dt : 0; }
          L.drag.last = p.y;
        } else {
          var dr = L.drag; L.drag = null;
          if (dr.moved) L.vy = clamp(dr.v, -900, 900);
          else { var i = rowAt(dr.y0); if (i >= 0 && !L.rows[i].head) { if (i === L.sel) playRow(i); else { L.sel = i; sfx("move"); keep(); } } }
        }
        return;
      }
      if (L.vy) { L.y += L.vy * dt; L.vy *= Math.pow(0.04, dt); if (Math.abs(L.vy) < 40) L.vy = 0; }
      else if (L.y >= 0 && L.y <= maxY()) { var e = edge(L.y); L.y += (e - L.y) * Math.min(1, dt * 12); if (Math.abs(L.y - e) < 0.5) L.y = e; }
      if (L.y < 0) { L.y += (0 - L.y) * Math.min(1, dt * 12); if (L.y > -0.5) L.y = 0; if (L.vy < 0) L.vy = 0; }
      var mx = maxY();
      if (L.y > mx) { L.y += (mx - L.y) * Math.min(1, dt * 12); if (L.y < mx + 0.5) L.y = mx; if (L.vy > 0) L.vy = 0; }
      if (game.repeat("up")) { L.vy = 0; step(-1); }
      else if (game.repeat("down")) { L.vy = 0; step(1); }
      else if (game.pressed("left")) { L.vy = 0; jump(-1); }
      else if (game.pressed("right")) { L.vy = 0; jump(1); }
      if (game.pressed("select")) { L.sel = firstOf(ML.S.tier); sfx("page"); show(L.sel, true); }
      if (game.pressed("a")) { playRow(L.sel); return; }
      if (game.pressed("b") || game.pressed("start")) { keep(); sfx("tap"); game.go(L.from); }
    },
    draw: function (g) {
      var S = ML.S, lucky = ML.lucky(S.day), oy = Math.round(L.y);
      g.clear(DARK);
      g.clip(0, LT, 160, LB - LT);
      for (var i = 0; i < L.rows.length; i++) {
        var r = L.rows[i], y = LT + r.y - oy;
        if (y + rowH(r) < LT || y >= LB) continue;
        if (r.head) { drawHead(g, r.k, y); continue; }
        var ahead = r.k > S.tier, on = i === L.sel, h = r.h;
        g.rect(0, y, 160, ROW - 1, on ? PAPER : ahead ? DARK : MID);
        g.rect(0, y + ROW - 1, 160, 1, ahead ? INK : DARK);
        if (on) { g.frame(0, y, 160, ROW - 1, INK); g.frame(1, y + 1, 158, ROW - 3, INK); }
        g.sprite(ML.ICON[h.id], 3, y + 2, ahead ? { color: on ? MID : INK } : null);
        g.text(ML.name(h), 26, y + 2, { color: ahead ? (on ? DARK : MID) : INK });
        if (ahead) { g.sprite(ML.ICON.lock, 134, y + 2, { color: on ? DARK : MID }); continue; }
        ML.drawStars(g, 26, y + 15, ML.stars(h.id));
        var title = ML.title(h.id);
        if (h.id === lucky) {
          var lw = g.measure(t("宜 ×2", "x2")) + 6;
          g.rect(156 - lw, y + 5, lw, 14, INK); g.text(t("宜 ×2", "x2"), 156 - lw / 2, y + 5, { align: "center", color: PAPER });
        } else if (title) g.text(title, 156, y + 6, { align: "right", color: DARK });
      }
      g.clip();
      /* where in the list: a thin bar on the right edge */
      var view = LB - LT, tot = L.rows.total, bh = Math.max(8, Math.round(view * view / tot)), by = LT + Math.round((view - bh) * clamp(L.y / Math.max(1, maxY()), 0, 1));
      g.rect(158, by, 2, bh, INK);
      ML.hud(g, t("爱好 · {s}", "Hobbies · {s}", { s: ML.slotName(Math.min(2, S.slot)) }), t("还有 {n} 个空档", slotsLeft() === 1 ? "1 slot left" : "{n} slots left", { n: slotsLeft() }));
      ML.fxDraw(g);
    }
  });
  /* a tier's header: its name, and where you stand with it */
  function drawHead(g, k, y) {
    var S = ML.S, ahead = k > S.tier, passed = k < S.tier;
    g.rect(0, y, 160, HROW, ahead ? INK : k === S.tier ? INK : DARK);
    g.text(t(ML.TIERS[k][0], ML.TIERS[k][1]), 4, y + 2, { color: ahead ? MID : PAPER });
    var miss = ML.missing(), s = ahead ? t("还没到", "Ahead") : passed ? t("已突破", "Passed")
      : k >= ML.topTier() ? t("{n} 个有星", "{n} starred", { n: ML.starred(k) })
      : miss ? t("再 {n} 颗星突破", "{n} more stars", { n: miss }) : ML.canRise() ? t("今晚突破", "Rising tonight") : t("藏品太多", "Shelf too full");
    g.text(s, 156, y + 2, { align: "right", color: ahead ? DARK : passed ? MID : PAPER });
  }
  /* the phone lying on the side table; its screen lights and a dot blinks over it while there is something unread */
  function drawPhone(g, unread, on) {
    g.rect(21, 57, 8, 3, INK); g.rect(22, 57, 6, 1, unread ? PAPER : DARK);
    if (unread && Math.floor(game.time * 2) % 2 === 0) { g.rect(27, 52, 3, 3, INK); g.pixel(28, 53, PAPER); }
    if (on) g.frame(PHONE.x + 1, PHONE.y + 1, PHONE.w - 2, PHONE.h - 2, Math.floor(game.time * 3) % 2 ? PAPER : INK);
  }

  /* ---------------- a slot that went to something else ---------------- */
  var EV = null, et = 0;
  game.scene("event", { name: "event",
    enter: function (a) { EV = a; EV.at = ML.S.slot; et = 0; ML.bands = null; ML.floor = DARK; ML.leave(function () { done(); }); sfx("page"); },
    update: function (dt) { et += dt; if (et > 0.5 && (game.ok() || game.pressed("b"))) { sfx("tap"); done(); } },
    draw: function (g) {
      var S = ML.S, e = ML.EVENTS[EV.id];
      g.clear(DARK);
      /* the slot it took, not S.slot: done() fills it (the evening's makes it 3) a frame or two before the night comes */
      ML.drawRoom(g, EV.at, ML.weather(S.day), EV.at);
      ML.hud(g, t("第{d}天 · {s}", "Day {d} · {s}", { d: S.day, s: ML.slotName(EV.at) }), "");
      ML.tip(g, [t(e.zh, e.en)].concat(e.lines.map(function (l) { return t(l[0], l[1]); })).concat([t("这个空档没了。", "That slot is gone.")]), 26);
      if (et > 0.6 && Math.floor(et * 2) % 2 === 0) g.text(t("A 继续", "A: next"), 80, 128, { align: "center", color: PAPER, shadow: INK });
    }
  });
  function done() {
    var S = ML.S;
    if (S.today.length === S.slot && S.slot < 3) { ML.useSlot(EV.id, 0); ML.save(); }
    game.go(S.slot >= 3 ? "night" : "home");
  }

  /* ---------------- the card after a slot ---------------- */
  var R = null, rt = 0;
  game.scene("result", { name: "result",
    enter: function (a) {
      R = a; rt = 0; ML.bands = null; ML.floor = DARK; game.ambience(null);
      ML.leave(function () { next(); });
      if (a.after > a.before) game.after(0.4, function () { sfx("star"); });
      else sfx("ok");
    },
    update: function (dt) { rt += dt; if (rt > 0.4 && (game.ok() || game.pressed("b"))) { sfx("tap"); next(); } },
    draw: function (g) {
      var S = ML.S;
      g.clear(DARK);
      ML.drawRoom(g, Math.min(2, S.slot - 1), ML.weather(S.day), S.slot);
      drawMe(g, 112);
      ML.hud(g, t("第{d}天", "Day {d}", { d: S.day }), "");
      var rows = [];
      /* every row wraps to the window, so a long name or title takes two lines instead of running past the edge */
      function add(text, tone) { g.wrap(text, 126).forEach(function (w) { rows.push({ text: w, tone: tone }); }); }
      add(t("{h} · 心得 +{x}", "{h} · +{x} XP", { h: ML.name(R.h), x: R.xp }), INK);
      if (R.lucky) add(t("今天宜{h}，翻倍", "Lucky day: doubled", { h: ML.name(R.h) }), DARK);
      R.lines.forEach(function (l) { add(l, DARK); });
      if (R.after > R.before) add(t("新称号：{n}", "New title: {n}", { n: ML.title(R.h.id) }), INK);
      if (R.shelved) add(t("藏品架上多了一件", "One more thing on the shelf"), DARK);
      var h = rows.length * 13 + 22, top = Math.max(HUD + 4, Math.round(60 - h / 2));
      g.window(10, top, 140, h);
      rows.forEach(function (r, i) { g.text(r.text, 80, top + 5 + i * 13, { align: "center", color: r.tone }); });
      ML.drawStars(g, 72, top + h - 12, ML.stars(R.h.id));
      if (rt > 0.6 && Math.floor(rt * 2) % 2 === 0) g.text(t("A 继续", "A: next"), 80, 130, { align: "center", color: PAPER, shadow: INK });
    }
  });
  function next() { game.go(ML.S.slot >= 3 ? "night" : "home"); }

  /* ---------------- the night: what the day came to ---------------- */
  var nt = 0;
  game.scene("night", { name: "night",
    enter: function () { nt = 0; ML.bands = null; ML.floor = INK; ML.leave(function () { game.go("title"); }); game.ambience(null); sfx("sigh"); },
    update: function (dt) {
      nt += dt;
      if (nt > 0.5 && game.ok()) {
        sfx("tap");
        var rise = ML.canRise(), from = ML.S.tier, end = !rise && ML.S.tier === 4 && ML.missing() === 0 && !ML.S.ended;
        if (rise) ML.S.tier += 1;
        ML.nextDay();
        if (rise) game.go("rise", { from: from }); else if (end) game.go("ending"); else game.go("morning");
      }
    },
    draw: function (g) {
      var S = ML.S, total = 0;
      g.clear(INK);
      ML.drawRoom(g, 2, ML.weather(S.day), 3);
      g.dither(0, HUD, 160, 70, INK, 2);
      ML.hud(g, t("第{d}天 · 晚上", "Day {d} · Night", { d: S.day }), "");
      var top = 22;
      g.window(14, top, 132, 96);
      g.text(t("今天就这样了", "That was today"), 80, top + 5, { align: "center", color: INK });
      for (var i = 0; i < 3; i++) {
        var d = S.today[i], y = top + 22 + i * 14;
        g.text(ML.slotName(i), 22, y, { color: DARK });
        if (d) { g.text(ML.doneName(d.h), 66, y, { color: ML.isEvent(d.h) ? DARK : INK }); if (!ML.isEvent(d.h)) g.text("+" + d.x, 138, y, { color: INK, align: "right" }); total += d.x; }
        else g.text("—", 66, y, { color: MID });
      }
      g.text(ML.riseLine(), 18, top + 66, { align: "center", color: DARK, width: 124 });
      if (nt > 0.8 && Math.floor(nt * 2) % 2 === 0) g.text(t("A 睡觉", "A: sleep"), 80, 128, { align: "center", color: PAPER });
    }
  });

  /* what stands between you and the next tier, in one line */
  ML.riseLine = function () {
    var S = ML.S, miss = ML.missing();
    if (S.tier >= ML.topTier()) return t("已经到顶了", "Nowhere higher to go");
    if (miss) return t("再给 {n} 个爱好修出星就突破", "Star {n} more hobbies to rise", { n: miss });
    if (!ML.canRise()) return t("藏品架上还有 {n} 件，太多了", "{n} things on the shelf: too many", { n: S.shelf.length });
    return t("今晚睡一觉就突破", "Sleep on it: tomorrow you move up");
  };
})();
