// sdk/lo-course.js: the release bookkeeping and its framework block, as tools/bundle-app.mjs and tools/check-app.mjs
// handle them. The library's own rules and screens are tested elsewhere; this file is the tool side, mirroring
// the lo-learn tool tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readJSON, tool, copyApp, checker } from "./helpers.mjs";
const check = await checker();
import { LIBC, LIBC_MIN, LIBC_VERSION, LIBC_BLOCK, appText, build, sha } from "../tools/lo-game-lib.mjs";

/* the library is being written in another place: until sdk/lo-course.js is here, these tests have nothing to check */
const skip = existsSync(join(ROOT, "sdk", "lo-course.js")) ? false : "sdk/lo-course.js does not exist yet";

test("the current lo-course.js is a released version", { skip }, () => {
  const versions = readJSON("sdk/lo-course.versions.json");
  assert.equal(LIBC_VERSION, "0.5.0");
  assert.match(LIBC_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(versions[LIBC_VERSION], sha(LIBC), "bump VERSION and add the new hash to sdk/lo-course.versions.json");
  assert.equal(versions[LIBC_VERSION + " min"], sha(LIBC_MIN), "add the stripped copy's hash too (node tools/bundle-app.mjs --hash)");
  assert.match(LIBC, new RegExp("lo-course\\.js " + LIBC_VERSION.replace(/\./g, "\\.")), "header comment names the version");
  assert.doesNotMatch(LIBC, /<\/script/i);
});

/* the counter template with an empty lo-learn, lo-title and lo-course block in front of its script.
   order decides where the blocks sit; learn / title drop one of them. */
function withCourse(t, { learn = true, title = true, order = "learn,title,course" } = {}) {
  const dir = copyApp(t, "sdk/template", "my-app");
  const file = join(dir, "index.html");
  const block = {
    learn: `<script data-lo-learn="0.1.0"></script>\n`,
    title: `<script data-lo-title="0.1.1"></script>\n`,
    course: `<script data-lo-course="0.1.0"></script>\n`
  };
  const extra = order.split(",")
    .filter((k) => (k === "learn" ? learn : k === "title" ? title : true))
    .map((k) => block[k]).join("");
  writeFileSync(file, readFileSync(file, "utf8").replace("<script>", extra + "<script>"));
  return { dir, file };
}

test("an empty lo-course block fails the checker; the tool fills it, and the app passes", { skip }, (t) => {
  const { dir, file } = withCourse(t);
  assert.match(check(dir).out, /the lo-course block is empty/);
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /lo-course \d+\.\d+\.\d+/);
  const html = readFileSync(file, "utf8");
  assert.ok(html.includes(`<script data-lo-course="${LIBC_VERSION}">\n${LIBC_MIN}</script>`));
  assert.ok(html.includes("<script data-lo-font=\"lopix12\">"), "the title block's font follows");
  assert.equal(build(html, dir), html, "idempotent");
  const c = check(dir);
  assert.equal(c.code, 0, c.out);
  assert.match(c.out, new RegExp(`lo-course ${LIBC_VERSION.replace(/\./g, "\\.")} verified`));
  /* the framework copy is never scanned as the app's own code */
  assert.ok(!appText(html).includes("var LoCourse"), "appText drops the block");
  /* an edited copy is rejected */
  writeFileSync(file, html.replace(LIBC_BLOCK, (m) => m.replace("</script>", "/* mine */\n</script>")));
  assert.match(check(dir).out, /the lo-course copy differs from every released version/);
});

test("a lo-course block with no data-lo-learn block fails the checker", { skip }, (t) => {
  const { dir } = withCourse(t, { learn: false });
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const c = check(dir);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /the lo-course block needs a data-lo-learn block: add an empty one and run the bundler/);
});

test("a lo-course block with no data-lo-title block fails the checker", { skip }, (t) => {
  const { dir } = withCourse(t, { title: false });
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const c = check(dir);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /the lo-course block needs a data-lo-title block for its font: add an empty one and run the bundler/);
});

test("a lo-course block before the data-lo-learn block fails the checker", { skip }, (t) => {
  const { dir } = withCourse(t, { order: "course,learn,title" });
  const r = tool("bundle-app.mjs", dir);
  assert.equal(r.code, 0, r.out);
  const c = check(dir);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /the lo-course block must come after the data-lo-learn block/);
});
