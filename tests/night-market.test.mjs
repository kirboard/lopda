// 地板夜市 / Night Market: the app in Node (tests/app-vm.mjs). It boots on every phone stage, every pixel it shows
// is one of the four tones, each stall takes a coin and pays tickets into the save, the counter swaps
// tickets for a prize and a capsule, a spent night ends at the booth, and the marble board's slots pay
// about two tickets a marble whatever the pull.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT, read, PHONE_STAGES } from "./helpers.mjs";
import { boot, mulberry32 } from "./app-vm.mjs";
import { createRequire } from "node:module";

const APP = join(ROOT, "registry/apps/night-market/index.html");
const TONES = new Set(["31,42,20", "74,90,50", "125,138,88", "163,173,126"]);
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };

function start(stage, lang = "zh", store = {}) {
  const on = { press: [], release: [] };
  const pad = {
    lang, spec: "lopda/1",
    on(type, f) { (on[type] = on[type] || []).push(f); },
    off(type, f) { const a = on[type] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
    isDown() { return false; }, sfx() {}, exit() {}, guard() {}, setSchema() {}, ambience() {},
    load(k) { return Promise.resolve(store[k] != null ? JSON.parse(JSON.stringify(store[k])) : null); },
    save(k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    remove(k) { delete store[k]; }
  };
  let bad = 0, puts = 0;
  const app = boot(APP, {
    pad, seed: 5, stage,
    onPut(img) {
      puts++;
      const d = img.data;
      for (let i = 0; i < d.length; i += 4 * 7) if (!TONES.has(d[i] + "," + d[i + 1] + "," + d[i + 2])) bad++;
    }
  });
  const run = async (n) => { for (let i = 0; i < n; i++) { app.frame(); await settle(); } };
  const tap = async (b, after = 4) => { on.press.forEach((f) => f(b)); await run(2); on.release.forEach((f) => f(b)); await run(after); };
  const hold = async (b, n) => { on.press.forEach((f) => f(b)); await run(n); on.release.forEach((f) => f(b)); await run(2); };
  return { app, run, tap, hold, store, get: (n) => app.ctx.get(n), stats: () => ({ bad, puts }) };
}

test("night-market: bundled with lo-game 1.5.0 and lo-title, a fill screen", () => {
  const html = read("registry/apps/night-market/index.html");
  assert.match(html, /<script data-lo-game="1\.5\.0">/);
  assert.match(html, /<script data-lo-title="0\.3\.\d+">/);
  assert.match(read("registry/apps/night-market/src/00-core.js"), /fill: true/);
});

test("night-market: every phone stage, title to street, four tones only", { timeout: 60000 }, async () => {
  for (const [w, h] of PHONE_STAGES) {
    const st = { w, h };
    const s = start(st);
    await s.run(20);
    await s.tap("a", 40);                       /* 逛夜市 */
    await s.run(30);
    const NM = s.get("NM");
    assert.equal(NM.S.night, 1, `${st.w}x${st.h}: the first night starts by itself`);
    assert.equal(NM.S.coins, 20);
    assert.equal(NM.S.events.length, 2, "two of tonight's events");
    assert.ok(!(NM.S.events.includes("wind") && NM.S.events.includes("hoop2")), "wind and double pay never together");
    const { bad, puts } = s.stats();
    assert.ok(puts > 10, "the game drew");
    assert.equal(bad, 0, `${st.w}x${st.h}: every sampled pixel is one of the four tones`);
    assert.equal(s.store.save.night, 1, "the night is saved");
  }
});

test("night-market: each stall takes a coin and pays into the save", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game");
  /* walk up the middle aisle to the top lane, then left to the balloons and the ring toss */
  await s.hold("up", 260);
  assert.ok(NM.streetState().p.y < 150, "the middle aisle leads up to the top lane");
  await s.hold("left", 200);
  await s.run(10);
  await s.tap("a", 20);                          /* the stall asks */
  await s.tap("a", 40);                          /* 玩（1 币） */
  assert.equal(NM.current, "hoop");
  assert.equal(NM.S.coins, 19);
  await s.tap("a", 4);                           /* the first-time tip */
  for (let i = 0; i < 5; i++) { await s.hold("a", 30 + i * 9); await s.run(80); }
  await s.run(60);
  assert.ok(NM.busy, "the round is over and asks again or back");
  assert.equal(NM.ownerSaid.stall, "hoop", "the keeper says a word on the round");
  assert.ok(NM.OWNER[NM.ownerSaid.mood].includes(NM.ownerSaid.line) || NM.ownerSaid.line === NM.GOOSE_LINE);
  await s.tap("b", 40);                          /* cancel: back to the street */
  await s.run(40);
  assert.equal(NM.S.coins, 19, "walking out costs nothing more");
  for (const scene of ["balloon", "fish", "marble", "pusher"]) {
    game.go(scene, {}); await s.run(40);
    assert.equal(NM.current, scene);
    await s.tap("a", 4);                         /* the tip */
    if (scene === "balloon") for (let i = 0; i < 12; i++) await s.tap("a", 12);
    if (scene === "fish") for (let i = 0; i < 8; i++) { await s.hold("a", 90); await s.run(30); }
    if (scene === "marble") for (let i = 0; i < 6; i++) { await s.hold("a", 40); await s.run(220); }
    if (scene === "pusher") { for (let i = 0; i < 10; i++) await s.tap("a", 24); await s.run(260); }
    await s.run(90);
  }
  assert.ok(NM.S.tix > 0, "some tickets were won");
  assert.equal(s.store.save.tix, NM.S.tix, "tickets are saved");
  assert.equal(s.stats().bad, 0);
});

test("night-market: the counter swaps tickets for a prize and a capsule", { timeout: 30000 }, async () => {
  const s = start({ w: 346, h: 518 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game");
  NM.S.tix = 100; NM.S.tips.counter = 1;
  game.go("counter", {}); await s.run(40);
  for (let i = 0; i < 3; i++) await s.tap("right", 6);   /* 塑料手镯, 60 */
  await s.tap("a", 20); await s.tap("a", 30);             /* 换 */
  assert.equal(NM.S.owned.bracelet, 1);
  assert.equal(NM.S.tix, 40);
  assert.equal(NM.rounds.hoop(), 6, "the bangle gives the ring toss one more ring");
  for (let i = 0; i < 6 && NM.busy; i++) await s.tap("a", 12);
  for (let i = 0; i < 3; i++) await s.tap("down", 6);     /* the capsule machine */
  await s.tap("a", 120); await s.tap("a", 20);
  const caps = Object.values(NM.S.caps).reduce((a, b) => a + b, 0);
  assert.equal(caps, 1, "one capsule");
  assert.equal(NM.S.tix, 40 - NM.capPrice());
  assert.equal(s.store.save.tix, NM.S.tix);
  assert.equal(s.stats().bad, 0);
});

test("night-market: a spent night ends, the booth starts the next", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM");
  NM.S.coins = 0;
  s.get("game").go("street", { at: "hoop", from: "hoop" }); await s.run(80);
  assert.equal(NM.S.endShown, 1, "the night's summary was shown");
  for (let i = 0; i < 12 && NM.busy; i++) await s.tap("a", 15);
  const p = NM.streetState().p;
  p.x = 162; p.y = 292; await s.run(6);                   /* at the coin booth on the lower lane */
  await s.tap("a", 20); await s.tap("a", 40);             /* 开始第 2 晚 */
  assert.equal(NM.S.night, 2);
  assert.equal(NM.S.coins, 20);
});

test("night-market: the save is never written over when it is newer or broken", async () => {
  const store = { save: { v: 99, night: 7 } };
  const s = start({ w: 331, h: 359 }, "en", store);
  await s.run(20); await s.tap("a", 40); await s.run(40);
  assert.equal(store.save.v, 99, "a newer save stays as it was");
  assert.match(s.get("NM").saveMsg, /Newer save/);
});

test("night-market: the marble board pays about two tickets a marble at any pull, and every marble lands", () => {
  const src = read("registry/apps/night-market/src/33-marble.js");
  const NM = { rounds: {} };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  new Function("NM", "HUD", "INK", "DARK", "MID", "PAPER", "clamp", "game", "t", "rand", src)(NM, 14, 0, 1, 2, 3, clamp, { scene() {} }, () => "", () => 0);
  const M = NM.marble, rnd = mulberry32(9);
  let all = 0, count = 0;
  for (let p = 0; p <= 1.0001; p += 0.125) {
    let tot = 0, mid = 0, n = 0;
    for (let i = 0; i < 400; i++) {
      /* the game adds the same small wobble to every pull */
      const b = M.shoot(clamp(p + (rnd() - 0.5) * 0.08, 0, 1));
      for (let k = 0; !b.rest && !b.back && k < 3000; k++) M.step(b, 1 / 60, rnd);
      assert.ok(b.rest || b.back, "every marble lands in a slot or rolls back onto the spring");
      if (b.back) continue;
      n++; tot += M.VALUES[b.slot]; if (b.slot === 4) mid++;
    }
    const avg = tot / n;
    all += tot; count += n;
    assert.ok(avg > 0.8 && avg < 3.6, `pull ${p.toFixed(2)}: ${avg.toFixed(2)} tickets a marble`);
    assert.ok(mid / n < 0.25, `pull ${p.toFixed(2)}: the middle slot stays rare (${(mid / n).toFixed(2)})`);
  }
  const mean = all / count;
  assert.ok(mean > 1.6 && mean < 3.0, `on average ${mean.toFixed(2)} tickets a marble`);
});

test("night-market: forum people pass the character page's rules in the game's font", () => {
  const P = createRequire(import.meta.url)(join(ROOT, "registry/apps/night-market/src/60-people.js"));
  const FONT = JSON.parse(read("sdk/fonts/lopix12.json")), glyphs = FONT.glyphs || FONT;
  const has = (ch) => ch === " " || Object.prototype.hasOwnProperty.call(glyphs, ch);
  const s = start({ w: 331, h: 359 });
  const NM = s.get("NM");
  assert.ok(NM.FORUM.length >= 1);
  const ids = new Set();
  for (const e of NM.FORUM) {
    const r = P.checkEntry(JSON.parse(JSON.stringify(e)), has);
    assert.ok(!r.err, `${e.id}: ${JSON.stringify(r)}`);
    assert.ok(!ids.has(e.id), `${e.id} is listed twice`); ids.add(e.id);
  }
  assert.equal(NM.FORUM[0].id, "屋大维", "passer-by number 1");
});

test("night-market: each open picks a new cast, forum people first, seeded passers-by for the rest", () => {
  const s = start({ w: 331, h: 359 });
  const NM = s.get("NM");
  const forum = NM.FORUM.length;
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const cast = NM.pickCast();
    assert.equal(cast.length, NM.CAST);
    const f = cast.filter((c) => c.forum);
    assert.equal(f.length, Math.min(forum, NM.CAST), "every forum person walks while there are fewer than the cast");
    assert.ok(cast.slice(0, f.length).every((c) => c.forum), "forum people come first");
    const seeds = cast.filter((c) => c.seed).map((c) => c.seed);
    assert.equal(new Set(seeds).size, seeds.length, "no passer-by twice");
    for (const sd of seeds) assert.ok(sd >= 1 && sd <= NM.PEOPLE - forum, "seeds leave room for the forum people");
    seen.add(seeds.join(","));
  }
  assert.ok(seen.size > 15, "a different street each time");
});

test("night-market: a forum person on the street talks, a cat says 喵喵, and the street goes on", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  await s.tap("a", 40);
  await s.run(260);
  const NM = s.get("NM"), st = NM.streetState();
  st.p.x = 240; st.p.y = 200; await s.run(20);  /* in the middle aisle between the lanes: no stall in front */
  st.crowd.length = 0;
  const me = st.cast.find((c) => c.forum);
  st.crowd.push({ x: 246, y: 200, vx: 0, vy: 0, sp: 0.01, who: me, ph: 0 });
  await s.run(4);
  await s.tap("a", 6);
  const talk = NM.streetState().talk;
  assert.ok(talk && talk.who === me, "A talks to the forum person in front");
  assert.ok(me.lines.includes(talk.line));
  const first = talk.line;
  await s.tap("a", 6);
  assert.equal(NM.streetState().talk, null, "A again ends it");
  await s.tap("a", 6);
  assert.notEqual(NM.streetState().talk.line, first, "the next time it is the next line");
  await s.tap("b", 6);
  st.crowd.splice(st.crowd.findIndex((w) => w.who === me), 1);
  const cat = { x: 236, y: 201, vx: 1, vy: 0, sp: 0.01, pet: "cat", ph: 0, say: 0 };
  st.crowd.push(cat);
  await s.run(4);
  await s.tap("a", 6);
  assert.ok(cat.say > 0, "the cat answers");
  assert.equal(NM.streetState().talk, null, "with a line over the street, not a talk");
  /* a seeded passer-by talks too, with two lines picked by its seed */
  await s.run(60);
  st.crowd.length = 0;
  const by = st.cast.find((c) => !c.forum);
  st.crowd.push({ x: 246, y: 200, vx: 0, vy: 0, sp: 0.01, who: by, ph: 0 });
  await s.run(4);
  await s.tap("a", 6);
  const t2 = NM.streetState().talk;
  assert.ok(t2 && t2.who === by, "A talks to a passer-by too");
  assert.ok(NM.CHAT.some((c) => c[0] === t2.line), "a passer-by's line comes from the chat list");
  await s.tap("a", 6);
  assert.equal(NM.ANIMALS.cat.says.zh, "喵喵");
  assert.equal(NM.ANIMALS.dog.says.zh, "汪汪");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: My look takes a pasted code or a reply's JSON, spins one, keeps it in the save, and goes back to the default", { timeout: 30000 }, async () => {
  const store = {};
  const s = start({ w: 331, h: 359 }, "zh", store);
  await s.run(20); await s.tap("a", 40); await s.run(260);
  const NM = s.get("NM"), P = s.get("NMPeople");
  const def = NM.me().look;
  /* pasted text: a code, a reply's JSON (its look only, edited lines and all), and what does not read */
  const code = "N1-2N4852B5PG2180";
  assert.equal(NM.parseLook(code).code, code);
  assert.equal(NM.parseLook(" n1 2n48 52b5 pg21 80 ").code, code, "case and spaces do not matter");
  assert.equal(NM.parseLook(JSON.stringify({ v: 1, id: "x", look: code, lines: ["edited"], k: "0000" })).code, code);
  assert.equal(NM.parseLook("{“look”: “" + code + "”}").code, code, "curly quotes from a phone");
  for (const bad of ["", "hello", "N1-2N4852B5PG2181", "N1-2N48", "{\"id\": 1}"]) assert.ok(NM.parseLook(bad).err, bad);
  /* START -> 我的形象 -> 摇一个 -> right -> A keeps it */
  await s.tap("start", 6);
  await s.tap("down", 2); await s.tap("down", 2); await s.tap("a", 50);
  await s.tap("down", 4); await s.tap("a", 6);
  await s.tap("right", 4);
  await s.tap("a", 6);
  assert.ok(NM.S.me && P.decode(NM.S.me).look, "the spun look is kept as a code");
  assert.equal(store.save.me, NM.S.me, "and saved");
  assert.equal(NM.me().code, NM.S.me, "the street draws the new look");
  assert.notDeepEqual(NM.me().look, def);
  /* 换回默认 */
  await s.tap("down", 4); await s.tap("a", 6);
  assert.equal(NM.S.me, null);
  assert.deepEqual(NM.me().look, def, "back to the default look");
  await s.tap("b", 50);
  assert.ok(NM.streetState().p, "B goes back to the street");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: a kept look comes back on the next start; one that does not read is dropped", async () => {
  for (const [me, want] of [["N1-2N4852B5PG2180", "N1-2N4852B5PG2180"], ["N1-NOTACODE", null], [7, null]]) {
    const store = { save: { v: 1, night: 1, coins: 3, me } };
    const s = start({ w: 331, h: 359 }, "en", store);
    await s.run(20);
    assert.equal(s.get("NM").S.me, want);
  }
});

