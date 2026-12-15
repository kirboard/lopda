/* 地板夜市 / Night Market: original music, written for this game (MIT, like the rest of it). MML is described in
   SPEC.md 6.3. Nothing here comes from another game or song.
     title   G major pentatonic, 112 bpm, 8 bars: a bouncy street tune, as if from a stall's loudspeaker.
     street  the same tune, quieter, the drums only ticking, so it sits under the crowd.
     night   a four-bar jingle for a new night (played once).
     spring  the New Year tune for the weeks from 除夕 to 元宵 (owner, 2026-12-15): C major pentatonic, 132 bpm, 8 bars,
             a busy little melody over gong-and-drum hits (the long noise hit is the gong). Written for this game; it
             quotes no New Year song. springSt is the same, quieter, for the street.
   The voices are soft for a phone speaker: the triangle sings the tune in octave 4, the second pulse keeps a
   thin off-beat chord, and there is no low bass line. */
NM.MUSIC = (function () {
  var tune = "| g8 a8 b4 >d4< b8 a8 | g4 e4 d2 | g8 a8 b4 >d4< b8 >d8< | e2. r4" +
    "| >d8< b8 a4 g4 e8 g8 | a4 b4 a2 | g8 e8 d4 e4 g8 a8 | g2. r4";
  var chords = "| r g r g r g r g | r e r e r d r d | r g r g r b r b | r e r e r e r e" +
    "| r d r d r e r e | r d r d r d r d | r e r e r d r d | r g r g r g r g";
  var ny = "| c d e g a4 g e | g a >c< a g4 r4 | e g a g e d c d | e2 r4 e g" +
    "| a a g e d e g a | >c4< a g e4 d e | g e d c d e g e | c2. r4";
  var nyc = "| r c r c r e r e | r c r c r e r e | r c r c r g r g | r c r c r c r c" +
    "| r e r e r g r g | r a r a r c r c | r e r e r g r g | r c r c r c r c";
  return {
    title: { bpm: 112, tri: "v12 o4 l4" + tune, p2: "@2 v3 o4 l8" + chords, noise: "l8 [v2 x r v1 x r v3 X r v1 x r]8" },
    street: { bpm: 112, tri: "v8 o4 l4" + tune, p2: "@2 v2 o4 l8" + chords, noise: "l8 [v1 x r r r v1 x r r r]8" },
    spring: { bpm: 132, tri: "v12 o4 l8" + ny, p2: "@1 v3 o4 l8" + nyc, noise: "l8 [v4 X r v1 x x v3 X r v1 x r]8" },
    springSt: { bpm: 132, tri: "v8 o4 l8" + ny, p2: "@1 v2 o4 l8" + nyc, noise: "l8 [v2 X r v1 x r v1 x r v1 x r]8" },
    night: { bpm: 140, tri: "v12 o4 l8 g a b >d< | e d e g | >d4< b4 a4 | g2", p2: "@1 v4 o5 l8 r d r d | r c r c | r d r c | <b2" }
  };
})();
/* which song: the New Year tune in the New Year weeks, by the phone's date (29-festivals.js) */
NM.song = function (kind) {
  var ny = NM.newYearWeeks && NM.newYearWeeks(NM.today());
  return ny ? NM.MUSIC[kind === "title" ? "spring" : "springSt"] : NM.MUSIC[kind];
};
