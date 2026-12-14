// sdk/lo-title.js: the release bookkeeping, the framework block and its font, and the wheel's keys and taps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readJSON, tool, copyApp, runScript, checker } from "./helpers.mjs";
const check = await checker();
import { LIBT, LIBT_MIN, LIBT_VERSION, LIBT_BLOCK, build, sha } from "../tools/lo-game-lib.mjs";

test("the current lo-title.js is a released version", () => {
  const versions = readJSON("sdk/lo-title.versions.json");
  assert.match(LIBT_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(versions[LIBT_VERSION], sha(LIBT), "bump VERSION and add the new hash to sdk/lo-title.versions.json");
  assert.equal(versions[LIBT_VERSION + " min"], sha(LIBT_MIN), "add the stripped copy's hash too (node tools/bundle-app.mjs --hash)");
  assert.match(LIBT, new RegExp("lo-title\\.js " + LIBT_VERSION.replace(/\./g, "\\.")), "header comment names the version");
  assert.doesNotMatch(LIBT, /<\/script/i);
  assert.doesNotMatch(LIBT.replace(/\/\*[\s\S]*?\*\//g, ""), /\.drawImage\(/, "putImageData only (Safari swaps red and blue)");
});

/* a template app with an empty lo-title block in front of its script, and the game template with both */
function withBlock(t, from, tag, name = "my-app") {
  const dir = copyApp(t, from, name);
  const file = join(dir, "index.html");
  writeFileSync(file, readFileSync(file, "utf8").replace(tag, '<script data-lo-title="0.1.1"></script>\n' + tag));
  return { dir, file };
}

test("an empty lo-title block fails the checker; the tool fills it and its font block, and the app passes", (t) => {
  const { dir, file } = withBlock(t, "sdk/template", "<script>");
  assert.match(check(dir).out, /the lo-title block is empty/);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-title="${LIBT_VERSION}">\n${LIBT_MIN}</script>\n<script data-lo-font="lopix12">`), "the font follows the block");
  assert.match(html, /\nLoTitle\.font\(\{/);
  assert.equal(build(html, dir), html, "idempotent");
  const c = check(dir);
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, /lo-title \d+\.\d+\.\d+ verified/);
  assert.match(c.out, /lo-font verified \(\d+ glyphs\)/);
});

test("with lo-game too, one font block feeds both, and an edited lo-title copy is rejected", (t) => {
  const { dir, file } = withBlock(t, "sdk/template-game", "<script data-lo-game", "my-game");
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const html = readFileSync(file, "utf8");
  assert.equal((html.match(/data-lo-font=/g) || []).length, 1);
  assert.match(html, /LoGame\.font\(LO_FONT\);\nLoTitle\.font\(LO_FONT\);/);
  const c = check(dir);
  assert.equal(c.code, 0, c.out);
  writeFileSync(file, html.replace(LIBT_BLOCK, (m) => m.replace("</script>", "/* mine */\n</script>")));
  assert.match(check(dir).out, /the lo-title copy differs from every released version/);
});

/* ---------- the menu, on a fake canvas ---------- */
const samePixels = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
function fake({ width = 331, height = 359, dpr = 1, script = "sdk/lo-title.js" } = {}) {
  const listeners = {}, win = {}, docListeners = {}, frames = [], timers = [];
  const document = { hidden: false,
    addEventListener: (type, f) => { docListeners[type] = f; },
    removeEventListener: (type, f) => { if (docListeners[type] === f) delete docListeners[type]; }
  };
  let nextFrame = 1, clock = 0, puts = 0;
  let image = null;
  const canvas = {
    width: 0, height: 0, style: {}, isConnected: true,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    getContext: () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData(img) { image = img; puts++; }
    }),
    addEventListener: (type, f) => { listeners[type] = f; },
    removeEventListener: (type, f) => { if (listeners[type] === f) delete listeners[type]; },
    setPointerCapture() {}
  };
  const ctx = runScript(script, {
    devicePixelRatio: dpr,
    performance: { now: () => clock },
    document,
    addEventListener: (type, f) => { win[type] = f; },
    removeEventListener: (type, f) => { if (win[type] === f) delete win[type]; },
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
    requestAnimationFrame: (f) => { const id = nextFrame++; frames.push({ id, f }); return id; },
    cancelAnimationFrame(id) { const i = frames.findIndex((x) => x.id === id); if (i >= 0) frames.splice(i, 1); },
    setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout() {}
  });
  const font = JSON.parse(readFileSync(join(import.meta.dirname, "..", "sdk", "fonts", "lopix12.json"), "utf8"));
  ctx.LoTitle.font(font);
  const step = (ms = 16) => { if (!frames.length) return false; clock += ms; frames.shift().f(clock); return true; };
  const settle = () => { let n = 0; while (frames.length && n++ < 1000) step(50); assert.ok(n < 1000, "the frames stop once nothing moves"); };
  const runTimers = () => { while (timers.length) timers.shift()(); settle(); };
  /* the rows that hold a pixel of a tone (0 paper .. 3 ink) */
  const TONES = [[0xa3, 0xad, 0x7e], [0x7d, 0x8a, 0x58], [0x4a, 0x5a, 0x32], [0x1f, 0x2a, 0x14]];
  const rowsOf = (tone) => {
    const rows = [], [r, g, b] = TONES[tone], d = image.data;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const q = (y * image.width + x) * 4;
      if (d[q] === r && d[q + 1] === g && d[q + 2] === b) { rows.push(y); break; }
    }
    return rows;
  };
  const palette = () => {
    const d = image.data, seen = new Set();
    for (let q = 0; q < d.length; q += 4) seen.add(d[q] + "," + d[q + 1] + "," + d[q + 2]);
    return [...seen].sort();
  };
  /* the whole picture as one number, to compare two mounts pixel for pixel */
  const hash = () => {
    let h = 2166136261;
    for (const b of image.data) { h ^= b; h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const pixels = () => new Uint8ClampedArray(image.data);
  /* the tone index of one pixel, or -1 for anything that is not one of the four */
  const tone = (x, y) => {
    const d = image.data, q = (y * image.width + x) * 4;
    for (let i = 0; i < TONES.length; i++) {
      const [r, g, b] = TONES[i];
      if (d[q] === r && d[q + 1] === g && d[q + 2] === b) return i;
    }
    return -1;
  };
  /* pixel arrays are megabytes: compare them as one boolean, never with deepEqual (its diff of two big arrays
     ran a machine out of memory) */
  const visibility = () => { if (docListeners.visibilitychange) docListeners.visibilitychange(); };
  return { canvas, listeners, win, docListeners, document, frames, LoTitle: ctx.LoTitle, settle, step, visibility, runTimers, rowsOf, palette, hash, pixels, tone, putCount: () => puts };
}
/* a dark picture: nothing in it is paper, so every paper pixel on the screen is the chosen word's fill */
const ART = { w: 156, h: 156, px: new Uint8Array(156 * 156).fill(3) };

test("the menu: up and down roll and stop at the ends, A picks, a locked item shakes and says why instead", () => {
  const { LoTitle, settle, runTimers } = fake();
  const moves = [], picks = [], locked = [];
  const m = LoTitle.mount(fake().canvas, {
    art: ART, items: [{ label: "A" }, { label: "B", status: "b" }, { label: "C", locked: true, reason: "why" }], index: 1,
    note: "note", hint: "keys", onMove: (i) => moves.push(i), onPick: (i) => picks.push(i), onLocked: (i) => locked.push(i)
  });
  assert.equal(m.index(), 1);
  m.press("down"); settle();
  m.press("down"); settle();                        /* already at the end: nothing */
  assert.deepEqual(moves, [2]);
  m.press("a"); settle(); runTimers();
  assert.deepEqual(picks, [], "a locked item is never picked");
  assert.deepEqual(locked, [2]);
  m.press("up"); m.press("up"); settle();
  m.press("up"); settle();                          /* the top end */
  assert.equal(m.index(), 0);
  assert.deepEqual(moves, [2, 1, 0]);
  m.press("start");
  assert.deepEqual(picks, [0]);
  assert.equal(m.press("b"), false, "B is the app's");
  m.set({ index: 2 });
  assert.equal(m.index(), 2);
  m.set({ items: [{ label: "A" }] });
  assert.equal(m.index(), 0, "fewer items keep the index inside the list");
});

test("the menu by touch: a tap on a small word rolls to it, a tap on the big word picks, a drag turns it", () => {
  const { canvas, listeners, LoTitle, settle } = fake();
  const picks = [];
  const m = LoTitle.mount(canvas, { art: ART, items: [{ label: "A" }, { label: "B" }, { label: "C" }], index: 0, hint: "keys",
    onPick: (i) => picks.push(i) });
  settle();
  assert.equal(canvas.width, 331);
  const ev = (y) => ({ clientX: 165, clientY: y, pointerId: 1 });
  const tap = (y) => { listeners.pointerdown(ev(y)); listeners.pointerup(ev(y)); settle(); };
  /* from the bottom up: the first tap that does anything lands on the small word under the big one */
  for (let y = 358; y > 0 && m.index() === 0 && !picks.length; y -= 2) tap(y);
  assert.deepEqual(picks, [], "the small word rolls, it does not pick");
  assert.equal(m.index(), 1, "a tap on the word under the big one rolls one item down");
  for (let y = 358; y > 0 && m.index() === 1 && !picks.length; y -= 2) tap(y);
  assert.equal(m.index(), 2, "and again: the last item has nothing under it");
  for (let y = 358; y > 0 && !picks.length && m.index() === 2; y -= 2) tap(y);
  assert.deepEqual(picks, [2], "a tap on the big word picks it");
  /* a finger dragged down turns the menu back; let go and it settles on a whole item */
  listeners.pointerdown(ev(60));
  for (let y = 60; y <= 340; y += 10) { listeners.pointermove(ev(y)); settle(); }
  listeners.pointerup(ev(340)); settle();
  assert.equal(m.index(), 0);
  assert.deepEqual(picks, [2], "a drag never picks");
});

test("destroy removes the listeners and the queued frame, and a remount works", () => {
  const f = fake();
  const m = f.LoTitle.mount(f.canvas, { art: ART, items: [{ label: "A" }, { label: "B" }], index: 0 });
  f.settle();
  assert.equal(typeof f.win.resize, "function", "the resize listener is on the window");
  assert.equal(typeof f.listeners.pointerdown, "function");
  m.press("down");
  assert.ok(f.frames.length > 0, "a roll queues a frame");
  m.destroy();
  assert.equal(f.win.resize, undefined, "the window resize listener is gone");
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
    assert.equal(f.listeners[type], undefined, type + " is gone");
  }
  assert.equal(f.frames.length, 0, "the queued frame is cancelled");
  assert.equal(m.press("down"), false, "a destroyed menu takes no keys");
  m.destroy();                                            /* twice is safe */

  /* going back to the title mounts a new menu on a canvas the old one has let go */
  const m2 = f.LoTitle.mount(f.canvas, { art: ART, items: [{ label: "A" }] });
  f.settle();
  assert.equal(m2.index(), 0);
  assert.equal(typeof f.win.resize, "function");
  m2.destroy();
  assert.equal(f.win.resize, undefined);
});

test("the menu draws in the four tones only, maxScale caps the big word, and the default cap is 3", () => {
  const items = [{ label: "AB" }, { label: "CD" }];
  const heights = {};
  for (const [dpr, maxScale] of [[1, undefined], [1, 3], [1, 5], [2, undefined], [2, 3], [2, 5]]) {
    const f = fake({ dpr });
    f.LoTitle.mount(f.canvas, { art: ART, items, title: { text: "NAME", sub: "sub" }, maxScale });
    f.settle();
    assert.ok(f.palette().every((c) => ["163,173,126", "125,138,88", "74,90,50", "31,42,20"].includes(c)), f.palette().join(" "));
    const paper = f.rowsOf(0).filter((y) => y > 359 * dpr * 0.4);    /* below the name */
    heights[dpr + ":" + (maxScale || "auto")] = paper.length / dpr;
  }
  /* lopix12 capitals are about 9 font pixels tall above the seam: the paper part is under that many scaled pixels */
  assert.equal(heights["1:auto"], heights["1:3"], "without maxScale the word is capped at 3");
  assert.equal(heights["2:auto"], heights["2:3"], "at dpr 2 too");
  assert.ok(heights["1:3"] < heights["1:5"], JSON.stringify(heights));
  assert.ok(heights["2:3"] < heights["2:5"], JSON.stringify(heights));
  assert.ok(heights["1:3"] <= 9 * 3 && heights["2:3"] <= 9 * 3, "at most 3 LCD pixels a font pixel: " + JSON.stringify(heights));
});

test("the default cap is maxScale: 3 at every device pixel ratio, fractional ones too", () => {
  const items = [{ label: "AB" }, { label: "CD" }];
  const look = ({ width, height, dpr }, maxScale) => {
    const f = fake({ width, height, dpr });
    f.LoTitle.mount(f.canvas, { art: ART, items, title: { text: "NAME", sub: "sub" }, maxScale });
    f.settle();
    return f.hash();
  };
  for (const [w, h] of [[331, 359], [386, 606]]) for (const dpr of [1, 1.5, 2, 2.5, 3]) {
    const size = { width: w, height: h, dpr };
    assert.equal(look(size, undefined), look(size, 3), `${w}x${h} dpr ${dpr}: the default draws the same as maxScale: 3`);
  }
});

test("static covers match the 0.1.2 fixture at every requested size and DPR", () => {
  const art = { w: 156, h: 156, px: new Uint8Array(156 * 156) };
  for (let i = 0; i < art.px.length; i++) art.px[i] = (i * 13 + (i >> 4)) & 3;
  /* the old copy knows maxScale but not title.scale: ask this copy for the sizes 0.1.2 drew */
  const opts = {
    art, title: { text: "Old Mine", sub: "A quiet night", x: 17, y: 6, w: 86, scale: 4 }, maxScale: 5,
    items: [{ label: "Continue" }, { label: "Random", locked: true, reason: "Finish 30 levels" }, { label: "Rules" }],
    index: 0, note: "Best: level 5", hint: "Select · A"
  };
  for (const [width, height] of [[331, 359], [386, 738]]) for (const dpr of [1, 2, 3]) {
    const current = fake({ width, height, dpr });
    const old = fake({ width, height, dpr, script: "tests/fixtures/lo-title-0.1.2.js" });
    const nowMenu = current.LoTitle.mount(current.canvas, opts);
    const oldMenu = old.LoTitle.mount(old.canvas, opts);
    assert.ok(samePixels(current.pixels(), old.pixels()), `mount ${width}x${height} dpr ${dpr}`);
    nowMenu.press("down"); oldMenu.press("down");
    current.settle(); old.settle();
    assert.ok(samePixels(current.pixels(), old.pixels()), `roll ${width}x${height} dpr ${dpr}`);
    nowMenu.destroy(); oldMenu.destroy();
  }
});

test("theme light: the four tones only, and its bar is paper where the dark theme's is ink", () => {
  const items = [{ label: "Play" }, { label: "Rules" }];
  const dark = fake(), light = fake();
  const opts = { art: ART, items, note: "note", hint: "keys" };
  dark.LoTitle.mount(dark.canvas, opts);
  light.LoTitle.mount(light.canvas, { ...opts, theme: "light" });
  dark.settle(); light.settle();
  const four = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];
  assert.ok(light.palette().every((c) => four.includes(c)), light.palette().join(" "));
  const bottom = light.canvas.height - 1;
  assert.equal(dark.tone(0, bottom), 3, "the dark title's bar is ink to the last row");
  assert.equal(light.tone(0, bottom), 0, "the light title's bar is paper there");
  assert.notEqual(light.hash(), dark.hash(), "a light title is not the dark one");
});

test("base: every value mounts in the four tones, and band, plate and none leave the picture clear of fog", () => {
  /* a flat mid cover: anything that is not mid is something this file drew or the fog added */
  const art = { w: 156, h: 156, px: new Uint8Array(156 * 156).fill(1) };
  const items = [{ label: "Play" }, { label: "Rules", locked: true, reason: "no" }];
  const four = ["163,173,126", "125,138,88", "74,90,50", "31,42,20"];
  const fog = fake();
  fog.LoTitle.mount(fog.canvas, { art, items });
  fog.settle();
  /* the first row where the fog has changed the cover at all */
  let fogRow = -1;
  for (let y = 0; y < fog.canvas.height && fogRow < 0; y++) {
    for (let x = 0; x < fog.canvas.width; x++) if (fog.tone(x, y) !== 1) { fogRow = y; break; }
  }
  assert.ok(fogRow > 0 && fogRow < fog.canvas.height / 2, "the fog shows above the menu: row " + fogRow);
  const clear = fogRow + 1;
  for (const base of ["fog", "short", "band", "plate", "none"]) {
    const f = fake();
    f.LoTitle.mount(f.canvas, { art, items, base });
    f.settle();
    assert.ok(f.palette().every((c) => four.includes(c)), base + ": " + f.palette().join(" "));
    if (base === "band" || base === "plate" || base === "none") {
      for (let x = 0; x < f.canvas.width; x++) assert.equal(f.tone(x, clear), 1, `${base}: row ${clear} is still the cover`);
    }
  }
  const short = fake();
  short.LoTitle.mount(short.canvas, { art, items, base: "short" });
  short.settle();
  assert.notEqual(short.hash(), fog.hash(), "short moves the fog down");
  /* anything it does not know is the fog */
  const other = fake();
  other.LoTitle.mount(other.canvas, { art, items, base: "nope" });
  other.settle();
  assert.ok(samePixels(other.pixels(), fog.pixels()), "an unknown base draws the fog title");
});

test("menu list: the cursor moves at once, A picks, a locked item says why, a tap on another row chooses it", () => {
  const f = fake();
  const moves = [], picks = [], locked = [];
  const m = f.LoTitle.mount(f.canvas, {
    art: ART, menu: "list", items: [{ label: "A" }, { label: "B", locked: true, reason: "no" }, { label: "C" }], index: 0,
    hint: "keys", onMove: (i) => moves.push(i), onPick: (i) => picks.push(i), onLocked: (i) => locked.push(i)
  });
  f.settle();
  m.press("down");
  assert.equal(m.index(), 1, "no roll: the cursor is on the next row at once");
  assert.deepEqual(moves, [1]);
  assert.ok(f.frames.length > 0, "and a redraw is queued");
  f.settle();
  /* the partly repainted screen is the one a fresh mount on that row draws */
  const fresh = fake();
  fresh.LoTitle.mount(fresh.canvas, { art: ART, menu: "list", items: [{ label: "A" }, { label: "B", locked: true, reason: "no" }, { label: "C" }], index: 1, hint: "keys" });
  fresh.settle();
  assert.ok(samePixels(f.pixels(), fresh.pixels()), "a move repaints every row it changes");
  m.press("a"); f.settle(); f.runTimers();
  assert.deepEqual(locked, [1], "a locked row calls onLocked");
  assert.deepEqual(picks, [], "and never onPick");
  /* a tap on another row chooses it at once; it does not pick */
  const ev = (y) => ({ clientX: 165, clientY: y, pointerId: 1 });
  const tap = (y) => { f.listeners.pointerdown(ev(y)); f.listeners.pointerup(ev(y)); f.settle(); };
  for (let y = f.canvas.height - 1; y > 0 && m.index() === 1; y -= 2) tap(y);
  assert.equal(m.index(), 2, "a tap on the last row chooses it");
  assert.deepEqual(picks, [], "a tap on another row does not pick");
  assert.deepEqual(moves, [1, 2]);
  for (let y = f.canvas.height - 1; y > 0 && !picks.length; y -= 2) tap(y);
  assert.deepEqual(picks, [2], "a tap on the chosen row picks it");
  /* a drag does nothing in a list */
  f.listeners.pointerdown(ev(40));
  for (let y = 40; y <= 340; y += 10) { f.listeners.pointermove(ev(y)); f.settle(); }
  f.listeners.pointerup(ev(340)); f.settle();
  assert.equal(m.index(), 2, "a drag leaves the cursor alone");
  m.press("up"); m.press("up"); f.settle();
  assert.equal(m.index(), 0);
  m.press("up"); f.settle();
  assert.equal(m.index(), 0, "the top end stops");
  assert.deepEqual(moves, [1, 2, 1, 0]);
  /* a row above the chosen one is its own box: a tap up there chooses it, it does not fall through */
  m.press("down"); m.press("down"); f.settle();
  assert.equal(m.index(), 2);
  for (let y = 0; y < f.canvas.height && m.index() === 2; y += 2) tap(y);
  assert.equal(m.index(), 0, "a tap above the chosen row chooses that row");
});

test("art.focus lifts a low subject above the fog on a short screen but leaves a tall layout alone", () => {
  const art = { w: 160, h: 160, px: new Uint8Array(160 * 160), focus: 125 };
  for (let y = 120; y <= 130; y++) for (let x = 20; x < 140; x++) art.px[y * 160 + x] = 3;
  const opts = { art, items: [{ label: "Play" }] };
  const focused = fake({ width: 331, height: 359, dpr: 2 });
  const plain = fake({ width: 331, height: 359, dpr: 2 });
  focused.LoTitle.mount(focused.canvas, opts);
  plain.LoTitle.mount(plain.canvas, { art: { ...art, focus: undefined }, items: opts.items });
  const pixels = focused.pixels(), plainPixels = plain.pixels(), w = focused.canvas.width, h = focused.canvas.height;
  const inkAt = (data, x, y) => {
    const q = (y * w + x) * 4;
    return data[q] === 31 && data[q + 1] === 42 && data[q + 2] === 20;
  };
  /* the first dark row in a column: the focused subject, where the plain layout has only paper until the fog */
  const firstInk = (data, x) => { for (let y = 0; y < h; y++) if (inkAt(data, x, y)) return y; return h; };
  const x = 180, top = firstInk(pixels, x);
  assert.ok(top > 0 && top < h / 2, "the focused subject is visible above the menu area: row " + top);
  assert.ok(top < firstInk(plainPixels, x), "without focus the subject stays below, under the fog");

  const tallFocus = fake({ width: 386, height: 738 });
  const tallPlain = fake({ width: 386, height: 738 });
  tallFocus.LoTitle.mount(tallFocus.canvas, opts);
  tallPlain.LoTitle.mount(tallPlain.canvas, { art: { ...art, focus: undefined }, items: opts.items });
  assert.ok(samePixels(tallFocus.pixels(), tallPlain.pixels()), "a tall screen does not crop the picture");
});

test("animated art receives its own pixel array and elapsed seconds, and the painted pixels are drawn", () => {
  const f = fake(), px = new Uint8Array(16 * 16).fill(3), calls = [];
  const art = { w: 16, h: 16, px, paint: (got, t) => { calls.push([got, t]); got.fill(0); } };
  const menu = f.LoTitle.mount(f.canvas, { art, items: [{ label: "Play" }] });
  assert.equal(f.frames.length, 1, "animation starts the continuous frame loop");
  f.step(16); f.step(80);
  assert.ok(calls.length >= 2);
  assert.ok(calls.every(([got]) => got === px), "paint gets the exact Uint8Array passed in art");
  assert.ok(calls[1][1] > calls[0][1], "elapsed animation time grows");
  assert.ok(f.rowsOf(0).some((y) => y < f.canvas.height * 0.4), "the changed cover pixels are visible above the menu");
  menu.destroy();
});

test("destroy stops animated paint and cancels the queued frame", () => {
  const f = fake();
  let calls = 0;
  const menu = f.LoTitle.mount(f.canvas, { art: { w: 8, h: 8, px: new Uint8Array(64), paint: () => calls++ }, items: [{ label: "Play" }] });
  f.step(16);
  const before = calls;
  assert.equal(f.frames.length, 1);
  menu.destroy();
  assert.equal(f.frames.length, 0);
  f.step(16);
  assert.equal(calls, before);
});

test("animated covers pause while hidden and resume on visibilitychange", () => {
  const f = fake();
  let calls = 0;
  const menu = f.LoTitle.mount(f.canvas, { art: { w: 8, h: 8, px: new Uint8Array(64), paint: () => calls++ }, items: [{ label: "Play" }] });
  assert.equal(typeof f.docListeners.visibilitychange, "function");
  f.step(16);
  const before = calls;
  f.document.hidden = true; f.visibility();
  assert.equal(f.frames.length, 0);
  assert.equal(f.step(16), false);
  assert.equal(calls, before);
  f.document.hidden = false; f.visibility();
  assert.equal(f.frames.length, 1);
  f.step(16);
  assert.ok(calls > before);
  menu.destroy();
  assert.equal(f.docListeners.visibilitychange, undefined);
});

test("fps caps paint to about ten times a second at ten fps", () => {
  const f = fake();
  let calls = 0;
  const menu = f.LoTitle.mount(f.canvas, { art: { w: 8, h: 8, px: new Uint8Array(64), fps: 10, paint: () => calls++ }, items: [{ label: "Play" }] });
  const initialPuts = f.putCount();
  for (let i = 0; i < 70; i++) f.step(16);
  assert.ok(calls >= 10 && calls <= 11, `expected about 10 paints in 1.12 s, got ${calls}`);
  assert.ok(f.putCount() - initialPuts >= 10 && f.putCount() - initialPuts <= 11,
    `expected about 10 renders in 1.12 s, got ${f.putCount() - initialPuts}`);
  menu.destroy();
});

test("set replaces cover art and starts or stops continuous painting as needed", () => {
  const f = fake();
  let calls = 0;
  const menu = f.LoTitle.mount(f.canvas, { art: { w: 8, h: 8, px: new Uint8Array(64) }, items: [{ label: "Play" }] });
  assert.equal(f.frames.length, 0, "a still cover has no continuous loop");
  menu.set({ art: { w: 8, h: 8, px: new Uint8Array(64).fill(2) } });
  assert.equal(f.frames.length, 1, "replacement still art schedules its redraw");
  f.step(16);
  assert.equal(f.frames.length, 0, "replacement still art does not keep the loop running");
  menu.set({ art: { w: 8, h: 8, px: new Uint8Array(64), paint: () => calls++ } });
  assert.equal(f.frames.length, 1, "a replacement animated cover starts the loop");
  f.step(16);
  assert.equal(calls, 1);
  menu.set({ art: { w: 8, h: 8, px: new Uint8Array(64) } });
  f.step(16);
  assert.equal(f.frames.length, 0, "a replacement still cover stops the loop");
  menu.destroy();
});

test("frame: the menu stands in the picture's own box, a plate fills it, and box(i) says where to tap", () => {
  for (const dpr of [1, 2]) {
    const f = fake({ dpr });
    const art = { w: 156, h: 156, px: new Uint8Array(156 * 156).fill(1) };
    const menu = f.LoTitle.mount(f.canvas, {
      art, base: "plate", frame: { x: 40, y: 90, w: 76, h: 40 },
      items: [{ label: "AB" }, { label: "CD" }], hint: "A"
    });
    f.settle();
    const b = menu.box(0);
    assert.ok(b, "the chosen item has a box");
    /* K = ceil(331 * dpr / 156) device pixels a picture pixel; the frame's middle row is ink (the plate) */
    const K = Math.ceil(331 * dpr / 156), cropX = Math.round((156 * K - 331 * dpr) / 2);
    const midX = Math.round((78 * K - cropX) / dpr), cy = b.y + b.h / 2;
    assert.ok(Math.abs(midX - 331 / 2) <= 2, "the frame here is centred, so is the menu");
    assert.equal(f.tone(Math.round((44 * K - cropX) / dpr) * dpr, Math.round(cy * dpr)), 3, "the plate fills the frame");
    assert.equal(f.tone(Math.round((36 * K - cropX) / dpr) * dpr, Math.round(cy * dpr)), 1, "outside the frame the picture shows");
    menu.destroy();
  }
});

test("card: the picture framed on paper, a turning row of buttons under it; keys choose and pick", () => {
  const f = fake({ dpr: 2 });
  const picks = [], moves = [];
  const art = { w: 156, h: 156, px: new Uint8Array(156 * 156).fill(2) };
  const menu = f.LoTitle.mount(f.canvas, {
    art, layout: "card", menu: "buttons",
    items: [{ label: "AB" }, { label: "CD" }, { label: "EF", locked: true, reason: "no" }], hint: "A",
    onMove: (i) => moves.push(i), onPick: (i) => picks.push(i)
  });
  f.settle();
  assert.ok(f.palette().every((c) => ["163,173,126", "125,138,88", "74,90,50", "31,42,20"].includes(c)), f.palette().join(" "));
  assert.equal(f.tone(2, 2), 0, "the ground is paper");
  /* three items: one row that turns; the chosen button and its neighbour have boxes, the far one has none yet */
  const b0 = menu.box(0), b1 = menu.box(1);
  assert.ok(b0 && b1, "the chosen button and the next one can be tapped");
  assert.equal(b0.y, b1.y, "one row");
  assert.ok(b1.x > b0.x, "the next one is on the right");
  assert.equal(menu.box(2), null, "the third waits off the side");
  menu.press("right"); assert.equal(menu.index(), 1, "right moves to the next button");
  menu.press("down"); assert.equal(menu.index(), 2, "down moves on too");
  menu.press("a"); assert.deepEqual(picks, [], "a locked button is not picked");
  menu.press("left"); menu.press("left"); menu.press("a");
  assert.deepEqual(picks, [0]);
  assert.deepEqual(moves, [1, 2, 1, 0]);
  menu.destroy();
});

test("card with two items: two buttons side by side", () => {
  const f = fake({ dpr: 1 });
  const menu = f.LoTitle.mount(f.canvas, { art: { w: 156, h: 156, px: new Uint8Array(156 * 156) }, layout: "card", menu: "buttons",
    items: [{ label: "AB" }, { label: "CD" }], hint: "A" });
  f.settle();
  const b0 = menu.box(0), b1 = menu.box(1);
  assert.ok(b0 && b1);
  assert.equal(b0.y, b1.y); assert.equal(b0.w, b1.w); assert.ok(b1.x > b0.x + b0.w - 1);
  menu.destroy();
});
