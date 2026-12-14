// sdk/lo-learn.js: the release bookkeeping, its framework block, and the rules and screens in node:vm.
// The screens are drawn on a fake canvas; only their targets and a few pixels are compared, never a whole buffer.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON, tool, copyApp, checker } from "./helpers.mjs";
const check = await checker();
import { LIBL, LIBL_MIN, LIBL_VERSION, LIBL_BLOCK, appText, build, fontBlock, sha } from "../tools/lo-game-lib.mjs";

const SRC = readFileSync(join(ROOT, "sdk", "lo-learn.js"), "utf8");
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));

test("the current lo-learn.js is a released version", () => {
  const versions = readJSON("sdk/lo-learn.versions.json");
  assert.equal(LIBL_VERSION, "0.5.3");
  assert.match(LIBL_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(versions[LIBL_VERSION], sha(LIBL), "bump VERSION and add the new hash to sdk/lo-learn.versions.json");
  assert.equal(versions[LIBL_VERSION + " min"], sha(LIBL_MIN), "add the stripped copy's hash too (node tools/bundle-app.mjs --hash)");
  assert.match(LIBL, new RegExp("lo-learn\\.js " + LIBL_VERSION.replace(/\./g, "\\.")), "header comment names the version");
  assert.match(LIBL, /var LoLearn = \(function \(\) \{/);
  assert.doesNotMatch(LIBL, /<\/script/i);
  assert.doesNotMatch(LIBL.replace(/\/\*[\s\S]*?\*\//g, ""), /\.drawImage\(/, "putImageData only (Safari swaps red and blue)");
  const code = LIBL.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  assert.doesNotMatch(code, /\b(?:let|const|class)\s+[\w$]/, "ES5 only");
  assert.doesNotMatch(code, /=>/, "ES5 only");
});

/* a context with the library in it; each screen gets its own, like a fresh page. src lets a test run another
   released copy (english-travel's 0.2.1 block) beside the current one. */
function context(dpr, doc, src) {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary") });
  ctx.window = ctx;
  ctx.devicePixelRatio = dpr === undefined ? 2 : dpr;
  if (doc) ctx.document = doc;
  vm.runInContext(src || SRC, ctx, { filename: "sdk/lo-learn.js" });
  return ctx.LoLearn;
}
const L = context();
const plain = (v) => JSON.parse(JSON.stringify(v));
/* values made inside the vm have that realm's Array prototype, which a strict deepEqual refuses: copy them out */
const arr = (v) => Array.from(v);

/* a canvas 331 x 359 gives a 165 x 179 LCD; 334 x 722 gives 167 x 361; 390 x 844 gives 195 x 422 */
function surface(w, h, dpr = 2, doc, opts, src) {
  const api = context(dpr, doc, src);
  let image = null;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData(img) { image = img; }
    })
  };
  const ui = api.ui.create(canvas, Object.assign({ font: FONT }, opts));
  ui.fit();
  /* tone 0 is ink, 3 paper: the library's order (ink, dark, mid, paper) */
  const tones = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
  const tone = (x, y) => {
    const q = (Math.floor(y) * ui.u * image.width + Math.floor(x) * ui.u) * 4;
    for (let i = 0; i < 4; i++) if (image.data[q] === tones[i][0] && image.data[q + 1] === tones[i][1] && image.data[q + 2] === tones[i][2]) return i;
    return -1;
  };
  const palette = () => {
    const seen = new Set();
    for (let q = 0; q < image.data.length; q += 4) seen.add(image.data[q] + "," + image.data[q + 1] + "," + image.data[q + 2]);
    return [...seen].sort();
  };
  /* ink pixels in a box of LCD pixels, counted on the device picture: fine text does not sit on the LCD grid */
  const devInk = (x0, y0, x1, y1) => {
    if (!image) return 0;
    let n = 0;
    for (let y = Math.floor(y0 * ui.u); y < Math.min(image.height, Math.floor(y1 * ui.u)); y++)
      for (let x = Math.floor(x0 * ui.u); x < Math.min(image.width, Math.floor(x1 * ui.u)); x++) {
        const q = (y * image.width + x) * 4;
        if (image.data[q] === tones[0][0] && image.data[q + 1] === tones[0][1] && image.data[q + 2] === tones[0][2]) n++;
      }
    return n;
  };
  /* true when every LCD pixel is one solid block of device pixels (dots), inside a box of LCD pixels */
  const blocky = (bx0 = 0, by0 = 0, bx1 = ui.W, by1 = ui.H) => {
    if (!image) return false;
    const u = ui.u, W = image.width, H = image.height;
    const x0 = Math.max(0, Math.floor(bx0 * u)), y0 = Math.max(0, Math.floor(by0 * u));
    const x1 = Math.min(W, Math.floor(bx1 * u)), y1 = Math.min(H, Math.floor(by1 * u));
    for (let y = y0; y < y1; y += u) for (let x = x0; x < x1; x += u) {
      const q = (y * W + x) * 4, r = image.data[q], g = image.data[q + 1], b = image.data[q + 2];
      for (let j = 0; j < u && y + j < y1; j++) for (let i = 0; i < u && x + i < x1; i++) {
        const p = ((y + j) * W + x + i) * 4;
        if (image.data[p] !== r || image.data[p + 1] !== g || image.data[p + 2] !== b) return false;
      }
    }
    return true;
  };
  /* a checksum of the whole device picture, for "this draw is the same as that one" */
  const signature = () => {
    if (!image) return 0;
    let h = 0;
    for (let q = 0; q < image.data.length; q += 4) h = (Math.imul(h, 31) + image.data[q] + image.data[q + 1] * 3 + image.data[q + 2] * 7) >>> 0;
    return h;
  };
  return { L: api, ui, canvas, tone, palette, devInk, blocky, signature, img: () => image };
}

const T = {
  next: "NEXT", check: "CHECK", hearWord: "HEAR", askMatch: "MATCH", askBuild: "BUILD", askSeq: "SEQ",
  askMeaning: "MEANING", newWord: "NEW", start: "START",
  quitQ: "QUIT?", quitSub: "SURE?", stay: "STAY", quit: "QUIT"
};
const PIC = { w: 160, h: 96, px: new Uint8Array(160 * 96).fill(3).map((v, i) => (Math.floor(i / 160) === 48 ? 1 : 3)) };
const FOUR = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];

/* ---------- srs ---------- */

test("srs: dayKey is the local day, and addDays is calendar arithmetic across month ends and DST", () => {
  assert.equal(L.srs.dayKey(new Date(2026, 2, 8, 0, 30)), "2026-03-08", "local, never the UTC day");
  assert.equal(L.srs.dayKey(new Date(2026, 10, 30, 23, 59)), "2026-11-30");
  assert.equal(L.srs.dayKey(null), "");
  assert.equal(L.srs.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(L.srs.addDays("2024-02-28", 1), "2024-02-29", "a leap year");
  assert.equal(L.srs.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(L.srs.addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(L.srs.addDays("bad", 1), "");
  /* 500 days by the local calendar must equal the same days by a UTC date: 86,400,000 ms would not */
  const civil = (day, n) => {
    const [y, m, d] = day.split("-").map(Number), z = new Date(Date.UTC(y, m - 1, d + n));
    return z.getUTCFullYear() + "-" + String(z.getUTCMonth() + 1).padStart(2, "0") + "-" + String(z.getUTCDate()).padStart(2, "0");
  };
  for (let i = -400; i <= 500; i++) assert.equal(L.srs.addDays("2025-11-30", i), civil("2025-11-30", i), "day " + i);
});

test("srs: read keeps only [box, day] entries and clamps the box; junk keys and days are dropped", () => {
  const got = L.srs.read({ boxes: {
    a: [2, "2026-01-01"], b: [9, "2026-01-02"], c: [1, "2026-13-01"], d: "no", e: [1.7, "2026-01-03"], f: [-3, "2026-01-04"]
  }, days: { last: "2026-01-05", streak: 4 } });
  assert.deepEqual(plain(got.boxes), { a: [2, "2026-01-01"], b: [5, "2026-01-02"], e: [1, "2026-01-03"], f: [0, "2026-01-04"] });
  assert.deepEqual(plain(got.days), { last: "2026-01-05", streak: 4 });
  /* a bare boxes map (an older save) is read as boxes; a streak without a day resets */
  assert.deepEqual(plain(L.srs.read({ a: [1, "2026-01-01"] }).boxes), { a: [1, "2026-01-01"] });
  assert.deepEqual(plain(L.srs.read({ days: { last: "junk", streak: 9 } }).days), { last: "", streak: 0 });
  assert.deepEqual(plain(L.srs.read(null)), { boxes: {}, days: { last: "", streak: 0 } });
});

test("srs: dueList asks the started keys oldest first, then the new ones in course order, at most 8 a day", () => {
  const boxes = { a: [1, "2026-03-01"], b: [3, "2026-02-20"], c: [2, "2026-04-01"], d: [0, "2026-03-05"] };
  const got = L.srs.dueList(boxes, "2026-03-05", ["d", "e", "f", "a", "b", "c"], 0, 2);
  assert.deepEqual(plain(got.due), ["b", "a"], "oldest due day first, the future one waits");
  assert.deepEqual(plain(got.fresh), ["d", "e"], "box 0 and never seen count as new, in course order, capped");
  assert.deepEqual(plain(L.srs.dueList(boxes, "2026-03-05", ["d", "e"], 2, 2).fresh), [], "two answered today leave none");
  assert.deepEqual(plain(L.srs.dueList({}, "2026-03-05", ["a", "b"], 0).fresh), ["a", "b"], "8 a day by default");
  const many = Array.from({ length: 12 }, (_, i) => "x" + i);
  assert.equal(L.srs.dueList({}, "2026-03-05", many, 0).fresh.length, 8);
  assert.deepEqual(plain(L.srs.dueList({}, "2026-03-05", ["a", "a", "b"], 0, 3).fresh), ["a", "b"], "a repeated id never appears twice");
  assert.deepEqual(plain(L.srs.dueList(boxes, "", ["d"], 0, 3).due), [], "no day, nothing is due");
});

test("srs: a right answer moves one box on and waits its box's days, a miss goes back to the first", () => {
  assert.deepEqual(plain(L.srs.applyAnswer(null, true, "2026-03-05")), [1, "2026-03-06"]);
  assert.deepEqual(plain(L.srs.applyAnswer([1, "2026-03-05"], true, "2026-03-05")), [2, "2026-03-07"]);
  assert.deepEqual(plain(L.srs.applyAnswer([4, "2026-03-05"], true, "2026-03-05")), [5, "2026-03-21"], "box 5 waits 16 days");
  assert.deepEqual(plain(L.srs.applyAnswer([5, "2026-03-05"], true, "2026-03-05")), [5, "2026-03-21"], "and stays there");
  assert.deepEqual(plain(L.srs.applyAnswer([5, "2026-03-05"], false, "2026-03-05")), [1, "2026-03-06"]);
  assert.deepEqual(plain(L.srs.applyAnswer("junk", true, "2026-03-05")), [1, "2026-03-06"]);
});

test("srs: the streak continues yesterday, stays on the same day and starts over after a missed day", () => {
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-04", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 4 });
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-05", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 3 });
  assert.deepEqual(plain(L.srs.streakAfter({ last: "2026-03-02", streak: 3 }, "2026-03-05")), { last: "2026-03-05", streak: 1 });
  assert.deepEqual(plain(L.srs.streakAfter(null, "2026-03-05")), { last: "2026-03-05", streak: 1 });
  assert.equal(L.srs.liveStreak({ last: "2026-03-05", streak: 3 }, "2026-03-05"), 3);
  assert.equal(L.srs.liveStreak({ last: "2026-03-04", streak: 3 }, "2026-03-05"), 3, "yesterday's run is still alive today");
  assert.equal(L.srs.liveStreak({ last: "2026-03-03", streak: 3 }, "2026-03-05"), 0, "a missed day ends it");
  assert.equal(L.srs.liveStreak({ last: "", streak: 3 }, "2026-03-05"), 0);
});

/* ---------- progress ---------- */

test("progress: next offers the first lesson not done, and only it or a done one opens", () => {
  const order = ["u4-1", "u4-2", "u4-3", "u4-4"];
  assert.equal(L.progress.next(order, []), "u4-1");
  assert.equal(L.progress.next(order, ["u4-1"]), "u4-2");
  assert.equal(L.progress.next(order, order), "", "every lesson done offers none");
  assert.equal(L.progress.open(order, ["u4-1"], "u4-1"), true, "a done lesson opens again");
  assert.equal(L.progress.open(order, ["u4-1"], "u4-2"), true);
  assert.equal(L.progress.open(order, ["u4-1"], "u4-3"), false);
  assert.equal(L.progress.open(order, [], "nope"), false);
  assert.equal(L.progress.GOAL, 1);
  assert.equal(L.progress.LOG, 14);
});

test("progress: a finished lesson is marked once, counts today's goal and logs the day", () => {
  let p = L.progress.readProgress({});
  p = L.progress.finishLesson(p, "u4-1", "2026-03-01");
  assert.deepEqual(plain(p), { les: ["u4-1"], goal: { day: "2026-03-01", n: 1 }, log: ["2026-03-01"] });
  p = L.progress.finishLesson(p, "u4-1", "2026-03-01");
  assert.deepEqual(plain(p.les), ["u4-1"], "a lesson taken again is not added twice");
  assert.equal(p.goal.n, 2, "but it counts for today's goal");
  assert.equal(L.progress.goalToday(p.goal, "2026-03-02"), 0, "the goal starts over the next day");
  p = L.progress.finishLesson(p, "u4-2", "2026-03-02");
  assert.deepEqual(plain(p.log), ["2026-03-01", "2026-03-02"]);
  assert.deepEqual(plain(L.progress.week(p.log, "2026-03-02")), [false, false, false, false, false, true, true]);
  /* the log keeps 14 days, newest last, without repeats */
  let log = [];
  for (let i = 0; i < 20; i++) log = L.progress.logDay(log, L.srs.addDays("2026-01-01", i));
  assert.equal(log.length, 14);
  assert.equal(log[13], L.srs.addDays("2026-01-01", 19));
  assert.equal(L.progress.logDay(log, log[13]).length, 14, "the same day twice is one day");
});

test("progress: readProgress drops junk and keeps the last 14 logged days", () => {
  const log = Array.from({ length: 20 }, (_, i) => L.srs.addDays("2026-01-01", i));
  const got = L.progress.readProgress({
    les: ["u4-2", "u4-1", "u4-1", 7, "", null],
    goal: { day: "2026-03-01", n: 2 },
    log: log.concat(["junk", 4])
  });
  assert.deepEqual(plain(got.les), ["u4-1", "u4-2"]);
  assert.deepEqual(plain(got.goal), { day: "2026-03-01", n: 2 });
  assert.equal(got.log.length, 14);
  assert.deepEqual(plain(L.progress.readProgress({ goal: { day: "bad", n: -1 }, log: "no", les: "no" })), { les: [], goal: { day: "", n: 0 }, log: [] });
});

/* ---------- ex ---------- */

test("ex: a seeded rng repeats exactly, and shuffle only reorders", () => {
  const a = L.ex.rng(42), b = L.ex.rng(42), c = L.ex.rng(43);
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [c(), c(), c()]);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
  const list = ["a", "b", "c", "d", "e"];
  const one = L.ex.shuffle(list.slice(), L.ex.rng(7)), two = L.ex.shuffle(list.slice(), L.ex.rng(7));
  assert.deepEqual(one, two, "the same seed gives the same order");
  assert.deepEqual(one.slice().sort(), list.slice().sort(), "nothing is added or lost");
});

test("ex: a type is registered, made and checked, and an unknown type is loud", () => {
  L.ex.register("test-pick", {
    scored: true,
    make: (ctx, target) => ({ type: "test-pick", target, options: [target, target + "x"], answer: 0 }),
    check: (ex, i) => ({ ok: i === ex.answer, answer: ex.options[ex.answer] })
  });
  L.ex.register("test-intro", { scored: false, make: (ctx, t) => ({ type: "test-intro", t }), check: () => ({ ok: true, answer: "" }) });
  const ex = L.ex.make("test-pick", {}, "a");
  assert.equal(L.ex.check(ex, 0).ok, true);
  assert.equal(L.ex.check(ex, 1).ok, false);
  assert.equal(L.ex.check(ex, 1).answer, "a");
  assert.equal(L.ex.scored(ex), true);
  assert.equal(L.ex.scored(L.ex.make("test-intro", {}, 1)), false);
  assert.throws(() => L.ex.make("nope", {}, 1), /no type "nope"/);
  assert.throws(() => L.ex.check({ type: "nope" }, 1), /no type "nope"/);
  assert.throws(() => L.ex.register("", {}), /type name/);
  assert.throws(() => L.ex.register("bad", { make() {} }), /needs make and check/);
  assert.equal(L.ex.scored({ type: "nope" }), false, "an unknown type is simply not scored");
});

/* ---------- wrap ---------- */

const ui = surface(331, 359).ui;
const JOINED = (lines, sep = " ") => arr(lines).join(sep);
const LINES = (lines) => arr(lines);

test("wrap: English breaks at spaces, a long word breaks by letters, Chinese by character", () => {
  const one = "hi there";
  assert.deepEqual(LINES(ui.wrap(one, 1000)), [one], "one line when it fits");
  const w = ui.measure("hello world", 1) - 10;
  const two = LINES(ui.wrap("hello world again", w));
  assert.ok(two.length >= 2);
  assert.equal(JOINED(two), "hello world again", "no word is lost or split");
  assert.ok(two.every((l) => ui.measure(l, 1) <= w));
  const long = LINES(ui.wrap("abcdefghijkl", ui.measure("abc", 1)));
  assert.ok(long.length >= 3, JSON.stringify(long));
  assert.equal(long.join(""), "abcdefghijkl");
  assert.deepEqual(LINES(ui.wrap("咖啡店点单", ui.measure("咖啡", 1))), ["咖啡", "店点", "单"]);
  assert.deepEqual(LINES(ui.wrap("", 100)), []);
  assert.deepEqual(LINES(ui.wrap("a\nb", 100)), ["a", "b"], "a newline starts a line");
});

test("wrap: a closing mark never starts a line", () => {
  const text = "你好，世界。今天天气很好，我们去公园散步吧。";
  for (const w of [ui.measure("你好，", 1), ui.measure("你好，世", 1), ui.measure("你好，世界。今", 1)]) {
    const lines = LINES(ui.wrap(text, w));
    assert.equal(lines.join(""), text, "nothing lost");
    lines.slice(1).forEach((l) => assert.doesNotMatch(l[0], /[，。！？]/, JSON.stringify(lines)));
    /* and the same for a sentence with a long Latin word in it */
    const mixed = LINES(ui.wrap("I want a cappuccino，please.", w));
    assert.equal(mixed.join(" ").replace(/ /g, ""), "Iwantacappuccino，please.");
    mixed.slice(1).forEach((l) => assert.doesNotMatch(l[0], /[，。！？]/, JSON.stringify(mixed)));
  }
});

/* ---------- the screens ---------- */

/* every target must be wholly on the screen: a tap and the d-pad reach the same box */
function checkTargets(name, s, got) {
  assert.ok(Array.isArray(got) && got.length > 0, name + ": targets");
  for (const t of got) {
    assert.equal(typeof t.id, "string", name + ": an id");
    for (const k of ["x", "y", "w", "h"]) assert.equal(typeof t.r[k], "number", name + " " + t.id + ": " + k);
    assert.ok(t.r.x >= 0 && t.r.y >= 0 && t.r.x + t.r.w <= s.ui.W && t.r.y + t.r.h <= s.ui.H,
      name + ": " + t.id + " is off the " + s.ui.W + "x" + s.ui.H + " screen: " + JSON.stringify(t.r));
    assert.ok(t.r.w > 0 && t.r.h > 0, name + ": " + t.id + " is empty");
  }
  assert.ok(s.palette().every((c) => FOUR.includes(c)), name + ": the four tones only: " + s.palette().join(" "));
}
const ids = (list) => Array.from(list).map((t) => t.id).sort();

function screen(size, name, fn) {
  const s = surface(size[0], size[1]);
  const got = fn(s.ui, s.L);
  s.ui.present();
  checkTargets(name + " " + s.ui.W + "x" + s.ui.H, s, got);
  return { s, got };
}
const SIZES = [[331, 359], [334, 722], [390, 844]];

const MODELS = {
  intro: () => ({ ex: { big: "medium", small: "中杯" }, total: 8, done: 2 }),
  pick: () => ({ ex: { ask: "askMeaning", big: "Hi, what can I get you?", options: [{ text: "你好" }, { text: "谢谢" }, { text: "再见" }, { text: "多少钱" }], answer: 0 }, total: 8, done: 2 }),
  match: () => ({ ex: { left: [{ text: "latte", key: 0 }, { text: "card", key: 1 }, { text: "tip", key: 2 }, { text: "check", key: 3 }],
    right: [{ text: "拿铁", key: 0 }, { text: "卡", key: 1 }, { text: "小费", key: 2 }, { text: "账单", key: 3 }] }, total: 8, done: 2 }),
  build: () => ({ ex: { tiles: ["Can", "I", "get", "a", "latte", "please"], seq: ["Can", "I", "get", "a", "latte", "please"], zh: "请给我一杯拿铁", en: "A latte, please" }, placed: [], total: 8, done: 2 }),
  buildPlaced: () => ({ ex: { tiles: ["Can", "I", "get", "a", "latte", "please"], seq: ["Can", "I", "get", "a", "latte", "please"], zh: "请给我一杯拿铁", en: "A latte, please" }, placed: [0, 1, 2, 3], total: 8, done: 2 }),
  done: () => ({ end: { title: "GOOD", sub: "4 phrases", stats: [["A", "1"], ["B", "2"], ["C", "3"]], week: [true, false, true, true, false, true, true], weekLabels: ["M", "T", "W", "T", "F", "S", "S"], goal: "goal" } }),
  scene: () => ({ pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?", zh: "你好，想要点什么？" }, voice: true, total: 8, done: 2 }),
  sceneChoices: () => ({ pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?", zh: "你好" }, voice: true,
    choices: [{ text: "Can I get a medium latte, please?" }, { text: "I want big cold coffee." }, { text: "Hello." }], total: 8, done: 2 }),
  reply: () => ({ line: { name: "Clerk", en: "For here or to go?", zh: "在这儿吃还是带走？" },
    choices: [{ text: "For here, please." }, { text: "To go, please." }, { text: "Yes." }], voice: true, total: 8, done: 2 }),
  fill: () => ({ parts: ["Can I get a ", null, " latte, please?"], tiles: ["medium", "large", "small", "iced"], filled: [], ask: "Which word?", total: 8, done: 2 }),
  fillFilled: () => ({ parts: ["Can I get a ", null, " latte, please?"], tiles: ["medium", "large", "small", "iced"], filled: [0], total: 8, done: 2 })
};
const VIEWS = {
  intro: ["anywhere", "quit", "hear", "next"],
  pick: ["quit", "opt0", "opt1", "opt2", "opt3"],
  match: ["quit", "L0", "L1", "L2", "L3", "R0", "R1", "R2", "R3"],
  build: ["quit", "tile0", "tile1", "tile2", "tile3", "tile4", "tile5"],
  buildPlaced: ["quit", "slot0", "slot1", "slot2", "slot3", "tile4", "tile5", "check"],
  done: ["anywhere", "next"],
  scene: ["anywhere", "quit", "next", "hear"],
  sceneChoices: ["quit", "hear", "opt0", "opt1", "opt2"],
  reply: ["quit", "hear", "opt0", "opt1", "opt2"],
  fill: ["quit", "gap0", "tile0", "tile1", "tile2", "tile3"],
  fillFilled: ["quit", "gap0", "tile1", "tile2", "tile3", "check"]
};

const CASES = [
  ["intro", "intro", "intro"], ["pick", "pick", "pick"], ["match", "match", "match"],
  ["build", "build", "build"], ["build placed", "build", "buildPlaced"], ["done", "done", "done"],
  ["scene", "scene", "scene"], ["scene choices", "scene", "sceneChoices"], ["reply", "reply", "reply"],
  ["fill", "fill", "fill"], ["fill filled", "fill", "fillFilled"]
];
for (const [name, view, model] of CASES) {
  test("view " + name + ": the expected targets, wholly on a short and a tall screen", () => {
    for (const size of SIZES) {
      const { got } = screen(size, name, (ui2, api) => api.views[view](ui2, MODELS[model](), T));
      assert.deepEqual(ids(got), VIEWS[model].slice().sort(), name + " " + size.join("x"));
    }
  });
}

test("pick with long answers: one column of two-line keys, the keys' text not cut to one line", () => {
  const model = { ex: { ask: "askMeaning", big: "", options: [
    { text: "Here you go." }, { text: "Can I get a medium latte, please?" }, { text: "Can I pay by card?" }, { text: "For here or to go?" }
  ], answer: 1 }, total: 8, done: 2 };
  for (const size of SIZES) {
    const { s, got } = screen(size, "pick long", (ui2, api) => api.views.pick(ui2, model, T));
    assert.equal(got.length, 5, "the quit key and four answers");
    const opts = got.filter((t) => t.id.startsWith("opt"));
    assert.ok(opts.every((t) => t.r.x === opts[0].r.x && t.r.w === opts[0].r.w), "one column");
    for (let i = 1; i < opts.length; i++) assert.ok(opts[i].r.y >= opts[i - 1].r.y + opts[i - 1].r.h, "stacked, never overlapping");
    /* every answer's text fits in two lines inside its key: the second line is drawn */
    const long = opts[1];
    assert.ok(long.r.h >= 26, "a key tall enough for two lines");
    const inkRows = new Set();
    for (let y = long.r.y + 2; y < long.r.y + long.r.h - 2; y++) for (let x = long.r.x + 3; x < long.r.x + long.r.w - 3; x++) if (s.tone(x, y) === 0) inkRows.add(y);
    assert.ok(inkRows.size >= 8, "the wrapped text is drawn");
  }
});

test("scene: the picture is cropped from the middle, the speech box holds the name and the line", () => {
  for (const size of SIZES) {
    const { s, got } = screen(size, "scene", (ui2, api) => api.views.scene(ui2, MODELS.scene(), T));
    const box = got.find((t) => t.id === "next").r;
    assert.equal(s.tone(box.x + 2, box.y + 3), 0, "the name sits on an ink strip");
    assert.equal(s.tone(box.x + box.w - 4, box.y + box.h - 4), 3, "the lines sit on paper");
    /* the one dark row of the picture survives the middle crop (the picture is centred, so sample inside it) */
    const picX = Math.floor((s.ui.W - PIC.w) / 2) + 2;
    const dark = [];
    for (let y = 0; y < box.y - 1; y++) if (s.tone(picX, y) === 1) dark.push(y);
    assert.equal(dark.length, 1, "exactly the picture's mid row is dark: " + JSON.stringify(dark));
    assert.ok(dark[0] > 28, "under the top bar");
  }
});

test("scene with choices: the picture gives up the room, and the keys take the Chinese line's place", () => {
  const short = surface(331, 359);
  const without = short.L.views.scene(short.ui, MODELS.scene(), T);
  short.ui.present();
  const withKeys = surface(331, 359);
  const got = withKeys.L.views.scene(withKeys.ui, MODELS.sceneChoices(), T);
  withKeys.ui.present();
  const boxNo = without.find((t) => t.id === "next").r;
  const boxYes = got.find((t) => t.id === "hear").r;
  assert.ok(boxYes.y < boxNo.y, "the keys pushed the speech box up, so the picture is shorter");
  assert.equal(got.filter((t) => t.id.startsWith("opt")).length, 3);
  assert.ok(!got.some((t) => t.id === "next"), "a scene waiting for an answer has no tap-to-go-on");
  checkTargets("scene choices", withKeys, withKeys.L.views.scene(withKeys.ui, MODELS.sceneChoices(), T));
});

test("fill: two gaps are two blanks, and both are targets", () => {
  const s = surface(331, 359);
  const got = s.L.views.fill(s.ui, { parts: ["I want a ", null, " and an ", null, "."], tiles: ["tea", "coffee", "iced", "large"], filled: [null, null] }, T);
  s.ui.present();
  checkTargets("fill two gaps", s, got);
  assert.ok(got.some((t) => t.id === "gap0") && got.some((t) => t.id === "gap1"));
  const g0 = got.find((t) => t.id === "gap0").r, g1 = got.find((t) => t.id === "gap1").r;
  assert.ok(g1.y > g0.y || g1.x > g0.x, "the second blank follows the first");
});

test("fill: the gaps are the sentence's blanks and a placed tile fills one", () => {
  const s = surface(331, 359);
  const got = s.L.views.fill(s.ui, MODELS.fill(), T);
  s.ui.present();
  const gap = got.find((t) => t.id === "gap0").r;
  const filled = surface(331, 359);
  filled.L.views.fill(filled.ui, MODELS.fillFilled(), T);
  filled.ui.present();
  /* the blank is a ruled line: ink somewhere along its bottom, and the placed word above it */
  assert.equal(s.tone(gap.x, gap.y + 14), 0, "the rule");
  let ink = 0;
  for (let y = gap.y; y < gap.y + 13; y++) for (let x = gap.x; x < gap.x + gap.w - 4; x++) if (filled.tone(x, y) === 0) ink++;
  assert.ok(ink > 8, "the chosen word is drawn in the blank: " + ink);
});

test("the answer bar and the quit box take every target away while they show", () => {
  const pick = MODELS.pick();
  const s1 = surface(331, 359);
  const fb = s1.L.views.pick(s1.ui, Object.assign({}, pick, { phase: "fb", fb: { ok: true, title: "RIGHT", line: "yes" } }), T);
  s1.ui.present();
  assert.deepEqual(ids(fb), ["anywhere", "next"]);
  assert.equal(s1.tone(2, s1.ui.H - 52 - s1.ui.bottomGap() + 1), 0, "the bar's ink top line");
  assert.equal(s1.tone(2, s1.ui.H - 2), 3, "right is paper to the edge, like wrong");
  checkTargets("fb", s1, fb);
  const s2 = surface(331, 359);
  const dlg = s2.L.views.scene(s2.ui, Object.assign({}, MODELS.scene(), { dialog: true }), T);
  s2.ui.present();
  assert.deepEqual(ids(dlg), ["dlg0", "dlg1"]);
  checkTargets("dialog", s2, dlg);
});

test("path: the road scrolls, only a stone wholly on the road is a target, and the review key lights up", () => {
  const path = { tabs: [{ id: "t1", label: "UNIT 1", on: true }, { id: "t2", label: "UNIT 2", dot: true }], foot: "goal 0/1 · 3 days",
    review: { n: 2, label: "REVIEW" }, units: [
      { name: "UNIT 1", lessons: [{ n: 1, label: "1", state: "done" }, { n: 2, label: "2", state: "now" }, { n: 3, label: "3", state: "open" }, { n: 4, label: "4", state: "lock" }] },
      { name: "UNIT 2", lessons: [{ n: 5, label: "5", state: "lock" }] }
    ] };
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const first = s.L.views.path(s.ui, { path, scroll: 0, blink: true, total: 8, done: 2 }, T);
    s.ui.present();
    checkTargets("path", s, first.targets);
    for (const t of first.targets) {
      if (!t.id.startsWith("n")) continue;
      assert.ok(t.r.y >= 24 && t.r.y + t.r.h <= s.ui.H - 24, "a stone on the road: " + t.id);
    }
    assert.ok(first.targets.some((t) => t.id === "n2"), "the current stone");
    if (s.ui.H < 250) assert.ok(!first.targets.some((t) => t.id === "n5"), "a stone below the fold is not a target");
    /* scrolled to the bottom the last stone is reachable */
    const last = s.L.views.path(s.ui, { path, scroll: first.height - first.view, blink: false, total: 8, done: 2 }, T);
    s.ui.present();
    checkTargets("path scrolled", s, last.targets);
    assert.ok(last.targets.some((t) => t.id === "n5"), "the last stone when scrolled to");
    /* nothing due: the review key is drawn faint and is not a target */
    const none = s.L.views.path(s.ui, { path: Object.assign({}, path, { review: { n: 0, label: "REVIEW" } }), scroll: 0 }, T);
    assert.ok(!none.targets.some((t) => t.id === "review"));
    checkTargets("path no review", s, none.targets);
  }
});

test("path: the dotted road stays drawn while a finger scrolls by fractions of a pixel (0.1.1)", () => {
  const path = { tabs: [{ id: "t1", label: "UNIT 1", on: true }], foot: "", review: { n: 0, label: "REVIEW" }, units: [
    { name: "UNIT 1", lessons: [1, 2, 3, 4, 5, 6].map((n) => ({ n, label: String(n), state: n < 3 ? "done" : n === 3 ? "now" : "lock" })) }] };
  const s = surface(331, 359);
  /* the road's dots are the only dark pixels between the stones' columns; count dark pixels on the whole road band */
  const dark = (scroll) => {
    s.L.views.path(s.ui, { path, scroll, blink: false }, T);
    s.ui.present();
    let n = 0;
    for (let y = 30; y < s.ui.H - 30; y++) for (let x = 0; x < s.ui.W; x++) if (s.tone(x, y) === 1) n++;
    return n;
  };
  const whole = dark(10);
  for (const f of [10.25, 10.5, 10.75]) assert.ok(whole > 0 && dark(f) >= whole / 2, "road dots at scroll " + f + ": " + dark(f) + " vs " + whole);
});

test("pick with long answers draws its ask line above the card, as the grid does (0.2.0)", () => {
  const model = { ex: { ask: "askMeaning", big: "Can I get a latte?", options: [
    { text: "Can I get a medium latte, please?" }, { text: "Here you go." }, { text: "Can I pay by card?" }, { text: "For here or to go?" }
  ], answer: 0 }, total: 8, done: 2 };
  const s = surface(390, 844);
  const got = s.L.views.pick(s.ui, model, T);
  s.ui.present();
  const card = got.find((t) => t.id === "opt0").r;
  assert.ok(card.w > 0);
  /* the ask is DARK text in the 17 rows above the prompt card; nothing else there is DARK */
  const top = got.find((t) => t.id === "quit").r;
  let n = 0;
  for (let y = top.y + top.h; y < top.y + top.h + 40; y++) for (let x = 0; x < s.ui.W; x++) if (s.tone(x, y) === 1) n++;
  assert.ok(n > 20, "the ask line is drawn: " + n + " dark pixels");
});

test("wrap never gives a line wider than asked: the letter gaps around a space count (0.2.0)", () => {
  const s = surface(331, 359);
  const strs = ["Can I get a medium latte, please?", "Hi, I'm your server. Can I get you something to drink?",
    "你好，想要点什么？我能要一杯拿铁吗？", "Supercalifragilisticexpialidocious words", "One $4.50 latte and a 15% tip, thanks."];
  for (const k of [1, 2]) for (const str of strs) for (let w = 40; w <= 160; w += 7) {
    for (const line of s.ui.wrap(str, w, k)) {
      assert.ok(s.ui.measure(line, k) <= w, JSON.stringify(line) + " is " + s.ui.measure(line, k) + " px at width " + w + " scale " + k);
    }
  }
});

test("a bare model still draws: no picture, no line and no choices", () => {
  for (const size of SIZES) {
    for (const name of ["scene", "reply", "fill", "build", "pick", "match", "intro", "done"]) {
      const s = surface(size[0], size[1]);
      let got;
      assert.doesNotThrow(() => { got = s.L.views[name](s.ui, {}, T); }, name);
      s.ui.present();
      checkTargets(name + " bare", s, got);
    }
  }
});

test("ui.create takes its letters from LoTitle.fontData(), as the app's two blocks hand them in", () => {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary"), devicePixelRatio: 2 });
  ctx.window = ctx;
  vm.runInContext(readFileSync(join(ROOT, "sdk", "lo-title.js"), "utf8"), ctx, { filename: "sdk/lo-title.js" });
  ctx.LoTitle.font(FONT);
  vm.runInContext(SRC, ctx, { filename: "sdk/lo-learn.js" });
  const make = () => {
    const canvas = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 331, height: 359 }),
      getContext: () => ({ createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), putImageData() {} }) };
    return ctx.LoLearn.ui.create(canvas, {});
  };
  const fromTitle = make(), withFont = surface(331, 359).ui;
  fromTitle.fit();
  assert.ok(fromTitle.W > 0);
  assert.equal(fromTitle.measure("hello world", 1), withFont.measure("hello world", 1), "the same letters");
  assert.ok(fromTitle.measure("你", 1) > 8, "a real full-width advance, not the 6 px blank fallback");
});

