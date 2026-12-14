/* 地板夜市 / Night Market: 小宠物, the stall of small pets. Four pens behind the glass: a hamster on its wheel, chicks,
   two turtles and a rabbit. Looking is free: LEFT / RIGHT pick a pen, A gives it a gentle pat and the animal answers
   in its own way; B goes back to the street. Nothing is sold and nothing is counted; it is a stop on the walk. MIT License. */
(function () {
  var A = NM.ART;
  var PENS = [
    { id: "ham", name: ["仓鼠", "Hammy"], say: ["吱吱！", "Squeak!"] },
    { id: "chick", name: ["小鸡", "Chicks"], say: ["啾啾！", "Peep!"] },
    { id: "turtle", name: ["乌龟", "Turtle"], say: ["……", "..."] },
    { id: "bunny", name: ["兔子", "Bunny"], say: ["抽抽鼻子", "Sniff!"] }
  ];
  NM.PETS = PENS;
  var PW = 38, PY = HUD + 34, PH = 62;          /* a pen's width, top and height */
  var sel = 0, pat = [0, 0, 0, 0], tipT = 0, critters = [];
  function penX(i) { return 3 + i * 39; }
  function setup() {
    var r = NM.rnd;
    critters = [];
    /* three chicks, two turtles, one rabbit: each walks its own pen; the hamster lives on the wheel */
    [[1, 3], [2, 2], [3, 1]].forEach(function (c) {
      for (var k = 0; k < c[1]; k++) critters.push({ pen: c[0], x: 8 + r.next() * (PW - 16), y: PH - 6 - r.next() * 14, tx: 0, ty: 0, wait: r.next() * 2, hop: 0, dir: 1 });
    });
  }
  function patIt() {
    var i = sel, p = PENS[i];
    pat[i] = 1.4; sfx(i === 2 ? "tap" : "plink");
    NM.pops.push({ text: t(p.say[0], p.say[1]), x: Math.max(30, Math.min(130, penX(i) + PW / 2)), y: PY + 4, t: 0 });
    critters.forEach(function (c) { if (c.pen === i) { c.hop = 0.5; c.wait = 0; } });
  }
  function move(dt) {
    var r = NM.rnd;
    critters.forEach(function (c) {
      var speed = c.pen === 2 ? (pat[2] > 0 ? 0 : 3) : c.pen === 1 ? 14 : 9;
      if (c.hop > 0) c.hop = Math.max(0, c.hop - dt);
      if (c.wait > 0) { c.wait -= dt; return; }
      if (!c.tx) { c.tx = 6 + r.next() * (PW - 12); c.ty = PH - 4 - r.next() * 18; }
      var dx = c.tx - c.x, dy = c.ty - c.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1) { c.tx = 0; c.wait = 0.4 + r.next() * (c.pen === 3 ? 2.5 : 1.2); if (c.pen === 3) c.hop = 0.35; return; }
      c.dir = dx < 0 ? -1 : 1;
      c.x += dx / d * Math.min(d, speed * dt); c.y += dy / d * Math.min(d, speed * dt);
    });
  }
  function drawPen(g, i) {
    var x = penX(i), on = i === sel;
    g.rect(x, PY, PW, PH, DARK);
    g.dither(x, PY + PH - 26, PW, 26, MID, 1);   /* straw on the floor */
    if (i === 0) {
      /* the wheel, turning faster after a pat */
      var wx = x + PW / 2, wy = PY + 30, sp = pat[0] > 0 ? 9 : 3, a0 = game.time * sp;
      NM.ellipse(g, wx, wy, 14, 14, MID);
      for (var k = 0; k < 8; k++) { var a = a0 + k * Math.PI / 4; g.pixel(Math.round(wx + Math.cos(a) * 12), Math.round(wy + Math.sin(a) * 12), PAPER); }
      g.rect(wx - 1, wy, 2, 24, MID);
      var hs = Math.floor(game.time * sp) % 2 ? A.pet_ham2 : A.pet_ham;
      g.sprite(hs, wx - 6, wy + 14 - 9 - (pat[0] > 0 ? 1 : 0));
    }
    /* the glass: a frame, a shine, a name card under it */
    g.frame(x, PY, PW, PH, on ? PAPER : MID);
    g.rect(x + 3, PY + 3, 1, 10, MID); g.rect(x + 5, PY + 3, 1, 5, MID);
    var name = t(PENS[i].name[0], PENS[i].name[1]);
    g.text(name, x + PW / 2, PY + PH + 3, { align: "center", color: on ? PAPER : MID });
    if (on) for (var r = 0; r < 4; r++) g.rect(x + PW / 2 - 4 + r, PY - 9 + r, 8 - r * 2, 1, PAPER);
  }
  function drawCritters(g) {
    var list = critters.slice().sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (c) {
      var x = penX(c.pen) + c.x, y = PY + c.y - (c.hop > 0 ? Math.round(Math.sin(c.hop / 0.5 * Math.PI) * 4) : 0);
      var f = (c.wait > 0 && !c.hop) ? 0 : Math.floor(game.time * 6 + c.x) % 2, key = ["", "pet_chick", "pet_turtle", "pet_bunny"][c.pen];
      if (c.pen === 2 && pat[2] > 0) f = 1;   /* a pat: the turtle pulls its head in */
      var spr = A[key + (f ? "2" : "")];
      NM.spriteScaled(g, spr, x, y, 1, { flip: c.dir < 0 });
    });
  }
  game.scene("pets", {
    enter: function () {
      NM.current = "pets"; NM.bands = null; NM.fxClear(); setup(); sel = 0; pat = [0, 0, 0, 0];
      NM.leave(function () { if (!NM.busy) game.go("street", { at: "pets" }); });
      tipT = NM.S.tips.pets ? 0 : 5;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      for (var i = 0; i < 4; i++) pat[i] = Math.max(0, pat[i] - dt);
      move(dt);
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a") || game.pressed("b")) { tipT = 0; NM.S.tips.pets = 1; NM.save(); } return; }
      if (game.pressed("b")) { sfx("tap"); game.go("street", { at: "pets" }); return; }
      if (game.repeat("left") && sel > 0) { sel--; sfx("tick"); }
      if (game.repeat("right") && sel < 3) { sel++; sfx("tick"); }
      if (NM.worldTap(false)) {
        var px = game.pointer.x;
        for (var k = 0; k < 4; k++) if (px >= penX(k) && px < penX(k) + PW) { if (sel === k) patIt(); else { sel = k; sfx("tick"); } }
      } else if (game.pressed("a")) patIt();
    },
    draw: function (g) {
      g.rect(0, HUD, 160, 144 - HUD, INK);
      /* the keeper behind the pens, a string of bulbs, the shelf the pens stand on */
      var kp = NM.keeperPic(NM.stall("pets"), "street");
      if (kp) g.sprite(kp, 118, PY - 30);
      for (var bl = 0; bl < 9; bl++) g.rect(6 + bl * 12, HUD + 6 + (bl % 2), 2, 2, Math.floor(game.time * 2 + bl) % 4 ? PAPER : MID);
      g.rect(0, PY - 14, 160, 3, MID);
      g.rect(0, PY + PH + 14, 160, 2, DARK);
      for (var i = 0; i < 4; i++) drawPen(g, i);
      drawCritters(g);
      for (var h = 0; h < 4; h++) if (pat[h] > 0.6) g.sprite(A.pet_heart, penX(h) + PW / 2 - 3, PY + 16 - Math.round((1.4 - pat[h]) * 10));
      NM.fxDraw(g);
      NM.hud(g, t("小宠物", "Pets"));
      if (tipT > 0) NM.tip(g, [t("随便看，轻轻摸", "Look all you like, gently"), t("左右挑一个，A 摸一摸，B 回到街上", "LEFT/RIGHT pick, A pat, B back"), t("不要钱", "Free to look")]);
      else g.text(t("A 摸一摸  B 回街上", "A pat  B back"), 80, 129, { align: "center", color: DARK });
    }
  });
})();
