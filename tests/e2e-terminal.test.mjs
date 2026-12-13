// 终端 / Terminal (runtime/apps/terminal.js): the M1 shell at the smallest screen, the three commands,
// history, the chin pad, HOME and zh/en. Needs Playwright, which the repo does not depend on, so it skips
// without it:
//   npm i --no-save playwright && npx playwright install chromium && node --test tests/e2e-terminal.test.mjs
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
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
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
  browser = await launchChromium(pw);
});
after(async () => { await browser?.close(); server?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (p) => p.locator("#term-out").textContent();
const seen = (p, text) => p.waitForFunction((s) => document.getElementById("term-out").textContent.includes(s), text, { timeout: 8000 });
/* the last rendered scrollback row: the prompt row is the one before it, so it can never satisfy an echo check */
const lastLine = (p) => p.locator("#term-out .term-line").last().textContent();
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
/* press and hold a chin key (the terminal's HOME is hold-to-leave in M4) */
async function holdKey(page, selector, ms) {
  const r = await page.locator(selector).boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

/* the input is a real <input>: fill it, then Enter, as a phone keyboard would */
async function submit(p, line) {
  await p.fill("#term-input", line);
  await p.press("#term-input", "Enter");
}

async function openTerm(t, opts = {}) {
  const { init, ...context } = opts;
  const p = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true, locale: "en-US", ...context });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  if (init) await p.addInitScript(init);
  await p.goto(`${base}/runtime/?app=terminal&debug`, { waitUntil: "load" });
  await p.waitForSelector("#v-terminal:not([hidden])", { timeout: 15000 });
  await p.waitForFunction(() => window.LP && document.getElementById("term-out") &&
    document.getElementById("term-out").textContent.trim().length > 0, null, { timeout: 15000 });
  const key = async (...bs) => {
    for (const b of bs) {
      await p.evaluate((x) => { window.LOPDA_DEBUG.setButton(x, true); window.LOPDA_DEBUG.setButton(x, false); }, b);
      await sleep(80);
    }
  };
  return { p, errors, key };
}

test("terminal: 331 x 359, one scroll region, header/input/Done in view, and the welcome", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const welcome = await page.evaluate(() => {
    const out = document.getElementById("term-out");
    return {
      title: document.getElementById("term-title").textContent.trim(),
      version: document.getElementById("term-version").textContent.trim(),
      text: out.textContent,
      wantTitle: LP.tr("term.title"),
      wantWelcome: LP.tr("term.welcome.title"),
      wantHint: LP.tr("term.welcome.hint"),
      wantPh: document.getElementById("term-input").placeholder,
    };
  });
  assert.equal(welcome.title, welcome.wantTitle, "the header names the program");
  assert.ok(welcome.text.includes(welcome.wantWelcome), "the welcome title is on the scrollback");
  assert.ok(welcome.text.includes(welcome.wantHint), "the welcome hint is on the scrollback");
  assert.ok(welcome.version.length > 0, "the header shows a version");
  assert.equal(welcome.wantPh, await page.evaluate(() => LP.tr("term.input.ph")));

  /* the smallest handheld screen: an iPhone SE in a browser tab (331 x 359 with the chin pad) */
  await page.setViewportSize({ width: 375, height: 587 });
  await page.waitForTimeout(150);
  const small = await page.evaluate(() => {
    const s = document.getElementById("screen"), v = document.getElementById("v-terminal");
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const input = r("term-input"), bar = r("term-bar"), view = v.getBoundingClientRect();
    return {
      screen: [s.clientWidth, s.clientHeight],
      view: { sw: v.scrollWidth, cw: v.clientWidth, sh: v.scrollHeight, ch: v.clientHeight },
      page: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
      inputIn: input.top >= view.top - 1 && input.bottom <= view.bottom + 1 && input.height >= 43.5,
      barIn: bar.top >= view.top - 1 && bar.bottom <= view.bottom + 1 && bar.height > 0,
    };
  });
  assert.deepEqual(small.screen, [331, 359], "the smallest LCD");
  assert.ok(small.view.sw <= small.view.cw + 1, "the view has no sideways scroll");
  assert.ok(small.view.sh <= small.view.ch + 1, "the view itself does not scroll");
  assert.ok(small.page.sw <= small.page.cw + 1, "the page has no sideways scroll");
  assert.ok(small.page.sh <= small.page.ch + 1, "the page has no vertical scroll");
  assert.ok(small.inputIn, "the 44 px input row sits inside the view");
  assert.ok(small.barIn, "the header sits inside the view");
  assert.equal(await page.locator("#term-done").isVisible(), true, "Done is always reachable");
  assert.equal(await page.locator("#term-stop").count(), 1, "the Stop control exists in the input row");
  assert.equal(await page.locator("#term-input").isVisible(), true);
  assert.equal(await page.locator("#term-title").isVisible(), true);

  await page.locator("#screen").screenshot({ path: "/tmp/lopda-terminal-331.png" });

  /* fill the scrollback, then prove #term-out is the only thing that scrolls */
  for (let i = 0; i < 8; i++) await submit(page, "help");
  await page.waitForFunction(() => {
    const o = document.getElementById("term-out");
    return o.scrollHeight > o.clientHeight + 1;
  }, null, { timeout: 8000 });
  const scrolls = await page.evaluate(() => {
    const v = document.getElementById("v-terminal"), list = [];
    for (const e of [v, ...v.querySelectorAll("*")]) {
      if (e.hidden || e.closest("[hidden]") || !e.getClientRects().length) continue;
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) list.push(e.id || e.className || e.nodeName);
    }
    return list;
  });
  assert.ok(scrolls.includes("term-out"), "the output scrolls: " + JSON.stringify(scrolls));
  assert.deepEqual(scrolls.filter((x) => x !== "term-out"), [], "the output is the only scrolling region");
  assert.deepEqual(errors, []);
});

test("terminal: help, echo, clear and an unknown command through the input", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);

  await submit(page, "echo hello terminal");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "hello terminal";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "hello terminal", "the echoed line, not the prompt line");

  await submit(page, 'echo "hello world"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "hello world";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "hello world", "M2 groups a quoted argument into one word");

  await submit(page, "help");
  const summary = await page.evaluate(() => [LP.tr("term.cmd.echo.summary"), LP.tr("term.cmd.clear.summary"), LP.tr("term.cmd.help.summary")]);
  await seen(page, summary[0]);
  for (const s of summary) assert.ok((await out(page)).includes(s), "help lists: " + s);
  for (const name of ["help", "clear", "echo"]) assert.ok((await out(page)).includes(name), name + " is listed");

  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  assert.equal((await out(page)).trim(), "", "clear empties the scrollback");

  await submit(page, "no-such-command-xyz");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && /not found/i.test(l[l.length - 1].textContent);
  }, null, { timeout: 8000 });
  assert.match(await lastLine(page), /not found/i);
  assert.deepEqual(errors, []);
});

test("terminal: quoted words, escaped operators, ; and && follow the M2 grammar", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);

  /* quotes and escapes keep an operator or a space as one literal word */
  await submit(page, 'echo "a|b;c>d&&e"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "a|b;c>d&&e";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "a|b;c>d&&e", "quoted operators are text");

  await submit(page, String.raw`echo a\|b`);
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "a|b";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "a|b", "an escaped pipe is text");

  /* ; runs both commands, in order */
  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await submit(page, "echo one; echo two");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length >= 2 && l[l.length - 2].textContent === "one" && l[l.length - 1].textContent === "two";
  }, null, { timeout: 8000 });

  /* && runs the next command after success */
  await submit(page, "echo yes && echo after");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length >= 2 && l[l.length - 2].textContent === "yes" && l[l.length - 1].textContent === "after";
  }, null, { timeout: 8000 });

  /* && skips after a failure, until ; resets the chain */
  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await submit(page, "no-such-command-xyz && echo skipped-line; echo reset-line");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "reset-line";
  }, null, { timeout: 8000 });
  const lines = await page.evaluate(() => [...document.querySelectorAll("#term-out .term-line")].map((e) => e.textContent));
  assert.ok(lines.includes("reset-line"), "the ; branch ran");
  assert.equal(lines.includes("skipped-line"), false, "the && branch was skipped");
  assert.ok(lines.some((x) => /not found/i.test(x)), "the failure still explains itself");
  assert.deepEqual(errors, []);
});