/* ---------- the framework block ---------- */

/* the counter template with an empty lo-learn block in front of its script (and the title block that fonts it) */
function withLearn(t, title = true) {
  const dir = copyApp(t, "sdk/template", "my-app");
  const file = join(dir, "index.html");
  const extra = `<script data-lo-learn="0.1.0"></script>\n` + (title ? `<script data-lo-title="0.1.1"></script>\n` : "");
  writeFileSync(file, readFileSync(file, "utf8").replace("<script>", extra + "<script>"));
  return { dir, file };
}

test("an empty lo-learn block fails the checker; the tool fills it, and the app passes", (t) => {
  const { dir, file } = withLearn(t);
  assert.match(check(dir).out, /the lo-learn block is empty/);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /lo-learn \d+\.\d+\.\d+/);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-learn="${LIBL_VERSION}">\n${LIBL_MIN}</script>`));
  assert.ok(html.includes("<script data-lo-font=\"lopix12\">"), "the title block's font follows");
  assert.equal(build(html, dir), html, "idempotent");
  const c = check(dir);
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, new RegExp(`lo-learn ${LIBL_VERSION.replace(/\./g, "\\.")} verified`));
  assert.match(c.out, /lo-font verified \(\d+ glyphs\)/);
  /* the framework copy is never scanned as the app's own code, and its words are not in the font subset */
  assert.ok(!appText(html).includes("var LoLearn"), "appText drops the block");
  assert.ok(html.includes("）"), "the copy itself carries punctuation");
  assert.ok(!appText(html).includes("）"), "but the font subset is not built from it");
  /* an edited copy is rejected */
  writeFileSync(file, html.replace(LIBL_BLOCK, (m) => m.replace("</script>", "/* mine */\n</script>")));
  assert.match(check(dir).out, /the lo-learn copy differs from every released version/);
});

test("lo-learn without a lo-title block is filled, gets no font block, and the checker fails it", (t) => {
  const { dir, file } = withLearn(t, false);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-learn="${LIBL_VERSION}">\n${LIBL_MIN}</script>`));
  assert.ok(!html.includes("data-lo-font"), "the letters come from lo-title");
  /* every letter would be blank without the font block, so this is an error, not advice */
  const c = check(dir);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /the lo-learn block needs a data-lo-title block for its font/);
});

