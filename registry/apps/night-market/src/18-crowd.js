/* 地板夜市 / Night Market: who walks the street. Forum people come first: replies made on the character page, collected
   by hand into the Lo-PDA roster (registry/roster.json), which the runtime hands every app as PAD.roster (SPEC.md 6.11).
   The Night Market sees everyone who signed up here plus anyone from elsewhere who said yes to other apps. Seeded
   passers-by fill the rest, seeds 1 to 200 less one for every forum person, so the street keeps about 200 people and
   forum people take their places over time. Each time the app opens it picks a new cast. Now and then a cat or a dog
   crosses the street. MIT License.
   What is the Night Market's alone stays here, in NM.EXTRA by forum ID: the stall a reply asked for ("stall": a stall's
   or a dish's id, outside the checked entry, so the key stays the same; the first reply in roster order to ask for one
   keeps it, one stall each; that person stands behind its counter in their own look, and the stall's prompt carries
   their name; people with a stall of their own don't walk the street) and the market's staff ("staff"). */
/* A reply that asks for a stall someone already keeps gets the nearest free game stall on the map (owner, 2026-12-15).
   Floor numbers are the forum thread's; the roster keeps them too. */
NM.EXTRA = {
  "屋大维": { "staff": "photo" },     /* the opening post: walks the street and takes the group photo */
  "yxqs": { "stall": "chestnut" },     /* floor 8 */
  "B1gCAt": { "stall": "jiaozi" },     /* floor 12 */
  "Jeyha": { "stall": "counter" },     /* floor 15 */
  "qironghua": { "stall": "rc" },      /* floor 17 */
  "admin01": { "stall": "claw" },      /* floor 20 */
  "Bo0o": { "stall": "film" },         /* floor 26 */
  "huojianyjy": { "stall": "haws" },   /* floor 28 */
  "foreverkeo": { "stall": "fortune" },   /* floor 29, which replaces the same person's floor 27 (that one asked for the prize counter, already kept) */
  "iamark": { "stall": "balloon" },    /* floor 30 */
  "zhukerberg": { "stall": "marble" },   /* floor 33 */
  "弱水": { "stall": "boat" },          /* floor 34 */
  "seaman321": { "stall": "train" },   /* floor 39 */
  "ruxpin": { "stall": "seeds" },      /* floor 41 */
  "lovinglonely": { "stall": "hoop" },   /* floor 43 */
  "mountaintop": { "stall": "fish" },  /* floor 51 */
  /* floor 60, typed Coolvv: asked for the goldfish (floor 51 has them); the skates at first, then oden, then (his own
     word, with a new look and new lines, 2026-12-17) the coin pusher, free again since 0.16.8 */
  "coolvv": { "stall": "pusher" },
  /* floor 61: asked for fortunes (floor 29 has them); the coin pusher at first, then cotton candy (owner, 2026-12-17) */
  "甜蚂蚁": { "stall": "floss" },
  "ayang": { "stall": "pets" },        /* floor 63: asked for balloons (floor 30 has them), gets the pet stall */
  "blueraymond": { "stall": "candy" },  /* floor 66 */
  /* floor 68: asked for fortunes (floor 29 has them), gets the skates, the last free game stall */
  "smilebean": { "stall": "skate" },
  /* floor 70: asked for fortunes too; no game stall was left, so a dish: tea eggs */
  "jacop": { "stall": "teaegg" },
  "ujin": { "stall": "cases" },        /* floor 71, typed x_ujin */
  /* floor 75 asked for tea eggs (floor 70 has them); floor 79, the same person, picked the egg waffles instead */
  "styeath": { "stall": "waffle" }
};
/* the roster's people the game may draw, in join order, each with its Night Market extras; none on a runtime before
   the roster (only seeded passers-by then). The game's code and tests read NM.FORUM; it may be swapped whole. */
