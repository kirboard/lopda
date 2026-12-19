/* 劲肛团 / Kegel Crew: the five songs of an office day and their charts. Every tune here is original (Haowei Wu, 2026,
   MIT), written for this app, in the manner of a spin class, a disco and a square dance (the owner, 2026-12-19:
   "动感单车、dj舞厅、广场舞那种音乐"), international rather than Chinese-sounding (his word on the pentatonic first
   draft: "有点中国风了，不喜欢"): full seven-note scales, chord-tone hooks, a kick on every beat, and each song its own
   style so that the five are told apart: house, disco, progressive house, eurodance, and the party.
   A song is sections of whole bars. Each section names its chords (one a bar, cycled; "Am7,G" splits a bar in two),
   its drum pattern, bass and keys styles (src/20-score.js) and an optional lead: 16 steps a bar, "1"-"7" the scale's
   degrees from the key an octave up, "a"-"g" the same an octave higher, "A"-"G" an octave lower, "-" holds the note,
   "." rests. "fill" rolls the snare and sweeps a riser through the section's last bar.
   The chart is the same section's moves in beats: "q" a quick squeeze on the beat, "hN" a slow squeeze held N beats,
   "rN" N beats of rest, "-" one beat with nothing, "[ ... ]N" repeats. A section's chart fills exactly its bars.
   The moves follow the usual shape of pelvic floor practice: quick squeezes, slow holds of two to four seconds, and a
   rest at least as long as each hold. */