test("night-market: the keeper is kind after nothing, warm after a round, sour after a big one, in one line", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM"), g = s.get("game").g;
  for (const st of ["hoop", "balloon", "fish", "marble"]) {
    assert.equal(NM.ownerMood(st, 0), "none");
    assert.equal(NM.ownerMood(st, 3), "ok");
    assert.equal(NM.ownerMood(st, NM.GREAT[st]), "great");
  }
  /* the line sits beside the keeper's face, two rows at most */
  for (const mood of Object.keys(NM.OWNER)) for (const [zh, en] of NM.OWNER[mood]) {
    assert.ok(g.wrap(zh, 104).length <= 2, zh);
    assert.ok(g.wrap(en, 104).length <= 2, en);
  }
});

test("night-market: every stall but the booth and the stage has its keeper; a big round sours the face until the next night", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM");
  for (const st of NM.STALLS) {
    const k = NM.keeperOf(st);
    if (st.id === "booth" || st.id === "stage" || st.closed || (NM.isShop(st) && !NM.dishAt(st))) { assert.equal(k, null); continue; }
    assert.ok(k && k.look, st.id + " has a keeper");
    const pic = NM.keeperPic(st, "street");
    assert.equal(pic.w * pic.h, pic.px.length);
    assert.ok(pic.px.some((v) => v !== 255), st.id + "'s keeper is drawn");
  }
  const hoop = NM.stall("hoop"), plain = NM.keeperPic(hoop, "face");
  assert.equal(NM.keeperOf(hoop).seed, NM.keeperOf(hoop).seed, "the same keeper every night");
  NM.roundOver("hoop", "x", NM.GREAT.hoop);
  await s.run(4);
  assert.equal(NM.ownerSaid.mood, "great");
  assert.ok(NM.sour.hoop, "a big round sours the keeper");
  const sour = NM.keeperPic(hoop, "face");
  assert.notDeepEqual([...sour.px], [...plain.px], "the face changes");
  assert.notDeepEqual([...NM.keeperPic(hoop, "street").px], [...NM.keeperPic(NM.stall("balloon"), "street").px]);
  await s.tap("b", 40);
  NM.startNight();
  assert.ok(!NM.sour.hoop, "a new night, a new mood");
  assert.deepEqual([...NM.keeperPic(hoop, "face").px], [...plain.px]);
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: five dishes every night, a coin each, the save counts what you have tasted", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), g = s.get("game").g;
  const tonight = NM.foodTonight().map((d) => d.id);
  assert.equal(new Set(tonight).size, 5, "five different dishes");
  assert.deepEqual(NM.foodTonight().map((d) => d.id), tonight, "the same ones all night");
  const seen = new Set();
  for (let n = 1; n <= 400; n++) {
    NM.S.night = n;
    const f = NM.foodTonight();
    assert.ok(f.length === 5 && new Set(f.map((d) => d.id)).size === 5, "five dishes on night " + n);
    f.forEach((d) => { assert.ok(!d.cart, "a cart's snack never takes a food stall"); seen.add(d.id); });
    for (let k = 1; k <= 5; k++) assert.ok(NM.dishAt(NM.stall("food" + k)), "food" + k + " is open on night " + n);
  }
  assert.equal(seen.size, NM.FOODS.filter((d) => !d.cart).length, "every dish comes round");
  NM.S.night = 1;
  for (const d of NM.FOODS.concat(NM.GOODS)) {
    assert.ok(NM.ART[(d.goods ? "goods_" : "food_") + d.id] || d.opts.every((o) => NM.ART[o[2]]), d.id + " is drawn");
    assert.equal(d.opts.length, 2);
    for (const lang of [0, 1]) {
      assert.ok(g.measure([d.name.zh, d.name.en][lang]) <= 72, "the sign fits: " + d.id);
      assert.ok(g.wrap([d.ask.zh, d.ask.en][lang], 104).length <= 2, d.id);
      for (const o of d.opts) assert.ok(g.wrap(o[1][lang], 104).length <= 2 && g.measure(o[0][lang]) <= 120, d.id);
      if (d.done) assert.ok(g.wrap([d.done.zh, d.done.en][lang], 140).length <= 2, d.id);
    }
  }
  for (let n = 1; n <= 60; n++) { NM.S.night = n; assert.ok(NM.bannerFood(g).length <= 2, "tonight's food fits the opening word"); }
  NM.S.night = 1;
  const st = NM.stall("food1"), d = NM.dishAt(st), coins = NM.S.coins;
  assert.equal(NM.stallName(st), d.name.zh);
  const done = NM.eat(st);
  await s.tap("a", 10);                          /* 来一份（1 币） */
  assert.equal(NM.S.coins, coins - 1);
  await s.tap("down", 2); await s.tap("a", 10);  /* the second answer */
  for (let i = 0; i < 8; i++) await s.tap("a", 20);
  await done;
  assert.equal(NM.S.ate[d.id], 1, "the dish is counted");
  assert.equal(s.store.save.ate[d.id], 1, "and saved");
  assert.equal(NM.tasted(), 1);
  assert.equal(NM.S.tix >= 0, true);
  assert.equal(s.stats().bad, 0, "four tones only");
  /* a kept count reads back; nonsense is dropped */
  const s2 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 2, coins: 3, ate: { haws: 2, nope: 1 } } });
  await s2.run(20);
  assert.equal(s2.get("NM").S.ate.haws, 2);
  assert.equal(s2.get("NM").tasted(), 1, "only real dishes count");
});