test("terminal: an unterminated quote is a syntax error and the terminal keeps working", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const before = await page.locator("#term-out .term-line").count();
  await submit(page, 'echo "unterminated');
  await page.waitForFunction((n) => document.querySelectorAll("#term-out .term-line").length > n, before, { timeout: 8000 });
  assert.ok((await lastLine(page)).length > 0, "the error has a line on the scrollback");
  assert.equal(await page.locator("#v-terminal").isVisible(), true, "the terminal did not crash");

  await submit(page, "echo recovered");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "recovered";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "recovered", "the next command still runs");
  assert.deepEqual(errors, []);
});

test("terminal: Up and Down walk the command history", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await submit(page, "echo one");
  await seen(page, "one");
  await submit(page, "echo two");
  await seen(page, "two");

  await page.click("#term-input");
  await page.press("#term-input", "ArrowUp");
  assert.equal(await page.inputValue("#term-input"), "echo two", "Up recalls the newest command");
  await page.press("#term-input", "ArrowUp");
  assert.equal(await page.inputValue("#term-input"), "echo one");
  await page.press("#term-input", "ArrowDown");
  assert.equal(await page.inputValue("#term-input"), "echo two", "Down walks back towards the present");
  assert.deepEqual(errors, []);
});

test("terminal: the chin pad runs A (submit), B (clear the line) and START (help)", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors, key } = await openTerm(t);

  await page.fill("#term-input", "echo pad-a");
  await key("a");
  await seen(page, "pad-a");

  await page.fill("#term-input", "echo must-not-run");
  await key("b");
  assert.equal(await page.inputValue("#term-input"), "", "B clears the line");
  await page.press("#term-input", "Enter");
  await page.waitForTimeout(150);
  assert.ok(!(await out(page)).includes("must-not-run"), "the cleared line is never run");

  await submit(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
  await key("start");
  await seen(page, "help");
  assert.match(await out(page), /echo/);
  assert.deepEqual(errors, []);
});

test("terminal: Done gives the keyboard back and HOME still works", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.locator("#gamepad").isVisible(), true, "Terminal keeps the chin pad");
  await page.click("#term-input");
  assert.equal(await page.evaluate(() => document.activeElement.id), "term-input");
  assert.equal(await page.locator("#term-done").isVisible(), true);
  await page.click("#term-done");
  assert.notEqual(await page.evaluate(() => document.activeElement.id), "term-input", "the input gives up the focus");
  assert.equal(await page.locator("#home-key").isVisible(), true, "the HOME key is reachable again");
  /* M4: HOME is hold-to-leave on the terminal */
  await holdKey(page, "#home-key", 800);
  await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });
  assert.equal(await page.locator("#v-terminal").isVisible(), false);
  assert.equal(await page.locator("#gamepad").isVisible(), false, "HOME puts the chin pad away");
  assert.deepEqual(errors, []);
});

test("terminal: zh/en follow LP.setLang in the title and the input placeholder", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const read = () => page.evaluate(() => ({
    title: document.getElementById("term-title").textContent,
    ph: document.getElementById("term-input").placeholder,
    wantTitle: LP.tr("term.title"),
    wantPh: LP.tr("term.input.ph"),
  }));

  await page.evaluate(() => LP.setLang("en"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  const en = await read();
  assert.equal(en.title, en.wantTitle);
  assert.equal(en.ph, en.wantPh);

  await page.evaluate(() => LP.setLang("zh"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  const zh = await read();
  assert.equal(zh.title, zh.wantTitle);
  assert.equal(zh.ph, zh.wantPh);
  assert.notEqual(en.title, zh.title, "the title changes with the language");
  assert.notEqual(en.ph, zh.ph, "the placeholder changes with the language");

  /* the Chinese screen words, including the three command summaries help prints */
  assert.equal(await page.locator("#term-title").textContent(), "终端");
  assert.equal(await page.locator("#term-done").textContent(), "完成");
  assert.equal(await page.locator("#term-stop").textContent(), "停止", "Stop is hidden when idle, but it is translated");
  await submit(page, "help");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.includes("显示这份命令列表"), null, { timeout: 8000 });
  const zhHelp = await out(page);
  for (const words of ["命令", "显示这份命令列表", "清空屏幕", "原样打印文字"]) assert.ok(zhHelp.includes(words), "Chinese help has: " + words);

  await page.evaluate(() => LP.setLang("en"));
  await page.waitForFunction(() => {
    const t = document.getElementById("term-title"), i = document.getElementById("term-input");
    return t.textContent === LP.tr("term.title") && i.placeholder === LP.tr("term.input.ph");
  }, null, { timeout: 8000 });
  assert.equal(await page.locator("#term-title").textContent(), "Terminal");
  assert.deepEqual(errors, []);
});

test("terminal: the software keyboard keeps the header and input on the LCD and gives HOME back through Done", { skip, timeout: 60000 }, async (t) => {
  /* the smallest screen: 331 x 359 with the chin pad */
  const { p: page, errors } = await openTerm(t, { viewport: { width: 375, height: 587 } });
  await page.click("#term-input");
  /* let core's focusin fit run first; without a real keyboard it does not add .kb by itself */
  await page.waitForTimeout(150);
  try {
    /* simulate the phone keyboard exactly as core.js does: .kb and --vvh on <html> */
    await page.evaluate(() => {
      document.documentElement.classList.add("kb");
      document.documentElement.style.setProperty("--vvh", "300px");
    });
    const small = await page.evaluate(() => {
      const s = document.getElementById("screen");
      const v = document.getElementById("v-terminal").getBoundingClientRect();
      const bar = document.getElementById("term-bar").getBoundingClientRect();
      const input = document.getElementById("term-input").getBoundingClientRect();
      return {
        screenW: s.clientWidth,
        barIn: bar.top >= v.top - 1 && bar.bottom <= v.bottom + 1,
        inputIn: input.top >= v.top - 1 && input.bottom <= v.bottom + 1,
        page: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
      };
    });
    assert.equal(small.screenW, 331, "the keyboard is simulated on the 331 px LCD");
    assert.ok(small.barIn, "the header stays inside the terminal view while the keyboard is up");
    assert.ok(small.inputIn, "the input row stays inside the terminal view while the keyboard is up");
    assert.ok(small.page.sw <= small.page.cw + 1, "no sideways page scroll with the keyboard up");
    assert.ok(small.page.sh <= small.page.ch + 1, "no vertical page scroll with the keyboard up");
    assert.equal(await page.locator("#home-key").isVisible(), false, "the .kb rule puts HOME behind the keyboard");

    await page.click("#term-done");
    await page.waitForFunction(() => !document.documentElement.classList.contains("kb"), null, { timeout: 8000 });
    assert.equal(await page.locator("#home-key").isVisible(), true, "Done drops the keyboard and brings HOME back");
  } finally {
    await page.evaluate(() => {
      document.documentElement.classList.remove("kb");
      document.documentElement.style.removeProperty("--vvh");
    }).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal: Stop and Done are 44 x 44 CSS px targets", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.locator("#term-done").isVisible(), true);
  const done = await page.locator("#term-done").boundingBox();
  assert.ok(done, "Done has a box");
  assert.ok(done.width >= 43.5 && done.height >= 43.5, `Done is at least 44 x 44: ${done.width} x ${done.height}`);

  /* Stop is hidden while idle by design; this measures the control, it does not enter a busy state */
  try {
    await page.evaluate(() => { const s = document.getElementById("term-stop"); s.hidden = false; s.disabled = false; });
    const stop = await page.locator("#term-stop").boundingBox();
    assert.ok(stop, "Stop has a box once the row shows it");
    assert.ok(stop.width >= 43.5 && stop.height >= 43.5, `Stop is at least 44 x 44: ${stop.width} x ${stop.height}`);
  } finally {
    await page.evaluate(() => { const s = document.getElementById("term-stop"); s.hidden = true; s.disabled = true; }).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal: output is textContent only, so a quoted echo <b>x</b> stays literal", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await submit(page, 'echo "<b>x</b>"');
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "<b>x</b>";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "<b>x</b>", "the echoed line is the literal tag");
  const out = await page.evaluate(() => ({
    text: document.getElementById("term-out").textContent,
    bold: document.querySelectorAll("#term-out b").length,
  }));
  assert.ok(out.text.includes("<b>x</b>"), "the literal tag is shown as text");
  assert.equal(out.bold, 0, "no <b> element was created in the scrollback");
  assert.deepEqual(errors, []);
});

test("terminal: a Bluetooth keyboard keeps typing after Enter, with no software keyboard up", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("kb")), false, "no software keyboard is simulated");
  await page.click("#term-input");
  await page.fill("#term-input", "echo first");
  await page.press("#term-input", "Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "term-input", "submit keeps the prompt focused without .kb");

  /* no click on the input: a hardware keyboard is still typing into it */
  await page.keyboard.type("echo second");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "second";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "second");
  assert.deepEqual(errors, []);
});

