// 中年修炼手册 / MidLife (draft): the app in Node (tests/app-vm.mjs). It boots on every phone stage, every pixel it
// shows is one of the four tones, a whole day plays (fishing, a foot soak and prayer beads, each paying 心得 into the
// save), the night sums it up and the next morning's almanac starts day 2, tea, the thermos and quitting pay too,
// the family group takes replies and red envelopes, an event takes a slot, a full tier moves up after the night,
// and a save it cannot read is never written over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT, read, PHONE_STAGES } from "./helpers.mjs";
import { boot } from "./app-vm.mjs";
import { createRequire } from "node:module";
const LopdaRoster = createRequire(import.meta.url)(join(ROOT, "runtime/roster.js"));
// What the runtime hands midlife as PAD.roster (sdk/pad-shim.js), from the shared roster in the registry.
const ROSTER = LopdaRoster.forApp(JSON.parse(read("registry/roster.json")), "midlife");

const APP = join(ROOT, "registry/apps/midlife/index.html");
const TONES = new Set(["31,42,20", "74,90,50", "125,138,88", "163,173,126"]);
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };

function start(stage, lang = "zh", store = {}) {
  const on = { press: [], release: [] };
  const pad = {
    lang, spec: "lopda/1", roster: ROSTER,
    on(type, f) { (on[type] = on[type] || []).push(f); },
    off(type, f) { const a = on[type] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
    isDown() { return false; }, sfx() {}, exit() {}, guard() {}, setSchema() {}, ambience() {},
    load(k) { return Promise.resolve(store[k] != null ? JSON.parse(JSON.stringify(store[k])) : null); },
    save(k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    remove(k) { delete store[k]; }
  };
  let bad = 0, puts = 0;
  const app = boot(APP, {
    pad, seed: 3, stage,
    onPut(img) {
      puts++;
      const d = img.data;
      for (let i = 0; i < d.length; i += 4 * 7) if (!TONES.has(d[i] + "," + d[i + 1] + "," + d[i + 2])) bad++;
    }
  });
  /* the app seeds its dice from the clock; a fixed seed keeps the bots' runs the same every time */
  const ML0 = app.ctx.get("ML"); if (ML0) ML0.rnd = app.ctx.get("LoGame").rng(3);
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await settle(); } };
  const tap = async (b, after = 4) => { on.press.forEach((f) => f(b)); await run(2); on.release.forEach((f) => f(b)); await run(after); };
  const scene = () => (app.ctx.get("game").top() || {}).name;
  const until = async (name, max = 4000) => {
    for (let i = 0; i < max && scene() !== name; i++) await run(1);
    await run(40);
    assert.equal(scene(), name, "reached " + name);
  };
  return { app, run, tap, scene, until, store, on, get: (n) => app.ctx.get(n), stats: () => ({ bad, puts }) };
}

test("midlife: bundled with lo-game 1.5.0 and lo-title, a fill screen, no permissions", () => {
  const html = read("registry/apps/midlife/index.html");
  assert.match(html, /<script data-lo-game="1\.5\.0">/);
  assert.match(html, /<script data-lo-title="0\.3\.\d+">/);
  assert.match(read("registry/apps/midlife/src/00-core.js"), /fill: true/);
  const m = JSON.parse(read("registry/apps/midlife/manifest.json"));
  assert.deepEqual(m.permissions, []);
});

test("midlife: the people engine is the night market's, unchanged", () => {
  assert.equal(read("registry/apps/midlife/src/60-people.js"), read("registry/apps/night-market/src/60-people.js"));
});

test("midlife: every phone stage, title to the first almanac page, four tones only", { timeout: 60000 }, async () => {
  for (const [w, h] of PHONE_STAGES) {
    const s = start({ w, h });
    await s.run(20);
    await s.tap("a");
    await s.until("morning");
    await s.tap("a");
    await s.until("home");
    const ML = s.get("ML");
    assert.equal(ML.S.day, 1);
    assert.equal(ML.S.morning, 1, `${w}x${h}: the almanac page was read`);
    const { bad, puts } = s.stats();
    assert.ok(puts > 10, "the game drew");
    assert.equal(bad, 0, `${w}x${h}: every sampled pixel is one of the four tones`);
  }
});

test("midlife: a whole day, three hobbies, the night, then day 2", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a"); await s.until("morning"); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  const lucky = ML.lucky(1);
  const paid = (id, x) => (lucky === id ? x * 2 : x);

  /* 钓鱼: cast whenever ready, strike when the float goes right under */
  await pick(s, "fish"); await s.tap("a"); await s.until("fish");
  await s.tap("a", 30);
  let caught = 0;
  for (let i = 0; i < 2600 && s.scene() === "fish"; i++) {
    const F = ML.fishNow();
    if (F.phase === "ready") await s.tap("a", 1);
    else if (F.phase === "wait" && F.dip === 2) await s.tap("a", 1);
    else await s.run(1);
    caught = F.catches.length;
  }
  await s.until("result");
  assert.equal(ML.S.today.length, 1);
  assert.equal(ML.S.today[0].h, "fish");
  assert.ok(caught >= 1, "striking on the bite lands fish");
  assert.equal(ML.S.fish.n, caught);
  assert.ok(ML.S.xp.fish >= paid("fish", 2));
  assert.equal(ML.S.slot, 1);

  /* 泡脚: pour, then let it cool */
  await s.tap("a"); await s.until("home");
  await pick(s, "foot"); await s.tap("a"); await s.until("foot");
  await s.tap("a", 20);
  s.on.press.forEach((f) => f("a")); await s.run(90); s.on.release.forEach((f) => f("a"));
  await s.until("result", 1600);
  assert.equal(ML.S.today[1].h, "foot");
  assert.ok(ML.S.foot.best > 0, "some time in the good zone");

  /* 盘串: right, left, right, left in an even rhythm */
  await s.tap("a"); await s.until("home");
  await pick(s, "beads"); await s.tap("a"); await s.until("beads");
  await s.tap("a", 20);
  for (let i = 0; i < 40 && s.scene() === "beads"; i++) await s.tap(i % 2 ? "b" : "a", 20);
  await s.until("result", 1200);
  assert.equal(ML.S.today[2].h, "beads");
  assert.equal(ML.S.xp.beads, paid("beads", 3), "an even rhythm earns the most");
  assert.ok(ML.S.gloss > 0, "the beads took a little patina");
  assert.equal(ML.S.slot, 3);

  /* the night, then the next almanac page */
  await s.tap("a"); await s.until("night");
  await s.run(30); await s.tap("a"); await s.until("morning");
  assert.equal(ML.S.day, 2);
  assert.equal(ML.S.slot, 0);
  assert.deepEqual(ML.S.today, []);
  assert.equal(s.store.save.day, 2, "the new day is saved");
  assert.equal(s.store.save.plays, 3);
  assert.equal(s.stats().bad, 0, "four tones all day");
});

