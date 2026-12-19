// 金耳朵 / Gold Ear (registry/apps/ear-drills): the music in src/theory.js, the piano's samples in src/voice.js, and
// rounds of every drill driven through the app in a loose fake DOM (tests/dom-vm.mjs). Layout and taps in a real
// browser are in tests/e2e-ear-drills.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./helpers.mjs";
import { bootDom } from "./dom-vm.mjs";

const DIR = join(ROOT, "registry/apps/ear-drills");
const load = (f, name) => new Function(readFileSync(join(DIR, "src", f), "utf8") + `\nreturn ${name};`)();
const Th = load("theory.js", "Theory");
const DRILLS = ["chordHear", "chordSee", "ivHear", "ivSee", "degree"];
const LETTER = (n) => n[0];

test("ear-drills: every level names only known chords and intervals, and no chord pool mixes close and jazz voicings", () => {
  for (const L of Th.CHORD_LEVELS) {
    for (const id of L.pool) assert.ok(Th.qual(id), id);
    const wide = L.pool.map((id) => !!Th.qual(id).wide);
    assert.ok(wide.every((w) => w === wide[0]), L.id);
  }
  for (const L of Th.IV_LEVELS) for (const id of L.pool) assert.ok(Th.iv(id), id);
  for (const q of Th.QUALS) assert.ok(!/[\u2600-\u27BF]/.test(q.btn + q.sym), "sharps and flats are written # and b");
});