test("terminal: the display strips an emoji from an echoed line", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const face = String.fromCodePoint(0x1F642);
  const before = await page.locator("#term-out .term-line").count();
  await submit(page, "echo " + face);
  /* the prompt row and echo's blank row: both go through the display path */
  await page.waitForFunction((n) => document.querySelectorAll("#term-out .term-line").length >= n + 2, before, { timeout: 8000 });
  assert.ok(!(await out(page)).includes(face), "the display path removes U+1F642");
  assert.equal(await lastLine(page), "", "the emoji-only echo prints a blank line");
  assert.deepEqual(errors, []);
});

test("terminal: without storage it still opens and says storage is unavailable", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t, {
    init: () => { Object.defineProperty(window, "indexedDB", { configurable: true, value: undefined }); },
  });
  await page.waitForFunction(() => document.getElementById("savestate").textContent !== "启动中…", null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => !!LP.S.db), false, "the store is unavailable");
  assert.ok((await out(page)).includes(await page.evaluate(() => LP.tr("term.nostore"))), "the welcome says storage is unavailable");
  await submit(page, "echo still works");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "still works";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "still works", "the commands work without storage");
  assert.deepEqual(errors.filter((e) => !/Lo-PDA storage failed/.test(e)), []);
});

/* ---------- M3: the read-only virtual filesystem, /tmp, and the native read APIs ---------- */

/* run one command and wait until the prompt is idle and the batched scrollback has flushed */
async function runLine(page, line) {
  await page.fill("#term-input", line);
  await page.press("#term-input", "Enter");
  await page.waitForFunction(() => {
    const stop = document.getElementById("term-stop");
    return !!stop && stop.hidden;
  }, null, { timeout: 8000 });
  await page.waitForTimeout(60);
}
async function clearScreen(page) {
  await runLine(page, "clear");
  await page.waitForFunction(() => document.getElementById("term-out").textContent.trim() === "", null, { timeout: 8000 });
}
/* a clean scrollback, then one command: the prompt line cannot satisfy an output check by accident */
async function fresh(page, line) {
  await clearScreen(page);
  await runLine(page, line);
  return out(page);
}
async function waitStore(page) {
  await page.waitForFunction(() => !!(window.LP && LP.S && LP.S.db), null, { timeout: 15000 });
}

const FS_IDS = { save: "zz-term-save", note: "zz-term-note", script: "zz-term-script" };
async function seedFs(page) {
  await page.evaluate(async (ids) => {
    const db = LP.S.db;
    const now = Date.now();
    await db.doc("data/users/local/appdata").collection("items").doc(ids.save)
      .set({ v: 1, kv: { marker: "SAVE-ZZ", score: 7 }, schema: 2, updated: now, bytes: 30 });
    await db.doc("data/users/local/notes").collection("items").doc(ids.note)
      .set({ body: "ZZNOTE-TITLE\n\nNOTE-BODY-ZZ", updated: now, created: now });
    await db.doc("data/users/local/scripts").collection("items").doc(ids.script)
      .set({ v: 1, id: ids.script, name: "ZZ Script", body: "SCRIPT-BODY-SECRET", created: now, updated: now });
    LP.refresh("notes");
    await new Promise((r) => setTimeout(r, 250));
  }, FS_IDS);
}
async function cleanFs(page) {
  await page.evaluate(async (ids) => {
    const db = LP.S.db;
    for (const [kind, id] of [["appdata", ids.save], ["notes", ids.note], ["scripts", ids.script]]) {
      try { await db.doc("data/users/local/" + kind).collection("items").doc(id).delete(); } catch (e) {}
    }
    try { LP.refresh("notes"); } catch (e) {}
  }, FS_IDS).catch(() => {});
}
/* the settings document is the user's own: save what was there, put it back afterwards */
async function seedSettings(page) {
  return page.evaluate(async () => {
    const ref = LP.S.db.doc("data/users/local/settings");
    const sn = await ref.get();
    const prior = sn && sn.exists ? sn.data() : null;
    await ref.set({ sound: true, volume: 2, ui: true, lang: "en", homeTipDismissed: false, marker: "ZZ-PREFS-MARKER" });
    return prior;
  });
}
async function restoreSettings(page, prior) {
  await page.evaluate(async (saved) => {
    const ref = LP.S.db.doc("data/users/local/settings");
    if (saved) await ref.set(saved);
    else await ref.delete();
  }, prior).catch(() => {});
}
const termLines = (page) => page.evaluate(() => [...document.querySelectorAll("#term-out .term-line")].map((e) => e.textContent));

test("terminal M3: the read-only filesystem and /tmp at 331 x 359", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t, { viewport: { width: 375, height: 587 } });
  await waitStore(page);
  const screen = await page.evaluate(() => [document.getElementById("screen").clientWidth, document.getElementById("screen").clientHeight]);
  assert.deepEqual(screen, [331, 359], "the smallest LCD");

  await seedFs(page);
  const priorSettings = await seedSettings(page);
  try {
    const runtime = await page.evaluate(() => String(LP.RUNTIME_VERSION));
    let text;

    text = await fresh(page, "ls /");
    for (const name of ["system", "apps", "saves", "notes", "scripts", "users", "tmp"]) {
      assert.ok(text.includes(name), "ls / lists " + name);
    }

    text = await fresh(page, "ls /system");
    for (const name of ["info", "version", "storage", "config.json"]) assert.ok(text.includes(name), "ls /system lists " + name);
    assert.ok(!text.includes("logs"), "there is no /system/logs in v1");

    text = await fresh(page, "cat /system/info");
    assert.ok(text.includes(runtime), "cat /system/info names runtime " + runtime);
    assert.match(text, /Lo-PDA/, "the device name");

    text = await fresh(page, "cat /system/version");
    assert.ok(text.includes(runtime), "cat /system/version prints " + runtime);

    text = await fresh(page, "stat /system/version");
    assert.match(text, /type:\s*file/i, "stat says it is a file");
    assert.match(text, /path:\s*\/system\/version/, "stat names the path");

    text = await fresh(page, "file /system/config.json");
    assert.match(await lastLine(page), /json/i, "file identifies JSON");

    text = await fresh(page, "tree /system");
    for (const name of ["info", "version", "storage", "config.json"]) assert.ok(text.includes(name), "tree /system shows " + name);

    text = await fresh(page, "ls /saves");
    assert.ok(text.includes(FS_IDS.save), "ls /saves lists the seeded save");
    assert.ok(text.includes("index.json"), "ls /saves has the index");

    text = await fresh(page, "cat /saves/" + FS_IDS.save + ".json");
    assert.ok(text.includes("SAVE-ZZ"), "the save data is readable");
    assert.ok(!text.includes("SECRET-HTML"), "no app source in a save");

    text = await fresh(page, "ls /notes");
    assert.ok(text.includes(FS_IDS.note), "ls /notes lists the seeded note");
    assert.ok(text.includes("index.json"), "ls /notes has the index");

    text = await fresh(page, "cat /notes/" + FS_IDS.note + ".md");
    assert.ok(text.includes("NOTE-BODY-ZZ"), "the note body is readable");

    text = await fresh(page, "ls /scripts");
    assert.ok(text.includes("index.json"), "ls /scripts has the index");

    text = await fresh(page, "cat /scripts/index.json");
    assert.ok(text.includes("ZZ Script"), "the script metadata is readable");
    assert.ok(!text.includes("SCRIPT-BODY-SECRET"), "the script body is never exposed");

    text = await fresh(page, "cat /system/config.json");
    assert.match(text, /"runtime"/, "config.json is a JSON document");
    assert.ok(text.includes(runtime), "config.json carries the runtime version");

    /* /apps: programs only, a projection with no source and no save data */
    text = await fresh(page, "ls /apps");
    let names = await termLines(page);
    assert.ok(names.includes("index.json"), "ls /apps has the index");
    assert.ok(names.includes("notes") || names.includes("settings") || names.includes("terminal"),
      "ls /apps lists a real program");
    for (const id of ["set-saves", "script-edit", "note", "run", "sensors", "snap"]) {
      assert.equal(names.includes(id), false, id + " is an internal view, not an app");
    }

    text = await fresh(page, "cat /apps/index.json");
    assert.ok(text.includes('"notes"'), "the apps index lists notes");
    assert.ok(!/"html"|<script|DOCTYPE|sha256/i.test(text), "the apps index carries no source");
    assert.ok(!text.includes("SAVE-ZZ"), "the apps index carries no save data");

    text = await fresh(page, "cat /apps/notes/manifest.json");
    assert.ok(text.includes('"id": "notes"'), "notes has a manifest");
    assert.ok(!/"html"|<script/i.test(text), "a built-in manifest carries no source");

    text = await fresh(page, "ls /users");
    names = await termLines(page);
    assert.ok(names.includes("preferences.json"), "ls /users lists preferences.json");

    text = await fresh(page, "cat /users/preferences.json");
    for (const key of ["sound", "volume", "ui", "lang"]) {
      assert.ok(text.includes('"' + key + '"'), "preferences show " + key);
    }
    assert.equal(text.includes("marker"), false, "an unknown settings field is not projected");
    assert.equal(text.includes("ZZ-PREFS-MARKER"), false, "no extra settings value leaks");

    /* /tmp is writable and survives inside the session */
    text = await fresh(page, "cd /tmp");
    assert.ok(!/error|not found/i.test(text), "cd /tmp works");
    text = await fresh(page, "pwd");
    assert.equal(await lastLine(page), "/tmp", "pwd shows the new directory");

    await fresh(page, "echo hi > /tmp/a");
    text = await fresh(page, "cat /tmp/a");
    assert.ok(text.includes("hi"), "the redirected file reads back");

    await fresh(page, "echo more >> /tmp/a");
    text = await fresh(page, "cat /tmp/a");
    assert.ok(text.includes("hi") && text.includes("more"), "the appended content is there");
    assert.ok(text.indexOf("hi") < text.indexOf("more"), "the append came after the first line");

    text = await fresh(page, "cd ..");
    assert.ok(!/error|not found/i.test(text), "cd .. works");
    text = await fresh(page, "pwd");
    assert.equal(await lastLine(page), "/", "pwd is back at the root");

    /* a native mount refuses the write, and nothing is created */
    text = await fresh(page, "echo x > /saves/x.json");
    assert.match(text, /read-only|EACCES|permission denied|error/i, "the write to /saves is refused");
    text = await fresh(page, "ls /saves");
    const listed = await page.evaluate(() => [...document.querySelectorAll("#term-out .term-line")].map((e) => e.textContent));
    assert.equal(listed.includes("x.json"), false, "the refused write created no file");
    assert.ok(text.includes(FS_IDS.save), "the store is unchanged");

    /* the screen is still the 331 x 359 handheld, with the output the only scroll region */
    const layout = await page.evaluate(() => {
      const v = document.getElementById("v-terminal");
      return {
        view: [v.scrollWidth, v.clientWidth, v.scrollHeight, v.clientHeight],
        page: [document.documentElement.scrollWidth, document.documentElement.clientWidth,
          document.documentElement.scrollHeight, document.documentElement.clientHeight],
        input: document.getElementById("term-input").getBoundingClientRect().height,
      };
    });
    assert.ok(layout.view[0] <= layout.view[1] + 1, "no sideways scroll in the terminal view");
    assert.ok(layout.page[0] <= layout.page[1] + 1, "no sideways page scroll");
    assert.ok(layout.page[2] <= layout.page[3] + 1, "no vertical page scroll");
    assert.ok(layout.input >= 43.5, "the input row is still a 44 px target");
  } finally {
    await cleanFs(page);
    await restoreSettings(page, priorSettings);
  }
  assert.deepEqual(errors, []);
});

