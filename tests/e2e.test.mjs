// End-to-end: the real runtime and every registry app in headless Chromium.
// Needs Playwright, which the repo does not depend on, so these tests skip without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e.test.mjs
// Serves the repo root on a random port, as `python3 -m http.server` would.
import { test as nodeTest, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile, utimes } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT, tempDir, runScript, launchChromium } from "./helpers.mjs";

/* CI runs this file as four shards in parallel, see .github/workflows/test.yml; each
   runner takes every fourth test in file order, so a new test is spread automatically.
   E2E_SHARD is "k/n"; unset means "1/1", the whole file, as a local run expects. */
const SHARD_SPEC = /^(\d+)\/(\d+)$/.exec(process.env.E2E_SHARD || "1/1");
const SHARD = SHARD_SPEC && Number(SHARD_SPEC[1]), SHARDS = SHARD_SPEC && Number(SHARD_SPEC[2]);
let testIndex = 0;
function test(name, opts, fn) {
  if (typeof opts === "function") { fn = opts; opts = {}; }
  if (!SHARD_SPEC || !(SHARDS >= 1) || !(SHARD >= 1) || SHARD > SHARDS)
    throw new Error(`bad E2E_SHARD "${process.env.E2E_SHARD}", want "k/n" with n >= 1 and 1 <= k <= n`);
  const options = { ...opts };
  /* a skip already set means Playwright is missing; leave that reason in place */
  if (testIndex++ % SHARDS !== SHARD - 1 && !options.skip) options.skip = `e2e shard ${SHARD}/${SHARDS}: not this shard`;
  return nodeTest(name, options, fn);
}

let pw = null;
try { pw = await import("playwright"); } catch {}
const skip = pw ? false : "playwright is not installed";
/* runtime/exif.js itself, so the darkroom test reads back what it wrote */
const EXIF = runScript("runtime/exif.js").LopdaExif;
const RUNTIME_VERSION = readFileSync(join(ROOT, "runtime/core.js"), "utf8").match(/var RUNTIME_VERSION="([^"]+)"/)[1];

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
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
  /* without this flag, sandboxed iframes render blank in headless Chromium */
  browser = await launchChromium(pw, { args: ["--disable-site-isolation-trials"] });
});
after(async () => { await browser?.close(); server?.close(); });

async function page(t, opts = {}) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, ...opts });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  return { p, errors };
}

test("the runtime boots without errors and shows the home screen", { skip }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LopdaPlatform && window.LopdaStrings);
  await p.waitForTimeout(500);
  assert.ok(await p.evaluate(() => document.body.innerText.length > 0));
  assert.deepEqual(errors, []);
});

test("system sounds switch off on their own: clicks go, apps and the volume step stay", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && document.querySelectorAll("#home .app.builtin").length > 0);
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.waitForSelector("#v-settings:not([hidden])");
  assert.equal((await p.textContent("#set-ui")).trim(), "开");
  await p.click("#set-ui");
  assert.equal((await p.textContent("#set-ui")).trim(), "关");
  /* the ui bus is at zero, the app bus and the master step are untouched */
  assert.ok(await p.evaluate(() => !!LP.audio()));
  const gains = await p.evaluate(() => ({ ui: LP.SND.ui.gain.value, app: LP.SND.app.gain.value, master: LP.SND.gain.gain.value, on: LP.SND.uiOn }));
  assert.equal(gains.on, false);
  assert.equal(gains.ui, 0);
  assert.equal(gains.app, 1);
  assert.equal(gains.master, await p.evaluate(() => LP.VOL_GAIN[LP.SND.vol]));
  /* saved in the settings document, and read back on the next boot */
  await p.waitForFunction(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, get = db.transaction("docs").objectStore("docs").get("data/users/local/settings");
      get.onsuccess = () => { const data = get.result && get.result.data; db.close(); resolve(!!(data && data.ui === false)); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  }));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.SND.uiOn === false);
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.waitForSelector("#v-settings:not([hidden])");
  assert.equal((await p.textContent("#set-ui")).trim(), "关");
  assert.deepEqual(errors, []);
});

test("sound on silent: on by default (playback), the switch sets ambient, saved and read back on boot", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  /* a stand-in for Safari's navigator.audioSession (Chromium has none) */
  await p.addInitScript(() => { Object.defineProperty(navigator, "audioSession", { value: { type: "auto" }, configurable: true }); });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && document.querySelectorAll("#home .app.builtin").length > 0);
  /* the first touch makes the context; the session it gets is playback */
  await p.mouse.click(5, 5);
  await p.waitForFunction(() => !!LP.SND.ctx);
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "playback");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.waitForSelector("#v-settings:not([hidden])");
  assert.equal((await p.textContent("#set-loud")).trim(), "开");
  assert.match(await p.textContent("#set-loud-note"), /静音时喇叭也响/);
  await p.click("#set-loud");
  assert.equal((await p.textContent("#set-loud")).trim(), "关");
  assert.match(await p.textContent("#set-loud-note"), /跟随静音键/);
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "ambient");
  /* the radio still holds playback while it plays, and lets go to the player's choice */
  assert.equal(await p.evaluate(() => { LP.holdPlayback(true); const t = navigator.audioSession.type; LP.holdPlayback(false); return t + " " + navigator.audioSession.type; }), "playback ambient");
  await p.waitForFunction(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, get = db.transaction("docs").objectStore("docs").get("data/users/local/settings");
      get.onsuccess = () => { const data = get.result && get.result.data; db.close(); resolve(!!(data && data.loud === false)); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  }));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.SND.loud === false && navigator.audioSession.type === "ambient");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.waitForSelector("#v-settings:not([hidden])");
  assert.equal((await p.textContent("#set-loud")).trim(), "关");
  await p.click("#set-loud");
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "playback");
  assert.deepEqual(errors, []);
});

test("the add-to-home card is iOS Safari only, remembers dismissal, and boot asks for no permissions", { skip, timeout: 30000 }, async (t) => {
  const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const { p, errors } = await page(t, { locale: "en-US", userAgent: ios });
  await p.addInitScript((standalone) => {
    Object.defineProperty(navigator, "standalone", { configurable: true, value: standalone });
    window.__permissionCalls = { camera: 0, motion: 0, notification: 0 };
    if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {} });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true, value: () => {
      window.__permissionCalls.camera++; return Promise.reject(new Error("unexpected camera prompt"));
    } });
    ["DeviceOrientationEvent", "DeviceMotionEvent"].forEach((name) => {
      Object.defineProperty(window, name, { configurable: true, value: {
        requestPermission: () => { window.__permissionCalls.motion++; return Promise.resolve("granted"); }
      } });
    });
    Object.defineProperty(window, "Notification", { configurable: true, value: {
      requestPermission: () => { window.__permissionCalls.notification++; return Promise.resolve("granted"); }
    } });
  }, false);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForSelector("#home-add-tip");
  assert.match(await p.locator("#home-add-tip").innerText(), /Add to Home Screen\. Play like a real handheld\./);
  assert.deepEqual(await p.evaluate(() => window.__permissionCalls), { camera: 0, motion: 0, notification: 0 });

  await p.keyboard.press("x");
  await p.waitForSelector("#home-add-tip", { state: "detached" });
  const dismissed = await p.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, get = db.transaction("docs").objectStore("docs").get("data/users/local/settings");
      get.onsuccess = () => { db.close(); resolve(!!(get.result && get.result.data.homeTipDismissed)); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  }));
  assert.equal(dismissed, true);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LopdaPlatform && window.LP && LP.builtins.filter((b) => b.icon && !b.dev).length > 0 && document.querySelectorAll("#home .app.builtin").length === LP.builtins.filter((b) => b.icon && !b.dev).length);
  assert.equal(await p.locator("#home-add-tip").count(), 0);
  assert.deepEqual(await p.evaluate(() => window.__permissionCalls), { camera: 0, motion: 0, notification: 0 });
  await p.locator("#home .app.builtin").last().click();
  await p.locator("#set-vol-up").click();
  await p.waitForFunction(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, get = db.transaction("docs").objectStore("docs").get("data/users/local/settings");
      get.onsuccess = () => {
        const data = get.result && get.result.data;
        db.close(); resolve(!!(data && data.homeTipDismissed && data.volume === 3));
      };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  }));
  await p.click("#home-key");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LopdaPlatform && window.LP && LP.builtins.filter((b) => b.icon && !b.dev).length > 0 && document.querySelectorAll("#home .app.builtin").length === LP.builtins.filter((b) => b.icon && !b.dev).length);
  assert.equal(await p.locator("#home-add-tip").count(), 0, "saving Settings keeps the dismissal");
  assert.deepEqual(await p.evaluate(() => window.__permissionCalls), { camera: 0, motion: 0, notification: 0 });
  assert.deepEqual(errors, []);

  const { p: buttonPage } = await page(t, { locale: "en-US", userAgent: ios });
  await buttonPage.addInitScript(() => Object.defineProperty(navigator, "standalone", { configurable: true, value: false }));
  await buttonPage.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await buttonPage.waitForSelector("#home-add-tip");
  await buttonPage.click("#home-tip-dismiss");
  await buttonPage.waitForSelector("#home-add-tip", { state: "detached" });
});

test("the add-to-home card stays hidden in standalone mode and on desktop", { skip, timeout: 30000 }, async (t) => {
  const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const ipad = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const desktop = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
  const cases = [[ios, true, false, false], [ios, false, true, false], [desktop, false, false, false],
    [ipad, false, false, true], [android, false, false, false]];
  for (const [userAgent, standalone, displayMode, expected] of cases) {
    const { p } = await page(t, { userAgent });
    await p.addInitScript((state) => {
      Object.defineProperty(navigator, "standalone", { configurable: true, value: state.standalone });
      if (state.displayMode) {
        const native = window.matchMedia.bind(window);
        window.matchMedia = (query) => query === "(display-mode: standalone)"
          ? { matches: true, media: query }
          : native(query);
      }
    }, { standalone, displayMode });
    await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
    await p.waitForFunction(() => window.LopdaPlatform && window.LP && LP.builtins.filter((b) => b.icon && !b.dev).length > 0 && document.querySelectorAll("#home .app.builtin").length === LP.builtins.filter((b) => b.icon && !b.dev).length);
    assert.equal(await p.locator("#home-add-tip").count(), expected ? 1 : 0, userAgent);
  }
});

test("each built-in's fresh-profile first screen has visible content", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "en-US" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.builtins.filter((b) => b.icon && !b.dev).length > 0 && document.querySelectorAll("#home .app.builtin").length === LP.builtins.filter((b) => b.icon && !b.dev).length);
  /* the views in home-screen order (decisions.md section 71: a stored order, not the order the built-ins registered) */
  const ids = await p.evaluate(() => [...document.querySelectorAll("#home .app.builtin .label")]
    .map((l) => LP.builtins.find((b) => b.icon && LP.tr(b.label) === l.textContent).view));
  assert.deepEqual(ids.slice(0, 3), ["notes", "cal", "pet"], "a new phone starts with notes, calendar and pet");
  const firstScreens = [];
  for (let i = 0; i < ids.length; i++) {
    await p.locator("#home .app.builtin").nth(i).click();
    await p.waitForFunction((id) => {
      const view = document.getElementById("v-" + id);
      return view && !view.hidden;
    }, ids[i]);
    const text = (await p.locator("#v-" + ids[i]).innerText()).trim();
    assert.ok(text, `${ids[i]} first screen is blank`);
    firstScreens.push(`${ids[i]}: ${text.replace(/\s+/g, " ").slice(0, 100)}`);
    if (ids[i] === "cam" && await p.locator("#cam-boot").isVisible()) await p.locator("#cam-boot").click();
    if (ids[i] === "terminal") {
      /* M4: the terminal is hold-to-leave, like a lesson in progress */
      const r = await p.locator("#home-key").boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
    } else {
      await p.click("#home-key");
    }
  }
  assert.deepEqual(errors, []);
  assert.equal(firstScreens.length, ids.length);
});

test("the runtime asks nothing of other sites: fonts and everything else come from its own origin", { skip }, async (t) => {
  const { p, errors } = await page(t);
  const away = [];
  p.on("request", (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) away.push(r.url()); });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  /* fonts.css splits the fonts by unicode-range: load the slices some screen text needs */
  const faces = await p.evaluate(async () => [(await document.fonts.load('16px "DotGothic16"', "本机存档「存档」。")).length, (await document.fonts.load('16px "VT323"', "09:41 LP-86")).length]);
  assert.ok(faces[0] >= 2 && faces[1] >= 1, "both LCD fonts load: " + faces);
  assert.deepEqual(away, []);
  assert.deepEqual(errors, []);
});

/* the sandboxed app frame cannot reach a service worker; Chromium logs that once per app start */
const SW_NOISE = /Service worker is disabled because the context is sandboxed/;
const tiles = (p) => p.$$eval("#home .app .label", (l) => l.map((x) => x.textContent));

test("preinstalled apps: installed on first start after the built-ins, and a removed one stays removed", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2, null, { timeout: 10000 });
  const home = await tiles(p);
  assert.deepEqual(home.slice(-2), ["计算器", "点阵画板"]);
  assert.ok(!home.slice(0, -2).includes("点阵画板"), "paint is no longer a built-in");
  /* remove paint, start again: it does not come back */
  /* the tiles show before the store records which ids it handled, and removal deletes without waiting:
     reloading before those writes land would install paint again, so wait for IndexedDB itself */
  const doc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); }; get.onerror = () => reject(get.error); };
  }), path);
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
  await until(async () => ((await doc("data/users/local/preinstall"))?.ids || []).length === 2, "the preinstall record");
  await p.locator("#home .app", { hasText: "点阵画板" }).click();
  await p.click("#run-more"); await p.click("#run-del"); await p.click("#run-del-wrap .btn:not(.ghost)");
  await until(async () => !(await doc("data/users/local/apps/items/paint")), "paint's removal");
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(500);
  assert.deepEqual((await tiles(p)).slice(-1), ["计算器"]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("removing an app keeps its save; Settings clears it; a damaged save is reported and kept", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.S.db);
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
  const getDoc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); };
      get.onerror = () => reject(get.error);
    };
  }), path);
  const putDoc = (path, data) => p.evaluate(({ path, data }) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("docs", "readwrite");
      tx.objectStore("docs").put({ path, parent: path.slice(0, path.lastIndexOf("/")), data });
      tx.oncomplete = () => { req.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), { path, data });
  const frame = async (flag) => {
    for (let i = 0; i < 100; i++) {
      const f = p.frames().find((x) => x !== p.mainFrame());
      if (f && await f.evaluate((flag) => !!window[flag], flag).catch(() => false)) return f;
      await p.waitForTimeout(100);
    }
    assert.fail("timed out waiting for the app frame");
  };
  const html = "<!doctype html><html><body><script>window.ready=true;<" + "/script></body></html>";
  const SAVE = "data/users/local/appdata/items/probe";

  /* a save, then remove the app: the document stays */
  await runInRuntime(p, "probe", html);
  let f = await frame("ready");
  assert.equal(await f.evaluate(() => PAD.saveInfo()), null, "nothing saved yet");
  await f.evaluate(() => PAD.save("k", { hello: "world" }));
  await p.waitForTimeout(800);
  let saved = await getDoc(SAVE);
  assert.deepEqual(saved.kv, { k: { hello: "world" } });
  assert.equal(saved.v, 1);
  assert.equal(saved.app.id, "probe");
  await p.click("#run-more"); await p.click("#run-del");
  assert.match(await p.textContent("#run-del-wrap .btn:not(.ghost)"), /存档会留着/);
  await p.click("#run-del-wrap .btn:not(.ghost)");
  await p.waitForSelector("#v-home:not([hidden])");
  saved = await getDoc(SAVE);
  assert.ok(saved, "the save survived removing the app");

  /* the list names the removed app, and a reinstall reads the old save */
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-saves-open");
  await p.waitForSelector("#v-set-saves:not([hidden])");
  await p.waitForSelector("#set-saves-list li");
  assert.match(await p.textContent("#set-saves-list"), /probe/);
  assert.match(await p.textContent("#set-saves-list"), /已卸载/);
  assert.ok(await p.evaluate(() => {
    const v = document.getElementById("v-set-saves");
    v.style.width = "331px"; v.style.height = "359px"; v.style.flex = "none";
    const ok = v.scrollWidth <= v.clientWidth + 1;
    v.style.width = ""; v.style.height = ""; v.style.flex = "";
    return ok;
  }), "the save list has no sideways scroll at 331");
  await p.click("#set-saves-back");
  await runInRuntime(p, "probe", html);
  f = await frame("ready");
  assert.deepEqual(await f.evaluate(() => PAD.load("k")), { hello: "world" });

  /* schema and saveInfo travel with the document */
  await f.evaluate(() => { PAD.setSchema(2); PAD.save("k", { hello: "again" }); });
  await p.waitForTimeout(800);
  saved = await getDoc(SAVE);
  assert.equal(saved.schema, 2);
  assert.deepEqual(saved.kv, { k: { hello: "again" } });
  assert.equal((await f.evaluate(() => PAD.saveInfo())).schema, 2);

  /* clear it from Settings, two taps */
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-saves-open");
  await p.waitForSelector("#set-saves-list li");
  await p.click("#set-saves-del-btn-0");
  /* the armed row names the program and the size, and says it cannot be undone (issue #281) */
  assert.match(await p.textContent("#set-saves-list"), /清除「probe」的 .+ 存档？不能撤销。/);
  await p.click("#set-saves-del-0 .btn:not(.ghost)");
  await until(async () => (await getDoc(SAVE)) === null, "the save to be cleared");
  assert.match(await p.textContent("#toast"), /存档已清除/);

  /* a damaged save: the app gets a rejection, the player a notice, and the bytes stay */
  await putDoc(SAVE, { v: 1, kv: "not a save" });
  await p.click("#set-saves-back");
  await runInRuntime(p, "probe", "<!doctype html><html><body><script>window.__code=null;PAD.load('k').then(function(){window.__code='loaded';},function(e){window.__code=e.code;});window.ready=true;<" + "/script></body></html>");
  f = await frame("ready");
  await until(async () => (await f.evaluate(() => window.__code)) === "corrupt", "the corrupt rejection");
  assert.match(await p.textContent("#toast"), /存档已损毁/);
  await f.evaluate(() => PAD.save("k", { hello: "new" }));
  await p.waitForTimeout(800);
  assert.deepEqual((await getDoc(SAVE)).kv, "not a save", "a write does not replace the damaged bytes");
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-saves-open");
  await p.waitForSelector("#set-saves-list li");
  assert.match(await p.textContent("#set-saves-list"), /读不出来/);
  await p.click("#set-saves-all");
  assert.match(await p.textContent("#set-saves-all-wrap .btn:not(.ghost)"), /^清除全部 1 个（.+），不能撤销$/);
  await p.click("#set-saves-all-wrap .btn:not(.ghost)");
  await until(async () => (await getDoc(SAVE)) === null, "the damaged save to be cleared");
  assert.match(await p.textContent("#toast"), /全部程序存档已清除/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("store: category filters split the catalogue, and one button updates every app", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  /* make the two preinstalled apps look like older builds */
  const age = (id) => p.evaluate((id) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction("docs", "readwrite"), store = tx.objectStore("docs");
      const get = store.get("data/users/local/apps/items/" + id);
      get.onerror = () => reject(get.error);
      get.onsuccess = () => { const v = get.result; v.data.sha256 = "old-" + id; store.put(v); };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), id);
  for (const id of ["calculator", "paint"]) await age(id);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  await p.waitForSelector("#store-list .store-item");

  assert.equal(await p.locator(".store-filter").count(), 8, "all + seven categories");
  assert.equal(await p.locator("#store-list .store-cat").count(), 7, "one section per category");
  assert.match(await p.locator("#store-updates").innerText(), /2 个程序有新版本/);
  await p.locator(".store-filter", { hasText: "游戏" }).click();
  /* counted from the index, so adding a game does not touch this shared file */
  const games = JSON.parse(readFileSync(join(ROOT, "registry/index.json"), "utf8")).apps.filter((a) => a.category === "game").length;
  assert.equal(await p.locator("#store-list .store-item").count(), games);
  assert.equal(await p.locator("#store-list .store-cat").count(), 0, "a filter shows one flat list");
  await p.locator(".store-filter", { hasText: "全部" }).click();

  await p.locator("#store-updates .btn").click();
  await p.waitForFunction(() => document.getElementById("store-updates").hidden, null, { timeout: 30000 });
  assert.match(await p.locator("#toast").innerText(), /全部更新好了（2 个）/);
  const labels = await p.locator("#store-list .store-item .btn").allInnerTexts();
  assert.equal(labels.filter((x) => x === "打开").length, 2, "both apps are current now");
  /* installing further down the list must not throw the page back to the top */
  await p.evaluate(() => { document.getElementById("v-store").scrollTop = 500; });
  await p.waitForTimeout(100);
  const scrolled = await p.evaluate(() => document.getElementById("v-store").scrollTop);
  await p.evaluate(() => {
    const li = [...document.querySelectorAll("#store-list .store-item")].find((x) => x.textContent.includes("纸塔"));
    li.querySelector("button").click();
  });
  await p.waitForFunction(() => [...document.querySelectorAll("#store-list .store-item")]
    .some((x) => x.textContent.includes("纸塔") && x.querySelector("button").textContent === "打开"), null, { timeout: 15000 });
  assert.equal(await p.evaluate(() => document.getElementById("v-store").scrollTop), scrolled, "the list stays where it was");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("store: an installed app whose code is gone shows 重新安装 at once, and 全部更新 brings the code back (issue #515)", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  const CODE = "data/users/local/code/items/calculator";
  const doc = (path, del) => p.evaluate(({ path, del }) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction("docs", del ? "readwrite" : "readonly"), store = tx.objectStore("docs");
      let out = null;
      if (del) store.delete(path);
      else { const get = store.get(path); get.onsuccess = () => { out = get.result ? get.result.data : null; }; }
      tx.oncomplete = () => { db.close(); resolve(out); };
      tx.onerror = () => reject(tx.error);
    };
  }), { path, del });
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
  await until(async () => !!(await doc(CODE))?.html, "the calculator's code");
  /* the state issue #322 left some phones in: the record is there, its code is not */
  await doc(CODE, true);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  const button = () => p.evaluate(() => {
    const li = [...document.querySelectorAll("#store-list .store-item")].find((x) => x.textContent.includes("计算器"));
    return li ? li.querySelector("button").textContent : "";
  });
  /* without opening the app first */
  await until(async () => (await button()) === "重新安装", "重新安装 on the calculator");
  assert.match(await p.locator("#store-updates").innerText(), /1 个程序有新版本/);
  await p.locator("#store-updates .btn").click();
  await p.waitForFunction(() => document.getElementById("store-updates").hidden, null, { timeout: 30000 });
  assert.equal(await button(), "打开");
  assert.ok((await doc(CODE))?.html, "the code is stored again");
  /* and after a reload it stays 打开 */
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  await until(async () => (await button()) === "打开", "打开 after a reload");
  await p.waitForTimeout(300);
  assert.equal(await button(), "打开");
  assert.ok(await p.locator("#store-updates").isHidden());
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("store: 停止 ends an update that never answers, and an app removed while its update downloads stays removed", { skip, timeout: 90000 }, async (t) => {
  /* no service worker, so the route below sees the store's download */
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  const doc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); }; get.onerror = () => reject(get.error); };
  }), path);
  /* paint looks like an older build, so the store offers its update */
  await p.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction("docs", "readwrite"), store = tx.objectStore("docs");
      const get = store.get("data/users/local/apps/items/paint");
      get.onsuccess = () => { const v = get.result; v.data.sha256 = "old-paint"; store.put(v); };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  /* paint's file never answers until released */
  let release = null;
  await p.route("**/registry/apps/paint/index.html*", (r) => new Promise((go) => { release = () => { go(); return r.continue(); }; }));
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  await p.waitForSelector("#store-list .store-item");
  await p.waitForFunction(() => /1 个程序有新版本/.test(document.getElementById("store-updates").textContent));

  /* issue #442: 全部更新 hangs on paint; 停止 gives it up and the store works again */
  await p.locator("#store-updates .btn").click();
  await p.waitForFunction(() => /更新中 1\/1/.test(document.getElementById("store-updates").textContent));
  assert.equal(await p.locator("#store-updates .btn").innerText(), "停止");
  await p.locator("#store-updates .btn").click();
  await p.waitForFunction(() => /停了，更新了 0 个/.test(document.getElementById("toast").textContent));
  await p.waitForFunction(() => { const b = document.querySelector("#store-updates .btn"); return b && b.textContent === "全部更新" && !b.disabled; });
  assert.equal(await p.locator("#store-list .store-item button:disabled").count(), 0, "no entry stays grey");

  /* issue #441: update paint from its entry, remove it while the file is on its way, then let the file arrive */
  release = null;
  await p.evaluate(() => {
    const li = [...document.querySelectorAll("#store-list .store-item")].find((x) => x.textContent.includes("点阵画板"));
    li.querySelector("button").click();
  });
  await until(p, async () => !!release, "the update's request");
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "点阵画板" }).click();
  await p.click("#run-more"); await p.click("#run-del"); await p.click("#run-del-wrap .btn:not(.ghost)");
  await until(p, async () => !(await doc("data/users/local/apps/items/paint")), "paint's removal");
  await release();
  await p.waitForFunction(() => /点阵画板 已卸载，这次更新没有装回去/.test(document.getElementById("toast").textContent), null, { timeout: 15000 });
  await p.waitForTimeout(300);
  assert.equal(await doc("data/users/local/apps/items/paint"), null, "the removal stands");
  assert.equal(await doc("data/users/local/code/items/paint"), null, "no code was written back");
  assert.equal(await p.locator("#home .app:not(.builtin)").count(), 1, "the home screen keeps it removed");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("store: search finds an app by either language, ignores case, and clearing brings the catalogue back", { skip, timeout: 60000 }, async (t) => {
  /* no service worker: it would answer registry/index.json from its cache, past the route below */
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  /* a fixed day, so the seven-day NEW badge is stable: paper-tower is a week old,
     luck-compass is four days old, and Fake Yu's 2.1.1 update is today */
  await p.clock.install({ time: new Date(2026, 9, 28, 12, 0) });
  /* The badges come from the index's released / updated dates, which build-index stamps from git and which
     move whenever one of these apps ships a new version. Pin the five apps this test reads to the dates the
     comment above describes, so the test checks the badge rules, not the repo's release history. */
  const PINNED = {
    "paper-tower": { released: "2026-10-21" },
    "crossing": { released: "2026-10-20", updated: "2026-10-26" },
    "luck-compass": { released: "2026-10-24" },
    "fake-yu": { released: "2026-10-01", updated: "2026-10-28" },
    "gomoku": { released: "2026-10-07", updated: "2026-10-12" },
    "calculator": { released: "2026-10-01", updated: "2026-10-27" }
  };
  await p.route("**/registry/index.json*", async (r) => {
    const res = await r.fetch();
    const index = await res.json();
    for (const a of index.apps) {
      if (!PINNED[a.id]) continue;
      delete a.updated;
      Object.assign(a, PINNED[a.id]);
    }
    await r.fulfill({ response: res, json: index });
  });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  await p.waitForSelector("#store-list .store-item");
  const total = await p.locator("#store-list .store-item").count();

  await p.fill("#store-q", "纸");
  assert.equal(await p.locator("#store-list .store-item").count(), 1, "one app has 纸 in its name");
  assert.equal(await p.locator("#store-list .store-cat").count(), 0, "results are one flat list");
  assert.equal(await p.locator("#store-filters").isHidden(), true, "categories step aside while searching");
  assert.match(await p.textContent("#store-list"), /纸塔/);
  assert.match(await p.textContent("#store-state"), /1 个结果/);
  assert.equal(await p.locator("#store-list .store-badge").count(), 0, "a week-old app has no badge");

  await p.fill("#store-q", "PAPER");
  assert.match(await p.textContent("#store-list"), /纸塔/, "the English name finds it too");
  await p.fill("#store-q", "拼字");
  /* 更新 is for an app on this phone (issue #325): 拼字格 is not installed, so its new version wears nothing */
  assert.equal(await p.locator("#store-list .store-badge").count(), 0, "an app never installed wears no UPDATED");
  await p.fill("#store-q", "计算器");
  assert.equal((await p.locator("#store-list .store-item", { hasText: "计算器" }).locator(".store-badge").textContent()).trim(), "更新", "an installed app's two-day-old version wears UPDATED");
  await p.fill("#store-q", "罗盘");
  assert.equal((await p.textContent("#store-list .store-badge")).trim(), "新", "first published as 1.0.0: NEW, not UPDATED");
  await p.fill("#store-q", "滥竽");
  assert.equal(await p.locator("#store-list .store-badge").count(), 0, "1.0.0 -> 2.0.0 but not installed: no UPDATED, and too old for NEW");
  await p.fill("#store-q", "五子棋");
  assert.equal(await p.locator("#store-list .store-item").count(), 1);
  assert.equal(await p.locator("#store-list .store-badge").count(), 0, "an older app has no badge");
  await p.fill("#store-q", "zzzz");
  assert.match(await p.textContent("#store-list"), /没有找到/, "an empty result says so");

  await p.click("#store-q-clear");
  assert.equal(await p.locator("#store-list .store-item").count(), total, "clearing shows the whole catalogue");
  assert.equal(await p.locator(".store-filter").count(), 8);
  assert.equal(await p.locator("#store-filters").isHidden(), false);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("store: an app that asks for a capability shows its icons before install, and the grant is remembered", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });   /* ?debug: LOPDA_DEBUG.setButton presses the pad */
  await p.waitForFunction(() => document.querySelectorAll("#home .app:not(.builtin)").length === 2);
  await p.locator("#home .app.builtin", { hasText: "应用商店" }).click();
  await p.waitForSelector("#store-list .store-item");

  await p.fill("#store-q", "调音器");
  const item = p.locator("#store-list .store-item");
  await item.waitFor();
  assert.equal(await item.locator(".store-perms .perm").count(), 1, "the entry shows the microphone as one icon");
  assert.equal(await item.locator("small").filter({ hasText: "会用麦克风" }).count(), 0, "no line of permission text");

  await item.locator("button").click();
  await p.waitForSelector("#file-ask .ask-perms");
  assert.equal(await p.locator("#file-ask .ask-perm").count(), 1);
  assert.match(await p.textContent("#file-ask .ask-perm"), /麦克风/);
  /* a modal for VoiceOver: labelled by its question, the focus on the box (not on OK), back on the button after (#167) */
  assert.deepEqual(await p.evaluate(() => {
    const box = document.querySelector("#file-ask .box");
    return [box.getAttribute("role"), box.getAttribute("aria-modal"),
      document.getElementById(box.getAttribute("aria-labelledby")) === box.querySelector("p"), document.activeElement === box];
  }), ["dialog", "true", true, true]);
  await p.click("#file-no");
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim()), "安装",
    "the focus returns to the install button");
  await p.waitForSelector("#file-ask", { state: "detached" });
  assert.equal((await item.locator("button").innerText()).trim(), "安装", "cancelling changes nothing");

  /* Left / Right pick a button and A presses the picked one (decisions.md section 77): Right, then A cancels */
  await item.locator("button").click();
  await p.waitForSelector("#file-ask .ask-perms");
  assert.deepEqual(await p.evaluate(() => [document.getElementById("file-ok").classList.contains("ghost"),
    document.getElementById("file-no").classList.contains("ghost")]), [false, true], "OK is picked when it opens");
  /* the store has no chin pad on screen, so the keyboard does not reach it; press the pad's buttons directly */
  const pad = (b) => p.evaluate((b) => { window.LOPDA_DEBUG.setButton(b, true); window.LOPDA_DEBUG.setButton(b, false); }, b);
  await pad("right");
  assert.deepEqual(await p.evaluate(() => [document.getElementById("file-ok").classList.contains("ghost"),
    document.getElementById("file-no").classList.contains("ghost")]), [true, false], "Right picks Cancel");
  await pad("a");
  await p.waitForSelector("#file-ask", { state: "detached" });
  assert.equal((await item.locator("button").innerText()).trim(), "安装", "A on the picked Cancel installs nothing");

  await item.locator("button").click();
  await p.waitForSelector("#file-ask .ask-perms");
  await p.click("#file-ok");
  await p.waitForFunction(() => [...document.querySelectorAll("#store-list .store-item")]
    .some((x) => x.textContent.includes("调音器") && x.querySelector("button").textContent === "打开"), null, { timeout: 15000 });

  const granted = await p.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const get = req.result.transaction("docs").objectStore("docs").get("data/users/local/sensors");
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); };
      get.onerror = () => reject(get.error);
    };
  }));
  assert.equal(granted?.apps?.["string-tuner"]?.mic, true, "the install dialog granted the microphone");

  /* HOME scrolls the new tile into view: the grid is taller than the screen and the app sits at the end */
  await p.click("#home-key");
  await p.waitForTimeout(200);
  const tileBox = await p.locator("#home .app", { hasText: "调音器" }).boundingBox();
  const viewBox = await p.locator("#v-home").boundingBox();
  assert.ok(tileBox && viewBox, "the installed app has a home tile");
  assert.ok(tileBox.y >= viewBox.y - 1 && tileBox.y + tileBox.height <= viewBox.y + viewBox.height + 1,
    "the installed app is scrolled into view");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("a link straight to an app: installs it like the store, runs it, cleans the address, never fetches an installed copy again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const fetched = [];
  p.on("request", (r) => { if (r.url().includes("/registry/apps/klotski/")) fetched.push(r.url()); });
  await p.goto(base + "/runtime/?app=klotski&debug", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  assert.match(await p.textContent("#run-title"), /华容道/);
  assert.match(await p.locator("#toast").innerText(), /浏览器里的试玩/, "a browser tab says it is a trial, once");
  assert.equal(new URL(p.url()).search, "?debug", "the app parameter leaves the address, the rest stays");
  await p.locator("#run-frame").waitFor();
  /* back goes home, where the new tile is */
  await p.click("#run-back");
  await p.waitForSelector("#v-home:not([hidden])");
  assert.equal(await p.locator("#home .app", { hasText: "华容道" }).count(), 1);
  assert.equal(fetched.length, 1, "downloaded once");
  /* the same link again: the installed copy runs, nothing is downloaded */
  await p.goto(base + "/runtime/?app=klotski", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  assert.equal(fetched.length, 1, "an installed app is never fetched again by a link");
  /* a reload starts at home */
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && document.querySelectorAll("#home .app:not(.builtin)").length >= 3);
  await p.waitForTimeout(300);
  assert.equal(await p.isHidden("#v-run"), true);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("a preview link replaces an older installed copy from this push, keeping its save", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  const { createHash } = await import("node:crypto");
  /* the pages workflow stamps a preview's RUNTIME_VERSION with "+<sha7>"; the runtime tells previews by that "+" */
  const core = (await readFile(join(ROOT, "runtime/core.js"), "utf8"))
    .replace(/(var RUNTIME_VERSION=")([^"+]+)(")/, "$1$2+abc1234$3");
  await p.route("**/runtime/core.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: core }));
  const fetched = [];
  p.on("request", (r) => { if (r.url().includes("/registry/apps/klotski/")) fetched.push(r.url()); });
  /* every toast in order: the update notice is later covered by the trial line when the app opens, and both can
     land in one MutationObserver callback, so read each record's own text rather than the element's current one */
  await p.addInitScript(() => {
    window.__toasts = [];
    document.addEventListener("DOMContentLoaded", () => {
      const el = document.getElementById("toast");
      if (!el) return;
      new MutationObserver((records) => {
        for (const r of records) {
          const t = r.type === "characterData" ? r.target.data : (r.addedNodes[0] && r.addedNodes[0].textContent);
          if (t) window.__toasts.push(t);
        }
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  });
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
  const appFrame = () => p.frames().find((f) => f !== p.mainFrame());
  const doc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); };
      get.onerror = () => reject(get.error);
    };
  }), path);

  /* push 1: the link installs klotski from the preview and runs it; the player saves something */
  await p.goto(base + "/runtime/?app=klotski", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  await until(() => { const f = appFrame(); return f ? f.evaluate(() => !!window.PAD).catch(() => false) : false; }, "the app frame");
  await appFrame().evaluate(() => PAD.save("probe", { keep: 1 }));
  await p.waitForTimeout(900);
  assert.equal(await p.evaluate(() => LP.RUNTIME_VERSION), RUNTIME_VERSION + "+abc1234", "the page runs the stamped core");
  await until(async () => ((await doc("data/users/local/apps/items/klotski")) || {}).sha256, "the install record");
  const first = await doc("data/users/local/apps/items/klotski");
  assert.equal(fetched.length, 1, "push 1 downloaded the app once");

  /* push 2: the preview's registry describes a different build, whose hash matches its file */
  const original = await readFile(join(ROOT, "registry/apps/klotski/index.html"));
  const pushed = Buffer.concat([original, Buffer.from("\n<script>window.__previewPush=2;</" + "script>\n")]);
  const index = JSON.parse(await readFile(join(ROOT, "registry/index.json"), "utf8"));
  const entry = index.apps.find((a) => a.id === "klotski");
  entry.sha256 = createHash("sha256").update(pushed).digest("hex");
  entry.version = "9.9.9-preview";
  await p.route("**/registry/index.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(index) }));
  await p.route("**/registry/apps/klotski/index.html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: pushed }));

  await p.goto(base + "/runtime/?app=klotski", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  await until(async () => {
    const f = appFrame();
    return f ? await f.evaluate(() => window.__previewPush === 2).catch(() => false) : false;
  }, "the new copy to run");
  assert.equal(fetched.length, 2, "the new copy was fetched once more");
  await until(async () => (await p.evaluate(() => window.__toasts || [])).some((x) => /已更新/.test(x)), "the store's updated notice");

  const second = await doc("data/users/local/apps/items/klotski");
  assert.equal(second.sha256, entry.sha256, "the installed copy is this push's build");
  assert.equal(second.version, "9.9.9-preview");
  assert.notEqual(second.sha256, first.sha256);
  const saved = await doc("data/users/local/appdata/items/klotski");
  assert.deepEqual(saved.kv.probe, { keep: 1 }, "the save written before the update is kept");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("a production link runs the installed copy and fetches nothing when the registry moved on", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  const { createHash } = await import("node:crypto");
  const fetched = [];
  p.on("request", (r) => { if (r.url().includes("/registry/apps/klotski/")) fetched.push(r.url()); });
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
  const appFrame = () => p.frames().find((f) => f !== p.mainFrame());
  const doc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); };
      get.onerror = () => reject(get.error);
    };
  }), path);

  /* no stamp: a release build, so section 66 holds */
  await p.goto(base + "/runtime/?app=klotski", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  await until(() => { const f = appFrame(); return f ? f.evaluate(() => !!window.PAD).catch(() => false) : false; }, "the app frame");
  assert.equal(await p.evaluate(() => LP.RUNTIME_VERSION), RUNTIME_VERSION, "the page runs the unstamped release");
  await until(async () => ((await doc("data/users/local/apps/items/klotski")) || {}).sha256, "the install record");
  const installed = await doc("data/users/local/apps/items/klotski");
  assert.equal(fetched.length, 1, "the link installed it once");

  /* the registry moves on; a production link still opens the installed copy and downloads nothing */
  const original = await readFile(join(ROOT, "registry/apps/klotski/index.html"));
  const pushed = Buffer.concat([original, Buffer.from("\n<script>window.__previewPush=2;</" + "script>\n")]);
  const index = JSON.parse(await readFile(join(ROOT, "registry/index.json"), "utf8"));
  const entry = index.apps.find((a) => a.id === "klotski");
  entry.sha256 = createHash("sha256").update(pushed).digest("hex");
  entry.version = "9.9.9-preview";
  await p.route("**/registry/index.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(index) }));
  await p.route("**/registry/apps/klotski/index.html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: pushed }));

  await p.goto(base + "/runtime/?app=klotski", { waitUntil: "load" });
  await p.waitForSelector("#v-run:not([hidden])", { timeout: 15000 });
  assert.match(await p.textContent("#run-title"), /华容道/);
  await until(async () => {
    const f = appFrame();
    return f ? await f.evaluate(() => !!window.PAD && typeof window.__previewPush === "undefined").catch(() => false) : false;
  }, "the installed copy to run");
  await p.waitForTimeout(500);
  assert.equal(fetched.length, 1, "nothing is fetched for an installed app");
  const after = await doc("data/users/local/apps/items/klotski");
  assert.equal(after.sha256, installed.sha256, "the installed copy is untouched");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("a link: an app that asks for a capability is confirmed first, an unknown id stays home, a built-in opens", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/?app=string-tuner", { waitUntil: "load" });
  await p.waitForSelector("#file-ask .ask-perms", { timeout: 15000 });
  await p.click("#file-no");
  await p.waitForSelector("#file-ask", { state: "detached" });
  await p.waitForTimeout(300);
  assert.equal(await p.isHidden("#v-home"), false, "cancelling stays home");
  assert.equal(await p.locator("#home .app", { hasText: "调音器" }).count(), 0, "and installs nothing");

  await p.goto(base + "/runtime/?app=no-such-app", { waitUntil: "load" });
  await p.waitForFunction(() => /没找到链接里的程序/.test(document.getElementById("toast").textContent), null, { timeout: 15000 });
  assert.equal(await p.isHidden("#v-home"), false);

  await p.goto(base + "/runtime/?app=calendar", { waitUntil: "load" });
  await p.waitForSelector("#v-cal:not([hidden])", { timeout: 15000 });
  assert.equal(new URL(p.url()).search, "");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("the running app's ⋯ menu shares a link straight to it, and closes on a tap elsewhere", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  /* no share sheet in headless Chromium on Linux; make sure of it so the clipboard path runs */
  await p.evaluate(() => { try { delete Navigator.prototype.share; } catch {} });
  await p.waitForFunction(() => window.LP && LP.S.apps.some((a) => a.id === "calculator"));
  await p.evaluate(() => LP.runApp(LP.S.apps.find((a) => a.id === "calculator")));
  await p.waitForSelector("#v-run:not([hidden])");
  assert.equal(await p.isHidden("#run-menu"), true);
  await p.click("#run-more");
  assert.equal(await p.getAttribute("#run-more", "aria-expanded"), "true");
  await p.click("#run-title");
  assert.equal(await p.isHidden("#run-menu"), true, "a tap outside closes the menu");
  await p.click("#run-more");
  await p.click("#run-share");
  await p.waitForFunction(() => /链接已复制/.test(document.getElementById("toast").textContent));
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), base + "/runtime/?app=calculator");
  assert.equal(await p.isHidden("#run-menu"), true);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("the ⋯ menu offers 说明 only while the app listens to PAD.on(\"help\"), and sends it the event", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.S.apps.some((a) => a.id === "calculator"));
  /* an app that listens, counts the events, and stops listening after the second */
  const html = '<!doctype html><body style="height:100%"><p id="n">0</p><script>var n=0;function h(){n++;document.getElementById("n").textContent=String(n);if(n===2)PAD.off("help",h);}PAD.on("help",h);<\/script></body>';
  await p.evaluate((h) => LP.runApp({ id: "help-probe", name: "Probe", version: "1.0.0", html: h }), html);
  await p.waitForSelector("#v-run:not([hidden])");
  await p.waitForFunction(() => !document.getElementById("run-help").hidden);
  await p.click("#run-more");
  assert.equal(await p.textContent("#run-help"), "说明");
  await p.click("#run-help");
  assert.equal(await p.isHidden("#run-menu"), true, "picking it closes the menu");
  await p.frameLocator("#run-frame").locator("#n", { hasText: "1" }).waitFor();
  await p.click("#run-more"); await p.click("#run-help");
  await p.frameLocator("#run-frame").locator("#n", { hasText: "2" }).waitFor();
  await p.waitForFunction(() => document.getElementById("run-help").hidden, null, { timeout: 5000 });
  assert.equal(await p.$eval("#run-share", (e) => e.hidden), false, "share stays for a store app");

  /* calculator does not listen: no 说明 */
  await p.evaluate(() => LP.runApp(LP.S.apps.find((a) => a.id === "calculator")));
  await p.waitForTimeout(500);
  assert.equal(await p.isHidden("#run-help"), true);

  /* a local script has no share or remove; its ⋯ appears only for 说明 */
  await p.evaluate((h) => LP.runApp({ id: "script-probe", name: "Script", local: true, html: h }), html);
  await p.waitForFunction(() => !document.getElementById("run-more").hidden);
  await p.click("#run-more");
  assert.equal(await p.isHidden("#run-share"), true);
  assert.equal(await p.isHidden("#run-del-wrap"), true);
  await p.click("#run-help");
  await p.frameLocator("#run-frame").locator("#n", { hasText: "1" }).waitFor();
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("◂ is the app's back key while it listens to PAD.on(\"back\"); PAD.guard makes HOME and ◂ leave only when held", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && LP.S.apps.some((a) => a.id === "calculator"));
  /* an app that counts ◂ and switches its back and guard by a word in its page */
  const html = '<!doctype html><body style="height:100%"><p id="n">0</p><script>var n=0;function b(){n++;document.getElementById("n").textContent=String(n);}' +
    'window.addEventListener("message",function(e){var d=e.data;if(!d||!d.probe)return;if(d.probe==="back")PAD.on("back",b);if(d.probe==="noback")PAD.off("back",b);' +
    'if(d.probe==="guard")PAD.guard("这一课的进度不会保存");if(d.probe==="noguard")PAD.guard(null);});<\/script></body>';
  const probe = (w) => p.evaluate((x) => document.getElementById("run-frame").contentWindow.postMessage({ probe: x }, "*"), w);
  const hold = async (sel, ms) => {
    const r = await p.locator(sel).boundingBox();
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
  };
  const run = () => p.evaluate((h) => LP.runApp({ id: "back-probe", name: "Probe", version: "1.0.0", html: h }), html);
  await run();
  await p.waitForSelector("#v-run:not([hidden])");
  await p.frameLocator("#run-frame").locator("#n").waitFor();

  /* listening: ◂ goes to the app, the app stays */
  await probe("back");
  await p.waitForFunction(() => LP.S.runBack === true);
  await p.click("#run-back");
  await p.frameLocator("#run-frame").locator("#n", { hasText: "1" }).waitFor();
  assert.equal(await p.isHidden("#v-run"), false);

  /* guarded: a tap on HOME only shows the hint with the app's line; the app is still there */
  await probe("guard");
  await p.waitForFunction(() => LP.S.runGuard === "这一课的进度不会保存");
  await p.click("#home-key");
  await p.waitForFunction(() => /按住 HOME 离开\n这一课的进度不会保存/.test(document.getElementById("toast").textContent));
  assert.equal(await p.$eval("#toast", (e) => e.classList.contains("mid")), true, "the hint sits mid-screen");
  assert.equal(await p.isHidden("#v-run"), false, "a tap on HOME does not leave");
  /* a short press is a tap too */
  await hold("#home-key", 250);
  assert.equal(await p.isHidden("#v-run"), false, "let go too early: still there");
  /* ◂ is the app's back, so it is never held */
  await p.click("#run-back");
  await p.frameLocator("#run-frame").locator("#n", { hasText: "2" }).waitFor();

  /* not listening to back but guarded: ◂ needs the hold too */
  await probe("noback");
  await p.waitForFunction(() => LP.S.runBack === false);
  await p.click("#run-back");
  await p.waitForFunction(() => /按住 ◂ 离开/.test(document.getElementById("toast").textContent));
  assert.equal(await p.isHidden("#v-run"), false);
  await hold("#run-back", 800);
  await p.waitForSelector("#v-home:not([hidden])");
  assert.equal(await p.$eval("#run-back", (e) => e.classList.contains("holding")), false);

  /* again, then held HOME leaves; and the guard ends with the app */
  await run();
  await p.waitForSelector("#v-run:not([hidden])");
  await p.frameLocator("#run-frame").locator("#n").waitFor();
  assert.equal(await p.evaluate(() => LP.S.runGuard), null, "a new run starts unguarded");
  await probe("guard");
  await p.waitForFunction(() => typeof LP.S.runGuard === "string");
  await hold("#home-key", 800);
  await p.waitForSelector("#v-home:not([hidden])");
  assert.equal(await p.evaluate(() => LP.S.runGuard), null);

  /* turned off: one tap leaves, as before */
  await run();
  await p.waitForSelector("#v-run:not([hidden])");
  await p.frameLocator("#run-frame").locator("#n").waitFor();
  await probe("guard"); await p.waitForFunction(() => typeof LP.S.runGuard === "string");
  await probe("noguard"); await p.waitForFunction(() => LP.S.runGuard === null);
  await p.click("#home-key");
  await p.waitForSelector("#v-home:not([hidden])");
  /* an app that never calls either (calculator): ◂ and HOME leave at once */
  await p.evaluate(() => LP.runApp(LP.S.apps.find((a) => a.id === "calculator")));
  await p.waitForSelector("#v-run:not([hidden])");
  await p.click("#run-back");
  await p.waitForSelector("#v-home:not([hidden])");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("files: the runtime's dialog guards PAD.exportFile and PAD.importFile (paint)", { skip, timeout: 30000 }, async (t) => {
  /* a mouse, not touch: on a coarse pointer the runtime saves through the share sheet, which headless Chromium lacks */
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true, locale: "zh-CN" });
  t.after(() => p.close());
  const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "点阵画板" }).click();
  const app = p.frameLocator("#run-frame");
  await app.locator("#cv").waitFor();
  /* cancel: nothing leaves, the app hears "cancelled" and stays quiet */
  await app.locator("#more").click(); await app.locator("#exp").click();
  assert.match(await p.textContent("#file-ask p"), /^导出「lopda-\d{8}-\d{4}\.png」？$/);
  await p.click("#file-no");
  await p.waitForSelector("#file-ask .box", { state: "detached" });
  /* OK: on a desktop the file downloads */
  await app.locator("#more").click(); await app.locator("#exp").click();
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#file-ok")]);
  assert.match(d.suggestedFilename(), /^lopda-\d{8}-\d{4}\.png$/);
  const png = await (await import("node:fs/promises")).readFile(await d.path());
  assert.equal(png.readUInt32BE(16), 768, "8x upscale");
  /* import: OK opens the system file picker; the picture comes back as four tones */
  await app.locator("#more").click(); await app.locator("#imp").click();
  assert.equal(await p.textContent("#file-ok"), "选文件");
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.click("#file-ok")]);
  await chooser.setFiles({ name: "x.png", mimeType: "image/png", buffer: png });
  await app.locator("#msg", { hasText: "已转成" }).waitFor();
  /* an app without the permission is refused before any dialog */
  await p.evaluate(() => { window.LP.S.running.permissions = []; });
  const frame = p.frames().find((f) => f !== p.mainFrame());
  const refused = await frame.evaluate(() => PAD.importFile({ accept: [] }).then(() => "resolved", (e) => e.message));
  assert.match(refused, /permission/);
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  assert.deepEqual(errors, []);
});

test("paint: toolbar stays two rows and canvas keeps its size at 331x473", { skip, timeout: 30000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 375, height: 844 }, locale: "zh-CN" });
  t.after(() => p.close());
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "点阵画板" }).click();
  const frame = p.locator("#run-frame");
  await frame.waitFor();
  await frame.evaluate((el) => { el.style.width = "331px"; el.style.height = "473px"; el.style.flex = "none"; });
  const app = p.frameLocator("#run-frame");
  await app.locator("#cv").waitFor();
  const layout = await app.locator("#app").evaluate((root) => {
    const row = (id) => {
      const boxes = [...root.querySelector("#" + id).children]
        .filter((child) => getComputedStyle(child).display !== "none")
        .map((child) => child.getBoundingClientRect());
      return { tops: boxes.map((box) => box.top), height: Math.max(...boxes.map((box) => box.bottom)) - Math.min(...boxes.map((box) => box.top)) };
    };
    return {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
      first: row("t1"),
      second: row("t2"),
      canvas: root.querySelector("#cv").getBoundingClientRect().width
    };
  });
  assert.deepEqual([layout.width, layout.height], [331, 473]);
  assert.equal(new Set(layout.first.tops.map((top) => Math.round(top))).size, 1, "row 1 controls stay on one line");
  assert.equal(new Set(layout.second.tops.map((top) => Math.round(top))).size, 1, "row 2 controls stay on one line");
  assert.equal(layout.first.height, 44);
  assert.equal(layout.second.height, 44);
  assert.ok(layout.canvas >= 269, `canvas is at least 20px below the pre-#42 baseline (got ${layout.canvas}px)`);
});

for (const id of readdirSync(join(ROOT, "registry", "apps"))) {
  test(`app ${id} loads in the dev harness and reports no errors`, { skip }, async (t) => {
    const { p, errors } = await page(t);
    await p.goto(`${base}/sdk/dev.html?app=registry/apps/${id}`, { waitUntil: "load" });
    await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
    /* press a few buttons, as a player would */
    for (const key of ["x", "ArrowDown", "x", "Enter", "z"]) { await p.keyboard.press(key); await p.waitForTimeout(120); }
    await p.waitForTimeout(500);
    const log = await p.textContent("#log");
    assert.doesNotMatch(log, /ERROR|load failed/, log);
    assert.deepEqual(errors, []);
  });
}

/* zhenyao-tower: helpers to drive the battle in the app frame */
async function zhenyao(t) {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/zhenyao-tower`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  const app = p.frames().find((f) => f !== p.mainFrame());
  /* the harness logs "loaded" as it sets the frame's srcdoc; wait for the game itself, or the first
     evaluate can run in the document being replaced */
  await app.waitForFunction(() => typeof game !== "undefined" && typeof Battle !== "undefined", null, { timeout: 5000 });
  const press = async (...keys) => { for (const k of keys) { await p.keyboard.press(k); await p.waitForTimeout(150); } };
  const menu = () => app.evaluate(() => { const S = typeof Battle !== "undefined" && Battle.S(); return S && S.menu ? S.menu.kind : null; });
  const until = async (kind, ms = 15000) => { const t0 = Date.now(); while ((await menu()) !== kind) { assert.ok(Date.now() - t0 < ms, "waiting for the " + kind + " menu"); await p.waitForTimeout(50); } };
  const dealt = () => app.evaluate(() => Battle.S().b.foes.reduce((s, f) => s + f.maxHp - f.hp, 0));
  /* the title is the menu now: 演武 follows 继续 / 新游戏 when a save exists, or 新游戏 otherwise */
  const gallery = async () => { await app.waitForSelector("canvas.lotitle"); await press("ArrowDown", "x"); await until("cmd"); };
  /* from the command menu: cast spell k at the first target */
  const cast = async (k) => {
    await app.evaluate(() => { Battle.S().menu.i = 1; });
    await press("x"); await until("list");
    await app.evaluate((k) => { const m = Battle.S().menu; m.i = k; m.top = Math.max(0, k - 2); }, k);
    await press("x", "x");
  };
  return { p, errors, app, press, until, dealt, gallery, cast };
}

test("zhenyao-tower: all six spells play in 演武, the battle on the title menu", { skip, timeout: 90000 }, async (t) => {
  const z = await zhenyao(t);
  await z.gallery();
  for (let k = 0; k < 6; k++) {
    const before = await z.dealt();
    await z.cast(k);
    await z.until("cmd");
    assert.ok((await z.dealt()) > before, `spell ${k} did damage`);
  }
  assert.deepEqual(z.errors, []);
  assert.doesNotMatch(await z.p.textContent("#log"), /ERROR/);
});

test("zhenyao-tower: a spell seen before skips with A, with the same damage", { skip, timeout: 60000 }, async (t) => {
  const z = await zhenyao(t);
  /* a fixed random number: every cast of a spell does the same damage */
  await z.app.evaluate(() => { Math.random = () => 0.5; });
  await z.gallery();
  const timed = async (skip) => {
    const before = await z.dealt(), t0 = Date.now();
    await z.cast(3);   /* 离火符: about 3 s in full */
    if (skip) { await z.p.waitForTimeout(400); await z.press("x"); }
    await z.until("cmd");
    return { dmg: (await z.dealt()) - before, ms: Date.now() - t0 };
  };
  const full = await timed(false);
  /* a second showing without A plays in full, with the same damage */
  const again = await timed(false);
  const cut = await timed(true);
  assert.equal(cut.dmg, full.dmg, "same damage when skipped");
  assert.equal(again.dmg, full.dmg);
  assert.ok(cut.ms < full.ms - 1200, `skipped ${cut.ms} ms vs full ${full.ms} ms`);
  /* the cut leaves the scene at rest */
  const rest = await z.app.evaluate(() => { const S = Battle.S(); return [S.cam.yaw === Battle.HOME.yaw, S.light, S.sky, S.bars, S.hud]; });
  assert.deepEqual(rest, [true, 1, 1, 0, true]);
  assert.deepEqual(z.errors, []);
});

test("zhenyao-tower: ZT.fight (tests only, not on any menu) starts a route fight", { skip, timeout: 30000 }, async (t) => {
  const z = await zhenyao(t);
  await z.app.evaluate(() => ZT.fight(3, 0));
  await z.until("cmd");
  assert.equal(await z.app.evaluate(() => Battle.S().b.foes[0].id), "mirage");
  assert.deepEqual(z.errors, []);
});

/* The whole game, played by tests/zhenyao-play.js ("full": breadth-first walking, A through every dialogue, the smart
   battle player) from 新游戏 on the title to 序章 完. Real time would be more than 20 minutes, so the app frame's clock is
   ours: requestAnimationFrame is replaced (after the game has started; lo-game asks for the next frame every tick) by a queue
   that the script's own loop pumps, one 1/60 s step per call and a yield through a MessageChannel in between, which has none of
   setTimeout's 4 ms floor. Math.random is seeded, so the run is the same every time. */
test("zhenyao-tower: a scripted player goes from a new game to 序章 完", { skip, timeout: 1500000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/zhenyao-tower`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  const app = p.frames().find((f) => f !== p.mainFrame());
  await app.waitForFunction(() => typeof game !== "undefined" && typeof ZT !== "undefined", null, { timeout: 5000 });
  await app.evaluate(async () => {
    const queue = [];
    let ts = performance.now(), a = 1;
    window.requestAnimationFrame = (f) => { queue.push(f); return queue.length; };
    window.__frame = () => { const q = queue.splice(0); ts += 1000 / 60 + 1e-4; q.forEach((f) => f(ts)); };
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const ch = new MessageChannel(), waiting = [];
    ch.port1.onmessage = () => waiting.shift()();
    window.__yield = () => new Promise((r) => { waiting.push(r); ch.port2.postMessage(0); });
    /* the frame that was already asked for from the real clock runs once more and asks again, into the queue */
    while (!queue.length) await new Promise((r) => setTimeout(r, 5));
  });
  await app.addScriptTag({ path: join(ROOT, "tests", "zhenyao-play.js") });
  const t0 = Date.now();
  const frames = await app.evaluate(() => PLAY.run("full"));
  const secs = (Date.now() - t0) / 1000;
  console.log(`  zhenyao-tower full playthrough: ${frames} frames (${(frames / 60 / 60).toFixed(1)} game minutes) in ${secs.toFixed(0)} s`);
  const st = await app.evaluate(() => { const s = ZT.state(); return { scene: s.scene, ended: s.ended, cleared: s.cleared, level: s.hero.level, boss: !!s.flags.beat["top:B"] }; });
  assert.ok(st.ended, "reached 序章 完: " + JSON.stringify(st));
  assert.ok(st.cleared && st.boss && st.level >= 7, JSON.stringify(st));
  assert.deepEqual(errors, []);
  assert.doesNotMatch(await p.textContent("#log"), /ERROR/);
});

/* ---------- the calendar (万年历) ---------- */
import vm from "node:vm";
import { readFileSync } from "node:fs";
const LUNAR = (() => {
  const ctx = vm.createContext({ console }); ctx.window = ctx;
  vm.runInContext(readFileSync(join(ROOT, "runtime", "lunar.js"), "utf8"), ctx);
  return ctx.LopdaLunar;
})();
const JSD = "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/";
const FIXED = new Date(2026, 9, 11, 10, 0, 0);   /* 2026-10-11, lunar 九月初二 */

/* a page with a fixed clock; service workers blocked so page.route sees every request */
async function calPage(t, { locale = "zh-CN", time = FIXED, route } = {}) {
  const { p, errors } = await page(t, { locale, serviceWorkers: "block" });
  const seen = [];
  await p.route("https://cdn.jsdelivr.net/**", async (r) => {
    seen.push({ url: r.request().url(), headers: await r.request().allHeaders() });
    if (route) return route(r);
    return r.fulfill({ status: 404, body: "not found" });
  });
  await p.clock.install({ time });
  const away = [];
  p.on("request", (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) away.push(r.url()); });
  const open = async () => {
    await p.locator("#home .app", { hasText: locale === "en-US" ? "Calendar" : "万年历" }).click();
    await p.locator("#v-cal:not([hidden])").waitFor();
    await p.waitForTimeout(400);
  };
  const boot = async (reload) => {
    if (reload) await p.reload({ waitUntil: "networkidle" }); else await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
    await p.waitForTimeout(400);
  };
  return { p, errors, seen, away, open, boot };
}
const notBlocked = (errors) => errors.filter((e) => !/Failed to load resource/.test(e) && !SW_NOISE.test(e));

test("the runtime asks nothing of other sites, except the calendar's holiday file on jsDelivr", { skip, timeout: 30000 }, async (t) => {
  const c = await calPage(t);
  await c.boot();
  assert.deepEqual(c.away, [], "the home screen asks nobody");
  await c.open();
  /* 2026 is bundled, so only next year's file is missing */
  assert.deepEqual(c.away, [JSD + "2027.json"]);
  assert.equal(c.seen.length, 1);
  const h = c.seen[0].headers;
  assert.ok(!("cookie" in h), "no cookies");
  assert.ok(!("referer" in h), "no referrer: " + h.referer);
  assert.deepEqual(notBlocked(c.errors), []);
  /* the 7-day rule: not again from home, not after a reload */
  await p_home(c.p); await c.open();
  await c.boot(true); await c.open();
  assert.equal(c.seen.length, 1, "no second request");
  assert.deepEqual(notBlocked(c.errors), []);
});
const p_home = (p) => p.click("#home-key");

test("calendar: a downloaded year is kept, shown with the 休 badge, and survives offline", { skip, timeout: 30000 }, async (t) => {
  const file = { year: 2027, papers: [], days: [{ name: "元旦", date: "2027-01-01", isOffDay: true }] };
  const c = await calPage(t, { route: (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(file) }) });
  await c.boot();
  await c.open();
  assert.equal(c.seen.length, 1);
  /* October 2026 -> January 2027: three pages */
  for (let i = 0; i < 3; i++) await c.p.click("#cal-next");
  assert.equal(await c.p.textContent("#cal-ym"), "2027年1月");
  const jan1 = c.p.locator("#cal-grid .cal-cell:not(.out)").first();
  assert.equal(await jan1.locator("i.off").textContent(), "休");
  /* offline: the route now fails; the file comes from IndexedDB and nothing is asked */
  await c.p.unroute("https://cdn.jsdelivr.net/**");
  const again = [];
  await c.p.route("https://cdn.jsdelivr.net/**", (r) => { again.push(r.request().url()); return r.abort(); });
  await c.boot(true); await c.open();
  for (let i = 0; i < 3; i++) await c.p.click("#cal-next");
  assert.equal(await c.p.locator("#cal-grid .cal-cell:not(.out)").first().locator("i.off").count(), 1);
  assert.deepEqual(again, []);
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: month view, today, a day off, the day sheet, and a lunar yearly date on the home tile", { skip, timeout: 60000 }, async (t) => {
  assert.equal(LUNAR.fromSolar(2026, 10, 11).month, 9);
  assert.equal(LUNAR.fromSolar(2026, 10, 11).day, 2, "2026-10-11 is lunar 九月初二");
  assert.equal(LUNAR.fromSolar(2026, 10, 14).day, 5);
  const c = await calPage(t);
  const { p } = c;
  await c.boot(); await c.open();
  assert.equal(await p.textContent("#cal-ym"), "2026年10月");
  const today = p.locator("#cal-grid .cal-cell.today");
  assert.equal(await today.count(), 1);
  assert.equal(await today.locator("span").textContent(), "初二");
  const oct1 = p.locator("#cal-grid .cal-cell:not(.out)").first();
  assert.equal(await oct1.locator("i.off").textContent(), "休");
  assert.equal(await oct1.locator("span").textContent(), "国庆节");
  /* arrows move the day */
  await p.keyboard.press("ArrowRight");
  assert.ok(!(await today.getAttribute("class")).includes("sel"));
  await p.keyboard.press("ArrowLeft");
  assert.ok((await today.getAttribute("class")).includes("sel"));
  /* B, the month view's "back", also comes back to today, across a month; on today it changes nothing */
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowDown");
  assert.equal(await p.textContent("#cal-ym"), "2026年11月");
  await p.keyboard.press("z");
  assert.equal(await p.textContent("#cal-ym"), "2026年10月");
  assert.ok((await today.getAttribute("class")).includes("sel"));
  await p.keyboard.press("z");
  assert.ok((await today.getAttribute("class")).includes("sel"));
  assert.ok(await p.isHidden("#cal-sheet"), "B on today opens nothing");
  assert.ok(await p.isVisible("#v-cal"), "and does not leave the calendar");
  /* A opens the day */
  await p.keyboard.press("x");
  assert.match(await p.textContent("#cal-sheet"), /农历九月初二/);
  /* A again: the add form. A lunar date three days from today (九月初五) */
  await p.keyboard.press("x");
  await p.fill("#cal-name", "妈妈生日");
  await p.click(".cal-kind button:has-text('按农历')");
  const plus = p.locator(".cal-step").nth(1).locator("button", { hasText: "+" });
  for (let i = 0; i < 3; i++) await plus.click();
  assert.equal(await p.locator(".cal-step").nth(1).locator("b").textContent(), "初五");
  await p.click("#cal-sheet .sk-a");
  await p.waitForFunction(() => /妈妈生日/.test(document.getElementById("cal-sheet").textContent));
  await p.click("#home-key");
  assert.equal(await p.locator("#home .app", { hasText: "万年历" }).locator(".tag").textContent(), "3天后 妈妈生日");
  /* a reload: the date is stored; the boot hint shows once per day */
  await c.boot(true);
  assert.equal(await p.locator("#home .app", { hasText: "万年历" }).locator(".tag").textContent(), "3天后 妈妈生日");
  await p.waitForFunction(() => /3天后：妈妈生日/.test(document.getElementById("toast").textContent) && !document.getElementById("toast").hidden, null, { timeout: 5000 });
  await c.boot(true);
  await p.waitForTimeout(800);
  assert.ok(!/妈妈生日/.test(await p.evaluate(() => document.getElementById("toast").hidden ? "" : document.getElementById("toast").textContent)), "no second hint today");
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: a leap-month birthday falls in the regular month in a year without that leap month", { skip, timeout: 60000 }, async (t) => {
  assert.equal(LUNAR.leapMonth(2026), 0);
  const on = LUNAR.toSolar(2026, 6, 15, false);
  const days = Math.round((Date.UTC(on.y, on.m - 1, on.d) - Date.UTC(2026, 0, 10)) / 86400000);
  const c = await calPage(t, { time: new Date(2026, 0, 10, 10, 0, 0) });
  const { p } = c;
  await c.boot(); await c.open();
  await p.keyboard.press("x"); await p.keyboard.press("x");
  await p.fill("#cal-name", "闰月生日");
  await p.click(".cal-kind button:has-text('按农历')");
  await p.click(".cal-step button:has-text('闰月')");
  /* from the lunar date of the selected day (十一月廿二) back to month 6, day 15 */
  const minus = (n) => p.locator(".cal-step").nth(n).locator("button", { hasText: "−" });
  const cur = LUNAR.fromSolar(2026, 1, 10);
  for (let i = 0; i < cur.month - 6; i++) await minus(0).click();
  for (let i = 0; i < cur.day - 15; i++) await minus(1).click();
  await p.click("#cal-sheet .sk-a");
  await p.keyboard.press("z");   /* B closes the day sheet */
  await p.click("#cal-list-btn");
  const row = await p.textContent("#cal-sheet .cal-list li");
  assert.ok(row.includes("闰月生日"), row);
  assert.ok(row.includes(`${days}天后 · ${on.m}/${on.d}`), `${row} (expected ${days}天后 · ${on.m}/${on.d})`);
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: the list follows the highlighted row; on a short window the go-to and add panels scroll and keep their soft keys", { skip, timeout: 60000 }, async (t) => {
  const c = await calPage(t);
  const { p } = c;
  await c.boot();
  for (let m = 1; m <= 12; m++) {
    await idb.setDoc(p, "data/users/local/calendar/days/m" + m, { name: "纪念日" + m, month: m, day: 20, lunar: false, leap: false });
  }
  await c.boot(true);
  await c.open();
  /* issue 288: ten presses down keep the highlighted row inside the list's visible box */
  await p.click("#cal-list-btn");
  for (let i = 0; i < 10; i++) await p.keyboard.press("ArrowDown");
  const box = await p.evaluate(() => {
    const ul = document.querySelector("#cal-sheet .cal-list"), on = ul.querySelector("li.on");
    const u = ul.getBoundingClientRect(), r = on.getBoundingClientRect();
    return { top: r.top - u.top, bottom: u.bottom - r.bottom, scroll: ul.scrollTop, index: [...ul.children].indexOf(on) };
  });
  assert.equal(box.index, 10);
  assert.ok(box.scroll > 0 && box.top >= -0.5 && box.bottom >= -0.5, "the highlighted row is in view: " + JSON.stringify(box));
  await p.keyboard.press("z");
  /* issue 287: 375 x 587 (and the 375 x 547 Safari tab) leave the soft keys whole under the go-to and add panels */
  for (const height of [587, 547]) {
    await p.setViewportSize({ width: 375, height });
    await p.waitForTimeout(150);
    for (const open of [async () => p.keyboard.press("Enter"), async () => { await p.keyboard.press("x"); await p.keyboard.press("x"); await p.click(".cal-kind button:has-text('按农历')"); }]) {
      await open();
      await p.waitForSelector("#cal-sheet:not([hidden])");
      const fit = await p.evaluate(() => {
        const sh = document.getElementById("cal-sheet").getBoundingClientRect();
        const keys = [...document.querySelectorAll("#cal-sheet .softkeys > *")].map((k) => k.getBoundingClientRect());
        return { ok: keys.length > 0 && keys.every((k) => k.top >= sh.top - 0.5 && k.bottom <= sh.bottom + 0.5) };
      });
      assert.ok(fit.ok, "the soft keys are whole at 375 x " + height);
      await p.keyboard.press("z");
      if (await p.isVisible("#cal-sheet")) await p.keyboard.press("z");
    }
  }
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: English names", { skip, timeout: 30000 }, async (t) => {
  const c = await calPage(t, { locale: "en-US" });
  await c.boot(); await c.open();
  assert.equal(await c.p.textContent("#cal-ym"), "Oct 2026");
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: HOME closes a date sheet and reopening returns to the month", { skip, timeout: 30000 }, async (t) => {
  const c = await calPage(t);
  await c.boot(); await c.open();
  await c.p.click("#cal-info");
  await c.p.waitForSelector("#cal-sheet:not([hidden])");
  await c.p.click("#home-key");
  await c.open();
  assert.ok(await c.p.isVisible("#v-cal"));
  assert.ok(await c.p.isHidden("#cal-sheet"));
  const month = await c.p.textContent("#cal-ym");
  await c.p.keyboard.press("z");
  assert.equal(await c.p.textContent("#cal-ym"), month);
  assert.ok(await c.p.isHidden("#cal-sheet"), "B on the first calendar screen leaves the screen unchanged");
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: START goes to a date, Gregorian or lunar, by keys, keyboard digits or the on-screen pad", { skip, timeout: 60000 }, async (t) => {
  const c = await calPage(t);
  await c.boot(); await c.open();
  const { p } = c;
  const sel = async () => [await p.textContent("#cal-ym"), await p.textContent("#cal-grid .cal-cell.sel b")];
  const digits = () => p.$$eval("#cal-sheet .cal-digits button", (b) => b.map((x) => x.textContent).join(""));
  /* START opens the panel on the selected day; keyboard digits type from the first and the preview follows */
  await p.keyboard.press("Enter");
  assert.equal(await digits(), "20261011");
  for (const k of "19491001") await p.keyboard.press(k);
  assert.match(await p.textContent("#cal-sheet .cal-preview"), /1949年10月1日 星期六/);
  await p.keyboard.press("x");
  assert.ok(await p.isHidden("#cal-sheet"));
  assert.deepEqual(await sel(), ["1949年10月", "1"]);
  /* lunar: SELECT turns the same day into lunar digits (1949-10-01 is 八月初十); the chin pad edits the year and day */
  await p.keyboard.press("Enter");
  await p.keyboard.press("Shift");
  assert.equal(await digits(), "19490810");
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");   /* the tens of the year */
  for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowUp");               /* 1949 -> 1999 */
  for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowRight");
  for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowUp");               /* day 10 -> 15 */
  assert.equal(await digits(), "19990815");
  await p.keyboard.press("Enter");                                              /* START also jumps */
  const mid = LUNAR.toSolar(1999, 8, 15, false);
  assert.deepEqual(await sel(), [`${mid.y}年${mid.m}月`, String(mid.d)]);
  assert.match(await p.textContent("#cal-grid .cal-cell.sel span"), /中秋/);
  /* a leap month, on the on-screen pad: 2020 闰四月十五 */
  await p.click("#cal-ym");
  await p.locator("#cal-sheet .cal-kind .btn", { hasText: "按农历" }).click();
  for (const k of "20200415") await p.locator("#cal-sheet .cal-numpad .btn", { hasText: new RegExp("^" + k + "$") }).click();
  await p.locator("#cal-sheet .cal-kind .cal-leap").click();
  await p.locator("#cal-sheet .sk-a").click();
  const lp = LUNAR.toSolar(2020, 4, 15, true);
  assert.deepEqual(await sel(), [`${lp.y}年${lp.m}月`, String(lp.d)]);
  /* a day past the month's end falls on its last day; a year out of range stays put with a message; B cancels */
  await p.keyboard.press("Enter");                                              /* the panel always opens in Gregorian */
  for (const k of "20230231") await p.keyboard.press(k);
  assert.match(await p.textContent("#cal-sheet .cal-preview"), /2023年2月28日/);
  await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace");
  await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace");
  for (const k of "18991231") await p.keyboard.press(k);
  assert.match(await p.textContent("#cal-sheet .cal-preview"), /1900 到 2100/);
  await p.keyboard.press("x");
  assert.ok(await p.isVisible("#cal-sheet"), "an out-of-range year does not jump");
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#cal-sheet"));
  assert.deepEqual(await sel(), [`${lp.y}年${lp.m}月`, String(lp.d)]);
  /* B in the month view still comes home to today */
  await p.keyboard.press("z");
  assert.deepEqual(await sel(), ["2026年10月", "11"]);
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: at 331x359 every lunar line in the month fits inside its cell, nothing cut", { skip, timeout: 30000 }, async (t) => {
  const c = await calPage(t);
  const { p } = c;
  await c.boot(); await c.open();
  await p.setViewportSize({ width: 375, height: 844 });
  await p.evaluate(() => {
    const screen = document.getElementById("screen"), status = screen.querySelector(".status");
    screen.style.flex = "none";
    screen.style.height = (359 + 12 + status.getBoundingClientRect().height) + "px";
  });
  assert.deepEqual(await p.locator("#v-cal").evaluate((view) => { const r = view.getBoundingClientRect(); return [r.width, r.height]; }), [331, 359]);
  const cut = await p.locator("#cal-grid .cal-cell:not(.out)").evaluateAll((cells) => cells.flatMap((cell) => {
    const text = cell.querySelector("span"), box = cell.getBoundingClientRect();
    const inner = box.bottom - parseFloat(getComputedStyle(cell).borderBottomWidth), bottom = text.getBoundingClientRect().bottom;
    return text.scrollHeight <= text.clientHeight && bottom <= inner + 0.1 ? []
      : [{ day: cell.querySelector("b").textContent, text: text.textContent, scroll: text.scrollHeight, client: text.clientHeight, bottom, inner }];
  }));
  assert.equal(await p.locator("#cal-grid .cal-cell:not(.out)").count(), 31);
  assert.deepEqual(cut, [], "every in-month lunar line fits");
});

test("calendar: month grid lunar lines fit at small screen sizes", { skip, timeout: 30000 }, async (t) => {
  const c = await calPage(t);
  const { p } = c;
  await c.boot(); await c.open();
  assert.equal(await p.locator("#cal-keys").count(), 0);
  assert.equal(await p.textContent("#cal-list-btn"), "纪念日");
  assert.equal(await p.textContent("#cal-today"), "今天");
  for (const height of [359, 473]) {
    await p.setViewportSize({ width: 375, height: 844 });
    await p.evaluate((height) => {
      const screen = document.getElementById("screen"), status = screen.querySelector(".status");
      screen.style.flex = "none";
      screen.style.height = (height + 12 + status.getBoundingClientRect().height) + "px";
    }, height);
    assert.equal(await p.locator("#v-cal").evaluate((view) => view.getBoundingClientRect().height), height);
    const clipped = await p.locator("#cal-grid .cal-cell").evaluateAll((cells) => cells.flatMap((cell) => {
      const text = cell.querySelector("span"), cellBottom = cell.getBoundingClientRect().bottom;
      return text.getBoundingClientRect().bottom <= cellBottom + 0.1 ? [] : [{ day: cell.querySelector("b").textContent, text: text.textContent, bottom: text.getBoundingClientRect().bottom, cellBottom }];
    }));
    assert.deepEqual(clipped, [], `lunar lines fit at 331x${height}`);
  }
  const sheetBar = "#cal-sheet .softkeys";
  await p.click("#cal-info");
  assert.equal(await p.locator(sheetBar).count(), 1);
  await p.click("#cal-sheet .sk-a");
  assert.equal(await p.locator(sheetBar).count(), 1);
  await p.click("#cal-sheet .sk-b");
  await p.click("#cal-sheet .sk-b");
  await p.click("#cal-list-btn");
  assert.equal(await p.locator(sheetBar).count(), 1);
  await p.click("#cal-sheet .sk-b");
  await p.click("#cal-ym");
  assert.equal(await p.locator(sheetBar).count(), 1);
  assert.deepEqual(notBlocked(c.errors), []);
});

/* ---------------- dictionary ---------------- */
/* init: a function run in the page before its scripts, with arg */
const dictPage = async (t, { init, arg, ...opts } = {}) => {
  const { p, errors } = await page(t, { locale: "zh-CN", ...opts });
  if (init) await p.addInitScript(init, arg);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: opts.locale === "en-US" ? "Dict" : "词典" }).click();
  await p.waitForSelector("#v-dict:not([hidden])");
  return { p, errors };
};
const typeWord = async (p, w, want = w) => { await p.fill("#dict-q", w); await p.waitForFunction((want) => {
  const li = document.querySelector("#dict-list li.on"); return li && li.textContent.indexOf(want) >= 0; }, want, { timeout: 10000 }); };
const entryText = (p) => p.textContent("#dict-sheet .dict-page");

test("dictionary: HOME closes an entry and reopening resets to the word box", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await typeWord(p, "apple");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => /苹果/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "词典" }).click();
  assert.ok(await p.isVisible("#v-dict"));
  assert.ok(await p.isHidden("#dict-sheet"));
  assert.equal(await p.inputValue("#dict-q"), "");
  await p.keyboard.press("z");
  assert.ok(await p.isVisible("#dict-list"), "B on the first dictionary screen keeps the app usable");
  assert.ok(await p.isHidden("#dict-sheet"));
  assert.equal(await p.inputValue("#dict-q"), "");
  assert.deepEqual(errors, []);
});

test("dictionary: the built-in ECDICT, a word form, history and the word book", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await typeWord(p, "appl");
  assert.ok((await p.textContent("#dict-list")).includes("apple"));
  await typeWord(p, "apple");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => /苹果/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  assert.match(await entryText(p), /ECDICT/);
  /* START adds to the word book (the chin pad), B goes back, as everywhere on the handheld */
  await p.click('.gamepad [data-b="start"]');
  await p.waitForFunction(() => /已加入生词本/.test(document.getElementById("toast").textContent));
  await p.click('.gamepad [data-b="b"]');
  /* ran is a form of run (and not a headword of the abridged ECDICT): the box offers run first, Enter opens it */
  await typeWord(p, "ran", "ran → run");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => /跑/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  assert.equal(await p.textContent("#dict-sheet .sheet-title span"), "run");
  const lemma = await p.evaluate(() => LP.dict.lookup("ran").then((r) => r.map((x) => [x.word, x.how])));
  assert.deepEqual(lemma, [["run", "lemma"]]);
  await p.click('.gamepad [data-b="b"]');                      /* back (A says the word since 0.23.0) */
  await p.fill("#dict-q", "");
  await p.waitForFunction(() => /最近查过/.test(document.getElementById("dict-history").textContent));
  assert.match(await p.textContent("#dict-list"), /run[\s\S]*apple/);
  /* review: the word first, A shows the entry */
  await p.click("#dict-keys .sk-select");
  await p.click("#dict-sheet .sk-a");
  assert.equal((await p.textContent("#dict-sheet .dict-page .big")).trim(), "apple");
  await p.click('.gamepad [data-b="a"]');
  await p.waitForFunction(() => /苹果/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  /* LP.dict.lookup for other programs */
  const r = await p.evaluate(() => LP.dict.lookup("Apple").then((r) => r.map((x) => [x.book, x.word, x.how])));
  assert.deepEqual(r[0], ["ecdict", "apple", "exact"]);
  assert.deepEqual(errors, []);
});

test("dictionary: browse matches, restore the selected row, and page entries", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await typeWord(p, "a");
  await p.waitForFunction(() => document.querySelectorAll("#dict-list li:not(.label)").length > 12);
  await p.evaluate(() => { const list = document.getElementById("dict-list"); list.style.flex = "0 0 140px"; list.style.height = "140px"; });
  for (let i = 0; i < 10; i++) await p.keyboard.press("ArrowDown");
  const savedScroll = await p.evaluate(() => document.getElementById("dict-list").scrollTop);
  assert.ok(savedScroll > 0);
  const picked = await p.textContent("#dict-list li.on");
  await p.click("#dict-list li.on");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .dict-page")?.textContent.length > 0);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector("#dict-sheet .dict-page")).overflowY), "auto");
  const swipeEntry = () => p.evaluate(() => {
    const page = document.querySelector("#dict-sheet .dict-page"), box = page.getBoundingClientRect();
    page.dispatchEvent(new PointerEvent("pointerdown", { clientX: box.right - 30, clientY: box.top + 30, bubbles: true, pointerType: "touch" }));
    page.dispatchEvent(new PointerEvent("pointerup", { clientX: box.left + 30, clientY: box.top + 30, bubbles: true, pointerType: "touch" }));
  });
  await swipeEntry();
  await p.waitForFunction((before) => document.querySelector("#dict-sheet .sheet-title span")?.textContent !== before, picked);
  const next = await p.textContent("#dict-sheet .sheet-title span");
  await p.keyboard.press("z");
  assert.equal(await p.textContent("#dict-list li.on"), next);
  assert.equal(await p.evaluate(() => document.getElementById("dict-list").scrollTop), savedScroll);

  await p.click("#dict-list li.on");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .dict-page")?.textContent.length > 0);
  assert.equal(await p.locator("#dict-sheet .dict-copy, #dict-sheet .dict-note").count(), 0);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector("#dict-sheet .dict-page")).userSelect), "none");
  await p.keyboard.press("z");
  await p.fill("#dict-q", "run");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .sheet-title span")?.textContent === "run");
  await p.waitForFunction(() => /跑/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  await p.evaluate(() => {
    const page = document.querySelector("#dict-sheet .dict-page");
    page.style.flex = "0 0 240px";
    page.dispatchEvent(new Event("scroll"));
  });
  const entryHeight = await p.evaluate(() => {
    const page = document.querySelector("#dict-sheet .dict-page");
    return { height: page.scrollHeight, visible: page.clientHeight, top: page.scrollTop };
  });
  assert.ok(entryHeight.height > entryHeight.visible, `the long entry has content to scroll: ${JSON.stringify(entryHeight)}`);
  const paging = {
    step: Math.max(1, Math.floor(entryHeight.visible / 24) - 1) * 24,
    maxTop: Math.max(0, entryHeight.height - entryHeight.visible)   /* the true end, not a whole line (0.20.1) */
  };
  const pages = Math.max(1, Math.ceil(paging.maxTop / paging.step) + 1);
  const target = Math.min(paging.maxTop, Math.round(entryHeight.top / 24) * 24 + paging.step);
  await p.keyboard.press("ArrowDown");
  await p.waitForFunction((top) => document.querySelector("#dict-sheet .dict-page")?.scrollTop === top, target);
  assert.equal(await p.evaluate(() => document.querySelector("#dict-sheet .dict-page").scrollTop % 24), 0);
  /* the counter follows the scroll event, which can come a frame after scrollTop has arrived */
  await p.waitForFunction((want) => document.querySelector("#dict-sheet .sheet-title small")?.textContent === want, `2/${pages}`, { timeout: 2000 }).catch(() => {});
  assert.equal(await p.textContent("#dict-sheet .sheet-title small"), `2/${pages}`);

  await p.click('.gamepad [data-b="start"]');
  await p.keyboard.press("z");
  await p.fill("#dict-q", "apple");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .sheet-title span")?.textContent === "apple");
  await p.click('.gamepad [data-b="start"]');
  await p.keyboard.press("z");
  await p.click("#dict-keys .sk-select");
  await p.click("#dict-sheet .lcd-menu li:nth-child(2)");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .dict-page .big")?.textContent === "run");
  await p.keyboard.press("x");
  await p.waitForFunction(() => /跑/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  await p.evaluate(() => {
    const page = document.querySelector("#dict-sheet .dict-page");
    page.style.flex = "0 0 240px";
    page.dispatchEvent(new Event("scroll"));
  });
  const reviewPages = await p.evaluate(() => {
    const page = document.querySelector("#dict-sheet .dict-page");
    const step = Math.max(1, Math.floor(page.clientHeight / 24) - 1) * 24;
    const maxTop = Math.max(0, page.scrollHeight - page.clientHeight);
    return Math.max(1, Math.ceil(maxTop / step) + 1);
  });
  assert.equal(await p.textContent("#dict-sheet .sheet-title small"), `2/2 1/${reviewPages}`);
  await p.keyboard.press("ArrowDown");
  await p.waitForFunction((count) => document.querySelector("#dict-sheet .sheet-title small")?.textContent === `2/2 2/${count}`, reviewPages);
  const reviewed = await p.textContent("#dict-sheet .sheet-title span");
  await swipeEntry();
  await p.waitForFunction((before) => document.querySelector("#dict-sheet .sheet-title span")?.textContent !== before, reviewed);
  assert.deepEqual(errors, []);
});

test("dictionary: disable books, persist settings, and explain when all are off", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await p.click("#dict-keys .sk-start");
  assert.equal(await p.textContent("#dict-sheet .lcd-menu li .dict-book-state"), "启用");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  assert.equal(await p.textContent("#dict-sheet .lcd-menu li .dict-book-state"), "停用");
  assert.deepEqual(await p.evaluate(() => LP.dict.lookup("apple")), []);
  assert.deepEqual(await p.evaluate(() => LP.dict.suggest("app")), []);
  await p.click("#dict-sheet .sk-b");
  await p.waitForFunction(() => document.querySelector("#dict-sheet").hidden);
  await p.fill("#dict-q", "apple");
  await p.waitForFunction(() => document.querySelector("#dict-list .dict-alloff")?.textContent.includes("没有启用的词典"));
  assert.equal(await p.locator("#dict-list .dict-alloff").count(), 1);

  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "词典" }).click();
  await p.waitForFunction(() => document.querySelector("#dict-keys .sk-start") && window.LP.dict);
  await p.click("#dict-keys .sk-start");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .dict-book-state")?.textContent === "停用");
  assert.deepEqual(await p.evaluate(() => LP.dict.lookup("apple")), []);
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  await p.waitForFunction(() => LP.dict.lookup("apple").then((r) => r.length === 1));
  assert.equal(await p.textContent("#dict-sheet .lcd-menu li .dict-book-state"), "启用");
  assert.deepEqual(errors, []);
});

test("dictionary: an import the storage refuses (full, private mode) says so plainly and leaves no half book", { skip, timeout: 60000 }, async (t) => {
  const { writeStarDict } = await import("../tools/stardict-write.mjs");
  const sd = writeStarDict({ bookname: "Tiny", entries: [{ word: "zyzzyva", text: "a weevil (test)" }] });
  const files = [{ name: "tiny.ifo", mimeType: "text/plain", buffer: Buffer.from(sd.ifo) }, { name: "tiny.idx", mimeType: "application/octet-stream", buffer: sd.idx },
    { name: "tiny.dict.dz", mimeType: "application/octet-stream", buffer: sd.dictdz }];
  const { p, errors } = await dictPage(t);
  /* the index goes in, the text does not: storage full */
  /* imported books go to LopdaPlatform.imports (decisions.md section 100) */
  await p.evaluate(() => {
    const files = window.LopdaPlatform.imports, real = files.put;
    window.__puts = [];
    files.put = (key, value) => {
      window.__puts.push(key);
      if (/\/data$/.test(key)) return Promise.reject(new DOMException("The quota has been exceeded.", "QuotaExceededError"));
      return real.call(files, key, value);
    };
  });
  await p.click("#dict-keys .sk-start");
  await p.setInputFiles("#dict-file", files);
  await p.waitForFunction(() => !document.getElementById("toast").hidden && /空间不够/.test(document.getElementById("toast").textContent), null, { timeout: 10000 });
  assert.equal(await p.textContent("#toast"), "空间不够，或浏览器不让存（无痕模式）。");
  const puts = await p.evaluate(() => window.__puts);
  assert.equal(puts.length, 2, "the index was written, the text refused");
  assert.deepEqual(await p.evaluate((keys) => Promise.all(keys.map((k) => window.LopdaPlatform.imports.get(k))), puts), [undefined, undefined], "nothing of it stays in imports");
  const books = () => p.$$eval("#dict-sheet .lcd-menu li span", (l) => l.map((x) => x.textContent));
  assert.deepEqual(await books(), ["ECDICT"]);
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "词典" }).click();
  await p.click("#dict-keys .sk-start");
  assert.deepEqual(await books(), ["ECDICT"], "no book doc stays either");
  assert.deepEqual(errors, []);
});

test("dictionary: a book whose text a restore left out says so, and importing the same files fills it in again", { skip, timeout: 60000 }, async (t) => {
  const { writeStarDict } = await import("../tools/stardict-write.mjs");
  const sd = writeStarDict({ bookname: "Tiny", entries: [{ word: "zyzzyva", text: "a weevil (test)" }] });
  const files = [{ name: "tiny.ifo", mimeType: "text/plain", buffer: Buffer.from(sd.ifo) }, { name: "tiny.idx", mimeType: "application/octet-stream", buffer: sd.idx },
    { name: "tiny.dict.dz", mimeType: "application/octet-stream", buffer: sd.dictdz }];
  const { p, errors } = await dictPage(t);
  await p.click("#dict-keys .sk-start");
  await p.setInputFiles("#dict-file", files);
  await p.waitForFunction(() => /Tiny/.test(document.getElementById("dict-sheet").textContent), null, { timeout: 10000 });
  const keys = await p.evaluate(() => LopdaPlatform.imports.keys("dict/"));
  assert.equal(keys.length, 2, "an imported book lives in imports");
  assert.deepEqual(await p.evaluate(() => LopdaPlatform.files.keys("dict/")), []);
  /* as after restoring a backup without imported files on another phone: the documents are there, the text is not */
  await p.evaluate(() => LopdaPlatform.imports.delPrefix("dict/"));
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "词典" }).click();
  await p.click("#dict-keys .sk-start");
  await p.waitForFunction(() => /要重新导入/.test(document.querySelector("#dict-sheet .lcd-menu li:nth-child(2)")?.textContent || ""), null, { timeout: 10000 });
  assert.deepEqual(await p.evaluate(() => LP.dict.lookup("zyzzyva")), []);
  await p.waitForFunction(() => /内容不在这台掌机上/.test(document.getElementById("toast").textContent), null, { timeout: 5000 });
  /* the same files again: no "already installed", the book is whole again in its old place */
  await p.setInputFiles("#dict-file", files);
  await p.waitForFunction(() => /补回来了/.test(document.getElementById("toast").textContent), null, { timeout: 10000 });
  const found = await p.evaluate(() => LP.dict.lookup("zyzzyva").then((r) => r.map((x) => x.name)));
  assert.deepEqual(found, ["Tiny"]);
  assert.deepEqual(await p.$$eval("#dict-sheet .lcd-menu li span", (l) => l.map((x) => x.textContent)), ["ECDICT", "Tiny"]);
  assert.deepEqual(errors, []);
});

test("dictionary: import a StarDict book (.dict.dz, .syn), order it, delete it; ECDICT stays", { skip, timeout: 60000 }, async (t) => {
  const { writeStarDict } = await import("../tools/stardict-write.mjs");
  const sd = writeStarDict({ bookname: "Tiny", entries: [{ word: "zyzzyva", text: "a weevil (test)", syns: ["zyzz"] }, { word: "apple", text: "TINY-APPLE" }] });
  const files = [{ name: "tiny.ifo", mimeType: "text/plain", buffer: Buffer.from(sd.ifo) }, { name: "tiny.idx", mimeType: "application/octet-stream", buffer: sd.idx },
    { name: "tiny.dict.dz", mimeType: "application/octet-stream", buffer: sd.dictdz }, { name: "tiny.syn", mimeType: "application/octet-stream", buffer: sd.syn }];
  const { p, errors } = await dictPage(t);
  await p.click("#dict-keys .sk-start");
  await p.setInputFiles("#dict-file", files);
  await p.waitForFunction(() => /Tiny/.test(document.getElementById("dict-sheet").textContent), null, { timeout: 10000 });
  /* the built-in cannot be deleted */
  await p.click("#dict-sheet .lcd-menu li:nth-child(1)");
  await p.click("#dict-sheet .sk-a");
  assert.equal(await p.$$eval("#dict-sheet .lcd-menu li", (l) => l.length), 3);
  await p.click("#dict-sheet .sk-b");
  const books = () => p.$$eval("#dict-sheet .lcd-menu li span", (l) => l.map((x) => x.textContent));
  assert.deepEqual(await books(), ["ECDICT", "Tiny"]);
  /* reload: the book survives; a synonym finds its headword */
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "词典" }).click();
  const syn = await p.evaluate(() => LP.dict.lookup("zyzz").then((r) => r.map((x) => [x.name, x.word, x.head, x.text])));
  assert.deepEqual(syn, [["Tiny", "zyzz", "zyzzyva", "a weevil (test)"]]);
  let apple = await p.evaluate(() => LP.dict.lookup("apple").then((r) => r.map((x) => x.name)));
  assert.deepEqual(apple, ["ECDICT", "Tiny"]);
  await p.click("#dict-keys .sk-start");
  await p.click("#dict-sheet .lcd-menu li:nth-child(2)");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  assert.equal(await p.textContent("#dict-sheet .lcd-menu li:nth-child(2) .dict-book-state"), "停用");
  assert.deepEqual(await p.evaluate(() => LP.dict.lookup("zyzz")), []);
  apple = await p.evaluate(() => LP.dict.lookup("apple").then((r) => r.map((x) => x.name)));
  assert.deepEqual(apple, ["ECDICT"]);
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  assert.equal(await p.textContent("#dict-sheet .lcd-menu li:nth-child(2) .dict-book-state"), "启用");
  apple = await p.evaluate(() => LP.dict.lookup("apple").then((r) => r.map((x) => x.name)));
  assert.deepEqual(apple, ["ECDICT", "Tiny"]);
  /* move Tiny up: its answer comes first */
  await p.click("#dict-sheet .lcd-menu li:nth-child(2)");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .lcd-menu li:nth-child(2)");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-b");
  apple = await p.evaluate(() => LP.dict.lookup("apple").then((r) => r.map((x) => x.name)));
  assert.deepEqual(apple, ["Tiny", "ECDICT"]);
  /* delete takes two taps */
  await p.click("#dict-sheet .lcd-menu li:first-child");
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .lcd-menu li:last-child");
  await p.click("#dict-sheet .sk-a");
  assert.match(await p.textContent("#dict-sheet .lcd-menu li:last-child"), /确认删除/);
  await p.click("#dict-sheet .sk-a");
  assert.deepEqual(await books(), ["ECDICT"]);
  apple = await p.evaluate(() => LP.dict.lookup("apple").then((r) => r.map((x) => x.name)));
  assert.deepEqual(apple, ["ECDICT"]);
  assert.deepEqual(errors, []);
});

test("dictionary: English screen", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await dictPage(t, { locale: "en-US" });
  assert.equal(await p.getAttribute("#dict-q", "placeholder"), "Type an English word");
  assert.equal(await p.textContent("#dict-keys .sk-select span"), "Words");
  assert.deepEqual(errors, []);
});

test("dictionary: book soft keys stay in one row at the smallest screen size", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await p.setViewportSize({ width: 331, height: 359 });
  await p.click("#dict-keys .sk-start");
  const measure = async () => p.evaluate(() => {
    const bar = document.querySelector("#dict-sheet .softkeys"), slots = [...bar.children];
    const boxes = slots.map((slot) => slot.getBoundingClientRect());
    return { height: bar.getBoundingClientRect().height, widths: boxes.map((box) => box.width), tops: boxes.map((box) => box.top) };
  });
  const assertOneRow = async () => {
    const value = await measure();
    assert.equal(value.height, 44);
    assert.deepEqual(new Set(value.tops).size, 1);
    assert.ok(value.widths.every((width) => width === value.widths[0]));
    return value;
  };
  const listBefore = await assertOneRow();
  await p.click("#dict-sheet .sk-a");
  const menuBefore = await assertOneRow();
  await p.click("#dict-sheet .sk-a");
  const menuDisabled = await assertOneRow();
  await p.click("#dict-sheet .sk-b");
  await assertOneRow();
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sk-a");
  const menuEnabled = await assertOneRow();
  await p.click("#dict-sheet .sk-b");
  const listAfter = await assertOneRow();
  assert.deepEqual(menuDisabled.widths, menuBefore.widths);
  assert.deepEqual(menuEnabled.widths, menuBefore.widths);
  assert.deepEqual(listAfter.widths, listBefore.widths);
  assert.deepEqual(errors, []);
});

/* softkeys.md 3.2: the entry page selects as the reader does; A on a word opens its entry, B comes back level by level */
const entryWordAt = (p, w) => p.evaluate((w) => {
  for (const d of document.querySelectorAll("#dict-sheet .dict-page .dl")) {
    const n = d.firstChild, i = n ? n.data.indexOf(w) : -1; if (i < 0) continue;
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length);
    const b = r.getClientRects()[0]; return [b.left + b.width / 2, b.top + b.height / 2];
  }
  return null;
}, w);
const entryPointer = (p, type, x, y, id) => p.evaluate(([type, x, y, id]) => document.querySelector("#dict-sheet .dict-page")
  .dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, bubbles: true, pointerType: "touch" })), [type, x, y, id]);
const marked = (p) => p.$$eval("#dict-sheet .dict-page mark", (l) => l.map((x) => x.textContent).join(""));
const entryTitle = (p) => p.textContent("#dict-sheet .sheet-title span");
const longPress = async (p, w, id) => {
  const [x, y] = await entryWordAt(p, w);
  await entryPointer(p, "pointerdown", x, y, id); await p.waitForTimeout(600); await entryPointer(p, "pointerup", x, y, id);
};
/* START's menu over a selection: its rows, the highlighted one marked with "*" */
const selMenu = (p, where) => p.$$eval(where + " .sel-menu li", (l) => l.map((x) => (x.classList.contains("on") ? "*" : "") + x.textContent));
const openWord = async (p, w, want) => {
  await typeWord(p, w); await p.press("#dict-q", "Enter");
  await p.waitForFunction((want) => want.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""), want);
};

test("dictionary: select on an entry, look up a word in it, B back level by level, START's menu quotes or copies", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await dictPage(t, { viewport: { width: 390, height: 600 } });
  await p.addStyleTag({ content: "#dict-sheet .dict-page{flex:0 0 144px}" });
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openWord(p, "apple", /苹果/);
  assert.match(await p.textContent("#dict-sheet .sk-select"), /选字/);
  /* long-press "fruit", drag to "yellow" */
  const [fx, fy] = await entryWordAt(p, "fruit"), [yx, yy] = await entryWordAt(p, "yellow");
  await entryPointer(p, "pointerdown", fx, fy, 3); await p.waitForTimeout(600);
  assert.equal(await marked(p), "fruit");
  await entryPointer(p, "pointermove", yx, yy, 3); await entryPointer(p, "pointerup", yx, yy, 3);
  assert.equal(await marked(p), "fruit with red or yellow");
  assert.deepEqual(await p.$$eval("#dict-sheet .sk", (l) => l.map((x) => x.textContent)), ["SELECT词", "START摘抄…", "B取消", "A查词"]);
  /* a tap ends it and stays on the entry */
  await entryPointer(p, "pointerdown", yx, yy, 4); await entryPointer(p, "pointerup", yx, yy, 4);
  assert.equal(await marked(p), "");
  assert.equal(await entryTitle(p), "apple");
  /* SELECT widens: the sentence ("n." ends one), the line, back to the word */
  await longPress(p, "fruit", 5);
  await p.keyboard.press("Shift");
  assert.equal(await marked(p), "fruit with red or yellow or green skin and sweet to tart crisp whitish flesh");
  assert.match(await p.textContent("#dict-sheet .sk-select"), /句/);
  await p.keyboard.press("Shift");
  assert.equal(await marked(p), "n. fruit with red or yellow or green skin and sweet to tart crisp whitish flesh");
  await p.keyboard.press("Shift");
  assert.equal(await marked(p), "fruit");
  /* B cancels the selection, not the entry */
  await p.keyboard.press("z");
  assert.equal(await marked(p), "");
  assert.equal(await entryTitle(p), "apple");
  /* A on "green": its entry, one level down; there the page scrolls, and B comes back to it where it was */
  await longPress(p, "green", 6);
  await p.keyboard.press("x");
  await p.waitForFunction(() => document.querySelector("#dict-sheet .sheet-title span")?.textContent === "green"
    && /绿色/.test(document.querySelector("#dict-sheet .dict-page").textContent));
  await p.evaluate(() => { const g = document.querySelector("#dict-sheet .dict-page"); g.scrollTop = 48; g.dispatchEvent(new Event("scroll")); });
  assert.equal(await p.evaluate(() => document.querySelector("#dict-sheet .dict-page").scrollTop), 48);
  /* SELECT starts on the first word on screen; the cursor reaching the bottom scrolls a line */
  await p.keyboard.press("Shift");
  const first = await p.evaluate(() => {
    const g = document.querySelector("#dict-sheet .dict-page"), m = g.querySelector("mark");
    return m.getBoundingClientRect().top - g.getBoundingClientRect().top;
  });
  assert.ok(first >= 0 && first < 24, `the cursor starts on the first line on screen (${first})`);
  const seen = await p.evaluate(() => document.querySelector("#dict-sheet .dict-page").clientHeight);
  for (let i = 0; i < Math.ceil(seen / 24) + 1; i++) await p.keyboard.press("ArrowDown");
  const scrolled = await p.evaluate(() => document.querySelector("#dict-sheet .dict-page").scrollTop);
  assert.ok(scrolled > 48 && scrolled % 24 === 0, `scrolled by whole lines (${scrolled})`);
  await p.keyboard.press("z");
  await p.evaluate(() => { const g = document.querySelector("#dict-sheet .dict-page"); g.scrollTop = 48; g.dispatchEvent(new Event("scroll")); });
  await longPress(p, "green", 7);
  await p.keyboard.press("x");
  await p.waitForFunction(() => /绿色/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || "") && !document.querySelector("#dict-sheet mark"));
  await p.keyboard.press("z");
  assert.equal(await entryTitle(p), "green");
  assert.equal(await p.evaluate(() => document.querySelector("#dict-sheet .dict-page").scrollTop), 48, "B restores the scroll");
  await p.keyboard.press("z");
  assert.equal(await entryTitle(p), "apple");
  /* ten levels at most: from apple, "green" ten times over makes eleven, and the oldest (apple) is dropped */
  for (let i = 0; i < 10; i++) {
    await longPress(p, "green", 10 + i);
    await p.keyboard.press("x");
    await p.waitForFunction(() => /绿色/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || "") && !document.querySelector("#dict-sheet mark"));
  }
  for (let i = 0; i < 9; i++) await p.keyboard.press("z");
  assert.equal(await entryTitle(p), "green");
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#dict-sheet"));
  /* START: a menu, 摘抄 then 复制; B goes back to the same selection */
  await openWord(p, "green", /绿色/);
  await p.evaluate(() => navigator.clipboard.writeText("before"));
  await longPress(p, "pigment", 30);
  await p.keyboard.press("Enter");
  assert.deepEqual(await selMenu(p, "#dict-sheet"), ["*摘抄", "复制"]);
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#dict-sheet .sel-menu"));
  assert.equal(await marked(p), "pigment");
  assert.match(await p.textContent("#dict-sheet .sk-start"), /摘抄…/);
  /* 摘抄 writes the note 《词典》 under the entry's word and leaves the clipboard alone */
  await p.keyboard.press("Enter"); await p.keyboard.press("x");
  await p.waitForFunction(() => /已摘抄/.test(document.getElementById("toast").textContent));
  assert.equal(await marked(p), "");
  assert.ok(await p.isHidden("#dict-sheet .sel-menu"));
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "before");
  const notes = () => p.evaluate(() => LP.S.refs.notes.get().then((q) => q.docs.map((d) => d.data().body)));
  assert.deepEqual(await notes(), ["《词典》\n\n《词典》 green\n「pigment」"]);
  /* 复制 copies and writes no note */
  await longPress(p, "pigment", 31);
  await p.keyboard.press("Enter"); await p.keyboard.press("ArrowDown");
  assert.deepEqual(await selMenu(p, "#dict-sheet"), ["摘抄", "*复制"]);
  await p.keyboard.press("x");
  await p.waitForFunction(() => /已复制/.test(document.getElementById("toast").textContent));
  assert.equal(await marked(p), "");
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "pigment");
  assert.deepEqual(await notes(), ["《词典》\n\n《词典》 green\n「pigment」"]);
  assert.deepEqual(errors, []);
});

/* a touch drag held below the entry scrolls it a line at a time and the selection follows; it stops at the end, and on release */
test("dictionary: a drag held at the bottom edge of an entry scrolls it and grows the selection; letting go stops it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t, { viewport: { width: 390, height: 600 } });
  await p.addStyleTag({ content: "#dict-sheet .dict-page{flex:0 0 144px}" });
  await openWord(p, "green", /绿色/);
  const top = () => p.evaluate(() => document.querySelector("#dict-sheet .dict-page").scrollTop);
  const frame = await p.evaluate(() => { const r = document.querySelector("#dict-sheet .dict-page").getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  const [x, y] = await entryWordAt(p, "pigment");
  await entryPointer(p, "pointerdown", x, y, 3); await p.waitForTimeout(600);
  assert.equal(await marked(p), "pigment");
  /* above the top while at the top: nothing to scroll */
  await entryPointer(p, "pointermove", x, frame.top - 30, 3); await p.waitForTimeout(400);
  assert.equal(await top(), 0);
  /* inside the frame: no scrolling */
  await entryPointer(p, "pointermove", x, frame.top + 60, 3); await p.waitForTimeout(400);
  assert.equal(await top(), 0);
  /* held below the bottom: the page scrolls by whole lines and the selection grows with it */
  await entryPointer(p, "pointermove", x, frame.bottom + 30, 3);
  await p.waitForTimeout(400);
  const t1 = await top(), m1 = await marked(p);
  assert.ok(t1 > 0 && t1 % 24 === 0, `scrolled by whole lines (${t1})`);
  assert.ok(m1.startsWith("pigment") && m1.length > "pigment".length, m1);
  await p.waitForTimeout(400);
  const t2 = await top(), m2 = await marked(p);
  assert.ok(t2 > t1, `it keeps scrolling while held (${t1} -> ${t2})`);
  assert.ok(m2.length > m1.length, "and the selection keeps growing");
  /* the selection's far end is under the finger, kept inside the frame: a word on the last line in view */
  const end = await p.evaluate(() => { const l = [...document.querySelectorAll("#dict-sheet .dict-page mark")].pop().getClientRects(); const r = l[l.length - 1]; return { top: r.top, bottom: r.bottom }; });
  assert.ok(end.top < frame.bottom - 10 && end.bottom > frame.bottom - 24 - 10, `the far end is on the last line in view (${end.top}..${end.bottom}, frame ends at ${frame.bottom})`);
  /* let go: it stops */
  await entryPointer(p, "pointerup", x, frame.bottom + 30, 3);
  const t3 = await top(), m3 = await marked(p);
  await p.waitForTimeout(400);
  assert.equal(await top(), t3);
  assert.equal(await marked(p), m3);
  /* held long enough, it stops at the end of the entry */
  await entryPointer(p, "pointerdown", x, frame.top + 60, 4); await entryPointer(p, "pointerup", x, frame.top + 60, 4);
  assert.equal(await marked(p), "", "a tap ends it");
  await entryPointer(p, "pointerdown", x, frame.top + 40, 5); await p.waitForTimeout(600);
  assert.notEqual(await marked(p), "");
  await entryPointer(p, "pointermove", x, frame.bottom + 30, 5);
  await p.waitForFunction(() => { const g = document.querySelector("#dict-sheet .dict-page"); return g.scrollTop >= g.scrollHeight - g.clientHeight - 1; }, null, { timeout: 20000 });
  await entryPointer(p, "pointerup", x, frame.bottom + 30, 5);
  assert.deepEqual(errors, []);
});

/* an entry shows whole lines, as an LCD would, and ▼ reaches its true end even when that is not a whole line down
   (PR #43 stopped at the last whole line, so an entry a few pixels too tall hid half its last line) */
test("dictionary: the entry page is whole lines high; ▼ reaches the very end, ▲ comes back to the top", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await dictPage(t, { viewport: { width: 390, height: 640 } });
  const geom = () => p.evaluate(() => { const g = document.querySelector("#dict-sheet .dict-page");
    return { top: g.scrollTop, max: g.scrollHeight - g.clientHeight, h: g.clientHeight, css: getComputedStyle(g).height }; });
  const settle = async () => { let a = -1, b = (await geom()).top;
    while (a !== b) { await p.waitForTimeout(250); a = b; b = (await geom()).top; } };
  await openWord(p, "fang", /fang|尖牙|牙/);
  /* whole lines at three window sizes, and the soft keys stay inside the sheet */
  const keysIn = () => p.evaluate(() => document.querySelector("#dict-sheet .softkeys").getBoundingClientRect().bottom
    <= document.getElementById("dict-sheet").getBoundingClientRect().bottom + 0.5);
  for (const [w, h] of [[331, 359], [346, 518], [386, 606]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    const g = await geom();
    assert.equal(g.h % 24, 0, `whole lines in a ${w}x${h} window (${g.h} px)`);
    assert.ok(await keysIn(), `the keys stay on screen in a ${w}x${h} window`);
  }
  /* and on the smallest screen itself, 331x359 (as the calendar's test sizes it) */
  await p.setViewportSize({ width: 375, height: 844 });
  await p.evaluate(() => {
    const screen = document.getElementById("screen"), status = screen.querySelector(".status");
    screen.style.flex = "none";
    screen.style.height = (359 + 12 + status.getBoundingClientRect().height) + "px";
    window.dispatchEvent(new Event("resize"));
  });
  await p.waitForTimeout(300);
  assert.deepEqual(await p.evaluate(() => { const r = document.getElementById("v-dict").getBoundingClientRect(); return [r.width, r.height]; }), [331, 359]);
  const small = await geom();
  assert.ok(small.h > 0 && small.h % 24 === 0, `whole lines on a 331x359 screen (${small.h} px)`);
  assert.ok(await keysIn(), "the keys stay on screen at 331x359");
  await p.evaluate(() => { document.getElementById("screen").style.flex = ""; document.getElementById("screen").style.height = ""; });
  /* a height where the page as it was before (filling all its space) overflows by 1-23 px: measured, not assumed */
  let found = 0;
  for (let h = 420; h <= 900 && !found; h++) {
    await p.setViewportSize({ width: 390, height: h });
    const over = await p.evaluate(() => {
      const g = document.querySelector("#dict-sheet .dict-page"), keep = [g.style.flex, g.style.height, g.style.marginBottom];
      g.style.flex = ""; g.style.height = ""; g.style.marginBottom = "";
      const o = g.scrollHeight - g.clientHeight;
      [g.style.flex, g.style.height, g.style.marginBottom] = keep;
      return o;
    });
    if (over >= 1 && over <= 23) found = h;
  }
  assert.ok(found, "a height where the old page overflowed by under a line");
  await p.waitForTimeout(300);
  const g0 = await geom();
  assert.equal(g0.h % 24, 0, `whole lines (${g0.h} px)`);
  assert.ok(g0.max > 0, "the entry runs past the page");
  /* ▼ to the end: exactly scrollHeight - clientHeight, and the last line shows whole */
  for (let i = 0; i < 40 && (await geom()).top < g0.max - 0.5; i++) { await p.keyboard.press("ArrowDown"); await settle(); }
  const end = await geom();
  assert.ok(Math.abs(end.top - end.max) <= 1, `▼ reaches the end (${end.top} of ${end.max})`);
  const last = await p.evaluate(() => { const g = document.querySelector("#dict-sheet .dict-page"), l = [...g.querySelectorAll(".dl")].pop();
    return [l.getBoundingClientRect().bottom, g.getBoundingClientRect().bottom]; });
  assert.ok(last[0] <= last[1] + 0.5, `the last line is whole (${last[0]} <= ${last[1]})`);
  const pages = await p.textContent("#dict-sheet .sheet-title small");
  const m = pages.match(/(\d+)\/(\d+)/);
  assert.ok(m && m[1] === m[2], `the counter is on its last page (${pages})`);
  /* ▲ back to the top */
  for (let i = 0; i < 40 && (await geom()).top > 0; i++) { await p.keyboard.press("ArrowUp"); await settle(); }
  assert.equal((await geom()).top, 0);
  assert.deepEqual(errors, []);
});

test("dictionary: no selection while reviewing the word book", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await openWord(p, "apple", /苹果/);
  await p.keyboard.press("Enter");                              /* START: into the word book */
  await p.keyboard.press("z");
  await p.click("#dict-keys .sk-select");
  await p.click("#dict-sheet .sk-a");
  await p.keyboard.press("x");                                  /* A: show the entry */
  await p.waitForFunction(() => /苹果/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  assert.equal((await p.textContent("#dict-sheet .sk-select")).trim(), "SELECT");
  const [x, y] = await entryWordAt(p, "fruit");
  await entryPointer(p, "pointerdown", x, y, 3); await p.waitForTimeout(600); await entryPointer(p, "pointerup", x, y, 3);
  assert.equal(await marked(p), "");
  await p.keyboard.press("Shift");                              /* SELECT leaves the review, as before */
  assert.equal(await marked(p), "");
  assert.ok(await p.isVisible("#dict-sheet .lcd-menu"));
  assert.deepEqual(errors, []);
});

/* the word book filled through LP.dict.setWord once it is read; the newest first */
const fillBook = (p, words) => p.waitForFunction((words) => {
  if (LP.dict.setWord("zzz-probe", false) !== "saved") return false;
  words.forEach((w) => LP.dict.setWord(w, true));
  return true;
}, words, { timeout: 10000 });
const bookWords = (p) => p.evaluate(() => LP.dict.inBookMany(["water", "book", "cat", "running", "Time", "time", "London"]));

test("dictionary: START while reviewing takes the card out and shows the next one; the count follows; the last one ends the review", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await fillBook(p, ["running", "cat", "book", "water"]);       /* the book: water, book, cat, running */
  await p.click("#dict-keys .sk-select");
  await p.click("#dict-sheet .sk-a");                           /* review from the first, water */
  const card = async () => ({ w: (await p.textContent("#dict-sheet .dict-page .big")).trim(), n: (await p.textContent("#dict-sheet .sheet-title small")).trim() });
  assert.deepEqual(await card(), { w: "water", n: "1/4" });
  await p.keyboard.press("x");                                  /* A: the entry */
  await p.keyboard.press("Enter");                              /* START: out of the book (issue #307) */
  await p.waitForFunction(() => /book/.test(document.querySelector("#dict-sheet .dict-page .big")?.textContent || ""));
  assert.deepEqual(await card(), { w: "book", n: "1/3" });
  await p.keyboard.press("x"); await p.keyboard.press("x");     /* A A: the entry, then the next card */
  assert.deepEqual(await card(), { w: "cat", n: "2/3" });
  /* running's entry is run (a word form): START removes running, the word the book holds, not run */
  await p.keyboard.press("ArrowRight");
  assert.deepEqual(await card(), { w: "running", n: "3/3" });
  await p.keyboard.press("x");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /book/.test(document.querySelector("#dict-sheet .dict-page .big")?.textContent || ""));
  assert.deepEqual(await card(), { w: "book", n: "1/2" });      /* the last card out: round to the first */
  assert.deepEqual((await bookWords(p)).slice(0, 4), [false, true, true, false]);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /cat/.test(document.querySelector("#dict-sheet .dict-page .big")?.textContent || ""));
  assert.deepEqual(await card(), { w: "cat", n: "1/1" });
  await p.keyboard.press("Enter");                              /* the last word: back to the empty word book */
  await p.waitForFunction(() => !document.querySelector("#dict-sheet .dict-page") && /0 个词/.test(document.getElementById("dict-sheet").textContent));
  assert.deepEqual(errors, []);
});

test("dictionary: the word book ignores case, as the reader and apps see it; candidate and sheet rows are 44 px", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t, { viewport: { width: 375, height: 667 } });
  await fillBook(p, ["london"]);
  /* London's own entry says it is in the book already; START takes it out instead of adding a second row (issue #308) */
  assert.equal(await p.evaluate(() => LP.dict.inBook("London")), true);
  await typeWord(p, "london", "London");
  await p.press("#dict-q", "Enter");
  await p.waitForFunction(() => /伦敦/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  assert.match(await p.textContent("#dict-sheet .sk-start"), /已收/);
  await p.keyboard.press("Enter");
  assert.deepEqual(await p.evaluate(() => LP.dict.inBookMany(["London", "london"])), [false, false]);
  /* Time from a sentence's start and time from its middle are one word */
  await p.evaluate(() => { LP.dict.toggleWord("Time"); LP.dict.toggleWord("time"); });
  assert.deepEqual(await p.evaluate(() => LP.dict.inBookMany(["Time", "time"])), [false, false]);
  await p.evaluate(() => { LP.dict.toggleWord("Time"); });
  assert.equal(await p.evaluate(() => LP.dict.inBook("time")), true);
  await p.keyboard.press("z");
  /* rows a finger picks: the candidates and the word book (issue #309) */
  await typeWord(p, "a");
  const listRows = await p.$$eval("#dict-list li:not(.label)", (l) => l.map((x) => x.getBoundingClientRect().height));
  assert.ok(listRows.length && listRows.every((h) => h >= 43.5), "candidate rows " + listRows);
  await p.fill("#dict-q", "");
  await p.click("#dict-keys .sk-select");
  const sheetRows = await p.$$eval("#dict-sheet .lcd-menu li", (l) => l.map((x) => x.getBoundingClientRect().height));
  assert.ok(sheetRows.length && sheetRows.every((h) => h >= 43.5), "word book rows " + sheetRows);
  assert.deepEqual(errors, []);
});

test("dictionary: files of an import that never got its document are taken away on the next start; a book's own files move to imports", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t);
  await fillBook(p, []);
  /* a kept book (document and files, as imported before 1.14) and half ones (files only, in either store), as a page killed
     mid-import leaves them (issue #310) */
  await p.evaluate(async () => {
    const P = LopdaPlatform;
    await P.files.put("dict/keep/index", { info: { bookname: "k" }, index: { words: ["a"], off: new Uint32Array([0]), len: new Uint32Array([1]), head: {} } });
    await P.files.put("dict/keep/data", new Blob(["x"]));
    await P.db.doc("data/users/local/dict").collection("books").doc("keep").set({ name: "Kept", words: 1, syns: 0, added: 1 });
    await P.files.put("dict/half/index", { info: { bookname: "h" } });
    await P.files.put("dict/half/data", new Blob(["y"]));
    await P.imports.put("dict/half2/data", new Blob(["z"]));
  });
  await p.reload({ waitUntil: "networkidle" });
  const state = () => p.evaluate(async () => [(await LopdaPlatform.files.keys("dict/")).sort(), (await LopdaPlatform.imports.keys("dict/")).sort()]);
  await p.waitForFunction(() => Promise.all([LopdaPlatform.files.keys("dict/"), LopdaPlatform.imports.keys("dict/")]).then((k) => k[0].length === 0 && k[1].length === 2), null, { timeout: 10000 }).catch(() => {});
  assert.deepEqual(await state(), [[], ["dict/keep/data", "dict/keep/index"]]);
  /* the moved book still reads: its index came through the Blob form whole */
  const idx = await p.evaluate(async () => { const b = await LopdaPlatform.imports.get("dict/keep/index"); return b.size; });
  assert.ok(idx > 8);
  assert.deepEqual(errors, []);
});

/* stands in for the phone's speech: getVoices is empty until voiceschanged, as on iOS; speak and cancel are recorded */
function fakeSpeech(voices) {
  const heard = [], said = (window.__said = []);
  let list = [];
  window.__cancels = 0;
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices: () => list.slice(),
    speak: (u) => said.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang, volume: u.volume }),
    cancel: () => { window.__cancels++; },
    pause() {}, resume() {},
    addEventListener: (type, fn) => { if (type === "voiceschanged") heard.push(fn); },
    removeEventListener() {}
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.voice = null; this.lang = ""; this.volume = 1; };
  setTimeout(() => { list = voices; heard.forEach((fn) => fn({ type: "voiceschanged" })); }, 200);
}
const VOICES = [{ name: "Amélie", lang: "fr-FR" }, { name: "Karen", lang: "en-AU" }, { name: "Samantha", lang: "en_US" }, { name: "Daniel", lang: "en-GB" }];
const said = (p) => p.evaluate(() => window.__said.slice());
const cancels = (p) => p.evaluate(() => window.__cancels);
const sayKey = (p) => p.evaluate(() => { const b = document.querySelector("#dict-sheet .sk-a"); return [b.textContent.replace(/^A/, ""), b.disabled]; });
/* the voices arrive after the entry is open: the slot lights up once they do */
const sayReady = (p) => p.waitForFunction(() => { const b = document.querySelector("#dict-sheet .sk-a"); return b && !b.disabled; });

test("dictionary: A on an entry says the headword with an English voice; a tap on the headword too; leaving stops it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await dictPage(t, { init: fakeSpeech, arg: VOICES });
  await openWord(p, "apple", /苹果/);
  await sayReady(p);
  assert.deepEqual(await sayKey(p), ["发音", false]);
  assert.match(await p.textContent("#dict-sheet .sk-b"), /返回/);
  await p.keyboard.press("x");
  /* en-US (or en-GB) before any other English voice; the default volume step is 2 of 4: 0.25 of the top gain 0.6 */
  const first = (await said(p))[0];
  assert.deepEqual([first.text, first.voice, first.lang], ["apple", "Samantha", "en_US"]);
  assert.ok(Math.abs(first.volume - 0.25 / 0.6) < 1e-9, "volume " + first.volume);
  assert.ok(await p.isVisible("#dict-sheet"), "A no longer goes back");
  /* the soft key and the headword in the title say it too */
  await p.click("#dict-sheet .sk-a");
  await p.click("#dict-sheet .sheet-title span");
  assert.deepEqual((await said(p)).map((x) => x.text), ["apple", "apple", "apple"]);
  /* a word form: the entry is for the lemma, and so is the voice */
  await p.keyboard.press("z");
  await openWord(p, "ran", /跑/);
  await p.keyboard.press("x");
  assert.equal((await said(p)).at(-1).text, "run");
  /* B back, HOME: anything being said stops */
  let c = await cancels(p);
  await p.keyboard.press("z");
  assert.ok(await cancels(p) > c, "back cancels");
  await openWord(p, "apple", /苹果/);
  c = await cancels(p);
  await p.click("#home-key");
  assert.ok(await cancels(p) > c, "HOME cancels");
  assert.deepEqual(errors, []);
});

test("dictionary: the say slot is dimmed at volume 0 and without an English voice; review keeps A", { skip, timeout: 60000 }, async (t) => {
  {
    const { p, errors } = await dictPage(t, { init: fakeSpeech, arg: [{ name: "Amélie", lang: "fr-FR" }, { name: "Tingting", lang: "zh-CN" }] });
    await openWord(p, "apple", /苹果/);
    await p.waitForTimeout(400);
    assert.deepEqual(await sayKey(p), ["发音", true]);
    await p.keyboard.press("x");
    await p.click("#dict-sheet .sheet-title span");
    assert.deepEqual(await said(p), []);
    assert.ok(await p.isVisible("#dict-sheet"));
    assert.deepEqual(errors, []);
  }
  const { p, errors } = await dictPage(t, { init: fakeSpeech, arg: VOICES });
  /* volume 0 in Settings */
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-vol-down"); await p.click("#set-vol-down");
  assert.equal(await p.evaluate(() => LP.SND.vol), 0);
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "词典" }).click();
  await openWord(p, "apple", /苹果/);
  await p.waitForTimeout(400);
  assert.deepEqual(await sayKey(p), ["发音", true]);
  await p.keyboard.press("x");
  assert.deepEqual(await said(p), []);
  /* back to step 1: the slot works, quietly */
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-vol-up");
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "词典" }).click();
  await openWord(p, "apple", /苹果/);
  await sayReady(p);
  await p.keyboard.press("x");
  assert.ok(Math.abs((await said(p))[0].volume - 0.12 / 0.6) < 1e-9);
  /* review: A shows the entry, then the next word, and says nothing */
  await p.keyboard.press("Enter");                              /* START: into the word book */
  await p.keyboard.press("z");
  await p.click("#dict-keys .sk-select");
  await p.click("#dict-sheet .sk-a");
  assert.equal((await p.textContent("#dict-sheet .dict-page .big")).trim(), "apple");
  assert.match(await p.textContent("#dict-sheet .sk-a"), /看释义/);
  await p.keyboard.press("x");
  await p.waitForFunction(() => /苹果/.test(document.querySelector("#dict-sheet .dict-page")?.textContent || ""));
  assert.match(await p.textContent("#dict-sheet .sk-a"), /下一词/);
  await p.click("#dict-sheet .sheet-title span");
  assert.equal((await said(p)).length, 1);
  assert.deepEqual(errors, []);
});

/* ---------------- reader ---------------- */
/* query: e.g. "?debug"; init: a function run in the page before its scripts */
const readerPage = async (t, { query = "", init, ...opts } = {}) => {
  const { p, errors } = await page(t, { locale: "zh-CN", ...opts });
  if (init) await p.addInitScript(init);
  await p.goto(base + "/runtime/" + query, { waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "阅读器" }).click();
  await p.waitForSelector("#v-reader:not([hidden])");
  /* the two sample books go on the shelf the first time */
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 2, null, { timeout: 10000 });
  return { p, errors };
};
const shelf = (p) => p.$$eval("#rd-list li:not(.label) span", (l) => l.map((x) => x.textContent));
const pos = (p) => p.getAttribute("#v-reader", "data-pos");
const foot = (p) => p.textContent("#rd-foot b");
/* is the character the position names on the visible page? */
/* (after the page-turn slide has finished) */
const posShown = async (p) => { await p.waitForTimeout(300); return p.evaluate(() => {
  const [ch, i, c] = document.getElementById("v-reader").getAttribute("data-pos").split(":").map(Number);
  const e = document.querySelectorAll("#rd-flow > p")[i], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  let n, at = 0; while ((n = w.nextNode()) && c >= at + n.data.length) at += n.data.length;
  const r = document.createRange(); r.setStart(n, c - at); r.setEnd(n, c - at + 1);
  const a = r.getClientRects()[0], v = document.getElementById("rd-page").getBoundingClientRect();
  return a.left >= v.left - 1 && a.right <= v.right + 1 && a.top >= v.top - 1 && a.bottom <= v.bottom + 1;
}); };
/* open the nth book on the shelf; the key card shows over the first book ever opened: put it away */
const openRow = async (p, n) => {
  await p.click(`#rd-list li:nth-child(${n})`);
  await p.waitForFunction(() => document.getElementById("rd-flow").children.length > 0, null, { timeout: 10000 });
  if (await p.isVisible("#rd-help")) { await p.click("#rd-help"); await p.waitForSelector("#rd-help", { state: "hidden" }); }
};
const importBook = async (p, file) => {
  const n = (await shelf(p)).length;
  await p.setInputFiles("#rd-file", file);
  await p.waitForFunction((n) => document.querySelectorAll("#rd-list li:not(.label)").length === n + 1, n, { timeout: 10000 });
};

test("reader: imports TXT in GBK and UTF-8 and an EPUB, splits chapters, keeps the newest on top, deletes with a second tap", { skip, timeout: 60000 }, async (t) => {
  const { gbkEncode, makeEpub } = await import("./book-fixtures.mjs");
  const { p, errors } = await readerPage(t);
  assert.deepEqual(await shelf(p), ["論語", "Alice’s Adventures in Wonderland"]);
  const zh = "第一章 山\n" + "山上有一座庙，庙里有个老和尚。\n".repeat(40) + "第二章 水\n" + "水边有一只白鹭。\n".repeat(40);
  await importBook(p, { name: "旧书.txt", mimeType: "text/plain", buffer: Buffer.from(gbkEncode(zh)) });
  await importBook(p, { name: "new.txt", mimeType: "text/plain", buffer: Buffer.from("Chapter 1\n\nThe first line of a story.\n\nChapter 2\n\nThe second chapter.\n") });
  const epub = makeEpub({ title: "Tiny Epub", author: "Me", lang: "en", chapters: [
    { title: "Opening", html: "<h1>Opening</h1><p>It was a <em>dark</em> night.</p><p>Rain fell.</p>" },
    { title: "Ending", html: "<h1>Ending</h1><p>The sun came out.<br/>Everyone smiled.</p>" }] });
  await importBook(p, { name: "tiny.epub", mimeType: "application/epub+zip", buffer: Buffer.from(epub) });
  assert.deepEqual((await shelf(p)).slice(0, 3), ["Tiny Epub", "new", "旧书"]);

  /* the GBK book reads as Chinese, with its two chapters in the contents */
  await openRow(p, 3);
  await p.waitForFunction(() => /老和尚/.test(document.getElementById("rd-flow").textContent));
  assert.match(await p.textContent("#rd-foot span"), /第一章 山/);
  await p.keyboard.press("Enter");                              /* START: the menu */
  await p.click("#rd-sheet .lcd-menu li:nth-child(1)");         /* 目录 */
  assert.deepEqual(await p.$$eval("#rd-sheet .lcd-menu li span", (l) => l.map((x) => x.textContent)), ["第一章 山", "第二章 水"]);
  await p.click("#rd-sheet .lcd-menu li:nth-child(2)");
  await p.waitForFunction(() => /白鹭/.test(document.getElementById("rd-flow").textContent));
  assert.equal((await pos(p)).split(":")[0], "1");
  await p.keyboard.press("z");                                  /* B: back to the shelf, this book on top */
  assert.equal((await shelf(p))[0], "旧书");

  /* the EPUB: emphasis and the line break survive, the chapters come from its contents */
  await openRow(p, 2);
  await p.waitForFunction(() => /dark/.test(document.getElementById("rd-flow").textContent));
  assert.equal(await p.textContent("#rd-flow em"), "dark");
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /Everyone smiled/.test(document.getElementById("rd-flow").textContent));
  assert.match(await p.evaluate(() => document.getElementById("rd-flow").textContent), /came out\.\nEveryone/);
  assert.equal(await p.textContent("#rd-foot span"), "Ending");
  await p.keyboard.press("z");

  /* delete: the first tap only arms it */
  assert.equal((await shelf(p))[0], "Tiny Epub");
  await p.click("#rd-del");
  assert.equal((await shelf(p)).length, 5);
  assert.match(await p.textContent("#rd-note"), /Tiny Epub/);
  /* while armed, a tap on another book picks it instead of opening it (issue #402); a tap back picks Tiny Epub again */
  const second = (await shelf(p))[1];
  await p.click("#rd-list li:not(.label) >> nth=1");
  assert.ok(await p.isHidden("#rd-book"), "the armed tap opens no book");
  assert.ok(await p.isVisible("#rd-list li.on:nth-child(2)"), "the second row is picked");
  assert.ok((await p.textContent("#rd-note")).includes(second), "the note names the book now picked");
  assert.deepEqual((await shelf(p)).slice(0, 2), ["Tiny Epub", second], "the shelf order is unchanged");
  await p.click("#rd-list li:not(.label) >> nth=0");
  assert.match(await p.textContent("#rd-note"), /Tiny Epub/);
  await p.click("#rd-del");
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 4);
  assert.ok(!(await shelf(p)).includes("Tiny Epub"));
  await p.waitForFunction(() => /已删除《Tiny Epub》/.test(document.getElementById("toast").textContent));
  /* a reload finds the rest, and the samples do not come back twice */
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "阅读器" }).click();
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 4, null, { timeout: 10000 });
  await p.waitForTimeout(500);
  assert.equal((await shelf(p)).length, 4);
  assert.deepEqual(errors, []);
});

test("reader: whole pages turn by keys, taps and swipes; a new text size keeps the place; progress is kept", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  await openRow(p, 2);                   /* Alice */
  await p.waitForFunction(() => document.getElementById("rd-page").getBoundingClientRect().height > 0);
  const pageWithoutSelection = await p.locator("#rd-page").evaluate((page) => page.getBoundingClientRect().height);
  const baselineParts = await p.evaluate(() => ({
    book: document.getElementById("rd-book").getBoundingClientRect().height,
    foot: document.getElementById("rd-foot").getBoundingClientRect().height,
    keysHidden: document.getElementById("rd-keyrow").hidden,
    statusHidden: document.getElementById("rd-foot").hidden
  }));
  assert.equal(baselineParts.keysHidden, true);
  assert.equal(baselineParts.statusHidden, false);
  assert.equal(pageWithoutSelection + baselineParts.foot, baselineParts.book, "no-selection page keeps the pre-PR status-footer layout");
  await p.keyboard.press("Shift");
  await p.waitForFunction(() => !document.getElementById("rd-keyrow").hidden);
  const selectionParts = await p.evaluate(() => ({
    page: document.getElementById("rd-page").getBoundingClientRect().height,
    book: document.getElementById("rd-book").getBoundingClientRect().height,
    bar: document.getElementById("rd-keys").getBoundingClientRect().height,
    statusHidden: document.getElementById("rd-foot").hidden
  }));
  assert.equal(selectionParts.statusHidden, true);
  assert.equal(selectionParts.page + selectionParts.bar, selectionParts.book, "selection page gives the bar its space");
  assert.equal(pageWithoutSelection - selectionParts.page, selectionParts.bar - baselineParts.foot);
  await p.keyboard.press("z");
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  await p.waitForFunction(() => /Lewis Carroll/.test(document.getElementById("rd-flow").textContent));
  assert.equal(await p.evaluate(() => document.getElementById("rd-page").scrollHeight <= document.getElementById("rd-page").clientHeight + 1), true, "no scrolling");
  await p.keyboard.press("ArrowRight");                         /* the title page, then chapter I */
  await p.waitForFunction(() => /Rabbit-Hole/.test(document.getElementById("rd-foot").textContent));
  assert.equal(await foot(p), "1/" + (await foot(p)).split("/")[1]);
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("x");     /* A turns the page too */
  assert.equal((await foot(p)).split("/")[0], "3");
  assert.ok(await p.isHidden("#rd-sheet"), "A is not the menu while reading");
  const box = await p.locator("#rd-page").boundingBox();
  await p.touchscreen.tap(box.x + box.width * 0.9, box.y + box.height / 2);   /* right side: on */
  assert.equal((await foot(p)).split("/")[0], "4");
  await p.touchscreen.tap(box.x + box.width * 0.1, box.y + box.height / 2);   /* left side: back */
  assert.equal((await foot(p)).split("/")[0], "3");
  const swipe = async (from, to) => p.evaluate(([y, a, b]) => {
    const pg = document.getElementById("rd-page"), ev = (type, x) => pg.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, pointerType: "touch" }));
    ev("pointerdown", a); ev("pointerup", b);
  }, [box.y + box.height / 2, from, to]);
  await swipe(box.x + 300, box.x + 100);                        /* swipe left: on */
  assert.equal((await foot(p)).split("/")[0], "4");
  const here = await pos(p);
  assert.ok(await posShown(p));
  /* text size: from the menu; the same sentence stays on screen */
  const before = await foot(p);
  await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);     /* middle: the menu */
  await p.waitForSelector("#rd-sheet:not([hidden])");
  await p.click("#rd-sheet .lcd-menu li:nth-child(3)");         /* 字号: 中 -> 大 */
  assert.match(await p.textContent("#rd-sheet .lcd-menu li:nth-child(3) small"), /大/);
  await p.keyboard.press("z"); await p.waitForSelector("#rd-sheet", { state: "hidden" });
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p), "the place is still on the page");
  assert.notEqual(await foot(p), before, "pages were laid out again");
  await p.keyboard.press("Enter"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("x");   /* 中 -> 大 -> 小 */
  await p.keyboard.press("z");
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p));
  /* e-ink: no transition on the page */
  await p.keyboard.press("Enter");
  for (let i = 0; i < 7; i++) await p.keyboard.press("ArrowDown");
  await p.keyboard.press("x"); await p.keyboard.press("z");
  assert.ok(await p.evaluate(() => document.getElementById("v-reader").classList.contains("eink") && document.getElementById("screen").classList.contains("rd-eink")));
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("rd-flow")).transitionDuration), "0s");
  /* progress shows on the shelf and survives a reload */
  const at = await pos(p);
  await p.keyboard.press("z");
  assert.match(await p.textContent("#rd-list li:nth-child(1)"), /Alice[\s\S]*\d+%/);
  await p.waitForTimeout(700);
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "阅读器" }).click();
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 2, null, { timeout: 10000 });
  await openRow(p, 1);
  await p.waitForFunction(() => document.getElementById("v-reader").hasAttribute("data-pos") && /Rabbit/.test(document.getElementById("rd-foot").textContent));
  assert.equal(await pos(p), at);
  assert.ok(await p.evaluate(() => document.getElementById("v-reader").classList.contains("eink")), "e-ink stays on");
  assert.deepEqual(errors, []);
});

test("reader: long-press and drag selects, SELECT widens to the sentence, A looks up, START adds to the word book, START's menu quotes or copies", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openRow(p, 2);                                         /* Alice */
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /Rabbit-Hole/.test(document.getElementById("rd-foot").textContent));
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("rd-flow")).userSelect), "none");
  /* the keys: SELECT shows the cursor, the D-pad moves it */
  await p.keyboard.press("Shift");
  assert.equal(await p.textContent("#rd-flow mark"), "CHAPTER");
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
  assert.equal(await p.textContent("#rd-flow mark"), "Down");
  await p.keyboard.press("z");                                  /* B: done */
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  /* long-press "sister" and drag to "bank": three words, no lookup yet */
  const wordAt = (w) => p.evaluate((w) => {
    const e = document.querySelectorAll("#rd-flow > p")[1], n = e.firstChild, i = n.data.indexOf(w);
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); const b = r.getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  }, w);
  const press = (x, y, id = 3) => p.evaluate(([x, y, id]) => document.getElementById("rd-page").dispatchEvent(new PointerEvent("pointerdown", { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" })), [x, y, id]);
  const move = (x, y, id = 3) => p.evaluate(([x, y, id]) => document.getElementById("rd-page").dispatchEvent(new PointerEvent("pointermove", { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" })), [x, y, id]);
  const lift = (x, y, id = 3) => p.evaluate(([x, y, id]) => document.getElementById("rd-page").dispatchEvent(new PointerEvent("pointerup", { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" })), [x, y, id]);
  const [sx, sy] = await wordAt("sister"), [bx, by] = await wordAt("bank");
  await press(sx, sy); await p.waitForTimeout(600);
  assert.equal(await p.textContent("#rd-flow mark"), "sister");
  await move(bx, by); await lift(bx, by);
  assert.equal(await p.$$eval("#rd-flow mark", (l) => l.map((x) => x.textContent).join("")), "sister on the bank");
  assert.ok(await p.isHidden("#rd-def"));
  assert.deepEqual(await p.$$eval("#rd-keys .sk", (l) => l.map((x) => x.textContent)), ["SELECT词", "START摘抄…", "B取消", "A查词"]);
  assert.equal(await p.locator("#rd-copy").count(), 0, "no copy button: START's menu copies");
  /* with a selection, a tap only cancels it: no page turn, no menu */
  const here = await pos(p);
  await press(bx, by, 4); await lift(bx, by, 4);
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  assert.equal(await pos(p), here);
  assert.equal((await foot(p)).split("/")[0], "1");
  assert.ok(await p.isHidden("#rd-sheet"));
  /* a swipe cancels it and turns the page */
  await press(sx, sy, 5); await p.waitForTimeout(600); await lift(sx, sy, 5);
  assert.equal(await p.textContent("#rd-flow mark"), "sister");
  await press(sx + 100, sy, 6); await lift(sx - 100, sy, 6);
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  assert.equal((await foot(p)).split("/")[0], "2");
  await p.keyboard.press("ArrowLeft");
  /* long-press "sister" again and let go: one word, for the lookup */
  await press(sx, sy, 7); await p.waitForTimeout(600); await lift(sx, sy, 7);
  assert.equal(await p.textContent("#rd-flow mark"), "sister");
  /* A: the entry in the lower half */
  await p.keyboard.press("x");
  await p.waitForFunction(() => /姐|妹/.test(document.getElementById("rd-def").textContent), null, { timeout: 10000 });
  assert.equal(await p.textContent("#rd-def .sheet-title span"), "sister");
  const h = await p.evaluate(() => [document.getElementById("rd-def").getBoundingClientRect().top, document.getElementById("screen").getBoundingClientRect()]);
  assert.ok(h[0] > h[1].top + h[1].height * 0.4, "the entry takes the lower half");
  await p.keyboard.press("Enter");                              /* START: word book, shared with the dictionary */
  await p.waitForFunction(() => /已加入生词本/.test(document.getElementById("toast").textContent));
  assert.ok(await p.evaluate(() => LP.dict.inBook("sister")));
  await p.keyboard.press("z");
  await p.waitForSelector("#rd-def", { state: "hidden" });
  /* SELECT: the sentence around the cursor, then the paragraph; A still looks up the word under the cursor */
  await p.keyboard.press("Shift");
  const sentence = (await p.$$eval("#rd-flow mark", (l) => l.map((x) => x.textContent).join("")));
  assert.match(sentence, /^Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do:/);
  assert.match(sentence, /conversations\?”$/);
  assert.match(await p.textContent("#rd-keys .sk-select"), /句/);
  await p.keyboard.press("Shift");
  const para = await p.evaluate(() => document.querySelectorAll("#rd-flow > p")[1].textContent);
  assert.equal(await p.$$eval("#rd-flow mark", (l) => l.map((x) => x.textContent).join("")), para);
  await p.keyboard.press("Shift");                              /* back to a word */
  assert.equal(await p.textContent("#rd-flow mark"), "sister");
  /* START: a menu, 摘抄 then 复制; B goes back to the same selection */
  await p.evaluate(() => navigator.clipboard.writeText("before"));
  await p.keyboard.press("Enter");
  assert.deepEqual(await selMenu(p, "#v-reader"), ["*摘抄", "复制"]);
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#rd-selmenu"));
  assert.equal(await p.textContent("#rd-flow mark"), "sister");
  /* 复制, tapped: copies, writes no note, ends the selection */
  await p.keyboard.press("Enter");
  await p.click("#rd-selmenu li:nth-child(2)");
  await p.waitForFunction(() => /已复制/.test(document.getElementById("toast").textContent));
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "sister");
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  assert.ok(await p.isHidden("#rd-selmenu"));
  assert.ok(await p.isHidden("#rd-def"));
  assert.equal(await p.locator("#rd-flow u.hl").count(), 0);
  const notes = () => p.evaluate(() => LP.S.refs.notes.get().then((q) => q.docs.map((d) => d.data().body)));
  assert.deepEqual(await notes(), []);
  /* 摘抄 (A): the note and the underline, and the clipboard stays as it was */
  await p.evaluate(() => navigator.clipboard.writeText("before"));
  await press(sx, sy, 8); await p.waitForTimeout(600); await lift(sx, sy, 8);
  await p.keyboard.press("Enter"); await p.keyboard.press("x");
  await p.waitForSelector("#rd-thought");
  await p.waitForFunction(() => /已摘抄/.test(document.getElementById("toast").textContent));
  assert.equal(await p.$$eval("#rd-flow u.hl", (l) => l.map((x) => x.textContent).join("")), "sister");
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "before");
  assert.equal((await notes()).length, 1);
  assert.deepEqual(errors, []);
});

test("reader: START quotes into Notes and underlines it; thoughts; the notes list jumps back; a tap on the line shows it; remove", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  await openRow(p, 2);                                         /* Alice */
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /Rabbit-Hole/.test(document.getElementById("rd-foot").textContent));
  /* the sentence with "sister" in it */
  await p.keyboard.press("Shift");
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Shift");                              /* sentence */
  const sentence = await p.$$eval("#rd-flow mark", (l) => l.map((x) => x.textContent).join(""));
  assert.ok(sentence.length > 40, sentence);
  await p.keyboard.press("Enter"); await p.keyboard.press("x");  /* START, A: 摘抄 */
  await p.waitForSelector("#rd-thought");
  assert.equal(await p.locator("#rd-flow mark").count(), 0, "the selection ends");
  assert.equal(await p.$$eval("#rd-flow u.hl", (l) => l.map((x) => x.textContent).join("")), sentence);
  await p.fill("#rd-thought", "第一句心得。");
  await p.click("#rd-def .sk-a");
  await p.waitForFunction(() => /心得已存进记事本/.test(document.getElementById("toast").textContent));
  /* the notes list: one quote with its thought; turn away, then jump back from the list */
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Enter");
  await p.click("#rd-sheet .lcd-menu li:nth-child(2)");         /* 笔记 */
  assert.match(await p.textContent("#rd-sheet .rd-notes"), /第一句心得/);
  await p.click("#rd-sheet .rd-notes li");
  await p.waitForSelector("#rd-sheet", { state: "hidden" });
  /* Where to tap the underline. Not the middle of its bounding box: a quote that wraps onto two lines has a box
     whose middle falls in the gap between the lines, and its left edge is in the "previous page" tap zone, so the
     tap turned the page instead (it depended on the fonts and where the line broke: it failed in one environment
     and passed in CI). The middle of the widest line the underline actually covers is always on it. */
  const spot = await p.evaluate(() => {
    const rs = [...document.querySelector("#rd-flow u.hl").getClientRects()].filter((r) => r.width > 0);
    const r = rs.reduce((a, b) => (b.width > a.width ? b : a));
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const page = await p.locator("#rd-page").boundingBox();
  assert.ok(spot.x >= page.x && spot.x < page.x + page.width, "the quote is on the page");
  assert.ok(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest("u.hl"), spot), "the spot is on the underline");
  /* a tap on the line: the quote and the thought; a second thought, then remove the line (twice) */
  await p.touchscreen.tap(spot.x, spot.y);
  await p.waitForSelector("#rd-def:not([hidden])");
  assert.match(await p.textContent("#rd-def"), /第一句心得/);
  await p.keyboard.press("x");                                  /* A: another thought */
  await p.waitForSelector("#rd-thought");
  await p.fill("#rd-thought", "再读一遍。");
  /* the thought's write to Notes ends in its own toast; wait for it, or it can land after the removal below and
     replace 已删除划线 before the wait sees it (issue #478). The toast keeps the first thought's text, so clear it. */
  await p.evaluate(() => { document.getElementById("toast").textContent = ""; });
  await p.click("#rd-def .sk-a");                               /* (X would type into the box) */
  await p.waitForSelector("#rd-def", { state: "hidden" });
  await p.waitForFunction(() => /心得已存进记事本/.test(document.getElementById("toast").textContent));
  await p.touchscreen.tap(spot.x, spot.y);
  await p.waitForSelector("#rd-def:not([hidden])");
  assert.match(await p.textContent("#rd-def"), /第一句心得。\s*再读一遍/);
  await p.keyboard.press("Enter");
  assert.match(await p.textContent("#rd-def"), /START确认/);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /已删除划线/.test(document.getElementById("toast").textContent));
  assert.equal(await p.locator("#rd-flow u.hl").count(), 0);
  /* Notes: the quote, its thought on the next line, and the later thought with the quote repeated */
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "记事本" }).click();
  await p.waitForFunction(() => /Alice/.test(document.getElementById("notes-list").textContent));
  await p.click("#notes-list li button");
  const head = "《Alice’s Adventures in Wonderland》 CHAPTER I. Down the Rabbit-Hole\n「" + sentence + "」";
  assert.equal(await p.inputValue("#note-body"), "《Alice’s Adventures in Wonderland》\n\n" + head + "\n第一句心得。\n\n" + head + "\n再读一遍。");
  assert.deepEqual(errors, []);
});

test("reader: the key card shows over the first book only, and from the menu; the progress bar jumps", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  await p.click("#rd-list li:nth-child(2)");
  await p.waitForSelector("#rd-help:not([hidden])");
  assert.match(await p.textContent("#rd-help"), /上一页[\s\S]*菜单[\s\S]*下一页[\s\S]*长按/);
  await p.keyboard.press("ArrowRight");                         /* any key puts it away, and does nothing else */
  await p.waitForSelector("#rd-help", { state: "hidden" });
  assert.equal((await pos(p)).split(":")[0], "0");
  await p.keyboard.press("z");
  await p.click("#rd-list li:nth-child(2)");                   /* 論語: no card the second time */
  await p.waitForFunction(() => document.getElementById("rd-flow").children.length > 0);
  await p.waitForTimeout(300);
  assert.ok(await p.isHidden("#rd-help"));
  await p.keyboard.press("Enter");
  await p.click("#rd-sheet .lcd-menu li:nth-child(9)");         /* 按键说明 */
  await p.waitForSelector("#rd-help:not([hidden])");
  await p.click("#rd-help");
  await p.waitForSelector("#rd-help", { state: "hidden" });
  /* the bar under the menu: drag to about the middle and let go */
  await p.keyboard.press("Enter");
  const bar = await p.locator("#rd-sheet .rd-bar").boundingBox();
  await p.mouse.move(bar.x + 2, bar.y + bar.height / 2); await p.mouse.down();
  await p.mouse.move(bar.x + bar.width * 0.3, bar.y + bar.height / 2, { steps: 4 });
  await p.mouse.move(bar.x + bar.width * 0.5, bar.y + bar.height / 2, { steps: 4 });
  assert.match(await p.textContent("#rd-sheet .rd-track"), /^(49|50|51)% · /);
  await p.mouse.up();
  await p.waitForSelector("#rd-sheet", { state: "hidden" });
  const pct = await p.evaluate(() => LP.S && document.getElementById("v-reader").getAttribute("data-pos"));
  assert.ok(pct && +pct.split(":")[0] >= 8 && +pct.split(":")[0] <= 12, "the middle of the twenty chapters: " + pct);
  assert.deepEqual(errors, []);
});

test("reader: a Chinese book moves the cursor one character at a time; reduced motion turns e-ink on", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t, { reducedMotion: "reduce" });
  await openRow(p, 1);                   /* 論語 */
  await p.waitForFunction(() => /論語/.test(document.getElementById("rd-flow").textContent));   /* the title page */
  assert.ok(await p.evaluate(() => document.getElementById("v-reader").classList.contains("eink")));
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /學而第一/.test(document.getElementById("rd-foot").textContent));
  await p.keyboard.press("Shift");
  assert.equal(await p.textContent("#rd-flow mark"), "學");
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.textContent("#rd-flow mark"), "而");
  await p.keyboard.press("ArrowDown");                          /* the next line: one character */
  assert.equal([...(await p.textContent("#rd-flow mark"))].length, 1);
  await p.keyboard.press("x");                                  /* no Chinese dictionary: says so, nothing breaks */
  await p.waitForSelector("#rd-def:not([hidden])");
  await p.waitForFunction(() => /查不到|ECDICT/.test(document.getElementById("rd-def").textContent));
  await p.keyboard.press("z"); await p.keyboard.press("z");
  assert.equal(await p.locator("#rd-flow mark").count(), 0);
  assert.deepEqual(errors, []);
});

test("reader: EPUB pictures in the four tones, a cover kept, a link that jumps and comes back with B, a footnote in the lower half", { skip, timeout: 60000 }, async (t) => {
  const { makeEpub, makePng } = await import("./book-fixtures.mjs");
  const { p, errors } = await readerPage(t);
  /* a colour gradient with a transparent corner: every pixel on screen must still be one of the four tones */
  const png = makePng(64, 48, (x, y) => (x < 8 && y < 8) ? [0, 0, 0, 0] : [x * 4, y * 5, 255 - x * 4, 255]);
  const filler = Array.from({ length: 30 }, (_, i) => `<p>Filler line ${i} to make the chapter run over several pages.</p>`).join("");
  const epub = makeEpub({ title: "Picture Book", lang: "en",
    images: [{ name: "OEBPS/images/a.png", type: "image/png", data: png }],
    chapters: [
      { title: "Cover", html: '<div><img src="../images/a.png" alt="cover"/></div>' },
      { title: "One", html: '<h1>One</h1><p>See <a href="ch3.xhtml#far">the far place</a> and a note<a href="#n1">1</a>.</p>' + filler +
        '<aside epub:type="footnote" id="n1"><p>The note text, short and clear.</p></aside>' },
      { title: "Three", html: '<h1>Three</h1>' + filler + '<p id="far">The far place is here.</p>' }] });
  await importBook(p, { name: "pictures.epub", mimeType: "application/epub+zip", buffer: Buffer.from(epub) });
  await openRow(p, 1);
  await p.waitForFunction(() => { const i = document.querySelector("#rd-flow p.img img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });
  const pix = await p.evaluate(() => {
    const img = document.querySelector("#rd-flow p.img img"), c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, tones = new Set();
    for (let i = 0; i < d.length; i += 4) tones.add(d[i] + "," + d[i + 1] + "," + d[i + 2] + "," + d[i + 3]);
    return { w: c.width, h: c.height, shown: img.getBoundingClientRect().width, tones: [...tones] };
  });
  const TONES = ["31,42,20,255", "74,90,50,255", "125,138,88,255", "163,173,126,255"];
  assert.deepEqual(pix.tones.filter((x) => !TONES.includes(x)), [], "only the four tones");
  assert.ok(pix.tones.length >= 3, "dithered, not flat: " + pix.tones);
  assert.equal(pix.w, 64); assert.equal(pix.h, 48);
  assert.equal(pix.shown % 64, 0, "shown at a whole multiple of its pixels");
  /* the link jumps to chapter three, B comes back to where it was */
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /the far place/.test(document.getElementById("rd-flow").textContent));
  const before = await pos(p);
  await p.locator("#rd-flow a.ln", { hasText: "the far place" }).click();
  await p.waitForFunction(() => /Three/.test(document.getElementById("rd-flow").textContent));
  assert.ok(await posShown(p));
  assert.match(await p.evaluate(() => { const [ch, i] = document.getElementById("v-reader").getAttribute("data-pos").split(":").map(Number); return document.querySelectorAll("#rd-flow > p")[i].textContent; }), /far place is here/);
  assert.match(await p.textContent("#rd-foot"), /按 B 回到原处/);
  await p.keyboard.press("z");
  await p.waitForFunction(() => /the far place/.test(document.getElementById("rd-flow").textContent));
  assert.equal(await pos(p), before);
  /* the footnote opens in the lower half; B closes it */
  await p.locator("#rd-flow a.ln", { hasText: "1" }).click();
  await p.waitForSelector("#rd-def:not([hidden])");
  assert.match(await p.textContent("#rd-def"), /注释[\s\S]*The note text, short and clear/);
  await p.keyboard.press("z");
  await p.waitForSelector("#rd-def", { state: "hidden" });
  assert.equal(await pos(p), before);
  /* deleting the book takes its pictures too */
  await p.keyboard.press("z");
  await p.click("#rd-del"); await p.click("#rd-del");
  await p.waitForFunction(() => /已删除/.test(document.getElementById("toast").textContent));
  const left = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open("lopda-files"); r.onsuccess = () => { const q = r.result.transaction("files").objectStore("files").getAllKeys(); q.onsuccess = () => res(q.result.filter((k) => /\/img\//.test(k))); }; }));
  assert.deepEqual(left, []);
  assert.deepEqual(errors, []);
});

test("reader: in a short screen the menu scrolls to keep the highlighted row in view as the D-pad moves it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t, { viewport: { width: 390, height: 600 } });
  await openRow(p, 2);
  await p.keyboard.press("Enter");                              /* START: the menu */
  await p.waitForSelector("#rd-sheet:not([hidden])");
  const inView = () => p.evaluate(() => {
    const ul = document.querySelector("#rd-sheet .lcd-menu"), li = ul.querySelector("li.on"), a = ul.getBoundingClientRect(), b = li.getBoundingClientRect();
    return { fits: b.top >= a.top - 1 && b.bottom <= a.bottom + 1, scrolls: ul.scrollHeight > ul.clientHeight, text: li.textContent };
  });
  assert.ok((await inView()).scrolls, "the menu is taller than its box at this height");
  for (let i = 0; i < 9; i++) {
    await p.keyboard.press("ArrowDown");
    const v = await inView();
    assert.ok(v.fits, "row " + (i + 2) + " (" + v.text + ") is in view");
  }
  assert.match((await inView()).text, /回书架/);
  for (let i = 0; i < 9; i++) await p.keyboard.press("ArrowUp");
  assert.ok((await inView()).fits);
  assert.deepEqual(errors, []);
});

test("reader: on an iPhone SE in Safari the menu shows whole rows, with ▲ ▼ when there are more; a swipe stops on a row", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t, { viewport: { width: 375, height: 553 } });
  await openRow(p, 2);
  await p.keyboard.press("Enter");                              /* START: the menu */
  await p.waitForSelector("#rd-sheet:not([hidden])");
  const look = () => p.evaluate(() => {
    const ul = document.querySelector("#rd-sheet .lcd-menu"), a = ul.getBoundingClientRect(), cue = document.querySelector("#rd-sheet .rd-more");
    const cut = [...ul.children].filter((li) => { const b = li.getBoundingClientRect(); return b.bottom > a.top + 1 && b.top < a.bottom - 1 && (b.top < a.top - 1 || b.bottom > a.bottom + 1); });
    return { cut: cut.map((li) => li.textContent), scrolls: ul.scrollHeight > ul.clientHeight,
      up: getComputedStyle(cue.children[0]).visibility, down: getComputedStyle(cue.children[1]).visibility };
  });
  let v = await look();
  assert.ok(v.scrolls, "the menu has more rows than its window here");
  assert.deepEqual(v.cut, [], "no half row (issue #400)");
  assert.deepEqual([v.up, v.down], ["hidden", "visible"]);
  for (let i = 0; i < 12; i++) await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(200);
  v = await look();
  assert.deepEqual(v.cut, []);
  assert.deepEqual([v.up, v.down], ["visible", "hidden"]);
  /* a swipe that ends between rows settles on one */
  await p.evaluate(() => { document.querySelector("#rd-sheet .lcd-menu").scrollTop = 20; });
  await p.waitForTimeout(600);
  v = await look();
  assert.deepEqual(v.cut, []);
  assert.deepEqual(errors, []);
});

test("reader: emoji in a book print as boxes on the four-tone screen and keep every place in the text", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  const text = "Smile\n\nA line with \u{1F600} and \u2764\uFE0F, a family \u{1F468}\u200D\u{1F469}\u200D\u{1F467}, \u00A9 2020 and \u2605.\n";
  await importBook(p, { name: "emoji.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  await openRow(p, 1);
  await p.waitForFunction(() => /A line with/.test(document.getElementById("rd-flow").textContent));
  const shown = await p.evaluate(() => [...document.querySelectorAll("#rd-flow > p")].map((e) => e.textContent).find((x) => /A line/.test(x)));
  assert.doesNotMatch(shown, /\p{Extended_Pictographic}(?<![\u00A9\u2605])/u, "no emoji on the page (issue #399): " + shown);
  assert.equal((shown.match(/\u25A1/g) || []).length, 3);
  assert.match(shown, /\u00A9 2020 and \u2605/, "plain symbols stay");
  /* the same length as the book's text: the reader's positions are offsets into it */
  const src = "A line with \u{1F600} and \u2764\uFE0F, a family \u{1F468}\u200D\u{1F469}\u200D\u{1F467}, \u00A9 2020 and \u2605.";
  assert.equal(shown.length, src.length);
  assert.deepEqual(errors, []);
});

/* ---------------- reader: fonts, layouts, full refresh ---------------- */
const menuRow = (p, text) => p.locator("#rd-sheet .lcd-menu li", { hasText: text });
const toastSays = (p, re) => p.waitForFunction((s) => { const t = document.getElementById("toast"); return !t.hidden && new RegExp(s).test(t.textContent); }, re.source, { timeout: 20000 });
const flowFont = (p) => p.evaluate(() => getComputedStyle(document.getElementById("rd-flow")).fontFamily);
const flowInline = (p) => p.evaluate(() => document.getElementById("rd-flow").style.fontFamily);
const fontRowTexts = (p) => p.$$eval("#rd-sheet ul.rd-fonts li > span", (l) => l.map((x) => x.textContent));
/* Alice, three pages in */
const aliceAhead = async (p, n = 3) => {
  await openRow(p, 2);
  await p.waitForFunction(() => /Lewis Carroll/.test(document.getElementById("rd-flow").textContent));
  for (let i = 0; i < n; i++) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(250); }
};

test("reader: an imported font is for the text only; switching keeps the place; deleting goes back to the system font", { skip, timeout: 120000 }, async (t) => {
  const { fontFile } = await import("./font-fixture.mjs");
  const { p, errors } = await readerPage(t);
  await aliceAhead(p);
  const here = await pos(p), total = (await foot(p)).split("/")[1];
  assert.ok(await posShown(p));
  const footFamily = await p.evaluate(() => getComputedStyle(document.getElementById("rd-foot")).fontFamily);
  const sysFlow = await flowFont(p);
  assert.equal(await flowInline(p), "", "no inline font before one is imported");
  await p.keyboard.press("Enter");
  const menuFamily = await menuRow(p, "字体").evaluate((e) => getComputedStyle(e).fontFamily);
  await menuRow(p, "字体").click();
  assert.deepEqual(await fontRowTexts(p), ["默认（系统字体）", "导入字体…"]);
  await p.setInputFiles("#rd-fontfile", fontFile("Pixel Test.ttf", { advance: 900 }));
  await toastSays(p, /已导入字体 Pixel Test/);
  await p.waitForFunction(() => /lprd-/.test(document.getElementById("rd-flow").style.fontFamily));
  await p.waitForFunction((n) => document.getElementById("rd-foot").textContent.split("/")[1] !== n && /\//.test(document.getElementById("rd-foot").textContent), total, { timeout: 10000 });
  assert.deepEqual(await fontRowTexts(p), ["默认（系统字体）", "Pixel Test", "导入字体…"]);
  assert.match(await p.textContent("#rd-sheet ul.rd-fonts li:nth-child(2) small"), /使用中/);
  const fam = await flowFont(p);
  assert.match(fam, /^"?lprd-/);
  assert.ok(fam.endsWith(sysFlow), "the system stack follows: " + fam);
  assert.ok(await p.evaluate(() => [...document.fonts].some((f) => /lprd-/.test(f.family) && f.status === "loaded")), "the face is loaded");
  assert.ok(await p.evaluate((f) => document.fonts.check("16px " + f.split(",")[0]), fam));
  assert.notEqual((await foot(p)).split("/")[1], total, "wider glyphs, other pages");
  assert.equal(await menuRow(p, "").first().evaluate((e) => getComputedStyle(e).fontFamily), menuFamily, "the menu keeps its font");
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("rd-foot")).fontFamily), footFamily, "the footer keeps its font");
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p));
  /* back to the system font (A on row 1), then the font again (A on row 2) */
  await p.keyboard.press("ArrowUp"); await p.keyboard.press("ArrowUp"); await p.keyboard.press("x");
  await p.waitForFunction(() => document.getElementById("rd-flow").style.fontFamily === "");
  await p.waitForFunction((n) => document.getElementById("rd-foot").textContent.split("/")[1] === n, total, { timeout: 10000 });
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p));
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("x");
  await p.waitForFunction(() => /lprd-/.test(document.getElementById("rd-flow").style.fontFamily));
  await p.waitForFunction((n) => document.getElementById("rd-foot").textContent.split("/")[1] !== n, total, { timeout: 10000 });
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p));
  /* a file that is no font, and one over 30 MB: refused, no row added */
  await p.setInputFiles("#rd-fontfile", { name: "bad.ttf", mimeType: "font/ttf", buffer: Buffer.from("this is only text, not a font") });
  await toastSays(p, /^读不出这个字体/);
  const big = Buffer.alloc(30 * 1024 * 1024 + 1); Buffer.from([0, 1, 0, 0]).copy(big);
  await p.setInputFiles("#rd-fontfile", { name: "huge.ttf", mimeType: "font/ttf", buffer: big });
  await toastSays(p, /字体太大/);
  assert.deepEqual(await fontRowTexts(p), ["默认（系统字体）", "Pixel Test", "导入字体…"]);
  /* delete the font in use: START twice */
  await p.keyboard.press("Enter");
  assert.match(await p.textContent("#rd-sheet .hint"), /再按一次 START 删除 Pixel Test/);
  await p.keyboard.press("Enter");
  await toastSays(p, /已删除字体 Pixel Test/);
  await p.waitForFunction(() => document.getElementById("rd-flow").style.fontFamily === "");
  assert.deepEqual(await fontRowTexts(p), ["默认（系统字体）", "导入字体…"]);
  await p.waitForFunction((n) => document.getElementById("rd-foot").textContent.split("/")[1] === n, total, { timeout: 10000 });
  assert.equal(await pos(p), here);
  assert.ok(await posShown(p));
  /* the choice survives a reload */
  await p.setInputFiles("#rd-fontfile", fontFile("Pixel Test.ttf", { advance: 900 }));
  await toastSays(p, /已导入字体 Pixel Test/);
  await p.waitForFunction(() => /lprd-/.test(document.getElementById("rd-flow").style.fontFamily));
  await p.waitForTimeout(900);
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("#home .app", { hasText: "阅读器" }).click();
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 2, null, { timeout: 10000 });
  await openRow(p, 1);
  await p.waitForFunction(() => /lprd-/.test(document.getElementById("rd-flow").style.fontFamily), null, { timeout: 10000 });
  assert.ok(await p.evaluate(() => [...document.fonts].some((f) => /lprd-/.test(f.family) && f.status === "loaded")));
  assert.equal(await pos(p), here);
  assert.deepEqual(errors, []);
});

test("reader: the three layouts keep the place", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t);
  await aliceAhead(p);
  const here = await pos(p);
  const lh = () => p.evaluate(() => parseFloat(getComputedStyle(document.getElementById("rd-flow")).lineHeight));
  const seen = [await lh()];
  await p.keyboard.press("Enter");
  assert.match(await p.textContent("#rd-sheet .lcd-menu li:nth-child(5) small"), /适中/);
  for (const want of ["宽松", "紧凑", "适中"]) {
    await menuRow(p, "版式").click();
    assert.match(await menuRow(p, "版式").locator("small").textContent(), new RegExp(want));
    await p.waitForTimeout(200);
    assert.equal(await pos(p), here, want);
    assert.ok(await posShown(p), want);
    seen.push(await lh());
  }
  assert.equal(new Set(seen.slice(0, 3)).size, 3, "three line heights: " + seen);
  assert.equal(seen[3], seen[0]);
  assert.ok(!/padding/.test((await p.getAttribute("#rd-page", "style")) || ""), "适中 has no inline padding");
  await menuRow(p, "版式").click();   /* 宽松 again: padding is set */
  assert.match((await p.getAttribute("#rd-page", "style")) || "", /padding/);
  assert.deepEqual(errors, []);
});

/* Full refresh, checked by phase order only. The runtime is loaded with ?debug: the reader logs "invert", "paper", "page"
   (and "ignored" for a turn during a refresh) on LOPDA_DEBUG.flash, and with LOPDA_DEBUG.flashHold set each phase waits
   for LOPDA_DEBUG.flashStep(). Nothing here measures a duration. */
const flashLog = (p) => p.evaluate(() => (window.LOPDA_DEBUG.flash || []).slice());
const flashClear = (p) => p.evaluate(() => { window.LOPDA_DEBUG.flash = []; });
const flashWait = (p, n) => p.waitForFunction((n) => (window.LOPDA_DEBUG.flash || []).length >= n, n);
const flashHold = (p) => p.evaluate(() => { window.LOPDA_DEBUG.flashHold = true; });
const flashStep = async (p) => {
  await p.waitForFunction(() => typeof window.LOPDA_DEBUG.flashStep === "function");
  await p.evaluate(() => window.LOPDA_DEBUG.flashStep());
};
const isNeg = (p) => p.evaluate(() => document.getElementById("screen").classList.contains("rd-neg"));
const flashHidden = (p) => p.evaluate(() => document.getElementById("rd-flash").hidden);
/* run an action that must change the page whole: exactly invert, paper, page, in that order, and nothing after */
const wholeRefresh = async (p, act, what) => {
  await flashClear(p);
  await act();
  await flashWait(p, 1);
  assert.deepEqual(await flashLog(p), ["invert"], what);
  await flashStep(p); await flashWait(p, 2);
  await flashStep(p); await flashWait(p, 3);
  await p.waitForTimeout(150);
  assert.deepEqual(await flashLog(p), ["invert", "paper", "page"], what);
  assert.ok(await flashHidden(p) && !(await isNeg(p)), what + ": the screen is back");
};
/* e-ink and 全刷 on, from the book's menu (both are settings of the reader, so a second book may have them already) */
const einkFlashOn = async (p) => {
  await p.keyboard.press("Enter");
  if (!(await menuRow(p, "全刷").count())) await menuRow(p, "e-ink").click();
  if (!/每 10 页/.test(await menuRow(p, "全刷").locator("small").textContent())) await menuRow(p, "全刷").click();
  assert.match(await menuRow(p, "全刷").locator("small").textContent(), /每 10 页/);
  await p.keyboard.press("z"); await p.waitForSelector("#rd-sheet", { state: "hidden" });
};
/* the middle of the widest line box a piece of inline text covers (never the middle of its bounding box) */
const textSpot = (p, sel, text) => p.evaluate(({ sel, text }) => {
  const e = [...document.querySelectorAll(sel)].find((x) => x.textContent.includes(text));
  const rs = [...e.getClientRects()].filter((r) => r.width > 0);
  const r = rs.reduce((a, b) => (b.width > a.width ? b : a));
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, { sel, text });

test("reader: e-ink full refresh every 10 pages; the option shows only in e-ink mode", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await readerPage(t, { query: "?debug" });
  await openRow(p, 2);
  await p.waitForFunction(() => /Lewis Carroll/.test(document.getElementById("rd-flow").textContent));
  await p.keyboard.press("Enter");
  assert.equal(await menuRow(p, "全刷").count(), 0, "not without e-ink");
  await menuRow(p, "e-ink").click();
  assert.match(await menuRow(p, "全刷").locator("small").textContent(), /关/);
  await menuRow(p, "全刷").click();
  assert.match(await menuRow(p, "全刷").locator("small").textContent(), /每 10 页/);
  await p.keyboard.press("z"); await p.waitForSelector("#rd-sheet", { state: "hidden" });
  await flashHold(p);
  await flashClear(p);
  const turn = async () => {
    const was = await pos(p);
    await p.keyboard.press("ArrowRight");
    await p.waitForFunction((was) => document.getElementById("v-reader").getAttribute("data-pos") !== was, was);
  };
  for (let i = 0; i < 8; i++) await turn();
  assert.deepEqual(await flashLog(p), [], "eight turns: no full refresh");
  /* the ninth turn is page ten: the old page in negative, then paper, then the new page; a turn in between is ignored */
  const eighth = await pos(p), eighthFoot = (await foot(p)).split("/")[0];
  await p.keyboard.press("ArrowRight");
  await flashWait(p, 1);
  assert.deepEqual(await flashLog(p), ["invert"]);
  assert.equal(await pos(p), eighth, "the old page stays, in negative");
  assert.ok(await isNeg(p));
  await p.keyboard.press("ArrowRight");
  await flashWait(p, 2);
  assert.deepEqual(await flashLog(p), ["invert", "ignored"]);
  assert.equal(await pos(p), eighth);
  await flashStep(p); await flashWait(p, 3);
  assert.deepEqual(await flashLog(p), ["invert", "ignored", "paper"]);
  await flashStep(p); await flashWait(p, 4);
  assert.deepEqual(await flashLog(p), ["invert", "ignored", "paper", "page"]);
  assert.ok(await flashHidden(p));
  assert.ok(!(await isNeg(p)));
  const ninth = await pos(p);
  assert.notEqual(ninth, eighth, "one page on");
  assert.equal(+(await foot(p)).split("/")[0], +eighthFoot + 1, "advanced exactly one page");
  /* the contents jump flashes too */
  await wholeRefresh(p, async () => {
    await p.keyboard.press("Enter");
    await menuRow(p, "目录").click();
    await p.click("#rd-sheet .lcd-menu li:nth-child(3)");
  }, "contents");
  /* e-ink off: the option goes */
  await p.keyboard.press("Enter");
  await menuRow(p, "e-ink").click();
  assert.equal(await menuRow(p, "全刷").count(), 0);
  assert.deepEqual(errors, []);
});

test("reader: a notes-list jump, a link and B back from it are full refreshes", { skip, timeout: 90000 }, async (t) => {
  const { makeEpub } = await import("./book-fixtures.mjs");
  const { p, errors } = await readerPage(t, { query: "?debug" });
  /* a quote in Alice (as in the quote test), then e-ink + 全刷, turn away, jump back from the notes list */
  await openRow(p, 2);
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /Rabbit-Hole/.test(document.getElementById("rd-foot").textContent));
  await p.keyboard.press("Shift");
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Shift");
  await p.keyboard.press("Enter"); await p.keyboard.press("x");
  await p.waitForSelector("#rd-thought");
  await p.fill("#rd-thought", "心得。");
  await p.click("#rd-def .sk-a");
  await p.waitForFunction(() => /心得已存进记事本/.test(document.getElementById("toast").textContent));
  await einkFlashOn(p);
  await flashHold(p);
  const quoted = await pos(p);
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
  await p.waitForFunction((q) => document.getElementById("v-reader").getAttribute("data-pos") !== q, quoted);
  await wholeRefresh(p, async () => {
    await p.keyboard.press("Enter");
    await menuRow(p, "笔记").click();
    await p.click("#rd-sheet .rd-notes li");
  }, "notes list");
  assert.equal((await pos(p)).split(":")[0], quoted.split(":")[0], "back in the quote's chapter");
  assert.equal(await p.locator("#rd-flow u.hl").count() > 0, true, "the quote is on the page");

  /* a link in an EPUB, and B back */
  const filler = Array.from({ length: 30 }, (_, i) => `<p>Filler line ${i} to make the chapter run over several pages.</p>`).join("");
  const epub = makeEpub({ title: "Link Book", lang: "en", chapters: [
    { title: "One", html: '<h1>One</h1><p>See <a href="ch2.xhtml#far">the far place</a>.</p>' + filler },
    { title: "Two", html: '<h1>Two</h1>' + filler + '<p id="far">The far place is here.</p>' }] });
  await p.keyboard.press("z");                                  /* B: back to the shelf */
  await importBook(p, { name: "links.epub", mimeType: "application/epub+zip", buffer: Buffer.from(epub) });
  await openRow(p, 1);
  await p.waitForFunction(() => /the far place/.test(document.getElementById("rd-flow").textContent));
  await einkFlashOn(p);
  await flashHold(p);
  const before = await pos(p);
  const spot = await textSpot(p, "#rd-flow a.ln", "the far place");
  await wholeRefresh(p, () => p.touchscreen.tap(spot.x, spot.y), "link");
  assert.match(await p.textContent("#rd-foot"), /按 B 回到原处/);
  assert.notEqual(await pos(p), before);
  await wholeRefresh(p, () => p.keyboard.press("z"), "B back from the link");
  assert.equal(await pos(p), before);
  assert.deepEqual(errors, []);
});

test("reader: importing a font shows a busy hint, ignores a second import meanwhile, and clears it on success and on failure", { skip, timeout: 90000 }, async (t) => {
  const { fontFile } = await import("./font-fixture.mjs");
  /* FontFace.load waits at a gate the test opens; clicks on the hidden file input are counted */
  const { p, errors } = await readerPage(t, { init: () => {
    let open; window.__gate = null;
    window.__closeGate = () => { window.__gate = new Promise((r) => { open = r; }); };
    window.__openGate = () => { if (open) open(); window.__gate = null; };
    const load = FontFace.prototype.load;
    FontFace.prototype.load = function () { const g = window.__gate; return g ? g.then(() => load.call(this)) : load.call(this); };
    window.__clicks = 0;
    document.addEventListener("click", (e) => { if (e.target && e.target.id === "rd-fontfile") window.__clicks++; }, true);
  } });
  await openRow(p, 2);
  await p.waitForFunction(() => /Lewis Carroll/.test(document.getElementById("rd-flow").textContent));
  await p.keyboard.press("Enter");
  await menuRow(p, "字体").click();
  const hint = () => p.textContent("#rd-sheet ul.rd-fonts ~ p.hint");
  const normal = await hint();
  assert.doesNotMatch(normal, /导入中/);
  await p.evaluate(() => window.__closeGate());
  await p.setInputFiles("#rd-fontfile", fontFile("Gate Test.ttf", { advance: 900 }));
  await p.waitForFunction(() => /导入中/.test(document.querySelector("#rd-sheet p.hint").textContent));
  assert.match(await hint(), /导入中：Gate Test/);
  /* busy: a tap on the row and A do nothing */
  await p.locator("#rd-sheet ul.rd-fonts li", { hasText: "导入字体…" }).click();
  await p.keyboard.press("x");
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => window.__clicks), 0, "no file dialog while busy");
  assert.match(await hint(), /导入中/, "still busy");
  await p.evaluate(() => window.__openGate());
  await toastSays(p, /已导入字体 Gate Test/);
  assert.equal(await hint(), normal, "back to the explanation");
  /* a failed import clears it too (the gate is open) */
  await p.setInputFiles("#rd-fontfile", { name: "bad.ttf", mimeType: "font/ttf", buffer: Buffer.from("this is only text, not a font") });
  await toastSays(p, /^读不出这个字体/);
  assert.doesNotMatch(await hint(), /导入中/);
  /* and the row works again: A asks for a file */
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("x");
  assert.equal(await p.evaluate(() => window.__clicks), 1, "A opens the file dialog again");
  assert.deepEqual(errors, []);
});

/* ---------- sound: runtime/chip.js rendered offline, and the music's lifecycle in the runtime ---------- */

/* render with the chip into an OfflineAudioContext inside the page; returns peak, rms and the time of the last sound */
async function chipPage(t) {
  const { p, errors } = await page(t);
  await p.setContent("<!doctype html><html><body></body></html>");
  await p.addScriptTag({ content: await readFile(join(ROOT, "runtime/chip.js"), "utf8") });
  await p.addScriptTag({ content: await readFile(join(ROOT, "registry/apps/paper-tower/src/music.js"), "utf8") });
  await p.evaluate(() => {
    window.render = async (seconds, fn, gain = 1) => {
      const sr = 22050, oc = new OfflineAudioContext(1, Math.ceil(sr * seconds), sr);
      const out = oc.createGain(); out.gain.value = gain; out.connect(oc.destination);
      const chip = LopdaChip.create(oc, out, { offline: true, trace: true });
      fn(chip);
      const d = (await oc.startRendering()).getChannelData(0);
      let peak = 0, sum = 0, last = -1;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; if (a > 1e-4) last = i; }
      const at = (from, to) => { let m = 0; for (let i = Math.floor(from * sr); i < Math.min(d.length, to * sr); i++) m = Math.max(m, Math.abs(d[i])); return m; };
      return { peak, rms: Math.sqrt(sum / d.length), last: last / sr, chip, at };
    };
    window.song = (s, loop = false, until = 1e9) => (chip) => { const r = LopdaChip.parse(s); chip.play(r.song, { loop, at: 0 }); chip.pump(until); };
  });
  return { p, errors };
}

test("chip: every channel sounds, and a song lasts exactly as long as its bpm says", { skip }, async (t) => {
  const { p, errors } = await chipPage(t);
  const r = await p.evaluate(async () => {
    const out = {};
    for (const ch of ["p1", "p2", "tri"]) out[ch] = (await render(3, song({ bpm: 120, [ch]: "c d e f" }))).last;
    out.noise = (await render(3, song({ bpm: 120, noise: "x x x X" }))).last;
    out.slow = (await render(5, song({ bpm: 60, p1: "c d e f" }))).last;
    out.peak = (await render(3, song({ bpm: 120, p1: "c d e f" }))).peak;
    return out;
  });
  /* four quarter notes: 2 s at 120 bpm, 4 s at 60; the last note's few-ms edge ends right on the beat */
  for (const ch of ["p1", "p2", "tri"]) assert.ok(Math.abs(r[ch] - 2) < 0.01, ch + " ends at " + r[ch]);
  assert.ok(r.noise > 1.5 && r.noise < 2, "noise: the long hit on beat 4 rings, then stops: " + r.noise);
  assert.ok(Math.abs(r.slow - 4) < 0.01, "60 bpm ends at " + r.slow);
  assert.ok(r.peak > 0.02, "audible: " + r.peak);
  assert.deepEqual(errors, []);
});

test("chip: a looping song comes round again; music sits at about half a sound effect; volume 0 is silence", { skip }, async (t) => {
  const { p, errors } = await chipPage(t);
  const r = await p.evaluate(async () => {
    const loop = await render(5, song({ bpm: 120, p1: "c r r r" }, true, 5));
    const tune = await render(30, song(PT.MUSIC.title));
    const fx = await render(1, (c) => c.sfx(LopdaChip.sfxParams({ ms: 400 })));
    const mute = await render(30, song(PT.MUSIC.title), 0);
    const muteFx = await render(1, (c) => c.sfx(LopdaChip.sfxParams({ ms: 400 })), 0);
    return { loop: [loop.at(0, 0.5), loop.at(0.6, 1.9), loop.at(2, 2.5), loop.at(4, 4.5)], tuneEnd: tune.last,
      ratio: tune.rms / fx.rms, mute: mute.peak, muteFx: muteFx.peak };
  });
  assert.ok(r.loop[0] > 0.02 && r.loop[1] === 0 && r.loop[2] > 0.02 && r.loop[3] > 0.02, "c at 0 s, 2 s and 4 s: " + r.loop);
  assert.ok(Math.abs(r.tuneEnd - 30) < 0.05, "the paper tower's title tune is 30 s: " + r.tuneEnd);
  assert.ok(r.ratio > 0.3 && r.ratio < 0.65, "the whole title tune against one default effect, by rms: " + r.ratio);
  assert.equal(r.mute, 0); assert.equal(r.muteFx, 0);
  assert.deepEqual(errors, []);
});

test("chip: four music channels at most, two effects at most (a third cuts off the oldest)", { skip }, async (t) => {
  const { p, errors } = await chipPage(t);
  const r = await p.evaluate(async () => {
    const full = await render(4, song({ bpm: 120, p1: "l16 [c d e f]8", p2: "l8 [g a]8", tri: "o2 c1 c1", noise: "l16 [x]32" }));
    const counts = []; for (let s = 0; s < 4; s += 0.01) counts.push(full.chip.voices(s).music);
    const tone = { wave: "square", from: 440, ms: 600, attack: 0, decay: 0, vol: 1 };
    const one = await render(1, (c) => c.sfx(LopdaChip.sfxParams(tone)));
    const three = await render(1, (c) => { c.sfx(LopdaChip.sfxParams(tone)); c.sfx(LopdaChip.sfxParams(tone)); c.sfx(LopdaChip.sfxParams(tone)); });
    return { max: Math.max(...counts), atStart: full.chip.voices(0.001).music, fx: three.chip.voices(0.1).sfx,
      ratio: three.at(0.1, 0.5) / one.at(0.1, 0.5) };
  });
  assert.equal(r.max, 4); assert.equal(r.atStart, 4);
  assert.equal(r.fx, 2);
  /* three identical tones in step: with two voices the wave is twice as high, not three times */
  assert.ok(Math.abs(r.ratio - 2) < 0.05, "ratio " + r.ratio);
  assert.deepEqual(errors, []);
});

/* The named sounds changed on purpose in runtime 1.8.3 (softer on a phone speaker, decisions.md section 84); until then this
   test compared them with core.js's table from before 0.11.0, which git keeps. What it still guards is the volume path: at
   the default volume the runtime's own sounds render exactly as chip.js's table through one gain of 0.11, sample for sample
   up to float rounding (since 0.12.0 they go through two gains, 0.44 x 0.25, where there was one of 0.11). */
test("chip: the named sounds render at the level they always had", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  /* every AudioContext the runtime makes is an OfflineAudioContext we can render; Math.random is seeded per sound */
  await p.addInitScript(() => {
    window.AudioContext = function () { const oc = new OfflineAudioContext(1, 44100, 44100); oc.resume = () => Promise.resolve(); window.lastCtx = oc; return oc; };
    window.seed = (s) => { Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; };
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.sfx);
  const same = await p.evaluate(async () => {
    const out = {};
    const same = (a, b) => { let peak = 0, diff = 0; for (let i = 0; i < a.length; i++) { peak = Math.max(peak, Math.abs(a[i])); diff = Math.max(diff, Math.abs(a[i] - b[i])); } return peak > 0 && diff < 1e-6; };
    for (const name of ["tap", "home", "shutter", "ok", "err", "modem", "tick", "move", "hit", "miss", "coin", "win", "lose"]) {
      LP.SND.ctx = null; LP.SND.vol = 2;
      seed(7); LP.sfx(name);
      const now = (await lastCtx.startRendering()).getChannelData(0);
      const oc = new OfflineAudioContext(1, 44100, 44100), g = oc.createGain(); g.gain.value = 0.11; g.connect(oc.destination);
      seed(7); LopdaChip.named(oc, g, name);
      const before = (await oc.startRendering()).getChannelData(0);
      out[name] = same(now, before);
    }
    return out;
  });
  for (const [name, ok] of Object.entries(same)) assert.ok(ok, name);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* what the chip's host reports when nothing sounds and nothing waits */
const QUIET = { playing: false, waiting: false, paused: false, ambience: null, level: 0, ambienceWaiting: false };

/* run an app in the runtime the way the store does, from its HTML */
async function runInRuntime(p, id, html, extra = {}) {
  await p.evaluate(({ id, html, extra }) => LP.runApp(Object.assign({ id, name: id, version: "t", spec: "lopda/1", buttons: true, permissions: [], html }, extra)), { id, html, extra });
}

test("music: starts on the first key, stops on HOME and when another app starts, waits through the sound switch", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  /* Playwright's evaluate counts as a user gesture; this page should look as if nobody has touched it yet */
  await p.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false, isActive: false } }));
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  const state = () => p.evaluate(() => LP.chip.state());
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (fn(await state())) return; await p.waitForTimeout(50); } assert.fail("timed out waiting for " + what); };
  const tower = await readFile(join(ROOT, "registry/apps/paper-tower/index.html"), "utf8");
  await runInRuntime(p, "paper-tower", tower);
  /* the title asks for the tune at once; nobody has touched anything yet, so it waits */
  await until((s) => s.waiting, "the tune to be held");
  assert.equal((await state()).playing, false);
  await p.keyboard.press("x");
  await until((s) => s.playing && !s.waiting, "the tune to start on the first key");
  assert.equal(await p.evaluate(() => LP.SND.ctx.state), "running");
  await p.click("#home-key");
  assert.deepEqual(await state(), QUIET);
  /* again, then switch straight to another app */
  await runInRuntime(p, "paper-tower", tower);
  await until((s) => s.playing, "the tune to start again (audio is unlocked now)");
  await runInRuntime(p, "quiet", "<!doctype html><html><body>quiet</body></html>");
  assert.deepEqual(await state(), QUIET);
  /* at volume 0 (off) the song keeps going, silently */
  await p.evaluate(() => { LP.SND.vol = 0; });
  await runInRuntime(p, "paper-tower", tower);
  await until((s) => s.playing, "the tune under the sound switch");
  assert.equal(await p.evaluate(() => LP.SND.gain.gain.value), 0);
  await p.click("#home-key");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sound: a context the phone stopped is woken or replaced on the next touch, and the song goes on from where it was", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  /* a tune that loops and keys that do nothing else: a real game would answer them (paper-tower's x starts the climb,
     which has had no music since 2.2.0, so the song stopped under the test whenever the title was ready in time) */
  await runInRuntime(p, "tune", '<!doctype html><html><body><script>PAD.music.play({ bpm: 120, p1: "o4 l4 c e g e c e g >c" }, { loop: true });</script></body></html>');
  await p.keyboard.press("x");
  await p.waitForFunction(() => LP.chip.state().playing && LP.chip.beat() > 2);
  /* a check found it dead (its clock stood still): the next key replaces it, inside the key press */
  const before = await p.evaluate(() => { window.oldCtx = LP.SND.ctx; LP.SND.stale = true; return LP.chip.beat(); });
  await p.keyboard.press("ArrowUp");
  assert.equal(await p.evaluate(() => LP.SND.ctx !== window.oldCtx && window.oldCtx.state === "closed"), true, "a new context");
  assert.equal(await p.evaluate(() => LP.chip.state().playing), true);
  const after = await p.evaluate(() => LP.chip.beat());
  assert.ok(after >= before - 0.5 && after < before + 2, "the song went on from beat " + before + ", not from the start (" + after + ")");
  /* stuck: it will not resume (as after a podcast hands the audio back). The touch tries, the check marks it, the next one replaces it */
  await p.evaluate(async () => { await LP.SND.ctx.suspend(); LP.SND.ctx.resume = () => Promise.resolve(); window.oldCtx = LP.SND.ctx; });
  await p.keyboard.press("ArrowDown");
  await p.waitForFunction(() => LP.SND.stale === true, null, { timeout: 2000 });
  await p.keyboard.press("ArrowDown");
  assert.equal(await p.evaluate(() => LP.SND.ctx !== window.oldCtx && LP.chip.state().playing), true);
  await p.waitForFunction(() => LP.SND.ctx.state === "running");
  /* a merely suspended one is just woken: same context */
  await p.evaluate(async () => { await LP.SND.ctx.suspend(); window.oldCtx = LP.SND.ctx; });
  await p.keyboard.press("ArrowUp");
  await p.waitForFunction(() => LP.SND.ctx.state === "running");
  assert.equal(await p.evaluate(() => LP.SND.ctx === window.oldCtx), true);
  await p.click("#home-key");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sound: one volume with five steps; an old 'sound off' setting becomes volume 0", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(() => LP.put(LP.S.refs.settings, { sound: false, volume: 2, lang: "zh" }));
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db && LP.SND.vol === 0);
  await p.evaluate(() => LP.builtins.find((b) => b.id === "settings").open());
  assert.equal(await p.textContent("#set-vol"), "关");
  assert.equal(await p.isDisabled("#set-vol-down"), true);
  for (let i = 0; i < 4; i++) await p.click("#set-vol-up");
  assert.equal(await p.textContent("#set-vol"), "▮▮▮▮");
  assert.equal(await p.isDisabled("#set-vol-up"), true);
  assert.ok(Math.abs(await p.evaluate(() => LP.SND.gain.gain.value) - 0.6) < 1e-6, "step 4 is the loudest");
  const saved = await p.evaluate(() => LP.S.refs.settings.get().then((s) => s.data()));
  assert.equal(saved.volume, 4); assert.equal(saved.sound, true);
  assert.equal(await p.$("#set-sound"), null);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("settings: thirteen 44 px rows fit 331x359 down to 传感器与权限; the share QR and about page open and go back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 } });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(() => LP.builtins.find((b) => b.id === "settings").open());
  await p.waitForSelector("#v-settings:not([hidden])");
  const menu = await p.evaluate(() => {
    /* the smallest LCD is 331x359; measure the view at that size, not the phone case around it */
    const v = document.getElementById("v-settings");
    v.style.width = "331px"; v.style.height = "359px"; v.style.flex = "none";
    const box = v.getBoundingClientRect();
    const rows = [...v.querySelectorAll(".set-menu > .set-row, .set-menu > .set-open")];
    return { rows: rows.map((r) => { const b = r.getBoundingClientRect(); return { top: b.top - box.top, bottom: b.bottom - box.top, h: b.height }; }),
      scroll: v.scrollWidth, client: v.clientWidth };
  });
  assert.equal(menu.rows.length, 13);
  assert.ok(menu.rows.every((r) => r.h >= 44), JSON.stringify(menu.rows));
  assert.ok(menu.scroll <= menu.client + 1, "no sideways scroll at 331");
  /* 静音时外放 is the third (decisions.md section 114; 系统声音 before it, section 41): the first screen fits down to
     传感器与权限, and AI 线路 shows its top edge, one short scroll away on the smallest screen */
  assert.ok(menu.rows[5].bottom <= 359 + 1, "the menu fits down to 传感器与权限; only the rows after it scroll: " + JSON.stringify(menu.rows));
  assert.ok(menu.rows[6].top < 359, "AI 线路 starts on the first screen: " + JSON.stringify(menu.rows));
  await p.evaluate(() => { document.getElementById("v-settings").scrollTop = 9999; });
  assert.ok(await p.evaluate(() => {
    const v = document.getElementById("v-settings"), last = document.querySelector("#set-about-open").getBoundingClientRect(), b = v.getBoundingClientRect();
    return last.top >= b.top - 1 && last.bottom <= b.bottom + 1;
  }), "关于 scrolls into view");
  /* share: the QR is (n + 8) * 4 pixels square, and the address is shown without https:// or a trailing slash */
  await p.click("#set-share-open");
  await p.waitForSelector("#v-set-share:not([hidden])");
  const qr = await p.evaluate(() => {
    const c = document.getElementById("set-share-qr");
    return { w: c.width, h: c.height, n: window.LopdaQR.matrix("https://nowheremanx.github.io/lopda/").n };
  });
  assert.equal(qr.n, 29);
  assert.deepEqual([qr.w, qr.h], [(qr.n + 8) * 4, (qr.n + 8) * 4]);
  assert.ok(await p.evaluate(() => {
    const c = document.getElementById("set-share-qr"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let ink = 0, paper = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i] === 31 && d[i + 1] === 42 && d[i + 2] === 20) ink++; else if (d[i] === 163 && d[i + 1] === 173 && d[i + 2] === 126) paper++; }
    return ink > 0 && paper > 0;
  }), "the QR is drawn in ink on paper");
  assert.equal(await p.textContent("#set-share-url"), "nowheremanx.github.io/lopda");
  await p.click("#set-share-back");
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  /* about, then back to the menu */
  await p.click("#set-about-open");
  await p.waitForSelector("#v-set-about:not([hidden])");
  assert.equal(await p.textContent("#set-version"), "Lo-PDA " + (await p.evaluate(() => LP.RUNTIME_VERSION)) + " · 规范 lopda/1");
  assert.match(await p.textContent("#v-set-about"), /什么是 PDA[\s\S]*这台 Lo-PDA/);
  await p.click("#set-about-back");
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* a controller the Gamepad API can see; the init script runs before gamepad.js reads navigator.getGamepads */
function fakePadScript() {
  const gp = { index: 0, id: "Fake Pad", mapping: "standard", connected: true,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
  let present = false;
  window.__pad = gp;
  navigator.getGamepads = () => (present ? [gp] : []);
  window.__padPress = (i, down) => { gp.buttons[i].pressed = !!down; gp.buttons[i].value = down ? 1 : 0; };
  window.__padConnect = () => {
    present = true;
    let ev;
    try { ev = new GamepadEvent("gamepadconnected", { gamepad: gp }); }
    catch (e) { ev = new Event("gamepadconnected"); ev.gamepad = gp; }
    window.dispatchEvent(ev);
  };
}

test("gamepad: the press that connects a pad binds on Settings -> 手柄, and Shift is not a key", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 } });
  await p.addInitScript(fakePadScript);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(() => LP.builtins.find((b) => b.id === "settings").open());
  await p.waitForSelector("#v-settings:not([hidden])");
  await p.click("#set-pad-open");
  await p.waitForSelector("#v-set-pad:not([hidden])");
  assert.match(await p.textContent("#set-pad-who"), /没看到手柄/);
  await p.evaluate(() => [...document.querySelectorAll(".set-pad-row")].find((b) => b.dataset.k === "a").click());
  /* the first press is what exposes the pad to the page; it should bind, not become the ignored baseline */
  await p.evaluate(() => { window.__padPress(0, true); window.__padConnect(); });
  const doc = () => p.evaluate(() => LP.S.db.doc("data/users/local/gamepad").get().then((s) => (s.exists ? s.data() : null)));
  const waitDoc = async (check, what) => {
    for (let i = 0; i < 40; i++) {
      const d = await doc();
      if (d && check(d)) return d;
      await p.waitForTimeout(50);
    }
    assert.fail(what + ": " + JSON.stringify(await doc()));
  };
  const bound = await waitDoc((d) => d.maps && d.maps["Fake Pad"] && d.maps["Fake Pad"].a && d.maps["Fake Pad"].a[0] === "b0", "the first press bound A");
  assert.deepEqual(bound.maps["Fake Pad"].a, ["b0"]);
  /* Shift is a modifier, not a key to bind */
  await p.evaluate(() => [...document.querySelectorAll(".set-pad-row")].find((b) => b.dataset.k === "b").click());
  await p.keyboard.press("Shift");
  await p.waitForTimeout(100);
  assert.equal((await doc()).keys.Shift, undefined, "Shift is not captured");
  /* Shift+W binds the physical W, not Shift */
  await p.evaluate(() => [...document.querySelectorAll(".set-pad-row")].find((b) => b.dataset.k === "up").click());
  await p.keyboard.down("Shift"); await p.keyboard.press("w"); await p.keyboard.up("Shift");
  await waitDoc((d) => d.keys && d.keys.KeyW === "up", "Shift+W bound the physical W");
  assert.equal((await doc()).keys.Shift, undefined);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("gamepad: a pad presses the chin keys, typing holds it out, and a blur keeps a held key", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.addInitScript(fakePadScript);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(() => LP.builtins.find((b) => b.id === "dict").open());
  await p.waitForSelector("#v-dict:not([hidden])");
  await p.evaluate(() => window.__padConnect());
  await p.waitForTimeout(80);
  await p.evaluate(() => {
    window.__calls = [];
    const orig = LP.setButton;
    LP.setButton = function (b, d, s) { window.__calls.push(b + (d ? "+" : "-") + (s ? ":" + s : "")); return orig(b, d, s); };
  });
  const lit = () => p.evaluate(() => document.querySelector('.gamepad [data-b="a"]').classList.contains("on"));
  await p.evaluate(() => window.__padPress(0, true));
  await p.waitForFunction(() => document.querySelector('.gamepad [data-b="a"]').classList.contains("on"));
  assert.deepEqual(await p.evaluate(() => window.__calls.slice()), ["a+:pad"]);
  /* a window blur must not release and re-press a controller that is still held */
  await p.evaluate(() => { window.__calls = []; window.dispatchEvent(new Event("blur")); });
  await p.waitForTimeout(80);
  assert.deepEqual(await p.evaluate(() => window.__calls.slice()), []);
  assert.equal(await lit(), true);
  /* the soft keyboard hides the chin pad; the controller must be quiet meanwhile */
  await p.evaluate(() => {
    const i = document.createElement("input"); i.id = "pad-probe"; document.body.appendChild(i); i.focus();
  });
  /* the runtime's own focusin fit runs a moment later and would clear a class we add too early */
  await p.waitForTimeout(120);
  await p.evaluate(() => document.documentElement.classList.add("kb"));
  await p.evaluate(() => window.__padPress(0, false));
  await p.evaluate(() => window.__padPress(0, true));
  await p.waitForTimeout(80);
  assert.equal(await lit(), false, "typing keeps the controller out");
  await p.evaluate(() => {
    document.documentElement.classList.remove("kb");
    const i = document.getElementById("pad-probe"); if (i) i.remove();
  });
  await p.evaluate(() => window.__padPress(0, false));
  await p.waitForTimeout(40);
  /* a focused field alone (no soft keyboard) must not mute the pad: notes search, calendar add and dict search use it */
  await p.evaluate(() => {
    const i = document.createElement("input"); i.id = "pad-probe2"; document.body.appendChild(i); i.focus();
  });
  await p.waitForTimeout(120);
  await p.evaluate(() => window.__padPress(0, true));
  await p.waitForFunction(() => document.querySelector('.gamepad [data-b="a"]').classList.contains("on"));
  assert.equal(await lit(), true, "a focused field alone does not mute the controller");
  await p.evaluate(() => { window.__padPress(0, false); const i = document.getElementById("pad-probe2"); if (i) i.remove(); });
  await p.waitForTimeout(40);
  /* a thumb and a controller are different sources: releasing one must not release the other */
  await p.evaluate(() => LP.setButton("a", true, "touch"));
  await p.waitForFunction(() => document.querySelector('.gamepad [data-b="a"]').classList.contains("on"));
  await p.evaluate(() => { window.__padPress(0, true); window.__padPress(0, false); });
  await p.waitForTimeout(60);
  assert.equal(await lit(), true, "the finger still holds A");
  await p.evaluate(() => LP.setButton("a", false, "touch"));
  await p.waitForFunction(() => !document.querySelector('.gamepad [data-b="a"]').classList.contains("on"));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("settings: the darkroom key page shows no key until one exists, masks, shows and accepts another handheld's key without losing the old one", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.evaluate(() => LP.builtins.find((b) => b.id === "settings").open());
  await p.waitForSelector("#v-settings:not([hidden])");
  await p.click("#set-key-open");
  await p.waitForSelector("#v-set-key:not([hidden])");
  /* the state is painted only after the async key read; wait for that paint, not just the view */
  await p.waitForFunction(() => document.getElementById("set-key-state").textContent.length > 0);
  /* a fresh profile: no key is made just by opening the page */
  assert.equal(await p.locator("#set-key-state").innerText(), "还没有钥匙：相机第一次记下拍摄地点时自动生成。");
  const hasDoc = () => p.evaluate(() => LP.S.db.doc("data/users/local/darkroom-key").get().then((sn) => sn.exists));
  assert.equal(await hasDoc(), false, "visiting the page makes no key");

  const mine = await p.evaluate(() => LP.darkroomKey.ensure().then((b) => LopdaGeotag.keyText(b)));
  assert.match(mine, /^[0-9A-F]{4}(?:-[0-9A-F]{4}){8}$/);
  assert.equal(await hasDoc(), true);
  /* the page reads the ring when it opens: go back and in again */
  await p.click("#set-key-back");
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  await p.click("#set-key-open");
  const mask = "••••-••••-…-" + mine.slice(-4);
  await p.waitForFunction(() => /^••••-••••-…-/.test(document.getElementById("set-key-state").textContent));
  assert.equal(await p.locator("#set-key-state").innerText(), mask);
  assert.equal(await p.textContent("#set-key-show"), "显示");
  await p.click("#set-key-show");
  assert.equal(await p.textContent("#set-key-state"), mine, "Show reveals the whole key");
  assert.equal(await p.textContent("#set-key-show"), "隐藏");
  await p.click("#set-key-back");
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  await p.click("#set-key-open");
  await p.waitForFunction(() => /^••••-••••-…-/.test(document.getElementById("set-key-state").textContent));
  assert.equal(await p.textContent("#set-key-state"), mask, "leaving the page hides the key again");

  /* another handheld's key, made with the same rule */
  const other = runScript("runtime/geotag.js").LopdaGeotag.keyText(new Uint8Array(16).fill(7));
  await p.fill("#set-key-input", other);
  await p.click("#set-key-use");
  await p.waitForFunction(() => /已换用这把钥匙/.test(document.getElementById("set-key-result").textContent));
  assert.equal(await p.evaluate(() => LP.darkroomKey.ring().then((r) => r.length)), 2, "the old key is kept");
  const current = () => p.evaluate(() => LP.darkroomKey.current().then((b) => LopdaGeotag.toHex(b)));
  assert.equal(await current(), other.replace(/-/g, "").toLowerCase().slice(0, 32));
  assert.equal(await p.textContent("#set-key-state"), "••••-••••-…-" + other.slice(-4));

  /* one digit changed: refused, nothing saved */
  const bad = other.slice(0, -1) + (other.slice(-1) === "0" ? "1" : "0");
  await p.fill("#set-key-input", bad);
  await p.click("#set-key-use");
  await p.waitForFunction(() => /钥匙不对/.test(document.getElementById("set-key-result").textContent));
  assert.equal(await p.evaluate(() => LP.darkroomKey.ring().then((r) => r.length)), 2);
  assert.equal(await current(), other.replace(/-/g, "").toLowerCase().slice(0, 32));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("music: a score with a mistake is shown in the error box, with its column; custom sounds and the rate limit", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await runInRuntime(p, "bad", '<!doctype html><html><body><script>PAD.music.play({ p1: "c d q" });</script></body></html>');
  await p.waitForSelector("#run-err:not([hidden])");
  assert.equal(await p.textContent("#run-err-msg"), "乐谱有误，没有播放：p1:5: unknown command 'q'");
  assert.equal((await p.evaluate(() => LP.chip.state())).waiting, false);
  /* five plays in a row: the fifth is dropped quietly; custom sounds go through the same 20-a-second limit as named ones */
  await p.evaluate(() => { window.played = 0; const m = LP.chip.music; LP.chip.music = function (d) { const r = m.call(this, d); if (!r && d.action === "play") played++; return r; };
    window.fx = 0; const s = LP.sfxCustom; LP.sfxCustom = function (x) { fx++; return s.call(this, x); }; });
  await runInRuntime(p, "many", '<!doctype html><html><body><script>for (var i = 0; i < 5; i++) PAD.music.play({ p1: "c" }); for (i = 0; i < 25; i++) PAD.sfx({ from: 200 + i });</script></body></html>');
  await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [played, fx]), [4, 20]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("music in the dev harness: the paper tower's tune waits for a key, then plays; a reload stops it and the new run starts it again", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false, isActive: false } }));
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/paper-tower`, { waitUntil: "load" });
  await p.waitForFunction(() => /music play/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  assert.match(await p.textContent("#log"), /music play, looping \(waits for a touch or key, as on the handheld\)/);
  await p.keyboard.press("x");
  await p.waitForFunction(() => chip.state().playing);
  await p.evaluate(() => { window.stops = 0; const s = chip.stop; chip.stop = function () { stops++; return s.apply(this, arguments); }; });
  await p.click("#reload");
  await p.waitForFunction(() => (document.getElementById("log").textContent.match(/music play/g) || []).length === 2);
  assert.equal(await p.evaluate(() => stops), 1);
  assert.equal(await p.evaluate(() => chip.state().playing), true, "audio is unlocked now: the new run plays at once");
  assert.doesNotMatch(await p.textContent("#log"), /ERROR/);
  assert.deepEqual(errors, []);
});

/* ---------- ambience (PAD.ambience) and vibrato: runtime/chip.js rendered offline, and the runtime's lifecycle ---------- */

/* in the page: amb(seconds, fn) renders with the chip at 22.05 kHz; fn(chip, oc) may schedule changes with at(t, f) */
async function ambPage(t) {
  const { p, errors } = await chipPage(t);
  await p.evaluate(() => {
    const sr = 22050;
    window.SR = sr;
    window.amb = async (seconds, fn) => {
      const oc = new OfflineAudioContext(1, Math.ceil(sr * seconds), sr);
      const chip = LopdaChip.create(oc, oc.destination, { offline: true });
      const at = (time, f) => oc.suspend(time).then(() => { f(chip); chip.pump(seconds); oc.resume(); });
      fn(chip, at);
      chip.pump(seconds);
      return (await oc.startRendering()).getChannelData(0);
    };
    /* statistics of d[from s .. to s] */
    window.stats = (d, from = 0, to = d.length / sr) => {
      const a = Math.floor(from * sr), b = Math.min(d.length, Math.floor(to * sr)), n = b - a;
      let sum = 0, peak = 0, zc = 0, step = 0, low = 0, lp = 0;
      for (let i = a; i < b; i++) {
        const x = d[i]; sum += x * x; peak = Math.max(peak, Math.abs(x));
        if (i > a) { if ((x >= 0) !== (d[i - 1] >= 0)) zc++; step = Math.max(step, Math.abs(x - d[i - 1])); }
        lp += (x - lp) * 0.08; low += lp * lp;               /* a one-pole low-pass near 300 Hz */
      }
      const rms = Math.sqrt(sum / n);
      /* how much the loudness moves: the spread of 100 ms windows; and how spiky it is: 5 ms windows over 4x the rms */
      const win = (w) => { const out = []; for (let i = a; i + w <= b; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += d[k] * d[k]; out.push(Math.sqrt(s / w)); } return out; };
      const env = win(Math.round(sr * 0.1)), m = env.reduce((x, y) => x + y, 0) / env.length;
      const cv = Math.sqrt(env.reduce((x, y) => x + (y - m) ** 2, 0) / env.length) / m;
      /* crackle: 5 ms windows of the change from sample to sample (the high end) over 4x its rms, per second */
      const dd = new Float32Array(n); for (let i = a + 1; i < b; i++) dd[i - a] = d[i] - d[i - 1];
      let ds = 0; for (let i = 0; i < n; i++) ds += dd[i] * dd[i];
      const drms = Math.sqrt(ds / n), w5 = Math.round(sr * 0.005);
      let spikes = 0; for (let i = 0; i + w5 <= n; i += w5) { let s = 0; for (let k = i; k < i + w5; k++) s += dd[k] * dd[k]; if (Math.sqrt(s / w5) > 4 * drms) spikes++; }
      spikes /= n / sr;
      return { rms, peak, step, zcr: zc / (n / sr), cv, spikes, low: low / sum, env };
    };
  });
  return { p, errors };
}

test("ambience: six presets, each audible and each its own; the same every time; level 0 is silence; under the music", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await ambPage(t);
  const r = await p.evaluate(async () => {
    const out = {};
    for (const n of LopdaChip.AMBIENCES) {
      const d = await amb(24, (c) => c.ambience(n, 1));
      const s = stats(d, 2, 24);
      out[n] = { rms: s.rms, zcr: s.zcr, cv: s.cv, spikes: s.spikes, low: s.low };
      out[n].mute = stats(await amb(3, (c) => c.ambience(n, 0))).peak;
    }
    const again = await amb(3, (c) => c.ambience("rain", 1)), first = await amb(3, (c) => c.ambience("rain", 1));
    out.same = again.every((x, i) => x === first[i]);
    /* waves: count the crests of 40 seconds, from the loudness in half-second steps */
    const w = stats(await amb(42, (c) => c.ambience("waves", 1)), 2, 42).env;
    const half = []; for (let i = 0; i + 5 <= w.length; i += 5) half.push(w.slice(i, i + 5).reduce((x, y) => x + y, 0) / 5);
    const mid = (Math.max(...half) + Math.min(...half)) / 2;
    let crests = 0; for (let i = 1; i < half.length; i++) if (half[i - 1] < mid && half[i] >= mid) crests++;
    out.crests = crests;
    /* the paper tower's title tune through the same output, start to end */
    const tune = await render(30, song(PT.MUSIC.title));
    out.tune = tune.rms;
    return out;
  });
  const names = ["rain", "waves", "waterfall", "wind", "fire", "stream"];
  t.diagnostic(JSON.stringify(r));
  for (const n of names) {
    assert.ok(r[n].rms > 0.01, n + " is audible: " + r[n].rms);
    assert.equal(r[n].mute, 0, n + " at level 0");
    /* §5: under the music, with room to spare */
    assert.ok(r[n].rms < 0.7 * r.tune, `${n} (${r[n].rms}) is under the paper tower's title tune (${r.tune})`);
  }
  assert.ok(r.same, "seeded, not Math.random: two renders are the same sample for sample");
  /* every two presets differ by at least a third in at least one measure: brightness (zero crossings), movement
     (loudness spread), crackle (spikes a second) or weight (share of the energy below about 300 Hz) */
  const apart = (a, b) => Math.max(a, b) / Math.max(1e-9, Math.min(a, b));
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = r[names[i]], b = r[names[j]];
    const d = Math.max(apart(a.zcr, b.zcr), apart(a.cv, b.cv), apart(a.spikes + 0.5, b.spikes + 0.5), apart(a.low, b.low));
    assert.ok(d > 1.33, `${names[i]} and ${names[j]} are too alike: ${JSON.stringify([a, b])}`);
  }
  /* the character each was made for */
  assert.ok(r.rain.zcr > r.waterfall.zcr && r.rain.cv < 0.15, "rain: bright and even");
  assert.ok(r.waves.cv > 0.35, "waves come and go: " + r.waves.cv);
  assert.ok(r.crests >= 4 && r.crests <= 7, "a wave every 6-10 s: " + r.crests + " in 40 s");
  assert.ok(r.waterfall.cv < 0.12 && r.waterfall.low > r.rain.low, "waterfall: steady and thick");
  assert.ok(r.wind.cv > 0.15, "wind: gusts");
  assert.ok(r.fire.spikes > 3 * (r.rain.spikes + 0.5) && r.fire.spikes > 2, "fire: crackles " + r.fire.spikes);
  assert.ok(r.stream.zcr > r.wind.zcr && r.stream.low < r.waterfall.low, "stream: light and high");
  assert.deepEqual(errors, []);
});

test("ambience: a new preset or level fades in about a second, with no gap and no jump; null fades out", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await ambPage(t);
  const r = await p.evaluate(async () => {
    const steady = {};
    for (const [n, l] of [["rain", 0.6], ["waves", 0.8], ["rain", 0.9], ["fire", 0.7], ["wind", 0.5]]) steady[n + l] = stats(await amb(24, (c) => c.ambience(n, l)), 1.5, 24);
    const max = (...ks) => ({ peak: Math.max(...ks.map((k) => steady[k].peak)), step: Math.max(...ks.map((k) => steady[k].step)), rms: Math.min(...ks.map((k) => steady[k].rms)) });
    const out = {};
    /* rain, then waves at 3 s */
    let d = await amb(6, (c, at) => { c.ambience("rain", 0.6); at(3, (c) => c.ambience("waves", 0.8)); });
    out.cross = { during: stats(d, 3, 4.1), ref: max("rain0.6", "waves0.8"), dips: [] };
    for (let s = 3; s < 3.8; s += 0.02) out.cross.dips.push(stats(d, s, s + 0.02).rms);
    out.cross.before = stats(d, 2, 3).rms;
    delete out.cross.during.env;
    /* the same preset, louder */
    d = await amb(6, (c, at) => { c.ambience("rain", 0.3); at(3, (c) => c.ambience("rain", 0.9)); });
    out.louder = { during: stats(d, 3, 4.5), ref: max("rain0.9"), early: stats(d, 3, 3.1).rms, late: stats(d, 4.2, 5).rms };
    delete out.louder.during.env;
    /* fire to wind, and away */
    d = await amb(7, (c, at) => { c.ambience("fire", 0.7); at(2.5, (c) => c.ambience("wind", 0.5)); at(4.5, (c) => c.ambience(null)); });
    out.fw = { during: stats(d, 2.5, 3.6), ref: max("fire0.7", "wind0.5") };
    delete out.fw.during.env;
    out.fading = stats(d, 4.6, 5.2).rms; out.after = stats(d, 5.6, 7).peak;
    return out;
  });
  t.diagnostic(JSON.stringify({ cross: [r.cross.during.peak, r.cross.ref], louder: [r.louder.during.peak, r.louder.ref], fw: [r.fw.during.peak, r.fw.ref] }));
  for (const k of ["cross", "louder", "fw"]) {
    assert.ok(r[k].during.peak <= 1.2 * r[k].ref.peak, `${k}: peak ${r[k].during.peak} against ${r[k].ref.peak} when steady`);
    assert.ok(r[k].during.step <= 1.2 * r[k].ref.step, `${k}: the biggest step between samples ${r[k].during.step} against ${r[k].ref.step}`);
  }
  /* no gap: the crossfade never drops far below what was playing */
  assert.ok(Math.min(...r.cross.dips) > 0.3 * r.cross.before, "no gap: " + Math.min(...r.cross.dips) + " of " + r.cross.before);
  assert.ok(r.louder.late > 2 * r.louder.early, `a level change ramps, it does not jump: ${r.louder.early} in the first 0.1 s, ${r.louder.late} after it`);
  assert.ok(r.fading > 0.01, "null fades, not cuts: " + r.fading);
  assert.equal(r.after, 0, "and then it is silent");
  assert.deepEqual(errors, []);
});

test("vibrato: the pitch wobbles by the depth, at the rate; depth 0 is the sound without it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await ambPage(t);
  const r = await p.evaluate(async () => {
    const fx = (o) => amb(1.2, (c) => c.sfx(LopdaChip.sfxParams(Object.assign({ wave: "triangle", from: 440, ms: 1000, attack: 0, decay: 0, vol: 1 }, o))));
    /* the pitch between rising zero crossings, as a list of Hz */
    const pitch = (d) => { const f = [], cross = []; for (let i = 1; i < 0.95 * SR; i++) if (d[i - 1] < 0 && d[i] >= 0) cross.push(i - d[i] / (d[i] - d[i - 1])); for (let i = 1; i < cross.length; i++) f.push(SR / (cross[i] - cross[i - 1])); return f.slice(5); };
    const plain = await fx({}), zero = await fx({ vibrato: { depth: 0, rate: 9 } }), one = await fx({ vibrato: { depth: 1, rate: 5 } });
    const fp = pitch(plain), f1 = pitch(one);
    /* rate: how often the pitch passes 440 Hz going up */
    let ups = 0; for (let i = 1; i < f1.length; i++) if (f1[i - 1] < 440 && f1[i] >= 440) ups++;
    const noiseA = await amb(0.6, (c) => c.sfx(LopdaChip.sfxParams({ wave: "noise", from: 2000, ms: 500 })));
    const noiseB = await amb(0.6, (c) => c.sfx(LopdaChip.sfxParams({ wave: "noise", from: 2000, ms: 500, vibrato: { depth: 2, rate: 10 } })));
    return { same: plain.every((x, i) => x === zero[i]), plainSpread: Math.max(...fp) / Math.min(...fp), lo: Math.min(...f1), hi: Math.max(...f1), ups,
      noiseDiffers: noiseA.some((x, i) => Math.abs(x - noiseB[i]) > 1e-3) };
  });
  assert.ok(r.same, "depth 0 renders the sound without vibrato");
  assert.ok(r.plainSpread < 1.005, "a steady pitch: " + r.plainSpread);
  /* one semitone either way: 440 / 2^(1/12) .. 440 * 2^(1/12) = 415 .. 466 Hz */
  assert.ok(r.lo > 405 && r.lo < 422 && r.hi > 458 && r.hi < 476, `pitch ${r.lo} to ${r.hi}`);
  assert.ok(r.ups >= 4 && r.ups <= 6, "5 Hz for about a second: " + r.ups);
  assert.ok(r.noiseDiffers, "the noise channel takes vibrato too");
  assert.deepEqual(errors, []);
});

test("ambience: waits for the first key, stops on HOME and another app, keeps the last call over the rate, goes on in a rebuilt context", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false, isActive: false } }));
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  const state = () => p.evaluate(() => LP.chip.state());
  const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (fn(await state())) return; await p.waitForTimeout(50); } assert.fail("timed out waiting for " + what + ": " + JSON.stringify(await state())); };
  const rainy = '<!doctype html><html><body><script>PAD.ambience("rain", 0.6);</script></body></html>';
  await runInRuntime(p, "rainy", rainy);
  await until((s) => s.ambienceWaiting, "the rain to be held");
  assert.equal((await state()).ambience, null);
  await p.keyboard.press("x");
  await until((s) => s.ambience === "rain" && !s.ambienceWaiting, "the rain to start on the first key");
  assert.equal((await state()).level, 0.6);
  assert.equal(await p.evaluate(() => LP.SND.ctx.state), "running");
  await p.click("#home-key");
  assert.deepEqual(await state(), QUIET);
  /* again (audio is unlocked now, it starts at once), then straight to another app */
  await runInRuntime(p, "rainy", rainy);
  await until((s) => s.ambience === "rain", "the rain again");
  await runInRuntime(p, "quiet", "<!doctype html><html><body>quiet</body></html>");
  assert.deepEqual(await state(), QUIET);
  /* six calls at once: four go through, the newest of the other two plays a moment later */
  await runInRuntime(p, "busy", '<!doctype html><html><body><script>[0.1, 0.2, 0.3, 0.4].forEach(function (l) { PAD.ambience("rain", l); }); PAD.ambience("wind", 0.5); PAD.ambience("fire", 0.7);</script></body></html>');
  await until((s) => s.ambience === "rain" && s.level === 0.4, "the fourth call");
  await until((s) => s.ambience === "fire" && s.level === 0.7, "the newest held call, a second later");
  /* an unknown preset goes to the error box; nothing changes */
  await runInRuntime(p, "bad", '<!doctype html><html><body><script>PAD.ambience("thunder", 1);</script></body></html>');
  await p.waitForSelector("#run-err:not([hidden])");
  assert.match(await p.textContent("#run-err-msg"), /^没有这种环境声：unknown ambience "thunder"/);
  /* a context found dead is replaced on the next key: same preset, same level, in the new context */
  await runInRuntime(p, "rainy", rainy);
  await until((s) => s.ambience === "rain", "the rain for the rebuild");
  await p.evaluate(() => { window.oldCtx = LP.SND.ctx; LP.SND.stale = true; });
  await p.keyboard.press("ArrowUp");
  assert.equal(await p.evaluate(() => LP.SND.ctx !== window.oldCtx && window.oldCtx.state === "closed"), true, "a new context");
  assert.deepEqual([(await state()).ambience, (await state()).level], ["rain", 0.6]);
  /* suspended and stuck (as after a podcast hands the audio back): the key tries, the check marks it, the next key rebuilds */
  await p.evaluate(async () => { await LP.SND.ctx.suspend(); LP.SND.ctx.resume = () => Promise.resolve(); window.oldCtx = LP.SND.ctx; });
  await p.keyboard.press("ArrowDown");
  await p.waitForFunction(() => LP.SND.stale === true, null, { timeout: 2000 });
  await p.keyboard.press("ArrowDown");
  assert.equal(await p.evaluate(() => LP.SND.ctx !== window.oldCtx), true);
  await p.waitForFunction(() => LP.SND.ctx.state === "running");
  assert.deepEqual([(await state()).ambience, (await state()).level], ["rain", 0.6]);
  /* the new context really makes the rain: something reaches the master */
  const heard = await p.evaluate(() => new Promise((res) => {
    const a = LP.SND.ctx.createAnalyser(); LP.SND.gain.connect(a); const buf = new Float32Array(a.fftSize);
    setTimeout(() => { a.getFloatTimeDomainData(buf); res(Math.max(...buf.map(Math.abs))); }, 1300);
  }));
  assert.ok(heard > 0.001, "rain in the rebuilt context: " + heard);
  /* hidden page: held; shown: going again */
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await until((s) => s.paused, "the page's pause");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await until((s) => !s.paused, "back");
  /* at volume 0 it keeps going, silently */
  await p.evaluate(() => { LP.SND.vol = 0; LP.applyLevel(); });
  assert.equal((await state()).ambience, "rain");
  await p.click("#home-key");
  assert.deepEqual(await state(), QUIET);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("ambience in the dev harness: the rain station's rain waits for a key; the row on the right tries every preset", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false, isActive: false } }));
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/rain-station`, { waitUntil: "load" });
  await p.waitForFunction(() => /ambience rain/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  assert.match(await p.textContent("#log"), /ambience rain 0\.40 \(waits for a touch or key, as on the handheld\)/);
  assert.equal(await p.inputValue("#amb"), "rain");
  await p.keyboard.press("ArrowLeft");   /* a key the title does not use */
  await p.waitForFunction(() => chip.state().ambience === "rain");
  for (const n of ["waves", "waterfall", "wind", "fire", "stream"]) {
    await p.selectOption("#amb", n);
    await p.waitForFunction((n) => chip.state().ambience === n, n);
    await p.waitForTimeout(300);   /* four calls a second */
  }
  await p.selectOption("#amb", "");
  await p.waitForFunction(() => chip.state().ambience === null);
  assert.match(await p.textContent("#log"), /\(by hand\) ambience off/);
  assert.doesNotMatch(await p.textContent("#log"), /ERROR/, await p.textContent("#log"));
  assert.deepEqual(errors, []);
});

/* camera lenses (docs/decisions.md section 4): Chromium's fake camera is one unnamed device, so the camera keeps
   the plain back/front pair; a faked device list stands in for an iPhone's four cameras */
async function camPage(t, init, arg, query = "", contextOptions = {}) {
  const cam = await launchChromium(pw, { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  t.after(() => cam.close());
  const ctx = await cam.newContext({ viewport: { width: 390, height: 844 }, locale: "zh-CN", reducedMotion: "reduce", serviceWorkers: "block", permissions: ["camera"], ...contextOptions });
  if (init) await ctx.addInitScript(init, arg);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const open = async () => {
    await p.goto(base + "/runtime/" + query, { waitUntil: "networkidle" });
    await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…", null, { timeout: 8000 });
    await p.locator("#home .app", { has: p.locator(".label", { hasText: /^点阵相机$/ }) }).click();
  };
  const tag = (text) => p.waitForFunction((text) => { const el = document.getElementById("cam-live-tag"); return !el.hidden && el.textContent === text; }, text, { timeout: 10000 });
  const select = async (text) => { await p.keyboard.press("Shift"); await tag(text); await p.waitForFunction(() => document.getElementById("cam-shut").hidden); };
  return { p, errors, open, tag, select };
}

/* stands in for Safari: enumerateDevices lists the cameras, getUserMedia records what was opened and gives the track the
   capabilities of the camera asked for (Chromium's fake device has no zoom or focus distance) */
function fakeCameras({ list, caps }) {
  const md = navigator.mediaDevices, real = md.getUserMedia.bind(md);
  window.__opened = [];
  md.enumerateDevices = async () => list.map(([deviceId, label]) => ({ deviceId, groupId: deviceId, kind: "videoinput", label }));
  md.getUserMedia = async (c) => {
    const id = (c.video.deviceId && c.video.deviceId.exact) || c.video.facingMode;
    window.__opened.push(id);
    const s = await real({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (caps && caps[id]) s.getVideoTracks()[0].getCapabilities = () => caps[id];
    return s;
  };
}
const IPHONE = [["front", "Front Camera"], ["dualwide", "Back Dual Wide Camera"], ["ultrawide", "Back Ultra Wide Camera"], ["wide", "Back Camera"]];

test("camera: one unnamed camera keeps the back/front pair, SELECT flips between them", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open, tag, select } = await camPage(t);
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await tag("LIVE 后置");
  await select("LIVE 前置");
  await select("LIVE 后置");
  await p.keyboard.press("Enter"); await p.waitForSelector("#cam-menu:not([hidden])");
  assert.match(await p.textContent("#menu-list"), /换镜头后置/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: an iPhone's cameras, SELECT goes 13mm, 26mm, front; the virtual camera is never opened; the lens is remembered", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open, tag, select } = await camPage(t, fakeCameras, { list: IPHONE });
  const last = () => p.evaluate(() => window.__opened[window.__opened.length - 1]);
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await tag("LIVE 26mm"); assert.equal(await last(), "wide", "the main camera by default");
  await select("LIVE 前置"); assert.equal(await last(), "front");
  await select("LIVE 13mm"); assert.equal(await last(), "ultrawide");
  await select("LIVE 26mm"); assert.equal(await last(), "wide");
  await select("LIVE 前置"); await select("LIVE 13mm");
  await p.click("#cam-shutter"); await p.waitForFunction(() => document.getElementById("cam-shut").hidden);
  assert.ok(!(await p.evaluate(() => window.__opened)).includes("dualwide"), "Back Dual Wide is never used");
  /* the frame records its lens, the film doc the lens to start with next time */
  const doc = (path) => p.evaluate((path) => new Promise((resolve, reject) => {
    const req = indexedDB.open("lopda");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { const get = req.result.transaction("docs").objectStore("docs").get(path);
      get.onsuccess = () => { req.result.close(); resolve(get.result ? get.result.data : null); }; get.onerror = () => reject(get.error); };
  }), path);
  await p.waitForTimeout(1200);
  const film = await doc("data/users/local/film");
  assert.equal(film.lens, "uw");
  assert.equal((await doc("data/users/local/frames/items/" + film.roll + "-01")).lens, "uw");
  await open();
  await tag("LIVE 13mm"); assert.equal(await last(), "ultrawide", "a reopened camera starts on the last lens");
  await p.keyboard.press("Enter"); await p.waitForSelector("#cam-menu:not([hidden])");
  assert.match(await p.textContent("#menu-list"), /换镜头13mm/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: names in another language, capabilities only on the tracks: each camera is opened once to read them", { skip, timeout: 60000 }, async (t) => {
  const list = [["front", "Avant"], ["dualwide", "Arriere double grand angle"], ["ultrawide", "Arriere ultra grand angle"], ["wide", "Arriere"]];
  const caps = { front: { facingMode: ["user"] }, dualwide: { facingMode: ["environment"], zoom: { min: 0.5, max: 10 }, focusDistance: { min: 0.02 } },
    ultrawide: { facingMode: ["environment"], zoom: { min: 1, max: 5 }, focusDistance: { min: 0.02 } }, wide: { facingMode: ["environment"], zoom: { min: 1, max: 5 }, focusDistance: { min: 0.15 } } };
  const { p, errors, open, tag, select } = await camPage(t, fakeCameras, { list, caps });
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await tag("LIVE 26mm");
  assert.deepEqual(await p.evaluate(() => window.__opened), ["front", "dualwide", "ultrawide", "wide", "wide"]);
  await select("LIVE 前置"); await select("LIVE 13mm");
  assert.equal(await p.evaluate(() => window.__opened.at(-1)), "ultrawide");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* the finder's three states (docs/decisions.md section 4): live, starting, none. Only "none" may open the system camera.
   cameraHooks counts the clicks on #cam-file (and swallows them: no file chooser), can hold getUserMedia until
   __releaseCamera(), and can keep the video from ever giving a picture (videoWidth 0) */
function cameraHooks({ hold, noFrames, noMedia }) {
  window.__fileClicks = 0;
  const click = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () { if (this.id === "cam-file") { window.__fileClicks++; return; } return click.call(this); };
  if (noMedia) { Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined }); return; }
  const md = navigator.mediaDevices;
  if (hold) {
    const gum = md.getUserMedia.bind(md);
    let open; const gate = new Promise((r) => { open = r; });
    window.__releaseCamera = open; window.__gum = 0;
    md.getUserMedia = (c) => { window.__gum++; return gate.then(() => gum(c)); };
    /* the page can be "hidden" by a test: document.hidden follows __hidden */
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hidden });
  }
  if (noFrames) {
    const w = Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "videoWidth");
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, get() { return this.id === "cam-video" ? 0 : w.get.call(this); } });
  }
}
const camLog = (p) => p.evaluate(() => (window.LOPDA_DEBUG.cam || []).slice());
const pressA = async (p) => { await p.keyboard.down("x"); await p.waitForTimeout(60); await p.keyboard.up("x"); };
/* a photo from the system camera: a small grey PNG */
const photo = async (p) => ({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from(await p.evaluate(() => {
  const c = document.createElement("canvas"); c.width = 64; c.height = 48; const x = c.getContext("2d");
  x.fillStyle = "#888"; x.fillRect(0, 0, 64, 48); x.fillStyle = "#222"; x.fillRect(8, 8, 24, 24);
  return c.toDataURL("image/png").split(",")[1];
}), "base64") });

test("camera: a shutter press while the camera is still opening never opens the system camera", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open, tag } = await camPage(t, cameraHooks, { hold: true }, "?debug");
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("starting"));
  /* the phone's prompt is up: A (press and release) and the 拍 key, quickly, a few times */
  for (let i = 0; i < 3; i++) { await pressA(p); await p.click("#cam-shutter"); }
  assert.equal(await p.evaluate(() => window.__fileClicks), 0, "no system camera while the finder starts");
  assert.ok((await camLog(p)).filter((s) => s === "shutter: starting").length >= 6);
  assert.match(await p.textContent("#cam-count"), /^01\//);
  /* the prompt is answered: the finder comes, and A shoots on the press */
  await p.evaluate(() => window.__releaseCamera());
  await tag("LIVE 后置");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("live"));
  await p.keyboard.down("x");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("shutter: live"));
  await p.keyboard.up("x");
  await p.waitForFunction(() => /^02\//.test(document.getElementById("cam-count").textContent));
  assert.equal(await p.evaluate(() => window.__fileClicks), 0);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: the page hidden and shown while the phone's prompt is up asks only once, and the finder comes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open, tag } = await camPage(t, cameraHooks, { hold: true }, "?debug");
  const flip = (h) => p.evaluate((h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); }, h);
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await p.waitForFunction(() => window.__gum === 1);
  await flip(true); await p.waitForTimeout(100); await flip(false); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__gum), 1, "one request, not a second prompt");
  assert.ok((await camLog(p)).includes("hidden while opening"));
  await p.evaluate(() => window.__releaseCamera());
  await tag("LIVE 后置");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("live"));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: a stream that never gives a picture is played again, restarted once, then the system camera takes over", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open } = await camPage(t, cameraHooks, { noFrames: true }, "?debug");
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("stream on"));
  /* LIVE but no picture: A does nothing yet */
  await pressA(p);
  assert.equal(await p.evaluate(() => window.__fileClicks), 0);
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("none: no frame"), null, { timeout: 12000 });
  const log = await camLog(p);
  assert.ok(log.some((s) => s.startsWith("play ok: watchdog") || s.startsWith("play refused: watchdog")), "play() asked again");
  assert.ok(log.includes("restart: no frame"), "restarted once");
  assert.equal(log.filter((s) => s === "stream on").length, 2, "one restart, not more");
  assert.equal(await p.isHidden("#cam-live-tag"), true);
  assert.match(await p.textContent("#cam-mode"), /系统相机/);
  /* now A opens the system camera, on the release */
  await p.keyboard.down("x"); await p.waitForTimeout(60);
  assert.equal(await p.evaluate(() => window.__fileClicks), 0, "not on the press");
  await p.keyboard.up("x");
  assert.equal(await p.evaluate(() => window.__fileClicks), 1, "on the release");
  await p.setInputFiles("#cam-file", await photo(p));
  await p.waitForFunction(() => /^02\//.test(document.getElementById("cam-count").textContent));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: a track that ends restarts the finder, and it shoots again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open, tag } = await camPage(t, cameraHooks, {}, "?debug");
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await tag("LIVE 后置");
  await p.waitForFunction(() => (window.LOPDA_DEBUG.cam || []).includes("live"));
  await p.evaluate(() => { const k = document.getElementById("cam-video").srcObject.getVideoTracks()[0]; k.stop(); k.dispatchEvent(new Event("ended")); });
  await p.waitForFunction(() => { const l = window.LOPDA_DEBUG.cam || []; const i = l.indexOf("restart: ended"); return i >= 0 && l.indexOf("live", i) > i; }, null, { timeout: 10000 });
  await p.click("#cam-shutter");
  await p.waitForFunction(() => /^02\//.test(document.getElementById("cam-count").textContent));
  assert.equal(await p.evaluate(() => window.__fileClicks), 0);
  assert.ok(!(await camLog(p)).some((s) => s.startsWith("none")));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: with no live finder at all (no mediaDevices) A still opens the system camera on the release", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open } = await camPage(t, cameraHooks, { noMedia: true }, "?debug");
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await p.waitForFunction(() => /HTTPS/.test(document.getElementById("cam-mode").textContent));
  await p.keyboard.down("x"); await p.waitForTimeout(60);
  assert.equal(await p.evaluate(() => window.__fileClicks), 0, "not on the press");
  await p.keyboard.up("x");
  assert.equal(await p.evaluate(() => window.__fileClicks), 1);
  await p.click("#cam-shutter");
  assert.equal(await p.evaluate(() => window.__fileClicks), 2, "the 拍 key too");
  await p.setInputFiles("#cam-file", await photo(p));
  await p.waitForFunction(() => /^02\//.test(document.getElementById("cam-count").textContent));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- darkroom step 1 (docs/design/darkroom.md section 9): latent images, the film box, negatives ---------- */

/* a PNG decoder of our own (8-bit RGB/RGBA/grey, no interlace), so the colours are counted the way Pillow would, not by a browser */
async function pngColours(buf) {
  const { inflateSync } = await import("node:zlib");
  assert.equal(buf.toString("latin1", 1, 4), "PNG");
  let o = 8, w, h, type, idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), t = buf.toString("latin1", o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); assert.equal(d[8], 8, "8 bits"); type = d[9]; assert.equal(d[12], 0, "no interlace"); }
    if (t === "IDAT") idat.push(d);
    o += 12 + len;
  }
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[type], raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, cur = Buffer.alloc(stride);
  let prev = Buffer.alloc(stride); const seen = new Set();
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      cur[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) {
      const p = cur.subarray(x * bpp, x * bpp + bpp);
      seen.add(type === 0 ? `${p[0]},${p[0]},${p[0]}` : type === 4 ? `${p[0]},${p[0]},${p[0]},${p[1]}` : [...p].join(","));
    }
    prev = Buffer.from(cur);
  }
  return { w, h, colours: [...seen].sort() };
}
/* the handheld's stores, read from the page */
const idb = {
  doc: (p, path) => p.evaluate((path) => new Promise((res, rej) => { const r = indexedDB.open("lopda"); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").get(path); g.onsuccess = () => { r.result.close(); res(g.result ? g.result.data : null); }; }; }), path),
  setDoc: (p, path, data) => p.evaluate(({ path, data }) => new Promise((res, rej) => { const r = indexedDB.open("lopda"); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const tx = r.result.transaction("docs", "readwrite"); tx.objectStore("docs").put({ path, parent: path.slice(0, path.lastIndexOf("/")), data });
      tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; }), { path, data }),
  under: (p, parent) => p.evaluate((parent) => new Promise((res) => { const r = indexedDB.open("lopda");
    r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").index("parent").getAll(parent); g.onsuccess = () => { r.result.close(); res(g.result.map((x) => x.data)); }; }; }), parent),
  /* latent images of a roll: {key: {size, w, h, sha}} */
  latents: (p, id) => p.evaluate((id) => new Promise((res) => { const r = indexedDB.open("lopda-files");
    r.onsuccess = () => { const s = r.result.transaction("files").objectStore("files"), out = {};
      const keys = s.getAllKeys(); keys.onsuccess = async () => {
        const mine = keys.result.filter((k) => k.startsWith("roll/" + id + "/"));
        const blobs = await Promise.all(mine.map((k) => new Promise((ok) => { const g = r.result.transaction("files").objectStore("files").get(k); g.onsuccess = () => ok(g.result); })));
        for (let i = 0; i < mine.length; i++) {
          const b = blobs[i], bmp = await createImageBitmap(b), sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer()))].map((v) => v.toString(16).padStart(2, "0")).join("");
          out[mine[i]] = { size: b.size, type: b.type, w: bmp.width, h: bmp.height, sha };
        }
        r.result.close(); res(out);
      }; }; }), id)
};

test("darkroom: HOME closes a roll menu and reopening returns to the film box", { skip, timeout: 30000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  await p.route("https://cdn.jsdelivr.net/**", (r) => r.fulfill({ status: 404, body: "not found" }));
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await idb.setDoc(p, "data/users/local/rolls/items/reopen-roll", {
    id: "reopen-roll", stock: "sunny", size: 1, frames: [], bytes: 0, name: "Reopen test",
    loaded: Date.now(), out: Date.now()
  });
  await p.setViewportSize({ width: 331, height: 359 });
  const assertOneRow = async (selector) => {
    const value = await p.locator(selector).evaluate((bar) => {
      const boxes = [...bar.children].map((slot) => slot.getBoundingClientRect());
      return { height: bar.getBoundingClientRect().height, widths: boxes.map((box) => box.width), tops: boxes.map((box) => box.top) };
    });
    assert.equal(value.height, 44, selector);
    assert.deepEqual(new Set(value.tops).size, 1, selector);
    assert.ok(value.widths.every((width) => width === value.widths[0]), selector);
  };
  await p.locator("#home .app", { hasText: "冲洗店" }).click();
  await p.waitForFunction(() => /Reopen test/.test(document.getElementById("dk-list").textContent));
  await assertOneRow("#dk-keys");
  assert.equal(await p.textContent("#dk-keys .sk-a span"), "打开");
  assert.equal(await p.textContent("#dk-keys .sk-start span"), "打开");
  assert.equal(await p.textContent("#dk-keys .sk-select span"), "导入");
  assert.equal(await p.locator("#dk-import").count(), 0);
  await p.click("#dk-keys .sk-a");
  await p.waitForSelector("#dk-sheet:not([hidden])");
  await assertOneRow("#dk-keys");
  await p.keyboard.press("ArrowDown");                              /* past 冲洗 (step 2) to 起名 */
  await p.click("#dk-keys .sk-a");
  await assertOneRow("#dk-keys");
  await p.click("#dk-keys .sk-b");
  await p.keyboard.press("ArrowDown");
  await p.click("#dk-keys .sk-a");
  await assertOneRow("#dk-keys");
  await p.click("#dk-keys .sk-b");
  await p.keyboard.press("ArrowDown");
  await p.click("#dk-keys .sk-a");
  await assertOneRow("#dk-keys");
  await p.click("#dk-keys .sk-b");
  await p.click("#dk-keys .sk-b");
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "冲洗店" }).click();
  await p.waitForFunction(() => /Reopen test/.test(document.getElementById("dk-list").textContent));
  assert.ok(await p.isVisible("#v-dark"));
  assert.ok(await p.isHidden("#dk-sheet"));
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#dk-sheet"), "B on the first darkroom screen does not act on the old menu");
  assert.match(await p.textContent("#dk-list"), /Reopen test/);
  assert.deepEqual(notBlocked(errors), []);
});

test("darkroom: load a stock, shoot a roll with latent images, unload it to the film box, name it, export the negative, throw it away, import it back", { skip, timeout: 180000 }, async (t) => {
  /* a phone with no location: Place stays on (the default) but finds nothing, so this roll has no places (section 83) */
  const { p, errors, open } = await camPage(t, () => { Object.defineProperty(Navigator.prototype, "geolocation", { get: () => undefined, configurable: true }); });
  const toast = (re) => p.waitForFunction((s) => { const el = document.getElementById("toast"); return !el.hidden && new RegExp(s).test(el.textContent); }, re.source, { timeout: 20000 });
  const press = async (key) => { await p.keyboard.down(key); await p.waitForTimeout(30); await p.keyboard.up(key); await p.waitForTimeout(60); };
  await open();
  await p.waitForSelector("#cam-load:not([hidden])");
  /* seven stocks on the shelf, by name and speed only */
  assert.deepEqual(await p.$$eval("#rolls .roll .lab", (ls) => ls.map((l) => l.firstChild.textContent)), ["人像 400", "暖阳 200", "青绿 400", "樱 400", "夜 800T", "黑白 400", "过期"]);
  await press("ArrowRight"); await p.waitForTimeout(500);
  await press("ArrowUp");                                           /* 12 -> 16 */
  assert.match(await p.textContent("#roll-count"), /16 张/);
  await press("x");
  await toast(/装好了：暖阳 200，16 张/);
  await p.waitForSelector("#cam-live-tag:not([hidden])", { timeout: 10000 });
  assert.match(await p.textContent("#cam-film"), /暖阳 200/);
  await press("ArrowUp");                                           /* brightness +1 for the first frame */
  for (let i = 0; i < 16; i++) {
    await p.click("#cam-shutter");
    await p.waitForFunction(() => document.getElementById("cam-shut").hidden, null, { timeout: 3000 });
    await p.waitForTimeout(120);
  }
  await p.waitForSelector("#cam-menu:not([hidden])");
  assert.deepEqual(await p.$$eval("#menu-list li", (ls) => ls.map((l) => l.textContent)), ["取出胶卷"], "no developing in the camera");
  const film = await idb.doc(p, "data/users/local/film");
  assert.equal(film.stock, "sunny"); assert.equal(typeof film.seed, "number"); assert.ok(!("tint" in film));
  assert.equal(film.no, 1, "the first roll on this handheld");
  assert.deepEqual(await idb.doc(p, "data/users/local/camera"), { rolls: 1, place: true });
  const id = film.roll;
  await p.waitForFunction((id) => new Promise((res) => { const r = indexedDB.open("lopda-files"); r.onsuccess = () => { const k = r.result.transaction("files").objectStore("files").getAllKeys(); k.onsuccess = () => { r.result.close(); res(k.result.filter((x) => x.startsWith("roll/" + id + "/")).length === 16); }; }; }), id, { timeout: 20000 });
  const lat = await idb.latents(p, id);
  assert.deepEqual(Object.keys(lat).sort(), Array.from({ length: 16 }, (_, k) => `roll/${id}/${String(k + 1).padStart(2, "0")}.jpg`));
  for (const v of Object.values(lat)) { assert.equal(v.w, 800); assert.equal(v.h, 700); assert.equal(v.type, "image/jpeg"); }
  /* the last frame's latent is the picture, not black: it is drawn before the full roll's menu stops the stream */
  const brightness = await p.evaluate(async (key) => {
    const bmp = await createImageBitmap(await window.LopdaPlatform.files.get(key)), c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d");
    x.drawImage(bmp, 0, 0); const d = x.getImageData(0, 0, bmp.width, bmp.height).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += Math.max(d[i], d[i + 1], d[i + 2]);
    return s / (d.length / 4);
  }, `roll/${id}/16.jpg`);
  assert.ok(brightness > 40, "the last latent is not black: mean " + brightness.toFixed(1));
  const f1 = await idb.doc(p, `data/users/local/frames/items/${id}-01`);
  assert.equal(f1.exposure, 1); assert.equal(f1.contrast, 0); assert.equal(f1.dated, true);

  /* unload: into the box, the camera is empty again */
  await p.click("#menu-list li");
  await toast(/胶卷放进冲洗店的胶卷盒了/);
  await p.waitForSelector("#cam-load:not([hidden])");
  assert.equal(await idb.doc(p, "data/users/local/film"), null);
  for (let i = 0; i < 50 && (await idb.under(p, "data/users/local/frames/items")).length; i++) await p.waitForTimeout(100);   /* deleted one by one */
  assert.deepEqual(await idb.under(p, "data/users/local/frames/items"), []);
  const roll = await idb.doc(p, `data/users/local/rolls/items/${id}`);
  assert.equal(roll.stock, "sunny"); assert.equal(roll.size, 16); assert.equal(roll.frames.length, 16); assert.equal(roll.name, "");
  assert.equal(roll.frames[0].exposure, 1); assert.ok(roll.bytes > 16 * 128 * 112);
  assert.deepEqual(await idb.latents(p, id), lat, "the latent images stay where they were");

  /* the darkroom: the camera's old place on the home screen */
  await p.click("#home-key");
  assert.deepEqual(await p.$$eval("#home .app.builtin .label", (ls) => ls.map((l) => l.textContent)).then((l) => l.slice(l.indexOf("点阵相机"), l.indexOf("点阵相机") + 2)), ["点阵相机", "冲洗店"]);
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await p.waitForFunction(() => /暖阳 200/.test(document.getElementById("dk-list").textContent));
  assert.match(await p.textContent("#dk-list li.on"), /暖阳 200.*16 张.*未冲洗/);
  assert.equal(await p.textContent("#dk-keys .sk-a span"), "打开");
  assert.equal(await p.textContent("#dk-keys .sk-start span"), "打开");
  assert.equal(await p.textContent("#dk-keys .sk-select span"), "导入");
  const rowH = await p.$eval("#dk-list li.on", (e) => e.getBoundingClientRect().height);
  assert.ok(rowH >= 44, "row height " + rowH);

  /* name it: A opens the roll's menu */
  await press("x");
  assert.deepEqual(await p.$$eval("#dk-sheet li", (ls) => ls.map((l) => l.textContent)), ["冲洗", "起名", "导出底片", "扔掉"]);
  await press("ArrowDown"); await press("x");
  await p.waitForSelector("#dk-name");
  assert.ok(await p.$eval("#dk-name", (e) => parseFloat(getComputedStyle(e).fontSize) >= 16), "16 px or more, or iPhone zooms");
  await p.fill("#dk-name", "海边");
  await p.press("#dk-name", "Enter");
  await p.waitForFunction(() => /海边/.test(document.getElementById("dk-list").textContent));
  assert.equal((await idb.doc(p, `data/users/local/rolls/items/${id}`)).name, "海边");

  /* export: the confirmation says what is inside, the safe choice is selected */
  await press("ArrowDown"); await press("x");
  await p.waitForFunction(() => /彩色原片/.test(document.getElementById("dk-sheet").textContent));
  assert.equal(await p.textContent("#dk-sheet li.on"), "取消");
  await press("ArrowUp");
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), press("x")]);
  assert.match(d.suggestedFilename(), /^lopda-negative-\d{8}-sunny-200-001\.png$/);
  const neg = await (await import("node:fs/promises")).readFile(await d.path());
  const pic = await pngColours(neg);
  assert.deepEqual([pic.w, pic.h], [1080, 1440]);
  assert.deepEqual(pic.colours.map((c) => c.split(",").slice(0, 3).join(",")).sort(), ["125,138,88", "163,173,126", "31,42,20", "74,90,50"], "only the four tones");
  assert.ok(neg.includes(Buffer.from("lpDa")) && neg.includes(Buffer.from("LOPDA-NEG")));
  await toast(/底片导出了/);

  /* throw it away: the safe choice first, then the roll and its latent images go */
  await p.waitForSelector("#dk-sheet:not([hidden])");
  await press("ArrowDown"); await press("x");
  await p.waitForFunction(() => /不能撤销/.test(document.getElementById("dk-sheet").textContent));
  assert.equal(await p.textContent("#dk-sheet li.on"), "留着");
  await press("ArrowUp"); await press("x");
  await toast(/扔掉了/);
  await p.waitForFunction(() => /胶卷盒是空的/.test(document.getElementById("dk-list").textContent));
  assert.equal(await p.textContent("#dk-keys .sk-start span"), "打开");
  assert.equal(await p.textContent("#dk-keys .sk-select span"), "导入");
  await p.waitForTimeout(500);
  assert.equal(await idb.doc(p, `data/users/local/rolls/items/${id}`), null);
  assert.deepEqual(await idb.latents(p, id), {});

  /* import the negative: the roll comes back as it was, latent images byte for byte */
  await p.setInputFiles("#dk-file", { name: d.suggestedFilename(), mimeType: "image/png", buffer: neg });
  await toast(/底片放进胶卷盒了/);
  await p.waitForFunction(() => /海边/.test(document.getElementById("dk-list").textContent));
  const back = await idb.doc(p, `data/users/local/rolls/items/${id}`);
  assert.deepEqual({ ...back, out: 0 }, { ...roll, name: "海边", out: 0, bytes: back.bytes });
  assert.equal(back.out, roll.out);
  assert.deepEqual(await idb.latents(p, id), lat);
  /* once is enough */
  await p.setInputFiles("#dk-file", { name: "again.png", mimeType: "image/png", buffer: neg });
  await toast(/已经在胶卷盒里/);
  assert.equal((await idb.under(p, "data/users/local/rolls/items")).length, 1);
  /* not a negative, a damaged one, and the same picture sent without "original" (a JPEG) */
  const plainPng = Buffer.from(neg.subarray(0, neg.indexOf(Buffer.from("lpDa")) - 4));
  const damaged = Buffer.from(neg); damaged[neg.indexOf(Buffer.from("LOPDA-NEG")) + 400] ^= 1;
  for (const [name, mimeType, buffer] of [["a.png", "image/png", Buffer.concat([plainPng, neg.subarray(neg.length - 12)])], ["b.png", "image/png", damaged], ["c.jpg", "image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])]]) {
    await p.waitForFunction(() => document.getElementById("toast").hidden, null, { timeout: 8000 });
    await p.setInputFiles("#dk-file", { name, mimeType, buffer });
    await toast(/这张底片冲不出来/);
  }
  /* Settings counts the box, on the backup page */
  await p.click("#home-key");
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^设置$/ }) }).click();
  await p.click("#set-backup-open");
  await p.waitForSelector("#v-set-backup:not([hidden])");
  await p.waitForFunction(() => /胶卷盒 1 卷，\d/.test(document.getElementById("set-storage").textContent));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("darkroom: a roll left in the camera by an older version is void when the camera opens", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open } = await camPage(t);
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…", null, { timeout: 8000 });
  await p.evaluate(() => new Promise((res) => {
    const r = indexedDB.open("lopda");
    r.onsuccess = () => {
      const s = r.result.transaction("docs", "readwrite").objectStore("docs"), px = "1".repeat(128 * 112);
      s.put({ path: "data/users/local/film", parent: "data/users/local", data: { roll: "rold1", size: 12, res: 1, tint: "sepia", loaded: 1791700000000, exposure: 0, contrast: 0, date: true } });
      for (const n of [1, 2]) s.put({ path: "data/users/local/frames/items/rold1-0" + n, parent: "data/users/local/frames/items", data: { roll: "rold1", n, px, taken: 1791700000000 + n, dated: true } });
      s.transaction.oncomplete = () => { r.result.close(); res(); };
    };
  }));
  await open();
  await p.waitForFunction(() => { const el = document.getElementById("toast"); return !el.hidden && el.textContent === "旧胶卷已作废"; }, null, { timeout: 10000 });
  await p.waitForSelector("#cam-load:not([hidden])");
  await p.waitForTimeout(500);
  assert.equal(await idb.doc(p, "data/users/local/film"), null);
  assert.deepEqual(await idb.under(p, "data/users/local/frames/items"), []);
  /* and only once */
  await open();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.waitForTimeout(600);
  assert.notEqual(await p.evaluate(() => document.getElementById("toast").hidden ? "" : document.getElementById("toast").textContent), "旧胶卷已作废");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera: Place is on by default and follows the position only while the viewfinder runs, seals each shot, and does nothing when off", { skip, timeout: 120000 }, async (t) => {
  /* the three calls the camera may make, counted; every one delegates to the real geolocation */
  const geoCounters = () => {
    const g = navigator.geolocation;
    const get = g.getCurrentPosition.bind(g), watch = g.watchPosition.bind(g), clear = g.clearWatch.bind(g);
    window.__geo = { get: 0, watch: 0, clear: 0, fixes: 0 };
    g.getCurrentPosition = function (ok, err, o) { window.__geo.get++; return get(ok, err, o); };
    g.watchPosition = function (ok, err, o) {
      window.__geo.watch++;
      return watch(ok ? function (pos) { window.__geo.fixes++; return ok(pos); } : ok, err, o);
    };
    g.clearWatch = function (id) { window.__geo.clear++; return clear(id); };
  };
  const { p, errors, open } = await camPage(t, geoCounters, null, "", {
    permissions: ["camera", "geolocation"], geolocation: { latitude: 12.5, longitude: 45.25, accuracy: 10 }
  });
  const geo = () => p.evaluate(() => window.__geo);
  const readDoc = (path) => idb.doc(p, path);
  const waitDoc = async (path, ok = (d) => !!d) => {
    for (let i = 0; i < 100; i++) { const d = await readDoc(path); if (ok(d)) return d; await p.waitForTimeout(100); }
    assert.fail("no document at " + path);
  };
  const placeRow = () => p.locator("#menu-list li", { hasText: "地点" });
  const placeValue = (v) => p.waitForFunction((v) => {
    const li = [...document.querySelectorAll("#menu-list li")].find((x) => x.textContent.startsWith("地点"));
    return !!li && li.textContent.endsWith(v);
  }, v);
  const shoot = async () => {
    await p.click("#cam-shutter");
    await p.waitForFunction(() => document.getElementById("cam-shut").hidden, null, { timeout: 3000 });
    await p.waitForTimeout(120);
  };
  /* a picture is coming, not just the stream: the same test liveState() makes */
  const waitLive = () => p.waitForFunction(() => {
    const v = document.getElementById("cam-video");
    return !document.getElementById("cam-live-tag").hidden && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 10000 });

  await open();
  await p.waitForSelector("#cam-load:not([hidden])");
  await p.click("#roll-go");
  await waitLive();
  const id = (await waitDoc("data/users/local/film")).roll;

  /* a) on by default: the finder's first picture starts the watch (the phone's own prompt), the first shot makes the key
     and is sealed, and the camera doc says place: true */
  await p.waitForFunction(() => window.__geo.watch === 1 && window.__geo.fixes >= 1, null, { timeout: 10000 });
  assert.equal((await geo()).get, 0, "no extra prompt of our own");
  await shoot();
  const f1 = await waitDoc(`data/users/local/frames/items/${id}-01`, (d) => d && d.geo);
  assert.deepEqual(Object.keys(f1.geo).sort(), ["ct", "iv", "k"]);
  for (const k of ["k", "iv", "ct"]) assert.equal(typeof f1.geo[k], "string");
  const key = await waitDoc("data/users/local/darkroom-key");
  assert.ok(Array.isArray(key.keys) && key.keys.length >= 1 && typeof key.current === "string");
  assert.deepEqual(await waitDoc("data/users/local/camera"), { rolls: 1, place: true });
  /* the place travels only sealed: no test coordinate is stored in the clear anywhere under the user's data */
  const all = await p.evaluate(() => new Promise((resolve, reject) => {
    const r = indexedDB.open("lopda");
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const g = r.result.transaction("docs").objectStore("docs").getAll();
      g.onsuccess = () => { r.result.close(); resolve(g.result.filter((x) => x.path.startsWith("data/users/local/")).map((x) => x.data)); };
      g.onerror = () => reject(g.error);
    };
  }));
  const stored = JSON.stringify(all);
  assert.ok(!stored.includes("12.5"), "no plaintext latitude");
  assert.ok(!stored.includes("45.25"), "no plaintext longitude");

  /* b) off in the menu: the row says 关, the camera doc keeps place: false, and the finder makes no call */
  await p.keyboard.press("Enter");
  await p.waitForSelector("#cam-menu:not([hidden])");
  await p.waitForFunction(() => window.__geo.clear === window.__geo.watch);
  await placeValue("开");
  await placeRow().click();
  await placeValue("关");
  assert.deepEqual(await waitDoc("data/users/local/camera", (d) => d && d.place === false), { rolls: 1, place: false });
  const off = await geo();
  await p.locator("#menu-list li", { hasText: "回到取景" }).click();
  await waitLive();
  await p.waitForTimeout(600);
  assert.deepEqual(await geo(), off, "no watch on the finder with Place off");
  await shoot();
  const f2 = await waitDoc(`data/users/local/frames/items/${id}-02`);
  assert.ok(!("geo" in f2));

  /* on again from the menu: one prompt inside the tap, then the watch on the finder, and the next frame is sealed */
  await p.keyboard.press("Enter");
  await p.waitForSelector("#cam-menu:not([hidden])");
  await placeRow().click();
  await p.waitForFunction(() => window.__geo.get === 1);
  await placeValue("开");
  assert.deepEqual(await waitDoc("data/users/local/camera", (d) => d && d.place === true), { rolls: 1, place: true });
  await p.locator("#menu-list li", { hasText: "回到取景" }).click();
  await p.waitForFunction(() => window.__geo.watch === 2, null, { timeout: 10000 });
  await waitLive();
  await p.waitForFunction(() => window.__geo.fixes >= 2, null, { timeout: 10000 });
  await shoot();
  await waitDoc(`data/users/local/frames/items/${id}-03`, (d) => d && d.geo);

  /* c) the menu stops the finder, and the watch with it */
  await p.keyboard.press("Enter");
  await p.waitForSelector("#cam-menu:not([hidden])");
  await p.waitForFunction(() => window.__geo.clear === window.__geo.watch);
  assert.equal((await geo()).watch, 2);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- darkroom step B part 4: the place in the single print, the sealed negative, erasing it ---------- */
test("darkroom: the single print alone carries the place; a negative keeps it sealed; another key cannot open it; 抹掉地点 erases it", { skip, timeout: 300000 }, async (t) => {
  const PLACE = { latitude: 12.5, longitude: 45.25, accuracy: 10 };
  const near = (a, b) => Math.abs(a - b) < 1e-5;
  const geoCounters = () => {
    const g = navigator.geolocation, watch = g.watchPosition.bind(g);
    window.__geo = { watch: 0, fixes: 0 };
    g.watchPosition = function (ok, err, o) {
      window.__geo.watch++;
      return watch(ok ? function (pos) { window.__geo.fixes++; return ok(pos); } : ok, err, o);
    };
  };
  const fs = await import("node:fs/promises");
  const press = async (p, key) => { await p.keyboard.down(key); await p.waitForTimeout(30); await p.keyboard.up(key); await p.waitForTimeout(60); };
  const save = async (p, action) => { const [d] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), action()]); return { name: d.suggestedFilename(), buf: await fs.readFile(await d.path()) }; };
  const items = (p) => p.$$eval("#dk-sheet li", (ls) => ls.map((l) => l.querySelector("span").textContent));
  const toast = (p, re) => p.waitForFunction((s) => { const el = document.getElementById("toast"); return !el.hidden && new RegExp(s).test(el.textContent); }, re.source, { timeout: 20000 });
  const waitLive = (p) => p.waitForFunction(() => {
    const v = document.getElementById("cam-video");
    return !document.getElementById("cam-live-tag").hidden && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 10000 });

  /* a) a small roll with Place on: every shot sealed; unload and develop it */
  const first = await camPage(t, geoCounters, null, "", {
    permissions: ["camera", "geolocation"], geolocation: PLACE
  });
  const p = first.p, errors = first.errors;
  const readDoc = (path) => idb.doc(p, path);
  const waitDoc = async (path, ok = (d) => !!d) => {
    for (let i = 0; i < 100; i++) { const d = await readDoc(path); if (ok(d)) return d; await p.waitForTimeout(100); }
    assert.fail("no document at " + path);
  };
  await first.open();
  await p.waitForSelector("#cam-load:not([hidden])");
  await press(p, "ArrowDown");                                       /* 12 -> 8 */
  await p.waitForFunction(() => /8 张/.test(document.getElementById("roll-count").textContent));
  await p.click("#roll-go");
  await waitLive(p);
  const id = (await waitDoc("data/users/local/film")).roll;

  /* Place is on by default (decisions.md section 83): the finder's first picture starts the watch */
  await p.waitForFunction(() => window.__geo.watch >= 1 && window.__geo.fixes >= 1, null, { timeout: 10000 });
  await waitLive(p);
  for (let i = 0; i < 8; i++) {
    await p.click("#cam-shutter");
    await p.waitForFunction(() => document.getElementById("cam-shut").hidden, null, { timeout: 3000 });
    await p.waitForTimeout(120);
  }
  await p.waitForSelector("#cam-menu:not([hidden])");
  await p.locator("#menu-list li", { hasText: "取出胶卷" }).click();
  await toast(p, /胶卷放进冲洗店的胶卷盒了/);
  const sealed = await waitDoc(`data/users/local/rolls/items/${id}`, (r) => r && r.frames && r.frames.length === 8);
  assert.ok(sealed.frames.every((f) => f.geo), "every shot carries a sealed place");

  await p.click("#home-key");
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await p.waitForFunction(() => /人像 400/.test(document.getElementById("dk-list").textContent));
  await press(p, "x");
  assert.deepEqual(await items(p), ["冲洗", "起名", "导出底片", "抹掉地点", "扔掉"]);
  await press(p, "x");
  await p.waitForSelector("#dk-dev:not([hidden])");
  await p.waitForSelector("#dk-view:not([hidden])", { timeout: 60000 });
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });

  /* b) single print of frame 1: the place is in its GPS IFD, and the sheet says so */
  await press(p, "Enter");
  await p.waitForFunction(() => {
    const n = document.querySelector("#dk-sheet .dk-note");
    return !!n && /单张和全部单张都含拍摄地点/.test(n.textContent);
  }, null, { timeout: 30000 });
  const single = await save(p, () => press(p, "x"));
  assert.match(single.name, /^lopda-print-\d{8}-portrait-400-001-01\.jpg$/);
  const exif = EXIF.read(single.buf);
  assert.ok(exif && exif.dateTimeOriginal, "the shooting time is still there");
  assert.ok(exif.gps, "the single print carries the place");
  assert.ok(near(exif.gps.lat, PLACE.latitude) && near(exif.gps.lon, PLACE.longitude), JSON.stringify(exif.gps));
  assert.ok(Math.abs(exif.gps.acc - PLACE.accuracy) < 0.01);

  /* c) the contact sheet and the strip stay PNGs without EXIF or a GPS tag */
  await press(p, "Enter"); await press(p, "ArrowDown"); await press(p, "ArrowDown");
  const card = await save(p, () => press(p, "x"));
  assert.match(card.name, /^lopda-contact-.*\.png$/);
  assert.deepEqual(pngSize(card.buf), [1080, 1440]);
  assert.equal(EXIF.read(card.buf), null);
  assert.ok(pngPixelsOnly(card.buf), "the contact sheet has no Exif or text chunk: " + pngChunks(card.buf).join(","));
  await press(p, "Enter"); await press(p, "ArrowDown"); await press(p, "ArrowDown"); await press(p, "ArrowDown");
  const strip = await save(p, () => press(p, "x"));
  assert.match(strip.name, /^lopda-strip-.*\.png$/);
  assert.equal(EXIF.read(strip.buf), null);
  assert.ok(pngPixelsOnly(strip.buf), "the strip has no Exif or text chunk: " + pngChunks(strip.buf).join(","));

  /* d) the negative carries the sealed place only: no test coordinate in the clear */
  await press(p, "z");
  await p.waitForFunction(() => document.getElementById("dk-view").hidden);
  await press(p, "x");
  await p.waitForFunction(() => !document.getElementById("dk-sheet").hidden);
  assert.deepEqual(await items(p), ["看照片", "起名", "导出底片", "抹掉地点", "扔掉"]);
  await press(p, "ArrowDown"); await press(p, "ArrowDown"); await press(p, "x");
  await p.waitForFunction(() => /彩色原片/.test(document.getElementById("dk-sheet").textContent));
  await press(p, "ArrowUp");
  const neg = await save(p, () => press(p, "x"));
  await toast(p, /底片导出了/);
  const latin = neg.buf.toString("latin1");
  assert.ok(latin.includes('"geo"'), "the sealed place travels in the negative");
  for (const s of ["12.5", "45.25", "12.50000", "45.250000", "1250000", "4525000"])
    assert.ok(!latin.includes(s), "no plaintext " + s);
  const keyText = await p.evaluate(() => LP.darkroomKey.info().then((i) => i && i.text));
  assert.match(keyText, /^[0-9A-F]{4}(?:-[0-9A-F]{4}){8}$/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);

  /* e) a fresh profile with a different key: the negative imports, the time prints, the place does not;
        the first handheld's key, pasted in Settings, opens it again */
  const { p: q, errors: qErrors } = await page(t, { locale: "zh-CN", serviceWorkers: "block" });
  await q.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await q.waitForFunction(() => window.LP && window.LP.S.db);
  const other = await q.evaluate(() => LP.darkroomKey.ensure().then((b) => LopdaGeotag.keyText(b)));
  assert.notEqual(other, keyText);
  assert.equal(await q.evaluate(() => LP.darkroomKey.ring().then((r) => r.length)), 1);
  await q.locator("#home .app", { has: q.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await q.waitForFunction(() => document.getElementById("dk-file") && document.getElementById("dk-list"));
  await q.setInputFiles("#dk-file", { name: neg.name, mimeType: "image/png", buffer: neg.buf });
  await toast(q, /底片放进胶卷盒了/);
  await q.waitForFunction(() => /已冲洗/.test(document.getElementById("dk-list").textContent));
  await press(q, "x");
  assert.deepEqual(await items(q), ["看照片", "起名", "导出底片", "抹掉地点", "扔掉"]);
  await press(q, "x");
  await q.waitForSelector("#dk-view:not([hidden])");
  await q.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  await press(q, "Enter");
  await q.waitForFunction(() => !document.getElementById("dk-sheet").hidden);
  await q.waitForTimeout(1200);
  assert.equal(await q.locator("#dk-sheet .dk-note").count(), 0, "no place note without the key");
  const stranger = await save(q, () => press(q, "x"));
  const strangerExif = EXIF.read(stranger.buf);
  assert.ok(strangerExif && strangerExif.dateTimeOriginal, "the time still prints");
  assert.equal(strangerExif.gps, undefined, "a foreign key opens nothing");

  await q.click("#home-key");
  await q.locator("#home .app", { has: q.locator(".label", { hasText: /^设置$/ }) }).click();
  await q.waitForSelector("#v-settings:not([hidden])");
  await q.click("#set-key-open");
  await q.waitForSelector("#v-set-key:not([hidden])");
  await q.fill("#set-key-input", keyText);
  await q.click("#set-key-use");
  await q.waitForFunction(() => /已换用这把钥匙|已经在用/.test(document.getElementById("set-key-result").textContent), null, { timeout: 10000 });
  assert.equal(await q.evaluate(() => LP.darkroomKey.ring().then((r) => r.length)), 2, "the fresh key is kept too");

  await q.click("#home-key");
  await q.locator("#home .app", { has: q.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await q.waitForFunction(() => /已冲洗/.test(document.getElementById("dk-list").textContent));
  await press(q, "x"); await press(q, "x");
  await q.waitForSelector("#dk-view:not([hidden])");
  await q.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  await press(q, "Enter");
  await q.waitForFunction(() => {
    const n = document.querySelector("#dk-sheet .dk-note");
    return !!n && /单张和全部单张都含拍摄地点/.test(n.textContent);
  }, null, { timeout: 30000 });
  const opened = await save(q, () => press(q, "x"));
  const openedExif = EXIF.read(opened.buf);
  assert.ok(openedExif.gps, "the first handheld's key opens the place");
  assert.ok(near(openedExif.gps.lat, PLACE.latitude) && near(openedExif.gps.lon, PLACE.longitude));

  /* f) 抹掉地点: the confirmation keeps 保留 selected until the user moves to 抹掉 */
  await press(q, "z");
  await q.waitForFunction(() => document.getElementById("dk-view").hidden);
  await press(q, "x");
  await q.waitForFunction(() => !document.getElementById("dk-sheet").hidden);
  assert.deepEqual(await items(q), ["看照片", "起名", "导出底片", "抹掉地点", "扔掉"]);
  await press(q, "ArrowDown"); await press(q, "ArrowDown"); await press(q, "ArrowDown");
  await press(q, "x");
  await q.waitForFunction(() => /抹掉这卷的拍摄地点/.test(document.getElementById("dk-sheet").textContent));
  assert.deepEqual(await items(q), ["抹掉", "保留"]);
  assert.equal(await q.textContent("#dk-sheet li.on span"), "保留", "the safe choice is selected");
  assert.match(await q.textContent("#dk-sheet"), /每张底片里的地点都会删掉/);
  await press(q, "ArrowUp");
  await press(q, "x");
  await toast(q, /地点已抹掉/);
  assert.deepEqual(await items(q), ["看照片", "起名", "导出底片", "扔掉"], "the erase row is gone");
  let erased = null;
  for (let i = 0; i < 50; i++) {
    const d = await idb.doc(q, `data/users/local/rolls/items/${id}`);
    if (d && d.frames.every((f) => !("geo" in f))) { erased = d; break; }
    await q.waitForTimeout(100);
  }
  assert.ok(erased, "the roll document keeps no place");

  await press(q, "ArrowUp"); await press(q, "ArrowUp"); await press(q, "ArrowUp");
  await press(q, "x");
  await q.waitForSelector("#dk-view:not([hidden])");
  await q.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  await press(q, "Enter");
  await q.waitForTimeout(1200);
  assert.equal(await q.locator("#dk-sheet .dk-note").count(), 0, "no place note after erasing");
  const gone = await save(q, () => press(q, "x"));
  const goneExif = EXIF.read(gone.buf);
  assert.ok(goneExif && goneExif.dateTimeOriginal);
  assert.equal(goneExif.gps, undefined, "the erased place is not printed");
  assert.deepEqual(qErrors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- darkroom step 2 (docs/design/darkroom.md section 9): developing, the viewer, the three prints ---------- */
/* width and height from a PNG's IHDR */
const pngSize = (buf) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];
/* the chunk types of a PNG in order. A print carries pixels only: no eXIf and no text chunk. Do not look for the
   letters "GPS" in the raw bytes (the old check did): IDAT is deflated, so any three bytes can turn up by chance. */
const pngChunks = (buf) => {
  const out = [];
  for (let o = 8; o + 8 <= buf.length;) { const len = buf.readUInt32BE(o); out.push(buf.toString("latin1", o + 4, o + 8)); o += 12 + len; }
  return out;
};
const pngPixelsOnly = (buf) => !pngChunks(buf).some((c) => /^(eXIf|tEXt|zTXt|iTXt)$/.test(c));
/* width and height from a JPEG's SOF0/SOF2 (after APP0 and the Exif APP1, which this walks past) */
const jpegSize = (buf) => {
  let o = 2;
  while (o + 9 < buf.length) {
    if (buf[o] !== 0xff) throw new Error("not a JPEG segment at " + o);
    const m = buf[o + 1];
    if (m === 0xda || m === 0xd9) break;
    const len = buf.readUInt16BE(o + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(o + 7), buf.readUInt16BE(o + 5)];
    o += 2 + len;
  }
  throw new Error("no SOF in the JPEG");
};
/* the EXIF wall clock is the shooting instant at the frame's tz: the same arithmetic runtime/exif.js does */
const exifTime = (taken, tz) => {
  const d = new Date(taken + tz * 60000), p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}:${p(d.getUTCMonth() + 1)}:${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
};
const exifOffset = (tz) => `${tz < 0 ? "-" : "+"}${String(Math.floor(Math.abs(tz) / 60)).padStart(2, "0")}:${String(Math.abs(tz) % 60).padStart(2, "0")}`;

test("darkroom: develop a roll with blank frames, walk it in colour, print single, contact sheet and strip; a re-imported negative reprints byte for byte", { skip, timeout: 240000 }, async (t) => {
  const { p, errors, open } = await camPage(t);
  const fs = await import("node:fs/promises");
  const toast = (re) => p.waitForFunction((s) => { const el = document.getElementById("toast"); return !el.hidden && new RegExp(s).test(el.textContent); }, re.source, { timeout: 20000 });
  const press = async (key) => { await p.keyboard.down(key); await p.waitForTimeout(30); await p.keyboard.up(key); await p.waitForTimeout(60); };
  const save = async (action) => { const [d] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), action()]); return { name: d.suggestedFilename(), buf: await fs.readFile(await d.path()) }; };
  const items = () => p.$$eval("#dk-sheet li", (ls) => ls.map((l) => l.querySelector("span").textContent));
  const head = () => p.textContent("#dk-vno");
  const keyRect = () => p.evaluate(() => { const r = document.getElementById("dk-keys").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });

  /* an 8-frame PORTRAIT roll: 6 shots, then rewound, so frames 7 and 8 are blank */
  await open();
  await p.waitForSelector("#cam-load:not([hidden])");
  await press("ArrowDown");                                          /* 12 -> 8 */
  assert.match(await p.textContent("#roll-count"), /8 张/);
  await press("x");
  await p.waitForSelector("#cam-live-tag:not([hidden])", { timeout: 10000 });
  for (let i = 0; i < 6; i++) {
    await p.click("#cam-shutter");
    await p.waitForFunction(() => document.getElementById("cam-shut").hidden, null, { timeout: 3000 });
    await p.waitForTimeout(120);
  }
  await press("Enter");                                              /* the body menu: rewind now */
  await p.locator("#menu-list li", { hasText: "提前倒片" }).click();
  await p.locator("#menu-list li").first().click();
  await p.waitForSelector("#cam-menu:not([hidden])");
  const id = (await idb.doc(p, "data/users/local/film")).roll;
  await p.locator("#menu-list li", { hasText: "取出胶卷" }).click();
  await toast(/胶卷放进冲洗店的胶卷盒了/);

  /* the darkroom: 冲洗 comes first on an undeveloped roll */
  await p.click("#home-key");
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await p.waitForFunction(() => /人像 400/.test(document.getElementById("dk-list").textContent));
  const boxKeys = await keyRect();
  await press("x");
  assert.deepEqual(await items(), ["冲洗", "起名", "导出底片", "扔掉"], "no debug item without ?debug");
  const t0 = Date.now();
  await press("x");
  await p.waitForSelector("#dk-dev:not([hidden])");
  assert.match(await p.textContent("#dk-dev-step"), /^显影 \d\d\/08$/);
  await press("z"); await press("Enter");                            /* ignored while it develops */
  assert.ok(await p.isVisible("#dk-dev"));
  assert.ok(await p.isHidden("#dk-sheet"));
  await p.waitForSelector("#dk-view:not([hidden])", { timeout: 60000 });
  const took = Date.now() - t0;
  assert.ok(took >= 3500, "the animation runs at least its length: " + took);
  const roll = await idb.doc(p, `data/users/local/rolls/items/${id}`);
  assert.equal(roll.dev.v, 1); assert.equal(roll.dev.seed >>> 0, roll.dev.seed); assert.ok(Math.abs(roll.dev.at - Date.now()) < 120000);
  assert.deepEqual(Object.keys(roll.dev).sort(), ["at", "seed", "v"]);

  /* the viewer: colour, the header names frame, lens and date; ◀▶ walk, the blank frames too */
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  assert.deepEqual(await keyRect(), boxKeys, "the key row keeps its box from the film box to the viewer");
  assert.equal(await p.textContent("#dk-keys .sk-start span"), "出片");
  assert.equal(await p.textContent("#dk-keys .sk-b span"), "返回");
  const colours = await p.evaluate(() => { const c = document.getElementById("dk-vcv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = new Set();
    for (let i = 0; i < d.length; i += 4 * 7) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; });
  assert.ok(colours > 500, "colour on the LCD: " + colours + " colours");
  assert.equal(await head(), "01/08");
  assert.match(await p.textContent("#dk-vinfo"), /\d\d\.\d\d\.\d\d/);
  for (let k = 2; k <= 8; k++) { await press("ArrowRight"); assert.equal(await head(), String(k).padStart(2, "0") + "/08"); }
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  assert.match(await p.textContent("#dk-vinfo"), /全曝光/);
  await press("ArrowRight"); assert.equal(await head(), "08/08", "stops at the end");
  for (let k = 0; k < 7; k++) await press("ArrowLeft");
  assert.equal(await head(), "01/08");

  /* pushing the print: the drag follows the finger, a quarter of the width or a flick turns the page, taps slide too */
  const photoBox = () => p.evaluate(() => { const r = document.getElementById("dk-photo").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const photoPixels = () => p.evaluate(() => { const c = document.getElementById("dk-vcv"), x = c.getContext("2d");
    return [[40, 40], [400, 350], [760, 660]].map(([px, py]) => Array.from(x.getImageData(px, py, 1, 1).data).join(",")); });
  const drag = async (from, to, steps = 8, delay = 0) => {
    const b = await photoBox(), y = b.y + b.h / 2, x0 = b.x + b.w * from, x1 = b.x + b.w * to;
    await p.mouse.move(x0, y); await p.mouse.down();
    for (let i = 1; i <= steps; i++) { await p.mouse.move(x0 + (x1 - x0) * i / steps, y); if (delay) await p.waitForTimeout(delay); }
    await p.mouse.up(); await p.waitForTimeout(280);
  };
  const tapAt = async (at) => { const b = await photoBox(), x = b.x + b.w * at, y = b.y + b.h / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(280); };
  await p.waitForTimeout(300);                       /* the last ◀ has landed */
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  const px01 = await photoPixels();
  await press("ArrowRight"); await p.waitForTimeout(300);
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  assert.equal(await head(), "02/08");
  const px02 = await photoPixels();
  await press("ArrowLeft"); await p.waitForTimeout(300);

  await drag(0.8, 0.3);                              /* left, half the width */
  assert.equal(await head(), "02/08");
  assert.deepEqual(await photoPixels(), px02, "a drag shows the frame the keys show");
  await drag(0.2, 0.7);                              /* right, half the width */
  assert.equal(await head(), "01/08");
  assert.deepEqual(await photoPixels(), px01, "a right drag goes back");
  /* regression: it used to step by where the finger lifted; now it pushes the print */
  await drag(0.75, 0.2);
  assert.equal(await head(), "02/08", "starting right and lifting left still goes on");
  await drag(0.5, 0.4, 10, 40);                      /* 10% of the width, slowly: no quarter, no flick */
  assert.equal(await head(), "02/08", "a short slow drag springs back");
  await drag(0.2, 0.7);
  assert.equal(await head(), "01/08");
  await drag(0.3, 0.8);                              /* past the first print */
  assert.equal(await head(), "01/08", "the first print does not go back");
  for (let k = 0; k < 7; k++) await press("ArrowRight");
  await p.waitForTimeout(300);
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  assert.equal(await head(), "08/08");
  const px08 = await photoPixels();
  await drag(0.8, 0.2);                              /* past the last print */
  assert.equal(await head(), "08/08", "the last print does not go on");
  assert.deepEqual(await photoPixels(), px08);
  await press("ArrowLeft"); await p.waitForTimeout(300);
  assert.equal(await head(), "07/08");
  await tapAt(0.5);
  assert.equal(await head(), "07/08", "a tap in the middle does nothing");
  await tapAt(0.85);
  await p.waitForFunction(() => document.getElementById("dk-vwait").hidden, null, { timeout: 20000 });
  assert.equal(await head(), "08/08", "a tap on the right third steps on");
  assert.deepEqual(await photoPixels(), px08, "the tapped frame is the frame the keys show");
  for (let k = 0; k < 7; k++) await press("ArrowLeft");
  await p.waitForTimeout(300);
  assert.equal(await head(), "01/08");

  await press("x"); assert.ok(await p.isHidden("#dk-sheet"), "A does nothing here");

  /* prints: START opens the menu, B cancels it */
  await press("Enter");
  assert.deepEqual(await items(), ["单张", "全部单张", "印样", "胶片条"]);
  assert.equal(await p.textContent("#dk-keys .sk-b span"), "取消");
  await press("z"); assert.ok(await p.isHidden("#dk-sheet")); assert.ok(await p.isVisible("#dk-view"));
  assert.equal(await p.textContent("#dk-keys .sk-b span"), "返回", "cancelling the print menu puts the viewer's keys back");
  assert.equal(await p.textContent("#dk-keys .sk-start span"), "出片");
  await press("Enter");
  const single = await save(() => press("x"));
  assert.match(single.name, /^lopda-print-\d{8}-portrait-400-001-01\.jpg$/);
  assert.deepEqual([...single.buf.subarray(0, 3)], [0xff, 0xd8, 0xff], "a JPEG from the first byte");
  assert.deepEqual(jpegSize(single.buf), [1600, 1400]);
  const frame1 = roll.frames[0];
  const exif = EXIF.read(single.buf);
  assert.equal(exif.make, "Lo-PDA");
  assert.equal(exif.model, "Lo-PDA");
  assert.equal(exif.software, "Lo-PDA " + RUNTIME_VERSION);
  assert.equal(exif.dateTimeOriginal, exifTime(frame1.taken, frame1.tz), "the shooting day at the shooting tz");
  assert.equal(exif.offsetTimeOriginal, exifOffset(frame1.tz));
  await toast(/照片存好了/);
  /* all singles: one JPEG per non-blank frame, frames 7 and 8 left out, handed over together */
  const batch = [];
  const batchHandler = (d) => {
    const item = { name: d.suggestedFilename() };
    batch.push(item);
    d.path().then((f) => fs.readFile(f)).then((b) => { item.buf = b; }, () => {});
  };
  p.on("download", batchHandler);
  const batchDone = new Promise((resolve, reject) => {
    const tick = setInterval(() => { if (batch.length === 6 && batch.every((b) => b.buf)) { clearInterval(tick); resolve(); } }, 50);
    setTimeout(() => { clearInterval(tick); reject(new Error("only " + batch.length + " batch prints")); }, 120000);
  });
  await press("Enter"); await press("ArrowDown"); await press("x");
  await batchDone;
  p.off("download", batchHandler);
  await toast(/6 张照片存好了/);
  assert.deepEqual(batch.map((b) => b.name), [1, 2, 3, 4, 5, 6].map((n) => "lopda-print-" + batch[0].name.split("-")[2] + "-portrait-400-001-" + String(n).padStart(2, "0") + ".jpg"));
  batch.forEach((b) => { assert.deepEqual([...b.buf.subarray(0, 3)], [0xff, 0xd8, 0xff]); assert.deepEqual(jpegSize(b.buf), [1600, 1400]); });

  await press("Enter"); await press("ArrowDown"); await press("ArrowDown");
  const card = await save(() => press("x"));
  assert.match(card.name, /^lopda-contact-\d{8}-portrait-400-001\.png$/);
  assert.deepEqual(pngSize(card.buf), [1080, 1440]);
  await press("Enter"); await press("ArrowDown"); await press("ArrowDown"); await press("ArrowDown");
  const strip = await save(() => press("x"));
  assert.match(strip.name, /^lopda-strip-\d{8}-portrait-400-001\.png$/);
  assert.deepEqual(pngSize(strip.buf), [200 + 8 * 272 - 16 + 64, 320]);
  assert.ok((await pngColours(strip.buf)).colours.length > 1000, "the strip is in colour");

  /* back to the box: developed, and the menu opens the pictures */
  await press("z");
  await p.waitForSelector("#dk-view", { state: "hidden" });
  assert.match(await p.textContent("#dk-list li.on"), /已冲洗/);
  await press("x");
  assert.deepEqual(await items(), ["看照片", "起名", "导出底片", "扔掉"]);

  /* the negative carries dev: export, throw the roll away, import it, reprint frame 1 */
  await press("ArrowDown"); await press("ArrowDown"); await press("x");
  await p.waitForFunction(() => /彩色原片/.test(document.getElementById("dk-sheet").textContent));
  await press("ArrowUp");
  const neg = await save(() => press("x"));
  await toast(/底片导出了/);
  await press("ArrowDown"); await press("x"); await press("ArrowUp"); await press("x");
  await toast(/扔掉了/);
  assert.equal(await idb.doc(p, `data/users/local/rolls/items/${id}`), null);
  await p.setInputFiles("#dk-file", { name: neg.name, mimeType: "image/png", buffer: neg.buf });
  await toast(/底片放进胶卷盒了/);
  assert.deepEqual((await idb.doc(p, `data/users/local/rolls/items/${id}`)).dev, roll.dev);
  await p.waitForFunction(() => /已冲洗/.test(document.getElementById("dk-list").textContent));
  await press("x"); await press("x");
  await p.waitForSelector("#dk-view:not([hidden])");
  assert.ok(await p.isHidden("#dk-dev"), "a developed roll opens straight to its pictures");
  await press("Enter");
  const again = await save(() => press("x"));
  assert.equal(again.name, single.name);
  assert.ok(again.buf.equals(single.buf), "a reprint is the first print, byte for byte");

  /* ?debug: one more item, a comparison of all seven stocks, and the roll is left as it was */
  const before = await idb.doc(p, `data/users/local/rolls/items/${id}`);
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…", null, { timeout: 8000 });
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^冲洗店$/ }) }).click();
  await p.waitForFunction(() => /已冲洗/.test(document.getElementById("dk-list").textContent));
  await press("x");
  assert.deepEqual(await items(), ["看照片", "起名", "导出底片", "扔掉", "七种片对比"]);
  for (let i = 0; i < 4; i++) await press("ArrowDown");
  const cmp = await save(() => press("x"));
  assert.match(cmp.name, /^lopda-compare-\d{8}-portrait-400-001\.png$/);
  assert.deepEqual(pngSize(cmp.buf), [250 + 4 * 410 + 10, 70 + 7 * 360 + 10]);
  assert.deepEqual(await idb.doc(p, `data/users/local/rolls/items/${id}`), before, "comparing changes nothing");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- the pet (runtime/apps/pet.js; briefs/pet/design.md) ---------- */
const PET_TONES = [[31, 42, 20], [74, 90, 50], [125, 138, 88], [163, 173, 126]].map((t) => t.concat(255).join(","));

/* The owner saw the pet blink out of the room for a second now and then: the look-left/right and head-shake frames were
   empty (shiftX dropped every pixel). Watch the pet's part of the room for 40 s of idle variety, baby and child. */
test("pet: the pet never disappears from the room while it idles", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 10, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.evaluate(() => LP.builtins.find((x) => x.id === "pet").open());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.clock.runFor(4000);
  for (const stage of ["baby", "child"]) {
    if (stage === "child") await p.evaluate(() => LOPDA_DEBUG.pet.setDay(5));
    await p.evaluate(() => {
      const x = document.getElementById("pet-cv").getContext("2d"), o = x.putImageData.bind(x);
      window.__petInk = [];
      x.putImageData = function (im, a, b) {
        const d = im.data; let n = 0;
        for (let y = 55; y < 105; y++) for (let c = 0; c < 162; c++) if (d[(y * 162 + c) * 4] < 40) n++;
        window.__petInk.push(n);
        return o(im, a, b);
      };
    });
    await p.clock.runFor(40000);
    const ink = await p.evaluate(() => window.__petInk);
    const med = ink.slice().sort((a, b) => a - b)[ink.length >> 1];
    assert.ok(ink.length >= 60, stage + ": frames drawn " + ink.length);
    assert.deepEqual(ink.filter((n) => n < med - 100), [], stage + ": a frame without the pet");
  }
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: the first phone feedback - an inert egg, a full screen, a vertical food list, a tap that feeds and A's own label", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const inkPixels = (i) => p.evaluate((i) => {
    const c = document.querySelectorAll(".pet-ikey canvas")[i], d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let j = 0; j < d.length; j += 4) if (d[j] === 31 && d[j + 1] === 42 && d[j + 2] === 20) n++;
    return n;
  }, i);

  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  assert.equal((await save()).stage, "egg");

  /* an egg: no icon row at all (not even faint icons), no soft keys, one quiet line under the room */
  assert.equal((await save()).stage, "egg");
  assert.equal(await p.locator(".pet-ikey").count(), 0, "the egg screen builds no icon buttons");
  assert.ok(await p.isHidden("#pet-icons"), "the icon row is hidden");
  assert.ok(await p.isHidden("#pet-keys"), "the soft keys are hidden");
  assert.equal(await p.locator("#pet-keys .sk").count(), 0, "no soft-key buttons at all");
  assert.ok(await p.locator("#pet-eggline").isVisible(), "the quiet egg line is shown");
  assert.match(await p.locator("#pet-eggline").innerText(), /蛋在暖暖地睡着/);
  assert.ok(await p.isHidden("#pet-panel"));
  /* the crack stage is drawn on the egg itself, and the room keeps its size */
  const eggFrame = await p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    return { room: [c.width, c.height], px: [...d].filter((_, i) => i % 4 === 0).join("") };
  });
  assert.deepEqual(eggFrame.room, [162, 120]);

  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(120);
  assert.equal((await save()).stage, "baby");
  assert.ok(await p.isHidden("#pet-eggline"), "the egg line goes away");
  assert.equal(await p.locator(".pet-ikey").count(), 5, "the icon row is back after the hatch");
  assert.equal(await p.isHidden("#pet-icons"), false);
  assert.equal(await p.isHidden("#pet-keys"), false);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "喂食", "A names 喂食 on the food icon");
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(80);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "玩", "A names 玩 on the play icon");
  await p.keyboard.press("ArrowLeft");
  await p.waitForTimeout(80);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "喂食");
  const framed = await p.evaluate(() => {
    const b = document.querySelector(".pet-ikey.on");
    return { index: [...document.querySelectorAll(".pet-ikey")].indexOf(b), shadow: getComputedStyle(b).boxShadow };
  });
  assert.equal(framed.index, 0, "the selected icon is the framed one");
  assert.match(framed.shadow, /inset/, "selection is the frame, not a tone");

  /* the START menu: 状态 and 纪念品箱 only; the day's pick has no row of its own */
  assert.equal(await p.locator("#pet-keys .sk-start span").innerText(), "菜单", "START says 菜单");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.deepEqual(await p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim())), ["状态", "纪念品箱"]);
  assert.equal(await p.locator("#pet-panel .pet-menu").nth(0).isDisabled(), false, "状态 is always selectable");
  await p.keyboard.press("z");
  assert.ok(await p.isHidden("#pet-panel"), "B closes the menu");

  /* A right after the hatch: it starts hungry, so the first meal is eaten */
  await p.locator(".pet-ikey").nth(0).tap();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("x");
  await p.waitForTimeout(150);
  assert.ok(await p.isHidden("#pet-panel"), "A closes the food panel");
  let s = await save();
  assert.ok(s.lastMeal > 0, "a freshly hatched pet eats its first meal");
  assert.equal(s.hunger, 4, "the meal visibly raised hunger from 2 to 4");

  /* a full pet refuses a meal: it shakes its head once and the panel closes, nothing is eaten */
  await p.locator(".pet-ikey").nth(0).tap();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("x");
  await p.waitForTimeout(150);
  s = await save();
  assert.equal(s.hunger, 5, "a second meal fills it");
  const fullMeal = s.lastMeal;
  await p.locator(".pet-ikey").nth(0).tap();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("x");
  await p.waitForTimeout(150);
  assert.ok(await p.isHidden("#pet-panel"), "a full pet closes the food panel");
  s = await save();
  assert.equal(s.lastMeal, fullMeal, "a full pet refuses the meal");
  assert.equal(s.hunger, 5, "hunger stays full");

  /* ArrowDown then A eats a snack, even at full joy */
  await p.locator(".pet-ikey").nth(0).tap();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("x");
  await p.waitForTimeout(150);
  s = await save();
  assert.equal(s.today.snacks, 1, "ArrowDown + A eats a snack");
  assert.ok(await p.isHidden("#pet-panel"));

  /* a tap on 吃饭 feeds once the pet is no longer full: six awake hours in the afternoon leave hunger at 4 */
  await p.clock.setSystemTime(new Date(2026, 9, 11, 18, 0));
  await p.evaluate(() => LOPDA_DEBUG.pet.advance(6));
  /* the afternoon may have crossed the day's outing hour: let any short walk-back finish first */
  await p.waitForTimeout(700);
  await p.waitForFunction(() => !LOPDA_DEBUG.pet.save().today.outPhase, null, { timeout: 10000 });
  assert.ok((await save()).hunger < 5, "the afternoon made it a little hungry");
  await p.locator(".pet-ikey").nth(0).tap();
  await p.waitForSelector("#pet-panel:not([hidden])");
  const meal = p.locator("#pet-panel .pet-choice").nth(0);
  assert.match(await meal.innerText(), /吃饭/);
  await meal.tap();
  await p.waitForTimeout(150);
  s = await save();
  assert.ok(s.lastMeal > 0, "a tap on 吃饭 feeds");
  assert.ok(await p.isHidden("#pet-panel"));

  /* on the iPhone 13 the four soft keys sit on the LCD's bottom edge, the icons right above, and nothing scrolls */
  const measure = () => p.evaluate(() => {
    const el = document.getElementById("screen"), v = document.getElementById("v-pet");
    const r = el.getBoundingClientRect(), b = parseFloat(getComputedStyle(el).borderBottomWidth) || 0;
    const keys = document.getElementById("pet-keys").getBoundingClientRect();
    const icons = document.getElementById("pet-icons").getBoundingClientRect();
    const cv = document.getElementById("pet-cv").getBoundingClientRect();
    return {
      lcd: [el.clientWidth, el.clientHeight],
      gap: r.bottom - b - keys.bottom,
      keysTop: keys.top, keysBottom: keys.bottom, iconsBottom: icons.bottom,
      scrollH: v.scrollHeight, scrollW: v.scrollWidth, w: v.clientWidth, h: v.clientHeight,
      room: [cv.width, cv.height]
    };
  });
  let m = await measure();
  assert.ok(m.lcd[0] >= 331 && m.lcd[1] > 359, `the iPhone 13 LCD is taller than the smallest one (${m.lcd})`);
  assert.ok(m.gap >= -0.5 && m.gap <= 2, `the soft keys sit on the screen's bottom (${m.gap} px)`);
  assert.ok(Math.abs(m.iconsBottom - m.keysTop) <= 1, "the icon row is right above the soft keys");
  assert.ok(m.scrollH <= m.h && m.scrollW <= m.w, `no scrolling (${m.scrollW}x${m.scrollH} in ${m.w}x${m.h})`);
  assert.deepEqual(m.room, [324, 240], "the room keeps 2 CSS px a room pixel");

  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  m = await measure();
  assert.deepEqual(m.lcd, [331, 359], "the smallest LCD");
  assert.ok(m.gap >= -0.5 && m.gap <= 2, `the soft keys sit on the 331 x 359 screen's bottom (${m.gap} px)`);
  assert.ok(m.scrollH <= m.h && m.scrollW <= m.w, "still no scrolling at 331 x 359");
  assert.deepEqual(m.room, [324, 240]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: hatch, meal, wash, look, the light at night, travel and the postcard; four tones only; fits 331 wide", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); } };
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  const avgRooms = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { s += d[i]; n++; }
    return s / n;
  });
  await openPet();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  assert.equal((await save()).stage, "egg");
  assert.ok(await p.isHidden("#pet-keys"), "an egg has no soft keys");
  assert.equal(await p.locator(".pet-ikey").count(), 0, "an egg has no icon row");
  /* an egg left alone for days does not travel or have an outing */
  const egg = await p.evaluate(() => LOPDA_DEBUG.pet.advance(96));
  assert.equal(egg.stage, "egg");
  assert.equal(egg.travel, false);
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  assert.equal((await save()).stage, "baby");

  /* food: a two-item vertical choice; the soft keys say what the sub-screen does */
  await p.locator(".pet-ikey").nth(0).click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /吃什么/);
  assert.match(await p.locator("#pet-panel").innerText(), /上下选/);
  assert.equal(await p.locator(".sk-start").isDisabled(), true);
  assert.equal(await p.locator(".sk-a span").innerText(), "选");
  assert.equal(await p.locator(".sk-b span").innerText(), "返回");
  /* freshly hatched it is hungry: the first meal visibly works */
  await key("a");
  let s = await save();
  assert.ok(s.lastMeal > 0, "a freshly hatched pet eats a meal");
  assert.equal(s.hunger, 4, "hunger goes from 2 to 4");
  assert.ok(await p.isHidden("#pet-panel"));
  assert.equal(await p.locator(".sk-a span").innerText(), "喂食");
  /* ArrowDown picks the snack, A eats it even at full joy */
  await p.locator(".pet-ikey").nth(0).click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await key("a");
  s = await save();
  assert.equal(s.today.snacks, 1, "a snack was eaten");
  assert.ok(await p.isHidden("#pet-panel"));

  /* wash is the water icon (third) */
  const close = (await save()).close;
  await p.locator(".pet-ikey").nth(2).click();
  s = await save();
  assert.equal(s.mess, 0);
  assert.ok(s.close > close);

  /* look from the START menu, then long-press A: the runtime's two-step confirm, every button 44 px; B goes back */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(0).click();
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/);
  await p.evaluate(() => LOPDA_DEBUG.setButton("a", true));
  await p.waitForTimeout(750);
  await p.evaluate(() => LOPDA_DEBUG.setButton("a", false));
  let buttons = await p.$$eval("#pet-confirm .btn", (b) => b.map((x) => x.getBoundingClientRect().height));
  assert.ok(buttons.length >= 1 && buttons.every((h) => h >= 44), "the restart button is 44 px: " + buttons);
  await key("a");                      /* arms the runtime confirmation */
  buttons = await p.$$eval("#pet-confirm .btn", (b) => b.map((x) => x.getBoundingClientRect().height));
  assert.ok(buttons.length >= 2 && buttons.every((h) => h >= 44), "confirm / cancel are 44 px: " + buttons);
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));


  /* the call icon is dark while all is well and ink once it wants food; 叫它 gets a visible look */
  const inkPixels = (i) => p.evaluate((i) => {
    const c = document.querySelectorAll(".pet-ikey canvas")[i], d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let j = 0; j < d.length; j += 4) if (d[j] === 31 && d[j + 1] === 42 && d[j + 2] === 20) n++;
    return n;
  }, i);
  const callMid = await inkPixels(4);
  assert.equal(callMid, 0, "the call icon is not ink when it wants nothing");
  await p.locator(".pet-ikey").nth(4).click();
  await p.waitForTimeout(100);
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.spot())).act, "surprised", "called with nothing to want, it looks up");
  await p.evaluate(() => LOPDA_DEBUG.pet.advance(40));
  const hungry = (await save()).hunger;
  assert.ok(hungry <= 1, "40 hours without a meal makes it hungry: " + hungry);
  assert.ok(await inkPixels(4) > callMid, "the call icon turns ink when it wants something");
  /* hungry now, the same A eats a meal */
  await p.locator(".pet-ikey").nth(0).click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  assert.ok((await save()).lastMeal > 0 || (await p.evaluate(() => LOPDA_DEBUG.pet.spot().phase)) !== "", "the meal is taken (or queued behind the wake walk)");
  assert.ok(await p.isHidden("#pet-panel"));
  /* the morning wake and the queued meal finish first: it eats on its way back from the bed */
  await p.clock.runFor(12000);
  await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.spot().phase), "", "the queued meal has finished");

  /* 21:00 with the light off is a darker room; it walks back to the bed first, never teleports */
  await p.clock.setSystemTime(new Date(2026, 9, 11, 21, 0));
  await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").lang());
  const bright = await avgRooms();
  await p.locator(".pet-ikey").nth(3).click();
  assert.equal((await save()).light, false);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.spot().zz), false, "awake while it walks to bed");
  await p.clock.runFor(4000);
  await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.spot().zz), true, "back in bed");
  const dark = await avgRooms();
  assert.ok(dark < bright - 10, `the room got darker (${bright} -> ${dark})`);

  /* 80 hours away: the empty room and the sign; A brings it in with a postcard */
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.advance(80).travel), true);
  await p.click("#home-key");
  await openPet();
  assert.ok(await p.locator("#pet-away").isVisible());
  assert.match(await p.locator("#pet-away").innerText(), /去远行了/);
  await key("a");
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().travel === false);
  assert.equal(await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").tag()), "带回了");

  /* the box: the postcard is the newest page (the day may also have brought its outing souvenir), a real
     16 x 16 picture, and the souvenir document; paging right reaches the postcard */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();
  assert.equal(await p.locator(".pet-tile").count() >= 1, true, "the box opens on a picture grid");
  const grid = await p.locator("#pet-panel").innerText();
  assert.match(grid, /\d{4}年\d+月/, "the grid names the month");
  assert.match(grid, /\d+\/\d+/, "and the page");
  await key("a");                                            /* the newest souvenir is the first tile */
  const box = await p.locator("#pet-panel").innerText();
  assert.match(box, /明信片/);
  const picture = await p.evaluate(() => {
    const c = document.querySelector(".pet-souvcv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 4) set.add([d[i], d[i + 1], d[i + 2]].join(","));
    return [...set];
  });
  assert.ok(picture.length >= 2, "the souvenir is a picture, not a blank square: " + picture);
  const souv = await idb.under(p, "data/users/local/pet/souvenirs");
  const post = souv.find((s) => s.name && s.name.zh === "明信片");
  assert.ok(post, "the postcard is stored");
  assert.equal(post.name.en, "Postcard");
  assert.equal(post.ai, false);
  assert.equal(post.px.length, 256);
  assert.equal(await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").tag()), "");

  /* every canvas on the screen is four-tone only */
  const colours = await p.evaluate(() => {
    const out = new Set();
    document.querySelectorAll("#v-pet canvas").forEach((c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) out.add([d[i], d[i + 1], d[i + 2], d[i + 3]].join(","));
    });
    return [...out];
  });
  assert.deepEqual(colours.filter((c) => !PET_TONES.includes(c)), [], "no fifth colour");

  /* the hardware view: the LCD is exactly 331 x 359 on a small phone (375 x 587 browser), no scrolling,
     five 44 px icons, the room at 2 px a pixel */
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  const fit = await p.evaluate(() => {
    const v = document.getElementById("v-pet"), cv = document.getElementById("pet-cv"), s = document.getElementById("screen");
    return {
      screen: [s.clientWidth, s.clientHeight],
      w: v.clientWidth, scrollH: v.scrollHeight, clientH: v.clientHeight, scrollW: v.scrollWidth,
      room: [cv.getBoundingClientRect().width, cv.getBoundingClientRect().height],
      icons: [...document.querySelectorAll(".pet-ikey")].map((b) => {
        const r = b.getBoundingClientRect();
        return [r.width, r.height, r.left, r.top, r.bottom];
      })
    };
  });
  assert.deepEqual(fit.screen, [331, 359], "the smallest LCD");
  assert.ok(Math.abs(fit.w - 331) <= 1, "331 px wide LCD: " + fit.w);
  assert.ok(fit.scrollH <= fit.clientH, `the view does not scroll (${fit.scrollH} <= ${fit.clientH})`);
  assert.ok(fit.scrollW <= fit.w);
  assert.deepEqual(fit.room, [324, 240]);
  assert.equal(fit.icons.length, 5);
  for (const [w, h, left, top, bottom] of fit.icons) {
    assert.ok(w >= 44 && h >= 44, `icon target ${w} x ${h}`);
    assert.ok(left >= 0 && top >= 0 && bottom <= 587, "icon visible");
  }

  /* the box's seen marker is saved: after a reload the tag stays away and the postcard is still there */
  const seen = await p.evaluate(() => LOPDA_DEBUG.pet.save().boxSeen);
  assert.ok(seen >= 1, "boxSeen counts every souvenir, including the day's outing: " + seen);
  let petDoc = null;
  for (let i = 0; i < 100; i++) {
    petDoc = await idb.doc(p, "data/users/local/pet");
    if (petDoc && petDoc.boxSeen === seen) break;
    await p.waitForTimeout(50);
  }
  assert.equal(petDoc.boxSeen, seen, "boxSeen is stored");
  await p.click("#home-key");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForFunction((n) => window.LOPDA_DEBUG && LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save() && LOPDA_DEBUG.pet.save().boxSeen === n, seen);
  assert.equal(await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").tag()), "", "the tag stays cleared after a reload");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, seen);
  await openPet();
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();
  assert.match(await p.locator("#pet-panel").innerText(), /\d{4}年\d+月/);
  await key("a");                                            /* the newest picture is first */
  assert.match(await p.locator("#pet-panel").innerText(), /明信片/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});


/* ---------- pet, part D2: the pick of the day and the props (no program is opened from the pet) ---------- */
test("pet: the props - a date pick shows its flag and opens nothing, a word pick's card opens on a tap and shows the word, an old film pick still draws", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });   /* 09:00: no automatic outing (its hours start at 10) */
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); } };
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  const openMenu = async () => {
    await p.locator("#pet-keys .sk-start").click();
    await p.waitForSelector("#pet-panel:not([hidden])");
  };
  const menuRows = () => p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim()));
  /* the prop is the only difference between no pick and this pick: same frame, same pet */
  const propDiff = (kind) => p.evaluate((kind) => {
    const cv = document.getElementById("pet-cv"), x = cv.getContext("2d");
    LOPDA_DEBUG.pet.forcePick(null);
    const a = x.getImageData(0, 0, cv.width, cv.height).data.slice();
    LOPDA_DEBUG.pet.forcePick(kind);
    const b = x.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 0; i < b.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
    return n;
  }, kind);
  /* a short tap on the prop's own box, placed by the same resolver the room draws with */
  const tapProp = async () => {
    const at = await p.evaluate(() => LOPDA_DEBUG.pet.spot().prop);
    assert.ok(at, "the prop is placed in the room");
    const box = await p.locator("#pet-cv").boundingBox();
    await p.mouse.click(box.x + (at.x + at.w / 2) * box.width / 162, box.y + (at.y + at.h / 2) * box.height / 120);
    await p.waitForTimeout(200);
  };
  await openPet();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());

  /* the date flag's digits sit centred in the doubled flag: one digit 3..7, two digits 1..11 */
  const flags = await p.evaluate(() => {
    const base = window.LopdaPetArt.PACKS.chip.props.flagBlank;
    const cols = (g) => {
      let lo = 99, hi = -1;
      for (let r = 0; r < base.length; r++) for (let c = 0; c < base[r].length; c++) {
        if (g[r][c] !== base[r][c]) { lo = Math.min(lo, c); hi = Math.max(hi, c); }
      }
      return [lo, hi];
    };
    return { one: cols(LOPDA_DEBUG.pet.flag(7)), two: cols(LOPDA_DEBUG.pet.flag(24)) };
  });
  assert.deepEqual(flags.one, [3, 7], "one digit is centred in the flag field");
  assert.deepEqual(flags.two, [1, 10], "two digits start at the left; the last column is already the ink border");

  /* the START menu is two rows, and a pick has no row of its own */
  await p.evaluate(() => LOPDA_DEBUG.pet.forcePick("date"));
  assert.ok(await propDiff("date") > 0, "the date pick puts its flag in the room");
  await openMenu();
  assert.deepEqual(await menuRows(), ["状态", "纪念品箱"], "two rows only: no 信");
  assert.equal(await p.locator("#pet-panel .pet-dot").count(), 0, "no mail dot");
  assert.equal(await p.locator("#pet-panel .pet-menu").nth(0).isDisabled(), false, "状态 is selectable");
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/, "A opens 状态, not a calendar");
  assert.ok(await p.isHidden("#v-cal"), "the date pick opens no calendar");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));

  /* a tap on the flag only asks 去看看 (issue #375: a short tap does what the long press does); B says no, and the pick is
     not used */
  await tapProp();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /万年历/, "the tap asks before it goes anywhere");
  assert.ok(await p.isHidden("#v-cal"), "a tap on the flag opens no calendar");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));
  assert.equal((await save()).today.used, false, "so the date pick is never used");

  /* word: a tap elsewhere in the room opens nothing; a tap on the card turns it over */
  await p.evaluate(() => LOPDA_DEBUG.pet.forcePick("word"));
  const word = (await save()).today.pick.word;
  const box0 = await p.locator("#pet-cv").boundingBox();
  await p.mouse.click(box0.x + 5 * box0.width / 162, box0.y + 5 * box0.height / 120);
  await p.waitForTimeout(150);
  assert.ok(await p.isHidden("#pet-panel"), "a tap away from the card opens nothing");
  await tapProp();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.ok((await p.locator("#pet-panel").innerText()).includes(word), "the card shows the word: " + word);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "查");
  await key("a");
  await p.waitForFunction(() => !!document.querySelector(".pet-meaning"), null, { timeout: 15000 });
  assert.ok((await p.locator(".pet-meaning").innerText()).length > 0, "a meaning or 没找到意思 is shown");
  assert.equal((await save()).today.used, true, "the word pick is used");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));
  await openMenu();
  assert.deepEqual(await menuRows(), ["状态", "纪念品箱"], "a word pick does not add a row");
  await key("b");

  /* an old save from before the update: its film pick is kept, draws its prop and opens nothing */
  const old = await save();
  old.today.pick = { kind: "film" };
  old.today.picked = true;
  old.today.used = false;
  old.today.shown = "film";
  old.today.day = await p.evaluate(() => window.LopdaPet.dayKey(Date.now(), -new Date().getTimezoneOffset()));
  await idb.setDoc(p, "data/users/local/pet", old);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet();
  const kept = await save();
  assert.equal(kept.today.pick.kind, "film", "an old film pick is kept, not deleted");
  assert.ok((await p.evaluate(() => LOPDA_DEBUG.pet.spot())).prop, "and still draws its prop");
  await tapProp();
  assert.ok(await p.isHidden("#v-dark"), "a tap on the film opens no darkroom");
  assert.equal((await save()).today.used, false, "and the old pick is never used");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});
/* ---------- pet, reward: usage in other programs is read again when the screen opens ---------- */
test("pet: using the dictionary after a visit earns one joy when it next opens, and only once", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const boot = () => p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  await openPet();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(1200);          /* let the hatch open's debounced save land before writing the store */
  /* a known low joy, written through the store so the page reloads just as a real next visit would */
  const s = await save();
  s.joy = 2;
  await idb.setDoc(p, "data/users/local/pet", s);
  await p.reload({ waitUntil: "networkidle" });
  await boot();
  await openPet();
  assert.equal((await save()).joy, 2);

  /* an evening in the dictionary, then back to the pet: the fresh usage count is seen on enter */
  await p.click("#home-key");
  await p.waitForTimeout(1000);          /* the pet's own open count is flushed before the test writes usage */
  await idb.setDoc(p, "data/users/local/usage", { counts: { dict: 1 } });
  await openPet();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().joy === 3, null, { timeout: 5000 });
  assert.equal((await save()).today.rewarded, true);

  /* a second open the same day adds nothing */
  await p.click("#home-key");
  await openPet();
  await p.waitForTimeout(300);
  assert.equal((await save()).joy, 3, "one joy a day at most");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- pet, part E: the AI souvenir ---------- */
test("pet: one AI souvenir a day, valid or silently built-in, never a note, date name or book title", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });   /* 09:00: no automatic outing */
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const boot = () => p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  const installAi = (answer) => p.evaluate((answer) => {
    window.__aiCalls = [];
    window.LP.ai = {
      on: function () { return true; },
      err: function () { return ""; },
      watch: function () {},
      ask: function (o) {
        window.__aiCalls.push(o);
        var pr = Promise.resolve(answer);
        pr.stop = function () {};
        return pr;
      }
    };
  }, answer);
  const beside = async () => idb.under(p, "data/users/local/pet/souvenirs");
  const waitOuting = () => p.waitForFunction(() => {
    const s = LOPDA_DEBUG.pet.save();
    return s && s.today && s.today.outPhase === "" && s.today.back === true;
  }, null, { timeout: 20000 });

  /* the forbidden data is really there, so the prompt's silence means something */
  await idb.setDoc(p, "data/users/local/dict", { order: ["ecdict"], disabled: [], history: [], words: [{ w: "星", t: Date.now() }] });
  await idb.setDoc(p, "data/users/local/notes/items/secret1", {
    body: "妈妈生日\n紫色海豚今晚出现在码头", created: Date.now(), updated: Date.now()
  });
  await idb.setDoc(p, "data/users/local/calendar/days/mama", { name: "妈妈生日", month: 10, day: 12, lunar: false, leap: false });
  await idb.setDoc(p, "data/users/local/reader/books/secretbook", {
    title: "秘密书名", author: "", lang: "zh", chars: 1000, lens: 1, imgs: 0, added: Date.now() - 9 * 86400000,
    opened: Date.now() - 8 * 86400000, pos: { ch: 0, p: 0, c: 0 }, pct: 10, marks: []
  });
  /* the egg's born time is chosen so tomorrow's weekly roll brings a built-in souvenir, so the garbage-answer day
     checks the fallback without depending on how many seconds the boot took */
  const egg = await p.evaluate(() => {
    const P = window.LopdaPet, start = Date.now(), day = new Date(start + 86400000);
    const key = P.dayKey(day.getTime(), -day.getTimezoneOffset());
    for (let k = 0; k < 300; k++) {
      const s = P.fresh(start - k * 1000, P.rng(77));
      s.care = 1;                                         /* kept well: the mood multiplier is 1 */
      if (!P.outingToday(s, key)) continue;
      const seed = (P.daySeed(s.born, key) ^ 0x5bd1e995) >>> 0;
      if (P.rng(seed)() >= P.souvenirLocalChance(s)) continue;
      s.last = start;
      return s;
    }
    return null;
  });
  assert.ok(egg, "found an egg whose next day's weekly roll brings a souvenir");
  await idb.setDoc(p, "data/users/local/pet", egg);
  await p.reload({ waitUntil: "networkidle" });
  await boot();
  await p.waitForFunction(() => LP.dict && LP.dict.bookSummary && LP.dict.bookSummary().n === 1);
  await p.waitForFunction(() => LP.calendar && LP.calendar.upcoming(7).some((d) => d.in === 1));

  /* one valid, fenced answer */
  const answer = "```json\n" + JSON.stringify({ name: { zh: "夜灯", en: "Night lamp" }, line: { zh: "一小块夜里的光。", en: "A little light from the night." }, px: Array(16).fill("0123012301230123") }) + "\n```";
  await installAi(answer);
  await openPet();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.picked === true, null, { timeout: 10000 });
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  assert.equal((await save()).today.ai, true, "today.ai is written before the answer");
  /* the empty room says why, and A promises nothing it cannot do (issue 372) */
  assert.ok(await p.locator("#pet-away").isVisible(), "the out sign is up");
  assert.match(await p.locator("#pet-away").innerText(), /出门散步了|Out for a walk/);
  assert.doesNotMatch(await p.locator("#pet-keys .sk-a").innerText(), /喂食|Feed/, "no feed label while it is out");
  await waitOuting();
  let docs = await beside();
  const aiSouv = docs.find((d) => d.ai === true);
  assert.ok(aiSouv, "the AI souvenir is in the box with ai:true");
  assert.equal(aiSouv.name.zh, "夜灯");
  assert.equal(aiSouv.name.en, "Night lamp");
  assert.equal(aiSouv.line.zh, "一小块夜里的光。");
  assert.equal(aiSouv.line.en, "A little light from the night.");
  assert.equal(aiSouv.px.length, 256);
  const calls = await p.evaluate(() => window.__aiCalls.map((c) => JSON.stringify(c.messages)));
  assert.equal(calls.length, 1, "one call for the day");
  assert.ok(calls[0].includes("星"), "the one word-book word is sent");
  for (const secret of ["妈妈生日", "紫色海豚", "秘密书名", "secret1"]) assert.ok(!calls[0].includes(secret), "never sends " + secret);

  /* a reload on the same day never asks again; the souvenir already saved is brought in again, not duplicated */
  await p.reload({ waitUntil: "networkidle" });
  await boot();
  await installAi(answer);
  await openPet();
  const before = (await beside()).length;
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await waitOuting();
  const afterReload = await beside();
  assert.equal(afterReload.length, before, "one souvenir for the day, not two");
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 0, "no second AI call on the same day");
  assert.equal(afterReload.sort((a, b) => b.at - a.at)[0].ai, true, "the AI souvenir is the day's one");

  /* a new day with a garbage answer: the call is made once and the built-in one comes back */
  await p.clock.setSystemTime(new Date(2026, 9, 12, 9, 0));
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.day === "2026-10-12", null, { timeout: 10000 });
  await installAi("this is not JSON");
  /* the AI gate and the fallback both want a well-kept pet: feed it so the weekly roll keeps its full chance */
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 5));
  const beforeBad = (await beside()).length;
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  assert.equal((await save()).today.ai, true);
  await waitOuting();
  const afterBad = await beside();
  assert.equal(afterBad.length, beforeBad + 1);
  assert.equal(afterBad.sort((a, b) => b.at - a.at)[0].ai, false, "invalid JSON falls back silently");
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 1, "the bad day still made one call");

  /* the one line Settings shows under ai.note */
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.locator("#v-settings:not([hidden])").waitFor();
  assert.match(await p.locator('#v-set-ai p[data-i18n="ai.pet"]').textContent(), /宠物每天出门时会发出/);

  /* leaving during a hung ask keeps it for the day: its own 30 s cap ends it, not the HOME key */
  await p.clock.setSystemTime(new Date(2026, 9, 13, 9, 0));
  await p.click("#home-key");
  await openPet();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.day === "2026-10-13", null, { timeout: 10000 });
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 5));
  await p.evaluate(() => {
    window.__hangCalled = 0; window.__stopped = 0;
    window.LP.ai = {
      on: function () { return true; }, err: function () { return ""; }, watch: function () {},
      ask: function () {
        window.__hangCalled++;
        var pr = new Promise(function () {});
        pr.stop = function () { window.__stopped++; };
        return pr;
      }
    };
  });
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForFunction(() => window.__hangCalled === 1, null, { timeout: 5000 });
  await p.click("#home-key");
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__stopped), 0, "leaving does not abort the day's one AI request");
  await p.clock.runFor(31000);
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__stopped), 1, "its own 30 s cap is what stops it");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: one AI souvenir a day survives leaving during the outing", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const docs = () => idb.under(p, "data/users/local/pet/souvenirs");
  const answer = JSON.stringify({ name: { zh: "夜灯", en: "Night lamp" }, line: { zh: "一小块夜里的光。", en: "A little light from the night." }, px: Array(16).fill("0123012301230123") });
  /* the answer is held until the test lets it go, so HOME really lands during the request */
  await p.evaluate(() => {
    window.__aiCalls = 0; window.__stopped = 0; window.__aiResolve = null;
    window.LP.ai = {
      on: function () { return true; }, err: function () { return ""; }, watch: function () {},
      ask: function () {
        window.__aiCalls++;
        var pr = new Promise(function (res) { window.__aiResolve = res; });
        pr.stop = function () { window.__stopped++; };
        return pr;
      }
    };
  });
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(150);
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 5));
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForFunction(() => !!window.__aiResolve, null, { timeout: 10000 });
  let s = await save();
  assert.equal(s.today.ai, true, "today.ai is written before the answer");
  assert.equal(s.today.outPhase, "out", "the outing is on screen");
  assert.equal((await docs()).length, 0, "no souvenir yet");

  /* HOME in the middle of the outing: the request belongs to the day, not to the view */
  await p.click("#home-key");
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__stopped), 0, "leaving does not abort the day's one AI request");
  await p.clock.runFor(1000);                              /* the home screen's background day starts and waits */
  await p.waitForTimeout(300);
  assert.equal((await docs()).length, 0, "no built-in fallback while the answer is still coming");
  s = await save();
  assert.equal(s.today.outPhase, "out", "the day is still waiting for its one answer");

  await p.evaluate((a) => window.__aiResolve(a), answer);
  let list = [];
  for (let i = 0; i < 100; i++) {
    list = await docs();
    if (list.length) break;
    await p.waitForTimeout(100);
  }
  assert.equal(list.length, 1, "the AI souvenir is saved after leaving");
  assert.equal(list[0].ai, true, "the answer is the souvenir, not the built-in fallback");
  assert.equal(list[0].name.zh, "夜灯");
  assert.equal(list[0].name.en, "Night lamp");
  assert.equal(await p.evaluate(() => window.__aiCalls), 1, "one call for the day");
  assert.equal(await p.evaluate(() => window.__stopped), 0, "the answer arrived before the 30 s cap");
  await p.waitForFunction(() => {
    const x = LOPDA_DEBUG.pet.save();
    return x && x.today && x.today.outPhase === "back";
  }, null, { timeout: 5000 });
  s = await save();
  assert.ok(s.today.outSouv, "today names the souvenir the walk-back brings");
  assert.equal(s.today.back, false, "the short walk-back is left for the next visit");

  /* opening the pet plays the walk-back and marks the day without a second souvenir */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 8000 });
  assert.equal((await docs()).length, 1, "one souvenir for the day, not two");
  assert.equal(await p.evaluate(() => window.__aiCalls), 1, "and still one call");

  /* the next day: the souvenir is written when the walk-back starts, so HOME during those two seconds keeps it */
  await p.clock.setSystemTime(new Date(2026, 9, 12, 9, 0));
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.day === "2026-10-12", null, { timeout: 10000 });
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 5));
  await p.evaluate(() => { window.__aiResolve = null; });
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForFunction(() => !!window.__aiResolve, null, { timeout: 10000 });
  await p.evaluate((a) => window.__aiResolve(a), answer);
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.outPhase === "back", null, { timeout: 10000 });
  let two = [];
  for (let i = 0; i < 100; i++) {
    two = await docs();
    if (two.length === 2) break;
    await p.waitForTimeout(100);
  }
  assert.equal(two.length, 2, "the walk-back's souvenir was written as it began");
  assert.equal(two.filter((d) => d.ai === true).length, 2, "both are the AI line's finds");
  s = await save();
  assert.ok(s.today.outSouv, "today already names the saved souvenir");
  const souvId = s.today.outSouv;
  await p.click("#home-key");                              /* HOME inside the two-second walk-back */
  await p.waitForTimeout(300);
  s = await save();
  assert.equal(s.today.outPhase, "back", "the walk-back is still waiting");
  assert.equal(s.today.back, false, "the day is not marked done");
  assert.equal(s.today.outSouv, souvId, "and the souvenir is kept");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 8000 });
  assert.equal((await docs()).length, 2, "the walk-back wrote no second copy");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: an empty-handed outing marks the day done, writes no souvenir, and stays empty after a reload", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  /* a baby with a known born time, on a day whose outing is real and whose weekly roll says no: the first draw of
     outingSouvenir's own seed is what the page computes, so the test picks a day rather than stubbing the rule */
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet;
    const d = new Date(); d.setHours(9, 0, 0, 0);
    const start = d.getTime(), born = start - 5 * 86400000;
    const s = P.fresh(born, P.rng(77));
    s.stage = "baby"; s.opened = 2; s.hunger = 4; s.joy = 4; s.lastDay = null; s.name = "芯仔";
    for (let i = 0; i < 60; i++) {
      const t = start + i * 86400000, dt = new Date(t);
      const key = P.dayKey(t, -dt.getTimezoneOffset());
      const o = P.outingToday(s, key);
      if (!o) continue;
      const seed = (P.daySeed(s.born, key) ^ 0x5bd1e995) >>> 0;
      if (P.rng(seed)() < P.souvenirLocalChance(s)) continue;
      return { save: s, key, hour: o.hour, at: t, outingAt: new Date(t).setHours(o.hour, 5, 0, 0) };
    }
    return null;
  });
  assert.ok(plan, "found a day with an outing and an empty weekly roll");
  plan.save.last = plan.at;
  plan.save.today.day = null;
  plan.save.boxSeen = 0;
  await idb.setDoc(p, "data/users/local/pet", plan.save);

  /* boot at the outing hour with the pet screen closed: the background path decides the empty day */
  await p.clock.setSystemTime(new Date(plan.outingAt));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForFunction((hour) => {
    const s = LOPDA_DEBUG.pet.save();
    return s && s.today && s.today.out === hour;
  }, plan.hour, { timeout: 10000 });
  let save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.today.back, false, "not back yet: the walk-back is left for the next visit");
  assert.equal(save.today.outPhase, "back");
  assert.equal(save.today.outLeft, 4);
  assert.equal(save.today.outSouv, null, "an empty day brings no souvenir id");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "no souvenir document was written");

  /* opening plays the normal walk-back and marks the day done without asking for a write */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 8000 });
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.today.out, plan.hour);
  assert.equal(save.today.outPhase, "");
  assert.equal(save.today.outSouv, null);
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "still no souvenir after the walk-back");

  /* a reload keeps the day done and still empty */
  await p.click("#home-key");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForFunction(() => window.LOPDA_DEBUG && LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.today.out, plan.hour, "the day stays done");
  assert.equal(save.today.back, true);
  assert.equal(save.today.outPhase, "");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "the empty day never becomes a souvenir day");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});


test("pet: an unhappy pet skips the AI line and comes back empty-handed, before and after a reload", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");

  /* An unhappy pet with care 0.1, on a day whose AI gate fails and whose built-in roll would otherwise pass: an
     empty-handed answer here proves the failed gate did not fall back to the weekly roll. */
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet;
    const d = new Date(); d.setHours(9, 0, 0, 0);
    const start = d.getTime(), born = start - 5 * 86400000;
    const s = P.fresh(born, P.rng(77));
    s.stage = "baby"; s.opened = 2; s.name = "芯仔"; s.hunger = 1; s.joy = 1; s.mess = 2; s.care = 0.1;
    for (let i = 0; i < 2000; i++) {
      const t = start + i * 86400000, dt = new Date(t);
      const key = P.dayKey(t, -dt.getTimezoneOffset());
      const o = P.outingToday(s, key);
      if (!o) continue;
      if (P.aiSouvenirAllowed(s.born, key, s.care)) continue;
      const seed = (P.daySeed(s.born, key) ^ 0x5bd1e995) >>> 0;
      const local = P.souvenirLocalChance(s) * P.souvenirMood(s.care);
      if (P.rng(seed)() >= local) continue;               /* a fallback would still be empty here, so this day shows it */
      s.last = t;
      s.today = { day: key, shown: null, shownYesterday: null, picked: false, pick: null, used: false,
        rewarded: false, ai: false, out: null, back: false, snacks: 0, pats: 0, played: 0, burp: false,
        shelf: false, cared: true, outEmpty: false };
      s.lastDay = null; s.boxSeen = 0;
      return { save: s, key, hour: o.hour, at: t, outingAt: new Date(t).setHours(o.hour, 5, 0, 0) };
    }
    return null;
  });
  assert.ok(plan, "found an unhappy day whose AI gate fails and whose built-in roll would pass");

  await p.addInitScript(() => {
    window.__aiCalls = [];
    const fake = {
      on: () => true, err: () => "", watch: () => {},
      ask: (o) => { window.__aiCalls.push(o); const pr = Promise.resolve("{}"); pr.stop = () => {}; return pr; }
    };
    let lp;
    Object.defineProperty(window, "LP", {
      configurable: true,
      get() { return lp; },
      set(v) { lp = v; try { Object.defineProperty(v, "ai", { configurable: true, get() { return fake; }, set() {} }); } catch (e) {} }
    });
  });
  await idb.setDoc(p, "data/users/local/pet", plan.save);

  /* boot at the outing hour with the pet closed: the background path decides the empty day */
  await p.clock.setSystemTime(new Date(plan.outingAt));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForFunction((hour) => {
    const s = LOPDA_DEBUG.pet.save();
    return s && s.today && s.today.out === hour;
  }, plan.hour, { timeout: 10000 });
  let save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 0, "an unhappy pet makes no AI call");
  assert.equal(save.today.ai, false, "the day is not marked as asked");
  assert.equal(save.today.outEmpty, true, "the failed gate marked the outing empty-handed");
  assert.equal(save.care, 0.1, "the day's care was written once, not moved again");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "no souvenir document was written");

  /* opening plays the normal walk-back, still empty-handed */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 8000 });
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.today.out, plan.hour);
  assert.equal(save.today.outPhase, "");
  assert.equal(save.today.outSouv, null);
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "still no souvenir after the walk-back");
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 0, "still no AI call after the walk-back");

  /* a reload on the same day keeps the answer: empty, with no new call */
  await p.click("#home-key");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.waitForFunction(() => window.LOPDA_DEBUG && LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  save = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(save.today.out, plan.hour, "the day stays done");
  assert.equal(save.today.back, true);
  assert.equal(save.today.outEmpty, true);
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 0, "the reload asks nothing");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 0, "the empty day never becomes a souvenir day");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});


/* ---------- pet, part F: the pet lives from boot, the home icon, the START menu and the weather ---------- */
test("pet: the home icon is an egg, a sleeping pet and a pet that wants something", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const icon = () => p.evaluate(() => LP.builtins.find((b) => b.id === "pet").icon());
  const tile = () => p.evaluate(() => {
    const b = [...document.querySelectorAll("#home .app.builtin")].find((x) => {
      const l = x.querySelector(".label"); return l && l.textContent === "宠物";
    });
    const c = b && b.querySelector(".tile canvas");
    return c ? c.toDataURL() : null;
  });
  const valid = (rows) => rows.length === 16 && rows.every((r) => typeof r === "string" && /^[.0-3]{16}$/.test(r));
  const egg = await icon();
  assert.ok(valid(egg), "the home icon is 16 rows of 16");
  const tileEgg = await tile();
  await p.waitForTimeout(300);
  assert.equal(await idb.doc(p, "data/users/local/pet"), null, "no egg is written before the pet screen opens");

  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(150);
  await p.click("#home-key");
  await p.waitForTimeout(250);
  const face = await icon();
  assert.ok(valid(face));
  assert.notDeepEqual(face, egg, "a hatched pet is not an egg");
  const tileFace = await tile();
  assert.notEqual(tileFace, tileEgg, "the home tile redrew for the hatched pet");

  /* leave the home open across bedtime: the existing 15 s clock tick must redraw the tile, with no manual render */
  await p.clock.setSystemTime(new Date(2026, 9, 11, 23, 0));
  await p.clock.runFor(16000);
  await p.waitForTimeout(250);
  const sleep = await icon();
  assert.ok(valid(sleep));
  assert.notDeepEqual(sleep, face, "sleeping is its own picture");
  assert.notDeepEqual(sleep, egg);
  assert.notEqual(await tile(), tileFace, "the visible home tile changed to the sleeping face");

  await p.clock.setSystemTime(new Date(2026, 9, 12, 9, 0));
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.advance(40));
  await p.waitForTimeout(100);
  await p.click("#home-key");
  await p.waitForTimeout(250);
  const need = await icon();
  assert.ok(valid(need));
  assert.notDeepEqual(need, face, "hunger has its own picture");
  assert.notDeepEqual(need, sleep);
  assert.notEqual(await tile(), tileFace, "the visible tile changed for hunger");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: the home icon is the sleeping face when a lamp wake is left by HOME at night, and reopening shows it in bed", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 23, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const spot = () => p.evaluate(() => LOPDA_DEBUG.pet.spot());
  const until = async (fn, ticks = 40) => {
    for (let i = 0; i < ticks; i++) {
      await p.clock.runFor(500);
      if (await fn()) return true;
    }
    return false;
  };
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.clock.runFor(3000);
  await p.waitForTimeout(400);                     /* a missed outing decided in the background may land here */
  for (let i = 0; i < 20 && (await spot()).outing; i++) await p.clock.runFor(500);
  assert.ok(await until(async () => (await spot()).zz === true, 20), "asleep in bed at 23:00");
  assert.equal((await save()).light, false, "and the lamp is off");

  /* one press on the lamp wakes it, then HOME during the grumble */
  await p.locator(".pet-ikey").nth(3).click();
  await p.clock.runFor(500);
  const woken = await spot();
  assert.equal(woken.zz, false, "the lamp woke it");
  assert.equal(woken.act, "angry");
  assert.equal((await save()).light, true);
  await p.click("#home-key");
  await p.waitForTimeout(250);

  /* the home tile is the sleeping face, not the awake one */
  const icon = await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").icon());
  const sleepRows = await p.evaluate(() => {
    const grid = window.LopdaPetArt.PACKS.chip.homeIcons.sleep, map = { k: "0", d: "1", m: "2", p: "3", ".": "." };
    return grid.map((r) => r.replace(/[kdmp.]/g, (ch) => map[ch]));
  });
  assert.deepEqual(icon, sleepRows, "leaving it up at night puts it back in bed");
  assert.equal((await save()).light, false, "and the lamp goes with it");

  /* reopening shows it in bed, not standing on the rug */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(250);
  const back = await spot();
  assert.equal(back.zz, true);
  assert.deepEqual([back.x, back.y], [10, 52]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: START opens the menu, B closes it, and 状态 / 纪念品箱 open from it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); } };
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(120);
  await p.evaluate(() => LOPDA_DEBUG.pet.forcePick(null));
  assert.equal(await p.locator("#pet-keys .sk-start span").innerText(), "菜单", "START says 菜单");

  /* hardware START opens the menu; B closes it */
  await key("start");
  await p.waitForSelector("#pet-panel:not([hidden])");
  const items = await p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim()));
  assert.deepEqual(items, ["状态", "纪念品箱"], "two rows, and no mail row");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"), "B closes the menu");

  /* A opens 状态 */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/);
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));

  /* down to 纪念品箱 and A opens it */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("down", "a");
  assert.match(await p.locator("#pet-panel").innerText(), /纪念品/);
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: travel - the START menu keeps two rows, nothing is sent away, and the room draws nothing new", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); } };
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const menuRows = () => p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim()));
  const pixel = (x, y) => p.evaluate(([x, y]) => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]].join(",");
  }, [x, y]);
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  await openPet();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(1200);          /* let the hatch's debounced save land before writing the store */
  /* a room that already keeps two framed pictures: at home the first frame's border is ink */
  const plan = await save();
  plan.saw = { photos: 2, reads: 3 };
  await idb.setDoc(p, "data/users/local/pet", plan);
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet();
  assert.equal((await save()).saw.photos, 2, "the saved count loads");
  assert.equal(await pixel(56, 54), PET_TONES[0], "home draws the first framed picture");

  /* the day may have a word pick; the menu still has only two rows and opens nothing outside the pet */
  await p.evaluate(() => LOPDA_DEBUG.pet.forcePick("word"));
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.deepEqual(await menuRows(), ["状态", "纪念品箱"], "two rows only: no 信");
  assert.equal(await p.locator("#pet-panel .pet-menu").nth(0).isDisabled(), false, "状态 is selectable");
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/);
  assert.ok(await p.isHidden("#v-cal") && await p.isHidden("#v-reader") && await p.isHidden("#v-dark"), "no program opens from the menu");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));

  /* 80 hours away: the room is empty, no pick is made, and the marks are not drawn */
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.advance(80).travel), true);
  await p.click("#home-key");
  await openPet();
  assert.ok(await p.locator("#pet-away").isVisible(), "the room is empty and the sign is up");
  assert.equal((await save()).today.pick, null, "a pick is not made while it is away");
  assert.notEqual(await pixel(56, 54), PET_TONES[0], "nothing new is drawn while it travels");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.deepEqual(await menuRows(), ["状态", "纪念品箱"], "the menu is still two rows while it travels");
  await key("a");
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.save().travel), true, "no row brings it home");
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/, "A opens 状态 instead");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));

  /* home again: the call brings it back with its postcard */
  await key("a");
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().travel === false);
  await p.waitForTimeout(250);
  assert.equal(await pixel(56, 54), PET_TONES[0], "the room's marks are back once it is home");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: the room shows what it saw", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const boot = () => p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const pixel = (x, y) => p.evaluate(([x, y]) => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]].join(",");
  }, [x, y]);
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  await openPet();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(1200);          /* let the hatch's debounced save land before writing the store */

  /* a save that has already seen two darkroom visits and three books */
  const plan = await save();
  plan.saw = { photos: 2, reads: 3 };
  plan.seenUse = { reader: 0, dict: 0, notes: 0, darkroom: 0 };
  plan.today.sawPhoto = false;
  plan.today.sawRead = false;
  await idb.setDoc(p, "data/users/local/pet", plan);
  await p.reload({ waitUntil: "networkidle" });
  await boot();
  await openPet();
  const seeded = await save();
  assert.deepEqual([seeded.saw.photos, seeded.saw.reads], [2, 3], "the saved counts load as they are");
  /* the first framed picture is drawn under the window: its ink border starts at room 56,54 */
  assert.equal(await pixel(56, 54), PET_TONES[0], "the first framed picture is drawn");
  assert.equal(await pixel(84, 54), PET_TONES[3], "there is no third frame yet");
  assert.equal(await pixel(119, 13), PET_TONES[0], "the finished books lie on the shelf");

  /* a darkroom visit after that adds one picture, once that day */
  await p.click("#home-key");
  await p.waitForTimeout(1100);          /* the pet's own open count is flushed before the test writes usage */
  await idb.setDoc(p, "data/users/local/usage", { counts: { darkroom: 1 } });
  await openPet();
  await p.waitForFunction(() => { const s = LOPDA_DEBUG.pet.save(); return !!(s.saw && s.saw.photos === 3); }, null, { timeout: 5000 });
  assert.equal((await save()).today.sawPhoto, true, "the day's one picture is marked");
  assert.equal(await pixel(84, 54), PET_TONES[0], "the third frame is now drawn");

  /* a second darkroom growth the same day adds none */
  await p.click("#home-key");
  await p.waitForTimeout(1100);          /* the new seenUse is flushed */
  await idb.setDoc(p, "data/users/local/usage", { counts: { darkroom: 2 } });
  await openPet();
  await p.waitForTimeout(600);
  const again = await save();
  assert.equal(again.saw.photos, 3, "one picture a day at most");
  assert.equal(again.today.sawPhoto, true);
  assert.equal(await pixel(84, 54), PET_TONES[0], "and the third frame stays");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* A long press on a thing in the room asks first ("去看看冲洗店？"), a long press on the empty floor still pats, and a
   short tap keeps the word card's own behaviour. Going is not using the pick and writes nothing. */
test("pet: a long press on a room thing asks 去看看 and A goes there, B stays", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });   /* 09:00: awake, no outing (its hours start at 10) */
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const boot = () => p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); } };
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(150);
  };
  /* a long press at a room pixel, mapped through the canvas' own rect as the room draws it */
  const hold = async (rx, ry) => {
    const box = await p.locator("#pet-cv").boundingBox();
    await p.mouse.move(box.x + rx * box.width / 162, box.y + ry * box.height / 120);
    await p.mouse.down();
    await p.waitForTimeout(750);
    await p.mouse.up();
    await p.waitForTimeout(150);
  };
  await openPet();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(1200);          /* let the hatch's debounced save land before writing the store */

  /* one framed picture on the wall, seeded the way the saw test seeds it */
  const plan = await save();
  plan.saw = { photos: 1, reads: 0 };
  plan.seenUse = { reader: 0, dict: 0, notes: 0, darkroom: 0 };
  plan.today.sawPhoto = false;
  plan.today.sawRead = false;
  await idb.setDoc(p, "data/users/local/pet", plan);
  await p.reload({ waitUntil: "networkidle" });
  await boot();
  await openPet();

  /* the long press on the first picture (its box is room 56,53..65,62) asks first; B stays, and nothing changes */
  const before = JSON.stringify(await save());
  await hold(61, 58);
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /去看看冲洗店？/, "the panel asks before it takes you anywhere");
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "去", "A is 去");
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "不去", "B is 不去");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"), "B closes the panel");
  assert.ok(await p.isVisible("#v-pet"), "the pet is still open");
  assert.equal(JSON.stringify(await save()), before, "and going nowhere changes nothing in the save");

  /* the same long press, then A: the darkroom opens, and the day's pick is not used */
  await hold(61, 58);
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  await p.waitForSelector("#v-dark:not([hidden])");
  assert.ok(await p.isHidden("#v-pet"), "A goes to the darkroom");
  assert.equal((await save()).today.used, false, "going does not use the pick");

  /* back in the room, a long press on the empty floor still pats the pet */
  await p.click("#home-key");
  await openPet();
  const pats = (await save()).today.pats;
  await hold(30, 110);
  await p.waitForFunction((n) => LOPDA_DEBUG.pet.save().today.pats > n, pats, { timeout: 5000 });
  assert.ok(await p.isHidden("#pet-panel"), "an empty spot asks nothing");

  /* a short tap (issue #375): on the picture it asks the same question; on the empty floor nothing; on the pet a pat */
  const tap = async (rx, ry) => {
    const box = await p.locator("#pet-cv").boundingBox();
    await p.mouse.click(box.x + rx * box.width / 162, box.y + ry * box.height / 120);
    await p.waitForTimeout(150);
  };
  await tap(61, 58);
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /去看看冲洗店？/, "a tap asks too, and goes nowhere by itself");
  await key("b");
  const pats2 = (await save()).today.pats;
  await tap(30, 110);
  assert.ok(await p.isHidden("#pet-panel"));
  assert.equal((await save()).today.pats, pats2, "a tap on the empty floor is no pat");
  const pet = await p.evaluate(() => LOPDA_DEBUG.pet.spot().pet);
  await tap(pet.x + pet.w / 2, pet.y + pet.h / 2);
  await p.waitForFunction((n) => LOPDA_DEBUG.pet.save().today.pats > n, pats2, { timeout: 5000 });
  assert.ok(await p.isHidden("#pet-panel"), "a tap on the pet pats it and asks nothing");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: games - the play list opens each pack, the canvas moves at 20 fps, B returns, a finished round raises joy", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  /* count real 50 ms steps and keep the latest pack state, so 20 fps and steering are measured, not assumed */
  await p.evaluate(() => {
    window.__steps = 0;
    window.__gameState = null;
    window.LopdaPetPlay.GAMES.forEach((g) => {
      const orig = g.step;
      g.step = function (state, input, dt) {
        window.__steps++;
        const out = orig.call(g, state, input, dt);
        window.__gameState = state;
        return out;
      };
    });
  });
  const steps = () => p.evaluate(() => window.__steps);
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(90); };
  const sig = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 31) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
    return h;
  });
  const tones = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 4) set.add([d[i], d[i + 1], d[i + 2], d[i + 3]].join(","));
    return [...set];
  });
  const assertFourTones = async (where) => {
    assert.deepEqual((await tones()).filter((c) => !PET_TONES.includes(c)), [], where + " uses only four tones");
  };
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(150);
  await p.keyboard.press("ArrowRight");                    /* 食物 -> 玩 */
  await p.waitForTimeout(80);

  /* 玩 opens a small vertical list of the two packs */
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  const items = await p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim()));
  assert.deepEqual(items, ["快跑", "往上跳"]);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "开始");

  /* run: the first pack's start card, then A starts, A jumps, the room scrolls, B leaves */
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /快跑/);
  assert.match(await p.locator("#pet-panel").innerText(), /按久跳得高/, "and gives one line of how to play");
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "开始");
  await key("a");                                          /* start */
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.gameState().id), "run", "the runner is the round");
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "跳", "A jumps while running");
  const r0 = await sig();
  await p.keyboard.down("x");                              /* A held: a full jump */
  await p.waitForTimeout(150);
  await p.keyboard.up("x");
  const rh = await p.evaluate(() => window.__gameState && window.__gameState.h);
  assert.ok(rh > 0, `A lifted the pet off the floor: h ${rh}`);
  await p.waitForTimeout(400);
  const rx = await p.evaluate(() => window.__gameState && window.__gameState.dist);
  assert.ok(rx > 0, `the room scrolls: dist ${rx}`);
  assert.notEqual(await sig(), r0, "run moves");
  await assertFourTones("run");
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "退出");
  await key("b");

  /* climb: the second pack's start card, then the 20 fps loop runs while visible, stops while hidden and
     resumes; holding a half of the play field steers it, as do the keys; B leaves */
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /往上跳/);
  assert.match(await p.locator("#pet-panel").innerText(), /左右移动，往上跳/, "and gives one line of how to play");
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "开始");
  await key("a");                                          /* the first key removes the start card */
  assert.ok(await p.isHidden("#pet-panel"), "a running play pack shows the room canvas");
  await p.evaluate(() => { window.__steps = 0; });
  await p.waitForTimeout(1000);
  const ran = await steps();
  assert.ok(ran >= 10 && ran <= 35, `about 20 steps in a second: ${ran}`);
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    window.__steps = 0;
  });
  await p.waitForTimeout(500);
  assert.equal(await steps(), 0, "no steps while the page is hidden");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    window.__steps = 0;
  });
  await p.waitForTimeout(500);
  const resumed = await steps();
  assert.ok(resumed >= 5 && resumed <= 20, `the loop resumed: ${resumed} steps in half a second`);
  const c0 = await sig();
  /* holding the left half of the play field steers it left; the pet stays over the start platform */
  const tb = await p.locator("#pet-cv").boundingBox();
  const tx0 = await p.evaluate(() => window.__gameState && window.__gameState.pet.x);
  await p.mouse.move(tb.x + tb.width * 0.2, tb.y + tb.height * 0.5);
  await p.mouse.down();
  await p.waitForTimeout(300);
  const tx1 = await p.evaluate(() => window.__gameState && window.__gameState.pet.x);
  await p.mouse.up();
  assert.ok(tx1 < tx0, `holding the left half steers it too (${tx0} -> ${tx1})`);
  assert.notEqual(await sig(), c0, "climb moves");
  await assertFourTones("climb");
  const mx0 = await p.evaluate(() => window.__gameState && window.__gameState.pet.x);
  await p.keyboard.down("ArrowRight");
  await p.waitForTimeout(500);
  await p.keyboard.up("ArrowRight");
  const mx1 = await p.evaluate(() => window.__gameState && window.__gameState.pet.x);
  assert.ok(mx1 > mx0, `climb steers right (${mx0} -> ${mx1})`);
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "退出");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"));
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "返回", "B left the game for the room");
  await p.evaluate(() => { window.__steps = 0; });
  await p.waitForTimeout(300);
  assert.equal(await steps(), 0, "B stopped the 20 fps loop");

  /* a round's result card, then any key returns to the room (never 再来 / a new round) */
  await key("a");                                          /* 玩 */
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(80);
  await key("a");                                          /* climb: the start card */
  const before = await save();
  await key("a");                                          /* first key starts the round */
  await p.evaluate(() => LOPDA_DEBUG.pet.finishGame(16));
  await p.waitForTimeout(150);
  const st = await p.evaluate(() => LOPDA_DEBUG.pet.gameState());
  assert.equal(st.score, 16);
  assert.equal(st.joy, 2, "16 points is over climb's +2 threshold");
  const panel = await p.locator("#pet-panel").innerText();
  assert.doesNotMatch(panel, /再来/, "no repeat button on the result");
  assert.match(panel, /它玩得很开心/, "a quiet comment");
  assert.match(panel, /按任意键回房间/, "the way back is named");
  assert.equal(await p.locator(".pet-gscore").getAttribute("aria-label"), "得分 16");
  const scoreInk = await p.evaluate(() => {
    const c = document.querySelector(".pet-gscore"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++;
    return n;
  });
  assert.ok(scoreInk > 20, "the score is drawn in big pixel digits: " + scoreInk);
  assert.ok(await p.locator(".pet-gface").isVisible(), "the pet's face is on the result card");
  const after = await save();
  assert.equal(after.today.played, before.today.played + 1, "the round counted once");
  assert.equal(after.joy, Math.min(5, before.joy + st.joy), "the round's joy was applied, once");
  await key("a");                                          /* A is one key; its release must not open 玩 */
  assert.ok(await p.isHidden("#pet-panel"), "A returns to the room, not to the play list");
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "返回");
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.gameState()), null, "the round is gone, not restarted");
  const roomed = await save();
  assert.equal(roomed.joy, after.joy, "the key back applies no second joy");

  /* a tap on the result card is the same way out */
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  await key("a");                                          /* start */
  await p.evaluate(() => LOPDA_DEBUG.pet.finishGame(3));
  await p.waitForTimeout(100);
  await p.locator("#pet-panel").click();
  assert.ok(await p.isHidden("#pet-panel"), "a tap returns to the room too");

  /* during the day's outing, A on 玩 opens nothing and does not freeze the outing */
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForTimeout(100);
  await key("a");
  assert.ok(await p.isHidden("#pet-panel"), "A during the outing does not open the play list");
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.save().today.outPhase), "out", "the outing is still running");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: games - Climb shows three digits, has no time cap and keeps a best score", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(90); };
  const panelText = () => p.locator("#pet-panel").innerText();
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(150);
  /* the play pack's wake lock is the screen's, asked for on the start card and let go when the game ends */
  await p.evaluate(() => {
    window.__awake = [];
    const orig = LP.keepAwake.bind(LP);
    LP.keepAwake = function (on) { window.__awake.push(!!on); return orig(on); };
  });
  await p.keyboard.press("ArrowRight");                    /* 食物 -> 玩 */
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await panelText(), /往上跳/);
  assert.match(await panelText(), /最高 0/, "a new pet has no record yet");
  await key("a");                                          /* the start card goes, the round begins */
  assert.equal((await p.evaluate(() => window.__awake)).slice(-1)[0], true, "a running round keeps the screen awake");
  await p.waitForTimeout(200);
  /* no clock at all: 46 s later, past the old 45 s cap, the round is still going */
  await p.clock.runFor(46000);
  await p.waitForTimeout(200);
  let st = await p.evaluate(() => LOPDA_DEBUG.pet.gameState());
  assert.ok(st && !st.done, "climb is not ended by a clock");
  assert.ok(st.tick >= 900, "past the old 45 s cap: " + st.tick);

  /* three digits: 123 is drawn in the same 5 x 7 digits, 17 px wide, at 3 CSS px a pixel */
  st = await p.evaluate(() => LOPDA_DEBUG.pet.finishGame(123));
  await p.waitForTimeout(150);
  assert.equal(st.score, 123);
  assert.equal(await p.locator(".pet-gscore").getAttribute("aria-label"), "得分 123");
  const three = await p.evaluate(() => {
    const c = document.querySelector(".pet-gscore");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100) ink++;
    return { w: c.style.width, h: c.style.height, ink };
  });
  assert.equal(three.w, "102px", "three digits and their two blank columns, at 3 CSS px a pixel");
  assert.equal(three.h, "42px");
  assert.ok(three.ink > 40, "the digits are drawn: " + three.ink);
  assert.match(await panelText(), /最高 123/, "the result names the best");
  assert.match(await panelText(), /新纪录/, "and this was a new record");
  assert.equal((await save()).best.climb, 123, "the best is written to the save");
  await key("b");                                          /* a finished round: any key back to the room */
  assert.equal((await p.evaluate(() => window.__awake)).slice(-1)[0], false, "leaving the game lets the screen go");

  /* the next start card shows the record; a shorter round keeps it and does not claim a new one */
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await panelText(), /最高 123/, "the start card keeps the record");
  await key("a");                                          /* start */
  await p.evaluate(() => LOPDA_DEBUG.pet.finishGame(50));
  await p.waitForTimeout(150);
  assert.match(await panelText(), /最高 123/);
  assert.doesNotMatch(await panelText(), /新纪录/, "50 is not a new record");
  assert.equal((await save()).best.climb, 123, "a shorter round does not lower the best");
  await key("b");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: third phone feedback - holding right climbs to a higher platform, and hunger 0 draws the sad face", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(90); };
  const sig = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 131) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
    return h;
  });
  /* the room area both a hungry pet (at the bowl) and a fed pet (on the rug) occupy */
  const petSig = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let y = 76; y < 114; y++) for (let x = 26; x < 120; x++) {
      const i = (y * c.width + x) * 4;
      h = (Math.imul(h, 131) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
    }
    return h;
  });
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(120);

  /* climb, seed 9: holding right from the first frame gets it onto a platform above the start one */
  await p.keyboard.press("ArrowRight");                    /* 食物 -> 玩 */
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.evaluate(() => LOPDA_DEBUG.pet.gameSeed(9));
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(80);
  await key("a");
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.match(await p.locator("#pet-panel").innerText(), /往上跳/);
  await key("a");                                          /* the start card goes, the round begins */
  await p.waitForTimeout(120);
  await p.keyboard.down("ArrowRight");
  await p.waitForTimeout(4200);
  await p.keyboard.up("ArrowRight");
  const climb = await p.evaluate(() => LOPDA_DEBUG.pet.gameState());
  assert.ok(climb, "a climb round is running");
  assert.ok(climb.records >= 1, "holding right reached a platform above the start: " + JSON.stringify({ h: climb.height, best: climb.bestAlt, records: climb.records, done: climb.done }));
  assert.ok(climb.bestAlt > 28, "the higher platform raised the world altitude: " + climb.bestAlt);
  await key("b");

  /* hunger 0 on a freshly hatched BABY is a real sad face; a meal lifts it and the pet's part of the room changes */
  assert.equal((await save()).stage, "baby", "this is the stage the owner sees first");
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(0, 3));
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.mood()), "sad", "hunger 0 draws the sad face");
  const hungry = await petSig();
  assert.equal((await save()).hunger, 0);
  await p.locator(".pet-ikey").nth(0).click();             /* food */
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");                                          /* a meal */
  await p.waitForTimeout(2400);
  assert.ok((await save()).hunger >= 2, "the meal was eaten");
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.mood()), null, "a meal clears the sad face at once");
  const fed = await petSig();
  assert.notEqual(fed, hungry, "the hungry baby and the fed baby differ around the pet");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: the egg hatches in ~8 s, the naming panel fixes the name, and 状态 shows it", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); };
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());

  /* the egg, still inert, and still an egg after six seconds */
  assert.equal((await save()).stage, "egg");
  assert.ok(await p.isHidden("#pet-keys"));
  assert.equal(await p.locator(".pet-ikey").count(), 0);
  await p.clock.runFor(6000);
  await p.waitForTimeout(60);
  assert.equal((await save()).stage, "egg", "the egg is still an egg at six seconds");

  /* by ten seconds the hatch has finished and the naming panel is up */
  await p.clock.runFor(4000);
  await p.waitForSelector("#pet-panel:not([hidden]) #pet-name", { timeout: 4000 });
  assert.equal((await save()).stage, "baby", "the egg hatched within ~10 s");
  assert.equal((await save()).name, null, "the name is not written before the question is answered");
  assert.ok(await p.isHidden("#pet-icons"), "the naming panel owns the room");
  assert.equal(await p.locator("#pet-panel .pet-ptitle").innerText(), "给它起个名字");
  assert.equal(await p.locator("#pet-keys .sk").count(), 0, "no soft keys over the naming field");

  /* the limit: 6 CJK characters (a CJK character counts 2) or 12 Latin letters; emoji are stripped */
  const field = p.locator("#pet-name");
  await field.fill("一二三四五六七");
  assert.equal(await field.inputValue(), "一二三四五六", "seven CJK characters are cut to six");
  await field.fill("abcdefghijklmnop");
  assert.equal(await field.inputValue(), "abcdefghijkl", "more than 12 Latin letters are cut");
  await field.fill("豆 豆😀😀");
  assert.equal(await field.inputValue(), "豆 豆", "emoji are stripped");
  /* typing a space at the end of a word keeps it: the field is only trimmed on confirm */
  await field.fill("");
  await field.click();
  await p.keyboard.type("Little ");
  assert.equal(await field.inputValue(), "Little ", "a trailing space is kept while typing");
  await p.keyboard.type("Chip");
  assert.equal(await field.inputValue(), "Little Chip", "a multi-word name can be typed");
  await field.fill("豆 豆");

  /* the phone keyboard is best effort in Chromium: the field and its OK sit above the visible viewport */
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  let fit = await p.evaluate(() => {
    const v = document.getElementById("v-pet"), s = document.getElementById("screen");
    const ok = document.getElementById("pet-name-ok").getBoundingClientRect();
    const vv = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    return { screen: [s.clientWidth, s.clientHeight], scrollH: v.scrollHeight, clientH: v.clientHeight,
      scrollW: v.scrollWidth, clientW: v.clientWidth, okBottom: ok.bottom, visible: vv,
      room: [document.getElementById("pet-cv").getBoundingClientRect().width, document.getElementById("pet-cv").getBoundingClientRect().height] };
  });
  assert.deepEqual(fit.screen, [331, 359], "the smallest LCD");
  assert.ok(fit.scrollH <= fit.clientH && fit.scrollW <= fit.clientW, `no scrolling on 331 x 359 (${fit.scrollW}x${fit.scrollH} in ${fit.clientW}x${fit.clientH})`);
  assert.ok(fit.okBottom <= fit.visible + 0.5, `the naming OK is not under the keyboard (${fit.okBottom} <= ${fit.visible})`);
  assert.deepEqual(fit.room, [324, 240], "the room is still 324 x 240 css px");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(150);
  fit = await p.evaluate(() => {
    const v = document.getElementById("v-pet"), ok = document.getElementById("pet-name-ok").getBoundingClientRect();
    return { scrollH: v.scrollHeight, clientH: v.clientHeight, scrollW: v.scrollWidth, clientW: v.clientWidth,
      okBottom: ok.bottom, visible: window.visualViewport ? window.visualViewport.height : window.innerHeight };
  });
  assert.ok(fit.scrollH <= fit.clientH && fit.scrollW <= fit.clientW, "no scrolling on 390 x 844");
  assert.ok(fit.okBottom <= fit.visible + 0.5, "the naming OK fits the tall phone too");

  /* A/OK asks once more; B goes back to the field; the second A keeps it */
  await key("a");
  await p.waitForSelector("#pet-name-yes");
  assert.match(await p.locator("#pet-panel").innerText(), /就叫 豆 豆 吗？以后不能改。/);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "是");
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "改");
  await key("b");
  assert.ok(await p.isVisible("#pet-name"), "B went back to the field");
  assert.equal(await field.inputValue(), "豆 豆");
  await key("a");
  await p.waitForSelector("#pet-name-yes");
  await p.locator("#pet-name-yes").click();
  await p.waitForTimeout(150);
  assert.equal((await save()).name, "豆 豆");
  assert.ok(await p.isHidden("#pet-panel"));
  assert.equal(await p.locator(".pet-ikey").count(), 5, "the icon row comes back after naming");
  for (let i = 0; i < 60; i++) {
    if ((await idb.doc(p, "data/users/local/pet") || {}).name === "豆 豆") break;
    await p.waitForTimeout(50);
  }
  assert.equal((await idb.doc(p, "data/users/local/pet")).name, "豆 豆", "the name is stored");

  /* 状态 shows the name at the top, and nowhere is there a rename */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  assert.equal(await p.locator("#pet-panel .pet-pname").innerText(), "豆 豆");
  assert.equal(await p.locator("#pet-panel input, #pet-panel textarea").count(), 0, "the status page cannot rename");
  await key("b");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  assert.deepEqual(await p.$$eval("#pet-panel .pet-menu", (l) => l.map((x) => x.innerText.trim())), ["状态", "纪念品箱"]);
  await key("b");

  /* a reload does not ask again; the same name is still on 状态 */
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(200);
  assert.ok(await p.isHidden("#pet-name"), "the name is never asked again");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await key("a");
  assert.equal(await p.locator("#pet-panel .pet-pname").innerText(), "豆 豆");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: an old nameless pet opened before the first storage read is asked for a name when the read lands", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet, now = Date.now();
    const s = P.fresh(now, P.rng(21));
    s.stage = "baby"; s.name = null; s.lastDay = null;
    return s;
  });
  await idb.setDoc(p, "data/users/local/pet", plan);
  /* delay the platform's first open by 2.5 s, as a slow phone's read would be */
  await p.addInitScript(() => {
    let lp;
    Object.defineProperty(window, "LopdaPlatform", {
      configurable: true,
      get() { return lp; },
      set(v) {
        lp = v;
        const ready = v.db.ready;
        v.db.ready = function () { return new Promise((res) => { setTimeout(() => res(ready()), 2500); }); };
      }
    });
  });
  await p.goto(base + "/runtime/?debug", { waitUntil: "domcontentloaded" });
  await p.waitForSelector("#home .app");
  assert.equal(await p.evaluate(() => document.getElementById("savestate").textContent), "启动中…", "the storage read is still running");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => LOPDA_DEBUG.pet.save()), null, "no save before the read lands");
  assert.equal(await p.locator("#pet-name").count(), 0);
  await p.waitForSelector("#pet-name", { timeout: 7000 });
  const s = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(s.stage, "baby");
  assert.equal(s.name, null);
  await p.locator("#pet-name").fill("芯仔");
  await p.locator("#pet-name-ok").click();
  await p.waitForSelector("#pet-name-yes");
  await p.locator("#pet-name-yes").click();
  await p.waitForTimeout(150);
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.save())).name, "芯仔");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: at night it lies in the bed in every stage, wakes back to the rug, and faces the way it walks", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 22, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.clock.runFor(3000);
  await p.waitForTimeout(400);                     /* a missed outing decided in the background may land here */
  const spot = () => p.evaluate(() => LOPDA_DEBUG.pet.spot());
  const tonePixels = (i, rgb) => p.evaluate(([i, rgb]) => {
    const c = document.querySelectorAll(".pet-ikey canvas")[i], d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let j = 0; j < d.length; j += 4) if (d[j] === rgb[0] && d[j + 1] === rgb[1] && d[j + 2] === rgb[2]) n++;
    return n;
  }, [i, rgb]);
  const INK = [31, 42, 20], DARK = [74, 90, 50], MID = [125, 138, 88];
  for (let i = 0; i < 20 && (await spot()).outing; i++) await p.clock.runFor(500);
  assert.equal((await spot()).zz, true, "settled in bed before the night checks");

  /* every stage sleeps in the bed, with Zz above it */
  for (const [day, stage] of [[0, "baby"], [3, "child"], [10, "adult"]]) {
    if (day) await p.evaluate((n) => LOPDA_DEBUG.pet.setDay(n), day);
    await p.waitForTimeout(120);
    const a = await spot();
    assert.equal(a.stage, stage);
    assert.deepEqual([a.x, a.y], [10, 52], `${stage} lies on the bed`);
    assert.equal(a.zz, true, `${stage} has Zz`);
  }

  /* in bed only the light answers; food, play and wash are mid and disabled */
  assert.equal(await p.locator(".pet-ikey").nth(1).getAttribute("aria-disabled"), "true", "play is not an option in bed");
  assert.equal(await p.locator(".pet-ikey").nth(2).getAttribute("aria-disabled"), "true", "wash is not an option in bed");
  assert.equal(await p.locator(".pet-ikey").nth(0).getAttribute("aria-disabled"), "true", "food waits for it to be up");
  assert.equal(await p.locator(".pet-ikey").nth(3).getAttribute("aria-disabled"), "false", "the light is the way up");
  assert.ok(await tonePixels(0, MID) > 0 && await tonePixels(0, DARK) === 0, "a disabled icon is mid, not dark");
  assert.ok(await tonePixels(3, DARK) > 0 && await tonePixels(3, INK) === 0, "an enabled icon is dark");
  await p.evaluate(() => document.querySelectorAll(".pet-ikey")[0].click());
  await p.waitForTimeout(100);
  assert.ok(await p.isHidden("#pet-panel"), "food does not open while it sleeps");
  await p.evaluate(() => document.querySelectorAll(".pet-ikey")[1].click());
  await p.waitForTimeout(100);
  assert.ok(await p.isHidden("#pet-panel"), "play does not open while it sleeps");

  /* morning: a short walk from the bed back to the rug (down first, then across).
     08:00 is after every trait's sleep window (the sleepy one wakes at 07:30), so the pet is up. */
  await p.clock.setSystemTime(new Date(2026, 9, 12, 8, 0));
  let mid = null;
  for (let i = 0; i < 14 && !mid; i++) {
    await p.clock.runFor(500);
    const q = await spot();
    if (q.zz === false && q.x > 10 && q.x < 83) mid = q;
  }
  assert.ok(mid, "walking back, not teleporting");
  assert.equal(mid.dir, "right", "the side frames face the way it walks");
  assert.equal(await p.locator(".pet-ikey").nth(1).getAttribute("aria-disabled"), "false", "play comes back once it is up");
  assert.ok(await tonePixels(1, DARK) > 0, "an available icon is dark again");
  assert.equal((await spot()).zz, false, "Zz is gone once awake");
  await p.clock.runFor(3000);
  const home = await spot();
  assert.deepEqual([home.x, home.y], [83, 69], "back on the rug");

  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: in bed only the light answers; a meal pressed while it gets up waits for the bowl", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 22, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const spot = () => p.evaluate(() => LOPDA_DEBUG.pet.spot());
  const until = async (fn, ticks = 40) => {
    for (let i = 0; i < ticks; i++) {
      await p.clock.runFor(500);
      if (await fn()) return true;
    }
    return false;
  };
  const feed = async (which) => {
    await p.locator(".pet-ikey").nth(0).tap();
    await p.waitForSelector("#pet-panel:not([hidden])");
    if (which === "snack") await p.keyboard.press("ArrowDown");
    await p.keyboard.press("x");
  };

  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => { LOPDA_DEBUG.pet.hatch(); LOPDA_DEBUG.pet.setStats(1, 3); });
  await p.clock.runFor(3000);
  await p.waitForTimeout(100);
  for (let i = 0; i < 20 && (await spot()).outing; i++) await p.clock.runFor(500);
  assert.equal((await spot()).zz, true, "asleep in bed");
  assert.equal(await p.locator(".pet-ikey").nth(0).getAttribute("aria-disabled"), "true", "a meal is not offered in bed");
  const lastMeal = (await save()).lastMeal;

  /* the lamp is off in bed, and one press wakes it: any press on a sleeping pet in bed is the way up */
  assert.equal((await save()).light, false, "a sleeping pet turned its lamp off");
  await p.locator(".pet-ikey").nth(3).click();
  await p.clock.runFor(300);
  assert.equal((await spot()).zz, false, "the lamp woke it");
  assert.equal((await save()).light, true, "and the lamp is on");

  /* a meal pressed while it is getting up is queued, never eaten in bed */
  await feed("meal");
  let s = await save(), a = await spot();
  assert.equal(s.hunger, 1, "no meal was eaten in bed");
  assert.equal(s.lastMeal, lastMeal);
  assert.equal(a.zz, false, "it is up");
  assert.ok(await until(async () => (await spot()).phase === "walkBowl", 20), "it walks to the bowl");
  await feed("meal");
  assert.equal((await save()).hunger, 1, "the second meal is queued, not eaten at once");
  assert.ok(await until(async () => (await save()).hunger >= 3, 40), "the first meal lands at the bowl");
  a = await spot();
  assert.deepEqual([a.x, a.y], [32, 69], "at the bowl");
  assert.ok((await save()).lastMeal > lastMeal);
  assert.ok(await until(async () => (await save()).hunger >= 5, 30), "the queued meal follows");
  assert.ok(await until(async () => (await spot()).zz === true, 30), "then it walks back and sleeps");
  a = await spot();
  assert.deepEqual([a.x, a.y], [10, 52], "back in bed");
  assert.equal(a.zz, true, "Zz is back");
  assert.equal((await save()).hunger, 5);

  /* a full pet still gets up (the lamp) and shakes its head at the bowl */
  await p.evaluate(() => LOPDA_DEBUG.pet.setStats(5, 3));
  const fullMeal = (await save()).lastMeal;
  await p.locator(".pet-ikey").nth(3).click();
  await p.clock.runFor(300);
  await feed("meal");
  assert.ok(await until(async () => (await spot()).act === "shake", 40), "it shakes its head at the bowl");
  assert.equal((await spot()).x, 32, "at the bowl, not in bed");
  assert.equal((await save()).lastMeal, fullMeal, "nothing was eaten");
  assert.ok(await until(async () => (await spot()).zz === true, 40), "and goes back to bed");
  assert.deepEqual([(await spot()).x, (await spot()).y], [10, 52]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: a pat wakes a sleeping pet angry; it walks to the rug, returns after two minutes, and the light sends it back at once", { skip, timeout: 150000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 22, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const spot = () => p.evaluate(() => LOPDA_DEBUG.pet.spot());
  const until = async (fn, ticks = 40) => {
    for (let i = 0; i < ticks; i++) {
      await p.clock.runFor(500);
      if (await fn()) return true;
    }
    return false;
  };
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.clock.runFor(3000);
  await p.waitForTimeout(100);
  for (let i = 0; i < 20 && (await spot()).outing; i++) await p.clock.runFor(500);
  assert.equal((await spot()).zz, true);
  const joy = (await save()).joy, pats = (await save()).today.pats;

  /* long-press the room: it sits up angry, with a puff, then gets off the bed */
  const box = await p.locator("#pet-cv").boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(700);
  await p.mouse.up();
  await p.clock.runFor(500);
  let a = await spot();
  assert.equal(a.zz, false, "awake");
  assert.equal(a.act, "angry", "angry for the first moment");
  assert.deepEqual([a.x, a.y], [10, 52], "sitting up in bed");
  assert.ok(a.prop && a.prop.w <= 8, "a small puff beside it");
  assert.equal((await save()).joy, joy, "no joy for the pat that woke it");
  assert.equal((await save()).today.pats, pats, "the waking pat is not a counted pat");
  assert.ok(await until(async () => { const q = await spot(); return q.y === 69 && q.x > 10 && !q.phase; }, 20), "walks to the rug");
  a = await spot();
  assert.equal(a.zz, false, "stays awake on the rug");
  assert.equal(a.awake > 0, true, "the two-minute count started");

  /* about two minutes on the screen, then it walks back itself */
  await p.clock.runFor(125000);
  a = await spot();
  assert.deepEqual([a.x, a.y], [10, 52], "back in bed by itself");
  assert.equal(a.zz, true);

  /* back in bed it turned the lamp off; one press wakes it the same way, and the lamp is on again */
  assert.equal((await save()).light, false, "asleep in bed, the lamp is off");
  await p.locator(".pet-ikey").nth(3).click();
  await p.clock.runFor(500);
  a = await spot();
  assert.equal(a.zz, false);
  assert.equal(a.act, "angry");
  assert.equal((await save()).light, true, "the waking press turned the lamp on");
  assert.ok(await until(async () => { const q = await spot(); return q.y === 69 && q.x > 10 && !q.phase; }, 20), "walks to the rug");
  const rugX = (await spot()).x;
  await p.locator(".pet-ikey").nth(3).click();        /* light off: straight back, no two-minute wait */
  await p.clock.runFor(500);
  a = await spot();
  assert.equal(a.zz, false, "walking, not teleporting");
  assert.equal(a.dir, "left", "heading back to bed it faces left, not right");
  assert.ok(a.x < rugX || a.y > 52, "on the way back");
  assert.ok(await until(async () => (await spot()).zz === true, 12), "back in bed at once");
  assert.deepEqual([(await spot()).x, (await spot()).y], [10, 52]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: nothing flashes or beeps while it sleeps, the home tile stays, and a need that arose at night flashes once on waking", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 21, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const spot = () => p.evaluate(() => LOPDA_DEBUG.pet.spot());
  const iconInk = () => p.evaluate(() => [...document.querySelectorAll(".pet-ikey canvas")].slice(0, 4).map((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let j = 0; j < d.length; j += 4) if (d[j] === 31 && d[j + 1] === 42 && d[j + 2] === 20) n++;
    return n;
  }));
  const tile = () => p.evaluate(() => {
    const b = [...document.querySelectorAll("#home .app.builtin")].find((x) => {
      const l = x.querySelector(".label"); return l && l.textContent === "宠物";
    });
    const c = b && b.querySelector(".tile canvas");
    return c ? c.toDataURL() : null;
  });
  const until = async (fn, ticks = 40) => {
    for (let i = 0; i < ticks; i++) {
      await p.clock.runFor(500);
      if (await fn()) return true;
    }
    return false;
  };

  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => { LOPDA_DEBUG.pet.hatch(); LOPDA_DEBUG.pet.setStats(2, 3, 239); });
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    window.__beeps = [];
    const old = window.LP.sfx;
    window.LP.sfx = function (n) { window.__beeps.push(n); return old.apply(this, arguments); };
  });
  /* 21:00 -> 23:30: one awake hour drops hunger 2 -> 1 at 21:40, then it sleeps; the night adds a need but
     must not flash or beep. The home screen's background day runs too. */
  await p.clock.setSystemTime(new Date(2026, 9, 11, 23, 30));
  await p.evaluate(() => LOPDA_DEBUG.pet.advance(2.5));
  let a = await spot();
  assert.equal(a.zz, true, "asleep");
  assert.equal((await save()).hunger, 1, "hunger crossed the line during the awake hour");
  const flashes0 = a.flashes;
  let anyInk = false;
  for (let i = 0; i < 120; i++) {
    await p.clock.runFor(500);
    if ((await iconInk()).some((n) => n > 0)) anyInk = true;
  }
  a = await spot();
  assert.equal(a.flashes, flashes0, "no flash sequence while asleep");
  assert.equal(anyInk, false, "no icon lit up while asleep");
  assert.deepEqual(await p.evaluate(() => window.__beeps), [], "no beep while asleep");

  /* the home icon keeps the sleeping face while the home screen sits on the fake clock */
  await p.click("#home-key");
  await p.waitForTimeout(250);
  const before = await tile();
  const rowsBefore = await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").icon());
  await p.clock.runFor(60000);
  await p.waitForTimeout(250);
  const after = await tile();
  const rowsAfter = await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").icon());
  assert.equal(after, before, "the home tile did not change or flash while asleep");
  assert.deepEqual(rowsAfter, rowsBefore, "the sleeping icon is the same picture");

  /* waking it with a pat: the food need that arose at night flashes once, then stops */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(200);
  for (let i = 0; i < 20 && (await spot()).outing; i++) await p.clock.runFor(500);
  const box = await p.locator("#pet-cv").boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(700);
  await p.mouse.up();
  const startFlashes = (await spot()).flashes;
  assert.ok(await until(async () => (await spot()).flashes > startFlashes, 20), "the night's need flashes once when it wakes");
  const once = (await spot()).flashes;
  assert.equal(once - startFlashes, 1, "exactly one flash sequence");
  for (let i = 0; i < 30; i++) await p.clock.runFor(500);
  assert.equal((await spot()).flashes, once, "and never again for the same need");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: an old save's marks load, A then A puts a souvenir on the shelf, and a reload keeps it", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const save = () => p.evaluate(() => LOPDA_DEBUG.pet.save());
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(100); };
  const shelfSig = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let y = 30; y < 46; y++) for (let x = 93; x < 109; x++) {
      const i = (y * c.width + x) * 4;
      h = (Math.imul(h, 131) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
    }
    return h;
  });
  const fourTones = async () => {
    const colours = await p.evaluate(() => {
      const out = new Set();
      document.querySelectorAll("#v-pet canvas").forEach((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < d.length; i += 4) out.add([d[i], d[i + 1], d[i + 2], d[i + 3]].join(","));
      });
      return [...out];
    });
    assert.deepEqual(colours.filter((c) => !PET_TONES.includes(c)), [], "no fifth colour anywhere on the pet screen");
  };
  const openPet = async () => {
    await p.locator("#home .app", { hasText: "宠物" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(200);
  };

  /* an old save: numeric marks with the old pat, a hatched, already named pet, two souvenirs */
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet, now = Date.now();
    const s = P.fresh(now, P.rng(5));
    s.stage = "baby"; s.name = "芯仔"; s.joy = 2; s.lastDay = null; s.boxSeen = 0;
    s.marks = { ant: 3, pat: 2, eye: 1 };
    return s;
  });
  await idb.setDoc(p, "data/users/local/pet", plan);
  const px = "0123".repeat(64);
  const longZh = "海浪磨了很久，".repeat(6).slice(0, 40);
  const longEn = "Worn smooth by the waves, ".repeat(4).slice(0, 80);
  await idb.setDoc(p, "data/users/local/pet/souvenirs/s1", { name: { zh: "贝壳", en: "Shell" }, line: { zh: longZh, en: longEn }, px, at: 1000, ai: false, day: "2026-10-11" });
  await idb.setDoc(p, "data/users/local/pet/souvenirs/s2", { name: { zh: "红叶", en: "Red leaf" }, line: { zh: "叶脉还很清楚。", en: "The veins are still clear." }, px: "3210".repeat(64), at: 2000, ai: false, day: "2026-10-11" });
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet();
  const old = await save();
  assert.deepEqual([old.marks.ant, old.marks.pat, old.marks.eye], [3, 2, 1], "an old save's indices are kept");
  assert.equal(old.shelf, null, "no souvenir on the shelf yet");
  const empty = await shelfSig();
  await fourTones();

  /* 纪念品箱: A asks, A puts it up; the room's shelf spot changes and the page says 摆着 */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();
  assert.equal(await p.locator(".pet-tile").count(), 2, "two pictures in the grid");
  assert.match(await p.locator("#pet-panel").innerText(), /2026年10月/);
  assert.match(await p.locator("#pet-panel").innerText(), /1\/1/);
  await key("right");                                 /* the newest is first; pick the older shell */
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /贝壳/);
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /摆到房间里？/);
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "是");
  assert.equal(await p.locator("#pet-keys .sk-b span").innerText(), "否");
  assert.equal(longZh.length, 40, "the longest allowed Chinese line");
  assert.equal(longEn.length, 80, "the longest allowed English line");
  /* even the longest line leaves the 是/否 row fully inside the 240 px panel on the smallest LCD */
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  const askFit = await p.evaluate(() => {
    const panel = document.getElementById("pet-panel").getBoundingClientRect();
    const btns = [...document.querySelectorAll(".pet-askrow .btn")].map((b) => b.getBoundingClientRect());
    return { panelBottom: panel.bottom, bottoms: btns.map((b) => b.bottom), heights: btns.map((b) => b.height) };
  });
  assert.equal(askFit.heights.length, 2, "the ask has two buttons");
  assert.ok(askFit.heights.every((h) => h >= 43.5), "both ask buttons are 44 px");
  assert.ok(askFit.bottoms.every((b) => b <= askFit.panelBottom + 0.5), `the ask row is not clipped (${askFit.bottoms} <= ${askFit.panelBottom})`);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(150);
  await key("a");
  await p.waitForTimeout(150);
  assert.equal((await save()).shelf, "s1");
  assert.equal((await save()).joy, 3, "the first shelf change of the day gives +1 joy");
  assert.equal((await save()).today.shelf, true);
  assert.match(await p.locator("#pet-panel").innerText(), /摆着/);
  const onS1 = await shelfSig();
  assert.notEqual(onS1, empty, "the room canvas changed at the shelf spot");
  assert.equal(await p.locator("#pet-keys .sk-a span").innerText(), "收");
  await fourTones();

  /* one at a time: back to the grid, choose the other picture, it replaces the first with no second joy */
  await key("b");
  await key("left");
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /红叶/);
  assert.ok(!/摆着/.test(await p.locator("#pet-panel").innerText()), "the other souvenir is not on display");
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /摆到房间里？/);
  await key("a");
  await p.waitForTimeout(150);
  assert.equal((await save()).shelf, "s2");
  assert.equal((await save()).joy, 3, "one joy a day for changing the shelf");
  const onS2 = await shelfSig();
  assert.notEqual(onS2, onS1, "the other souvenir has its own shelf picture");
  await key("b");
  await key("right");
  await key("a");
  assert.ok(!/摆着/.test(await p.locator("#pet-panel").innerText()), "the replaced souvenir lost its 摆着 mark");
  await fourTones();

  /* the 331 x 359 and 390 x 844 hardware screens do not scroll, even with the box open */
  await p.setViewportSize({ width: 375, height: 587 });
  await p.waitForTimeout(150);
  let fit = await p.evaluate(() => {
    const v = document.getElementById("v-pet"), s = document.getElementById("screen");
    return { screen: [s.clientWidth, s.clientHeight], scrollH: v.scrollHeight, clientH: v.clientHeight, scrollW: v.scrollWidth, clientW: v.clientWidth };
  });
  assert.deepEqual(fit.screen, [331, 359]);
  assert.ok(fit.scrollH <= fit.clientH && fit.scrollW <= fit.clientW, `the box fits 331 x 359 (${fit.scrollW}x${fit.scrollH})`);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(150);
  fit = await p.evaluate(() => {
    const v = document.getElementById("v-pet");
    return { scrollH: v.scrollHeight, clientH: v.clientHeight, scrollW: v.scrollWidth, clientW: v.clientWidth };
  });
  assert.ok(fit.scrollH <= fit.clientH && fit.scrollW <= fit.clientW, "the box fits 390 x 844");

  /* a reload keeps the display; taking it down clears the shelf */
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await openPet();
  assert.equal((await save()).shelf, "s2");
  assert.equal(await shelfSig(), onS2, "the shelf is the same after a reload");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /摆着/);
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /收起来？/);
  await key("a");
  await p.waitForTimeout(150);
  assert.equal((await save()).shelf, null);
  assert.equal(await shelfSig(), empty, "the shelf spot is empty again");
  assert.ok(!/摆着/.test(await p.locator("#pet-panel").innerText()));
  await fourTones();

  /* 重新开始 keeps the souvenirs and the one on the shelf */
  await key("b");
  await key("right");
  await key("a");
  await key("a");
  await key("a");
  await p.waitForTimeout(150);
  assert.equal((await save()).shelf, "s1", "the shelf is put back up for the restart check");
  await key("b");
  await key("b");
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(0).click();
  assert.match(await p.locator("#pet-panel").innerText(), /年龄/);
  await p.evaluate(() => LOPDA_DEBUG.setButton("a", true));
  await p.waitForTimeout(750);
  await p.evaluate(() => LOPDA_DEBUG.setButton("a", false));
  /* a finger arms the question and A answers it (issue 373: A used to do nothing after a tap); 取消 steps back */
  await p.locator("#pet-confirm-btn").click();
  assert.equal(await p.locator("#pet-confirm .btn").count(), 2, "the tap shows confirm / cancel");
  await p.locator("#pet-confirm .btn.ghost").click();
  assert.equal(await p.locator("#pet-confirm-btn").count(), 1, "cancel goes back to the one button");
  await p.locator("#pet-confirm-btn").click();
  await key("a");
  await p.waitForTimeout(200);
  const restarted = await save();
  assert.equal(restarted.stage, "egg", "the long press restarted the pet");
  assert.equal(restarted.shelf, "s1", "重新开始 keeps the shelf");
  assert.equal((await idb.under(p, "data/users/local/pet/souvenirs")).length, 2, "the souvenirs themselves are kept");
  assert.equal(await shelfSig(), onS1, "the kept souvenir is still drawn on the shelf");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: a stateful souvenir grows on the shelf, pauses in the box, and update keeps unknown fields", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet, now = Date.now();
    const s = P.fresh(now, P.rng(5));
    s.stage = "baby"; s.name = "芯仔";
    return s;
  });
  plan.shelf = "grow1";
  const px = (ch) => ch.repeat(256);
  const state = {
    v: 1,
    layers: [
      { kind: "grow", stages: [
        { id: "seed", px: px("0"), hold: 86400 },
        { id: "grown", px: px("1"), hold: 0 }
      ] },
      { kind: "match", when: { stage: ["grown"] }, rules: [
        { when: { night: true }, id: "night", px: px("2") },
        { id: "day", px: px("1") }
      ] }
    ]
  };
  await idb.setDoc(p, "data/users/local/pet", plan);
  await idb.setDoc(p, "data/users/local/pet/souvenirs/grow1", {
    name: { zh: "测试种子", en: "Test seed" }, line: { zh: "放在架子上看看。", en: "Leave it on the shelf." },
    px: px("0"), at: 1000, ai: false, day: "2026-10-11", state, keep: "yes"
  });
  await idb.setDoc(p, "data/users/local/pet/souvenirs/weather1", {
    name: { zh: "测试风向标", en: "Test vane" }, line: { zh: "看风。", en: "Watch the wind." },
    px: px("3"), at: 2000, ai: false, day: "2026-10-11",
    state: { v: 1, layers: [{ kind: "match", rules: [
      { when: { weather: ["rain"] }, id: "wet", px: px("1") },
      { id: "calm", px: px("3") }
    ] }] }
  });
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());

  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.souvState("grow1"))).stage, "seed", "planted now, still a seed");
  await p.evaluate(() => LOPDA_DEBUG.pet.souvAge("grow1", 25));
  await p.waitForTimeout(150);
  const grown = await p.evaluate(() => LOPDA_DEBUG.pet.souvState("grow1"));
  assert.equal(grown.stage, "grown", "25 shelf hours move it on");
  assert.equal(grown.id, "day", "the day match is the frame");
  let doc = await idb.doc(p, "data/users/local/pet/souvenirs/grow1");
  assert.equal(doc.keep, "yes", "the unknown field survives the first update");
  assert.ok(doc.plantedAt > 0 && doc.grownMs === 0, "on the shelf, time lives in plantedAt");

  /* take it off: the growth is banked in grownMs, the clock stops */
  await p.evaluate(() => LOPDA_DEBUG.pet.souvShelf(null));
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().shelf === null);
  const paused = await p.evaluate(() => LOPDA_DEBUG.pet.souvState("grow1"));
  assert.equal(paused.stage, "grown", "the box keeps the stage it reached");
  doc = await idb.doc(p, "data/users/local/pet/souvenirs/grow1");
  assert.ok(doc.grownMs >= 25 * 3600000, "the shelf time was banked");
  assert.equal(doc.plantedAt, null);
  assert.equal(doc.keep, "yes", "the unknown field survives the take-off update");

  /* put it back: it continues from grownMs, not from zero */
  await p.evaluate(() => LOPDA_DEBUG.pet.souvShelf("grow1"));
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().shelf === "grow1");
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.souvState("grow1"))).stage, "grown");
  doc = await idb.doc(p, "data/users/local/pet/souvenirs/grow1");
  assert.ok(doc.plantedAt > 0, "a new stay has its own plantedAt");
  assert.equal(doc.keep, "yes", "the unknown field survives the put-back update");

  /* a match-only souvenir follows the room's weather without being on the shelf. The day's own weather is seeded by
     the pet's birth time, which is Date.now() on a running clock, so it is rain on some runs: pin a dry day first. */
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("sun"));
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.souvState("weather1"))).id, "calm");
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("rain"));
  assert.equal((await p.evaluate(() => LOPDA_DEBUG.pet.souvState("weather1"))).id, "wet");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: the keepsake box is a newest-first month grid with page turns, and fits 331 x 359", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { ...pw.devices["iPhone 13"], locale: "zh-CN", serviceWorkers: "block" });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const key = async (b) => { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(90); };
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet, now = Date.now();
    const s = P.fresh(now, P.rng(9));
    s.stage = "baby"; s.name = "芯仔"; s.boxSeen = 0; s.lastDay = null;
    return s;
  });
  await idb.setDoc(p, "data/users/local/pet", plan);
  const px = (n) => String(n % 4).repeat(256);
  for (let n = 1; n <= 5; n++) {
    await idb.setDoc(p, "data/users/local/pet/souvenirs/sep" + n, {
      name: { zh: "九月" + n, en: "Sep " + n }, line: { zh: "九月的第 " + n + " 天。", en: "Day " + n + " of September." },
      px: px(n), at: Date.UTC(2026, 8, n), ai: false, day: "2026-09-" + String(n).padStart(2, "0")
    });
  }
  for (let n = 1; n <= 22; n++) {
    await idb.setDoc(p, "data/users/local/pet/souvenirs/oct" + n, {
      name: { zh: "十月" + n, en: "Oct " + n }, line: { zh: "十月的第 " + n + " 天。", en: "Day " + n + " of October." },
      px: px(n), at: Date.UTC(2026, 9, n), ai: false, day: "2026-10-" + String(n).padStart(2, "0")
    });
  }
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(200);
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();

  /* the newest month first: October has 22 pictures, 15 a page (5 x 3, 44 px targets); the first picture is the newest */
  let text = await p.locator("#pet-panel").innerText();
  assert.match(text, /2026年10月/);
  assert.match(text, /1\/3/);
  assert.equal(await p.locator(".pet-tile").count(), 15);
  const tile = await p.locator(".pet-tile").first().boundingBox();
  assert.ok(tile.width >= 44 && tile.height >= 44, "each picture is a 44 px target");
  await p.setViewportSize({ width: 375, height: 587 });   /* the 331 x 359 LCD */
  await p.waitForTimeout(150);
  const fit = await p.evaluate(() => {
    const panel = document.getElementById("pet-panel").getBoundingClientRect();
    const grid = document.querySelector(".pet-souv-grid").getBoundingClientRect();
    const foot = document.querySelector(".pet-souvfoot").getBoundingClientRect();
    const v = document.getElementById("v-pet");
    return { panelBottom: panel.bottom, gridBottom: grid.bottom, footBottom: foot.bottom, scrollH: v.scrollHeight, clientH: v.clientHeight };
  });
  assert.ok(fit.gridBottom <= fit.panelBottom + 0.5 && fit.footBottom <= fit.panelBottom + 0.5, "the grid and its footer fit the panel");
  assert.ok(fit.scrollH <= fit.clientH, "the box does not scroll on 331 x 359");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(150);

  /* right walks the pictures; one more at the end of a page turns it, and past October's last comes September */
  for (let i = 0; i < 14; i++) await key("right");
  text = await p.locator("#pet-panel").innerText();
  assert.match(text, /2026年10月/);
  assert.match(text, /1\/3/);
  await key("right");
  text = await p.locator("#pet-panel").innerText();
  assert.match(text, /2026年10月/);
  assert.match(text, /2\/3/);
  assert.equal(await p.locator(".pet-tile").count(), 7);
  for (let i = 0; i < 6; i++) await key("right");
  await key("right");
  text = await p.locator("#pet-panel").innerText();
  assert.match(text, /2026年9月/);
  assert.match(text, /3\/3/);
  assert.equal(await p.locator(".pet-tile").count(), 5);
  await key("a");
  assert.match(await p.locator("#pet-panel").innerText(), /九月5/);
  await key("b");
  assert.equal(await p.locator(".pet-tile").count(), 5, "B goes back to the September page");
  await key("b");
  assert.ok(await p.isHidden("#pet-panel"), "B from the grid closes the box");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: a souvenir card says where it came from, an old document finds its place, and the card fits 331 x 359", { skip, timeout: 180000 }, async (t) => {
  const px = (n) => String(n % 4).repeat(256);
  const docs = [
    { id: "origin-key", ref: "key", name: { zh: "钥匙", en: "Key" }, line: { zh: "开不了这扇门。", en: "It opens no door." },
      at: Date.UTC(2026, 9, 1), day: "2026-10-01" },
    { id: "origin-post", ref: "post", name: { zh: "明信片", en: "Postcard" }, line: { zh: "一张小卡片。", en: "One small card." },
      at: Date.UTC(2026, 9, 2), day: "2026-10-02" },
    { id: "origin-aiwhere", ref: null, ai: true, where: { zh: "桥下", en: "under the old bridge" },
      name: { zh: "旧灯", en: "Old lamp" }, line: { zh: "一小块夜里的光。", en: "A little night light." },
      at: Date.UTC(2026, 9, 3), day: "2026-10-03" },
    { id: "origin-aiold", ref: null, ai: true,
      name: { zh: "夜光", en: "Night light" }, line: { zh: "旧件没有地点。", en: "An old find with no place." },
      at: Date.UTC(2026, 9, 4), day: "2026-10-04" },
    /* an old built-in document: no ref, no ai; "Shell" / 贝壳 must match the catalogue by name */
    { id: "origin-old", ref: null, name: { zh: "贝壳", en: "Shell" }, line: { zh: "海浪磨了很久。", en: "Worn by the waves." },
      at: Date.UTC(2026, 9, 5), day: "2026-10-05" }
  ];
  const run = async (locale) => {
    const zh = locale === "zh-CN";
    const docData = (d) => {
      const data = { name: d.name, line: d.line, px: px(1), at: d.at, ai: !!d.ai, day: d.day };
      if (d.ref) data.ref = d.ref;
      if (d.where) data.where = d.where;
      return data;
    };
    const { p, errors } = await page(t, { locale, serviceWorkers: "block", viewport: { width: 375, height: 667 } });
    await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
    await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
    await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
    const plan = await p.evaluate((name) => {
      const P = window.LopdaPet, now = Date.now();
      const s = P.fresh(now, P.rng(9));
      s.stage = "baby"; s.name = name; s.boxSeen = 0; s.lastDay = null;
      return s;
    }, zh ? "芯仔" : "Chip");
    await idb.setDoc(p, "data/users/local/pet", plan);
    for (const d of docs) await idb.setDoc(p, "data/users/local/pet/souvenirs/" + d.id, docData(d));
    await p.reload({ waitUntil: "networkidle" });
    await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
    await p.locator("#home .app", { hasText: zh ? "宠物" : "Pet" }).click();
    await p.locator("#v-pet:not([hidden])").waitFor();
    await p.waitForTimeout(200);
    await p.locator("#pet-keys .sk-start").click();
    await p.waitForSelector("#pet-panel:not([hidden])");
    await p.locator("#pet-panel .pet-menu").nth(1).click();
    await p.waitForTimeout(100);
    assert.equal(await p.locator("#pet-panel .pet-tile").count(), docs.length, "all seeded finds are in the box");

    /* the smallest LCD: 331 x 359 inside the case */
    await p.setViewportSize({ width: 375, height: 587 });
    await p.waitForTimeout(150);
    const expected = zh ? {
      "钥匙": "在路边捡到的", "明信片": "旅行回来带的", "旧灯": "出门在桥下找到的",
      "夜光": "出门时找到的", "贝壳": "在河滩捡到的"
    } : {
      "Key": "Found by the roadside", "Postcard": "Brought back from a trip", "Old lamp": "Found on a walk: under the old bridge",
      "Night light": "Found while out", "Shell": "Found by the riverbank"
    };
    for (const [name, line] of Object.entries(expected)) {
      await p.locator(`#pet-panel .pet-tile[aria-label^="${name}"]`).click();
      await p.waitForSelector("#pet-panel .pet-souvfrom");
      assert.equal(await p.locator("#pet-panel .pet-souvfrom").textContent(), line, name);
      if (name === (zh ? "贝壳" : "Shell")) {
        const oldDoc = await idb.doc(p, "data/users/local/pet/souvenirs/origin-old");
        assert.ok(!Object.prototype.hasOwnProperty.call(oldDoc, "ref"), "reading an old document does not add ref");
        assert.deepEqual(oldDoc, docData(docs.find((d) => d.id === "origin-old")), "the old document is left unchanged");
      }
      const fit = await p.evaluate(() => {
        const panel = document.getElementById("pet-panel");
        const card = document.querySelector("#pet-panel .pet-souv").getBoundingClientRect();
        const from = document.querySelector("#pet-panel .pet-souvfrom").getBoundingClientRect();
        const view = document.getElementById("v-pet");
        return { panel: panel.getBoundingClientRect().bottom, card: card.bottom, from: from.bottom,
          panelScroll: panel.scrollHeight, panelClient: panel.clientHeight, viewScroll: view.scrollHeight, viewClient: view.clientHeight };
      });
      assert.ok(fit.card <= fit.panel + 0.5 && fit.from <= fit.panel + 0.5, name + " fits inside the panel");
      assert.ok(fit.panelScroll <= fit.panelClient, name + " does not scroll the panel");
      assert.ok(fit.viewScroll <= fit.viewClient, name + " does not scroll the pet screen");
      await p.evaluate(() => { LOPDA_DEBUG.setButton("b", true); LOPDA_DEBUG.setButton("b", false); });
      await p.waitForTimeout(90);
      assert.ok(await p.locator("#pet-panel .pet-tile").first().isVisible(), "B returns to the box grid");
    }
    assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
  };
  await run("zh-CN");
  await run("en-US");
});

test("pet: the AI souvenir is made and saved with the pet screen never opened; opening plays the short walk-back", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  /* a baby with a known born time, on a day that has an outing */
  const plan = await p.evaluate(() => {
    const P = window.LopdaPet;
    const d = new Date(); d.setHours(9, 0, 0, 0);
    const start = d.getTime(), born = start - 5 * 86400000;
    const s = P.fresh(born, P.rng(77));
    s.stage = "baby"; s.opened = 2; s.hunger = 4; s.joy = 4; s.lastDay = null; s.name = "芯仔";
    s.care = 1;                                           /* kept well: the mood multiplier is 1, so the gate passes */
    for (let i = 0; i < 20; i++) {
      const t = start + i * 86400000, dt = new Date(t);
      const key = P.dayKey(t, -dt.getTimezoneOffset());
      const o = P.outingToday(s, key);
      if (o) return { save: s, key, hour: o.hour, at: t, outingAt: new Date(t).setHours(o.hour, 5, 0, 0) };
    }
    return null;
  });
  assert.ok(plan, "found a day with an outing");
  plan.save.last = plan.at;
  plan.save.today.day = null;
  plan.save.boxSeen = 0;
  await idb.setDoc(p, "data/users/local/pet", plan.save);

  /* boot at the outing hour with a fake AI line already in place; the pet is never opened */
  const answer = JSON.stringify({ name: { zh: "夜灯", en: "Night lamp" }, line: { zh: "一小块夜里的光。", en: "A little light from the night." }, px: Array(16).fill("0123012301230123") });
  await p.addInitScript((answer) => {
    window.__aiCalls = [];
    let lp;
    const fake = {
      on: () => true, err: () => "", watch: () => {},
      ask: (o) => { window.__aiCalls.push(o); const pr = Promise.resolve(answer); pr.stop = () => {}; return pr; }
    };
    /* settings.js installs the real line after core.js; keep the fake one for this boot */
    Object.defineProperty(window, "LP", {
      configurable: true,
      get() { return lp; },
      set(v) { lp = v; try { Object.defineProperty(v, "ai", { configurable: true, get() { return fake; }, set() {} }); } catch (e) {} }
    });
  }, answer);
  await p.clock.setSystemTime(new Date(plan.outingAt));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  let docs = [];
  for (let i = 0; i < 150; i++) {
    docs = await idb.under(p, "data/users/local/pet/souvenirs");
    if (docs.length) break;
    await p.waitForTimeout(100);
  }
  assert.equal(docs.length, 1, "the souvenir was saved with the pet screen closed");
  assert.equal(docs[0].ai, true, "the AI answer is the souvenir");
  assert.equal(docs[0].name.zh, "夜灯");
  assert.equal(docs[0].name.en, "Night lamp");
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 1, "one AI call for the day");
  assert.equal(await p.evaluate(() => LP.builtins.find((b) => b.id === "pet").tag()), "带回了", "the home tag already knows");
  const before = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(before.today.back, false, "not back yet");
  assert.equal(before.today.out, plan.hour, "the outing was decided at its hour");

  /* open the pet: it walks in holding the already-decided souvenir, then marks the day */
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForTimeout(200);
  const walking = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(walking.today.outPhase, "back", "the short walk-back, not an empty wait");
  await p.waitForFunction(() => LOPDA_DEBUG.pet.save().today.back === true, null, { timeout: 6000 });
  /* the box has it, with ai:true */
  await p.locator("#pet-keys .sk-start").click();
  await p.waitForSelector("#pet-panel:not([hidden])");
  await p.locator("#pet-panel .pet-menu").nth(1).click();
  assert.match(await p.locator("#pet-panel").innerText(), /2026年10月/);
  await p.locator(".pet-tile").first().click();
  assert.match(await p.locator("#pet-panel").innerText(), /夜灯/);
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 1, "still one call");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("pet: rain draws visible streaks and plays rain; wind plays wind; sun is silent", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.waitForTimeout(150);
  const frame = () => p.evaluate(() => {
    const c = document.getElementById("pet-cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    return Array.from(d);
  });
  const inkInWindow = (d) => {
    let n = 0;
    for (let y = 12; y < 44; y++) for (let x = 12; x < 48; x++) {
      const i = (y * 162 + x) * 4;
      if (d[i] === 31 && d[i + 1] === 42 && d[i + 2] === 20) n++;
    }
    return n;
  };
  const changed = (a, b) => {
    let inside = 0, outside = 0;
    for (let y = 0; y < 120; y++) for (let x = 0; x < 162; x++) {
      const i = (y * 162 + x) * 4;
      if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
      if (x >= 10 && x < 50 && y >= 10 && y < 46) inside++; else outside++;
    }
    return { inside, outside };
  };

  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("rain"));
  const rain = await frame();
  await p.clock.runFor(700);                              /* one room tick: the weather moves on */
  const rainLater = await frame();
  const rainMove = changed(rain, rainLater);
  assert.ok(rainMove.inside > 0, "rain animates in the window");
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("sun"));
  const sun = await frame();
  assert.ok(inkInWindow(rain) > inkInWindow(sun) + 40,
    `rain's streaks are clearly visible: ${inkInWindow(rain)} ink vs sun's ${inkInWindow(sun)}`);

  /* the sound is taken from the weather of the frame just drawn: rain plays rain, wind plays wind, sun is quiet */
  await p.evaluate(() => {
    window.__amb = [];
    const orig = LP.chip.ambience.bind(LP.chip);
    LP.chip.ambience = function (d) { window.__amb.push({ name: d && d.name, level: d && d.level }); return orig(d); };
    LOPDA_DEBUG.pet.setWeather("rain");
  });
  await p.waitForTimeout(120);
  let amb = await p.evaluate(() => window.__amb);
  assert.ok(amb.some((a) => a.name === "rain" && a.level > 0 && a.level < 0.3), "rain plays at a low level");
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("sun"));
  await p.waitForTimeout(120);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, null, "sun is silent");
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("wind"));
  await p.waitForTimeout(120);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, "wind", "wind plays the wind preset, never rain");
  await p.evaluate(() => LOPDA_DEBUG.pet.setWeather("rain"));
  await p.waitForTimeout(120);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, "rain", "rain is back with its own frame");

  /* a sub-screen covers the window: the rain stops, and it comes back with the room */
  await p.evaluate(() => LOPDA_DEBUG.setButton("start", true));
  await p.evaluate(() => LOPDA_DEBUG.setButton("start", false));
  await p.waitForTimeout(120);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, null, "a panel over the window silences the rain");
  await p.evaluate(() => { LOPDA_DEBUG.setButton("b", true); LOPDA_DEBUG.setButton("b", false); });
  await p.waitForTimeout(120);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, "rain", "the room brings its rain back");

  /* HOME stops it */
  await p.click("#home-key");
  await p.waitForTimeout(250);
  amb = await p.evaluate(() => window.__amb);
  assert.equal(amb[amb.length - 1].name, null, "HOME stops the rain");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});


test("pet: without storage it lives on screen but sends no AI and starts no outing", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => { Object.defineProperty(window, "indexedDB", { configurable: true, value: undefined }); });
  await p.clock.install({ time: new Date(2026, 9, 11, 9, 0) });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  assert.equal(await p.evaluate(() => !!LP.S.db), false, "the store is unavailable");
  await p.locator("#home .app", { hasText: "宠物" }).click();
  await p.locator("#v-pet:not([hidden])").waitFor();
  await p.waitForFunction(() => window.LOPDA_DEBUG.pet && LOPDA_DEBUG.pet.save());
  await p.evaluate(() => LOPDA_DEBUG.pet.hatch());
  await p.evaluate(() => {
    window.__aiCalls = [];
    window.LP.ai = {
      on: () => true, err: () => "", watch: () => {},
      ask: (o) => { window.__aiCalls.push(o); const pr = Promise.resolve("{}"); pr.stop = () => {}; return pr; }
    };
  });
  await p.evaluate(() => LOPDA_DEBUG.pet.forceOuting());
  await p.waitForTimeout(1200);
  const s = await p.evaluate(() => LOPDA_DEBUG.pet.save());
  assert.equal(await p.evaluate(() => window.__aiCalls.length), 0, "no AI call without storage");
  assert.equal(s.today.ai, false, "the day is not marked as asked");
  assert.ok(!s.today.outPhase, "no outing is started without storage");
  assert.equal(s.stage, "baby", "the pet still lives on the screen");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e) && !/Lo-PDA storage failed/.test(e)), []);
});


/* ---------- notes 2.0 (docs/design/notes.md): today and 那年今日, tags, search, pins, the trash, zip out and in, send ---------- */
const NOTES_DAY = new Date(2026, 9, 15, 9, 41);    /* Thursday 2026-10-15, lunar 九月初六 */
const notesPage = async (t, { time = NOTES_DAY, init, ...opts } = {}) => {
  /* an iPhone SE: with the chin pad the LCD is 331 x 359, the smallest screen */
  const { p, errors } = await page(t, { locale: "zh-CN", serviceWorkers: "block", viewport: { width: 375, height: 667 }, ...opts });
  if (init) await p.addInitScript(init);
  await p.clock.install({ time });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  const open = async () => {
    await p.click("#home-key");
    await p.locator("#home .app", { hasText: "记事本" }).click();
    await p.locator("#v-notes:not([hidden])").waitFor();
    await p.waitForTimeout(200);
  };
  /* the chin pad, as the pad's own buttons press it */
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(80); } };
  const rows = () => p.$$eval("#notes-main li", (l) => l.map((x) => (x.classList.contains("on") ? "*" : "") + x.querySelector(".t").textContent));
  const sheet = () => p.$$eval("#notes-sheet li", (l) => l.map((x) => (x.classList.contains("on") ? "*" : "") + x.textContent));
  const docs = () => p.evaluate(() => LP.S.refs.notes.get().then((q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data()))));
  const saved = () => p.waitForFunction(() => document.getElementById("note-state").textContent === "已保存", null, { timeout: 5000 });
  const write = async (text) => { await key("a"); await p.keyboard.type(text); await saved(); };
  return { p, errors, open, key, rows, sheet, docs, saved, write };
};
/* no horizontal scroll and every tap target at least 44 px tall on the screen now showing */
const fits = (p) => p.evaluate(() => {
  const bad = [], view = [...document.querySelectorAll("#screen > .view")].find((v) => !v.hidden);
  for (const e of [view, ...view.querySelectorAll("*")]) {
    if (e.closest("[hidden]") || !e.getClientRects().length) continue;
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "hidden" && e.clientWidth > 0 && !/^(SPAN|SMALL|MARK|P|B|I)$/.test(e.nodeName)) bad.push("scrolls sideways: " + e.className + " " + e.id);
    const tap = e.matches("button, li[onclick], .lcd-menu li:not(.label), input, textarea");
    if (tap && e.getBoundingClientRect().height < 43.5) bad.push("under 44 px: " + (e.id || e.className || e.nodeName) + " " + e.textContent.slice(0, 20));
  }
  /* soft keys are never cut off by the edge of the view (they were 8 px short on the list: padding inside a fixed 44 px row) */
  const vr = view.getBoundingClientRect();
  for (const k of view.querySelectorAll(".softkeys .sk")) {
    if (k.closest("[hidden]") || !k.getClientRects().length) continue;
    const r = k.getBoundingClientRect(), box = k.closest(".softkeys").getBoundingClientRect();
    if (r.bottom > vr.bottom + 0.5 || r.right > vr.right + 0.5 || r.bottom > box.bottom + 0.5) bad.push("cut off: " + k.className + " " + k.textContent);
  }
  const s = document.getElementById("screen").getBoundingClientRect();
  return { bad, w: Math.round(view.getBoundingClientRect().width), h: Math.round(view.getBoundingClientRect().height), screen: [s.width, s.height] };
});

test("notes: the cursor starts on 今天; A writes today's diary, titled with the date; nothing is left behind by only looking", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.open();
  assert.deepEqual(await n.rows(), ["*今天 · 写点什么", "新建"]);
  /* open today and go back without typing: no diary */
  await n.key("a");
  await n.p.locator("#v-note:not([hidden])").waitFor();
  assert.equal(await n.p.inputValue("#note-body"), "10月15日 周四 · 九月初六\n");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "note-body");
  assert.ok(await n.p.isHidden("#note-years"));
  await n.key("b");
  assert.deepEqual(await n.docs(), []);
  assert.deepEqual(await n.rows(), ["*今天 · 写点什么", "新建"]);
  /* now write: the doc comes with the first keystroke, Enter is a newline (not START) */
  await n.key("a");
  await n.p.keyboard.type("去公园。");
  await n.p.keyboard.press("Enter");
  await n.p.keyboard.type("看了银杏。");
  await n.saved();
  assert.ok(await n.p.isHidden("#note-sheet"));
  await n.key("b");
  const d = await n.docs();
  assert.equal(d.length, 1);
  assert.equal(d[0].body, "10月15日 周四 · 九月初六\n去公园。\n看了银杏。");
  assert.equal(d[0].day, "2026-10-15");
  assert.equal(d[0].created, d[0].updated);
  assert.deepEqual(await n.rows(), ["*今天 · 10月15日 周四", "新建", "10月15日 周四 · 九月初六"]);
  /* 今天 opens the same diary again */
  await n.key("a");
  assert.equal(await n.p.inputValue("#note-body"), d[0].body);
  await n.key("b");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: a year later the diary page shows 那年今日, and A opens that year's diary", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t, { time: new Date(2025, 9, 15, 21, 0) });
  await n.open();
  await n.write("去 Brooklyn 看了展。");
  await n.key("b");
  await n.p.clock.setSystemTime(new Date(2026, 9, 15, 8, 0));
  await n.open();
  assert.deepEqual(await n.rows(), ["*今天 · 写点什么", "新建", "10月15日 周三 · 八月廿四"]);
  await n.key("a");
  /* writing: folded to one row, so the keyboard leaves room for the text (issue #357) */
  const years = () => n.p.$$eval("#note-years li", (l) => l.map((x) => x.textContent));
  assert.deepEqual(await years(), ["那年今日 · 1 篇"]);
  /* the keyboard goes away: the page is read, the rows unfold, and ▲ from the top of the text goes onto the row */
  await n.p.evaluate(() => document.activeElement.blur());
  assert.ok(await n.p.isVisible("#note-read"));
  assert.deepEqual(await years(), ["那年今日", "2025 · 去 Brooklyn 看了展。"]);
  await n.key("up");
  assert.deepEqual(await n.p.$$eval("#note-years li.on", (l) => l.map((x) => x.textContent)), ["2025 · 去 Brooklyn 看了展。"]);
  await n.key("a");
  assert.equal(await n.p.inputValue("#note-body"), "10月15日 周三 · 八月廿四\n去 Brooklyn 看了展。");
  /* still nothing written for 2026 */
  assert.equal((await n.docs()).length, 1);
  /* a tap on the folded row while writing reads the page and unfolds; a tap on the year's row then opens it */
  await n.key("b", "a");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "note-body");
  await n.p.click("#note-years li.fold");
  assert.ok(await n.p.isVisible("#note-read"));
  assert.deepEqual(await years(), ["那年今日", "2025 · 去 Brooklyn 看了展。"]);
  await n.p.click("#note-years li:nth-child(2)");
  assert.equal(await n.p.inputValue("#note-body"), "10月15日 周三 · 八月廿四\n去 Brooklyn 看了展。");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: a note from the list opens to read, with no keyboard; a tap on a word writes there; the keyboard going away reads again; A writes at the end", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  const body = "读书笔记\n第一章讲的是公园里的银杏和秋天的风。\nThe quick brown fox jumps over the lazy dog.";
  await n.p.evaluate(async (body) => {
    await LP.S.refs.notes.doc().set({ body, created: new Date(2025, 9, 14, 9, 0).getTime(), updated: new Date(2025, 9, 15, 21, 4).getTime() });
    await LP.S.refs.notes.doc().set({ body: "旧笔记\n0.21.0 以前写的", updated: new Date(2026, 2, 5, 8, 0).getTime() });
    await LP.S.refs.notes.doc().set({ body: "很长\n" + Array.from({ length: 80 }, (_, i) => "第 " + i + " 行").join("\n"), updated: new Date(2024, 0, 1).getTime() });
  }, body);
  await n.open();
  await n.p.click("#notes-list li:has-text('读书笔记') button");
  await n.p.locator("#v-note:not([hidden])").waitFor();
  const state = () => n.p.evaluate(() => ({ focus: document.activeElement.id, ro: document.getElementById("note-body").readOnly,
    reading: !document.getElementById("note-read").hidden, writing: !document.getElementById("note-body").hidden,
    time: document.getElementById("note-time").hidden ? null : document.getElementById("note-time").textContent,
    at: document.getElementById("note-body").selectionStart }));
  let s = await state();
  assert.deepEqual([s.focus === "note-body", s.ro, s.reading, s.writing], [false, true, true, false]);
  assert.equal(s.time, "2025年10月15日 周三 21:04");
  assert.equal(await n.p.textContent("#note-read"), body);
  /* a tap on "brown": the middle of one of the word's client rects, never of its bounding box (CLAUDE.md) */
  const word = body.indexOf("brown");
  const spot = await n.p.evaluate((word) => {
    const r = document.createRange(), node = document.getElementById("note-read").firstChild;
    r.setStart(node, word); r.setEnd(node, word + 5);
    const b = r.getClientRects()[0];
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }, word);
  await n.p.mouse.click(spot.x, spot.y);
  s = await state();
  assert.deepEqual([s.focus, s.ro, s.reading, s.writing, s.time], ["note-body", false, false, true, null]);
  assert.ok(s.at >= word && s.at <= word + 5, "caret " + s.at + " in brown at " + word);
  assert.ok(await n.p.isVisible("#note-state"));
  await n.p.keyboard.type("X");
  await n.saved();
  assert.match(await n.p.inputValue("#note-body"), /The quick (X?brown|bX?rown|brX?own|broX?wn|browX?n|brownX?) fox/);
  /* the keyboard goes away: reading again, the line under the bar says when, with the year */
  await n.p.evaluate(() => document.activeElement.blur());
  s = await state();
  assert.deepEqual([s.focus === "note-body", s.ro, s.reading, s.writing], [false, true, true, false]);
  assert.equal(s.time, "2026年10月15日 周四 09:41");
  /* A: writing with the caret at the end */
  await n.key("a");
  s = await state();
  const now = await n.p.inputValue("#note-body");
  assert.deepEqual([s.focus, s.writing, s.at], ["note-body", true, now.length]);
  /* START: options, with created, modified and the count of characters */
  await n.key("start");
  assert.ok(await n.p.isVisible("#note-read"));
  const count = Array.from(now.replace(/\s+/g, "")).length;
  assert.equal(await n.p.textContent("#note-sheet .notes-status"), "创建 2025.10.14 09:00 · 修改 2026.10.15 09:41 · " + count + " 字");
  await n.key("b", "b");
  /* a note from before 0.21.0 has no created: only 修改 */
  await n.p.click("#notes-list li:has-text('旧笔记') button");
  assert.equal(await n.p.textContent("#note-time"), "2026年3月5日 周四 08:00");
  await n.key("start");
  assert.equal(await n.p.textContent("#note-sheet .notes-status"), "修改 2026.03.05 08:00 · 13 字");
  await n.key("b", "b");
  /* ▲▼ scroll a page while reading */
  await n.p.click("#notes-list li:has-text('很长') button");
  const top = () => n.p.evaluate(() => document.getElementById("note-read").scrollTop);
  assert.equal(await top(), 0);
  await n.key("down");
  const page1 = await top();
  assert.ok(page1 > 150, "scrolled " + page1);
  await n.key("down");
  assert.ok(await top() > page1);
  await n.key("up", "up");
  assert.equal(await top(), 0);
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "");
  await n.key("b");
  /* 今天 and 新建 still open to write */
  await n.p.click("#notes-top li:nth-child(1) button");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "note-body");
  await n.key("b");
  await n.p.click("#notes-top li:nth-child(2) button");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "note-body");
  assert.equal(await n.p.inputValue("#note-body"), "");
  await n.key("b");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: the keyboard going away keeps the place the writing scrolled to; A from the top of a long note shows the end, where the caret is", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "很长\n" + Array.from({ length: 120 }, (_, i) => "第 " + i + " 行").join("\n"), updated: new Date(2024, 0, 1).getTime() });
  });
  await n.open();
  await n.p.click("#notes-list li:has-text('很长') button");
  await n.p.locator("#note-read:not([hidden])").waitFor();
  const at = () => n.p.evaluate(() => { const ta = document.getElementById("note-body"), rd = document.getElementById("note-read");
    return { ta: ta.scrollTop, rd: rd.scrollTop, taMax: ta.scrollHeight - ta.clientHeight, caret: ta.selectionStart, len: ta.value.length, reading: !rd.hidden }; });
  /* a tap near the top writes there; the text then scrolls down in the textarea; the keyboard goes away (issue #356) */
  const box = await n.p.locator("#note-read").boundingBox();
  await n.p.mouse.click(box.x + 30, box.y + 10);
  let s = await at();
  assert.equal(s.reading, false);
  await n.p.evaluate(() => { document.getElementById("note-body").scrollTop = 900; });
  await n.p.evaluate(() => document.activeElement.blur());
  s = await at();
  assert.equal(s.reading, true);
  assert.ok(Math.abs(s.rd - 900) <= 2, "reading stays at " + s.rd + ", not back at the top");
  /* back to the top, then A: the caret goes to the end and the text with it */
  await n.p.evaluate(() => { document.getElementById("note-read").scrollTop = 0; });
  await n.key("a");
  s = await at();
  assert.equal(s.caret, s.len);
  assert.ok(s.taMax > 0 && Math.abs(s.ta - s.taMax) <= 2, "scrolled to the end: " + s.ta + " of " + s.taMax);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: list rows date a note by the time today, the day this year, the full date before", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "今早\n一", updated: new Date(2026, 9, 15, 8, 5).getTime() });
    await LP.S.refs.notes.doc().set({ body: "春天\n二", updated: new Date(2026, 2, 5, 21, 4).getTime() });
    await LP.S.refs.notes.doc().set({ body: "去年\n三", updated: new Date(2025, 9, 15, 21, 4).getTime() });
  });
  await n.open();
  assert.deepEqual(await n.p.$$eval("#notes-list li .d", (l) => l.map((x) => x.textContent)), ["08:05 · 一", "3月5日 · 二", "2025.10.15 · 三"]);
  /* in English */
  await n.p.evaluate(() => LP.setLang("en"));
  await n.p.waitForTimeout(150);
  assert.deepEqual(await n.p.$$eval("#notes-list li .d", (l) => l.map((x) => x.textContent)), ["08:05 · 一", "5 Mar · 二", "15 Oct 2025 · 三"]);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: tags from #words, the 日记 and 摘抄 groups, filtering and B back to all", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.open();
  await n.write("今天 #读书 #散步");
  await n.key("b");
  await n.key("down", "a");                                   /* 新建 */
  await n.p.keyboard.type("书单\n#读书 #Idea 和 ＃idea");
  await n.saved(); await n.key("b");
  await n.p.click("#notes-top li:nth-child(2) button");
  await n.p.keyboard.type("买胶卷 # 不是标签");
  await n.saved(); await n.key("b");
  await n.p.evaluate(() => LP.notes.append("《词典》", "《词典》 green\n「pigment」"));
  await n.key("start");
  assert.deepEqual(await n.sheet(), ["*标签…", "回收站", "全部导出", "导入", "按键说明"]);
  await n.key("a");
  assert.deepEqual(await n.sheet(), ["*日记1", "摘抄1", "#读书2", "#Idea1", "#散步1"]);
  await n.key("down", "down", "a");
  assert.equal(await n.p.textContent("#notes-filter"), "#读书 · 2 篇");
  assert.deepEqual(await n.rows(), ["*书单", "10月15日 周四 · 九月初六"]);
  assert.match(await n.p.textContent("#notes-keys .sk-b"), /返回/);
  await n.key("b");
  assert.ok(await n.p.isHidden("#notes-filter"));
  assert.equal((await n.rows()).length, 6);
  assert.match(await n.p.textContent("#notes-keys .sk-b"), /^B$/);
  /* 摘抄: the note LP.notes.append made */
  await n.key("start", "a", "down", "a");
  assert.deepEqual(await n.rows(), ["*《词典》"]);
  assert.equal(await n.p.textContent("#notes-filter"), "摘抄 · 1 篇");
  assert.equal((await n.docs()).find((d) => d.body.startsWith("《词典》")).src, "dict");
  /* 日记 by a tap */
  await n.key("b", "start", "a");
  await n.p.click("#notes-sheet li:nth-child(1)");
  assert.deepEqual(await n.rows(), ["*10月15日 周四 · 九月初六"]);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: 摘抄 also holds quotes without src: one written before 0.21.0, and one that came back from an export", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "《词典》\n\n《词典》 green\n「pigment」", updated: Date.now() - 5000 });
    await LP.S.refs.notes.doc().set({ body: "读《红楼梦》\n第一回", updated: Date.now() - 6000 });
  });
  await n.open();
  const dir = tempDir(t);
  await writeFile(join(dir, "quote.md"), "---\ncreated: 2026-10-01T10:00:00+08:00\ntags: []\n---\n《Alice’s Adventures in Wonderland》\n\n《Alice’s Adventures in Wonderland》 I. Down the Rabbit-Hole\n「Alice」\n");
  await n.p.setInputFiles("#notes-file", join(dir, "quote.md"));
  await n.p.waitForFunction(() => /导入 1 篇/.test(document.getElementById("toast").textContent));
  const d = await n.docs();
  assert.ok(d.every((x) => !("src" in x)), JSON.stringify(d));
  await n.key("start", "a");
  assert.deepEqual(await n.sheet(), ["*日记0", "摘抄2"]);
  await n.key("down", "a");
  assert.equal(await n.p.textContent("#notes-filter"), "摘抄 · 2 篇");
  assert.deepEqual(await n.rows(), ["*《词典》", "《Alice’s Adventures in Wonderland》"]);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: Chinese search as you type, the hit inverted in a snippet; ▼ to the results; B clears", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    for (const body of ["买胶卷\n周六去裁片。Film: 8 frames.", "读书笔记\n第一章讲的是公园里的银杏和秋天的风。", "Ｆｉｌｍ 清单"]) {
      await LP.S.refs.notes.doc().set({ body, updated: Date.now() });
    }
  });
  await n.open();
  await n.key("select");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "notes-q");
  await n.p.keyboard.type("银杏");
  await n.p.waitForFunction(() => /找到 1 篇/.test(document.getElementById("notes-filter").textContent));
  assert.deepEqual(await n.rows(), ["*读书笔记"]);
  assert.equal(await n.p.textContent("#notes-list .d"), "…记 第一章讲的是公园里的银杏和秋天的风。");
  assert.equal(await n.p.textContent("#notes-list .d mark"), "银杏");
  const inverted = await n.p.$eval("#notes-list li.on .d mark", (m) => [getComputedStyle(m).backgroundColor, getComputedStyle(m).color]);
  assert.deepEqual(inverted, ["rgb(163, 173, 126)", "rgb(31, 42, 20)"], "the hit is inverted inside the inverted row");
  /* width and case do not matter */
  await n.p.fill("#notes-q", "film");
  await n.p.waitForFunction(() => /找到 2 篇/.test(document.getElementById("notes-filter").textContent));
  await n.p.keyboard.press("ArrowDown");
  assert.notEqual(await n.p.evaluate(() => document.activeElement.id), "notes-q");
  assert.equal((await n.rows())[0][0], "*");
  await n.key("down");
  assert.equal((await n.rows())[1][0], "*");
  await n.key("b");
  assert.equal(await n.p.inputValue("#notes-q"), "");
  assert.equal((await n.rows()).length, 5);
  await n.p.fill("#notes-q", "没有的词");
  await n.p.waitForFunction(() => /没有找到/.test(document.getElementById("notes-empty").textContent));
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: pinned notes come first; 置顶 and 取消置顶 from the editor's options", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    let t = Date.now() - 10000;
    for (const body of ["旧的", "中间", "新的"]) await LP.S.refs.notes.doc().set({ body, updated: t += 1000 });
  });
  await n.open();
  assert.deepEqual((await n.rows()).slice(2).map((x) => x.replace(/^\*/, "")), ["新的", "中间", "旧的"]);
  await n.key("down", "down", "down", "down", "a");             /* 旧的 */
  await n.key("start");
  assert.deepEqual(await n.p.$$eval("#note-sheet li", (l) => l.map((x) => x.textContent)), ["置顶", "发送到…", "删除"]);
  await n.key("a");
  await n.p.waitForFunction(() => /已置顶/.test(document.getElementById("toast").textContent));
  await n.key("b");
  assert.deepEqual((await n.rows()).slice(2).map((x) => x.replace(/^\*/, "")), ["◆ 旧的", "新的", "中间"]);
  /* the options button does the same as START */
  await n.p.click("#notes-list li:nth-child(1) button");
  await n.p.click("#note-opts");
  assert.equal(await n.p.textContent("#note-sheet li:nth-child(1)"), "取消置顶");
  await n.p.click("#note-sheet li:nth-child(1)");
  await n.key("b");
  assert.deepEqual((await n.rows()).slice(2).map((x) => x.replace(/^\*/, "")), ["新的", "中间", "旧的"]);
  assert.ok(!(await n.docs()).some((d) => "pinned" in d));
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: delete goes to the trash in one press; restore; purge twice; the trash empties itself after 30 days", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  /* a new note with nothing typed is simply gone: no word about a trash it never went to (issue #358) */
  await n.open();
  await n.key("down", "a");
  await n.p.locator("#v-note:not([hidden])").waitFor();
  await n.key("start", "down", "down", "a");
  await n.p.locator("#v-notes:not([hidden])").waitFor();
  assert.ok(!/回收站/.test(await n.p.textContent("#toast")), "no 已移到回收站 for a note that was never stored");
  assert.deepEqual(await n.docs(), []);
  await n.p.click("#home-key");
  await n.p.evaluate(async () => {
    for (const body of ["一", "二", "三"]) await LP.S.refs.notes.doc().set({ body, updated: Date.now() });
    await LP.refresh("notes");
  });
  await n.open();
  const del = async (title) => {
    await n.p.click(`#notes-list li:has-text("${title}") button`);
    await n.key("start", "down", "down", "a");
    await n.p.waitForFunction(() => /已移到回收站/.test(document.getElementById("toast").textContent));
  };
  await del("一"); await del("二"); await del("三");
  assert.deepEqual((await n.rows()).map((x) => x.replace(/^\*/, "")), ["今天 · 写点什么", "新建"]);
  await n.key("start", "down", "a");
  assert.deepEqual((await n.sheet()).map((x) => x.replace(/\d+ 天后清除/, "")), ["*三", "二", "一"]);
  assert.match((await n.sheet())[0], /30 天后清除/);
  /* restore 三 */
  await n.key("a", "a");
  await n.p.waitForFunction(() => /已恢复/.test(document.getElementById("toast").textContent));
  assert.equal((await n.sheet()).length, 2);
  /* purge 二: the first A only arms it */
  await n.key("a", "down", "a");
  assert.match((await n.sheet())[1], /确认永久删除/);
  assert.equal((await n.docs()).length, 3);
  await n.key("a");
  assert.equal((await n.docs()).length, 2);
  assert.equal((await n.sheet()).length, 1);
  await n.key("b", "b");
  assert.deepEqual((await n.rows()).slice(2).map((x) => x.replace(/^\*/, "")), ["三"]);
  /* 31 days on, the handheld starts again: 一 is gone for good, 三 stays */
  await n.p.clock.setSystemTime(new Date(NOTES_DAY.getTime() + 31 * 86400000));
  await n.p.reload({ waitUntil: "networkidle" });
  await n.p.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…");
  await n.p.waitForFunction(() => LP.S.refs.notes.get().then((q) => q.size === 1));
  assert.deepEqual((await n.docs()).map((d) => d.body), ["三"]);
  /* START empties the trash, twice */
  await n.open();
  await del("三");
  await n.key("start", "down", "a", "start");
  assert.match(await n.p.textContent("#notes-sheet .sk-start"), /确认/);
  assert.equal((await n.docs()).length, 1);
  await n.key("start");
  await n.p.waitForFunction(() => /回收站已清空/.test(document.getElementById("toast").textContent));
  assert.deepEqual(await n.docs(), []);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: 今天 and 新建 read as actions; the 笔记 · n 篇 heading counts notes outside the trash, is never the cursor, and gives way to 找到 while searching", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    /* distinct times, so 三 is surely the newest and the first note under the heading */
    let i = 0;
    for (const body of ["一", "二", "三"]) await LP.S.refs.notes.doc().set({ body, updated: Date.now() + 1000 * i++ });
  });
  await n.open();
  const head = () => n.p.evaluate(() => { const h = document.getElementById("notes-count"); return h.hidden ? null : h.textContent; });
  assert.equal(await head(), "笔记 · 3 篇");
  assert.deepEqual(await n.p.$$eval("#notes-top .mk", (l) => l.map((x) => x.textContent)), ["▶", "＋"]);
  assert.equal(await n.p.$$eval("#notes-top .d", (l) => l.length), 0, "no second line on the action rows");
  const looks = await n.p.$$eval("#notes-top button", (l) => l.map((b) => [Math.round(b.getBoundingClientRect().height), getComputedStyle(b).borderBottomStyle]));
  assert.deepEqual(looks, [[44, "none"], [44, "none"]]);
  assert.equal(await n.p.$eval("#notes-count", (h) => h.tabIndex), -1);
  /* ▼ from 新建 lands on the first note, ▲ comes back */
  await n.key("down");
  assert.equal((await n.rows())[1], "*新建");
  await n.key("down");
  assert.equal((await n.rows())[2], "*三");
  await n.key("up");
  assert.equal((await n.rows())[1], "*新建");
  /* a delete takes one off, a restore puts it back */
  await n.p.click('#notes-list li:has-text("二") button');
  await n.key("start", "down", "down", "a");
  await n.p.waitForFunction(() => /已移到回收站/.test(document.getElementById("toast").textContent));
  assert.equal(await head(), "笔记 · 2 篇");
  await n.key("start", "down", "a", "a", "a");
  await n.p.waitForFunction(() => /已恢复/.test(document.getElementById("toast").textContent));
  await n.key("b", "b");
  assert.equal(await head(), "笔记 · 3 篇");
  /* searching, one line: 找到 instead of the heading */
  await n.key("select");
  await n.p.keyboard.type("三");
  await n.p.waitForFunction(() => /找到 1 篇/.test(document.getElementById("notes-filter").textContent));
  assert.equal(await head(), null);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: 全部导出 writes a zip of .md files, 导入 brings it back after everything was deleted, duplicates skipped", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.open();
  await n.write("今天 #读书");
  await n.key("b");
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "书单\n#读书 三本", updated: Date.now() - 5000, created: Date.now() - 86400000, pinned: true });
    await LP.S.refs.notes.doc().set({ body: "a/b: c?", updated: Date.now() - 6000 });
    await LP.S.refs.notes.doc().set({ body: "书单\n另一份", updated: Date.now() - 7000 });
  });
  await n.open();
  const before = (await n.docs()).map(({ id, ...d }) => d).sort((a, b) => (a.body < b.body ? -1 : 1));
  await n.key("start");
  assert.equal(await n.p.textContent("#notes-sheet .notes-status"), "还没导出过");
  const [dl] = await Promise.all([n.p.waitForEvent("download"), n.key("down", "down", "a")]);
  assert.equal(dl.suggestedFilename(), "lopda-notes-20261015.zip");
  const file = join(tempDir(t), "notes.zip");
  await dl.saveAs(file);
  await n.p.waitForFunction(() => /已导出 4 篇/.test(document.getElementById("toast").textContent));
  assert.equal(await n.p.textContent("#notes-sheet .notes-status"), "上次导出：今天");
  await n.key("b");
  /* the zip: names, the diary folder, front matter, bodies untouched */
  const zip = await readFile(file), names = [];
  const eocd = zip.lastIndexOf(Buffer.from("PK\x05\x06"));
  for (let p = zip.readUInt32LE(eocd + 16), k = 0; k < zip.readUInt16LE(eocd + 10); k++) {
    const nl = zip.readUInt16LE(p + 28);
    names.push({ name: zip.subarray(p + 46, p + 46 + nl).toString() });
    p += 46 + nl;
  }
  assert.deepEqual(names.map((x) => x.name), ["书单.md", "日记/10月15日 周四 · 九月初六.md", "ab c.md", "书单 (2).md"]);
  const text = zip.toString("utf8");
  assert.match(text, /---\ncreated: 2026-10-14T09:41:\d\d[+-]\d\d:\d\d\nupdated: [^\n]+\ntags: \[读书\]\npinned: true\n---\n书单\n#读书 三本/);
  assert.match(text, /tags: \[读书\]\ndate: 2026-10-15\n---\n10月15日 周四 · 九月初六\n今天 #读书/);
  /* delete everything (to the trash), import the zip: the same notes come back */
  for (let i = 0; i < 4; i++) {
    await n.p.click("#notes-list li:nth-child(1) button");
    await n.key("start", "down", "down", "a");
    await n.p.waitForTimeout(150);
  }
  assert.equal((await n.rows()).length, 2);
  await n.p.setInputFiles("#notes-file", file);
  await n.p.waitForFunction(() => /导入 4 篇/.test(document.getElementById("toast").textContent));
  const live = (await n.docs()).filter((d) => !d.deleted).map(({ id, ...d }) => d).sort((a, b) => (a.body < b.body ? -1 : 1));
  assert.deepEqual(live.map((d) => d.body), before.map((d) => d.body));
  assert.deepEqual(live.map((d) => [d.day, !!d.pinned]), before.map((d) => [d.day, !!d.pinned]));
  assert.deepEqual(live.map((d) => d.created), before.map((d) => Math.floor((d.created || d.updated) / 1000) * 1000));
  /* again: all four are there already */
  await n.p.setInputFiles("#notes-file", file);
  await n.p.waitForFunction(() => /导入 0 篇，跳过 4 篇重复/.test(document.getElementById("toast").textContent));
  /* loose files (ASCII names: Playwright here drops files whose local path is not ASCII): .txt from Apple Notes with its title on the first line, a .md with an empty first line, other files ignored */
  const dir = tempDir(t);
  await writeFile(join(dir, "apple-note.txt"), "\uFEFF从备忘录来的\n第二行");
  await writeFile(join(dir, "untitled.md"), "\n只有正文");
  await writeFile(join(dir, "photo.png"), "not text");
  await n.p.setInputFiles("#notes-file", [join(dir, "apple-note.txt"), join(dir, "untitled.md"), join(dir, "photo.png")]);
  await n.p.waitForFunction(() => /导入 2 篇/.test(document.getElementById("toast").textContent), null, { timeout: 5000 });
  const bodies = (await n.docs()).filter((d) => !d.deleted).map((d) => d.body);
  assert.ok(bodies.includes("从备忘录来的\n第二行"));
  assert.ok(bodies.includes("untitled\n\n只有正文"));
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: a deflated zip from another program imports; a broken one says so", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.open();
  const { deflateRawSync, crc32 } = await import("node:zlib");
  const entry = (name, text, off) => {
    const nm = Buffer.from(name), raw = Buffer.from(text), data = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(raw), 14);
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc32(raw), 16);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    return { local: Buffer.concat([h, nm, data]), central: Buffer.concat([c, nm]) };
  };
  const parts = [], cds = []; let off = 0;
  for (const [name, text] of [["Notes/Obsidian 笔记.md", "---\ntags: [x]\n---\nObsidian 笔记\n#x 内容"], ["__MACOSX/Notes/._Obsidian 笔记.md", "junk"], ["Notes/.hidden.md", "hidden"], ["Notes/", ""]]) {
    const e = entry(name, text, off); parts.push(e.local); cds.push(e.central); off += e.local.length;
  }
  const cd = Buffer.concat(cds), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cds.length, 8); end.writeUInt16LE(cds.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  const dir = tempDir(t);
  await writeFile(join(dir, "export.zip"), Buffer.concat([...parts, cd, end]));
  await writeFile(join(dir, "broken.zip"), Buffer.from("PK\x03\x04 this is not really a zip"));
  await n.p.setInputFiles("#notes-file", join(dir, "export.zip"));
  await n.p.waitForFunction(() => /导入 1 篇/.test(document.getElementById("toast").textContent));
  assert.deepEqual((await n.docs()).map((d) => d.body), ["Obsidian 笔记\n#x 内容"]);
  await n.p.setInputFiles("#notes-file", join(dir, "broken.zip"));
  await n.p.waitForFunction(() => /导入失败：zip: no end of central directory/.test(document.getElementById("toast").textContent));
  /* a loose .md with no front matter keeps the file's own time, not the moment of the import (issue #360); its emoji are
     left out, and the summary says so (issue #361) */
  const when = new Date(2025, 2, 1, 8, 30);
  await writeFile(join(dir, "旧笔记.md"), "旧笔记\n去年春天😀的事");
  await utimes(join(dir, "旧笔记.md"), when, when);
  await n.p.setInputFiles("#notes-file", join(dir, "旧笔记.md"));
  await n.p.waitForFunction(() => /导入 1 篇.*emoji/.test(document.getElementById("toast").textContent));
  const old = (await n.docs()).find((d) => /^旧笔记/.test(d.body));
  assert.equal(old.body, "旧笔记\n去年春天的事");
  assert.ok(Math.abs(old.created - when.getTime()) < 2000, `created is the file's time: ${new Date(old.created).toISOString()}`);
  assert.equal(old.updated, old.created);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: a quote from the reader lands in 摘抄; appending to a note in the trash brings it back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await readerPage(t, { query: "?debug" });
  await openRow(p, 2);
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(() => /Rabbit-Hole/.test(document.getElementById("rd-foot").textContent));
  await p.keyboard.press("Shift");
  await p.keyboard.press("Enter"); await p.keyboard.press("x");   /* START, A: 摘抄 */
  await p.waitForFunction(() => /已摘抄/.test(document.getElementById("toast").textContent));
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "记事本" }).click();
  await p.waitForFunction(() => /Alice/.test(document.getElementById("notes-list").textContent));
  const key = async (...bs) => { for (const b of bs) { await p.evaluate((b) => { LOPDA_DEBUG.setButton(b, true); LOPDA_DEBUG.setButton(b, false); }, b); await p.waitForTimeout(80); } };
  await key("start", "a", "down", "a");
  assert.equal(await p.textContent("#notes-filter"), "摘抄 · 1 篇");
  assert.match(await p.textContent("#notes-list"), /《Alice’s Adventures in Wonderland》/);
  const docs = () => p.evaluate(() => LP.S.refs.notes.get().then((q) => q.docs.map((d) => d.data())));
  assert.equal((await docs())[0].src, "reader");
  /* to the trash, then quote again: the same note comes back with both quotes */
  await p.click("#notes-list li:nth-child(1) button");
  await key("start", "down", "down", "a");
  assert.ok((await docs())[0].deleted);
  await p.click("#home-key");
  await p.locator("#home .app", { hasText: "阅读器" }).click();
  await p.click("#rd-list li:has-text('Alice')");
  await p.waitForFunction(() => /Alice/.test(document.getElementById("rd-flow").textContent));
  await p.keyboard.press("Shift");
  await p.keyboard.press("Enter"); await p.keyboard.press("x");
  await p.waitForFunction(() => /已摘抄/.test(document.getElementById("toast").textContent));
  const d = await docs();
  assert.equal(d.length, 1, JSON.stringify(d));
  assert.ok(!("deleted" in d[0]));
  assert.equal(d[0].body.split("「").length, 3);
  assert.deepEqual(notBlocked(errors), []);
});

test("notes: 发送到… opens the share sheet with the text, or copies when there is none", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t, { init: () => {
    window.__shared = [];
    if (!/noshare/.test(location.search)) Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.__shared.push(d); return Promise.resolve(); } });
  } });
  await n.open();
  await n.write("寄给备忘录");
  await n.key("start", "down");
  /* the press alone does nothing (no gesture on a phone); the release shares */
  await n.p.evaluate(() => LOPDA_DEBUG.setButton("a", true));
  assert.deepEqual(await n.p.evaluate(() => window.__shared), []);
  await n.p.evaluate(() => LOPDA_DEBUG.setButton("a", false));
  assert.deepEqual(await n.p.evaluate(() => window.__shared), [{ text: "10月15日 周四 · 九月初六\n寄给备忘录" }]);
  assert.ok(await n.p.isHidden("#note-sheet"));
  /* a tap on the row shares too */
  await n.p.click("#note-opts");
  await n.p.click("#note-sheet li:nth-child(2)");
  assert.equal(await n.p.evaluate(() => window.__shared.length), 2);
  /* no share sheet: the clipboard */
  await n.p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await n.p.evaluate(() => { Object.defineProperty(navigator, "share", { configurable: true, value: undefined }); });
  await n.p.click("#note-opts");
  await n.p.click("#note-sheet li:nth-child(2)");
  await n.p.waitForFunction(() => /已复制/.test(document.getElementById("toast").textContent));
  assert.equal(await n.p.evaluate(() => navigator.clipboard.readText()), "10月15日 周四 · 九月初六\n寄给备忘录");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: with the phone's keyboard up, the LCD takes the visible height and the case cannot be dragged", { skip, timeout: 60000 }, async (t) => {
  /* iOS does not shrink the page for its keyboard; only the visual viewport loses its height. A stand-in visualViewport
     plays the keyboard: 380 px of the 667 go under it */
  const n = await notesPage(t, { hasTouch: true, init: () => {
    const vv = new EventTarget();
    vv.height = innerHeight; vv.width = innerWidth; vv.offsetTop = 0;
    Object.defineProperty(window, "visualViewport", { value: vv });
    window.__keyboard = (up) => { vv.height = up ? innerHeight - 380 : innerHeight; vv.dispatchEvent(new Event("resize")); };
  } });
  await n.open();
  await n.key("a");
  assert.equal(await n.p.evaluate(() => document.activeElement.id), "note-body");
  await n.p.evaluate(() => window.__keyboard(true));
  await n.p.waitForFunction(() => document.documentElement.classList.contains("kb"));
  const m = await n.p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { device: r(".device").height, screen: r(".screen").bottom, body: r("#note-body").bottom,
      pad: getComputedStyle(document.getElementById("gamepad")).display, home: getComputedStyle(document.querySelector(".keys")).display };
  });
  assert.equal(m.device, 667 - 380);
  assert.ok(m.screen <= 287 && m.body <= 287, JSON.stringify(m));
  assert.deepEqual([m.pad, m.home], ["none", "none"]);
  /* a drag on the bar does nothing; a drag in the text is the text's */
  const drag = (sel) => n.p.evaluate((sel) => {
    const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + 10, y = r.top + 10;
    const touch = new Touch({ identifier: 1, target: e, clientX: x, clientY: y });
    const ev = new TouchEvent("touchmove", { touches: [touch], targetTouches: [touch], changedTouches: [touch], bubbles: true, cancelable: true });
    e.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, sel);
  assert.equal(await drag("#note-back"), true);
  await n.p.fill("#note-body", Array.from({ length: 40 }, (_, i) => "line " + i).join("\n"));
  assert.equal(await drag("#note-body"), false);
  /* the keyboard goes away: the case comes back */
  await n.p.evaluate(() => { window.__keyboard(false); document.activeElement.blur(); });
  await n.p.waitForFunction(() => !document.documentElement.classList.contains("kb"));
  assert.notEqual(await n.p.evaluate(() => getComputedStyle(document.getElementById("gamepad")).display), "none");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: every screen fits 331 x 359 with no sideways scroll and 44 px targets", { skip, timeout: 60000 }, async (t) => {
  /* an iPhone SE gives the notes view 331 x 409 with the chin pad; 50 px less is the 331 x 359 an app gets (sdk/UI.md) */
  const n = await notesPage(t, { viewport: { width: 375, height: 617 } });
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "一个非常非常长的标题，长到一行放不下，看它会不会把列表撑宽 #很长很长很长很长的标签名字超过二十个字了吧", updated: Date.now() });
    await LP.S.refs.notes.doc().set({ body: "x".repeat(300), updated: Date.now(), deleted: Date.now() });
  });
  await n.open();
  const check = async (what) => { const f = await fits(n.p); assert.deepEqual(f.bad, [], what); return f; };
  const f = await check("list");
  assert.deepEqual([f.w, f.h], [331, 359]);
  await n.key("start"); await check("options");
  await n.key("a"); await check("tags");
  await n.key("b", "down", "a"); await check("trash");
  await n.key("a"); await check("one note in the trash");
  await n.key("b", "b", "down", "down", "a"); await check("key card");
  await n.key("b", "b");
  await n.key("a"); await n.p.keyboard.type("x"); await n.saved(); await check("editor");
  await n.key("start"); await check("editor options");
  await n.key("b"); await check("editor, reading");
  await n.key("b");
  await n.p.click("#notes-list li:has-text('一个非常') button");
  assert.ok(await n.p.isVisible("#note-read"));
  await check("reading a note with a long title");
  await n.key("start"); await check("its options, with the status line");
  assert.deepEqual(notBlocked(n.errors), []);
});

/* ---------------- calendar × diary (decisions.md section 21) ---------------- */
const diaryCal = async (t, opts) => {
  const n = await notesPage(t, opts);
  const { p } = n;
  const cal = async () => {
    await p.click("#home-key");
    await p.locator("#home .app", { hasText: "万年历" }).click();
    await p.locator("#v-cal:not([hidden])").waitFor();
    await p.waitForTimeout(200);
  };
  const cell = (d) => p.locator("#cal-grid .cal-cell:not(.out)").nth(d - 1);
  const marked = () => p.$$eval("#cal-grid .cal-cell.dy:not(.out) b", (l) => l.map((x) => +x.textContent));
  /* a tap selects the day, a second tap opens its sheet */
  const day = async (d) => { await cell(d).click(); await cell(d).click(); await p.locator("#cal-sheet:not([hidden])").waitFor(); };
  const diaryRows = () => p.$$eval("#cal-sheet .cal-diary li", (l) => l.map((x) => x.textContent));
  const diary = (body, d, extra = {}) => p.evaluate(([body, d, extra]) => LP.S.refs.notes.doc().set(Object.assign({ body, day: d, created: Date.now(), updated: Date.now() }, extra)), [body, d, extra]);
  const reload = async () => { await p.evaluate(() => LP.refresh("notes")); await p.waitForTimeout(200); };
  const backOn = async (d) => {
    await p.locator("#v-cal:not([hidden])").waitFor();
    assert.ok(await p.isVisible("#cal-sheet"), "the day sheet is open again");
    assert.equal(await p.textContent("#cal-grid .cal-cell.sel b"), String(d));
    assert.match(await p.textContent("#cal-sheet .sheet-title"), new RegExp(`10月${d}日`));
  };
  return { ...n, cal, cell, marked, day, diaryRows, diary, reload, backOn };
};

test("calendar: a diary marks its day; the day sheet lists it and earlier years; a tap reads it and B comes back to that day", { skip, timeout: 60000 }, async (t) => {
  const c = await diaryCal(t, { viewport: { width: 375, height: 617 } });
  const { p } = c;
  await c.cal();
  assert.deepEqual(await c.marked(), []);
  /* the notes arrive while the calendar is open: the marks are drawn */
  await c.diary("10月1日 周四 · 八月廿一\n国庆，去爬山。", "2026-10-01");
  await c.diary("10月1日 周三 · 八月初十\n去年国庆在家。", "2025-10-01");
  await c.diary("读书笔记\n不是日记", undefined);
  await c.reload();
  assert.deepEqual(await c.marked(), [1]);
  /* today is inverted and the selected day framed: the mark is there too */
  await c.diary("10月15日 周四 · 九月初六\n今天", "2026-10-15");
  await c.reload();
  assert.deepEqual(await c.marked(), [1, 15]);
  assert.match(await c.cell(15).getAttribute("class"), /today.*sel.*dy/);
  await c.day(1);
  assert.deepEqual(await c.diaryRows(), ["日记", "国庆，去爬山。", "2025 · 去年国庆在家。"]);
  /* the month underneath has its own (older) sizes; the sheet over it fits, its diary rows 44 px tall */
  const f = await fits(p);
  assert.deepEqual(f.bad.filter((b) => !/cal-(prev|next|list-btn|today|cell|info)/.test(b)), [], "the day sheet fits 331 x 359");
  assert.ok((await p.$$eval("#cal-sheet .cal-diary li:not(.label)", (l) => l.map((x) => x.getBoundingClientRect().height))).every((h) => h >= 44));
  /* a tap opens it to read; B comes back to Oct 1 with the sheet open */
  await p.click("#cal-sheet .cal-diary li:nth-child(2)");
  await p.locator("#v-note:not([hidden])").waitFor();
  assert.ok(await p.isVisible("#note-read"), "an earlier day opens to read");
  assert.equal(await p.textContent("#note-read"), "10月1日 周四 · 八月廿一\n国庆，去爬山。");
  assert.equal(await p.textContent("#note-back"), "◂ 返回", "the bar's back key says it goes back, not to a list (issue #359)");
  await c.key("b");
  await c.backOn(1);
  /* a 那年今日 row inside that visit, then B: still back to the calendar */
  await p.click("#cal-sheet .cal-diary li:nth-child(2)");
  await p.click("#note-years li:nth-child(2)");
  assert.equal(await p.textContent("#note-read"), "10月1日 周三 · 八月初十\n去年国庆在家。");
  await p.click("#note-back");
  await c.backOn(1);
  /* the 2025 row opens 2025's diary */
  await p.click("#cal-sheet .cal-diary li:nth-child(3)");
  assert.equal(await p.textContent("#note-read"), "10月1日 周三 · 八月初十\n去年国庆在家。");
  await c.key("b");
  await c.backOn(1);
  /* HOME still goes home; the notes program's own B still goes to its list */
  await p.click("#cal-sheet .cal-diary li:nth-child(2)");
  await p.click("#home-key");
  assert.ok(await p.isVisible("#v-home"));
  await c.open();
  await p.click("#notes-list li:has-text('10月1日 周四') button");
  assert.equal(await p.textContent("#note-back"), "◂ 列表");
  await c.key("b");
  assert.ok(await p.isVisible("#v-notes"), "a diary opened from the notes list goes back to the list");
  assert.equal((await c.docs()).length, 4, "only looking writes nothing");
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: ▲▼ scroll a day sheet with many years of diaries, to either end, and leave the day alone", { skip, timeout: 60000 }, async (t) => {
  const c = await diaryCal(t, { viewport: { width: 375, height: 617 } });
  const { p } = c;
  await c.cal();
  for (let y = 2010; y <= 2025; y++) await c.diary(`10月1日 · ${y}\n那一年的国庆。`, `${y}-10-01`);
  await c.reload();
  await c.day(1);
  const top = () => p.$eval("#cal-sheet .cal-lines", (e) => e.scrollTop);
  const room = await p.$eval("#cal-sheet .cal-lines", (e) => e.scrollHeight - e.clientHeight);
  assert.ok(room > 0, "sixteen years run past the sheet");
  await c.key("down");
  assert.ok((await top()) > 0, "▼ scrolls down (issue #289)");
  for (let i = 0; i < 25; i++) await c.key("down");
  assert.ok(Math.abs((await top()) - room) <= 1, "to the end, and it stops there");
  assert.match(await p.textContent("#cal-sheet .sheet-title"), /10月1日/, "▲▼ do not move the day");
  for (let i = 0; i < 25; i++) await c.key("up");
  assert.equal(await top(), 0);
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: the diary mark is drawn inside the cell in all five states; the cell is never clipped, the selection frame stays whole", { skip, timeout: 60000 }, async (t) => {
  const c = await diaryCal(t);
  const { p } = c;
  for (const d of ["2026-10-01", "2026-10-03", "2026-10-15", "2026-11-01"]) await c.diary("t\nx", d);
  await c.reload();
  await c.cal();
  const INK = [31, 42, 20], PAPER = [163, 173, 126];
  /* pixels of a cell's screenshot, read back through a canvas in the page: [r, g, b] at (x, y) from its bottom right.
     The cell sits at fractional pixels, so the outermost row and column of the shot can be the gap: sample 1 px in */
  const pixels = async (loc, at) => {
    const png = (await loc.screenshot()).toString("base64");
    return p.evaluate(async ([png, at]) => {
      const img = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob());
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      return at.map(([dx, dy]) => Array.from(g.getImageData(img.width - 1 - dx, img.height - 1 - dy, 1, 1).data.slice(0, 3)));
    }, [png, at]);
  };
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 3);
  const state = (loc) => loc.evaluate((e) => { const s = getComputedStyle(e);
    return { cls: e.className, clip: s.clipPath, widths: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth],
      colors: [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor] }; });
  const out = p.locator("#cal-grid .cal-cell.out.dy");
  await c.cell(1).click();
  const cells = { normal: c.cell(3), selected: c.cell(1), today: c.cell(15), out };
  for (const [name, loc] of Object.entries(cells)) {
    const s = await state(loc);
    assert.match(s.cls, /\bdy\b/, name);
    assert.equal(s.clip, "none", name + ": the cell is not clipped");
    assert.deepEqual(s.widths, ["2px", "2px", "2px", "2px"], name + ": the border box is whole");
  }
  /* the selected cell: the frame is ink on all four sides, its bottom-right corner pixel too, and the staircase sits inside it */
  const sel = await state(cells.selected);
  assert.equal(new Set(sel.colors).size, 1, "one colour all round");
  let [corner, edge, inside, above] = await pixels(cells.selected, [[1, 1], [1, 6], [3, 3], [3, 9]]);
  assert.ok(near(corner, INK) && near(edge, INK), "the frame's bottom-right corner is ink: " + corner + " " + edge);
  assert.ok(near(inside, INK), "the staircase is inside the frame: " + inside);
  assert.ok(!near(above, INK), "the staircase is 6 px high: " + above);
  /* normal: ink at the very corner; today: paper on the ink, the ink block whole around it */
  assert.ok(near((await pixels(cells.normal, [[1, 1]]))[0], INK));
  [corner, edge] = await pixels(cells.today, [[1, 1], [9, 1]]);
  assert.ok(near(corner, PAPER) && near(edge, INK), "today: a paper staircase on the ink: " + corner + " " + edge);
  /* today and selected: paper staircase 2 px inside the ink frame */
  await c.cell(15).click();
  const ts = await state(c.cell(15));
  assert.match(ts.cls, /today.*sel.*dy/);
  assert.equal(ts.clip, "none");
  [corner, inside] = await pixels(c.cell(15), [[1, 1], [3, 3]]);
  assert.ok(near(corner, INK) && near(inside, PAPER), "today and selected: " + corner + " " + inside);
  assert.equal(await p.evaluate(() => [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => /clip-path/.test(r.cssText) && /cal-cell/.test(r.cssText)); } catch { return false; } })), false, "no clip-path rule for the cells");
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: START on an earlier day starts that day's diary; nothing is kept without typing; a future day has no START", { skip, timeout: 60000 }, async (t) => {
  const c = await diaryCal(t);
  const { p } = c;
  await c.cal();
  await c.day(3);
  assert.deepEqual(await c.diaryRows(), ["日记", "写这天的日记"]);
  assert.equal(await p.textContent("#cal-sheet .sk-start span"), "日记");
  const title = await p.evaluate(() => LopdaNoteText.diaryTitle("2026-10-03", "zh", LP.tr, LopdaLunar));
  assert.equal(title, "10月3日 周六 · 八月廿三");
  /* open and back without typing: no diary */
  await c.key("start");
  await p.locator("#v-note:not([hidden])").waitFor();
  assert.equal(await p.inputValue("#note-body"), title + "\n");
  assert.equal(await p.evaluate(() => document.activeElement.id), "note-body", "it opens to be written");
  await c.key("b");
  await c.backOn(3);
  assert.deepEqual(await c.docs(), []);
  assert.deepEqual(await c.marked(), []);
  /* type: the diary is that day's, created now */
  await c.key("start");
  await p.keyboard.type("补记：去看展。");
  await c.saved();
  await c.key("b");
  await c.backOn(3);
  const d = await c.docs();
  assert.equal(d.length, 1);
  assert.equal(d[0].body, title + "\n补记：去看展。");
  assert.equal(d[0].day, "2026-10-03");
  assert.ok(d[0].created >= NOTES_DAY.getTime() && d[0].created < NOTES_DAY.getTime() + 60000, "created is when it was written, not the day");
  assert.deepEqual(await c.marked(), [3]);
  assert.deepEqual(await c.diaryRows(), ["日记", "补记：去看展。"]);
  /* the row (or START again) opens it to read */
  await c.key("start");
  assert.ok(await p.isVisible("#note-read"));
  await c.key("b");
  /* a future day: no 日记 block, an empty START, and START does nothing */
  await c.key("b");
  await c.day(20);
  assert.deepEqual(await c.diaryRows(), []);
  assert.equal(await p.textContent("#cal-sheet .sk-start span"), "");
  assert.ok(await p.isDisabled("#cal-sheet .sk-start"));
  await c.key("start");
  assert.ok(await p.isVisible("#v-cal"));
  assert.ok(await p.isVisible("#cal-sheet"));
  assert.equal(await p.evaluate(() => LP.notes.openDiary("2026-10-20", () => {})), false, "openDiary refuses a future day");
  assert.ok(await p.isVisible("#v-cal"));
  /* today: START writes today's diary, as 今天 does */
  await c.key("b");
  await c.day(15);
  await c.key("start");
  assert.equal(await p.inputValue("#note-body"), "10月15日 周四 · 九月初六\n");
  assert.equal(await p.evaluate(() => document.activeElement.id), "note-body");
  await c.key("b");
  await c.backOn(15);
  /* the other keys on the sheet are as they were: A adds a date, B closes */
  await c.key("a");
  assert.ok(await p.isVisible("#cal-name"));
  assert.deepEqual(notBlocked(c.errors), []);
});

test("calendar: a diary moved to the trash loses its mark", { skip, timeout: 60000 }, async (t) => {
  const c = await diaryCal(t);
  const { p } = c;
  await c.diary("10月1日 周四 · 八月廿一\n国庆。", "2026-10-01");
  await c.diary("10月2日 周五 · 八月廿二\n第二天。", "2026-10-02");
  await c.reload();
  await c.cal();
  assert.deepEqual(await c.marked(), [1, 2]);
  /* deleted from the editor the calendar opened: back to the calendar, the mark gone */
  await c.day(1);
  await p.click("#cal-sheet .cal-diary li:nth-child(2)");
  await c.key("start", "down", "down", "a");
  await c.backOn(1);
  assert.deepEqual(await c.marked(), [2]);
  assert.deepEqual(await c.diaryRows(), ["日记", "写这天的日记"]);
  /* deleted in the notes program */
  await c.open();
  await p.click("#notes-list li:has-text('10月2日') button");
  await c.key("start", "down", "down", "a");
  assert.ok(await p.isVisible("#v-notes"), "the notes program's delete goes back to its list");
  await c.cal();
  assert.deepEqual(await c.marked(), []);
  /* restored from the trash: the mark comes back */
  await c.open();
  await c.key("start", "down", "a");
  await c.key("a", "a");
  await c.cal();
  assert.equal((await c.docs()).filter((d) => !d.deleted).length, 1);
  assert.equal((await c.marked()).length, 1);
  assert.deepEqual(notBlocked(c.errors), []);
});

/* ---------------- keeping the screen on ---------------- */
/* stands in for the Screen Wake Lock API: each request and release is logged; document.hidden can be set from the test */
function fakeWakeLock() {
  const log = (window.__wl = []);
  window.__hidden = false;
  Object.defineProperty(document, "hidden", { get: () => window.__hidden, configurable: true });
  Object.defineProperty(document, "visibilityState", { get: () => (window.__hidden ? "hidden" : "visible"), configurable: true });
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async (type) => {
    log.push("request:" + type);
    const lock = new EventTarget();
    lock.type = type; lock.released = false;
    lock.release = async () => { if (lock.released) return; lock.released = true; log.push("release"); lock.dispatchEvent(new Event("release")); };
    window.__lock = lock;
    return lock;
  } } });
}
const wl = (p) => p.evaluate(() => window.__wl.slice());
const wlClear = (p) => p.evaluate(() => { window.__wl.length = 0; });
const held = (p) => p.evaluate(() => !!window.__lock && !window.__lock.released);
const tile = (p, label) => p.locator("#home .app", { has: p.locator(".label", { hasText: new RegExp("^" + label + "$") }) }).click();
/* a 32 KB cartridge that only loops (JR -2 at the entry point), with a good header checksum: no game */
function loopRom() {
  const rom = new Uint8Array(0x8000);
  rom.set([0x00, 0x18, 0xfe], 0x100);
  rom.set(Buffer.from("LOOP"), 0x134);
  let x = 0; for (let i = 0x134; i <= 0x14c; i++) x = (x - rom[i] - 1) & 0xff;
  rom[0x14d] = x;
  return Buffer.from(rom);
}

test("wake lock: held on a book page, a game, a running app; let go on HOME; asked again when the page is shown; never in notes, calendar or settings", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.addInitScript(fakeWakeLock);
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  for (const label of ["记事本", "万年历", "设置"]) {
    await tile(p, label);
    await p.waitForTimeout(300);
    await p.click("#home-key");
  }
  assert.deepEqual(await wl(p), [], "notes, calendar and settings leave the screen alone");
  /* the reader: the shelf no, a book page yes */
  await tile(p, "阅读器");
  await p.waitForFunction(() => document.querySelectorAll("#rd-list li:not(.label)").length === 2, null, { timeout: 10000 });
  assert.deepEqual(await wl(p), []);
  await openRow(p, 1);
  assert.deepEqual(await wl(p), ["request:screen"]);
  assert.ok(await held(p));
  /* hidden: the browser lets go (here the runtime does); shown again: asked for again */
  await p.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForFunction(() => window.__lock.released);
  await p.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForFunction(() => !window.__lock.released);
  assert.deepEqual(await wl(p), ["request:screen", "release", "request:screen"]);
  /* B back to the shelf lets go */
  await p.keyboard.press("z");
  await p.waitForSelector("#rd-shelf:not([hidden])");
  assert.equal(await held(p), false);
  await openRow(p, 1);
  assert.ok(await held(p));
  await p.click("#home-key");
  assert.equal(await held(p), false, "HOME lets go of the book page");
  /* not asked for again while the page comes back to the home screen */
  await wlClear(p);
  await p.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(100);
  assert.deepEqual(await wl(p), []);
  /* the cartridge: the library no, a game yes */
  await tile(p, "卡带机");
  await p.setInputFiles("#cart-file", { name: "loop.gb", mimeType: "application/octet-stream", buffer: loopRom() });
  await p.waitForSelector("#cart-list .btn:not(.ghost)");
  assert.deepEqual(await wl(p), []);
  await p.click("#cart-list .btn:not(.ghost)");
  await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
  await p.waitForFunction(() => window.__lock && !window.__lock.released);
  await p.click("#cart-eject"); await p.click("#cart-eject");
  assert.equal(await held(p), false, "ejecting lets go");
  await p.click("#cart-list .btn:not(.ghost)");
  await p.waitForFunction(() => !window.__lock.released);
  await p.click("#home-key");
  assert.equal(await held(p), false, "HOME lets go of the game");
  /* a store app */
  await wlClear(p);
  await runInRuntime(p, "quiet", "<!doctype html><html><body>quiet</body></html>");
  await p.waitForFunction(() => !window.__lock.released);
  assert.deepEqual(await wl(p), ["request:screen"]);
  await p.click("#home-key");
  assert.equal(await held(p), false, "HOME lets go of the app");
  assert.deepEqual(notBlocked(errors), []);
});

test("wake lock: held in the camera's viewfinder, let go on HOME; a refused request is silent", { skip, timeout: 60000 }, async (t) => {
  const { p, errors, open } = await camPage(t, fakeWakeLock);
  await open();
  await p.waitForSelector("#v-cam:not([hidden])");
  await p.waitForFunction(() => window.__lock && !window.__lock.released);
  await p.click("#home-key");
  assert.equal(await held(p), false);
  /* refused (older iOS, a home-screen app): no toast, no error, the camera works as before */
  await p.evaluate(() => { navigator.wakeLock.request = () => Promise.reject(new DOMException("refused", "NotAllowedError")); });
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^点阵相机$/ }) }).click();
  await p.waitForSelector("#v-cam:not([hidden])");
  await p.waitForTimeout(300);
  assert.ok(await p.isHidden("#toast"));
  /* and without the API at all */
  await p.click("#home-key");
  await p.evaluate(() => { delete navigator.wakeLock; Object.defineProperty(navigator, "wakeLock", { value: undefined, configurable: true }); });
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^点阵相机$/ }) }).click();
  await p.waitForTimeout(300);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- tilt and the microphone (runtime/sensors.js, SPEC.md 6.4) ----------
   The phone's prompts are stubs: requestPermission counts and grants, getUserMedia hands back an OscillatorNode's 440 Hz
   stream, navigator.audioSession is a plain object, and the page sends deviceorientation events itself. A small test app
   with "motion" and "mic" records what reaches it. */
const SENSE_APP = readFileSync(join(ROOT, "tests/fixtures/sensor-app/index.html"), "utf8");
const senseInit = () => {
  window.__asked = 0; window.__gum = 0;
  const grant = () => { window.__asked++; return Promise.resolve("granted"); };
  DeviceOrientationEvent.requestPermission = grant;
  DeviceMotionEvent.requestPermission = grant;
  Object.defineProperty(navigator, "audioSession", { value: { type: "auto" }, configurable: true });
  navigator.mediaDevices.getUserMedia = () => {
    window.__gum++;
    const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination();
    o.frequency.value = 440; o.connect(d); o.start();
    window.__stream = d.stream;
    return Promise.resolve(d.stream);
  };
  setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { beta: 40, gamma: 22.5 })), 50);
};
async function sensePage(t) {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.addInitScript(senseInit);
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  return { p, errors };
}
const runSenseApp = async (p, perms = ["motion", "mic"]) => {
  await p.evaluate(([html, perms]) => {
    const a = { id: "sense-test", name: "传感测试", glyph: "感", version: "1.0.0", spec: "lopda/1", buttons: true, permissions: perms, html };
    window.LP.upsert("apps", a); window.LP.runApp(a);
  }, [SENSE_APP, perms]);
  for (let i = 0; i < 50; i++) { const f = p.frames().find((x) => x !== p.mainFrame()); if (f && await f.evaluate(() => !!window.go).catch(() => false)) return f; await p.waitForTimeout(100); }
  assert.fail("the test app did not start");
};
const R = (f) => f.evaluate(() => JSON.parse(JSON.stringify(window.R)));
const press = async (p, b) => { await p.evaluate((b) => { window.LOPDA_DEBUG.setButton(b, true); window.LOPDA_DEBUG.setButton(b, false); }, b); };
const until = async (p, fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };

test("sensor motion: the confirm dialog, A allows and readings reach the app; a second start skips the dialog", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runSenseApp(p);
  f.evaluate(() => { go("motion"); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「传感测试」要用倾斜感应。");
  assert.equal(await p.locator("#file-ask p.note").count(), 0, "no silent-switch line for tilt");
  await press(p, "a");
  await until(p, async () => (await R(f)).results.includes("motion:on"), "motion on");
  assert.equal(await p.evaluate(() => window.__asked), 2, "orientation and motion asked in the same tap");
  await until(p, async () => (await R(f)).tilt.length > 0, "a tilt reading");
  /* flat is counted from lying face up, so the fake phone held at its start pose still reads its real tilt (0.35.0) */
  assert.deepEqual((await R(f)).tilt[0], { x: 0.5, y: 0, heading: null, flat: { x: 0.5, y: -0.875 } });
  /* stop, start again: remembered, no dialog, no second system prompt */
  await f.evaluate(() => PAD.motion.stop());
  await f.evaluate(() => go("motion"));
  assert.equal(await p.locator("#file-ask .box, #sense-tap").count(), 0);
  assert.deepEqual((await R(f)).results, ["motion:on", "motion:on"]);
  assert.equal(await p.evaluate(() => window.__asked), 2);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor mic: B says denied; allowed, the sound reaches the app, the session and the status mark follow; HOME ends the stream", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runSenseApp(p);
  f.evaluate(() => { go("mic"); });
  await p.waitForSelector("#file-ask .box");
  assert.match(await p.textContent("#file-ask p.note"), /静音键不起作用/);
  await press(p, "b");
  await until(p, async () => (await R(f)).results.includes("mic:denied"), "mic denied");
  assert.equal(await p.evaluate(() => window.__gum), 0, "no system prompt after B");
  assert.notEqual(await p.evaluate(() => navigator.audioSession.type), "play-and-record", "untouched");
  /* asked again, and allowed with a tap on the dialog */
  f.evaluate(() => { go("mic"); });
  await p.waitForSelector("#file-ask .box");
  await p.click("#file-ok");
  await until(p, async () => (await R(f)).results.includes("mic:on"), "mic on");
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "play-and-record");
  assert.equal(await p.isVisible("#mic-mark"), true);
  await until(p, async () => (await R(f)).sound.some((s) => s.pitch && Math.abs(s.pitch - 440) < 9 && s.level > 0), "a 440 Hz reading");
  /* HOME: the stream's tracks end, the session is back at rest ("playback": 静音时外放 is on by default), the mark goes */
  await p.click("#home-key");
  assert.equal(await p.evaluate(() => window.__stream.getTracks().every((x) => x.readyState === "ended")), true);
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "playback");
  assert.equal(await p.isVisible("#mic-mark"), false);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor: HOME stops the tilt feed; removing a mic app ends its stream too", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  let f = await runSenseApp(p);
  f.evaluate(() => { go("motion"); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await until(p, async () => (await R(f)).tilt.length > 0, "tilt");
  await p.click("#home-key");
  assert.equal(await p.evaluate(() => window.LP.S.running), null);
  /* the feed is gone: nothing left listening on the page */
  f = await runSenseApp(p);
  await p.waitForTimeout(300);
  assert.deepEqual((await R(f)).tilt, [], "a new run gets nothing before it asks");
  f.evaluate(() => { go("mic"); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await until(p, async () => (await R(f)).results.includes("mic:on"), "mic on");
  await p.click("#run-more"); await p.click("#run-del"); await p.click("#run-del-wrap .btn:not(.ghost)");
  assert.equal(await p.evaluate(() => window.__stream.getTracks().every((x) => x.readyState === "ended")), true);
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "playback", "back at rest");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor: an app without the permission gets denied and no dialog", { skip, timeout: 60000 }, async (t) => {
  const { p } = await sensePage(t);
  const f = await runSenseApp(p, []);
  assert.equal(await f.evaluate(() => go("motion")), "denied");
  assert.equal(await f.evaluate(() => go("mic")), "denied");
  assert.equal(await p.locator("#file-ask .box, #sense-tap").count(), 0);
  assert.equal(await p.evaluate(() => window.__asked + window.__gum), 0);
});

test("sensor: after a relaunch, a start right after a tap in the app needs no bar; refused there, the bar comes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  let f = await runSenseApp(p);
  f.evaluate(() => { go("mic"); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await until(p, async () => (await R(f)).results.includes("mic:on"), "mic on");
  await until(p, () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open("lopda"); r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").get("data/users/local/sensors"); g.onsuccess = () => { r.result.close(); res(!!(g.result && g.result.data.apps["sense-test"])); }; }; })), "the grant stored");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.waitForTimeout(300);
  f = await runSenseApp(p);
  /* the app's own button was just tapped: the outer page has the activation */
  await p.evaluate(() => Object.defineProperty(navigator, "userActivation", { value: { isActive: true }, configurable: true }));
  f.evaluate(() => { go("mic"); });
  await until(p, async () => (await R(f)).results.includes("mic:on"), "mic on without the bar");
  assert.equal(await p.locator("#sense-tap").count(), 0);
  assert.equal(await p.evaluate(() => window.__gum), 1, "one system prompt, from the app's own tap");
  /* a phone that refuses without its own gesture: the bar comes, and its tap turns the mic on */
  f.evaluate(() => { PAD.mic.stop(); });
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.waitForTimeout(300);
  f = await runSenseApp(p);
  await p.evaluate(() => {
    Object.defineProperty(navigator, "userActivation", { value: { isActive: true }, configurable: true });
    const real = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = (c) => { if (window.__refuseOnce) { window.__refuseOnce = false; window.__gum++; return Promise.reject(new DOMException("no gesture", "NotAllowedError")); } return real(c); };
    window.__refuseOnce = true;
  });
  f.evaluate(() => { go("mic"); });
  await p.waitForSelector("#sense-tap");
  assert.equal(await p.textContent("#sense-tap"), "点一下开启麦克风");
  await p.click("#sense-tap");
  await until(p, async () => (await R(f)).results.includes("mic:on"), "mic on after the bar");
  assert.equal((await R(f)).results.includes("mic:denied"), false, "the refused try never reached the app");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor: after a relaunch an allowed app gets the tap bar; settings revoke brings the dialog back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  let f = await runSenseApp(p);
  f.evaluate(() => { go("motion"); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await until(p, async () => (await R(f)).results.includes("motion:on"), "motion on");
  /* the grant is in IndexedDB: reload, as a relaunch from the home screen would */
  await until(p, () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open("lopda"); r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").get("data/users/local/sensors"); g.onsuccess = () => { r.result.close(); res(!!(g.result && g.result.data.apps["sense-test"])); }; }; })), "the grant stored");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.waitForTimeout(300);
  f = await runSenseApp(p);
  /* no tap in the app just before (Playwright's evaluate counts as one in Chromium, so the page is told there was none) */
  await p.evaluate(() => Object.defineProperty(navigator, "userActivation", { value: { isActive: false }, configurable: true }));
  f.evaluate(() => { go("motion"); });
  await p.waitForSelector("#sense-tap");
  assert.equal(await p.textContent("#sense-tap"), "点一下开启倾斜感应");
  assert.equal(await p.locator("#file-ask .box").count(), 0, "no dialog: the app was allowed before");
  await p.click("#sense-tap");
  await until(p, async () => (await R(f)).results.includes("motion:on"), "motion on after the tap");
  assert.equal(await p.evaluate(() => window.__asked), 2, "the system prompt ran in the bar's tap");
  /* settings lists it; revoke, and the next start asks on the dialog again */
  await p.click("#home-key");
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^设置$/ }) }).click();
  await p.click("#set-sense-open");
  await p.waitForSelector("#v-set-sense:not([hidden])");
  /* the test app is never stored, so the list names it by id once the home screen has re-read the installed apps */
  assert.match(await p.textContent("#set-sense-list"), /(传感测试|sense-test) · 倾斜/);
  await p.click('#set-sense-list [data-app="sense-test"]');
  assert.match(await p.textContent("#set-sense-list"), /还没有程序获准使用/);
  f = await runSenseApp(p);
  f.evaluate(() => { go("motion"); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「传感测试」要用倾斜感应。");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor: dev.html stands in for the phone: start() follows the manifest, the tilt pad, Shake and the mic sliders", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=tests/fixtures/sensor-app`, { waitUntil: "load" });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.go).catch(() => false); }, "the app");
  /* "motion" is declared, "mic" is not */
  assert.equal(await f.evaluate(() => go("motion")), "on");
  assert.equal(await f.evaluate(() => go("mic")), "denied");
  assert.match(await p.textContent("#log"), /ERROR PAD\.mic\.start\(\) needs "permissions": \["mic"\]/);
  /* drag the square to the right edge: x = 1; let go: back to 0 */
  await p.locator("#tiltpad").scrollIntoViewIfNeeded();
  const box = await p.locator("#tiltpad").boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
  await p.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 4 });
  await until(p, async () => (await R(f)).tilt.some((v) => v.x >= 0.95), "x near 1");
  await p.mouse.up();
  await until(p, async () => (await R(f)).tilt.at(-1).x === 0, "recentred");
  await p.click("#shake");
  await until(p, async () => (await R(f)).shake === 1, "a shake");
  assert.deepEqual(errors, []);
});

/* ---------- the camera for apps: PAD.camera.snap (runtime/apps/snap.js, SPEC.md 6.6, decisions.md section 28) ----------
   Chromium's fake camera behind --use-fake-device-for-media-stream; getUserMedia is wrapped to keep every stream it gave,
   so a test can see that each track ended. A small test app with "camera" records what each snap returned. */
const SNAP_APP = readFileSync(join(ROOT, "tests/fixtures/snap-app/index.html"), "utf8");
const snapInit = () => {
  const md = navigator.mediaDevices, real = md.getUserMedia.bind(md);
  window.__streams = [];
  md.getUserMedia = async (c) => { const s = await real(c); window.__streams.push(s); return s; };
};
async function snapPage(t) {
  const { p, errors } = await camPage(t, snapInit);
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  return { p, errors };
}
const runSnapApp = async (p, perms = ["camera"]) => {
  await p.evaluate(([html, perms]) => {
    const a = { id: "snap-test", name: "拍照测试", glyph: "拍", version: "1.0.0", spec: "lopda/1", permissions: perms, html };
    window.LP.upsert("apps", a); window.LP.runApp(a);
  }, [SNAP_APP, perms]);
  for (let i = 0; i < 50; i++) { const f = p.frames().find((x) => x !== p.mainFrame()); if (f && await f.evaluate(() => !!window.snap).catch(() => false)) return f; await p.waitForTimeout(100); }
  assert.fail("the test app did not start");
};
const allEnded = (p) => p.evaluate(() => window.__streams.length > 0 && window.__streams.every((s) => s.getTracks().every((x) => x.readyState === "ended")));
/* the viewfinder is up with a stream (the lens tag says 开启中 until the first picture, then the lens: data-live) */
const finderLive = (p) => p.waitForFunction(() => !document.getElementById("snap").hidden && document.getElementById("snap-lens").dataset.stream === "1", null, { timeout: 10000 });

test("camera snap: the dialog first; A opens the viewfinder; the shutter hands the app a 128x112 four-tone picture and ends the stream", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「拍照测试」想用相机拍一张照片。");
  assert.equal(await p.textContent("#file-ask p.note"), "照片只以四色小图交给它。");
  assert.equal(await p.evaluate(() => window.__streams.length), 0, "no camera before the player says yes");
  await press(p, "a");
  await finderLive(p);
  assert.equal(await p.textContent("#snap-who"), "「拍照测试」要一张照片");
  assert.equal(await p.isVisible("#gamepad"), true, "the camera's keys show while the finder is open");
  /* one screen, nothing scrolls, the two buttons are 44 px */
  for (const id of ["#snap-ok", "#snap-no"]) { const b = await p.locator(id).boundingBox(); assert.ok(b.height >= 44 && b.width >= 44, id); }
  assert.equal(await p.evaluate(() => { const s = document.getElementById("snap"); return s.scrollHeight <= s.clientHeight; }), true);
  /* exposure and contrast keys work in the finder and never reach the app */
  await press(p, "up"); await press(p, "left");
  assert.equal(await p.textContent("#snap-exp"), "亮+1 对−1");
  await p.waitForTimeout(300);   /* a few frames */
  await press(p, "a");
  await until(p, async () => (await R(f)).results.length === 1, "the picture");
  const [r] = (await R(f)).results;
  assert.deepEqual([r.w, r.h, r.n, r.typed], [128, 112, 128 * 112, true]);
  assert.ok(r.tones.filter(Boolean).length >= 2, "a real picture, not one flat tone");
  assert.equal(await allEnded(p), true, "the stream stops with the shutter");
  await p.waitForFunction(() => document.getElementById("snap").hidden);
  assert.equal(await p.isVisible("#gamepad"), false, "the pad goes back to how the app had it");
  assert.ok(await p.evaluate(() => window.LOPDA_DEBUG.sfxLog.includes("shutter")), "the camera's shutter sound");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: B on the dialog and B in the viewfinder give null; large is 256x224; a second snap skips the dialog", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box");
  await press(p, "b");
  await until(p, async () => (await R(f)).results.length === 1, "null from the dialog");
  assert.equal(await p.evaluate(() => window.__streams.length), 0);
  /* allowed with a tap on the dialog; B in the finder */
  f.evaluate(() => { snap("large"); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p);
  assert.deepEqual(await p.evaluate(() => [document.getElementById("snap-cv").width, document.getElementById("snap-cv").height]), [256, 224]);
  await press(p, "b");
  await until(p, async () => (await R(f)).results.length === 2, "null from the finder");
  assert.equal(await allEnded(p), true);
  /* remembered: straight to the finder, no dialog, no bar; the touch shutter */
  f.evaluate(() => { snap("large"); });
  await finderLive(p);
  assert.equal(await p.locator("#file-ask .box, #sense-tap").count(), 0);
  /* a second snap while one is open gets null at once */
  assert.equal(await f.evaluate(() => snap()), null);
  await p.waitForTimeout(300);
  await p.click("#snap-ok");
  await until(p, async () => (await R(f)).results.length === 4, "the large picture");
  const res = (await R(f)).results;
  assert.deepEqual([res[0], res[1], res[2]], [null, null, null]);
  assert.deepEqual([res[3].w, res[3].h, res[3].n], [256, 224, 256 * 224]);
  assert.equal(await allEnded(p), true);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: HOME, removing the app, a hidden page and a vanished frame each give null and end every track", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p);
  const results = [];
  /* HOME: the frame is blanked, so the app cannot report; the runtime's own state shows it */
  await p.click("#home-key");
  assert.equal(await allEnded(p), true, "HOME ends the stream");
  assert.equal(await p.evaluate(() => [document.getElementById("snap").hidden, window.LP.snap.isOpen()].join()), "true,false");
  assert.equal(await p.isVisible("#gamepad"), false);
  /* removing the app while its finder is open (the finder covers the 卸载 button, so it is pressed from the page) */
  f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await finderLive(p);
  await p.evaluate(() => { document.getElementById("run-more").click(); document.getElementById("run-del").click(); document.querySelector("#run-del-wrap .btn:not(.ghost)").click(); });
  assert.equal(await allEnded(p), true, "removing the app ends the stream");
  assert.equal(await p.evaluate(() => window.LP.snap.isOpen()), false);
  /* the page hidden (locked, another app): null, and nothing comes back. Removing the app dropped its grant: asked again */
  f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p);
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await until(p, async () => (await R(f)).results.length === 1, "null on hide");
  results.push((await R(f)).results[0]);
  assert.equal(await allEnded(p), true);
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.LP.snap.isOpen()), false, "not reopened");
  /* the app's frame replaced behind the runtime's back: the quarter-second look lets go */
  f.evaluate(() => { snap(); });
  await finderLive(p);
  await p.evaluate(() => { const old = document.getElementById("run-frame"), n = document.createElement("iframe"); n.id = "run-frame"; old.replaceWith(n); });
  await p.waitForFunction(() => !window.LP.snap.isOpen(), null, { timeout: 3000 });
  assert.equal(await allEnded(p), true, "the owner check ends the stream");
  assert.deepEqual(results, [null]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: without the permission null and no dialog; Settings lists the grant, revoke brings the dialog back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runSnapApp(p, []);
  assert.equal(await f.evaluate(() => snap()), null);
  assert.equal(await p.locator("#file-ask").count(), 0);
  assert.equal(await p.evaluate(() => window.__streams.length), 0);
  f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p); await press(p, "b");
  await until(p, async () => (await R(f)).results.length === 1, "null");
  await p.click("#home-key");
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^设置$/ }) }).click();
  await p.click("#set-sense-open");
  await p.waitForSelector("#v-set-sense:not([hidden])");
  /* the page's title is in its bar, once */
  assert.equal(await p.locator("#v-set-sense", { hasText: "传感器与权限" }).locator("h2").textContent(), "传感器与权限");
  assert.equal(await p.locator("#set-sense > span").count(), 0);
  assert.match(await p.textContent("#set-sense-list"), /(拍照测试|snap-test) · 相机/);
  await p.click('#set-sense-list [data-app="snap-test"]');
  assert.match(await p.textContent("#set-sense-list"), /还没有程序获准使用倾斜感应、麦克风、相机、生词本或连线/);
  f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「拍照测试」想用相机拍一张照片。");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- the word book for apps: PAD.dict.inBook / addWord / removeWord, "permissions": ["wordbook"] ----------
   A small test app records what each call returned; the runtime's own dialog is driven with A and B. */
const BOOK_APP = `<!doctype html><html><body><script>
window.R = { log: [] };
window.book = function (words) { return PAD.dict.inBook(words).then(function (v) { R.log.push({ call: "inBook", words: words, v: v }); return v; }); };
window.add = function (w) { return PAD.dict.addWord(w).then(function (v) { R.log.push({ call: "add", word: w, v: v }); return v; }); };
window.remove = function (w) { return PAD.dict.removeWord(w).then(function (v) { R.log.push({ call: "remove", word: w, v: v }); return v; }); };
<\/script></body></html>`;
const runBookApp = async (p, perms = ["wordbook"], id = "book-test", name = "生词测试") => {
  await p.evaluate(([html, perms, id, name]) => {
    const a = { id, name, glyph: "词", version: "1.0.0", spec: "lopda/1", permissions: perms, html };
    window.LP.upsert("apps", a); window.LP.runApp(a);
  }, [BOOK_APP, perms, id, name]);
  for (let i = 0; i < 50; i++) { const f = p.frames().find((x) => x !== p.mainFrame()); if (f && await f.evaluate(() => !!window.book).catch(() => false)) return f; await p.waitForTimeout(100); }
  assert.fail("the test app did not start");
};

test("word book: null before the grant; B denies, A allows and stores the headword; remove, Settings lists and revokes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  let f = await runBookApp(p);
  /* before the grant, reading answers null and never opens a dialog */
  assert.equal(await f.evaluate(() => book(["cat"])), null);
  assert.equal(await p.locator("#file-ask").count(), 0);
  /* the first add asks once: B denies this call only */
  f.evaluate(() => { add("Cats"); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「生词测试」想把单词加入你的生词本");
  await press(p, "b");
  await until(p, async () => (await R(f)).log.some((x) => x.call === "add" && x.v === "denied"), "denied");
  /* asked again, A allows: store the ECDICT headword, so "Cats" is "cat" */
  f.evaluate(() => { add("Cats"); });
  await p.waitForSelector("#file-ask .box");
  await press(p, "a");
  await until(p, async () => (await R(f)).log.some((x) => x.call === "add" && x.v === "saved"), "saved");
  assert.deepEqual(await f.evaluate(() => book(["cat", "dog"])), [true, false]);
  assert.equal(await p.evaluate(() => LP.sensorGrants.list().some((g) => g.id === "book-test" && g.kinds.indexOf("wordbook") >= 0)), true);
  assert.equal(await f.evaluate(() => remove("cat")), "saved");
  /* let the 10-a-second limiter forget the burst, then revoke: reading is null again */
  await p.waitForTimeout(1100);
  await p.evaluate(() => LP.sensorGrants.revoke("book-test"));
  assert.equal(await f.evaluate(() => book(["cat"])), null);
  /* an app without "wordbook": add is denied and no dialog opens */
  f = await runBookApp(p, [], "book-none", "无词测试");
  assert.equal(await f.evaluate(() => add("cat")), "denied");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: after a relaunch an allowed app gets the tap bar, and the finder opens in its tap", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p); await press(p, "b");
  await until(p, () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open("lopda"); r.onsuccess = () => { const g = r.result.transaction("docs").objectStore("docs").get("data/users/local/sensors"); g.onsuccess = () => { r.result.close(); res(!!(g.result && g.result.data.apps["snap-test"] && g.result.data.apps["snap-test"].camera)); }; }; })), "the grant stored");
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await p.waitForTimeout(300);
  f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#sense-tap");
  assert.equal(await p.textContent("#sense-tap"), "点一下开启相机");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  assert.equal(await p.evaluate(() => window.__streams.length), 0, "no camera before the tap");
  await p.click("#sense-tap");
  await finderLive(p);
  await p.waitForTimeout(300);
  await press(p, "a");
  await until(p, async () => (await R(f)).results.length === 1 && (await R(f)).results[0], "the picture");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: no camera on this page says 相机用不了 and gives null", { skip, timeout: 60000 }, async (t) => {
  const { p } = await snapPage(t);
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no camera", "NotFoundError")); });
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await until(p, async () => (await R(f)).results.length === 1, "null");
  assert.equal((await R(f)).results[0], null);
  assert.equal(await p.textContent("#toast"), "相机用不了");
  assert.equal(await p.evaluate(() => document.getElementById("snap").hidden), true);
});

/* the camera program's watchdog in the snap viewfinder too (decisions.md section 4) */
test("camera snap: a stream that never gives a picture is restarted once, then the app gets null and every track ends", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  await p.evaluate(() => {
    const w = Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "videoWidth");
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, get() { return this.id === "snap-video" ? 0 : w.get.call(this); } });
  });
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p);
  assert.equal(await p.textContent("#snap-lens"), "开启中", "no picture yet: the tag says the camera is starting (#437)");
  await press(p, "a");   /* no picture yet: the shutter only ticks */
  assert.equal((await R(f)).results.length, 0);
  await until(p, async () => (await R(f)).results.length === 1, "null after the watchdog");
  assert.equal((await R(f)).results[0], null);
  const log = await p.evaluate(() => window.LOPDA_DEBUG.snap);
  assert.ok(log.includes("restart: no frame") && log.includes("none: no frame"), log.join(" | "));
  assert.equal(await p.evaluate(() => window.__streams.length), 2, "one restart, not more");
  assert.equal(await allEnded(p), true);
  assert.equal(await p.textContent("#toast"), "相机用不了");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: a track that ends restarts the stream, and the shutter still works", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p);
  await p.waitForFunction(() => (window.LOPDA_DEBUG.snap || []).includes("live"));
  await p.evaluate(() => { const k = document.getElementById("snap-video").srcObject.getVideoTracks()[0]; k.stop(); k.dispatchEvent(new Event("ended")); });
  await p.waitForFunction(() => { const l = window.LOPDA_DEBUG.snap || []; const i = l.indexOf("restart: ended"); return i >= 0 && l.indexOf("live", i) > i; }, null, { timeout: 10000 });
  await press(p, "a");
  await until(p, async () => (await R(f)).results.length === 1, "the picture");
  assert.equal((await R(f)).results[0].w, 128);
  assert.equal(await allEnded(p), true);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: the camera program's loaded roll, frames, film box and latent images are exactly as before", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  /* load a roll and take a frame in the camera program */
  await p.locator("#home .app", { has: p.locator(".label", { hasText: /^点阵相机$/ }) }).click();
  await p.waitForSelector("#cam-load:not([hidden])"); await p.click("#roll-go");
  await p.waitForFunction(() => !document.getElementById("cam-live-tag").hidden, null, { timeout: 10000 });
  await p.waitForTimeout(400);
  await p.click("#cam-shutter");
  await p.waitForTimeout(1500);   /* the frame and its latent image are written */
  await p.click("#home-key");
  const camState = () => p.evaluate(async () => {
    const all = await window.LopdaPlatform.dumpAll();
    const docs = all.docs.filter((d) => !/\/(sensors|settings|apps|code|kv|preinstall|usage)(\/|$)/.test(d.path)).map((d) => d.path + " " + JSON.stringify(d.data));
    return { docs: docs.sort(), files: all.files.map((f) => f.key).sort() };
  });
  const before = await camState();
  assert.ok(before.docs.some((d) => d.startsWith("data/users/local/film ")), "a roll is loaded");
  assert.equal(before.files.length, 1, "one latent image");
  const f = await runSnapApp(p);
  f.evaluate(() => { snap(); });
  await p.waitForSelector("#file-ask .box"); await p.click("#file-ok");
  await finderLive(p); await p.waitForTimeout(300); await press(p, "select");
  await finderLive(p); await p.waitForTimeout(300); await press(p, "a");
  await until(p, async () => (await R(f)).results.length === 1, "the picture");
  f.evaluate(() => { snap(); });
  await finderLive(p); await press(p, "b");
  await until(p, async () => (await R(f)).results.length === 2, "null");
  await p.click("#home-key");
  await p.waitForTimeout(1000);
  assert.deepEqual(await camState(), before);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("camera snap: dev.html shows a test pattern and returns a real picture; without the permission null and an error in the log", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=tests/fixtures/snap-app`, { waitUntil: "load" });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.snap).catch(() => false); }, "the app");
  f.evaluate(() => { snap("large"); });
  await p.waitForFunction(() => !document.getElementById("snapshoot").disabled);
  await p.waitForTimeout(200);
  await p.click("#snapshoot");
  await until(p, async () => (await R(f)).results.length === 1, "the picture");
  const [r] = (await R(f)).results;
  assert.deepEqual([r.w, r.h, r.n, r.typed], [256, 224, 256 * 224, true]);
  assert.ok(r.tones.filter(Boolean).length >= 3, "the test pattern uses the tones");
  f.evaluate(() => { snap(); });
  await p.waitForFunction(() => !document.getElementById("snapcancel").disabled);
  await p.click("#snapcancel");
  await until(p, async () => (await R(f)).results.length === 2, "null");
  assert.equal((await R(f)).results[1], null);
  /* without "camera" in the manifest */
  await p.evaluate(() => { manifest.permissions = []; });
  assert.equal(await f.evaluate(() => snap()), null);
  assert.match(await p.textContent("#log"), /ERROR PAD\.camera\.snap needs "permissions": \["camera"\]/);
  assert.deepEqual(errors, []);
});

/* ---------- the camera demo app: 拍照拼图 (registry/apps/photo-puzzle), on the fake camera above ---------- */
const PP_DIR = join(ROOT, "registry/apps/photo-puzzle");
const PP = { ...JSON.parse(readFileSync(join(PP_DIR, "manifest.json"), "utf8")), html: readFileSync(join(PP_DIR, "index.html"), "utf8") };
/* as the store runs it; `html` may be swapped to stand in for an older runtime */
const runPuzzle = async (p, html = PP.html) => {
  await p.evaluate((a) => { window.LP.upsert("apps", a); window.LP.runApp(a); }, { ...PP, html });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PUZZLE).catch(() => false); }, "the puzzle");
  return f;
};
const ppState = (f) => f.evaluate(() => window.PUZZLE.state());
const ppLabels = (f) => f.$$eval("#menu button", (bs) => bs.map((b) => b.textContent + (b.classList.contains("off") ? " off" : "")));
const ppClick = async (f, text) => { await f.locator("#menu button", { hasText: text }).click(); };
const ppTitlePick = async (p, f, text) => {
  const s = await ppState(f), i = s.items.findIndex((label) => label.includes(text));
  if (i < 0) throw new Error(`title item not found: ${text} in ${JSON.stringify(s.items)}`);
  let cur = s.sel;
  while (cur > i) { await press(p, "up"); cur--; }
  while (cur < i) { await press(p, "down"); cur++; }
  await press(p, "a");
};
/* The title is also the main menu; a save adds Continue as its first item. */
const ppToMain = async (p, f) => {
  await p.waitForTimeout(400);
  await until(p, async () => (await ppState(f)).screen === "title", "the title");
};
/* a game from the built-in pictures, skipping the opening cut so the test spends its time on the puzzle */
const ppStartBuiltin = async (p, f) => {
  await ppTitlePick(p, f, "内置图片");
  await until(p, async () => (await ppState(f)).screen === "gallery", "the gallery");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the opening cut");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a game");
};
/* the photo's own 128 x 112 pixels, wherever the stage-wide canvas places the card: comparing the whole canvas
   would also catch the status band and the page margins, which move when the message or the menu changes */
const ppShot = (f) => f.evaluate(() => {
  const s = window.PUZZLE.state(), v = s.view, c = document.getElementById("cv"), x = c.getContext("2d");
  const out = document.createElement("canvas"); out.width = 128; out.height = 112;
  out.getContext("2d").putImageData(x.getImageData(v.x0, v.y0, 128, 112), 0, 0);
  return out.toDataURL();
});
/* the hole is ink except its last row/column (the lit lip); sample 2 px in from the top-left so the hint arrow
   in the middle of the hole does not colour this pixel. The canvas is the whole screen now, so the photo's own
   offset (view.x0 / view.y0, in art pixels) comes off first. */
const ppGapPixel = (f) => f.evaluate(() => {
  const s = window.PUZZLE.state(), c = document.getElementById("cv"), x = c.getContext("2d");
  const col = s.gap % s.n, row = Math.floor(s.gap / s.n);
  return Array.from(x.getImageData(s.view.x0 + Math.floor(col * 128 / s.n) + 2, s.view.y0 + Math.floor(row * 112 / s.n) + 2, 1, 1).data);
});
/* the middle of the hole: ink, or paper when the hint arrow is drawn into it */
const ppGapCenter = (f) => f.evaluate(() => {
  const s = window.PUZZLE.state(), c = document.getElementById("cv"), x = c.getContext("2d");
  const col = s.gap % s.n, row = Math.floor(s.gap / s.n);
  return Array.from(x.getImageData(s.view.x0 + Math.floor((col + 0.5) * 128 / s.n), s.view.y0 + Math.floor((row + 0.5) * 112 / s.n), 1, 1).data);
});
/* a cell's centre in the app frame, on the photo (sdk/UI.md 13: the photo is an inset of the stage-wide canvas) */
const ppCellXY = (v, cell) => ({
  x: v.x0 * v.k + ((cell % 3) + 0.5) * 128 * v.k / 3,
  y: v.y0 * v.k + (Math.floor(cell / 3) + 0.5) * 112 * v.k / 3
});
/* the shortest way home for a 3x3, breadth first over the gap's moves; returns the keys to press */
function solve3(tiles) {
  const goal = "012345678", start = tiles.join(""), prev = new Map([[start, null]]), queue = [start];
  for (let i = 0; i < queue.length && !prev.has(goal); i++) {
    const s = queue[i], g = s.indexOf("8"), r = Math.floor(g / 3), c = g % 3;
    for (const [key, q, ok] of [["up", g + 3, r < 2], ["down", g - 3, r > 0], ["left", g + 1, c < 2], ["right", g - 1, c > 0]]) {
      if (!ok) continue;
      const a = s.split(""); a[g] = a[q]; a[q] = "8"; const n = a.join("");
      if (!prev.has(n)) { prev.set(n, [s, key]); queue.push(n); }
    }
  }
  const keys = []; for (let s = goal; prev.get(s); s = prev.get(s)[0]) keys.unshift(prev.get(s)[1]);
  return keys;
}
const ppPress = async (p, f, b) => { const before = (await ppState(f)).moves; await press(p, b); await until(p, async () => (await ppState(f)).moves === before + 1, "the slide " + b); };
/* a Solver plan lists the cells to slide; the pad takes directions. Walk the board to translate. */
function ppDirs(tiles, plan, n = 3) {
  const t = tiles.slice(), gapPiece = n * n - 1, out = [];
  for (const st of plan) {
    const g = t.indexOf(gapPiece), p = st.p;
    out.push(p === g + n ? "up" : p === g - n ? "down" : p === g + 1 ? "left" : "right");
    t[g] = t[p]; t[p] = gapPiece;
  }
  return out;
}
const ppDir = (s) => { const n = s.n, r = Math.floor(s.gap / n), c = s.gap % n;
  return r < n - 1 ? "up" : c < n - 1 ? "left" : "right"; };

const PP_SAVE = (left) => ({ v: 1, n: 3, tiles: [0, 1, 2, 3, 8, 5, 6, 4, 7], moves: 0, src: "builtin", picKey: "lake",
  helped: false, arcade: true, left: left });

test("photo puzzle: a 2×2 main menu, a four-item game menu that fits 331×359, and a gallery that picks picture and size", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  await p.setViewportSize({ width: 375, height: 667 });   /* the smallest LCD with the chin pad is 331×359 */
  const f = await runPuzzle(p);
  await p.waitForTimeout(600);
  assert.equal((await ppState(f)).screen, "title");
  assert.equal(await f.locator("canvas.lotitle").count(), 1, "the title fills the stage");
  assert.deepEqual((await ppState(f)).items, ["拍一张", "内置图片", "普通", "怎么玩"]);
  assert.equal((await ppState(f)).sel, 0);
  /* the lo-title menu keeps the same choices; the mode is a single item that toggles */
  await ppTitlePick(p, f, "普通");
  let s = await ppState(f);
  assert.deepEqual([s.screen, s.arcade, s.items[2]], ["title", true, "街机"]);
  await ppTitlePick(p, f, "街机");
  assert.deepEqual([(await ppState(f)).arcade, (await ppState(f)).items[2]], [false, "普通"]);
  /* the gallery: left/right browse, up/down changes the size, A starts the picture on screen */
  await ppTitlePick(p, f, "内置图片");
  await until(p, async () => (await ppState(f)).screen === "gallery", "the gallery");
  assert.deepEqual(await ppLabels(f), ["上一张", "开始", "下一张"]);
  assert.equal(await f.textContent("#info"), "3×3  图 1/6  山湖");
  /* the pad reaches the app through a postMessage: read the state only once the press has landed */
  await press(p, "right");
  await until(p, async () => (await ppState(f)).gallery === 1, "the next picture");
  assert.deepEqual([(await ppState(f)).gallery, await f.textContent("#info")], [1, "3×3  图 2/6  灯塔"]);
  await press(p, "up");
  await until(p, async () => (await ppState(f)).nextN === 4, "the 4×4 size");
  await press(p, "down");
  await until(p, async () => (await ppState(f)).nextN === 3, "the 3×3 size");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the opening cut");
  s = await ppState(f);
  assert.deepEqual([s.n, s.gap, s.picKey], [3, 8, "lighthouse"], "the cut starts with the bottom-right cell missing");
  assert.equal((await ppLabels(f)).length, 0, "no buttons during the cut");
  assert.equal(await f.textContent("#ft"), "A 跳过");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a game");
  s = await ppState(f);
  assert.deepEqual([s.n, s.picKey, s.hasSave], [3, "lighthouse", true]);
  /* four buttons in two rows, all inside the fixed screen, all 44 px tall */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the game menu");
  assert.deepEqual(await ppLabels(f), ["继续", "重开 4×4", "看它解", "主菜单"]);
  const layout = await f.evaluate(() => {
    const m = document.querySelector("main"), menu = document.getElementById("menu"), mb = m.getBoundingClientRect(), nb = menu.getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, scrollH: m.scrollHeight, clientH: m.clientHeight, menuBottom: nb.bottom, mainBottom: mb.bottom,
      buttons: [...menu.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height) };
  });
  assert.deepEqual([layout.w, layout.h >= 350 && layout.h <= 359], [331, true]);
  assert.ok(layout.scrollH <= layout.clientH + 1, `the game screen does not scroll (${layout.scrollH} > ${layout.clientH})`);
  assert.ok(layout.menuBottom <= layout.mainBottom + 1, "the last row of buttons is above the footer");
  assert.ok(layout.buttons.every((h) => h >= 44), JSON.stringify(layout.buttons));
  /* the game menu follows the same grid: down goes to the lower-left, not the next item */
  assert.equal((await ppState(f)).sel, 0);
  await press(p, "down"); assert.equal((await ppState(f)).sel, 2);
  await press(p, "right"); assert.equal((await ppState(f)).sel, 3);
  await press(p, "up"); assert.equal((await ppState(f)).sel, 1);
  await press(p, "left"); assert.equal((await ppState(f)).sel, 0);
  await press(p, "b");
  await until(p, async () => (await ppState(f)).screen === "play", "back to the game");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: a photo from the fake camera, shown first, then a 3x3 solved by keys; the best is kept and 4x4 is next", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  await press(p, "a");   /* 拍一张 is the default */
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「拍照拼图」想用相机拍一张照片。");
  await press(p, "a");
  await finderLive(p); await p.waitForTimeout(300);
  await press(p, "a");   /* the shutter */
  await until(p, async () => (await ppState(f)).screen === "preview", "the photo shown first");
  assert.equal(await allEnded(p), true, "the camera is off once the photo is taken");
  assert.equal(await f.textContent("#msg"), "就用这张吗？");
  /* B takes it again, then A uses the second one */
  await press(p, "b");
  await finderLive(p); await p.waitForTimeout(300);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "preview", "the retake shown");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the opening cut");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a game");
  let s = await ppState(f);
  assert.deepEqual([s.n, s.fromCamera, s.moves], [3, true, 0]);
  assert.notDeepEqual(s.tiles, [0, 1, 2, 3, 4, 5, 6, 7, 8], "shuffled");
  const keys = solve3(s.tiles);
  assert.ok(keys.length > 0 && keys.length <= 31);
  /* A held shows the whole picture; letting go shows the pieces again */
  const pieces = await ppShot(f);
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("a", true));
  await until(p, async () => (await ppShot(f)) !== pieces, "the peek");
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("a", false));
  await until(p, async () => (await ppShot(f)) === pieces, "the pieces again");
  /* a tap on the piece next to the gap slides it, and a tap back puts it where it was (the photo is inset in the
     stage-wide canvas, so the cell centres come from the view) */
  const g = s.gap, q = g % 3 < 2 ? g + 1 : g - 1;
  const tap = (cell) => { const pt = ppCellXY(s.view, cell); return f.locator("#cv").click({ position: pt }); };
  await tap(q); await until(p, async () => (await ppState(f)).gap === q, "the tap");
  await tap(g); await until(p, async () => (await ppState(f)).gap === g, "the tap back");
  /* a swipe moves the piece it starts on, only towards the gap; any other way is refused with the error sound */
  const fb = await f.locator("#cv").boundingBox();
  const cx = (cell) => fb.x + ppCellXY(s.view, cell).x, cy = (cell) => fb.y + ppCellXY(s.view, cell).y;
  const swipe = async (cell, dx, dy) => { await p.mouse.move(cx(cell), cy(cell)); await p.mouse.down(); await p.mouse.move(cx(cell) + dx / 2, cy(cell) + dy / 2); await p.mouse.move(cx(cell) + dx, cy(cell) + dy); await p.mouse.up(); };
  const toward = (from, to) => [Math.sign((to % 3) - (from % 3)) * 40, Math.sign(Math.floor(to / 3) - Math.floor(from / 3)) * 40];
  const errs = () => p.evaluate(() => window.LOPDA_DEBUG.sfxLog.filter((x) => x === "err").length);
  const e0 = await errs();
  await swipe(q, ...toward(q, g).map((v) => -v));
  await until(p, async () => (await errs()) === e0 + 1, "the error sound");
  assert.equal((await ppState(f)).gap, g, "nothing moved");
  await swipe(q, ...toward(q, g)); await until(p, async () => (await ppState(f)).gap === q, "the swipe");
  await swipe(g, ...toward(g, q)); await until(p, async () => (await ppState(f)).gap === g, "the swipe back");
  for (const k of keys.slice(0, -1)) await ppPress(p, f, k);
  await p.waitForTimeout(1100);   /* the runtime drops app sounds over 20 a second */
  await ppPress(p, f, keys.at(-1));
  s = await ppState(f);
  assert.deepEqual([s.screen, s.moves, s.animDone], ["solved", keys.length + 4, false]);
  const during = await ppShot(f);
  await until(p, async () => (await ppState(f)).animDone, "the end of the animation");
  const whole = await ppShot(f);
  assert.notEqual(whole, during, "the picture changes as it comes together");
  assert.equal(await f.textContent("#msg"), "拼好了！");
  assert.deepEqual(await ppLabels(f), ["继续"]);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "won", "the result");
  assert.equal(await ppShot(f), whole, "the animation ends on exactly the whole photo");
  assert.match(await f.textContent("#msg"), new RegExp(`^拼好了！${keys.length + 4} 步。 新纪录！ 下一局是 4×4。$`));
  assert.deepEqual(await ppLabels(f), ["下一局", "主菜单"]);
  await p.waitForTimeout(400);
  const sfxLog = await p.evaluate(() => window.LOPDA_DEBUG.sfxLog.slice());
  assert.ok(sfxLog.includes("win"), JSON.stringify(sfxLog));
  await p.waitForTimeout(600);
  assert.equal(await f.evaluate(() => PAD.load("game")), null, "a finished game removes the saved one");
  /* the best and the 4×4 choice survive a new start; the gallery now says 4×4 */
  await p.click("#home-key");
  f = await runPuzzle(p); await p.waitForTimeout(600);
  s = await ppState(f);
  assert.deepEqual([s.screen, s.hasSave, s.best, s.nextN], ["title", false, keys.length + 4, 4]);
  await ppTitlePick(p, f, "内置图片");
  await until(p, async () => (await ppState(f)).screen === "gallery", "the gallery");
  assert.match(await f.textContent("#info"), /^4×4  图 1\/6  山湖$/);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the next cut");
  assert.equal((await ppState(f)).gap, 15, "a 4×4 cut starts with the bottom-right cell missing");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a 4×4 game");
  assert.equal((await ppState(f)).n, 4);
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the 4×4 menu");
  assert.deepEqual(await ppLabels(f), ["继续", "重开 3×3", "看它解", "主菜单"]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: without a photo it plays a built-in picture and says why; no camera leaves a disabled snap button", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  /* B on the runtime's dialog: snap gives null */
  let f = await runPuzzle(p); await ppToMain(p, f);
  await press(p, "a");
  await p.waitForSelector("#file-ask .box"); await press(p, "b");
  await until(p, async () => (await ppState(f)).screen === "cut", "the cut after a cancelled snap");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a game without a photo");
  let s = await ppState(f);
  assert.deepEqual([s.n, s.fromCamera], [3, false]);
  assert.equal(await f.textContent("#msg"), "没拿到照片，用内置图片玩。");
  assert.equal((await ppState(f)).picKey, "lake");
  /* B in the viewfinder */
  await p.click("#home-key");
  f = await runPuzzle(p); await ppToMain(p, f);
  await ppTitlePick(p, f, "拍一张");
  await p.waitForSelector("#file-ask .box"); await press(p, "a");
  await finderLive(p); await press(p, "b");
  await until(p, async () => (await ppState(f)).screen === "play", "a game after the viewfinder closed");
  assert.equal(await f.textContent("#msg"), "没拿到照片，用内置图片玩。");
  /* the phone has no working camera: the snap still opens, then falls back with the runtime's toast */
  await p.click("#home-key");
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no camera", "NotFoundError")); });
  f = await runPuzzle(p); await ppToMain(p, f);
  await ppTitlePick(p, f, "拍一张");   /* allowed already: no dialog this time */
  await until(p, async () => (await ppState(f)).screen === "play", "the fallback game");
  assert.equal(await p.textContent("#toast"), "相机用不了");
  assert.equal(await f.textContent("#msg"), "没拿到照片，用内置图片玩。");
  /* a runtime before 0.28.0 has no PAD.camera: the snap button is disabled, the gallery still plays */
  await p.click("#home-key");
  const old = PP.html.replace("<script>", "<script>window.PAD = Object.assign({}, PAD, { camera: undefined });</script>\n<script>");
  f = await runPuzzle(p, old); await ppToMain(p, f);
  assert.deepEqual((await ppState(f)).items, ["继续", "拍一张", "内置图片", "普通", "怎么玩"]);
  await ppTitlePick(p, f, "拍一张");
  assert.equal((await ppState(f)).screen, "title", "the locked camera item does not open a viewfinder");
  await ppTitlePick(p, f, "内置图片");
  await until(p, async () => (await ppState(f)).screen === "gallery", "the gallery without a camera");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the cut without a camera");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "a built-in game without a camera");
  s = await ppState(f);
  assert.deepEqual([s.n, s.fromCamera, s.src], [3, false, "builtin"]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: an unfinished game waits on the title after a restart; 主菜单 keeps it; an old file save still opens", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  await ppStartBuiltin(p, f);
  /* two real slides */
  for (let i = 0; i < 2; i++) await ppPress(p, f, ppDir(await ppState(f)));
  const before = await ppState(f);
  assert.equal(before.moves, 2);
  await p.waitForTimeout(700);   /* the store writes 0.5 s after the last PAD.save */
  await p.click("#home-key");
  f = await runPuzzle(p); await p.waitForTimeout(400);
  let s = await ppState(f);
  assert.deepEqual([s.screen, s.hasSave], ["title", true]);
  assert.equal(await f.textContent("#msg"), "上次那盘还在这里。");
  assert.deepEqual(s.items, ["继续", "拍一张", "内置图片", "普通", "怎么玩"]);
  assert.equal(await f.textContent("#info"), "3×3  2 步");
  await press(p, "a");   /* 继续 is the default */
  await until(p, async () => (await ppState(f)).screen === "play", "the game carried on");
  s = await ppState(f);
  assert.deepEqual([s.tiles, s.moves, s.hasSave], [before.tiles, 2, true]);
  /* 主菜单 does not drop the game: B goes back to the title and 继续 is still there */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the game menu");
  await ppClick(f, "主菜单");
  await until(p, async () => (await ppState(f)).screen === "title", "the title menu");
  assert.equal((await ppState(f)).hasSave, true);
  await ppTitlePick(p, f, "继续");
  await until(p, async () => (await ppState(f)).screen === "play", "the same game again");
  s = await ppState(f);
  assert.deepEqual([s.tiles, s.moves], [before.tiles, 2]);
  /* a 1.1 save with an imported picture still opens; only the import button is gone */
  const pic = Buffer.alloc(128 * 112 / 4).toString("base64");   /* 3584 bytes = 14336 two-bit pixels */
  await f.evaluate((g) => PAD.save("game", g), { v: 1, n: 3, tiles: [0, 1, 2, 3, 8, 5, 6, 4, 7], moves: 3,
    src: "file", pic: pic, helped: false, arcade: false, left: 0 });
  await p.waitForTimeout(900);
  await p.click("#home-key");
  f = await runPuzzle(p); await p.waitForTimeout(500);
  assert.equal((await ppState(f)).screen, "title");
  await ppTitlePick(p, f, "继续");
  await until(p, async () => (await ppState(f)).screen === "play", "the old file game");
  s = await ppState(f);
  assert.deepEqual([s.src, s.moves, s.tiles], ["file", 3, [0, 1, 2, 3, 8, 5, 6, 4, 7]]);
  assert.doesNotMatch(await f.textContent("#ft"), /导入/);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: 看它解 plays by itself and any key stops it; SELECT marks one piece; help keeps no best", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  await ppStartBuiltin(p, f);
  /* 看它解 is the third of four buttons: down once from 继续, then A */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the menu");
  await press(p, "down"); await press(p, "a");
  let s = await ppState(f);
  assert.deepEqual([s.screen, s.demo, s.helped], ["play", true, true]);
  await until(p, async () => (await ppState(f)).moves >= 3, "the demo's moves");
  assert.match(await f.textContent("#msg"), /^第 1 行/);
  /* any key stops it, and that key does not also push a piece */
  await press(p, "up");
  const stopped = (await ppState(f)).moves;
  assert.equal((await ppState(f)).demo, false);
  assert.equal(await f.textContent("#msg"), "", "the caption is gone");
  await p.waitForTimeout(700);
  assert.equal((await ppState(f)).moves, stopped, "no more moves after the stop");
  await ppPress(p, f, ppDir(await ppState(f)));
  assert.equal((await ppState(f)).moves, stopped + 1, "the player carries on");
  assert.match(await f.textContent("#info"), /助$/);
  /* a helped game is still solved with animation, music and the unlock, but records no best */
  const keys = solve3((await ppState(f)).tiles);
  for (const k of keys.slice(0, -1)) await ppPress(p, f, k);
  await p.waitForTimeout(1100);
  await ppPress(p, f, keys[keys.length - 1]);
  await until(p, async () => (await ppState(f)).screen === "solved", "solved");
  await press(p, "a"); await until(p, async () => (await ppState(f)).animDone, "the animation");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "won", "the result");
  assert.doesNotMatch(await f.textContent("#msg"), /新纪录/);
  await p.waitForTimeout(400);
  const sfxLog = await p.evaluate(() => window.LOPDA_DEBUG.sfxLog.slice());
  assert.ok(sfxLog.includes("win"), JSON.stringify(sfxLog));
  await p.waitForTimeout(700);
  const saved = await f.evaluate(() => new Promise((r) => PAD.load("puzzle").then(r)));
  assert.equal(saved && saved.best && saved.best["3"], undefined, "no best for a helped game");
  /* SELECT: the next piece is ringed, every piece gets its number, and an arrow points into the hole.
     The picture stays marked until the next slide; SELECT again puts it back. The piece itself does not move. */
  await p.click("#home-key");
  f = await runPuzzle(p); await ppToMain(p, f);
  await ppStartBuiltin(p, f);
  const plain = await ppShot(f), gap0 = (await ppState(f)).gap, moves0 = (await ppState(f)).moves;
  assert.equal((await ppGapCenter(f)).join(), "31,42,20,255", "the empty hole is ink");
  await press(p, "select");
  await until(p, async () => (await ppShot(f)) !== plain, "the marked piece");
  const hinted = await ppState(f);
  assert.equal(hinted.hint, true);
  assert.equal(hinted.numbers, true);
  assert.equal((await ppGapCenter(f)).join(), "163,173,126,255", "the arrow reaches into the hole");
  const marked = await ppShot(f);
  await p.waitForTimeout(900);
  assert.equal(await ppShot(f), marked, "the mark is steady, not a blink");
  assert.equal((await ppState(f)).hint, true, "still marked after a while");
  await press(p, "select");
  await until(p, async () => (await ppShot(f)) === plain, "SELECT again clears the mark");
  const after = await ppState(f);
  assert.deepEqual([after.gap, after.moves, after.hint, after.numbers, after.helped], [gap0, moves0, false, false, true]);
  assert.match(await f.textContent("#info"), /助$/);
  /* a slide is animated: the board is marked as moving, then settles on the new cell */
  await press(p, ppDir(after));
  const sliding = await ppState(f);
  assert.deepEqual([sliding.moves, sliding.moving], [moves0 + 1, true], "the slide starts a short animation");
  await until(p, async () => !(await ppState(f)).moving, "the slide animation to finish");
  assert.notEqual(await ppShot(f), plain, "the piece ended on its new cell");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: 怎么玩 teaches four lessons; the board shows its gap; a lesson never wins or saves; 主菜单 keeps the game", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  const labels = async () => (await ppState(f)).screen === "title" ? (await ppState(f)).items : ppLabels(f);
  assert.deepEqual(await labels(), ["拍一张", "内置图片", "普通", "怎么玩"]);
  await ppTitlePick(p, f, "怎么玩");
  await until(p, async () => (await ppState(f)).screen === "lesson", "lesson 1");
  let s = await ppState(f);
  assert.deepEqual([s.mode, s.lesson, s.n, s.moves], ["tutorial", 0, 3, 0]);
  assert.equal(await f.textContent("#info"), "第 1 课  0 步");
  assert.match(await f.textContent("#msg"), /方向键/);
  /* the bug this test exists for: the lesson used to draw the whole picture, with no hole */
  assert.equal((await ppGapPixel(f)).join(), "31,42,20,255", "2 px into the hole is still its ink floor");
  /* a lesson opens with its first move marked: all pieces numbered, the piece ringed, an arrow into the hole */
  assert.equal(s.numbers, true, "every piece shows its number in a lesson");
  assert.deepEqual(s.hintAt, { p: 7, gap: 4 }, "the first lesson's first move: piece 4 (tile 5) up into the hole");
  assert.equal((await ppGapCenter(f)).join(), "163,173,126,255", "the arrow reaches into the hole");
  /* lesson 1 is the two moves from solved: finishing it is not a win, a save, a best or an unlock */
  for (const k of solve3(s.tiles)) await ppPress(p, f, k);
  s = await ppState(f);
  assert.deepEqual([s.screen, s.lessonDone, s.moves], ["lesson", true, 2]);
  assert.equal(s.hint, false, "the opening mark is gone after the first slide");
  assert.equal(s.numbers, true, "the numbers stay, so the lesson's words keep their meaning");
  assert.equal(await f.textContent("#msg"), "做到了！");
  const log = await p.evaluate(() => window.LOPDA_DEBUG.sfxLog.slice());
  assert.ok(!log.includes("win"), "no win sound in a lesson: " + JSON.stringify(log));
  assert.equal(await f.evaluate(() => PAD.load("game")), null, "a lesson never writes the saved game");
  assert.equal((await f.evaluate(() => PAD.load("puzzle")))?.best?.["3"], undefined, "and never a best");
  /* 下一课: lesson 2, one piece to the corner */
  assert.deepEqual(await labels(), ["下一课"]);
  assert.match(await f.textContent("#ft"), /^A 下一课/);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).lesson === 1, "lesson 2");
  s = await ppState(f);
  assert.deepEqual([s.n, s.tiles], [3, [2, 1, 4, 3, 8, 0, 7, 5, 6]]);
  let plan = await f.evaluate(() => Solver.goalPlan(3, window.PUZZLE.state().tiles, [{ p: 0, at: 0 }], []));
  assert.equal(s.hint, true, "lesson 2 also opens with its first move marked");
  assert.equal(s.numbers, true, "tile 1 now has a visible 1 on it");
  assert.equal(s.hintAt.p, plan[0].p, "the arrow starts from the first piece of the lesson's plan");
  for (const d of ppDirs(s.tiles, plan)) await ppPress(p, f, d);
  s = await ppState(f);
  assert.deepEqual([s.tiles[0], s.lessonDone], [0, true]);
  /* lesson 3: the last two of a row, and piece 0 must stay put */
  await press(p, "a");
  await until(p, async () => (await ppState(f)).lesson === 2, "lesson 3");
  s = await ppState(f);
  assert.deepEqual([s.n, s.tiles], [3, [0, 4, 7, 1, 8, 6, 3, 2, 5]]);
  plan = await f.evaluate(() => Solver.goalPlan(3, window.PUZZLE.state().tiles, [{ p: 1, at: 1 }, { p: 2, at: 2 }], [0]));
  for (const d of ppDirs(s.tiles, plan)) await ppPress(p, f, d);
  s = await ppState(f);
  assert.deepEqual([s.tiles[0], s.tiles[1], s.tiles[2], s.lessonDone], [0, 1, 2, true]);
  /* lesson 4: a 4×4 demo of about 20 s; a key does not stop it (#383), it plays to the end */
  await press(p, "a");
  await until(p, async () => (await ppState(f)).lesson === 3, "lesson 4");
  assert.equal((await ppState(f)).n, 4);
  await until(p, async () => (await ppState(f)).demo, "the 4×4 demo");
  await press(p, "up");
  await p.waitForTimeout(300);
  assert.deepEqual([(await ppState(f)).demo, (await ppState(f)).lessonDone], [true, false], "a key leaves the demo running");
  for (let i = 0; i < 4 && !(await ppState(f)).lessonDone; i++) await p.waitForTimeout(8000);
  await until(p, async () => (await ppState(f)).lessonDone, "the demo lesson done");
  assert.equal(await f.textContent("#msg"), "看完了：拼好一行，再拼下一行。");
  assert.deepEqual(await labels(), ["回主菜单", "再看一遍"]);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "title", "back on the title menu");
  assert.equal((await ppState(f)).mode, "normal");
  assert.deepEqual(await labels(), ["拍一张", "内置图片", "普通", "怎么玩"]);
  /* entered with an unfinished game, leaving the lessons puts that game back untouched */
  await ppStartBuiltin(p, f);
  await ppPress(p, f, ppDir(await ppState(f)));
  const before = await ppState(f);
  await p.waitForTimeout(700);   /* let the unfinished board reach the saved title */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the game menu");
  await ppClick(f, "主菜单");
  await until(p, async () => (await ppState(f)).screen === "title", "the title menu");
  await ppTitlePick(p, f, "怎么玩");
  await until(p, async () => (await ppState(f)).screen === "lesson", "a lesson from the main menu");
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the lesson's menu");
  assert.deepEqual(await labels(), ["继续", "退出教程"]);
  await press(p, "down"); await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "title", "back on the title menu");
  await ppTitlePick(p, f, "继续");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "the game before the lessons");
  s = await ppState(f);
  assert.deepEqual([s.mode, s.n, s.tiles, s.moves], ["normal", before.n, before.tiles, before.moves]);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: the main menu solves the built-in pictures by itself; the opening cut starts from the bottom-right hole", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  let a = (await ppState(f)).attract;
  assert.ok(a && a.n === 3 && a.plan > 0, JSON.stringify(a));
  const first = a.moves;
  await until(p, async () => (await ppState(f)).attract.moves > first, "the attract mode's first moves");
  /* each attract step is a 140 ms slide, not a jump: sample across the next step or two */
  let sliding = false;
  for (let i = 0; i < 8 && !sliding; i++) {
    await p.waitForTimeout(25);
    const at = (await ppState(f)).attract;
    sliding = !!at && at.phase === "solve" && at.moving;
  }
  assert.ok(sliding, "the attract mode slides its pieces");
  let done = false;
  for (let i = 0; i < 40 && !done; i++) { await p.waitForTimeout(300); done = (await ppState(f)).attract?.phase === "done"; }
  assert.ok(done, "the attract game finishes");
  const index = (await ppState(f)).attract.index;
  await p.waitForTimeout(3200);
  a = (await ppState(f)).attract;
  assert.ok(a && a.index !== index && a.phase === "solve", JSON.stringify(a));
  /* the opening cut: original picture, cut lines, then the bottom-right cell drops out */
  await ppTitlePick(p, f, "内置图片");
  await until(p, async () => (await ppState(f)).screen === "gallery", "the gallery");
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "cut", "the cut");
  let s = await ppState(f);
  assert.deepEqual([s.gap, s.n], [8, 3]);
  assert.match(s.intro.phase, /^(cut|drop)$/);
  assert.equal(await f.textContent("#ft"), "A 跳过");
  await until(p, async () => (await ppState(f)).intro?.phase === "drop", "the bottom-right tile dropping");
  await until(p, async () => (await ppState(f)).intro?.phase === "mix", "the shuffle dissolving in");
  await press(p, "a");   /* skip the rest */
  await until(p, async () => (await ppState(f)).screen === "play", "the game after the cut");
  s = await ppState(f);
  assert.equal(s.hasSave, true);
  assert.notDeepEqual(s.tiles, [0, 1, 2, 3, 4, 5, 6, 7, 8], "the board is shuffled");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("photo puzzle: arcade counts down on the screen-edge fuse, pauses in the menu, and loses at zero", { skip, timeout: 120000 }, async (t) => {
  const { p, errors } = await snapPage(t);
  let f = await runPuzzle(p); await ppToMain(p, f);
  await ppTitlePick(p, f, "普通");   /* the mode switch on the title */
  await until(p, async () => (await ppState(f)).arcade, "arcade mode");
  await ppStartBuiltin(p, f);
  let s = await ppState(f);
  assert.deepEqual([s.gameArcade, s.arcadeTotal, s.fuse], [true, 120, "on"]);
  assert.ok(s.left > 118 && s.left <= 120, String(s.left));
  await p.waitForTimeout(1400);
  s = await ppState(f);
  assert.ok(s.left < 119, "the fuse burns " + s.left);
  /* START is the pause: the clock stops while the menu is open */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the pause menu");
  const paused = (await ppState(f)).left;
  await p.waitForTimeout(1300);
  assert.ok(Math.abs((await ppState(f)).left - paused) < 0.2, "the clock is paused in the menu");
  await press(p, "b");
  await until(p, async () => (await ppState(f)).screen === "play", "back to play");
  await p.waitForTimeout(800);
  assert.ok((await ppState(f)).left < paused - 0.4, "the clock runs again");
  /* a save with 60 s left shows the fuse half burnt; one with 2 s runs out */
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the menu");
  await ppClick(f, "主菜单");
  await until(p, async () => (await ppState(f)).screen === "title", "the title menu");
  await f.evaluate((g) => PAD.save("game", g), PP_SAVE(60));
  await p.waitForTimeout(900);
  await p.click("#home-key");
  f = await runPuzzle(p); await p.waitForTimeout(500);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "the half-burnt game");
  const widths = await f.evaluate(() => {
    const w = (s) => document.querySelector("#fuse i" + s).getBoundingClientRect().width;
    const h = (s) => document.querySelector("#fuse i" + s).getBoundingClientRect().height;
    return { t: w(".t"), r: h(".r"), b: w(".b"), l: h(".l"), w: innerWidth, h: innerHeight };
  });
  assert.ok(widths.t < 2 && widths.b > widths.w - 2, JSON.stringify(widths));
  await press(p, "start");
  await until(p, async () => (await ppState(f)).screen === "menu", "the menu");
  await ppClick(f, "主菜单");
  await until(p, async () => (await ppState(f)).screen === "title", "the title menu");
  await f.evaluate((g) => PAD.save("game", g), PP_SAVE(2));
  await p.waitForTimeout(900);
  await p.click("#home-key");
  f = await runPuzzle(p); await p.waitForTimeout(500);
  await press(p, "a");
  await until(p, async () => (await ppState(f)).screen === "play", "the last two seconds");
  assert.match((await ppState(f)).fuse, /low/);
  await until(p, async () => (await ppState(f)).screen === "lost", "the end of the fuse");
  s = await ppState(f);
  assert.deepEqual([s.left, s.hasSave, s.fuse], [0, false, ""]);
  assert.deepEqual(await ppLabels(f), ["再来一局", "主菜单"]);
  assert.equal(await f.textContent("#msg"), "时间到。已拼好 6/8。");   /* the hole at home is not a placed piece */
  await p.waitForTimeout(600);
  assert.equal(await f.evaluate(() => PAD.load("game")), null, "a lost game is not kept");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});


/* ---------- the two demo apps: 滚珠迷宫 (tilt) and 吹蜡烛 (microphone), with the stubbed phone above ----------
   Each starts its sensor only when play starts and stops it when play pauses or ends; "denied" falls back to keys. */
const runDemo = async (p, id, dir = "registry/apps") => {
  const man = JSON.parse(readFileSync(join(ROOT, dir, id, "manifest.json"), "utf8"));
  const html = readFileSync(join(ROOT, dir, id, "index.html"), "utf8");
  await p.evaluate(([man, html]) => { const a = Object.assign({}, man, { html }); window.LP.upsert("apps", a); window.LP.runApp(a); }, [man, html]);
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.game).catch(() => false); }, id);
  await p.waitForTimeout(300);
  return f;
};
const micOn = (p) => p.evaluate(() => !document.getElementById("mic-mark").hidden && navigator.audioSession.type === "play-and-record");

test("tilt-maze: A starts a level and asks for tilt; the tilt rolls the ball; START pauses and stops it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDemo(p, "tilt-maze");
  assert.equal(await f.evaluate(() => mode), "tilt");
  assert.equal(await p.locator("#file-ask .box").count(), 0, "nothing is asked on the title screen");
  await f.waitForSelector("canvas.lotitle");
  await press(p, "a");
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「滚珠迷宫」要用倾斜感应。");
  await press(p, "a");
  await until(p, () => f.evaluate(() => live), "tilt live");
  await until(p, () => f.evaluate(() => !!S0 && !!ball), "the started level");
  const x0 = await f.evaluate(() => S0.x);
  /* gamma 22.5 is x = 0.5: the ball rolls right, to the wall of the first level */
  await until(p, () => f.evaluate((x0) => ball.x > x0 + 20 && Math.abs(ball.y - S0.y) < 1, x0), "the ball to roll right");
  await press(p, "start");
  await until(p, () => f.evaluate(() => !live && tilt.x === 0), "tilt off while paused");
  const xp = await f.evaluate(() => ball.x);
  await p.waitForTimeout(400);
  assert.equal(await f.evaluate(() => ball.x), xp, "the ball rests while paused");
  /* 继续: on again, with no dialog (the app is remembered) */
  await press(p, "a");
  await until(p, () => f.evaluate(() => live), "tilt live again");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  /* clearing a level stops the tilt too */
  await f.evaluate(() => { ball.x = G0.x; ball.y = G0.y; });
  await until(p, () => f.evaluate(() => state === "clear" && !live), "cleared, tilt off");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("tilt-maze: B on the dialog falls back to keys, says so, and the D-pad pushes the ball", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDemo(p, "tilt-maze");
  await f.waitForSelector("canvas.lotitle");
  await press(p, "a");
  await p.waitForSelector("#file-ask .box");
  await press(p, "b");
  await until(p, () => f.evaluate(() => mode === "keys" && !live), "keys");
  await until(p, () => f.evaluate(() => !!ball), "the started level");
  assert.equal(await f.evaluate(() => note), "倾斜未允许：用方向键");
  const x0 = await f.evaluate(() => ball.x);
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("right", true));
  await until(p, () => f.evaluate((x0) => ball.x > x0 + 10, x0), "the D-pad to move the ball");
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("right", false));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("blow-candles: a round opens the mic, a loud sound puts candles out, the mic closes between rounds and on pause", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDemo(p, "blow-candles", "sdk/examples");   /* left the store for the tuner (decisions.md section 75) */
  assert.equal(await micOn(p), false, "no mic on the title screen");
  await press(p, "a");
  await p.waitForSelector("#file-ask .box");
  assert.match(await p.textContent("#file-ask p.note"), /静音键不起作用/);
  await until(p, () => p.evaluate(() => LP.chip.state().ambience === "fire"), "the fire ambience");
  await p.evaluate(() => { window.__ctx0 = LP.SND.ctx; });
  await press(p, "a");
  await until(p, () => f.evaluate(() => live), "listening");
  assert.equal(await micOn(p), true);
  /* the context that was playing is kept, and a stopped one runs again without a touch (0.24.2) */
  await p.waitForTimeout(800);
  assert.ok(await p.evaluate(() => LP.SND.ctx === window.__ctx0 && LP.SND.ctx.state === "running" && LP.chip.state().ambience === "fire"));
  /* the mic off: the context that played beside it is replaced, so iOS leaves the phone-call session (0.24.3) */
  await press(p, "start");
  await until(p, async () => !(await micOn(p)), "the mic off while paused");
  await until(p, () => p.evaluate(() => LP.SND.ctx !== window.__ctx0 && window.__ctx0.state === "closed"), "a new context");
  await until(p, () => p.evaluate(() => LP.SND.ctx.state === "running" && LP.chip.state().ambience === "fire"), "the fire running again");
  await press(p, "a");
  await until(p, () => f.evaluate(() => live), "listening again");
  /* the stub's full-scale tone is far above the threshold: the candles go out and the round ends */
  await until(p, () => f.evaluate(() => R.c.some((c) => !c.lit)), "a candle out");
  await until(p, () => f.evaluate(() => R.phase === "done"), "the round over");
  assert.equal(await micOn(p), false, "the mic is off between rounds");
  assert.equal(await p.evaluate(() => navigator.audioSession.type), "playback", "back at rest");
  assert.ok(await f.evaluate(() => score > 0));
  /* the next round opens it again, without the dialog; START closes it */
  await p.waitForTimeout(700);
  await press(p, "a");
  await until(p, () => f.evaluate(() => R.i === 1 && live), "round 2 listening");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  await press(p, "start");
  await until(p, async () => !(await micOn(p)) && !(await f.evaluate(() => live)), "the mic off while paused");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("blow-candles: B on the dialog falls back to holding A, says so, and A puts a candle out", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDemo(p, "blow-candles", "sdk/examples");   /* left the store for the tuner (decisions.md section 75) */
  await press(p, "a");
  await p.waitForSelector("#file-ask .box");
  await press(p, "b");
  await until(p, () => f.evaluate(() => mode === "keys" && !live), "keys");
  assert.equal(await f.evaluate(() => note), "话筒未允许：按住 A 吹");
  assert.equal(await micOn(p), false);
  await until(p, () => f.evaluate(() => R.phase === "play"), "the clock running");
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("a", true));
  await until(p, () => f.evaluate(() => R.c.some((c) => !c.lit)), "a candle out with A held");
  await p.evaluate(() => window.LOPDA_DEBUG.setButton("a", false));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- 传感器台: the reference app for PAD.motion and PAD.mic (SPEC.md 6.4) ----------
   It is plain HTML, not a lo-game app, so it is started straight from sdk/examples and read through its own rows. */
const runDesk = async (p) => {
  const man = JSON.parse(readFileSync(join(ROOT, "sdk/examples/sensor-desk/manifest.json"), "utf8"));
  const html = readFileSync(join(ROOT, "sdk/examples/sensor-desk/index.html"), "utf8");
  await p.evaluate(([man, html]) => { const a = Object.assign({}, man, { html }); window.LP.upsert("apps", a); window.LP.runApp(a); }, [man, html]);
  let f;
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return !!f && await f.evaluate(() => { const h = document.getElementById("mic-hint"); return !!h && h.textContent.length > 0; }).catch(() => false);
  }, "the sensor desk");
  return f;
};

test("sensor-desk: 开 asks for tilt, A allows it, the fake tilt reaches the x row, 关 stops it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDesk(p);
  assert.equal(await f.textContent("#motion-state"), "没开");
  assert.equal(await f.getAttribute("#zero-btn", "aria-disabled"), "true", "zero needs a running sensor");
  await f.click("#motion-btn");
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「传感器台」要用倾斜感应。");
  await press(p, "a");
  await until(p, async () => (await f.textContent("#motion-state")) === "开着", "tilt on");
  assert.equal(await f.getAttribute("#zero-btn", "aria-disabled"), "false");
  /* the stubbed phone sends beta 40 / gamma 22.5: x = 0.5, flat {0.5, -0.875} (runtime/sensors.js) */
  await until(p, async () => (await f.textContent("#v-x")) === "0.50", "the fake tilt in x");
  assert.equal(await f.textContent("#v-fx"), "0.50");
  assert.equal(await f.textContent("#v-heading"), "无罗盘");
  await f.click("#motion-btn");
  await until(p, async () => (await f.textContent("#motion-state")) === "没开", "tilt off");
  await until(p, async () => (await f.textContent("#v-x")) === "-", "the rows cleared");
  assert.equal(await f.textContent("#motion-btn"), "开");
  assert.equal(await micOn(p), false);
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor-desk: B on the mic dialog leaves 未允许 and the next tap asks again", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  const f = await runDesk(p);
  await f.click("#mic-btn");
  await p.waitForSelector("#file-ask .box");
  assert.match(await p.textContent("#file-ask p"), /要用麦克风/);
  assert.match(await p.textContent("#file-ask p.note"), /静音键不起作用/);
  await press(p, "b");
  await until(p, async () => (await f.textContent("#mic-state")) === "未允许", "mic denied");
  assert.equal(await f.textContent("#mic-btn"), "开");
  assert.equal(await f.getAttribute("#mic-btn", "aria-disabled"), "false", "the player may ask again");
  assert.equal(await micOn(p), false);
  await p.waitForSelector("#file-ask", { state: "detached" });
  await f.click("#mic-btn");
  await p.waitForSelector("#file-ask .box");
  assert.match(await p.textContent("#file-ask p"), /要用麦克风/);
  await press(p, "b");
  await until(p, async () => (await f.textContent("#mic-state")) === "未允许", "denied again");
  await p.waitForSelector("#file-ask", { state: "detached" });
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("sensor-desk: at 331 px wide nothing scrolls sideways and every button is at least 44 px tall", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await sensePage(t);
  await p.setViewportSize({ width: 375, height: 667 });    /* the iPhone SE: a 331 px LCD */
  const f = await runDesk(p);
  const box = await f.evaluate(() => {
    const main = document.querySelector("main");
    const buttons = Array.from(document.querySelectorAll("button")).map((b) => {
      const r = b.getBoundingClientRect();
      return { text: b.textContent, top: r.top, left: r.left, bottom: r.bottom, right: r.right, height: r.height };
    });
    return {
      width: innerWidth, height: innerHeight,
      doc: document.documentElement.scrollWidth, body: document.body.scrollWidth,
      mainClient: main.clientWidth, mainScroll: main.scrollWidth, mainHeight: main.clientHeight,
      buttons
    };
  });
  assert.equal(box.width, 331, "the LCD is 331 px wide at the smallest size");
  assert.ok(box.doc <= box.width && box.body <= box.width, "no horizontal page scroll: " + JSON.stringify(box));
  assert.ok(box.mainScroll <= box.mainClient, "main does not scroll sideways: " + box.mainScroll + " > " + box.mainClient);
  assert.deepEqual(box.buttons.map((b) => b.text), ["开", "归零", "开"]);
  box.buttons.forEach((b) => assert.ok(b.height >= 44, `${b.text} is ${b.height} px tall`));
  const [motion, zero, mic] = box.buttons;
  assert.ok(zero.left - motion.right >= 8, "8 px between the tilt buttons: " + (zero.left - motion.right));
  assert.ok(mic.top - Math.max(motion.bottom, zero.bottom) >= 8, "8 px under the tilt row");
  /* the code card is the end of the one scrolling column, and main reaches it */
  const bottom = await f.evaluate(() => {
    const main = document.querySelector("main"), pre = document.querySelector("pre");
    main.scrollTop = main.scrollHeight;
    const m = main.getBoundingClientRect(), r = pre.getBoundingClientRect();
    return { top: main.scrollTop, last: r.bottom - m.bottom };
  });
  assert.ok(bottom.top > 0 && bottom.last <= 1, "scrolling main shows the last line: " + JSON.stringify(bottom));
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* a 32 KB MBC3 cartridge with a clock, 8 KB of RAM and a battery (type 0x10): it switches the RAM on, writes 0x5A at the
   first RAM byte and 0xC3 at the last, then loops. Built here, no game. */
function savRom() {
  const rom = new Uint8Array(0x8000);
  rom.set([0x00, 0xc3, 0x50, 0x01], 0x100);
  rom.set([0x3e, 0x0a, 0xea, 0x00, 0x00, 0x3e, 0x00, 0xea, 0x00, 0x40, 0x3e, 0x5a, 0xea, 0x00, 0xa0, 0x3e, 0xc3, 0xea, 0xff, 0xbf, 0x18, 0xfe], 0x150);
  rom.set(Buffer.from("SAV TEST"), 0x134);
  rom[0x147] = 0x10; rom[0x148] = 0x00; rom[0x149] = 0x02;
  let x = 0; for (let i = 0x134; i <= 0x14c; i++) x = (x - rom[i] - 1) & 0xff;
  rom[0x14d] = x;
  return Buffer.from(rom);
}

test("cart: the battery save goes out as a .sav and comes back in; a wrong size changes nothing; tossing a cart keeps its saves", { skip, timeout: 90000 }, async (t) => {
  const { createHash } = await import("node:crypto");
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 } });
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  const rom = savRom(), id = createHash("sha256").update(rom).digest("hex").slice(0, 24);
  const doc = () => p.evaluate((id) => window.LP.S.refs.cartsave.doc(id).get().then((sn) => {
    if (!sn.exists) return null;
    const d = sn.data(), bin = d.sram ? atob(d.sram) : "";
    return { sram: Array.from(bin, (c) => c.charCodeAt(0)), state: !!d.state, stateAt: d.stateAt };
  }), id);
  const toastIs = (re) => p.waitForFunction((src) => { const el = document.getElementById("toast"); return !el.hidden && new RegExp(src).test(el.textContent); }, re.source, { timeout: 10000 });
  let chooserOpened = 0; p.on("filechooser", () => chooserOpened++);
  let downloaded = 0; p.on("download", () => downloaded++);
  const press = (sel) => p.$eval(sel, (el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + 5, clientY: r.top + 5, bubbles: true, pointerType: "touch" }));
  });
  const exp = "#cart-list li.cart-item .cart-acts .btn:nth-child(1)", imp = "#cart-list li.cart-item .cart-imp",
    toss = "#cart-list li.cart-item .cart-acts .btn:nth-child(3)", note = "#cart-list li.cart-item .cart-note";
  const pick = async (buffer) => {
    const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click(imp)]);
    await fc.setFiles({ name: "SAVE.sav", mimeType: "application/octet-stream", buffer });
  };

  await tile(p, "卡带机");
  await p.setInputFiles("#cart-file", { name: "savtest.gb", mimeType: "application/octet-stream", buffer: rom });
  await p.waitForSelector("#cart-list li.cart-item");
  assert.ok(await p.$eval(exp, (b) => b.disabled), "no battery save yet: export is off");
  /* the three actions sit in one row under the cartridge, inside the smallest screen */
  const boxes = await p.$$eval("#cart-list li.cart-item .cart-acts .btn", (bs) => bs.map((b) => b.getBoundingClientRect().toJSON()));
  assert.equal(new Set(boxes.map((b) => Math.round(b.top))).size, 1);
  assert.ok(boxes.every((b) => b.right <= 331 && b.height >= 44));

  /* play: the game writes its RAM, eject keeps it; a quick save too */
  await p.click("#cart-list .acts .btn");
  await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
  await p.waitForTimeout(500);
  await p.click("#cart-save");
  await p.click("#cart-eject"); await p.click("#cart-eject");
  await p.waitForFunction(() => !document.querySelector("#cart-list li.cart-item .cart-acts .btn").disabled);
  let d = await doc();
  assert.equal(d.sram.length, 8192, "the core's battery file is the 8 KB RAM, no clock after it");
  assert.equal(d.sram[0], 0x5a); assert.equal(d.sram[8191], 0xc3);
  assert.ok(d.state);

  /* export: nothing on the press, the file on the click (release) */
  await press(exp); await p.waitForTimeout(300);
  assert.equal(downloaded, 0);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click(exp)]);
  assert.equal(dl.suggestedFilename(), "SAV_TEST.sav");
  const { readFile: rf } = await import("node:fs/promises");
  assert.deepEqual(Array.from(await rf(await dl.path())), d.sram);

  /* import: the picker opens on the click, not the press */
  await press(imp); await p.waitForTimeout(300);
  assert.equal(chooserOpened, 0);
  /* a wrong size is refused and changes nothing */
  await pick(Buffer.alloc(100, 1));
  await toastIs(/这个存档和卡带对不上/);
  assert.equal(await p.textContent(imp), "导入存档");
  assert.deepEqual(await doc(), d);
  /* size + 48 (a clock footer): asks first, then takes the first 8 KB and empties the quick save */
  const withClock = Buffer.alloc(8192 + 48, 0xee); withClock.fill(0x11, 0, 8192); withClock[0] = 0x22;
  await pick(withClock);
  await p.waitForFunction((sel) => document.querySelector(sel).textContent === "确认导入", imp);
  assert.match(await p.textContent(note), /即时存档也会清空/);
  assert.deepEqual(await doc(), d, "nothing changes before the second tap");
  await p.click(imp);
  await toastIs(/存档换好了/);
  d = await doc();
  assert.equal(d.sram.length, 8192); assert.equal(d.sram[0], 0x22); assert.equal(d.sram[8191], 0x11);
  assert.equal(d.state, false); assert.equal(d.stateAt, undefined);
  /* the exact size */
  const plain = Buffer.alloc(8192, 0x33);
  await pick(plain);
  await p.waitForFunction((sel) => document.querySelector(sel).textContent === "确认导入", imp);
  await p.click(imp);
  await toastIs(/存档换好了/);
  await p.waitForFunction((id) => window.LP.S.refs.cartsave.doc(id).get().then((sn) => atob(sn.data().sram).charCodeAt(0) === 0x33), id);
  assert.ok(chooserOpened >= 3);

  /* toss: the confirmation says the saves stay; they do, and the same ROM finds them again */
  await p.click(toss);
  assert.equal(await p.textContent(toss), "确认扔掉");
  assert.equal(await p.textContent(note), "存档会留着，重新导入这张卡带就能接着玩。");
  await p.click(toss);
  await p.waitForSelector("#cart-list li.empty");
  assert.equal((await doc()).sram[0], 0x33, "cartsave stays");
  await p.setInputFiles("#cart-file", { name: "savtest.gb", mimeType: "application/octet-stream", buffer: rom });
  await p.waitForSelector("#cart-list li.cart-item");
  assert.equal(await p.$eval(exp, (b) => b.disabled), false, "the save is found by the ROM's hash");
  const [dl2] = await Promise.all([p.waitForEvent("download"), p.click(exp)]);
  assert.deepEqual(Array.from(await rf(await dl2.path())), Array.from(plain));
  assert.deepEqual(notBlocked(errors), []);
});

/* emulator_delete frees the ROM copy itself; the player freed it a second time, and the next start could find another buffer
   (the save being loaded) written over its ROM: a blank screen with the sound on, until a reload */
test("cart: the ROM in the emulator stays whole across eject, play again and a .sav import", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  /* 1 MB, MBC5 + 32 KB RAM + battery: switches the RAM on, adds one to its first byte, loops; the rest is a known pattern */
  const SZ = 0x100000, rom = new Uint8Array(SZ);
  for (let i = 0x200; i < SZ; i++) rom[i] = (i * 7) & 0xff;
  rom.set([0x00, 0xc3, 0x50, 0x01], 0x100);
  rom.set([0x3e, 0x0a, 0xea, 0x00, 0x00, 0x3e, 0x00, 0xea, 0x00, 0x40, 0xfa, 0x00, 0xa0, 0x3c, 0xea, 0x00, 0xa0, 0x18, 0xfe], 0x150);
  rom.set(Buffer.from("PATTERN"), 0x134); rom[0x147] = 0x1b; rom[0x148] = 0x05; rom[0x149] = 0x03;
  let x = 0; for (let i = 0x134; i <= 0x14c; i++) x = (x - rom[i] - 1) & 0xff;
  rom[0x14d] = x;
  await tile(p, "卡带机");
  await p.setInputFiles("#cart-file", { name: "pattern.gb", mimeType: "application/octet-stream", buffer: Buffer.from(rom) });
  await p.waitForSelector("#cart-list li.cart-item");
  const playAndCheck = async (when) => {
    await p.click("#cart-list .acts .btn");
    await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
    await p.waitForTimeout(300);
    const bad = await p.evaluate((n) => {
      const G = window.LOPDA_DEBUG.GB, h = new Uint8Array(G.mod.HEAP8.buffer, G.rom, n);
      let bad = 0; for (let i = 0x200; i < n; i++) if (h[i] !== ((i * 7) & 0xff)) bad++;
      return bad;
    }, SZ);
    assert.equal(bad, 0, "ROM bytes changed " + when);
    await p.click("#cart-eject"); await p.click("#cart-eject");
    await p.waitForSelector("#cart-lib:not([hidden])");
  };
  await playAndCheck("on the first start");
  await playAndCheck("after an eject");
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#cart-list .cart-imp")]);
  await fc.setFiles({ name: "PATTERN.sav", mimeType: "application/octet-stream", buffer: Buffer.alloc(32768, 7) });
  await p.waitForFunction(() => document.querySelector("#cart-list .cart-imp").textContent === "确认导入");
  await p.click("#cart-list .cart-imp");
  await playAndCheck("after a .sav import");
  await playAndCheck("after another eject");
  assert.deepEqual(notBlocked(errors), []);
});

test("cart: the speed knob runs the game from 0.5x to 1.5x in tenths and starts every cart at 1.0x", { skip, timeout: 90000 }, async (t) => {
  /* an iPhone SE page: the knob sits under the game screen, and screen, knob and pad all fit without scrolling */
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 375, height: 667 } });
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.goto(base + "/runtime/?debug", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.LP && window.LP.S.db);
  await tile(p, "卡带机");
  await p.setInputFiles("#cart-file", { name: "loop.gb", mimeType: "application/octet-stream", buffer: loopRom() });
  await p.waitForSelector("#cart-list .btn:not(.ghost)");
  await p.click("#cart-list .btn:not(.ghost)");
  await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
  const knob = () => p.evaluate(() => ({ rate: document.getElementById("cart-rate").textContent,
    slower: document.getElementById("cart-slower").disabled, faster: document.getElementById("cart-faster").disabled }));
  assert.deepEqual(await knob(), { rate: "1.0\u00d7", slower: false, faster: false });
  const fits = await p.evaluate(() => {
    const box = document.getElementById("cart-play").getBoundingClientRect(), r = (id) => document.getElementById(id).getBoundingClientRect();
    const cv = r("cart-cv"), k = r("cart-speed");
    return { inside: cv.top >= box.top && k.bottom <= box.bottom + 0.5, under: k.top >= cv.bottom, screen: cv.width >= 160,
      scrolls: document.getElementById("v-cart").scrollHeight > document.getElementById("v-cart").clientHeight };
  });
  assert.deepEqual(fits, { inside: true, under: true, screen: true, scrolls: false });
  /* how fast the game runs against the clock on the wall, over about a second */
  const pace = () => p.evaluate(() => new Promise((res) => {
    const GB = window.LOPDA_DEBUG.GB, m = GB.mod, t0 = m._emulator_get_ticks_f64(GB.e), w0 = performance.now();
    setTimeout(() => res((m._emulator_get_ticks_f64(GB.e) - t0) / 4194304 / ((performance.now() - w0) / 1000)), 1200);
  }));
  const one = await pace();
  for (let i = 0; i < 6; i++) await p.click("#cart-faster", { force: true });
  assert.deepEqual(await knob(), { rate: "1.5\u00d7", slower: false, faster: true }, "the knob stops at 1.5x");
  const fast = await pace();
  assert.ok(Math.abs(fast / one - 1.5) < 0.2, "1.5x runs half as fast again: " + one.toFixed(2) + " -> " + fast.toFixed(2));
  /* the number puts it back to 1.0x */
  await p.click("#cart-rate");
  assert.equal((await knob()).rate, "1.0\u00d7");
  for (let i = 0; i < 6; i++) await p.click("#cart-slower", { force: true });
  assert.deepEqual(await knob(), { rate: "0.5\u00d7", slower: true, faster: false }, "the knob stops at 0.5x");
  const slow = await pace();
  assert.ok(Math.abs(slow / one - 0.5) < 0.1, "0.5x runs at half speed: " + one.toFixed(2) + " -> " + slow.toFixed(2));
  /* nothing is kept: the next start is 1.0x again, after eject and after HOME */
  await p.click("#cart-eject");
  /* the first tap only asks (issue #299): the game keeps running */
  assert.equal(await p.textContent("#cart-eject"), (await p.evaluate(() => document.documentElement.lang)).startsWith("zh") ? "确认退卡" : "Eject?");
  assert.equal(await p.isVisible("#cart-play"), true, "one tap on 退卡 does not end the game");
  await p.click("#cart-eject");
  await p.click("#cart-list .btn:not(.ghost)");
  await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
  assert.equal((await knob()).rate, "1.0\u00d7");
  await p.click("#cart-faster");
  await p.click("#home-key");
  await tile(p, "卡带机");
  await p.click("#cart-list .btn:not(.ghost)");
  await p.waitForSelector("#cart-play:not([hidden])", { timeout: 10000 });
  assert.equal((await knob()).rate, "1.0\u00d7");
  assert.deepEqual(notBlocked(errors), []);
});

/* ---------------- whole-device backup and restore (Settings) ---------------- */

/* both databases read straight from IndexedDB, Blobs and typed arrays as their bytes in hex: what "byte for byte" compares */
/* the open counts (data/users/local/usage, the pet's adult form) grow every time the test opens a program between two
   dumps; they are backed up and restored like any document, but not compared byte for byte */
const noUsage = (d) => ({ ...d, docs: Object.fromEntries(Object.entries(d.docs).filter(([k]) => k !== "data/users/local/usage")) });
const dumpRaw = (p) => p.evaluate(async () => {
  const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
  const all = (name, store) => new Promise((res, rej) => {
    const r = indexedDB.open(name); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const s = r.result.transaction(store).objectStore(store), k = s.getAllKeys(), v = s.getAll();
      v.onsuccess = () => { r.result.close(); res(k.result.map((key, i) => [key, v.result[i]])); }; v.onerror = () => rej(v.error); };
  });
  const canon = async (v) => {
    const t = Object.prototype.toString.call(v);
    if (t === "[object Blob]" || t === "[object File]") return { blob: v.type, name: v.name, hex: hex(new Uint8Array(await v.arrayBuffer())) };
    if (ArrayBuffer.isView(v)) return { view: t, hex: hex(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (Array.isArray(v)) return Promise.all(v.map(canon));
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = await canon(v[k]); return o; }
    return v;
  };
  const docs = await all("lopda", "docs"), files = await all("lopda-files", "files");
  return { docs: Object.fromEntries(docs.map(([k, v]) => [k, v.data])), files: Object.fromEntries(await Promise.all(files.map(async ([k, v]) => [k, await canon(v)]))) };
});
/* zip.js on Node's side, to look inside a backup */
const zipReader = () => {
  const neg = runScript("runtime/negative.js", { TextEncoder, TextDecoder }).LopdaNegative;
  return runScript("runtime/zip.js", { TextEncoder, TextDecoder, LopdaNegative: neg }).LopdaZip;
};
const wipeRaw = (p) => p.evaluate(() => Promise.all([["lopda", "docs"], ["lopda-files", "files"]].map(([name, store]) => new Promise((res, rej) => {
  const r = indexedDB.open(name); r.onerror = () => rej(r.error);
  r.onsuccess = () => { const tx = r.result.transaction(store, "readwrite"); tx.objectStore(store).clear(); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
}))));

/* a page with a mouse (on a desktop the backup downloads) and the downloads kept */
async function backupPage(t) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true, locale: "zh-CN" });
  t.after(() => p.close());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.route(/jsdelivr/, (r) => r.abort());
  const boot = async (how = "goto") => {
    if (how === "goto") await p.goto(base + "/runtime/", { waitUntil: "networkidle" });
    await p.waitForFunction(() => window.LP && window.LP.S.db && document.querySelectorAll("#home .app:not(.builtin)").length >= 2, null, { timeout: 15000 });
    await p.waitForTimeout(600);   /* let the programs' first reads and writes settle */
  };
  const settings = async () => { await p.click("#home-key"); await tile(p, "设置"); await p.waitForSelector("#v-settings:not([hidden])"); await p.click("#set-backup-open"); await p.waitForSelector("#v-set-backup:not([hidden])"); };
  const msg = () => p.textContent("#set-backup-msg");
  const backup = async () => {
    await p.click("#set-backup-go");
    await p.waitForFunction(() => /^备份全部数据，约 .+。$/.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#set-backup-btns .btn:not(.ghost)")]);
    await p.waitForSelector("#set-backup-box", { state: "hidden" });
    return { name: dl.suggestedFilename(), bytes: await readFile(await dl.path()) };
  };
  const pick = async (buffer) => {
    const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#set-restore-go")]);
    await fc.setFiles({ name: "lopda-backup.zip", mimeType: "application/zip", buffer });
  };
  return { p, errors, boot, settings, msg, backup, pick };
}

/* data made by several programs: a note, an anniversary, a roll with a latent, a word in the word book, an app's PAD.save,
   a cartridge with a save; and things the programs only read (a sensor grant, the volume) */
async function makeData(p, tag) {
  const { createHash } = await import("node:crypto");
  const rom = savRom(), id = createHash("sha256").update(rom).digest("hex").slice(0, 24);
  await p.evaluate((tag) => LP.notes.append("备份 " + tag, "这一篇要回来。"), tag);
  await p.evaluate(async ({ tag, id }) => {
    const db = LP.S.db, now = new Date();
    LP.dict.toggleWord("serendipity");
    await db.doc("data/users/local/calendar/days/bk" + tag).set({ name: "纪念 " + tag, month: now.getMonth() + 1, day: now.getDate(), lunar: false, leap: false });
    const c = new OffscreenCanvas(80, 70), x = c.getContext("2d"); x.fillStyle = "#c84"; x.fillRect(0, 0, 80, 70);
    await window.LopdaPlatform.files.put("roll/rbk" + tag + "/01.jpg", await c.convertToBlob({ type: "image/jpeg" }));
    await LP.put(LP.S.refs.rolls.doc("rbk" + tag), { id: "rbk" + tag, no: 1, stock: "sunny", seed: 7, size: 1, res: 1, loaded: 1, out: 2, name: "卷 " + tag, bytes: 100,
      frames: [{ n: 1, px: "2".repeat(128 * 112), taken: 3, dated: false, exposure: 0, contrast: 0 }] });
    await LP.put(LP.S.refs.cartsave.doc(id), { sram: btoa("\x5a".repeat(64)) });
    /* anything else in the files database: a structured value with a typed array, as an imported dictionary's index */
    await window.LopdaPlatform.files.put("probe/" + tag, { words: ["a", "b"], off: new Uint32Array([1, 2]), at: new Date(5) });
    await db.doc("data/users/local/sensors").set({ apps: { probe: { motion: true } } });
  }, { tag, id });
  /* the cartridge, through the cartridge player; then an app that keeps a value with PAD.save */
  await p.click("#home-key"); await tile(p, "卡带机");
  await p.setInputFiles("#cart-file", { name: "savtest.gb", mimeType: "application/octet-stream", buffer: rom });
  await p.waitForSelector("#cart-list li.cart-item");
  await p.click("#home-key");
  await runInRuntime(p, "probe", `<!doctype html><html><body><script>PAD.save("k", ${JSON.stringify("值 " + tag)});</script></body></html>`);
  await p.waitForFunction(() => window.LP.S.refs.kv.doc("probe").get().then((s) => s.exists), null, { timeout: 5000 });
  await p.click("#home-key");
  return { id };
}

test("backup: Settings saves every document and file; after a wipe, restore brings each back byte for byte and the programs show it", { skip, timeout: 120000 }, async (t) => {
  const { p, errors, boot, settings, msg, backup, pick } = await backupPage(t);
  await boot();
  await makeData(p, "1");
  /* start once with the data, so what a start writes once (the calendar's daily hint) is in the backup already */
  await p.waitForTimeout(800);
  await p.reload({ waitUntil: "networkidle" }); await boot("reload");
  await settings();
  assert.match(await p.textContent("#set-backup-last"), /还没有备份过/);
  const file = await backup();
  assert.match(file.name, /^lopda-backup-\d{8}\.zip$/);
  assert.match(await p.textContent("#set-backup-last"), /^上次备份：今天$/);
  const before = await dumpRaw(p);
  assert.equal(before.docs["data/users/local/backup-meta"].last > 0, true);
  assert.ok(Object.keys(before.files).some((k) => k.startsWith("roll/rbk1/")));
  /* the zip: stored entries, the manifest, the documents */
  const { inflateRawSync } = await import("node:zlib");
  const Z = zipReader();
  const list = Z.list(new Uint8Array(file.bytes));
  assert.deepEqual([...list.slice(0, 2).map((e) => e.name)], ["manifest.json", "docs.json"]);
  const manifest = JSON.parse(new TextDecoder().decode(await Z.read(new Uint8Array(file.bytes), list[0], (u) => new Uint8Array(inflateRawSync(u)))));
  assert.equal(manifest.format, 1);
  assert.equal(manifest.runtime, await p.evaluate(() => LP.RUNTIME_VERSION));
  assert.equal(manifest.docs, Object.keys(before.docs).length);
  assert.deepEqual(manifest.files.map((f) => f.key).sort(), Object.keys(before.files).sort());

  /* wipe both databases, start again: the handheld is new */
  await wipeRaw(p);
  await p.reload({ waitUntil: "networkidle" }); await boot("reload");
  await settings();
  assert.match(await p.textContent("#set-backup-last"), /还没有备份过/);
  await pick(file.bytes);
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  assert.match(await msg(), new RegExp(`${manifest.docs} 份文档、${manifest.files.length} 个文件`));
  assert.deepEqual(await p.$$eval("#set-backup-btns .btn", (bs) => bs.map((b) => b.textContent)), ["恢复", "先备份现在的数据", "取消"]);
  await p.click("#set-backup-btns .btn:not(.ghost)");
  assert.match(await msg(), /现在的数据会全部被替换/);
  await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.click("#set-backup-btns .btn:not(.ghost)")]);
  await boot("reload");
  const after = await dumpRaw(p);
  assert.deepEqual(after.files, before.files);
  assert.deepEqual(noUsage(after).docs, noUsage(before).docs);
  /* the programs start from the restored data */
  assert.equal(await p.evaluate(() => LP.dict.inBook("serendipity")), true);
  await tile(p, "记事本");
  await p.waitForFunction(() => /备份 1/.test(document.getElementById("v-notes").textContent), null, { timeout: 5000 });
  await p.click("#home-key"); await tile(p, "万年历"); await p.click("#cal-list-btn");
  await p.waitForFunction(() => /纪念 1/.test(document.getElementById("v-cal").textContent), null, { timeout: 5000 });
  await p.click("#home-key"); await tile(p, "冲洗店");
  await p.waitForFunction(() => /卷 1/.test(document.getElementById("dk-list").textContent), null, { timeout: 5000 });
  await p.click("#home-key"); await tile(p, "卡带机");
  await p.waitForSelector("#cart-list li.cart-item");
  assert.equal(await p.$eval("#cart-list li.cart-item .cart-acts .btn:nth-child(1)", (b) => b.disabled), false, "the cartridge's save is there");
  await p.click("#home-key");
  assert.deepEqual(await p.evaluate(() => LP.S.refs.kv.doc("probe").get().then((s) => s.data().kv)), { k: "值 1" }, "the app's PAD.save data");
  assert.equal(await p.evaluate(() => LP.sensorGrants.list().map((g) => g.id).join()), "probe");
  await settings();
  assert.match(await p.textContent("#set-backup-last"), /^上次备份：今天$/, "the restored handheld knows when its data was saved");
  assert.deepEqual(notBlocked(errors), []);
});

test("backup: imported files stay out unless switched on, come back with it, and a restore only adds them", { skip, timeout: 120000 }, async (t) => {
  const { p, errors, boot, settings, msg, backup, pick } = await backupPage(t);
  const Z = zipReader();
  await boot();
  const bytes = Array.from({ length: 300 * 1024 }, (_, i) => (i * 7 + (i >> 8)) & 255);
  await p.evaluate((b) => LopdaPlatform.imports.put("probe/deck/1", new Blob([new Uint8Array(b)], { type: "audio/ogg" })), bytes);
  const manifestOf = (file) => { const u8 = new Uint8Array(file.bytes), l = Z.list(u8); return Z.read(u8, l.find((e) => e.name === "manifest.json")).then((b) => JSON.parse(new TextDecoder().decode(b))); };
  const impKeys = () => p.evaluate(() => LopdaPlatform.imports.keys());
  await settings();
  await p.waitForSelector("#set-imp-row:not([hidden])");
  assert.equal(await p.textContent("#set-imp"), "关", "off by default");
  assert.match(await p.textContent("#set-imp-note"), /共 300 KB，能重新导入，所以不进备份/);
  /* off: the backup says what it leaves out, and has no imports */
  await p.click("#set-backup-go");
  await p.waitForFunction(() => /^备份全部数据/.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  assert.match(await p.textContent("#set-backup-warn"), /不含导入的文件（300 KB）/);
  await p.click("#set-backup-btns .btn.ghost");
  const without = await backup();
  assert.equal("imports" in await manifestOf(without), false);
  assert.ok(Z.list(new Uint8Array(without.bytes)).every((e) => !e.name.startsWith("imports/")));
  /* on: kept across starts, and the backup carries them */
  await p.click("#set-imp");
  assert.equal(await p.textContent("#set-imp"), "开");
  await p.waitForFunction(() => LP.S.db.doc("data/users/local/backup-meta").get().then((s) => s.exists && s.data().imports === true), null, { timeout: 5000 });
  await p.reload({ waitUntil: "networkidle" }); await boot("reload");
  await settings();
  await p.waitForFunction(() => document.getElementById("set-imp").textContent === "开", null, { timeout: 5000 });
  const withImp = await backup();
  const m = await manifestOf(withImp);
  assert.deepEqual(m.imports.map((f) => [f.key, f.mime, f.size]), [["probe/deck/1", "audio/ogg", bytes.length]]);
  /* everything gone (the imports database too): the backup with them brings the file back byte for byte */
  await wipeRaw(p);
  await p.evaluate(() => LopdaPlatform.imports.delPrefix("probe/"));
  await p.reload({ waitUntil: "networkidle" }); await boot("reload");
  await settings();
  await pick(withImp.bytes);
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  assert.match(await msg(), /另有 1 个导入的文件。$/);
  await p.click("#set-backup-btns .btn:not(.ghost)");
  await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.click("#set-backup-btns .btn:not(.ghost)")]);
  await boot("reload");
  assert.deepEqual(await impKeys(), ["probe/deck/1"]);
  assert.deepEqual(await p.evaluate(async () => Array.from(new Uint8Array(await (await LopdaPlatform.imports.get("probe/deck/1")).arrayBuffer()))), bytes);
  /* the backup without them: what this phone has stays */
  await settings();
  await pick(without.bytes);
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  await p.click("#set-backup-btns .btn:not(.ghost)");
  await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.click("#set-backup-btns .btn:not(.ghost)")]);
  await boot("reload");
  assert.deepEqual(await impKeys(), ["probe/deck/1"], "a restore never takes imported files away");
  assert.deepEqual(notBlocked(errors), []);
});

test("backup: a damaged, foreign or newer backup is refused and nothing changes; a write failing halfway puts the old data back", { skip, timeout: 120000 }, async (t) => {
  const { p, errors, boot, settings, msg, backup, pick } = await backupPage(t);
  await boot();
  await makeData(p, "1");
  await p.waitForTimeout(800);
  await settings();
  const file = await backup();
  /* the handheld moves on after the backup: what is on it now must survive every failed restore */
  await makeData(p, "2");
  await p.evaluate(() => LP.notes.append("只在现在", "备份里没有这一篇。"));
  await p.waitForTimeout(800);
  await settings();
  const now = await dumpRaw(p);
  assert.ok(Object.keys(now.files).some((k) => k.startsWith("roll/rbk2/")));
  const refused = async (buffer, re) => {
    await pick(buffer);
    await p.waitForFunction((src) => new RegExp(src).test(document.getElementById("set-backup-msg").textContent), re.source, { timeout: 20000 });
    assert.deepEqual(await p.$$eval("#set-backup-btns .btn", (bs) => bs.map((b) => b.textContent)), ["好"]);
    await p.click("#set-backup-btns .btn");
    await p.waitForSelector("#set-backup-box", { state: "hidden" });
    assert.deepEqual(noUsage(await dumpRaw(p)), noUsage(now));
  };
  const Z = zipReader(), u8 = new Uint8Array(file.bytes), list = Z.list(u8);
  /* one byte of a stored file changed */
  const bad = Buffer.from(file.bytes), f0 = list.find((e) => e.name === "files/0");
  bad[f0.offset + 30 + "files/0".length] ^= 0xff;
  await refused(bad, /^这个备份文件不完整或已损坏$/);
  /* cut short, and not a zip at all */
  await refused(Buffer.from(file.bytes).subarray(0, file.bytes.length >> 1), /^这个备份文件不完整或已损坏$/);
  await refused(Buffer.from("hello, this is not a backup"), /^这个备份文件不完整或已损坏$/);
  /* a listed file missing; a newer format (the zip itself is sound in both) */
  const entries = await Promise.all(list.map(async (e) => ({ name: e.name, data: new Uint8Array(await Z.read(u8, e)) })));
  await refused(Buffer.from(Z.write(entries.filter((e) => e.name !== "files/0"))), /^这个备份文件不完整或已损坏$/);
  const m = JSON.parse(new TextDecoder().decode(entries[0].data)); m.format = 2;
  await refused(Buffer.from(Z.write([{ name: "manifest.json", data: JSON.stringify(m) }].concat(entries.slice(1)))), /^这个备份来自更新的版本/);

  /* 先备份现在的数据: saves the current data, then comes back to the same question */
  await pick(file.bytes);
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  await p.click("#set-backup-btns .btn:nth-child(2)");
  await p.waitForFunction(() => /^备份全部数据，约 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#set-backup-btns .btn:not(.ghost)")]);
  assert.match(dl.suggestedFilename(), /^lopda-backup-\d{8}\.zip$/);
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  const current = await dumpRaw(p);   /* backup-meta now says today */

  /* the files database refuses a write: the documents were already replaced, so all of it is written back */
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put; let n = 0; window.__arm = true;
    IDBObjectStore.prototype.put = function (...a) {
      if (window.__arm && this.name === "files" && ++n === 1) { window.__arm = false; throw new DOMException("stubbed failure", "UnknownError"); }
      return put.apply(this, a);
    };
  });
  await p.click("#set-backup-btns .btn:not(.ghost)");
  await p.click("#set-backup-btns .btn:not(.ghost)");
  await p.waitForFunction(() => /^恢复失败，什么都没有改。$/.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  assert.equal(await p.evaluate(() => window.__arm), false, "the stub did fire");
  assert.deepEqual(noUsage(await dumpRaw(p)), noUsage(current));
  assert.deepEqual(notBlocked(errors).filter((e) => !/restore failed|stubbed failure/.test(e)), []);
});

/* ---------- PAD.notes.append and PAD.say (decisions.md section 25) ----------
   A small test app with "notes" records every answer. speechSynthesis is a stub: speak() records the utterance and starts it,
   __end() finishes it, cancel() interrupts it. The voices are an iPhone's: Cantonese before Mandarin. */
const NOTES_APP = readFileSync(join(ROOT, "tests/fixtures/notes-app/index.html"), "utf8");
const speechInit = () => {
  window.__said = [];
  let cur = null;
  const voices = [{ name: "Sin-ji", lang: "zh-HK" }, { name: "Tingting", lang: "zh-CN" }, { name: "Samantha", lang: "en-US" }, { name: "Kyoko", lang: "ja-JP" }];
  const synth = {
    getVoices: () => voices, addEventListener() {},
    speak(u) { window.__said.push({ text: u.text, voice: u.voice.name, lang: u.lang, volume: u.volume }); cur = u; setTimeout(() => u.onstart && u.onstart(), 0); },
    cancel() { const u = cur; cur = null; window.__said.push("cancel"); if (u && u.onerror) u.onerror({ error: "interrupted" }); },
  };
  window.__end = () => { const u = cur; cur = null; if (u) u.onend(); };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
};
const runNotesApp = async (p, perms = ["notes"]) => {
  await p.evaluate(([html, perms]) => {
    const a = { id: "notes-app", name: "记事测试", glyph: "记", version: "1.0.0", spec: "lopda/1", buttons: true, permissions: perms, html };
    /* stored like an installed app, so the notes list finds its name after HOME reads the apps again */
    const { html: _, ...meta } = a;
    window.LP.S.refs.apps.doc(a.id).set(meta);
    window.LP.upsert("apps", a); window.LP.runApp(a);
  }, [NOTES_APP, perms]);
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.note).catch(() => false); }, "the test app");
  return f;
};
const appNotes = (n) => n.docs().then((d) => d.filter((x) => x.src === "app:notes-app"));

test("notes: an app's append shows the runtime's dialog; A writes its own note, a second append adds to it, B refuses; the player's note with that title is never touched", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t, { init: speechInit });
  const p = n.p;
  await p.evaluate(() => LP.S.refs.notes.doc("mine").set({ body: "战绩\n\n我自己的", updated: Date.now() - 9000 }));
  const f = await runNotesApp(p);
  f.evaluate(() => { note("战绩", "第一局 120\n2\n3\n4\n5\n6\n7\n8"); });
  await p.waitForSelector("#file-ask .box");
  assert.equal(await p.textContent("#file-ask p"), "「记事测试」要写进记事本「战绩」：");
  assert.equal(await p.textContent("#file-quote"), "第一局 120\n2\n3\n4\n5\n6…", "the first 6 lines");
  assert.equal(await p.textContent("#file-ok"), "写入");
  assert.equal(await p.textContent("#file-no"), "不写");
  await n.key("a");
  await until(p, async () => (await R(f)).notes.length === 1, "the answer");
  assert.deepEqual((await R(f)).notes, ["saved"]);
  let mine = await appNotes(n);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].body, "战绩\n\n第一局 120\n2\n3\n4\n5\n6\n7\n8");
  /* the second goes into the same note, here by a tap */
  f.evaluate(() => { note("战绩", "第二局 130"); });
  await p.waitForSelector("#file-ask .box");
  await p.click("#file-ok");
  await until(p, async () => (await R(f)).notes.length === 2, "the second answer");
  mine = await appNotes(n);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].body, "战绩\n\n第一局 120\n2\n3\n4\n5\n6\n7\n8\n\n第二局 130");
  /* B refuses and writes nothing */
  f.evaluate(() => { note("战绩", "第三局"); });
  await p.waitForSelector("#file-ask .box");
  await n.key("b");
  await until(p, async () => (await R(f)).notes.length === 3, "the third answer");
  assert.deepEqual((await R(f)).notes, ["saved", "saved", "denied"]);
  assert.doesNotMatch((await appNotes(n))[0].body, /第三局/);
  const user = (await n.docs()).find((d) => d.id === "mine");
  assert.equal(user.body, "战绩\n\n我自己的");
  assert.equal(user.src, undefined);
  /* in notes: the row names the app; 来自 app is a group; it is not a quote */
  await n.open();
  const line = await p.$$eval("#notes-main li", (l) => l.map((x) => x.textContent));
  assert.ok(line.some((x) => /^战绩记事测试 · /.test(x)), line.join(" | "));
  assert.ok(line.some((x) => /^战绩\d\d:\d\d · 我自己的/.test(x)), "the player's note has no app name");
  await n.key("start", "a");
  assert.deepEqual(await n.sheet(), ["*日记0", "摘抄0", "来自 app1"]);
  await n.key("down", "down", "a");
  assert.equal(await p.textContent("#notes-filter"), "来自 app · 1 篇");
  assert.deepEqual(await n.rows(), ["*战绩"]);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: an app's note round-trips through export and import with source: app:<id>; 来自 app holds it again", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  await n.p.evaluate(async () => {
    await LP.S.refs.notes.doc().set({ body: "战绩\n\n120", updated: Date.now() - 1000, created: Date.now() - 2000, src: "app:notes-app" });
    await LP.S.refs.notes.doc().set({ body: "日常\n\n买菜", updated: Date.now() - 1000 });
    await LP.S.refs.notes.doc().set({ body: "《词典》\n\ngreen", updated: Date.now() - 1000, src: "dict" });
  });
  await n.open();
  await n.key("start");
  const [dl] = await Promise.all([n.p.waitForEvent("download"), n.key("down", "down", "a")]);
  const file = join(tempDir(t), "notes.zip");
  await dl.saveAs(file);
  await n.key("b");
  const text = (await readFile(file)).toString("utf8");
  assert.match(text, /\nsource: app:notes-app\n---\n战绩\n\n120/);
  assert.equal(text.match(/source:/g).length, 1, "only the app's note has a source");
  /* delete everything, import: the app's note is the app's again, the quote a quote by its title */
  for (let i = 0; i < 3; i++) {
    await n.p.click("#notes-list li:nth-child(1) button");
    await n.key("start", "down", "down", "a");
    await n.p.waitForTimeout(150);
  }
  await n.p.setInputFiles("#notes-file", file);
  await n.p.waitForFunction(() => /导入 3 篇/.test(document.getElementById("toast").textContent));
  const live = (await n.docs()).filter((d) => !d.deleted);
  assert.equal(live.find((d) => d.body.startsWith("战绩")).src, "app:notes-app");
  assert.equal(live.find((d) => d.body.startsWith("日常")).src, undefined);
  assert.equal(live.find((d) => d.body.startsWith("《词典》")).src, undefined);
  await n.key("start", "a");
  assert.deepEqual(await n.sheet(), ["*日记0", "摘抄1", "来自 app1"]);
  assert.deepEqual(notBlocked(n.errors), []);
});

test("notes: an app is denied without the permission, past the limits, and while its dialog is open; no dialog for those", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  const p = n.p;
  let f = await runNotesApp(p, []);
  assert.equal(await f.evaluate(() => note("t", "x")), "denied");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  f = await runNotesApp(p);
  assert.equal(await f.evaluate(() => note("字".repeat(65), "x")), "denied");
  assert.equal(await f.evaluate(() => note("t", "a".repeat(4097))), "denied");
  assert.equal(await f.evaluate(() => note("a\nb", "x")), "denied");
  assert.equal(await f.evaluate(() => note("t", "")), "denied");
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  /* 64 characters and 4 KB exactly are fine: the dialog opens */
  f.evaluate(() => { note("字".repeat(64), "a".repeat(4096)); });
  await p.waitForSelector("#file-ask .box");
  /* one dialog per app: a second call while it is open is denied at once, and the first still waits */
  assert.equal(await f.evaluate(() => note("t", "again")), "denied");
  assert.equal(await p.locator("#file-ask .box").count(), 1);
  await n.key("b");
  await until(p, async () => (await R(f)).notes.length === 6, "every answer");
  assert.deepEqual((await R(f)).notes, ["denied", "denied", "denied", "denied", "denied", "denied"]);
  assert.deepEqual(await appNotes(n), []);
  /* HOME with the dialog open: closed, nothing written */
  f = await runNotesApp(p);
  f.evaluate(() => { note("t", "x"); });
  await p.waitForSelector("#file-ask .box");
  await p.click("#home-key");
  await p.waitForTimeout(500);
  assert.equal(await p.locator("#file-ask .box").count(), 0);
  assert.deepEqual(await appNotes(n), []);
});

test("notes: the dialog fits 331 x 359 with a long title and text", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t);
  const p = n.p;
  const f = await runNotesApp(p);
  f.evaluate(() => { note("一个很长很长的标题".repeat(7).slice(0, 64), Array.from({ length: 12 }, (_, i) => "第" + i + "行 " + "很长的文字".repeat(12)).join("\n")); });
  await p.waitForSelector("#file-ask .box");
  /* the smallest screen, sized as the calendar's test sizes it */
  await p.setViewportSize({ width: 375, height: 844 });
  const r = await p.evaluate(() => {
    const screen = document.getElementById("screen"), status = screen.querySelector(".status");
    screen.style.flex = "none";
    screen.style.height = (359 + 12 + status.getBoundingClientRect().height) + "px";
    const v = document.getElementById("v-run").getBoundingClientRect(), s = screen.getBoundingClientRect();
    const b = document.querySelector("#file-ask .box").getBoundingClientRect(), ok = document.getElementById("file-ok").getBoundingClientRect();
    return { view: [Math.round(v.width), Math.round(v.height)], inside: b.top >= s.top - 0.5 && b.bottom <= s.bottom + 0.5 && b.left >= s.left - 0.5 && b.right <= s.right + 0.5, ok: ok.height, box: [b.top - s.top, s.bottom - b.bottom] };
  });
  assert.deepEqual(r.view, [331, 359]);
  assert.ok(r.inside, "the dialog is inside the screen: " + r.box);
  assert.ok(r.ok >= 43.5);
});

test("say: the zh voice is Mandarin, en is en; the volume follows the handheld step (2 of 4: 0.25 / 0.6), 0 is unavailable; once a second; a new call stops the old; HOME stops it", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t, { init: speechInit });
  const p = n.p;
  const f = await runNotesApp(p);
  const said = () => p.evaluate(() => window.__said);
  const r1 = f.evaluate(() => say("你好"));
  await until(p, async () => (await said()).length > 0, "speech");
  await p.evaluate(() => window.__end());
  assert.equal(await r1, "done");
  assert.deepEqual((await said()).filter((x) => x !== "cancel"), [{ text: "你好", voice: "Tingting", lang: "zh-CN", volume: 0.25 / 0.6 }]);
  /* within the same second: unavailable, nothing said */
  assert.equal(await f.evaluate(() => say("again")), "unavailable");
  await p.clock.fastForward(1000);
  const r2 = f.evaluate(() => say("hello", { lang: "en" }));
  await until(p, async () => (await said()).some((x) => x.voice === "Samantha"), "the English voice");
  await p.clock.fastForward(1000);
  const r3 = f.evaluate(() => say("next", { lang: "en" }));
  r3.catch(() => {});   /* HOME below takes its frame away before it settles */
  assert.equal(await r2, "stopped", "the new call stopped the old one");
  await until(p, async () => (await said()).some((x) => x.text === "next"), "the next one");
  /* volume 0: silent and unavailable; the one speaking goes on */
  await p.evaluate(() => { LP.SND.vol = 0; });
  await p.clock.fastForward(1000);
  const before = (await said()).length;
  assert.equal(await f.evaluate(() => say("quiet")), "unavailable");
  assert.equal((await said()).length, before);
  assert.equal(await p.evaluate(() => LP.speech.speaking()), true);
  /* HOME stops it */
  await p.evaluate(() => { LP.SND.vol = 2; });
  await p.click("#home-key");
  assert.equal(await p.evaluate(() => LP.speech.speaking()), false);
  assert.equal((await said()).at(-1), "cancel");
  assert.deepEqual(notBlocked(n.errors), []);
});

test("say: the page going hidden stops it; dev.html logs notes and says, and answers as its select says", { skip, timeout: 60000 }, async (t) => {
  const n = await notesPage(t, { init: speechInit });
  const f = await runNotesApp(n.p);
  const r = f.evaluate(() => say("hidden"));
  await until(n.p, async () => (await n.p.evaluate(() => window.__said.length)) > 0, "speech");
  await n.p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  assert.equal(await r, "stopped");
  /* dev.html */
  const { p, errors } = await page(t);
  await p.addInitScript(speechInit);
  await p.goto(`${base}/sdk/dev.html?app=tests/fixtures/notes-app`, { waitUntil: "load" });
  let d;
  await until(p, async () => { d = p.frames().find((x) => x !== p.mainFrame()); return d && await d.evaluate(() => !!window.note).catch(() => false); }, "the app");
  assert.equal(await d.evaluate(() => note("战绩", "第一局 120")), "saved");
  assert.match(await p.textContent("#log"), /notes\.append dialog: 「记事测试」要写进记事本「战绩」：\n第一局 120\n  -> saved/);
  await p.selectOption("#notesans", "denied");
  assert.equal(await d.evaluate(() => note("战绩", "x")), "denied");
  assert.equal(await d.evaluate(() => note("战绩", "a".repeat(5000))), "denied");
  assert.match(await p.textContent("#log"), /ERROR PAD\.notes\.append: the text is at most 4 KB/);
  const s = d.evaluate(() => say("hello", { lang: "en" }));
  await until(p, async () => (await p.evaluate(() => window.__said.length)) > 0, "speech in dev.html");
  await p.evaluate(() => window.__end());
  assert.equal(await s, "done");
  assert.match(await p.textContent("#log"), /say \(en\): hello/);
  assert.deepEqual(errors, []);
});

const ppKanaTitleItem = async (p, index) => {
  for (let i = 0; i < 3; i++) await p.locator('#pad [data-b="up"]').click();
  for (let i = 0; i < index; i++) await p.locator('#pad [data-b="down"]').click();
  await p.locator('#pad [data-b="a"]').click();
};

test("kana-cards: browse both kana scripts, read Japanese aloud when supported, and start a lesson", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.addInitScript(speechInit);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD && !!PAD.say).catch(() => false); }, "kana app");
  await f.waitForFunction(() => document.documentElement.lang === "en", null, { timeout: 5000 });
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  assert.deepEqual(await f.evaluate(() => [...PAD.say.languages]), ["zh", "en", "ja", "fr"]);
  const insideScreen = async () => f.evaluate(() => {
    const root = document.documentElement;
    const visible = ["header", "main", "#meta", "#home", "#learn", "#card", "#controls", "#status"]
      .map((s) => document.querySelector(s)).filter((el) => getComputedStyle(el).display !== "none");
    return { size: [root.clientWidth, root.clientHeight], inside: visible.every((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= root.clientHeight && r.left >= 0 && r.right <= root.clientWidth;
    }) };
  });
  assert.deepEqual(await insideScreen(), { size: [331, 359], inside: true });
  assert.equal(await f.evaluate(() => document.body.classList.contains("home")), true, "the app opens on its home screen");
  assert.ok((await f.locator("#home canvas").getAttribute("aria-label")).includes("Learn: Hiragana · Lesson 1"),
    "a fresh save offers the first lesson on the title");
  await p.locator('#pad [data-b="b"]').click();
  assert.equal(await f.evaluate(() => document.body.classList.contains("home")), true, "B on home does nothing");
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  assert.equal(await f.locator("#reference button").count(), 71);
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await p.locator('#pad [data-b="start"]').click();
  assert.equal(await f.evaluate(() => document.body.classList.contains("list")), true, "START on the table does nothing");
  assert.equal(await f.locator("#view").textContent(), "Home");

  await f.locator("#reference button[aria-label='あ a']").click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  assert.equal(await f.textContent("#kana"), "あ");
  assert.equal(await f.locator("#view").textContent(), "List");
  await p.locator('#pad [data-b="start"]').click();
  assert.equal(await f.evaluate(() => document.body.classList.contains("card")), true, "START in card mode does nothing");
  await f.click("#hear");
  await until(p, async () => /say \(ja\): あ/.test(await p.textContent("#log")), "Japanese say request");
  await until(p, async () => (await p.evaluate(() => window.__said.some((x) => x && x.text === "あ"))), "Japanese speech");
  assert.deepEqual((await p.evaluate(() => window.__said.filter((x) => x !== "cancel")))[0], { text: "あ", voice: "Kyoko", lang: "ja-JP", volume: 0.42 });
  await f.click("#prev");
  assert.equal(await f.textContent("#kana"), "ぽ", "previous wraps from the first kana to the last");
  await f.click("#next");
  assert.equal(await f.textContent("#kana"), "あ", "next returns to the first kana");
  await f.click("#next");
  assert.equal(await f.textContent("#kana"), "い", "next advances exactly one kana");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("list"));
  const selectedKana = () => f.locator("#reference button[aria-selected='true']");
  assert.equal(await selectedKana().getAttribute("aria-label"), "い i");
  assert.equal(await selectedKana().evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(31, 42, 20)");
  assert.equal(await f.locator("#reference button[aria-selected='false']").first().evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(163, 173, 126)");
  await p.locator('#pad [data-b="down"]').click();
  await f.waitForFunction(() => document.querySelector("#reference button[aria-selected='true']").getAttribute("aria-label") === "き ki");
  await p.locator('#pad [data-b="up"]').click();
  await f.waitForFunction(() => document.querySelector("#reference button[aria-selected='true']").getAttribute("aria-label") === "い i");
  await p.locator('#pad [data-b="right"]').click();
  await f.waitForFunction(() => document.querySelector("#reference button[aria-selected='true']").getAttribute("aria-label") === "う u");
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  assert.equal(await f.textContent("#kana"), "う", "A opens the selected kana");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("list"));
  assert.equal(await f.locator("#reference button").count(), 71);
  assert.deepEqual(await f.locator("#reference button").evaluateAll((buttons) => buttons.slice(0, 5).map((b) => b.getAttribute("aria-label"))),
    ["あ a", "い i", "う u", "え e", "お o"]);
  const ya = await f.locator("#reference button[aria-label='や ya']").boundingBox();
  const yu = await f.locator("#reference button[aria-label='ゆ yu']").boundingBox();
  const yo = await f.locator("#reference button[aria-label='よ yo']").boundingBox();
  const ra = await f.locator("#reference button[aria-label='ら ra']").boundingBox();
  assert.ok(ya.y === yu.y && yu.y === yo.y && ya.x < yu.x && yu.x < yo.x, "ya-row kana follow gojuon column order");
  assert.ok(ra.y > ya.y, "the ra row follows the ya row");
  await f.locator("#reference button[aria-label='ん n']").click();
  assert.equal(await f.textContent("#kana"), "ん", "tapping a kana opens its card");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await f.locator("#reference button[aria-label='よ yo']").click();
  assert.equal(await f.textContent("#kana"), "よ");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await f.click("#script");
  assert.equal(await f.textContent("#kana"), "ヨ");
  assert.equal(await f.evaluate(() => document.body.classList.contains("list")), true);
  assert.equal(await f.locator("#reference button").count(), 71);
  assert.deepEqual(await f.locator("#reference button").evaluateAll((buttons) => buttons.slice(0, 5).map((b) => b.getAttribute("aria-label"))),
    ["ア a", "イ i", "ウ u", "エ e", "オ o"]);
  await f.click("#script");
  /* the lessons: Learn on home opens the path, A starts the first lesson, which speaks its new kana */
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 0);
  await f.waitForFunction(() => document.body.classList.contains("learn") && window.__kana.learn().mode === "path");
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => window.__kana.learn().mode === "lesson");
  assert.deepEqual(await f.evaluate(() => [window.__kana.learn().ex.view, window.__kana.learn().ex.big]), ["intro", "あ"]);
  await until(p, async () => /say \(ja\): あ/.test(await p.textContent("#log")), "the new kana is spoken");
  /* the next kana within the runtime's one-second limit still speaks: the app waits out the second instead of
     taking the refusal for a phone with no Japanese voice (a tap on "tap to hear" said nothing on the iPhone) */
  await f.waitForFunction(() => window.__kana.learn().mayTap !== false);
  await f.evaluate(() => {
    const t = window.__kana.targets().find((x) => x.id === "next"), c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
    const o = { clientX: r.left + t.x + t.w / 2, clientY: r.top + t.y + t.h / 2, bubbles: true, pointerId: 1 };
    c.dispatchEvent(new PointerEvent("pointerdown", o)); c.dispatchEvent(new PointerEvent("pointerup", o));
  });
  await until(p, async () => /say \(ja\): い/.test(await p.textContent("#log")), "the second new kana is spoken too");
  assert.deepEqual(await insideScreen(), { size: [331, 359], inside: true });
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => window.__kana.targets().some((t) => t.id === "dlg1"));
  await p.locator('#pad [data-b="right"]').click();
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("home"));
  assert.deepEqual(errors, []);

  const zh = await page(t, { locale: "zh-CN" });
  await zh.p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards&lang=zh`, { waitUntil: "load" });
  await zh.p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let zhFrame;
  await until(zh.p, async () => { zhFrame = zh.p.frames().find((x) => x !== zh.p.mainFrame()); return zhFrame && await zhFrame.evaluate(() => !!window.PAD).catch(() => false); }, "Chinese kana app");
  await zh.p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await zhFrame.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(zh.p, 1);
  await zhFrame.waitForFunction(() => document.body.classList.contains("list"));
  assert.equal(await zhFrame.textContent("#guide"), "点一个假名看卡片");
  assert.deepEqual(zh.errors, []);
});

test("kana-cards: the guide row stays put while only the kana grid scrolls", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD).catch(() => false); }, "kana app");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  const geo = () => f.evaluate(() => {
    const meta = document.querySelector("#meta").getBoundingClientRect();
    const reference = document.querySelector("#reference");
    return { guideTop: Math.round(meta.top), scroll: reference.scrollTop, scrollable: reference.scrollHeight > reference.clientHeight };
  });
  const before = await geo();
  assert.equal(before.scrollable, true, "the kana grid is taller than the screen");
  assert.equal(before.scroll, 0, "the grid starts at the top");
  await f.evaluate(() => { document.querySelector("#reference").scrollTop = 500; });
  await f.waitForFunction(() => document.querySelector("#reference").scrollTop > 0);
  const after = await geo();
  assert.ok(after.scroll > 0, "only the grid scrolled");
  assert.equal(after.guideTop, before.guideTop, "the guide row did not move");
  assert.deepEqual(errors, []);
});

test("kana-cards: opening the app scrolls the saved kana into view", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD).catch(() => false); }, "kana app");
  await f.waitForFunction(() => document.documentElement.lang === "en", null, { timeout: 5000 });
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));

  /* put the cursor on the very last kana, then reopen the app */
  await f.locator("#reference button[aria-label='ぽ po']").click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  await p.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem("lopda-dev:kana-cards") || "{}")["kana-cards-state"];
    return saved && saved.index === 70;
  }, null, { timeout: 5000 });
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD && document.body.classList.contains("home")).catch(() => false); }, "reopened kana app");
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  const opened = await f.evaluate(() => {
    const ref = document.querySelector("#reference");
    const selected = document.querySelector("#reference button[aria-selected='true']");
    const r = selected.getBoundingClientRect(), v = ref.getBoundingClientRect();
    return {
      label: selected.getAttribute("aria-label"), scroll: ref.scrollTop,
      visible: r.top >= v.top - 1 && r.bottom <= v.bottom + 1
    };
  });
  assert.equal(opened.label, "ぽ po", "the saved cursor is still selected");
  assert.ok(opened.scroll > 0, "the grid scrolled down to the saved kana");
  assert.equal(opened.visible, true, "the selected kana is visible when the app opens");
  assert.deepEqual(errors, []);
});

test("kana-cards: a missed lesson question shows the answer, comes back at the end, and scores on the card", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD).catch(() => false); }, "kana app");
  await f.waitForFunction(() => document.documentElement.lang === "en", null, { timeout: 5000 });
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  assert.equal(await f.textContent("#rate"), "Accuracy —", "a fresh card has no score yet");
  await p.locator('#pad [data-b="b"]').click();
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("home"));

  /* the first lesson: two new kana shown, then あ asked; tap a wrong answer on the canvas */
  await ppKanaTitleItem(p, 0);
  await f.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => window.__kana.learn().mode === "lesson");
  /* a tap right after the screen changed does not count (lo-learn's 400 ms guard): wait for it, as a learner would */
  const tapTarget = async (id) => {
    await f.waitForFunction((want) => window.__kana.learn().mayTap !== false && window.__kana.targets().some((t) => t.id === want), id);
    return f.evaluate((want) => {
      const t = window.__kana.targets().find((x) => x.id === want), c = document.querySelector("canvas.learn"), r = c.getBoundingClientRect();
      const o = { clientX: r.left + t.x + t.w / 2, clientY: r.top + t.y + t.h / 2, bubbles: true, pointerId: 1 };
      c.dispatchEvent(new PointerEvent("pointerdown", o)); c.dispatchEvent(new PointerEvent("pointerup", o));
    }, id);
  };
  await tapTarget("next");
  await tapTarget("next");
  const ex = await f.evaluate(() => window.__kana.learn());
  assert.equal(ex.ex.view, "pick");
  assert.equal(ex.ex.big, "あ");
  const total = ex.total;
  await tapTarget("opt" + ((ex.ex.answer + 1) % 4));
  const fb = await f.evaluate(() => window.__kana.learn());
  assert.equal(fb.phase, "fb");
  assert.deepEqual([fb.fb.ok, fb.fb.title, fb.fb.line], [false, "Answer: ", "あ = a"], "the miss shows the right answer");
  assert.equal(fb.total, total + 1, "the missed question comes back once at the end");
  /* only the answer bar's key, and the screen around it (a tap anywhere goes on, owner 2026-11-30), answer now */
  assert.deepEqual(await f.evaluate(() => window.__kana.targets().map((t) => t.id)), ["next", "anywhere"], "only going on answers now");
  await tapTarget("next");
  assert.equal(await f.evaluate(() => window.__kana.learn().phase), "ask", "the key moves on");

  /* the lesson's way out is the runtime's ◂ (the dev harness's Back; lo-learn 0.4.0, SPEC.md 6.10) */
  await p.click("#back");
  await tapTarget("dlg1");
  await f.waitForFunction(() => window.__kana.learn() && window.__kana.learn().mode === "path");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await f.locator("#reference button[aria-label='あ a']").click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  assert.equal(await f.textContent("#rate"), "Accuracy 0% (0/1)", "the single miss is recorded on that kana's card");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await f.locator("#reference button[aria-label='い i']").click();
  await f.waitForFunction(() => document.body.classList.contains("card"));
  assert.equal(await f.textContent("#rate"), "Accuracy —", "another kana does not inherit the first kana's score");
  assert.deepEqual(errors, []);
});

test("kana-cards: the header buttons hold their place as the count grows", { skip, timeout: 60000 }, async (t) => {
  /* 9/71 -> 10/71 is one character wider; the script and home buttons must not shift with it. */
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/kana-cards`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => { f = p.frames().find((x) => x !== p.mainFrame()); return f && await f.evaluate(() => !!window.PAD && !!PAD.say).catch(() => false); }, "kana app");
  await f.waitForFunction(() => document.body.classList.contains("home"));
  await ppKanaTitleItem(p, 1);
  await f.waitForFunction(() => document.body.classList.contains("list"));
  await f.waitForFunction(() => document.querySelector("#count").textContent === "1/71");
  const boxes = () => f.evaluate(() => ["#script", "#view", "#count"].map((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return [Math.round(r.left * 100), Math.round(r.width * 100)];
  }));
  const atCount = async (text) => {
    await f.waitForFunction((want) => document.querySelector("#count").textContent === want, text);
    return boxes();
  };
  const one = await atCount("1/71");
  for (let i = 0; i < 4; i++) await p.locator('#pad [data-b="right"]').click();
  await p.locator('#pad [data-b="down"]').click();
  await p.locator('#pad [data-b="left"]').click();
  const nine = await atCount("9/71");
  await p.locator('#pad [data-b="right"]').click();
  const ten = await atCount("10/71");
  assert.deepEqual(nine, ten, "the buttons do not move from 9/71 to 10/71");
  assert.deepEqual(one, ten, "the buttons stay put from the first kana to the tenth");
  assert.deepEqual(errors, []);
});

test("scripts: copy the AI prompt, paste an HTML file, run it, and keep data per script", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show);
  await p.evaluate(() => LP.show("scripts"));
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);

  await p.click("#scripts-write");
  await p.waitForFunction(() => !document.getElementById("v-script-idea").hidden);
  /* the page gives a long prompt a real textarea, not a 200-character single line */
  const longIdea = "一个切水果游戏，滑动切开水果，切到炸弹结束。".repeat(40);
  await p.fill("#scripts-idea", longIdea);
  assert.equal((await p.inputValue("#scripts-idea")).length, longIdea.length);
  const ideaBox = await p.evaluate(() => {
    const ta = document.getElementById("scripts-idea").getBoundingClientRect();
    const view = document.getElementById("v-script-idea").getBoundingClientRect();
    const copy = document.getElementById("idea-copy").getBoundingClientRect();
    return { height: ta.height, viewBottom: view.bottom, copyBottom: copy.bottom };
  });
  assert.ok(ideaBox.height >= 140, "the idea textarea fills the page: " + JSON.stringify(ideaBox));
  assert.ok(ideaBox.copyBottom <= ideaBox.viewBottom + 1, "the actions stay inside the page");
  await p.fill("#scripts-idea", "a pomodoro");
  await p.click("#idea-copy");
  const prompt = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(prompt, /a pomodoro/);
  assert.match(prompt, /PAD\.save/);
  assert.match(prompt, /331.473/);
  assert.match(prompt, /PAD\.isDown/);
  assert.match(prompt, /pointerdown/);
  assert.match(prompt, /hitSegment/);
  assert.match(prompt, /Math\.PI \* 2/);

  /* the draft survives leaving the page, and clear asks once before it empties the field */
  await p.click("#idea-back");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  await p.click("#scripts-write");
  await p.waitForFunction(() => !document.getElementById("v-script-idea").hidden);
  assert.equal(await p.inputValue("#scripts-idea"), "a pomodoro");

  /* the draft is saved, so a reload keeps a prompt the player spent time on */
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show);
  await p.evaluate(() => LP.show("scripts"));
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  await p.click("#scripts-write");
  await p.waitForFunction(() => !document.getElementById("v-script-idea").hidden);
  assert.equal(await p.inputValue("#scripts-idea"), "a pomodoro");

  await p.click("#idea-clear");
  await p.waitForFunction(() => !document.getElementById("idea-ask").hidden);
  await p.click("#idea-ask-yes");
  assert.equal(await p.inputValue("#scripts-idea"), "");

  await p.evaluate(() => navigator.clipboard.writeText(
    "<!doctype html><title>Local Test</title><body><script>PAD.save('x',42);PAD.load('x').then(function(v){document.body.textContent='X='+v;});<" + "/script></body>"
  ));
  await p.click("#idea-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  assert.equal(await p.inputValue("#script-name"), "Local Test");
  assert.match(await p.inputValue("#script-code"), /PAD\.save/);

  await p.click("#script-run");
  await p.waitForFunction(() => !document.getElementById("v-run").hidden);
  await p.waitForTimeout(900);
  assert.equal(await p.frameLocator("#run-frame").locator("body").textContent(), "X=42");
  assert.equal(await p.evaluate(() => document.getElementById("gamepad").hidden), true, "a touch-only script hides the chin pad");

  await p.click("#run-back");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => /Data|存档/.test(document.getElementById("script-hint").textContent));

  /* the data overview shows the size and clears it without touching the source */
  await p.click("#script-back");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  await p.click("#scripts-data");
  await p.waitForFunction(() => !document.getElementById("v-script-data").hidden);
  await p.waitForFunction(() => /data|存档/i.test(document.getElementById("data-summary").textContent));
  assert.equal(await p.locator("#data-list .t").textContent(), "Local Test");
  await p.click("#data-list button");
  await p.click("#data-ask-yes");
  /* nothing left: one line says so, with no "0 scripts, 0 B" and no 清空 */
  await p.waitForFunction(() => !document.getElementById("data-empty").hidden && document.getElementById("data-summary").hidden && document.getElementById("data-clear-all").hidden);
  await p.click("#data-back");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  await p.click("#scripts-list button");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => /No data|没有存档/.test(document.getElementById("script-hint").textContent));

  await p.click("#script-menu");
  await p.click("#script-delete");
  await p.click("#script-ask-yes");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  /* the first-open Pomodoro example stays; only the test script is deleted */
  assert.equal(await p.locator("#scripts-list button").count(), 1);
  assert.notEqual(await p.locator("#scripts-list .t").textContent(), "Local Test");
  assert.deepEqual(errors, []);
});

test("scripts: a script that reads the buttons gets the chin pad", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show);
  await p.evaluate(() => LP.show("scripts"));
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  await p.evaluate(() => navigator.clipboard.writeText(
    "<!doctype html><title>Pad Script</title><body><script>PAD.on('press',function(b){document.body.textContent=b;});<" + "/script></body>"
  ));
  await p.click("#scripts-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.click("#script-run");
  await p.waitForFunction(() => !document.getElementById("v-run").hidden);
  assert.equal(await p.evaluate(() => document.getElementById("gamepad").hidden), false, "the chin pad is shown");
  assert.deepEqual(errors, []);
});

test("AI line: a key in Settings turns 复制 into 生成, the code streams into a new script, and the key stays out of the backup", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  /* Math.random 0 draws the line test's first letter, A, which the route below answers */
  await p.addInitScript(() => { Math.random = () => 0; });
  const asked = [];
  const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };
  await p.route("https://openrouter.ai/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(r.request().postData());
    asked.push({ auth: r.request().headers().authorization, body });
    const ev = (o) => "data: " + JSON.stringify(o) + "\n\n";
    const last = body.messages && body.messages.length ? body.messages[body.messages.length - 1].content : "";
    const image = Array.isArray(last) && last.some((c) => c && c.type === "image_url");
    /* the line test's two steps answer right; anything else is the script's code */
    const text = image ? ["A"] : JSON.stringify(last).includes("1+1") ? ["2"] : ["Sure:\n```html\n<!doctype html><title>番茄", "钟</title><body>tick</body></html>\n```"];
    await r.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" },
      body: ": OPENROUTER PROCESSING\n\n" + text.map((c) => ev({ model: "test/model", choices: [{ delta: { content: c } }] })).join("") + "data: [DONE]\n\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show && LP.ai);

  /* no key: the idea page still copies the prompt */
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  assert.equal(await p.locator("#idea-copy").innerText(), "复制 AI 提示词");

  /* Settings: add an OpenRouter line, paste a key, save; the new line is tried at once */
  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  assert.equal(await p.locator("#set-ai-open").innerText(), "未接上 ›");
  await p.click("#set-ai-open");
  await p.waitForFunction(() => !document.getElementById("v-set-ai").hidden);
  assert.match(await p.locator("#set-ai-state").innerText(), /还没接上/);
  await p.click("#set-ai-add-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-add").hidden);
  await p.click('[data-provider="openrouter"]');
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  /* each field has its label */
  assert.deepEqual(await p.locator("#set-ai-line .set-ai-field > span").allInnerTexts(), ["key", "模型", "看图模型"]);
  await p.fill("#set-ai-key", "sk-or-secret-1234");
  await p.click("#set-ai-save");
  await p.waitForFunction(() => /线路正常/.test(document.getElementById("set-ai-line-state").textContent));
  assert.match(await p.locator("#set-ai-line-state").innerText(), /算对了（test\/model）/);
  assert.equal(asked[0].auth, "Bearer sk-or-secret-1234");
  assert.ok(!(await p.locator("#v-set-ai").innerText()).includes("secret"));
  /* the saved key shows as dots: a stand-in in the password field, never the key */
  assert.equal(await p.getAttribute("#set-ai-key", "type"), "password");
  const shown = await p.inputValue("#set-ai-key");
  assert.ok(shown.length > 0 && !shown.includes("1234"), shown);
  await p.focus("#set-ai-key");
  assert.equal(await p.inputValue("#set-ai-key"), "", "a tap empties it for a new key");
  assert.equal(await p.getAttribute("#set-ai-key", "placeholder"), "已保存 …1234；粘贴新的就替换");
  await p.focus("#set-ai-model");
  assert.equal(await p.inputValue("#set-ai-key"), shown, "left empty, the dots come back");
  /* saving the model alone keeps the key */
  await p.fill("#set-ai-model", "a/b"); await p.click("#set-ai-save");
  assert.equal(await p.inputValue("#set-ai-model"), "a/b");
  await p.fill("#set-ai-model", ""); await p.click("#set-ai-save");
  await p.click("#set-ai-test");
  await p.waitForFunction(() => /线路正常/.test(document.getElementById("set-ai-line-state").textContent));
  assert.match(await p.locator("#set-ai-line-state").innerText(), /算对了（test\/model）/);
  assert.equal(asked[2].auth, "Bearer sk-or-secret-1234");

  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.click("#set-ai-back");
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  assert.equal(await p.locator("#set-ai-open").innerText(), "OpenRouter ›");

  /* the backup leaves the key out */
  const docs = await p.evaluate(async () => {
    const pack = LopdaBackup.pack; let seen = null;
    LopdaBackup.pack = (d, o) => { seen = d.docs.map((x) => x.path); return pack(d, o); };
    document.getElementById("set-backup-go").click();
    while (!seen) await new Promise((r) => setTimeout(r, 50));
    LopdaBackup.pack = pack;
    return seen;
  });
  assert.ok(docs.length > 0);
  assert.ok(!docs.includes("data/users/local/ai"), docs.join(" "));
  assert.ok(await p.evaluate(() => LopdaPlatform.dumpAll().then((d) => d.docs.some((x) => x.path === "data/users/local/ai" && x.data.key === "sk-or-secret-1234"))));

  /* Scripts: 生成 sends the prompt with the idea and fills a new script with the cleaned code */
  await p.evaluate(() => LP.show("scripts"));
  assert.match(await p.locator("#scripts-startnote").innerText(), /按「生成」/);
  await p.click("#scripts-write");
  assert.equal(await p.locator("#idea-copy").innerText(), "生成");
  await p.fill("#scripts-idea", "一个番茄钟");
  await p.click("#idea-copy");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => /写好了（用时 0:0\d）/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), "<!doctype html><title>番茄钟</title><body>tick</body></html>");
  assert.equal(await p.inputValue("#script-name"), "番茄钟");
  assert.equal(await p.locator("#script-paste").innerText(), "改一改");
  assert.ok(await p.locator("#script-run").isEnabled());
  const sent = asked[4].body;
  assert.equal(sent.stream, true);
  assert.equal(sent.model, "openrouter/auto");
  assert.match(sent.messages[0].content, /我想做的是：一个番茄钟/);
  await p.click("#script-back");
  await p.waitForFunction(() => [...document.querySelectorAll("#scripts-list .t")].some((e) => e.textContent === "番茄钟"));
  assert.deepEqual(errors, []);
});

/* ---- AI lines (decisions.md section 61): the data must never lose a key ---- */
const AIDOC = "data/users/local/ai";
const TWO_LINES = { v: 2, next: 3, def: "l1", use: { score: { line: "l2", model: "" } },
  lines: [{ id: "l1", provider: "deepseek", n: 1, key: "sk-deep-1111", model: "", on: true, added: 1 },
    { id: "l2", provider: "openrouter", n: 1, key: "sk-or-2222", model: "", on: true, added: 2 }],
  key: "sk-or-2222", model: "", scoreModel: "" };
const AI_CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };
/* every provider's address answers by what it was asked: "2" to 1+1, "A" to a picture (opts.letter when the reader
   should name the wrong one), "OK" otherwise; records who was asked with which key and what */
async function fakeProviders(p, opts) {
  const asked = [], wrong = opts && opts.letter;
  for (const host of ["https://openrouter.ai/api/**", "https://api.deepseek.com/**", "https://api.moonshot.cn/**", "https://dashscope.aliyuncs.com/**", "https://api.siliconflow.cn/**"]) {
    await p.route(host, async (r) => {
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: AI_CORS });
      const body = JSON.parse(r.request().postData() || "{}");
      asked.push({ url: r.request().url(), auth: r.request().headers().authorization, body });
      const last = body.messages && body.messages.length ? body.messages[body.messages.length - 1].content : "";
      const image = Array.isArray(last) && last.some((c) => c && c.type === "image_url");
      const answer = image ? (wrong || "A") : JSON.stringify(last).includes("1+1") ? "2" : "OK";
      await r.fulfill({ status: 200, headers: { ...AI_CORS, "content-type": "text/event-stream" },
        body: "data: " + JSON.stringify({ model: "m", choices: [{ delta: { content: answer } }] }) + "\n\ndata: [DONE]\n\n" });
    });
  }
  return asked;
}
async function aiDoc(p) { return p.evaluate((path) => LopdaPlatform.db.doc(path).get().then((s) => (s.exists ? s.data() : null)), AIDOC); }
async function bootWithAi(p, doc) {
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await p.evaluate(([path, d]) => LopdaPlatform.db.doc(path).set(d), [AIDOC, doc]);
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
}

test("AI line: an old single OpenRouter key becomes the first line after the upgrade, and still works", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const asked = await fakeProviders(p);
  await bootWithAi(p, { v: 1, key: "sk-or-old-9876", model: "a/b", scoreModel: "x/see" });
  assert.equal(await p.evaluate(() => LP.ai.on("scripts")), true);
  assert.deepEqual(await p.evaluate(() => LP.ai.line("scripts")), { id: "l1", name: "OpenRouter", provider: "openrouter", vision: true });
  /* reading writes nothing: the v1 document is still exactly as it was */
  assert.deepEqual(await aiDoc(p), { v: 1, key: "sk-or-old-9876", model: "a/b", scoreModel: "x/see" });
  assert.equal(await p.evaluate(() => LP.ai.ask({ use: "scripts", messages: [{ role: "user", content: "hi" }] })), "OK");
  assert.equal(asked[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(asked[0].auth, "Bearer sk-or-old-9876");
  assert.equal(asked[0].body.model, "a/b");
  assert.equal(await p.evaluate(() => LP.ai.scoreModel()), "x/see");
  /* the first write (the line's status, a second later) is v2 with the key kept and mirrored */
  await p.evaluate(async (path) => { while ((await LopdaPlatform.db.doc(path).get()).data().v !== 2) await new Promise((r) => setTimeout(r, 50)); }, AIDOC);
  const d = await aiDoc(p);
  assert.equal(d.lines.length, 1);
  assert.equal(d.lines[0].key, "sk-or-old-9876");
  assert.equal(d.lines[0].visionModel, "x/see");
  assert.equal(d.lines[0].last.ok, true);
  assert.deepEqual([d.key, d.model, d.scoreModel, d.def, d.next], ["sk-or-old-9876", "a/b", "x/see", "l1", 2]);
  assert.deepEqual(d.use, {});
  /* booting again reads the v2 document to the same state */
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  assert.deepEqual(await p.evaluate(() => LP.ai.line("pet")), { id: "l1", name: "OpenRouter", provider: "openrouter", vision: true });
  assert.deepEqual(errors, []);
});

test("AI line: each key goes only to its own provider: scripts down DeepSeek, the score reading down OpenRouter", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const asked = await fakeProviders(p);
  await bootWithAi(p, TWO_LINES);
  await p.evaluate(() => LP.ai.ask({ use: "scripts", messages: [{ role: "user", content: "a" }] }));
  await p.evaluate(() => LP.ai.ask({ use: "score", messages: [{ role: "user", content: "b" }] }));
  assert.equal(asked.length, 2);
  assert.equal(asked[0].url, "https://api.deepseek.com/chat/completions");
  assert.equal(asked[0].auth, "Bearer sk-deep-1111");
  assert.equal(asked[0].body.model, "deepseek-flash");
  assert.equal(asked[1].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(asked[1].auth, "Bearer sk-or-2222");
  assert.ok(!JSON.stringify(asked[0]).includes("sk-or-2222") && !JSON.stringify(asked[1]).includes("sk-deep-1111"));
  /* the line's name, never its key */
  assert.deepEqual(await p.evaluate(() => LP.ai.line("score")), { id: "l2", name: "OpenRouter", provider: "openrouter", vision: true });
  assert.ok(!JSON.stringify(await p.evaluate(() => [LP.ai.line("scripts"), LP.ai.line("score")])).includes("sk-"));
  assert.deepEqual(errors, []);
});

test("AI line: 试一下 checks the text model with 1+1 and the vision model with a letter", { skip, timeout: 60000 }, async (t) => {
  /* an OpenRouter line and a Kimi line: the Kimi line is the one under test */
  const lines = { v: 2, next: 3, def: "l1", use: {},
    lines: [{ id: "l1", provider: "openrouter", n: 1, key: "sk-or-2222", model: "", on: true, added: 1 },
      { id: "l2", provider: "kimi", n: 1, key: "sk-kimi-3333", model: "", on: true, added: 2 }],
    key: "sk-or-2222", model: "", scoreModel: "" };
  async function openKimi(x) {
    await x.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
    await x.waitForFunction(() => !document.getElementById("v-settings").hidden);
    await x.click("#set-ai-open");
    await x.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
    await x.locator("#set-ai-lines li", { hasText: "Kimi" }).locator(".set-ai-name").click();
    await x.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
    await x.click("#set-ai-test");
  }

  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 }, hasTouch: true });
  /* Math.random 0 draws the first letter, A */
  await p.addInitScript(() => { Math.random = () => 0; });
  const asked = await fakeProviders(p);
  await bootWithAi(p, lines);
  await openKimi(p);
  await p.waitForFunction(() => /线路正常/.test(document.getElementById("set-ai-line-state").textContent));
  assert.equal(asked.length, 2);
  for (const a of asked) {
    assert.equal(a.url, "https://api.moonshot.cn/v1/chat/completions");
    assert.equal(a.body.model, "kimi-k3.1-pro");
    assert.equal(a.body.max_tokens, 2048);
  }
  assert.match(JSON.stringify(asked[0].body.messages), /1\+1/);
  const parts = asked[1].body.messages[asked[1].body.messages.length - 1].content;
  assert.ok(Array.isArray(parts), "the vision step sends parts");
  const pic = parts.find((c) => c && c.type === "image_url");
  assert.ok(pic && /^data:image\/jpeg/.test(pic.image_url.url), JSON.stringify(parts));
  const shown = await p.locator("#set-ai-line-state").innerText();
  assert.match(shown, /线路正常/);
  assert.match(shown, /算对了/);
  assert.match(shown, /认出 A/);
  assert.deepEqual(errors, []);

  /* a reader that names the wrong letter: the line is connected, but one step is wrong */
  const { p: q, errors: qErrors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 }, hasTouch: true });
  await q.addInitScript(() => { Math.random = () => 0; });
  await fakeProviders(q, { letter: "Z" });
  await bootWithAi(q, lines);
  await openKimi(q);
  await q.waitForFunction(() => /有一步不对/.test(document.getElementById("set-ai-line-state").textContent));
  const wrong = await q.locator("#set-ai-line-state").innerText();
  assert.match(wrong, /有一步不对/);
  assert.match(wrong, /答成了「Z」，应该是 A/);
  assert.deepEqual(qErrors, []);
});

test("AI line: 生成 in scripts goes down the scripts line", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const asked = await fakeProviders(p);
  await bootWithAi(p, { ...TWO_LINES, use: { ...TWO_LINES.use, scripts: { line: "l2", model: "" } } });
  assert.equal(await p.evaluate(() => LP.ai.on("scripts")), true);
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  assert.equal(await p.locator("#idea-copy").innerText(), "生成");
  await p.fill("#scripts-idea", "一个番茄钟");
  await p.click("#idea-copy");
  /* fakeProviders answers "OK", not code: only the request matters here */
  const deadline = Date.now() + 10000;
  while (!asked.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(asked[0].auth, "Bearer sk-or-2222");
  assert.ok(!JSON.stringify(asked).includes("sk-deep-1111"), "the DeepSeek key never left the phone");
  assert.deepEqual(errors, []);
});

test("AI line: Tape4 shows the line's name and reading a score with photos needs a line that can see", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const asked = await fakeProviders(p);
  /* only the DeepSeek line: it can write a song but cannot see a page */
  await bootWithAi(p, { ...TWO_LINES, next: 2, def: "l1", use: {}, lines: [TWO_LINES.lines[0]], key: "", model: "", scoreModel: "" });
  /* every provider reads images today (2026-11-21): the rule is tested with DeepSeek made blind in this page */
  await p.evaluate(() => { const d = LopdaAI.provider("deepseek"); d.vision = false; d.visionModel = ""; });
  await p.locator("#home .app", { hasText: "四轨机" }).click();
  await p.waitForSelector("#v-studio:not([hidden])");
  await p.waitForFunction(() => document.querySelector("#v-studio").getAttribute("data-loaded") === "true");
  await p.waitForFunction(() => document.querySelectorAll("#v-studio .st-cell").length === 16);
  /* the first open's tour would cover the screens */
  await p.waitForSelector("#v-studio .st-tour-box");
  await p.keyboard.press("z");
  await p.waitForSelector("#v-studio .st-tour-box", { state: "detached" });

  await p.click("#studio-menu");
  await p.waitForSelector("#studio-sheet:not([hidden])");
  await p.locator("#studio-sheet .lcd-menu li", { hasText: "让 AI 改" }).click();
  await p.waitForSelector("#studio-ai-input");
  assert.equal(await p.textContent("#studio-ai-state"), "AI：DeepSeek");

  /* a photo page on the 读谱 sheet: the blind line gives up before any request */
  await p.locator("#studio-sheet .st-sheet-row button", { hasText: "读谱" }).click();
  await p.waitForSelector("#studio-score-read");
  await p.setInputFiles("#studio-score-import", [
    { name: "page.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="white"/><rect width="50" height="50" fill="black"/></svg>') },
  ]);
  await p.waitForFunction(() => document.querySelectorAll("#studio-sheet .st-score-thumb").length === 1);
  await p.click("#studio-score-read");
  await p.waitForFunction(() => /这条线路看不了图/.test(document.getElementById("toast").textContent));
  assert.equal(asked.length, 0, "no request was made");
  await p.waitForSelector("#studio-score-read");
  assert.deepEqual(errors, []);
});

test("AI line: a read that fails blocks every write until a later read succeeds; a newer document is never written", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  /* the AI document's get() rejects while window.__failAi is set */
  await p.addInitScript((path) => {
    let real;
    window.__failAi = true;
    Object.defineProperty(window, "LopdaPlatform", { configurable: true, get: () => real, set(v) {
      const doc = v.db.doc;
      v.db.doc = function (q) {
        const r = doc.call(this, q);
        if (q === path) { const get = r.get.bind(r); r.get = () => (window.__failAi ? Promise.reject(new Error("read failed")) : get()); }
        return r;
      };
      real = v;
    } });
  }, AIDOC);
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await p.evaluate(([path, d]) => { window.__failAi = false; return LopdaPlatform.db.doc(path).set(d); }, [AIDOC, TWO_LINES]);
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().readFailed);
  assert.equal(await p.evaluate(() => LP.ai.on("scripts")), false);
  assert.equal(await p.evaluate(() => LP.ai.saved()), null);
  /* Settings says it cannot read; saving a new key changes nothing */
  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  assert.match(await p.locator("#set-ai-open").innerText(), /读不出/);
  await p.click("#set-ai-open");
  await p.waitForFunction(() => !document.getElementById("v-set-ai").hidden);
  assert.match(await p.locator("#set-ai-state").innerText(), /读不出/);
  await p.click("#set-ai-add-open");
  await p.click('[data-provider="openrouter"]');
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  await p.fill("#set-ai-key", "sk-or-new-3333");
  await p.click("#set-ai-save");
  await p.waitForTimeout(300);
  await p.evaluate(() => { window.__failAi = false; });
  assert.deepEqual(await aiDoc(p), TWO_LINES, "nothing was written");
  /* the next read succeeds: both lines are back, still untouched */
  await p.evaluate(() => LP.ai._test.reread());
  assert.equal(await p.evaluate(() => LP.ai.on("scripts")), true);
  assert.equal(await p.evaluate(() => LP.ai._test.state().st.lines.length), 2);
  assert.deepEqual(await aiDoc(p), TWO_LINES);

  /* a document from a newer Lo-PDA: not read, not written */
  const NEWER = { v: 3, lines: [{ id: "l1", provider: "deepseek", key: "sk-future" }], somethingNew: true };
  await p.evaluate(([path, d]) => LopdaPlatform.db.doc(path).set(d), [AIDOC, NEWER]);
  await p.evaluate(() => LP.ai._test.reread());
  assert.equal(await p.evaluate(() => LP.ai.on("scripts")), false);
  assert.match(await p.locator("#set-ai-state").innerText(), /新版 Lo-PDA/);
  await p.fill("#set-ai-key", "sk-or-new-4444");
  await p.click("#set-ai-save");
  await p.waitForTimeout(300);
  assert.deepEqual(await aiDoc(p), NEWER);
  assert.deepEqual(errors.filter((e) => !/AI lines could not be read|read failed/.test(e)), []);
});

test("AI line: two lines stay out of the backup, and a restore keeps this phone's lines", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await bootWithAi(p, TWO_LINES);
  const docs = await p.evaluate(async () => {
    const pack = LopdaBackup.pack; let seen = null;
    LopdaBackup.pack = (d, o) => { seen = d.docs; return pack(d, o); };
    LP.show("set-backup");
    document.getElementById("set-backup-go").click();
    while (!seen) await new Promise((r) => setTimeout(r, 50));
    LopdaBackup.pack = pack;
    return seen;
  });
  assert.ok(docs.length > 0);
  assert.ok(!JSON.stringify(docs).includes("sk-deep-1111") && !JSON.stringify(docs).includes("sk-or-2222"));
  /* a backup from elsewhere that does carry an AI document (with someone else's key) */
  const bytes = await p.evaluate(async (path) => {
    const pk = await LopdaBackup.pack({ docs: [{ path: "data/users/local/restore-probe", data: { body: "hello", updated: 1 } },
      { path, data: { v: 1, key: "sk-or-theirs-5555", model: "" } }], files: [] }, { runtime: LP.RUNTIME_VERSION, now: Date.now() });
    const blob = new Blob(LopdaZip.writeParts(pk.entries));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, AIDOC);
  /* the backup is not saved: 取消 */
  await p.waitForFunction(() => document.querySelectorAll("#set-backup-btns .btn").length === 2);
  await p.click("#set-backup-btns .btn.ghost");
  await p.setInputFiles("#set-restore-file", { name: "lopda-backup.zip", mimeType: "application/zip", buffer: Buffer.from(bytes) });
  await p.waitForFunction(() => /^这个备份做于 /.test(document.getElementById("set-backup-msg").textContent), null, { timeout: 20000 });
  await p.click("#set-backup-btns .btn:not(.ghost)");
  await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.click("#set-backup-btns .btn:not(.ghost)")]);
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  assert.deepEqual(await aiDoc(p), TWO_LINES);
  assert.equal(await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/restore-probe").get().then((s) => s.data().body)), "hello");
  assert.deepEqual(errors, []);
});

test("AI line: the lines page: add DeepSeek and OpenRouter, switch one off, choose 读谱, delete with a second press", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 }, hasTouch: true });
  /* Math.random 0 draws the line test's first letter, A, which the fake answers */
  await p.addInitScript(() => { Math.random = () => 0; });
  await fakeProviders(p);
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai._test.state().loaded);
  /* every provider reads images today (2026-11-21): the rule is tested with DeepSeek made blind in this page */
  await p.evaluate(() => { const d = LopdaAI.provider("deepseek"); d.vision = false; d.visionModel = ""; });
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= 331);

  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  await p.click("#set-ai-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  /* DeepSeek: choose the provider, paste the key, save; the new line is tested at once */
  await p.click("#set-ai-add-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-add").hidden);
  assert.equal(await p.locator("#set-ai-providers li").count(), 5);
  assert.ok(await fits(), "the provider page fits 331 px");
  await p.click('[data-provider="deepseek"]');
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.locator("#set-ai-line-title").innerText(), "DeepSeek");
  assert.equal(await p.getAttribute("#set-ai-model", "placeholder"), "deepseek-flash");
  assert.match(await p.locator("#set-ai-model-hint").innerText(), /空着就用 deepseek-flash。/);
  await p.fill("#set-ai-key", "sk-deep-test-1111");
  await p.click("#set-ai-save");
  await p.waitForFunction(() => /线路正常/.test(document.getElementById("set-ai-line-state").textContent));
  assert.ok(await fits(), "the line page fits 331 px");

  /* a second line, OpenRouter, from the list */
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.waitForFunction(() => /正常/.test(document.querySelector("#set-ai-lines li .set-ai-status").textContent));
  await p.click("#set-ai-add-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-add").hidden);
  await p.click('[data-provider="openrouter"]');
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.match(await p.locator("#set-ai-model-hint").innerText(), /openrouter\.ai\/models/);
  await p.fill("#set-ai-key", "sk-or-test-2222");
  await p.click("#set-ai-save");
  await p.waitForFunction(() => /线路正常/.test(document.getElementById("set-ai-line-state").textContent));
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  /* two lines on: the Settings row counts them, the uses block appears */
  assert.equal(await p.locator("#set-ai-open").innerText(), "2 条 ›");
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-uses").hidden), false);
  assert.ok(await fits(), "the list fits 331 px");

  /* 读谱: DeepSeek cannot see, OpenRouter can; choosing OpenRouter brings the score-model row with it */
  await p.locator('#set-ai-use-links li[data-use="score"]').click();
  await p.waitForFunction(() => !document.getElementById("set-ai-use").hidden);
  const deepRow = p.locator("#set-ai-use-list li", { hasText: "DeepSeek" });
  assert.equal(await deepRow.getAttribute("aria-disabled"), "true");
  assert.match(await deepRow.innerText(), /这条线路看不了图/);
  /* each row says which key it is, so two lines of one provider can be told apart */
  assert.match(await deepRow.innerText(), /…1111/);
  assert.match(await p.locator("#set-ai-use-list li", { hasText: "OpenRouter" }).innerText(), /…2222/);
  await deepRow.click({ force: true });
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-use").hidden), false, "a blind line does nothing");
  assert.ok(await fits(), "the use page fits 331 px");
  await p.locator("#set-ai-use-list li", { hasText: "OpenRouter" }).click();
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => {
    const d = s.data();
    return !!(d.use && d.use.score && d.use.score.line);
  }), AIDOC);
  let doc = await aiDoc(p);
  const orLine = doc.lines.find((l) => l.provider === "openrouter");
  const deepLine = doc.lines.find((l) => l.provider === "deepseek");
  assert.equal(doc.use.score.line, orLine.id);
  await p.locator('#set-ai-use-links li[data-use="score"]').click();
  await p.waitForFunction(() => !document.getElementById("set-ai-use").hidden);
  assert.equal(await p.locator("#set-ai-use-list li.on .set-ai-name").innerText(), "OpenRouter", "the choice is marked");
  assert.equal(await p.locator("#set-ai-use #set-ai-score-model").count(), 0, "the score model row is not on the use page");
  assert.ok(await fits(), "the score use page fits 331 px");

  /* switching DeepSeek off keeps its key, and one line on hides the uses block */
  await p.click("#set-ai-use-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  /* the vision model lives on the line's own page: OpenRouter has the field and its list, a blind line has neither */
  await p.locator("#set-ai-lines li", { hasText: "OpenRouter" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-vmodel-row").hidden), false);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-vmodel-hint").hidden), false);
  assert.equal(await p.inputValue("#set-ai-vmodel"), "");
  assert.equal(await p.getAttribute("#set-ai-vmodel", "placeholder"), "openai/gpt-6.2-sol");
  assert.equal(await p.locator("#set-ai-score-model").isHidden(), false);
  assert.equal(await p.locator("#set-ai-score-model-value").innerText(), "默认（Sol） ›");
  assert.ok(await fits(), "the line page with the vision field fits 331 px");
  /* the OpenRouter list belongs to this line page: its ◂ comes back here, and looking changes nothing */
  await p.click("#set-ai-score-model");
  await p.waitForFunction(() => !document.getElementById("set-ai-model-page").hidden);
  await p.click("#set-ai-model-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.inputValue("#set-ai-vmodel"), "");
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  await p.locator("#set-ai-lines li", { hasText: "DeepSeek" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-vmodel-row").hidden), true, "a blind line has no vision field");
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-vmodel-hint").hidden), true);
  assert.equal(await p.locator("#set-ai-score-model").isHidden(), true, "nor the OpenRouter list");
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  await p.locator("#set-ai-lines li", { hasText: "OpenRouter" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  await p.fill("#set-ai-vmodel", "x/vision-test");
  await p.click("#set-ai-save");
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) =>
    s.data().lines.some((l) => l.provider === "openrouter" && l.visionModel === "x/vision-test")), AIDOC);
  assert.equal(await p.evaluate(() => LP.ai.scoreModel()), "x/vision-test");
  assert.equal(await p.locator("#set-ai-score-model-value").innerText(), "x/vision-test ›");
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  await p.locator("#set-ai-lines li", { hasText: "DeepSeek" }).locator(".set-ai-sw").click();
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => s.data().lines.some((l) => l.provider === "deepseek" && l.on === false)), AIDOC);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-uses").hidden), true);
  doc = await aiDoc(p);
  const deepOff = doc.lines.find((l) => l.id === deepLine.id);
  assert.equal(deepOff.on, false);
  assert.equal(deepOff.key, "sk-deep-test-1111");
  assert.equal(await p.locator("#set-ai-lines li", { hasText: "DeepSeek" }).locator(".set-ai-sw").getAttribute("aria-checked"), "false");

  /* delete OpenRouter: the first press only asks, the second deletes */
  await p.locator("#set-ai-lines li", { hasText: "OpenRouter" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  await p.click("#set-ai-del");
  assert.equal(await p.locator("#set-ai-del").innerText(), "再按一次删除");
  assert.equal((await aiDoc(p)).lines.some((l) => l.provider === "openrouter"), true, "nothing is deleted yet");
  await p.click("#set-ai-del");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => !s.data().lines.some((l) => l.provider === "openrouter")), AIDOC);
  const after = await aiDoc(p);
  assert.equal(after.lines.some((l) => l.provider === "openrouter"), false);
  assert.ok(!JSON.stringify(after).includes("sk-or-test-2222"), "the deleted key is gone");

  /* the keyboard: z on the provider page goes back to the list */
  await p.click("#set-ai-add-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-add").hidden);
  await p.keyboard.press("z");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  assert.ok(await fits(), "the list still fits 331 px");
  assert.deepEqual(errors, []);
});

test("AI line: picking a vision model from the OpenRouter list fills the field and saves only with 保存", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 }, hasTouch: true });
  await fakeProviders(p);
  await p.route("https://openrouter.ai/api/v1/models", (r) => r.fulfill({ status: 200,
    headers: { ...AI_CORS, "content-type": "application/json" },
    body: JSON.stringify({ data: [{ id: "x/a", name: "A", pricing: { prompt: "0.000001", completion: "0.000002" },
      architecture: { input_modalities: ["text", "image"] } }] }) }));
  const lone = { v: 2, next: 2, def: "l1", use: {}, key: "sk-or-2222", model: "", scoreModel: "",
    lines: [{ id: "l1", provider: "openrouter", n: 1, key: "sk-or-2222", model: "", visionModel: "", on: true, added: 1 }] };
  await bootWithAi(p, lone);

  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  await p.click("#set-ai-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.locator("#set-ai-lines li", { hasText: "OpenRouter" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.inputValue("#set-ai-vmodel"), "");

  await p.click("#set-ai-score-model");
  await p.waitForFunction(() => !document.getElementById("set-ai-model-page").hidden);
  await p.waitForSelector('#set-ai-model-list li:has-text("A")');
  /* the list is cached in its v:2 form, with which models read pictures */
  const cache = await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/ai-models").get().then((s) => s.data()));
  assert.equal(cache.v, 2);
  assert.deepEqual(cache.list, [{ id: "x/a", name: "A", in: 1, out: 2, vision: true }]);
  await p.locator("#set-ai-model-list li", { hasText: "A" }).click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.inputValue("#set-ai-vmodel"), "x/a", "the pick fills the field");
  assert.equal(await p.locator("#set-ai-score-model-value").innerText(), "x/a ›");
  assert.deepEqual(await aiDoc(p), lone, "picking a model writes nothing");

  await p.click("#set-ai-save");
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => s.data().lines[0].visionModel === "x/a"), AIDOC);
  const doc = await aiDoc(p);
  assert.equal(doc.lines[0].visionModel, "x/a");
  assert.equal(doc.lines[0].key, "sk-or-2222", "the saved key is kept");
  assert.equal(await p.evaluate(() => LP.ai.scoreModel()), "x/a");
  assert.deepEqual(errors, []);
});

test("AI line: the model lists: search narrows OpenRouter's list; a DeepSeek line lists its models with its own key", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN", viewport: { width: 331, height: 359 }, hasTouch: true });
  await fakeProviders(p);
  const OR_LIST = { data: [
    { id: "x/see-one", name: "See One", pricing: { prompt: "0.000001", completion: "0.000002" }, architecture: { input_modalities: ["text", "image"] } },
    { id: "x/text-only", name: "Text Only", pricing: { prompt: "0.000003", completion: "0.000004" }, architecture: { input_modalities: ["text"] } },
    { id: "x/see-two", name: "See Two", pricing: { prompt: "0.000005", completion: "0.000006" }, architecture: { input_modalities: ["text", "image"] } },
  ] };
  const json = (body) => ({ status: 200, headers: { ...AI_CORS, "content-type": "application/json" }, body: JSON.stringify(body) });
  /* the two model lists, registered after fakeProviders so they win; the DeepSeek one records its Authorization */
  await p.route("https://openrouter.ai/api/v1/models", (r) => r.fulfill(json(OR_LIST)));
  const modelCalls = [];
  await p.route("https://api.deepseek.com/models", (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: AI_CORS });
    modelCalls.push({ url: r.request().url(), auth: r.request().headers().authorization });
    return r.fulfill(json({ data: [{ id: "deepseek-v4-pro" }, { id: "deepseek-flash" }, { no: "id" }] }));
  });
  /* every request this page makes, so a key leaving for another host would show */
  const seen = [];
  p.on("request", (r) => seen.push({ url: r.url(), auth: (r.headers() || {}).authorization || "" }));

  const doc = { v: 2, next: 3, def: "l1", use: {}, key: "sk-or-2222", model: "", scoreModel: "",
    lines: [{ id: "l1", provider: "openrouter", n: 1, key: "sk-or-2222", model: "", visionModel: "", on: true, added: 1 },
      { id: "l2", provider: "deepseek", n: 1, key: "", model: "", visionModel: "", on: true, added: 2 }] };
  await bootWithAi(p, doc);
  await p.evaluate(() => LP.builtins.filter((b) => b.id === "settings")[0].open());
  await p.waitForFunction(() => !document.getElementById("v-settings").hidden);
  await p.click("#set-ai-open");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);

  /* OpenRouter: both fields pick from its public list, the model field from all of it */
  await p.locator("#set-ai-lines li", { hasText: "OpenRouter" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-model-pick").hidden), false);
  assert.equal(await p.locator("#set-ai-model-pick-value").innerText(), "默认 ›");
  assert.equal(await p.getAttribute("#set-ai-model-pick", "aria-disabled"), null, "OpenRouter's list needs no key");
  await p.click("#set-ai-model-pick");
  await p.waitForFunction(() => !document.getElementById("set-ai-model-page").hidden);
  await p.waitForFunction(() => document.querySelectorAll("#set-ai-model-list li").length === 4);
  assert.equal(await p.locator("#set-ai-model-title").innerText(), "模型");
  const names = await p.evaluate(() => [...document.querySelectorAll("#set-ai-model-list li span")].map((s) => s.textContent));
  assert.deepEqual(names, ["默认 (openrouter/auto)", "See One", "Text Only", "See Two"], "the default row, then all three models");
  /* typing narrows the rows: the default stays, and only what matches remains */
  await p.fill("#set-ai-model-search", "see two");
  assert.equal(await p.evaluate(() => document.querySelectorAll("#set-ai-model-list li").length), 2);
  await p.fill("#set-ai-model-search", "two");
  assert.equal(await p.locator("#set-ai-model-list li").count(), 2);
  await p.locator("#set-ai-model-list li", { hasText: "See Two" }).click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.inputValue("#set-ai-model"), "x/see-two", "the pick fills the model field");
  assert.equal(await p.locator("#set-ai-model-pick-value").innerText(), "x/see-two ›");
  assert.deepEqual(await aiDoc(p), doc, "picking a model writes nothing");
  /* the vision field's list is the same one, kept to the models that read pictures */
  await p.click("#set-ai-score-model");
  await p.waitForFunction(() => !document.getElementById("set-ai-model-page").hidden);
  await p.waitForFunction(() => document.querySelectorAll("#set-ai-model-list li").length === 3);
  assert.equal(await p.locator("#set-ai-model-title").innerText(), "看图模型");
  assert.doesNotMatch(await p.locator("#set-ai-model-list").innerText(), /Text Only/);
  await p.click("#set-ai-model-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.deepEqual(await aiDoc(p), doc, "looking around writes nothing either");
  /* 保存 is the one write */
  await p.click("#set-ai-save");
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => s.data().lines[0].model === "x/see-two"), AIDOC);
  assert.equal((await aiDoc(p)).lines[0].key, "sk-or-2222");

  /* a new line: a key pasted before picking a model is still in its field after the pick (issue #415) */
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.click("#set-ai-add-open");
  await p.click("#set-ai-providers li[data-provider=openrouter]");
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  await p.fill("#set-ai-key", "sk-or-pasted-7777");
  await p.click("#set-ai-model-pick");
  await p.waitForFunction(() => document.querySelectorAll("#set-ai-model-list li").length === 4);
  await p.locator("#set-ai-model-list li", { hasText: "See One" }).click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.inputValue("#set-ai-model"), "x/see-one");
  assert.equal(await p.inputValue("#set-ai-key"), "sk-or-pasted-7777", "the pasted key survives the pick");
  assert.deepEqual((await aiDoc(p)).lines.length, 2, "nothing is added before 保存");

  /* DeepSeek: the rows are there but greyed until this line has a saved key */
  await p.click("#set-ai-line-back");
  await p.waitForFunction(() => !document.getElementById("set-ai-main").hidden);
  await p.locator("#set-ai-lines li", { hasText: "DeepSeek" }).locator(".set-ai-name").click();
  await p.waitForFunction(() => !document.getElementById("set-ai-line").hidden);
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-model-pick").hidden), false);
  assert.equal(await p.getAttribute("#set-ai-model-pick", "aria-disabled"), "true");
  assert.equal(await p.getAttribute("#set-ai-score-model", "aria-disabled"), "true");
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-list-needkey").hidden), false);
  assert.match(await p.locator("#set-ai-list-needkey").innerText(), /先保存 key/);
  await p.click("#set-ai-model-pick", { force: true });
  assert.equal(await p.evaluate(() => document.getElementById("set-ai-line").hidden), false, "a greyed row opens nothing");
  assert.equal(modelCalls.length, 0, "and asks no provider for a list");

  await p.fill("#set-ai-key", "sk-deep-3333");
  await p.click("#set-ai-save");
  await p.waitForFunction((path) => LopdaPlatform.db.doc(path).get().then((s) => s.data().lines[1].key === "sk-deep-3333"), AIDOC);
  await p.waitForFunction(() => document.getElementById("set-ai-model-pick").getAttribute("aria-disabled") === null);
  assert.equal(await p.getAttribute("#set-ai-score-model", "aria-disabled"), null);
  await p.click("#set-ai-model-pick");
  await p.waitForFunction(() => !document.getElementById("set-ai-model-page").hidden);
  /* the default row carries deepseek-flash itself, so the list is that row and the other id */
  await p.waitForFunction(() => document.querySelectorAll("#set-ai-model-list li").length === 2);
  const deepNames = await p.locator("#set-ai-model-list li").allInnerTexts();
  assert.match(deepNames.join(" | "), /deepseek-flash/);
  assert.match(deepNames.join(" | "), /deepseek-v4-pro/);
  assert.equal(modelCalls.length, 1, "one list request");
  assert.equal(modelCalls[0].url, "https://api.deepseek.com/models");
  assert.equal(modelCalls[0].auth, "Bearer sk-deep-3333", "the list is asked with this line's own key");
  const leaked = seen.filter((r) => r.auth.includes("sk-deep-3333") && !r.url.startsWith("https://api.deepseek.com/"));
  assert.deepEqual(leaked, [], "the DeepSeek key goes to no other host");
  assert.deepEqual(errors, []);
});

test("AI line: while the AI is slow the hint counts time, says what the line is doing and flips on every signal; leaving the screen is named", { skip, timeout: 45000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  /* a hand-driven OpenRouter: the test opens the line and pushes each piece */
  await p.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (u, o) => {
      if (!String(u).startsWith("https://openrouter.ai/")) return real(u, o);
      return new Promise((resolve, reject) => {
        let ctl;
        const body = new ReadableStream({ start(c) { ctl = c; } });
        o.signal.addEventListener("abort", () => { reject(new DOMException("aborted", "AbortError")); try { ctl.error(new DOMException("aborted", "AbortError")); } catch {} });
        window.__line = {
          open: () => resolve(new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } })),
          push: (s) => ctl.enqueue(new TextEncoder().encode(s)),
          drop: () => { reject(new TypeError("Load failed")); try { ctl.error(new TypeError("Load failed")); } catch {} },
        };
      });
    };
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/ai").set({ v: 1, key: "sk-or-x", model: "" }));
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai.on());
  await p.evaluate(() => LP.show("scripts"));
  await p.click("#scripts-write");
  await p.fill("#scripts-idea", "一个番茄钟");
  await p.click("#idea-copy");
  const hint = () => p.locator("#script-hint").innerText();
  await p.waitForFunction(() => /正在连线… 0:0\d/.test(document.getElementById("script-hint").textContent));
  assert.match(await hint(), /^▯ 正在连线… 0:0\d\n写一个程序常要几分钟。请留在这个画面，别锁屏、别切走。$/);
  /* the clock moves on its own */
  await p.waitForFunction(() => /0:0[1-9]/.test(document.getElementById("script-hint").textContent));

  await p.evaluate(() => { __line.open(); });
  await p.waitForFunction(() => /^▮ 已接通，AI 在想…/.test(document.getElementById("script-hint").textContent));
  await p.evaluate(() => __line.push(": OPENROUTER PROCESSING\n\n"));
  await p.waitForFunction(() => /^▯ 已接通/.test(document.getElementById("script-hint").textContent));
  await p.evaluate(() => __line.push('data: {"choices":[{"delta":{"reasoning":"hmm, "}}]}\n\n'));
  await p.waitForFunction(() => /^▮ AI 在想… 已想 5 字 · 0:\d\d/.test(document.getElementById("script-hint").textContent));
  await p.evaluate(() => __line.push('data: {"choices":[{"delta":{"content":"<html>"}}]}\n\n'));
  await p.waitForFunction(() => /^▯ AI 在写… 6 字 · 0:\d\d/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), "<html>");
  assert.equal(await p.locator("#script-paste").innerText(), "停止");
  await p.click("#script-paste");
  await p.waitForFunction(() => /没写完：已停止。/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), "<html>", "what came in stays");

  /* the page hidden during a generation (iOS drops the request): the failure says why */
  await p.click("#script-back");
  await p.click("#scripts-write");
  await p.click("#idea-copy");
  await p.waitForFunction(() => window.__line && /正在连线/.test(document.getElementById("script-hint").textContent));
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
    __line.drop();
  });
  await p.waitForFunction(() => /没写完：离开了画面，线路断了，请重新生成。/.test(document.getElementById("script-hint").textContent));
  assert.deepEqual(errors, []);
});

/* ---------- 改一改 / versions (decisions.md section 60): the revise prompt, both bodies as versions, going back ---------- */
const REVISE_OLD = '<!doctype html>\n<html><head><title>钟 A</title></head>\n<body><p id="t">0</p>\n<script>var n=0;setInterval(function(){n++;document.getElementById("t").textContent=n;},1000);</script>\n</body></html>';
const REVISE_NEW = '<!doctype html>\n<html><head><title>钟 B</title></head>\n<body><p id="t">0</p><button id="p">停</button>\n<script>var n=0,paused=false;document.getElementById("p").onclick=function(){paused=!paused;};setInterval(function(){if(!paused){n++;document.getElementById("t").textContent=n;}},1000);</script>\n</body></html>';
const REVISE_CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST" };

/* a script with code and a PAD save, seeded straight into the store */
async function reviseSeed(p, id, name, body) {
  await p.evaluate(async ([id, name, body]) => {
    await LopdaPlatform.db.doc("data/users/local/scripts/items/" + id).set({ v: 1, id, name, body, created: 1, updated: 1 });
    await LopdaPlatform.db.doc("data/users/local/scripts/data/" + id).set({ v: 1, kv: { n: 7 }, updated: 1, bytes: 9 });
  }, [id, name, body]);
}
const reviseDoc = (p, kind, id) => p.evaluate(([kind, id]) => LopdaPlatform.db.doc("data/users/local/scripts/" + kind + "/" + id).get()
  .then((s) => (s.exists ? s.data() : null)), [kind, id]);
async function reviseOpen(p, name) {
  await p.evaluate(() => LP.show("scripts"));
  await p.waitForFunction((n) => [...document.querySelectorAll("#scripts-list .t")].some((e) => e.textContent === n), name);
  await p.locator("#scripts-list button", { hasText: name }).click();
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
}
/* a key in the AI document, read at boot like Settings would leave it */
async function reviseKey(p) {
  await p.evaluate(() => LopdaPlatform.db.doc("data/users/local/ai").set({ v: 1, key: "sk-or-x", model: "" }));
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai && LP.ai.on());
}
/* the AI line the test drives by hand: open it, push a piece of the answer, read it, finish it */
async function reviseLine(p) {
  await p.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (u, o) => {
      if (!String(u).startsWith("https://openrouter.ai/")) return real(u, o);
      return new Promise((resolve, reject) => {
        let ctl;
        const body = new ReadableStream({ start(c) { ctl = c; } });
        o.signal.addEventListener("abort", () => { reject(new DOMException("aborted", "AbortError")); try { ctl.error(new DOMException("aborted", "AbortError")); } catch {} });
        window.__line = {
          open: () => resolve(new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } })),
          push: (s) => ctl.enqueue(new TextEncoder().encode(s)),
        };
      });
    };
  });
}
const reviseEvent = (c) => "data: " + JSON.stringify({ model: "test/model", choices: [{ delta: { content: c } }] }) + "\n\n";

test("AI line: 改一改 sends the current code and the ask, keeps the old code as a version, and 换回这个 brings it back", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const asked = [];
  await p.route("https://openrouter.ai/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: REVISE_CORS });
    const body = JSON.parse(r.request().postData());
    asked.push(body);
    const text = body.max_tokens ? ["OK"] : [REVISE_NEW];
    await r.fulfill({ status: 200, headers: { ...REVISE_CORS, "content-type": "text/event-stream" },
      body: text.map(reviseEvent).join("") + "data: [DONE]\n\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show && LP.ai);
  await reviseKey(p);
  await reviseSeed(p, "srev", "我的钟", REVISE_OLD);
  await reviseOpen(p, "我的钟");
  assert.equal(await p.locator("#script-paste").innerText(), "改一改", "code in the editor: the row key is 改一改");
  await p.click("#script-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-revise").hidden);
  assert.match(await p.locator("#revise-note").innerText(), /AI 按现在的代码改/);
  await p.fill("#revise-ask", "加一个暂停键");
  await p.click("#revise-go");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => /改好了（用时 0:0\d）/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), REVISE_NEW, "the editor holds the answer");
  assert.equal(await p.inputValue("#script-name"), "我的钟", "a name that was not the title stays");

  /* what went out: the 生成 rules, the old code, then the ask, all in one message */
  const sent = asked[asked.length - 1];
  const prompt = sent.messages[0].content;
  assert.equal(sent.stream, true);
  assert.ok(prompt.includes(REVISE_OLD), "the request carries the current code");
  assert.ok(prompt.includes("加一个暂停键"), "and the ask");
  assert.ok(prompt.indexOf(REVISE_OLD) < prompt.indexOf("加一个暂停键"), "the code comes before the ask");
  assert.match(prompt, /你是一名 Lo-PDA 程序员/, "the 生成 rules lead");
  assert.match(prompt, /下面是现在的程序/, "then the revise paragraph");
  assert.ok(!prompt.includes("我想做的是"), "the idea line is not sent");

  /* the new state and the code it replaced are both versions; the script has the answer; the PAD save never moved */
  assert.equal((await reviseDoc(p, "items", "srev")).body, REVISE_NEW);
  const ver = await reviseDoc(p, "versions", "srev");
  assert.equal(ver.v, 1);
  assert.equal(ver.list.length, 2, "the new state and the code it replaced");
  assert.equal(ver.list[0].body, REVISE_NEW);
  assert.equal(ver.list[0].why, "加一个暂停键");
  assert.equal(ver.list[0].name, "我的钟");
  assert.equal(ver.list[1].body, REVISE_OLD);
  assert.equal(ver.list[1].why, "orig", "the code before the first change is the 原版");
  assert.ok(ver.list[0].at > ver.list[1].at, "newest first");
  assert.deepEqual((await reviseDoc(p, "data", "srev")).kv, { n: 7 });

  /* 选项 → 版本 lists both, highlights the one in use, and 换回这个 puts the old one back without a new row */
  await p.click("#script-menu");
  assert.equal(await p.locator("#script-versions-open").innerText(), "版本");
  await p.click("#script-versions-open");
  await p.waitForFunction(() => !document.getElementById("v-script-versions").hidden);
  await p.waitForFunction(() => document.querySelectorAll("#versions-list li").length === 2);
  assert.equal(await p.locator("#v-script-versions h2").innerText(), "版本");
  const rows = await p.evaluate(() => [...document.querySelectorAll("#versions-list li")].map((li) => ({
    on: li.classList.contains("on"), now: li.getAttribute("aria-current"),
    t: li.querySelector(".t").textContent, d: li.querySelector(".d").textContent,
  })));
  assert.equal(rows.length, 2);
  assert.match(rows[0].t, /\d{1,2}\/\d{1,2} \d\d:\d\d/);
  assert.match(rows[0].d, /^当前 · 改：加一个暂停键 · \d/, "the new code is in use");
  assert.equal(rows[0].on, true);
  assert.equal(rows[0].now, "true");
  assert.match(rows[1].d, /^原版 · \d/, "the code before the first change");
  assert.equal(rows[1].on, false);
  assert.equal(rows[1].now, null);

  /* the version in use has nothing to switch to */
  await p.click("#versions-list button");
  await p.waitForFunction(() => !document.getElementById("versions-code-wrap").hidden);
  assert.equal(await p.inputValue("#versions-code"), REVISE_NEW);
  assert.equal(await p.evaluate(() => document.getElementById("versions-code").readOnly), true);
  assert.equal(await p.evaluate(() => document.getElementById("versions-use").hidden), true, "the code in use cannot be switched to");

  /* the 原版 can: 换回这个 restores it, and the list keeps its two rows */
  await p.click("#versions-return");
  await p.waitForFunction(() => !document.getElementById("versions-list-wrap").hidden);
  await p.locator("#versions-list li").nth(1).locator("button").click();
  await p.waitForFunction(() => !document.getElementById("versions-code-wrap").hidden);
  assert.equal(await p.inputValue("#versions-code"), REVISE_OLD);
  assert.equal(await p.evaluate(() => document.getElementById("versions-use").hidden), false, "another version can be switched to");
  await p.click("#versions-use");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  assert.equal(await p.inputValue("#script-code"), REVISE_OLD, "the old code is back");
  assert.equal(await p.inputValue("#script-name"), "我的钟");
  const ver2 = await reviseDoc(p, "versions", "srev");
  assert.equal(ver2.list.length, 2, "switching to a version already in the list adds no row");
  assert.equal(ver2.list[0].body, REVISE_NEW);
  assert.equal(ver2.list[0].why, "加一个暂停键");
  assert.equal(ver2.list[1].body, REVISE_OLD);
  assert.equal(ver2.list[1].why, "orig");
  assert.deepEqual((await reviseDoc(p, "data", "srev")).kv, { n: 7 }, "the PAD save never moves");

  /* the highlight moved to the restored code */
  await p.click("#script-menu");
  await p.click("#script-versions-open");
  await p.waitForFunction(() => document.querySelectorAll("#versions-list li").length === 2);
  const after = await p.evaluate(() => [...document.querySelectorAll("#versions-list li")].map((li) => ({
    on: li.classList.contains("on"), now: li.getAttribute("aria-current"), d: li.querySelector(".d").textContent,
  })));
  assert.equal(after[0].on, false);
  assert.match(after[0].d, /^改：加一个暂停键 · \d/);
  assert.equal(after[1].on, true, "the code in use is highlighted");
  assert.equal(after[1].now, "true");
  assert.match(after[1].d, /^当前 · 原版 · \d/);
  assert.deepEqual(errors, []);
});

test("AI line: ◂ pressed mid-revise leaves the stored body alone, and the answer lands when the stream finishes", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await reviseLine(p);
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await reviseKey(p);
  await reviseSeed(p, "sback", "返回钟", REVISE_OLD);
  await reviseOpen(p, "返回钟");
  await p.click("#script-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-revise").hidden);
  await p.fill("#revise-ask", "加一个暂停键");
  await p.click("#revise-go");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => !!window.__line);
  await p.evaluate(() => { __line.open(); });

  /* the first half of the answer arrives: the editor shows it, the script does not */
  const head = REVISE_NEW.slice(0, REVISE_NEW.length - 24), tail = REVISE_NEW.slice(-24);
  await p.evaluate((s) => __line.push(s), reviseEvent(head));
  await p.waitForFunction((t) => document.getElementById("script-code").value === t, head);
  assert.equal((await reviseDoc(p, "items", "sback")).body, REVISE_OLD, "a stream is not a save");
  assert.equal(await reviseDoc(p, "versions", "sback"), null, "no version yet");

  /* ◂ mid-stream: the library, the old body, no version */
  await p.click("#script-back");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  assert.equal((await reviseDoc(p, "items", "sback")).body, REVISE_OLD, "back did not write the answer");
  assert.equal(await reviseDoc(p, "versions", "sback"), null);

  /* the rest arrives: it is applied while the user is in the library, version first, with a toast */
  await p.evaluate((s) => __line.push(s + "data: [DONE]\n\n"), reviseEvent(tail));
  await p.waitForFunction(() => { const el = document.getElementById("toast"); return el && !el.hidden && /改好了/.test(el.textContent); });
  assert.equal((await reviseDoc(p, "items", "sback")).body, REVISE_NEW, "the answer landed after leaving");
  const ver = await reviseDoc(p, "versions", "sback");
  assert.equal(ver.list.length, 2);
  assert.equal(ver.list[0].body, REVISE_NEW, "the answer is the newest version");
  assert.equal(ver.list[0].why, "加一个暂停键");
  assert.equal(ver.list[1].body, REVISE_OLD, "the old code is the 原版");
  assert.equal(ver.list[1].why, "orig");
  assert.deepEqual(errors, []);
});

test("AI line: a truncated revise answer is refused: the code stays, nothing is written and no version is added", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  const CUT = "<!doctype html><html><head><title>钟 B</title></head><body>half";
  await p.route("https://openrouter.ai/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: REVISE_CORS });
    await r.fulfill({ status: 200, headers: { ...REVISE_CORS, "content-type": "text/event-stream" },
      body: reviseEvent(CUT) + "data: [DONE]\n\n" });
  });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show && LP.ai);
  await reviseKey(p);
  await reviseSeed(p, "scut", "半截钟", REVISE_OLD);
  await reviseOpen(p, "半截钟");
  await p.click("#script-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-revise").hidden);
  await p.fill("#revise-ask", "加一个暂停键");
  await p.click("#revise-go");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => /没能改：AI 没写完/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), REVISE_OLD, "the old code is back in the editor");
  assert.equal((await reviseDoc(p, "items", "scut")).body, REVISE_OLD, "the script did not move");
  assert.equal(await reviseDoc(p, "versions", "scut"), null, "no version was added");
  assert.deepEqual(errors, []);
});

test("scripts: without a key, 改一改 copies the revise prompt and 粘贴新版本 applies the file, keeping the old code", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.show && LP.ai);
  await reviseSeed(p, "snokey", "手工钟", REVISE_OLD);
  await reviseOpen(p, "手工钟");
  await p.click("#script-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-revise").hidden);
  assert.equal(await p.locator("#revise-go").innerText(), "复制 AI 提示词");
  assert.equal(await p.locator("#revise-paste").isVisible(), true, "粘贴新版本 without a key");
  await p.fill("#revise-ask", "改成蓝色");
  await p.click("#revise-go");
  const prompt = await p.evaluate(() => navigator.clipboard.readText());
  assert.ok(prompt.includes(REVISE_OLD), "the copied prompt carries the code");
  assert.ok(prompt.includes("改成蓝色"), "and the ask");
  assert.match(prompt, /下面是现在的程序/);

  await p.evaluate((text) => navigator.clipboard.writeText(text), REVISE_NEW);
  await p.click("#revise-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  assert.equal(await p.inputValue("#script-code"), REVISE_NEW);
  const ver = await reviseDoc(p, "versions", "snokey");
  assert.equal(ver.list.length, 2);
  assert.equal(ver.list[0].body, REVISE_NEW);
  assert.equal(ver.list[0].why, "改成蓝色", "the pasted state carries the ask");
  assert.equal(ver.list[1].body, REVISE_OLD);
  assert.equal(ver.list[1].why, "orig");
  assert.equal((await reviseDoc(p, "items", "snokey")).body, REVISE_NEW);
  assert.deepEqual((await reviseDoc(p, "data", "snokey")).kv, { n: 7 });
  assert.deepEqual(errors, []);
});

test("AI line: opening a script from the library while its revise streams shows the answer, read-only, and the stored body is still old", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "zh-CN" });
  await reviseLine(p);
  await p.goto(base + "/runtime/", { waitUntil: "load" });
  await p.waitForFunction(() => window.LP && LP.ai);
  await reviseKey(p);
  await reviseSeed(p, "sopen", "五号", REVISE_OLD);
  await reviseOpen(p, "五号");
  await p.click("#script-paste");
  await p.waitForFunction(() => !document.getElementById("v-script-revise").hidden);
  await p.fill("#revise-ask", "加一个暂停键");
  await p.click("#revise-go");
  await p.waitForFunction(() => !document.getElementById("v-script-edit").hidden);
  await p.waitForFunction(() => !!window.__line);
  await p.evaluate(() => { __line.open(); });
  const head = REVISE_NEW.slice(0, REVISE_NEW.length - 24), tail = REVISE_NEW.slice(-24);
  await p.evaluate((s) => __line.push(s), reviseEvent(head));
  await p.waitForFunction((t) => document.getElementById("script-code").value === t, head);
  assert.equal(await p.evaluate(() => document.getElementById("script-code").readOnly), true, "read-only while it streams");
  assert.equal(await p.locator("#script-paste").innerText(), "停止");

  /* leave, then open the same script from the library: the answer so far, read-only, the body still old */
  await p.click("#script-back");
  await p.waitForFunction(() => !document.getElementById("v-scripts").hidden);
  assert.equal((await reviseDoc(p, "items", "sopen")).body, REVISE_OLD);
  await reviseOpen(p, "五号");
  assert.equal(await p.inputValue("#script-code"), head, "the answer so far is on screen");
  assert.equal(await p.evaluate(() => document.getElementById("script-code").readOnly), true, "and read-only");
  assert.equal((await reviseDoc(p, "items", "sopen")).body, REVISE_OLD, "the stored body is still old");

  /* the rest arrives on the reopened editor: the version first, then the new code */
  await p.evaluate((s) => __line.push(s + "data: [DONE]\n\n"), reviseEvent(tail));
  await p.waitForFunction(() => /改好了（用时 0:0\d）/.test(document.getElementById("script-hint").textContent));
  assert.equal(await p.inputValue("#script-code"), REVISE_NEW);
  assert.equal((await reviseDoc(p, "items", "sopen")).body, REVISE_NEW);
  const ver = await reviseDoc(p, "versions", "sopen");
  assert.equal(ver.list.length, 2);
  assert.equal(ver.list[0].body, REVISE_NEW);
  assert.equal(ver.list[0].why, "加一个暂停键");
  assert.equal(ver.list[1].body, REVISE_OLD);
  assert.equal(ver.list[1].why, "orig");
  assert.deepEqual(errors, []);
});

/* ---------- 拼字格 / Crossing (registry/apps/crossing): PAD.dict builds the round, a demo fills one word, the chin keys fill another ---------- */
test("crossing: round 1 shows a grid, a demo spells one word, words typed with the arrows fill in, the results card leads on", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=zh`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
  }, "the title screen");
  /* the smallest screen, as on an iPhone SE with the chin pad */
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(200);
  /* a fresh start: the shared fog title over the whole stage, 继续 first, RANDOM closed */
  const title = await f.evaluate(() => {
    const root = document.documentElement, c = document.getElementById("lotitle");
    const r = c.getBoundingClientRect(), info = game.title;
    return {
      info,
      canvas: [r.left, r.top, r.width, r.height],
      pixels: [c.width, c.height],
      shown: getComputedStyle(c).display !== "none",
      oldArt: !!document.getElementById("title-art"),
      oldRows: document.querySelectorAll("#cover-list li").length,
      size: [root.clientWidth, root.clientHeight],
    };
  });
  assert.deepEqual(title.size, [331, 359]);
  assert.deepEqual(title.canvas, [0, 0, 331, 359], "the title canvas fills the smallest stage");
  assert.deepEqual(title.pixels, [331, 359], "one device pixel a screen pixel at dpr 1");
  assert.equal(title.shown, true);
  assert.equal(title.oldArt, false, "the old framed picture is gone");
  assert.equal(title.oldRows, 0, "no DOM menu rows under the canvas");
  assert.deepEqual(title.info.items.map((i) => i.label), ["继续", "选关", "随机关", "玩法"]);
  assert.deepEqual(title.info.items.map((i) => i.status || ""), ["第 1 关", "", "", ""], "a fresh start: the round on 继续, no progress on 选关");
  assert.deepEqual(title.info.items.map((i) => i.locked === true), [false, false, true, false], "RANDOM is locked before round 30");
  assert.equal(title.info.items[2].reason, "通关 30 关后开放", "the locked item says why in the bar");
  assert.equal(title.info.index, 0, "the title opens on 继续");
  assert.equal(title.info.note, "从第 1 关开始", "a fresh start has no record yet");
  assert.equal(title.info.hint, "选 · A 确定");
  /* START picks the chosen item: round 1 and its demo */
  await p.locator('#pad [data-b="start"]').click();
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "demo")).catch(() => false);
  }, "the first round and its demo");
  const round = await f.evaluate(() => ({
    placed: game.placed.map((w) => w.word),
    seed: game.seed,
    wheel: game.wheel.join(""),
  }));
  assert.ok(round.placed.length >= 4 && round.placed.length <= 6, "4 to 6 words: " + round.placed.join(" "));
  assert.equal(round.seed.length, 5, "round 1 uses a five-letter seed");
  assert.equal(round.wheel.split("").sort().join(""), round.seed.split("").sort().join(""), "the wheel holds the seed's letters");
  const layout = await f.evaluate(() => {
    const root = document.documentElement;
    const fits = ["header", "main", "footer", "#wheel", "#board", "#note"].every((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return r.top >= 0 && r.bottom <= root.clientHeight && r.left >= 0 && r.right <= root.clientWidth;
    });
    const keysSized = [...document.querySelectorAll(".key")].every((k) => {
      const r = k.getBoundingClientRect();
      return r.width >= 36 && r.width <= 44 && r.width === r.height &&
        getComputedStyle(k).borderRadius === "50%";
    });
    const rs = [], cs = [];
    game.placed.forEach((w) => {
      for (let i = 0; i < w.word.length; i++) {
        rs.push(w.r + (w.dir === "v" ? i : 0)); cs.push(w.c + (w.dir === "h" ? i : 0));
      }
    });
    return { size: [root.clientWidth, root.clientHeight], fits, keysSized, rows: Math.max(...rs) - Math.min(...rs) + 1, cols: Math.max(...cs) - Math.min(...cs) + 1 };
  });
  assert.deepEqual(layout.size, [331, 359]);
  assert.equal(layout.fits, true, "everything stays inside the smallest screen");
  /* the visible circle is 36-44 px; the 44 px touch target comes from the press proximity in the app */
  assert.equal(layout.keysSized, true, "every wheel letter is a round 36-44 px key");
  assert.ok(layout.rows <= 7 && layout.cols <= 7, "a small grid: " + layout.rows + "x" + layout.cols);

  /* the demo: a finger spells the shortest grid word that is not the seed, the line follows, the word fills in */
  await until(p, () => f.evaluate(() => game.entry.length >= 2 && document.querySelector("#lines polyline") !== null), "the line through the picked letters");
  await until(p, () => f.evaluate(() => game.phase === "demoEnd"), "the demo to end on its your-turn card");
  const demo = await f.evaluate(() => game.done.slice());
  assert.equal(demo.length, 1, "the demo filled one word: " + demo.join(" "));
  assert.notEqual(demo[0], round.seed);
  assert.ok(round.placed.includes(demo[0]));
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => game.phase === "play");

  /* spell a word with the chin keys: the arrows move the cursor the way they point on the wheel, A adds the letter,
     START sends it. The first arrow only shows the cursor. The shortest run of arrows to each letter comes from the
     app's own rule (game.aim), and every letter is reached in a few presses. */
  const press = async (b) => { await p.locator(`#pad [data-b="${b}"]`).click(); await p.waitForTimeout(20); };
  await press("right");
  const typeWord = async (word) => {
    for (const ch of word) {
      for (let k = 0; ; k++) {
        const go = await f.evaluate((ch) => {
          const want = game.wheel.findIndex((c, i) => c === ch && game.entry.indexOf(i) < 0);
          if (want === game.cursor) return null;
          const seen = { [game.cursor]: true }, queue = [[game.cursor, null]];
          while (queue.length) {
            const [at, first] = queue.shift();
            for (const b of ["up", "down", "left", "right"]) {
              const to = game.aim(at, b);
              if (seen[to]) continue;
              if (to === want) return first || b;
              seen[to] = true; queue.push([to, first || b]);
            }
          }
          return "none";
        }, ch);
        assert.notEqual(go, "none", "every letter can be reached with the arrows");
        if (!go) break;
        assert.ok(k < 4, "the arrows reach " + ch + " within a few presses");
        await press(go);
      }
      await press("a");
    }
  };
  const target = round.seed;
  await typeWord(target);
  assert.equal(await f.textContent("#entry"), target.toUpperCase(), "the typed word shows in the middle of the wheel");
  await press("start");
  await until(p, () => f.evaluate((w) => game.done.indexOf(w) >= 0, target), "the word to fill in");
  const cellsOf = (w) => f.evaluate((w) => {
    const v = game.view, cols = v.maxC - v.minC + 1, p = game.placed.find((x) => x.word === w), cells = document.querySelectorAll("#board > div");
    return w.split("").map((_, i) => cells[(p.r + (p.dir === "v" ? i : 0) - v.minR) * cols + (p.c + (p.dir === "h" ? i : 0) - v.minC)].textContent).join("");
  }, w);
  /* the letters land one by one, 80 ms apart */
  await until(p, async () => (await cellsOf(target)) === target.toUpperCase(), "the grid to show the letters");
  /* the rules are one tap away, and B goes back to the round */
  await f.click("#help");
  assert.equal(await f.evaluate(() => game.phase), "help");
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => game.phase === "play");
  /* the first lookup unpacks the book; the line lands a moment later, and the word is read aloud */
  await until(p, async () => (await f.textContent("#note")).length > 0, "the line under the grid");
  assert.notEqual((await f.textContent("#note")).trim(), "");
  await until(p, async () => new RegExp("say \\(en\\): " + target).test(await p.textContent("#log")), "the spoken word");
  /* tapping a filled cell shows its line again and reads the word a second time: the middle of one of the seed's cells */
  const seedCell = await f.evaluate(() => {
    const v = game.view, cols = v.maxC - v.minC + 1, p = game.placed.find((x) => x.word === game.seed);
    const i = Math.floor(p.word.length / 2);
    const r = p.r + (p.dir === "v" ? i : 0), c = p.c + (p.dir === "h" ? i : 0);
    return (r - v.minR) * cols + (c - v.minC);
  });
  const sayLine = "say (en): " + target;
  const saysBefore = (await p.textContent("#log")).split(sayLine).length - 1;
  await f.locator("#board > div").nth(seedCell).tap();
  await until(p, async () => (await p.textContent("#log")).split(sayLine).length - 1 > saysBefore, "the tapped word to be read aloud");
  assert.notEqual((await f.textContent("#note")).trim(), "", "the tapped word shows its line again");
  const saved = await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null);
  assert.equal(saved && saved.round, 1);
  assert.ok(saved && saved.done.includes(target), "PAD.save kept the found word");
  assert.equal(saved && saved.taught, true, "the demo is not shown again");

  /* the rest of the grid with the keys; the last word blinks the grid, plays the tune, then the results card lists
     every word of the round with its Chinese, and A starts round 2 */
  const rest = round.placed.filter((w) => w !== target && w !== demo[0]);
  for (const w of rest) {
    await typeWord(w);
    await press("start");
    await until(p, () => f.evaluate((w) => game.done.indexOf(w) >= 0, w), "the word " + w + " to fill in");
    await p.waitForTimeout(1100);   /* the PAD.dict limit is 10 calls a second; a player is slower than this anyway */
  }
  await until(p, () => f.evaluate(() => game.phase === "done"), "the results card");
  /* the results card: words only in the rows, NEXT selected first, the summary in the detail box; the whole
     card fits the smallest screen, and the card's own cursor cycles over [NEXT, word1 .. wordN] */
  const cardState = () => f.evaluate(() => {
    const rows = [...document.querySelectorAll("#cover-list li")];
    const sel = rows.map((li) => li.classList.contains("sel"));
    const detail = document.getElementById("cover-detail");
    const root = document.documentElement;
    return {
      words: rows.map((li) => li.textContent),
      sel,
      picked: sel.indexOf(true),
      detail: detail.textContent,
      dark: detail.classList.contains("dark"),
      outline: document.getElementById("cover-btn").classList.contains("outline"),
      title: document.getElementById("cover-text").textContent,
      size: [root.clientWidth, root.clientHeight],
      fit: [document.getElementById("cover-text"), ...rows, detail, document.getElementById("cover-btn"), document.getElementById("cover-btn2")].every((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.left >= 0 && r.bottom <= root.clientHeight && r.right <= root.clientWidth;
      }),
      scroll: document.getElementById("cover").scrollHeight,
      client: document.getElementById("cover").clientHeight,
    };
  });
  const first = await cardState();
  assert.equal(first.title, "第 1 关完成");
  assert.equal(first.words.length, round.placed.length, "one row a word: " + first.words.join(" | "));
  round.placed.forEach((w, i) => assert.equal(first.words[i], w.toUpperCase(), "the rows are the round's words in order"));
  assert.ok(first.words.every((w) => !/[\u4e00-\u9fff]/.test(w)), "the rows carry words only, no meanings");
  assert.equal(first.picked, -1, "the card opens with NEXT selected");
  assert.equal(first.outline, false, "NEXT looks chosen as it does today");
  assert.match(first.detail, /奖励词/, "the detail box shows the bonus/hint summary");
  assert.equal(first.dark, true, "the summary is in the dark tone");
  assert.deepEqual(first.size, [331, 359]);
  assert.equal(first.fit, true, "every part of the card stays inside 331x359");
  assert.ok(first.scroll <= first.client, "the card needs no scrolling: " + first.scroll + " <= " + first.client);
  const summary = first.detail;
  await press("down");
  const word1 = await cardState();
  assert.equal(word1.picked, 0, "Down from NEXT goes to the first word");
  assert.equal(word1.outline, true, "NEXT is outlined while a word is selected");
  /* the first word selected on the card teaches A and B for 1.2 s, then the meaning comes back */
  assert.equal(word1.detail, "A 收进生词本 · B 移出", "the one-time hint shows on the first word");
  assert.equal(word1.dark, true, "the hint is in the dark tone");
  await p.waitForTimeout(1300);
  const word1b = await cardState();
  assert.ok(word1b.detail.length > 0, "the first word shows its line after the hint");
  assert.notEqual(word1b.detail, summary, "the detail box is not the summary on a word");
  assert.notEqual(word1b.detail, "A 收进生词本 · B 移出", "the hint gives the meaning back");
  const tipSaved = await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null);
  assert.equal(tipSaved && tipSaved.bookTip, true, "the hint is remembered once it has shown");
  /* The word book: the card asked once when it opened, and with no grant yet every row is hollow. A on the
     first word opens the dev page's permission box (as the handheld asks once per app); allowed, the word is
     added and its ribbon fills in. A on it again reads it aloud; B takes it out and the ribbon empties. */
  const markOn = (i) => f.evaluate((i) => document.querySelectorAll("#cover-list li")[i].querySelector(".mark").classList.contains("book"), i);
  await until(p, async () => /dict\.inBook/.test(await p.textContent("#log")), "the card's inBook call");
  assert.equal((await p.textContent("#log")).split("dict.inBook").length - 1, 1, "one inBook call when the card opens");
  assert.equal(await markOn(0), false, "without a grant no row is in the book");
  const bookWord = round.placed[0];
  await press("a");
  await p.waitForSelector("#wordbookyes", { state: "visible" });
  await p.click("#wordbookyes");
  await until(p, async () => new RegExp("dict\\.add " + bookWord + " -> saved").test(await p.textContent("#log")), "the first word to be added");
  await until(p, () => markOn(0), "the first row's bookmark to fill in");
  const addSaved = await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null);
  assert.equal(addSaved && addSaved.bookTip, true, "an add also remembers the hint");
  /* Left and Right no longer move the cursor or touch the word book. Check them now that the grant exists:
     with the 1.5.0 toggle back, Right would remove the word; before the grant it only opened the permission box. */
  await p.waitForTimeout(1300);        /* let "added" hand the detail box back to the meaning */
  const bookCalls = async () => ((await p.textContent("#log")).match(/dict\.(add|remove) /g) || []).length;
  const callsBefore = await bookCalls();
  const beforeLR = await cardState();
  await press("right");
  await press("left");
  const afterLR = await cardState();
  assert.equal(await p.locator("#wordbookyes").isVisible(), false, "Left and Right open no permission box");
  assert.equal(await bookCalls(), callsBefore, "Left and Right make no word book call");
  assert.equal(afterLR.picked, 0, "Left and Right leave the cursor where it is");
  assert.equal(afterLR.detail, beforeLR.detail, "Left and Right change nothing on the card");
  assert.equal(await markOn(0), true, "Left and Right leave the ribbon as it was");
  const bookSayLine = "say (en): " + bookWord;
  const bookSaysBefore = (await p.textContent("#log")).split(bookSayLine).length - 1;
  await press("a");
  await until(p, async () => (await p.textContent("#log")).split(bookSayLine).length - 1 > bookSaysBefore, "the filled word to be read aloud by A");
  assert.equal(await markOn(0), true, "reading a word already in the book leaves it there");
  await press("b");
  await until(p, async () => new RegExp("dict\\.remove " + bookWord + " -> saved").test(await p.textContent("#log")), "the first word to be removed by B");
  await until(p, async () => !(await markOn(0)), "the first row's bookmark to empty again");
  const afterBook = await cardState();
  assert.equal(afterBook.fit, true, "the bookmarks do not push the card out of 331x359");
  assert.ok(afterBook.scroll <= afterBook.client, "the card still needs no scrolling: " + afterBook.scroll + " <= " + afterBook.client);
  await press("up");
  const backToNext = await cardState();
  assert.equal(backToNext.picked, -1, "Up from the first word goes back to NEXT");
  assert.equal(backToNext.detail, summary, "NEXT shows the summary again");
  await press("up");
  const lastWord = await cardState();
  assert.equal(lastWord.picked, round.placed.length - 1, "Up from NEXT goes to the last word");
  assert.ok(lastWord.detail.length > 0, "the last word has a line of its own");
  assert.notEqual(lastWord.detail, summary, "the last word's line is not the summary either");
  await press("down");
  const ring = await cardState();
  assert.equal(ring.picked, -1, "Down from the last word wraps to NEXT");
  assert.equal(ring.outline, false);
  assert.match(await p.textContent("#log"), /music play once/, "the clear plays its tune");
  /* the card has a way back to the title (#302): a TITLE button beside NEXT, and B on NEXT does the same.
     The round is saved already, so the title continues at round 2 and A there starts it. */
  assert.equal(await f.evaluate(() => { const b = document.getElementById("cover-btn2"); return !b.hidden && getComputedStyle(b).display !== "none" ? b.textContent : ""; }),
    "标题", "the results card offers TITLE");
  const bookCallsBeforeB = await bookCalls();
  await press("b");
  await f.waitForFunction(() => game.phase === "title");
  assert.equal(await bookCalls(), bookCallsBeforeB, "B on NEXT makes no word book call");
  const continuedFromCard = await f.evaluate(() => game.title.items.map((li) => li.label + (li.status ? " · " + li.status : "")));
  assert.equal(continuedFromCard[0], "继续 · 第 2 关", "B on NEXT goes to the title, which continues at round 2");
  await p.waitForTimeout(350);         /* the title's 300 ms tap guard */
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 2), "round 2");

  /* the way out: B with an empty entry asks first; STAY comes first and holds the cursor, and a tap on either
     button acts as that button without moving the cursor first */
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  const leave = await f.evaluate(() => {
    const root = document.documentElement, box = document.getElementById("cover").getBoundingClientRect();
    const acts = [...document.querySelectorAll("#cover-actions button")];
    const btns = acts.map((b) => {
      const r = b.getBoundingClientRect();
      return { text: b.textContent, w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    return {
      text: document.getElementById("cover-text").textContent,
      footHidden: document.getElementById("cover-foot").hidden,
      buttons: btns,
      outline: acts.map((b) => b.classList.contains("outline")),
      gap: btns.length > 1 ? btns[1].left - btns[0].right : -1,
      box: [box.left, box.top, box.right, box.bottom],
      size: [root.clientWidth, root.clientHeight],
    };
  });
  assert.match(leave.text, /回到主界面/, "the confirm asks before leaving");
  assert.equal(leave.footHidden, true, "the confirm's own buttons need no footer line");
  assert.deepEqual(leave.buttons.map((b) => b.text), ["留下", "回去"], "STAY first, then LEAVE; the cursor says what A does");
  assert.deepEqual(leave.outline, [false, true], "the safe answer STAY opens selected (filled); LEAVE is outlined");
  assert.ok(leave.buttons.length === 2 && leave.buttons.every((b) => b.w >= 96 && b.h >= 44), "each button is a finger target");
  assert.ok(leave.gap >= 8, "the buttons keep 8 px apart: " + leave.gap);
  assert.deepEqual(leave.size, [331, 359]);
  assert.ok(leave.buttons.every((b) => b.left >= leave.box[0] && b.right <= leave.box[2] && b.top >= leave.box[1] && b.bottom <= leave.box[3]),
    "both buttons sit inside the confirm panel");
  assert.ok(leave.box[0] >= 0 && leave.box[1] >= 0 && leave.box[2] <= 331 && leave.box[3] <= 359, "the confirm fits 331x359: " + leave.box);
  /* Right/Left move the cursor between the two; B always goes back to the round */
  const leaveOutline = () => f.evaluate(() => [...document.querySelectorAll("#cover-actions button")].map((b) => b.classList.contains("outline")));
  await press("right");
  assert.deepEqual(await leaveOutline(), [true, false], "Right moves the cursor to LEAVE");
  await press("left");
  assert.deepEqual(await leaveOutline(), [false, true], "Left moves it back to STAY");
  await press("b");
  await f.waitForFunction(() => game.phase === "play");
  /* a tap on STAY goes back to the round; the next B asks again and a tap on LEAVE goes to the title */
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  await f.locator("#cover-btn").tap();
  await f.waitForFunction(() => game.phase === "play");
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  await f.locator("#cover-btn2").tap();
  await f.waitForFunction(() => game.phase === "title");
  const continued = await f.evaluate(() => game.title.items.map((li) => li.label + (li.status ? " · " + li.status : "")));
  assert.equal(continued[0], "继续 · 第 2 关", "the title continues at round 2");
  const progress = await f.evaluate(() => game.title.note);
  assert.equal(progress, "已通关 1/100", "the bar shows how far the player has come");
  const saved2 = await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null);
  assert.equal(saved2.cleared, 1, "round 1 is recorded cleared");
  assert.equal(saved2.round, 2, "the save continues at round 2");

  /* the way out just closed onto the title: let its 300 ms tap guard run out before using the menu */
  await p.waitForTimeout(350);
  /* ROUNDS opens the picker on the next round: 1 solid, 2 dashed, 3 locked; A on 3 is refused */
  await press("down");
  await press("a");
  await f.waitForFunction(() => game.phase === "pick");
  const picker = () => f.evaluate(() => {
    const root = document.documentElement, cells = [...document.querySelectorAll("#cover-list li")];
    return {
      head: document.getElementById("cover-text").textContent,
      foot: document.getElementById("cover-foot").textContent,
      cells: cells.map((li) => ({
        n: +li.textContent, cleared: li.classList.contains("cleared"), next: li.classList.contains("next"),
        locked: li.classList.contains("locked"), bg: getComputedStyle(li).backgroundColor, border: getComputedStyle(li).borderTopStyle,
      })),
      sel: cells.findIndex((li) => li.classList.contains("sel")),
      size: [root.clientWidth, root.clientHeight],
      fit: [document.getElementById("cover-text"), ...cells, document.getElementById("cover-foot")].every((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.left >= 0 && r.bottom <= root.clientHeight && r.right <= root.clientWidth;
      }),
      scroll: document.getElementById("cover").scrollHeight, client: document.getElementById("cover").clientHeight,
    };
  });
  const pk = await picker();
  assert.equal(pk.head, "第 1-25 关");
  assert.equal(pk.foot, "◄ ► 翻页");
  assert.equal(pk.cells.length, 25, "five by five");
  assert.equal(pk.cells[0].cleared, true, "round 1 is cleared");
  assert.equal(pk.cells[0].bg, "rgb(125, 138, 88)", "a cleared round is solid mid");
  assert.equal(pk.cells[1].next, true, "round 2 is the one to play");
  assert.equal(pk.cells[1].border, "dashed", "the next round has a dashed border");
  assert.equal(pk.cells[2].locked, true, "round 3 is locked");
  assert.equal(pk.sel, 1, "the picker cursor starts on round 2");
  assert.deepEqual(pk.size, [331, 359]);
  assert.equal(pk.fit, true, "the picker stays inside 331x359");
  assert.ok(pk.scroll <= pk.client, "the picker needs no scrolling: " + pk.scroll + " <= " + pk.client);
  await press("right");
  assert.equal((await picker()).sel, 2, "Right moves to round 3");
  await press("a");
  await f.waitForFunction(() => game.phase === "pick");
  assert.equal((await picker()).sel, 2, "a locked round does not open");
  const lockedMsg = await f.evaluate(() => {
    const foot = document.getElementById("cover-foot");
    return { text: foot.textContent, ink: getComputedStyle(foot).color };
  });
  assert.equal(lockedMsg.text, "先过第 2 关", "a locked round says which one to clear first");
  assert.equal(lockedMsg.ink, "rgb(31, 42, 20)", "the reason is ink, not the page hint's dark tone");
  await p.waitForTimeout(1600);
  const pagedBack = await f.evaluate(() => {
    const foot = document.getElementById("cover-foot");
    return { text: foot.textContent, ink: foot.classList.contains("ink") };
  });
  assert.equal(pagedBack.text, "◄ ► 翻页", "the page hint comes back after 1.5 s");
  assert.equal(pagedBack.ink, false, "the reason's ink goes with it");
  /* A horizontal swipe turns the pages as the arrow keys do, wrapping round the four and keeping the cursor's
     row and column. A swipe that starts on an open round must not open it, and one from a gap must still turn. */
  const swipeAt = await f.evaluate(() => {
    const cells = [...document.querySelectorAll("#cover-list li")];
    const c1 = cells[1].getBoundingClientRect(), c2 = cells[2].getBoundingClientRect(), c3 = cells[3].getBoundingClientRect();
    return {
      cell1: { x: (c1.left + c1.right) / 2, y: (c1.top + c1.bottom) / 2 },
      gap: { x: (c2.right + c3.left) / 2, y: (c2.top + c2.bottom) / 2 },
    };
  });
  await p.locator("#app").scrollIntoViewIfNeeded();
  const appBox = await p.locator("#app").boundingBox();
  await p.mouse.move(appBox.x + swipeAt.cell1.x, appBox.y + swipeAt.cell1.y);
  await p.mouse.down();
  await p.mouse.move(appBox.x + swipeAt.cell1.x - 60, appBox.y + swipeAt.cell1.y, { steps: 6 });
  await p.mouse.up();
  const nextPage = await picker();
  assert.equal(await f.evaluate(() => game.phase), "pick", "a left swipe must not open the round it starts on");
  assert.equal(nextPage.head, "第 26-50 关", "a left swipe turns to the next page");
  assert.equal(nextPage.sel, 2, "the swipe keeps the cursor's row and column");
  await p.mouse.move(appBox.x + swipeAt.gap.x, appBox.y + swipeAt.gap.y);
  await p.mouse.down();
  await p.mouse.move(appBox.x + swipeAt.gap.x + 60, appBox.y + swipeAt.gap.y, { steps: 6 });
  await p.mouse.up();
  const backPage = await picker();
  assert.equal(backPage.head, "第 1-25 关", "a right swipe goes back a page, even from a gap between cells");
  assert.equal(backPage.sel, 2, "and the cursor keeps its place again");
  await press("b");
  await f.waitForFunction(() => game.phase === "title");

  /* a save after the hundredth round: the title leads with an unlocked RANDOM, and opening it marks the header */
  await p.evaluate(() => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: { round: 101, cleared: 100 } })));
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && window.game.phase === "title")).catch(() => false);
  }, "the title after the reload");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(200);
  const endTitle = await f.evaluate(() => {
    const info = game.title;
    return {
      labels: info.items.map((li) => li.label),
      locked: info.items.map((li) => li.locked === true),
      index: info.index,
      note: info.note,
    };
  });
  assert.deepEqual(endTitle.labels, ["随机关", "选关", "玩法"], "after round 100 RANDOM takes the first place and 继续 goes");
  assert.deepEqual(endTitle.locked, [false, false, false], "RANDOM is unlocked");
  assert.equal(endTitle.index, 0, "the cursor starts on it");
  assert.equal(endTitle.note, "100 关都过了", "the bar says the hundred are behind");
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "demo" || game.phase === "play"), "the random round");
  const rand = await f.evaluate(() => {
    const badge = document.getElementById("round").getBoundingClientRect(), root = document.documentElement;
    return {
      mode: game.mode, len: game.wheel.length, badge: document.getElementById("round").textContent,
      cls: document.getElementById("round").className, round: game.round,
      fit: badge.top >= 0 && badge.left >= 0 && badge.bottom <= root.clientHeight && badge.right <= root.clientWidth,
      size: [root.clientWidth, root.clientHeight],
    };
  });
  assert.equal(rand.mode, "random");
  assert.equal(rand.len, 7, "a random round uses seven letters");
  assert.equal(rand.badge, "随机");
  assert.equal(rand.cls, "badge");
  assert.equal(rand.round, 101, "a random round is not saved as a round number");
  assert.deepEqual(rand.size, [331, 359]);
  assert.equal(rand.fit, true, "the badge stays inside 331x359");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- 拼字格 / Crossing: the card's first word-book action is a tap on the row's bookmark end ---------- */
test("crossing: a tap on a row's bookmark end adds the first word and settles the one-time hint", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  const press = async (b) => { await p.locator(`#pad [data-b="${b}"]`).click(); await p.waitForTimeout(20); };
  const title = async () => {
    await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
    let f;
    await until(p, async () => {
      f = p.frames().find((x) => x !== p.mainFrame());
      return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
    }, "the title screen");
    await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
    return f;
  };
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=zh`, { waitUntil: "load" });
  /* learn round 1's grid once, then open it again as a finished round on a save with no bookTip */
  await p.evaluate(() => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: { round: 1, cleared: 0, taught: true } })));
  await p.reload({ waitUntil: "load" });
  let f = await title();
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 1), "round 1");
  const placed = await f.evaluate(() => game.placed.map((x) => x.word));
  assert.ok(placed.length >= 2, "the grid has words to walk through: " + placed.join(" "));
  await p.evaluate((s) => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: s })),
    { round: 1, cleared: 0, taught: true, hints: 0, done: placed });
  await p.reload({ waitUntil: "load" });
  f = await title();
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "done"), "the finished round's card");
  /* this page load has no word book grant, as the handheld's first add does not, so the ribbon starts hollow */
  await p.waitForTimeout(1200);          /* the round's lookups and the card's inBook share the 10-a-second window */
  const markOn = (i) => f.evaluate((i) => document.querySelectorAll("#cover-list li")[i].querySelector(".mark").classList.contains("book"), i);
  assert.equal(await markOn(0), false, "without a grant the row is hollow");
  /* the first selection is a tap on the right 44 px: it asks once, then adds the word */
  const row = f.locator("#cover-list li").first();
  const box = await row.boundingBox();
  await row.tap({ position: { x: box.width - 22, y: box.height / 2 } });
  await p.waitForSelector("#wordbookyes", { state: "visible" });
  await p.click("#wordbookyes");
  await until(p, async () => new RegExp("dict\\.add " + placed[0] + " -> saved").test(await p.textContent("#log")), "the tap's word to be added");
  await until(p, () => markOn(0), "the ribbon to fill from the tap");
  const saved = await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null);
  assert.equal(saved && saved.bookTip, true, "a tap add remembers the one-time hint");
  /* Down to another word: with bookTip set the meaning shows; without the add's flag the hint would take the box */
  await press("down");
  const detail = await f.evaluate(() => document.getElementById("cover-detail").textContent);
  assert.ok(detail.length > 0, "the next word shows its line");
  assert.notEqual(detail, "A 收进生词本 · B 移出", "the tap's add settled the hint for the card");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

test("crossing: in English the line under the grid is an English definition", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t, { locale: "en-US" });
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=en`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
  }, "the title screen");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(200);
  /* the shared title paints the English name and its line over the picture */
  const enTitle = await f.evaluate(() => {
    const root = document.documentElement, c = document.getElementById("lotitle");
    const r = c.getBoundingClientRect(), info = game.title;
    return {
      info,
      size: [root.clientWidth, root.clientHeight],
      canvas: [r.left, r.top, r.width, r.height],
      pixels: [c.width, c.height],
      oldArt: !!document.getElementById("title-art"),
    };
  });
  assert.deepEqual(enTitle.size, [331, 359]);
  assert.deepEqual(enTitle.canvas, [0, 0, 331, 359], "the English title canvas fills the stage too");
  assert.deepEqual(enTitle.pixels, [331, 359]);
  assert.equal(enTitle.oldArt, false, "the old framed picture is gone");
  assert.deepEqual(enTitle.info.items.map((i) => i.label), ["CONTINUE", "ROUNDS", "RANDOM", "HOW TO PLAY"]);
  assert.equal(enTitle.info.items[0].status, "ROUND 1");
  assert.equal(enTitle.info.items[2].reason, "Clear 30 levels to unlock", "the English locked item says why");
  assert.equal(enTitle.info.note, "Start at round 1");
  assert.equal(enTitle.info.hint, "A picks");
  await p.locator('#pad [data-b="start"]').click();
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "demo")).catch(() => false);
  }, "the first round and its demo");
  await until(p, () => f.evaluate(() => game.phase === "demoEnd"), "the demo to end on its your-turn card");
  await p.locator('#pad [data-b="a"]').click();
  await f.waitForFunction(() => game.phase === "play");
  /* the demo filled a word; with PAD.lang = en its line under the grid is the English definition */
  await until(p, async () => (await f.textContent("#note")).trim().length > 0, "the English line");
  const note = (await f.textContent("#note")).trim();
  assert.ok(!/[\u4e00-\u9fff]/.test(note), "the line is English, not Chinese: " + note);
  assert.match(note, /[A-Za-z]/, "the line has an English definition: " + note);
  /* the ? page is near full: the new tap sentence must not make it scroll at 331x359 */
  await f.click("#help");
  await f.waitForFunction(() => game.phase === "help");
  const help = await f.evaluate(() => {
    const el = document.getElementById("cover");
    return { scroll: el.scrollHeight, client: el.clientHeight };
  });
  assert.ok(help.scroll <= help.client, "the English help does not scroll: " + JSON.stringify(help));
  await p.locator('#pad [data-b="b"]').click();
  await f.waitForFunction(() => game.phase === "play");
  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- 拼字格 / Crossing: a 1.5.0 save, a replay, and PAD.dict's ten-a-second window ---------- */
test("crossing: an old save, a replay and a quick re-entry", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=zh`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  const press = async (b) => { await p.locator(`#pad [data-b="${b}"]`).click(); await p.waitForTimeout(20); };
  const open = async (save) => {
    await p.evaluate((s) => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: s })), save);
    await p.reload({ waitUntil: "load" });
    await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
    await until(p, async () => {
      f = p.frames().find((x) => x !== p.mainFrame());
      return f && await f.evaluate(() => !!(window.game && window.game.phase === "title")).catch(() => false);
    }, "the title screen");
    await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
    await p.waitForTimeout(100);
  };
  const titles = () => f.evaluate(() => game.title.items.map((li) => li.label + (li.status ? " · " + li.status : "")));
  const pickerCells = () => f.evaluate(() => [...document.querySelectorAll("#cover-list li")].map((li) => ({
    n: +li.textContent,
    cleared: li.classList.contains("cleared"),
    next: li.classList.contains("next"),
    locked: li.classList.contains("locked"),
  })));

  /* a. a 1.5.0 save has no cleared: every round before its round was cleared, so the title continues at 6 */
  await open({ round: 6, taught: true, hints: 1, done: [] });
  assert.equal((await titles())[0], "继续 · 第 6 关", "a save without cleared continues at its round");
  await press("down");
  await press("a");
  await f.waitForFunction(() => game.phase === "pick");
  const pk = await pickerCells();
  for (let n = 1; n <= 5; n++) assert.equal(pk[n - 1].cleared, true, "round " + n + " is cleared");
  assert.equal(pk[5].next, true, "round 6 is the one to play");
  assert.equal(pk[6].locked, true, "round 7 is locked");

  /* b. a replay says so, and leaving it leaves the main line at round 3 / cleared 2 */
  await open({ round: 3, cleared: 2, taught: true, hints: 0, done: [] });
  await press("down");
  await press("a");
  await f.waitForFunction(() => game.phase === "pick");
  await press("left");
  await press("left");                 /* 2, then 1: a cleared round */
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 1), "the replay of round 1");
  assert.equal(await f.textContent("#round"), "第 1 关 · 重玩", "the header marks the replay");
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  await press("right");                /* the cursor opens on STAY: step to LEAVE */
  await press("a");
  await f.waitForFunction(() => game.phase === "title");
  const kept = await p.evaluate(() => JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game);
  assert.equal(kept.round, 3, "the replay did not lower round");
  assert.equal(kept.cleared, 2, "the replay did not lower cleared");

  /* c. a quick re-entry waits out PAD.dict's window instead of opening on the error card */
  await open({ round: 2, cleared: 1, taught: true, hints: 0, done: [] });
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 2), "round 2");
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  await press("right");
  await press("a");
  await f.waitForFunction(() => game.phase === "title");
  await p.waitForTimeout(350);        /* the title's tap guard after the leave */
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 2), "the quick re-entry to reach play");

  /* d. a save that already has bookTip true: the card's first word selection shows its meaning, not the hint */
  const placed2 = await f.evaluate(() => game.placed.map((x) => x.word));
  await p.evaluate((s) => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: s })),
    { round: 2, cleared: 1, taught: true, hints: 0, done: placed2, bookTip: true });
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && window.game.phase === "title")).catch(() => false);
  }, "the title after the bookTip reload");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(100);
  await press("a");
  await until(p, () => f.evaluate(() => game.phase === "done"), "the finished round's card");
  await press("down");
  await p.waitForTimeout(200);
  const noTip = await f.evaluate(() => document.getElementById("cover-detail").textContent);
  assert.ok(noTip.length > 0, "the word's meaning is in the detail box");
  assert.notEqual(noTip, "A 收进生词本 · B 移出", "a save with bookTip true never shows the hint again");

  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- 拼字格 / Crossing: HOW TO PLAY is a fixed practice round, not the text page, and leaves the save alone ---------- */
test("crossing: HOW TO PLAY runs the fixed practice round and leaves the save alone", { skip, timeout: 90000 }, async (t) => {
  const { p, errors } = await page(t);
  const press = async (b) => { await p.locator(`#pad [data-b="${b}"]`).click(); await p.waitForTimeout(20); };
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=zh`, { waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  let f;
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
  }, "the title screen");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(150);
  /* the injected save uses save()'s own key order and every value save() will write back, so the bytes can be compared */
  const injected = { round: 3, hints: 2, done: [], taught: true, cleared: 2, random: 0, bookTip: true };
  await p.evaluate((s) => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: s })), injected);
  await p.reload({ waitUntil: "load" });
  await p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
  }, "the title after the save");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(150);
  const readSave = async () => (await p.evaluate(() => (JSON.parse(localStorage.getItem("lopda-dev:crossing") || "{}").game) || null));
  const withoutTaught = (g) => { const c = Object.assign({}, g); delete c.taught; return c; };
  const beforeSave = withoutTaught(await readSave());
  const wordsCallsBefore = ((await p.textContent("#log")).match(/dict\.words/g) || []).length;
  /* HOW TO PLAY is still the fourth item; the pad rolls to it and A starts the practice round */
  const helpRow = await f.evaluate(() => game.title.items[3]);
  assert.equal(helpRow.label, "玩法", "the fourth item is still HOW TO PLAY");
  const enterPractice = async () => {
    /* roll from wherever the menu stands, as a player would, and let the roll finish before A */
    const at = await f.evaluate(() => game.title.index);
    for (let k = at; k < 3; k++) await press("down");
    await p.waitForTimeout(200);       /* the menu's roll */
    assert.equal(await f.evaluate(() => game.title.index), 3, "the menu rolled to HOW TO PLAY");
    await press("a");
    await until(p, () => f.evaluate(() => game.phase === "demo"), "the practice demo");
  };
  await enterPractice();
  const head = await f.evaluate(() => {
    const badge = document.getElementById("round"), hint = document.getElementById("hint"), help = document.getElementById("help");
    const root = document.documentElement, box = badge.getBoundingClientRect();
    return {
      badge: badge.textContent, cls: badge.className,
      hintHidden: hint.hidden, hintDisplay: getComputedStyle(hint).display,
      helpHidden: help.hidden, helpDisplay: getComputedStyle(help).display,
      mode: game.mode, round: game.round, seed: game.seed, wheel: game.wheel.join(""),
      placed: game.placed.map((q) => q.word),
      positions: game.placed.map((q) => ({ word: q.word, r: q.r, c: q.c, dir: q.dir })),
      size: [root.clientWidth, root.clientHeight],
      fit: box.top >= 0 && box.left >= 0 && box.bottom <= root.clientHeight && box.right <= root.clientWidth,
    };
  });
  assert.equal(head.badge, "练习", "the practice badge takes the round number's place");
  assert.equal(head.cls, "badge", "it uses the random badge's inverted look");
  assert.equal(head.hintHidden, true, "HINT is hidden during practice");
  assert.equal(head.hintDisplay, "none", "the hidden HINT button takes no room");
  assert.equal(head.helpHidden, true, "the ? page is hidden during practice");
  assert.equal(head.helpDisplay, "none", "the hidden ? button takes no room");
  assert.equal(head.mode, "practice");
  assert.equal(head.round, 1, "practice is not a saved round number");
  assert.equal(head.seed, "star", "the practice wheel is the fixed seed");
  assert.deepEqual(head.placed, ["star", "rats", "arts", "tar"], "the fixed grid is the same every time");
  assert.deepEqual(head.positions, [
    { word: "star", r: 1, c: 1, dir: "h" },
    { word: "rats", r: 0, c: 3, dir: "v" },
    { word: "arts", r: 3, c: 0, dir: "h" },
    { word: "tar", r: 2, c: 0, dir: "v" },
  ], "the practice grid's cells");
  assert.deepEqual(head.size, [331, 359]);
  assert.equal(head.fit, true, "the badge stays inside 331x359");
  assert.equal(((await p.textContent("#log")).match(/dict\.words/g) || []).length, wordsCallsBefore,
    "practice never asks PAD.dict.words: the words are fixed");

  /* B before practice has begun leaves it at once, with no confirm and without touching the save */
  await press("b");
  await f.waitForFunction(() => game.phase === "title");
  assert.equal(await f.evaluate(() => game.mode), "fixed", "leaving practice clears its mode");
  assert.deepEqual(withoutTaught(await readSave()), beforeSave, "B during the practice demo leaves the save alone");
  await p.waitForTimeout(400);          /* the title's tap guard has run out */

  /* the demo runs even though the save says taught, and ends on the your-turn card */
  await enterPractice();
  await until(p, () => f.evaluate(() => game.phase === "demoEnd"), "the practice demo to end on its card");
  const demoCard = await f.evaluate(() => ({
    text: document.getElementById("cover-text").textContent,
    button: document.getElementById("cover-btn").textContent,
    done: game.done.slice(),
  }));
  assert.match(demoCard.text, /^拼对了/, "the demo ends on the usual your-turn card");
  assert.equal(demoCard.button, "开始");
  assert.equal(demoCard.done.length, 1, "the demo filled one word");
  assert.equal(demoCard.done[0], "tar", "the demo spells the shortest grid word that is not the seed");
  await press("start");
  await f.waitForFunction(() => game.phase === "play");

  /* (a) mid-play, B asks; the cursor opens on STAY, so step to LEAVE and A returns to the title without saving */
  await press("b");
  await f.waitForFunction(() => game.phase === "leave");
  assert.match(await f.textContent("#cover-text"), /回到主界面/);
  await press("right");
  await press("a");
  await f.waitForFunction(() => game.phase === "title");
  assert.equal(await f.evaluate(() => game.mode), "fixed", "the leave also clears the practice mode");
  assert.deepEqual(withoutTaught(await readSave()), beforeSave, "leaving mid-play saved nothing new");
  await p.waitForTimeout(400);

  /* a third visit completes the round; a practice-list word outside the grid is a bonus for the message only */
  await enterPractice();
  await until(p, () => f.evaluate(() => game.phase === "demoEnd"), "the third practice demo to end");
  await press("start");
  await f.waitForFunction(() => game.phase === "play");
  const grid = head.placed;
  const bonus = ["sat", "rat", "art"].find((w) => !grid.includes(w));
  assert.ok(bonus, "the practice list has a word outside the grid: " + grid.join(" "));
  const hintsBefore = await f.evaluate(() => game.hints);
  await press("right");
  const typeWord = async (word) => {
    for (const ch of word) {
      for (let k = 0; ; k++) {
        const go = await f.evaluate((ch) => {
          const want = game.wheel.findIndex((c, i) => c === ch && game.entry.indexOf(i) < 0);
          if (want === game.cursor) return null;
          const seen = { [game.cursor]: true }, queue = [[game.cursor, null]];
          while (queue.length) {
            const [at, first] = queue.shift();
            for (const b of ["up", "down", "left", "right"]) {
              const to = game.aim(at, b);
              if (seen[to]) continue;
              if (to === want) return first || b;
              seen[to] = true; queue.push([to, first || b]);
            }
          }
          return "none";
        }, ch);
        assert.notEqual(go, "none", "every letter can be reached with the arrows");
        if (!go) break;
        assert.ok(k < 4, "the arrows reach " + ch + " within a few presses");
        await press(go);
      }
      await press("a");
    }
  };
  await typeWord(bonus);
  await press("start");
  await until(p, () => f.evaluate((w) => game.done.indexOf(w) >= 0, bonus), "the bonus word to count");
  const bonusNow = await f.evaluate(() => ({
    hints: game.hints, hidden: document.getElementById("hint").hidden,
    note: document.getElementById("note-text").textContent,
  }));
  assert.equal(bonusNow.hints, hintsBefore, "a practice bonus adds no hint");
  assert.match(bonusNow.note, /奖励词/, "the bonus word still says so");
  assert.deepEqual(withoutTaught(await readSave()), beforeSave, "the bonus word did not save anything");

  /* the rest of the grid with the keys: the usual blink and tune, then the practice card */
  for (const w of grid.filter((x) => !demoCard.done.includes(x))) {
    await typeWord(w);
    await press("start");
    await until(p, () => f.evaluate((w) => game.done.indexOf(w) >= 0, w), "the word " + w + " to fill in");
    await p.waitForTimeout(1100);
  }
  await until(p, () => f.evaluate(() => game.phase === "practice"), "the practice card");
  const card = await f.evaluate(() => {
    const root = document.documentElement, cover = document.getElementById("cover"), text = document.getElementById("cover-text");
    const btn = document.getElementById("cover-btn"), r = btn.getBoundingClientRect();
    return {
      text: text.textContent, button: btn.textContent, plain: !cover.classList.contains("done"),
      hintHidden: document.getElementById("hint").hidden, helpHidden: document.getElementById("help").hidden,
      size: [root.clientWidth, root.clientHeight],
      fit: r.top >= 0 && r.left >= 0 && r.bottom <= root.clientHeight && r.right <= root.clientWidth,
      scroll: cover.scrollHeight, client: cover.clientHeight,
      btn: { l: r.left, t: r.top, r: r.right, b: r.bottom },
    };
  });
  assert.match(card.text, /^会玩了！/, "the card's title");
  assert.match(card.text, /方向键选字母，A 加上，B 删掉一个，START 提交，SELECT 打乱。/);
  assert.match(card.text, /结算卡上 A 收进生词本，B 移出。/);
  assert.match(card.text, /关卡里没输入字母时按 B 回主界面。/);
  assert.equal(card.button, "回主界面", "one button goes back to the title");
  assert.equal(card.plain, true, "the practice card uses the plain cover, not the results card");
  assert.equal(card.hintHidden, true, "HINT stays hidden through the card");
  assert.equal(card.helpHidden, true, "? stays hidden through the card");
  assert.deepEqual(card.size, [331, 359]);
  assert.equal(card.fit, true, "the card's button stays inside 331x359");
  assert.ok(card.scroll <= card.client, "the practice card needs no scrolling: " + card.scroll + " <= " + card.client);

  /* (d) the card's button closes onto the title; a tap at the same spot within the guard is that same press,
     not a pick. A raw mouse click dispatches at once; Playwright's tap would outlast the 300 ms guard. */
  await f.locator("#cover-btn").tap();
  const titleBox = await f.locator("#lotitle").boundingBox();
  await p.mouse.click(titleBox.x + (card.btn.l + card.btn.r) / 2, titleBox.y + (card.btn.t + card.btn.b) / 2);
  await p.waitForTimeout(100);
  assert.equal(await f.evaluate(() => game.phase), "title", "the tap under the old button opens nothing");
  assert.equal(await f.evaluate(() => game.title.index), 3, "the menu stays on HOW TO PLAY");
  assert.equal(await f.evaluate(() => game.mode), "fixed", "closing the card clears the practice mode");
  assert.deepEqual(withoutTaught(await readSave()), beforeSave, "practice leaves round, cleared, hints, done, random and bookTip untouched");
  const kept = await readSave();
  assert.equal(kept.round, 3);
  assert.equal(kept.cleared, 2);
  assert.equal(kept.hints, 2);
  assert.deepEqual(kept.done, []);
  assert.equal(kept.random, 0);
  assert.equal(kept.bookTip, true);

  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});

/* ---------- 拼字格 / Crossing: a drag takes the letters its path passes, and the crowded ring's middle letter stays out ---------- */
test("crossing: a drag along a chord skips the middle letter, and a fast step over a key still takes it", { skip, timeout: 60000 }, async (t) => {
  const { p, errors } = await page(t);
  const ready = () => p.waitForFunction(() => /loaded |load failed/.test(document.getElementById("log").textContent), null, { timeout: 5000 });
  await p.goto(`${base}/sdk/dev.html?app=registry/apps/crossing&lang=zh`, { waitUntil: "load" });
  await ready();
  /* round 41 uses a seven-letter seed: the crowded ring where a chord skips a letter about one key away */
  await p.evaluate(() => localStorage.setItem("lopda-dev:crossing", JSON.stringify({ game: { round: 41, cleared: 40, taught: true } })));
  await p.reload({ waitUntil: "load" });
  await ready();
  let f;
  await until(p, async () => {
    f = p.frames().find((x) => x !== p.mainFrame());
    return f && await f.evaluate(() => !!(window.game && game.phase === "title")).catch(() => false);
  }, "the title screen");
  await p.locator("#app").evaluate((el) => { el.style.width = "331px"; el.style.height = "359px"; el.style.flex = "none"; });
  await p.waitForTimeout(150);
  await p.locator('#pad [data-b="a"]').click();
  await until(p, () => f.evaluate(() => game.phase === "play" && game.round === 41), "round 41");
  const wheel = await f.evaluate(() => {
    const keys = [...document.querySelectorAll(".key")].map((el) => {
      const b = el.getBoundingClientRect();
      return { i: +el.getAttribute("data-i"), x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width };
    }).sort((a, b) => a.i - b.i);
    const wr = document.getElementById("wheel").getBoundingClientRect();
    const br = document.getElementById("board").getBoundingClientRect();
    const sr = document.getElementById("stage").getBoundingClientRect();
    return {
      letters: game.wheel.slice(),
      ringR: game.wheelR,
      wheelW: wr.width,
      center: { x: wr.left + wr.width / 2, y: wr.top + wr.height / 2 },
      keyRadius: getComputedStyle(document.querySelector(".key")).borderRadius,
      keys,
      board: { l: br.left, r: br.right, t: br.top, b: br.bottom },
      stage: { l: sr.left, r: sr.right, t: sr.top, b: sr.bottom },
      size: [document.documentElement.clientWidth, document.documentElement.clientHeight],
    };
  });
  assert.equal(wheel.letters.length, 7, "round 41's seed has seven letters, the crowded ring this test needs");
  assert.equal(wheel.keys.length, 7, "one key per letter");
  /* the approved smallest-screen shape: a wheel that grew into the board's width, round keys with room to spare */
  assert.ok(wheel.wheelW >= 176, "the wheel is at least 176 px wide at 331x359: " + wheel.wheelW.toFixed(1));
  assert.equal(wheel.keyRadius, "50%", "every key is a circle");
  const ringGaps = wheel.keys.map((k, i) => {
    const q = wheel.keys[(i + 1) % wheel.keys.length];
    return Math.hypot(q.x - k.x, q.y - k.y) - k.w;
  });
  assert.ok(ringGaps.every((g) => g >= 10),
    "neighbouring circles keep at least 10 px apart at 331x359: " + ringGaps.map((g) => g.toFixed(1)).join(" / "));
  assert.ok(wheel.board.l >= 0 && wheel.board.r <= wheel.size[0],
    "the board stays inside the app's width: " + wheel.board.l.toFixed(1) + ".." + wheel.board.r.toFixed(1) + " of " + wheel.size[0]);
  assert.ok(wheel.board.l >= wheel.stage.l - 0.5 && wheel.board.r <= wheel.stage.r + 0.5 &&
    wheel.board.t >= wheel.stage.t - 0.5 && wheel.board.b <= wheel.stage.b + 0.5,
    "the board stays inside the stage: board " + JSON.stringify(wheel.board) + " in stage " + JSON.stringify(wheel.stage));
  const box = await p.locator("#app").boundingBox();
  const at = (i, dx = 0, dy = 0) => ({ x: box.x + wheel.keys[i].x + dx, y: box.y + wheel.keys[i].y + dy });
  const entry = () => f.textContent("#entry");
  const letters = (ids) => ids.map((i) => wheel.letters[i].toUpperCase()).join("");
  /* the app's own distance from a point to the step's segment, for the premise checks below */
  const segDist = (q, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y);
  };
  /* the catch radius the app computes from the real ring (the bowed legs' premise below must sit outside it) */
  const catchRadius = Math.max(12, Math.min(24,
    Math.round(0.62 * wheel.ringR * (1 - Math.cos(2 * Math.PI / wheel.letters.length)))));
  const firstChord = Math.hypot(wheel.keys[1].x - wheel.keys[0].x, wheel.keys[1].y - wheel.keys[0].y);
  const measuredR = firstChord / (2 * Math.sin(Math.PI / wheel.letters.length));
  assert.ok(Math.abs(wheel.ringR - measuredR) <= 1,
    "game.wheelR is the ring the keys sit on: " + wheel.ringR + " vs " + measuredR.toFixed(1) + " measured");
  /* Seven letters crowd the ring: the two middle rows' partner sits straight across. Left from the upper
     middle letter takes the lower right one, and Right from the lower middle takes the upper left one; the
     old weaker sideways penalty sent those four presses diagonally to the wrong row. */
  const aimed = await f.evaluate(() => ({
    "1 left": game.aim(1, "left"), "2 left": game.aim(2, "left"),
    "5 right": game.aim(5, "right"), "6 right": game.aim(6, "right"),
  }));
  assert.deepEqual(aimed, { "1 left": 6, "2 left": 5, "5 right": 2, "6 right": 1 },
    "with seven letters the middle rows' partner is straight across");

  /* (a) A straight chord passes 25.9 px from key 3's middle, outside the catch radius, so it proves nothing.
     Bow the path outward toward key 3, through a midpoint on the wheel-centre-to-key-3 line at catchRadius + 4 px
     from key 3 (on the centre side): both legs must still leave key 3's element out. */
  const towardCentre = (d) => {
    const dx = wheel.center.x - wheel.keys[3].x, dy = wheel.center.y - wheel.keys[3].y;
    const len = Math.hypot(dx, dy);
    return { x: wheel.keys[3].x + (dx / len) * d, y: wheel.keys[3].y + (dy / len) * d };
  };
  const outMid = towardCentre(catchRadius + 4);
  assert.ok(Math.abs(Math.hypot(outMid.x - wheel.center.x, outMid.y - wheel.center.y) - (wheel.ringR - catchRadius - 4)) <= 1.5,
    "the bowed midpoint sits between the wheel's centre and key 3");
  const leg2 = segDist(wheel.keys[3], wheel.keys[2], outMid);
  const leg4 = segDist(wheel.keys[3], outMid, wheel.keys[4]);
  assert.ok(leg2 > catchRadius && leg4 > catchRadius,
    "the bowed legs pass " + leg2.toFixed(1) + " and " + leg4.toFixed(1) + " px from key 3's middle, outside the " + catchRadius + " px catch radius");
  await p.mouse.move(at(2).x, at(2).y);
  await p.mouse.down();
  await p.mouse.move(box.x + outMid.x, box.y + outMid.y, { steps: 8 });
  await p.mouse.move(at(4).x, at(4).y, { steps: 8 });
  assert.equal(await entry(), letters([2, 4]), "the bowed path takes only its two ends");
  let on = await f.evaluate(() => [...document.querySelectorAll(".key")].map((el) => el.classList.contains("on")));
  assert.equal(on[3], false, "key 3's element is not marked on");
  assert.deepEqual([on[2], on[4]], [true, true], "the bowed path's two ends are the picked letters");
  await p.mouse.up();
  await until(p, async () => (await entry()) === "", "the two-letter word to be refused");

  /* The same bow with its midpoint at catchRadius - 4 px from key 3, from key 4 to key 2 (reversed, so the
     word is ARE and not the ERA that step (b) needs): now the legs pass inside the catch radius and key 3
     must come in, between its two neighbours. This proves the radius on both sides. */
  const inMid = towardCentre(catchRadius - 4);
  await p.mouse.move(at(4).x, at(4).y);
  await p.mouse.down();
  await p.mouse.move(box.x + inMid.x, box.y + inMid.y, { steps: 8 });
  await p.mouse.move(at(2).x, at(2).y, { steps: 8 });
  assert.equal(await entry(), letters([4, 3, 2]), "a midpoint inside the catch radius takes key 3");
  await p.mouse.up();
  await until(p, async () => (await entry()) === "", "the three-letter word to be submitted");

  /* (b) through the middles of three neighbouring keys: all three, in the order the finger reaches them.
     These three letters spell ERA, a bonus word in round 41: releasing adds it and one hint, so the "land"
     message is honest. It only changes the done list and hints; the wheel and its key positions stay put,
     which is all (c) reads. */
  const hintsBefore = await f.evaluate(() => game.hints);
  await p.mouse.move(at(2).x, at(2).y);
  await p.mouse.down();
  await p.mouse.move(at(3).x, at(3).y, { steps: 6 });
  await p.mouse.move(at(4).x, at(4).y, { steps: 6 });
  assert.equal(await entry(), letters([2, 3, 4]), "three neighbouring letters, in order");
  await p.mouse.up();
  await until(p, async () => (await entry()) === "", "the ERA bonus word to be submitted");
  assert.equal(await f.evaluate(() => game.hints), hintsBefore + 1, "ERA is a bonus word in round 41: it adds one hint");

  /* (c) one big jump with no pointermove over the middle key: the step runs from key 0's middle through
     key 1 to a landing point past it, so the segment check is the only way key 1 can come in. The landing
     point is farther from every key's middle than the catch radius, so it cannot pick one by itself. The
     wheel is unchanged by (b), so its measured keys still apply. */
  const land = {
    x: wheel.keys[1].x + 0.8 * (wheel.keys[1].x - wheel.keys[0].x),
    y: wheel.keys[1].y + 0.8 * (wheel.keys[1].y - wheel.keys[0].y),
  };
  const gaps = wheel.keys.map((k) => Math.hypot(k.x - land.x, k.y - land.y));
  assert.ok(gaps.every((d) => d > catchRadius),
    "the landing point stays " + Math.min(...gaps).toFixed(1) + " px from every key's middle, outside the catch radius");
  const view = await f.evaluate(() => [document.documentElement.clientWidth, document.documentElement.clientHeight]);
  assert.ok(land.x > 0 && land.y > 0 && land.x < view[0] && land.y < view[1], "the jump ends inside the app");
  await p.mouse.move(at(0).x, at(0).y);
  await p.mouse.down();
  await p.mouse.move(box.x + land.x, box.y + land.y, { steps: 1 });
  assert.equal(await entry(), letters([0, 1]), "the jump over the middle key still takes it");
  assert.deepEqual(await f.evaluate(() => game.entry.slice()), [0, 1], "key 0 then key 1, though no pointermove ended near key 1");
  await p.mouse.up();
  await until(p, async () => (await entry()) === "", "the two-letter word to be refused");

  /* (d) the first press of a drag is forgiving: 20 px from a key's middle, outside its visible circle and
     outward away from the wheel's centre and neighbours, must still take that key. (The step above may have
     started a shake; wait for it, because its few pixels at the edge of keyNear's 22 px would matter here.) */
  await p.waitForTimeout(300);
  const pressKey = 1;
  const outward = {
    x: wheel.keys[pressKey].x - wheel.center.x,
    y: wheel.keys[pressKey].y - wheel.center.y,
  };
  const outLen = Math.hypot(outward.x, outward.y);
  const firstPress = {
    x: wheel.keys[pressKey].x + (outward.x / outLen) * 20,
    y: wheel.keys[pressKey].y + (outward.y / outLen) * 20,
  };
  assert.ok(20 > wheel.keys[pressKey].w / 2,
    "the press sits outside the key's visible " + wheel.keys[pressKey].w + " px circle");
  assert.ok(Math.hypot(firstPress.x - wheel.center.x, firstPress.y - wheel.center.y) < wheel.wheelW / 2,
    "the press stays on the wheel");
  const nearestOther = Math.min(...wheel.keys.filter((k) => k.i !== pressKey).map((k) => Math.hypot(k.x - firstPress.x, k.y - firstPress.y)));
  assert.ok(nearestOther > 22, "no neighbour is within keyNear's 22 px of the press: " + nearestOther.toFixed(1));
  await p.mouse.move(box.x + firstPress.x, box.y + firstPress.y);
  await p.mouse.down();
  assert.equal(await entry(), letters([pressKey]), "a first press 20 px from a key's middle takes that key");
  await p.mouse.up();
  await until(p, async () => (await entry()) === "", "the one-letter press to clear");

  assert.deepEqual(errors.filter((e) => !SW_NOISE.test(e)), []);
});
