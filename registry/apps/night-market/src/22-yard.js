/* 地板夜市 / Night Market: 后院, the backyard behind the upper lane (owner, 2026-12-15). The middle aisle goes on up
   between the balloons and the prize counter into an open yard of trodden earth: kids play there (a yo-yo, a kite on
   windy nights, ground spinners and a sparkler), a juggler throws three clubs most nights with people watching, in the
   New Year weeks (除夕 to 元宵) a lion dances to a drum, and on 中秋 people sit at a low table with mooncakes and
   look at the full moon over the roofs. The train's track runs along the back of it. A next to any of them gets a
   word. Everything here is drawn, never saved: tonight's yard follows from the night's number and the date.
   MIT License. */
NM.YARD_MOON = { x: 856, y: -100 };
(function () {
  var P = NMPeople, pics = {};
  /* tonight's yard: which of the things that come and go are here */
  var last = -1, now = null;
  NM.yardTonight = function () {
    var S = NM.S || {}, n = S.night || 0, key = n + ":" + (S.fest || "") + ":" + (S.fw || "");
    if (key === last && now) return now;
    var r = LoGame.rng(n * 7717 + 3);
    now = { kite: r.next() < 0.6, spark: r.next() < 0.5 || !!S.fw || !!S.fest, acro: r.next() < 0.7,
      lion: NM.newYearWeeks(NM.today()), moon: S.fest === "zhongqiu" };
    last = key;
    return now;
  };
  NM.yardBanner = function () {
    var y = NM.yardTonight();
    return y.lion ? t("后院有舞狮", "A lion dance in the yard") : y.moon ? t("后院赏月", "Moon viewing in the yard") : "";
  };
  /* a seeded grown-up's frame, or a kid: the same people drawn at seven tenths */
  function pic(seed, dir) {
    var k = seed + ":" + dir;
    if (!pics[k]) pics[k] = P.render(P.seeded(seed), { size: "street", dir: dir, frame: 0 });
    return pics[k];
  }
  function person(g, seed, dir, x, y, flip) { var s = pic(seed, dir); g.sprite(s, Math.round(x - (flip ? s.w - 1 - s.ax : s.ax)), Math.round(y) - s.h, { flip: !!flip }); }
  function kid(g, seed, dir, x, y, flip) { NM.spriteScaled(g, pic(seed, dir), Math.round(x), Math.round(y), 0.7, { flip: !!flip }); }
  function tree(g, x, y) {
    g.rect(x - 2, y - 16, 4, 16, DARK); g.rect(x - 2, y - 16, 1, 16, MID);
    NM.disc(g, x, y - 26, 13, 11, DARK); NM.disc(g, x - 3, y - 29, 8, 6, MID);
    for (var i = 0; i < 6; i++) g.pixel(x - 8 + i * 3, y - 30 + (i % 3) * 4, PAPER);
  }

  /* ---- what goes on, each drawn by its feet at (x, y) ---- */
  function yoyo(g, o, tt) {
    kid(g, 5301, 0, o.x, o.y);
    var hx = o.x + 5, hy = o.y - 14, yy = hy + 2 + Math.round(Math.abs(Math.sin(tt * 2.6)) * 11);
    g.rect(hx, hy, 1, yy - hy, DARK);
    NM.disc(g, hx, yy + 1, 2, 2, PAPER); g.pixel(hx, yy + 1, MID);
  }
  function kite(g, o, tt) {
    kid(g, 5302, 1, o.x, o.y);
    var hx = o.x + 3, hy = o.y - 17, kx = Math.round(o.x + 48 + Math.sin(tt * 0.6) * 8), ky = Math.round(-100 + Math.sin(tt * 1.3) * 3);
    /* the string sags a little between the hand and the kite */
    var n = 24;
    for (var i = 0; i <= n; i++) {
      var k = i / n, sx = hx + (kx - hx) * k, sy = hy + (ky + 6 - hy) * k + Math.sin(k * Math.PI) * 10;
      g.pixel(Math.round(sx), Math.round(sy), i % 2 ? DARK : MID);
    }
    for (var r = 0; r < 6; r++) { var hw = r < 3 ? r : 5 - r; g.rect(kx - hw, ky + r, hw * 2 + 1, 1, r < 3 ? PAPER : MID); }
    g.rect(kx, ky, 1, 6, DARK); g.rect(kx - 2, ky + 2, 5, 1, DARK);
    for (var tl = 0; tl < 4; tl++) g.pixel(kx + Math.round(Math.sin(tt * 4 + tl) * 1.5), ky + 7 + tl * 2, tl % 2 ? PAPER : MID);
  }
  /* a ground spinner (地转莲) whirling sparks over the earth, lit again every few seconds, and a sparkler */
  function spark(g, o, tt) {
    kid(g, 5303, 2, o.x, o.y);
    var sx = o.x + 26, sy = o.y + 2, c = tt % 7;
    if (c < 4.5) {
      for (var i = 0; i < 12; i++) {
        var a = tt * 14 + i * 0.52, rr = 3 + ((tt * 20 + i * 5) % 7);
        g.pixel(Math.round(sx + Math.cos(a) * rr), Math.round(sy + Math.sin(a) * rr * 0.5), (i + Math.floor(tt * 10)) % 3 ? PAPER : MID);
      }
      for (var u = 0; u < 3; u++) { var ph = (tt * 2 + u / 3) % 1; g.pixel(sx + (u - 1) * 3, Math.round(sy - 2 - ph * 9), ph < 0.5 ? PAPER : MID); }
      g.rect(sx - 1, sy - 1, 2, 2, PAPER);
    } else { g.rect(sx - 1, sy - 1, 2, 1, DARK); g.pixel(sx + Math.round((c - 4.5) * 2), sy - 3 - Math.round((c - 4.5) * 3), DARK); }
  }
  /* the kid with a sparkler, a step behind the spinner: a kid of their own, who can go home on their own */
  function sparkler(g, o, tt) {
    kid(g, 5304, 0, o.x, o.y);
    var tx = o.x + 6, ty = o.y - 22;
    g.line(o.x + 4, o.y - 12, tx, ty, MID);
    for (var k = 0; k < 6; k++) {
      var b = tt * 17 + k * 2.1, l = 2 + ((k * 3 + Math.floor(tt * 12)) % 4);
      g.pixel(Math.round(tx + Math.cos(b) * l), Math.round(ty + Math.sin(b) * l), k % 2 ? PAPER : MID);
    }
  }
  /* the juggler: three clubs in a cascade, from hand to hand; a mat under him, people watching from the front */
  function acro(g, o, tt) {
    NM.disc(g, o.x, o.y - 1, 16, 4, DARK);
    person(g, 5310, 0, o.x, o.y);
    var hy = o.y - 22, T = 1.2;
    for (var i = 0; i < 3; i++) {
      var u = (tt / T + i / 3) % 1, half = u < 0.5, k = half ? u * 2 : (u - 0.5) * 2;
      var x = half ? -6 + 12 * k : 6 - 12 * k, y = hy - Math.round(4 * 22 * k * (1 - k));
      var cx = Math.round(o.x + x), cy = Math.round(y), flip = Math.floor(tt * 8 + i) % 2;
      if (flip) { g.rect(cx - 2, cy, 5, 2, PAPER); g.pixel(cx + 2, cy, MID); }
      else { g.rect(cx, cy - 2, 2, 5, PAPER); g.pixel(cx, cy - 2, MID); }
    }
  }
  function watchers(g, o) {
    person(g, 5311, 1, o.x - 22, o.y + 26); person(g, 5313, 1, o.x + 24, o.y + 24);
  }
  /* the lion: a big head that snaps and rears, a striped cloth back with a fringe, the two dancers' legs under it */
  function lion(g, o, tt) {
    var lx = Math.round(o.x + Math.sin(tt * 0.5) * 30), f = Math.cos(tt * 0.5) >= 0 ? 1 : -1;
    var bob = Math.round(Math.abs(Math.sin(tt * 4)) * 2), rear = Math.sin(tt * 0.9) > 0.8 ? 5 : 0, step = Math.floor(tt * 6) % 2;
    var y = o.y;
    for (var l = 0; l < 4; l++) {
      var lx2 = lx + f * [-16, -11, 0, 5][l];
      g.rect(lx2, y - 6 - ((l + step) % 2 ? 2 : 0), 2, 6, INK); g.rect(lx2 - (f < 0 ? 1 : 0), y - 1, 3, 1, DARK);
    }
    var b0 = f > 0 ? lx - 20 : lx - 4, top = y - 17 - bob;
    for (var bx = 0; bx < 24; bx++) {
      var tone = Math.floor(bx / 3) % 2 ? MID : PAPER;
      g.rect(b0 + bx, top, 1, 10, tone);
      if (bx % 2 === 0) g.pixel(b0 + bx, top + 10, DARK);
    }
    g.rect(b0, top, 24, 1, PAPER);
    var tailX = f > 0 ? b0 - 2 : b0 + 24;
    g.rect(tailX, top + 1 + (step ? 1 : 0), 2, 4, MID);
    var hx = lx + f * 10 - 6, hy = y - 24 - bob - rear, open = Math.sin(tt * 7) > 0.3 ? 2 : 0;
    g.rect(hx, hy, 13, 11, PAPER); g.frame(hx - 1, hy - 1, 15, 13, MID);
    g.rect(hx + 3, hy - 3, 7, 2, MID); g.pixel(hx + 6, hy - 4, PAPER);               /* the horn */
    var ex = f > 0 ? hx + 6 : hx + 2;
    g.rect(ex, hy + 2, 5, 3, MID); g.pixel(ex + 1, hy + 3, INK); g.pixel(ex + 3, hy + 3, INK);
    g.rect(f > 0 ? hx + 6 : hx + 1, hy + 7, 6, 1 + open, INK);                       /* the mouth */
    for (var m = 0; m < 13; m += 2) g.pixel(hx + m, hy + 11, MID);                    /* the beard */
    /* the drum and the drummer beside it */
    var dx = o.x + 60;
    person(g, 5320, 0, dx + 10, y - 6);
    g.rect(dx - 6, y - 12, 13, 10, DARK); NM.disc(g, dx, y - 12, 6, 2, PAPER); g.rect(dx - 6, y - 3, 13, 1, MID);
    var hit = Math.floor(tt * 4) % 2;
    g.line(dx + 6, y - 18, dx + 2, y - 13 - hit * 3, MID);
  }
  /* 中秋: a low table, mooncakes and a teapot, two people on stools looking up at the moon */
  function moon(g, o) {
    g.rect(o.x - 14, o.y - 9, 29, 3, PAPER); g.rect(o.x - 14, o.y - 6, 29, 1, DARK);
    g.rect(o.x - 12, o.y - 6, 2, 6, DARK); g.rect(o.x + 11, o.y - 6, 2, 6, DARK);
    NM.disc(g, o.x - 4, o.y - 10, 6, 2, MID);
    for (var c = 0; c < 3; c++) { NM.disc(g, o.x - 7 + c * 3, o.y - 11, 1, 1, PAPER); }
    g.rect(o.x + 6, o.y - 14, 5, 4, MID); g.rect(o.x + 11, o.y - 13, 2, 1, MID); g.rect(o.x + 7, o.y - 15, 3, 1, PAPER);
    for (var s = 0; s < 2; s++) {
      var px = o.x - 10 + s * 20, py = o.y + 16;
      person(g, 5330 + s, 1, px, py);
      g.rect(px - 5, py - 9, 11, 3, MID); g.rect(px - 5, py - 6, 2, 6, DARK); g.rect(px + 4, py - 6, 2, 6, DARK);
    }
  }
  /* the full moon, big, behind the far roofs: drawn by the street before them */
  NM.yardMoon = function (g) {
    if (!NM.yardTonight().moon) return;
    var m = NM.YARD_MOON;
    NM.disc(g, m.x, m.y, 10, 10, MID); NM.disc(g, m.x, m.y, 9, 9, PAPER);
    g.dither(m.x - 5, m.y - 3, 5, 4, MID, 2); g.dither(m.x + 2, m.y + 2, 4, 3, MID, 2);
  };

  /* a kid on the way home to mum: crying, walking off to the left, nothing in hand */
  function goHome(g, o, tt) {
    var x = Math.round(o.x), y = Math.round(o.y) - (Math.floor(tt * 6) % 2);
    kid(g, o.kid.seed, 2, x, y, true);
    if (Math.floor(tt * 3) % 2) { g.pixel(x - 3, y - 20, PAPER); g.pixel(x - 2, y - 18, PAPER); }
  }
  NM.yardHome = goHome;

  /* the things in the yard tonight, each with its feet (for drawing order), a name and a word */
  NM.yardThings = function () {
    var y = NM.yardTonight(), out = [
      { id: "tree1", x: 60, y: -30, still: true, draw: function (g) { tree(g, 60, -30); } },
      { id: "tree2", x: 964, y: -34, still: true, draw: function (g) { tree(g, 964, -34); } },
      { id: "yoyo", x: 300, y: -24, name: ["溜溜球", "Yo-yo"], line: ["看我的溜溜球！", "Watch my yo-yo!"], draw: yoyo, kid: { seed: 5301, does: "grab" } }
    ], home = (NM.S && NM.S.home) || {};
    /* every kid here can be run into (kid: who they are and what they do then, 20-street.js) */
    if (y.spark && !home.spark) out.push({ id: "spark", x: 128, y: -10, name: ["地老鼠", "Ground spinner"], line: ["离远点，它会转！", "Stand back, it spins!"], draw: spark, kid: { seed: 5303, does: "cry" } });
    if (y.spark && !home.sparkler) out.push({ id: "sparkler", x: 178, y: -18, name: ["仙女棒", "Sparkler"], line: ["你看，仙女棒！", "Look, a sparkler!"], draw: sparkler, kid: { seed: 5304, does: "cry" } });
    if (y.kite && !home.kite) out.push({ id: "kite", x: 382, y: 6, name: ["放风筝", "Kite"], line: ["风筝飞得好高！", "My kite is so high!"], draw: kite, kid: { seed: 5302, does: "cry" } });
    if (y.acro) {
      out.push({ id: "acro", x: 540, y: -32, name: ["杂技", "Juggler"], line: ["三根瓶子，看好了！", "Three clubs. Watch!"], draw: acro });
      out.push({ id: "watch", x: 540, y: -6, still: true, draw: function (g) { watchers(g, { x: 540, y: -32 }); } });
      if (!home.watchkid) out.push({ id: "watchkid", x: 540, y: -2, name: ["看杂技", "Watching"], line: ["好厉害啊！", "Wow!"], kid: { seed: 5312, does: "cry" }, draw: function (g, o) { kid(g, 5312, 1, o.x, o.y); } });
    }
    /* the camera on its tripod, every night: A and the photographer runs over (23-photo.js) */
    out.push({ id: "photo", photo: true, x: 462, y: -30, name: ["三脚架", "Tripod"], line: ["我来给大家拍！", "I'll take it!"], draw: NM.tripodYard });
    if (y.lion) out.push({ id: "lion", x: 700, y: -8, name: ["舞狮", "Lion dance"], line: ["咚咚锵！咚咚锵！", "Dong dong qiang!"], draw: lion });
    if (y.moon) out.push({ id: "moon", x: 856, y: -16, name: ["赏月", "Moon"], line: ["今晚的月亮真圆。", "What a round moon."], draw: function (g) { moon(g, { x: 856, y: -16 }); } });
    return out;
  };
})();