var SONGS = [
  {
    /* A minor, i-VI-III-VII: feel-good morning house. Piano chords on the off-beats, the hook on an electric piano in the
       middle with a quiet square over it (the owner: "旋律怎么那么小声"), a round bass that bounces 3-3-2. The verse climbs (C-E-A, falls back, then the same shape a third up to C), steps
       up into the chorus, and the chorus sits high: E-D-E, landing on C, then on G at the top, and walks home. */
    id: "standup", zh: "早会前", en: "Before Standup", bpm: 120,
    key: 45, scale: "minor", leadIns: ["epl*1.6", "lead2*0.45"], bassIns: "bass2", voices: [48, 64],
    echo: { beats: 0.75, fb: 0.3, wet: 0.2 }, room: 0.3,
    sections: [
      { bars: 4, chords: ["Am", "F"], drums: "build",
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.8 },
        chart: "b16" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce",
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.75 }, leadVel: 1.2,
        lead: ["3--5--a-a-------", "a--6--5-6-------", "5--7--c-c-------", "d--c--b-b-------",
          "3--5--a-a---c-b-", "a--6--5-6-------", "5--7--c-c---e-d-", "b---c---d-------"],
        chart: "[q - q - | q - q -]2 | [h4 | r4]2" },
      { bars: 8, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce", keys: "pump", fill: true,
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.7 }, leadVel: 1.3,
        lead: ["e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---f---e---d---",
          "e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---f---e---d---"],
        chart: "[h4 | r4]2 | [q - q -]2 | h4 | r4" },
      { bars: 4, chords: ["Am", "F", "C", "G"], drums: "dance", bass: "bounce", keys: "pump",
        comp: { ins: "piano", hits: ["..x...x...x...x."], vel: 0.7 }, leadVel: 1.3,
        lead: ["e-----d-e---c---", "a-----6-a---c---", "e-----d-e---g---", "g---e---d-------"],
        chart: "[q - q -]2 | h4 | r4" },
      { bars: 2, chords: ["F", "Am"], drums: "none", keys: "pad",
        comp: { ins: "piano", hits: ["x---------------"], vel: 0.8 },
        chart: "q - - - | r4" }
    ]
  },
  {
    /* Modern dance music, future house (the owner, 2026-12-19, of the disco draft: "悠闲小调…五声音阶的感觉？我要的是
       现代电音舞曲"). G harmonic minor, so the melody leans on the half steps the pentatonic scale leaves out: D-Eb-D,
       A-Bb, F#-G. A bass that bounces between root and octave, a sidechained pad, a supersaw pluck for the drop.
       The verse climbs G-Bb-D, then the same shape a fourth up, and falls F#-Eb-D; it steps up D-F#-G-A into the drop,
       which starts on the high Bb, reaches the high D in its third bar and lands back on A. */
    id: "cubicle", zh: "工位迪斯科", en: "Cubicle Disco", bpm: 124,
    key: 55, scale: "harmonic", leadIns: ["lead2*0.9", "epl*1.2"], bassIns: "bass2", bassVel: 0.75, voices: [52, 70],
    echo: { beats: 0.75, fb: 0.32, wet: 0.22 }, room: 0.35,
    sections: [
      { bars: 4, chords: ["Gm", "Eb"], drums: "build", keys: "pump",
        chart: "b16" },
      { bars: 8, chords: ["Gm", "Eb", "Cm", "D"], chart: "[q - q -]4 | [h4 | r4]2",
        parts: [
          { bars: 4, drums: "dance", bass: "house", bassVel: 0.5, keys: "pump",
            lead: ["1--1-3-5--------", "6--5-3-5--------", "4--4-6-a--------", "a---7---6---5---"] },
          { bars: 4, drums: "dance", bass: "house", bassVel: 0.5, keys: "pump", leadIns: ["lead2*0.9", "epl*1.2", "saw7*0.3"],
            lead: ["1--1-3-5--------", "6--5-3-5--------", "4--4-6-a--------", "5---7---a---b---"] }
        ] },
      { bars: 8, chords: ["Gm", "Eb", "Cm", "D"], drums: "drive", bass: "house", keys: "pump", fill: true,
        comp: { ins: "splk", hits: ["..x...x...x...x."], vel: 0.55 }, leadIns: ["splk*1.2", "saw7*0.9", "lead2*0.45"],
        lead: ["c--c--b---a-b---", "c--c--d---c-a---", "e--e--d---c-d---", "b-------e---d---",
          "c--c--b---a-b---", "c--c--d---c-a---", "e--e--d---c-d---", "b-----a-b-------"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 8, chords: ["Gm", "Eb", "Cm", "D"], chart: "[q q - -]4 | h4 r4 h4 r4",
        parts: [
          { bars: 4, drums: "breakd", pad: "strings", padVel: 1.2, leadIns: ["saw7", "lead2*0.4"],
            lead: ["c-------b---a---", "c-------d-------", "e-------d---c---", "b---------------"] },
          { bars: 4, drums: "build", bass: "house", bassVel: 0.5, keys: "pump", fill: true,
            lead: ["1--1-3-5--------", "6--5-3-5--------", "4--4-6-a--------", "5---7---a---b---"] }
        ] },
      { bars: 8, chords: ["Gm", "Eb", "Cm", "D"], drums: "drive", bass: "house", keys: "pump",
        comp: { ins: "splk", hits: ["..x...x...x...x."], vel: 0.55 }, leadIns: ["splk*1.2", "saw7*0.9", "lead2*0.45"],
        lead: ["c--c--b---a-b---", "c--c--d---c-a---", "e--e--d---c-d---", "b-------e---d---",
          "c--c--b---a-b---", "c--c--d---c-a---", "e--e--d---c-d---", "b-----a-b-------"],
        answer: ["................", "................", "................", "................",
          "................", "................", "................", "........e-d-c-b-"],
        chart: "h6 r6 h6 r6 [q -]4" },
      { bars: 2, chords: ["Eb", "Gm"], drums: "build", pad: "strings",
        lead: ["c-------b---a---", "a---------------"], leadIns: ["saw7*0.8", "lead2*0.35"],
        chart: "r8" }
    ]
  },
  {
    /* D minor, i-VI-III-VII: progressive house. Plucked sixteenths underneath, a bass that rolls between the kicks, and
       a lead of long notes, each answered by three short ones that climb. The build-up takes the same shape higher and
       walks up D-E-F-G into the chorus, which starts on the top A, reaches the high C and comes back down. The chorus is the big hall (the owner: "音色可以更加
       磅礴一点"): brass carries the tune with the strings an octave under it, brass chords on the half bars, a timpani
       on every one. */
    id: "report", zh: "周报", en: "Weekly Report", bpm: 126,
    key: 50, scale: "minor", bassIns: "bass2", bassVel: 0.6, room: 0.55, voices: [50, 69],
    sections: [
      { bars: 4, chords: ["Dm", "Bb", "F", "C"], drums: "build", keys: "arp",
        chart: "b16" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp",
        lead: ["5-------3-4-5---", "6-------5-6-a---", "7-------5-7-a---", "b---a---7-------",
          "5-------3-4-5---", "6-------5-6-a---", "7-------5-7-b---", "c---------------"],
        chart: "[q - q - q q - -]2 | h4 r4 h4 r4" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp", pad: "strings", fill: true,
        lead: ["a-------7-a-b---", "c-------b-c-d---", "c-------a-c-e---", "e-------d-c-b---",
          "a-------7-a-b---", "c-------b-c-d---", "d-------c-d-e---", "a---b---c---d---"],
        chart: "h6 r6 h6 r6 [q q - -]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "epic", bass: "rolling", pad: "strings", padVel: 1.4,
        comp: { ins: "brass", hits: ["x-------x-------"], vel: 0.8 }, leadIns: ["lead*1.1", "brass*0.9", "strings@-12*0.8"],
        lead: ["e-------d---c---", "d-------c---a---", "c-------d---e---", "g-----e-d-------",
          "e-------d---c---", "d-------c---a---", "c-------d---e---", "e-----d-b-------"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "breakd", bass: "half", keys: "arp", pad: "strings", fill: true,
        chart: "h8 r8" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "dance", bass: "rolling", keys: "arp",
        lead: ["5-------3-4-5---", "6-------5-6-a---", "7-------5-7-a---", "b---a---7-------",
          "5-------3-4-5---", "6-------5-6-a---", "7-------5-7-b---", "a---b---c---d---"],
        chart: "h6 r6 h6 r6 [q - q q]2" },
      { bars: 8, chords: ["Dm", "Bb", "F", "C"], drums: "epic", bass: "rolling", pad: "strings", padVel: 1.4,
        comp: { ins: "brass", hits: ["x-------x-------"], vel: 0.8 }, leadIns: ["lead*1.1", "brass*0.9", "strings@-12*0.8"],
        lead: ["e-------d---c---", "d-------c---a---", "c-------d---e---", "g-----e-d-------",
          "e-------d---c---", "d-------c---a---", "c-------d---e---", "e-----d-a-------"],
        chart: "[q q - -]2 [q -]4 h4 r4 h4 r4" },
      { bars: 4, chords: ["Bb", "C", "Dm", "Dm"], drums: "build", bass: "half", keys: "pad",
        chart: "q - q - r4 r8" }
    ]
  },
  {
    /* E major, an anthem for the rush hour (the owner, 2026-12-19, wanted bigger sounds and a bigger tune): strings
       sawing short chords on every eighth, a bass that gallops, a timpani on the one, a supersaw that carries the chorus
       with a bell above it. The verse is a chant that climbs one step at a time from G# to B; the chorus starts on the
       high G#, steps down, climbs back and peaks on the high C#. Original; no tune or riff of any song is borrowed. */
    id: "commute", zh: "通勤地铁", en: "Rush Hour", bpm: 128,
    key: 52, scale: "major", leadIns: "piano", bassVel: 0.6, voices: [56, 71], room: 0.45, echo: { beats: 0.75, fb: 0.3, wet: 0.2 },
    sections: [
      { bars: 4, chords: ["C#m", "A", "E", "B"], drums: "build", bass: "gallop",
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."], vel: 0.8 },
        chart: "b16" },
      { bars: 8, chords: ["C#m", "A", "E", "B"], drums: "drive", bass: "gallop",
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."] }, leadIns: ["piano*1.8", "epl*1.1", "lead2*0.3"],
        lead: ["3-----3-4---3---", "1-----1-2---3---", "3-----3-4---5---", "5-----4-3---2---",
          "3-----3-4---3---", "1-----1-2---3---", "5-----5-6---7---", "a---7---6---7---"],
        chart: "[q q q -]4 | h4 r4 h4 r4" },
      { bars: 8, chords: ["E", "B", "C#m", "A"], drums: "epic", bass: "gallop", pad: "strings", fill: true,
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."] }, leadIns: ["saw7*1.3", "lead2*0.5", "bell*0.5"],
        lead: ["c-------b---a---", "b-------a---7---", "a-------7---6---", "6---7---a---b---",
          "c-------b---a---", "b-------a---b---", "c-------d---e---", "f-------e-------"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["C#m", "A", "E", "B"], drums: "drive", bass: "gallop",
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."] }, leadIns: ["piano*1.8", "epl*1.1", "lead2*0.3"],
        lead: ["3-----3-4---3---", "1-----1-2---3---", "3-----3-4---5---", "5-----4-3---2---",
          "3-----3-4---3---", "1-----1-2---3---", "5-----5-6---7---", "a---7---6---7---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["E", "B", "C#m", "A"], drums: "epic", bass: "gallop", pad: "strings",
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."] }, leadIns: ["saw7*1.3", "lead2*0.5", "bell*0.5"],
        lead: ["c-------b---a---", "b-------a---7---", "a-------7---6---", "6---7---a---b---",
          "c-------b---a---", "b-------a---b---", "c-------d---e---", "f-------e-------"],
        chart: "h8 r8 [q q q -]4" },
      { bars: 8, chords: ["A", "B", "C#m", "C#m"], drums: "epicHalf", bass: "half", bassVel: 0.45, pad: "strings", padVel: 1.3, fill: true,
        comp: { ins: "stac", hits: ["x...x...x...x..."], vel: 0.7 },
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["E", "B", "C#m", "A"], drums: "epic", bass: "gallop", pad: "strings",
        comp: { ins: "stac", hits: ["x.x.x.x.x.x.x.x."] }, leadIns: ["saw7*1.3", "lead2*0.5", "bell*0.5", "strings@-12*0.8"],
        lead: ["c-------b---a---", "b-------a---7---", "a-------7---6---", "6---7---a---b---",
          "c-------b---a---", "b-------a---b---", "c-------d---e---", "f-------e-------"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 6, chords: ["A", "B", "E", "E"], drums: "build", bass: "half", bassVel: 0.45, pad: "strings",
        comp: { ins: "stac", hits: ["x...x...x...x..."], vel: 0.6 },
        chart: "[q -]4 r8 r8" }
    ]
  },
  {
    /* B-flat major, I-vi-IV-V: the overtime party, the fastest and the longest */
    id: "overtime", zh: "加班到十点", en: "Overtime", bpm: 130,
    key: 46, scale: "major",
    sections: [
      { bars: 4, chords: ["Bb", "Gm", "Eb", "F"], drums: "build", bass: "off",
        chart: "b16" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "off", keys: "stab",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q q q -]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "roll", keys: "pump", fill: true,
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h6 r6 h6 r6 [q q q q]2" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q - q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Eb", "F", "Gm", "Gm"], drums: "breakd", bass: "half", keys: "pad", fill: true,
        chart: "h8 r8 h8 r8" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "dance", bass: "off", keys: "stab",
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h6 r6 h6 r6 [q q q -]2" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "arp",
        lead: ["1-1-3-5---3-5-6-", "6-5-3-5---3-2-1-", "4-4-6-a---6-a-b-", "b---a---6---5---"],
        chart: "[q q q q]4 h4 r4 h4 r4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump", fill: true,
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "h8 r8 [q q - -]2 [q -]4" },
      { bars: 8, chords: ["Bb", "Gm", "Eb", "F"], drums: "drive", bass: "roll", keys: "pump",
        lead: ["c---b-a-c---a-6-", "a---6-5-6---5-3-", "4-6-a-6-4-6-a-c-", "b-------b-c-b---"],
        chart: "[q q q q]2 [q -]4 h6 r10" },
      { bars: 8, chords: ["Eb", "F", "Bb", "Bb"], drums: "build", bass: "half", keys: "pad",
        chart: "[q -]4 h4 r4 r8 r8" }
    ]
  }
];