test("terminal M3: the native read APIs behind the filesystem", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await waitStore(page);
  const now = Date.now();
  const saveId = "zz-native-save";
  const scriptId = "zz-native-script";
  const noteTitle = "zz native note " + now;

  /* a missing save is null, not an error or an empty document */
  assert.equal(await page.evaluate(() => LP.appSaves.read("zz-no-such-save")), null);

  try {
    await page.evaluate(async (args) => {
      await LP.S.db.doc("data/users/local/appdata").collection("items").doc(args.id)
        .set({ v: 1, kv: { marker: "NATIVE-SAVE-ZZ", n: 1 }, schema: 3, updated: args.now, bytes: 40 });
    }, { id: saveId, now: now });
    const read = await page.evaluate((id) => LP.appSaves.read(id), saveId);
    assert.ok(read, "the seeded save reads");
    assert.equal(read.id, saveId);
    assert.deepEqual(read.kv, { marker: "NATIVE-SAVE-ZZ", n: 1 });
    assert.equal(read.schema, 3);
    assert.equal(read.exists, true, "an existing save says exists");
    assert.equal("html" in read, false, "a save carries no app source");

    /* a damaged or newer save is refused, never reported as an empty document */
    const corruptId = "zz-corrupt-save", newerId = "zz-newer-save";
    await page.evaluate(async (ids) => {
      const items = LP.S.db.doc("data/users/local/appdata").collection("items");
      await items.doc(ids.corrupt).set({ v: 1, kv: "NOT-A-PLAIN-OBJECT", marker: "CORRUPT-ZZ" });
      await items.doc(ids.newer).set({ v: 2, kv: { x: 1 }, marker: "NEWER-ZZ" });
    }, { corrupt: corruptId, newer: newerId });
    const corrupt = await page.evaluate(async (id) => {
      try { return { ok: true, value: await LP.appSaves.read(id) }; }
      catch (e) { return { ok: false, code: e && e.code }; }
    }, corruptId);
    assert.equal(corrupt.ok, false, "a save whose kv is not a plain object rejects");
    assert.equal(corrupt.code, "corrupt", "with the corrupt code");
    const newer = await page.evaluate(async (id) => {
      try { return { ok: true, value: await LP.appSaves.read(id) }; }
      catch (e) { return { ok: false, code: e && e.code }; }
    }, newerId);
    assert.equal(newer.ok, false, "a newer save format rejects");
    assert.equal(newer.code, "newer", "with the newer code");
    const raw = await page.evaluate(async (ids) => {
      const items = LP.S.db.doc("data/users/local/appdata").collection("items");
      const a = await items.doc(ids.corrupt).get(), b = await items.doc(ids.newer).get();
      return { corrupt: a.data(), newer: b.data() };
    }, { corrupt: corruptId, newer: newerId });
    assert.deepEqual(raw.corrupt, { v: 1, kv: "NOT-A-PLAIN-OBJECT", marker: "CORRUPT-ZZ" },
      "reading a corrupt save does not rewrite it");
    assert.deepEqual(raw.newer, { v: 2, kv: { x: 1 }, marker: "NEWER-ZZ" },
      "reading a newer save does not rewrite it");

    /* notes: LP.notes.append, then list/read after a refresh */
    const note = await page.evaluate(async (title) => {
      await LP.notes.append(title, "NATIVE-NOTE-BODY-ZZ");
      LP.refresh("notes");
      await new Promise((r) => setTimeout(r, 300));
      const list = await LP.notes.list();
      const row = (list || []).find((n) => n.title === title);
      if (!row) return { row: null };
      const got = await LP.notes.read(row.id);
      return {
        row: { id: row.id, title: row.title, deleted: row.deleted, day: row.day },
        body: got && got.body, id: got && got.id,
      };
    }, noteTitle);
    assert.ok(note.row, "the appended note is listed");
    assert.equal(note.row.id, note.id);
    assert.equal(note.row.deleted, false, "a live note is not deleted");
    assert.ok(note.body.includes("NATIVE-NOTE-BODY-ZZ"), "the note body reads back");
    assert.ok(note.body.includes(noteTitle), "the title is the first line");

    /* scripts: list() works before the Scripts app has been opened; metadata only */
    await page.evaluate(async (args) => {
      await LP.S.db.doc("data/users/local/scripts").collection("items").doc(args.id)
        .set({ v: 1, id: args.id, name: "ZZ Native Script", body: "SCRIPT-BODY-ZZ", created: args.now, updated: args.now });
    }, { id: scriptId, now: now });
    const scripts = await page.evaluate(() => LP.scripts.list());
    const row = (scripts || []).find((s) => s.id === "zz-native-script");
    assert.ok(row, "the seeded script is listed");
    assert.equal(row.name, "ZZ Native Script");
    assert.equal(row.bodyLength, "SCRIPT-BODY-ZZ".length, "the length is metadata");
    assert.equal("body" in row, false, "the body never leaves the API");

    /* clean up the note and the script */
    await page.evaluate(async (args) => {
      try { await LP.S.db.doc("data/users/local/notes").collection("items").doc(args.noteId).delete(); } catch (e) {}
      try { await LP.S.db.doc("data/users/local/scripts").collection("items").doc(args.scriptId).delete(); } catch (e) {}
      try { LP.refresh("notes"); } catch (e) {}
    }, { noteId: note.row.id, scriptId });
  } finally {
    await page.evaluate(async (ids) => {
      const items = LP.S.db.doc("data/users/local/appdata").collection("items");
      for (const id of ids) {
        try { await items.doc(id).delete(); } catch (e) {}
      }
    }, [saveId, "zz-corrupt-save", "zz-newer-save"]).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

/* A pending app save flush that fails (quota, a write error) must not be hidden by the in-memory
   copy: the read says the save could not be read. The throwaway app and the patched save ref make
   the failure deterministic; the doc is never written, and everything is restored afterwards. */
test("terminal M3: a failed pending save flush makes appSaves.read reject", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await waitStore(page);
  const APP_ID = "zz-flush-app";
  const html = "<!doctype html><html><body><script>window.ready=true;<" + "/script></body></html>";

  try {
    await page.evaluate(({ id, html }) => LP.runApp({ id, name: id, version: "t", spec: "lopda/1", buttons: true, permissions: [], html }), { id: APP_ID, html });
    let frame = null;
    for (let i = 0; i < 100 && !frame; i++) {
      const f = page.frames().find((x) => x !== page.mainFrame());
      if (f && await f.evaluate(() => !!window.ready).catch(() => false)) frame = f;
      else await page.waitForTimeout(100);
    }
    assert.ok(frame, "the throwaway app is running");

    /* the next write for this app fails, whether the 500 ms timer or the leave flush gets to it */
    await page.evaluate((id) => {
      window.__zzOrigKvDoc = LP.S.refs.kv.doc;
      const orig = LP.S.refs.kv.doc;
      LP.S.refs.kv.doc = function(appId) {
        const ref = orig.call(this, appId);
        if (appId === id) ref.set = function() { return Promise.reject({ code: "quota_exceeded" }); };
        return ref;
      };
    }, APP_ID);

    await frame.evaluate(() => PAD.save("k", { marker: "FLUSH-ZZ" }));
    await page.waitForFunction((id) => !!(LP.S.kv && LP.S.kv[id] && LP.S.kv[id].k && LP.S.kv[id].k.marker === "FLUSH-ZZ"), APP_ID, { timeout: 8000 });
    assert.equal(await page.evaluate((id) => !!(LP.S.kv && LP.S.kv[id]), APP_ID), true, "the save is in memory before the flush");

    /* HOME and the read in one task: the read sees the flush still pending (or just failed), not a settled cache */
    const result = await page.evaluate(async (id) => {
      document.getElementById("home-key").click();
      let read;
      try { read = { ok: true, value: await LP.appSaves.read(id) }; }
      catch (e) { read = { ok: false, code: e && e.code, message: e && e.message }; }
      return { running: LP.S.running ? LP.S.running.id : null, read: read };
    }, APP_ID);

    assert.equal(result.running, null, "HOME left the app");
    assert.equal(result.read.ok, false, "a failed flush is not answered with the in-memory save");
    assert.equal(result.read.code, "readfail", "a save that could not be written cannot be read");

    const stored = await page.evaluate(async (id) => {
      const sn = await LP.S.db.doc("data/users/local/appdata").collection("items").doc(id).get();
      return sn && sn.exists ? sn.data() : null;
    }, APP_ID);
    assert.equal(stored, null, "the failed write left no save document");
  } finally {
    await page.evaluate((id) => {
      try { if (window.__zzOrigKvDoc) LP.S.refs.kv.doc = window.__zzOrigKvDoc; } catch (e) {}
      try { if (LP.S.running) document.getElementById("home-key").click(); } catch (e) {}
      try { delete LP.S.kv[id]; } catch (e) {}
    }, APP_ID).catch(() => {});
    await page.evaluate(async (id) => {
      try { await LP.S.db.doc("data/users/local/appdata").collection("items").doc(id).delete(); } catch (e) {}
    }, APP_ID).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

/* A device that has never written settings is not an error: /users/preferences.json reads the
   effective defaults, so a fresh handheld can inspect its preferences like any other. */
test("terminal M3: preferences read with the defaults on a fresh device", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await waitStore(page);
  const path = "data/users/local/settings";
  const prior = await page.evaluate(async (p) => {
    const sn = await LP.S.db.doc(p).get();
    return sn && sn.exists ? sn.data() : null;
  }, path);

  try {
    await page.evaluate((p) => LP.S.db.doc(p).delete(), path);

    let text = await fresh(page, "ls /users");
    const names = await termLines(page);
    assert.ok(names.includes("preferences.json"), "ls /users lists preferences.json on a fresh device");

    text = await fresh(page, "cat /users/preferences.json");
    assert.ok(!/ENOENT|file error/i.test(text), "preferences read instead of ENOENT");
    const lang = await page.evaluate(() => LP.I18N.lang);
    assert.ok(text.includes('"sound": true'), "sound defaults to true");
    assert.ok(text.includes('"volume": 2'), "volume defaults to 2");
    assert.ok(text.includes('"ui": true'), "ui defaults to true");
    assert.ok(text.includes('"lang": "' + lang + '"'), "lang is the UI language");
    assert.ok(text.includes('"homeTipDismissed": false'), "homeTipDismissed defaults to false");
  } finally {
    await page.evaluate(async (args) => {
      const r = LP.S.db.doc(args.path);
      if (args.saved) await r.set(args.saved);
      else await r.delete();
    }, { path: path, saved: prior }).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

/* ---------- M4: utilities, pipelines and the owner's hold-to-quit ---------- */
test("terminal M4: pipelines and utilities at 331 x 359", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t, { viewport: { width: 375, height: 587 } });
  await waitStore(page);
  const id = "zz-m4-save";
  await page.evaluate(async (saveId) => {
    await LP.S.db.doc("data/users/local/appdata").collection("items").doc(saveId)
      .set({ v: 1, kv: { marker: "M4-SAVE" }, schema: 1, updated: Date.now(), bytes: 24 });
  }, id);

  try {
    let text = await fresh(page, "echo hello > /tmp/test.txt");
    assert.ok(!/error|not found/i.test(text), "the redirection ran");

    text = await fresh(page, "cat /tmp/test.txt | wc -l");
    assert.equal(await lastLine(page), "1", "one line through the pipe");

    /* two files through a consumer that hangs up after one line: the second write is EPIPE,
       which is an early close, not a file error on the screen */
    await fresh(page, "echo one > /tmp/a");
    await fresh(page, "echo two > /tmp/b");
    text = await fresh(page, "cat /tmp/a /tmp/b | head -n 1");
    assert.equal(await lastLine(page), "one", "head shows the first line");
    assert.ok(!/file error|EPIPE|ENOENT/i.test(text), "an early consumer close prints no file error: " + JSON.stringify(text));

    /* head -n 0 hangs up before diff writes at all: still silent */
    text = await fresh(page, "diff /tmp/a /tmp/b | head -n 0");
    assert.ok(!/file error|EPIPE|ENOENT/i.test(text), "diff into a closed consumer prints no file error: " + JSON.stringify(text));

    text = await fresh(page, "ls /saves | grep " + id);
    let lines = await termLines(page);
    assert.ok(lines.includes(id + ".json"), "ls | grep finds the seeded save");

    text = await fresh(page, "cat /saves/" + id + ".json | json pretty");
    assert.ok(!/error|not found/i.test(text), "json pretty read the save");
    assert.ok(text.includes('"marker": "M4-SAVE"'), "the pretty JSON shows the save data");

    text = await fresh(page, "find /tmp");
    lines = await termLines(page);
    assert.ok(lines.includes("/tmp/test.txt"), "find lists the file made above");

    text = await fresh(page, "history");
    lines = await termLines(page);
    assert.ok(lines.some((l) => /cat \/tmp\/test\.txt \| wc -l/.test(l)),
      "history keeps the commands of this session: " + JSON.stringify(lines.slice(-5)));

    text = await fresh(page, "man grep");
    const summary = await page.evaluate(() => LP.tr("term.cmd.grep.summary"));
    assert.ok(text.includes(summary), "man shows the translated summary");
    assert.ok(text.includes("grep [-i]"), "man shows the usage line");

    const layout = await page.evaluate(() => {
      const v = document.getElementById("v-terminal");
      return {
        view: [v.scrollWidth, v.clientWidth, v.scrollHeight, v.clientHeight],
        page: [document.documentElement.scrollWidth, document.documentElement.clientWidth,
          document.documentElement.scrollHeight, document.documentElement.clientHeight],
        input: document.getElementById("term-input").getBoundingClientRect().height,
      };
    });
    assert.ok(layout.view[0] <= layout.view[1] + 1, "no sideways scroll in the terminal view");
    assert.ok(layout.page[0] <= layout.page[1] + 1, "no sideways page scroll");
    assert.ok(layout.page[2] <= layout.page[3] + 1, "no vertical page scroll");
    assert.ok(layout.input >= 43.5, "the input row is still a 44 px target");
  } finally {
    await page.evaluate(async (saveId) => {
      try { await LP.S.db.doc("data/users/local/appdata").collection("items").doc(saveId).delete(); } catch (e) {}
    }, id).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal M4: HOME is hold-to-leave on the terminal only", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const hint = await page.evaluate(() => LP.tr("run.hold.home"));
  const loss = await page.evaluate(() => LP.tr("term.hold.leave"));

  /* a tap only says how to leave: the session stays */
  await page.click("#home-key");
  await page.waitForFunction((s) => document.getElementById("toast").textContent.includes(s), hint, { timeout: 8000 });
  assert.ok((await page.locator("#toast").textContent()).includes(loss), "the hint says the session and /tmp will be lost");
  assert.equal(await page.locator("#v-terminal").isVisible(), true, "a tap does not leave the terminal");

  /* a short hold is still a tap */
  await holdKey(page, "#home-key", 250);
  assert.equal(await page.locator("#v-terminal").isVisible(), true, "letting go before 0.6 s stays");

  /* a real hold leaves */
  await holdKey(page, "#home-key", 800);
  await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });
  assert.equal(await page.locator("#v-terminal").isVisible(), false);

  /* other built-ins are not guarded: one tap leaves */
  await page.evaluate(() => LP.show("notes"));
  await page.waitForSelector("#v-notes:not([hidden])", { timeout: 8000 });
  await page.click("#home-key");
  await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });

  await page.evaluate(() => LP.show("settings"));
  await page.waitForSelector("#v-settings:not([hidden])", { timeout: 8000 });
  await page.click("#home-key");
  await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });

  assert.deepEqual(errors, []);
});

