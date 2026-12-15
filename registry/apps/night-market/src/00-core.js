/* 地板夜市 / Night Market: the core. One night is twenty coins; every stall takes a coin a round and pays in
   tickets; the prize counter turns tickets into prizes and capsule toys. MIT License. Copyright (c) 2026 Haowei Wu.
   Everything is drawn on lo-game's 160 x 144 four-tone screen; on a phone the canvas grows around it and the
   extra rows are night sky above and pavement below (sdk/UI.md 13). */
var NM = {};
var INK = 0, DARK = 1, MID = 2, PAPER = 3;
var HUD = 14;                      /* the top strip of the world: night, coins, tickets */
var game = LoGame.create({
  width: 160, height: 144, lang: "zh", fill: true,
  bands: function (s, st) { (NM.bands || nightBands)(s, st); }
});
var T = game.t;
function t(zh, en, vars) { return T({ zh: zh, en: en }, vars); }
document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
NM.rnd = LoGame.rng((Date.now() >>> 0) ^ 0x5bd1e995);
function rand(a, b) { return a + NM.rnd.next() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* ---------------- the bands: night sky above the world, pavement under it ----------------
   Every pixel every call (LO-GAME.md 2.1). Stars twinkle slowly; a row of bulbs hangs at the foot of the sky. */
var STARS = [];
(function () { var r = LoGame.rng(7); for (var i = 0; i < 60; i++) STARS.push([r.next(), r.next(), r.next()]); })();
function nightBands(s, st) {
  var w = st.w, h = st.h, top = st.y, ground = st.y + st.worldH;
  s.clear(INK);
  for (var i = 0; i < STARS.length; i++) {
    var sx = Math.floor(STARS[i][0] * w), sy = Math.floor(STARS[i][1] * Math.max(0, top - 10));
    if (sy < top - 10 && Math.floor(game.time * 0.7 + STARS[i][2] * 6) % 5 !== 0) s.pixel(sx, sy, STARS[i][2] > 0.7 ? MID : DARK);
  }
  var f = NM.fest();
  if (f && f.moon && top > 30) NM.moon(s, Math.round(w * 0.78), Math.round((top - 12) / 2));
  if (top > 12) {                  /* a string of bulbs sagging along the bottom of the sky */
    var y0 = top - 9;
    for (var x = 0; x < w; x++) {
      var ph = (x % 40) / 40, sag = Math.round(Math.sin(ph * Math.PI) * 4);
      s.pixel(x, y0 + sag, DARK);
      if (x % 10 === 5) {
        var on = (Math.floor(game.time * 2) + Math.floor(x / 10)) % 3 !== 0;
        if (NM.lamps()) NM.lantern(s, x, y0 + sag + 1, on); else s.rect(x - 1, y0 + sag + 1, 3, 3, on ? PAPER : DARK);
      }
    }
  }
  if (st.x > 0) {                  /* a wide stage: the sides are the same night, with the pavement line */
    s.rect(0, ground - 14, st.x, 14, DARK);
    s.rect(st.x + st.worldW, ground - 14, w - st.x - st.worldW, 14, DARK);
  }
  if (h > ground) {
    s.rect(0, ground, w, h - ground, DARK);
    s.dither(0, ground, w, h - ground, INK, 1);
    for (var gx = (Math.floor(-game.time * 0) % 24); gx < w; gx += 24) s.rect(gx, ground + 2, 1, h - ground, INK);
    s.rect(0, ground, w, 1, INK);
  }
}
NM.nightBands = nightBands;

/* ---------------- the save ----------------
   {v: 1, night, coins, tix, nightTix, best, events: [ids], owned: {id: 1}, caps: {id: n}, tips: {}, me: look code | null,
    ate: {dish id: times eaten}, fw: tonight's fireworks reason | null, fwShown: night of the last show,
    fortune: {night, i} | null, goose: a goose at the ring toss tonight, carts: tonight's carts [ids], 19-keepers.js,
    show: tonight's show on the stage, "" | "puppet" | "acro", 38-stage.js,
    fest: the festival the night started on, "" or a key of NM.FESTS, 29-festivals.js,
    wheels: what you rented tonight, "" | "skates" | "board", wheelsOn: whether you have them on, 21-wheels.js,
    plush: {toy id: times won} from the claw machine, clawMiss: its goes in a row with nothing won, 39-claw.js,
    home: {yard kid id: 1} gone home crying tonight, 22-yard.js}
   me is how you look on the street (src/25-me.js); a code that does not read is dropped, the default look comes back.
   A save that cannot be read, or one from a newer version, is never written over (SPEC.md 8). */
var SAVE_V = 1;
NM.S = null; NM.saveOk = false; NM.saveMsg = null;
function freshSave() {
  return { v: SAVE_V, night: 0, coins: 0, tix: 0, nightTix: 0, best: 0, events: [], owned: {}, caps: {}, tips: {}, played: 0, prizes: 0, endShown: 0, me: null, ate: {}, fw: null, fwShown: 0, fortune: null, goose: false, carts: [], show: "", fest: "", wheels: "", wheelsOn: false, plush: {}, clawMiss: 0, home: {} };
}
NM.load = function () {
  return game.load("save").then(function (v) {
    if (v == null) { NM.S = freshSave(); NM.saveOk = true; return; }
    if (typeof v !== "object" || typeof v.v !== "number") { NM.S = freshSave(); NM.saveMsg = t("存档格式不对，这次不保存", "Bad save: not saving"); return; }
    if (v.v > SAVE_V) { NM.S = freshSave(); NM.saveMsg = t("新版本的存档，这次不保存", "Newer save: not saving"); return; }
    var S = freshSave();
    ["night", "coins", "tix", "nightTix", "best", "played", "prizes", "endShown", "fwShown", "clawMiss"].forEach(function (k) { if (typeof v[k] === "number" && v[k] >= 0) S[k] = Math.floor(v[k]); });
    if (Array.isArray(v.events)) S.events = v.events.filter(function (e) { return typeof e === "string"; }).slice(0, 3);
    ["owned", "caps", "tips", "ate", "plush"].forEach(function (k) { if (v[k] && typeof v[k] === "object") S[k] = v[k]; });
    if (typeof v.fw === "string" && NM.FW_TEXT[v.fw]) S.fw = v.fw;
    if (typeof v.goose === "boolean") S.goose = v.goose;
    /* a night started by an older version had no carts or show yet: roll them now, as if the night had just begun */
    if (v.show === "" || v.show === "puppet" || v.show === "acro") S.show = v.show;
    else if (S.night > 0) S.show = NM.rollShow(S.night);
    if (Array.isArray(v.carts)) S.carts = v.carts.filter(function (c, i, a) { return NM.CARTS.indexOf(c) >= 0 && a.indexOf(c) === i; }).slice(0, 2);
    if (S.night > 0 && !(S.carts && S.carts.length)) S.carts = NM.rollCarts(S.night);   /* never a night with no cart */
    if (typeof v.fest === "string" && NM.FESTS[v.fest]) S.fest = v.fest;
    if (typeof v.wheels === "string" && NM.WHEELS[v.wheels]) { S.wheels = v.wheels; S.wheelsOn = v.wheelsOn === true; }
    if (v.home && typeof v.home === "object") ["spark", "sparkler", "kite", "watchkid"].forEach(function (k) { if (v.home[k] === 1) S.home[k] = 1; });
    if (v.fortune && typeof v.fortune.night === "number" && NM.FORTUNES[v.fortune.i]) S.fortune = { night: v.fortune.night, i: v.fortune.i };
    if (typeof v.me === "string" && NMPeople.decode(v.me).look) S.me = v.me;
    NM.S = S; NM.saveOk = true;
  }, function () { NM.S = freshSave(); NM.saveMsg = t("存档读不出，这次不保存", "Save unreadable: not saving"); });
};
NM.save = function () {
  if (!NM.saveOk || !NM.S) return;
  game.save("save", NM.S);
  try { if (typeof PAD !== "undefined" && PAD.setSchema) PAD.setSchema(SAVE_V); } catch (e) {}
};

/* ---------------- tonight: coins, events and perks ---------------- */
NM.EVENTS = [
  { id: "hoop2", zh: "套圈摊票翻倍", en: "Ring toss pays double" },
  { id: "wind", zh: "起风了，圈会偏", en: "Windy: rings drift" },
  { id: "shots", zh: "气球摊多送 2 发", en: "Balloons: 2 extra shots" },
  { id: "lively", zh: "金鱼特别活泼，每条多 1 票", en: "Lively fish: +1 ticket each" },
  { id: "lucky", zh: "弹珠台中间格翻倍", en: "Marble board: centre slot x2" },
  { id: "capsale", zh: "扭蛋便宜 5 票", en: "Capsules 5 tickets off" }
];
NM.has = function (id) { return !!(NM.S && NM.S.owned[id]); };
NM.ev = function (id) { return !!(NM.S && NM.S.events.indexOf(id) >= 0); };
NM.eventText = function (id) { for (var i = 0; i < NM.EVENTS.length; i++) if (NM.EVENTS[i].id === id) return T(NM.EVENTS[i]); return ""; };
NM.coinsPerNight = function () { return 20 + (NM.has("cat") ? 1 : 0); };
NM.startNight = function () {
  var S = NM.S;
  S.night += 1; S.coins = NM.coinsPerNight(); S.nightTix = 0; NM.sour = {};
  var r = LoGame.rng(S.night * 7919 + 13), pool = NM.EVENTS.map(function (e) { return e.id; }), ev = [];
  /* wind and double pay never fall on the same night: one stall at a time gets the story */
  while (ev.length < 2) {
    var e = pool.splice(Math.floor(r.next() * pool.length), 1)[0];
    if ((e === "wind" && ev.indexOf("hoop2") >= 0) || (e === "hoop2" && ev.indexOf("wind") >= 0)) continue;
    ev.push(e);
  }
  S.events = ev;
  S.fw = NM.fwReason(NM.today());   /* 27-fireworks.js: weekends, 元旦, 除夕 and 初一 by the phone's date */
  S.goose = LoGame.rng(S.night * 4441 + 17).next() < 0.35;   /* about one night in three a goose walks the ring toss's mat */
  S.carts = NM.rollCarts(S.night);   /* 19-keepers.js: one or two carts at the far end of the upper lane */
  S.fest = NM.festOf(NM.today());   /* 29-festivals.js: 过年, 元宵, 端午, 七夕 or 中秋 by the phone's date */
  S.show = NM.rollShow(S.night);   /* 38-stage.js: about one night in three, shadow puppets or acrobats */
  S.wheels = ""; S.wheelsOn = false;   /* 21-wheels.js: the rental is for one night */
  S.home = {};   /* 22-yard.js: the kids who went home crying are back */
  NM.save();
};
NM.payCoin = function () {
  if (NM.S.coins <= 0) return false;
  NM.S.coins -= 1; NM.S.played += 1; NM.save(); return true;
};

/* ---------------- tickets: the counter pops and the printer ticks ---------------- */
NM.pops = [];
NM.award = function (n, x, y) {
  if (n <= 0) return;
  NM.S.tix += n; NM.S.nightTix += n;
  if (NM.S.nightTix > NM.S.best) NM.S.best = NM.S.nightTix;
  NM.pops.push({ text: "+" + n, x: x, y: y, t: 0 });
  var k = Math.min(n, 8);
  for (var i = 0; i < k; i++) game.after(0.06 * i, function () { sfx("ticket"); });
  NM.save();
};

/* ---------------- particles: small, few, gone in half a second ---------------- */
NM.parts = [];
NM.burst = function (x, y, n, tone, speed, grav) {
  for (var i = 0; i < n; i++) {
    var a = rand(0, Math.PI * 2), v = rand(speed * 0.4, speed);
    NM.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: rand(0.3, 0.6), tone: tone, g: grav == null ? 160 : grav });
  }
};
NM.fxUpdate = function (dt) {
  for (var i = NM.parts.length - 1; i >= 0; i--) {
    var p = NM.parts[i];
    p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) NM.parts.splice(i, 1);
  }
  for (var j = NM.pops.length - 1; j >= 0; j--) { NM.pops[j].t += dt; if (NM.pops[j].t > 1.1) NM.pops.splice(j, 1); }
};
NM.fxDraw = function (g) {
  for (var i = 0; i < NM.parts.length; i++) { var p = NM.parts[i]; g.pixel(p.x, p.y, p.tone); }
  for (var j = 0; j < NM.pops.length; j++) {
    var q = NM.pops[j], yy = q.y - Math.min(1, q.t * 2) * 12;
    if (q.t < 0.9 || Math.floor(q.t * 20) % 2) g.text(q.text, q.x, yy, { align: "center", color: PAPER, shadow: INK });
  }
};
NM.fxClear = function () { NM.parts.length = 0; NM.pops.length = 0; };

