// runtime/cheats.js (1.21.0, SPEC.md 2.1): the rules for an app's declared cheats and save paths,
// shared by the store, the Terminal and tools/check-app.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript } from "./helpers.mjs";

const K = runScript("runtime/cheats.js", {}).LopdaCheats;
const plain = (v) => JSON.parse(JSON.stringify(v));
const cheat = (extra) => Object.assign({ id: "c", zh: "甲", en: "A", ops: [{ op: "set", path: "s.x", value: 1 }] }, extra);

test("parsePath reads dots and brackets and refuses prototype keys", () => {
  assert.deepEqual(plain(K.parsePath("a.b[0].c")), ["a", "b", "0", "c"]);
  assert.equal(K.parsePath(""), null);
  assert.equal(K.parsePath("a..b"), null);
  assert.equal(K.parsePath("a[x]"), null);
  for (const bad of ["__proto__", "a.prototype", "a.constructor.b"]) assert.equal(K.parsePath(bad), null, bad);
});

test("setPath creates objects and grows arrays only by the next index", () => {
  const o = { a: [1] };
  assert.equal(K.setPath(o, ["b", "c"], 2, {}).ok, false);
  assert.equal(K.setPath(o, ["b", "c"], 2, { create: true }).ok, true);
  assert.equal(K.setPath(o, ["a", "1"], 5, { create: true }).ok, true);
  assert.equal(K.setPath(o, ["a", "3"], 5, { create: true }).ok, false);
  assert.equal(K.setPath(o, ["a", "x"], 5, { create: true }).ok, false);
  assert.equal(K.setPath(o, ["b", "c", "d"], 1, { create: true }).ok, false, "a number is not a container");
  assert.deepEqual(plain(o), { a: [1, 5], b: { c: 2 } });
});

test("validate accepts the documented example and copies it", () => {
  const list = [
    { id: "unlock-all", zh: "解锁所有奖品", en: "Unlock every prize", ops: [{ op: "merge", path: "save.owned", value: { fan: 1, kite: 1 } }] },
    { id: "tickets", zh: "票数设为 N", en: "Set tickets to N", arg: { type: "int", min: 0, max: 99999 }, ops: [{ op: "set", path: "save.tix", value: "$arg" }] },
    { id: "mode", zh: "模式", en: "Mode", arg: { type: "choice", choices: ["easy", "hard"] }, ops: [{ op: "set", path: "save.mode", value: { m: "$arg" } }] },
    { id: "coins", zh: "加币", en: "Add coins", arg: { type: "int", min: 1, max: 9 }, ops: [{ op: "add", path: "save.coins", value: "$arg" }] },
    { id: "tags", zh: "标签", en: "Tags", ops: [{ op: "union", path: "save.tags", value: ["a", "b"] }] },
  ];
  const r = K.validate(list);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.notEqual(r.cheats, list);
  assert.deepEqual(plain(r.cheats), list);
});

test("validate names every broken rule", () => {
  const cases = [
    [{}, /must be an array/],
    [[], /1-16 cheats/],
    [Array.from({ length: 17 }, (_, i) => cheat({ id: "c" + i })), /1-16 cheats/],
    [[cheat({ id: "A" })], /id must match/],
    [[cheat(), cheat()], /used twice/],
    [[cheat({ zh: "" })], /zh must be/],
    [[cheat({ en: "x".repeat(61) })], /en must be/],
    [[cheat({ en: "😀" })], /no emoji/],
    [[cheat({ extra: 1 })], /extra is not a field/],
    [[cheat({ ops: [] })], /1-32 ops/],
    [[cheat({ ops: [{ op: "set", path: "s.x" }] })], /value is missing/],
    [[cheat({ ops: [{ op: "merge", path: "s.x", value: 1 }] })], /merge needs an object/],
    [[cheat({ ops: [{ op: "union", path: "s.x", value: 1 }] })], /union needs an array/],
    [[cheat({ ops: [{ op: "add", path: "s.x", value: "1" }] })], /add needs a number/],
    [[cheat({ ops: [{ op: "set", path: "s.x", value: "$arg" }] })], /declares no arg/],
    [[cheat({ arg: { type: "int", min: 5, max: 1 }, ops: [{ op: "set", path: "s.x", value: "$arg" }] })], /min <= max/],
    [[cheat({ arg: { type: "choice", choices: [] }, ops: [{ op: "set", path: "s.x", value: "$arg" }] })], /1-32 choices/],
    [[cheat({ arg: { type: "choice", choices: ["a"] }, ops: [{ op: "add", path: "s.x", value: "$arg" }] })], /needs an int arg/],
    [[cheat({ arg: { type: "text" }, ops: [{ op: "set", path: "s.x", value: "$arg" }] })], /int or choice/],
    [[cheat({ ops: [{ op: "set", path: "s.x", value: "x".repeat(17000) }] })], /at most 16384/],
  ];
  for (const [list, want] of cases) {
    const r = K.validate(list);
    assert.equal(r.ok, false, String(want));
    assert.match(r.errors.join("\n"), want);
  }
});

test("argOf checks the value against the arg", () => {
  const int = { arg: { type: "int", min: 0, max: 10 } }, choice = { arg: { type: "choice", choices: ["a", "b"] } };
  assert.deepEqual(plain(K.argOf({}, null)), { ok: true });
  assert.equal(K.argOf({}, "1").code, "noarg");
  assert.equal(K.argOf(int, null).code, "needarg");
  assert.deepEqual(plain(K.argOf(int, "7")), { ok: true, value: 7 });
  for (const bad of ["11", "-1", "1.5", "x", ""]) assert.equal(K.argOf(int, bad).code, "badarg", bad);
  assert.deepEqual(plain(K.argOf(choice, "b")), { ok: true, value: "b" });
  assert.equal(K.argOf(choice, "c").code, "badarg");
});

test("apply works on a copy and applies all ops or none", () => {
  const kv = { save: { tix: 3, owned: { cup: 1 }, tags: ["a"] } };
  const c = { ops: [
    { op: "merge", path: "save.owned", value: { fan: 1 } },
    { op: "add", path: "save.tix", value: "$arg" },
    { op: "union", path: "save.tags", value: ["a", "b"] },
    { op: "set", path: "save.deep.list", value: [{ n: "$arg" }] },
    { op: "set", path: "save.deep.list[1]", value: "$arg" },
  ] };
  const r = K.apply(kv, c, 4);
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.kv), { save: { tix: 7, owned: { cup: 1, fan: 1 }, tags: ["a", "b"], deep: { list: [{ n: 4 }, 4] } } });
  assert.deepEqual(kv, { save: { tix: 3, owned: { cup: 1 }, tags: ["a"] } }, "the input is untouched");
  const bad = K.apply(kv, { ops: [{ op: "set", path: "save.tix", value: 0 }, { op: "merge", path: "save.tix", value: { a: 1 } }] });
  assert.deepEqual(plain(bad), { ok: false, op: 1, code: "type" });
  assert.equal(K.apply(kv, { ops: [{ op: "set", path: "save.tix.x", value: 1 }] }).code, "path");
  assert.equal(K.apply(kv, { ops: [{ op: "union", path: "save.owned", value: [1] }] }).code, "type");
  assert.equal(K.apply(null, c).code, "invalid");
});