test("lo-learn does not move the font block: it still follows the later of lo-game and lo-title", () => {
  const html = '<body>\n<script data-lo-learn="0.1.0"></script>\n<script data-lo-game="9.9.9"></script>\n'
    + '<script data-lo-title="9.9.9"></script>\n<script>var a = 1;</script>\n</body>';
  const out = build(html);
  assert.equal((out.match(/data-lo-font=/g) || []).length, 1);
  const fontAt = out.search(/<script data-lo-font="/);
  assert.ok(fontAt > out.search(/<script data-lo-title="/), "after lo-title");
  assert.ok(fontAt > out.search(/<script data-lo-game="/), "and after lo-game");
  assert.equal(build(out), out, "idempotent");
  /* an app that only asks for lo-learn is built too */
  assert.ok(build('<script data-lo-learn="0.1.0"></script>').includes(`data-lo-learn="${LIBL_VERSION}"`));
});


/* ---------- round 1 fixes ---------- */

test("pick: a long answer list keeps the prompt card and its speaker", () => {
  const model = { ex: { ask: "askMeaning", big: "Hi, what can I get you?", autoSay: true, answer: 0, options: [
    { text: "你好，想要点什么？" }, { text: "可以刷卡吗？" }, { text: "在这儿喝还是带走？" }] }, total: 8, done: 2, voice: true };
  const s = surface(331, 359);
  const got = s.L.views.pick(s.ui, model, T);
  s.ui.present();
  checkTargets("pick with a prompt", s, got);
  assert.deepEqual(ids(got), ["hear", "opt0", "opt1", "opt2", "quit"], "the speaker is still a target");
  const card = got.find((t) => t.id === "hear").r, first = got.find((t) => t.id === "opt0").r;
  assert.ok(card.h >= 26, "the card is drawn: " + card.h);
  assert.ok(card.y + card.h <= first.y, "the card stands above the answers");
  let ink = 0;
  for (let y = card.y + 3; y < card.y + card.h - 3; y++) for (let x = card.x + 3; x < card.x + card.w - 3; x++) if (s.tone(x, y) === 0) ink++;
  assert.ok(ink > 20, "the English line is painted in the card: " + ink);
});

test("scene and reply: a two-line answer keeps both lines at 165 x 179", () => {
  const scene = surface(331, 359);
  const got = scene.L.views.scene(scene.ui, { pic: PIC, line: { name: "Barista", en: "Hi, what can I get you?" }, voice: false,
    choices: [{ text: "Hello." }, { text: "Can I get a medium latte, please?" }, { text: "No, thanks." }] }, T);
  scene.ui.present();
  checkTargets("scene long answer", scene, got);
  const key = got.find((t) => t.id === "opt1").r;
  assert.ok(key.h >= 26, "two lines need 26 px: " + key.h);
  const rowInk = (y0, y1) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = key.x + 3; x < key.x + key.w - 3; x++) if (scene.tone(x, y) === 0) n++;
    return n;
  };
  assert.ok(rowInk(key.y, key.y + 13) > 4, "the first line is drawn");
  assert.ok(rowInk(key.y + 13, key.y + 26) > 4, "and the second");
  /* a one-line answer keeps its smaller key */
  const short = got.find((t) => t.id === "opt0").r;
  assert.ok(short.h < 26, "a one-line answer is not padded to two");

  const reply = surface(331, 359);
  const rg = reply.L.views.reply(reply.ui, { line: { name: "Clerk", en: "For here or to go?" }, choices: [
    { text: "Can I get a medium latte, please?" }, { text: "For here, please." }, { text: "To go, please." }] }, T);
  reply.ui.present();
  checkTargets("reply long answer", reply, rg);
  assert.ok(rg.find((t) => t.id === "opt0").r.h >= 26);
});

test("path: three tabs share the room right of the back key", () => {
  /* three tabs that can be tapped (the chosen one is drawn, not a target) */
  const p = { tabs: [{ id: "t1", label: "UNIT 1" }, { id: "t2", label: "UNIT 2" }, { id: "t3", label: "UNIT 3" }],
    foot: "", review: { n: 0, label: "REVIEW" }, units: [] };
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const got = s.L.views.path(s.ui, { path: p, scroll: 0 }, T).targets;
    s.ui.present();
    checkTargets("path 3 tabs " + size.join("x"), s, got);
    const tabs = got.filter((t) => /^t\d$/.test(t.id));
    assert.equal(tabs.length, 3);
    for (let i = 1; i < tabs.length; i++) assert.ok(tabs[i].r.x >= tabs[i - 1].r.x + tabs[i - 1].r.w - 1, "no overlap");
    assert.ok(tabs[2].r.x + tabs[2].r.w <= s.ui.W, "the third tab ends on the screen");
  }
});

test("pick: five and six short answers fit the grid", () => {
  const words = ["Yes", "No", "Maybe", "Later", "Never", "Always"];
  for (const n of [5, 6]) for (const size of SIZES) {
    const model = { ex: { ask: "askMeaning", big: "Hi", options: words.slice(0, n).map((t) => ({ text: t })), answer: 0 }, total: 8, done: 2 };
    const { got } = screen(size, "pick " + n, (ui2, api) => api.views.pick(ui2, model, T));
    const opts = got.filter((t) => /^opt\d$/.test(t.id));
    assert.equal(opts.length, n, n + " answers");
    if (n === 6) assert.ok(opts[4].r.y > opts[2].r.y, "three rows of two");
  }
});

test("match: six pairs and an uneven board stay on the screen", () => {
  const words = ["latte", "card", "tip", "check", "change", "receipt"];
  const side = (n, zh) => words.slice(0, n).map((t, i) => ({ text: zh ? "中文" + (i + 1) : t, key: i }));
  for (const size of SIZES) {
    const s = surface(size[0], size[1]);
    const got = s.L.views.match(s.ui, { ex: { left: side(6), right: side(6, true) } }, T);
    s.ui.present();
    checkTargets("match 6 " + size.join("x"), s, got);
    assert.equal(got.filter((t) => /^L\d$/.test(t.id)).length, 6);
    const uneven = { left: side(4), right: side(6, true) };
    const got2 = s.L.views.match(s.ui, { ex: uneven }, T);
    s.ui.present();
    checkTargets("match 4/6 " + size.join("x"), s, got2);
    const right = got2.filter((t) => /^R\d$/.test(t.id)).map((t) => t.r);
    assert.equal(right.length, 6, "the longer side sets the rows");
    assert.ok(right[5].y > right[0].y);
  }
});

test("fill: a long sentence keeps every gap, and a huge gapW is clamped", () => {
  const parts = ["I would like a ", null, " and also some ", null, " with my breakfast, thank you."];
  const tiles = ["tea", "coffee", "toast", "eggs"];
  const s = surface(331, 359);
  /* the case: with the default blank width this sentence truly needs three lines */
  const items = [];
  let gaps = 0;
  parts.forEach((part) => {
    if (part === null) { items.push({ gap: gaps++, w: 53 }); return; }
    s.ui.pieces(part).forEach((x) => items.push(x));
  });
  assert.ok(s.ui.layout(items, 159, 1).length >= 3, "the sentence wraps to three lines");
  for (const extra of [{}, { gapW: 300 }]) {
    const view = surface(331, 359);
    const got = view.L.views.fill(view.ui, Object.assign({ parts, tiles, filled: [null, null] }, extra), T);
    view.ui.present();
    checkTargets("fill long " + JSON.stringify(extra), view, got);
    const g0 = got.find((t) => t.id === "gap0"), g1 = got.find((t) => t.id === "gap1");
    assert.ok(g0 && g1, "both gaps are targets: " + JSON.stringify(extra));
    for (const g of [g0, g1]) {
      assert.ok(g.r.x >= 0 && g.r.x + g.r.w <= view.ui.W, "inside the width");
      assert.ok(g.r.y >= 0 && g.r.y + g.r.h <= view.ui.H, "inside the height");
    }
  }
});

test("srs: a started key the course no longer lists is still reviewed", () => {
  const got = L.srs.dueList({ a: [2, "2026-03-01"] }, "2026-03-05", ["b"], 0, 8);
  assert.deepEqual(plain(got.due), ["a"], "not in the course, still due");
  assert.deepEqual(plain(got.fresh), ["b"]);
  const tie = L.srs.dueList({ x: [1, "2026-03-01"], a: [1, "2026-03-01"], b: [1, "2026-03-01"], y: [1, "2026-03-01"] },
    "2026-03-05", ["a", "b"], 0, 8);
  assert.deepEqual(plain(tie.due), ["a", "b", "x", "y"], "listed ids in course order, then the rest by id");
  const older = L.srs.dueList({ a: [1, "2026-03-01"], z: [1, "2026-02-01"] }, "2026-03-05", ["a"], 0, 8);
  assert.deepEqual(plain(older.due), ["z", "a"], "the older due day comes first");
});

test("the bundler adds lo-learn's own characters to the font block", (t) => {
  /* the kit draws a space, an ellipsis and START from its own literals, and appText leaves its code out */
  const plainHtml = '<body><script data-lo-title="9.9.9"></script><script>var a = 1;</script></body>';
  const learnHtml = plainHtml.replace("<script>", '<script data-lo-learn="0.1.0"></script><script>');
  const glyphs = (fb) => JSON.parse(fb.match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/)[1]).glyphs;
  const before = fontBlock(plainHtml), after = fontBlock(learnHtml);
  assert.equal(glyphs(before)["…"], undefined, "no lo-learn, no ellipsis");
  assert.ok(glyphs(before).S, "the ASCII range is always there");
  const g = glyphs(after);
  for (const ch of "… START") assert.ok(g[ch], "the font block has " + JSON.stringify(ch));
  /* and a bundled app really carries it */
  const { dir, file } = withLearn(t);
  assert.equal(tool("bundle-app.mjs", dir).code, 0);
  const html = readFileSync(file, "utf8");
  assert.ok(fontBlock(html).includes('"…"'), "the bundled font block has the ellipsis");
  assert.ok(html.includes('"…"'), "so does the app");
});

test("wrap: a carriage return is a space, not a word", () => {
  assert.deepEqual(LINES(ui.wrap("hello\r\nworld", 1000)), ["hello", "world"]);
  assert.deepEqual(LINES(ui.wrap("a\rb", 1000)), ["a b"]);
});

test("srs: a day of the month that does not exist is junk", () => {
  const got = L.srs.read({ boxes: { a: [1, "2026-02-31"], b: [1, "2024-02-29"], c: [1, "2026-04-31"] } });
  assert.deepEqual(plain(got.boxes), { b: [1, "2024-02-29"] }, "only a real day survives");
  assert.equal(L.srs.addDays("2026-02-31", 1), "");
  assert.deepEqual(plain(L.srs.dueList({ a: [1, "2026-02-31"] }, "2026-03-01", ["a"], 0, 8).due), []);
});

test("path: a review with no label draws nothing there", () => {
  const s = surface(331, 359);
  const p = { tabs: [{ id: "t", label: "U", on: true }], foot: "", review: { n: 2 }, units: [] };
  const got = s.L.views.path(s.ui, { path: p, scroll: 0 }, T).targets;
  s.ui.present();
  checkTargets("path no review label", s, got);
  assert.ok(!got.some((t) => t.id === "review"), "nothing to press");
  let paper = 0;
  for (let y = s.ui.H - 22; y < s.ui.H - 2; y++) for (let x = s.ui.W - 40; x < s.ui.W - 3; x++) if (s.tone(x, y) === 3) paper++;
  assert.equal(paper, 0, "no paper key, and no 'undefined' drawn on the band");
});

test("build: nine word tiles fit at 165 x 179; a bank past the body drops its last rows", () => {
  const tiles = ["Can", "I", "get", "a", "medium", "latte"];
  const s = surface(331, 359);
  const got = s.L.views.build(s.ui, { ex: { tiles, seq: tiles, zh: "请给我一杯中杯拿铁" }, placed: [] }, T);
  s.ui.present();
  checkTargets("build six", s, got);
  assert.equal(got.filter((t) => /^tile\d$/.test(t.id)).length, 6, "every tile is reachable");
  /* nine short tiles still fit; eleven are three rows of tiles under three rows of slots, and the last row
     of the bank falls past the body, so those tiles are drawn but are not targets */
  const nine = tiles.concat(["please", "now", "hot"]);
  const s9 = surface(331, 359);
  const got9 = s9.L.views.build(s9.ui, { ex: { tiles: nine, seq: nine }, placed: [] }, T);
  s9.ui.present();
  checkTargets("build nine", s9, got9);
  assert.equal(got9.filter((t) => /^tile\d$/.test(t.id)).length, 9, "nine tiles are reachable");
  const many = nine.concat(["and", "cold"]);
  const s2 = surface(331, 359);
  const got2 = s2.L.views.build(s2.ui, { ex: { tiles: many, seq: many }, placed: [] }, T);
  s2.ui.present();
  checkTargets("build eleven", s2, got2);
  assert.ok(got2.filter((t) => /^tile\d$/.test(t.id)).length < many.length, "the rows past the body are not targets");
});

/* ---------- 0.2.0: the kana 2.1 screen fixes ---------- */

/* a document whose scratch canvas types a one-bit checkerboard: enough to tell a line typed at the device's
   resolution from dots blown up by whole LCD pixels, without a browser. It keeps every font it was asked for. */
function fineDoc() {
  const doc = { fonts: [] };
  doc.createElement = function () {
    let w = 8, h = 8, px = new Uint8ClampedArray(w * h * 4);
    const ctx = {
      font: "10px sans-serif", textAlign: "left", textBaseline: "alphabetic", fillStyle: "#000",
      clearRect() { px.fill(0); },
      measureText(s) {
        const m = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
        return { width: String(s).length * (m ? Number(m[1]) : 10) * 0.6 };
      },
      fillText(s, cx, cy) {
        doc.fonts.push(ctx.font);
        const m = /(\d+(?:\.\d+)?)px/.exec(ctx.font), size = m ? Number(m[1]) : 10;
        const tw = Math.min(w, String(s).length * size * 0.6);
        const x0 = Math.max(0, Math.floor(cx - tw / 2)), x1 = Math.min(w, Math.ceil(cx + tw / 2));
        const y0 = Math.max(0, Math.floor(cy - size * 0.4)), y1 = Math.min(h, Math.ceil(cy + size * 0.4));
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (((i + j) & 1) === 0) px[(j * w + i) * 4 + 3] = 255;
      },
      getImageData(ox, oy, a, b) {
        const out = new Uint8ClampedArray(a * b * 4);
        for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
          if (ox + i < w && oy + j < h) out[(j * a + i) * 4 + 3] = px[((oy + j) * w + ox + i) * 4 + 3];
        }
        return { data: out };
      }
    };
    return {
      get width() { return w; },
      set width(v) { w = v; px = new Uint8ClampedArray(w * h * 4); },
      get height() { return h; },
      set height(v) { h = v; px = new Uint8ClampedArray(w * h * 4); },
      getContext() { return ctx; }
    };
  };
  return doc;
}

