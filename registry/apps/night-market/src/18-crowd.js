/* 夜市 / Night Market: who walks the street. Forum people (replies made on the character page, collected by hand
   into NM.FORUM) come first; passers-by drawn from seeds fill the rest, seeds 1 to 200 less one for every forum
   person, so the street keeps about 200 people and forum people take their places over time. Each time the app
   opens it picks a new cast. Now and then a cat or a dog crosses the street. MIT License. */
NM.FORUM = [
  /* 1 */ { "v": 1, "id": "屋大维", "look": "N1-2N4852B5PG2180", "lines": ["想去喝杯咖啡！", "完蛋了！", "不知道。。。"], "k": "b11e" }
];
NM.PEOPLE = 200;   /* forum people and seeded passers-by together */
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
      if (!r.err) out.push({ id: r.entry.id, look: r.look, lines: r.entry.lines, forum: true, said: 0 });
    }
    return out;
  };
  /* tonight's cast: forum people first, in a new order each time; seeded passers-by only for the places left */
  NM.pickCast = function () {
    var forum = shuffle(NM.forumPeople()), cast = forum.slice(0, NM.CAST);
    var seeds = [], n = Math.max(0, NM.PEOPLE - forum.length);
    for (var s = 1; s <= n; s++) seeds.push(s);
    shuffle(seeds);
    for (var k = 0; cast.length < NM.CAST && k < seeds.length; k++) cast.push({ seed: seeds[k], look: P.seeded(seeds[k]) });
    return cast;
  };
  /* a walker's three side frames at street size, drawn once */
  NM.walkFrames = function (who) {
    if (!who.frames) who.frames = [0, 1, 2].map(function (f) { return P.render(who.look, { size: "street", dir: 2, frame: f }); });
    return who.frames;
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
    return l[(who.said++ - 1) % l.length];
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
