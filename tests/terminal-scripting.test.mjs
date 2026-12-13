// M9 (docs/design/terminal-progress.md 13): the shell's scripting subset, `saves set --create` and
// `cheat`, run end to end through the real engine, VFS, /tmp and /apps providers and commands.
//   variables, $? $# $@ $1-$9, for, if/elif/else, test/[, true/false, ||, source/.
//   saves set --create (LopdaCheats.setPath), cheat <app> <name> [value] [--yes]
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { read, runScript } from "./helpers.mjs";

const FILES = [
  "runtime/cheats.js",
  "runtime/terminal/term-registry.js",
  "runtime/terminal/term-lexer.js",
  "runtime/terminal/term-parser.js",
  "runtime/terminal/term-stream.js",
  "runtime/terminal/term-paths.js",
  "runtime/terminal/term-vfs.js",
  "runtime/terminal/term-providers.js",
  "runtime/terminal/term-commands-fs.js",
  "runtime/terminal/term-commands-common.js",
  "runtime/terminal/term-commands-text.js",
  "runtime/terminal/term-commands-json.js",
  "runtime/terminal/term-commands-util.js",
  "runtime/terminal/term-commands-saves.js",
  "runtime/terminal/term-commands-shell.js",
  "runtime/terminal/term-commands-cheat.js",
  "runtime/terminal/term-exec.js",
  "runtime/terminal/term-engine.js",
  "runtime/terminal/term-commands-basic.js",
];

const CHEATS = [
  { id: "unlock-all", zh: "解锁所有奖品", en: "Unlock every prize",
    ops: [{ op: "merge", path: "save.owned", value: { fan: 1, kite: 1 } }] },
  { id: "tickets", zh: "票数设为 N", en: "Set tickets to N",
    arg: { type: "int", min: 0, max: 99999 },
    ops: [{ op: "set", path: "save.tix", value: "$arg" }] },
  { id: "mode", zh: "模式", en: "Mode", arg: { type: "choice", choices: ["easy", "hard"] },
    ops: [{ op: "set", path: "save.mode", value: "$arg" }] },
  { id: "bad", zh: "坏", en: "Bad", ops: [{ op: "add", path: "save.tix", value: 1 }, { op: "merge", path: "save.tix", value: { a: 1 } }] },
];

const STATE = { docs: {}, writes: [], writeResult: null };
const LP = {
  RUNTIME_VERSION: "9.9.9",
  I18N: { lang: "en" },
  builtins: [],
  S: {
    db: null,
    apps: [
      { id: "night-market", name: "夜市", i18n: { en: { name: "Night Mkt" } }, version: "1.0.0", cheats: CHEATS },
      { id: "paint", name: "Paint", version: "1.0.0" },
    ],
  },
  appSaves: {
    list() { return Promise.resolve([]); },
    read(id) { return Promise.resolve(STATE.docs[id] ? JSON.parse(JSON.stringify(STATE.docs[id])) : null); },
    write(id, kv, opts) {
      STATE.writes.push({ id, kv: JSON.parse(JSON.stringify(kv)), opts: JSON.parse(JSON.stringify(opts || {})) });
      if (STATE.writeResult) return Promise.resolve(STATE.writeResult);
      const d = STATE.docs[id];
      if (!d) return Promise.resolve({ ok: false, code: "missing" });
      if (opts && opts.expectedUpdated !== d.updated) return Promise.resolve({ ok: false, code: "stale" });
      STATE.docs[id] = { kv: JSON.parse(JSON.stringify(kv)), updated: d.updated + 1 };
      return Promise.resolve({ ok: true, updated: d.updated + 1, bytes: JSON.stringify(kv).length });
    },
  },
};
LP.tr = (k) => k;

const ctx = runScript(FILES[0], { LP });
for (const file of FILES.slice(1)) vm.runInContext(read(file), ctx, { filename: file });

function tr(key, vars) {
  return vars ? key + JSON.stringify(vars) : key;
}

function shell(lang) {
  const R = ctx.LopdaTermRegistry.create();
  const deps = { tr, LP };
  ctx.LopdaTermCommandsBasic.register(R, deps);
  ctx.LopdaTermCommandsFs.register(R, deps);
  ctx.LopdaTermCommandsText.register(R, deps);
  ctx.LopdaTermCommandsJson.register(R, deps);
  ctx.LopdaTermCommandsUtil.register(R, deps);
  ctx.LopdaTermCommandsSaves.register(R, deps);
  ctx.LopdaTermCommandsShell.register(R, deps);
  ctx.LopdaTermCommandsCheat.register(R, deps);
  const fs = ctx.LopdaTermVFS.create({ providers: ctx.LopdaTermProviders.create({ LP, S: LP.S, db: null }) });
  const session = { cwd: "/", env: {}, status: 0, clear() {}, lang: lang || "en" };
  const engine = ctx.LopdaTermEngine.create({ registry: R, session, fs, sys: null, tr });
  async function run(line) {
    const out = [], err = [];
    const w = (arr) => ({ write(c) { arr.push(c); return Promise.resolve(); }, close() { return Promise.resolve(); } });
    const res = await engine.run(line, { out: w(out), err: w(err), clear() {} });
    const text = (cs) => cs.map((c) => c.kind === "text" ? c.text : c.kind === "lines" ? c.lines.join("\n") + "\n" : JSON.stringify(c.value) + "\n").join("");
    return { code: res.code, out: text(out), err: text(err) };
  }
  return { run, session, fs };
}