test("0.2.0: every bottom key stands bottomGap() off the edge (4 at 165 x 179, 18 at 167 x 361 and 195 x 422)", () => {
  for (const [w, h, gap] of [[331, 359, 4], [334, 722, 18], [390, 844, 18]]) {
    const s = surface(w, h);
    assert.equal(s.ui.bottomGap(), gap);
    const cases = [
      ["intro", { ex: { big: "hi", small: "中" }, total: 4, done: 1 }, "next"],
      ["done", { end: { title: "GOOD", stats: [], week: [], weekLabels: [] } }, "next"],
      ["fill", { parts: ["a ", null], tiles: ["b"], filled: [0] }, "check"],
      ["build", { ex: { tiles: ["a"], seq: ["a"] }, placed: [0] }, "check"]
    ];
    for (const [view, model, id] of cases) {
      const got = s.L.views[view](s.ui, model, T);
      s.ui.present();
      const t = got.find((x) => x.id === id);
      assert.ok(t, view + " has " + id);
      assert.equal(t.r.h, 22);
      assert.equal(t.r.y, s.ui.H - gap - t.r.h, view + " " + id + " at " + s.ui.W + "x" + s.ui.H);
    }
    const fb = s.L.views.pick(s.ui, Object.assign({}, MODELS.pick(), { phase: "fb", fb: { ok: false, title: "NO" } }), T);
    s.ui.present();
    const key = fb.find((x) => x.id === "next");
    assert.equal(key.r.y, s.ui.H - gap - 22, "the bar's key");
    assert.equal(key.r.y + key.r.h, s.ui.H - gap);
    checkTargets("fb bottom key " + s.ui.W + "x" + s.ui.H, s, fb);
  }
});