test("ear-drills: keys are spelt by letter, one letter per degree", () => {
  const names = (t, minor, degs) => degs.map((d) => Th.key(t, minor).spell(d));
  const maj = Th.DEG_LEVELS[1].degs, min = Th.DEG_LEVELS[2].degs;
  assert.deepEqual(names(60, false, maj), ["C", "D", "E", "F", "G", "A", "B"]);
  assert.deepEqual(names(66, false, maj), ["F#", "G#", "A#", "B", "C#", "D#", "E#"]);
  assert.deepEqual(names(63, true, min), ["Eb", "F", "Gb", "Ab", "Bb", "Cb", "Db"]);
  assert.deepEqual(names(57, true, min), ["A", "B", "C", "D", "E", "F", "G"]);
  assert.equal(Th.key(61, false).name, "Db");
  assert.equal(Th.key(61, true).name, "C#");
  for (let t = 0; t < 12; t++) for (const [minor, degs] of [[false, maj], [true, min]]) {
    const n = names(t, minor, degs);
    assert.equal(new Set(n.map(LETTER)).size, 7, `${t} ${minor}: ${n}`);
    assert.ok(n.every((x) => !/##|bb/.test(x)), `${t} ${minor}: ${n}`);
  }
  assert.deepEqual(names(60, false, Th.DEG_LEVELS[3].degs), ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]);
});

test("ear-drills: questions keep their answer among the choices, change every time, and stay in a comfortable range", () => {
  const rnd = Th.rng(7);
  for (const d of DRILLS) {
    const Ls = Th.levels(d);
    for (let lv = 0; lv < Ls.length; lv++) for (const dir of ["up", "down", "together", "mix"]) {
      let last = null;
      for (let i = 0; i < 120; i++) {
        const q = Th.question(d, lv, rnd, last, dir);
        assert.ok(q.choices.includes(q.answer));
        assert.equal(new Set(q.choices).size, q.choices.length);
        if (d === "chordSee" || d === "ivSee") assert.equal(q.choices.length, 4);
        else assert.equal(q.choices.length, (Ls[lv].pool || Ls[lv].degs).length);
        assert.notEqual(q.answer, last, "never the same answer twice running");
        last = q.answer;
        for (const id of q.choices) {
          const n = q.notes[id];
          assert.ok(n && n.length, `${d} ${id}`);
          for (const m of n) assert.ok(m >= 40 && m <= 84, `${d} ${id} ${m}`);
        }
        if (d === "ivHear" || d === "ivSee") {
          assert.ok(["up", "down", "together"].includes(q.dir));
          const [a, b] = q.notes[q.answer];
          assert.equal(Math.abs(b - a), Th.iv(q.answer).st);
          if (q.dir === "down") assert.ok(a > b);
        }
        if (d === "degree") {
          assert.equal(q.cadence.length, 4);
          const m = q.notes[q.answer][0];
          assert.ok(m >= q.tonic && m < q.tonic + 12);
          assert.ok(q.names[q.answer]);
        }
      }
    }
  }
});

test("ear-drills: the cadence is I IV V7 I with the leading tone, in major and minor", () => {
  const pcs = (c) => [...new Set(c.map((m) => m % 12))].sort((a, b) => a - b);
  const [I, IV, V, I2] = Th.cadence(60, false);
  assert.deepEqual(pcs(I), [0, 4, 7]);
  assert.deepEqual(pcs(IV), [0, 5, 9]);
  assert.deepEqual(pcs(V), [2, 5, 7, 11]);
  assert.deepEqual(I2, I);
  const m = Th.cadence(57, true);
  assert.deepEqual(pcs(m[0]), [0, 4, 9]);
  assert.deepEqual(pcs(m[1]), [2, 5, 9]);
  assert.ok(m[2].some((x) => x % 12 === 8), "V7 in minor has the raised leading tone");
});

test("ear-drills: the piano's samples are finite, start from silence and fade out", () => {
  const V = new Function("var document; " + readFileSync(join(DIR, "src/voice.js"), "utf8") + "\nreturn Voice;")();
  for (const m of [40, 60, 84]) {
    const s = V.render(m, 22050);
    let peak = 0;
    for (const x of s) { assert.ok(Number.isFinite(x)); peak = Math.max(peak, Math.abs(x)); }
    assert.ok(Math.abs(peak - 1) < 1e-6, "normalised to a peak of 1");
    assert.equal(s[0], 0);
    assert.ok(Math.abs(s[s.length - 1]) < 1e-6);
  }
});

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
function boot(lang, data = {}) {
  const on = {}, sounds = [], guard = [];
  const pad = {
    lang, spec: "lopda/1", on: (t, f) => { (on[t] = on[t] || []).push(f); },
    off: (t, f) => { on[t] = (on[t] || []).filter((x) => x !== f); }, isDown: () => false,
    load: (k) => Promise.resolve(k in data ? JSON.parse(JSON.stringify(data[k])) : null),
    save: (k, v) => { data[k] = JSON.parse(JSON.stringify(v)); }, remove: (k) => { delete data[k]; }, exit() {},
    sfx: (n) => sounds.push(n), guard: (g) => guard.push(g),
    music: { play() {}, stop() {} }
  };
  const t = bootDom(join(DIR, "index.html"), { pad, seed: 3 });
  return { t, on, data, sounds, guard, E: () => t.get("window").__ear };
}

for (const lang of ["zh", "en"]) {
  test(`ear-drills: a round of every drill at every level runs to its result and keeps the best score (${lang})`, async () => {
    const a = boot(lang);
    await settle();
    assert.equal(a.E().screen(), "menu");
    for (const d of DRILLS) {
      for (let lv = 0; lv < Th.levels(d).length; lv++) {
        a.E().open(d);
        a.E().level(lv);
        assert.equal(a.E().screen(), "setup");
        a.E().start();
        let right = 0;
        for (let i = 0; i < 10; i++) {
          const R = a.E().round();
          assert.equal(a.E().screen(), "quiz");
          const pick = i % 4 === 3 ? R.q.choices.find((c) => c !== R.q.answer) : R.q.answer;
          if (pick === R.q.answer) right++;
          a.E().tap(pick);
          if (d === "chordSee" || d === "ivSee") { assert.ok(!R.answered, "a see drill waits for Choose"); a.E().go(); }
          assert.ok(R.answered);
          assert.ok(a.E().note().length > 0);
          a.E().tap(R.q.choices[0]);                 /* after answering, a tap only plays */
          a.E().go();
        }
        assert.equal(a.E().screen(), "result");
        assert.equal(a.E().round().ok, right);
        a.t.advance(500);
        const key = d + ":" + lv + (d.startsWith("iv") ? ":up" : "");
        assert.equal(a.data.ear.best[key], right);
        a.E().back();
        assert.equal(a.E().screen(), "menu");
      }
    }
    assert.ok(a.sounds.includes("ok") && a.sounds.includes("err"));
  });
}

test("ear-drills: ◂ during a round asks first, and HOME is guarded only while a round runs", async () => {
  const a = boot("zh");
  await settle();
  a.E().open("ivHear");
  assert.deepEqual(a.guard, []);
  a.E().start();
  assert.equal(a.guard.at(-1), "这一轮还没做完");
  a.E().back();
  assert.equal(a.E().pauseOpen(), true);
  assert.equal(a.E().screen(), "quiz", "the round is still there");
  a.E().back();
  assert.equal(a.E().pauseOpen(), false);
  a.E().back();
  a.E().quit();
  assert.equal(a.E().screen(), "menu");
  assert.equal(a.guard.at(-1), null);
  assert.equal((a.on.back || []).length, 1, "the menu takes ◂: it goes back to the title");
  a.E().back();
  assert.equal(a.E().title(), true);
  assert.equal((a.on.back || []).length, 0, "the title does not take ◂, so it leaves the app");
});

test("ear-drills: it opens on the title, Start shows the menu, and keys reach the title's menu", async () => {
  const a = boot("en");
  await settle();
  assert.equal(a.E().title(), true);
  assert.equal((a.on.back || []).length, 0);
  for (const f of a.on.press || []) f("a");          /* A on the title's one button is Start */
  assert.equal(a.E().title(), false);
  assert.equal(a.E().screen(), "menu");
  a.E().open("chordHear");
  a.E().back();
  a.E().back();
  assert.equal(a.E().title(), true, "◂ from the menu shows the title again");
  a.E().enter();
  assert.equal(a.E().title(), false);
});

test("ear-drills: an old or broken save opens at the defaults; level, direction and sound come back", async () => {
  const bad = boot("en", { ear: { v: 1, lv: { chordHear: 99, degree: 2 }, dir: "sideways", vol: 7, best: { "x": -3, "chordHear:0": 8 } } });
  await settle();
  const s = bad.E().save();
  assert.equal(s.lv.chordHear, undefined);
  assert.equal(s.lv.degree, 2);
  assert.equal(s.dir, "up");
  assert.equal(s.vol, 1);
  assert.deepEqual(s.best, { "chordHear:0": 8 });
  const none = boot("zh", { ear: "junk" });
  await settle();
  assert.equal(none.E().screen(), "menu");
});

test("ear-drills: the weakest keys are the asked ones under 90%, worst first, at most four, and need two asked", () => {
  const st = { m7: [10, 9, {}], "7": [10, 4, { m7: 6 }], maj7: [3, 1, {}], dim7: [8, 6, {}], m7b5: [5, 2, {}], mmaj7: [1, 0, {}] };
  const keys = Th.statKeys("chordHear", 3, "up");
  assert.deepEqual(Th.weakest(keys, st), ["mmaj7", "maj7", "7", "m7b5"], "smoothed: 0/1 counts as 33%, 4/10 as 42%");
  assert.deepEqual(Th.weakest(["m7", "7"], { m7: [10, 10, {}], "7": [10, 10, {}] }), ["7", "m7"], "all good: the two lowest");
  assert.deepEqual(Th.weakest(keys, { m7: [4, 1, {}] }), [], "one asked is not enough");
  assert.deepEqual(Th.statKeys("ivHear", 0, "mix"), ["m3|up", "M3|up", "P4|up", "P5|up", "P8|up", "m3|down", "M3|down", "P4|down", "P5|down", "P8|down"]);
  assert.deepEqual(Th.statKeys("degree", 2, "up"), ["1|min", "2|min", "b3|min", "4|min", "5|min", "b6|min", "b7|min"]);
  const rnd = Th.rng(5);
  for (let i = 0; i < 50; i++) {
    const q = Th.question("ivSee", 2, rnd, null, "up", ["TT|down", "m6|together"]);
    assert.ok(["TT|down", "m6|together"].includes(q.key), q.key);
    assert.equal(q.key, q.answer + "|" + q.dir, "the key sets the direction");
    assert.ok(q.choices.includes(q.answer) && q.choices.length === 4);
  }
});

test("ear-drills: every answer counts in the stats; a weak-spots round asks only those and sets no best; reset clears one drill", async () => {
  const a = boot("zh");
  await settle();
  const play = (wrongEvery) => {
    for (let i = 0; i < 10; i++) {
      const R = a.E().round();
      a.E().tap(i % wrongEvery === 0 ? R.q.choices.find((c) => c !== R.q.answer) : R.q.answer);
      if (!R.answered) a.E().go();
      a.E().go();
    }
  };
  a.E().open("chordHear");
  a.E().level(2);
  a.E().start();
  play(3);
  a.t.advance(500);
  const st = a.data.ear.stats.chordHear;
  const asked = Object.values(st).reduce((s, r) => s + r[0], 0), right = Object.values(st).reduce((s, r) => s + r[1], 0);
  assert.equal(asked, 10);
  assert.equal(right, 6);
  const wrongs = Object.values(st).reduce((s, r) => s + Object.values(r[2]).reduce((x, y) => x + y, 0), 0);
  assert.equal(wrongs, 4, "each wrong answer is kept under the chord it was");
  assert.equal(a.data.ear.best["chordHear:2"], 6);
  a.E().back();
  a.E().open("chordHear");
  a.E().stats();
  assert.equal(a.E().screen(), "stats");
  const weak = a.E().weak();
  assert.ok(weak.length >= 2 && weak.length <= 4, JSON.stringify(weak));
  for (let i = 0; i < 10; i++) {
    const R = a.E().round();
    assert.ok(weak.includes(R.q.key), `${R.q.key} is one of ${weak}`);
    a.E().tap(R.q.answer);
    a.E().go();
  }
  a.t.advance(500);
  assert.equal(a.data.ear.best["chordHear:2"], 6, "a perfect weak-spots round is not a best");
  assert.equal(Object.values(a.data.ear.stats.chordHear).reduce((s, r) => s + r[0], 0), 20);
  /* another drill keeps its stats when this one is reset */
  a.E().back();
  a.E().open("ivHear");
  a.E().start();
  play(5);
  a.E().back();
  a.E().open("chordHear");
  a.E().stats();
  a.E().askReset();
  assert.ok(a.E().pauseOpen(), "reset asks first");
  a.E().back();
  assert.equal(a.data.ear.stats.chordHear !== undefined, true, "◂ on the question keeps everything");
  a.E().askReset();
  a.E().quit();
  a.t.advance(500);
  assert.equal(a.data.ear.stats.chordHear, undefined);
  assert.equal(a.data.ear.best["chordHear:2"], undefined);
  assert.ok(a.data.ear.stats.ivHear && a.data.ear.best["ivHear:0:up"] !== undefined, "the interval drill is untouched");
  assert.equal(a.E().screen(), "stats");
  assert.deepEqual(a.E().weak(), [], "nothing to drill after a reset");
});

test("ear-drills: broken stats rows are dropped when a save loads", async () => {
  const a = boot("en", { ear: { v: 1, stats: { chordHear: { m7: [4, 3, { "7": 1, x: "no" }], bad: [2, 5, {}], zero: [0, 0, {}], s: "x" }, nope: { a: [1, 1, {}] } } } });
  await settle();
  assert.deepEqual(a.E().save().stats, { chordHear: { m7: [4, 3, { "7": 1 }] } });
});
