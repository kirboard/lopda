/* 地板夜市 / Night Market: 戏台, the stage at the far end of the upper lane. On some nights (save.show, rolled when the
   night starts) there is a show: 皮影戏, shadow puppets behind a lit paper screen (a fisherman, a fish and a crane, a
   short story told over and over), or 杂技, acrobats (balls, a spinning plate, cartwheels). From the street you see it
   small and people stop to watch; A at the stage sits you in front of it, free; B goes back. Other nights the
   curtain is drawn. MIT License. */
NM.SHOWS = {
  puppet: { name: ["皮影戏", "shadow puppets"], banner: ["戏台上演皮影戏", "Puppets on the stage"] },
  acro: { name: ["杂技", "acrobats"], banner: ["戏台上有杂技", "Acrobats on the stage"] }
};
/* about one night in three there is a show, either kind */
NM.rollShow = function (night) {
  var r = LoGame.rng(night * 6007 + 41);
  return r.next() < 0.35 ? (r.next() < 0.5 ? "puppet" : "acro") : "";
};
(function () {
  var LOOP = 24;
  var BEATS = [   /* the puppet story: from this second on, this caption */
    [0, "渔翁在钓鱼", "A fisherman, fishing"], [6, "钓到一条鱼！", "He has a bite!"], [9, "一只白鹤飞来", "A crane flies in"],
    [13, "白鹤叼走了鱼", "It takes the fish"], [16.5, "鱼掉回水里", "The fish falls back"], [19, "渔翁直跺脚", "He stamps his feet"]
  ];
  NM.SHOW_BEATS = BEATS;
  var ACTS = [["抛球", "Juggling"], ["转盘子", "A spinning plate"], ["翻跟头", "Cartwheels"]];
  NM.SHOW_ACTS = ACTS;
  function beat(tt) { var b = BEATS[0]; for (var i = 0; i < BEATS.length; i++) if (tt >= BEATS[i][0]) b = BEATS[i]; return b; }
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }

  /* ---- the shadow puppets, on a screen whose box is x, y, w, h; s scales the figures (1 close up) ---- */
  function fishShape(g, x, y, dir, tone) {
    NM.disc(g, x, y, 4, 2, tone);
    g.rect(x - dir * 5, y - 2, 1, 5, tone); g.rect(x - dir * 4, y - 1, 1, 3, tone);
  }
  function crane(g, x, y, flap, tone, rod) {
    NM.disc(g, x, y, 7, 3, tone);
    g.line(x - 6, y, x - 12, y - 2, tone); g.line(x - 12, y - 2, x - 12, y - 9, tone);   /* neck */
    NM.disc(g, x - 12, y - 10, 2, 2, tone); g.line(x - 14, y - 10, x - 19, y - 9, tone);   /* head, beak */
    var wy = flap > 0 ? -9 : 5;
    g.line(x - 3, y - 1, x + 3, y + wy, tone); g.line(x + 2, y - 1, x + 8, y + wy, tone); g.line(x + 3, y + wy, x + 8, y + wy, tone);
    g.line(x + 5, y + 2, x + 9, y + 9, tone); g.line(x + 6, y + 2, x + 10, y + 9, tone);  /* legs trailing */
    if (rod) g.line(x, y + 3, x + 2, rod, tone);
  }
  NM.drawPuppets = function (g, tt, box) {
    var x0 = box.x, y0 = box.y, w = box.w, h = box.h, X = function (v) { return x0 + v * w / 136; }, Y = function (v) { return y0 + v * h / 84; };
    var water = Y(72), bx = X(46), stamp = tt >= 19 ? 1 : 0;
    var dy = Math.round(Math.sin(game.time * 1.6) * 1.5 + (stamp ? Math.sin(game.time * 14) * 1.5 : 0)), by = Math.round(Y(66)) + dy;
    /* the boat and the fisherman, his rod */
    g.rect(bx - 16, by, 32, 2, INK); g.rect(bx - 14, by + 2, 28, 2, INK); g.rect(bx - 11, by + 4, 22, 2, INK);
    var fx = bx - 4;
    g.rect(fx - 3, by - 10, 6, 10, INK); NM.disc(g, fx, by - 13, 3, 3, INK);
    g.rect(fx - 5, by - 16, 11, 1, INK); g.rect(fx - 3, by - 17, 7, 1, INK); g.rect(fx - 1, by - 18, 3, 1, INK);
    g.line(fx, by + 6, fx, y0 + h, INK);   /* the puppet's rod, down past the screen */
    var tipX = Math.round(X(84)), tipY = Math.round(Y(24)) + dy;
    if (stamp) { g.line(fx - 2, by - 9, fx - 7, by - 20, INK); g.line(fx + 2, by - 9, fx + 7, by - 20, INK); }
    else { g.line(fx + 2, by - 8, fx + 8, by - 11, INK); g.line(fx + 8, by - 11, tipX, tipY, INK); }
    var caught = tt >= 6 && tt < 13;
    if (!stamp && !caught) g.line(tipX, tipY, tipX + 2, water + 2, INK);
    /* the fish: jumps on the hook, hangs from the rod, flies off with the crane, falls back */
    var fish = null;
    if (tt >= 5.4 && tt < 6) fish = [tipX + 2, lerp(water + 2, tipY + 9, (tt - 5.4) / 0.6), 1];
    else if (caught) fish = [tipX + 1, tipY + 9 + Math.round(Math.sin(game.time * 8)), 1];
    if (caught) g.line(tipX, tipY, tipX + 1, tipY + 6, INK);
    var cx = null, cy = Y(20) + Math.round(Math.sin(game.time * 3) * 2);
    if (tt >= 9 && tt < 13) cx = lerp(w + 30, X(84) - x0 + 16, (tt - 9) / 3.5) + x0;
    else if (tt >= 13 && tt < 17) cx = lerp(tipX + 16, x0 - 30, (tt - 13) / 4);
    if (cx != null) {
      crane(g, Math.round(cx), Math.round(cy), Math.floor(game.time * 4) % 2 ? 1 : -1, INK, y0 + h);
      if (tt >= 13 && tt < 16.5) fish = [Math.round(cx) - 18, Math.round(cy) - 4, -1];
    }
    if (tt >= 16.5 && tt < 18.2) fish = [lerp(X(40), X(34), (tt - 16.5) / 1.7), lerp(Y(14), water + 4, (tt - 16.5) / 1.7), -1];
    if (fish) fishShape(g, Math.round(fish[0]), Math.round(fish[1]), fish[2], INK);
    if (tt >= 18.2 && tt < 19.2) for (var sp = 0; sp < 5; sp++) g.rect(Math.round(X(34)) - 8 + sp * 4, water - 3 - ((sp % 2) ? 4 : 1), 2, 3, INK);
    /* the water boards along the bottom */
    for (var wx = x0; wx < x0 + w; wx++) {
      var wy = Math.round(water + Math.sin(wx * 0.25 + game.time * 2) * 1.5);
      g.rect(wx, wy, 1, y0 + h - wy, INK);
    }
  };

  /* ---- the acrobats on a box x, y, w, h (the floor at its bottom); z is their size: 1 on the street, 2 close up ---- */
  function stick(g, cx, cy, a, tone, z) {   /* a figure turning about its middle: a = 0 standing */
    var c = Math.cos(a), s = Math.sin(a);
    function pt(dx, dy) { return [Math.round(cx + (dx * c - dy * s) * z), Math.round(cy + (dx * s + dy * c) * z)]; }
    function limb(a1, b1) { for (var o = 0; o < z; o++) g.line(a1[0] + o, a1[1], b1[0] + o, b1[1], tone); }
    var head = pt(0, -9), neck = pt(0, -6), hip = pt(0, 2);
    limb(neck, hip); limb(hip, pt(-4, 9)); limb(hip, pt(4, 9)); limb(neck, pt(-6, -9)); limb(neck, pt(6, -9));
    NM.disc(g, head[0], head[1], 2 * z, 2 * z, tone);
  }
  function person(g, x, floor, tone, arms, z) {
    function r(dx, dy, w, h) { g.rect(x + dx * z, floor + dy * z, w * z, h * z, tone); }
    r(-2, -8, 1, 8); r(1, -8, 1, 8); r(-2, -16, 4, 8); NM.disc(g, x, floor - 19 * z, 2 * z, 2 * z, tone);
    if (arms === "up") { r(-4, -22, 1, 7); r(3, -22, 1, 7); }
    else { r(-4, -15, 2, 1); r(2, -15, 2, 1); r(-4, -18, 1, 3); r(3, -18, 1, 3); }
  }
  NM.drawAcrobats = function (g, tt, box, z) {
    z = z || 1;
    var x0 = box.x, floor = box.y + box.h, w = box.w, k = w / 136;
    /* the juggler, left: three balls in a shower over their head */
    var jx = Math.round(x0 + 26 * k);
    person(g, jx, floor, PAPER, "", z);
    for (var b = 0; b < 3; b++) {
      var ph = (tt * 1.3 + b / 3) % 1, side = ph < 0.5 ? ph * 2 : (1 - ph) * 2;
      var bxx = Math.round(jx + (side * 10 - 5) * z), byy = Math.round(floor - 18 * z - Math.sin(ph * Math.PI) * 11 * z);
      g.rect(bxx, byy, z, z, b === 1 ? MID : PAPER);
    }
    /* the plate spinner, middle: a pole held high, the plate on top wobbling as it turns */
    var px = Math.round(x0 + 68 * k);
    person(g, px, floor, MID, "up", z);
    var top = floor - 34 * z;
    g.rect(px + 3 * z, top, 1, floor - 21 * z - top, PAPER);
    NM.ellipse(g, px + 3 * z, top - 1, (3 + Math.round(Math.abs(Math.sin(tt * 9)) * 3)) * z, z, PAPER);
    /* the tumbler, right: cartwheels across and back */
    var cyc = tt % 6, run = cyc < 3 ? cyc / 3 : (6 - cyc) / 3, cxp = x0 + lerp(96 * k, 124 * k, run), dir = cyc < 3 ? 1 : -1;
    var still = cyc > 2.6 && cyc < 3.4 || cyc > 5.6 || cyc < 0.4;
    if (still) person(g, Math.round(cxp), floor, PAPER, "up", z);
    else stick(g, Math.round(cxp), floor - 10 * z, dir * run * Math.PI * 4, PAPER, z);
  };

  /* ---- the stage on the street, drawn as a stall standing on the old street (ground at y 114) ---- */
  NM.drawStage = function (g, sx, w, kind) {
    g.rect(sx, 40, 3, 74, DARK); g.rect(sx + w - 3, 40, 3, 74, DARK);
    g.rect(sx + 3, 52, w - 6, 44, INK);
    var box = { x: sx + 10, y: 56, w: w - 20, h: 34 };
    if (kind === "puppet") {
      g.rect(box.x - 2, box.y - 2, box.w + 4, box.h + 4, DARK);
      g.rect(box.x, box.y, box.w, box.h, PAPER); g.dither(box.x, box.y, box.w, box.h, MID, 2);
      g.clip(box.x, box.y, box.w, box.h);
      NM.drawPuppets(g, (game.time % LOOP), box);
      g.clip();   /* the caller puts the street's own clip back */
    } else if (kind === "acro") {
      g.dither(sx + 3, 52, w - 6, 44, DARK, 1);
      NM.drawAcrobats(g, game.time, { x: sx + 6, y: 58, w: w - 12, h: 38 }, 1);
    } else {
      /* no show tonight: the curtain is drawn */
      for (var c = sx + 4; c < sx + w - 4; c += 4) g.rect(c, 53, 3, 43, c % 8 < 4 ? DARK : MID);
    }
    /* the boards and the front of the stage */
    g.rect(sx, 96, w, 3, PAPER); g.rect(sx, 99, w, 15, DARK); g.dither(sx, 99, w, 15, INK, 1);
    for (var p = sx + 6; p < sx + w; p += 12) g.rect(p, 100, 1, 13, INK);
    for (var i = 0; i < w; i += 8) {   /* the red-and-white valance */
      var tone = (i / 8) % 2 ? DARK : PAPER;
      g.rect(sx + i, 42, Math.min(8, w - i), 8, tone); g.rect(sx + i + 2, 50, Math.min(4, w - i - 2), 2, tone);
    }
    g.rect(sx, 41, w, 1, INK);
  };

  /* ---- the show, close up ---- */
  var tt = 0, tipT = 0, last = 0, act = 0;
  function cheer() {
    sfx("ok");
    for (var i = 0; i < 2; i++) NM.pops.push({ text: t("好！", "Bravo!"), x: 30 + NM.rnd.next() * 100, y: 112, t: 0 });
  }
  game.scene("show", {
    enter: function () {
      NM.current = "show"; NM.bands = null; NM.fxClear(); tt = 0; last = 0; act = 0;
      NM.leave(function () { if (!NM.busy) game.go("street", { at: "stage" }); });
      tipT = NM.S.tips.show ? 0 : 4;
    },
    update: function (dt) {
      NM.fxUpdate(dt);
      var kind = NM.S.show || "puppet";
      tt += dt;
      var loop = kind === "puppet" ? LOOP : 6;
      if (Math.floor(tt / loop) !== Math.floor(last / loop)) cheer();   /* each time round, the people clap */
      last = tt;
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a") || game.pressed("b")) { tipT = 0; NM.S.tips.show = 1; NM.save(); } return; }
      if (game.pressed("b") || NM.worldTap(false)) { sfx("tap"); game.go("street", { at: "stage" }); }
    },
    draw: function (g) {
      var kind = NM.S.show || "puppet", cap;
      g.rect(0, HUD, 160, 144 - HUD, INK);
      if (kind === "puppet") {
        var box = { x: 12, y: HUD + 6, w: 136, h: 84 };
        g.rect(box.x - 3, box.y - 3, box.w + 6, box.h + 6, DARK);
        g.rect(box.x, box.y, box.w, box.h, PAPER);
        g.dither(box.x, box.y, box.w, 3, MID, 1); g.dither(box.x, box.y + box.h - 3, box.w, 3, MID, 1);
        g.clip(box.x, box.y, box.w, box.h);
        NM.drawPuppets(g, tt % LOOP, box);
        g.clip();
        var b = beat(tt % LOOP); cap = t(b[1], b[2]);
      } else {
        g.rect(4, HUD + 2, 152, 88, DARK);
        for (var c = 10; c < 156; c += 12) g.rect(c, HUD + 2, 1, 88, INK);   /* the folds of the curtain behind */
        for (var l = 0; l < 3; l++) NM.disc(g, 26 + l * 54, HUD + 88, 20, 3, MID);   /* where the three lamps fall */
        g.rect(0, HUD + 90, 160, 2, PAPER); g.rect(0, HUD + 92, 160, 4, MID);
        NM.drawAcrobats(g, tt, { x: 2, y: HUD + 30, w: 156, h: 59 }, 2);
        var a = ACTS[Math.floor(tt / 6) % 3]; cap = t(a[0], a[1]);
      }
      g.text(cap, 80, HUD + 97, { align: "center", color: PAPER });
      for (var h = 0; h < 9; h++) NM.disc(g, 9 + h * 18, 147, 7, 6, DARK);   /* the people in front of you */
      NM.fxDraw(g);
      NM.hud(g, t(NM.SHOWS[kind].name[0], NM.SHOWS[kind].name[1]));
      if (tipT > 0) NM.tip(g, [t("今晚戏台有演出", "A show on the stage tonight"), t("坐下来看，不要钱", "Sit and watch, it's free"), t("B 回到街上", "B back to the street")]);
      else g.text(t("B 回街上", "B back"), 80, 126, { align: "center", color: DARK });
    }
  });
})();