test("0.2.0: a view with a continue key also returns 'anywhere' last, and a real key under a tap wins", () => {
  const s = surface(331, 359);
  for (const [view, model] of [["intro", MODELS.intro()], ["done", MODELS.done()], ["scene", MODELS.scene()]]) {
    const got = s.L.views[view](s.ui, model, T);
    s.ui.present();
    const last = got[got.length - 1];
    assert.equal(last.id, "anywhere", view + ": listed last");
    assert.deepEqual(plain(last.r), { x: 0, y: 0, w: s.ui.W, h: s.ui.H });
    assert.equal(last.skip, true, "the d-pad never lands on it");
    const key = got.find((t) => t.id === "next");
    assert.equal(got[s.L.ui.hit(got, { x: key.r.x + key.r.w / 2, y: key.r.y + key.r.h / 2 })].id, "next", view + ": the key wins where it is");
    assert.equal(got[s.L.ui.hit(got, { x: 0, y: 100 })].id, "anywhere", view + ": an empty part goes on");
    for (const dir of ["up", "down", "left", "right"]) {
      assert.notEqual(got[s.L.ui.nav(got, got.indexOf(key), dir)].id, "anywhere", view + " " + dir);
    }
  }
  /* the answer bar: the key is a target and "anywhere" is last */
  const fb = s.L.views.pick(s.ui, Object.assign({}, MODELS.pick(), { phase: "fb", fb: { ok: true, title: "OK" } }), T);
  s.ui.present();
  assert.equal(fb[fb.length - 1].id, "anywhere");
  assert.equal(fb[fb.length - 2].id, "next");
  const key = fb.find((t) => t.id === "next");
  assert.equal(fb[s.L.ui.hit(fb, { x: key.r.x + 4, y: key.r.y + 4 })].id, "next");
  assert.equal(fb[s.L.ui.hit(fb, { x: key.r.x + 4, y: key.r.y - 20 })].id, "anywhere");
  /* a view with no continue key has none */
  assert.ok(!s.L.views.match(s.ui, MODELS.match(), T).some((t) => t.id === "anywhere"));
  assert.ok(!s.L.views.scene(s.ui, MODELS.sceneChoices(), T).some((t) => t.id === "anywhere"), "a scene waiting for an answer has none");
});

test("0.2.0: pick offers 'noaudio' only on a listening question with no big text", () => {
  const listening = { ex: { ask: "askMeaning", big: "", autoSay: true, options: [{ text: "a" }, { text: "b" }, { text: "c" }, { text: "d" }], answer: 0 }, voice: true, total: 8, done: 2 };
  const TT = Object.assign({}, T, { noAudio: "NO AUDIO" });
  const s = surface(334, 722);
  const got = s.L.views.pick(s.ui, listening, TT);
  s.ui.present();
  checkTargets("pick noaudio", s, got);
  const nb = got.find((t) => t.id === "noaudio");
  assert.ok(nb, "the way out is there");
  const card = got.find((t) => t.id === "hear").r;
  assert.ok(nb.r.y > card.y && nb.r.y + nb.r.h <= card.y + card.h, "under the hear card");
  const none = [
    ["a big prompt", Object.assign({}, listening, { ex: Object.assign({}, listening.ex, { big: "Hello" }) })],
    ["no autoSay", Object.assign({}, listening, { ex: Object.assign({}, listening.ex, { autoSay: false }) })],
    ["no voice", Object.assign({}, listening, { voice: false })],
    ["the answer bar up", Object.assign({}, listening, { phase: "fb", fb: { ok: true, title: "OK" } })]
  ];
  for (const [why, m] of none) assert.ok(!s.L.views.pick(s.ui, m, TT).some((t) => t.id === "noaudio"), why);
  assert.ok(!s.L.views.pick(s.ui, listening, T).some((t) => t.id === "noaudio"), "an app with no noAudio word draws none");
  /* a card too short for the line under "tap to hear": eight answers at 165 x 179 leave 30 px */
  const eight = Object.assign({}, listening, { ex: Object.assign({}, listening.ex, {
    options: "abcdefgh".split("").map((t) => ({ text: t })) }) });
  const short = surface(331, 359);
  assert.ok(!short.L.views.pick(short.ui, eight, TT).some((t) => t.id === "noaudio"), "no room under the card at 165 x 179");
  const tall = surface(334, 722);
  assert.ok(tall.L.views.pick(tall.ui, eight, TT).some((t) => t.id === "noaudio"), "the tall screen has room");
});

test("0.2.0: after a check an option key is mid, a right one with a tick and a wrong one with a strike", () => {
  /* the tall screen, where the answer bar does not cover the second row of answers */
  const s = surface(334, 722);
  const model = { ex: { ask: "askMeaning", big: "Hi", options: [{ text: "A" }, { text: "B" }, { text: "C" }, { text: "D" }], answer: 0 },
    sel: 2, phase: "fb", fb: { ok: false, title: "NO", line: "x" }, total: 8, done: 2 };
  /* the bar takes the targets away, so the key boxes come from the same screen before the check */
  const rects = s.L.views.pick(s.ui, Object.assign({}, model, { phase: "ask", fb: undefined }), T);
  s.L.views.pick(s.ui, model, T);
  s.ui.present();
  const right = rects.find((t) => t.id === "opt0").r, wrong = rects.find((t) => t.id === "opt2").r, plain = rects.find((t) => t.id === "opt1").r;
  assert.equal(s.tone(right.x + 3, right.y + 4), 2, "right is a mid face");
  assert.equal(s.tone(wrong.x + 3, wrong.y + 4), 2, "wrong is a mid face");
  assert.equal(s.tone(plain.x + 3, plain.y + 4), 3, "an untouched key stays paper");
  let tick = 0;
  for (let y = right.y + 2; y < right.y + 14; y++) for (let x = right.x + right.w - 18; x < right.x + right.w - 2; x++) if (s.tone(x, y) === 0) tick++;
  assert.ok(tick >= 8, "a tick in the right key's corner: " + tick);
  const my = wrong.y + Math.floor((wrong.h - 2) / 2);
  let strike = 0;
  for (let x = wrong.x + 4; x < wrong.x + wrong.w - 4; x++) if (s.tone(x, my) === 0) strike++;
  assert.ok(strike > wrong.w / 2, "a strike line across the wrong key: " + strike);
  assert.equal(s.tone(wrong.x + wrong.w - 8, wrong.y + 6), 2, "no tick on the wrong key");
});

test("0.2.0: text at scale 2 is typed at the device's resolution; scale 1 asks for {fine: true}", () => {
  /* without a document (the Node tests' page) every letter is dots: whole LCD pixels */
  const dots = surface(331, 359);
  dots.ui.clear();
  dots.ui.text("HELLO", 30, 60, 0, 2);
  dots.ui.present();
  assert.ok(dots.devInk(30, 60, 130, 86) > 0, "the letters are drawn");
  assert.ok(dots.blocky(), "a dot matrix, every LCD pixel one block");
  const fine = surface(331, 359, 2, fineDoc());
  fine.ui.clear();
  fine.ui.text("HELLO", 30, 60, 0, 2);
  fine.ui.present();
  assert.ok(!fine.blocky(), "typed, so a stroke crosses the LCD's own pixels");
  const one = surface(331, 359, 2, fineDoc());
  one.ui.clear();
  one.ui.text("HELLO", 30, 60, 0, 1);
  one.ui.present();
  assert.ok(one.blocky(), "scale 1 is dots by default");
  const asked = surface(331, 359, 2, fineDoc());
  asked.ui.clear();
  asked.ui.text("HELLO", 30, 60, 0, 1, { fine: true });
  asked.ui.present();
  assert.ok(!asked.blocky(), "and fine when the call asks");
  /* the palette is still the four tones, fine text included */
  assert.ok(asked.palette().every((c) => FOUR.includes(c)), asked.palette().join(" "));
});

test("0.2.0: cover() hides only the part of a fine line under the box, and the rest stays fine", () => {
  const s = surface(331, 359, 2, fineDoc());
  s.ui.clear();
  s.ui.text("HELLO", 30, 60, 0, 2);
  s.ui.cover(100, 0, 65, 179);
  s.ui.present();
  assert.ok(s.devInk(0, 50, 100, 90) > 0, "the letters left of the box stay");
  assert.ok(!s.blocky(0, 50, 100, 90), "and they are still fine text, not dots");
  assert.equal(s.devInk(100, 0, 165, 179), 0, "the part under the box is gone");
  /* flatten() is the other way: the line goes back to dots, for the dimmed dialog */
  const f = surface(331, 359, 2, fineDoc());
  f.ui.clear();
  f.ui.text("HELLO", 30, 60, 0, 2);
  f.ui.flatten(0, 0, f.ui.W, f.ui.H);
  f.ui.present();
  assert.ok(f.blocky(), "the dialog's dim shows through the letters");
});

test("0.2.0: guard(ms) says whether a tap may count, 400 ms by default", () => {
  let t = 0;
  const ok = L.ui.guard(400, () => t);
  assert.equal(ok(), false, "the first instant");
  t = 399;
  assert.equal(ok(), false);
  t = 400;
  assert.equal(ok(), true);
  assert.equal(L.ui.guard(0)(), true, "no wait");
  assert.equal(L.ui.guard()(), false, "400 ms by default");
  assert.equal(L.ui.guard(0)(), true, "and the clock runs from the call");
});

test("0.2.0: a right two-line answer is INK on its MID face, as a one-line one is", () => {
  const s = surface(334, 722);
  const model = { ex: { ask: "askMeaning", big: "", options: [
    { text: "I would like a medium latte with oat milk, please." }, { text: "For here or to go?" }], answer: 0 },
    phase: "fb", fb: { ok: true, title: "OK" }, total: 8, done: 2 };
  /* the bar takes the targets away, so the key boxes come from the same screen before the check */
  const rects = s.L.views.pick(s.ui, Object.assign({}, model, { phase: "ask", fb: undefined }), T);
  s.L.views.pick(s.ui, model, T);
  s.ui.present();
  const key = rects.find((t) => t.id === "opt0").r;
  assert.ok(key.h >= 26, "two lines: " + key.h);
  assert.equal(s.tone(key.x + 3, key.y + 3), 2, "the face is MID");
  let ink = 0;
  for (let y = key.y + 2; y < key.y + key.h - 2; y++) for (let x = key.x + 6; x < key.x + key.w - 24; x++) if (s.tone(x, y) === 0) ink++;
  assert.ok(ink > 8, "the right answer's words are INK: " + ink);
});

test("0.2.0: pick's one-column branch draws noaudio too (165 x 179)", () => {
  const s = surface(331, 359);
  const model = { ex: { ask: "askMeaning", big: "", autoSay: true, options: [
    { text: "I would like a medium latte with oat milk, please." }, { text: "For here or to go?" }], answer: 0 },
    voice: true, total: 8, done: 2 };
  const TT = Object.assign({}, T, { noAudio: "NO AUDIO" });
  const got = s.L.views.pick(s.ui, model, TT);
  s.ui.present();
  checkTargets("pick long noaudio", s, got);
  const nb = got.find((t) => t.id === "noaudio");
  assert.ok(nb, "the way out is there");
  const card = got.find((t) => t.id === "hear").r;
  assert.ok(nb.r.y > card.y && nb.r.y + nb.r.h <= card.y + card.h, "inside the hear card");
  const wy = card.y + Math.floor((card.h - 13) / 2) - 7;
  assert.ok(nb.r.y >= wy + 13, "under the hear word, never over it");
  const opts = got.filter((t) => t.id.startsWith("opt"));
  assert.ok(opts.every((t) => t.r.y >= nb.r.y + nb.r.h), "the answers start under the card");
  let dark = 0;
  for (let x = nb.r.x + 6; x < nb.r.x + nb.r.w - 6; x++) if (s.tone(x, nb.r.y + 15) === 1) dark++;
  assert.ok(dark > nb.r.w / 2, "the word's rule is drawn: " + dark);
});