test("midlife: English runs the same day without a crash", { timeout: 60000 }, async () => {
  const s = start({ w: 348, h: 323 }, "en");
  await s.run(20); await s.tap("a"); await s.until("morning"); await s.tap("a"); await s.until("home");
  await s.tap("a"); await s.until("hobbies");
  assert.equal(s.stats().bad, 0);
});

test("midlife: a played-out day opens on its night; bad fields are dropped", { timeout: 60000 }, async () => {
  const store = { save: { v: 1, day: 7, slot: 3, morning: 7, today: [{ h: "fish", x: 2 }, { h: "nope", x: 9 }, { h: "foot", x: "x" }],
    tier: 99, xp: { fish: 20, foot: 3, beads: -1, wat: 5 }, gloss: 500, plays: 21, fish: { n: 4, kong: 1, big: 0 }, foot: { best: 9 }, beads: { best: 30 } } };
  const s = start({ w: 331, h: 359 }, "zh", store);
  await s.run(20); await s.tap("a"); await s.until("night");
  const ML = s.get("ML");
  assert.deepEqual(ML.S.today, [{ h: "fish", x: 2 }]);
  assert.equal(ML.S.tier, 4, "the tier is clamped to one past the last this version can play");
  assert.equal(ML.S.gloss, 100, "patina tops out at 100");
  assert.equal(ML.S.xp.wat, undefined, "unknown hobbies are dropped");
  assert.equal(ML.stars("fish"), 3);
});

test("midlife: a newer save is not written over", { timeout: 60000 }, async () => {
  const newer = { v: 9, day: 40, slot: 0, something: "new" };
  const store = { save: JSON.parse(JSON.stringify(newer)) };
  const s = start({ w: 331, h: 359 }, "zh", store);
  await s.run(20); await s.tap("a"); await s.run(200); await s.tap("a"); await s.run(200);
  assert.deepEqual(store.save, newer, "the newer save is left as it was");
});

/* home: the first tile opens the hobbies, one list for every tier; walk it up or down to the hobby */
async function tileTo(s, k) {
  const ML = s.get("ML");
  for (let i = 0; i < 4 && ML.tile() !== k; i++) await s.tap("left");
  assert.equal(ML.tile(), k);
}
async function pick(s, id) {
  const ML = s.get("ML");
  if (s.scene() !== "hobbies") { await tileTo(s, 0); await s.tap("a"); await s.until("hobbies"); }
  const k = ML.listIdx(id);
  assert.ok(k >= 0, id + " is in the list");
  for (let i = 0; i < 90 && ML.listSel() !== id; i++) await s.tap(ML.listIdx(ML.listSel()) < k ? "down" : "up", 1);
  assert.equal(ML.listSel(), id, id + " is picked");
}
const day = (n, more = {}) => ({ save: Object.assign({ v: 1, day: n, slot: 0, today: [], morning: n, tier: 0, xp: {}, plays: 5 }, more) });

test("midlife: tea, the thermos and quitting each fill a slot and pay", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.event(2), null, "day 2 has no event");

  /* 喝茶: hold till about seven tenths, let go, wait for the glass to be judged; again and again */
  await pick(s, "tea"); await s.tap("a"); await s.until("tea"); await s.tap("a", 10);
  for (let c = 0; c < 8 && s.scene() === "tea"; c++) {
    s.on.press.forEach((f) => f("a")); for (let k = 0; k < 76 && s.scene() === "tea"; k++) await s.run(1);
    s.on.release.forEach((f) => f("a")); for (let k = 0; k < 75 && s.scene() === "tea"; k++) await s.run(1);
  }
  await s.until("result", 1200);
  assert.equal(ML.S.today[0].h, "tea");
  assert.ok(ML.S.best.tea >= 3, "a steady pour fills cup after cup to seven tenths");

  /* 保温杯: nobody moves it, so it catches what falls in its middle */
  await s.tap("a"); await s.until("home");
  await pick(s, "cup"); await s.tap("a"); await s.until("cup"); await s.tap("a", 10);
  await s.until("result", 1400);
  assert.equal(ML.S.today[1].h, "cup");
  assert.ok(ML.S.today[1].x >= 1);

  /* 戒烟: wave off every offer from its own side */
  await s.tap("a"); await s.until("home");
  await pick(s, "quit"); await s.tap("a"); await s.until("quit"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "quit"; i++) {
    const o = ML._quit && ML._quit();
    if (o && !o.gone && o.t > 0.2) await s.tap(o.d, 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[2].h, "quit");
  assert.equal(ML.S.today[2].x, ML.lucky(2) === "quit" ? 6 : 3, "turning every one down earns the most");
  assert.equal(ML.S.best.quitn, 1, "still the first quit");
  assert.equal(s.stats().bad, 0);
});

