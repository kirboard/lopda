// The forum residents' roster: registry/roster.json, runtime/roster.js (what one app may see) and PAD.roster in
// sdk/pad-shim.js (SPEC.md 6.11, decisions.md section 111); the Night Market's side is in night-market.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { ROOT, read, runScript } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const R = require(join(ROOT, "runtime/roster.js"));
const P = require(join(ROOT, "registry/apps/night-market/src/60-people.js"));
const FONT = JSON.parse(read("sdk/fonts/lopix12.json"));
const glyphs = FONT.glyphs || FONT;
const has = (ch) => ch === " " || Object.prototype.hasOwnProperty.call(glyphs, ch);
const DOC = JSON.parse(read("registry/roster.json"));
const look = P.encode(P.seeded(4));

test("roster.json: every entry passes the character page's rules, IDs once each, homes are store apps, floors in order", () => {
  assert.equal(DOC.v, 1);
  assert.ok(Array.isArray(DOC.people) && DOC.people.length >= 1);
  const ids = new Set();
  let floor = 0;
  for (const x of DOC.people) {
    const reply = { v: x.v, id: x.id, look: x.look, lines: x.lines };
    if ("npc" in x) reply.npc = x.npc;
    reply.k = x.k;
    const r = P.checkEntry(reply, has);
    assert.ok(!r.err, `${x.id}: ${JSON.stringify(r)}`);
    assert.ok(R.entry(x), `${x.id}: the runtime reads it`);
    assert.ok(!ids.has(x.id), `${x.id} is listed twice`); ids.add(x.id);
    assert.equal(typeof x.home, "string", `${x.id}: home`);
    assert.ok(existsSync(join(ROOT, "registry/apps", x.home, "manifest.json")), `${x.id}: ${x.home} is a store app`);
    assert.deepEqual(Object.keys(x).filter((k) => !["v", "id", "look", "lines", "npc", "k", "home", "floor"].includes(k)), [], x.id);
    if (x.floor !== undefined) { assert.ok(Number.isInteger(x.floor) && x.floor > floor, `${x.id}: floor ${x.floor} after ${floor}`); floor = x.floor; }
  }
  assert.equal(DOC.people[0].id, "屋大维", "the opening post comes first");
});

test("roster.js: its key is the people engine's", () => {
  for (const x of DOC.people) assert.equal(R.key(x), x.k, x.id);
  for (let i = 0; i < 50; i++) {
    const e = P.makeEntry("路人" + i, P.encode(P.seeded(i + 1)), ["第" + i + "句", "Hi " + i], i % 2 === 0);
    assert.equal(R.key(e), e.k);
  }
});

test("roster.js: an app sees those who said yes and those who signed up in it, in join order, the reply's fields only", () => {
  const a = Object.assign(P.makeEntry("甲", look, ["一"]), { home: "night-market", floor: 3 });
  const b = Object.assign(P.makeEntry("乙", look, ["二"], true), { home: "night-market", floor: 5 });
  const c = Object.assign(P.makeEntry("丙", look, ["三"]), { home: "midlife" });
  const d = Object.assign(P.makeEntry("丁", look, [], true), { home: "midlife" });
  const doc = { v: 1, people: [a, b, c, d] };
  assert.deepEqual(R.forApp(doc, "night-market").map((e) => e.id), ["甲", "乙", "丁"]);
  assert.deepEqual(R.forApp(doc, "midlife").map((e) => e.id), ["乙", "丙", "丁"]);
  assert.deepEqual(R.forApp(doc, "paint").map((e) => e.id), ["乙", "丁"], "an app nobody signed up in sees the yeses only");
  assert.deepEqual(R.forApp(doc).map((e) => e.id), ["乙", "丁"]);
  const seen = R.forApp(doc, "night-market");
  assert.deepEqual(Object.keys(seen[0]), ["v", "id", "look", "lines", "k"], "no home, no floor, no npc when it is not a yes");
  assert.deepEqual(Object.keys(seen[1]), ["v", "id", "look", "lines", "npc", "k"]);
  seen[0].lines.push("x");
  assert.deepEqual(a.lines, ["一"], "a copy, not the roster's own array");
});

