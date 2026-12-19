// registry/apps/kegel-crew (劲肛团 / KegelUp): the five songs compile and their charts fill their bars, every beat has
// its kick ("动次打次"), the practice keeps its shape (short holds, a rest at least as long as each hold), the
// follow-along helpers, the endless tower, and a whole class run in Node from the title to the saved story.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT, runScript, readJSON } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";

const SRC = "registry/apps/kegel-crew/src/";
const SONGS = runScript(SRC + "10-songs.js").SONGS;
const SCORE = runScript(SRC + "20-score.js").SCORE;
const STORY = runScript(SRC + "35-story.js").STORY;
const APP = join(ROOT, "registry", "apps", "kegel-crew", "index.html");

test("five songs, each compiles, and each chart fills exactly its bars", () => {
  assert.equal(SONGS.length, 5);
  const ids = new Set();
  for (const s of SONGS) {
    assert.ok(!ids.has(s.id)); ids.add(s.id);
    assert.ok(s.zh && s.en, s.id);
    const c = SCORE.compile(s), ch = SCORE.chart(s);
    assert.equal(c.beats, ch.beats, s.id);
    assert.ok(c.events.length > 300, s.id);
    for (const e of c.events) assert.ok(e.b >= 0 && e.b < c.beats, `${s.id}: event at ${e.b}`);
    const secs = SCORE.seconds(s);
    assert.ok(secs >= 45 && secs <= 160, `${s.id}: ${secs} s`);
  }
});

test("a kick on every beat of every song: the squeezes always land on the drum", () => {
  for (const s of SONGS) {
    const c = SCORE.compile(s), kicks = new Set(c.events.filter((e) => e.i === "kick").map((e) => e.b));
    for (let b = 0; b < c.beats; b++) assert.ok(kicks.has(b), `${s.id}: no kick on beat ${b}`);
    assert.ok(!s.swing8 && !s.swing16, `${s.id}: no swing, the beat stays square`);
  }
});

test("the practice keeps its shape: holds of 1.5 to 5 s, each followed by a rest at least as long", () => {
  for (const s of SONGS) {
    const { moves } = SCORE.chart(s), spb = 60 / s.bpm;
    assert.ok(moves.some((m) => m.kind === "q") && moves.some((m) => m.kind === "h"), s.id);
    moves.forEach((m, i) => {
      if (m.kind !== "h") return;
      const secs = m.len * spb, next = moves[i + 1];
      assert.ok(secs >= 1.5 && secs <= 5, `${s.id}: a ${secs.toFixed(1)} s hold at beat ${m.b}`);
      if (next) assert.ok(next.b - (m.b + m.len) >= m.len, `${s.id}: the rest after the hold at beat ${m.b} is shorter than it`);
    });
  }
});

test("lead and chords stay in a range a phone speaker plays, and chord names parse", () => {
  for (const s of SONGS) {
    for (const e of SCORE.compile(s).events) {
      if (["lead", "lead2", "epl", "saw7", "brass"].includes(e.i)) assert.ok(e.m >= 55 && e.m <= 88, `${s.id}: lead note ${e.m}`);
      if (e.i === "bell") assert.ok(e.m >= 60 && e.m <= 96, `${s.id}: bell note ${e.m}`);
      if (["pump", "stab", "pad", "pluck", "strings", "chop", "stac", "splk"].includes(e.i)) assert.ok(e.m >= 48 && e.m <= 88, `${s.id}: keys note ${e.m}`);
      if (e.i === "bass" || e.i === "bass2") assert.ok(e.m >= 33 && e.m <= 60, `${s.id}: bass note ${e.m}`);
    }
  }
  assert.deepEqual([...SCORE.chord("F#m7").iv], [0, 3, 7, 10]);
  assert.equal(SCORE.chord("C/E").bass, 4);
  assert.throws(() => SCORE.chord("Hm"));
});

test("every note names an instrument the sound engine has, and every section's parts add up to its bars", () => {
  const AU = runScript(SRC + "00-audio.js").AU;
  for (const s of SONGS) {
    for (const e of SCORE.compile(s).events) assert.ok(typeof AU.INS[e.i] === "function", `${s.id}: no instrument ${e.i}`);
    for (const sec of s.sections) if (sec.parts) assert.equal(sec.parts.reduce((n, p) => n + p.bars, 0), sec.bars, s.id);
  }
});