NM.forumOf = function (roster) {
  var out = [];
  for (var i = 0; roster && i < roster.length; i++) {
    var e = {}, x = roster[i], k, more = Object.prototype.hasOwnProperty.call(NM.EXTRA, x.id) ? NM.EXTRA[x.id] : null;
    for (k in x) e[k] = x[k];
    for (k in more) e[k] = more[k];
    out.push(e);
  }
  return out;
};
NM.FORUM = NM.forumOf(typeof PAD !== "undefined" && PAD && PAD.roster);
NM.PEOPLE = 200;   /* forum people and seeded passers-by together */
/* what a seeded passer-by says: two of these each, picked by the seed, said in turn like a forum person's lines */
NM.CHAT = [
  ["今晚人真多。", "Busy tonight."], ["套圈好难。", "Ring toss is hard."], ["你也来逛啊？", "Out for a walk too?"],
  ["我赢了一只青蛙。", "I won a tin frog."], ["金鱼会跑。", "The fish dodge."], ["再玩一局就走。", "One more round."],
  ["好香啊。", "Something smells good."], ["灯真好看。", "Nice lights."], ["我在等朋友。", "Waiting for a friend."],
  ["小吃摊还没开？", "Food stalls shut?"], ["票攒够了！", "Enough tickets!"], ["弹珠台我最行。", "I rule the marbles."],
  ["别挡路哦。", "Mind the way."], ["明天还来。", "Back tomorrow."], ["气球打不破。", "Balloons won't pop."],
  ["扭蛋出了个重复的。", "Got a double capsule."], ["有点冷。", "Bit cold out."], ["你见过那只猫吗？", "Seen the cat?"],
  ["钱包要空了。", "Almost out of coins."], ["这里每晚都开吗？", "Open every night?"]
];
NM.ME_SEED = 4004;   /* how you look on the street: one seeded person, the same every night */
NM.CAST = 24;      /* how many of them walk tonight */

