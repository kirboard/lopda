/* 地板夜市 / Night Market: roller skates and skateboards (owner, 2026-12-15). The lower lane's empty spot is now a
   rental: one coin buys skates or a board for the rest of the night (save.wheels, save.wheelsOn). On wheels you
   speed up and coast instead of stepping, about twice as fast as walking; the board is a touch faster and glides
   longer, the skates stop sooner. Rolling fast into someone knocks you both down. The rules here are pure, so the
   tests can drive them; 20-street.js moves you, draws you and does the falling. MIT License. */
NM.WHEELS = {
  skates: { max: 100, acc: 230, drag: 120, name: { zh: "轮滑鞋", en: "Skates" } },
  board: { max: 112, acc: 160, drag: 60, name: { zh: "滑板", en: "Board" } }
};
NM.WALK_SPEED = 52;
NM.FALL_SPEED = 66;   /* faster than this into someone and you both fall; slower, you just roll past */
NM.FALL_TIME = 1.4;   /* how long you lie there */
NM.DOWN_TIME = 2.2;   /* how long they do */
/* what you have on now, or null */
NM.onWheels = function () { var S = NM.S; return S && S.wheelsOn && NM.WHEELS[S.wheels] ? S.wheels : null; };
/* one frame of rolling: speed up towards the way you push, coast to a stop when you let go */
NM.glide = function (v, dx, dy, dt, kind) {
  var W = NM.WHEELS[kind], len = Math.sqrt(dx * dx + dy * dy), x = v.x, y = v.y;
  if (len) {
    var tx = dx / len * W.max - x, ty = dy / len * W.max - y, d = Math.sqrt(tx * tx + ty * ty), k = Math.min(1, W.acc * dt / (d || 1));
    x += tx * k; y += ty * k;
  } else {
    var s = Math.sqrt(x * x + y * y), n = Math.max(0, s - W.drag * dt);
    if (s > 0) { x *= n / s; y *= n / s; }
  }
  return { x: x, y: y };
};
NM.speed = function (v) { return Math.sqrt(v.x * v.x + v.y * v.y); };
/* the person you run into this frame, if you are fast enough: someone of the cast, standing up, close to your feet
   and ahead of you, not a cat or a dog (they dodge) */
NM.bump = function (p, crowd) {
  if (NM.speed(p.v) <= NM.FALL_SPEED) return null;
  for (var i = 0; i < crowd.length; i++) {
    var w = crowd[i];
    if (!w.who || w.down > 0) continue;
    var dx = w.x - p.x, dy = w.y - p.y;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 5 && dx * p.v.x + dy * p.v.y >= 0) return w;
  }
  return null;
};
/* a kid in the backyard you run into this frame: kids never fall. One (the yo-yo kid) takes your wheels off you, the
   others cry and go home to their mums for the night (owner, 2026-12-15); 20-street.js does what follows */
