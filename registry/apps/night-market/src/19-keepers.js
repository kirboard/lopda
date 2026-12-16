/* 地板夜市 / Night Market: the people behind the stalls, and tonight's food. MIT License. Copyright (c) 2026 Haowei Wu.
   Every stall has its keeper, drawn by the people engine (60-people.js) from a seed of their own, so the ring-toss keeper
   is the same person every night. When a round takes a lot of a keeper's tickets, their face goes sour for the rest of
   the night (owner, 2026-12-14): a look of the moment, never part of anyone's code. Later a forum person who names a
   stall stands behind it in their own look.
   All five food stalls on the lower lane open every night, five dishes picked from NM.FOODS by the night's number
   (owner, 2026-12-15: too many shut stalls look bad; it was three to five before).
   A dish costs a coin and pays no tickets: the keeper asks one question, you answer, you eat, and the save keeps count
   of what you have tasted (S.ate).
   Every night one or two carts stand at the far end of the upper lane (S.carts, rolled when the night starts): seeds and
   peanuts, sugar-roasted chestnuts, screen film or cases for your handheld. They sell like a food stall; film and cases
   are for fun and are not counted. */
(function () {
  var P = NMPeople;
  NM.KEEPER_SEED = { hoop: 5101, balloon: 5102, counter: 5103, fish: 5104, marble: 5105, fortune: 5106, pusher: 5107, rc: 5108, boat: 5109, pets: 5110, train: 5111, skate: 5112, claw: 5113, candy: 5114 };
  NM.sour = {};                    /* stall id -> 1 once a round there took a lot of tickets; a new night clears it */

  /* ---- tonight's food ---- */
  NM.FOODS = [
    { id: "jianbing", seed: 5201, name: { zh: "煎饼", en: "Crepes" }, dish: { zh: "煎饼果子", en: "crepe" },
      ask: { zh: "加蛋吗？", en: "Add an egg?" },
      opts: [[["加一个", "One egg"], ["好嘞，一个蛋！", "One egg, coming up!"]], [["加两个", "Two eggs"], ["两个！今天吃好点。", "Two! Treat yourself."]]] },
    { id: "haws", seed: 5202, name: { zh: "糖葫芦", en: "Haws" }, dish: { zh: "糖葫芦", en: "candied haw stick" },
      ask: { zh: "要哪串？", en: "Which one?" },
      opts: [[["山楂", "Hawthorn"], ["老味道。", "The classic."]], [["草莓", "Strawberry"], ["今天的草莓特别甜。", "Sweet ones today."]]] },
    { id: "sausage", seed: 5203, name: { zh: "烤肠", en: "Sausage" }, dish: { zh: "烤肠", en: "grilled sausage" },
      ask: { zh: "要辣吗？", en: "Spicy?" },
      opts: [[["要辣", "Spicy"], ["辣椒粉管够！", "All the chili you like!"]], [["不辣", "Mild"], ["原味最香。", "Plain is best."]]] },
    { id: "tofu", seed: 5204, name: { zh: "臭豆腐", en: "Tofu" }, dish: { zh: "臭豆腐", en: "stinky tofu" },
      ask: { zh: "要辣吗？", en: "Spicy?" },
      opts: [[["特辣", "Extra hot"], ["胆子不小啊！", "Brave one!"]], [["微辣", "A little"], ["微辣，刚刚好。", "Just right."]]] },
    { id: "waffle", seed: 5205, name: { zh: "鸡蛋仔", en: "Waffles" }, dish: { zh: "鸡蛋仔", en: "egg waffle" },
      ask: { zh: "什么味的？", en: "Which flavour?" },
      opts: [[["原味", "Plain"], ["刚出炉，趁热。", "Fresh off the iron."]], [["巧克力", "Chocolate"], ["多抹一层给你。", "Extra chocolate for you."]]] },
    { id: "yam", seed: 5206, name: { zh: "烤红薯", en: "Yams" }, dish: { zh: "烤红薯", en: "roast sweet potato" },
      ask: { zh: "大的小的？", en: "Big or small?" },
      opts: [[["大的", "Big"], ["小心烫手！", "Careful, it's hot!"]], [["小的", "Small"], ["小的最甜。", "Small ones are sweetest."]]] },
    { id: "floss", seed: 5207, name: { zh: "棉花糖", en: "Floss" }, dish: { zh: "棉花糖", en: "cotton candy" },
      ask: { zh: "要什么形状？", en: "What shape?" },
      opts: [[["一朵云", "A cloud"], ["一朵大云来了。", "One big cloud."]], [["一只兔子", "A rabbit"], ["兔子耳朵给你捏好了。", "Rabbit ears, done."]]] },
    { id: "oden", seed: 5208, name: { zh: "关东煮", en: "Oden" }, dish: { zh: "关东煮", en: "oden" },
      ask: { zh: "来点什么？", en: "What'll it be?" },
      opts: [[["萝卜", "Radish"], ["萝卜炖了一晚上。", "Stewed all night."]], [["鱼丸", "Fish balls"], ["鱼丸刚下锅。", "Fresh in the pot."]]] },
    /* asked for on the forum (floor 45, 2026-12-16) */
    { id: "roujiamo", seed: 5213, name: { zh: "肉夹馍", en: "Roujiamo" }, dish: { zh: "肉夹馍", en: "roujiamo" },
      ask: { zh: "肥的瘦的？", en: "Fatty or lean?" },
      opts: [[["肥瘦", "Mixed"], ["肥瘦相间，最香。", "Half and half, the best."]], [["纯瘦", "Lean"], ["多给你剁点肉。", "A bit more meat for you."]]] },
    { id: "teaegg", seed: 5214, name: { zh: "茶叶蛋", en: "Tea eggs" }, dish: { zh: "茶叶蛋", en: "tea egg" },
      ask: { zh: "要几个？", en: "How many?" },
      opts: [[["一个", "One"], ["卤了一天，入味。", "Simmered all day."]], [["两个", "Two"], ["揣兜里暖暖手。", "Keep your hands warm."]]] },
    /* the two snack carts: never on a food stall, only on the carts' nights */
    { id: "seeds", cart: true, seed: 5209, name: { zh: "瓜子花生", en: "Peanuts" }, dish: { zh: "瓜子花生", en: "seeds and peanuts" },
      ask: { zh: "要哪样？", en: "Which one?" },
      opts: [[["瓜子", "Seeds"], ["五香的，嗑起来停不下。", "Five-spice. You won't stop."]], [["花生", "Peanuts"], ["刚炒的，还烫着。", "Just roasted, still warm."]]] },
    { id: "chestnut", cart: true, seed: 5210, name: { zh: "糖炒栗子", en: "Chestnuts" }, dish: { zh: "糖炒栗子", en: "roast chestnuts" },
      ask: { zh: "要多少？", en: "How many?" },
      opts: [[["一小袋", "A small bag"], ["一小袋，热乎的。", "A small bag, nice and hot."]], [["一大袋", "A big bag"], ["分给朋友一起吃。", "Share them with friends."]]] }
  ];
  /* the two goods carts: something for your handheld, 1 coin, for fun */
  NM.GOODS = [
    { id: "film", goods: true, seed: 5211, name: { zh: "贴膜", en: "Film" }, dish: { zh: "贴膜", en: "screen film" },
      ask: { zh: "贴哪种膜？", en: "Which film?" }, done: { zh: "掌机的屏幕亮晶晶的。", en: "Your screen shines." },
      opts: [[["高清膜", "Clear"], ["一个气泡都没有。", "Not one bubble."]], [["防窥膜", "Privacy"], ["这下谁也偷看不了。", "Nobody can peek now."]]] },
    { id: "cases", goods: true, seed: 5212, name: { zh: "手机壳", en: "Cases" }, dish: { zh: "手机壳", en: "case" },
      ask: { zh: "喜欢哪个？", en: "Which one?" }, done: { zh: "掌机换上了新壳。", en: "A new case for your handheld." },
      opts: [[["格子", "Checks"], ["格子的耐脏。", "Checks hide the dirt."], "goods_check"], [["小鸭", "Duck"], ["小鸭最受欢迎。", "The duck sells best."], "goods_duck"]] }
  ];
  NM.CARTS = ["seeds", "chestnut", "film", "cases"];
  NM.food = function (id) { for (var i = 0; i < NM.FOODS.length; i++) if (NM.FOODS[i].id === id) return NM.FOODS[i]; return null; };
  NM.cartItem = function (id) { return NM.food(id) || NM.GOODS.filter(function (g) { return g.id === id; })[0] || null; };
  /* five of the ten dishes every night, the same ones every time that night comes round */
  NM.dishCount = function () { return 5; };
  NM.foodTonight = function () {
    var night = (NM.S && NM.S.night) || 1, r = LoGame.rng(night * 104729 + 3), out = [], n = NM.dishCount(night);
    var pool = NM.FOODS.filter(function (f) { return !f.cart; });
    while (out.length < n) out.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]);
    var f = NM.fest(); if (f) out[0] = f.food;   /* 29-festivals.js: the festival dish takes the first food stall */
    return out;
  };
  /* tonight's carts: one or two of the four, never none (an empty slot is benches, 20-street.js) */
  NM.rollCarts = function (night) {
    var r = LoGame.rng(night * 3571 + 29), x = r.next(), n = x < 0.5 ? 1 : 2, pool = NM.CARTS.slice(), out = [];
    while (out.length < n) out.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]);
    return out;
  };
  /* what a stall sells tonight: food1-food5 take tonight's dishes in order, cart1 and cart2 tonight's carts */
  NM.dishAt = function (s) {
    if (!s) return null;
    if (s.food != null) return NM.foodTonight()[s.food] || null;
    if (s.cart != null) { var c = (NM.S && NM.S.carts) || []; return c[s.cart] ? NM.cartItem(c[s.cart]) : null; }
    return null;
  };
  NM.isShop = function (s) { return !!s && (s.food != null || s.cart != null); };
  NM.stallName = function (s) { var d = NM.dishAt(s); return d ? T(d.name) : NM.benches(s) ? t("长椅", "Benches") : T(s.name); };
  /* a cart slot with no cart tonight holds two benches and a little table, a place to sit, not a shut stall */
  NM.benches = function (s) { return !!s && s.cart != null && !NM.dishAt(s); };
  /* "tonight's food: crepes, haws, oden" for the night's opening word, wrapped to its window; the carts' line likewise */
  NM.bannerFood = function (g, carts) {
    /* a line breaks between two dishes, never inside a name; a line that goes on keeps room for its 、 */
    var list = carts ? ((NM.S && NM.S.carts) || []).map(NM.cartItem).filter(Boolean) : NM.foodTonight();
    if (!list.length) return [];
    var names = list.map(function (d) { return T(d.name); }), lines = [(carts ? t("推车：", "Carts: ") : t("小吃：", "Food: ")) + names[0]], sep = t("、", ", ");
    for (var i = 1; i < names.length; i++) {
      var last = lines.length - 1, more = lines[last] + sep + names[i], tail = i < names.length - 1 ? t("、", ",") : "";
      if (g.measure(more + tail) <= 132) lines[last] = more; else { lines[last] += t("、", ","); lines.push(names[i]); }
    }
    return lines;
  };
  NM.tasted = function () { var n = 0, a = (NM.S && NM.S.ate) || {}; for (var k in a) if (NM.food(k) && a[k] > 0) n++; return n; };

  /* ---- keepers ---- */
  function keeperSeed(s) { var d = NM.dishAt(s); return d ? d.seed : NM.KEEPER_SEED[s.id]; }
  /* the stall's key for a forum claim: tonight's dish or cart item, else the stall itself (18-crowd.js) */
  NM.claimKey = function (s) { var d = NM.dishAt(s); return d ? d.id : s && s.id; };
  NM.keeperOf = function (s) {
    var o = NM.ownerOf(NM.claimKey(s)), sd = keeperSeed(s);
    if (o && sd) return { seed: "f:" + o.id, look: o.look, who: o };
    return sd ? { seed: sd, look: P.seeded(sd) } : null;
  };
  /* the prompt over a stall: 阿明的套圈 when a forum person keeps it and that fits, else the stall's own name */
  NM.promptName = function (g, s) {
    var k = NM.keeperOf(s), name = NM.stallName(s);
    if (!k || !k.who) return name;
    var both = t("{id}的{s}", "{id}'s {s}", { id: k.who.id, s: name });
    return g.measure(both) <= 128 ? both : k.who.id;
  };
  /* the top rows of a picture, from the hair down: a keeper behind a counter, or a face in a box */
  function crop(pic, x0, w, h) {
    var top = 0;
    for (var y = 0; y < pic.h && !top; y++) for (var x = 0; x < pic.w; x++) if (pic.px[y * pic.w + x] !== 255) { top = y; break; }
    top = Math.max(0, top - 1);
    var px = new Uint8Array(w * h);
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
      var sx = x0 + i, sy = top + j;
      px[j * w + i] = sx >= 0 && sx < pic.w && sy < pic.h ? pic.px[sy * pic.w + sx] : 255;
    }
    return { w: w, h: h, px: px };
  }
  var cache = {};
  /* size "street": head and shoulders over the counter, 27 x 16; "face": a 36 x 36 portrait for the keeper's word */
  NM.keeperPic = function (s, size) {
    var k = NM.keeperOf(s); if (!k) return null;
    var mood = NM.sour[s.id] ? "sour" : "", key = k.seed + size + mood;
    if (!cache[key]) {
      var street = size === "street", pic = P.render(k.look, { size: street ? "street" : "full", dir: 0, frame: 0, mood: mood });
      cache[key] = street ? crop(pic, 0, pic.w, 16) : crop(pic, 6, 36, 36);
    }
    return cache[key];
  };
  /* the keeper's word, a box at the top with their face; the menu sits under it */
  NM.keeperBox = function (s, text) {
    return {
      draw: function (g) {
        /* a forum person's stall: their name opens the line, 阿明：要辣吗？ */
        var face = NM.keeperPic(s, "face"), x = face ? 46 : 10, k = NM.keeperOf(s), said = k && k.who ? k.who.id + t("：", ": ") + text : text;
        var lines = g.wrap(said, 156 - x - 6);
        if (lines.length > 3) lines = g.wrap(text, 156 - x - 6);   /* a long name: the question comes first */
        lines = lines.slice(0, 3);
        g.window(4, HUD + 3, 152, 42);
        if (face) { g.rect(8, HUD + 6, 36, 36, DARK); g.sprite(face, 8, HUD + 6); }
        for (var i = 0; i < lines.length; i++) g.text(lines[i], x, HUD + 24 - lines.length * 6 + i * 13);
      }
    };
  };
  NM.MENU_Y = HUD + 50;            /* a menu under the keeper's box */
  /* a forum owner's own word the first time you open their stall each night, in their box with their face, before
     the stall's usual question (owner, 2026-12-16): one press of A or B goes on */
  var greeted = {}, greetNight = -1;
  NM.greet = async function (s) {
    var w = NM.stallTalker && NM.stallTalker(s);
    if (!w) return false;
    if (greetNight !== NM.S.night) { greeted = {}; greetNight = NM.S.night; }
    if (greeted[s.id]) return false;
    greeted[s.id] = 1;
    sfx("tap");
    game.push(NM.keeperBox(s, NM.nextLine(w)));
    await game.push({
      update: function () { if (game.ok() || game.pressed("b")) game.pop(); },
      draw: function (g) { if (Math.floor(game.time * 2) % 2) g.arrow(148, HUD + 37, "down"); }
    });
    game.pop();
    return true;
  };

  /* ---- buying a dish ---- */
  function dishScene(d, pic) {
    return {
      draw: function (g) {
        g.dither(0, HUD, 160, 144 - HUD, INK, 3);
        NM.disc(g, 80, 66, 34, 26, DARK);
        var spr = NM.ART[pic || (d.goods ? "goods_" : "food_") + d.id];
        if (spr) NM.spriteScaled(g, spr, 80, 86 - Math.round((48 - spr.h * 3) / 2), 3);
      }
    };
  }
  NM.eat = async function (s) {
    var d = NM.dishAt(s); if (!d) return;
    if (NM.S.coins <= 0) {
      await game.say(t("今晚的币用完了。去兑奖，或去换币摊开下一晚。", "No coins left tonight. Swap tickets, or start a new night at the coin booth."));
      return;
    }
    game.push(NM.keeperBox(s, t("{d}，1 币一份。", "{d}: 1 coin each.", { d: T(d.dish) })));
    var i = await game.choose([t("来一份（1 币）", "One, please (1 coin)"), t("算了", "Not now")], { cancel: true, y: NM.MENU_Y });
    game.pop();
    if (i !== 0 || !NM.payCoin()) return;
    sfx("coin");
    game.push(NM.keeperBox(s, T(d.ask)));
    var a = await game.choose(d.opts.map(function (o) { return t(o[0][0], o[0][1]); }), { cancel: false, y: NM.MENU_Y });
    game.pop();
    var o = d.opts[a] || d.opts[0], first = !(NM.S.ate[d.id] > 0);
    game.push(dishScene(d, o[2]));
    sfx("open");
    if (d.goods) {
      await game.say([t("老板：", "Keeper: ") + t(o[1][0], o[1][1]), T(d.done)]);
      game.pop();
      return;
    }
    NM.S.ate[d.id] = (NM.S.ate[d.id] || 0) + 1; NM.save();
    await game.say([
      t("老板：", "Keeper: ") + t(o[1][0], o[1][1]),
      d.fest ? t("过节才有的{d}。", "A festival {d}.", { d: T(d.dish) }) :
      (first ? t("第一次吃{d}。", "Your first {d}. ", { d: T(d.dish) }) : t("又吃了一份{d}。", "Another {d}. ", { d: T(d.dish) })) +
        t("吃过 {k}/{n} 种。", "Tasted {k} of {n}.", { k: NM.tasted(), n: NM.FOODS.length })
    ]);
    game.pop();
  };
})();