/* ---------- M5: native system, apps and safe save editing ---------- */
const M5_ID = "zz-m5-save";
async function seedM5Save(page, id) {
  await page.evaluate(async (saveId) => {
    const kv = { player: { money: 10, items: ["a", "b"] }, note: "M5-NOTE" };
    await LP.S.db.doc("data/users/local/appdata").collection("items").doc(saveId)
      .set({ v: 1, kv: kv, schema: 3, updated: 1700000000000, bytes: JSON.stringify(kv).length, app: { id: saveId, name: "ZZ M5" } });
  }, id);
}
async function readM5Save(page, id) {
  return page.evaluate(async (saveId) => {
    const sn = await LP.S.db.doc("data/users/local/appdata").collection("items").doc(saveId).get();
    return sn && sn.exists ? sn.data() : null;
  }, id);
}
async function m5Frame(page) {
  for (let i = 0; i < 100; i++) {
    const f = page.frames().find((x) => x !== page.mainFrame());
    if (f && await f.evaluate(() => !!window.ready).catch(() => false)) return f;
    await page.waitForTimeout(100);
  }
  return null;
}

test("terminal M5: system, apps and the save editing workflow", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t, { viewport: { width: 375, height: 587 } });
  await waitStore(page);
  await seedM5Save(page, M5_ID);
  try {
    const runtime = await page.evaluate(() => String(LP.RUNTIME_VERSION));

    let text = await fresh(page, "system info");
    assert.ok(text.includes(runtime), "system info names the runtime");
    assert.match(text, /Lo-PDA/, "the device");
    text = await fresh(page, "system version");
    assert.ok(text.includes(runtime));
    text = await fresh(page, "system storage");
    assert.ok(!/file error|ENOENT/i.test(text), "storage reads");

    text = await fresh(page, "system status");
    assert.match(text, new RegExp("runtime:\\s*" + runtime.replace(/\./g, "\\.")));
    assert.match(text, /storage:\s*ready/);
    assert.match(text, /language:\s*\w+/);
    assert.match(text, /cwd:\s*\//);
    assert.match(text, /running:\s*none/);

    text = await fresh(page, "apps list");
    let lines = await termLines(page);
    assert.ok(lines.some((l) => /\bnotes\b/.test(l)), "apps list shows notes");
    assert.ok(!/<!doctype|<html|SECRET-HTML/i.test(text), "no app source in apps list");

    const appIds = lines.filter((l) => l && !l.startsWith("$")).map((l) => l.trim().split(/\s+/)[0]);
    text = await fresh(page, "apps list --json | json get 0.id");
    const first = (await lastLine(page)).replace(/^"|"$/g, "");
    assert.ok(appIds.includes(first), "json get 0.id is the first app id (" + first + ")");

    text = await fresh(page, "apps info notes");
    assert.ok(text.includes("notes"));
    assert.ok(!/<!doctype|<html|SECRET-HTML/i.test(text), "apps info shows no HTML");

    text = await fresh(page, "apps saves " + M5_ID);
    assert.ok(text.includes(M5_ID), "apps saves names the save");
    assert.match(text, /schema/i);

    text = await fresh(page, "saves list");
    lines = await termLines(page);
    assert.ok(lines.some((l) => l.includes(M5_ID)), "saves list shows the seeded save");
    text = await fresh(page, "saves info " + M5_ID);
    assert.match(text, /schema:\s*3/);
    assert.ok(!text.includes("M5-NOTE"), "saves info is metadata only");
    text = await fresh(page, "saves inspect " + M5_ID);
    assert.ok(text.includes("M5-NOTE"), "saves inspect shows the document");

    /* the editing workflow: nothing changes until commit --yes */
    text = await fresh(page, "saves edit " + M5_ID);
    assert.ok(!/error/i.test(text), "the save is loaded");
    text = await fresh(page, "saves get player.money");
    assert.equal(await lastLine(page), "10");
    await fresh(page, "saves set player.money 25");
    text = await fresh(page, "saves diff");
    assert.ok(text.includes("10") && text.includes("25"), "the diff has both values");
    lines = await termLines(page);
    assert.ok(lines.some((l) => l.startsWith("-") || l.startsWith("+")), "a real diff");

    const before = await readM5Save(page, M5_ID);
    text = await fresh(page, "saves commit");
    assert.ok(/commit --yes|warning/i.test(text), "commit alone warns");
    const unchanged = await readM5Save(page, M5_ID);
    assert.deepEqual(unchanged, before, "commit without --yes does not write");

    text = await fresh(page, "saves commit --yes");
    assert.match(text, /committed|saved/i, "the commit is confirmed");
    const committed = await readM5Save(page, M5_ID);
    assert.equal(committed.kv.player.money, 25, "the new value is on disk");
    assert.notEqual(committed.updated, before.updated, "updated moved");
    assert.equal(committed.schema, 3, "the app's schema is preserved");
    assert.equal(committed.app && committed.app.id, M5_ID, "the app snapshot is preserved");
    text = await fresh(page, "saves get player.money");
    assert.equal(await lastLine(page), "25", "the working copy saw the commit");

    /* a run after commit loads the new value */
    const html = "<!doctype html><html><body><script>window.ready=true;PAD.load('player').then(function(v){window.__v=v;},function(e){window.__e=e.code;});<" + "/script></body></html>";
    await page.evaluate(({ id, html }) => LP.runApp({ id: id, name: "M5 probe", version: "1", spec: "lopda/1", buttons: true, permissions: [], html: html }), { id: M5_ID, html: html });
    const frame = await m5Frame(page);
    assert.ok(frame, "the probe app is running");
    let seen = null;
    for (let i = 0; i < 100 && !seen; i++) {
      const got = await frame.evaluate(() => ({ v: window.__v, e: window.__e }));
      if (got.v || got.e) seen = got;
      else await page.waitForTimeout(50);
    }
    assert.ok(seen && seen.v, "PAD.load answered: " + JSON.stringify(seen));
    assert.deepEqual(seen.v, { money: 25, items: ["a", "b"] }, "the app sees the committed value");
    await page.click("#home-key");
    await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });
    await page.evaluate(() => LP.show("terminal"));
    await page.waitForSelector("#v-terminal:not([hidden])", { timeout: 8000 });

    /* a stale editor is refused and changes nothing */
    await fresh(page, "saves edit " + M5_ID);
    await fresh(page, "saves set player.money 30");
    await page.evaluate(async (id) => {
      const items = LP.S.db.doc("data/users/local/appdata").collection("items");
      const sn = await items.doc(id).get();
      const d = sn.data();
      d.updated = d.updated + 5000;
      await items.doc(id).set(d);
    }, M5_ID);
    text = await fresh(page, "saves commit --yes");
    assert.match(text, /stale|changed/i, "a stale commit is refused");
    const stale = await readM5Save(page, M5_ID);
    assert.equal(stale.kv.player.money, 25, "the refused commit left the document alone");

    /* export opens the platform save path with a re-importable document */
    const downloadPromise = page.waitForEvent("download", { timeout: 8000 });
    await fresh(page, "saves export " + M5_ID);
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "lopda-save-" + M5_ID + ".json");
    const file = await download.path();
    assert.ok(file, "the export reached the download path");
    const exported = JSON.parse(await readFile(file, "utf8"));
    assert.equal(exported.v, 1);
    assert.deepEqual(exported.kv, stale.kv, "the exported document carries the save");
    assert.equal("html" in exported, false, "no app source in the export");

    /* no output anywhere carried source */
    const all = await out(page);
    assert.ok(!/<!doctype|<html|SECRET-HTML/i.test(all), "the terminal never printed app source");
  } finally {
    await page.evaluate(async (id) => {
      try { if (LP.S.running) document.getElementById("home-key").click(); } catch (e) {}
      try { await LP.S.db.doc("data/users/local/appdata").collection("items").doc(id).delete(); } catch (e) {}
    }, M5_ID).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

test("terminal M5: LP.appSaves.write refuses unsafe writes without changing bytes", { skip, timeout: 120000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  await waitStore(page);
  const missing = "zz-m5-write-missing", corrupt = "zz-m5-write-corrupt", newer = "zz-m5-write-newer",
    big = "zz-m5-write-big", run = "zz-m5-write-run", quota = "zz-m5-write-quota";
  const ids = [missing, corrupt, newer, big, run, quota];
  const put = (id, data) => page.evaluate(async (args) => {
    await LP.S.db.doc("data/users/local/appdata").collection("items").doc(args.id).set(args.data);
  }, { id: id, data: data });
  const getRaw = (id) => page.evaluate(async (saveId) => {
    const sn = await LP.S.db.doc("data/users/local/appdata").collection("items").doc(saveId).get();
    return sn && sn.exists ? sn.data() : null;
  }, id);
  const write = (id, kv, opts) => page.evaluate(async (args) => {
    try { return await LP.appSaves.write(args.id, args.kv, args.opts); }
    catch (e) { return { rejected: true, code: e && e.code }; }
  }, { id: id, kv: kv, opts: opts || null });

  try {
    /* missing: a save is never created */
    let r = await write(missing, { x: 1 });
    assert.deepEqual(plain(r), { ok: false, code: "missing" }, "a missing save is missing");
    assert.equal(await getRaw(missing), null, "and was not created");

    /* corrupt and newer bytes are never replaced */
    const bad = { v: 1, kv: "NOT-AN-OBJECT", marker: "CORRUPT-ZZ" };
    await put(corrupt, bad);
    r = await write(corrupt, { x: 1 });
    assert.deepEqual(plain(r), { ok: false, code: "corrupt" });
    assert.deepEqual(await getRaw(corrupt), bad, "a corrupt save keeps its bytes");

    const newDoc = { v: 2, kv: {}, marker: "NEWER-ZZ" };
    await put(newer, newDoc);
    r = await write(newer, { x: 1 });
    assert.deepEqual(plain(r), { ok: false, code: "newer" });
    assert.deepEqual(await getRaw(newer), newDoc, "a newer save keeps its bytes");

    /* too big and not a plain object */
    const bigDoc = { v: 1, kv: {}, updated: 100, bytes: 2 };
    await put(big, bigDoc);
    r = await write(big, { blob: "x".repeat(262500) });
    assert.equal(r.code, "too_big");
    assert.deepEqual(await getRaw(big), bigDoc, "an oversize value changes nothing");

    r = await write(big, "not-an-object");
    assert.equal(r.code, "invalid");
    r = await write(big, [1, 2]);
    assert.equal(r.code, "invalid", "an array is not a plain object");
    r = await page.evaluate(async (id) => LP.appSaves.write(id, new Date()), big);
    assert.equal(r.code, "invalid", "an object that serialises to a primitive is not a plain object");

    /* running: the app itself is protected */
    const runDoc = { v: 1, kv: { marker: "RUN-ZZ" }, updated: 100, bytes: 10 };
    await put(run, runDoc);
    const html = "<!doctype html><html><body><script>window.ready=true;<" + "/script></body></html>";
    await page.evaluate(({ id, html }) => LP.runApp({ id: id, name: "M5 running", version: "1", spec: "lopda/1", buttons: true, permissions: [], html: html }), { id: run, html: html });
    assert.ok(await m5Frame(page), "the running probe is up");
    r = await write(run, { marker: "CHANGED" });
    assert.deepEqual(plain(r), { ok: false, code: "running" }, "a running app's save is refused");
    assert.deepEqual(await getRaw(run), runDoc, "and unchanged");
    await page.click("#home-key");
    await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });

    /* a write the storage rejects is writefail, never a silent success */
    const quotaDoc = { v: 1, kv: { marker: "QUOTA-ZZ" }, updated: 100, bytes: 12 };
    await put(quota, quotaDoc);
    /* load it through a real run first, so the in-memory save exists and would go stale on a bug */
    const quotaHtml = "<!doctype html><html><body><script>window.ready=true;PAD.load('marker').then(function(v){window.__v=v;},function(e){window.__e=e.code;});<" + "/script></body></html>";
    await page.evaluate(({ id, html }) => LP.runApp({ id: id, name: "M5 quota", version: "1", spec: "lopda/1", buttons: true, permissions: [], html: html }), { id: quota, html: quotaHtml });
    const quotaFrame = await m5Frame(page);
    assert.ok(quotaFrame, "the quota probe is running");
    let quotaLoaded = null;
    for (let i = 0; i < 100 && !quotaLoaded; i++) {
      const got = await quotaFrame.evaluate(() => ({ v: window.__v, e: window.__e }));
      if (got.v !== undefined || got.e) quotaLoaded = got;
      else await page.waitForTimeout(50);
    }
    assert.equal(quotaLoaded && quotaLoaded.v, "QUOTA-ZZ", "the save was loaded into memory");
    await page.click("#home-key");
    await page.waitForSelector("#v-home:not([hidden])", { timeout: 8000 });
    /* leaving the run flushed the loaded save with a new updated/bytes; put the seed back so the
       failed-write assertions compare against the original document */
    await put(quota, quotaDoc);
    assert.deepEqual(await page.evaluate((id) => LP.S.kv[id], quota), { marker: "QUOTA-ZZ" },
      "the run put the save in S.kv");

    const quotaResult = await page.evaluate(async (id) => {
      const orig = LP.S.refs.kv.doc;
      LP.S.refs.kv.doc = function (sid) {
        const ref = orig.call(this, sid);
        if (sid === id) ref.set = function () { return Promise.reject({ code: "quota_exceeded" }); };
        return ref;
      };
      let result;
      try { result = await LP.appSaves.write(id, { marker: "CHANGED" }); }
      finally { LP.S.refs.kv.doc = orig; }
      return result;
    }, quota);
    assert.deepEqual(plain(quotaResult), { ok: false, code: "writefail" }, "a rejected document write is writefail");
    assert.deepEqual(await getRaw(quota), quotaDoc, "the old bytes survive a failed write");
    assert.deepEqual(await page.evaluate((id) => LP.S.kv[id], quota), { marker: "QUOTA-ZZ" },
      "a failed write leaves the in-memory save at its old value");
  } finally {
    await page.evaluate(async (list) => {
      try { if (LP.S.running) document.getElementById("home-key").click(); } catch (e) {}
      const items = LP.S.db.doc("data/users/local/appdata").collection("items");
      for (const id of list) { try { await items.doc(id).delete(); } catch (e) {} }
      for (const id of list) { try { delete LP.S.kv[id]; } catch (e) {} }
    }, ids).catch(() => {});
  }
  assert.deepEqual(errors, []);
});