NM.KID_SPEED = 40;   /* kids are small and slow to dodge: a gentler roll reaches them, and they stand in a wider box */
NM.bumpKid = function (p, things) {
  if (NM.speed(p.v) <= NM.KID_SPEED) return null;
  for (var i = 0; i < things.length; i++) {
    var o = things[i];
    if (!o.kid || o.leaving) continue;
    var dx = o.x - p.x, dy = o.y - p.y;
    if (Math.abs(dx) < 11 && Math.abs(dy) < 8 && dx * p.v.x + dy * p.v.y >= 0) return o;
  }
  return null;
};
/* a person lying down: their side picture turned a quarter, head towards where they fell. Kept per picture. */
NM.lying = function (spr) {
  if (spr.lying) return spr.lying;
  var w = spr.h, h = spr.w, px = new Uint8Array(w * h);
  for (var y = 0; y < spr.h; y++) for (var x = 0; x < spr.w; x++) px[x * w + (spr.h - 1 - y)] = spr.px[y * spr.w + x];
  /* trim the empty rows the side picture had either side of the body */
  var top = h, bot = -1;
  for (var r = 0; r < h; r++) for (var c = 0; c < w; c++) if (px[r * w + c] !== 255) { if (r < top) top = r; if (r > bot) bot = r; }
  if (bot < top) { top = 0; bot = h - 1; }
  var hh = bot - top + 1, out = new Uint8Array(w * hh);
  for (var r2 = 0; r2 < hh; r2++) for (var c2 = 0; c2 < w; c2++) out[r2 * w + c2] = px[(r2 + top) * w + c2];
  spr.lying = { w: w, h: hh, px: out };
  return spr.lying;
};
/* what is under your feet: two small skates, or a board along the way you face */
NM.drawWheels = function (g, kind, x, y, face, t) {
  var spin = Math.floor(t * 12) % 2;
  if (kind === "skates") {
    var side = face === "left" || face === "right";
    for (var i = 0; i < 2; i++) {
      var sx = side ? x - 4 + i * 2 : x - 4 + i * 5;
      g.rect(sx, y - 2, 4, 2, DARK); g.pixel(sx + (spin ? 0 : 3), y, MID); g.pixel(sx + (spin ? 3 : 0), y, INK);
    }
  } else if (face === "left" || face === "right") {
    g.rect(x - 8, y - 1, 16, 2, MID); g.pixel(x - 8, y - 2, MID); g.pixel(x + 7, y - 2, MID);
    g.pixel(x - 5, y + 1, spin ? PAPER : DARK); g.pixel(x + 4, y + 1, spin ? DARK : PAPER);
  } else {
    g.rect(x - 2, y - 4, 5, 8, MID); g.rect(x - 2, y - 4, 5, 1, DARK);
    g.pixel(x - 3, y - 2, INK); g.pixel(x + 3, y - 2, INK); g.pixel(x - 3, y + 2, INK); g.pixel(x + 3, y + 2, INK);
  }
};
/* on the rental's counter: two boards on the back wall, skates in a row on the shelf */
NM.drawRental = function (g, sx, w, t) {
  for (var b = 0; b < 2; b++) {
    var bx = sx + 10 + b * 10;
    g.rect(bx, 58, 5, 28, b ? MID : PAPER); g.rect(bx, 58, 5, 1, DARK); g.rect(bx, 85, 5, 1, DARK);
    g.pixel(bx - 1, 62, INK); g.pixel(bx + 5, 62, INK); g.pixel(bx - 1, 81, INK); g.pixel(bx + 5, 81, INK);
  }
  for (var k = 0; k < 3; k++) {
    var kx = sx + 32 + k * 9, ky = 80;
    g.rect(kx, ky - 6, 4, 6, PAPER); g.rect(kx, ky - 1, 7, 2, PAPER); g.rect(kx, ky + 1, 7, 1, DARK);
    g.pixel(kx + 1, ky + 2, Math.floor(t * 2 + k) % 3 ? MID : PAPER); g.pixel(kx + 5, ky + 2, MID);
  }
  g.rect(sx + 30, 87, 30, 1, DARK);
};
/* the rental stall: rent for the night, or take them off, put them back on, swap */
NM.rentWheels = async function () {
  var S = NM.S, W = NM.WHEELS, kinds = ["skates", "board"];
  if (!W[S.wheels]) {
    if (S.coins <= 0) { await game.say(t("今晚的币用完了，租不了。", "No coins left tonight.")); return; }
    var i = await game.choose([t("轮滑鞋（1 币）", "Skates (1 coin)"), t("滑板（1 币）", "Board (1 coin)"), t("算了", "Not now")],
      { title: t("1 币租一晚，随便滑", "1 coin: ride all night") });
    if (i < 0 || i > 1 || !NM.payCoin()) return;
    sfx("coin"); S.wheels = kinds[i]; S.wheelsOn = true; NM.save();
    await game.say(t("穿好了。滑快了撞到人，两个人都会摔。", "All set. Hit someone fast and you both go down."));
    return;
  }
  var other = S.wheels === "skates" ? "board" : "skates";
  var j = await game.choose([S.wheelsOn ? t("脱下来", "Take them off") : t("穿上", "Put them on"),
    t("换成{k}", "Swap for {k}", { k: T(W[other].name) }), t("算了", "Not now")], { title: t("今晚已经租了{k}", "{k}: yours tonight", { k: T(W[S.wheels].name) }) });
  if (j === 0) { S.wheelsOn = !S.wheelsOn; sfx("tap"); NM.save(); }
  else if (j === 1) { S.wheels = other; S.wheelsOn = true; sfx("ok"); NM.save(); }
};