test("0.2.0: a listening card with no hearWord draws nothing where the word would be", () => {
  const s = surface(334, 722);
  const model = { ex: { ask: "askMeaning", big: "", autoSay: true, options: [{ text: "a" }, { text: "b" }, { text: "c" }, { text: "d" }], answer: 0 },
    voice: true, total: 8, done: 2 };
  const TT = { askMeaning: "MEANING", noAudio: "NO AUDIO" };
  const got = s.L.views.pick(s.ui, model, TT);
  s.ui.present();
  const card = got.find((t) => t.id === "hear").r;
  assert.ok(got.some((t) => t.id === "noaudio"), "the way out is drawn");
  const wy = card.y + Math.floor((card.h - 13) / 2) - 7;
  assert.equal(s.devInk(card.x + 10, wy, card.x + card.w - 26, wy + 13), 0, "no 'undefined' typed");
});

test("0.2.0: image() floors its place, as every direct buffer write does", () => {
  const s = surface(331, 359);
  s.ui.clear(3);
  const r = s.ui.image(10.9, 20.9, { w: 2, h: 2, px: new Uint8Array([0, 0, 0, 0]) });
  assert.deepEqual(plain(r), { x: 10, y: 20, w: 2, h: 2 });
  s.ui.present();
  assert.equal(s.tone(10, 20), 0);
  assert.equal(s.tone(11, 21), 0);
  assert.equal(s.tone(9, 20), 3, "nothing at round(10.9) = 11");
  assert.equal(s.tone(12, 20), 3);
});

test("0.2.0: a fine label does not paint over a key's tick in present()", () => {
  const r = { x: 10, y: 20, w: 92, h: 22 };
  const tick = (s) => {
    let n = 0;
    for (let y = r.y + 4; y < r.y + 12; y++) for (let x = r.x + r.w - 15; x < r.x + r.w - 5; x++) if (s.tone(x, y) === 0) n++;
    return n;
  };
  const bare = surface(331, 359, 2, fineDoc());
  bare.ui.clear();
  bare.ui.button(r, "", { right: true, scale: 2 });
  bare.ui.present();
  const labelled = surface(331, 359, 2, fineDoc());
  labelled.ui.clear();
  labelled.ui.button(r, "HELLO", { right: true, scale: 2 });
  labelled.ui.present();
  assert.ok(tick(bare) >= 8, "the tick is there: " + tick(bare));
  /* the label's ink reaches the tick's corner; cover() keeps it out of that box */
  for (let y = r.y + 4; y < r.y + 12; y++) for (let x = r.x + r.w - 15; x < r.x + r.w - 5; x++)
    assert.equal(labelled.tone(x, y), bare.tone(x, y), "the label does not paint the tick at " + x + "," + y);
});

test("0.2.0: fine text picks its face by the line's script, and a course may pass its own", () => {
  const d = fineDoc();
  const s = surface(331, 359, 2, d);
  const face = (str) => { s.ui.clear(); s.ui.text(str, 20, 40, 0, 2); s.ui.present(); return d.fonts[d.fonts.length - 1]; };
  assert.match(face("Hello"), /Helvetica Neue/, "Latin is not a Japanese face");
  assert.match(face("\u3042"), /Hiragino Sans/, "kana");
  assert.match(face("\u4f60\u597d"), /PingFang SC/, "Han");
  const own = fineDoc();
  const t = surface(331, 359, 2, own, { fineFonts: { latin: '"Courier New",monospace', kana: '"Kaku Gothic",serif', han: '"Song",serif' } });
  const ownFace = (str) => { t.ui.clear(); t.ui.text(str, 20, 40, 0, 2); t.ui.present(); return own.fonts[own.fonts.length - 1]; };
  assert.match(ownFace("Hello"), /Courier New/);
  assert.match(ownFace("\u3042"), /Kaku Gothic/);
  assert.match(ownFace("\u4f60\u597d"), /Song/);
});

test("0.2.0: a fine line is recorded on whole LCD pixels, as the dots are", () => {
  const a = surface(331, 359, 2, fineDoc());
  a.ui.clear();
  a.ui.text("HELLO", 30, 60, 0, 2);
  a.ui.present();
  const b = surface(331, 359, 2, fineDoc());
  b.ui.clear();
  b.ui.text("HELLO", 30, 60.7, 0, 2);
  b.ui.present();
  assert.equal(b.signature(), a.signature(), "a y of 60.7 lands where 60 does");
});

test("0.2.0: a tight key keeps a paper row between its label's cell and the rule, so a descender clears it", () => {
  for (const h of [18, 19, 20, 22, 26]) {      /* 18 is the least a 13-row cell and one paper row take */
    const r = { x: 10, y: 20, w: 92, h };
    const s = surface(331, 359);
    s.ui.clear();
    s.ui.button(r, "gy", {});
    s.ui.present();
    const fh = h - 2, ruleTop = r.y + fh - 1;
    /* the label is stamped as dots here (no document); its lowest ink row */
    let low = -1;
    for (let y = r.y + 1; y < ruleTop; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (s.tone(x, y) === 0) low = y;
    assert.ok(low >= 0, "the label is drawn at h " + h);
    assert.ok(low <= ruleTop - 2, "h " + h + ": the descender ends at " + low + ", the rule starts at " + ruleTop);
  }
});

test("0.2.0: six pairs on the smallest screen still get keys of 18 rows or more", () => {
  const side = (zh) => ["latte", "medium", "iced", "to go", "card", "tip"].map((t, i) => ({ text: zh ? "中文" + i : t, key: i }));
  const s = surface(331, 359);
  const got = s.L.views.match(s.ui, { ex: { left: side(), right: side(true) } }, T);
  for (const t of got.filter((x) => /^[LR]\d$/.test(x.id))) assert.ok(t.r.h >= 18, t.id + " is " + t.r.h + " rows");
});

test("0.2.0: match: a long phrase takes two lines, and a board taller than the screen scrolls", () => {
  const long = ["Can I get a receipt?", "Could I get the check, please?", "Is the tip included?", "Pay by card", "For here or to go?", "That's it"];
  const side = (zh) => long.map((t, i) => ({ text: zh ? "中文" + i : t, key: i }));
  const s = surface(331, 359);
  const got = s.L.views.match(s.ui, { ex: { left: side(), right: side(true) } }, T);
  s.ui.present();
  checkTargets("match long", s, got);
  assert.ok(got.scrollMax > 0, "six two-line rows do not fit 165 x 179: " + got.scrollMax);
  assert.ok(got.rows.some((r) => r.h >= 32), "a long phrase gets a two-line row");
  assert.equal(got[0].id, "quit", "the quit key stays first");
  const firstY = got.find((t) => t.id === "L0").r.y;
  const down = s.L.views.match(s.ui, { ex: { left: side(), right: side(true) }, scroll: got.scrollMax }, T);
  s.ui.present();
  checkTargets("match long scrolled", s, down);
  assert.ok(!down.some((t) => t.id === "L0") || down.find((t) => t.id === "L0").r.y < firstY, "the board moved up");
  assert.ok(down.some((t) => t.id === "L5"), "the last row is in view at the bottom");
  const short = s.L.views.match(s.ui, { ex: { left: [{ text: "tip" }, { text: "card" }], right: [{ text: "小费" }, { text: "卡" }] } }, T);
  assert.equal(short.scrollMax, 0, "a short board does not scroll");
});

test("0.2.0: build: a right sentence marks no word; a wrong one strikes only the words out of place", () => {
  const ex = { tiles: ["a", "latte", "Can", "I", "get"], seq: ["Can", "I", "get", "a", "latte"] };
  const marks = (placed, ok) => {
    const s = surface(331, 359), seen = [];
    const choice = s.ui.choice;
    s.ui.choice = (r, label, st) => { seen.push({ label, right: !!(st && st.right), wrong: !!(st && st.wrong) }); return choice(r, label, st); };
    s.L.views.build(s.ui, { ex, placed, phase: "fb", fb: { ok, title: "" }, total: 4, done: 1 }, T);
    return seen.slice(0, placed.length);
  };
  const right = marks([2, 3, 4, 0, 1], true);
  assert.deepEqual(right.map((m) => m.label), ["Can", "I", "get", "a", "latte"]);
  assert.ok(right.every((m) => !m.right && !m.wrong), "no tick or strike on a right sentence");
  const wrong = marks([2, 3, 0, 4, 1], false);
  assert.deepEqual(wrong.map((m) => m.wrong), [false, false, true, true, false], "only 'a' and 'get' are out of place");
});

test("0.2.0: the back icon is a '<', its arms meeting at the left", () => {
  const s = surface(331, 359);
  s.ui.clear();
  s.ui.icon("back", 20, 20, s.ui.INK);
  s.ui.present();
  const ink = (x, y) => s.tone(x, y) === 0;
  assert.ok(ink(26, 20) && ink(21, 25) && ink(26, 30), "top right, the point, bottom right");
  assert.ok(!ink(21, 20) && !ink(21, 30), "nothing at the left ends: not two slashes");
});

test("0.2.0: a fine line's descender stays inside its mask: the line is lifted, or made smaller when it cannot be", () => {
  for (const descK of [0.3, 0.9]) {
    const doc = fineDoc(), make = doc.createElement, calls = [];
    doc.createElement = function () {
      const cv = make(), ctx = cv.getContext();
      const measure = ctx.measureText, fill = ctx.fillText;
      const size = () => { const m = /(\d+(?:\.\d+)?)px/.exec(ctx.font); return m ? Number(m[1]) : 10; };
      ctx.measureText = (s) => Object.assign(measure(s), { actualBoundingBoxAscent: size() * 0.5, actualBoundingBoxDescent: size() * descK });
      ctx.fillText = (s, cx, cy) => { calls.push({ s, cy, size: size(), h: cv.height }); return fill(s, cx, cy); };
      return cv;
    };
    const s = surface(331, 359, 2, doc);
    s.ui.clear();
    s.ui.text("to go", 10, 20, s.ui.INK, 2);
    s.ui.present();
    const c = calls.find((x) => x.s === "to go");
    assert.ok(c, "the line was typed fine");
    assert.ok(c.cy + c.size * descK <= c.h - 1 + 1e-9, `descent ${descK}: the descender ends at ${c.cy + c.size * descK}, the mask is ${c.h} rows`);
    assert.ok(c.cy - c.size * 0.5 >= -1, `descent ${descK}: the top stays in too`);
  }
});

test("0.2.0: build keeps its Chinese prompt when seven tiles fill the smallest screen, and never shows the English", () => {
  const seq = ["Could", "I", "get", "the", "check,", "please?", "Thanks."];
  for (const lang of ["zh", "en"]) {
    const s = surface(331, 359), said = [];
    const text = s.ui.text;
    s.ui.text = (str, ...rest) => { said.push(String(str)); return text(str, ...rest); };
    const bigCard = [];
    const got = s.L.views.build(s.ui, { ex: { tiles: seq.slice().reverse(), seq, zh: "请给我账单，谢谢。", en: seq.join(" ") }, placed: [], total: 8, done: 2 }, Object.assign({}, T, { lang }));
    s.ui.present();
    checkTargets("build 7 " + lang, s, got);
    assert.ok(said.some((x) => x.indexOf("请给我账单") === 0), lang + ": the Chinese prompt is drawn: " + JSON.stringify(said.slice(0, 6)));
    assert.ok(!said.some((x) => x === seq.join(" ")), lang + ": the sentence to build is never shown");
  }
});

test("0.2.0: build's prompt card and bank stay put while words are placed", () => {
  /* 4-2's dessert line on the smallest screen: the card grew when the first word went in (owner, 2026-12-01) */
  const seq = ["Did", "you", "save", "room", "for", "dessert?"];
  const tiles = seq.slice().reverse();
  const at = (placed) => {
    const s = surface(331, 359);
    const got = s.L.views.build(s.ui, { ex: { tiles, seq, zh: "还吃得下甜点吗？" }, placed, total: 8, done: 2 }, T);
    const r = {};
    got.forEach((t) => { if (/^tile/.test(t.id)) r[t.id] = [t.r.x, t.r.y, t.r.w, t.r.h]; });
    return r;
  };
  const none = at([]), one = at([5]), three = at([5, 4, 3]);
  for (const id of Object.keys(three)) {
    assert.deepEqual(one[id], none[id], id + " moved after one word");
    assert.deepEqual(three[id], none[id], id + " moved after three words");
  }
});

test("0.2.0: the answer bar shows a long right answer whole, on rows of its own", () => {
  /* the bar's top is its 2-row ink rule across the whole width */
  const barTop = (s) => { for (let y = 0; y < s.ui.H; y++) { let all = true; for (let x = 0; x < s.ui.W && all; x++) if (s.tone(x, y) !== 0) all = false; if (all) return y; } return -1; };
  const bar = (line) => {
    const s = surface(331, 359);
    s.ui.clear();
    const key = s.ui.feedback(true, "Right!", line, "Continue", false);
    s.ui.present();
    return { key, top: barTop(s), s };
  };
  const short = bar("Yes."), long = bar("Did you save room for dessert tonight, my friend?");
  assert.deepEqual([long.key.y, long.key.h], [short.key.y, short.key.h], "the key stays where it was");
  assert.equal(short.top - long.top, 26, "two more rows for an answer that does not fit beside the title");
  /* ink of the answer on both extra rows, between the title row and the key */
  for (const row of [0, 1]) {
    let n = 0;
    for (let y = long.top + 19 + row * 13; y < long.top + 30 + row * 13; y++) for (let x = 0; x < long.s.ui.W; x++) if (long.s.tone(x, y) === 1) n++;
    assert.ok(n > 30, "row " + row + " has the answer's letters: " + n);
  }
});

test("0.2.0: match gives the long English word the room, so 'cheeseburger' is not broken", () => {
  const left = ["cheeseburger", "meal", "iced tea", "for here", "that's it"].map((t) => ({ text: t }));
  const right = ["芝士汉堡", "套餐", "冰红茶", "堂食", "就这些"].map((t) => ({ text: t }));
  const s = surface(331, 359), drawn = [];
  const choice = s.ui.choice;
  s.ui.choice = (r, label, st) => { drawn.push({ label, lines: st && st.lines }); return choice(r, label, st); };
  const got = s.L.views.match(s.ui, { ex: { left, right } }, T);
  s.ui.present();
  checkTargets("match burger", s, got);
  const burger = drawn.find((d) => d.label === "cheeseburger");
  assert.deepEqual(Array.from(burger.lines), ["cheeseburger"], "one line, whole");
});

test("ui.fling: a flick keeps the list going, slows it a quarter every 100 ms, and stops at an end, a touch or a crawl", () => {
  const f = L.ui.fling();
  /* a finger going up 60 px in 96 ms: the list scrolls on, downwards, at 0.625 px a ms */
  f.down(200, 0);
  for (let k = 1; k <= 6; k++) f.move(200 - 10 * k, 16 * k);
  const v = f.up(140, 96);
  assert.ok(Math.abs(v - 0.625) < 1e-9, "speed " + v);
  assert.equal(f.moving(), true);
  let pos = 100;
  pos = f.step(100, pos, 1000);
  assert.ok(pos > 100 && pos < 100 + 0.625 * 100 + 1e-9, "it moved on: " + pos);
  assert.ok(Math.abs(f.speed() / v - Math.pow(0.997, 64)) < 1e-9, "a long frame counts as 64 ms at most");
  let frames = 0;
  while (f.moving() && frames++ < 1000) pos = f.step(16, pos, 1000);
  assert.ok(frames < 200, "it comes to rest in about three seconds: " + frames + " frames");
  assert.ok(pos > 250 && pos < 400, "about v / -ln(0.997) further: " + pos);
  /* the end stops it */
  f.down(200, 0); f.move(100, 50); f.up(0, 100);
  assert.equal(f.step(16, 995, 1000), 1000);
  assert.equal(f.moving(), false, "the end of the list stops it");
  /* a touch stops it */
  f.down(200, 0); f.move(150, 50); f.up(100, 100);
  assert.equal(f.moving(), true);
  f.stop();
  assert.equal(f.moving(), false);
  /* a drag of a few ms (a test's synthetic events, a jump in the clock) or a slow one is no flick */
  f.down(200, 0); f.move(100, 1); assert.equal(f.up(0, 2), 0);
  f.down(200, 0); f.move(197, 50); assert.equal(f.up(195, 100), 0, "0.05 px a ms is a slow drag, under START: no flick");
  /* a wild finger is held to MAX */
  f.down(1000, 0); f.move(0, 30); assert.equal(f.up(-1000, 60), L.ui.FLING.MAX);
});

/* ---------- 0.3.0: a pure addition (opts.big and ex.look) ---------- */

/* the released 0.2.1 block (english-travel shipped it until lo-learn 0.4.0; kept in tests/fixtures as it was) is
   the reference the new code must draw exactly when no new option is set */
const OLD_SRC = readFileSync(join(ROOT, "tests", "fixtures", "lo-learn-0.2.1.js"), "utf8");
const OLD_BLOCK = [null, "0.2.1", OLD_SRC];
/* a view's return: the target list (or the path's object) with its extra fields, JSON-plain on both sides */
const flatResult = (got) => {
  if (!Array.isArray(got)) return plain(got);
  const out = {};
  got.forEach((t, i) => { out[i] = plain(t); });
  Object.keys(got).forEach((k) => { if (!/^\d+$/.test(k)) out[k] = plain(got[k]); });
  return out;
};

test("0.3.0: without opts.big and without ex.look every screen draws exactly what 0.2.1 drew", () => {
  assert.equal(sha(OLD_SRC), readJSON("sdk/lo-learn.versions.json")["0.2.1 min"], "the fixture is the released 0.2.1 block");
  assert.match(OLD_SRC, /lo-learn\.js 0\.2\.1/, "the block carries the 0.2.1 code");
  const longPick = () => ({ ex: { ask: "askMeaning", big: "", options: [
    { text: "Here you go." }, { text: "Can I get a medium latte, please?" }, { text: "Can I pay by card?" }, { text: "For here or to go?" }
  ], answer: 1 }, total: 8, done: 2 });
  const side = (zh) => ["latte", "medium", "iced", "to go", "card", "tip"].map((t, i) => ({ text: zh ? "中文" + i : t, key: i }));
  const sixPairs = () => ({ ex: { left: side(), right: side(true) }, total: 8, done: 2 });
  const pathM = () => ({ path: { tabs: [{ id: "t1", label: "UNIT 1", on: true }, { id: "t2", label: "UNIT 2", dot: true }],
    foot: "goal 0/1", review: { n: 2, label: "REVIEW" }, units: [
      { name: "UNIT 1", lessons: [{ n: 1, label: "1", state: "done" }, { n: 2, label: "2", state: "now" }, { n: 3, label: "3", state: "open" }, { n: 4, label: "4", state: "lock" }] },
      { name: "UNIT 2", lessons: [{ n: 5, label: "5", state: "lock" }] }] }, scroll: 0, blink: true, total: 8, done: 2 });
  const cases = [
    ["intro", "intro", MODELS.intro],
    ["pick", "pick", MODELS.pick],
    ["pick long answers", "pick", longPick],
    ["match", "match", MODELS.match],
    ["match six pairs", "match", sixPairs],
    ["build", "build", MODELS.build],
    ["build placed", "build", MODELS.buildPlaced],
    ["build without a meaning", "build", () => ({ ex: { tiles: ["Can", "I"], seq: ["Can", "I"] }, placed: [], total: 4, done: 1 })],
    ["build seven tiles", "build", () => ({ ex: { tiles: ["Thanks.", "please?", "check,", "the", "get", "I", "Could"],
      seq: ["Could", "I", "get", "the", "check,", "please?", "Thanks."], zh: "请给我账单，谢谢。" }, placed: [], total: 8, done: 2 })],
    ["fill", "fill", MODELS.fill],
    ["fill filled", "fill", MODELS.fillFilled],
    ["scene", "scene", MODELS.scene],
    ["scene choices", "scene", MODELS.sceneChoices],
    ["reply", "reply", MODELS.reply],
    ["done", "done", MODELS.done],
    ["path", "path", pathM],
    ["answer bar right", "pick", () => Object.assign({}, MODELS.pick(), { phase: "fb", fb: { ok: true, title: "RIGHT", line: "cappuccino" } })],
    ["answer bar wrong", "pick", () => Object.assign({}, MODELS.pick(), { sel: 2, phase: "fb", fb: { ok: false, title: "NO", line: "a longer answer line" } })],
    ["quit box", "scene", () => Object.assign({}, MODELS.scene(), { dialog: true })]
  ];
  for (const size of SIZES) for (const [name, view, model] of cases) {
    const where = name + " " + size.join("x");
    const old = surface(size[0], size[1], 2, undefined, undefined, OLD_SRC);
    const now = surface(size[0], size[1], 2, undefined, undefined, SRC);
    const a = old.L.views[view](old.ui, model(), T);
    old.ui.present();
    const b = now.L.views[view](now.ui, model(), T);
    now.ui.present();
    /* never assert.deepEqual on two pixel buffers: it walks every byte and hangs the run */
    assert.equal(Buffer.compare(Buffer.from(old.img().data.buffer), Buffer.from(now.img().data.buffer)), 0, where + ": the same pixels");
    assert.deepEqual(flatResult(a), flatResult(b), where + ": the same targets");
  }
});

/* a "width:base64" glyph in opts.big's format: rows of "#" and "." */
function packGlyph(w, h, rows) {
  const bits = new Uint8Array(w * h);
  rows.forEach((row, y) => Array.from(row).forEach((ch, x) => { if (ch === "#") bits[y * w + x] = 1; }));
  const bytes = Buffer.alloc(Math.ceil(w * h / 8));
  for (let i = 0; i < w * h; i++) if (bits[i]) bytes[i >> 3] |= 1 << (7 - (i & 7));
  return w + ":" + bytes.toString("base64");
}
const INK_ROWS = (w, h, yes) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (yes(y, x) ? "#" : ".")).join(""));
const BIG_FONT = { cell: 16, glyphs: {} };
[
  ["\u3042", 14], ["\u3044", 13], ["\u3046", 14], ["\u3048", 15], ["\u304a", 14], ["\u304b", 14]
].forEach(([ch, w]) => { BIG_FONT.glyphs[ch] = packGlyph(w, 16, INK_ROWS(w, 16, (y) => y >= 2 && y <= 13)); });

