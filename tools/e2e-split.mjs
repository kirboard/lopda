#!/usr/bin/env node
// Splits the per-app browser tests (tests/e2e-*.test.mjs) into groups of about equal time, so CI can run each
// group on its own runner. Times come from tests/e2e-times.json (seconds per file, from a CI run); a file not
// listed counts as DEFAULT seconds until the next refresh. No dependencies.
//
//   node tools/e2e-split.mjs list 2/3          the files of group 2 of 3, one per line
//   node tools/e2e-split.mjs run 2/3           runs them one file at a time (node --test), prints "e2e-time <file> <s>"
//   node tools/e2e-split.mjs times <ci.log>    rewrites tests/e2e-times.json from those lines in a CI log
//
// Files run one at a time inside a group, as a local run of one file would go: the link tests time real audio
// between two pages, and a busy runner makes those flaky. The CI time budget (CONTRIBUTING.md, "CI time") is
// checked by tests/ci-budget.test.mjs.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(import.meta.dirname, "..");
const TIMES = join(ROOT, "tests", "e2e-times.json");
export const DEFAULT = 20;

export function files() {
  return readdirSync(join(ROOT, "tests")).filter((f) => /^e2e-.+\.test\.mjs$/.test(f)).sort();
}
export function times() {
  try { return JSON.parse(readFileSync(TIMES, "utf8")); } catch { return {}; }
}
/* longest first, each file into the group with the least time so far: n groups of [{file, s}] and their sums */
export function split(n, list = files(), t = times()) {
  const groups = Array.from({ length: n }, () => ({ files: [], s: 0 }));
  const items = list.map((f) => ({ f, s: typeof t[f] === "number" ? t[f] : DEFAULT }))
    .sort((a, b) => b.s - a.s || (a.f < b.f ? -1 : 1));
  for (const it of items) {
    const g = groups.reduce((m, x) => (x.s < m.s ? x : m), groups[0]);
    g.files.push(it.f); g.s += it.s;
  }
  groups.forEach((g) => g.files.sort());
  return groups;
}
function part(arg) {
  const m = /^(\d+)\/(\d+)$/.exec(arg || "");
  if (!m || +m[1] < 1 || +m[1] > +m[2]) { console.error("give a group as k/n, for example 2/3"); process.exit(2); }
  return split(+m[2])[+m[1] - 1];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "list") {
    console.log(part(arg).files.join("\n"));
  } else if (cmd === "run") {
    const g = part(arg);
    console.log(`group ${arg}: ${g.files.length} files, about ${Math.round(g.s / 60)} min`);
    let failed = 0;
    const took = [];
    for (const f of g.files) {
      const t0 = Date.now();
      const r = spawnSync(process.execPath, ["--test", join("tests", f)], { cwd: ROOT, stdio: "inherit" });
      const s = Math.round((Date.now() - t0) / 1000);
      took.push(`e2e-time ${f} ${s}`);
      if (r.status !== 0) { failed++; console.log(`FAILED ${f}`); }
    }
    console.log(took.join("\n"));
    process.exit(failed ? 1 : 0);
  } else if (cmd === "times") {
    const t = times();
    let n = 0;
    for (const m of readFileSync(arg, "utf8").matchAll(/e2e-time (e2e-[\w.-]+\.test\.mjs) (\d+)/g)) { t[m[1]] = +m[2]; n++; }
    const keep = new Set(files());
    const out = {};
    for (const f of Object.keys(t).sort()) if (keep.has(f)) out[f] = t[f];
    writeFileSync(TIMES, JSON.stringify(out, null, 2) + "\n");
    console.log(`${n} times read, ${Object.keys(out).length} files in tests/e2e-times.json`);
  } else {
    console.error("usage: node tools/e2e-split.mjs list|run k/n, or times <ci.log>");
    process.exit(2);
  }
}
