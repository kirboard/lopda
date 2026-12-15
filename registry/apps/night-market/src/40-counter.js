/* 地板夜市 / Night Market: 兑奖摊, the prize counter, and the shelf at home. Twelve prizes, from a paper pinwheel to
   the big bear; four of them help at a stall and the lucky cat brings a coin more each night. The capsule
   machine takes tickets (only tickets, earned in the game; nothing here is ever bought) and drops one of eight
   little night-market snacks; a double gives half its tickets back. MIT License. */
NM.PRIZES = [
  { id: "pinwheel", spr: "pinwheel", zh: "纸风车", en: "Pinwheel", price: 30, dzh: "迎着风会转", den: "Spins in the wind" },
  { id: "rattle", spr: "rattle", zh: "拨浪鼓", en: "Rattle drum", price: 40, dzh: "咚咚咚", den: "Dum dum dum" },
  { id: "top", spr: "top", zh: "陀螺", en: "Spinning top", price: 50, dzh: "抽一下转半天", den: "One whip, a long spin" },
  { id: "bracelet", spr: "bracelet", zh: "塑料手镯", en: "Bangle", price: 60, dzh: "套圈每局多 1 个圈", den: "Ring toss: +1 ring", perk: 1 },
  { id: "poi", spr: "poi", zh: "厚纸网", en: "Thick scoop", price: 70, dzh: "捞鱼的纸更耐泡", den: "Goldfish: paper lasts longer", perk: 1 },
  { id: "wrist", spr: "wrist", zh: "护腕", en: "Wrist band", price: 80, dzh: "打气球手更稳", den: "Balloons: steadier aim", perk: 1 },
  { id: "bell", spr: "bell", zh: "小铃铛", en: "Little bell", price: 90, dzh: "弹珠每局多 1 颗", den: "Marbles: +1 marble", perk: 1 },
  { id: "tinfrog", spr: "tinfrog", zh: "铁皮青蛙", en: "Tin frog", price: 100, dzh: "上了弦会跳", den: "Wind it, it hops" },
  { id: "scope", spr: "scope", zh: "万花筒", en: "Kaleidoscope", price: 120, dzh: "转一转，花不一样", den: "Turn it, new flowers" },
  { id: "cat", spr: "luckycat", zh: "招财猫", en: "Lucky cat", price: 200, dzh: "每晚多 1 个币", den: "+1 coin every night", perk: 1 },
  { id: "tiger", spr: "tiger", zh: "布老虎", en: "Cloth tiger", price: 250, dzh: "老虎头，镇宅", den: "Guards the house" },
  { id: "bear", spr: "bear", zh: "大熊", en: "Big bear", price: 400, dzh: "摊上最大的奖", den: "The biggest prize" }
];
NM.CAPS = [
  { id: "c_haws", zh: "糖葫芦", en: "Candied haws" },
  { id: "c_skewer", zh: "烤串", en: "Skewers" },
  { id: "c_tofu", zh: "臭豆腐", en: "Stinky tofu" },
  { id: "c_candyfloss", zh: "棉花糖", en: "Candyfloss" },
  { id: "c_yam", zh: "烤红薯", en: "Roast sweet potato" },
  { id: "c_pancake", zh: "煎饼", en: "Pancake roll" },
  { id: "c_chicken", zh: "炸鸡排", en: "Fried chicken" },
  { id: "c_jelly", zh: "凉粉", en: "Grass jelly" }
];
NM.capPrice = function () { return NM.ev("capsale") ? 15 : 20; };

