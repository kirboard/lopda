// 地板夜市 people (registry/apps/night-market/src/60-people.js): a look's code goes there and back, a mistyped code
// is caught, every option of every field draws at both sizes in the four tones only, and an entry from the
// character page passes only with short lines in the game's font, no swearing, links or phone numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT, read } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const P = require(join(ROOT, "registry/apps/night-market/src/60-people.js"));
const FONT = JSON.parse(read("sdk/fonts/lopix12.json"));
const glyphs = FONT.glyphs || FONT;
const has = (ch) => ch === " " || Object.prototype.hasOwnProperty.call(glyphs, ch);

test("people: the fields fill exactly 64 bits", () => {
  assert.equal(P.FIELDS.reduce((s, f) => s + f[1], 0), 64);
  for (const [key, bits, opts] of P.FIELDS) {
    assert.ok(opts.length <= 2 ** bits, key);
    for (const o of opts) assert.ok(o[0] && o[1], key);
  }
});

test("people: a code goes there and back", () => {
  const r = P.rng(11);
  for (let i = 0; i < 500; i++) {
    const look = i === 0 ? P.defaults() : P.random(r);
    const code = P.encode(look);
    assert.match(code, /^N1-[0-9A-HJKMNP-TV-Z]{14}$/);
    assert.deepEqual(P.decode(code).look, look);
    assert.deepEqual(P.decode(code.toLowerCase().replace("-", " ")).look, look, "case and spaces do not matter");
  }
  const max = {};
  for (const [key] of P.FIELDS) max[key] = P.field[key].max;
  assert.deepEqual(P.decode(P.encode(max)).look, max);
});

test("people: a mistyped code is caught", () => {
  const code = P.encode(P.seeded(3));
  assert.equal(P.decode("").err, "prefix");
  assert.equal(P.decode("N2-" + code.slice(3)).err, "prefix");
  assert.equal(P.decode(code.slice(0, -1)).err, "length");
  assert.equal(P.decode(code.slice(0, -1) + "U").err, "letter");
  const B = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let caught = 0, tries = 0;
  for (let i = 3; i < code.length; i++) for (const ch of B) {
    if (ch === code[i]) continue;
    tries++;
    if (P.decode(code.slice(0, i) + ch + code.slice(i + 1)).err) caught++;
  }
  assert.ok(caught / tries > 0.95, `one wrong letter caught ${caught}/${tries}`);
});

test("people: every option draws at both sizes, facing every way, in four tones", () => {
  for (const [key, , opts] of P.FIELDS) for (let v = 0; v < opts.length; v++) {
    const look = P.seeded(v * 31 + key.length);
    look[key] = v;
    for (const size of ["full", "street"]) for (const dir of [0, 1, 2]) for (const frame of [0, 1, 2]) {
      const pic = P.render(look, { size, dir, frame });
      assert.deepEqual([pic.w, pic.h, pic.ax], size === "full" ? [64, 96, 24] : [27, 40, 10]);
      let ink = 0;
      for (const t of pic.px) { assert.ok(t <= 3 || t === 255, `${key}=${v} tone ${t}`); if (t === 0) ink++; }
      assert.ok(ink > (size === "full" ? 150 : 30), `${key}=${v} ${size} dir ${dir} has a figure`);
    }
  }
});

test("people: every colour choice changes the picture, for every garment it colours", () => {
  // trousers once drew in skin whatever their colour; each tone must show
  const cases = [["bottomTone", "bottom", { top: 0 }], ["topTone", "top", {}], ["shoeTone", "shoes", {}], ["hatTone", "hat", {}], ["hairTone", "hair", {}]];
  for (const [tone, kind, extra] of cases) for (let k = 0; k <= P.field[kind].max; k++) {
    if ((kind === "hat" || kind === "hair") && k === 0) continue; // no hat, bald: nothing to colour
    const seen = new Set();
    for (let v = 0; v < 4; v++) {
      const look = Object.assign(P.defaults(), extra, { [kind]: k, [tone]: v });
      seen.add(Buffer.from(P.render(look, { size: "full", dir: 0 }).px).toString("base64"));
    }
    assert.equal(seen.size, 4, `${tone} with ${kind}=${k}`);
  }
});

test("people: what they hold stays inside the picture, even on the tallest", () => {
  for (let v = 1; v <= P.field.prop.max; v++) for (const height of [0, 8]) for (const build of [0, 8]) for (const dir of [0, 1, 2]) {
    const look = Object.assign(P.defaults(), { prop: v, height, build });
    const pic = P.render(look, { size: "full", dir });
    for (let y = 0; y < pic.h; y++) {
      assert.equal(pic.px[y * pic.w], 255, `prop ${v} touches the left edge`);
      assert.equal(pic.px[y * pic.w + pic.w - 1], 255, `prop ${v} touches the right edge`);
    }
    for (let x = 0; x < pic.w; x++) assert.equal(pic.px[x], 255, `prop ${v} h${height} dir ${dir} touches the top`);
  }
});