/* ---------- M8: Tab completion, help polish, localized syntax errors ---------- */
test("terminal M8: Tab completes commands and paths and never runs anything", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const value = () => page.inputValue("#term-input");
  const rows = () => page.locator("#term-out .term-line").count();
  await page.click("#term-input");
  const before = await rows();

  await page.fill("#term-input", "sy");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "system", "one command candidate fills the word");
  assert.equal(await rows(), before, "Tab did not submit or run the command");

  await page.fill("#term-input", "  sy");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "  system", "leading spaces still complete the first word");

  await page.fill("#term-input", "s");
  const cycle = [];
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Tab");
    cycle.push(await value());
  }
  assert.deepEqual(cycle.slice(0, 6), ["saves", "sleep", "sort", "source", "stat", "system"], "sorted command candidates");
  assert.equal(cycle[6], "saves", "the cycle wraps");
  assert.equal(await rows(), before, "the cycle never ran a command");

  await page.fill("#term-input", "zz");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "zz", "no candidate leaves the line alone");

  await page.fill("#term-input", "cat /sys");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat /system/", "a directory gets its trailing slash");
  assert.equal(await rows(), before, "path completion does not run cat");

  /* a second Tab, without editing, moves on to the completed directory's first entry */
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat /system/config.json", "the next segment completes");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat /system/info", "and a further Tab cycles it");

  /* empty and whitespace-only lines have nothing to complete */
  await page.fill("#term-input", "");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "", "empty input is left alone");
  await page.fill("#term-input", "   ");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "   ", "whitespace is left alone");

  /* a trailing space still completes the first entry of the cwd */
  await page.fill("#term-input", "cat ");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat apps/", "the first cwd entry fills the empty word");

  /* quoted and option-like words are not completed */
  await page.fill("#term-input", 'echo "-n');
  await page.keyboard.press("Tab");
  assert.equal(await value(), 'echo "-n', "a quoted word is left alone");
  await page.fill("#term-input", "cat -");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat -", "an option-like word is left alone");

  await page.fill("#term-input", "cat /system/");
  const entries = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    entries.push((await value()).replace(/^cat \/system\//, ""));
  }
  assert.deepEqual(entries.slice(0, 4), ["config.json", "info", "storage", "version"], "sorted path candidates");
  assert.equal(entries[4], "config.json", "the path cycle wraps");

  await page.fill("#term-input", "cat /nope");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat /nope", "a failed path leaves the line alone");
  assert.equal(await rows(), before, "still nothing ran");

  /* a relative path resolves from the session cwd */
  await runLine(page, "cd /system");
  await page.click("#term-input");
  await page.fill("#term-input", "cat ../sy");
  await page.keyboard.press("Tab");
  assert.equal(await value(), "cat ../system/", "the relative directory completes");
  assert.deepEqual(errors, []);
});