test("0.3.0 opts.big: a line holding a 16-dot letter is 16 high and its lopix12 letters drop 2 dots", () => {
  const s = surface(331, 359, 2, undefined, { big: BIG_FONT });
  assert.equal(s.ui.lineH("\u3042", 1), 16, "the big font's cell");
  assert.equal(s.ui.lineH("\u3042\u3044", 2), 32, "at scale 2");
  assert.equal(s.ui.lineH("a\u3042", 1), 16, "one big letter sets the whole line's height");
  assert.equal(s.ui.lineH("abc", 1), 13, "a line without one is lopix12's 13");
  assert.equal(s.ui.lineH("abc", 2), 26);
  assert.equal(ui.lineH("\u3042", 1), 13, "without opts.big no line is 16");
  assert.equal(s.ui.measure("\u3042", 1), 14, "the big letter's own advance, 14 + 1 - the letter gap");
  assert.equal(ui.measure("\u3042", 1), 12, "and without opts.big the shared font's own kana, 12 wide");
  assert.equal(s.ui.measure("a", 1), ui.measure("a", 1), "lopix12 letters measure as before");

  /* a 'a' drawn alone, and the same 'a' in a line with a big letter: the second sits 2 dots lower */
  const inkRows = (x0, x1) => {
    const rows = [];
    for (let y = 18; y < 42; y++) for (let x = x0; x < x1; x++) if (s.tone(x, y) === 0) { rows.push(y); break; }
    return rows;
  };
  const w = s.ui.measure("a", 1);
  s.ui.clear();
  s.ui.text("a", 20, 20, s.ui.INK, 1);
  s.ui.present();
  const alone = inkRows(20, 20 + w);
  s.ui.clear();
  s.ui.text("a\u3042", 20, 20, s.ui.INK, 1);
  s.ui.present();
  const mixed = inkRows(20, 20 + w);
  assert.ok(alone.length > 0, "the letter is drawn");
  assert.deepEqual(mixed.map((y) => y - 2), alone, "the lopix12 letter drops 2 dots in a 16-dot line");

  /* a line with a big letter is typed in the phone's font even at scale 1; without one it stays dots */
  const typed = fineDoc();
  const t = surface(331, 359, 2, typed, { big: BIG_FONT });
  t.ui.clear();
  t.ui.text("\u3042", 20, 40, t.ui.INK, 1);
  t.ui.present();
  assert.ok(typed.fonts.length > 0, "a 16-dot line is fine at scale 1");
  assert.ok(!t.blocky(), "so its strokes cross the LCD's own pixels");
  const dotty = fineDoc();
  const d = surface(331, 359, 2, dotty);
  d.ui.clear();
  d.ui.text("\u3042", 20, 40, d.ui.INK, 1);
  d.ui.present();
  assert.equal(dotty.fonts.length, 0, "without opts.big a scale-1 line stays dots");
  /* the palette is still the four tones */
  assert.ok(t.palette().every((c) => FOUR.includes(c)), t.palette().join(" "));
});

