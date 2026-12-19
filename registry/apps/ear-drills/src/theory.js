/* 金耳朵 / Gold Ear: the music. Chord qualities and their voicings, intervals, keys and how their notes are spelt,
   the levels of each drill, and the questions. Pure functions over midi numbers (60 is middle C); no DOM, no sound.
   The sharp and flat are written "#" and "b": older runtimes strip the music signs from an app's own text.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Theory = (function () {
  "use strict";

  /* a chord quality: sym is what follows the root in a chord's name ("" for a major triad), btn the short label on
     an answer button, iv the notes over the root for a close root-position voicing, wide the jazz voicing: the root
     alone in the bass and the rest stacked an octave and more over it, as a pianist's left and right hand play it */
  var QUALS = [
    { id: "maj", sym: "", btn: "maj", zh: "大三", en: "major", iv: [0, 4, 7] },
    { id: "m", sym: "m", btn: "m", zh: "小三", en: "minor", iv: [0, 3, 7] },
    { id: "dim", sym: "dim", btn: "dim", zh: "减三", en: "diminished", iv: [0, 3, 6] },
    { id: "aug", sym: "aug", btn: "aug", zh: "增三", en: "augmented", iv: [0, 4, 8] },
    { id: "sus2", sym: "sus2", btn: "sus2", zh: "挂二", en: "suspended 2nd", iv: [0, 2, 7] },
    { id: "sus4", sym: "sus4", btn: "sus4", zh: "挂四", en: "suspended 4th", iv: [0, 5, 7] },
    { id: "maj7", sym: "maj7", btn: "maj7", zh: "大七", en: "major 7th", iv: [0, 4, 7, 11] },
    { id: "7", sym: "7", btn: "7", zh: "属七", en: "dominant 7th", iv: [0, 4, 7, 10] },
    { id: "m7", sym: "m7", btn: "m7", zh: "小七", en: "minor 7th", iv: [0, 3, 7, 10] },
    { id: "m7b5", sym: "m7b5", btn: "m7b5", zh: "半减七", en: "half-diminished", iv: [0, 3, 6, 10] },
    { id: "dim7", sym: "dim7", btn: "dim7", zh: "减七", en: "diminished 7th", iv: [0, 3, 6, 9] },
    { id: "mmaj7", sym: "m(maj7)", btn: "m(maj7)", zh: "小大七", en: "minor-major 7th", iv: [0, 3, 7, 11] },
    { id: "6", sym: "6", btn: "6", zh: "大六", en: "major 6th", iv: [0, 4, 7, 9] },
    { id: "m6", sym: "m6", btn: "m6", zh: "小六", en: "minor 6th", iv: [0, 3, 7, 9] },
    { id: "7sus4", sym: "7sus4", btn: "7sus4", zh: "属七挂四", en: "7th suspended 4th", iv: [0, 5, 7, 10] },
    { id: "maj9", sym: "maj9", btn: "maj9", zh: "大九", en: "major 9th", wide: [0, 16, 19, 23, 26] },
    { id: "9", sym: "9", btn: "9", zh: "属九", en: "dominant 9th", wide: [0, 16, 19, 22, 26] },
    { id: "m9", sym: "m9", btn: "m9", zh: "小九", en: "minor 9th", wide: [0, 15, 19, 22, 26] },
    { id: "13", sym: "13", btn: "13", zh: "属十三", en: "dominant 13th", wide: [0, 16, 22, 26, 33] },
    { id: "7b9", sym: "7b9", btn: "7b9", zh: "属七降九", en: "7 flat 9", wide: [0, 16, 19, 22, 25] },
    { id: "7#9", sym: "7#9", btn: "7#9", zh: "属七升九", en: "7 sharp 9", wide: [0, 16, 22, 27, 31] },
    { id: "m11", sym: "m11", btn: "m11", zh: "小十一", en: "minor 11th", wide: [0, 15, 22, 26, 29] },
    { id: "7#11", sym: "7#11", btn: "7#11", zh: "属七升十一", en: "7 sharp 11", wide: [0, 16, 22, 26, 30] },
    { id: "69", sym: "6/9", btn: "6/9", zh: "六九", en: "six-nine", wide: [0, 16, 21, 26, 31] }
  ];
  var QBY = {};
  QUALS.forEach(function (q) { QBY[q.id] = q; });

  /* intervals by semitones; the tritone is one sound whether it is written A4 or d5 */
  var IVS = [
    { id: "m2", st: 1, zh: "小二度", en: "minor 2nd" },
    { id: "M2", st: 2, zh: "大二度", en: "major 2nd" },
    { id: "m3", st: 3, zh: "小三度", en: "minor 3rd" },
    { id: "M3", st: 4, zh: "大三度", en: "major 3rd" },
    { id: "P4", st: 5, zh: "纯四度", en: "perfect 4th" },
    { id: "TT", st: 6, zh: "三全音", en: "tritone" },
    { id: "P5", st: 7, zh: "纯五度", en: "perfect 5th" },
    { id: "m6", st: 8, zh: "小六度", en: "minor 6th" },
    { id: "M6", st: 9, zh: "大六度", en: "major 6th" },
    { id: "m7", st: 10, zh: "小七度", en: "minor 7th" },
    { id: "M7", st: 11, zh: "大七度", en: "major 7th" },
    { id: "P8", st: 12, zh: "纯八度", en: "octave" }
  ];
  var IBY = {};
  IVS.forEach(function (v) { IBY[v.id] = v; });

  /* the levels of each drill: a name and the answers in play. Every level is open from the start: the player picks
     where to train, nothing is earned. */
  var CHORD_LEVELS = [
    { id: "triads", zh: "三和弦", en: "Triads", pool: ["maj", "m", "dim", "aug"] },
    { id: "sus", zh: "三和弦 + 挂留", en: "Triads + sus", pool: ["maj", "m", "dim", "aug", "sus2", "sus4"] },
    { id: "sev", zh: "七和弦", en: "Sevenths", pool: ["maj7", "7", "m7", "m7b5", "dim7"] },
    { id: "sev2", zh: "七和弦（全）", en: "All sevenths", pool: ["maj7", "7", "m7", "m7b5", "dim7", "mmaj7", "6", "m6", "7sus4"] },
    { id: "jazz", zh: "爵士延伸", en: "Jazz extensions", pool: ["maj9", "9", "m9", "13", "7b9", "7#9", "m11", "7#11", "69"] }
  ];
  var IV_LEVELS = [
    { id: "basic", zh: "基础", en: "Basics", pool: ["m3", "M3", "P4", "P5", "P8"] },
    { id: "more", zh: "进阶", en: "More", pool: ["m2", "M2", "m3", "M3", "P4", "P5", "M6", "P8"] },
    { id: "all", zh: "全部十二个", en: "All twelve", pool: ["m2", "M2", "m3", "M3", "P4", "TT", "P5", "m6", "M6", "m7", "M7", "P8"] }
  ];
  /* scale degrees as [label, semitones over the tonic, letter steps over the tonic] */
  var DEG_MAJOR = [["1", 0, 0], ["2", 2, 1], ["3", 4, 2], ["4", 5, 3], ["5", 7, 4], ["6", 9, 5], ["7", 11, 6]];
  var DEG_MINOR = [["1", 0, 0], ["2", 2, 1], ["b3", 3, 2], ["4", 5, 3], ["5", 7, 4], ["b6", 8, 5], ["b7", 10, 6]];
  var DEG_CHROM = [["1", 0, 0], ["b2", 1, 1], ["2", 2, 1], ["b3", 3, 2], ["3", 4, 2], ["4", 5, 3], ["#4", 6, 3],
    ["5", 7, 4], ["b6", 8, 5], ["6", 9, 5], ["b7", 10, 6], ["7", 11, 6]];
  var DEG_LEVELS = [
    { id: "dms", zh: "1 3 5", en: "1 3 5", minor: false, degs: [DEG_MAJOR[0], DEG_MAJOR[2], DEG_MAJOR[4]] },
    { id: "major", zh: "大调七个音", en: "Major, all 7", minor: false, degs: DEG_MAJOR },
    { id: "minor", zh: "小调七个音", en: "Minor, all 7", minor: true, degs: DEG_MINOR },
    { id: "chrom", zh: "大调十二个半音", en: "Major, all 12", minor: false, degs: DEG_CHROM }
  ];

  /* ---------------- spelling ---------------- */
  var LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
  var NAT = [0, 2, 4, 5, 7, 9, 11];
  /* the keys a drill uses, at most six sharps or flats, one for each pitch class: [letter index, accidental] */
  var MAJOR_KEYS = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  var MINOR_KEYS = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];
  function acc(n) { return n > 0 ? new Array(n + 1).join("#") : n < 0 ? new Array(-n + 1).join("b") : ""; }
  function noteName(letter, a) { return LETTERS[letter] + acc(a); }
  /* a pitch class as a chord root, the way a lead sheet writes it: flats for the black keys but F# */
  var ROOT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  function pc(m) { return ((m % 12) + 12) % 12; }
  function rootName(m) { return ROOT_NAMES[pc(m)]; }
  /* a key with its tonic pitch class t: the tonic's name, and the name of any degree spelt from it by letter */
  function key(t, minor) {
    var k = (minor ? MINOR_KEYS : MAJOR_KEYS)[pc(t)];
    return {
      pc: pc(t), minor: !!minor, name: noteName(k[0], k[1]),
      spell: function (deg) {
        var L = (k[0] + deg[2]) % 7, want = (pc(t) + deg[1]) % 12, a = want - NAT[L];
        if (a > 6) a -= 12;
        if (a < -6) a += 12;
        return noteName(L, a);
      }
    };
  }

  /* ---------------- voicings ---------------- */
  /* close voicings stand on a root from G2 to F#3 (43-54) under the treble; the jazz ones' root runs lower, from
     E2 to C#3 (40-49), so the stack over it ends under B5 */
  function voicing(qid, root) {
    var q = QBY[qid];
    var iv = q.wide || q.iv;
    return iv.map(function (x) { return root + x; });
  }
  function chordRoot(qid, rnd) {
    var q = QBY[qid];
    return q.wide ? 40 + Math.floor(rnd() * 10) : 43 + Math.floor(rnd() * 12);
  }
  function chordName(qid, root) { return rootName(root) + QBY[qid].sym; }

  /* ---------------- questions ---------------- */
  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }
  /* the next answer: never the one just asked (when the pool has more than one), so a player cannot coast */
  function nextAnswer(pool, last, rnd) {
    var p = pool.length > 1 ? pool.filter(function (x) { return x !== last; }) : pool;
    return pick(p, rnd);
  }
  /* n choices: the answer and n - 1 others from the pool, in a random order */
  function choices(pool, answer, n, rnd) {
    var others = pool.filter(function (x) { return x !== answer; }), out = [answer];
    while (out.length < Math.min(n, pool.length) && others.length) out.push(others.splice(Math.floor(rnd() * others.length), 1)[0]);
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = out[i];
      out[i] = out[j]; out[j] = t;
    }
    return out;
  }
  /* an interval's two notes played up, down or together: [first, second]; together plays both at once */
  function ivNotes(id, base, dir) {
    var st = IBY[id].st;
    return dir === "down" ? [base + st, base] : [base, base + st];
  }
  function ivBase(rnd) { return 52 + Math.floor(rnd() * 12); }   /* E3 to D#4: an octave over it stays under E5 */

  /* the cadence that sets the key: I IV V7 I (i iv V7 i in minor), the right hand in close position round the tonic
     t (G3 to F#4) with the bass under it, so it moves by the smallest steps as a hymn does */
  function cadence(t, minor) {
    var third = minor ? 3 : 4, sixth = minor ? 8 : 9;
    return [
      [t - 12, t, t + third, t + 7],
      [t - 7, t, t + 5, t + sixth],
      [t - 5, t - 1, t + 2, t + 5, t + 7],
      [t - 12, t, t + third, t + 7]
    ];
  }
  function tonic(rnd) { return 55 + Math.floor(rnd() * 12); }

  /* one question of a drill at a level: {answer, choices, play} where play says what to sound. drill: "chordHear",
     "chordSee", "ivHear", "ivSee", "degree"; last is the previous answer; dir the interval direction */
  function question(drill, lv, rnd, last, dir, only) {
    var L, a, q, k = null;
    /* only: a round of weak spots asks just these items, as stats keys ("m7", "P5|down", "3|maj"); the choices stay the
       level's, so the question is as hard as ever. The interval's key also fixes which way it is played. */
    if (only && only.length) {
      k = nextAnswer(only, last, rnd);
      var parts = k.split("|");
      if (drill === "ivHear" || drill === "ivSee") dir = parts[1] || dir;
    }
    if (drill === "chordHear" || drill === "chordSee") {
      L = CHORD_LEVELS[lv];
      a = k ? k.split("|")[0] : nextAnswer(L.pool, last, rnd);
      var probe = a, root = chordRoot(probe, rnd);
      /* chordSee: four voicings on the same root, so only the quality tells them apart */
      var opts = drill === "chordHear" ? L.pool.slice() : choices(L.pool, a, 4, rnd);
      q = { drill: drill, answer: a, choices: opts, root: root,
        notes: {}, name: chordName(a, root) };
      opts.forEach(function (id) {
        /* a jazz chord and a close one never share a pool, so one root suits every option */
        q.notes[id] = voicing(id, root);
      });
      q.key = statKey(q, a);
      return q;
    }
    if (drill === "ivHear" || drill === "ivSee") {
      L = IV_LEVELS[lv];
      a = k ? k.split("|")[0] : nextAnswer(L.pool, last, rnd);
      var d = dir === "mix" ? (rnd() < 0.5 ? "up" : "down") : dir || "up";
      var base = ivBase(rnd);
      var o = drill === "ivHear" ? L.pool.slice() : choices(L.pool, a, 4, rnd);
      q = { drill: drill, answer: a, choices: o, base: base, dir: d, notes: {} };
      o.forEach(function (id) { q.notes[id] = ivNotes(id, base, d); });
      q.key = statKey(q, a);
      return q;
    }
    L = DEG_LEVELS[lv];
    var t = tonic(rnd), key0 = key(t, L.minor), labels = L.degs.map(function (x) { return x[0]; });
    a = k ? k.split("|")[0] : nextAnswer(labels, last, rnd);
    q = { drill: "degree", answer: a, choices: labels, tonic: t, key: key0, minor: L.minor, cadence: cadence(t, L.minor),
      notes: {}, names: {} };
    L.degs.forEach(function (x) { q.notes[x[0]] = [t + x[1]]; q.names[x[0]] = key0.spell(x); });
    q.key = statKey(q, a);
    return q;
  }

  /* what the stats count an answer under: a chord by its quality; an interval by its size and the way it was played
     (descending is another skill); a degree by its label and whether the key was major or minor */
  function statKey(q, id) {
    if (q.drill === "ivHear" || q.drill === "ivSee") return id + "|" + q.dir;
    if (q.drill === "degree") return id + "|" + (q.minor ? "min" : "maj");
    return id;
  }
  /* the stats keys a level and direction can ask: what its stats page lists and a weak round picks from */
  function statKeys(drill, lv, dir) {
    var L = levels(drill)[lv];
    if (drill === "degree") return L.degs.map(function (x) { return x[0] + "|" + (L.minor ? "min" : "maj"); });
    if (drill === "ivHear" || drill === "ivSee") {
      var dirs = dir === "mix" ? ["up", "down"] : [dir || "up"], out = [];
      dirs.forEach(function (d) { L.pool.forEach(function (id) { out.push(id + "|" + d); }); });
      return out;
    }
    return L.pool.slice();
  }
  /* the weakest of these keys: a smoothed accuracy (ok + 1) / (n + 2), so one lucky answer is not "100%". Every key
     under 90% that has been asked, the worst first, at most four; when fewer than two are under 90%, the two lowest
     that have been asked. Fewer than two asked: none, and the page says to play a few rounds first. */
  function weakest(keys, stats) {
    var asked = keys.filter(function (k) { return stats[k] && stats[k][0] > 0; });
    if (asked.length < 2) return [];
    var sc = function (k) { return (stats[k][1] + 1) / (stats[k][0] + 2); };
    asked.sort(function (a, b) { return sc(a) - sc(b) || stats[b][0] - stats[a][0] || (a < b ? -1 : 1); });
    var weak = asked.filter(function (k) { return stats[k][1] / stats[k][0] < 0.9; }).slice(0, 4);
    return weak.length >= 2 ? weak : asked.slice(0, 2);
  }

  function levels(drill) {
    return drill === "chordHear" || drill === "chordSee" ? CHORD_LEVELS : drill === "degree" ? DEG_LEVELS : IV_LEVELS;
  }

  /* a small seeded generator, for tests and for nothing else */
  function rng(seed) {
    var x = seed >>> 0 || 1;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }

  return { QUALS: QUALS, qual: function (id) { return QBY[id] || null; }, IVS: IVS, iv: function (id) { return IBY[id] || null; },
    CHORD_LEVELS: CHORD_LEVELS, IV_LEVELS: IV_LEVELS, DEG_LEVELS: DEG_LEVELS, levels: levels,
    key: key, rootName: rootName, chordName: chordName, voicing: voicing, cadence: cadence, ivNotes: ivNotes,
    question: question, choices: choices, rng: rng, statKey: statKey, statKeys: statKeys, weakest: weakest };
})();