test("terminal M8: sorted help, help <command> and localized syntax errors", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);

  let text = await fresh(page, "help");
  const lines = await termLines(page);
  const title = await page.evaluate(() => LP.tr("term.help.title"));
  const start = lines.indexOf(title);
  assert.ok(start >= 0, "the help header is on the scrollback");
  const listed = lines.slice(start + 1).filter(Boolean).map((l) => l.split("  ")[0]);
  assert.deepEqual(listed, [...listed].sort(), "help is sorted by name: " + JSON.stringify(listed));
  assert.ok(listed.indexOf("apps") < listed.indexOf("cat"), "apps comes before cat");

  text = await fresh(page, "help saves");
  const summary = await page.evaluate(() => LP.tr("term.cmd.saves.summary"));
  assert.ok(text.includes(summary), "help saves shows the localized summary");
  assert.ok(text.includes("saves list"), "and the usage line");

  text = await fresh(page, "help nope");
  const notFound = await page.evaluate(() => LP.tr("term.err.notfound", { name: "nope" }));
  assert.ok(text.includes(notFound), "an unknown command says it was not found");

  /* English first: the same broken line shows the English term.syntax.dquote text */
  const enDquote = await page.evaluate(() => LP.tr("term.syntax.dquote"));
  await submit(page, 'echo "unterminated');
  await page.waitForFunction((s) => document.getElementById("term-out").textContent.includes(s), enDquote, { timeout: 8000 });
  assert.ok((await lastLine(page)).includes(enDquote), "the English syntax message is shown");

  /* zh: an unterminated double quote shows the Chinese term.syntax.dquote text */
  await page.evaluate(() => LP.setLang("zh"));
  await page.waitForFunction(() => document.getElementById("term-title").textContent === LP.tr("term.title"));
  const dquote = await page.evaluate(() => LP.tr("term.syntax.dquote"));
  await submit(page, 'echo "unterminated');
  await page.waitForFunction((s) => document.getElementById("term-out").textContent.includes(s), dquote, { timeout: 8000 });
  assert.ok((await lastLine(page)).includes(dquote), "the Chinese syntax message is shown");

  await submit(page, "echo recovered-zh");
  await page.waitForFunction(() => {
    const l = document.querySelectorAll("#term-out .term-line");
    return l.length && l[l.length - 1].textContent === "recovered-zh";
  }, null, { timeout: 8000 });
  assert.equal(await lastLine(page), "recovered-zh", "the next command still works");
  assert.deepEqual(errors, []);
});