test("midlife: the family group: a red envelope in time, one too late, a reply", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2));
  await s.run(20);
  const ML = s.get("ML");
  /* the first two envelopes in the message order */
  const envs = []; for (let n = 0; envs.length < 2; n++) if (ML.msg(n).kind === "env") envs.push(n);
  ML.S.group.n = envs[0] + 1; ML.S.group.read = envs[0];
  ML.quiet = true;
  await s.tap("a"); await s.until("home");
  await tileTo(s, 1); await s.tap("a"); await s.until("chats");
  await s.tap("a"); await s.until("group", 400);
  await s.run(10); await s.tap("a", 10);
  assert.ok(ML.S.group.env[envs[0]] > 0, "grabbed within the second");
  assert.equal(ML.unread(), 0);
  await s.run(100);
  await s.tap("a", 10);
  assert.equal(ML.S.group.mine.length, 1, "a reply went in");
  await s.tap("a", 10);
  assert.equal(ML.S.group.mine.length, 1, "one reply is enough");
  await s.tap("b"); await s.until("chats");
  ML.S.group.n = envs[1] + 1;
  await s.tap("a"); await s.until("group", 400);
  await s.run(120);
  assert.equal(ML.S.group.env[envs[1]], -1, "too slow: all gone");
  assert.equal(s.store.save.group.env[envs[1]], -1, "and saved");
});

test("midlife: an event takes its slot", { timeout: 60000 }, async () => {
  let d = 3; const probe = start({ w: 331, h: 359 }, "zh", day(1));
  await probe.run(20);
  const P = probe.get("ML");
  while (!P.event(d) || P.event(d).slot !== 0) d++;
  const ev = P.event(d);
  const s = start({ w: 331, h: 359 }, "zh", day(d));
  await s.run(20); await s.tap("a"); await s.until("event");
  await s.run(30); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.deepEqual(ML.S.today, [{ h: ev.id, x: 0 }]);
  assert.equal(ML.S.slot, 1);
  assert.equal(s.store.save.today[0].h, ev.id, "the event's entry survives a reload");
});

test("midlife: an event that takes the evening ends the day without an error", { timeout: 60000 }, async () => {
  /* the evening's event moves the slot to 3 before the scene changes; its last frames must still draw (it threw
     "Cannot read properties of undefined" on 2026-12-16, day 6 with 加班 in the evening) */
  let d = 3; const probe = start({ w: 331, h: 359 }, "zh", day(1));
  await probe.run(20);
  const P = probe.get("ML");
  while (!P.event(d) || P.event(d).slot !== 2) d++;
  const s = start({ w: 331, h: 359 }, "zh", day(d, { slot: 2, today: [{ h: "fish", x: 1 }, { h: "tea", x: 3 }] }));
  await s.run(20); await s.tap("a"); await s.until("event");
  await s.run(30); await s.tap("a"); await s.until("night");
  const ML = s.get("ML");
  assert.equal(ML.S.slot, 3);
  assert.equal(ML.S.today[2].h, P.event(d).id);
  await s.run(60); await s.tap("a"); await s.until("morning");
  assert.equal(ML.S.day, d + 1);
});

