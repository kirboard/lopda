/* 中年修炼手册 / MidLife: the rest of life. The family group on the phone (messages, your three replies, red
   envelopes to grab within a second), the shelf of things the hobbies left behind, and the night you move up a
   tier. The group is warm: nobody in it is the joke, the joke is only how a family group goes. MIT License. */
(function () {
  /* ---------------- a group chat: the family's, or one of the others ---------------- */
  var G = null, C = null;
  /* ---------------- the chats: the family and three more groups ----------------
     Every group's message n is fixed by n alone (and the group), so the save keeps only counters. People keep
     talking: while you are home, in the hobbies or on the phone, a new message comes every few seconds. */
  var MATES = [["班长", "Monitor", "班", "Mo"], ["老王", "Lao Wang", "王", "W"], ["学委", "Study rep", "学", "S"], ["体委", "Sports rep", "体", "Sp"], ["文艺委员", "Arts rep", "文", "A"]];
  var ANGLERS = [["老李", "Old Li", "李", "L"], ["钓鱼佬", "Angler", "佬", "An"], ["渔具店", "Tackle shop", "店", "Sh"], ["阿强", "Qiang", "强", "Q"], ["大刘", "Big Liu", "刘", "Lu"]];
  var BLOCK = [["物业", "Management", "物", "Mg"], ["王姐", "Sister Wang", "姐", "Wa"], ["业委会", "Committee", "委", "C"], ["楼上", "Upstairs", "楼", "Up"], ["快递站", "Parcels", "递", "P"]];
  /* [who, zh, en, kind, art]: kind text unless named; art 0 flowers, 1 a fish, 2 a class photo */
  var POOLS = {
    mates: [[0, "毕业二十年聚会，下个月，要来的接龙", "Twenty-year reunion next month. Sign up below", "buy"], [1, "在吗？", "You there?"], [2, "谁还有毕业照？", "Anyone still have the class photo?"],
      [3, "毕业照", "Class photo", "pic", 2], [4, "班主任退休了，大家写几句话", "Our form teacher retired. Write a few lines"], [1, "改天聚聚", "Let's meet up some time"],
      [0, "帮孩子投个票，谢谢大家", "Please vote for my kid, thanks all", "link"], [3, "爬个山，膝盖疼", "Climbed a hill, knees hurt"], [2, "当年谁吃了我的方便面", "Who ate my instant noodles back then"],
      [4, "[强]", "[thumbs up]"], [1, "", "", "voice"], [0, "好久不见！", "Long time no see!"]],
    fish: [[1, "今天爆护", "Full net today", "pic", 1], [0, "空军了，明天再来", "Skunked. Tomorrow again"], [3, "周六水库走起？", "Reservoir on Saturday?"],
      [2, "新到一批竿子，群友价", "New rods in, group price", "link"], [4, "那个钓点被填了", "That spot got filled in"], [0, "老婆问鱼呢，我说放生了", "Wife asked where the fish is. Released, I said"],
      [3, "风太大，打道回府", "Too windy, heading home"], [1, "", "", "voice"], [4, "谁借我个抄网", "Anyone lend me a landing net"], [1, "大物！跑了", "A big one! Got away"]],
    block: [[0, "明天上午停水，请提前储水", "Water off tomorrow morning. Fill up first"], [0, "电梯维修，请走楼梯", "Lift under repair. Stairs please"],
      [1, "谁家的车堵消防通道了", "Whose car is blocking the fire lane"], [1, "请问楼上装修几点停", "Upstairs, when does the drilling stop"], [3, "马上就好", "Nearly done"],
      [4, "快递柜满了，放门卫了", "Lockers full, left at the gate"], [0, "物业费可以交了", "Management fees are due", "link"], [1, "小区桂花开了", "The osmanthus is out", "pic", 0],
      [2, "今晚有雨，记得收衣服", "Rain tonight, bring the washing in"], [1, "谁家狗在叫", "Whose dog is barking"]]
  };
  function cmsg(c, n) {
    var pool = POOLS[c], r = ML.seed(n * 7919 + c.length * 131 + 29), e = pool[Math.floor(r.next() * pool.length)];
    return { n: n, kind: e[3] || "text", who: e[0], zh: e[1], en: e[2], art: e[4] || 0, sec: 8 + Math.floor(r.next() * 50) };
  }
  ML.CHATS = [
    { id: "fam", name: ["一家人", "Family"], mark: ["家", "Fa"], kin: ML.KIN, msg: function (n) { return ML.msg(n); }, st: function () { return ML.S.group; } },
    { id: "mates", name: ["老同学", "Classmates"], mark: ["同", "Cl"], kin: MATES, msg: function (n) { return cmsg("mates", n); }, st: function () { return ML.S.chats.mates; } },
    { id: "fish", name: ["钓友群", "Anglers"], mark: ["钓", "An"], kin: ANGLERS, msg: function (n) { return cmsg("fish", n); }, st: function () { return ML.S.chats.fish; } },
    { id: "block", name: ["业主群", "Residents"], mark: ["业", "Re"], kin: BLOCK, msg: function (n) { return cmsg("block", n); }, st: function () { return ML.S.chats.block; } }
  ];
  function chatOf(id) { for (var i = 0; i < ML.CHATS.length; i++) if (ML.CHATS[i].id === id) return ML.CHATS[i]; return ML.CHATS[0]; }
  ML.unreadOf = function (c) { if (c.id === "fam") return ML.unread(); var s = c.st(); return s.n - s.read; };
  ML.unreadAll = function () { var n = 0; ML.CHATS.forEach(function (c) { n += ML.unreadOf(c); }); return n; };
  /* someone says something: the family most often */
  var liveT = 3;
  var lr = null;
  ML.live = function (dt) {
    if (!ML.S || ML.quiet) return;   /* ML.quiet: the tests hold the chats still */
    liveT -= dt;
    if (liveT > 0) return;
    lr = lr || ML.seed(ML.S.day * 7919 + 13);   /* its own dice, so the chatter never shifts a round's */
    liveT = 3.5 + lr.next() * 5;
    var x = lr.next(), c = ML.CHATS[x < 0.4 ? 0 : x < 0.6 ? 1 : x < 0.8 ? 2 : 3], s = c.st();
    s.n = Math.min(99999, s.n + 1);
    if (G && G.open && G.c === c) { s.read = s.n; if (c.id === "fam" && ML.msg(s.n - 1).kind === "env" && G.grab == null) { G.grab = s.n - 1; G.gt = 0; } if (G.back) G.back += 1; sfx("tick"); }
    ML.save();
  };
  function lastLine(c) {
    var s = c.st(); if (!s.n) return "";
    var m = c.msg(s.n - 1), who = c.kin[m.who], w = t(who[0], who[1]) + t("：", ": ");
    if (m.kind === "pic") return w + t("[图片]", "[photo]");
    if (m.kind === "voice") return w + t("[语音]", "[voice]");
    if (m.kind === "env") return w + t("[红包]", "[envelope]");
    return w + (m.kind === "link" ? t("[链接] ", "[link] ") : m.kind === "buy" ? t("[接龙] ", "[sign-up] ") : "") + t(m.zh, m.en);
  }
  function cut(g, s, w) { if (g.measure(s) <= w) return s; while (s.length && g.measure(s + "…") > w) s = s.slice(0, -1); return s + "…"; }
  ML.cut = cut;
  var CL = { sel: 0 };
  function chatBox(i) { return { x: 0, y: HUD + 1 + i * 28, w: 160, h: 27 }; }
  game.scene("chats", { name: "chats",
    enter: function () { if (G) G.open = false; ML.bands = null; ML.floor = INK; ML.leave(function () { game.go("home"); }); },
    update: function (dt) {
      ML.live(dt);
      var d = game.dir();
      if (d.y) { CL.sel = clamp(CL.sel + d.y, 0, ML.CHATS.length - 1); sfx("move"); }
      if (game.pressed("a")) { sfx("ok"); game.go("group", { c: ML.CHATS[CL.sel].id }); return; }
      if (game.pressed("b")) { sfx("tap"); game.go("home"); return; }
      if (ML.worldTap()) {
        var p = game.pointer;
        for (var i = 0; i < ML.CHATS.length; i++) if (ML.inBox(p, chatBox(i))) { CL.sel = i; sfx("ok"); game.go("group", { c: ML.CHATS[i].id }); return; }
        if (p.y < HUD) { sfx("tap"); game.go("home"); }
      }
    },
    draw: function (g) {
      var all = ML.unreadAll();
      g.clear(MID);
      ML.hud(g, t("聊天", "Chats"), all ? t("{n} 条未读", "{n} unread", { n: all > 99 ? "99+" : all }) : "");
      ML.CHATS.forEach(function (c, i) {
        var b = chatBox(i), on = i === CL.sel, un = ML.unreadOf(c), muted = c.id === "fam" && ML.S.gend === "mute";
        g.rect(b.x, b.y, b.w, b.h, on ? PAPER : MID);
        g.rect(0, b.y + b.h, 160, 1, DARK);
        if (on) g.frame(b.x, b.y, b.w, b.h, INK);
        g.rect(4, b.y + 3, 21, 21, INK);
        g.text(t(c.mark[0], c.mark[1]), 15, b.y + 7, { align: "center", color: PAPER });
        g.text(t("{n}（{k}）", "{n} ({k})", { n: t(c.name[0], c.name[1]), k: c.kin.length + 1 }), 30, b.y + 1, { color: INK });
        g.text(cut(g, lastLine(c), 126), 30, b.y + 14, { color: DARK });
        if (muted) g.text(t("免打扰", "muted"), 156, b.y + 2, { align: "right", color: DARK });
        else if (un) ML.badge(g, 157, b.y + 3, un);
      });
      g.rect(0, 128, 160, 16, DARK);
      g.text(ML.S.gend ? t("群里一直有人说话", "The groups talk on") : t("回个“收到”，大家就放心了", "Say \"got it\" and all is well"), 80, 129, { align: "center", color: PAPER });
    }
  });

  var TOP = HUD + 1, BOTTOM = 113, WRAP = 112;
  function amount(i) { var r = ML.seed(i * 31 + 7).next(); return r < 0.78 ? 0.01 : r < 0.95 ? 0.88 : 6.66; }
  function money(v) { return v.toFixed(2); }
  function total() { var e = ML.S.group.env, s = 0; for (var k in e) if (e[k] > 0) s += e[k]; return s; }
  /* what is on screen, oldest first: the messages and your replies after the ones they answered */
  function timeline() {
    var gp = C.st(), out = [], from = Math.max(0, gp.n - 30);
    gp.mine.forEach(function (m) { if (m.at <= from) out.push({ mine: true, k: m.k }); });
    for (var i = from; i < gp.n; i++) {
      out.push(C.msg(i));
      gp.mine.forEach(function (m) { if (m.at === i + 1) out.push({ mine: true, k: m.k }); });
    }
    return out.slice(-36);
  }
  function lastIsMine() { var tl = timeline(); return tl.length && tl[tl.length - 1].mine; }
  /* each item's rows, measured once per draw */
  function rows(g, m) {
    if (m.mine) return { h: 15, lines: [t(ML.REPLIES[m.k][0], ML.REPLIES[m.k][1])] };
    var r = body(g, m); r.h += NAME; return r;
  }
  /* as in any group chat, the sender's full name sits over the bubble: "大" alone could be anyone */
  var NAME = 11;
  function body(g, m) {
    var who = C.kin[m.who];
    if (m.kind === "pic") return { h: 34, lines: [t(m.zh, m.en)] };
    if (m.kind === "voice") return { h: 15, lines: [t("[语音] {s} 秒", "[voice] {s} s", { s: m.sec })] };
    if (m.kind === "env") return { h: 26, lines: [t(m.zh, m.en)] };
    var text = m.kind === "buy" ? t("[接龙] ", "[sign-up] ") + t(m.zh, m.en) : t(m.zh, m.en);
    var ls = g.wrap(text, WRAP);
    if (m.kind === "article") ls.push(t("[文章] 来自{w}", "[article] from {w}", { w: t(who[0], who[1]) }));
    if (m.kind === "link") ls.push(t("[链接] 点开看看", "[link] tap to open"));
    return { h: ls.length * 12 + 4, lines: ls };
  }
  function avatar(g, x, y, ch) { g.rect(x, y, 13, 13, INK); g.text(ch, x + 7, y, { align: "center", color: PAPER }); }
  function drawItem(g, m, r, y) {
    if (m.mine) {
      var w = g.measure(r.lines[0]) + 8;
      avatar(g, 146, y, t("我", "Me"));
      g.rect(142 - w, y, w, 13, PAPER); g.frame(142 - w, y, w, 13, INK);
      g.text(r.lines[0], 142 - w / 2, y + 1, { align: "center", color: INK });
      return;
    }
    var who = C.kin[m.who];
    avatar(g, 2, y, t(who[2], who[3]));
    g.text(t(who[0], who[1]), 18, y - 1, { color: INK });
    y += NAME;
    var x = 18;
    if (m.kind === "pic") {
      /* a picture and its words: a big flower, a fish held up, or a class photo */
      g.rect(x, y, 66, 32, PAPER); g.frame(x, y, 66, 32, INK);
      if (m.art === 1) {
        ML.disc(g, x + 15, y + 15, 11, 5, MID); g.circle(x + 7, y + 14, 1, INK, true);
        g.rect(x + 26, y + 11, 3, 9, MID); g.rect(x + 13, y + 19, 4, 6, DARK); g.rect(x + 12, y + 24, 6, 6, DARK);
      } else if (m.art === 2) {
        for (var q = 0; q < 8; q++) { var hx = x + 5 + (q % 4) * 8 + (q > 3 ? 4 : 0), hy = y + (q > 3 ? 15 : 7); g.circle(hx, hy, 3, DARK, true); g.rect(hx - 3, hy + 3, 7, 6, MID); }
        g.rect(x + 2, y + 27, 36, 2, DARK);
      } else {
        for (var p = 0; p < 6; p++) { var a = p / 6 * Math.PI * 2; ML.disc(g, x + 14 + Math.cos(a) * 6, y + 13 + Math.sin(a) * 6, 4, 4, MID); }
        g.circle(x + 14, y + 13, 3, DARK, true);
        g.rect(x + 13, y + 20, 1, 10, DARK);
      }
      g.text(r.lines[0], x + 45, y + 10, { align: "center", color: INK });
      return;
    }
    if (m.kind === "env") {
      var st = ML.S.group.env[m.n], note = st > 0 ? t("已领 {v} 元", "got {v}", { v: money(st) }) : st === -1 ? t("已领完", "all gone") : t("红包", "Red envelope");
      g.rect(x, y, 84, 24, DARK); g.frame(x, y, 84, 24, INK);
      g.rect(x + 4, y + 4, 10, 14, MID); g.circle(x + 9, y + 10, 2, PAPER, true);
      g.text(r.lines[0], x + 18, y + 1, { color: PAPER });
      g.text(note, x + 18, y + 12, { color: st == null ? PAPER : MID });
      return;
    }
    var bw = 0;
    r.lines.forEach(function (l) { bw = Math.max(bw, g.measure(l)); });
    bw += 8;
    g.rect(x, y, bw, r.h - 2 - NAME, PAPER); g.frame(x, y, bw, r.h - 2 - NAME, INK);
    r.lines.forEach(function (l, i) {
      var last = m.kind === "article" && i === r.lines.length - 1;
      g.text(l, x + 4, y + 1 + i * 12, { color: last ? DARK : INK });
    });
    if (m.kind === "voice") for (var k = 0; k < 3; k++) g.rect(x + bw - 6 - k * 3, y + 6 - k, 1, 2 + k * 2, DARK);
  }
  function leaveGroup() { G.open = false; game.go("chats"); }   /* G stays for the fade out */
  game.scene("group", { name: "group",
    enter: function (a) {
      C = chatOf(a && a.c);
      var gp = C.st(), newest = -1;
      G = { open: true, c: C, back: 0, pick: 0, grab: null, gt: 0, said: null, sayT: 0 };
      /* a red envelope among the unread: the newest one is yours to grab; the older ones went while you were busy */
      if (C.id === "fam") for (var i = gp.read; i < gp.n; i++) if (ML.msg(i).kind === "env" && gp.env[i] == null) { if (newest >= 0) gp.env[newest] = -1; newest = i; }
      if (newest >= 0) G.grab = newest;
      gp.read = gp.n;
      ML.save();
      ML.bands = null; ML.floor = INK;
      ML.leave(leaveGroup);
    },
    update: function (dt) {
      ML.fxUpdate(dt); ML.live(dt);
      G.sayT -= dt;
      if (G.grab != null) {
        G.gt += dt;
        var open = G.gt > 0.5, late = G.gt > 1.5;
        if (open && (game.pressed("a") || ML.worldTap())) {
          var v = amount(G.grab); ML.S.group.env[G.grab] = v; ML.save();
          G.said = t("抢到 {v} 元", "Got {v}", { v: money(v) }); G.sayT = 1.4; G.grab = null;
          sfx(v > 0.01 ? "coin" : "tick"); ML.burst(80, 70, 10, PAPER, 50);
          return;
        }
        if (late) { ML.S.group.env[G.grab] = -1; ML.save(); G.said = t("手慢了，已领完", "Too slow: all gone"); G.sayT = 1.4; G.grab = null; sfx("miss"); }
        return;
      }
      var d = game.dir();
      if (d.x) { G.pick = (G.pick + d.x + 3) % 3; sfx("move"); }
      if (d.y) { G.back = clamp(G.back - d.y, 0, Math.max(0, timeline().length - 1)); sfx("move"); }
      if (game.pressed("b")) { sfx("tap"); leaveGroup(); return; }
      var send = game.pressed("a") ? G.pick : -1;
      if (ML.worldTap()) {
        var p = game.pointer;
        if (p.y >= 116) { var k = clamp(Math.floor((p.x - 4) / 52), 0, 2); if (k === G.pick) send = k; else { G.pick = k; sfx("move"); } }
        else if (p.y < HUD) { sfx("tap"); leaveGroup(); return; }
      }
      if (send >= 0) {
        if (lastIsMine()) { sfx("err"); return; }
        var gp = C.st();
        gp.mine.push({ at: gp.n, k: send }); if (gp.mine.length > 30) gp.mine.shift();
        G.back = 0; ML.save(); sfx("ok");
      }
    },
    draw: function (g) {
      var tl = timeline(), y = BOTTOM, end = tl.length - G.back;
      g.clear(MID);
      g.clip(0, TOP, 160, BOTTOM - TOP);
      for (var i = end - 1; i >= 0 && y > TOP; i--) { var r = rows(g, tl[i]); y -= r.h + 2; drawItem(g, tl[i], r, y); }
      g.clip();
      if (!tl.length) g.text(t("群里很安静", "The group is quiet"), 80, 60, { align: "center", color: DARK });
      ML.hud(g, t("{n}（{k}）", "{n} ({k})", { n: t(C.name[0], C.name[1]), k: C.kin.length + 1 }), C.id === "fam" && total() > 0 ? t("红包 {v} 元", "Envelopes {v}", { v: money(total()) }) : "");
      /* the reply bar: three buttons, the only three you need */
      g.rect(0, BOTTOM + 1, 160, 31, INK);
      var shut = lastIsMine();
      for (var k = 0; k < 3; k++) {
        var x = 4 + k * 52, on = k === G.pick && !shut;
        g.rect(x, 118, 48, 18, shut ? DARK : on ? PAPER : MID);
        if (on) g.frame(x - 1, 117, 50, 20, PAPER);
        g.text(t(ML.REPLIES[k][0], ML.REPLIES[k][1]), x + 24, 121, { align: "center", color: shut ? MID : INK });
      }
      if (G.back) {
        /* a dark tab over the last bubble, so the hint and the message under it don't mix */
        var hb = t("↓ 还有新消息", "newer below"), hw = g.measure(hb) + 8;
        g.rect(80 - hw / 2, BOTTOM - 14, hw, 14, INK);
        g.text(hb, 80, BOTTOM - 13, { align: "center", color: PAPER });
      }
      if (G.grab != null) {
        var on2 = G.gt > 0.5;
        g.window(40, 34, 80, 70);
        g.rect(43, 37, 74, 64, DARK);
        var m = ML.msg(G.grab), who = ML.KIN[m.who];
        g.text(t("{w}发了红包", "From {w}", { w: t(who[0], who[1]) }), 80, 40, { align: "center", color: PAPER });
        g.circle(80, 74, on2 ? 13 : 11, on2 && Math.floor(G.gt * 8) % 2 ? PAPER : MID, true);
        g.circle(80, 74, on2 ? 13 : 11, INK);
        g.text(t("抢", "Grab"), 80, 68, { align: "center", color: INK });
        if (on2) g.rect(46, 96, Math.round(68 * clamp(1.5 - G.gt, 0, 1)), 2, PAPER);
      }
      ML.fxDraw(g);
      if (G.sayT > 0 && G.said) { g.window(30, 56, 100, 22); g.text(G.said, 80, 61, { align: "center", color: INK }); }
    }
  });

  /* ---------------- the shelf ---------------- */
  var shelfFrom = "home";
  game.scene("shelf", { name: "shelf",
    enter: function (a) { shelfFrom = (a && a.from) || "home"; ML.bands = null; ML.floor = DARK; ML.leave(function () { game.go(shelfFrom); }); },
    update: function () { if (game.pressed("b") || game.ok()) { sfx("tap"); game.go(shelfFrom); } },
    draw: function (g) {
      var S = ML.S;
      var books = S.tier >= 2;   /* from 熟练 on the shelf has grown into a bookcase, the gaps filled with books bought and not read */
      g.clear(MID);
      g.dither(0, HUD, 160, 130, DARK, 1);
      if (books) { g.rect(2, HUD + 4, 156, 92, INK); g.rect(4, HUD + 6, 152, 88, DARK); g.dither(4, HUD + 6, 152, 88, INK, 1); }
      ML.hud(g, books ? t("书柜", "The bookcase") : t("藏品架", "The shelf"), t("{n} 件", "{n} things", { n: S.shelf.length }));
      for (var row = 0; row < 3; row++) {
        var py = 40 + row * 30;
        g.rect(4, py, 152, 3, DARK); g.rect(4, py + 3, 152, 1, INK);
        if (!books) { g.rect(6, py + 4, 2, 4, INK); g.rect(152, py + 4, 2, 4, INK); }
        for (var i = 0; i < 7; i++) {   /* seven 20 x 20 things a board, 21 shown; the rest are behind them */
          var id = S.shelf[row * 7 + i];
          if (id) g.sprite(ML.ICON[id], 7 + i * 21, py - 20);
          else if (books) for (var b = 0; b < 5; b++) {
            var bh = 13 + ((row * 7 + i) * 7 + b * 3) % 6, tone = [PAPER, MID, PAPER, DARK][((row * 7 + i) + b) % 4];
            g.rect(7 + i * 21 + b * 4, py - bh, 3, bh, tone); g.rect(7 + i * 21 + b * 4, py - bh + 3, 3, 1, INK);
          }
        }
      }
      var note = books && S.shelf.length ? t("空的地方摆满了书，都是买来还没看的。", "Books fill the gaps: bought, not yet read.")
        : S.shelf.length ? t("每样都是一个爱好练满三星留下的。", "Each one is a hobby played to three stars.")
        : t("还空着。哪个爱好练满三星，就摆一件上来。", "Empty. A hobby at three stars puts something here.");
      ML.tip(g, [note], 112);
    }
  });

  /* ---------------- moving up: the night ends with a page about it ---------------- */
  var RISE = [
    { title: ["体检报告", "Check-up report"], rows: [["血脂", "偏高", "Lipids", "high"], ["尿酸", "偏高", "Uric acid", "high"], ["颈椎", "变直", "Neck", "stiff"]],
      say: ["医生说：多运动，少熬夜。", "The doctor says: move more, sleep earlier."] },
    { title: ["饭桌上", "At dinner"], say: ["你开始给年轻人讲道理。讲到一半，忍住了。", "You start giving the young ones advice. Halfway through, you stop yourself."] },
    { title: ["第三双跑鞋", "A third pair"], say: ["你买了第三双跑鞋，比前两双都贵。", "You buy a third pair of running shoes, dearer than the first two."] },
    { title: ["一把椅子", "One chair"], say: ["藏品架几乎空了。屋里一把椅子，一杯茶。", "The shelf is nearly bare. A chair, a cup of tea."] }
  ];
  var RS = null;
  game.scene("rise", { name: "rise",
    enter: function (a) { RS = { from: a.from, page: 0, t: 0 }; ML.bands = null; ML.floor = INK; ML.leave(function () { game.go("morning"); }); sfx("page"); },
    update: function (dt) {
      RS.t += dt;
      if (RS.t > 0.5 && game.ok()) {
        if (RS.page === 0) { RS.page = 1; RS.t = 0; sfx("star"); ML.burst(80, 50, 16, PAPER, 60); }
        else { sfx("tap"); game.go("morning"); }
      }
      ML.fxUpdate(dt);
    },
    draw: function (g) {
      var r = RISE[RS.from] || RISE[0], to = RS.from + 1;
      g.clear(INK);
      if (RS.page === 0) {
        g.rect(20, 12, 120, 112, PAPER); g.frame(19, 11, 122, 114, DARK);
        g.text(t(r.title[0], r.title[1]), 80, 16, { align: "center", color: INK });
        g.rect(26, 30, 108, 1, MID);
        var y = 36;
        (r.rows || []).forEach(function (row) {
          g.text(t(row[0], row[2]), 28, y, { color: DARK });
          g.text(t(row[1], row[3]) + " ▲", 132, y, { color: INK, align: "right" });
          y += 13;
        });
        if (r.rows) { g.rect(26, y + 1, 108, 1, MID); y += 6; }
        g.wrap(t(r.say[0], r.say[1]), 104).forEach(function (l) { g.text(l, 80, y, { align: "center", color: INK }); y += 13; });
      } else {
        var all = ML.inTier(to), names = all.slice(0, 4).map(ML.name).join(t("、", ", "));
        g.text(t("你升到了", "You are now"), 80, 22, { align: "center", color: MID });
        g.text(t(ML.TIERS[to][0], ML.TIERS[to][1]), 80, 38, { align: "center", color: PAPER });
        ML.drawStars(g, 71, 56, 3, true);
        var yy = 70;
        g.wrap(t("{n} 个新爱好：{l}……挑 {k} 个修出一颗星，就能再往上。", "{n} new hobbies: {l}... Star any {k} of them to rise again.", { n: all.length, l: names, k: ML.NEED }), 132).forEach(function (l) { g.text(l, 80, yy, { align: "center", color: PAPER }); yy += 13; });
        ML.fxDraw(g);
      }
      if (RS.t > 0.6 && Math.floor(RS.t * 2) % 2 === 0) g.text(t("A 继续", "A: next"), 80, 130, { align: "center", color: MID });
    }
  });
})();