(function () {
  var P = NMPeople;
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(NM.rnd.next() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  /* the forum people the game can draw: a reply that fails its check (a hand edit, a later format) is left out */
  NM.forumPeople = function () {
    var out = [];
    for (var i = 0; i < NM.FORUM.length; i++) {
      var r = P.checkEntry(NM.FORUM[i]);
      if (!r.err) out.push({ id: r.entry.id, look: r.look, lines: r.entry.lines, forum: true, said: 0, stall: NM.FORUM[i].stall, staff: NM.FORUM[i].staff });
    }
    return out;
  };
  /* who keeps which stall: first come, first served, one stall each; a stall or dish the game doesn't have is ignored */
  NM.claimable = function () {
    var ids = Object.keys(NM.KEEPER_SEED).concat(NM.FOODS.map(function (f) { return f.id; }), NM.GOODS.map(function (f) { return f.id; }));
    for (var k in NM.FESTS) ids.push(NM.FESTS[k].food.id);
    return ids;
  };
  var claims = null, claimsOf = null;
  NM.claims = function () {
    if (claims && claimsOf === NM.FORUM) return claims;
    claims = {}; claimsOf = NM.FORUM;
    var ok = NM.claimable(), people = NM.forumPeople(), has = {};
    for (var i = 0; i < people.length; i++) {
      var w = people[i];
      if (typeof w.stall === "string" && ok.indexOf(w.stall) >= 0 && !claims[w.stall] && !has[w.id]) { claims[w.stall] = w; has[w.id] = 1; }
    }
    return claims;
  };
  NM.ownerOf = function (key) { return (key && NM.claims()[key]) || null; };
  /* who keeps a stall that is out tonight: a game stall always is; a dish, cart or festival food only on its nights.
     Everyone else with a claim walks the street like anybody (owner, 2026-12-15) */
  NM.atStallTonight = function () {
    var held = {}, c = NM.claims(), out = {};
    for (var i = 0; i < NM.STALLS.length; i++) if (NM.keeperOf(NM.STALLS[i])) out[NM.claimKey(NM.STALLS[i])] = 1;
    for (var k0 in c) if (NM.KEEPER_SEED[k0] || out[k0]) held[c[k0].id] = 1;
    return held;
  };
  /* the market's own staff, outside the stall claims: the author walks the street like everyone and runs over to
     the tripod in the backyard to take the group photo (owner, 2026-12-15), 23-photo.js; null when nobody holds the job */
  NM.staff = function (job) {
    var all = NM.forumPeople();
    for (var i = 0; i < all.length; i++) if (all[i].staff === job) return all[i];
    return null;
  };
  /* tonight's cast: forum people first, in a new order each time; seeded passers-by only for the places left */
  NM.pickCast = function () {
    var held = NM.atStallTonight();
    var all = NM.forumPeople(), forum = shuffle(all.filter(function (w) { return !held[w.id]; })), cast = forum.slice(0, NM.CAST);
    /* owners behind their counters still count: the market keeps NM.PEOPLE people in all */
    var seeds = [], n = Math.max(0, NM.PEOPLE - all.length);
    for (var s = 1; s <= n; s++) seeds.push(s);
    shuffle(seeds);
    for (var k = 0; cast.length < NM.CAST && k < seeds.length; k++) {
      var sd = seeds[k], c1 = (sd * 7) % NM.CHAT.length, c2 = (c1 + 1 + sd % (NM.CHAT.length - 1)) % NM.CHAT.length;
      cast.push({ seed: sd, look: P.seeded(sd), lines: [NM.CHAT[c1], NM.CHAT[c2]], said: 0 });
    }
    return cast;
  };
  /* a walker's three frames at street size facing one way (0 front, 1 back, 2 right), each drawn once */
  NM.walkFrames = function (who, dir) {
    dir = dir == null ? 2 : dir;
    if (!who.frames) who.frames = [];
    if (!who.frames[dir]) who.frames[dir] = [0, 1, 2].map(function (f) { return P.render(who.look, { size: "street", dir: dir, frame: f }); });
    return who.frames[dir];
  };
  NM.talkPicture = function (who) {
    if (!who.full) who.full = P.render(who.look, { size: "full", dir: 0, frame: 0 });
    return who.full;
  };
  /* forum people say their lines in turn, starting with a random one */
  NM.nextLine = function (who) {
    var l = who.lines || [];
    if (!l.length) return "……";
    if (!who.said) who.said = 1 + Math.floor(NM.rnd.next() * l.length);
    var line = l[(who.said++ - 1) % l.length];
    return typeof line === "string" ? line : t(line[0], line[1]);
  };
  /* the name on the talk box: a forum person's id, or 路人 for a seeded passer-by */
  NM.whoName = function (who) { return who.forum ? who.id : t("路人", "Passer-by"); };
  /* you: the look kept in the save (My look, src/25-me.js), or the default seeded one. A new look is a new
     object, so its cached walking frames are drawn again. */
  NM.me = function () {
    var code = (NM.S && NM.S.me) || null;
    if (!NM._me || NM._me.code !== code) {
      var d = code ? P.decode(code) : null;
      NM._me = { code: code, look: d && d.look ? d.look : P.seeded(NM.ME_SEED) };
    }
    return NM._me;
  };
})();

NM.ANIMALS = {
  cat: { says: { zh: "喵喵", en: "Meow" }, name: { zh: "猫", en: "Cat" }, frames: LoGame.sprites({
    a: [
      ".2........2..2.",
      ".2........22222",
      "..2.......22202",
      "..2.......22222",
      "...2222222222..",
      "...2222222222..",
      "...222222222...",
      "...2.2....2.2..",
      "...2.2....2.2.."
    ],
    b: [
      ".2........2..2.",
      ".2........22222",
      "..2.......22202",
      "..2.......22222",
      "...2222222222..",
      "...2222222222..",
      "...222222222...",
      "....2.2..2.2...",
      "....2.2..2.2..."
    ]
  }) },
  dog: { says: { zh: "汪汪", en: "Woof" }, name: { zh: "狗", en: "Dog" }, frames: LoGame.sprites({
    a: [
      "..........222...",
      "..........1222..",
      ".2........120222",
      ".2........122220",
      "..2.......12222.",
      "...2222222222...",
      "...2222222222...",
      "...222222222....",
      "...2.2....2.2...",
      "...2.2....2.2..."
    ],
    b: [
      "..........222...",
      "..........1222..",
      ".2........120222",
      ".2........122220",
      "..2.......12222.",
      "...2222222222...",
      "...2222222222...",
      "...222222222....",
      "....2.2..2.2....",
      "....2.2..2.2...."
    ]
  }) }
};