test("roster.js: a yes added by hand, a wrong shape or a second entry for an ID is left out", () => {
  const plain = Object.assign(P.makeEntry("甲", look, ["一"]), { home: "midlife" });
  const forged = Object.assign({}, plain, { npc: true });
  assert.deepEqual(R.forApp({ v: 1, people: [forged] }, "night-market"), [], "npc without its key");
  const yes = Object.assign(P.makeEntry("乙", look, ["二"], true), { home: "midlife" });
  const bad = [
    null, 3, "x", [], Object.assign({}, yes, { v: 2 }), Object.assign({}, yes, { id: "" }), Object.assign({}, yes, { lines: "二" }),
    Object.assign({}, yes, { lines: ["a", "b", "c", "d"] }), Object.assign({}, yes, { npc: "yes" }), Object.assign({}, yes, { k: "0000" }),
    Object.assign({}, yes, { look: 5 }), Object.assign({}, yes, { id: "x".repeat(65) })
  ];
  for (const x of bad) assert.equal(R.entry(x), null, JSON.stringify(x));
  // the first entry for an ID wins, even where this app cannot see it, so a later copy cannot slip in under the same name
  const again = Object.assign(P.makeEntry("甲", look, ["改"], true), { home: "midlife" });
  assert.deepEqual(R.forApp({ v: 1, people: [plain, again] }, "paint"), []);
  assert.deepEqual(R.forApp({ v: 1, people: [yes, Object.assign({}, yes)] }, "paint").length, 1);
  for (const doc of [null, undefined, 1, "x", [], {}, { v: 2, people: [yes] }, { v: 1, people: "x" }]) assert.deepEqual(R.forApp(doc, "paint"), []);
  const many = { v: 1, people: Array.from({ length: R.MAX_PEOPLE + 5 }, (_, i) => P.makeEntry("p" + i, look, [], true)) };
  assert.equal(R.forApp(many, "paint").length, R.MAX_PEOPLE);
});

test("PAD.roster: frozen copies when the runtime hands it over, undefined on older runtimes", () => {
  const shim = (opts) => { const ctx = runScript("sdk/pad-shim.js", { parent: { postMessage() {} }, addEventListener() {}, setTimeout }); ctx.lopdaPadShim(opts); return ctx.PAD; };
  assert.equal(shim().roster, undefined);
  assert.equal(shim({ lang: "zh" }).roster, undefined);
  assert.equal(shim({ roster: "x" }).roster, undefined);
  const people = R.forApp(DOC, "night-market");
  const PAD = shim({ roster: people.concat([null, { id: 1 }]) });
  assert.equal(PAD.roster.length, people.length, "anything not shaped like an entry is dropped");
  assert.ok(Object.isFrozen(PAD.roster) && Object.isFrozen(PAD.roster[0]) && Object.isFrozen(PAD.roster[0].lines));
  assert.deepEqual(JSON.parse(JSON.stringify(PAD.roster)), JSON.parse(JSON.stringify(people)));
  assert.deepEqual(shim({ roster: [] }).roster.length, 0);
});

test("lopdaWrapApp: the roster goes into the page, and a line cannot end its script", () => {
  const { lopdaWrapApp: wrap } = runScript("sdk/pad-shim.js", {});
  const e = { v: 1, id: "a</script><b>", look, lines: ["x\u2028y"], k: "0" };
  const out = wrap("<p>x</p>", { lang: "zh", roster: [e] });
  const script = out.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script[1].includes("\\u003c/script>"), "< escaped");
  assert.ok(!script[1].includes("\u2028") && script[1].includes("\\u2028"));
  assert.doesNotThrow(() => new (require("node:vm").Script)(script[1]));
  const m = script[1].match(/\)\((\{[\s\S]*\})\);$/);
  assert.deepEqual(JSON.parse(m[1]).roster, [e], "the same entry once read back");
  assert.ok(wrap("<p>x</p>", { roster: "x" }).includes(")();"), "only an array");
});

test("the runtime loads roster.js, caches roster.json and hands each app its people", () => {
  const sw = read("runtime/sw.js"), html = read("runtime/index.html"), store = read("runtime/apps/store.js");
  assert.ok(sw.includes('"roster.js"') && sw.includes('"../registry/roster.json"'));
  assert.ok(html.includes('<script src="roster.js"></script>'));
  assert.ok(html.indexOf("roster.js") < html.indexOf("apps/store.js"), "before the store");
  assert.match(store, /forApp\(rosterDoc,\s*a\.id\)/);
  assert.match(read("sdk/dev.html"), /forApp\(rosterDoc, appId\)/);
});

test("an app that reads PAD.roster carries the letters of everyone it may see in its font (bundle it again after a new person)", async () => {
  const { rosterText, appText } = await import(join(ROOT, "tools/lo-game-lib.mjs"));
  const { readdirSync } = await import("node:fs");
  let readers = 0;
  for (const id of readdirSync(join(ROOT, "registry/apps"))) {
    const file = join(ROOT, "registry/apps", id, "index.html");
    if (!existsSync(file)) continue;
    const html = read(join("registry/apps", id, "index.html"));
    if (!/PAD\.roster/.test(appText(html))) continue;
    readers++;
    const m = html.match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/);
    assert.ok(m, `${id} has a font block`);
    const glyphs = JSON.parse(m[1]).glyphs;
    const missing = [...new Set(rosterText(id))].filter((ch) => ch !== " " && !glyphs[ch]);
    assert.deepEqual(missing, [], `${id}: run node tools/bundle-app.mjs registry/apps/${id}`);
  }
  assert.ok(readers >= 1, "the night market reads it");
});