test("night-market: the title screen opens My look too, and B goes back to the title", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(30);
  const NM = s.get("NM");
  assert.equal(NM.current, "title");
  await s.tap("down", 4); await s.tap("down", 4); await s.tap("a", 50);   /* 逛夜市, 奖品架, 我的形象 */
  assert.equal(NM.current, "me");
  await s.tap("b", 50);
  assert.equal(NM.current, "title", "back where it was opened");
  assert.equal(s.stats().bad, 0);
});

test("night-market: fireworks on weekends, 元旦, 除夕 and 初一; the show starts at half the coins, once a night", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM"), g = s.get("game").g, D = (y, m, d) => new Date(y, m - 1, d);
  assert.equal(NM.fwReason(D(2026, 12, 19)), "weekend", "a Saturday");
  assert.equal(NM.fwReason(D(2026, 12, 20)), "weekend", "a Sunday");
  assert.equal(NM.fwReason(D(2026, 12, 16)), null, "a Wednesday");
  assert.equal(NM.fwReason(D(2027, 1, 1)), "newyear");
  assert.equal(NM.fwReason(D(2027, 2, 5)), "eve", "除夕 2027");
  assert.equal(NM.fwReason(D(2027, 2, 6)), "spring", "初一 2027");
  assert.equal(NM.fwReason(D(2033, 1, 30)), "eve", "除夕 across a month: 初一 2033 is January 31");
  assert.equal(NM.fwReason(D(2028, 1, 25)), "eve");
  for (const [zh, en] of Object.values(NM.FW_TEXT)) { assert.ok(g.measure(zh) <= 132, zh); assert.ok(g.measure(en) <= 132, en); }
  /* a Saturday night */
  NM.today = () => D(2026, 12, 19);
  await s.tap("a", 40); await s.run(250);
  assert.equal(NM.S.fw, "weekend");
  assert.equal(NM.fwText(), "今晚有烟花！");
  assert.equal(NM.fwDue(), false, "not before half the coins are spent");
  NM.S.coins = 10;
  await s.run(4);
  assert.ok(NM.fw.on, "half the coins: the show starts");
  assert.equal(NM.S.fwShown, NM.S.night);
  const { crowd } = NM.streetState();
  const people = crowd.filter((w) => !w.pet);
  const at = people.map((w) => [w.x, w.y]);
  await s.run(120);
  assert.ok(NM.fw.sparks.length > 0, "rockets burst");
  people.forEach((w, i) => assert.deepEqual([w.x, w.y], at[i], "people stand still to watch"));
  await s.run(60 * 18);
  assert.equal(NM.fw.on, false, "the show ends");
  assert.equal(NM.bands, null, "the sky goes back to the plain night");
  await s.run(10);
  assert.equal(NM.fw.on, false, "once a night");
  assert.equal(s.stats().bad, 0, "four tones only");
  /* a weekday: no show */
  NM.today = () => D(2026, 12, 16);
  NM.startNight();
  assert.equal(NM.S.fw, null);
  NM.S.coins = 1; await s.run(10);
  assert.equal(NM.fw.on, false);
});