test("midlife: a star on every hobby of the tier: the night moves you up", { timeout: 60000 }, async () => {
  const xp = { fish: 18, tea: 3, foot: 3, beads: 3, cup: 3, quit: 2 };
  const s = start({ w: 331, h: 359 }, "en", day(2, { slot: 2, today: [{ h: "fish", x: 1 }, { h: "tea", x: 1 }], xp, shelf: ["fish", "nope", "fish"] }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.deepEqual(ML.S.shelf, ["fish"], "unknown and repeated things are dropped from the shelf");
  assert.equal(ML.missing(), 1);
  await pick(s, "quit"); await s.tap("a"); await s.until("quit"); await s.tap("a", 10);
  await s.until("result", 1400);
  assert.ok(ML.S.xp.quit >= 3);
  await s.tap("a"); await s.until("night");
  assert.ok(ML.canRise());
  await s.run(30); await s.tap("a"); await s.until("rise");
  assert.equal(ML.S.tier, 1);
  assert.equal(ML.S.day, 3);
  await s.run(30); await s.tap("a", 40); await s.run(30); await s.tap("a"); await s.until("morning");
  await s.tap("a"); await s.until("home");
  await tileTo(s, 0); await s.tap("a"); await s.until("hobbies");
  assert.equal(ML.listSel(), "quit", "the list opens on the hobby played last");
  await s.tap("select", 4);
  assert.equal(ML.listSel(), ML.inTier(1)[0].id, "SELECT goes to the first hobby of the tier you are in");
  await s.tap("left", 4);
  assert.equal(ML.listSel(), ML.inTier(0)[0].id, "left jumps a tier");
  await s.tap("down", 4); const kept = ML.listSel();
  await s.tap("b", 10); await s.until("home");
  assert.equal(s.store.save.pick, kept, "the pick is in the save");
  await s.tap("a"); await s.until("hobbies");
  assert.equal(ML.listSel(), kept, "and the list comes back to it");
  await s.tap("b", 10); await s.until("home");
  assert.equal(s.store.save.tier, 1);
  assert.equal(s.stats().bad, 0);
});

/* 进阶: the five tier-1 hobbies, each played by a small bot that reads the round */
test("midlife: baijiu, the watch and golf each fill a slot and pay", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 1 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.S.tier, 1);
  const press = (b) => s.on.press.forEach((f) => f(b)), release = (b) => s.on.release.forEach((f) => f(b));

  /* 白酒: shake a little over half a second, let go, press while the bead hangs */
  await pick(s, "baijiu"); await s.tap("a"); await s.until("baijiu"); await s.tap("a", 10);
  for (let c = 0; c < 20 && s.scene() === "baijiu"; c++) {
    press("a"); await s.run(40); release("a");
    for (let k = 0; k < 80 && s.scene() === "baijiu" && !(ML._R.state === "rise" && ML._R.since > 0.6); k++) await s.run(1);
    if (s.scene() !== "baijiu") break;
    await s.tap("a", 40);
  }
  await s.until("result", 1400);
  assert.equal(ML.S.today[0].h, "baijiu");
  assert.ok(ML.S.best.baijiu >= 3, "pressed while the bead hung, again and again");

  /* 腕表: press just before the hand reaches twelve */
  await s.tap("a"); await s.until("home");
  await pick(s, "watch"); await s.tap("a"); await s.until("watch"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "watch"; i++) {
    const R = ML._R;
    if (R.stop <= 0 && R.a > 1 - R.speed / 60 * 1.5) await s.tap("a", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[1].h, "watch");
  assert.ok(ML.S.today[1].x >= 3, "three or more right on twelve");
  assert.ok(ML.S.best.watch <= 1);

  /* 高尔夫: aim at the cup, hit it just hard enough to arrive slowly */
  await s.tap("a"); await s.until("home");
  await pick(s, "golf"); await s.tap("a"); await s.until("golf"); await s.tap("a", 10);
  for (let i = 0; i < 3000 && s.scene() === "golf"; i++) {
    const R = ML._R;
    if (R.step === "aim" && Math.abs(Math.sin(R.sw)) < 0.04) { await s.tap("a", 1); continue; }
    if (R.step === "power") {
      const d = Math.hypot(R.hx - R.bx, R.hy - R.by), want = (Math.sqrt(2 * 115 * d + 30 * 30) - 35) / 170;
      if (Math.abs(R.pw - want) < 0.02 && R.pd > 0) { await s.tap("a", 1); continue; }
    }
    await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[2].h, "golf");
  assert.ok(ML.S.best.golf <= 3, "holed by par");
  assert.equal(s.stats().bad, 0);
});

test("midlife: bird photos and the road trip each fill a slot and pay", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en", day(2, { tier: 1 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");

  /* 摄影: the shutter once the bird sits */
  await pick(s, "photo"); await s.tap("a"); await s.until("photo"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "photo"; i++) {
    const R = ML._R;
    if (R.b.st === "sit" && R.b.t > 0.05 && R.b.t < R.b.sit - 0.1 && R.busy <= 0) await s.tap("a", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[0].h, "photo");
  assert.ok(ML.S.best.photo >= 3);

  /* 自驾游: change lanes away from whatever is closing in */
  await s.tap("a"); await s.until("home");
  await pick(s, "drive"); await s.tap("a"); await s.until("drive"); await s.tap("a", 10);
  for (let i = 0; i < 3000 && s.scene() === "drive"; i++) {
    const R = ML._R, near = (l) => R.cars.some((c) => c.lane === l && c.y > 20 && c.y < 126);
    if (R.done <= 0 && near(R.lane)) {
      const to = [R.lane - 1, R.lane + 1].filter((l) => l >= 0 && l <= 2 && !near(l));
      if (to.length) { await s.tap(to[0] < R.lane ? "left" : "right", 1); continue; }
    }
    await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[1].h, "drive");
  assert.ok(ML.S.today[1].x >= 2, "made the service area");
  assert.equal(s.stats().bad, 0);
});

/* 熟练: lures, the tea pet and off-road; seminars and hindsight; the shelf is a bookcase from here */
test("midlife: lures, the tea pet and off-road each fill a slot and pay", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 2 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.S.tier, 2);
  const press = (b) => s.on.press.forEach((f) => f(b)), release = (b) => s.on.release.forEach((f) => f(b));
  let down = false;
  const hold = (on) => { if (on && !down) press("a"); if (!on && down) release("a"); down = on; };

  /* 路亚: cast onto the swirl, reel between runs, let go while the fish runs */
  await pick(s, "lure"); await s.tap("a"); await s.until("lure"); await s.tap("a", 10);
  for (let i = 0; i < 2000 && s.scene() === "lure"; i++) {
    const R = ML._R;
    if (R.st === "power") { hold(false); if (Math.abs(R.pw - (R.sx - 36) / 114) < 0.02) { await s.tap("a", 1); continue; } }
    else if (R.st === "back") hold(true);
    else if (R.st === "fight") hold(R.run <= 0 && R.ten < 0.6);
    else hold(false);
    await s.run(1);
  }
  hold(false);
  await s.until("result");
  assert.equal(ML.S.today[0].h, "lure");
  assert.ok(ML.S.best.lure >= 1, "a fish brought to the bank");

  /* 茶宠: over each pale spot in turn, pour till it darkens */
  await s.tap("a"); await s.until("home");
  await pick(s, "teapet"); await s.tap("a"); await s.until("teapet"); await s.tap("a", 10);
  const SPOTS = [62, 71, 80, 89, 98];
  for (let i = 0; i < 1400 && s.scene() === "teapet"; i++) {
    const R = ML._R, k = R.wet.findIndex((w) => w < 1), want = SPOTS[k < 0 ? 0 : k] + 10;
    if (Math.abs(R.x - want) > 1.5) { hold(false); press(R.x < want ? "right" : "left"); await s.run(1); release("right"); release("left"); continue; }
    hold(true); await s.run(1);
  }
  hold(false);
  await s.until("result");
  assert.equal(ML.S.today[1].h, "teapet");
  assert.ok(ML.S.best.tpet >= 2, "the patina is kept");

  /* 改装越野: big tires; ease off before rocks, keep the speed through mud */
  await s.tap("a"); await s.until("home");
  await pick(s, "offroad"); await s.tap("a"); await s.until("offroad"); await s.tap("a", 10);
  await s.tap("a", 4);
  for (let i = 0; i < 2400 && s.scene() === "offroad"; i++) {
    const R = ML._R, rock = R.patches.find((p) => p.kind === "rock" && p.x + p.w > R.x - 10 && p.x - R.x < 40);
    hold(!(rock && R.v > 48));
    await s.run(1);
  }
  hold(false);
  await s.until("result");
  assert.equal(ML.S.today[2].h, "offroad");
  assert.ok(ML.S.today[2].x >= 2, "made the top");
  assert.equal(s.stats().bad, 0);
});