/* ---------------- the HUD strip at the top of the world ---------------- */
NM.hud = function (g, left) {
  g.rect(0, 0, 160, HUD, INK);
  g.rect(0, HUD - 1, 160, 1, DARK);
  if (left) g.text(left, 3, 1, { color: PAPER });
  var right = t("币{c} 票{n}", "C{c} T{n}", { c: NM.S.coins, n: NM.S.tix });
  g.text(right, 157, 1, { color: PAPER, align: "right" });
};

/* ---------------- drawing helpers ---------------- */
/* a sprite scaled about its bottom middle (nearest neighbour), for the ring toss's depth */
NM.spriteScaled = function (g, spr, cx, by, sc, opt) {
  var dw = Math.max(1, Math.round(spr.w * sc)), dh = Math.max(1, Math.round(spr.h * sc));
  var x0 = Math.round(cx - dw / 2), y0 = Math.round(by - dh), solid = opt && opt.color != null ? opt.color : null, flip = !!(opt && opt.flip);
  for (var y = 0; y < dh; y++) {
    var sy = Math.min(spr.h - 1, Math.floor(y * spr.h / dh));
    for (var x = 0; x < dw; x++) {
      var sx = Math.min(spr.w - 1, Math.floor(x * spr.w / dw));
      var v = spr.px[sy * spr.w + (flip ? spr.w - 1 - sx : sx)];
      if (v !== 255) g.pixel(x0 + x, y0 + y, solid != null ? solid : v);
    }
  }
};
/* an ellipse outline; part: "back" draws the far (upper) half, "front" the near half, else the whole */
NM.ellipse = function (g, cx, cy, rx, ry, tone, part, thick) {
  var n = Math.max(16, Math.ceil((rx + ry) * 3));
  for (var i = 0; i < n; i++) {
    var a = i / n * Math.PI * 2, s = Math.sin(a);
    if (part === "back" && s > 0) continue;
    if (part === "front" && s <= 0) continue;
    var x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + s * ry);
    g.pixel(x, y, tone);
    if (thick) g.pixel(x, y + 1, tone);
  }
};
NM.disc = function (g, cx, cy, rx, ry, tone) {
  for (var y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    var f = 1 - (y * y) / (ry * ry); if (f < 0) continue;
    var hw = Math.round(rx * Math.sqrt(f));
    g.rect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1, tone);
  }
};
/* a stall's first-time tip: a window as wide as the screen allows, every line wrapped inside it and centred, the last
   line quieter. Long words or a narrow font never run past the window's edges. */