test("night-market: the fortune teller's stick costs a coin, says only good things, one a night", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), g = s.get("game").g;
  assert.equal(NM.FORTUNES.length, 16);
  for (const [zh, en] of NM.FORTUNES) { assert.ok(g.wrap(zh, 102).length <= 2, zh); assert.ok(g.wrap(en, 102).length <= 2, en); }
  const seen = new Set(); for (let n = 1; n <= 16; n++) seen.add(NM.fortuneOf(n));
  assert.equal(seen.size, 16, "sixteen nights, sixteen sticks");
  assert.notEqual(NM.fortuneOf(1), NM.fortuneOf(2));
  const st = NM.stall("fortune"), coins = NM.S.coins;
  assert.ok(NM.keeperOf(st), "the fortune teller has a face");
  let done = NM.tellFortune(st);
  await s.tap("a", 10);                          /* 抽一支（1 币） */
  assert.equal(NM.S.coins, coins - 1);
  assert.deepEqual(NM.S.fortune, { night: NM.S.night, i: NM.fortuneOf(NM.S.night) });
  await s.run(90); await s.tap("a", 10);
  await done;
  assert.deepEqual(s.store.save.fortune, NM.S.fortune, "saved");
  done = NM.tellFortune(st);                     /* again the same night: the same slip, free */
  for (let i = 0; i < 6; i++) await s.tap("a", 20);
  await done;
  assert.equal(NM.S.coins, coins - 1, "no second coin");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: the stalls sit inside the map, one lane each, none overlapping", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM");
  for (const row of [0, 1]) {
    const lane = NM.STALLS.filter((st) => st.row === row).sort((a, b) => a.x - b.x);
    for (let i = 0; i < lane.length; i++) {
      assert.ok(lane[i].x >= 0 && lane[i].x + lane[i].w <= NM.MAP_W, lane[i].id + " inside the map");
      if (i) assert.ok(lane[i].x >= lane[i - 1].x + lane[i - 1].w, lane[i].id + " clear of " + lane[i - 1].id);
      const walk = NM.WALK[row];
      assert.ok(lane[i].x + lane[i].w / 2 >= walk.x && lane[i].x + lane[i].w / 2 <= walk.x + walk.w, lane[i].id + " can be walked up to");
    }
  }
  assert.ok(NM.stall("pusher") && NM.stall("skate") && !NM.stall("skate").closed, "the coin pusher, and the skate rental across from it");
});

test("night-market: about one night in three a goose walks the ring toss; ringing it pays big and it runs off", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game"), g = game.g;
  let n = 0;
  for (let i = 0; i < 300; i++) { NM.startNight(); if (NM.S.goose) n++; }
  assert.ok(n > 300 * 0.25 && n < 300 * 0.45, "goose nights: " + n + " of 300");
  for (const text of ["套圈摊来了一只鹅", "Goose at the ring toss"]) assert.ok(g.measure(text) <= 132, text);
  NM.S.goose = true; NM.S.coins = 5; NM.S.events = [];
  game.go("hoop", {}); await s.run(40);
  await s.tap("a", 4);                           /* the tip */
  const gs = NM.hoopGoose();
  assert.ok(gs && !gs.got, "the goose is on the mat");
  const before = gs.z; await s.run(120);
  assert.ok(gs.z !== before || gs.x !== 0, "it walks about");
  const tix = NM.S.tix;
  NM.hoopThrowAt(gs.x, gs.z);
  await s.run(60);
  assert.ok(gs.got, "a ring round its neck");
  assert.equal(NM.S.tix - tix, NM.HOOP_GOOSE, "it pays the goose's tickets");
  await s.run(120);
  assert.ok(gs.gone, "it runs off the mat with the ring");
  assert.equal(s.stats().bad, 0, "four tones only");
  /* a night without one */
  NM.S.goose = false; game.go("hoop", {}); await s.run(40);
  assert.equal(NM.hoopGoose(), null);
});

