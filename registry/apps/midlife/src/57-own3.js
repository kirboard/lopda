/* 中年修炼手册 / MidLife: four hobbies from the forum's front page. Wishing an app out of an AI while the credits
   run down, holding a floor price against buyers who only ask "still there?", packing films into a cloud drive
   none of them will be watched from, and turning a balcony panel after the sun to pay it back in a century.
   Each round sets R.want for the tests' bot, as in src/50-own.js. */
/* MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var L = ML.L, sky = ML.sky, out = ML.ownOut;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pick(a) { return a[Math.floor(ML.rnd.next() * a.length)]; }
  /* two rows of key labels at the foot of the screen */
  function keys(g, ks) {
    g.rect(0, 112, 160, 32, INK);
    for (var i = 0; i < ks.length; i++) g.text(ks[i], 6 + (i % 2) * 78, 114 + Math.floor(i / 2) * 14, { color: i ? MID : PAPER });
  }
  /* a tap on one of those labels as the key it names */
  function tapKey(ks) {
    if (!ML.worldTap() || game.pointer.y < 112) return null;
    return ks[(game.pointer.x < 80 ? 0 : 1) + (game.pointer.y < 128 ? 0 : 2)] || null;
  }

  /* ---------------- 手搓 App: each wish to the AI costs credits; a long chat breaks more than it builds ---------------- */
  var SAY = [["好的！我重写了整个项目。", "Sure! I rewrote it all."], ["完美，这下肯定能跑。", "Perfect. It will run now."],
    ["我顺手把登录也改了。", "I redid the login too."]];
  var VK = ["a", "down", "b", "up"];
  ML.round("vibe", {
    time: 0, floor: INK,
    tip: function () {
      return [t("周末让 AI 写个自己的客户端。", "A client of your own, written by AI."),
        t("聊久了它就糊涂，改一处坏两处。额度有限。A 开始", "Long chats break more than they fix. Credits run out. A to start")];
    },
    start: function (R) { R.cr = 100; R.p = 0; R.bug = 0; R.ctx = 0; R.say = null; R.me = null; R.wait = 0; },
    hud: function (R) { return t("手搓 App · 额度 {c}", "Vibe · {c} credits", { c: R.cr }); },
    update: function (R, dt) {
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) R.over = true; return; }
      R.want = R.cr < 10 || (R.p >= 100 && R.bug < 1) ? "up" : R.bug >= 3 ? "down" : R.ctx >= 3 ? "b" : "a";
      var k = null;
      for (var i = 0; i < 4; i++) if (game.pressed(VK[i])) k = VK[i];
      /* out of credits the key row is one line, and a tap anywhere on it posts */
      k = k || (R.cr < 10 ? (ML.worldTap() && game.pointer.y >= 112 ? "up" : null) : tapKey(VK));
      if (!k) return;
      if (k === "up") { sfx("ok"); R.wait = 0.6; R.me = ["发帖！", "Posting it!"]; return; }
      if (R.cr < 10) return;
      R.cr -= 10; sfx("tap");
      if (k === "a") {
        R.ctx += 1; R.p = Math.min(100, R.p + 12 + Math.floor(ML.rnd.next() * 8));
        R.bug += Math.max(0, R.ctx - 2) + (ML.rnd.next() < 0.3 ? 1 : 0);
        R.me = ["再加个功能。", "One more feature."]; R.say = pick(SAY);
      } else if (k === "down") {
        R.ctx += 1; R.bug = Math.max(0, R.bug - 2) + (R.ctx > 3 ? 1 : 0);
        R.me = ["有 bug。", "A bug."]; R.say = ["已修复！顺便优化了结构。", "Fixed! And tidied it up."];
      } else {
        R.ctx = 0; R.p = Math.max(0, R.p - 4);
        R.me = ["新对话", "New chat"]; R.say = ["你好！想做点什么？", "Hi! What shall we build?"];
      }
    },
    draw: function (g, R) {
      g.clear(INK);
      g.rect(6, HUD + 4, 148, 56, DARK); g.frame(6, HUD + 4, 148, 56, MID);
      if (R.me) { var mw = g.measure(L(R.me)) + 8; g.rect(148 - mw, HUD + 8, mw, 14, MID); g.text(L(R.me), 144, HUD + 9, { align: "right", color: INK }); }
      if (R.say) g.text(L(R.say), 10, HUD + 26, { color: PAPER, width: 140 });
      g.text(t("功能", "Done"), 6, 80, { color: MID }); g.rect(40, 83, 82, 7, DARK); g.rect(40, 83, Math.round(82 * R.p / 100), 7, PAPER);
      g.text(R.p + "%", 154, 80, { align: "right", color: PAPER });
      g.text("bug", 6, 96, { color: MID });
      for (var i = 0; i < Math.min(R.bug, 9); i++) { g.rect(42 + i * 12, 99, 6, 5, PAPER); g.rect(41 + i * 12, 101, 8, 1, PAPER); }
      if (R.bug > 9) g.text("+" + (R.bug - 9), 154, 96, { align: "right", color: PAPER });
      if (R.cr < 10) {
        g.rect(0, 112, 160, 32, INK);
        g.text(t("额度用完了", "Out of credits"), 80, 114, { align: "center", color: PAPER });
        g.text(t("↑ 发帖", "↑ post"), 80, 128, { align: "center", color: MID });
      } else keys(g, [t("A 再改改", "A more"), t("↓ 修 bug", "↓ fix"), t("B 新对话", "B new chat"), t("↑ 发帖", "↑ post")]);
    },
    end: function (R) {
      var n = Math.max(0, R.p - R.bug * 10);
      var P = t("发帖：东半球第二好的客户端。", "Posted: second best client in the East. ");
      return out("vibe", R, n, [0, 60, 90], [t("功能 {p}%，bug {b} 个", "{p}% built, {b} bugs", { p: R.p, b: R.bug }),
        [P + t("一楼：闪退。", "Reply one: it crashes.")], [P + t("一楼：能用。", "Reply one: it works.")],
        [P + t("第一是谁，没人敢问。", "Nobody asks who's first.")]]);
    }
  });

  /* ---------------- 出二手: buyers ask "still there?" and offer less than it looks; hold your floor ---------------- */
  var ITEMS = [["旧显示器", "Old monitor", 300, 220], ["婴儿车", "Pram", 400, 300], ["跑步机", "Treadmill", 900, 600]];
  function fleaMsg(R) {
    var it = ITEMS[R.n], r = ML.rnd.next(), p = Math.round(it[2] * (0.6 + ML.rnd.next() * 0.35) / 10) * 10;
    R.m = r < 0.3 ? { k: 0 } : { k: r < 0.65 ? 1 : 2, p: p, e: r < 0.65 ? p : p - 30 };
    R.pat = 3;
  }
  ML.round("flea", {
    time: 30, floor: INK,
    tip: function () {
      return [t("旧东西挂网上卖，每样有个底价。", "Old things for sale. Each has a lowest price."),
        t("A 成交，B 不卖。包邮要扣三十。A 开始", "A: deal. B: no. Free post costs you 30. A to start")];
    },
    start: function (R) { R.n = 0; R.sold = 0; R.lost = 0; R.got = 0; R.wait = 0; R.line = null; fleaMsg(R); },
    hud: function (R) { return t("出二手 · 卖了 {n} 件", "Selling · {n} sold", { n: R.sold }); },
    update: function (R, dt) {
      if (R.wait > 0) { R.wait -= dt; R.want = null; if (R.wait <= 0) { if (R.n >= ITEMS.length) R.over = true; else fleaMsg(R); } return; }
      var m = R.m, it = ITEMS[R.n];
      R.want = m.k === 0 ? "b" : m.e >= it[3] ? "a" : "b";
      R.pat -= dt;
      var a = game.pressed("a"), b = game.pressed("b"), tk = tapKey(["a", "b"]);
      if (tk === "a") a = true; else if (tk === "b") b = true;
      if (!a && !b && R.pat > 0) return;
      if (!a && !b) { R.line = [t("对方已读，去别家买了。", "Read, and gone to another seller."), 1]; sfx("sigh"); R.wait = 0.7; return; }
      if (m.k === 0 || b) { sfx("tick"); R.line = [m.k ? t("不讲价。", "No haggling.") : a ? t("你：在。对方：……", "You: yes. Them: ...") : "", 1]; R.wait = a ? 1.2 : 0.5; return; }
      R.sold += 1; R.got += m.e;
      var ok = m.e >= it[3];
      if (!ok) R.lost += 1;
      sfx(ok ? "coin" : "err"); R.line = [(ok ? t("成交", "Sold") : t("卖亏了", "At a loss")) + " " + m.e, 0];
      R.n += 1; R.wait = 1;
    },
    draw: function (g, R) {
      g.clear(DARK);
      g.rect(10, HUD + 2, 140, 98, PAPER); g.frame(10, HUD + 2, 140, 98, INK);
      var it = ITEMS[Math.min(R.n, ITEMS.length - 1)];
      g.rect(12, HUD + 4, 136, 28, MID);
      g.text(L(it), 16, HUD + 4, { color: INK });
      g.text(t("标价 {a} · 底价 {b}", "Ask {a} · min {b}", { a: it[2], b: it[3] }), 16, HUD + 18, { color: INK });
      var m = R.m;
      if (m && R.wait <= 0) {
        var s = m.k === 0 ? t("在吗？", "Still there?") : m.k === 1 ? t("{p} 行吗？", "{p}, OK?", { p: m.p }) : t("包邮吗？{p}", "{p} with free post?", { p: m.p });
        g.rect(16, HUD + 44, 10, 10, DARK); g.rect(28, HUD + 40, g.measure(s) + 8, 16, MID); g.text(s, 32, HUD + 42, { color: INK });
        g.rect(14, HUD + 92, Math.round(132 * clamp(R.pat / 3, 0, 1)), 3, DARK);
      }
      if (R.line) g.text(R.line[0], 80, HUD + 66, { align: "center", color: R.line[1] ? DARK : INK });
      keys(g, [t("A 成交", "A deal"), t("B 不卖", "B no")]);
    },
    end: function (R) {
      var ok = R.sold - R.lost;
      return out("flea", R, ok, [0, 2, 3], [t("卖了 {n} 件，到手 {m}", "{n} sold, {m} in hand", { n: R.sold, m: R.got }),
        [t("没卖掉几样，阳台上还堆着。", "Not much went. The balcony is still full.")],
        [t("阳台空出一块，又买了个架子。", "Room on the balcony. You bought a shelf.")],
        [t("都卖了，一分没让。还是亏了一半。", "All sold, not a yuan off. Still half a loss.")]]);
    }
  });

  /* ---------------- 网盘囤片: films fall into the drive like blocks; full, and it's another year of membership ---------------- */
  var CW = 6, CH = 8, CS = 10, GX = 50, GY = 28;
  var SHAPES = [[["短片", "Short"], [[0, 0], [1, 0]]], [["电影", "Film"], [[0, 0], [1, 0], [2, 0]]], [["原盘", "Blu-ray"], [[0, 0], [1, 0], [0, 1], [1, 1]]],
    [["剧集", "Series"], [[0, 0], [0, 1], [1, 1]]], [["合集", "Box set"], [[0, 0], [1, 0], [2, 0], [3, 0]]]];
  function turn(c) {
    var r = c.map(function (p) { return [p[1], -p[0]]; }), mx = 0, my = 0;
    r.forEach(function (p) { mx = Math.min(mx, p[0]); my = Math.min(my, p[1]); });
    return r.map(function (p) { return [p[0] - mx, p[1] - my]; });
  }
  function fits(R, c, x, y) {
    for (var i = 0; i < c.length; i++) {
      var a = x + c[i][0], b = y + c[i][1];
      if (a < 0 || a >= CW || b >= CH || (b >= 0 && R.g[b * CW + a])) return false;
    }
    return true;
  }
  function land(R, c, x) { var y = 0; if (!fits(R, c, x, 0)) return -1; while (fits(R, c, x, y + 1)) y++; return y; }
  /* where the bot would put this piece: the lowest spot that leaves the fewest gaps under it */
  function plan(R) {
    var best = null, c = R.c;
    for (var r = 0; r < 4; r++, c = turn(c)) for (var x = 0; x < CW; x++) {
      var y = land(R, c, x); if (y < 0) continue;
      var cost = 0;
      c.forEach(function (p) { cost -= y + p[1]; for (var b = y + p[1] + 1; b < CH && !R.g[b * CW + x + p[0]]; b++) cost += 3; });
      if (!best || cost < best.cost) best = { cost: cost, r: r, x: x };
    }
    return best;
  }
  function cloudNext(R) {
    R.s = pick(SHAPES); R.c = R.s[1]; R.r = 0; R.x = 2; R.y = 0; R.fall = 0;
    if (!fits(R, R.c, R.x, R.y)) { R.drives += 1; R.buy = 1.2; sfx("err"); R.g = []; }
    R.aim = plan(R);
  }
  ML.round("cloud", {
    time: 25, floor: INK,
    tip: function () {
      return [t("论坛有人分享资源，先转存再说。", "A shared drive on the forum. Save first."),
        t("← → 挪，↑ 转，↓ 放下。塞满就扩容。A 开始", "Left, right move; up turns; down drops. A to start")];
    },
    start: function (R) { R.g = []; R.saved = 0; R.drives = 0; R.buy = 0; cloudNext(R); },
    hud: function (R) { return t("网盘 · 存了 {n} 部", "Drive · {n} saved", { n: R.saved }); },
    update: function (R, dt) {
      if (R.buy > 0) { R.buy -= dt; R.want = null; if (R.buy <= 0) cloudNext(R); return; }
      var a = R.aim;
      R.want = !a ? "down" : R.r !== a.r ? "up" : R.x < a.x ? "right" : R.x > a.x ? "left" : "down";
      var k = null, p = game.pointer;
      ["left", "right", "up", "down", "a"].forEach(function (b) { if (game.pressed(b)) k = b; });
      if (!k && ML.worldTap()) k = p.x < GX ? "left" : p.x > GX + CW * CS ? "right" : p.y < GY + 40 ? "up" : "down";
      if (k === "left" || k === "right") { var nx = R.x + (k === "left" ? -1 : 1); if (fits(R, R.c, nx, R.y)) { R.x = nx; sfx("move"); } }
      else if (k === "up") { var c = turn(R.c); for (var s = 0; s < 3; s++) if (fits(R, c, R.x - s, R.y)) { R.c = c; R.x -= s; R.r = (R.r + 1) % 4; sfx("move"); break; } }
      R.fall += dt;
      if (k === "down" || k === "a") { while (fits(R, R.c, R.x, R.y + 1)) R.y++; R.fall = 1; }
      if (R.fall < 0.5) return;
      R.fall = 0;
      if (fits(R, R.c, R.x, R.y + 1)) { R.y++; return; }
      R.c.forEach(function (q) { R.g[(R.y + q[1]) * CW + R.x + q[0]] = R.saved % 3 + 1; });
      R.saved += 1; sfx("tap"); cloudNext(R);
    },
    draw: function (g, R) {
      g.clear(INK);
      g.rect(GX - 2, GY - 2, CW * CS + 4, CH * CS + 4, MID); g.rect(GX, GY, CW * CS, CH * CS, DARK);
      for (var i = 0; i < CW * CH; i++) if (R.g[i]) g.rect(GX + (i % CW) * CS, GY + Math.floor(i / CW) * CS, CS - 1, CS - 1, [0, PAPER, MID, PAPER][R.g[i]]);
      if (R.buy <= 0) R.c.forEach(function (q) { var x = GX + (R.x + q[0]) * CS, y = GY + (R.y + q[1]) * CS; g.rect(x, y, CS - 1, CS - 1, PAPER); g.frame(x, y, CS - 1, CS - 1, INK); });
      g.text(L(R.s[0]), 4, GY, { color: PAPER });
      g.text(t("看过 0", "Seen 0"), 156, GY, { align: "right", color: MID });
      /* under the drive, not over it: the empty grid is the joke */
      if (R.buy > 0) g.text(t("满了，续费扩容", "Full. Pay for more space."), 80, 113, { align: "center", color: PAPER });
      if (R.drives) g.text(t("续费 {n} 次", "Renewed {n}x", { n: R.drives }), 80, 128, { align: "center", color: MID });
    },
    end: function (R) {
      return out("cloud", R, R.saved, [0, 14, 22], [t("存了 {n} 部，续费 {d} 次", "{n} saved, {d} renewals", { n: R.saved, d: R.drives }),
        [t("看了个开头，睡着了。", "Watched an opening, fell asleep.")],
        [t("存满了，退休以后再看。", "Full. For when you retire.")],
        [t("整整齐齐，一部没看。会员自动续费。", "Packed neat, none watched. It renewed itself.")]]);
    }
  });

  /* ---------------- 阳台光伏: keep the panel facing the sun as it crosses; the payback comes out in a century ---------------- */
  var PX = 80, PY = 104;
  ML.round("solar", {
    time: 18, floor: DARK,
    tip: function () {
      return [t("阳台装了块光伏板，自己发电。", "A panel on the balcony. Your own power."),
        t("← → 转板子对着太阳。A 开始", "Left and right turn it to the sun. A to start")];
    },
    start: function (R) { R.pa = 90; R.e = 0; R.w = 0; R.cx = -30; R.cv = 14 + ML.rnd.next() * 10; },
    hud: function (R) { return t("阳台光伏 · {w}W", "Solar · {w} W", { w: Math.round(R.w * 300) }); },
    update: function (R, dt) {
      R.sa = 170 - 160 * clamp(R.t / 18, 0, 1);
      var d = R.pa > R.sa + 3 ? "right" : R.pa < R.sa - 3 ? "left" : null;
      R.want = d;
      var k = game.pressed("left") ? 3 : game.pressed("right") ? -3 : game.btn("left") ? 70 * dt : game.btn("right") ? -70 * dt : 0;
      if (!k && ML.worldTap(true)) k = game.pointer.x < PX ? 70 * dt : -70 * dt;
      R.pa = clamp(R.pa + k, 10, 170);
      var sr = R.sa * Math.PI / 180, sx = PX + Math.cos(sr) * 70;
      R.cx += R.cv * dt; if (R.cx > 190) { R.cx = -30; R.cv = 14 + ML.rnd.next() * 10; }
      var c = Math.cos((R.pa - R.sa) * Math.PI / 180);
      R.w = Math.max(0, c * c * c) * (Math.abs(R.cx - sx) < 16 ? 0.2 : 1);
      R.e += R.w * dt;
    },
    draw: function (g, R) {
      sky(g, PY + 6);
      var sr = (R.sa || 170) * Math.PI / 180, sx = Math.round(PX + Math.cos(sr) * 70), sy = Math.round(PY - Math.sin(sr) * 74);
      g.circle(sx, sy, 7, PAPER, true);
      if (R.w > 0.8) for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; g.rect(Math.round(sx + Math.cos(a) * 11), Math.round(sy + Math.sin(a) * 11), 2, 2, PAPER); }
      var cy = sy + 2;
      g.circle(Math.round(R.cx), cy, 8, MID, true); g.circle(Math.round(R.cx) + 9, cy + 2, 6, MID, true); g.circle(Math.round(R.cx) - 9, cy + 3, 5, MID, true);
      /* the balcony rail and the panel on its stand */
      g.rect(0, PY + 6, 160, 3, INK); for (var x = 4; x < 160; x += 10) g.rect(x, PY + 9, 2, 20, INK);
      g.rect(PX - 1, PY - 2, 3, 10, INK);
      var pr = R.pa * Math.PI / 180, ux = Math.sin(pr), uy = Math.cos(pr);
      for (var s = -16; s <= 16; s++) g.rect(Math.round(PX + ux * s) - 1, Math.round(PY - 2 + uy * s) - 1, 3, 3, s % 6 ? DARK : INK);
      g.rect(8, 124, 64, 6, INK); g.rect(9, 125, Math.round(62 * R.w), 4, PAPER);
    },
    end: function (R) {
      var eff = R.e / 18, n = Math.round(eff * 100), yrs = Math.round(2000 / (0.06 * 365 * Math.max(0.05, eff)));
      return out("solar", R, n, [0, 55, 75], [t("对得准 {n}%", "{n}% on the sun", { n: n }),
        [t("够手机充一半。回本要 {y} 年。", "Half a phone charge. Pays back in {y} years.", { y: yrs })],
        [t("电表倒转了一下。回本要 {y} 年。", "The meter ran back once. Pays back in {y} years.", { y: yrs })],
        [t("跟了太阳一天。回本要 {y} 年，划算。", "Followed the sun. Pays back in {y} years. A bargain.", { y: yrs })]]);
    }
  });
})();