NM.tip = function (g, lines, y) {
  var W = 148, inner = W - 12, rows = [];
  lines.forEach(function (l, i) { g.wrap(l, inner).forEach(function (w) { rows.push({ text: w, last: i === lines.length - 1 }); }); });
  var lh = 13, h = rows.length * lh + 8, top = y == null ? Math.round(62 - h / 2) : y;
  g.window(80 - W / 2, top, W, h);
  rows.forEach(function (r, i) { g.text(r.text, 80, top + 5 + i * lh, { align: "center", color: r.last ? DARK : INK }); });
};
/* a gauge: a frame, a fill, and optional tick marks (fractions 0-1 from the bottom) */
NM.gauge = function (g, x, y, w, h, frac, ticks) {
  g.rect(x - 1, y - 1, w + 2, h + 2, INK);
  g.rect(x, y, w, h, DARK);
  var fh = Math.round(h * clamp(frac, 0, 1));
  g.rect(x, y + h - fh, w, fh, PAPER);
  if (ticks) for (var i = 0; i < ticks.length; i++) {
    var ty = y + h - Math.round(h * ticks[i]);
    g.rect(x - 3, ty, 2, 1, PAPER); g.rect(x + w + 1, ty, 2, 1, PAPER);
  }
};

/* ---------------- sounds: soft, they repeat a lot ---------------- */
NM.SFX = {
  ticket: { wave: "triangle", from: 1500, to: 1500, ms: 30, vol: 0.25 },
  coin: { wave: "triangle", from: 900, to: 1800, ms: 90, vol: 0.4 },
  step: { wave: "noise", from: 300, to: 200, ms: 25, vol: 0.12 },
  roll: { wave: "noise", from: 160, to: 130, ms: 60, vol: 0.07 },
  whoosh: { wave: "noise", from: 900, to: 300, ms: 260, attack: 60, vol: 0.3 },
  charge: { wave: "triangle", from: 300, to: 300, ms: 40, vol: 0.15 },
  clink: { wave: "square", duty: 1, from: 1900, to: 1600, ms: 80, vol: 0.22 },
  thud: { wave: "noise", from: 180, to: 60, ms: 120, vol: 0.35 },
  ringed: { wave: "triangle", from: 660, to: 1320, ms: 220, vol: 0.45 },
  pop: { wave: "noise", from: 2400, to: 300, ms: 110, attack: 1, vol: 0.55 },
  shot: { wave: "noise", from: 1200, to: 500, ms: 60, attack: 1, vol: 0.3 },
  plink: { wave: "triangle", from: 1200, to: 1100, ms: 40, vol: 0.2 },
  splash: { wave: "noise", from: 700, to: 200, ms: 220, attack: 10, vol: 0.3 },
  tear: { wave: "noise", from: 500, to: 2000, ms: 160, attack: 1, vol: 0.4 },
  catch: { wave: "triangle", from: 520, to: 1040, ms: 160, vol: 0.4 },
  spring: { wave: "triangle", from: 200, to: 700, ms: 120, vol: 0.3 },
  pin: { wave: "triangle", from: 2200, to: 2000, ms: 20, vol: 0.12 },
  jackpot: { wave: "square", duty: 1, from: 520, to: 1560, ms: 500, vol: 0.3, vibrato: { depth: 0.5, rate: 12 } },
  crank: { wave: "noise", from: 400, to: 300, ms: 90, attack: 5, vol: 0.3 },
  open: { wave: "triangle", from: 400, to: 1200, ms: 200, vol: 0.4 },
  nope: { wave: "triangle", from: 300, to: 180, ms: 160, vol: 0.3 },
  honk: { wave: "square", duty: 1, from: 440, to: 330, ms: 180, vol: 0.28, vibrato: { depth: 0.3, rate: 28 } },
  drop: { wave: "triangle", from: 1600, to: 900, ms: 50, vol: 0.2 },
  spill: { wave: "square", duty: 1, from: 1300, to: 1500, ms: 50, vol: 0.18 }
};
var padSfx = game.sfx;
game.sfx = function (s) { padSfx(typeof s === "string" && NM.SFX[s] ? NM.SFX[s] : s); };
function sfx(id) { game.sfx(id); }