test("people: the same seed draws the same person", () => {
  assert.deepEqual(P.seeded(42), P.seeded(42));
  assert.notDeepEqual(P.seeded(42), P.seeded(43));
  const a = P.render(P.seeded(42), { size: "street", dir: 2, frame: 1 }).px;
  const b = P.render(P.seeded(42), { size: "street", dir: 2, frame: 1 }).px;
  assert.deepEqual(a, b);
});

test("people: an entry passes only when it keeps the rules", () => {
  const look = P.encode(P.seeded(9));
  const ok = P.makeEntry("夜市路人", look, ["今晚吃什么", "套圈好难", "Hello there"]);
  const back = P.checkEntry(JSON.stringify(ok), has);
  assert.ok(back.entry, JSON.stringify(back));
  assert.deepEqual(back.look, P.decode(look).look);
  assert.ok(P.checkEntry(P.makeEntry("a", look, []), has).entry, "no lines is fine");

  const bad = (e, err, where) => { const r = P.checkEntry(e, has); assert.equal(r.err, err, JSON.stringify(r)); if (where) assert.equal(r.where, where); };
  bad("{nope", "json", "json");
  bad(P.makeEntry("", look, []), "empty", "id");
  bad(P.makeEntry("一二三四五六七八九十一二三四五六七", look, []), "long", "id");
  bad(P.makeEntry("x", look, ["一二三四五六七八九十一二三"]), "long", "line");
  bad(P.makeEntry("x", look, ["a", "b", "c", "d"]), "lines", "lines");
  bad(P.makeEntry("x", look, ["你妈的"]), "word", "line");
  bad(P.makeEntry("x", look, ["F u c k"]), "word", "line");
  bad(P.makeEntry("x", look, ["www.x.cn"]), "link", "line");
  bad(P.makeEntry("x", look, ["打13800138000"]), "number", "line");
  bad(P.makeEntry("x", look, ["\u{1F600}"]), "char", "line");
  bad(P.makeEntry("x", look, [" 前空格"]), "space", "line");
  bad(P.makeEntry("x", "N1-000", []), "length", "look");
  const tampered = Object.assign({}, ok, { lines: ["改过了"] });
  bad(tampered, "key", "k");
  assert.equal(P.chars("𠀋a").length, 2, "a rare character counts once");
});

test("people: the yes to other apps is optional, kept and part of the key", () => {
  const look = P.encode(P.seeded(9));
  const plain = P.makeEntry("夜市路人", look, ["今晚吃什么"]);
  assert.equal("npc" in plain, false, "no yes, no field: replies made before it existed read the same");
  assert.equal(plain.k, P.makeEntry("夜市路人", look, ["今晚吃什么"], false).k);
  const yes = P.makeEntry("夜市路人", look, ["今晚吃什么"], true);
  assert.equal(yes.npc, true);
  assert.notEqual(yes.k, plain.k, "the yes is in the key");
  const back = P.checkEntry(JSON.stringify(yes), has);
  assert.equal(back.npc, true);
  assert.deepEqual(Object.keys(back.entry), ["v", "id", "look", "lines", "npc", "k"]);
  assert.equal(P.checkEntry(plain, has).npc, false);
  // adding or dropping the yes by hand breaks the key; a value that isn't true or false is refused
  assert.equal(P.checkEntry(Object.assign({}, plain, { npc: true }), has).err, "key");
  const dropped = Object.assign({}, yes); delete dropped.npc;
  assert.equal(P.checkEntry(dropped, has).err, "key");
  assert.equal(P.checkEntry(Object.assign({}, yes, { npc: "yes" }), has).where, "npc");
});

test("night-market people: the sour mood changes the face only, never the look or its code", () => {
  for (let n = 1; n <= 30; n++) {
    const look = P.seeded(n), code = P.encode(look), before = JSON.stringify(look);
    for (const size of ["full", "street"]) {
      const a = P.render(look, { size }), b = P.render(look, { size, mood: "sour" });
      assert.equal(a.w, b.w); assert.equal(a.h, b.h);
      for (const v of b.px) assert.ok(v === 255 || (v >= 0 && v <= 3), "four tones");
      if (size === "full") assert.notDeepEqual([...a.px], [...b.px], "the face changes: " + n);
    }
    assert.equal(JSON.stringify(look), before, "the look is untouched");
    assert.equal(P.encode(look), code);
  }
});
