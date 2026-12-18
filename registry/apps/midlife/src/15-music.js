/* 中年修炼手册 / MidLife: original music, written for this game (MIT, like the rest of it). MML is in SPEC.md 6.3.
   Nothing here comes from another game or song.
     title   F major pentatonic, 80 bpm, 8 bars: an unhurried tune for an afternoon on the river bank.
     ending  the same tune slower and softer, played once, a long last note.
   Soft for a phone speaker: the triangle sings the tune in octave 4, the second pulse keeps a thin off-beat
   chord, a brush ticks now and then, and there is no low bass line. */
ML.MUSIC = (function () {
  var tune = "| a4 g f g4 >c4< | d4. f g2 | a4 >c< a g4 f g | a2. r4" +
    "| >c4< a g a4 >d4< | >c< a g f g2 | f4 d c d4 f g | f2. r4";
  var chords = "| r a r >c< r a r >c< | r f r a r d r f | r a r >c< r a r >c< | r a r >c< r a r >c<" +
    "| r g r >c< r g r >c< | r g r >c< r g r >d< | r f r a r d r f | r a r >c< r a r >c<";
  return {
    title: { bpm: 80, tri: "v11 o4 l8" + tune, p2: "@2 v2 o4 l8" + chords, noise: "l8 [v1 x r r r r r v1 x r]8" },
    ending: { bpm: 66, tri: "v9 o4 l8" + tune + "| f1", p2: "@2 v2 o4 l8" + chords + "| r1" }
  };
})();