(function () {
  var A = NM.ART;
  var CW = 37, CH = 26, GX = 6, GY = 17;
  function cell(i) { return { x: GX + (i % 4) * CW, y: GY + Math.floor(i / 4) * CH }; }
  /* the bottom row: eight capsules on the shelf at home, the capsule machine at the counter. At home, down from the
     capsules turns to a second page: the claw machine's six soft toys, three by two (selections 20 to 25). */
  var PW = 50, PH = 46, PX = 5, PY = 18;
  function rowOf(sel, view) {
    if (sel >= 20) return { r: 4 + Math.floor((sel - 20) / 3), c: (sel - 20) % 3, n: 3 };
    if (sel < 12) return { r: Math.floor(sel / 4), c: sel % 4, n: 4 };
    return view ? { r: 3, c: sel - 12, n: 8 } : { r: 3, c: 0, n: 1 };
  }
  function idxOf(r, c, view) { return r >= 4 ? 20 + (r - 4) * 3 + c : r < 3 ? r * 4 + c : 12 + (view ? c : 0); }
  NM.shelfNav = function (sel, dx, dy, view) {
    var p = rowOf(sel, view);
    if (dx) return idxOf(p.r, clamp(p.c + dx, 0, p.n - 1), view);
    var r = clamp(p.r + dy, 0, view ? 5 : 3), n = r < 3 ? 4 : r === 3 ? (view ? 8 : 1) : 3;
    return idxOf(r, Math.min(n - 1, Math.floor((p.c + 0.5) / p.n * n)), view);
  };
  NM.shelfHit = function (x, y, view, sel) {
    if (view && sel >= 20) {
      if (y < PY) return 12;   /* back up to the capsules */
      if (y >= PY && y < PY + PH * 2 && x >= PX && x < PX + PW * 3) return 20 + Math.floor((y - PY) / PH) * 3 + Math.floor((x - PX) / PW);
      return -1;
    }
    if (view && y >= 114 && y < 117) return 20;
    if (y >= GY && y < GY + CH * 3 && x >= GX && x < GX + CW * 4) return Math.floor((y - GY) / CH) * 4 + Math.floor((x - GX) / CW);
    if (y >= 96 && y < 114) return view ? 12 + clamp(Math.floor((x - 6) / 19), 0, 7) : 12;
    return -1;
  };
  /* the second page at home: the soft toys from the claw machine */
  function plushPage(g, sel) {
    var S = NM.S;
    g.rect(0, HUD, 160, 144 - HUD, INK);
    g.rect(76, HUD + 3, 9, 1, MID); g.rect(77, HUD + 2, 7, 1, MID); g.rect(79, HUD + 1, 3, 1, MID);   /* up: back to the first page */
    for (var r = 0; r < 2; r++) { g.rect(2, PY + r * PH + PH - 5, 156, 2, DARK); g.rect(2, PY + r * PH + PH - 3, 156, 1, INK); }
    for (var i = 0; i < NM.PLUSH.length; i++) {
      var P = NM.PLUSH[i], cx = PX + (i % 3) * PW + PW / 2, by = PY + Math.floor(i / 3) * PH + PH - 5, n = S.plush[P.id] || 0;
      if (n) NM.spriteScaled(g, A[P.id], cx, by, 3); else NM.spriteScaled(g, A[P.id], cx, by, 3, { color: DARK });
      if (n > 1) g.text("x" + n, cx + 22, by - 10, { align: "right", color: MID });
    }
    if (Math.floor(game.time * 3) % 3) g.frame(PX + ((sel - 20) % 3) * PW, PY + Math.floor((sel - 20) / 3) * PH, PW - 1, PH - 4, PAPER);
    g.rect(0, 116, 160, 28, DARK); g.rect(0, 116, 160, 1, MID);
    var C = NM.PLUSH[sel - 20], have = S.plush[C.id] || 0, got = 0;
    for (var q = 0; q < NM.PLUSH.length; q++) if (S.plush[NM.PLUSH[q].id]) got++;
    g.text(have ? T(C) : "?", 4, 117, { color: PAPER });
    g.text(have ? t("抓到过 {n} 次", "Won {n} times", { n: have }) : t("抓娃娃机里有", "In the claw machine"), 4, 130, { color: MID });
    g.text(t("娃娃 {n}/6", "Toys {n}/6", { n: got }), 156, 130, { align: "right", color: MID });
  }
  NM.drawShelf = function (g, sel, view) {
    var S = NM.S;
    if (view && sel >= 20) { plushPage(g, sel); return; }
    g.rect(0, HUD, 160, 144 - HUD, INK);
    for (var r = 0; r < 3; r++) { g.rect(2, GY + r * CH + CH - 4, 156, 2, DARK); g.rect(2, GY + r * CH + CH - 2, 156, 1, INK); }
    for (var i = 0; i < 12; i++) {
      var P = NM.PRIZES[i], c = cell(i), own = !!S.owned[P.id];
      var x = c.x + 10, y = c.y + 4;
      if (own || !view) g.sprite(A[P.spr], x, y);
      else NM.spriteScaled(g, A[P.spr], x + 8, y + 16, 1, { color: DARK });
      if (!view && !own) {
        var tag = String(P.price), afford = S.tix >= P.price;
        g.rect(c.x + 1, c.y + 1, tag.length * 6 + 3, 9, afford ? PAPER : DARK);
        g.text(tag, c.x + 3, c.y, { color: afford ? INK : MID });
      }
      if (!view && own) { g.rect(c.x + 1, c.y + 2, 3, 1, PAPER); g.rect(c.x + 3, c.y + 3, 1, 2, PAPER); }
      if (P.perk && own && view) g.rect(c.x + 30, c.y + 2, 2, 2, PAPER);
    }
    /* the bottom row */
    g.rect(2, 96, 156, 18, DARK);
    if (view) {
      for (var k = 0; k < 8; k++) {
        var C = NM.CAPS[k], have = S.caps[C.id] || 0, kx = 8 + k * 19;
        if (have) g.sprite(A[C.id], kx, 99); else NM.spriteScaled(g, A[C.id], kx + 6, 111, 1, { color: INK });
      }
    } else {
      NM.disc(g, 14, 104, 7, 7, MID); NM.disc(g, 14, 104, 5, 5, PAPER);
      for (var cc = 0; cc < 4; cc++) NM.disc(g, 11 + (cc % 2) * 5, 102 + Math.floor(cc / 2) * 4, 1.5, 1.5, cc % 2 ? DARK : MID);
      g.text(t("扭蛋机 {p} 票", "Capsules {p}", { p: NM.capPrice() }), 26, 98, { color: PAPER });
      var got = 0; for (var q = 0; q < 8; q++) if (S.caps[NM.CAPS[q].id]) got++;
      g.text(got + "/8", 154, 98, { align: "right", color: MID });
    }
    /* the cursor */
    var cur;
    if (sel < 12) { var cs = cell(sel); cur = { x: cs.x, y: cs.y, w: CW - 1, h: CH - 3 }; }
    else cur = view ? { x: 6 + (sel - 12) * 19, y: 97, w: 18, h: 16 } : { x: 3, y: 97, w: 154, h: 16 };
    if (Math.floor(game.time * 3) % 3) g.frame(cur.x, cur.y, cur.w, cur.h, PAPER);
    /* what the cursor is on */
    g.rect(0, 116, 160, 28, DARK); g.rect(0, 116, 160, 1, MID);
    var name, line;
    if (sel < 12) {
      var Pp = NM.PRIZES[sel], owned = !!S.owned[Pp.id];
      if (view && !owned) { name = "?"; line = t("{p} 票可以换", "{p} tickets at the counter", { p: Pp.price }); }
      else { name = T(Pp); line = Pp.dzh ? T({ zh: Pp.dzh, en: Pp.den }) : ""; }
      if (!view) name += owned ? t("  已换", "  got it") : "  " + t("{p} 票", "{p} tix", { p: Pp.price });
    } else if (view) {
      var Cc = NM.CAPS[sel - 12], n = S.caps[Cc.id] || 0;
      name = n ? T(Cc) : "?"; line = n ? t("扭到过 {n} 次", "Got {n} times", { n: n }) : t("扭蛋机里有", "In the capsule machine");
    } else { name = t("扭蛋机", "Capsule machine"); line = t("一次 {p} 票，重复的退一半", "{p} each, doubles: half back", { p: NM.capPrice() }); }
    g.text(name, 4, 117, { color: PAPER });
    g.text(line, 4, 130, { color: MID });
    if (view) g.text(t("▼ 娃娃", "▼ Toys"), 156, 130, { align: "right", color: MID });   /* down past the capsules: the soft toys' page */
  };

  /* ---------------- the counter ---------------- */
  var sel = 0, anim = null;
  async function buy(i) {
    var S = NM.S, P = NM.PRIZES[i];
    NM.busy = true;
    if (S.owned[P.id]) { await game.say(T(P) + t("：已经是你的了。", ": already yours.")); NM.busy = false; return; }
    if (S.tix < P.price) {
      sfx("nope");
      await game.say(t("{n} 要 {p} 票，还差 {d} 票。", "The {n} costs {p}. {d} more to go.", { n: T(P), p: P.price, d: P.price - S.tix }));
      NM.busy = false; return;
    }
    var c = await game.choose([t("换", "Swap"), t("再想想", "Not yet")], { title: t("用 {p} 票换{n}？", "Swap {p} tickets for the {n}?", { p: P.price, n: T(P) }), cancel: true });
    if (c === 0) {
      S.tix -= P.price; S.owned[P.id] = 1; S.prizes += 1; NM.save();
      sfx("ringed"); game.flash(0.08);
      var cc = cell(i); NM.burst(cc.x + 18, cc.y + 12, 14, PAPER, 60);
      var lines = [t("换到了{n}！", "The {n} is yours!", { n: T(P) })];
      if (P.perk) lines.push(t("从下一局起：{d}。", "From the next round: {d}.", { d: T({ zh: P.dzh, en: P.den }) }));
      if (P.id === "cat") lines.push(t("下一晚开始多发 1 个币。", "From next night, one more coin."));
      var all = NM.PRIZES.every(function (p) { return S.owned[p.id]; });
      if (all) lines.push(t("整个奖品架都是你的了。老板笑着说：明年再来。", "The whole shelf is yours. The keeper laughs: see you next year."));
      await game.say(lines);
    }
    NM.busy = false;
  }
  async function capsule() {
    var S = NM.S, price = NM.capPrice();
    NM.busy = true;
    if (S.tix < price) { sfx("nope"); await game.say(t("扭一次要 {p} 票，还差 {d} 票。", "A turn is {p} tickets. {d} more to go.", { p: price, d: price - S.tix })); NM.busy = false; return; }
    S.tix -= price;
    var C = NM.CAPS[Math.floor(NM.rnd.next() * NM.CAPS.length)], dup = !!S.caps[C.id];
    S.caps[C.id] = (S.caps[C.id] || 0) + 1;
    var back = dup ? Math.floor(price / 2) : 0;
    S.tix += back; NM.save();
    anim = { t: 0, c: C, dup: dup, back: back, stage: 0 };
    sfx("crank");
  }
  function animUpdate(dt) {
    var a = anim; a.t += dt;
    if (a.stage === 0 && a.t > 0.3 && a.t < 0.32) sfx("crank");
    if (a.stage === 0 && a.t > 0.9) { a.stage = 1; sfx("thud"); }
    if (a.stage === 1 && a.t > 1.4) { a.stage = 2; sfx(a.dup ? "plink" : "open"); NM.burst(80, 66, a.dup ? 6 : 16, PAPER, 60); }
    if (a.stage === 2 && a.t > 1.8 && (game.pressed("a") || game.pressed("b") || game.pointer.pressed)) { anim = null; NM.busy = false; }
  }
  function animDraw(g) {
    var a = anim;
    g.window(20, 26, 120, 86);
    if (a.stage < 2) {
      var wob = a.stage === 0 ? Math.round(Math.sin(a.t * 40) * 1.5) : 0;
      NM.disc(g, 80 + wob, 56, 18, 18, MID); NM.disc(g, 80 + wob, 56, 15, 15, PAPER);
      for (var i = 0; i < 6; i++) NM.disc(g, 72 + (i % 3) * 8 + wob, 52 + Math.floor(i / 3) * 8, 3, 3, i % 2 ? DARK : MID);
      g.rect(70, 76, 20, 14, DARK);
      if (a.stage === 1) { var dy = Math.min(1, (a.t - 0.9) / 0.3) * 10; NM.disc(g, 80, 90 + dy, 5, 5, MID); NM.ellipse(g, 80, 90 + dy, 5, 5, INK); }
    } else {
      NM.spriteScaled(g, A[a.c.id], 80, 80, 3);
      g.text(T(a.c), 80, 84, { align: "center" });
      g.text(a.dup ? t("重复，退 {n} 票", "Double: {n} back", { n: a.back }) : t("新的！", "New!"), 80, 97, { align: "center", color: DARK });
    }
  }
  function act(i) { if (i < 12) buy(i); else capsule(); }

  game.scene("counter", {
    enter: function () {
      sel = 0; anim = null; NM.bands = null; NM.fxClear();
      NM.leave(function () { if (!NM.busy) game.go("street", { at: "counter" }); });
      if (!NM.S.tips.counter) {
        NM.S.tips.counter = 1; NM.save();
        game.after(0.3, function () { game.say(t("拿票换奖品。有四样奖品在摊上有用处，选中能看到。", "Swap tickets for prizes. Four of them help at the stalls: select one to see.")); });
      }
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      if (anim) { animUpdate(dt); return; }
      if (NM.busy) return;
      var d = game.dir();
      if (d.x || d.y) { var n = NM.shelfNav(sel, d.x, d.y, false); if (n !== sel) { sel = n; sfx("move"); } }
      if (game.pressed("a")) { sfx("tap"); act(sel); }
      else if (game.pressed("b")) { sfx("tap"); game.go("street", { at: "counter" }); }
      else if (NM.worldTap()) {
        var hit = NM.shelfHit(game.pointer.x, game.pointer.y, false);
        if (hit >= 0) { if (hit === sel) act(sel); else { sel = hit; sfx("move"); } }
      }
    },
    draw: function (g) {
      NM.drawShelf(g, sel, false);
      NM.fxDraw(g);
      NM.hud(g, t("兑奖", "Prizes"));
      if (anim) animDraw(g);
    }
  });
})();