test("0.3.0 ex.look.keyScale2At: a one-line key goes to scale 2 at that row height, in match and in pick", () => {
  const four = () => ({ ex: { left: ["card", "tip", "cash", "bill"].map((t) => ({ text: t })),
    right: [{ text: "卡" }, { text: "小费" }, { text: "现金" }, { text: "账单" }] }, total: 8, done: 2 });
  const six = () => ({ ex: { ask: "askMeaning", options: ["Yes", "No", "Hi", "Ok", "Go", "Up"].map((t) => ({ text: t })), answer: 0 }, total: 8, done: 2 });
  const scales = (view, model, look, wh) => {
    const m = model();
    if (look) m.ex.look = look;
    const s = surface(wh[0], wh[1]), seen = [];
    const choice = s.ui.choice;
    s.ui.choice = (r, label, st) => { if (label) seen.push(st && st.scale); return choice(r, label, st); };
    s.L.views[view](s.ui, m, T);
    return seen;
  };
  /* 165 x 179: the match board's rows are 28 tall, under 0.2.1's 36 and at kana's 28 */
  assert.deepEqual(scales("match", four, null, [331, 359]), [1, 1, 1, 1, 1, 1, 1, 1], "0.2.1's threshold keeps them at scale 1");
  assert.deepEqual(scales("match", four, { keyScale2At: 28 }, [331, 359]), [2, 2, 2, 2, 2, 2, 2, 2], "kana's 28 takes them to 2");
  assert.deepEqual(scales("match", four, { keyScale2At: 40 }, [331, 359]), [1, 1, 1, 1, 1, 1, 1, 1], "a higher bar leaves them");
  /* a tall screen's 44 px rows are over both thresholds, so the option changes nothing there */
  assert.deepEqual(scales("match", four, null, [334, 722]), [2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(scales("match", four, { keyScale2At: 28 }, [334, 722]), [2, 2, 2, 2, 2, 2, 2, 2]);
  /* pick's grid: 165 x 195 gives its rows 32 px, between the two thresholds */
  const mid = [331, 390];
  assert.deepEqual(scales("pick", six, null, mid), [1, 1, 1, 1, 1, 1], "0.2.1's 36 keeps 32 px keys at 1");
  assert.deepEqual(scales("pick", six, { keyScale2At: 28 }, mid), [2, 2, 2, 2, 2, 2], "28 takes them to 2");
});

test("0.3.0 opts.big: a key whose text holds a big letter takes kana's quarter steps (1.25 at 28 rows)", () => {
  const KANA = (l) => l >= "\u3040";
  const at = (model, look) => { if (look) model.ex.look = look; return model; };
  const scales = (model, wh, opts) => {
    const s = surface(wh[0], wh[1], 2, undefined, opts), seen = [];
    const choice = s.ui.choice;
    s.ui.choice = (r, label, st) => { if (label) seen.push({ label, scale: st && st.scale }); return choice(r, label, st); };
    s.L.views.match(s.ui, model, T);
    return seen;
  };
  const byLabel = (list, pred) => list.filter((x) => pred(x.label)).map((x) => x.scale);
  const four = () => ({ ex: { left: ["\u3042", "\u3044", "\u3046", "\u3048"].map((t) => ({ text: t })),
    right: ["a", "i", "u", "e"].map((t) => ({ text: t })) }, total: 8, done: 2 });
  /* 165 x 179: the match rows are 28 tall; a 16-dot kana is (28 - 8) / 13.76 = 1.45, floored to a quarter: 1.25 */
  const big = scales(four(), [331, 359], { big: BIG_FONT });
  assert.deepEqual(byLabel(big, KANA), [1.25, 1.25, 1.25, 1.25], "the big labels at 1.25");
  assert.deepEqual(byLabel(big, (l) => !KANA(l)), [1, 1, 1, 1], "the romaji keep the 0.2.1 rule");
  /* with kana's 28 the romaji go to 2; the big labels keep their steps */
  const looked = scales(at(four(), { keyScale2At: 28 }), [331, 359], { big: BIG_FONT });
  assert.deepEqual(byLabel(looked, (l) => !KANA(l)), [2, 2, 2, 2], "keyScale2At still moves a lopix12 label");
  assert.deepEqual(byLabel(looked, KANA), [1.25, 1.25, 1.25, 1.25], "and the big ones keep their steps");
  /* a label that does not fit at 1.25 steps down to 1 */
  const long = { ex: { left: [{ text: "\u3042\u3042\u3042\u3042" }, { text: "\u3044" }, { text: "\u3046" }, { text: "\u3048" }],
    right: ["a", "i", "u", "e"].map((t) => ({ text: t })) }, total: 8, done: 2 };
  assert.equal(scales(long, [331, 359], { big: BIG_FONT })[0].scale, 1, "four kana are 73.75 at 1.25, over the key's 66");
  /* pick's grid takes the same steps: 167 x 195 gives its rows 32 px, so 1.5 */
  const six = { ex: { ask: "askMeaning", options: ["\u3042", "\u3044", "\u3046", "\u3048", "\u304a", "\u304b"].map((t) => ({ text: t })), answer: 0 }, total: 8, done: 2 };
  const pick = surface(331, 390, 2, undefined, { big: BIG_FONT }), picked = [];
  const pickChoice = pick.ui.choice;
  pick.ui.choice = (r, label, st) => { if (label) picked.push(st && st.scale); return pickChoice(r, label, st); };
  pick.L.views.pick(pick.ui, six, T);
  assert.deepEqual(picked, [1.5, 1.5, 1.5, 1.5, 1.5, 1.5], "32-row keys: 1.5");
  /* and only with opts.big: an 'あ' of lopix12 is 13 dots and keeps the plain rule */
  const plain = scales(at(four(), { keyScale2At: 28 }), [331, 359]);
  assert.deepEqual(byLabel(plain, KANA), [2, 2, 2, 2], "without a big font the threshold applies");
});

test("0.3.0 ex.look.buildTiles: every tile is one size from the line, at scale 2 on a tall screen", () => {
  const model = (look) => {
    const ex = { tiles: ["Can", "I", "get", "a", "latte"], seq: ["Can", "I", "get", "a", "latte"], zh: "请给我一杯拿铁" };
    if (look) ex.look = look;
    return { ex, placed: [], total: 8, done: 2 };
  };
  const draw = (wh, look) => {
    const s = surface(wh[0], wh[1]), seen = [];
    const choice = s.ui.choice;
    s.ui.choice = (r, label, st) => { if (label) seen.push({ label, scale: st && st.scale }); return choice(r, label, st); };
    const got = s.L.views.build(s.ui, model(look), T);
    s.ui.present();
    return { s, got, seen };
  };
  const tilesOf = (got) => got.filter((t) => /^tile\d$/.test(t.id));
  /* 165 x 179: 0.2.1 sizes each tile to its word and draws 21-row tiles; kana's are all 24 wide and 22 tall */
  const plainDraw = draw([331, 359]);
  const evenDraw = draw([331, 359], { buildTiles: true });
  assert.ok(new Set(tilesOf(plainDraw.got).map((t) => t.r.w)).size > 1, "0.2.1: a tile is as wide as its word");
  assert.deepEqual(Array.from(new Set(tilesOf(evenDraw.got).map((t) => t.r.w))), [24], "buildTiles: one width for every tile");
  assert.equal(tilesOf(plainDraw.got)[0].r.h, 21);
  assert.equal(tilesOf(evenDraw.got)[0].r.h, 22, "and the row is a dot taller");
  assert.ok(!plainDraw.seen.some((x) => x.scale === 2), "0.2.1 draws the labels at scale 1");
  /* 195 x 422: kana's rule takes the labels to scale 2 (H >= 280) */
  const tall = draw([390, 844], { buildTiles: true });
  assert.ok(tilesOf(tall.got).length === 5);
  assert.ok(tall.seen.some((x) => x.scale === 2), "buildTiles: scale 2 on a tall screen");
  assert.ok(!draw([390, 844]).seen.some((x) => x.scale === 2), "and only when the option is set");
});

test("0.3.0 ex.look.buildAsk: the line that asks for the sentence is drawn on a tall screen, above the card", () => {
  const model = (look) => {
    const ex = { tiles: ["Can", "I", "get", "a", "latte"], seq: ["Can", "I", "get", "a", "latte"], zh: "请给我一杯拿铁" };
    if (look) ex.look = look;
    return { ex, placed: [], total: 8, done: 2 };
  };
  const seen = (look, wh, TT) => {
    const s = surface(wh[0], wh[1]), said = [], cards = [];
    const center = s.ui.center, text = s.ui.text;
    s.ui.center = (str, x, w, y, t, k, o) => { said.push(String(str)); if (String(str).indexOf("请给我") === 0) cards.push(y); return center(str, x, w, y, t, k, o); };
    s.ui.text = (str, x, y, t, k, o) => { said.push(String(str)); return text(str, x, y, t, k, o); };
    const got = s.L.views.build(s.ui, model(look), TT);
    s.ui.present();
    return { said, cards, got, s };
  };
  const tall = [334, 722];      /* 167 x 361: H >= 220 */
  const plain = seen(null, tall, T);
  assert.ok(!plain.said.includes("BUILD"), "0.2.1 never asks on build");
  const asked = seen({ buildAsk: true }, tall, T);
  assert.ok(asked.said.includes("BUILD"), "T.askBuild above the card");
  assert.equal(asked.cards[0], plain.cards[0] + 17, "the card moves down by the line's 17 rows");
  /* the shortest screen has no room for it */
  const short = seen({ buildAsk: true }, [331, 359], T);
  assert.ok(!short.said.includes("BUILD"), "nothing on 165 x 179");
  /* a sequence (no zh) asks with T.askSeq */
  const seqModel = (look) => ({ ex: Object.assign({ look: look, seq: ["a", "b"], tiles: ["a", "b"] }), placed: [], total: 4, done: 1 });
  const seq = surface(tall[0], tall[1]), seqSaid = [];
  const seqText = seq.ui.text;
  seq.ui.text = (str, ...r) => { seqSaid.push(String(str)); return seqText(str, ...r); };
  seq.L.views.build(seq.ui, seqModel({ buildAsk: true }), T);
  assert.ok(seqSaid.includes("SEQ"), "T.askSeq for a sequence");
});

test("0.3.0 ex.look.buildLang: the prompt follows the UI's language and puts the romaji under it", () => {
  const model = (look) => {
    const ex = { tiles: ["Can", "I", "get", "a", "latte"], seq: ["Can", "I", "get", "a", "latte"],
      zh: "请给我一杯拿铁", en: "A latte, please", hint: "HINT", romaji: "ra-te" };
    if (look) ex.look = look;
    return { ex, placed: [], total: 8, done: 2 };
  };
  const said = (look, TT) => {
    const s = surface(331, 359), out = [];
    const center = s.ui.center, text = s.ui.text;
    s.ui.center = (str, ...r) => { out.push(String(str)); return center(str, ...r); };
    s.ui.text = (str, ...r) => { out.push(String(str)); return text(str, ...r); };
    s.L.views.build(s.ui, model(look), TT);
    return out;
  };
  const EN = Object.assign({}, T, { lang: "en" });
  const plain = said(null, EN);
  assert.ok(plain.includes("请给我一杯拿铁"), "0.2.1 asks in Chinese whatever the UI's language");
  assert.ok(plain.includes("HINT"), "and takes its small line from ex.hint");
  assert.ok(!plain.includes("A latte, please") && !plain.includes("ra-te"), "the English and the romaji never show");
  const kana = said({ buildLang: true }, EN);
  assert.ok(kana.includes("A latte, please"), "buildLang: the English meaning on an English UI");
  assert.ok(kana.includes("ra-te"), "with the romaji under it");
  assert.ok(!kana.includes("请给我一杯拿铁") && !kana.includes("HINT"));
  const zh = said({ buildLang: true }, T);
  assert.ok(zh.includes("请给我一杯拿铁") && zh.includes("ra-te"), "a Chinese UI gets the Chinese meaning and the romaji");
  assert.ok(!zh.includes("HINT"), "ex.hint is not read then");
  /* a word with no meaning shows its romaji alone */
  const bare = surface(331, 359);
  const bareModel = { ex: { tiles: ["a"], seq: ["a"], romaji: "a", look: { buildLang: true } }, placed: [], total: 4, done: 1 };
  const bareSaid = [];
  const bareCenter = bare.ui.center;
  bare.ui.center = (str, ...r) => { bareSaid.push(String(str)); return bareCenter(str, ...r); };
  bare.L.views.build(bare.ui, bareModel, T);
  assert.ok(bareSaid.includes("a"), "the romaji is the prompt when there is no meaning");
});

/* ---------- 0.4.0: leaving through the runtime (LoLearn.leave, m.noQuit) ---------- */

for (const [name, view, model] of CASES) {
  if (!VIEWS[model].includes("quit")) continue;
  test("0.4.0 view " + name + " with m.noQuit: no quit cross, the pips take the whole top row, the rest unchanged", () => {
    for (const size of SIZES) {
      const plainRun = screen(size, name, (ui2, api) => api.views[view](ui2, MODELS[model](), T));
      const noQuit = screen(size, name + " noQuit", (ui2, api) => api.views[view](ui2, Object.assign(MODELS[model](), { noQuit: true }), T));
      assert.deepEqual(ids(noQuit.got), VIEWS[model].filter((id) => id !== "quit").sort(), name + " " + size.join("x"));
      const rest = (got) => plain(got.filter((t) => t.id !== "quit"));
      assert.deepEqual(rest(noQuit.got), rest(plainRun.got), "every other target stays where it was");
    }
  });
}

test("0.4.0 leave(): tells the runtime only what changed, and says false where there is no PAD.guard", () => {
  const ctx = vm.createContext({ console, atob: (s) => Buffer.from(s, "base64").toString("binary") });
  ctx.window = ctx;
  vm.runInContext(SRC, ctx, { filename: "sdk/lo-learn.js" });
  assert.equal(ctx.LoLearn.leave.supported(), false, "no PAD: unsupported");
  assert.equal(ctx.LoLearn.leave(() => {}, "x"), false);
  ctx.PAD = { on() {}, off() {} };
  assert.equal(ctx.LoLearn.leave.supported(), false, "an older runtime: PAD without guard");
  const log = [], ons = [];
  ctx.PAD = {
    on: (t, f) => { log.push("on " + t); ons.push(f); },
    off: (t, f) => { log.push("off " + t); assert.equal(f, ons[0], "the same wrapper goes"); },
    guard: (g) => log.push("guard " + g)
  };
  const hits = [];
  assert.equal(ctx.LoLearn.leave(() => hits.push(1), "lost"), true);
  ctx.LoLearn.leave(() => hits.push(2), "lost");             /* nothing new: no message */
  ons[0]();                                                     /* the runtime's ◂ runs the latest back */
  ctx.LoLearn.leave(() => hits.push(3), null);
  ctx.LoLearn.leave(null, null);
  ctx.LoLearn.leave(null, null);
  assert.deepEqual(log, ["on back", "guard lost", "guard null", "off back"]);
  assert.deepEqual(hits, [2]);
});