test("no tune is pentatonic: every melody uses at least six notes of its scale (the owner: \"有点中国风了，不喜欢\")", () => {
  const LEADS = ["lead", "lead2", "epl", "saw7", "splk", "brass", "piano"];
  for (const s of SONGS) {
    const c = SCORE.compile(s), pcs = new Set();
    for (const e of c.events) if (LEADS.includes(e.i) && e.m >= 60) pcs.add(e.m % 12);
    assert.ok(pcs.size >= 6, `${s.id}: the melody uses only ${pcs.size} pitch classes`);
  }
});

test("a melody can be layered: each voice of \"name@shift*gain\" plays every note, shifted and scaled", () => {
  const song = { id: "t", bpm: 120, key: 48, scale: "major", sections: [{ bars: 1, chords: ["C"], drums: "none", chart: "r4",
    leadIns: ["lead2", "strings@-12*0.5"], lead: ["1---------------"] }] };
  const ev = SCORE.compile(song).events.filter((e) => e.i === "lead2" || e.i === "strings");
  assert.deepEqual(JSON.parse(JSON.stringify(ev.map((e) => [e.i, e.m, e.v]))), [["lead2", 60, 1], ["strings", 48, 0.5]]);
});

test("every song opens with one slow breath and the first squeeze comes with the tune, not before", () => {
  const LEADS = ["lead", "lead2", "epl", "saw7", "splk", "brass", "piano", "ep"];
  for (const s of SONGS) {
    const ch = SCORE.chart(s), c = SCORE.compile(s);
    const first = Math.min(...c.events.filter((e) => LEADS.includes(e.i) && e.m >= 55).map((e) => e.b));
    assert.ok(ch.rests[0].breath && ch.rests[0].b === 0 && ch.rests[0].len >= 16, `${s.id}: no warm-up breath`);
    assert.ok(ch.moves[0].b >= first, `${s.id}: the first squeeze at beat ${ch.moves[0].b} comes before the tune at ${first}`);
    assert.ok(ch.rests[0].len * 60 / s.bpm >= 7, `${s.id}: the breath is too quick`);
    assert.equal(SCORE.breathAt(ch.rests, 1).inn, true);
    assert.equal(SCORE.breathAt(ch.rests, ch.rests[0].len - 1).inn, false);
    assert.equal(SCORE.breathAt(ch.rests, ch.rests[0].len + 0.5), null);
  }
});

test("voice-led chords move little and stay inside their range", () => {
  const s = SONGS.find((x) => x.id === "cubicle"), c = SCORE.compile(s);
  const strokes = new Map();
  for (const e of c.events) if (e.i === "strings") (strokes.get(e.b) || strokes.set(e.b, []).get(e.b)).push(e.m);
  let last = null;
  for (const [, notes] of [...strokes].sort((a, b) => a[0] - b[0])) {
    for (const m of notes) assert.ok(m >= s.voices[0] && m <= s.voices[1]);
    const mid = notes.reduce((a, b) => a + b, 0) / notes.length;
    if (last !== null) assert.ok(Math.abs(mid - last) <= 7, `the strings jump ${mid - last} semitones`);
    last = mid;
  }
});

test("follow-along helpers: the figure squeezes on a move and lets go after it", () => {
  const moves = [{ kind: "q", b: 0, len: 1 }, { kind: "h", b: 4, len: 4 }];
  assert.equal(SCORE.squeezeAt(moves, -0.5), 0);
  assert.equal(SCORE.squeezeAt(moves, 0.3), 1);
  assert.equal(SCORE.squeezeAt(moves, 1.5), 0);
  assert.ok(SCORE.squeezeAt(moves, 4.5) > 0.25 && SCORE.squeezeAt(moves, 4.5) < 1);
  assert.equal(SCORE.squeezeAt(moves, 7), 1);
  assert.equal(SCORE.squeezeAt(moves, 9), 0);
  assert.deepEqual({ ...SCORE.moveAt(moves, 2) }, { m: moves[1], now: false, i: 1 });
  assert.equal(SCORE.moveAt(moves, 5).now, true);
  assert.equal(SCORE.moveAt(moves, 9), null);
  const cues = SCORE.cues(moves);
  assert.equal(JSON.stringify(cues.map((c) => [c.i, c.b])), JSON.stringify([["cueup", 0], ["cueup", 4], ["cuedown", 8]]));
});