test("midlife: seminars and hindsight pay; the shelf is a bookcase", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en", day(2, { tier: 2, shelf: ["fish", "tea"] }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");

  /* 讲座: turn every nod into agreement */
  await pick(s, "lecture"); await s.tap("a"); await s.until("lecture"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "lecture"; i++) {
    const R = ML._R;
    if (R.st === "nod" && R.nod > 0.2) await s.tap("a", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[0].h, "lecture");
  assert.ok(ML.S.best.lecture >= 4);
  assert.equal(ML.S.today[0].x, ML.lucky(2) === "lecture" ? 6 : 3, "every nod caught, none slept");

  /* 复盘: buy at the low before the best rise, sell at its top */
  await s.tap("a"); await s.until("home");
  await pick(s, "review"); await s.tap("a"); await s.until("review"); await s.tap("a", 10);
  for (let i = 0; i < 1600 && s.scene() === "review"; i++) {
    const R = ML._R, c = R.ch.c;
    let a = 0, b = 1;
    for (let x = 0; x < c.length; x++) for (let y = x + 1; y < c.length; y++) if (c[y] - c[x] > c[b] - c[a]) { a = x; b = y; }
    const at = Math.floor(R.cur);
    if (R.show <= 0 && ((R.buy < 0 && at === a) || (R.buy >= 0 && R.sell < 0 && at === b))) await s.tap("a", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[1].h, "review");
  assert.ok(ML.S.best.review >= 3, "always right, looking back");

  await s.tap("a"); await s.until("home");
  await tileTo(s, 2); await s.tap("a"); await s.until("shelf");
  assert.equal(s.stats().bad, 0);
});

/* 高手: the gym, the marathon and the club ride; MBA bingo; decluttering takes things off the shelf for good */
test("midlife: the gym, a marathon and a club ride each fill a slot and pay", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 3 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.S.tier, 3);
  const press = (b) => s.on.press.forEach((f) => f(b)), release = (b) => s.on.release.forEach((f) => f(b));
  let down = false;
  const hold = (on) => { if (on && !down) press("a"); if (!on && down) release("a"); down = on; };

  /* 健身: press at the top of every curl */
  await pick(s, "gym"); await s.tap("a"); await s.until("gym"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "gym"; i++) {
    const R = ML._R;
    if (R.pose <= 0 && !R.done && Math.abs(R.ph - 0.5) < 0.04) await s.tap("a", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[0].h, "gym");
  assert.ok(ML.S.best.gym >= 10, "clean reps");

  /* 马拉松: run at pace, jog past every water station, never hit the wall */
  await s.tap("a"); await s.until("home");
  await pick(s, "marathon"); await s.tap("a"); await s.until("marathon"); await s.tap("a", 10);
  for (let i = 0; i < 2600 && s.scene() === "marathon"; i++) {
    const R = ML._R, w = [14, 28, 37][R.next];
    hold(!(w !== undefined && w - R.d < 1.2) && R.leg > 0.12);
    await s.run(1);
  }
  hold(false);
  await s.until("result");
  assert.equal(ML.S.today[1].h, "marathon");
  assert.ok(ML.S.best.marathon > 0 && ML.S.best.marathon < 240, "under four hours");

  /* 骑行: pedal only when the gap opens */
  await s.tap("a"); await s.until("home");
  await pick(s, "cycle"); await s.tap("a"); await s.until("cycle"); await s.tap("a", 10);
  for (let i = 0; i < 1600 && s.scene() === "cycle"; i++) { hold(ML._R.gap > 9); await s.run(1); }
  hold(false);
  await s.until("result");
  assert.equal(ML.S.today[2].h, "cycle");
  assert.ok(ML.S.best.cycle >= 5, "time in the wheel");
  assert.equal(s.stats().bad, 0);
});

