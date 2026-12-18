/* 地板夜市 / Night Market people: a person's look as a short code, drawn from code in the four tones.
 * Shared by the game and the character page (special/floor-market/), so a look always draws the same in both.
 * A look is a set of small numbers (FIELDS); encode() packs them into a 14-character code "N1-..." with a check;
 * decode() gives them back or says what is wrong. render() draws one person: "full" 64 x 96 (talking) or
 * "street" 27 x 40 (walking), facing front, back or right (the game mirrors it for left), frames 0-2. The person
 * is 48 / 20 wide and stands at the left; the rest is room for what they hold, so an umbrella or a kite fits.
 * render() also returns ax, the column under the person's middle, to place them by their feet.
 * Pixels are tone indices 0 ink, 1 dark, 2 mid, 3 paper and 255 for clear.
 * Entries are what a forum reply carries: {v, id, look, lines, npc?, k}; checkEntry() says whether the game may use one.
 * npc: true is the person's yes to walking in other Lo-PDA apps too; without it they stay in the Night Market.
 * Plain ES5, no DOM. MIT License, see LICENSE. */
var NMPeople = (function () {
  "use strict";

  // ---- fields ---------------------------------------------------------------------------------------------
  // [key, bits, options (zh / en)]. The order and the bits are the code's format: append only, never reorder.
  function o(zh, en) { return [zh, en]; }
  var TONES = [o("黑", "black"), o("深", "dark"), o("浅", "light"), o("白", "white")];
  var FIELDS = [
    ["sex", 1, [o("男", "man"), o("女", "woman")]],
    ["skin", 1, [o("浅", "light"), o("深", "deep")]],
    ["height", 4, range(9)],
    ["build", 4, range(9)],
    ["head", 3, [o("圆", "round"), o("鹅蛋", "oval"), o("方", "square"), o("宽", "wide"), o("长", "long")]],
    ["hair", 4, [o("光头", "bald"), o("寸头", "crew"), o("偏分", "side part"), o("刺头", "spiky"), o("锅盖", "bowl"),
      o("中分", "middle part"), o("长直", "long"), o("马尾", "ponytail"), o("双马尾", "twin tails"), o("丸子头", "bun"),
      o("波波头", "bob"), o("卷发", "curly"), o("莫西干", "mohawk"), o("大波浪", "waves"), o("辫子", "braid"),
      o("背头", "slicked back")]],
    ["hairTone", 2, TONES],
    ["eyes", 4, [o("豆豆眼", "dots"), o("大眼", "big"), o("笑眼", "smiling"), o("困", "sleepy"), o("瞪", "wide"),
      o("眯眯眼", "narrow"), o("星星眼", "sparkly"), o("眨眼", "wink"), o("猫眼", "cat"), o("黑眼圈", "tired")]],
    ["brows", 3, [o("无", "none"), o("平", "straight"), o("弯", "arched"), o("浓", "thick"), o("凶", "fierce"),
      o("八字", "worried")]],
    ["mouth", 3, [o("微笑", "smile"), o("一字", "flat"), o("大笑", "grin"), o("哦", "oh"), o("猫嘴", "cat"),
      o("坏笑", "smirk"), o("龇牙", "teeth"), o("吐舌", "tongue")]],
    ["beard", 2, [o("无", "none"), o("胡茬", "stubble"), o("小胡子", "moustache"), o("络腮胡", "full beard")]],
    ["glasses", 3, [o("无", "none"), o("圆框", "round"), o("方框", "square"), o("墨镜", "shades"), o("半框", "half rim"),
      o("大圆框", "big round"), o("一字墨镜", "visor"), o("星星眼镜", "star")]],
    ["hat", 4, [o("无", "none"), o("鸭舌帽", "cap"), o("毛线帽", "beanie"), o("草帽", "straw hat"), o("渔夫帽", "bucket hat"),
      o("猫耳", "cat ears"), o("礼帽", "fedora"), o("厨师帽", "chef hat"), o("蝴蝶结", "bow"), o("耳机", "headphones"),
      o("贝雷帽", "beret"), o("小花", "flower")]],
    ["hatTone", 2, TONES],
    ["top", 4, [o("T恤", "T-shirt"), o("长袖", "long sleeves"), o("衬衫", "shirt"), o("卫衣", "hoodie"), o("夹克", "jacket"),
      o("毛衣", "sweater"), o("背心", "tank top"), o("连衣裙", "dress"), o("长风衣", "long coat"), o("围裙", "apron"),
      o("球衣", "jersey"), o("马甲", "vest"), o("羽绒服", "puffer"), o("水手服", "sailor")]],
    ["topTone", 2, TONES],
    ["topPat", 2, [o("纯色", "plain"), o("条纹", "stripes"), o("波点", "dots"), o("格子", "checks")]],
    ["bottom", 4, [o("长裤", "trousers"), o("短裤", "shorts"), o("短裙", "skirt"), o("长裙", "long skirt"),
      o("牛仔裤", "jeans"), o("工装裤", "cargo"), o("阔腿裤", "wide legs"), o("紧身裤", "leggings"), o("百褶裙", "pleats"),
      o("七分裤", "cropped")]],
    ["bottomTone", 2, TONES],
    ["shoes", 3, [o("球鞋", "sneakers"), o("靴子", "boots"), o("凉鞋", "sandals"), o("皮鞋", "leather"), o("拖鞋", "slippers"),
      o("高帮鞋", "high tops")]],
    ["shoeTone", 2, TONES],
    ["prop", 5, [o("无", "none"), o("气球", "balloon"), o("糖葫芦", "candied haws"), o("手机", "phone"), o("手提包", "handbag"),
      o("双肩包", "backpack"), o("雨伞", "umbrella"), o("扇子", "fan"), o("奶茶", "bubble tea"), o("冰淇淋", "ice cream"),
      o("相机", "camera"), o("吉他", "guitar"), o("小旗", "flag"), o("灯笼", "lantern"), o("花束", "flowers"), o("书", "book"),
      o("滑板", "skateboard"), o("风筝", "kite"), o("棉花糖", "cotton candy"), o("风车", "pinwheel"), o("小狗", "puppy")]]
  ];
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push([String(i + 1), String(i + 1)]); return a; }
  var F = {};
  FIELDS.forEach(function (f) { F[f[0]] = { bits: f[1], max: f[2].length - 1, opts: f[2] }; });

  // ---- the code ---------------------------------------------------------------------------------------------
  // 64 bits of fields + 6 bits of check = 70 bits = 14 letters of base 32 (no I L O U, so it reads aloud).
  var B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", PREFIX = "N1-", LEN = 14;
  function defaults() {
    var l = {}; FIELDS.forEach(function (f) { l[f[0]] = 0; });
    l.height = 4; l.build = 3; l.hair = 2; l.topTone = 3; l.bottomTone = 1; l.shoeTone = 0; l.hatTone = 1;
    return l;
  }
  function check(groups) { var s = 7; for (var i = 0; i < groups.length; i++) s = (s * 31 + groups[i] + i) % 64; return s; }
  function encode(look) {
    var bits = [];
    FIELDS.forEach(function (f) {
      var v = look[f[0]] | 0;
      if (v < 0 || v > F[f[0]].max) v = 0;
      for (var b = f[1] - 1; b >= 0; b--) bits.push((v >> b) & 1);
    });
    var g = [], i, j, v;
    for (i = 0; i < 64; i += 5) { v = 0; for (j = 0; j < 5; j++) v = v * 2 + (bits[i + j] || 0); g.push(v); }
    // 13 groups hold 65 bits (the last one bit spare); the check takes 6 bits over the 14th letter and the spare bit.
    var c = check(g);
    g[12] = (g[12] & 30) | (c >> 5);
    g.push(c & 31);
    var s = PREFIX;
    for (i = 0; i < g.length; i++) s += B32.charAt(g[i]);
    return s;
  }
  // -> {look} or {err: "prefix" | "length" | "letter" | "check" | "range", field?}
  function decode(code) {
    var s = String(code || "").toUpperCase().replace(/[\s-]/g, "");
    if (s.slice(0, 2) !== "N1") return { err: "prefix" };
    s = s.slice(2).replace(/O/g, "0").replace(/[IL]/g, "1");
    if (s.length !== LEN) return { err: "length" };
    var g = [], i, j;
    for (i = 0; i < LEN; i++) { j = B32.indexOf(s.charAt(i)); if (j < 0) return { err: "letter" }; g.push(j); }
    var c = ((g[12] & 1) << 5) | g[13], data = g.slice(0, 13);
    data[12] = g[12] & 30;
    if (check(data) !== c) return { err: "check" };
    var bits = [];
    for (i = 0; i < 13; i++) for (j = 4; j >= 0; j--) bits.push((data[i] >> j) & 1);
    var look = {}, p = 0;
    for (i = 0; i < FIELDS.length; i++) {
      var f = FIELDS[i], v = 0;
      for (j = 0; j < f[1]; j++) v = v * 2 + bits[p++];
      if (v > F[f[0]].max) return { err: "range", field: f[0] };
      look[f[0]] = v;
    }
    return { look: look };
  }

  // ---- random looks ---------------------------------------------------------------------------------------
  function rngOf(seed) { // mulberry32
    var a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function pick(r, n) { return Math.floor(r() * n); }
  // A believable passer-by: most people wear nothing on the head and carry nothing, few wear a chef's hat.
  function random(r) {
    r = r || Math.random;
    var l = {};
    FIELDS.forEach(function (f) { l[f[0]] = pick(r, F[f[0]].max + 1); });
    var woman = l.sex === 1;
    l.height = clamp(Math.round(4 + (r() + r() + r() - 1.5) * 3) + (woman ? -1 : 1), 0, 8);
    l.build = clamp(Math.round(3 + (r() + r() - 1) * 4), 0, 8);
    var hairs = woman ? [2, 5, 6, 7, 8, 9, 10, 11, 13, 14, 4, 1] : [1, 2, 3, 4, 0, 15, 5, 11, 12, 1, 2, 3];
    l.hair = hairs[pick(r, hairs.length)];
    l.hairTone = [0, 0, 0, 1, 1, 2, 3][pick(r, 7)];
    l.beard = woman || r() < 0.75 ? 0 : 1 + pick(r, 3);
    l.glasses = r() < 0.65 ? 0 : 1 + pick(r, 7);
    l.hat = r() < 0.6 ? 0 : [1, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 7][pick(r, 12)];
    if (l.top === 7 && !woman && r() < 0.8) l.top = 0;
    if (woman && (l.bottom === 2 || l.bottom === 3 || l.bottom === 8) === false && r() < 0.25) l.bottom = 2 + pick(r, 2);
    if (!woman && (l.bottom === 2 || l.bottom === 3 || l.bottom === 8)) l.bottom = 0;
    l.topPat = r() < 0.6 ? 0 : pick(r, 4);
    l.prop = r() < 0.45 ? 0 : 1 + pick(r, 20);
    l.brows = r() < 0.2 ? 0 : 1 + pick(r, 5);
    return l;
  }
  function seeded(seed) { return random(rngOf(seed)); }
  function clamp(v, a, b) { return (v < a ? a : v > b ? b : v) | 0; }

  // ---- drawing ---------------------------------------------------------------------------------------------
  // Parts are filled shapes in design units (48 x 96, feet at the bottom), drawn back to front. After all parts,
  // a line goes where a part meets the part behind it ("full") or the same tone ("street"), and round the outside.
  function Pic(w, h, s) {
    this.w = w; this.h = h; this.s = s;
    this.t = new Uint8Array(w * h); this.id = new Uint16Array(w * h); this.z = 0; this.nl = [0];
    for (var i = 0; i < w * h; i++) this.t[i] = 255;
  }
  // tone: 0-3, or a function (x, y) in design units -> tone. noline: no line round this part.
  Pic.prototype.part = function (tone, pred, box, noline) {
    var s = this.s, z = ++this.z, x0 = Math.max(0, Math.floor(box[0] * s)), y0 = Math.max(0, Math.floor(box[1] * s)),
      x1 = Math.min(this.w - 1, Math.ceil(box[2] * s)), y1 = Math.min(this.h - 1, Math.ceil(box[3] * s));
    this.nl[z] = noline ? 1 : 0;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var dx = (x + 0.5) / s, dy = (y + 0.5) / s;
      if (!pred(dx, dy)) continue;
      var i = y * this.w + x;
      this.t[i] = typeof tone === "function" ? tone(dx, dy) : tone; this.id[i] = z;
    }
  };
  Pic.prototype.px = function (x, y, tone) { // a pixel in pixel units, over everything, no line
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var i = y * this.w + x; this.t[i] = tone; this.id[i] = 0;
  };
  Pic.prototype.lines = function (sameToneOnly) {
    var w = this.w, h = this.h, t = this.t, id = this.id, nl = this.nl, ink = [], x, y, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      if (t[i] === 255) { // outside: next to anything drawn
        if ((x > 0 && t[i - 1] !== 255) || (x < w - 1 && t[i + 1] !== 255) || (y > 0 && t[i - w] !== 255) || (y < h - 1 && t[i + w] !== 255)) ink.push(i);
        continue;
      }
      var a = id[i];
      if (!a || nl[a]) continue;
      var nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (var k = 0; k < 4; k++) {
        var j = nb[k]; if (j < 0) continue;
        var b = id[j];
        if (t[j] === 255 || !b || b <= a || nl[b]) continue; // only the part behind takes the line
        if (sameToneOnly && t[j] !== t[i]) continue;
        ink.push(i); break;
      }
    }
    for (i = 0; i < ink.length; i++) t[ink[i]] = 0;
  };

  // shapes: predicates over design units
  function ell(cx, cy, rx, ry) { return function (x, y) { var a = (x - cx) / rx, b = (y - cy) / ry; return a * a + b * b <= 1; }; }
  function rect(x0, y0, x1, y1) { return function (x, y) { return x >= x0 && x <= x1 && y >= y0 && y <= y1; }; }
  function rrect(x0, y0, x1, y1, r) {
    return function (x, y) {
      if (x < x0 || x > x1 || y < y0 || y > y1) return false;
      var cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
      return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
    };
  }
  function tri(ax, ay, bx, by, cx, cy) {
    return function (x, y) {
      var d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by), d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy), d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
  }
  function and() { var a = arguments; return function (x, y) { for (var i = 0; i < a.length; i++) if (!a[i](x, y)) return false; return true; }; }
  function or() { var a = arguments; return function (x, y) { for (var i = 0; i < a.length; i++) if (a[i](x, y)) return true; return false; }; }
  function not(p) { return function (x, y) { return !p(x, y); }; }
  function below(v) { return function (x, y) { return y < v; }; }
  function above(v) { return function (x, y) { return y >= v; }; }
  var ALL = [0, 0, 64, 96];
  function rot(pred, cx, cy, deg) { // the shape turned by deg about (cx, cy), clockwise on screen
    var a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    return function (x, y) { var dx = x - cx, dy = y - cy; return pred(cx + dx * c + dy * sn, cy - dx * sn + dy * c); };
  }
  function seg(ax, ay, bx, by, r) { // a stick from a to b, r thick each side
    var vx = bx - ax, vy = by - ay, ll = vx * vx + vy * vy || 1;
    return function (x, y) {
      var t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / ll)), dx = x - ax - vx * t, dy = y - ay - vy * t;
      return dx * dx + dy * dy <= r * r;
    };
  }

  // a tone with a pattern on it: stripes, dots or checks in the next tone
  function patTone(base, pat) {
    if (!pat) return base;
    var alt = base >= 2 ? base - 2 : base + 2;
    return function (x, y) {
      var X = Math.floor(x), Y = Math.floor(y);
      if (pat === 1) return (Y % 5) < 2 ? alt : base;
      if (pat === 2) return (X % 5 === 1 && Y % 5 === 1) || (X % 5 === 3 && Y % 5 === 3) ? alt : base;
      return ((Math.floor(X / 3) + Math.floor(Y / 3)) & 1) ? alt : base;
    };
  }

  var HEADS = [[25, 23, 0], [23, 26, 0], [25, 23, 1], [28, 22, 0], [22, 27, 0]]; // w, h, square corners

  /* opts: {size: "full" | "street", dir: 0 front, 1 back, 2 right, frame: 0 stand, 1 and 2 steps, mood: "sour"}
   * -> {w, h, px: Uint8Array of tones, 255 clear}. mood "sour" is a face for the moment, never part of a look or its
   * code: tired eyes, brows that droop at the ends and a frown, over anyone's look (a stall keeper whose tickets you won). */
  function render(look, opts) {
    opts = opts || {};
    // the person stands at x 24 of a 64-wide picture: the right 16 are room for what they hold
    var full = opts.size !== "street", s = full ? 1 : 20 / 48, W = full ? 64 : 27, Hh = full ? 96 : 40;
    var p = new Pic(W, Hh, s), L = opts.mood === "sour" ? sour(look) : look, dir = opts.dir | 0, fr = opts.frame | 0;
    var front = dir === 0, back = dir === 1, side = dir === 2;
    var skin = L.skin ? 2 : 3, hairT = L.hairTone, woman = L.sex === 1;
    // body measures, design units
    var H = 64 + L.height * 3, top = 96 - H, hd = HEADS[L.head], hw = hd[0] + (woman ? -1 : 0), hh = hd[1];
    var bob = fr ? 1 : 0; top += bob;
    var hx0 = 24 - hw / 2, hx1 = 24 + hw / 2, hy0 = top, hy1 = top + hh;
    if (side) { hx0 += 1; hx1 += 1; }
    var shY = hy1 + 1, legLen = Math.round((96 - shY) * 0.44), hipY = 92 - legLen, footY = 95.5;
    var bw = 14 + L.build * 2 - (woman ? 2 : 0), aw = 4 + Math.floor(L.build / 3);
    if (!full) { bw = Math.max(bw, 15); aw = Math.max(aw, 5); }
    var bx0 = 24 - bw / 2, bx1 = 24 + bw / 2;
    if (side) { bw = Math.round(bw * 0.62) + 2; bx0 = 24 - bw / 2; bx1 = 24 + bw / 2; }
    var lw = Math.max(4, Math.min(bw / 2 - 1, 9)), step = fr === 1 ? 1 : fr === 2 ? -1 : 0;
    var hand = { x: bx1 + aw / 2, y: hipY + 2 }; // the hand that holds a prop (screen right in front view)
    var g = { L: L, p: p, s: s, full: full, front: front, back: back, side: side, top: top, hw: hw, hh: hh, hx0: hx0, hx1: hx1,
      hy0: hy0, hy1: hy1, shY: shY, hipY: hipY, bw: bw, aw: aw, bx0: bx0, bx1: bx1, lw: lw, step: step, hand: hand,
      skin: skin, woman: woman, footY: footY, hcx: (hx0 + hx1) / 2 };

    var dress = L.top === 7, coat = L.top === 8;
    // behind everything: long hair, backpack straps' bag, guitar, the far arm in side view
    if (L.prop === 11 && side) drawGuitar(g, true);
    if (L.prop === 5 && back) { /* drawn later, over the body */ } else if (L.prop === 5 && side) drawBackpack(g);
    hairBack(g);
    if (side) arm(g, -step, true);
    // legs and feet
    legs(g);
    // body
    torso(g);
    if (dress || coat || L.bottom === 3 || L.bottom === 2 || L.bottom === 8) skirtOver(g);
    // arms
    if (!side) { arm(g, step, false, -1); arm(g, -step, false, 1); } else arm(g, step, false);
    // head
    head(g);
    face(g);
    hairFront(g);
    hat(g);
    if (L.prop === 5 && back) drawBackpack(g);
    if (L.prop === 11 && back) drawGuitar(g, false);
    prop(g);
    p.lines(!full);
    if (!full) features(g, true); else features(g, false);
    return { w: W, h: Hh, px: p.t, ax: Math.round(24 * s) }; // ax: the column under the person's middle
  }

  function legs(g) {
    var L = g.L, p = g.p, b = L.bottom, bt = L.bottomTone, sk = g.skin, hip = g.hipY, foot = 92.5;
    var skirt = b === 2 || b === 3 || b === 8 || L.top === 7;
    var hem = b === 1 ? hip + (foot - hip) * 0.42 : b === 9 ? hip + (foot - hip) * 0.7 : skirt ? hip : foot;
    var wide = b === 6 ? 1.5 : b === 7 ? -0.6 : 0;
    var lw = g.lw + wide, cut = function (y0, y1) { return function (x, y) { return y >= y0 && y <= y1; }; };
    var legX = g.side ? [[24 - lw / 2 + g.step * 3.5, 24 + lw / 2 + g.step * 3.5], [24 - lw / 2 - g.step * 3.5, 24 + lw / 2 - g.step * 3.5]]
      : [[24 - lw - 0.5, 23.5], [24.5, 24 + lw + 0.5]];
    for (var k = 0; k < 2; k++) {
      var lift = g.side ? 0 : (k === 0 ? Math.max(0, g.step) : Math.max(0, -g.step)) * 2.5;
      var x0 = legX[k][0], x1 = legX[k][1], f = foot - lift;
      var leg = rect(x0, hip, x1, f);
      var cloth = bt;
      if (hem >= f) p.part(cloth, leg, [x0, hip, x1, f]); // full-length trousers cover the whole leg
      if (hem >= f && b === 7 && bt === 3 && g.full) p.part(1, rect(x1 - 1.2, hip + 2, x1 - 0.4, f - 1), [x0, hip, x1, f], true); // pale leggings: a seam, so they are not bare legs
      else {
        if (hem > hip) p.part(cloth, and(leg, cut(hip, hem)), [x0, hip, x1, hem]);
        p.part(sk, and(rect(x0 + (wide > 0 ? 1 : 0.5), hip, x1 - (wide > 0 ? 1 : 0.5), f), cut(hem, f)), [x0, hem, x1, f]);
      }
      if (b === 4 && g.full && hem > hip + 4) p.part(bt >= 2 ? bt - 1 : bt + 1, rect((x0 + x1) / 2 - 0.4, hip + 3, (x0 + x1) / 2 + 0.4, hem - 1), [x0, hip, x1, hem], true);
      if (b === 4 && hem >= f) { // jeans: torn at the knees (one higher than the other), threads across, rolled cuffs
        var jc = bt >= 2 ? bt - 1 : bt + 1, kn = hip + (f - hip) * (k === 0 ? 0.46 : 0.6), rh = g.full ? 1.4 : 2.6;
        if (g.full || k === 0) p.part(sk, rect(x0 + 1.2, kn - rh, x1 - 1.2, kn + rh), [x0, kn - rh, x1, kn + rh]);
        if (g.full) {
          p.part(jc, rect(x0 + 1.2, kn - rh - 0.8, x1 - 1.2, kn - rh), [x0, kn - 3, x1, kn], true);
          p.part(jc, rect(x0 + 1.6, kn - 0.3, x1 - 1.6, kn + 0.3), [x0, kn - 1, x1, kn + 1], true);
          p.part(jc, rect(x0 + 1.2, kn + rh, x1 - 1.2, kn + rh + 0.8), [x0, kn, x1, kn + 3], true);
          p.part(jc, rect(x0, f - 2.6, x1, f - 1), [x0, f - 3, x1, f], true);
        }
      }
      if (b === 5 && g.full) p.part(bt >= 2 ? bt - 1 : bt + 1, rrect(x0 + 0.5, hip + (f - hip) * 0.35, x1 - 0.5, hip + (f - hip) * 0.55, 1), [x0, hip, x1, f]);
      shoe(g, k, (x0 + x1) / 2, f);
    }
  }
  function shoe(g, k, cx, f) {
    var L = g.L, p = g.p, t = L.shoeTone, sh = L.shoes, w = g.lw / 2 + 1.5, y0 = f - 3, y1 = f + 3;
    if (sh === 1 || sh === 5) y0 = f - (sh === 1 ? 7 : 5);
    var fwd = g.side ? 3 : 0;
    if (sh === 2 || sh === 4) { // sandals, slippers: the foot shows, a strap over it
      p.part(g.skin, rrect(cx - w + 0.5, f - 1.5, cx + w - 0.5 + fwd, f + 2.5, 1.5), [cx - w, f - 2, cx + w + fwd, f + 3]);
      p.part(t, rect(cx - w + 0.5, sh === 4 ? f - 1.5 : f, cx + w - 0.5 + fwd, sh === 4 ? f + 0.5 : f + 1), [cx - w, f - 2, cx + w + fwd, f + 3], true);
      p.part(t, rect(cx - w, f + 2, cx + w + fwd, f + 3), [cx - w, f, cx + w + fwd, f + 3]);
      return;
    }
    p.part(t, or(rrect(cx - w, y0, cx + w + fwd, f + 3, 1.5), rect(cx - w, f + 1, cx + w + fwd, f + 3)), [cx - w, y0, cx + w + fwd, f + 3]);
    if (g.full && (sh === 0 || sh === 5)) p.part(t === 3 ? 2 : 3, rect(cx - w, f + 2, cx + w + fwd, f + 3), [cx - w, f + 2, cx + w + fwd, f + 3]);
  }

  function torso(g) {
    var L = g.L, p = g.p, t = L.topTone, ty = L.top, pat = patTone(t, L.topPat), sh = g.shY, hip = g.hipY;
    var x0 = g.bx0, x1 = g.bx1, belly = L.build >= 6 ? (L.build - 5) * 0.8 : 0;
    var bottomEnd = hip + 2;
    var body = or(rrect(x0, sh, x1, bottomEnd, g.full ? 4 : 2), belly && !g.back ? ell(g.side ? x1 - 2 : 24, hip - 4, g.bw / 2 + belly * (g.side ? 0.6 : 0.3), 6 + belly) : function () { return false; });
    // the waistband shows under a short top
    if (ty !== 7 && ty !== 8 && L.bottom !== 3 && L.bottom !== 2 && L.bottom !== 8) p.part(L.bottomTone, rect(x0 + 0.5, hip - 1, x1 - 0.5, hip + 2), [x0, hip - 1, x1, hip + 2]);
    if (ty === 6) { // tank top: skin shoulders
      p.part(g.skin, rrect(x0, sh, x1, sh + 8, g.full ? 4 : 2), [x0, sh, x1, sh + 8]);
      p.part(pat, and(body, or(above(sh + 6), rect(x0 + 3, sh, x0 + 6, sh + 6), rect(x1 - 6, sh, x1 - 3, sh + 6))), [x0, sh, x1, bottomEnd + 8]);
    } else {
      p.part(pat, body, [x0 - 4, sh, x1 + 4, bottomEnd + 8]);
    }
    if (g.back) { if (ty === 3) p.part(t, ell(24, sh + 1, g.hw * 0.34, 4), [0, sh - 4, 48, sh + 6]); return; }
    var cx = g.side ? x1 - 3 : 24;
    if (!g.full) {
      if (ty === 4 || ty === 11 || ty === 8) p.part(3, rect(cx - 1, sh, cx + 1, hip), [0, sh, 48, hip], true);
      if (ty === 9) p.part(3, rect(cx - 3, sh + 4, cx + 3, hip + 3), [0, sh, 48, hip + 4]);
      return;
    }
    var neckV = tri(cx - 3, sh - 0.5, cx + 3, sh - 0.5, cx, sh + 4);
    if (ty === 0 || ty === 1 || ty === 10 || ty === 12) p.part(g.skin, and(ell(cx, sh, 3.5, 2.5), below(sh + 3)), [cx - 4, sh, cx + 4, sh + 3]);
    if (ty === 2) { // shirt: collar points and buttons
      p.part(g.skin, neckV, [cx - 4, sh, cx + 4, sh + 5]);
      p.part(t === 3 ? 3 : 3, or(tri(cx - 4, sh - 0.5, cx - 0.5, sh + 1, cx - 2, sh + 4), tri(cx + 4, sh - 0.5, cx + 0.5, sh + 1, cx + 2, sh + 4)), [cx - 5, sh - 1, cx + 5, sh + 5]);
      for (var by = sh + 7; by < g.hipY - 1; by += 4) p.part(t >= 2 ? 0 : 3, rect(cx - 0.5, by, cx + 0.5, by + 1), [cx - 1, by, cx + 1, by + 1], true);
    }
    if (ty === 3) { // hoodie: the hood round the neck, strings, a pocket
      p.part(t, or(ell(cx - 4, sh + 1, 4, 3), ell(cx + 4, sh + 1, 4, 3)), [cx - 9, sh - 3, cx + 9, sh + 5]);
      p.part(t >= 2 ? 1 : 3, or(rect(cx - 2.5, sh + 3, cx - 1.5, sh + 9), rect(cx + 1.5, sh + 3, cx + 2.5, sh + 9)), [cx - 3, sh + 3, cx + 3, sh + 9], true);
      p.part(t, rrect(cx - g.bw * 0.3, g.hipY - 7, cx + g.bw * 0.3, g.hipY, 2), [0, g.hipY - 8, 48, g.hipY]);
    }
    if (ty === 4 || ty === 11) { // jacket / vest: open front over a light shirt
      p.part(t >= 2 ? 0 : 3, rect(cx - 2.5, sh, cx + 2.5, g.hipY + 1), [cx - 3, sh, cx + 3, g.hipY + 1]);
      p.part(g.skin, neckV, [cx - 4, sh, cx + 4, sh + 5]);
      if (ty === 4) p.part(t, or(tri(cx - 2.5, sh, cx - 6, sh, cx - 2.5, sh + 8), tri(cx + 2.5, sh, cx + 6, sh, cx + 2.5, sh + 8)), [cx - 7, sh, cx + 7, sh + 8]);
    }
    if (ty === 5) { // sweater: a round neck and a ribbed hem
      p.part(g.skin, and(ell(cx, sh, 3.5, 2.5), below(sh + 3)), [cx - 4, sh, cx + 4, sh + 3]);
      p.part(t, rect(g.bx0, g.hipY - 1, g.bx1, g.hipY + 2), [0, g.hipY - 1, 48, g.hipY + 2]);
    }
    if (ty === 7) p.part(g.skin, and(ell(cx, sh, 4, 3.5), below(sh + 4)), [cx - 5, sh, cx + 5, sh + 4]);
    if (ty === 8) { // long coat: collar and a belt
      p.part(t >= 2 ? 0 : 3, rect(cx - 2, sh, cx + 2, g.hipY - 3), [cx - 3, sh, cx + 3, g.hipY]);
      p.part(t, or(tri(cx - 2, sh, cx - 7, sh, cx - 2, sh + 10), tri(cx + 2, sh, cx + 7, sh, cx + 2, sh + 10)), [cx - 8, sh, cx + 8, sh + 10]);
      p.part(t >= 2 ? t - 1 : t + 1, rect(g.bx0, g.hipY - 3, g.bx1, g.hipY - 1), [0, g.hipY - 3, 48, g.hipY - 1]);
    }
    if (ty === 9) { // apron over a T-shirt
      p.part(g.skin, and(ell(cx, sh, 3.5, 2.5), below(sh + 3)), [cx - 4, sh, cx + 4, sh + 3]);
      var at = t === 3 ? 1 : 3;
      p.part(at, rect(cx - g.bw * 0.32, sh + 5, cx + g.bw * 0.32, g.hipY + 8), [0, sh + 5, 48, g.hipY + 8]);
      p.part(at, or(rect(cx - g.bw * 0.32, sh, cx - g.bw * 0.32 + 1, sh + 5), rect(cx + g.bw * 0.32 - 1, sh, cx + g.bw * 0.32, sh + 5)), [0, sh, 48, sh + 5], true);
    }
    if (ty === 10) { // jersey: a number
      var nt = t >= 2 ? 0 : 3, nx = cx - 2, ny = sh + 6;
      p.part(nt, or(rect(nx, ny, nx + 4, ny + 1), function (X, Y) { return Y > ny && Y < ny + 7 && Math.abs(X - (nx + 4 - (Y - ny) * 0.4)) < 0.6; }), [nx, ny, nx + 4, ny + 7], true);
    }
    if (ty === 12) { // puffer: quilted bands
      for (var qy = sh + 5; qy < g.hipY; qy += 5) p.part(t >= 2 ? t - 1 : t + 1, rect(g.bx0 + 1, qy, g.bx1 - 1, qy + 0.6), [0, qy, 48, qy + 1], true);
    }
    if (ty === 13) { // sailor collar and a tie
      var ct = t === 3 ? 1 : 3;
      p.part(ct, or(rect(cx - g.bw * 0.42, sh, cx + g.bw * 0.42, sh + 3), tri(cx - 5, sh, cx + 5, sh, cx, sh + 7)), [0, sh, 48, sh + 7]);
      p.part(g.skin, tri(cx - 3, sh - 0.5, cx + 3, sh - 0.5, cx, sh + 4.5), [cx - 4, sh, cx + 4, sh + 5]);
      p.part(t === 0 ? 2 : 0, or(tri(cx - 2.5, sh + 6, cx + 2.5, sh + 6, cx, sh + 9), tri(cx - 1.5, sh + 8, cx + 1.5, sh + 8, cx, sh + 13)), [cx - 3, sh + 6, cx + 3, sh + 13]);
    }
  }

  // skirts, the dress's skirt and the coat's tails, over the legs
  function skirtOver(g) {
    var L = g.L, p = g.p, hip = g.hipY, foot = 92, x0 = g.bx0, x1 = g.bx1;
    var dress = L.top === 7, coat = L.top === 8, t = dress || coat ? L.topTone : L.bottomTone;
    var tone = dress ? patTone(t, L.topPat) : t;
    var len = coat ? 0.62 : dress ? 0.5 : L.bottom === 3 ? 0.82 : 0.42, end = hip + (foot - hip) * len;
    var flare = coat ? 1 : L.bottom === 8 ? 4 : 3;
    p.part(tone, or(tri(x0, hip - 1, x0 - flare, end, 24, end), tri(x1, hip - 1, x1 + flare, end, 24, end), rect(x0, hip - 1, x1, end)), [x0 - flare - 1, hip - 1, x1 + flare + 1, end]);
    if (L.bottom === 8 && !dress && !coat && g.full) for (var k = 1; k < 4; k++) {
      var fx = x0 + (x1 - x0) * k / 4;
      p.part(t >= 2 ? t - 1 : t + 1, tri(fx, hip + 2, fx - 1.2, end, fx + 1.2, end), [fx - 2, hip + 2, fx + 2, end], true);
    }
    if (coat && !g.back && g.full) p.part(t >= 2 ? 0 : 3, rect(23.5, hip, 24.5, end), [23, hip, 25, end], true);
  }

  function arm(g, swing, far, sideSign) {
    var L = g.L, p = g.p, ty = L.top, t = L.topTone, sh = g.shY + 1, aw = g.aw;
    var x0, x1;
    if (g.side) { x0 = 24 - aw / 2 + swing * 3 + 1; x1 = x0 + aw; }
    else if (sideSign < 0) { x0 = g.bx0 - aw + 1; x1 = g.bx0 + 1; }
    else { x0 = g.bx1 - 1; x1 = g.bx1 + aw - 1; }
    var end = g.hipY + 3 - (g.side ? Math.abs(swing) : (sideSign * swing > 0 ? 2.5 : 0));
    // the prop hand is raised for some props
    var holdUp = !g.side && sideSign === 1 && (L.prop === 1 || L.prop === 2 || L.prop === 6 || L.prop === 8 || L.prop === 9 || L.prop === 13 || L.prop === 18 || L.prop === 19 || L.prop === 3 || L.prop === 7 || L.prop === 12 || L.prop === 15);
    if (holdUp) end = g.hipY - 4;
    var sleeve = ty === 6 ? sh : (ty === 0 || ty === 10 || ty === 9 || ty === 13 || ty === 7) ? sh + (end - sh) * 0.38 : end - 2.5;
    if (ty === 11) sleeve = sh + (end - sh) * 0.38; // the vest's shirt has short sleeves
    var st = ty === 11 ? (t >= 2 ? 0 : 3) : patTone(t, L.topPat);
    var a = rrect(x0, sh, x1, end, g.full ? 2 : 1);
    if (far) { p.part(sleeve > sh ? st : g.skin, a, [x0, sh, x1, end]); return; }
    if (sleeve > sh) p.part(st, and(a, below(sleeve)), [x0, sh, x1, sleeve]);
    p.part(g.skin, and(rrect(x0 + 0.5, sh, x1 - 0.5, end, g.full ? 2 : 1), above(sleeve)), [x0, sleeve, x1, end]);
    if (ty === 12 && g.full) p.part(t, rect(x0 - 0.5, end - 5, x1 + 0.5, end - 2.5), [x0 - 1, end - 5, x1 + 1, end - 2]);
    if (!g.side && sideSign === 1) g.hand = { x: (x0 + x1) / 2, y: end - 1 };
    if (g.side) g.hand = { x: (x0 + x1) / 2 + 1, y: end - 1 };
  }

  function headShape(g) {
    var sq = HEADS[g.L.head][2];
    return sq ? rrect(g.hx0, g.hy0, g.hx1, g.hy1, 7) : ell(g.hcx, (g.hy0 + g.hy1) / 2, g.hw / 2, g.hh / 2);
  }
  function head(g) {
    var p = g.p;
    p.part(g.skin, rect(g.hcx - 3, g.hy1 - 3, g.hcx + 3, g.shY + 1), [g.hcx - 4, g.hy1 - 3, g.hcx + 4, g.shY + 1]); // neck
    if (!g.back && !g.side) { // ears
      var ey = g.hy0 + g.hh * 0.5;
      p.part(g.skin, or(ell(g.hx0, ey, 2.2, 3), ell(g.hx1, ey, 2.2, 3)), [g.hx0 - 3, ey - 4, g.hx1 + 3, ey + 4]);
    } else if (g.side) p.part(g.skin, ell(g.hcx - 2, g.hy0 + g.hh * 0.52, 2.2, 3), [g.hcx - 5, g.hy0, g.hcx + 1, g.hy1]);
    p.part(g.skin, headShape(g), [g.hx0 - 1, g.hy0 - 1, g.hx1 + 1, g.hy1 + 1]);
  }

  // hair: u, v are fractions of the head box
  function H(g) {
    var x0 = g.hx0, y0 = g.hy0, w = g.hw, h = g.hh;
    return { X: function (u) { return x0 + u * w; }, Y: function (v) { return y0 + v * h; }, w: w, h: h };
  }
  function capPred(g, fr, dip, grow) { // the head's top, grown a little, above a hairline at v = fr that dips by dip at the temples
    var k = H(g), gr = grow == null ? 1.3 : grow, d = dip || 0, cx = k.X(0.5), r = g.hw / 2;
    return and(ell(cx, k.Y(0.5), r + gr, g.hh / 2 + gr * 1.2),
      d ? function (x, y) { var u = (x - cx) / r; return y < k.Y(fr + d * Math.min(1, u * u)); } : below(k.Y(fr)));
  }
  function hairBack(g) {
    var L = g.L, p = g.p, k = H(g), hs = L.hair, t = L.hairTone, sh = g.shY;
    var box = [0, 0, 48, 96];
    if (hs === 6 || hs === 13) { // long
      var wv = hs === 13 ? function (x, y) { return Math.sin(y * 0.6) * 1.2; } : function () { return 0; };
      var len = g.back ? g.hipY - 2 : sh + 10, xa = k.X(-0.08), xb = k.X(1.08);
      if (g.side) { xa = k.X(-0.05); xb = k.X(0.55); }
      p.part(t, or(function (x, y) { var d = wv(x, y); return x >= xa - d && x <= xb + d && y >= k.Y(0.35) && y <= len; }, ell(k.X(0.5), k.Y(0.45), g.hw / 2 + 2, g.hh / 2 + 2)), box);
    }
    if (hs === 10) p.part(t, or(rect(k.X(-0.06), k.Y(0.35), k.X(g.side ? 0.6 : 1.06), k.Y(0.98)), ell(k.X(0.5), k.Y(0.45), g.hw / 2 + 2, g.hh / 2 + 1.5)), box);
    if (hs === 7) { // ponytail
      var px = g.side ? k.X(-0.12) : g.back ? k.X(0.5) : k.X(1.02);
      p.part(t, ell(px, k.Y(0.75), g.back ? 4 : 3.5, g.hh * 0.42), box);
    }
    if (hs === 8) p.part(t, or(ell(k.X(-0.12), k.Y(0.75), 3.5, g.hh * 0.45), g.side ? function () { return false; } : ell(k.X(1.12), k.Y(0.75), 3.5, g.hh * 0.45)), box);
    if (hs === 14) { // braid down the back or over the shoulder
      var bx = g.back ? k.X(0.5) : g.side ? k.X(0.0) : k.X(0.95);
      var links = [];
      for (var i = 0; i < 5; i++) links.push(ell(bx + (i & 1 ? 0.6 : -0.6), k.Y(0.85) + i * 3.4, 2.6, 2.2));
      p.part(t, or.apply(null, links), box);
    }
    if (hs === 11 || hs === 13) p.part(t, ell(k.X(0.5), k.Y(0.5), g.hw / 2 + 3, g.hh / 2 + 2.5), box);
  }
  function hairFront(g) {
    var L = g.L, p = g.p, k = H(g), hs = L.hair, t = L.hairTone, box = [0, 0, 48, 96];
    if (hs === 0) return;
    var nape = hs === 1 || hs === 3 || hs === 12 || hs === 15 ? 0.72 : hs === 2 || hs === 4 || hs === 5 || hs === 9 || hs === 7 || hs === 8 || hs === 14 ? 0.8 : 1.05;
    if (g.back) { // from behind the hair covers the head down to the nape
      if (hs === 12) p.part(t, rect(k.X(0.4), k.Y(-0.25), k.X(0.6), k.Y(0.8)), box);
      else p.part(t, capPred(g, nape), box);
      if (hs === 9) p.part(t, ell(k.X(0.5), k.Y(-0.02), 4.5, 4), box);
      if (hs === 3) spikes(g);
      if (hs === 11) curls(g, 1.1);
      return;
    }
    var side = g.side;
    // short hair hugs the head and its hairline curves down to the temples, so it never reads as a cap
    var cap = function (fr, dip, grow) {
      if (!side) return capPred(g, fr, dip, grow);
      // in profile the hairline slopes from the forehead back down to the nape, and the ear shows
      var xf = k.X(0.78), xb = k.X(0.25), ear = ell(g.hcx - 2, g.hy0 + g.hh * 0.52, 2.4, 3.2);
      return and(capPred(g, nape, 0, grow), function (x, y) {
        var a = Math.max(0, Math.min(1, (xf - x) / (xf - xb)));
        return y < k.Y(fr + (nape - fr) * a * a * (3 - 2 * a)) && (nape > 0.9 || !ear(x, y));
      });
    };
    var sides = function (v, wu) { return side ? function () { return false; } : or(rect(k.X(-0.05), k.Y(0.2), k.X(wu), k.Y(v)), rect(k.X(1 - wu), k.Y(0.2), k.X(1.05), k.Y(v))); };
    var shape;
    if (hs === 1) shape = cap(0.14, 0.32, 0.5);
    else if (hs === 2) shape = or(cap(0.2, 0.3, 0.8), and(capPred(g, 0.36, 0, 0.8), function (x, y) { return side || y < k.Y(0.2 + 0.4 * Math.max(0, (k.X(0.45) - x) / g.hw)) + (k.X(0.45) - x) * 0.4; }));
    else if (hs === 3) { spikes(g); shape = cap(0.16, 0.3, 0.7); }
    else if (hs === 4) shape = or(cap(0.36), sides(0.6, 0.12));
    else if (hs === 5) shape = side ? cap(0.22, 0, 0.9) : or(and(capPred(g, 0.5, 0, 0.9), function (x, y) { return y < k.Y(0.12 + 0.75 * Math.abs((x - k.X(0.5)) / g.hw)); }), sides(0.7, 0.06));
    else if (hs === 6 || hs === 13) shape = or(cap(0.3), sides(0.95, 0.1));
    else if (hs === 7 || hs === 8) shape = or(cap(0.24, 0.3, 0.9), sides(0.5, 0.05));
    else if (hs === 9) { shape = or(cap(0.22, 0.3, 0.9), sides(0.45, 0.05)); p.part(t, ell(k.X(side ? 0.3 : 0.5), k.Y(-0.08), 4.5, 4), box); }
    else if (hs === 10) shape = or(cap(0.34), sides(0.9, 0.12));
    else if (hs === 11) { curls(g, 0.32); shape = cap(0.3); }
    else if (hs === 12) shape = rect(k.X(side ? 0.2 : 0.38), k.Y(-0.25), k.X(side ? 0.55 : 0.62), k.Y(0.22));
    else if (hs === 14) shape = or(cap(0.24, 0.3, 0.9), sides(0.5, 0.05));
    else if (hs === 15) shape = cap(0.1, 0.28, 1);
    if (shape) p.part(t, shape, box);
    if (hs === 15 && g.full && !side) { // combed lines running back, not a shine that reads as a cap's badge
      var cl = t === 3 ? 2 : t === 0 ? 1 : t - 1;
      p.part(cl, or(rect(k.X(0.34), k.Y(-0.02), k.X(0.38), k.Y(0.08)), rect(k.X(0.62), k.Y(-0.02), k.X(0.66), k.Y(0.08))), box, true);
    }
  }
  function spikes(g) {
    var k = H(g), list = [];
    for (var i = 0; i < 5; i++) { var u = 0.1 + i * 0.2; list.push(tri(k.X(u - 0.13), k.Y(0.12), k.X(u + 0.13), k.Y(0.12), k.X(u), k.Y(-0.22 + (i & 1) * 0.06))); }
    g.p.part(g.L.hairTone, or.apply(null, list), [0, 0, 48, 96]);
  }
  function curls(g, fr) {
    var k = H(g), list = [];
    for (var i = 0; i < 9; i++) {
      var a = Math.PI * (1 + i / 8), u = 0.5 + Math.cos(a) * 0.56, v = 0.5 + Math.sin(a) * 0.6;
      if (v < fr + 0.1) list.push(ell(k.X(u), k.Y(v), 4, 4));
    }
    g.p.part(g.L.hairTone, or.apply(null, list), [0, 0, 48, 96]);
  }

  function hat(g) {
    var L = g.L, p = g.p, k = H(g), ht = L.hat, t = L.hatTone, box = [0, 0, 48, 96], cx = k.X(0.5);
    if (!ht) return;
    var dir = g.side ? 1 : 0;
    if (ht === 1) { // cap: a dome and a peak
      p.part(t, and(ell(cx, k.Y(0.32), g.hw / 2 + 1.5, g.hh * 0.42), below(k.Y(0.26))), box);
      if (g.front) p.part(t, and(ell(cx, k.Y(0.26), g.hw / 2 + 1, 2.4), above(k.Y(0.24))), box);
      else if (g.side) p.part(t, rrect(cx, k.Y(0.2), k.X(1.3), k.Y(0.3), 1), box);
      return;
    }
    if (ht === 2) { // beanie: cuff and pompom
      p.part(t, and(ell(cx, k.Y(0.35), g.hw / 2 + 1.5, g.hh * 0.5), below(k.Y(0.24))), box);
      p.part(t >= 2 ? t - 1 : t + 1, rect(k.X(-0.06), k.Y(0.18), k.X(1.06), k.Y(0.32)), box);
      p.part(t, ell(cx, k.Y(-0.16), 3, 3), box);
      return;
    }
    if (ht === 3) { // straw hat
      p.part(t, ell(cx, k.Y(0.14), g.hw / 2 + 7, 3.2), box);
      p.part(t, and(ell(cx, k.Y(0.14), g.hw / 2 - 1, g.hh * 0.36), below(k.Y(0.14))), box);
      p.part(t >= 2 ? 1 : 3, rect(k.X(0.12), k.Y(0.03), k.X(0.88), k.Y(0.11)), box, true);
      return;
    }
    if (ht === 4) { // bucket hat
      p.part(t, or(tri(k.X(-0.18), k.Y(0.3), k.X(1.18), k.Y(0.3), cx, k.Y(0.12)), rrect(k.X(-0.18), k.Y(0.2), k.X(1.18), k.Y(0.32), 1)), box);
      p.part(t, rrect(k.X(0.08), k.Y(-0.12), k.X(0.92), k.Y(0.22), 4), box);
      return;
    }
    if (ht === 5) { // cat ears
      p.part(t, or(tri(k.X(0.08), k.Y(0.2), k.X(0.36), k.Y(0.08), k.X(0.12), k.Y(-0.22)), tri(k.X(0.92), k.Y(0.2), k.X(0.64), k.Y(0.08), k.X(0.88), k.Y(-0.22))), box);
      if (g.full) p.part(t >= 2 ? 1 : 3, or(tri(k.X(0.14), k.Y(0.12), k.X(0.28), k.Y(0.08), k.X(0.15), k.Y(-0.08)), tri(k.X(0.86), k.Y(0.12), k.X(0.72), k.Y(0.08), k.X(0.85), k.Y(-0.08))), box, true);
      return;
    }
    if (ht === 6) { // fedora
      p.part(t, ell(cx + dir * 2, k.Y(0.18), g.hw / 2 + 5, 2.5), box);
      p.part(t, and(rrect(k.X(0.1), k.Y(-0.2), k.X(0.9), k.Y(0.18), 4), not(ell(cx, k.Y(-0.22), 2.5, 2))), box);
      p.part(t >= 2 ? 0 : 3, rect(k.X(0.1), k.Y(0.06), k.X(0.9), k.Y(0.13)), box, true);
      return;
    }
    if (ht === 7) { // chef's hat
      p.part(3, or(rect(k.X(0.12), k.Y(-0.05), k.X(0.88), k.Y(0.22)), ell(k.X(0.3), k.Y(-0.22), 6, 6), ell(k.X(0.7), k.Y(-0.22), 6, 6), ell(cx, k.Y(-0.32), 6, 6)), box);
      p.part(t, rect(k.X(0.1), k.Y(0.08), k.X(0.9), k.Y(0.24)), box); // a chef's hat stays white; its colour is the band
      return;
    }
    if (ht === 8) { // bow
      var bx = g.back ? cx : k.X(g.side ? 0.35 : 0.78), by = k.Y(0.1);
      p.part(t, or(tri(bx, by, bx - 6, by - 4, bx - 6, by + 4), tri(bx, by, bx + 6, by - 4, bx + 6, by + 4)), box);
      p.part(t, ell(bx, by, 1.8, 1.8), box);
      return;
    }
    if (ht === 9) { // headphones
      p.part(t, and(ell(cx, k.Y(0.42), g.hw / 2 + 2.5, g.hh * 0.55), not(ell(cx, k.Y(0.42), g.hw / 2 + 1, g.hh * 0.55 - 1.5)), below(k.Y(0.4))), box);
      if (!g.side) p.part(t, or(rrect(k.X(-0.14), k.Y(0.35), k.X(0.04), k.Y(0.65), 2), rrect(k.X(0.96), k.Y(0.35), k.X(1.14), k.Y(0.65), 2)), box);
      else p.part(t, rrect(k.X(0.2), k.Y(0.35), k.X(0.42), k.Y(0.65), 2), box);
      return;
    }
    if (ht === 10) { // beret
      p.part(t, and(ell(cx + (g.side ? -2 : 3), k.Y(0.1), g.hw / 2 + 3, 5), below(k.Y(0.22))), box);
      p.part(t, rect(cx + 2, k.Y(-0.2), cx + 3, k.Y(-0.08)), box);
      return;
    }
    if (ht === 11) { // a flower over one ear
      var fx = g.back ? k.X(0.2) : g.side ? k.X(0.3) : k.X(0.82), fy = k.Y(0.18), pet = [];
      for (var i = 0; i < 5; i++) pet.push(ell(fx + Math.cos(i * 1.2566) * 2.6, fy + Math.sin(i * 1.2566) * 2.6, 2.1, 2.1));
      p.part(t, or.apply(null, pet), box);
      p.part(t >= 2 ? 0 : 3, ell(fx, fy, 1.2, 1.2), box, true);
    }
  }

  function face(g) { // the beard is a part: it takes a line
    var L = g.L, k = H(g);
    if (g.back || L.beard !== 3) return;
    var x0 = g.side ? k.X(0.5) : k.X(0.06), x1 = g.side ? k.X(1.04) : k.X(0.94);
    g.p.part(L.hairTone, and(headShape(g), rect(x0, k.Y(0.62), x1, k.Y(1.2)), not(ell(g.side ? k.X(0.84) : k.X(0.5), k.Y(0.74), g.full ? 3.5 : 1.5, g.full ? 1.8 : 0.8))), [0, 0, 48, 96]);
  }

  // eyes, brows, mouth, glasses: pixel patterns placed on the face after the lines
  var EYES = [ // 4 wide x 4 tall, "#" ink, "+" paper, "-" mid
    ["....", ".##.", ".##.", "...."], [".##.", "#+##", "####", ".##."], ["....", ".##.", "#..#", "...."], ["....", "....", "####", "...."],
    ["####", "#..#", "#.##", "####"], ["....", "....", "####", "...."], [".#..", "###.", ".#..", "...."], ["....", "....", "####", "...."],
    ["....", "#..#", ".##.", "...."], ["....", ".##.", ".##.", "-..-"]];
  var EYE_R = { 7: [".##.", "#+##", "####", ".##."] }; // wink: the other eye stays open
  var MOUTHS = [["#....#", ".####."], ["", ".####."], ["######", "#++++#", ".####."], ["..##..", ".#..#.", "..##.."],
    ["#.##.#", ".#..#."], ["....##", ".####."], ["######", "#+#+##", "######"], [".####.", "..-#.."],
    [".####.", "#....#"]]; // 8: the sour mood's frown, not a code value
  function stamp(p, rows, x, y, flip, map) {
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < rows[r].length; c++) {
      var ch = rows[r].charAt(flip ? rows[r].length - 1 - c : c), t = map[ch];
      if (t !== undefined) p.px(x + c, y + r, t);
    }
  }
  function sour(look) {
    var L = {}; for (var k in look) L[k] = look[k];
    L.eyes = 3; L.brows = 5; L.mouth = 8;
    return L;
  }
  function features(g, small) {
    var L = g.L, p = g.p, s = g.s, k = H(g);
    if (g.back) return;
    var ex = g.side ? [k.X(0.76)] : [k.X(0.3), k.X(0.7)], ey = k.Y(0.5), ink = 0;
    var map = { "#": 0, "+": 3, "-": g.skin === 3 ? 2 : 1 };
    if (small) {
      var py = Math.round(ey * s);
      var gl = L.glasses, shades = gl === 3 || gl === 6;
      for (var i = 0; i < ex.length; i++) {
        var pxX = Math.floor(ex[i] * s);
        if (shades) { p.px(pxX - 1, py, 0); p.px(pxX, py, 0); }
        else if (L.eyes === 2 || L.eyes === 3 || L.eyes === 5) p.px(pxX, py, ink);
        else { p.px(pxX, py, ink); if (L.eyes === 1 || L.eyes === 4) p.px(pxX, py - 1, ink); }
        if (gl && !shades) { p.px(pxX - 1, py, 1); }
      }
      if (gl === 6 && !g.side) for (var xx = Math.floor(ex[0] * s) - 1; xx <= Math.floor(ex[1] * s); xx++) p.px(xx, py, 0);
      var my = Math.round(k.Y(0.75) * s), mx = Math.floor((g.side ? k.X(0.84) : k.X(0.5)) * s);
      if (L.mouth === 2 || L.mouth === 3 || L.mouth === 6) p.px(mx, my, 0);
      if (L.mouth === 8) { p.px(mx - 1, my + 1, 0); p.px(mx, my, 0); if (!g.side) p.px(mx + 1, my + 1, 0); }
      if (L.beard === 2) { p.px(mx - 1, my - 1, L.hairTone === 3 ? 1 : L.hairTone); p.px(mx, my - 1, L.hairTone === 3 ? 1 : L.hairTone); }
      return;
    }
    var exs = ex.map(function (x) { return Math.round(x - 2); }), eyy = Math.round(ey - 2);
    for (var e = 0; e < exs.length; e++) {
      var rows = e === 1 && EYE_R[L.eyes] ? EYE_R[L.eyes] : EYES[L.eyes];
      if (L.eyes === 7 && e === 0 && !g.side) rows = ["....", "....", "####", "...."];
      stamp(p, rows, exs[e], eyy, e === 1, map);
      if (g.woman && L.eyes !== 3 && L.eyes !== 5) p.px(e === 1 || g.side ? exs[e] + 4 : exs[e] - 1, eyy + (L.eyes === 1 || L.eyes === 4 ? 0 : 1), 0);
      // brows
      var bw = [0, 1, 1, 2, 1, 1][L.brows], by = eyy - 3, bx = exs[e];
      if (L.brows) for (var c = 0; c < 4; c++) {
        var cc = e === 1 ? 3 - c : c, dy = 0;
        if (L.brows === 2) dy = c === 0 || c === 3 ? 1 : 0;
        if (L.brows === 4) dy = cc === 3 ? 1 : cc === 2 ? 0.5 : 0;
        if (L.brows === 5) dy = cc === 0 ? 1 : cc === 1 ? 0.5 : 0;
        for (var r = 0; r < bw; r++) p.px(bx + c, Math.round(by + dy + r - (bw > 1 ? 1 : 0)), L.hairTone === 3 ? 1 : L.hairTone === 2 && g.skin === 2 ? 0 : L.hairTone);
      }
    }
    // glasses round the eyes
    var gl = L.glasses;
    if (gl) for (var e2 = 0; e2 < exs.length; e2++) {
      var x0 = exs[e2] - 1, y0 = eyy - 1, gt = L.glasses === 3 || L.glasses === 6 ? 0 : 0;
      if (gl === 1 || gl === 5) ring(p, x0 - (gl === 5 ? 1 : 0), y0 - (gl === 5 ? 1 : 0), gl === 5 ? 8 : 6, gl === 5 ? 7 : 6, gt);
      if (gl === 2) box(p, x0, y0, 6, 5, gt, false);
      if (gl === 3) box(p, x0, y0, 6, 5, 0, true);
      if (gl === 4) { for (var q = 0; q < 6; q++) p.px(x0 + q, y0, 0); p.px(x0, y0 + 1, 0); p.px(x0 + 5, y0 + 1, 0); }
      if (gl === 7) stamp(p, ["...#...", "..###..", "#######", ".#####.", "..#.#..", ".#...#."], x0 - 1, y0 - 1, false, { "#": 0 });
      if (gl === 6) box(p, x0 - 1, y0 + 1, 8, 3, 0, true);
    }
    if (gl && !g.side) { var mid0 = exs[0] + 5, mid1 = exs[1] - 1; for (var mx2 = mid0; mx2 <= mid1; mx2++) p.px(mx2, eyy + (gl === 6 ? 2 : 0), 0); }
    if (gl && g.side) for (var tx = exs[0] - 6; tx < exs[0] - 1; tx++) p.px(tx, eyy, 0);
    // mouth
    var m = MOUTHS[L.mouth], mxx = Math.round((g.side ? k.X(0.86) : k.X(0.5)) - 3), myy = Math.round(k.Y(0.74));
    stamp(p, m, mxx, myy, false, { "#": 0, "+": 3, "-": 1 });
    if (L.beard === 2) stamp(p, [".####.", "##..##"], mxx, myy - 2, false, { "#": L.hairTone === 3 ? 1 : L.hairTone });
    if (L.beard === 1) for (var bx2 = 0; bx2 < 9; bx2 += 2) { p.px(mxx - 1 + bx2, myy + 3 + (bx2 & 2 ? 1 : 0), 1); }
    // cheeks (a dot of mid)
    if (!g.side && g.skin === 3) { p.px(exs[0] - 1, eyy + 5, 2); p.px(exs[1] + 4, eyy + 5, 2); }
  }
  function ring(p, x, y, w, h, t) {
    for (var i = 1; i < w - 1; i++) { p.px(x + i, y, t); p.px(x + i, y + h - 1, t); }
    for (var j = 1; j < h - 1; j++) { p.px(x, y + j, t); p.px(x + w - 1, y + j, t); }
  }
  function box(p, x, y, w, h, t, filled) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if (filled || j === 0 || j === h - 1 || i === 0 || i === w - 1) p.px(x + i, y + j, t);
    if (filled) p.px(x + 1, y + 1, 2);
  }

  function drawBackpack(g) {
    var p = g.p, t = g.L.topTone === 1 ? 2 : 1, y0 = g.shY + 2, y1 = g.hipY;
    if (g.back) p.part(t, rrect(24 - g.bw * 0.4, y0, 24 + g.bw * 0.4, y1, 3), ALL);
    else if (g.side) p.part(t, rrect(g.bx0 - 6, y0, g.bx0 + 2, y1, 3), ALL);
  }
  function drawGuitar(g, behind) { // an electric guitar: a double-horned body at the hip, the neck up to the left
    var p = g.p, cx = g.front ? 24 + g.bw * 0.1 : g.back ? 24 : 24 + g.bw * 0.15, cy = g.hipY, ang = g.back ? 40 : -40;
    var body = and(or(ell(cx, cy + 3, 8, 5.6), tri(cx - 8, cy + 3, cx - 2, cy, cx - 7, cy - 9), tri(cx + 8, cy + 3, cx + 2, cy, cx + 6, cy - 7)),
      not(ell(cx, cy - 4, 3.2, 3.6)));
    p.part(0, rot(seg(cx, cy - 2, cx, cy - 22, 1), cx, cy, ang), ALL); // neck
    p.part(0, rot(tri(cx - 2, cy - 21, cx + 2.6, cy - 21, cx + 0.3, cy - 27), cx, cy, ang), ALL); // pointed headstock
    p.part(1, rot(body, cx, cy, ang), ALL);
    if (!g.back) {
      p.part(3, rot(or(rect(cx - 3, cy - 0.6, cx + 3, cy + 0.6), rect(cx - 3, cy + 2.4, cx + 3, cy + 3.6)), cx, cy, ang), ALL, true);
      p.part(3, rot(ell(cx + 4, cy + 5, 1, 1), cx, cy, ang), ALL, true);
    }
  }

  function prop(g) {
    var L = g.L, p = g.p, pr = L.prop, h = g.hand, x = h.x, y = h.y;
    if (!pr || pr === 5 || pr === 11) {
      if (pr === 5 && g.front) p.part(1, or(rect(g.bx0 + 2, g.shY, g.bx0 + 3.5, g.shY + 10), rect(g.bx1 - 3.5, g.shY, g.bx1 - 2, g.shY + 10)), ALL);
      if (pr === 11 && g.front) drawGuitar(g, false);
      return;
    }
    if (g.back && (pr === 3 || pr === 10 || pr === 15)) return; // held in front, hidden from behind
    var hi = 0;
    if (pr === 1) { // balloon on a string
      var bx = Math.min(x + 6, 58), by = g.top + 4, x00 = x;
      p.part(0, function (X, Y) { return Y < y && Y > by + 6 && Math.abs(X - (x00 + (bx - x00) * (y - Y) / (y - by - 6))) < 0.5; }, ALL, true);
      p.part(3, or(ell(bx, by, 5, 6), tri(bx - 1.5, by + 7.5, bx + 1.5, by + 7.5, bx, by + 5)), ALL);
      hi = 1;
    } else if (pr === 2) { // candied haws
      p.part(2, rect(x - 0.5, y - 20, x + 0.5, y + 2), ALL);
      p.part(1, or(ell(x, y - 7, 2.6, 2.4), ell(x, y - 11.5, 2.6, 2.4), ell(x, y - 16, 2.6, 2.4), ell(x, y - 20.5, 2.6, 2.4)), ALL);
    } else if (pr === 3) { // phone, tilted toward the face, a bright screen
      var pcx = x + 4, pcy = y - 7;
      p.part(0, rot(rrect(pcx - 3.4, pcy - 6, pcx + 3.4, pcy + 6, 1.2), pcx, pcy, -18), ALL);
      p.part(function (X, Y) { return (X - pcx) - (Y - pcy) * 0.6 > 0.6 && (X - pcx) - (Y - pcy) * 0.6 < 2.4 ? 3 : 2; },
        rot(rect(pcx - 2.2, pcy - 4.4, pcx + 2.2, pcy + 4), pcx, pcy, -18), ALL, true);
    } else if (pr === 4) { // handbag
      p.part(1, and(ell(x, y + 1, 3.5, 4), not(ell(x, y + 1, 2.2, 2.8)), below(y + 1)), ALL);
      p.part(1, rrect(x - 4, y + 1, x + 4, y + 8, 2), ALL);
    } else if (pr === 6) { // umbrella, open over the head, kept inside the picture
      var ur = 15, ury = 8, ucx = Math.max(ur + 0.5, Math.min(63.5 - ur, x + 4)), uyb = Math.max(g.top - 1, ury + 5); // the tip and its outline stay below the top row
      p.part(0, or(seg(ucx, uyb, x, y + 1, 0.55), and(ell(x - 1.5, y + 1, 2, 2), not(ell(x - 1.5, y + 0.2, 1.1, 1.2)), above(y + 0.5))), ALL);
      var canopy = and(ell(ucx, uyb, ur, ury), below(uyb), not(or(ell(ucx - ur * 0.66, uyb + 0.3, ur * 0.2, 1.4), ell(ucx, uyb + 0.3, ur * 0.2, 1.4), ell(ucx + ur * 0.66, uyb + 0.3, ur * 0.2, 1.4))));
      p.part(function (X, Y) { var a = Math.atan2(uyb - Y, X - ucx); return Math.floor(a / Math.PI * 6) & 1 ? 2 : 1; }, canopy, ALL);
      p.part(0, rect(ucx - 0.5, uyb - ury - 2.5, ucx + 0.5, uyb - ury + 0.5), ALL);
    } else if (pr === 7) { // folding fan, open, its panels in two tones so the folds show
      var fx = x + 2, fy = y - 1, fa0 = -2.6, fa1 = -0.55, fr = 11;
      var fan = function (X, Y) { var dx = X - fx, dy = Y - fy, d = dx * dx + dy * dy, a = Math.atan2(dy, dx); return d <= fr * fr && d >= 6 && a >= fa0 && a <= fa1; };
      p.part(function (X, Y) { var a = Math.atan2(Y - fy, X - fx); return Math.floor((a - fa0) / (fa1 - fa0) * 9) & 1 ? 2 : 3; }, fan, ALL);
      p.part(0, seg(fx, fy, fx + 1.5, fy + 3, 0.7), ALL);
    } else if (pr === 8) { // bubble tea: a tall cup, the pearls at the bottom, a fat straw
      var bcx = x + 4, bcy = y - 6, cup = or(tri(bcx - 3.6, bcy - 5, bcx + 3.6, bcy - 5, bcx + 2.6, bcy + 5), tri(bcx - 3.6, bcy - 5, bcx - 2.6, bcy + 5, bcx + 2.6, bcy + 5));
      p.part(0, rot(seg(bcx + 0.5, bcy - 5, bcx + 2.5, bcy - 11, 0.8), bcx, bcy, 10), ALL);
      p.part(3, rot(cup, bcx, bcy, 10), ALL);
      p.part(2, rot(and(ell(bcx, bcy - 5, 4, 1.6), below(bcy - 4.6)), bcx, bcy, 10), ALL);
      var pearls = function (X, Y) { var u = X - bcx, v = Y - (bcy + 1.5); return v > 0 && v < 3.2 && Math.abs(u) < 2.6 && ((Math.floor(u + 9) + Math.floor(v)) & 1) === 0; };
      p.part(0, rot(and(cup, pearls), bcx, bcy, 10), ALL, true);
    } else if (pr === 9) { // ice cream cone
      p.part(2, tri(x - 3, y - 6, x + 3, y - 6, x, y + 2), ALL);
      p.part(3, ell(x, y - 8, 3.6, 3.2), ALL);
    } else if (pr === 10) { // camera on a strap
      var cx = g.front ? 24 : g.bx1 - 1, cy = g.shY + 9;
      if (g.front) p.part(0, function (X, Y) { return Y > g.shY - 1 && Y < cy && Math.abs(Math.abs(X - 24) - (cy - Y) * 0.8) < 0.7; }, ALL, true);
      p.part(0, rrect(cx - 4, cy - 2, cx + 4, cy + 3, 1), ALL);
      p.part(2, ell(cx, cy + 0.5, 1.8, 1.8), ALL, true);
    } else if (pr === 12) { // a small flag
      p.part(0, rect(x - 0.4, y - 14, x + 0.4, y + 2), ALL);
      p.part(3, tri(x + 0.5, y - 14, x + 9, y - 11, x + 0.5, y - 8), ALL);
    } else if (pr === 13) { // paper lantern on a stick
      p.part(0, or(rect(x - 0.4, y - 16, x + 0.4, y), rect(x, y - 16, x + 6, y - 15)), ALL);
      p.part(3, ell(x + 6, y - 9, 4, 5), ALL);
      p.part(1, or(rect(x + 3, y - 14.5, x + 9, y - 13.5), rect(x + 3, y - 4.5, x + 9, y - 3.5)), ALL, true);
    } else if (pr === 14) { // flowers
      p.part(2, tri(x - 3, y - 6, x + 3, y - 6, x, y + 3), ALL);
      p.part(3, or(ell(x - 2, y - 8, 2.2, 2.2), ell(x + 2, y - 8, 2.2, 2.2), ell(x, y - 10.5, 2.2, 2.2)), ALL);
    } else if (pr === 15) { // an open book held up, tilted, its two pages with lines of text
      var kcx = x + 5, kcy = y - 5, kang = -14;
      p.part(1, rot(rect(kcx - 7, kcy - 4.5, kcx + 7, kcy + 4.8), kcx, kcy, kang), ALL);
      p.part(3, rot(or(rect(kcx - 6.4, kcy - 4, kcx - 0.5, kcy + 3.8), rect(kcx + 0.5, kcy - 4, kcx + 6.4, kcy + 3.8)), kcx, kcy, kang), ALL);
      p.part(0, rot(rect(kcx - 0.5, kcy - 4.2, kcx + 0.5, kcy + 4.6), kcx, kcy, kang), ALL, true);
      p.part(2, rot(function (X, Y) { var r = Y - (kcy - 2.5); return r >= 0 && r < 5.5 && (Math.floor(r) % 2 === 0) && ((X > kcx - 5.4 && X < kcx - 1.5) || (X > kcx + 1.5 && X < kcx + 5.4)); }, kcx, kcy, kang), ALL, true);
    } else if (pr === 16) { // skateboard under the arm
      p.part(1, rrect(x - 2, y - 14, x + 2, y + 6, 2), ALL);
      p.part(0, or(ell(x - 2.5, y - 10, 1.2, 1.2), ell(x - 2.5, y + 2, 1.2, 1.2)), ALL);
    } else if (pr === 17) { // kite on a string, high up
      var kx = Math.min(x + 9, 57), ky = g.top + 4, x01 = x;
      p.part(0, function (X, Y) { return Y < y && Y > ky + 5 && Math.abs(X - (x01 + (kx - x01) * (y - Y) / (y - ky - 5))) < 0.45; }, ALL, true);
      p.part(3, or(tri(kx - 4, ky, kx + 4, ky, kx, ky - 6), tri(kx - 4, ky, kx + 4, ky, kx, ky + 6)), ALL);
    } else if (pr === 18) { // cotton candy
      p.part(2, rect(x - 0.5, y - 8, x + 0.5, y + 2), ALL);
      p.part(3, or(ell(x, y - 13, 5, 5), ell(x - 3, y - 10, 3, 3), ell(x + 3, y - 10, 3, 3)), ALL);
    } else if (pr === 19) { // pinwheel
      p.part(0, rect(x - 0.4, y - 13, x + 0.4, y + 1), ALL);
      var c2x = x, c2y = y - 15;
      p.part(3, or(tri(c2x, c2y, c2x, c2y - 5, c2x + 4, c2y - 4), tri(c2x, c2y, c2x + 5, c2y, c2x + 4, c2y + 4), tri(c2x, c2y, c2x, c2y + 5, c2x - 4, c2y + 4), tri(c2x, c2y, c2x - 5, c2y, c2x - 4, c2y - 4)), ALL);
    } else if (pr === 20) { // a puppy at the feet
      var dx = Math.min(58, g.bx1 + g.aw + 6), dy = 95; // in the room on the right
      p.part(2, or(ell(dx, dy - 4, 4.5, 3), ell(dx + (g.back ? 0 : 3.5), dy - 8, 3, 2.8), rect(dx - 4, dy - 3, dx - 2.8, dy), rect(dx + 2, dy - 3, dx + 3.2, dy)), ALL);
      p.part(1, ell(dx + (g.back ? 0 : 4.5), dy - 9.5, 1.4, 2), ALL);
    }
    return hi;
  }

  // ---- entries: what a forum reply carries -------------------------------------------------------------------
  var LINE_MAX = 12, LINES_MAX = 3, ID_MAX = 16;
  // Words a line or a name may not hold. The list is short on purpose: it catches the usual ones, people read the rest.
  var BANNED = ["傻逼", "傻b", "煞笔", "沙比", "草泥马", "操你", "肏", "妈的", "他妈", "尼玛", "你妈", "去死", "婊", "贱人", "屌",
    "鸡巴", "狗日", "王八蛋", "滚蛋", "脑残", "智障", "废物", "垃圾人", "fuck", "shit", "bitch", "cunt", "dick", "asshole",
    "bastard", "nigg", "fag", "retard", "whore", "slut"];
  function chars(s) { // code points, so a rare character counts once
    var out = [], str = String(s);
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { out.push(str.charAt(i) + str.charAt(i + 1)); i++; } else out.push(str.charAt(i));
    }
    return out;
  }
  /* One line or the name. has(ch) says whether the game's font has a character.
   * -> null when fine, else {err: "empty" | "long" | "char" | "word" | "link" | "number" | "space", ch?} */
  function checkText(s, max, has) {
    s = String(s == null ? "" : s);
    var cs = chars(s);
    if (!cs.length || !s.trim()) return { err: "empty" };
    if (cs.length > max) return { err: "long" };
    if (/^\s|\s$/.test(s) || /\s\s/.test(s)) return { err: "space" };
    for (var i = 0; i < cs.length; i++) if (cs[i] !== " " && has && !has(cs[i])) return { err: "char", ch: cs[i] };
    var flat = s.toLowerCase().replace(/[\s.,;:!?_\-*~'"`，。！？、·…—]/g, "");
    for (var j = 0; j < BANNED.length; j++) if (flat.indexOf(BANNED[j]) >= 0) return { err: "word" };
    if (/https?|www|\.com|\.cn|\.net|\.org|@|＠/.test(s.toLowerCase())) return { err: "link" };
    if (/\d{7,}/.test(s.replace(/[\s-]/g, ""))) return { err: "number" };
    return null;
  }
  function fnv(str) { var h = 0x811c9dc5; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
  // the yes to other apps is in the key only when given, so replies made before it existed keep their keys
  function entryKey(e) { return ("0000" + (fnv(e.id + "|" + e.look + "|" + e.lines.join("|") + (e.npc === true ? "|npc" : "")) & 0xffff).toString(16)).slice(-4); }
  function makeEntry(id, look, lines, npc) {
    var e = { v: 1, id: String(id), look: typeof look === "string" ? look : encode(look), lines: (lines || []).filter(function (l) { return String(l).length; }).map(String) };
    if (npc) e.npc = true;
    e.k = entryKey(e);
    return e;
  }
  /* An entry from JSON text or an object. -> {entry, look} or {err, where?, detail?}.
   * where: "json" | "v" | "id" | "look" | "lines" | "line" (with n) | "npc" | "k" */
  function checkEntry(x, has) {
    var e = x;
    if (typeof x === "string") {
      // a phone or a forum may turn straight quotes into curly ones; try again with them straightened, only if the text fails as it is
      try { e = JSON.parse(x); } catch (er) { try { e = JSON.parse(x.replace(/[\u201c\u201d\u201e\u201f\u2033\uff02]/g, '"')); } catch (er2) { return { err: "json", where: "json" }; } }
    }
    if (!e || typeof e !== "object" || Array.isArray(e)) return { err: "json", where: "json" };
    if (e.v !== 1) return { err: "version", where: "v" };
    var bad = checkText(e.id, ID_MAX, has);
    if (bad) return { err: bad.err, ch: bad.ch, where: "id" };
    var d = decode(e.look);
    if (d.err) return { err: d.err, where: "look", field: d.field };
    if (!Array.isArray(e.lines) || e.lines.length > LINES_MAX) return { err: "lines", where: "lines" };
    for (var i = 0; i < e.lines.length; i++) {
      if (typeof e.lines[i] !== "string") return { err: "lines", where: "lines" };
      bad = checkText(e.lines[i], LINE_MAX, has);
      if (bad) return { err: bad.err, ch: bad.ch, where: "line", n: i };
    }
    if (e.npc !== undefined && typeof e.npc !== "boolean") return { err: "json", where: "npc" };
    if (e.k !== entryKey(e)) return { err: "key", where: "k" };
    var out = { v: 1, id: e.id, look: e.look, lines: e.lines.slice() };
    if (e.npc === true) out.npc = true;
    out.k = e.k;
    return { entry: out, look: d.look, npc: e.npc === true };
  }

  return {
    FIELDS: FIELDS, TONES: TONES, field: F, defaults: defaults, encode: encode, decode: decode,
    random: random, seeded: seeded, rng: rngOf, render: render,
    LINE_MAX: LINE_MAX, LINES_MAX: LINES_MAX, ID_MAX: ID_MAX, chars: chars, checkText: checkText,
    makeEntry: makeEntry, checkEntry: checkEntry, entryKey: entryKey
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = NMPeople;