test("night-market: the coin pusher keeps every token, pays for what falls off the front, and its pile lasts the night", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM"), P = NM.pusher;
  const a = P.pile(1234), b = P.pile(1234);
  assert.deepEqual(a.toks.map((c) => [c.x, c.y, c.v]), b.toks.map((c) => [c.x, c.y, c.v]), "the same night, the same pile");
  assert.equal(a.toks.filter((c) => c.v === P.SILVER).length, 1, "one silver token");
  /* ten rounds of ten drops: nothing is made or lost, and a round pays a few tickets on average */
  const rnd = mulberry32(9), st = P.pile(77), dt = 1 / 60;
  let count = st.toks.length, paid = 0, rounds = 10;
  for (let r = 0; r < rounds; r++) {
    for (let k = 0; k < 10; k++) {
      for (let i = 0; i < 20 + Math.floor(rnd() * 50); i++) {
        const o = P.step(st, dt); count -= o.front.length + o.side.length; paid += o.front.reduce((x, c) => x + c.v, 0);
      }
      P.drop(st, rnd() * P.W); count++;
    }
    for (let i = 0; i < 240; i++) { const o = P.step(st, dt); count -= o.front.length + o.side.length; paid += o.front.reduce((x, c) => x + c.v, 0); }
    assert.equal(st.toks.length, count, "every token is on the floor or counted off an edge");
  }
  assert.ok(paid / rounds >= 4 && paid / rounds <= 12, "about " + (paid / rounds).toFixed(1) + " tickets a coin");
  for (const c of st.toks) assert.ok(c.y <= P.FRONT + P.TR && c.x > -P.TR && c.x < P.W + P.TR, "on the floor");
  /* in the game: a coin, ten tokens, the round ends and the pile is the same one next round */
  await s.tap("a", 40); await s.run(250);
  NM.S.coins = 5;
  const game = s.get("game");
  game.go("pusher", {}); await s.run(40);
  await s.tap("a", 4);                           /* the tip */
  const pile = NM.pile.st;
  for (let i = 0; i < 10; i++) await s.tap("a", 24);
  await s.run(300);
  assert.ok(NM.busy && NM.ownerSaid.stall === "pusher", "the round is over");
  await s.tap("a", 40);                          /* again (1 coin) */
  assert.equal(NM.pile.st, pile, "the pile stays");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: one or two carts come every night, an empty slot is benches; snacks are counted, film and cases are just for fun", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), g = s.get("game").g;
  const n = { 0: 0, 1: 0, 2: 0 }, seen = new Set();
  for (let k = 1; k <= 400; k++) {
    const c = NM.rollCarts(k);
    n[c.length]++; c.forEach((id) => seen.add(id));
    assert.equal(new Set(c).size, c.length, "never the same cart twice");
    assert.deepEqual(NM.rollCarts(k), c, "the same carts whenever that night comes");
  }
  assert.ok(n[0] === 0 && n[1] > 140 && n[2] > 140, JSON.stringify(n));
  NM.S.carts = ["seeds"];
  assert.ok(!NM.benches(NM.stall("cart1")) && NM.benches(NM.stall("cart2")), "a one-cart night: the second slot is benches");
  assert.equal(NM.stallName(NM.stall("cart2")), "长椅");
  assert.equal(seen.size, 4, "all four carts come round");
  NM.startNight();
  assert.deepEqual(NM.S.carts, NM.rollCarts(NM.S.night), "the night rolls its carts");
  for (let k = 0; k < 60; k++) {
    NM.S.carts = NM.rollCarts(k + 1);
    for (const l of NM.bannerFood(g, true)) assert.ok(g.measure(l) <= 132, l);
  }
  /* a snack: one coin, counted with the dishes */
  NM.S.carts = ["chestnut", "film"]; NM.S.coins = 5; NM.S.ate = {};
  assert.equal(NM.stallName(NM.stall("cart1")), "糖炒栗子");
  let done = NM.eat(NM.stall("cart1"));
  await s.tap("a", 10); await s.tap("a", 10);
  for (let i = 0; i < 8; i++) await s.tap("a", 20);
  await done;
  assert.equal(NM.S.coins, 4); assert.equal(NM.S.ate.chestnut, 1); assert.equal(NM.tasted(), 1);
  /* screen film: one coin, nothing counted */
  done = NM.eat(NM.stall("cart2"));
  await s.tap("a", 10); await s.tap("down", 2); await s.tap("a", 10);
  for (let i = 0; i < 8; i++) await s.tap("a", 20);
  await done;
  assert.equal(NM.S.coins, 3); assert.equal(NM.S.ate.film, undefined);
  /* a night with no cart: the slot is a parked cart and says so */
  NM.S.carts = [];
  assert.equal(NM.dishAt(NM.stall("cart1")), null);
  assert.equal(NM.keeperOf(NM.stall("cart1")), null);
  const st = NM.streetState(); st.p.x = 600; st.p.y = 150;
  await s.run(20);
  assert.equal(s.stats().bad, 0, "four tones only");
  /* the save keeps tonight's carts; unknown ones and repeats are dropped */
  const s2 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 2, coins: 3, carts: ["film", "nope", "film", "seeds", "cases"] } });
  await s2.run(20);
  assert.deepEqual(s2.get("NM").S.carts, ["film", "seeds"]);
});

/* an even, careful driver: aims a few points ahead on the course, brakes for the tight turn */
function autoDrive(R, kind, secs, look = 7) {
  const car = R.newCar(), K = R.KIND[kind];
  let laps = 0, off = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    const w = R.where(car.x, car.y), tgt = R.course[(w.i + look) % R.course.length];
    let d = Math.atan2(tgt.y - car.y, tgt.x - car.x) - car.a;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (R.drive(car, K, { gas: true, brake: false, steer: Math.abs(d) < 0.08 ? 0 : Math.sign(d) }, 1 / 60)) laps++;
    if (w.d > R.HALF) off++;
  }
  return { laps, off };
}

test("night-market: RC cars and boats pay a lap only for going all the way round", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM"), R = NM.rc;
  const car = autoDrive(R, "rc", R.DRIVE), boat = autoDrive(R, "boat", R.DRIVE);
  assert.ok(car.laps >= 4 && car.laps <= 7, "a good driver laps the car 4 to 7 times: " + car.laps);
  assert.ok(boat.laps >= 2 && boat.laps <= 4, "the boat drifts and is slower: " + boat.laps);
  assert.ok(car.laps * R.KIND.rc.pay >= NM.GREAT.rc, "a great drive sours the keeper");
  /* backing over the line and driving back over it pays nothing */
  const c = R.newCar(); let laps = 0;
  c.a = -Math.PI / 2;
  for (let i = 0; i < 60; i++) laps += R.drive(c, R.KIND.rc, { gas: true, brake: false, steer: 0 }, 1 / 60) ? 1 : 0;
  c.a = Math.PI / 2; c.vx = c.vy = 0;
  for (let i = 0; i < 120; i++) laps += R.drive(c, R.KIND.rc, { gas: true, brake: false, steer: 0 }, 1 / 60) ? 1 : 0;
  assert.equal(laps, 0, "no lap for a shortcut over the line");
  /* the scene: a round runs out its time and the keeper's word follows */
  const game = s.get("game");
  await s.tap("a", 40);
  NM.S.coins = 3; NM.S.tips.rc = 1;
  game.go("rc", {}); await s.run(40);
  await s.hold("a", 60);
  await s.run(R.DRIVE * 60 + 30);
  assert.ok(NM.ownerSaid && NM.ownerSaid.stall === "rc", "the round ends with the keeper's word");
  await s.tap("down", 2); await s.tap("a", 40);
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: the pets stall is free; a pat gets an answer and B goes back to the street", { timeout: 30000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game"), g = game.g, coins = NM.S.coins;
  for (const p of NM.PETS) for (const l of [0, 1]) assert.ok(g.measure(p.name[l]) <= 37, p.name[l] + " fits under its pen");
  NM.streetState().p.x = 100;
  game.go("pets", {}); await s.run(40);
  await s.tap("a", 10);              /* the tip */
  await s.tap("right", 4); await s.tap("a", 4);
  assert.ok(NM.pops.some((p) => p.text === "Peep!"), "the chicks peep");
  await s.tap("b", 40);
  const ps = NM.stall("pets"), p = NM.streetState().p;
  assert.ok(Math.abs(p.x - (ps.x + ps.w / 2)) < 50, "back on the street in front of the pets: " + p.x);
  assert.equal(NM.S.coins, coins, "looking is free");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: the little train runs the length of the market and back, waits at its station, stops for people", () => {
  const s = start({ w: 331, h: 359 });
  const NM = s.get("NM"), T = NM.TRAIN;
  const tr = NM.newTrain();
  let reachedEnd = false, steps = 0;
  while (tr.trips === 0 && steps++ < 20000) { NM.trainStep(tr, 1 / 60, {}); if (tr.x <= T.END + 0.01) reachedEnd = true; }
  assert.ok(reachedEnd && tr.trips === 1 && tr.mode === "wait" && tr.x === T.STATION, "one trip to the far end and back");
  assert.ok(steps / 60 > 40 && steps / 60 < 70, "a trip takes " + (steps / 60).toFixed(1) + " s");
  for (let i = 0; i < 60 * 30; i++) NM.trainStep(tr, 1 / 60, { hold: true });
  assert.equal(tr.mode, "wait", "someone at the station's window keeps it waiting");
  for (let i = 0; i < 60; i++) NM.trainStep(tr, 1 / 60, {});
  assert.equal(tr.mode, "go", "then it leaves");
  const x = tr.x;
  for (let i = 0; i < 120; i++) NM.trainStep(tr, 1 / 60, { block: (a, b) => b > x - 30 });
  assert.ok(Math.abs(tr.x - x) < 30 && tr.blocked > 1, "it waits for someone on the track ahead");
  assert.ok(NM.stall("train") && NM.stall("stage"), "the station and the stage close the two lanes");
  assert.ok(T.STATION >= NM.stall("train").x && T.STATION + T.LEN <= NM.stall("train").x + NM.stall("train").w, "it stops in front of its station");
});

