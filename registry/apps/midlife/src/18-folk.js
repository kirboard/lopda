/* 中年修炼手册 / MidLife: people from the forum. The runtime hands every app the Lo-PDA roster (registry/roster.json)
   as PAD.roster (SPEC.md 6.11): the forum people who signed up in this app and those, mostly from the Night Market,
   who said yes to other apps too (npc: true). Nobody else is here, and anyone taken out of the roster comes out of
   this game as well. On a runtime before the roster there are only seeded passers-by. They come by in 不解释 and are
   named in the credits; passers-by drawn from seeds come between them. MIT License. */
ML.FORUM = (typeof PAD !== "undefined" && PAD && PAD.roster) || [];
(function () {
  var list = null, pics = {};
  /* the forum people who pass the engine's check, in the roster's order */
  ML.folk = function () {
    if (list) return list;
    list = [];
    ML.FORUM.forEach(function (e) {
      var r = NMPeople.checkEntry(e);
      if (!r.err) list.push({ id: r.entry.id, look: r.look, lines: r.entry.lines, forum: true });
    });
    return list;
  };
  /* visitor n of a round: two forum people, then a passer-by from a seed, and so on; seed picks where to start */
  ML.visitor = function (n, seed) {
    var f = ML.folk();
    if (f.length && n % 3 !== 2) return f[(seed + n - Math.floor(n / 3)) % f.length];
    return { id: "", look: NMPeople.seeded(seed * 31 + n + 1), lines: [], forum: false, seed: seed * 31 + n + 1 };
  };
  /* a visitor's picture, with a mood laid over the face like your own */
  ML.folkPic = function (p, size, dir, frame, mood) {
    var key = (p.forum ? "f" + p.id : "s" + p.seed) + size + dir + "." + (frame | 0) + "." + (mood || "calm");
    if (!pics[key]) {
      var l = {}, m = ML.MOODS[mood || "calm"] || {}, k;
      for (k in p.look) l[k] = p.look[k];
      for (k in m) l[k] = m[k];
      pics[key] = NMPeople.render(l, { size: size, dir: dir | 0, frame: frame | 0 });
    }
    return pics[key];
  };
})();