/* ---------------- ◂ and HOME (UI.md 8.1, LO-GAME.md 5) ---------------- */
var backFn = null;
function onBack() { if (backFn) backFn(); }
NM.leave = function (fn, guardText) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn || null;
  PAD.guard(guardText || null);
};
/* a press that starts on the scenery is not a tap on the world (LO-GAME.md 2.1) */
NM.worldTap = function (held) {
  var p = game.pointer, st = game.stage;
  return (held ? p.down : p.pressed) &&
    p.stageX >= st.x && p.stageX < st.x + game.width && p.stageY >= st.y && p.stageY < st.y + game.height;
};
NM.busy = false;

/* a stall's round is over: say what it paid, then play again or walk back out */
/* the stall keeper's word on the round (owner, 2026-12-14): warm after an ordinary round, kind after nothing,
   and a little sour after a round that took a lot of tickets, all for laughs. GREAT is a round's tickets that
   count as a lot at each stall; guesses from what a round can pay, to tune by playing. After such a round the
   keeper's face stays sour for the rest of the night (19-keepers.js). */
NM.OWNER = {
  none: [["下次一定行！", "Next time, for sure!"], ["手感还没来嘛。", "Not warmed up yet."], ["我看好你！", "I believe in you!"]],
  ok: [["不错嘛！", "Not bad at all!"], ["有两下子！", "You've got a knack!"], ["手气正旺啊！", "You're on a roll!"]],
  great: [["打得真好啊……", "Nicely played..."], ["我的票啊……", "My poor tickets..."], ["来砸场子的吧……", "Here to ruin me?"]]
};
NM.GREAT = { hoop: 20, balloon: 14, fish: 15, marble: 20, pusher: 14, rc: 10, boat: 9, claw: 2, candy: 15 };
NM.GOOSE_LINE = ["我的鹅啊……", "My goose..."];   /* what the ring toss's keeper says when the goose runs off with a ring */
NM.ownerMood = function (stall, earned) {
  return !(earned > 0) ? "none" : earned >= (NM.GREAT[stall] || 99) ? "great" : "ok";
};
NM.roundOver = async function (stall, summary, earned, said) {
  NM.busy = true;
  var items = [t("再来一局（1 币）", "Again (1 coin)"), t("回到街上", "Back to the street")];
  if (NM.S.coins <= 0) items = [t("回到街上", "Back to the street")];
  var lines = NM.OWNER[NM.ownerMood(stall, earned)], line = said || lines[Math.floor(NM.rnd.next() * lines.length)];
  NM.ownerSaid = { stall: stall, mood: NM.ownerMood(stall, earned), line: line };
  if (NM.ownerSaid.mood === "great") NM.sour[stall] = 1;
  game.push(NM.keeperBox(NM.stall(stall), t(line[0], line[1])));
  var i = await game.choose(items, { title: summary, cancel: true, y: NM.MENU_Y });
  game.pop();
  NM.busy = false;
  if (NM.S.coins > 0 && i === 0) {
    if (NM.payCoin()) { sfx("coin"); return true; }
  }
  game.go("street", { at: stall, from: stall });
  return false;
};