test("night-market: a free ride on the train; the view follows it, B gets off, the station ends it", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), coins = NM.S.coins, st = NM.streetState(), ts = NM.stall("train");
  st.p.x = ts.x + ts.w / 2; st.p.y = 292; await s.run(10);
  for (let i = 0; i < 6000 && st.train.mode !== "wait"; i++) await s.run(1);
  await s.tap("a", 10); await s.tap("a", 10);        /* the window, then Ride */
  assert.ok(NM.streetState().ride, "on the train");
  await s.run(600);
  const mid = NM.streetState();
  assert.ok(mid.train.x < NM.TRAIN.STATION - 100 && Math.abs(mid.cam.x + 80 - NM.trainSeat(mid.train)) < 60, "the view follows the train");
  let n = 0;
  while (NM.streetState().ride && n++ < 6000) await s.run(1);
  const end = NM.streetState();
  assert.ok(!end.ride && Math.abs(end.p.x - (ts.x + ts.w / 2)) < 2 && end.p.y < 300, "back at the station's window");
  for (let i = 0; i < 6000 && end.train.mode !== "wait"; i++) await s.run(1);
  await s.tap("a", 10); await s.tap("a", 10);
  await s.run(400);
  await s.tap("b", 10);
  const off = NM.streetState();
  assert.ok(!off.ride && NM.walkable(off.p.x, off.p.y) && off.p.x < NM.TRAIN.STATION - 100, "B gets off on the spot: " + off.p.x);
  assert.equal(NM.S.coins, coins, "riding is free");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: about one night in three a show on the stage; watching is free and B goes back", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "en");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game"), g = game.g;
  const n = { "": 0, puppet: 0, acro: 0 };
  for (let i = 1; i <= 600; i++) n[NM.rollShow(i)]++;
  assert.ok(n.puppet + n.acro > 600 * 0.27 && n.puppet + n.acro < 600 * 0.43, "show nights: " + JSON.stringify(n));
  assert.ok(n.puppet > 60 && n.acro > 60, "both kinds");
  for (const k of ["puppet", "acro"]) for (const l of [0, 1]) assert.ok(g.measure(NM.SHOWS[k].banner[l]) <= 132, NM.SHOWS[k].banner[l]);
  for (const b of NM.SHOW_BEATS) for (const l of [1, 2]) assert.ok(g.measure(b[l]) <= 150, b[l]);
  for (const a of NM.SHOW_ACTS) for (const l of [0, 1]) assert.ok(g.measure(a[l]) <= 150, a[l]);
  /* the busiest opening word still fits on the screen */
  NM.S.events = ["shots", "wind"]; NM.S.goose = true; NM.S.show = "puppet"; NM.S.carts = ["film", "chestnut"]; NM.S.fw = "weekend";
  const rows = NM.bannerRows(g);
  assert.ok(rows.length <= 8 && rows.every((r) => g.measure(r) <= 136), "banner rows: " + rows.length);
  const coins = NM.S.coins;
  for (const kind of ["puppet", "acro"]) {
    NM.S.show = kind;
    game.go("show", {}); await s.run(60);
    await s.tap("a", 10);            /* the tip, the first time */
    await s.run(60 * 25);            /* the whole story once: the people clap */
    await s.tap("b", 40);
    const p = NM.streetState().p, sg = NM.stall("stage");
    assert.ok(Math.abs(p.x - (sg.x + sg.w / 2)) < 50 && p.y < 200, kind + ": back in front of the stage");
  }
  assert.equal(NM.S.coins, coins, "watching is free");
  assert.equal(s.stats().bad, 0, "four tones only");
});

test("night-market: a night begun by an older version gets its carts and show when the save loads", async () => {
  const store = { save: { v: 1, night: 9, coins: 12, tix: 3, events: [], owned: {}, caps: {}, tips: {} } };
  const s = start({ w: 331, h: 359 }, "en", store);
  await s.run(20);
  const NM = s.get("NM");
  assert.deepEqual(JSON.parse(JSON.stringify(NM.S.carts)), JSON.parse(JSON.stringify(NM.rollCarts(9))), "carts rolled for night 9");
  assert.equal(NM.S.show, NM.rollShow(9), "the show rolled for night 9");
  const store2 = { save: { v: 1, night: 9, coins: 12, carts: [], show: "" } };
  const s2 = start({ w: 331, h: 359 }, "en", store2);
  await s2.run(20);
  assert.ok(s2.get("NM").S.carts.length >= 1, "a night saved with no carts gets them now: never a night with no cart");
});