test("midlife: MBA bingo pays; decluttering throws shelf things out for good and opens the way up", { timeout: 120000 }, async () => {
  const xp = {};
  ["gym", "marathon", "cycle", "mba", "declutter", "code"].forEach((id) => { xp[id] = 3; });
  const s = start({ w: 331, h: 359 }, "en", day(2, { tier: 3, xp, shelf: ["fish", "tea", "baijiu", "golf", "lure", "quit"] }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.canRise(), false, "six things on the shelf: too many to move up");

  /* 商学院: mark each word the lecturer says that is on the card */
  await pick(s, "mba"); await s.tap("a"); await s.until("mba"); await s.tap("a", 10);
  for (let i = 0; i < 1600 && s.scene() === "mba"; i++) {
    const R = ML._R, k = R.card.findIndex((w, j) => w === R.w && !R.mark[j]);
    if (k >= 0 && R.since > 0.2) {
      while (R.cur !== k) { if (R.cur % 3 !== k % 3) await s.tap("right", 0); else await s.tap("down", 0); }
      await s.tap("a", 1);
    } else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[0].h, "mba");
  assert.ok(ML.S.best.mba >= 1, "a line made");

  /* 断舍离: throw out what is unused and everything off the shelf */
  await s.tap("a"); await s.until("home");
  await pick(s, "declutter"); await s.tap("a"); await s.until("declutter"); await s.tap("a", 10);
  for (let i = 0; i < 1600 && s.scene() === "declutter"; i++) {
    const R = ML._R;
    if (R.fly <= 0 && R.left < 1.2) await s.tap(R.it.shelf || !R.it.used ? "right" : "left", 1); else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[1].h, "declutter");
  assert.ok(ML.S.best.declutter >= 5);
  assert.equal(ML.S.shelf.length, 2, "four things off the shelf");
  assert.equal(ML.S.thrown.length, 4);
  assert.ok(ML.S.thrown.every((id) => ML.S.shelf.indexOf(id) < 0));
  assert.equal(ML.canRise(), true, "the shelf is down to three: the way up is open");
  const thrown = ML.S.thrown[0];
  ML.S.xp[thrown] = 30; ML.shelve(thrown);
  assert.equal(ML.S.shelf.indexOf(thrown), -1, "a thrown thing does not come back");
  assert.equal(s.stats().bad, 0);
});

/* 神级: winning by not doing; the vegetable patch keeps real days; the ending, once */
test("midlife: silence, a game of go against yourself and the stars all pay for doing little", { timeout: 120000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 4 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.equal(ML.S.tier, 4);

  /* 沉默: press nothing at all */
  await pick(s, "silence"); await s.tap("a"); await s.until("silence"); await s.tap("a", 10);
  await s.until("result", 3000);
  assert.equal(ML.S.today[0].h, "silence");
  assert.equal(ML.S.best.silence, 30);
  assert.ok(ML.S.today[0].x >= 3, "not a word: full marks");

  /* 下棋: look a long while before every stone */
  await s.tap("a"); await s.until("home");
  await pick(s, "chess"); await s.tap("a"); await s.until("chess"); await s.tap("a", 10);
  for (let i = 0; i < 2000 && s.scene() === "chess"; i++) {
    const R = ML._R;
    if (R.since > 2.6) { await s.tap("right", 0); if (R.cx === 8) await s.tap("down", 0); await s.tap("a", 1); } else await s.run(1);
  }
  await s.until("result");
  assert.equal(ML.S.today[1].h, "chess");
  assert.ok(ML.S.best.chess >= 4, "good moves");

  /* 观星: keep still until a star falls */
  await s.tap("a"); await s.until("home");
  await pick(s, "stargaze"); await s.tap("a"); await s.until("stargaze"); await s.tap("a", 10);
  await s.until("result", 3000);
  assert.equal(ML.S.today[2].h, "stargaze");
  assert.ok(ML.S.best.stars >= 40, "the sky filled in");
  assert.equal(s.stats().bad, 0);
});

test("midlife: the garden grows once a real day; tea is always right; no reason needed; the ending comes once", { timeout: 120000 }, async () => {
  const xp = {};
  ["silence", "chess", "stargaze", "garden", "tea2", "shrug"].forEach((id) => { xp[id] = 3; });
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 4, xp, group: { n: 6, read: 0, mine: [], env: {} } }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");

  /* 种菜: water once; the same calendar day it does not take a slot again */
  await pick(s, "garden"); await s.tap("a"); await s.until("garden"); await s.tap("a", 10);
  await s.tap("a", 4);
  await s.until("result", 3000);
  assert.equal(ML.S.today[0].h, "garden");
  assert.equal(ML.S.best.garden, 1);
  assert.equal(ML.S.garden.seen, ML.realDay());
  await s.tap("a"); await s.until("home");
  await pick(s, "garden"); await s.tap("a"); await s.until("garden"); await s.tap("a", 10);
  await s.until("home");
  assert.equal(ML.S.slot, 1, "came twice today: the slot is still free");
  assert.equal(ML.S.best.garden, 1);

  /* 喝茶: pour and let go, any amount */
  await pick(s, "tea2"); await s.tap("a"); await s.until("tea2"); await s.tap("a", 10);
  s.on.press.forEach((f) => f("a")); await s.run(20); s.on.release.forEach((f) => f("a"));
  await s.until("result");
  assert.equal(ML.S.today[1].h, "tea2");
  assert.ok(ML.S.best.tea2 >= 1);

  /* 不解释: answer "……" every time */
  await s.tap("a"); await s.until("home");
  await pick(s, "shrug"); await s.tap("a"); await s.until("shrug"); await s.tap("a", 10);
  for (let i = 0; i < 1400 && s.scene() === "shrug"; i++) { if (ML._R.st === "ask") await s.tap("a", 1); else await s.run(1); }
  await s.until("result");
  assert.equal(ML.S.today[2].h, "shrug");
  assert.ok(ML.S.best.shrug >= 4);

  /* every Sage hobby has a star: the night leads to the river, the group, the credits */
  await s.tap("a"); await s.until("night");
  assert.equal(ML.missing(), 0);
  await s.run(30); await s.tap("a"); await s.until("ending");
  await s.run(200); await s.tap("a");
  await s.run(60); await s.tap("a");
  await s.run(80); await s.tap("a");
  await s.run(220); await s.tap("a"); await s.until("morning");
  assert.equal(ML.S.ended, 1);
  assert.equal(ML.S.gend, "mute");
  assert.equal(ML.unread(), 0, "a muted group has nothing unread");
  assert.equal(s.store.save.ended, 1, "saved");
  ML.S.slot = 3; s.get("game").go("night"); await s.until("night");
  await s.run(30); await s.tap("a"); await s.until("morning");
  assert.notEqual(s.scene(), "ending", "the ending comes once");
  assert.equal(s.stats().bad, 0);
});

