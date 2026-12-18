/* 中年修炼手册 / MidLife: shared art. Small stars (the icons are in src/49-icons.js), and you: a middle-aged man drawn
   by the people engine (src/60-people.js, a copy of the Night Market's), so his look is a look code like anyone's.
   MIT License. Copyright (c) 2026 Haowei Wu. */
ML.ICON = {}; /* filled in by src/49-icons.js */
ML.STAR = LoGame.sprites({
  on: ["..0..", ".000.", "00000", ".000.", ".0.0."],
  off: ["..1..", ".1.1.", "11.11", ".1.1.", ".1.1."]
});
/* n of three stars in a row from x, y; tone for the filled ones on a dark ground */
ML.drawStars = function (g, x, y, n, light) {
  for (var i = 0; i < 3; i++) {
    if (i < n) g.sprite(ML.STAR.on, x + i * 6, y, light ? { color: PAPER } : null);
    else g.sprite(ML.STAR.off, x + i * 6, y, light ? { color: MID } : null);
  }
};

/* ---------------- you ----------------
   A fixed look, built from the engine's fields: a side parting going thin, square glasses, tired eyes, stubble,
   a light polo shirt, dark trousers and slippers. Moods change only the face, for the moment. */
ML.ME = (function () {
  var l = NMPeople.defaults();
  l.height = 3; l.build = 6; l.head = 3; l.hair = 2; l.hairTone = 1; l.eyes = 9; l.brows = 1; l.mouth = 1;
  l.beard = 1; l.glasses = 2; l.top = 2; l.topTone = 2; l.bottom = 0; l.bottomTone = 1; l.shoes = 4; l.shoeTone = 1;
  return l;
})();
ML.MOODS = {
  calm: {},
  happy: { eyes: 2, mouth: 0 },
  hot: { eyes: 4, brows: 4, mouth: 6 },
  cold: { eyes: 3, brows: 5, mouth: 1 },
  proud: { eyes: 5, mouth: 5 }
};
var meCache = {};
/* what you wear changes as you go up: 墨镜 from 进阶 (indoors too), a dark jacket at 熟练, a sports jersey and
   trainers at 高手, and at 神级 a plain light shirt, no glasses, slippers */
ML.OUTFIT = [{}, { glasses: 3 }, { glasses: 3, top: 4, topTone: 1 }, { glasses: 2, top: 10, topTone: 3, shoes: 0 }, { glasses: 0, top: 2, topTone: 3 }];
/* size "street" (27 x 40) or "full" (64 x 96), dir 0 front 1 back 2 right, frame 0-2, mood a key of ML.MOODS */
ML.me = function (size, dir, frame, mood) {
  var tier = ML.S ? ML.S.tier : 0, key = size + dir + "." + (frame | 0) + "." + (mood || "calm") + "." + tier;
  if (!meCache[key]) {
    var l = {}, m = ML.MOODS[mood || "calm"] || {}, o = ML.OUTFIT[tier] || {}, k;
    for (k in ML.ME) l[k] = ML.ME[k];
    for (k in o) l[k] = o[k];
    for (k in m) l[k] = m[k];
    meCache[key] = NMPeople.render(l, { size: size, dir: dir | 0, frame: frame | 0 });
  }
  return meCache[key];
};
/* draw a picture from the engine standing on (x, footY), x under the person's middle */
ML.stand = function (g, f, x, footY, flip) {
  g.sprite(f, Math.round(flip ? x - (f.w - 1 - f.ax) : x - f.ax), Math.round(footY) - f.h, flip ? { flip: true } : null);
};