test("night-market: a festival night by the phone's date: its name, its dish on the first food stall, lanterns, a moon", { timeout: 60000 }, async () => {
  const s = start({ w: 390, h: 844 }, "zh");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game"), g = game.g, D = (y, m, d) => new Date(y, m - 1, d, 20);
  /* the dates, checked against the runtime's lunar table by hand: 除夕 and 初一 2027, 元宵, 端午, 七夕, 中秋 */
  assert.equal(NM.festOf(D(2027, 2, 5)), "spring"); assert.equal(NM.festOf(D(2027, 2, 6)), "spring");
  assert.equal(NM.festOf(D(2026, 3, 3)), "yuanxiao"); assert.equal(NM.festOf(D(2026, 6, 19)), "duanwu");
  assert.equal(NM.festOf(D(2026, 8, 19)), "qixi"); assert.equal(NM.festOf(D(2026, 9, 25)), "zhongqiu");
  assert.equal(NM.festOf(D(2026, 12, 14)), ""); assert.equal(NM.festOf(D(2041, 2, 1)), "");
  let days = 0;
  for (let t = +D(2026, 1, 1); t < +D(2041, 1, 1); t += 86400000) if (NM.festOf(new Date(t))) days++;
  assert.equal(days, 15 * 6, "six festival days a year, 2026 to 2040");
  NM.today = () => D(2026, 9, 25); NM.startNight();
  assert.equal(NM.S.fest, "zhongqiu");
  assert.equal(NM.dishAt(NM.STALLS.filter((x) => x.food === 0)[0]).id, "mooncake", "the first food stall sells mooncakes");
  assert.ok(NM.lamps());
  for (const k in NM.FESTS) {
    NM.S.fest = k;
    for (const lang of ["zh", "en"]) {
      const title = (lang === "zh" ? "第 199 晚 · " : "Night 199 · ") + NM.FESTS[k].name[lang === "zh" ? 0 : 1];
      assert.ok(g.measure(title) <= 136, title);
    }
    assert.ok(NM.ART["food_" + NM.FESTS[k].food.id], k + " has a picture");
    for (const l of NM.bannerFood(g)) assert.ok(g.measure(l) <= 132, l + " " + g.measure(l) + " " + k);
  }
  /* the festival dish costs a coin and is not one of the everyday dishes counted */
  NM.S.fest = "duanwu"; NM.S.coins = 5; NM.S.ate = {};
  const done = NM.eat(NM.STALLS.filter((x) => x.food === 0)[0]);
  await s.tap("a", 10); await s.tap("a", 10);
  for (let i = 0; i < 8; i++) await s.tap("a", 20);
  await done;
  assert.equal(NM.S.coins, 4); assert.equal(NM.S.ate.zongzi, 1); assert.equal(NM.tasted(), 0);
  NM.S.fest = "yuanxiao"; game.go("street", {}); await s.run(60);
  NM.today = () => D(2026, 12, 14); NM.startNight();
  assert.equal(NM.S.fest, "", "an everyday night");
  assert.equal(s.stats().bad, 0, "four tones only");
  /* the save keeps the night's festival; anything else is dropped */
  const s2 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 2, fest: "qixi" } });
  await s2.run(20); assert.equal(s2.get("NM").S.fest, "qixi");
  const s3 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 2, fest: "halloween" } });
  await s3.run(20); assert.equal(s3.get("NM").S.fest, "");
});

test("night-market: a forum reply may ask for a stall; first come, first served, and the keeper takes their look", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh");
  await s.run(20);
  const NM = s.get("NM"), P = s.get("NMPeople"), g = s.get("game").g;
  const e = (id, seed, stall) => Object.assign(P.makeEntry(id, P.seeded(seed), ["你好"]), stall ? { stall } : {});
  NM.FORUM = [NM.FORUM[0], e("甲", 31, "hoop"), e("乙", 32, "tofu"), e("丙", 33, "hoop"), e("丁", 34, "nope"), e("甲", 35, "fish"), e("戊", 36)];
  const c = NM.claims();
  assert.deepEqual(Object.keys(c).sort(), ["hoop", "tofu"], "one stall per ID; a stall the game lacks is ignored");
  assert.equal(c.hoop.id, "甲", "the first reply keeps the ring toss");
  assert.ok(P.checkEntry(NM.FORUM[1]).entry, "a stall in the reply leaves its key as it was");
  /* the keeper wears the forum person's look; a game stall's keeper no longer walks the street */
  const k = NM.keeperOf(NM.stall("hoop"));
  assert.equal(k.who.id, "甲"); assert.equal(P.encode(k.look), P.encode(P.seeded(31)));
  assert.ok(NM.keeperPic(NM.stall("hoop"), "street"));
  assert.equal(NM.promptName(g, NM.stall("hoop")), "甲的套圈");
  assert.equal(NM.promptName(g, NM.stall("balloon")), "打气球");
  for (let i = 0; i < 20; i++) assert.ok(!NM.pickCast().some((w) => w.forum && w.id === "甲" && w.stall === "hoop"));
  /* a dish keeps its keeper whichever stall sells it */
  NM.foodTonight = () => [NM.food("haws"), NM.food("tofu")];
  assert.equal(NM.keeperOf(NM.STALLS.filter((x) => x.food === 1)[0]).who.id, "乙");
  assert.equal(NM.keeperOf(NM.STALLS.filter((x) => x.food === 0)[0]).who, undefined);
  /* the character page offers exactly the stalls the game can give */
  const page = read("special/floor-market/index.html"), block = page.slice(page.indexOf("var STALLS = ["), page.indexOf("window.LOPDA_FM_STALLS"));
  const ids = [...block.matchAll(/\["([a-z0-9]+)", "/g)].map((m) => m[1]);
  assert.deepEqual(ids.slice().sort(), NM.claimable().slice().sort());
});

test("night-market: New Year music from 除夕 to 元宵, every tune parses", async () => {
  const s = start({ w: 331, h: 359 });
  await s.run(20);
  const NM = s.get("NM");
  const D = (y, m, d) => new Date(y, m - 1, d);
  /* 2027: 初一 is 6 February, so 除夕 is the 5th; 元宵 is 20 February */
  assert.equal(NM.newYearWeeks(D(2027, 2, 4)), false, "the day before 除夕");
  assert.equal(NM.newYearWeeks(D(2027, 2, 5)), true, "除夕");
  assert.equal(NM.newYearWeeks(D(2027, 2, 12)), true);
  assert.equal(NM.newYearWeeks(D(2027, 2, 20)), true, "元宵");
  assert.equal(NM.newYearWeeks(D(2027, 2, 21)), false, "the day after 元宵");
  assert.equal(NM.newYearWeeks(D(2026, 12, 15)), false);
  NM.today = () => D(2027, 2, 8);
  assert.equal(NM.song("title"), NM.MUSIC.spring);
  assert.equal(NM.song("street"), NM.MUSIC.springSt);
  NM.today = () => D(2027, 5, 8);
  assert.equal(NM.song("title"), NM.MUSIC.title);
  assert.equal(NM.song("street"), NM.MUSIC.street);
  global.window = global.window || {};
  createRequire(import.meta.url)(join(ROOT, "runtime/chip.js"));
  for (const [k, song] of Object.entries(NM.MUSIC)) {
    const r = global.window.LopdaChip.parse(song);
    assert.ok(r && !r.error, k + ": " + (r && r.error));
  }
});

test("night-market: skates and a board for a coin, twice as fast, and a fast bump knocks you both down", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), g = s.get("game").g;
  assert.equal(NM.stallName(NM.stall("skate")), "轮滑滑板");
  assert.ok(NM.claimable().includes("skate"), "a forum person may keep the rental");
  /* the rules: speed up to about twice walking, coast to a stop when you let go */
  for (const k of ["skates", "board"]) {
    let v = { x: 0, y: 0 };
    for (let i = 0; i < 120; i++) v = NM.glide(v, 1, 0, 1 / 60, k);
    assert.ok(NM.speed(v) >= 1.9 * NM.WALK_SPEED && NM.speed(v) <= 2.2 * NM.WALK_SPEED, k + " " + NM.speed(v));
    let n = 0; while (NM.speed(v) > 0 && n < 600) { v = NM.glide(v, 0, 0, 1 / 60, k); n++; }
    assert.ok(n > 30 && n < 180, k + " coasts " + n + " frames");
  }
  const walker = (x, y) => ({ who: { look: NM.me().look }, x, y, vx: 0, vy: 0, sp: 0, ph: 0 });
  assert.equal(NM.bump({ x: 0, y: 0, v: { x: 50, y: 0 } }, [walker(5, 0)]), null, "slow: you roll past");
  assert.ok(NM.bump({ x: 0, y: 0, v: { x: 90, y: 0 } }, [walker(5, 0)]), "fast: a bump");
  assert.equal(NM.bump({ x: 0, y: 0, v: { x: 90, y: 0 } }, [walker(-5, 0)]), null, "never someone behind you");
  assert.equal(NM.bump({ x: 0, y: 0, v: { x: 90, y: 0 } }, [Object.assign(walker(5, 0), { who: null, pet: "cat" })]), null, "cats and dogs dodge");
  const side = NM.walkFrames(NM.me(), 2)[0], lying = NM.lying(side);
  assert.equal(lying.w, side.h); assert.ok(lying.h <= side.w);
  /* renting: one coin, skates on */
  NM.S.coins = 5; NM.S.wheels = ""; NM.S.wheelsOn = false;
  let done = NM.rentWheels();
  await s.tap("a", 10); await s.tap("a", 10); await s.tap("a", 10);
  await done;
  assert.equal(NM.S.coins, 4); assert.equal(NM.S.wheels, "skates"); assert.equal(NM.onWheels(), "skates");
  /* on the street: roll right along the lower lane, faster than walking */
  NM.S.wheels = "board"; NM.S.wheelsOn = true;
  const st = NM.streetState(), p = st.p;
  st.crowd.length = 0; p.x = 300; p.y = 310; p.v = { x: 0, y: 0 }; p.fall = 0; p.safe = 0;
  await s.hold("right", 90);
  assert.ok(NM.speed(p.v) > 1.5 * NM.WALK_SPEED || p.x > 400, "rolling fast: " + p.x);
  /* someone ahead: you both go down */
  const w = walker(0, 0); w.who = st.cast[0];
  p.x = 300; p.y = 310; p.v = { x: 110, y: 0 }; p.safe = 0;
  w.x = 312; w.y = 310; st.crowd.push(w);
  await s.hold("right", 4);
  assert.ok(w.down > 0, "they fall"); assert.ok(p.fall > 0, "you fall");
  for (const lang of ["zh", "en"]) for (const l of [["哎哟！", "Ow!"], ["哎呀……", "Oops..."]]) assert.ok(g.measure(l[lang === "zh" ? 0 : 1]) < 60);
  await s.run(200);
  assert.ok(!(p.fall > 0) && !(w.down > 0), "and get up again");
  assert.equal(s.stats().bad, 0, "four tones only");
  /* the rental is for one night; the save keeps it until then */
  NM.startNight();
  assert.equal(NM.S.wheels, ""); assert.equal(NM.onWheels(), null);
  const s2 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 3, wheels: "board", wheelsOn: true } });
  await s2.run(20); assert.equal(s2.get("NM").onWheels(), "board");
  const s3 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 3, wheels: "jetpack", wheelsOn: true } });
  await s3.run(20); assert.equal(s3.get("NM").onWheels(), null);
});

