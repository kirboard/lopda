// 金耳朵 / Gold Ear (registry/apps/ear-drills) in the dev harness at UI.md's smallest screen without a chin pad
// (331 x 473): every screen fits without scrolling, every answer button is a 44 px target whose words stay inside it,
// and a round played by taps ends on its result. Needs Playwright, which the repo does not depend on, so it skips
// without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-ear-drills.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT, launchChromium } from "./helpers.mjs";

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".woff2": "font/woff2" };
let server, base, browser;

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
    try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials", "--autoplay-policy=no-user-gesture-required"] });
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(t, lang, [w, h] = [331, 473]) {
  const p = await browser.newPage({ viewport: { width: 500, height: 900 }, hasTouch: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(() => p.close());
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/ear-drills&lang=${lang}`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded registry\/apps\/ear-drills/.test(document.getElementById("log").textContent));
  await p.evaluate(([w, h]) => { const f = document.getElementById("app"); f.style.width = w + "px"; f.style.height = h + "px"; }, [w, h]);
  let frame = null;
  for (let i = 0; i < 60 && !frame; i++) {
    const f = p.frames().find((x) => x !== p.mainFrame());
    if (f) { try { await f.waitForFunction(() => window.__ear && window.__ear.screen() === "menu", null, { timeout: 500 }); frame = f; } catch {} }
    if (!frame) await sleep(100);
  }
  assert.ok(frame, `${lang}: the app frame loads`);
  await frame.waitForFunction((l) => document.documentElement.lang === l, lang, { timeout: 5000 });
  /* it opens on the title; Start slides the cover up off the menu */
  assert.equal(await frame.evaluate(() => window.__ear.title()), true);
  await frame.evaluate(() => window.__ear.enter());
  await frame.waitForFunction(() => document.getElementById("title").classList.contains("gone"), null, { timeout: 3000 });
  return { p, frame, errors };
}

/* the screen as it stands: does main scroll, and every button's box and whether its words spill out */
const measure = (frame) => frame.evaluate(() => {
  const m = document.querySelector("main");
  const buttons = Array.from(document.querySelectorAll("button")).filter((b) => b.offsetParent && b.style.visibility !== "hidden")
    .map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, spill: b.scrollWidth > b.clientWidth + 1 }; });
  return { scroll: m.scrollHeight - m.clientHeight, pageW: document.documentElement.scrollWidth - innerWidth, buttons };
});
function fits(m, what, scrolls) {
  if (!scrolls) assert.ok(m.scroll <= 1, `${what}: main scrolls by ${m.scroll} px`);
  assert.ok(m.pageW <= 1, `${what}: the page scrolls sideways`);
  for (const b of m.buttons) {
    assert.ok(b.h >= 43.5, `${what}: "${b.t}" is ${b.h.toFixed(1)} px tall`);
    assert.ok(!b.spill, `${what}: "${b.t}" spills out of its button`);
  }
}

for (const lang of ["zh", "en"]) {
  test(`ear-drills: the menu, every drill page and the biggest question of each drill fit 331 x 473 (${lang})`, { skip, timeout: 90000 }, async (t) => {
    const { frame, errors } = await open(t, lang);
    fits(await measure(frame), "menu");
    const biggest = { chordHear: 4, chordSee: 3, ivHear: 2, ivSee: 2, degree: 3 };
    for (const [d, lv] of Object.entries(biggest)) {
      await frame.click(`[data-drill=${d}]`);
      await frame.click(`[data-lv="${lv}"]`);
      fits(await measure(frame), `${d} page`);
      /* the stats page lists the whole level (24 rows for twelve intervals played both ways): it may scroll, but
         nothing spills and every row is a target that plays its item */
      if (d === "ivHear") await frame.click(".seg button:nth-child(4)");
      await frame.click("#stats");
      assert.equal(await frame.evaluate(() => window.__ear.screen()), "stats");
      fits(await measure(frame), `${d} stats`, true);
      await frame.evaluate((x) => window.__ear.open(x), d);
      await frame.click("#go");
      await frame.waitForFunction(() => window.__ear.screen() === "quiz");
      fits(await measure(frame), `${d} question`);
      const id = await frame.evaluate(() => window.__ear.round().q.answer);
      await frame.click(`.ans[data-id="${id}"]`);
      if (d.endsWith("See")) await frame.click("#go");
      assert.ok(await frame.evaluate(() => window.__ear.round().answered));
      fits(await measure(frame), `${d} answered`);
      await frame.evaluate(() => window.__ear.back());
      assert.ok(await frame.evaluate(() => window.__ear.pauseOpen()), "◂ asks before it ends a round");
      await frame.click("#quit");
      assert.equal(await frame.evaluate(() => window.__ear.screen()), "menu");
    }
    assert.deepEqual(errors, [], "no page errors");
  });
}

test("ear-drills: a round of Hear a chord played by taps ends on its result with a line to share", { skip, timeout: 60000 }, async (t) => {
  const { frame, errors } = await open(t, "zh");
  await frame.click("[data-drill=chordHear]");
  await frame.click('[data-lv="0"]');
  await frame.click("#go");
  for (let i = 0; i < 10; i++) {
    const q = await frame.evaluate(() => window.__ear.round().q);
    const pick = i < 7 ? q.answer : q.choices.find((c) => c !== q.answer);
    await frame.click(`.ans[data-id="${pick}"]`);
    await frame.click("#go");
  }
  assert.equal(await frame.evaluate(() => window.__ear.screen()), "result");
  fits(await measure(frame), "result");
  const share = await frame.textContent("#share");
  assert.match(share, /^金耳朵 · 听和弦 · 三和弦：7\/10，连对 7$/);
  assert.equal(await frame.textContent(".score"), "7 / 10");

  /* the stats show this level's four triads with what was played, and Weak spots drills the worst of them */
  await frame.click("footer button:not(#go)");
  await frame.click("[data-drill=chordHear]");
  await frame.click("#stats");
  fits(await measure(frame), "stats");
  const rows = await frame.$$eval(".srow", (r) => r.map((x) => x.textContent));
  assert.equal(rows.length, 4);
  assert.ok(rows.some((r) => /\d+\/\d+ · \d+%/.test(r)), rows.join(" | "));
  await frame.click("#weak");
  assert.equal(await frame.evaluate(() => window.__ear.screen()), "quiz");
  assert.ok(await frame.evaluate(() => window.__ear.round().weak.length >= 2));
  await frame.evaluate(() => window.__ear.back());
  await frame.click("#quit");
  await frame.click("[data-drill=chordHear]");
  await frame.click("#stats");
  await frame.click("#reset");
  await frame.click("#quit");
  assert.equal(await frame.$$eval(".srow i", (r) => r.filter((x) => x.textContent === "还没出过").length), 4, "reset clears every row");
  assert.ok(await frame.evaluate(() => document.getElementById("weak").classList.contains("off")));
  assert.deepEqual(errors, [], "no page errors");
});