test("midlife: the music is original MML that parses; forum people come by only with the roster's npc tick", { timeout: 120000 }, async () => {
  const xp = {};
  ["silence", "chess", "stargaze", "garden", "tea2", "shrug"].forEach((id) => { xp[id] = 3; });
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 4, xp }));
  await s.run(20);
  const ML = s.get("ML");
  global.window = global.window || {};
  createRequire(import.meta.url)(join(ROOT, "runtime/chip.js"));
  for (const [k, song] of Object.entries(ML.MUSIC)) {
    const r = global.window.LopdaChip.parse(song);
    assert.ok(r && !r.error, k + ": " + (r && r.error));
  }
  /* the forum people are the roster's, as the runtime hands them to this app: those who said yes to other apps */
  const there = JSON.parse(read("registry/roster.json")).people;
  assert.ok(ML.FORUM.length > 0);
  assert.deepEqual(ML.FORUM.map((e) => e.id), ROSTER.map((e) => e.id), "everyone the roster gives, in join order");
  for (const e of ML.FORUM) {
    const n = there.find((x) => x.id === e.id);
    assert.ok(n && (n.npc === true || n.home === "midlife"), e.id + " said yes to other apps");
  }
  assert.equal(ML.folk().length, ML.FORUM.length, "all pass the engine's check");
  assert.equal(ML.visitor(0, 3).forum, true);
  assert.equal(ML.visitor(2, 3).forum, false, "a passer-by after every two");
  /* 不解释: the first visitor is a forum person, named over their head */
  await s.tap("a"); await s.until("home");
  await pick(s, "shrug"); await s.tap("a"); await s.until("shrug"); await s.tap("a", 10);
  assert.equal(ML._R.p.forum, true);
  for (let i = 0; i < 1400 && s.scene() === "shrug"; i++) { if (ML._R.st === "ask") await s.tap("a", 1); else await s.run(1); }
  await s.until("result");
  assert.ok(ML.S.best.shrug >= 4);
  assert.equal(s.stats().bad, 0);
});

/* the added hobbies (src/45-kit.js): each light game played by a bot that reads its mechanic, from the tip to the
   result card; every one fills the slot, pays, and draws in the four tones */