test("night-market: the claw machine: two goes a coin, a weak claw, the toys go on a page of the shelf", { timeout: 60000 }, async () => {
  const s = start({ w: 331, h: 359 }, "zh");
  await s.run(20); await s.tap("a", 40); await s.run(250);
  const NM = s.get("NM"), game = s.get("game"), g = game.g;
  const st0 = NM.stall("claw");
  assert.equal(st0.scene, "claw"); assert.equal(NM.stallName(st0), "抓娃娃");
  assert.ok(NM.claimable().includes("claw"));
  assert.ok(NM.STALLS.every((x) => !x.closed), "no stall on the street is for rent any more");
  assert.ok(NM.clawHold(0) >= 0.7 && NM.clawHold(7) < 0.3, "grip the middle or it slips");
  /* most goes close weakly; a hard go holds a toy in the middle; after PITY misses a centred grip always holds */
  assert.equal(NM.clawGrip(0, 0, 0.9), NM.CLAW.WEAK);
  assert.equal(NM.clawGrip(0, 0, 0.1), NM.clawHold(0));
  assert.equal(NM.clawGrip(2, NM.CLAW.PITY, 0.9), 1);
  assert.ok(NM.clawGrip(6, NM.CLAW.PITY, 0.9) < 0.5, "even then, off centre it may slip");
  { let sum = 0; for (let k = 0; k < 1000; k++) sum += NM.clawGrip(0, 0, k / 1000); sum /= 1000;
    assert.ok(sum > 0.18 && sum < 0.35, "a well aimed go wins about one time in four: " + sum); }
  for (let k = 0; k < 20; k++) {
    const heap = NM.clawHeap({ next: Math.random });
    assert.equal(heap.length, 11);
    for (const o of heap) assert.ok(o.y <= NM.CLAW.FLOOR && o.x > NM.CLAW.CHUTE + 6 && o.x < 150 && NM.plushOf(o.k), JSON.stringify(o));
  }
  for (const P of NM.PLUSH) for (const lang of [0, 1]) assert.ok(g.measure([P.zh, P.en][lang]) <= 60, P.id);
  /* a go that holds: the toy rides to the chute and is yours */
  for (let i = 0; i < 8 && game.top(); i++) await s.tap("b", 10);   /* the night's opening word */
  NM.S.coins = 5; NM.S.plush = {};
  const rnd = NM.rnd;
  game.go("claw", {}); await s.run(40);
  assert.equal(NM.current, "claw");
  await s.tap("a", 4);   /* the tip */
  let c = NM.clawState();
  const target = c.toys.slice().sort((a, b) => a.y - b.y)[0];
  c.set(target.x);
  NM.rnd = { next: () => 0 };
  await s.tap("a", 2);
  for (let i = 0; i < 600 && NM.clawState().mode !== "move"; i++) await s.run(1);
  c = NM.clawState();
  assert.equal(c.tries, 1); assert.deepEqual(c.won, [target.k], "won the toy");
  assert.equal(NM.S.plush[target.k], 1);
  assert.equal(NM.S.clawMiss, 0, "a win starts the count again");
  /* a go that slips: the toy falls back, nothing won */
  const t2 = c.toys.filter((o) => !o.gone).sort((a, b) => a.y - b.y)[0];
  c.set(t2.x + 6);
  NM.rnd = { next: () => 0.99 };
  await s.tap("a", 2);
  for (let i = 0; i < 600 && !NM.busy; i++) await s.run(1);
  NM.rnd = rnd;
  assert.ok(NM.busy, "two goes, then the round is over");
  assert.ok(!t2.held && !t2.fall);
  assert.equal(NM.S.clawMiss, 1, "the machine counts the go that won nothing");
  assert.equal(s.stats().bad, 0, "four tones only");
  await s.tap("b", 40); await s.run(40);
  /* the shelf at home: down from the capsules, the soft toys */
  assert.equal(NM.shelfNav(12, 0, 1, true), 20);
  assert.equal(NM.shelfNav(17, 0, 1, true), 22);
  assert.ok(NM.shelfNav(20, 0, -1, true) >= 12 && NM.shelfNav(20, 0, -1, true) < 20);
  assert.equal(NM.shelfNav(20, 0, 1, true), 23); assert.equal(NM.shelfNav(25, 1, 0, true), 25);
  assert.equal(NM.shelfNav(12, 0, 1, false), 12, "the counter has no second page");
  const i = NM.PLUSH.findIndex((P) => P.id === target.k);
  game.go("shelf", { sel: 20 + i }); await s.run(20);
  await s.tap("a", 20);
  const toy = NM.toyFor(20 + i); toy.init(); toy.update(0.016, { aPress: true, drag: 0 }); toy.draw(g);
  assert.equal(s.stats().bad, 0, "four tones only");
  /* the save keeps what you won */
  const s2 = start({ w: 331, h: 359 }, "en", { save: { v: 1, night: 3, plush: { p_duck: 2 } } });
  await s2.run(20); assert.equal(s2.get("NM").S.plush.p_duck, 2);
});
