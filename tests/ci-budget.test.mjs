// The CI time budget (CONTRIBUTING.md, "CI time"): the per-app browser tests are split into the groups the
// workflow lists, every file runs in exactly one group, and no group is expected to pass the budget. When this
// fails, add a group to e2e-apps in .github/workflows/test.yml, or split the slow file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOT, read } from "./helpers.mjs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { split, files, times, DEFAULT } = await import(pathToFileURL(join(ROOT, "tools", "e2e-split.mjs")).href);
export const BUDGET_S = 10 * 60;

function groupCount() {
  const y = read(".github/workflows/test.yml");
  const m = /group: \[([^\]]+)\]/.exec(y.slice(y.indexOf("e2e-apps:")));
  assert.ok(m, "e2e-apps has a matrix of groups");
  const parts = m[1].split(",").map((s) => s.trim()).filter((s) => s !== "studio");
  const n = parts.length;
  assert.deepEqual(parts, Array.from({ length: n }, (_, i) => `${i + 1}/${n}`), "groups are 1/n .. n/n");
  return n;
}

test("e2e split: every app's browser test file runs in exactly one group", () => {
  const n = groupCount();
  const all = split(n).flatMap((g) => g.files).sort();
  assert.deepEqual(all, files());
});

test("e2e split: no group is expected to pass the CI time budget", () => {
  const n = groupCount(), t = times();
  for (const [f, s] of Object.entries(t)) assert.ok(s <= BUDGET_S, `${f} alone takes ${s} s: split the file`);
  split(n).forEach((g, i) => assert.ok(g.s <= BUDGET_S,
    `group ${i + 1}/${n} is about ${Math.round(g.s / 60)} min: add a group in .github/workflows/test.yml`));
});

test("e2e split: tests/e2e-times.json names only files that exist; new files count as the default", () => {
  const have = new Set(files());
  for (const f of Object.keys(times())) assert.ok(have.has(f), `${f} is gone: node tools/e2e-split.mjs times <ci.log>`);
  assert.ok(DEFAULT > 0);
});
