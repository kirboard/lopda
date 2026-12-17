/* 地板夜市 / Night Market: who walks the street. Forum people (replies made on the character page, collected by hand
   into NM.FORUM) come first; passers-by drawn from seeds fill the rest, seeds 1 to 200 less one for every forum
   person, so the street keeps about 200 people and forum people take their places over time. Each time the app
   opens it picks a new cast. Now and then a cat or a dog crosses the street. MIT License.
   A reply may ask for a stall ("stall": a stall's or a dish's id, outside the checked entry, so the key stays the
   same): the first reply to ask for one keeps it, one stall each; that person stands behind its counter in their own
   look, and the stall's prompt carries their name. People with a stall of their own don't walk the street. */
/* Each id is the poster's forum ID exactly as the forum shows it, even where the reply typed it otherwise
   (owner, 2026-12-16): floor 22 typed Michaelzss, floor 26 bo0o, floor 30 Ark, floor 60 Coolvv; their keys are worked out again. */
NM.FORUM = [
  /* 1, the opening post */ { "v": 1, "id": "屋大维", "look": "N1-2N4852B5PG2180", "lines": ["想去喝杯咖啡！", "完蛋了！", "不知道。。。"], "k": "b11e", "staff": "photo" },
  /* 2, floor 8 */ { "v": 1, "id": "yxqs", "look": "N1-21CJ8T40AG489A", "lines": ["醉后不知天在水", "满船清梦压星河"], "npc": true, "k": "4379", "stall": "chestnut" },
  /* 3, floor 12 */ { "v": 1, "id": "B1gCAt", "look": "N1-BQ8GRJA18G3B9J", "lines": ["唔……", "虎躯一震，", "哗……"], "k": "f831", "stall": "jiaozi" },
  /* 4, floor 14 */ { "v": 1, "id": "foolray", "look": "N1-364T4T2DDHJMB9", "lines": [], "npc": true, "k": "5923" },
  /* 5, floor 15 */ { "v": 1, "id": "Jeyha", "look": "N1-B7085JT35M06AT", "lines": ["爱与和平", "冷静……慢点……", "嘘……"], "npc": true, "k": "7294", "stall": "counter" },
  /* 6, floor 17 */ { "v": 1, "id": "qironghua", "look": "N1-1H4AMMA22HG6ET", "lines": ["慢慢来，比较快！"], "npc": true, "k": "7b15", "stall": "rc" },
  /* 7, floor 18 */ { "v": 1, "id": "wang3756", "look": "N1-SKHR2G03KHEM3B", "lines": ["想起了小学门口的糖稀摊", "故乡八十年代的牛肉拉面", "妈妈做的红焖羊肉太香了"], "npc": true, "k": "c808" },
  /* 8, floor 20 */ { "v": 1, "id": "admin01", "look": "N1-32CJ80000GB46Z", "lines": ["来自地板带着爱"], "npc": true, "k": "da74", "stall": "claw" },
  /* 9, floor 22 */ { "v": 1, "id": "michaelzss", "look": "N1-A2GG0E422S5C51", "lines": ["哈哈哈哈哈", "玩去吧~", "吃了吗"], "k": "1fbe" },
  /* 10, floor 23 */ { "v": 1, "id": "zerofire", "look": "N1-41ES5G971HW79V", "lines": ["我还是想你和你和你", "天啦噜", "笑不活了"], "npc": true, "k": "8f44" },
  /* 11, floor 26 */ { "v": 1, "id": "Bo0o", "look": "N1-2050GG62G62YSG", "lines": ["无尘贴膜", "自助体验，包贴包会", "bo0o"], "npc": true, "k": "c519", "stall": "film" },
  /* 12, floor 28 */ { "v": 1, "id": "huojianyjy", "look": "N1-A106A0CS69FE41", "lines": ["糖葫芦先生", "恭喜发财", "吉祥如意"], "npc": true, "k": "2fa7", "stall": "haws" },
  /* 13, floor 29, which replaces the same person's floor 27 (that one asked for the prize counter, already kept) */
  { "v": 1, "id": "foreverkeo", "look": "N1-9QAE166AP872YN", "lines": ["这位小伙，您面有凶相", "过来我和你聊聊", "保你逢凶化吉"], "npc": true, "k": "4268", "stall": "fortune" },
  /* 14, floor 30 */ { "v": 1, "id": "iamark", "look": "N1-M024RRB8FMJ176", "lines": ["好了好了", "坏了坏了", "这下好了"], "npc": true, "k": "c96e", "stall": "balloon" },
  /* 15, floor 33 */ { "v": 1, "id": "zhukerberg", "look": "N1-234894T4N50GE3", "lines": ["天地玄黄，宇宙洪荒", "弹得个天雷滚滚", "弹得个琴声朗朗"], "npc": true, "k": "bc72", "stall": "marble" },
  /* 16, floor 34 */ { "v": 1, "id": "弱水", "look": "N1-8800N8AAT9FF85", "lines": ["俗。。。"], "k": "8ac5", "stall": "boat" },
  /* 17, floor 39 */ { "v": 1, "id": "seaman321", "look": "N1-A4GG2W96P2A0P2", "lines": ["来自地板带着爱"], "npc": true, "k": "1a1e", "stall": "train" },
  /* 18, floor 41 */ { "v": 1, "id": "ruxpin", "look": "N1-264GDM257G0D1F", "lines": [], "npc": true, "k": "4418", "stall": "seeds" },
  /* 19, floor 43 */ { "v": 1, "id": "lovinglonely", "look": "N1-AJGMAC0G9184KZ", "lines": ["HiPDA!"], "npc": true, "k": "4802", "stall": "hoop" },
  /* 20, floor 46 */ { "v": 1, "id": "mabin", "look": "N1-2K4GCM0201227X", "lines": [], "npc": true, "k": "00e7" },
  /* 21, floor 51 */ { "v": 1, "id": "mountaintop", "look": "N1-1N0M44175C44NY", "lines": ["你好，养鱼吗？", "养鱼非常简单", "死了再买就行"], "npc": true, "k": "9e20", "stall": "fish" },
  /* 22, floor 52 */ { "v": 1, "id": "truealpha", "look": "N1-0K4B46021G4P76", "lines": ["生活在于折腾！", "没钱？", "那就先挣钱再折腾。"], "k": "f282" },
  /* 23, floor 54 */ { "v": 1, "id": "liruikan", "look": "N1-1K8B24156G24H8", "lines": [], "npc": true, "k": "87ba" },
  /* 24, floor 56 */ { "v": 1, "id": "dlss1d", "look": "N1-A4CGMBB7R0F40H", "lines": [], "npc": true, "k": "cfe8" },
  /* A reply that asks for a stall someone already keeps gets the nearest free game stall on the map (owner,
     2026-12-15). 25, floor 60, typed Coolvv: asked for the goldfish (floor 51 has them); the skates at first, then oden,
     whose fish balls suit the lines better (owner, 2026-12-17) */
  { "v": 1, "id": "coolvv", "look": "N1-246843A26H431T", "lines": ["小妹妹别走啊，蹲下来捞鱼", "不是鱼露，是鲈鱼哦", "鲸鱼鳄鱼鲨鱼，捞到都拿走"], "npc": true, "k": "404e", "stall": "oden" },
  /* 26, floor 61: asked for fortunes (floor 29 has them); the coin pusher at first, then cotton candy (owner, 2026-12-17) */
  { "v": 1, "id": "甜蚂蚁", "look": "N1-46KR6Y0H3G46PP", "lines": ["朕掐指一算", "你今日命犯桃花", "今晚会有十个壮汉陪你。"], "npc": true, "k": "3260", "stall": "floss" },
  /* 27, floor 63: asked for balloons (floor 30 has them), gets the pet stall */
  { "v": 1, "id": "ayang", "look": "N1-AM08MJ01V1PCTC", "lines": [], "npc": true, "k": "75ed", "stall": "pets" }
];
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
