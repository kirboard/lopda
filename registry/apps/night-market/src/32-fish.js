/* 地板夜市 / Night Market: 捞金鱼, the goldfish tub, seen from above. A coin buys two paper scoops. Move the scoop
   with the D-pad; hold A to lower it into the water and let go to lift. Wet paper weakens, faster while it moves,
   and fish dart away from a scoop that splashes about: the trick is to sink it still and let them swim over.
   Lift more weight than the paper holds and it tears. Small fish 2 tickets, black 3, the big one 6. MIT License. */
(function () {
  var CX = 76, CY = 76, RX = 64, RY = 48, PR = 8;
  var KINDS = {
    small: { len: 7, w: 2.2, tone: PAPER, pay: 2, wt: 1 },
    black: { len: 8, w: 2.6, tone: INK, pay: 3, wt: 1.5 },
    big: { len: 12, w: 3.8, tone: PAPER, pay: 6, wt: 3 }
  };
  var fish, poi, papers, caught, earned, done, ripples, tipT, respawn, bowl;

  function inTub(x, y, m) { var ex = (x - CX) / (RX - m), ey = (y - CY) / (RY - m); return ex * ex + ey * ey <= 1; }
  function newFish(kind, edge) {
    var a = rand(0, 6.28), r = edge ? 0.9 : rand(0, 0.8);
    return { k: KINDS[kind], kind: kind, x: CX + Math.cos(a) * RX * r, y: CY + Math.sin(a) * RY * r, h: rand(0, 6.28),
      sp: rand(8, 14), turn: 0, flee: 0, wig: rand(0, 6) };
  }
  function setup() {
    fish = [];
    for (var i = 0; i < 6; i++) fish.push(newFish("small"));
    fish.push(newFish("black")); fish.push(newFish("black"));
    fish.push(newFish("big"));
    poi = { x: 80, y: 100, down: false, str: 1, vx: 0, vy: 0, torn: 0 };
    papers = 2; caught = 0; earned = 0; done = false; ripples = []; respawn = []; bowl = [];
  }
  function lively() { return NM.ev("lively") ? 1.5 : 1; }
  function moveFish(f, dt) {
    f.wig += dt * (6 + f.flee * 10);
    if (f.flee > 0) f.flee -= dt;
    f.turn += rand(-1, 1) * dt * 3; f.turn = clamp(f.turn, -1.5, 1.5);
    var dx = poi.x - f.x, dy = poi.y - f.y, d = Math.hypot(dx, dy);
    var stir = Math.hypot(poi.vx, poi.vy);
    if (poi.down && d < 22 && stir > 18) f.flee = 0.8;
    if (f.flee > 0 && d > 0) {
      /* turn away from the scoop */
      var away = Math.atan2(-dy, -dx), diff = Math.atan2(Math.sin(away - f.h), Math.cos(away - f.h));
      f.h += clamp(diff, -6 * dt, 6 * dt);
    } else f.h += f.turn * dt;
    if (!inTub(f.x, f.y, 10)) {
      var home = Math.atan2(CY - f.y, CX - f.x), df = Math.atan2(Math.sin(home - f.h), Math.cos(home - f.h));
      f.h += clamp(df, -3 * dt, 3 * dt);
    }
    var sp = f.sp * lively() * (f.flee > 0 ? 2.6 : 1);
    f.x += Math.cos(f.h) * sp * dt; f.y += Math.sin(f.h) * sp * dt * 0.75;
    if (!inTub(f.x, f.y, 3)) { f.x = CX + (f.x - CX) * 0.97; f.y = CY + (f.y - CY) * 0.97; }
  }
  function splash(x, y) { ripples.push({ x: x, y: y, t: 0 }); }
  function lift() {
    poi.down = false;
    splash(poi.x, poi.y);
    var on = [], w = 0;
    for (var i = 0; i < fish.length; i++) {
      var f = fish[i];
      if (Math.hypot(f.x - poi.x, (f.y - poi.y) * 1.2) <= PR - 1) { on.push(f); w += f.k.wt; }
    }
    if (!on.length) { sfx("splash"); poi.str = Math.max(0, poi.str - 0.04); return; }
    if (poi.str * 4 < w || poi.str <= 0.05) { tear(t("纸破了", "Torn")); return; }
    for (var j = 0; j < on.length; j++) {
      var g0 = on[j], pay = g0.k.pay + (NM.ev("lively") ? 1 : 0);
      fish.splice(fish.indexOf(g0), 1);
      respawn.push({ kind: g0.kind, t: 1.5 });
      bowl.push(g0.kind);
      caught++; earned += pay;
      NM.award(pay, poi.x, poi.y - 10);
    }
    sfx("catch");
    NM.burst(poi.x, poi.y, 8, PAPER, 40, 80);
    poi.str = Math.max(0, poi.str - 0.12 - w * 0.05);
  }
  function tear(msg) {
    poi.down = false; poi.torn = 0.8; papers--;
    sfx("tear"); game.shake(1, 0.1);
    NM.pops.push({ text: msg, x: poi.x, y: poi.y - 10, t: 0 });
    for (var i = 0; i < fish.length; i++) if (Math.hypot(fish[i].x - poi.x, fish[i].y - poi.y) < PR + 4) fish[i].flee = 1;
    if (papers <= 0) game.after(1.0, finish);
    else game.after(0.8, function () { poi.str = 1; });
  }
  async function finish() {
    if (done) return; done = true;
    var msg = caught ? t("捞到 {n} 条，+{t} 票", "{n} caught, +{t} tickets", { n: caught, t: earned }) : t("一条也没捞到", "None caught");
    if (await NM.roundOver("fish", msg, earned)) setup();
  }

  function drawTub(g) {
    g.rect(0, HUD, 160, 144 - HUD, INK);
    g.dither(0, HUD, 160, 144 - HUD, DARK, 1);
    NM.disc(g, CX, CY, RX + 4, RY + 4, MID);
    NM.disc(g, CX, CY, RX + 2, RY + 2, PAPER);
    NM.disc(g, CX, CY, RX, RY, DARK);
    /* a few slow glints on the water */
    for (var i = 0; i < 5; i++) {
      var a = game.time * 0.2 + i * 1.3, x = CX + Math.cos(a * 1.7 + i) * RX * 0.6, y = CY + Math.sin(a + i * 2) * RY * 0.5;
      g.rect(Math.round(x), Math.round(y), 3, 1, MID);
    }
    for (var r = 0; r < ripples.length; r++) {
      var q = ripples[r], k = q.t / 0.6;
      NM.ellipse(g, q.x, q.y, 3 + k * 10, 2 + k * 6, k < 0.5 ? PAPER : MID);
    }
  }
  function drawFish(g, f) {
    var c = Math.cos(f.h), s = Math.sin(f.h) * 0.75, L = f.k.len, W = f.k.w;
    for (var i = 0; i <= L; i++) {
      var u = i / L, half = W * Math.sin(Math.min(1, u * 1.4) * Math.PI) * (1 - u * 0.3);
      var bx = f.x + c * (L / 2 - i) , by = f.y + s * (L / 2 - i);
      var px = -s, py = c, wave = Math.sin(f.wig - u * 3) * u * 1.2;
      for (var w = -Math.ceil(half); w <= Math.ceil(half); w++) g.pixel(Math.round(bx + px * (w + wave)), Math.round(by + py * (w + wave)), f.k.tone);
    }
    /* the tail fans out behind */
    var tx = f.x - c * (L / 2 + 1), ty = f.y - s * (L / 2 + 1), fan = Math.sin(f.wig) * 1.5;
    g.pixel(Math.round(tx - s * (1.5 + fan)), Math.round(ty + c * (1.5 + fan)), f.k.tone === INK ? INK : MID);
    g.pixel(Math.round(tx + s * (1.5 - fan)), Math.round(ty - c * (1.5 - fan)), f.k.tone === INK ? INK : MID);
    if (f.kind !== "black") g.pixel(Math.round(f.x + c * (L / 2 - 1)), Math.round(f.y + s * (L / 2 - 1)), INK);
  }
  function drawPoi(g) {
    if (done) return;
    var x = Math.round(poi.x), y = Math.round(poi.y);
    var hx = x + 10, hy = y + 10;                  /* the handle points to the bottom right */
    if (poi.torn > 0) {
      NM.ellipse(g, x, y, PR, PR * 0.85, INK, null, true);
      g.line(x + 5, y + 5, hx + 6, hy + 6, INK);
      return;
    }
    if (poi.down) {
      /* under water: the paper shows through, fainter the wetter it is */
      g.dither(x - PR + 1, y - PR + 2, PR * 2 - 1, PR * 2 - 3, MID, poi.str > 0.5 ? 2 : 1);
      NM.ellipse(g, x, y, PR, PR * 0.85, INK, null, true);
    } else {
      NM.disc(g, x + 2, y + 3, PR, PR * 0.8, INK);
      NM.disc(g, x, y, PR - 1, PR * 0.85 - 1, PAPER);
      NM.ellipse(g, x, y, PR, PR * 0.85, INK, null, true);
    }
    g.line(x + 5, y + 5, hx + 6, hy + 6, INK);
    g.line(x + 6, y + 5, hx + 7, hy + 6, MID);
  }
  function drawSide(g) {
    NM.gauge(g, 150, 34, 4, 60, poi.str, null);
    g.text(t("纸", "P"), 152, 97, { align: "center", color: PAPER });
    for (var i = 0; i < papers; i++) { NM.disc(g, 9, 122 - i * 12, 4, 4, PAPER); NM.ellipse(g, 9, 122 - i * 12, 4, 4, INK); }
    /* the little bowl with what you caught */
    NM.disc(g, 146, 135, 12, 5, MID);
    NM.disc(g, 146, 135, 10, 3, DARK);
    for (var b = 0; b < Math.min(8, bowl.length); b++) g.rect(139 + (b % 4) * 4, 134 + Math.floor(b / 4) * 2, 3, 1, bowl[b] === "black" ? INK : PAPER);
  }

  game.scene("fish", {
    enter: function () {
      NM.current = "fish"; NM.bands = null; NM.fxClear(); setup();
      game.musicStop();
      game.ambience("stream", 0.25);
      NM.leave(function () { NM.quitRound(); }, t("剩下的纸网会作废", "The scoops left would be lost"));
      tipT = NM.S.tips.fish ? 0 : 5;
    },
    exit: function () { game.ambience(null); },
    update: function (dt) {
      NM.fxUpdate(dt);
      for (var r = ripples.length - 1; r >= 0; r--) { ripples[r].t += dt; if (ripples[r].t > 0.6) ripples.splice(r, 1); }
      for (var i = 0; i < fish.length; i++) moveFish(fish[i], dt);
      for (var q = respawn.length - 1; q >= 0; q--) { respawn[q].t -= dt; if (respawn[q].t <= 0) { fish.push(newFish(respawn[q].kind, true)); respawn.splice(q, 1); } }
      if (poi.torn > 0) poi.torn -= dt;
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 || game.pressed("a")) { tipT = 0; NM.S.tips.fish = 1; NM.save(); } else return; }
      if (NM.busy || done || papers <= 0 || poi.torn > 0) { poi.vx = poi.vy = 0; return; }
      var ox = poi.x, oy = poi.y;
      var dx = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0);
      var dy = (game.btn("down") ? 1 : 0) - (game.btn("up") ? 1 : 0);
      var sp = poi.down ? 30 : 60;
      poi.x += dx * sp * dt; poi.y += dy * sp * dt;
      var touch = NM.worldTap(true);
      if (touch) { poi.x = LoGame.lerp(poi.x, game.pointer.x, 0.35); poi.y = LoGame.lerp(poi.y, game.pointer.y - 10, 0.35); }
      poi.x = clamp(poi.x, CX - RX + 8, CX + RX - 8); poi.y = clamp(poi.y, CY - RY + 8, CY + RY - 6);
      poi.vx = (poi.x - ox) / Math.max(dt, 0.001); poi.vy = (poi.y - oy) / Math.max(dt, 0.001);
      var want = game.btn("a") || touch;
      if (want && !poi.down) { poi.down = true; splash(poi.x, poi.y); sfx("splash"); poi.str = Math.max(0, poi.str - 0.03); }
      else if (!want && poi.down) lift();
      if (poi.down) {
        var moving = Math.min(1, Math.hypot(poi.vx, poi.vy) / 30);
        var drain = (0.05 + moving * 0.35) * (NM.has("poi") ? 0.6 : 1);
        poi.str -= drain * dt;
        if (poi.str <= 0) { poi.str = 0; tear(t("泡烂了", "Soaked through")); }
      }
    },
    draw: function (g) {
      drawTub(g);
      var order = fish.slice().sort(function (a, b) { return a.k.len - b.k.len; });
      if (poi.down) drawPoi(g);
      for (var i = 0; i < order.length; i++) drawFish(g, order[i]);
      if (!poi.down) drawPoi(g);
      drawSide(g);
      NM.fxDraw(g);
      NM.hud(g, t("金鱼", "Goldfish") + (NM.ev("lively") ? " +1" : ""));
      if (tipT > 0) {
        NM.tip(g, [t("按住 A 放网，松手捞", "Hold A to dip, let go"), t("放稳别动，等鱼游上来", "Keep still for fish"), t("纸泡久了会破", "Wet paper tears")]);
      }
    }
  });
})();