test("variables, $?, quotes and splitting", async () => {
  const { run, session } = shell();
  let r = await run("x=hello; echo $x ${x}!");
  assert.equal(r.out, "hello hello!\n");
  assert.equal(session.env.x, "hello");
  r = await run("y='a  b'; echo $y; echo \"$y\"");
  assert.equal(r.out, "a b\na  b\n");
  r = await run("echo '$x' \\$x");
  assert.equal(r.out, "$x $x\n");
  r = await run("false; echo $?; true; echo $?");
  assert.equal(r.out, "1\n0\n");
  r = await run("echo [$unset] $");
  assert.equal(r.out, "[] $\n");
  r = await run("e=; $e");
  assert.equal(r.code, 0);
  r = await run("x=1 echo hi");
  assert.equal(r.code, 2);
});

test("|| and && skip and run", async () => {
  const { run } = shell();
  let r = await run("false || echo b");
  assert.equal(r.out, "b\n");
  r = await run("true || echo b; echo c");
  assert.equal(r.out, "c\n");
  r = await run("false && echo x || echo y");
  assert.equal(r.out, "y\n");
});

test("for loops and the loop limit", async () => {
  const { run } = shell();
  let r = await run("for i in a b c; do echo $i; done");
  assert.equal(r.out, "a\nb\nc\n");
  r = await run("list='1 2 3'; for n in $list; do echo n$n; done");
  assert.equal(r.out, "n1\nn2\nn3\n");
  r = await run("for i in; do echo x; done; echo $?");
  assert.equal(r.out, "0\n");
  r = await run("for i in a b | cat");
  assert.equal(r.code, 2);
  r = await run("for 1 in a; do echo; done");
  assert.equal(r.code, 2);
});

test("if, elif, else and test / [", async () => {
  const { run } = shell();
  let r = await run("n=5; if [ $n -gt 3 ]; then echo big; elif [ $n -eq 3 ]; then echo three; else echo small; fi");
  assert.equal(r.out, "big\n");
  r = await run("n=3; if test $n -gt 3; then echo big; elif test $n -eq 3; then echo three; else echo small; fi");
  assert.equal(r.out, "three\n");
  r = await run("if [ -z \"\" ]; then echo empty; fi; if [ a != b ]; then echo diff; fi; if [ ! -n \"\" ]; then echo not; fi");
  assert.equal(r.out, "empty\ndiff\nnot\n");
  r = await run("[ 1 -lt ]");
  assert.equal(r.code, 2);
  r = await run("[ 1 = 1");
  assert.equal(r.code, 2);
  r = await run("[ -d /tmp ] && echo dir; [ -f /tmp ] || echo notfile; [ -e /nope ] || echo gone");
  assert.equal(r.out, "dir\nnotfile\ngone\n");
});