async function playLight(s, id) {
  const ML = s.get("ML"), game = s.get("game");
  const press = (b) => s.on.press.forEach((f) => f(b)), release = (b) => s.on.release.forEach((f) => f(b));
  ML.S.slot = 0; ML.S.today = [];
  game.go(id); await s.until(id); await s.tap("a", 4);
  let held = false;
  for (let i = 0; i < 3000 && s.scene() === id; i++) {
    const R = ML._R, k = R.s.kind;
    if (k === "bar" && R.wait <= 0 && Math.abs(R.p - R.c) < R.w / 4) await s.tap("a", 1);
    else if (k === "pick" && R.wait <= 0 && R.n < R.N) {
      const q = R.qs[R.n], want = q[2] < 0 ? 0 : q[2];
      if (R.c !== want) await s.tap("down", 0); else await s.tap("a", 1);
    } else if (k === "fill" && R.wait <= 0) {
      if (!held && R.v === 0) { press("a"); held = true; }
      if (held && R.v >= (R.lo + R.hi) / 2) { release("a"); held = false; }
      await s.run(1);
    } else if (k === "beat") {
      const n = R.notes.find((x) => x.hit == null);
      if (n && Math.abs(n.t - R.clock) < 0.04) await s.tap("a", 0); else await s.run(1);
    } else if (k === "mash") await s.tap("a", 0);
    else if (k === "still" && R.s.hold && !held) { press("a"); held = true; await s.run(1); }
    else if (k === "fly") { if (R.y > 70) press("a"); else release("a"); await s.run(1); }
    else if (k === "catch") {
      const it = R.items.filter((x) => !x.bad).sort((a, b) => b.y - a.y)[0];
      const go = R.s.dodge ? (R.items.some((x) => Math.abs(x.x - R.x) < 20 && x.y > 60) ? (R.x < 80 ? "right" : "left") : null) : it ? (it.x < R.x - 4 ? "left" : it.x > R.x + 4 ? "right" : null) : null;
      if (go) { press(go); await s.run(1); release(go); } else await s.run(1);
    } else await s.run(1);
  }
  release("a");
  await s.until("result");
  assert.equal(ML.S.today[0].h, id, id + " filled the slot");
  assert.ok(ML.S.today[0].x >= 1, id + " paid");
  assert.ok(ML.S.best[id] >= 0, id + " kept its best");
}
const ADDED = (tiers) => {
  const src = read("registry/apps/midlife/src/00-core.js");
  return [...src.matchAll(/\{ id: "(\w+)", tier: (\d)/g)].filter((m) => tiers.includes(+m[2])).map((m) => m[1])
    .filter((id) => /ML\.light\("/.test("") || new RegExp('ML\\.light\\("' + id + '"').test(read("registry/apps/midlife/src/46-more.js") + read("registry/apps/midlife/src/47-more.js") + read("registry/apps/midlife/src/48-more.js")));
};
for (const tiers of [[0, 1], [2, 3], [4]]) {
  test("midlife: the added hobbies of tiers " + tiers.join(", ") + " each play through and pay", { timeout: 300000 }, async () => {
    const ids = ADDED(tiers);
    assert.ok(ids.length >= 3, "the added hobbies are found");
    const s = start({ w: 331, h: 359 }, tiers[0] % 2 ? "en" : "zh", day(2, { tier: 4 }));
    await s.run(20); await s.tap("a"); await s.until("home");
    const ML = s.get("ML");
    for (const id of ids) {
      assert.ok(ML.ICON[id], id + " has an icon");
      assert.ok(ML.BUILT[id], id + " is built");
      await playLight(s, id);
    }
    assert.equal(s.stats().bad, 0);
  });
}

test("midlife: a tier needs six starred hobbies; the family group names everyone; the overview shows tiers ahead", { timeout: 60000 }, async () => {
  const xp = { fish: 3, tea: 3, foot: 3, beads: 3, cup: 3 };
  const s = start({ w: 331, h: 359 }, "zh", day(2, { xp }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  assert.ok(ML.inTier(0).length > ML.NEED, "more hobbies than the tier needs");
  assert.equal(ML.missing(), 1);
  ML.S.xp.video = 3;
  assert.equal(ML.missing(), 0, "any six will do");
  const marks = ML.KIN.map((k) => k[2]);
  assert.equal(new Set(marks).size, marks.length, "every relative has a different mark");
  await tileTo(s, 0); await s.tap("a"); await s.until("hobbies");
  for (let i = 0; i < 6; i++) await s.tap("right", 1);
  assert.equal(ML.listSel(), ML.inTier(4)[0].id, "the tiers ahead are in the list");
  await s.tap("a", 10); await s.run(60);
  assert.equal(s.scene(), "hobbies", "a tier ahead cannot be played yet");
  await s.tap("b", 10); await s.until("home");
  assert.equal(s.stats().bad, 0);
});

/* the nine hobbies with a game of their own (src/50-own.js); each says which key it wants next in ML._R.want */
async function playOwn(s, id) {
  const ML = s.get("ML"), game = s.get("game");
  const press = (b) => s.on.press.forEach((f) => f(b)), release = (b) => s.on.release.forEach((f) => f(b));
  ML.S.slot = 0; ML.S.today = [];
  game.go(id); await s.until(id); await s.tap("a", 4);
  let held = false;
  for (let i = 0; i < 4000 && s.scene() === id; i++) {
    const w = ML._R.want;
    if (w === "hold") { if (!held) { press("a"); held = true; } await s.run(1); }
    else if (w === "let") { if (held) { release("a"); held = false; } await s.run(1); }
    else if (w && i % 3 === 0) {
      if (held) { release("a"); held = false; }
      if (id === "moto") { press(w); await s.run(2); release(w); } else await s.tap(w, 1);
    } else await s.run(1);
  }
  if (held) release("a");
  await s.until("result");
  assert.equal(ML.S.today[0].h, id, id + " filled the slot");
  assert.ok(ML.S.today[0].x >= 1, id + " paid");
  assert.ok(ML.S.best[id] > 0, id + " kept its best");
  if (process.env.ML_DEBUG) console.log("OWN", id, ML.S.today[0].x, ML.S.best[id]);
}
test("midlife: dishes, cocktails, the motorbike and thirty more have games of their own that play through and pay", { timeout: 300000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh", day(2, { tier: 4 }));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  ML.quiet = true;
  const src = read("registry/apps/midlife/src/46-more.js") + read("registry/apps/midlife/src/47-more.js") + read("registry/apps/midlife/src/48-more.js");
  for (const id of ["dishes", "cocktail", "moto", "nas", "bugs", "router", "earbuds", "cable", "charger", "camp", "coffee", "wire", "wood", "instr", "dance", "zen", "oldphone",
    "video", "veg", "cook", "hifi", "fix", "reno", "lang", "brush", "draw", "bird", "gecko", "sun", "vibe", "flea", "cloud", "solar"]) {
    assert.ok(!new RegExp('ML\\.light\\("' + id + '"').test(src), id + " no longer borrows a shared game");
    await playOwn(s, id);
  }
  assert.equal(s.stats().bad, 0);
});

test("midlife: every hobby has its own icon; the home tiles open the hobbies, the chats, the shelf and the almanac", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en", day(2));
  await s.run(20); await s.tap("a"); await s.until("home");
  const ML = s.get("ML");
  ML.quiet = true;
  const ids = ML.HOBBIES.map((h) => h.id);
  for (const id of ids) assert.ok(ML.ICON[id], id + " has an icon");
  const seen = new Set(ids.map((id) => ML.ICON[id].join ? ML.ICON[id].join("/") : JSON.stringify(ML.ICON[id])));
  assert.equal(seen.size, ids.length, "no two hobbies share an icon");
  for (const k of ["hobbies", "chats", "shelf", "almanac"]) assert.ok(ML.UI[k], k + " has a tile icon");
  await tileTo(s, 1); await s.tap("a"); await s.until("chats");
  const before = ML.unreadAll();
  ML.quiet = false;
  await s.run(400);
  assert.ok(ML.unreadAll() > before, "people keep posting while the chats are open");
  for (let k = 0; k < ML.CHATS.length; k++) {
    await s.tap("a"); await s.until("group", 400);
    await s.tap("b"); await s.until("chats");
    await s.tap("down");
  }
  await s.tap("b"); await s.until("home");
  await tileTo(s, 2); await s.tap("a"); await s.until("shelf");
  await s.tap("b"); await s.until("home");
  assert.equal(s.stats().bad, 0);
});