test("the tower never tops out: departments cycle, towers count up, every floor reads in both languages", () => {
  assert.equal(STORY.DEPTS.length, STORY.PER);
  for (let n = 1; n <= STORY.PER * 3 + 5; n++) {
    for (const lang of ["zh", "en"]) {
      const f = STORY.floor(n, lang);
      assert.equal(f.tower, Math.floor((n - 1) / STORY.PER) + 1);
      assert.ok(f.level >= 1 && f.level <= STORY.PER);
      assert.ok(f.label.includes(f.dept) && f.intro.includes(f.dept), `${n} ${lang}`);
      for (let c = 1; c <= STORY.CLASSES; c++) assert.ok(STORY.after(n, c, lang).length > 4);
    }
  }
  assert.equal(STORY.floor(STORY.PER, "zh").top, true);
  assert.equal(STORY.floor(1e6, "en").tower, Math.floor((1e6 - 1) / STORY.PER) + 1);
  assert.deepEqual([...STORY.JOINED], [0, 2, 4, 5]);
});

test("the manifest: a life app, no chin pad, no permissions, cheats on the save's real paths", () => {
  const m = readJSON("registry/apps/kegel-crew/manifest.json");
  assert.equal(m.category, "life");
  assert.ok(!m.buttons);
  assert.deepEqual(m.permissions, []);
  assert.deepEqual(m.cheats.map((c) => c.ops[0].path).sort(), ["save.days.streak", "save.days.total"]);
});

/* a fake PAD and a clock the test moves: the class is played from the title to its end without a browser */
function makePad(store) {
  const listeners = {};
  return { lang: "zh", listeners,
    save(k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    load(k) { return Promise.resolve(store[k] == null ? null : JSON.parse(JSON.stringify(store[k]))); },
    remove() {}, sfx() {}, ambience() {}, music: { play() {}, stop() {} },
    on(t, fn) { (listeners[t] ||= []).push(fn); }, off() {}, isDown() { return false; }, guard() {} };
}
const flush = () => new Promise((r) => setImmediate(r));

test("three classes win a floor, the crew and the day count are saved, and the next floor comes up", async () => {
  const store = {};
  const app = boot(APP, { pad: makePad(store), seed: 1, stage: { w: 331, h: 600 } });
  const run = async (n = 1) => { for (let i = 0; i < n; i++) { app.frame(); await flush(); } };
  try {
    await run(10);
    const game = app.ctx.get("game"), AU = app.ctx.get("AU");
    let clock = 0;
    AU.heard = () => clock;
    for (let k = 0; k < 3; k++) {
      app.ctx.get("newPlay")(0);
      game.go("play", null, { fade: false });
      await run(30);
      assert.equal(game.top(), app.ctx.get("playScene"));
      app.ctx.get("begin")(0);
      const P = app.ctx.get("P");
      assert.equal(P.from, [0, 2, 4][k]);
      clock = P.start + P.end * 0.6;
      await run(8);
      assert.ok(P.crew > P.from && P.crew <= P.to, `class ${k}: crew ${P.crew}`);
      clock = P.start + P.end + 1;
      await run(3);
      assert.equal(P.phase, "done");
      await run(60);
    }
    const s = store.save;
    assert.equal(s.floor, 2);
    assert.equal(s.cls, 0);
    assert.equal(s.members, 5);
    assert.equal(s.days.today, 3);
    assert.equal(s.days.total, 3);
    assert.equal(s.runs.standup, 3);
    /* "下一节" makes the next class while this screen still fades out: it keeps showing the class just finished, never
       the new one's empty line ("null", the owner saw it flash) */
    const texts = [], text = game.g.text;
    game.g.text = function (t, ...rest) { texts.push(String(t)); return text.call(this, t, ...rest); };
    app.ctx.get("newPlay")(0);
    await run(3);
    game.g.text = text;
    assert.ok(texts.length > 0 && !texts.some((t) => /null|undefined/.test(t)), texts.join(" | "));
  } finally {
    app.ctx.get("titleUnmount")();
  }
});