test("source runs a script file with arguments, comments and line numbers", async () => {
  const { run, session } = shell();
  const script = [
    "# a test script",
    "count=0",
    "for w in $@; do",
    "  echo \"arg $w\"",
    "  count=$w",
    "done",
    "echo $# $1 \\",
    "  more",
  ].join("\n");
  /* an interactive line is one line: build the file a line at a time, as a player would */
  for (const line of script.split("\n")) {
    const r0 = await run("echo '" + line.replace(/'/g, "'\\''") + "' >> /tmp/s.sh");
    assert.equal(r0.code, 0, r0.err);
  }
  assert.equal(session.env.count, undefined);
  let r = await run("source /tmp/s.sh x y; echo $count");
  assert.equal(r.out, "arg x\narg y\n2 x more\ny\n");
  r = await run(". /tmp/s.sh");
  assert.equal(r.out, "0 more\n");
  r = await run("echo 'echo ok' > /tmp/bad.sh; echo 'if true; then' >> /tmp/bad.sh; source /tmp/bad.sh");
  assert.equal(r.code, 2);
  assert.match(r.err, /term\.err\.scriptat\{"name":"bad\.sh","line":2\}/);
});

test("source refuses deep recursion", async () => {
  const { run } = shell();
  await run("echo 'source /tmp/r.sh' > /tmp/r.sh");
  const r = await run("source /tmp/r.sh");
  assert.equal(r.code, 1);
  assert.match(r.err, /term\.err\.depth/);
});

test("saves set --create makes missing objects and only grows arrays by one", async () => {
  STATE.docs["night-market"] = { kv: { save: { v: 1, tix: 3, owned: {}, list: [1] } }, updated: 10 };
  STATE.writes.length = 0;
  const { run } = shell();
  let r = await run("saves edit night-market");
  assert.equal(r.code, 0, r.err);
  r = await run("saves set save.caps.fan 2");
  assert.equal(r.code, 1, "plain set still refuses a missing path");
  r = await run("saves set --create save.caps.fan 2");
  assert.equal(r.code, 0, r.err);
  r = await run("saves set --create save.list[1] 5");
  assert.equal(r.code, 0, r.err);
  r = await run("saves set --create save.list[5] 5");
  assert.equal(r.code, 1);
  r = await run("saves set --create save.__proto__.x 1");
  assert.equal(r.code, 1);
  r = await run("saves get save");
  assert.deepEqual(JSON.parse(r.out), { v: 1, tix: 3, owned: {}, list: [1, 5], caps: { fan: 2 } });
  r = await run("saves set --nope a 1");
  assert.equal(r.code, 2);
  assert.equal(STATE.writes.length, 0, "nothing is written before commit --yes");
});

test("cheat lists apps and their cheats in the player's language", async () => {
  let r = await shell("en").run("cheat");
  assert.equal(r.out, 'night-market  Night Mkt  term.cheat.count{"n":4}\n');
  r = await shell("zh").run("cheat night-market");
  assert.equal(r.out, "unlock-all  解锁所有奖品\ntickets <0-99999>  票数设为 N\nmode <easy|hard>  模式\nbad  坏\n");
  r = await shell("en").run("cheat paint");
  assert.equal(r.code, 1);
  assert.match(r.err, /term\.err\.nocheats/);
  r = await shell("en").run("cheat nope");
  assert.match(r.err, /term\.err\.app/);
});

test("cheat shows the diff, then writes only with --yes", async () => {
  STATE.docs["night-market"] = { kv: { save: { v: 1, tix: 3, owned: { cup: 1 } } }, updated: 10 };
  STATE.writes.length = 0;
  const { run } = shell();
  let r = await run("cheat night-market unlock-all");
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /\+ {6}"fan": 1/);
  assert.match(r.out, /term\.cheat\.warning/);
  assert.equal(STATE.writes.length, 0);
  r = await run("cheat night-market unlock-all --yes");
  assert.equal(r.code, 0, r.err);
  assert.equal(STATE.writes.length, 1);
  assert.deepEqual(STATE.writes[0].opts, { expectedUpdated: 10 });
  assert.deepEqual(STATE.docs["night-market"].kv.save.owned, { cup: 1, fan: 1, kite: 1 });
  r = await run("cheat night-market unlock-all --yes");
  assert.match(r.out, /term\.save\.nochanges/);
  assert.equal(STATE.writes.length, 1, "no write when nothing changes");
  r = await run("cheat --yes night-market tickets 500");
  assert.equal(r.code, 0, r.err);
  assert.equal(STATE.docs["night-market"].kv.save.tix, 500);
  r = await run("cheat night-market mode hard --yes");
  assert.equal(STATE.docs["night-market"].kv.save.mode, "hard");
});

test("cheat refuses bad arguments, failing ops, missing and stale saves", async () => {
  STATE.docs["night-market"] = { kv: { save: { v: 1, tix: 3 } }, updated: 20 };
  STATE.writes.length = 0;
  const { run } = shell();
  let r = await run("cheat night-market tickets");
  assert.equal(r.code, 2);
  r = await run("cheat night-market tickets 100000");
  assert.equal(r.code, 2);
  r = await run("cheat night-market tickets -1");
  assert.equal(r.code, 2);
  r = await run("cheat night-market mode medium");
  assert.equal(r.code, 2);
  r = await run("cheat night-market unlock-all 3");
  assert.equal(r.code, 2);
  r = await run("cheat night-market nope");
  assert.match(r.err, /term\.err\.cheatunknown/);
  r = await run("cheat night-market bad --yes");
  assert.equal(r.code, 1);
  assert.match(r.err, /term\.err\.cheatfail\{"name":"bad","n":2\}/);
  assert.equal(STATE.docs["night-market"].kv.save.tix, 3, "a failing cheat changes nothing");
  STATE.writeResult = { ok: false, code: "stale" };
  r = await run("cheat night-market tickets 9 --yes");
  assert.match(r.err, /term\.err\.cheatstale/);
  STATE.writeResult = { ok: false, code: "running" };
  r = await run("cheat night-market tickets 9 --yes");
  assert.match(r.err, /term\.err\.saverunning/);
  STATE.writeResult = null;
  delete STATE.docs["night-market"];
  r = await run("cheat night-market tickets 9 --yes");
  assert.match(r.err, /term\.err\.cheatnosave/);
});

test("a script can drive cheats and saves", async () => {
  STATE.docs["night-market"] = { kv: { save: { v: 1, tix: 0, owned: {} } }, updated: 1 };
  const { run } = shell();
  const r = await run("for c in unlock-all; do cheat night-market $c --yes; done && cheat night-market tickets 77 --yes");
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(STATE.docs["night-market"].kv.save, { v: 1, tix: 77, owned: { fan: 1, kite: 1 } });
});
