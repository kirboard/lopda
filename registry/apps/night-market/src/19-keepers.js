/* 地板夜市 / Night Market: the people behind the stalls, and tonight's food. MIT License. Copyright (c) 2026 Haowei Wu.
   Every stall has its keeper, drawn by the people engine (60-people.js) from a seed of their own, so the ring-toss keeper
   is the same person every night. When a round takes a lot of a keeper's tickets, their face goes sour for the rest of
   the night (owner, 2026-12-14): a look of the moment, never part of anyone's code. Later a forum person who names a
   stall stands behind it in their own look.
   The three food stalls on the lower lane open with three dishes a night, picked from NM.FOODS by the night's number.
   A dish costs a coin and pays no tickets: the keeper asks one question, you answer, you eat, and the save keeps count
   of what you have tasted (S.ate). */
(function () {
  var P = NMPeople;
  NM.KEEPER_SEED = { hoop: 5101, balloon: 5102, counter: 5103, fish: 5104, marble: 5105, fortune: 5106, pusher: 5107 };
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
      opts: [[["萝卜", "Radish"], ["萝卜炖了一晚上。", "Stewed all night."]], [["鱼丸", "Fish balls"], ["鱼丸刚下锅。", "Fresh in the pot."]]] }
  ];
  NM.food = function (id) { for (var i = 0; i < NM.FOODS.length; i++) if (NM.FOODS[i].id === id) return NM.FOODS[i]; return null; };
  /* three dishes a night, the same three every time that night comes round */
  NM.foodTonight = function () {
    var night = (NM.S && NM.S.night) || 1, r = LoGame.rng(night * 104729 + 3), pool = NM.FOODS.slice(), out = [];
    while (out.length < 3) out.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]);
    return out;
  };
  /* the dish a food stall sells tonight: food1, food2 and food3 take the three in order */
  NM.dishAt = function (s) { return s && s.food != null ? NM.foodTonight()[s.food] || null : null; };
  NM.stallName = function (s) { var d = NM.dishAt(s); return T(d ? d.name : s.name); };
  /* "tonight's food: crepes, haws, oden" for the night's opening word, wrapped to its window */
  NM.bannerFood = function (g) {
    /* a line breaks between two dishes, never inside a name */
    var names = NM.foodTonight().map(function (d) { return T(d.name); }), lines = [t("小吃：", "Food: ") + names[0]], sep = t("、", ", ");
    for (var i = 1; i < names.length; i++) {
      var last = lines.length - 1, more = lines[last] + sep + names[i];
      if (g.measure(more) <= 132) lines[last] = more; else { lines[last] += t("、", ","); lines.push(names[i]); }
    }
    return lines;
  };
  NM.tasted = function () { var n = 0, a = (NM.S && NM.S.ate) || {}; for (var k in a) if (NM.food(k) && a[k] > 0) n++; return n; };

  /* ---- keepers ---- */
  function keeperSeed(s) { var d = NM.dishAt(s); return d ? d.seed : NM.KEEPER_SEED[s.id]; }
  NM.keeperOf = function (s) { var sd = keeperSeed(s); return sd ? { seed: sd, look: P.seeded(sd) } : null; };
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
        var face = NM.keeperPic(s, "face"), x = face ? 46 : 10, lines = g.wrap(text, 156 - x - 6).slice(0, 2);
        g.window(4, HUD + 3, 152, 42);
        if (face) { g.rect(8, HUD + 6, 36, 36, DARK); g.sprite(face, 8, HUD + 6); }
        for (var i = 0; i < lines.length; i++) g.text(lines[i], x, HUD + 24 - lines.length * 6 + i * 13);
      }
    };
  };
  NM.MENU_Y = HUD + 50;            /* a menu under the keeper's box */

  /* ---- buying a dish ---- */
  function dishScene(d) {
    return {
      draw: function (g) {
        g.dither(0, HUD, 160, 144 - HUD, INK, 3);
        NM.disc(g, 80, 66, 34, 26, DARK);
        var spr = NM.ART["food_" + d.id];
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
    NM.S.ate[d.id] = (NM.S.ate[d.id] || 0) + 1; NM.save();
    game.push(dishScene(d));
    sfx("open");
    await game.say([
      t("老板：", "Keeper: ") + t(o[1][0], o[1][1]),
      (first ? t("第一次吃{d}。", "Your first {d}. ", { d: T(d.dish) }) : t("又吃了一份{d}。", "Another {d}. ", { d: T(d.dish) })) +
        t("吃过 {k}/{n} 种。", "Tasted {k} of {n}.", { k: NM.tasted(), n: NM.FOODS.length })
    ]);
    game.pop();
  };
})();
