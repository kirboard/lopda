/* 劲肛团 / Kegel Crew: turning a song in src/10-songs.js into notes for the sequencer, and its chart into moves to follow.
   Pure functions, no DOM and no audio, so the tests read them directly. */
var SCORE = (function () {
  "use strict";
  var SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10],
    harmonic: [0, 2, 3, 5, 7, 8, 11]
  };
  var ROOTS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var QUAL = {
    "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
    m9: [0, 3, 7, 10, 14], "9": [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], sus2: [0, 2, 7], sus4: [0, 5, 7],
    "7sus4": [0, 5, 7, 10], "6": [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], m7b5: [0, 3, 6, 10], dim: [0, 3, 6]
  };
  /* "F#m7" -> {root: 6, iv: [...], bass: 6}; "C/E" puts E in the bass */
  function chord(name) {
    var m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(name);
    if (!m || !QUAL.hasOwnProperty(m[3])) throw new Error("chord: " + name);
    var r = (ROOTS[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
    var b = m[4] ? (ROOTS[m[4]] + (m[5] === "#" ? 1 : m[5] === "b" ? -1 : 0) + 12) % 12 : r;
    return { root: r, iv: QUAL[m[3]], bass: b };
  }
  /* close voicing between E3 and E5 */
  function voice(c) {
    return c.iv.map(function (i) {
      var n = 48 + c.root + i;
      while (n < 52) n += 12;
      while (n > 74) n -= 12;
      return n;
    }).sort(function (a, b) { return a - b; });
  }
  function bassNote(c) { return 36 + c.bass; }

  /* drums: 16 steps a bar, one string per voice ("x" a hit, "o" a softer one) */
  /* Every pattern keeps the kick on every beat, "dong-ci-da-ci" (the owner, 2026-12-19: "动次打次那种就很好，不容易乱"):
     the squeezes land on the kick, so the beat is never in doubt. The sound is a spin class, a disco, a square dance
     ("动感单车、dj舞厅、广场舞那种音乐"): claps on two and four, open hats on the off-beats, sixteenths on top. */
  var FOUR = "x...x...x...x...";
  var DRUMS = {
    none: { kick: "o...o...o...o..." },
    build: { kick: FOUR, open: "..x...x...x...x.", hat: "o.o.o.o.o.o.o.o." },
    dance: { kick: FOUR, clap: "....x.......x...", open: "..x...x...x...x.", hat: "xoxoxoxoxoxoxoxo" },
    drive: { kick: FOUR, clap: "....x.......x...", snare: "....x.......x...", open: "..x...x...x...x.", hat: "xoxoxoxoxoxoxoxo" },
    breakd: { kick: "o...o...o...o...", shaker: "xoxoxoxoxoxoxoxo" },
    /* disco: the backbeat is a snare and a clap together, a tambourine on it, the open hat between, light closed hats */
    disco: { kick: FOUR, snare: "....x.......x...", clap: "....x.......x...", tamb: "....x.......x...", open: "..x...x...x...x.", hat: "o...o...o...o..." },
    discoIntro: { kick: FOUR, hat: "..x...x...x...x.", tamb: "....o.......o..." },
    discoLite: { kick: "o...o...o...o...", shaker: "..x...x...x...x." },
    /* the anthem: the dance floor with a timpani on the one */
    epic: { kick: FOUR, clap: "....x.......x...", snare: "....x.......x...", open: "..x...x...x...x.", hat: "xoxoxoxoxoxoxoxo", boom: "x..............." },
    epicHalf: { kick: FOUR, boom: "x.......x.......", shaker: "xoxoxoxoxoxoxoxo" }
  };
  var FILL = { kick: FOUR, snare: "....x...xoxoxxxx", clap: "....x...........", hat: "x.x.x.x........." };
  var DRUM_VEL = { kick: 1, snare: 0.8, clap: 0.9, hat: 0.6, open: 0.55, shaker: 0.6, tamb: 0.8, boom: 1 };

  /* bass and keys styles: [beat in bar, what, length in beats]. what: r root, o octave, 5 fifth, t third, a the
     semitone under the next chord's root, c the whole chord (keys) */
  var BASS = {
    off: [[0.5, "r", 0.4], [1.5, "r", 0.4], [2.5, "r", 0.4], [3.5, "r", 0.4]],
    roll: [[0.5, "r", 0.35], [1, "o", 0.3], [1.5, "r", 0.35], [2.5, "r", 0.35], [3, "o", 0.3], [3.5, "5", 0.35]],
    drive: [[0, "r", 0.4], [0.5, "r", 0.4], [1, "o", 0.4], [1.5, "r", 0.4], [2, "r", 0.4], [2.5, "r", 0.4], [3, "o", 0.4], [3.5, "5", 0.4]],
    half: [[0, "r", 1.8], [2, "5", 1.8]],
    octave: [[0, "r", 0.3], [0.5, "o", 0.3], [1, "r", 0.3], [1.5, "o", 0.3], [2, "r", 0.3], [2.5, "o", 0.3], [3, "r", 0.3], [3.5, "o", 0.3]],
    /* each song its own groove, as simple as the party's (the owner, 2026-12-19: Track 5's bass "simple, addictive,
       groove-oriented"): a 3-3-2 bounce for the morning house, sixteenths that roll between the kicks for the
       progressive house, a gallop on the off-beats for the eurodance */
    bounce: [[0, "r", 0.3], [0.75, "r", 0.25], [1.5, "o", 0.3], [2, "r", 0.3], [2.75, "r", 0.25], [3.5, "5", 0.3]],
    rolling: [0, 1, 2, 3].reduce(function (a, b) {
      return a.concat([[b + 0.25, "r", 0.18], [b + 0.5, "r", 0.18], [b + 0.75, b === 3 ? "5" : "r", 0.18]]);
    }, []),
    house: [[0, "r", 0.2], [0.5, "o", 0.2], [1.5, "o", 0.2], [2.5, "o", 0.2], [2.75, "r", 0.15], [3.5, "o", 0.2]],
    gallop: [0, 1, 2, 3].reduce(function (a, b) {
      return a.concat([[b + 0.5, "r", 0.2], [b + 0.75, b % 2 ? "o" : "r", 0.2]]);
    }, [])
  };
  var KEYS = {
    pump: [[0, "c", 4, "pump"]],
    stab: [[0.5, "c", 0.3, "stab"], [1.5, "c", 0.3, "stab"], [2.5, "c", 0.3, "stab"], [3.5, "c", 0.3, "stab"]],
    pad: [[0, "c", 4, "pad"]],
    arp: "arp"
  };

  function interval(what, c, next) {
    var r = bassNote(c);
    if (what === "o") return r + 12;
    if (what === "5") return r + 7;
    if (what === "t") return r + c.iv[1];
    if (what === "a") return 36 + next.bass - 1 + (next.bass - 1 < c.bass - 6 ? 12 : 0);
    return r;
  }
  /* the chords of a section, one per half or whole bar: [{b, len, c}] */
  function chordsOf(sec, at) {
    var out = [];
    for (var bar = 0; bar < sec.bars; bar++) {
      var parts = sec.chords[bar % sec.chords.length].split(",");
      parts.forEach(function (p, i) {
        out.push({ b: at + bar * 4 + i * 4 / parts.length, len: 4 / parts.length, c: chord(p) });
      });
    }
    return out;
  }
  /* a degree character -> midi: "1"-"7" in the octave `off` semitones above the key (12 for a lead, -12 for a bass),
     "a"-"g" an octave higher, "A"-"G" an octave lower */
  function degree(song, ch, off) {
    var sc = SCALES[song.scale], oct = 0, d;
    if (ch >= "1" && ch <= "7") d = ch.charCodeAt(0) - 49;
    else if (ch >= "a" && ch <= "g") { d = ch.charCodeAt(0) - 97; oct = 12; }
    else if (ch >= "A" && ch <= "G") { d = ch.charCodeAt(0) - 65; oct = -12; }
    else throw new Error("note: " + ch);
    return song.key + (off == null ? 12 : off) + sc[d] + oct;
  }
  function bar16(s) {
    s = s.replace(/[ |]/g, "");
    if (s.length !== 16) throw new Error("a bar must be 16 steps: " + s);
    return s;
  }
  /* one line of notes, bar strings cycled over `bars` */
  /* ins: an instrument, or a list of them played together, each "name", "name*gain" or "name@shift*gain" (shift in
     semitones), so a melody can be doubled an octave down on strings or lifted by a quieter second voice */
  function layersOf(ins) {
    return [].concat(ins).map(function (x) {
      var m = /^([a-z0-9]+)(?:@(-?\d+))?(?:\*([\d.]+))?$/.exec(x);
      if (!m) throw new Error("instrument: " + x);
      return { i: m[1], shift: m[2] ? +m[2] : 0, gain: m[3] ? +m[3] : 1 };
    });
  }
  function melody(ev, song, lines, at, bars, ins, off, vel, legato) {
    var layers = layersOf(ins);
    for (var bar = 0; bar < bars; bar++) {
      var line = bar16(lines[bar % lines.length]);
      for (var k = 0; k < 16; k++) {
        var ch = line[k];
        if (ch === "-" || ch === ".") continue;
        var len = 1;
        while (k + len < 16 && line[k + len] === "-") len++;
        layers.forEach(function (l) {
          ev.push({ b: at + bar * 4 + k / 4, i: l.i, m: degree(song, ch, off) + l.shift, d: len / 4 * legato, v: vel * l.gain });
        });
      }
    }
  }
  /* chords that move as little as they can: each tone at the octave nearest the last chord's middle, inside lo-hi.
     A chord of five tones drops its fifth. */
  function voiceLead(c, prev, lo, hi) {
    var iv = c.iv.length > 4 ? c.iv.filter(function (i, k) { return k !== 2; }) : c.iv;
    var mid = prev ? prev.reduce(function (a, b) { return a + b; }, 0) / prev.length : (lo + hi) / 2;
    var out = [];
    iv.forEach(function (i) {
      var pc = (c.root + i) % 12, best = null;
      for (var n = lo; n <= hi; n++) if (n % 12 === pc && (best === null || Math.abs(n - mid) < Math.abs(best - mid))) best = n;
      if (best !== null && out.indexOf(best) < 0) out.push(best);
    });
    return out.sort(function (a, b) { return a - b; });
  }
  function drums(ev, name, at, bar, fill) {
    var pat = fill ? FILL : DRUMS[name || "none"];
    if (!pat) throw new Error("drums: " + name);
    Object.keys(pat).forEach(function (inst) {
      var s = pat[inst];
      for (var k = 0; k < 16; k++) {
        if (s[k] === "x" || s[k] === "o") {
          ev.push({ b: at + bar * 4 + k / 4, i: inst, m: 0, d: 0.2, v: (DRUM_VEL[inst] || 0.7) * (s[k] === "o" ? 0.55 : 1) });
        }
      }
    });
  }

  /* The whole song as sequencer events {b, i, m, d, v}, sorted by beat. A section may split its bars into `parts`, each
     with its own arrangement, under the one chart; a part (or a section without parts) may give:
     drums, fill; bass (a style) or bassLine, bassVel (16-step bars of degrees, an octave under the key); keys (a style);
     comp {ins, hits} (chords on the 16-step rhythm `hits`, "x" a stroke and "-" held) and pad (an instrument that holds
     each chord), both voice-led; lead and answer (16-step bars), with leadIns / answerIns; crash. */
  function compile(song) {
    var ev = [], at = 0, prev = null, lo = song.voices ? song.voices[0] : 52, hi = song.voices ? song.voices[1] : 72;
    song.sections.forEach(function (sec, si) {
      var parts = sec.parts || [sec], sum = 0;
      parts.forEach(function (pt, pi) {
        var bars = sec.parts ? pt.bars : sec.bars, chords = pt.chords || sec.chords;
        var chs = chordsOf({ bars: bars, chords: chords }, at), last = bars - 1;
        /* how loud the bass sits under the tune (the owner, 2026-12-19: "声音太大了，或者听感太靠前了") */
        var bv = pt.bassVel || song.bassVel || 1;
        sum += bars;
        for (var bar = 0; bar < bars; bar++) drums(ev, pt.drums, at, bar, pt.fill && bar === last);
        if ((pi === 0 && si > 0 && song.crash !== false) || pt.crash) ev.push({ b: at, i: "crash", m: 0, d: 2, v: 1 });
        if (pt.fill && song.risers !== false) ev.push({ b: at + last * 4, i: "riser", m: 0, d: 4, v: 1 });
        chs.forEach(function (x, ci) {
          var next = chs[ci + 1] || x;
          if (pt.comp || pt.pad) { x.voice = voiceLead(x.c, prev, lo, hi); prev = x.voice; }
          if (pt.bass) {
            var bs = BASS[pt.bass];
            if (!bs) throw new Error("bass: " + pt.bass);
            bs.forEach(function (n) {
              if (n[0] >= x.len) return;
              ev.push({ b: x.b + n[0], i: song.bassIns || "bass", m: interval(n[1], x.c, next.c), d: Math.min(n[2], x.len - n[0]), v: (n[0] === 0 ? 1 : 0.8) * bv });
            });
          }
          if (pt.keys) {
            var ks = KEYS[pt.keys], notes = voice(x.c);
            if (!ks) throw new Error("keys: " + pt.keys);
            if (ks === "arp") {
              var up = notes.concat(notes.map(function (n) { return n + 12; }));
              for (var k = 0; k < x.len * 4; k++) {
                var j = k % (up.length * 2 - 2), idx = j < up.length ? j : up.length * 2 - 2 - j;
                ev.push({ b: x.b + k / 4, i: "pluck", m: up[idx], d: 0.25, v: k % 4 === 0 ? 1 : 0.7 });
              }
            } else {
              ks.forEach(function (n) {
                if (n[0] >= x.len) return;
                notes.forEach(function (m) {
                  ev.push({ b: x.b + n[0], i: n[3], m: m, d: Math.min(n[2], x.len - n[0]), v: 1 });
                });
              });
            }
          }
          if (pt.pad) x.voice.forEach(function (m) { ev.push({ b: x.b, i: pt.pad, m: m, d: x.len, v: pt.padVel || 1 }); });
        });
        if (pt.comp) {
          for (var cb = 0; cb < bars; cb++) {
            var hits = bar16(pt.comp.hits[cb % pt.comp.hits.length]);
            for (var h = 0; h < 16; h++) {
              if (hits[h] !== "x") continue;
              var hl = 1, b0 = at + cb * 4 + h / 4;
              while (h + hl < 16 && hits[h + hl] === "-") hl++;
              var cx = chs.filter(function (x) { return x.b <= b0 + 1e-9; }).pop();
              cx.voice.forEach(function (m) { ev.push({ b: b0, i: pt.comp.ins, m: m, d: hl / 4 * 0.9, v: pt.comp.vel || 1 }); });
            }
          }
        }
        if (pt.bassLine) melody(ev, song, pt.bassLine, at, bars, song.bassIns || "bass2", -12, bv, 0.85);
        if (pt.lead) melody(ev, song, pt.lead, at, bars, pt.leadIns || song.leadIns || "lead", 12, pt.leadVel || 1, 0.95);
        if (pt.answer) melody(ev, song, pt.answer, at, bars, pt.answerIns || "bell", 12, 1, 0.9);
        at += bars * 4;
      });
      if (sum !== sec.bars) throw new Error(song.id + " section " + si + ": parts have " + sum + " bars, not " + sec.bars);
    });
    ev.sort(function (a, b) { return a.b - b.b; });
    return { bpm: song.bpm, swing8: song.swing8 || 0, swing16: song.swing16 || 0, events: ev, beats: at,
      echo: song.echo || null, room: song.room || 0 };
  }

  /* a chart string -> tokens, with [ ... ]N expanded */
  function tokens(s) {
    var raw = s.replace(/\|/g, " ").replace(/\[/g, " [ ").replace(/\](\d*)/g, " ]$1 ").split(/\s+/).filter(Boolean);
    function group(i) {
      var out = [];
      while (i < raw.length) {
        var t = raw[i];
        if (t === "[") { var g = group(i + 1); i = g.i; for (var n = 0; n < g.times; n++) out = out.concat(g.out); continue; }
        if (t.charAt(0) === "]") return { out: out, i: i + 1, times: t.length > 1 ? +t.slice(1) : 2 };
        out.push(t); i++;
      }
      return { out: out, i: i, times: 1 };
    }
    return group(0).out;
  }
  /* the song's chart: moves [{kind:"q"|"h", b, len}] and rests [{b, len, breath?}], in beats from the first beat of the song */
  function chart(song) {
    var moves = [], rests = [], at = 0;
    song.sections.forEach(function (sec, si) {
      var b = at;
      tokens(sec.chart).forEach(function (t) {
        var k = t.charAt(0), n = t.length > 1 ? +t.slice(1) : 1;
        if (k === "q") { moves.push({ kind: "q", b: b, len: 1 }); b += 1; }
        else if (k === "h") { if (!(n >= 2)) throw new Error("hold: " + t); moves.push({ kind: "h", b: b, len: n }); b += n; }
        else if (k === "r") { rests.push({ b: b, len: n }); b += n; }
        /* "bN": the warm-up before the tune comes in, one slow breath over N beats, in for half and out for half
           (the owner, 2026-12-19: "前面的动次打次…作为身心准备，深呼吸之类的，旋律进来了再开始"); a rest to the practice */
        else if (k === "b") { if (!(n >= 4)) throw new Error("breath: " + t); rests.push({ b: b, len: n, breath: true }); b += n; }
        else if (t === "-") b += 1;
        else throw new Error("chart: " + t);
      });
      if (b - at !== sec.bars * 4) throw new Error(song.id + " section " + si + ": chart has " + (b - at) + " beats, bars need " + sec.bars * 4);
      at = b;
    });
    return { moves: moves, rests: rests, beats: at };
  }
  /* the seconds a song lasts */
  function seconds(song) {
    var bars = 0;
    song.sections.forEach(function (s) { bars += s.bars; });
    return bars * 4 * 60 / song.bpm;
  }

  /* ---- following along ----
     Nothing is judged: the player just does what the screen says. These say how far the figure on screen is squeezing
     at a beat (0 relaxed, 1 fully up), and which squeeze is coming. */
  function ramp(m) { return Math.min(2, m.len / 2); }
  function squeezeAt(moves, beat) {
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], d = beat - m.b;
      if (d < 0) break;
      if (m.kind === "q") {
        if (d < 0.15) return d / 0.15;
        if (d < 0.5) return 1;
        if (d < 0.75) return 1 - (d - 0.5) / 0.25;
      } else if (d < m.len + 0.3) {
        var r = ramp(m);
        if (d < r) return 0.25 + 0.75 * d / r;
        if (d < m.len) return 1;
        return 1 - (d - m.len) / 0.3;
      }
    }
    return 0;
  }
  /* the move under way at `beat`, or else the next one: {m, now, i} */
  function moveAt(moves, beat) {
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (beat < m.b) return { m: m, now: false, i: i };
      if (beat < m.b + (m.kind === "q" ? 0.75 : m.len)) return { m: m, now: true, i: i };
    }
    return null;
  }
  /* the sound cues: a rising pair where a squeeze starts, a falling pair where a hold lets go */
  function cues(moves) {
    var out = [];
    moves.forEach(function (m) {
      out.push({ b: m.b, i: "cueup", m: 0, d: 0.2, v: m.kind === "q" ? 0.7 : 1 });
      if (m.kind === "h") out.push({ b: m.b + m.len, i: "cuedown", m: 0, d: 0.2, v: 1 });
    });
    return out;
  }
  /* the warm-up breath under way at `beat`: {inn, f} (breathing in or out, and how far through that half), or null */
  function breathAt(rests, beat) {
    for (var i = 0; i < rests.length; i++) {
      var r = rests[i];
      if (!r.breath || beat < r.b || beat >= r.b + r.len) continue;
      var h = r.len / 2, d = beat - r.b;
      return d < h ? { inn: true, f: d / h } : { inn: false, f: (d - h) / h };
    }
    return null;
  }
  var CREW_MAX = 5;

  return { chord: chord, voice: voice, compile: compile, chart: chart, tokens: tokens, seconds: seconds,
    squeezeAt: squeezeAt, moveAt: moveAt, breathAt: breathAt, cues: cues, ramp: ramp, CREW_MAX: CREW_MAX, SCALES: SCALES };
})();