/* The 200-entry history cap and the 5,000-line / 1 MiB model cap are code-review concerns:
   filling them in a browser would be slow and prove less than reading the bounds in terminal.js. */

test("terminal: Ctrl+C, Escape and Stop end a running sleep 5 and the prompt comes back", { skip, timeout: 60000 }, async (t) => {
  const { p: page, errors } = await openTerm(t);
  const idle = () => page.waitForFunction(() => {
    const stop = document.getElementById("term-stop");
    return stop.hidden && document.getElementById("term-state").textContent === "";
  }, null, { timeout: 8000 });
  const echoBack = async (marker) => {
    await submit(page, "echo " + marker);
    await page.waitForFunction((s) => {
      const l = document.querySelectorAll("#term-out .term-line");
      return l.length && l[l.length - 1].textContent === s;
    }, marker, { timeout: 8000 });
    assert.equal(await lastLine(page), marker, "the terminal ran the next command");
  };

  for (const [label, abort] of [
    ["Ctrl+C", () => page.press("#term-input", "Control+c")],
    ["Escape", () => page.press("#term-input", "Escape")],
    ["Stop", () => page.click("#term-stop")],
  ]) {
    await submit(page, "sleep 5");
    await page.waitForSelector("#term-stop:not([hidden])", { timeout: 8000 });
    await abort();
    await idle();
    assert.equal(await page.locator("#v-terminal").isVisible(), true, label + " leaves the terminal usable");
    await echoBack("after-" + label.toLowerCase().replace("+", "-"));
  }
  assert.deepEqual(errors, []);
});

test("terminal: hidden from the home screen until Settings -> About -> developer mode, which survives a reload", { skip, timeout: 60000 }, async (t) => {
  const p = await browser.newPage({ viewport: { width: 375, height: 667 }, locale: "zh-CN" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  t.after(() => p.close());
  const labels = () => p.$$eval("#home .app.builtin .label", (l) => l.map((x) => x.textContent));
  const home = async () => {
    await p.waitForFunction(() => window.LP && LP.S.refs.settings && document.querySelectorAll("#home .app.builtin").length > 0);
    await sleep(300);   /* the settings document is read after the first draw */
    return labels();
  };
  await p.goto(`${base}/runtime/`, { waitUntil: "networkidle" });
  let tiles = await home();
  assert.ok(!tiles.includes("终端"), "a new phone has no terminal tile: " + tiles);
  assert.ok(tiles.includes("卡片盒") && tiles.includes("设置"), "the other built-ins are there");

  /* switch it on in About */
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-about-open");
  await p.waitForSelector("#v-set-about:not([hidden])");
  assert.equal(await p.locator("#set-dev").textContent(), "关");
  await p.click("#set-dev");
  assert.equal(await p.locator("#set-dev").textContent(), "开");
  assert.equal(await p.locator("#set-dev").getAttribute("aria-pressed"), "true");
  await p.click("#home-key");
  tiles = await home();
  assert.ok(tiles.includes("终端"), "developer mode shows the terminal");
  /* in its default place: after the store, before the card box */
  assert.equal(tiles.indexOf("终端"), tiles.indexOf("应用商店") + 1);

  /* kept across a reload; the other settings stay as they were */
  await p.reload({ waitUntil: "networkidle" });
  tiles = await home();
  assert.ok(tiles.includes("终端"), "developer mode is stored");
  await p.locator("#home .app", { hasText: "终端" }).click();
  await p.waitForSelector("#v-terminal:not([hidden])");
  await holdKey(p, "#home-key", 800);
  await p.waitForSelector("#v-home:not([hidden])");

  /* off again: the tile goes, the order keeps its place */
  await p.locator("#home .app", { hasText: "设置" }).click();
  await p.click("#set-about-open");
  await p.click("#set-dev");
  assert.equal(await p.locator("#set-dev").textContent(), "关");
  await p.click("#home-key");
  tiles = await home();
  assert.ok(!tiles.includes("终端"), "switched off, the tile is gone");
  assert.deepEqual(errors, []);
});
