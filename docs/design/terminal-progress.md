# Lo-PDA Terminal — project ledger

Spec: `docs/design/terminal.md`.
Status: **M0-M5 MERGED (1.16.0). M8 polish = IMPLEMENTED AND REVIEWED (Tab completion, help polish, localized syntax errors; PR pending owner, 1.20.0). Hidden from the home screen unless Settings -> About -> developer mode is on (owner 2026-12-06, decisions.md §106). No new writes; persisted history stays out unless the owner asks (D10). Python is out of the 1.0 roadmap. M9 scripting, `saves set --create` and app cheats = IMPLEMENTED (1.21.0, section 13, decisions.md §109; PR pending owner).**
M1 is the first implementation module; M2 and later stay blocked until M1 is independently
reviewed and approved. The two M5 write-gate blockers from the audit are already fixed in §4.4.

This file is the persistent task ledger for the Terminal project. It records the workflow, the
module ownership, the review state and the decisions that were approved. Update it after every
review round; never claim a module is done without a passing test run and an independent review.

## 1. Operating rules

Roles (each is a separate agent session; see §2 for how they map to this repository's agents):

| Role | May write | Job |
|---|---|---|
| Coordinator (Tech Lead) | integration only | owns contracts, file ownership, integration, independent verification, this ledger |
| Architect | nothing (report only) | independent architecture analysis and critique |
| Explore | nothing | read-only repository investigation |
| Implementer | only its module's files | implements one bounded module against a frozen contract |
| Test Engineer | only its module's test files | writes automated tests from the contract and the spec |
| Reviewer | nothing | independent read-only review of a completed module |

Workflow for every module:

```
Plan -> Implement -> Test -> Independent Review -> Fix -> Re-test -> Re-review -> Approved
```

- A reviewer must never be the author of the code it reviews. Each review is a fresh session.
- Reviewers never modify files. The Coordinator applies review findings through the Implementer
  (or fixes trivial integration glue itself) and reruns the tests.
- Parallel implementation is allowed only when the interface contract is frozen and file
  ownership is disjoint. No two agents edit the same file.
- The Coordinator verifies every claim independently: `git diff`, `node --test`,
  `node tools/check-app.mjs registry/apps/*` (when registry apps are touched), and the
  relevant Playwright/e2e checks.
- Human approval is required at architecture and milestone gates, and for the decisions listed
  in §5. Trivial implementation details covered by the spec are not escalated.

## 2. Agent configuration in this workspace

Verified 2026-12-02:

- OpenCode user config: `~/.config/opencode/opencode.jsonc` (schema only; no project agents).
- OpenCode agents: `~/.config/opencode/agents/deepseek.md` (read-only researcher: read/glob/grep/
  lsp/skill/webfetch/websearch allowed, edit/bash denied) and `deepseek-worker.md` (writer:
  edits and shell allowed; push/commit/reset/rm -rf/sudo denied).
- Claude Code agent: `.claude/agents/implementer.md` (model sonnet; bounded implementation;
  runs the two project commands; never commits).
- The `subagent` tool exposes `explore` (read-only codebase investigation) and `general`
  (multi-step work, including writes).
- Skill `deepseek-subagent` / `deepseek-foreman` documents delegating bounded work to a
  DeepSeek Flash session through OpenCode.

Mapping used by this project:

- Explore -> `explore` subagent.
- Architect / Reviewer -> fresh `explore` or `general` session with an explicit read-only
  instruction; the review verdict is checked by the Coordinator before it is accepted.
- Implementer / Test Engineer -> `general` session with a file-ownership whitelist.

There is no dedicated reviewer agent with a hard "edit denied" permission in the OpenCode
config today. Reviews therefore use the read-only `explore` agent, and the Coordinator verifies
with `git status` / `git diff` that a review session changed nothing.

## 3. Module ledger

Status vocabulary used below:

- **VERIFIED** — checked against the current code on 2026-12-02, with `path:line`.
- **PROPOSED** — a contract or design that is not implemented yet; it may change at its gate.
- **APPROVED** — the owner approved it on 2026-12-02; it is binding for the project.
- **IMPLEMENTED** — code exists, the tests pass, and an independent reviewer approved it.
  Nothing in this project is IMPLEMENTED yet; M1 is the first module.

| ID | Module | Owner files | Tests | State |
|---|---|---|---|---|
| M0 | Architecture audit | `docs/design/terminal-progress.md`, `docs/decisions.md` | n/a | **APPROVED 2026-12-02** |
| M1 | Terminal shell UI | see §7.1 | see §7.1 | **APPROVED** (owner authorized M2; [PR #569](https://github.com/nowheremanx/lopda/pull/569) all checks green; implementer `ses_dc5dbc550ffe1GXlCnMdwtd4Yn`, tests `ses_dc5daee31ffeLj1O3lotfNDGPZ`, reviewer `ses_dc5cf5a93ffdu4mBYWFEp3iLDs`) |
| M2 | Command engine | see §8.1 | see §8.1 | **MERGED** (PR #573, squash `0fb25ffa`; runtime 1.12.0) |
| M3 | Virtual filesystem | see §9.1 | see §9.1 | **APPROVED — PR pending owner** (final review: APPROVED, no blockers; implementer `ses_dbcbd7570ffeuWyfhhp999Jt3U`, tests `ses_dbcbd7560ffeBF1A9dBfN8aCXS`, reviewer `ses_dbca736d2ffe1EJpOhswDceRKe`) |
| M4 | Pipes, redirection, utilities | see §10 | see §10 | **APPROVED — PR pending owner** (final review: APPROVED, no blockers) |
| M5 | Native system and saves | see §11 | see §11 | **APPROVED — PR pending owner** (final review: APPROVED, no blockers) |
| M6 | Python feasibility prototype | tbd | tbd | not in the 1.0 roadmap (D7) |
| M7 | Python integration | tbd | tbd | not in the 1.0 roadmap (D7) |
| M8 | Polish | see §12 | see §12 | **APPROVED — PR pending owner** (final review: APPROVED, no blockers) |

**Implemented functionality to date: none.** M0 produced this audit only; M1 is the first
production change.

## 4. Milestone 0 — findings and plan

Everything in §4.1, §4.1b and §4.2 is **VERIFIED** against the current code. §4.3–§4.5 are
**PROPOSED** contracts; §4.6 is the plan; §4.6b is external research plus a proposed spike.
None of it is implemented yet.

### 4.1 VERIFIED — integration facts (Coordinator, 2026-12-02)

- A built-in is a file under `runtime/apps/` loaded by `runtime/index.html` after `core.js` and
  before `boot.js`; it calls `LP.builtin({ id, label, icon, view, open, enter, leave, lang,
  ready, ... })` (`runtime/core.js:23-35`, `runtime/index.html:1088-1107`).
- `LP.show(name)` hides every `#screen > .view`, calls `leave()` on every other built-in with a
  view, hides the chin pad unless the target has `keepPad`, then calls `enter()`
  (`runtime/core.js:213-222`).
- A view is a `<section class="view" id="v-<name>">` in `runtime/index.html`; it is `flex:1;
  min-height:0; overflow:auto` by default (`runtime/lopda.css:38`). A screen that manages its own
  scrolling adds a flex-column class and `overflow:hidden` (e.g. `.scripts-view`,
  `runtime/lopda.css:718-719`).
- The chin pad routes buttons through `LP.padRoute(name, fn)` only while the pad is shown
  (`runtime/core.js:621-645`). Core ignores keydown when the target is an `INPUT`/`TEXTAREA`
  (`runtime/core.js:704-709`), and CSS hides the pad while the software keyboard is up
  (`runtime/lopda.css:41-43`). A built-in keeps the pad with `keepPad:true` and calls
  `LP.showPad(true)` in `enter()` (see `runtime/apps/notes.js:899-903`).
- Every non-vendor `.js` under `runtime/` must be ES5-style (no `let`/`const`/arrow/class), loaded
  by `index.html` and listed in `sw.js` `SHELL` (`tests/repo.test.mjs:112-135`,
  `tests/helpers.mjs:12-14`). This applies to a new `runtime/terminal/` folder. Third-party
  files must live under `runtime/vendor/` (excluded by the same filter) and keep their licence.
- `RUNTIME_VERSION` (`runtime/core.js:260`, currently `1.7.4`) and `VERSION` in `runtime/sw.js:8`
  must move together on every runtime change (`tests/repo.test.mjs:73-80`).
- Strings live in one flat zh/en table (`runtime/strings.js`); every `tr("...")` literal, every
  `label:"..."`, and every `data-i18n*` key must exist in both languages
  (`tests/strings.test.mjs`).
- The runtime page ships **no CSP**; the strict CSP is applied only to sandboxed community apps
  (`sdk/pad-shim.js:493-495`). The GitHub Pages workflow adds no headers
  (`.github/workflows/pages.yml`). WASM is therefore allowed on the runtime page today, but
  Pyodide assets would still need a hosting/offline decision.
- The service worker caches shell files on install and deletes old caches on activate
  (`runtime/sw.js:18-38`). Anything large and lazy must not go into `SHELL`, or every install
  pays for it.

### 4.1b PROPOSED — existing files to edit (integration checklist)

| File | Edit |
|---|---|
| `runtime/index.html` | Add `<section class="view terminal-view" id="v-terminal" hidden>` as a direct child of `#screen` (before `#v-run`); add `<link rel="stylesheet" href="terminal/terminal.css">`; add one exact `<script src="terminal/term-*.js"></script>` per module and `<script src="apps/terminal.js"></script>` after `core.js`, before `boot.js`. |
| `runtime/sw.js` | Add every new `.js` and `terminal.css` to `SHELL`; bump `VERSION` with `RUNTIME_VERSION`. |
| `runtime/core.js` | Bump `RUNTIME_VERSION`; add `"terminal"` to `PAD_ORDER` only if D4 keeps the pad. The icon is a function returning 16 rows inside `apps/terminal.js`, so **no `ICONS` edit** is needed (`core.js:495`). |
| `runtime/strings.js` | `app.terminal` plus every literal `tr("term.…")` key and any `data-i18n*` in the new view, zh and en. |
| `runtime/homeorder.js` | Add `"b:terminal"` to `DEFAULT` before `"b:settings"` (D12). |
| `tests/homeorder.test.mjs` | Add `"terminal"` to `BUILTINS` (line 9) and to the expected list (lines 15-17); tests 2/4/5/6 compare against `H.DEFAULT`. |
| `tests/e2e-terminal.test.mjs` (new) | UI/e2e coverage; picked up by CI's `e2e (apps)` glob. |
| `tests/runtime-shots.mjs` | Optional: add `terminal: "终端"` to `LABEL` and capture steps; the home screenshot changes because a tile is added. |
| `docs/decisions.md` | §94 records the M0 approval (done 2026-12-02). |
| `CLAUDE.md` | Terminal added to the design-drafts list (done 2026-12-02); the runtime layout entry follows when M1 lands. |
| `runtime/apps/store.js`, `notes.js`, `scripts.js` (M5) | The native read/write APIs in §4.4; these are never edited in parallel with each other. |
| `NOTICE`, `LICENSING.md`, `tests/repo.test.mjs` (M6 only) | Only if a vendored Python runtime is ever shipped; the licence test uses a fixed vendor list. |

### 4.2 VERIFIED — storage map

| Virtual path | Real source | Mode |
|---|---|---|
| `/system/info`, `/system/version`, `/system/storage` | a fixed projection: `LP.RUNTIME_VERSION`, `LP.I18N.lang`, `LP.builtins` count, `S.apps` count, `navigator.storage.estimate/persisted`, `!!S.db`. **Never serialise `LP.S`** (it holds `kv`, `running`, `refs`); test a fake secret is absent. | read-only |
| `/system/config.json` | a fixed projection: `{runtime, lang, storage:{quota,usage,persisted}, apps, builtins, shell:{version}}`; no settings document, no secrets | read-only |
| `/system/logs/` | no logging facility exists; do not invent one | absent in v1 |
| `/apps/index.json`, `/apps/<id>/manifest.json` | a **projection** of installed metadata `data/users/local/apps/items/<id>` (no `html`; code is in `data/users/local/code/items/<id>`) + built-ins. `description`/`category` are not stored at install, so they may be absent; label it a metadata projection, not the original manifest. | read-only |
| `/saves/<id>.json` | `data/users/local/appdata/items/<id>`, shape `{v:1,kv,schema?,updated?,bytes?,app?}` (`runtime/appsaves.js:2-8`, `runtime/apps/store.js:598-666`) | read; write only in M5 through a new native API |
| `/users/preferences.json` | `data/users/local/settings` (`{sound,volume,ui,lang,homeTipDismissed?}`) | read-only |
| `/notes/<id>.md`, `/notes/index.json` | `data/users/local/notes/items/<id>` (`{body,updated,created?,pinned?,day?,src?,deleted?}`) | read-only; no notes write in v1 (D9) |
| `/scripts/index.json` | `data/users/local/scripts/items/<id>` and `.../data/<id>` | read-only, metadata first |
| `/tmp/` | in-memory, per session, capped | writable, never persisted |

Not exposed in v1 (explicitly): cartridge saves (`cartsave/items`, `carts/items`, `roms/items`),
camera film/frames/rolls, studio tapes/versions, radio log, tuner, pet, calendar, dictionary,
reader progress/fonts, gamepad, AI keys (`ai`), darkroom key (`darkroom-key`), sensors grants,
home order, usage, preinstall, backup-meta and restore-pending. They are either sensitive,
owned by a live caches, or out of scope; adding them later needs its own provider and read API.
`/saves` also excludes local-script saves, which live in `scripts/data/<id>` and are handled by
`LP.scripts.loadData/saveData` (`runtime/apps/store.js:606,621`), and cartridge saves, which the
Cartridge app owns (`runtime/apps/cart.js:63`).

Key constraints:

- Never introduce a second IndexedDB database. `/tmp` is memory only.
- The store keeps a save in memory (`S.kv`) after a run and writes it back with a debounce
  (`runtime/apps/store.js:598-633`). A terminal write must go through the store, refuse while
  `S.running.id === id`, clear any pending `kvTimers[id]`, and invalidate the cache. Writing the
  document directly would let the store's stale copy win later. The native read awaits any
  pending `kvFlush[id]`/`flushKv(id)` and then reads the raw document fresh, so the editor shows
  what is on disk. Reading while an app runs is allowed; only `write` refuses.
- A save document that reads as `corrupt` (`kv` not a plain object) or `newer` (`v>1`) must never
  be overwritten (`runtime/appsaves.js:41-55`). A save is at most 256 KB
  (`runtime/apps/store.js:522`), and `bytes` is `JSON.stringify(kv).length` (`runtime/appsaves.js:17-19`).
- The settings document is rewritten wholesale by Settings (`runtime/apps/settings.js:922-929`);
  a terminal write would be lost. Keep it read-only.
- `LP.appSaves` today is `list/clear/clearAll/info` (`runtime/apps/store.js:701-706`); there is no
  safe read or write. `LP.notes` today is `append/appendApp/diaryDays/diariesOn/openDiary`
  (`runtime/apps/notes.js:888`); there is no list/read. These gaps are decision D2.
- `LP.put` is the per-document write serializer, but it swallows the error code into a toast and
  returns only `true/false` (`runtime/core.js:69-73`). A native save API must keep the code.

### 4.2b VERIFIED — test infrastructure

- Unit tests are `tests/*.test.mjs` on `node:test` + `node:vm` (`tests/helpers.mjs` `runScript`).
  Pure Terminal modules are tested exactly like `runtime/stations.js` (`tests/stations.test.mjs`)
  or `runtime/appsaves.js` (`tests/appsaves.test.mjs`). Use `plain()` before `deepEqual`
  (vm realms have different prototypes).
- The repo gate (`tests/repo.test.mjs`) will require every new `runtime/**/*.js` (except `vendor/`)
  to have an exact `<script src="..."></script>` tag in `index.html` and a `SHELL` entry, to parse
  as a plain script, to be ES5 (no `let`/`const`/`class`/arrows), to contain no emoji and no
  unlisted `http(s)` string.
- `tests/strings.test.mjs` requires zh/en parity and every literal `tr()`/`label:` key.
- The generic e2e test opens every icon-bearing built-in and asserts its first screen has visible
  text (`tests/e2e.test.mjs:200-223`). Terminal must render its welcome synchronously in
  `enter()`/`open()`, and its `view` must be `terminal` (the test looks up `#v-<view>`).
- `runtime/?app=terminal&debug` opens the built-in directly (`runtime/apps/store.js:467-480,499-504`).
- A new `tests/e2e-terminal.test.mjs` is picked up by CI's `e2e (apps)` job without a workflow edit
  (`.github/workflows/test.yml:44-62`). `tests/runtime-shots.mjs` is manual and needs a `LABEL`
  entry if visual coverage is wanted.
- `node --test` skips Playwright-dependent tests when Playwright is absent; a green run is not
  proof that e2e ran (`tests/e2e.test.mjs:29-31`). CI also runs `check-app` only for registry apps.
- Baseline on 2026-12-02: `node --test tests/repo.test.mjs tests/strings.test.mjs
  tests/platform.test.mjs tests/appsaves.test.mjs` passes (72 tests). The full `node --test`
  includes `tests/e2e.test.mjs` and runs longer than 10 minutes on this machine; use a targeted
  e2e file or a larger timeout for milestone runs.

### 4.3 PROPOSED — command engine contract (frozen for the M1/M2 boundary)

All modules are ES5 IIFEs exposing one `window.LopdaTerm*` namespace; pure modules load in
Node tests with `tests/helpers.mjs` `runScript`.

**FROZEN M1/M2 BOUNDARY.** The UI calls only this facade; M1 implements its inside with a
whitespace tokenizer and one command, M2 replaces the inside with the lexer/parser/executor.
The UI never calls the lexer, parser or executor directly, so M2 does not rewrite the UI.

```js
// term-engine.js (stable for M1 -> M2)
LopdaTermEngine.create({registry, session, fs, sys, tr}) ->
  { run: function(line, io) -> Promise<{code:number, aborted:boolean}>, abort: function(why) }
// io = {out: Writer, err: Writer, clear: function()}
// Writer = {write:function(chunk)->Promise, close:function()->Promise}
// Chunk  = {kind:"text", text} | {kind:"lines", lines:[string]} | {kind:"json", value}

// term-lexer.js (M2; not used by the M1 UI)
LopdaTermLexer.lex(line) -> {ok:true, tokens:[Token]} | {ok:false, error:{code:"syntax", message, at}}
// Token = {type:"word", value, at} | {type:"op", value:"|"|";"|"&&"|">"|">>", at}
// Quotes may start mid-word; backslash escapes outside single quotes; an unterminated quote or
// escape is an error; newlines are not allowed.

// term-parser.js
LopdaTermParser.parse(tokens) -> {ok:true, ast} | {ok:false, error}
// Script   = {type:"script", items:[Pipeline]}
// Pipeline = {type:"pipeline", sep:null|";"|"&&", calls:[Call]}
// Call     = {type:"call", argv:[string], redirs:[{op:">"|">>", target:string}]}
// sep is the separator before this pipeline. Empty commands, dangling operators and a missing
// redirection target are syntax errors. No variable or glob expansion in v1.

// term-stream.js
// Chunk  = {kind:"text", text} | {kind:"lines", lines:[string]} | {kind:"json", value}
// Writer = {write(chunk) -> Promise, close() -> Promise}
// Reader = {read() -> Promise<Chunk|null>, close() -> Promise,
//           text() -> Promise<string>, lines() -> Promise<string[]>, json() -> Promise<any>}
LopdaTermStream.text(str), .lines(arr), .json(value)
LopdaTermStream.buffer(capBytes) -> {writer, reader, size, truncated}
LopdaTermStream.pipe(highWater) -> {writer, reader}   // writer.write waits below highWater
// reader.close() makes later writes reject {code:"EPIPE"}; used for `head` and cancellation.

// term-registry.js
LopdaTermRegistry.create() -> {add(spec), get(name), list(), names()}
// term-commands-basic.js
LopdaTermCommandsBasic.register(registry, {tr}) -> adds help, clear, echo
// spec = {name, summary:"term.cmd.cat.summary", usage:"cat [file...]",
//         input:["text","lines","json"]|null, output:"text"|"lines"|"json",
//         execute:function(argv, ctx) -> Promise<exitCode>}
// summary and usage keys live in strings.js (usage is syntax, not prose).

// term-exec.js
LopdaTermExec.create({registry, makeContext}) -> {run(ast, opts) -> Promise<{code, aborted}>}
// ctx = {session:{cwd, env, clear}, registry, fs, stdin:Reader|null, stdout:Writer,
//        stderr:Writer, signal:{aborted, onAbort(fn), abort()}, sys}
// sys = the term-system adapter, frozen with M2/M3:
//   info() -> {runtime, lang, storage:{estimate?, persisted?}, builtins, apps}
//   builtins() -> [{id,label}], apps() -> Promise<[installed app metadata]>
//   saveMeta(id) -> Promise<{schema,updated,bytes,installed}|null>, storage() -> Promise<...>
// `apps()` waits for the apps collection to be read (LP.onData("apps")); it never reads S.kv.
// `cd` mutates session.cwd; `pwd` reads it. `session.clear` is a no-op in unit tests.
// Exit codes: 0 ok, 1 general, 2 usage/syntax, 126 cannot execute, 127 not found, 130 interrupted.
// `&&` skips following items until a `;` resets; `;` always continues. A pipeline runs its
// stages concurrently (M4), so a bounded pipe cannot deadlock; a failing stage closes the pipe.
// Pipeline exit code = last stage's code; a syntax error is 2; an unknown command is 127.
// Redirection: `>` replaces, `>>` appends. A redirect is allowed on the last call of a pipeline
// (`a | b > f`); a redirected call followed by `|` is a usage error (`a > f | b`). The executor
// buffers the output up to the cap and calls fs.write once, so a failed write never leaves half a
// document and is never reported as success.
// Early consumer close (head/cancel) makes later writes reject {code:"EPIPE"}; the executor treats
// EPIPE as a normal early close (producer stops silently, no error text), not as a failure.

// term-paths.js
LopdaTermPaths.resolve(cwd, path) -> {ok:true, path} | {ok:false, code, message}
// Absolute/relative, `.`/`..` (never above /), repeated slashes, trailing slash, Unicode.
// Rejects NUL, non-strings, >1024 chars. `~` is not expanded.

// term-vfs.js
LopdaTermVFS.create({providers}) -> {
  resolve(cwd,path), stat(path), list(path), read(path,opts), write(path,value,opts),
  remove(path), mkdir(path), exists(path)
}
// Entry    = {name, path, type:"file"|"dir", size, mtime, readonly, provider}
// Value    = Chunk (see above)
// Provider = {id, mount:"/saves", caps:{read,write,remove,mkdir,list}, list, read, stat, write,
//             remove, mkdir}
// Errors are rejected {code:"ENOENT"|"EACCES"|"EISDIR"|"ENOTDIR"|"EEXIST"|"ENOSPC"|"EIO"|
// "EPERM"|"EINVAL", message}; the shell maps them to exit 1 and a short message.
// Mount = longest prefix match on whole segments; `/` is a synthetic root listing the mounts.
```

### 4.4 PROPOSED — native API contract (M5 gate; not implemented)

```js
// runtime/apps/store.js
LP.appSaves.read(id) -> Promise<{id, kv, schema, updated, bytes, app, exists}|null>
// read: await kvFlush[id]/flushKv(id) if a write is pending, then doc.get(); a missing document
// returns null; it never writes and may be called while the app is running.
LP.appSaves.write(id, kv, {expectedUpdated?, schema?}) ->
  Promise<{ok:true, updated, bytes}|{ok:false, code}>
// invariants:
// - refuse while S.running.id===id ("running"); refuse !S.db ("nodb");
// - first await the store's pending write for this document **only if one is pending**: clear
//   kvTimers[id] and await the promise flushKv(id) returns (store.js keeps it as kvFlush[id],
//   since core's `chains` is private); if nothing is pending, do not rewrite the save; if the
//   flush returns false, fail the write instead of proceeding. Only then read, so a 500 ms
//   debounce or a late put cannot land after us;
// - read the raw document with S.refs.kv.doc(id).get(); a missing document is
//   {ok:false, code:"missing"}, NOT "corrupt" (AS.read(undefined) would say corrupt);
// - AS.read the existing document; refuse "corrupt"/"newer", never overwrite either;
// - kv must be a plain object; JSON <= 256*1024 chars ("too_big"); expectedUpdated mismatch
//   -> "stale"; write with AS.record() (preserve schema and the app snapshot);
// - write with S.refs.kv.doc(id).set(rec) directly, not LP.put (LP.put turns a failure into a
//   toast and resolves false; core.js:69-73). Catch the rejection and return {ok:false, code};
// - only on success update S.kv/kvMeta so a later run reads the new bytes;
// - never create a save for an id that has none (v1); never delete (clear stays the only delete
//   path); never touch apps/items or code/items.
// Multi-tab: IndexedDB is shared by two runtime tabs but S.kv is per tab. v1 assumes one tab;
// expectedUpdated catches a stale editor, and a write always re-reads the disk first.

// runtime/apps/notes.js
LP.notes.list() -> Promise<[{id, title, day, updated, deleted}]>   // read-only, newest first
LP.notes.read(id) -> Promise<{id, body, day, updated, created, pinned, src, deleted}|null>
// both flush the open note first (flushNote), so an unsaved editor cannot be lost or shown stale;
// no write API beyond the existing LP.notes.append, and Terminal does not use append in v1
// (it would record src "reader"/"dict" and strip emoji via the note path).

// runtime/apps/scripts.js
LP.scripts.list() -> Promise<[{id, name, updated, bodyLength, dataBytes}]>  // metadata only
// calls listScripts() (or reads scripts/items itself), so it works before the Scripts app has
// ever been opened; source and data writes stay with the Scripts app in v1.
```

Command-side working copy (M5; session state, no VFS write):

```text
saves edit <id>              load {id, base, working, updated} into the session
saves get <json-path>        print a value from working
saves set <json-path> <json> replace a value (value parsed as JSON, or a bare string)
saves unset <json-path>      remove a key
saves diff                   line diff of base vs working (pretty JSON)
saves commit                 print the diff + a warning; change nothing
saves commit --yes           call LP.appSaves.write(id, working, {expectedUpdated})
saves rollback               discard working and restore base (uncommitted only)
```

A JSON path is dot/bracket notation (`player.money`, `items[0].name`). `rollback` reverts the
uncommitted working copy only; a committed change is reverted by editing back (no hidden undo).
`commit` re-reads the disk and refuses `stale` if another writer changed `updated`.

### 4.5 PROPOSED — UI contract (M1)

- `#v-terminal` is a `section.view.terminal-view` direct child of `#screen`, before `#v-run`.
- Layout: fixed header (title + one status word, ~20 px), one scrollback
  `flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain`, fixed input row
  `flex:none` (44 px, font-size 16 px so iOS does not zoom). Budget at 331×359: about 295 px of
  output with the pad, about 409 px without; with the keyboard up, the input stays and the output
  shrinks, never the page.
- The output uses `--f-pix`/`--f-lcd` (the LCD fonts), four tones only, `white-space:pre-wrap`,
  `overflow-wrap:anywhere`, and `-webkit-user-select:text` so a result can be copied.
- Output is `textContent` only, one `<div class="term-line">` per line. Two tiers: the model keeps
  at most 5,000 lines / 1 MiB; the DOM keeps the last 1,000 rows, pruned in batches. A single line
  is split at ~4 KB for layout. Writes are batched per animation frame; the view sticks to the
  bottom unless the user scrolled up. `clear` empties the scrollback.
- Input is a real `<input>` in a `<form>`; Enter submits; Up/Down walk history without stealing
  Left/Right; `isComposing` is respected so Chinese/Japanese IME input does not execute mid-word.
  History is capped at 200 entries in memory in v1. The scrollback opts back into
  `user-select:text`.
- While a command runs, a 44 px Stop button in the input row is the reliable cancel path (the chin
  pad is hidden while the keyboard is up). It aborts with code 130.
- Display strips emoji with a **strip-only** helper, not `LP.noEmoji` (which also `.trim()`s and
  would eat indentation/newlines; `core.js:59`). Data written to storage is never stripped.
- Chin pad: proposed `keepPad:true` + `LP.showPad(true)` in `enter`, `"terminal"` added to
  `PAD_ORDER` in core.js, and a `LP.padRoute("terminal")` that returns `false` when
  `#v-terminal` is hidden. A submits, B cancels a running command or clears the line, START shows
  help, Up/Down walk history, Left/Right move the caret. The pad's A/B are **touch-only while the
  input is focused**: core ignores physical keydown on `INPUT`/`TEXTAREA` (`core.js:704-709`), so
  the input handles its own Esc/Ctrl+C (cancel) and Enter (submit) and a Bluetooth keyboard works.
  CSS hides the pad (`lopda.css:41`) while the software keyboard is up, so typing keeps the space.
  Because that same rule hides `.keys` (HOME), submitting blurs the input (or the row shows a
  Done/▾ control) so the player can always reach HOME; test this at 331×359.
- `enter()` resets the session (cwd `/`, variables gone, Python gone, working save edits gone) and
  renders the welcome; `leave()` aborts a running command, drops pending UI work, stops timers; both are
  idempotent because `show()` calls `leave()` on every other view.
- The terminal does not auto-focus the input on entry (that would pop the keyboard). A tap or A
  focuses it.
- Command history is memory-only in v1 (D10); no document is written. If persistence is added at
  M8: `data/users/local/terminal` `{v:1, history:[string]}`, capped at 200 entries, with
  `history -c`; no cwd, variables or /tmp in it.
- Lifecycle hooks beyond `enter`/`leave`:
  - `ready` — storage is open; nothing is preloaded. `nostore` — `/tmp`-only mode, a notice in
    the welcome, commands that need storage fail with a clear code.
  - `pause` — the page is hidden: stop timers, abort a running command (130) unless it is a save
    write, mark the session frozen. `resume` — the platform has already reconnected the database;
    refresh apps/notes if the view is open and re-render the prompt.
  - `restore` — a backup restore is replacing everything: abort commands, drop working save
    copies, set a `noWrites` flag for 60 s like `home-order` (`core.js:559-562`); a successful
    restore reloads the page.
  - A late async result carries the session token and is ignored if the token changed (HOME,
    restore, or a new `enter`).

### 4.6 PLAN — adjusted milestones

| Milestone | Scope | Gate |
|---|---|---|
| M1 | `#v-terminal` screen, input, scrollback, keyboard + chin pad, `help`/`clear`/`echo`, zh/en strings, icon, history in memory | owner sees it at 331×359; e2e: tile opens, welcome visible, the three commands run, no page scroll, input accessible, HOME exits, zh/en, pad keys, generic built-in test |
| M2 | lexer, parser, AST, registry, executor, exit codes, error presentation; no VFS | parser table: quotes/escapes/pipes/redirect/`&&`/`;`/unicode/long input/errors; exec: `echo`, quoted `echo`, unknown 127, syntax 2, `&&`/`;`; syntax errors never crash |
| M3 | path resolver, provider router, `/system`, `/apps`, `/saves` (read), `/notes` (read), `/scripts` (metadata), `/users` (read), `/tmp`; `LP.appSaves.read`, `LP.notes.list/read`, `LP.scripts.list`; `pwd/cd/ls/cat/stat/file/tree` | paths/traversal/`.`/`..`/`//`/missing/read-only/tmp-write/provider-error/unicode tests; e2e real data reads; reads alter nothing; storage errors surface |
| M4 | pipes, `;`/`&&`, `>`/`>>`, structured streams, bounded output, cancellation; `grep/find/head/tail/wc/sort/uniq/json/tee/diff`; small utilities `date/sleep/count/history/whoami/env/version/man` | the four spec examples; exit codes; `head`/EPIPE; cancel 130; truncation; UI stays responsive |
| M5 | `system`, `apps`, `saves` commands; `LP.appSaves.read/write`; `saves edit/get/set/unset/diff/commit/rollback`; confirmations; export | real system/app/save data; §15.4 save-safety list (corrupt/newer/valid edit/invalid/commit failure/rollback/restore); no silent success; Settings remains authoritative; export needs a real tap |
| M6 | Python spike outside production **only if the owner still wants it**: module worker, licence, offline cache, iOS measurements | **Python gate**; default is no Python in 1.0 |
| M7 | Python REPL + `lopda` module, only if the owner re-approves after M6 | REPL persistence, multiline, tracebacks, stdout/stderr, cancel, bridge, offline, Python failure never breaks basic Terminal |
| M8 | optional persisted history, autocomplete, help polish, error text, performance, i18n, mobile/offline review, contributor docs | release gate |

Adjustments to the proposal:

- M1 uses a tiny registry, not a throwaway string matcher.
- M2/M3 are split so every native read is proven before any write exists.
- M5 is the only milestone allowed to add `LP.appSaves.*` writes; it depends on M3 and M4.
- M6 is a spike, not integration; no Pyodide asset enters the repo or `SHELL` before the gate.
- `save ...` in the proposal is standardized to `saves ...`; `debug status` is dropped (no
  logging facility); `/system/logs` is absent until one exists.
- `notes`/`scripts` stay read-only in v1; `notes append` is **not** exposed (it would record
  `src` "reader"/"dict" and strip emoji). A dedicated append API is future work.
- Deferred until after 1.0 unless the owner asks: `touch/mkdir/cp/mv/rm/glob/cut/tr/base64/hexdump`,
  `awk/sed`, `apps launch`, `notes list/search/show`, `scripts` source commands. `rm` and `mv`
  on native paths are never allowed; `/tmp`-only versions can be added with the M8 polish.
  `python` exists from the start but returns 126 with "not installed" (D7).

### 4.6b RESEARCH — Python feasibility (C research, reconciled)

**Verdict: DEFER; do not ship Python in the first release.** This is not only a size question:
the repository has already rejected Pyodide once, for the scripting feature
(`docs/design/scripting.md:14,42`: "Python 本体（Pyodide）直接排除：十几 MB、启动慢、手机上不现实").
Shipping it for Terminal would reverse that decision and needs an explicit owner decision.

Verified facts (2026-12-02, sources in the C report):

| Item | Finding |
|---|---|
| Version | Pyodide `314.0.8` (2026-11-13), CPython 3.14.2. Do not use the `315.0.0a3` prerelease. |
| Web set size | ~13.5 MB raw / ~6.4 MB gzip (`pyodide.asm.wasm` 9.15 MiB raw, 3.43 MiB gzip; `python_stdlib.zip` 2.5 MB; `.mjs` glue ~1.25 MB). |
| Shell size today | ~5.9 MB / 94 files. Adding Pyodide to `SHELL` would nearly double every install and every version bump. |
| Worker | **Module worker required**; classic `importScripts()` is no longer supported in 314.x. This invalidates the "classic worker" assumption. |
| Offline | Same-origin only; `sw.js` ignores cross-origin requests. Lazy same-origin GETs are cached on first use into the **versioned** `CACHE` (`sw.js:62-64`), so they would be re-downloaded on every version bump. A separate cache must be named so `mine()` (`sw.js:33`) does not delete it: **no space and no `lopda-v` prefix**, e.g. `lopda-py-v314.0.8` (`indexOf(" ")` is -1, the name is not the scope, and the regex is false). A name like `lopda-py-v314.0.8 <scope>` is deleted because the suffix after the space equals the scope. Add a unit test of the `mine()` predicate with the real scope. The fetch handler needs an explicit branch for the Python path so assets do not also land in the shell cache. |
| CSP | The runtime page has no CSP today, so WASM runs. A future CSP must include `script-src 'wasm-unsafe-eval'` or the cartridge's WASM breaks too. |
| Licence | **MPL-2.0**, outside the repo's permissive/OFL-only third-party rule. A ship requires an owner/legal exception. |
| iOS | Pyodide's own docs do not CI iOS. A Jan 2026 measurement reports mobile Safari crashing at ~100 MB JS heap on an iPhone SE 3; Pyodide's own heap is ~30 MB plus glue/Python objects (50–70 MB total is an estimate, not measured). Cold start on a phone is unknown; 8–20 s is an extrapolation. 314.0.8's async path needs **iOS 18.6+** (it drops 18.0–18.5). |
| Fallback | MicroPython WASM is ~389 KB wasm + 105 KB js, MIT, but a subset with no `sqlite3`/pip, which contradicts the spec's package list. |

Ship plumbing if it ever passes: `runtime/vendor/pyodide/` with its licence file, an entry in
`NOTICE` and `LICENSING.md`, and the fixed third-party list in `tests/repo.test.mjs:149-157`;
a future CSP would need `script-src 'wasm-unsafe-eval' 'self'`, `worker-src blob: 'self'` and a
`connect-src`/`script-src` allowance for the same-origin `.mjs`/WASM fetches.

What a spike would have to prove before any ship decision:

- `314.0.8` in a **module** worker, same-origin, opt-in download with progress and cancel,
  separate cache (with the `mine()` fix), and offline relaunch after the first download.
- A physical iPhone (the oldest supported model) survives load, REPL, a long computation, and
  background/foreground; the page does not die under memory pressure.
- The licence exception is approved, or a permissive runtime (MicroPython) is accepted with a
  reduced promise (no `sqlite3`, no pip, a subset stdlib).
- The capability boundary is honest: Python in a same-origin module worker can reach
  `indexedDB`, `fetch`, `caches` and `WebSocket` through `js` unless they are shadowed. Either
  shadow them and test that they are gone, or state that Python is trusted code and not a
  sandbox. The spec already forbids claiming WASM is a sandbox.

The spike still belongs in `experiments/terminal-python/`, following
`experiments/acoustic-lab/` (`index.html`, `worker.js`, `README.md`, `RESULTS.md`,
`verify.mjs`), and must not commit the distribution or add it to `SHELL` before the gate.

If Python is not shipped, the `python` command must still exist and fail cleanly:
print "Python is not installed" (localized) and return **126** (command exists but cannot
execute). It must never be a dependency of `help`, `ls`, `cat`, or any other basic command.

### 4.6c REVIEW — independent architecture review (reconciled)

The architect agreed with the layer split, the read-only-first VFS, the save-write gate, the
no-second-database rule and the Python-as-a-spike approach. Differences and how they were
handled:

| Architect point | Resolution |
|---|---|
| No chin pad; use a real input + 44 px Stop. | Kept the spec's chin-pad requirement as D4, and added the Stop button as the cancel path while typing. Owner decides D4. |
| Put `b:terminal` in `DEFAULT` before `b:settings`. | Accepted; D12 updated. Settings must stay the last built-in tile because two existing tests click the last tile expecting Settings. |
| Add `LP.appSaves.read/write/update`; prefer raw-document reads and clearing timers. | Accepted for `read`/`write`; `update(fn)` is not needed for v1 (plain data is easier through a Python bridge). Added the fresh-read/timer invariants. |
| Terminal-owned bounded logs are safer than a runtime-wide logger. | Kept `/system/logs` out of v1 (D8); noted the terminal-owned log as the only acceptable later form. |
| Do not expose app source. | Accepted (D13). |
| Memory-only history in v1 (commands can contain secrets). | Accepted; D10 changed to memory-only. |
| A worker file under `runtime/terminal/` would trip the repo test. | Noted in the Python spike plan: use an inline Blob worker in production, or keep the spike under `experiments/`. |
| Pyodide licence must be checked against the permissive/OFL-only rule. | Added to the M6 gate. |
| Notes/scripts need create/write APIs for full integration. | v1 stays read-only (D9); those APIs are not added now. |

### 4.6d REVIEW — conflicts found and reconciled

| Conflict | Resolution |
|---|---|
| The spec suggests `runtime/terminal/python/` for assets, but every non-vendor `runtime/**/*.js` is forced into `index.html`/`SHELL`, ES5 and the URL/emoji rules (`tests/helpers.mjs:12-14`, `tests/repo.test.mjs:112-135`). | Keep our code in `runtime/terminal/`; put third-party WASM/JS under `runtime/vendor/` (excluded), or keep the Python spike in `experiments/`. A production worker must be a module Blob worker or the repo test must be amended (owner decision). |
| The spec assumes existing storage APIs can edit saves; in reality `LP.appSaves` has no read/write, and direct `S.db` writes race `S.kv`/`kvMeta`/timers and bypass `corrupt`/`newer` and the 256 KB budget. | Add `LP.appSaves.read/write` to `store.js` (D2) and never write saves through the VFS (D1). |
| The spec's chin-button navigation assumes a pad route works; `LP.padRoute` only routes names in the hardcoded `PAD_ORDER` (`core.js:626`), and `keepPad` only refrains from hiding the pad. | If D4 keeps the pad: add `"terminal"` to `PAD_ORDER`, call `LP.showPad(true)`, and add a Stop button for the keyboard case. |
| The spec proposes `/system/logs`; the runtime has no logging facility and forbids monkey-patching `console`. | Omit it in v1 (D8); only a terminal-owned bounded log is acceptable later. |
| The spec's `save edit` vs `saves list` naming is inconsistent. | Standardize on `saves` for all save commands. |
| `docs/design/scripting.md:42` rejected Pyodide for the Scripts feature ("十几 MB、启动慢、手机上不现实") — a strong precedent, not a project-wide ban. | Do not ship Python in 1.0 (D7); an owner-approved M6 experiment may revisit it, with the licence and iOS gates. |
| The spec's `/users/preferences.json` looks writable; Settings rewrites the whole settings document (`settings.js:922-929`). | Read-only in v1; a write needs `LP.settings.merge` with side effects, not a raw document write. |
| Homeorder tests and two e2e/screenshot tests assume Settings is the last built-in tile. | Add `b:terminal` before `b:settings` (D12); update `tests/homeorder.test.mjs`. |

### 4.7 Risks (ranked)

| # | Risk | Mitigation |
|---|---|---|
| R1 | A save write corrupts user data (stale `S.kv`, running app, `corrupt`/`newer`, quota, partial write). | `LP.appSaves.write` only; refuse running/corrupt/newer; 256 KB; optimistic `updated`; diff + explicit `--yes`; in-memory rollback; e2e write tests on a fresh profile. |
| R2 | A mistyped VFS path silently creates an IndexedDB document. | Providers are read-only except `/tmp`; `write` requires `caps.write` and an existing parent; native saves are never written through the VFS. |
| R3 | A timeout/quota error is reported as success. | Every provider rejects `{code}`; the executor prints stderr and sets a non-zero exit; tests inject failures. |
| R4 | Secrets leak through `/users` or `system info` (`ai` keys, `darkroom-key`). | `/users` exposes only a read-only preferences projection; no raw document listing; tests assert the strings are absent. |
| R5 | Repo rules break: ES5, exact script tags, SHELL, version, strings, no URLs/emoji. | Repo tests run on every module; integration edits are Coordinator-owned; no URL strings in Terminal files. |
| R6 | 331×359 layout or the iOS keyboard makes the input/scrollback unusable. | One scroll region, 44 px input, 16 px font, e2e at iPhone SE size, `fits()` checks, no auto-focus, pad hidden while typing. |
| R7 | Long output or a huge single line freezes the UI. | 5,000 model lines / 1 MiB, 1,000 DOM rows, 4 KB per-line split, batched rAF writes, textContent, pruning in batches, cancellation. |
| R8 | Service-worker cache misses a new file or serves a stale shell. | Every new `.js`/`.css` in `SHELL`; bump both versions; offline e2e check after the first load. |
| R9 | Pyodide: ~6.4 MB gzip / ~13.5 MB raw, MPL-2.0 outside the licence rule, module worker, iOS memory, same-origin access to IndexedDB/network, and a strong prior decision against it (`scripting.md`). | Default: no Python in 1.0. If the owner overrides: M6 spike, licence exception, separate cache, physical-iPhone test, trusted-code warning, no `SHELL` inclusion. |
| R10 | Scope creep into a full shell/editor/POSIX compatibility. | Milestone gates; no `awk`/`sed`/`vi`; commands only as listed; save edits via structured commands, not a text editor. |
| R11 | A reviewer rubber-stamps its own author's work or edits files. | Fresh read-only reviewer session per module; Coordinator diffs the tree and reruns tests before accepting a verdict. |
| R12 | Existing apps/home screen regress from a new built-in. | Generic e2e first-screen test, homeorder tests, `PAD_ORDER` route guarded by `#v-terminal.hidden`, no core refactor beyond the icon/route/version lines. |
| R13 | A pending 500 ms store flush or a second runtime tab writes after the Terminal's read/commit. | `read`/`write` await the store's `kvFlush[id]`/`flushKv`, write from a fresh disk read, `expectedUpdated` rejects stale; v1 assumes one tab and says so. |
| R14 | iOS suspends the page mid-command or a restore replaces data mid-write. | `pause` aborts non-write work and freezes; `restore` sets `noWrites`, drops working copies, and late results are ignored by session token; the platform reconnects the DB on resume. |

### 4.8 Parallelism and file ownership

Safe to run in parallel **after the contracts above are frozen**:

- M1 (UI: `apps/terminal.js`, `terminal.css`, e2e test) and M6 (Python spike, outside the
  production tree) — no shared files.
- M2 pure engine (`term-lexer/parser/stream/registry/exec` for a single command) and M3 pure
  path/VFS/provider modules — separate files, no native writes; the Coordinator owns
  `index.html`, `sw.js`, `strings.js`, `core.js` and applies their integration lines in one batch.
  M3's `term-commands-fs.js` codes against the frozen `ctx`/registry interface even before M2 lands.
  (M1 is the exception: it is one serialized implementer, so §7.1 gives it those integration
  lines; from M2 onward the Coordinator owns them.)
- M4 utility command files (`term-commands-text.js`, `-json.js`, `-util.js`) — one file and one
  test file per engineer, after the engine contract is green.
- Reviewers: one read-only session per module can run concurrently.

Sequential, not parallel:

- M1 and M2 both touch `apps/terminal.js` (M1 builds the UI with three commands; M2 replaces the
  dispatch with the registry). M2 starts after M1 is approved.
- M4 extends `term-exec.js` (pipelines/redirection); M2's executor owns the file first, so M2 and
  M4 never run together.
- M3 edits `apps/notes.js` and `apps/scripts.js` for the read APIs; M5 edits `apps/store.js`.
  Those three files never have two writers.
- `docs/decisions.md` is written by the Coordinator only.

Never parallel:

- Two agents in `runtime/index.html`, `runtime/sw.js`, `runtime/strings.js` or `runtime/core.js`.
- Two agents in the same module or the same test file.
- Any implementation while its contract test is still moving.

## 5. APPROVED decisions (owner, 2026-12-02)

**Owner approval, 2026-12-02 — binding:**

- **D1–D3:** approved as proposed.
- **D4:** approved with the amendment: keep the chin pad **and** the 44 px Stop button; M1 must
  demonstrate the actual 331×359 layout.
- **D5:** approved: several small ES5 modules and one UI module.
- **D6:** approved **conditionally**: start with a minimal working pipeline prototype and validate
  backpressure, cancellation, EPIPE and redirection before expanding the utility set; avoid
  unnecessary POSIX compatibility.
- **D7:** approved: **no Python in Terminal 1.0**; keep it out of the production roadmap unless
  the owner explicitly requests a separate experiment.
- **D8–D14:** approved as proposed.

The table below records the decision and the recommendation that was approved. It is not a
question anymore.

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Write scope in v1.** Which native data may Terminal change at all? | Native data is read-only through M4. `/tmp` is the only writable filesystem until M5. In M5, app saves are the only native writable resource; `/apps`, `/system`, `/users`, `/notes` and `/scripts` stay read-only. |
| D2 | **New native APIs.** Add to existing built-ins (not `PAD`, not `lopda/1`): `LP.appSaves.read(id)` (M3) and `LP.appSaves.write(id, kv, {expectedUpdated, schema})` (M5); `LP.notes.list()` / `LP.notes.read(id)` and `LP.scripts.list()` (M3, read-only, metadata). | Yes. The save write path must live in `store.js` where `S.kv`/`S.running` live. No new database. |
| D3 | **Save edit safety.** Refuse while the app runs; read fresh and refuse `corrupt`/`newer`; enforce 256 KB; optimistic `updated` check; show a diff; confirm; keep the original in memory for rollback for the session; no `saves clear`. The working copy is mutated by `saves set/unset` (or `json set`), not a text editor. | Yes. The confirmation is a second command with `--yes` after the diff (line-based, no modal). Persistent backups are a later enhancement; Settings remains the only place that clears a save. |
| D4 | **Chin pad.** Keep the pad (authentic, costs ~120 px; CSS hides it while typing) or leave it out (more lines, tap-only)? | **APPROVED: keep it** (`keepPad:true`, `PAD_ORDER` += `"terminal"`), with A/B/START/arrow routes **and** a 44 px Stop button for cancellation while typing. M1 must demonstrate the real 331×359 layout. |
| D5 | **Module layout.** Several `runtime/terminal/term-*.js` files (all loaded at startup, ES5, Node-tested) or one large `apps/terminal.js`? | Several pure modules + one UI file. Keep it to 5–7 modules; every new `.js` must be in `index.html` and `SHELL`. |
| D6 | **Pipeline model.** Promise-based reader/writer with bounded buffers; pipeline stages run concurrently; a redirect is allowed on the last call (`a | b > f`), never on a call followed by a pipe (`a > f | b`). | **APPROVED conditionally:** build a minimal working pipeline prototype first and validate backpressure, cancellation, EPIPE and redirection before expanding the utility set. No unnecessary POSIX compatibility. |
| D7 | **Python.** Pyodide is ~6.4 MB gzip / ~13.5 MB raw, MPL-2.0, module-worker-only, unmeasured on iOS, and already rejected for the Scripts feature (`docs/design/scripting.md:42`); that is a precedent, not a project-wide ban. Ship it in the Terminal release? | **APPROVED: no Python in Terminal 1.0.** Keep it out of the production roadmap unless the owner explicitly requests a separate experiment. The basic Terminal must never depend on it; `python` returns 126 with "not installed". |
| D8 | **`/system/logs`.** There is no runtime logging facility; monkey-patching `console` is forbidden by the spec. | Omit `/system/logs` and `logs`/`debug` commands in v1. If wanted later, a terminal-owned bounded log of its own commands/errors only (never browser/other-app logs), under `data/users/local/terminal` or a `terminal-logs` doc; a runtime-wide `LP.log` is a separate platform feature. |
| D9 | **Notes/scripts write scope.** The spec says read-only first; there is no note edit API and no script source API. | Read-only `/notes` and `/scripts` metadata (the read APIs are in D2). No append/edit/delete; script data writes stay in the Scripts app. |
| D10 | **History persistence.** Spec says history may persist; cwd/variables/tmp must not. Commands can contain secrets. | Memory-only in v1. Persist at M8 only if asked, capped at 200 entries, with `history -c`, and document that it is in the device backup. |
| D11 | **Path vocabulary.** `/saves/<id>.json`, `/apps/<id>/manifest.json`, `/notes/<id>.md`; no raw IndexedDB paths in the shell. | Yes. A provider maps the virtual name to the real document; `.json` is a file-like presentation, not a physical file. |
| D12 | **Home tile.** Terminal is a built-in with an icon; where does it sit on a fresh phone? | Add `b:terminal` to `homeorder.js` `DEFAULT` **before `b:settings`**; update `tests/homeorder.test.mjs` `BUILTINS` (line 9) and its expected list (lines 15-17). On a fresh profile Settings stays the last tile, so `tests/e2e.test.mjs:147` and `tests/runtime-shots.mjs:346` still click Settings. On an existing phone the append-only rule puts Terminal at the very end (after Settings); that is acceptable and should be stated in the release notes. |
| D13 | **App source.** `/apps/<id>/index.html` is available in `code/items/<id>` but the spec says not to expose source initially. | Metadata/manifest only in v1. No source command. |
| D14 | **`saves backup` / `saves restore`.** The spec lists them, but Settings already owns the whole-device backup (`backup.js`). Duplicating it is risky. | v1: `saves export <id>` only, through `LP.saveBlob`/`LopdaPlatform.downloads.save`, which shows the runtime's one-tap 保存 fallback when iOS refuses a headless share (`platform.js:274-308`). For all data, point to Settings → 备份/恢复; no second backup implementation. A per-app import can be added later with the same validation and `--yes`. |

## 6. VERIFIED — review log

| Date | Module | Reviewer session | Verdict | Notes |
|---|---|---|---|---|
| 2026-12-02 | M0 architecture | `ses_dc6185f4cffe7t75skgCJHhLJh` | APPROVE with differences | reconciled in §4.6c (pad, home order, save API, logs, source, history) |
| 2026-12-02 | M0 report audit | `ses_dc60bfdbbffeOknSzvVX0WFKTk` | APPROVE WITH CHANGES | blockers F1/F2 fixed in §4.4; F3–F32 applied to the ledger |
| 2026-12-02 | M0 re-review | same session | **APPROVED** | three minor residuals (D6 wording, read/flush wording, cache name) fixed; no blockers left |
| 2026-12-02 | M1 implementation | `ses_dc5cf5a93ffdu4mBYWFEp3iLDs` | **APPROVED WITH CHANGES** | no blockers; major focus fix + minor fixes 2-7 applied in `ses_dc5dbc...` / `ses_dc5da...` |
| 2026-12-02 | M1 re-review | same session | **APPROVED** | all findings 1-7 fixed; no blockers; Stop busy-state remains the intended M1 limitation |
| 2026-12-03 | M1 rebase | Coordinator | integration | rebased onto `origin/main` `bb2cf481` (1.9.0), version 1.10.0, decisions §94, `launchChromium`; 70 unit + 12 e2e pass |
| 2026-12-03 | M1 PR | [PR #569](https://github.com/nowheremanx/lopda/pull/569) | **all checks green** | https://nowheremanx.github.io/lopda/pr/569/runtime/ (1.10.0+89ee6bf); owner authorized M2 |
| 2026-12-03 | M2 start | see §8 | in progress | lexer/parser/stream/executor + the D6 minimal pipeline prototype; no VFS |
| 2026-12-03 | M2 implementation | see §8.5 | in review | 62 unit + 14 e2e (1 skip) + 45 repo/strings/homeorder; redirect Chunk + truncation covered |
| 2026-12-03 | M2 review | `ses_dc0e94b64ffeE3BK7pCaoPJ4AK` | **APPROVED WITH CHANGES** | no blockers; cap for non-redirected output and abort race fixed; redirect path/opts frozen for M3; tests added |
| 2026-12-03 | M2 re-review | same session | **APPROVED WITH CHANGES** | only the lines/json cap accounting and late-write-after-abort left; fixed |
| 2026-12-03 | M2 re-review 2 | same session | **APPROVED WITH CHANGES** | json newline accounting and late stderr gated; fixed |
| 2026-12-03 | M2 final review | same session | **APPROVED** | no remaining findings; 79 unit + 14 e2e (1 skip) + 45 repo/strings/homeorder |
| 2026-12-04 | M1/M2 merge | [PR #569](https://github.com/nowheremanx/lopda/pull/569), [PR #573](https://github.com/nowheremanx/lopda/pull/573) | **MERGED** | M2 squash `0fb25ffa` on main; version 1.12.0; live site verified |
| 2026-12-04 | M3 implementation | see §9.6 | in review | 110 unit + 17 e2e (1 skip) + 45 repo/strings/homeorder; version 1.13.0 |
| 2026-12-04 | M3 review | `ses_dbca736d2ffe1EJpOhswDceRKe` | **APPROVED WITH CHANGES** | no blockers; built-in filtering, /apps types, save-read flush, settings whitelist, e2e/native coverage |
| 2026-12-04 | M3 re-review | `ses_dbca736d2ffe1EJpOhswDceRKe` | **APPROVED WITH CHANGES** | all first-round fixes verified; one minor failed-flush (`false`) case and test gap found |
| 2026-12-04 | M3 final fixes | implementer + tests | in final re-review | failed flush now rejects `readfail`; e2e regression test; 110 unit, 17 e2e |
| 2026-12-04 | M3 final review | `ses_dbca736d2ffe1EJpOhswDceRKe` | **APPROVED** | no remaining findings; store fix and its e2e regression test verified |
| 2026-12-04 | M3 fresh preferences | implementer + tests | **MERGED** | PR #580, runtime 1.13.1; `/users/preferences.json` now projects effective defaults |
| 2026-12-04 | M4 start | see §10 | in progress | utilities + hold-to-quit; version 1.14.0 then 1.15.0 after the main rebase |
| 2026-12-04 | M4 review | `ses_dbbd7346fffeFjRvoAhntAIvFB` | **APPROVED WITH CHANGES** | EPIPE leaks, tee no-stdin/repeated errors, header; fixed |
| 2026-12-04 | M4 final review | same session | **APPROVED** | no blockers; 199 terminal tests, 45 repo/strings/homeorder |
| 2026-12-05 | M4 merge | [PR #581](https://github.com/nowheremanx/lopda/pull/581) | **MERGED** | squash `893f5409`; runtime 1.15.0 |
| 2026-12-05 | M5 start | see §11 | in progress | system/apps/saves; first native write (saves only), version 1.16.0 |
| 2026-12-05 | M5 review | `ses_dbb8298daffe8dDoXxniF9Obpo` | **APPROVED WITH CHANGES** | plain-object guard, timer flush, path/error hardening; fixed |
| 2026-12-05 | M5 final review | same session | **APPROVED** | no blockers; 224 terminal tests, 45 repo/strings/homeorder |
| 2026-12-05 | M5 merge | [PR #583](https://github.com/nowheremanx/lopda/pull/583) | **MERGED** | squash `d81b9ee6`; runtime 1.16.0 |
| 2026-12-05 | M8 start | see §12 | in progress | autocomplete, help, localized syntax; version 1.20.0 |
| 2026-12-05 | M8 review | `ses_dbb49b811ffeKvjqwejGk31GaN` | **APPROVED WITH CHANGES** | Tab descent/empty prompt; fixed |
| 2026-12-05 | M8 final review | same session | **APPROVED** | no blockers; 232 unit + 25 e2e terminal tests, 45 repo/strings/homeorder |

## 7. M1 — Terminal shell UI (PLANNED)

Owner-approved scope: the built-in shell, welcome, input, scrollback, chin pad + Stop, memory
history, and `help` / `clear` / `echo` through the **final** command registry contract. M1 does
not implement the lexer/parser, pipes, redirection, chaining, VFS, native reads/writes, `/tmp`
or Python. Metacharacters (`|`, `;`, `&&`, `>`) are literal text in M1; M2 adds them.

### 7.1 Exact file ownership

**Implementer** (one `general` session; no other writer):

- `runtime/apps/terminal.js` — UI only.
- `runtime/terminal/terminal.css` — styles.
- `runtime/terminal/term-registry.js` — the final registry contract.
- `runtime/terminal/term-engine.js` — the frozen facade with a minimal M1 inside.
- `runtime/terminal/term-commands-basic.js` — `help`, `clear`, `echo`.
- `runtime/homeorder.js` — one `DEFAULT` entry (`b:terminal` before `b:settings`).
- `runtime/index.html` — only the `#v-terminal` section, the stylesheet link and the script tags.
- `runtime/sw.js` — only the new `SHELL` entries and `VERSION`.
- `runtime/strings.js` — only the Terminal keys (zh and en).
- `runtime/core.js` — only `RUNTIME_VERSION` and the `PAD_ORDER` entry.

**Test Engineer** (one `general` session; no other writer):

- `tests/terminal-registry.test.mjs`
- `tests/terminal-engine.test.mjs`
- `tests/terminal-commands-basic.test.mjs`
- `tests/terminal-strings.test.mjs`
- `tests/e2e-terminal.test.mjs`
- `tests/homeorder.test.mjs` (add Terminal to `BUILTINS` and the expected list)

**Coordinator alone may modify:**

- `docs/design/terminal-progress.md` (this ledger)
- `docs/decisions.md`
- `CLAUDE.md`
- `docs/design/terminal.md` (no changes; the spec is not edited)

The Coordinator may apply a trivial integration fix only after the implementer's run has ended,
and records it in this ledger. **Reviewers write nothing.**

**No one may touch:** other runtime files, other tests, `registry/`, `sdk/`, or the frozen
`lopda/1` surfaces.

### 7.2 Frozen interface (M1 must already use it)

```js
// term-registry.js
LopdaTermRegistry.create() -> {add(spec), get(name), list(), names()}
// term-commands-basic.js
LopdaTermCommandsBasic.register(registry, {tr}) -> adds help, clear, echo
// spec = {name, summary:"term.cmd.echo.summary", usage:"echo [text...]",
//         input:null, output:"text", execute:function(argv, ctx)->Promise<number>}

// term-engine.js — the UI calls only this
LopdaTermEngine.create({registry, session, fs, sys, tr}) ->
  { run: function(line, io) -> Promise<{code:number, aborted:boolean}>, abort: function(why) }
// io = {out: Writer, err: Writer, clear: function()}
// Writer = {write(chunk) -> Promise, close() -> Promise}
// Chunk = {kind:"text", text} | {kind:"lines", lines} | {kind:"json", value}

// M1 DOM ids (frozen for the independent e2e): #v-terminal, #term-bar, #term-title,
// #term-version, #term-out, #term-form, #term-input, #term-prompt, #term-stop, #term-done,
// #term-state. #term-out is the only scrolling region.
```

M1's `run` trims the line, splits on whitespace (quote metacharacters are literal in M1),
looks the command up, builds the full `ctx`, calls `execute`, and returns the code. M2 replaces
the inside (lexer/parser/executor) without changing `run(line, io)`, the registry spec, the
`ctx` shape or the UI.

### 7.3 M1 acceptance criteria

- Terminal opens as a normal built-in app and its first screen renders the welcome synchronously.
- `help`, `clear` and `echo` work through the registry (not a string matcher).
- Input works with the software keyboard, a Bluetooth keyboard, and the chin pad; HOME remains
  reachable with the keyboard up.
- The real 331×359 layout with the pad is demonstrated (screenshot and e2e), with no unwanted
  page scrolling and the output as the only scroll region.
- zh/en strings are complete; every literal key and every registered command summary exists.
- Generic built-in tests, repo/strings/homeorder tests, and `tests/e2e-terminal.test.mjs` pass.
- An independent read-only reviewer approves the implementation.
- No M2/M3/M4/M5 work and no native storage write starts before that approval.

### 7.4 M1 implementation evidence (Coordinator-verified, 2026-12-02)

- Implementer session `ses_dc5dbc550ffe1GXlCnMdwtd4Yn`; Test Engineer session
  `ses_dc5daee31ffeLj1O3lotfNDGPZ`; independent reviewer `ses_dc5cf5a93ffdu4mBYWFEp3iLDs`.
- Files: `runtime/apps/terminal.js`; `runtime/terminal/term-registry.js`, `term-engine.js`,
  `term-commands-basic.js`, `terminal.css`; integration in `runtime/index.html`, `sw.js`,
  `strings.js`, `core.js`, `homeorder.js`; tests
  `tests/terminal-registry.test.mjs`, `terminal-commands-basic.test.mjs`,
  `terminal-engine.test.mjs`, `terminal-strings.test.mjs`, `e2e-terminal.test.mjs`, and the
  `tests/homeorder.test.mjs` update.
- `node --test tests/terminal-registry.test.mjs tests/terminal-commands-basic.test.mjs
  tests/terminal-engine.test.mjs tests/terminal-strings.test.mjs tests/homeorder.test.mjs
  tests/repo.test.mjs tests/strings.test.mjs` -> **69 pass, 0 fail**.
- `node --test tests/e2e-terminal.test.mjs` -> **12 pass, 0 fail, 1 skipped** after the review fixes (rebased: same)
  (the intentional busy-command skip; abort -> 130 is covered by `tests/terminal-engine.test.mjs`).
  The suite now covers hardware-keyboard focus after submit, the 331x359 software-keyboard layout,
  pad visibility, zh help/Done/Stop, emoji stripping, no-storage mode, and prompt-proof echo checks.
- Generic `each built-in's fresh-profile first screen` -> pass; runtime boot -> pass.
- Live 331x359 check: `#screen` client is 331x359, `#v-terminal` is 331x329 below the status
  bar, the 44 px input stays inside, the page has no scroll, and the pad is shown.
- Screenshots: `/tmp/lopda-terminal-331.png` (the LCD) and
  `/tmp/lopda-terminal-device-375.png` (the whole handheld, zh).
- The frozen M1/M2 boundary is in place: the UI calls only `run(line, io)` / `abort`; the
  registry spec and `ctx` are final. No M2 code exists.

### 7.5 M1 independent review findings (2026-12-02)

Verdict: **APPROVED WITH CHANGES; no blockers.** Findings and disposition:

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | major | On a touch-primary device, `submitLine` blurred the input on every submit, so a Bluetooth keyboard lost focus and the next command went nowhere. | **Fixed:** blur only when `html.kb` is present; an e2e submits twice without clicking the input. Re-review pending. |
| 2 | minor | Output did not strip emoji, contrary to §4.5. | **Fixed:** local strip-only regex in `addModel`, no `.trim()`; e2e `echo` + U+1F642. |
| 3 | minor | `trimModel` could drop the newest pending queue lines when the dropped model lines were already rendered. | **Fixed:** pending start computed before the splice; only trimmed queue entries leave. |
| 4 | minor | The storage-unavailable notice was a one-shot `LP.S.db` snapshot; `ready`/`nostore` hooks were absent. | **Fixed:** `ready`/`nostore` hooks and `term.storage.ready`; no-storage e2e. `pause`/`resume`/`restore` remain deferred to the first milestone with long commands/writes. |
| 5 | minor | The e2e drove the pad without asserting it was visible. | **Fixed:** `#gamepad` visible after open, hidden after HOME. |
| 6 | minor | Echo/HTML assertions could be satisfied by the echoed prompt line. | **Fixed:** `lastLine()` assertions independent of the prompt. |
| 7 | minor | Coverage gaps: Stop busy state, 331×359 keyboard layout, zh help/welcome/Done/Stop, emoji, caps. | **Fixed:** 331×359 keyboard case, zh help/Done/Stop, emoji, no-storage. Caps/history remain code-reviewed (too slow for e2e). |

### 7.6 Rebase onto upstream (done 2026-12-03)

The local tree was 136 commits behind `origin/main`. The M1 branch was rebased onto
`origin/main` `bb2cf481` (runtime **1.9.0**) and the runtime version was re-decided as
**1.10.0** (a new built-in is a minor feature). Conflicts were resolved by keeping upstream
content and adding the Terminal lines:

- `runtime/core.js`: `RUNTIME_VERSION=1.10.0`, `"terminal"` in `PAD_ORDER` before `"run"`.
- `runtime/sw.js`: `VERSION=lopda-v1.10.0`, Terminal files in `SHELL`.
- `runtime/index.html`: upstream views/scripts preserved; Terminal section and tags inserted.
- `runtime/strings.js`: upstream keys preserved; Terminal keys added.
- `runtime/homeorder.js` and `tests/homeorder.test.mjs`: Terminal before Settings.
- `docs/decisions.md`: upstream §79–§93 preserved; the Terminal decision moved to **§94**.
- `tests/e2e-terminal.test.mjs`: now uses the new `launchChromium` helper (upstream repo rule).

Post-rebase checks: repo/strings/homeorder + Terminal unit tests **70 pass**; Terminal e2e
**12 pass, 1 intentional skip**; generic first-screen and runtime boot pass. The upstream
`PAD.on("help")` / `back` and Settings-last assumptions were re-checked.

PR **#569**: https://github.com/nowheremanx/lopda/pull/569
Preview (phone): https://nowheremanx.github.io/lopda/pr/569/runtime/
Version in the preview: **1.10.0+89ee6bf**. The preview was checked in Chromium with zh:
331x359, pad shown, no page errors. All PR checks are green (test, e2e 1-4, e2e apps,
e2e studio, registry, deploy). The owner authorized M2.

## 8. M2 — Command engine (IN PROGRESS)

Branch `terminal/m2`, stacked on `terminal/m1` (M1 is approved; the M2 PR is opened after review).

Owner-approved scope: the lexer, parser/AST, streams, executor, exit codes, error presentation,
and the **D6 minimal pipeline prototype** (one producer, one consumer, redirection, backpressure,
cancellation, EPIPE) against an injected in-memory filesystem. No real VFS, no `/tmp`, no native
reads/writes, no new user-facing utilities. The M1 UI and `term-engine.run(line, io)` facade stay
unchanged.

### 8.1 Exact file ownership

**Implementer** (one `general` session):

- `runtime/terminal/term-lexer.js` (new)
- `runtime/terminal/term-parser.js` (new)
- `runtime/terminal/term-stream.js` (new)
- `runtime/terminal/term-exec.js` (new)
- `runtime/terminal/term-engine.js` (rewrite the inside; keep the facade)
- No UI, `index.html`, `sw.js`, `strings.js`, `core.js` or test files.

**Test Engineer** (one `general` session):

- `tests/terminal-lexer.test.mjs`
- `tests/terminal-parser.test.mjs`
- `tests/terminal-stream.test.mjs`
- update `tests/terminal-engine.test.mjs` for the new grammar/pipelines (the M1 “literal
  metacharacters” expectation is intentionally replaced)
- update `tests/terminal-strings.test.mjs` for the new error keys
- update `tests/e2e-terminal.test.mjs` only where the grammar changes an assertion (quote the
  HTML-injection echo; add quoted echo, `;`/`&&` and a syntax error)

**Coordinator alone:** `index.html` script tags, `sw.js` `SHELL` + version, `strings.js` keys,
`core.js` version, this ledger, `docs/decisions.md`, `CLAUDE.md`. Version: **1.12.0**.

### 8.2 Frozen M2 interfaces

```js
LopdaTermLexer.lex(line) ->
  {ok:true, tokens:[Token]} | {ok:false, error:{code:"syntax", message, at}}
// Token = {type:"word", value, at} | {type:"op", value:"|"|";"|"&&"|">"|">>", at}

LopdaTermParser.parse(tokens) ->
  {ok:true, ast} | {ok:false, error:{code:"syntax", message, at}}
// Script   = {type:"script", items:[Pipeline]}
// Pipeline = {type:"pipeline", sep:null|";"|"&&", calls:[Call]}
// Call     = {type:"call", argv:[string], redirs:[{op:">"|">>", target:string}]}

LopdaTermStream.text(str), .lines(arr), .json(value)
LopdaTermStream.buffer(capBytes) -> {writer, reader, size, truncated}
LopdaTermStream.pipe(highWater) -> {writer, reader}
// Writer = {write(chunk)->Promise, close()->Promise}
// Reader = {read()->Promise<Chunk|null>, close()->Promise, text(), lines(), json()}
// reader.close() makes later writes reject {code:"EPIPE"}.

LopdaTermExec.create({registry, session, fs, sys, tr}) ->
  { run: function(ast, io) -> Promise<{code:number, aborted:boolean}>, abort:function(why) }

LopdaTermEngine.create({registry, session, fs, sys, tr}) ->
  { run: function(line, io) -> Promise<{code:number, aborted:boolean}>, abort:function(why) }
// engine.run = lex -> parse -> exec; a syntax error writes term.err.syntax and returns 2.
// The UI calls only engine.run(line, io)/abort; it does not change in M2.
```

Semantics: quotes (single literal, double with escapes), `|`, `;`, `&&`, `>`/`>>`; `&&` skips
until a `;`; pipeline stages run concurrently with a bounded pipe; last stage goes to `io.out`;
EPIPE is a normal early close; redirection only on the last call (`a | b > f`); `a > f | b` is a
usage error; with `fs:null` redirection fails cleanly (`term.err.nofs`, code 1). Exit codes
0/1/2/126/127/130. No evaluation, no glob/variable expansion. A 1 MiB per-pipeline output cap
applies to both the redirected buffer and the non-redirected `io.out`; it drops whole chunks and
writes one `term.err.truncated` warning, keeping the last stage's code. Redirect writes are
`fs.write(path, chunk, {append:boolean})`; M3 freezes that the executor resolves the target with
`fs.resolve(session.cwd, path)` (or the VFS `write` resolves) so providers receive a normalized
path.

### 8.3 M2 acceptance

- Lexer table: words, empty quotes, mid-word quotes, escapes, all operators, `>>` longest,
  Unicode, long input, unterminated quote/escape, positions.
- Parser table: pipelines, separators, redirs, `a | b > f`, `a > f | b` error, empty/dangling
  commands, no execution during parse.
- Stream/pipe: text/lines/json, buffer cap/truncated, backpressure (writer parks), reader close
  → EPIPE, cancellation.
- Engine: M1 `help/clear/echo`, quoted echo, `;`/`&&`, unknown 127, syntax 2, thrown 1, abort 130,
  a producer|consumer pipeline, `head` EPIPE, redirection with a fake FS, `fs:null` failure.
- M1 e2e still passes with quoted HTML injection; add quoted echo, `;`/`&&`, syntax error.
- No UI change; no VFS/native read/write; no new user-facing utilities.
- Independent reviewer approves.

### 8.4 Intentional M1 test changes

- `tests/terminal-engine.test.mjs` “quotes and metacharacters literal” becomes the M2 grammar
  table (`echo "hello world"` → `hello world`; `|`/`;`/`>` are operators; to echo them, quote or
  escape them).
- `tests/e2e-terminal.test.mjs` HTML-injection echo becomes `echo "<b>x</b>"`; `echo <b>x</b>`
  would now redirect.
- M1's UI, registry and commands remain; only the engine inside changes.

### 8.5 M2 implementation evidence (Coordinator-verified, 2026-12-03)

- Implementer session `ses_dc0f993b6ffeTxWohdeZmfIZai`; Test Engineer session
  `ses_dc0f993b5ffeYf0jqfnnwzah4n`; independent reviewer pending.
- New: `runtime/terminal/term-lexer.js`, `term-parser.js`, `term-stream.js`, `term-exec.js`;
  rewritten inside `term-engine.js` (same facade). The UI, `term-registry.js`,
  `term-commands-basic.js` and `terminal.css` are unchanged.
- Integration (Coordinator): script tags in `runtime/index.html`; the four files in `sw.js`
  `SHELL`; `RUNTIME_VERSION`/`VERSION` **1.12.0**; `term.err.syntax`, `term.err.nofs` and
  `term.err.truncated` in zh/en.
- `node --test tests/terminal-lexer.test.mjs tests/terminal-parser.test.mjs
  tests/terminal-stream.test.mjs tests/terminal-engine.test.mjs tests/terminal-strings.test.mjs`
  -> **79 pass, 0 fail** after the review fixes (engine 41).
- `node --test tests/e2e-terminal.test.mjs` -> **14 pass, 0 fail, 1 intentional skip** (the M1
  busy-command case). The M1 UI tests still pass; the new grammar cases are quoted echo,
  `;`/`&&`, and an unterminated quote that keeps the terminal working.
- `node --test tests/repo.test.mjs tests/strings.test.mjs tests/homeorder.test.mjs` -> **45 pass**;
  generic built-in first screen -> pass.
- The redirect passes a Chunk to `fs.write` (not a string); the 1 MiB buffer cap emits one
  `term.err.truncated` warning and keeps the command's exit code; the test set covers both.
- Notes recorded for M3: buffer/pipe size accounting is UTF-16 code units (documented in the
  modules); multiple redirects on one call are accepted and each target gets the buffered text;
  the buffer drops a whole chunk that would cross the cap (the kept prefix can be under 1 MiB).

### 8.6 M2 review findings and dispositions

Verdict: **APPROVED WITH CHANGES; no blockers.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | major | The 1 MiB cap existed only for redirected output; a non-redirected last stage went straight to `io.out` and could be unbounded (the UI trimmed silently). | **Fixed:** a bounded non-redirected writer, one notice, last code; lines count len+1, json counts pretty + newline; tests added (including a small-json flood). |
| 2 | minor | Redirect targets are passed raw and cwd is ignored. | Frozen for M3: the executor resolves with `fs.resolve(session.cwd, target)` (or the VFS `write` resolves) so providers receive a normalized path. No user impact in M2 (`fs:null`). |
| 3 | minor | The redirect `opts` shape was not frozen. | Frozen: `opts = {append:boolean}` (`true` for `>>`). |
| 4 | minor | Abort could not settle a command that ignores `ctx.signal`. | **Fixed:** `runCall` races the command with the signal; abort settles 130 and observes a later rejection; the capped writer and `ctx.stderr` are gated on abort (late stdout/stderr dropped); tests added. |
| 5 | minor | Missing high-value tests (write failure, multiple redirects, parked abort, middle failure, cap). | **Added:** 79 unit tests now cover them, including lines/json floods, text exactness, late stdout/stderr and a reject-after-abort. |
| 6 | minor | Error positions only range-checked. | **Added:** exact `at` cases in the lexer/parser tests. |
| 7 | minor | Lexer/parser messages are English inside a localized wrapper. | Accepted for M2; M8 i18n pass. |
| 8 | minor | `''` as the command name returns 127, not 2. | Pinned as 127 (bash-like) in the engine test; no parser change. |
| 9 | minor | Per-pipeline abort closures accumulate until the run ends. | Bounded for M2; revisit with M4 utilities. |

## 9. M3 — Read-only virtual filesystem (IN PROGRESS)

Branch `terminal/m3`, from main `0fb25ffa` (runtime 1.12.0); M3 merged as `75fb7652` (1.13.0). Fresh-device preferences fix on `terminal/m3-prefs`, version **1.13.1**.
Scope: path resolver, provider router, `/system`, `/apps`, `/saves` (read), `/notes` (read),
`/scripts` (metadata), `/users` (read), `/tmp` (memory, writable), and `pwd/cd/ls/cat/stat/file/tree`.
No native write, no `/saves` edit, no notes/scripts write, no app source, no Python.

### 9.1 Exact file ownership

**Implementer** (one `general` session):

- `runtime/terminal/term-paths.js` (new)
- `runtime/terminal/term-vfs.js` (new)
- `runtime/terminal/term-providers.js` (new)
- `runtime/terminal/term-commands-fs.js` (new)
- `runtime/terminal/term-exec.js` — only redirect target resolution (`fs.resolve(session.cwd,target)`)
- `runtime/apps/terminal.js` — only wiring the VFS into `ensureEngine` and resetting `/tmp` on enter
- `runtime/apps/store.js` — `LP.appSaves.read` only
- `runtime/apps/notes.js` — `LP.notes.list/read` only
- `runtime/apps/scripts.js` — `LP.scripts.list` only

**Test Engineer**:

- `tests/terminal-paths.test.mjs`, `terminal-vfs.test.mjs`, `terminal-providers.test.mjs`,
  `terminal-commands-fs.test.mjs`
- update `tests/terminal-engine.test.mjs` for redirect resolution
- update `tests/e2e-terminal.test.mjs` for real reads and `/tmp` redirection
- update `tests/terminal-strings.test.mjs` for the new command/error keys

**Coordinator alone:** `index.html` tags, `sw.js` `SHELL` + version, `strings.js` keys,
`core.js` version, this ledger, `docs/decisions.md`, `CLAUDE.md`.

### 9.2 Frozen interfaces

```js
LopdaTermPaths.resolve(cwd, path) -> {ok:true, path} | {ok:false, code, message}
// absolute/relative, . / .. (never above /), repeated slashes, trailing slash, Unicode;
// reject NUL/non-string/>1024 chars; a bad path is EINVAL.

LopdaTermVFS.create({providers}) -> {
  resolve(cwd,path), stat(path), list(path), read(path,opts), write(path,value,opts),
  remove(path), mkdir(path), exists(path), resetTmp()
}
// Provider = {id, mount, caps:{read,write,remove,mkdir,list}, list, read, stat, write, remove, mkdir}
// Entry = {name, path, type:"file"|"dir", size, mtime, readonly, provider}
// Value = Chunk ({kind:"text"|"lines"|"json"})
// Errors reject {code:"ENOENT"|"EACCES"|"EISDIR"|"ENOTDIR"|"EEXIST"|"EINVAL"|"EIO", message}
// Mount = longest whole-segment prefix; "/" is a synthetic root.

LopdaTermProviders.create({LP, S, db}) -> [Provider]
// system, apps, saves, notes, scripts, users, tmp

LopdaTermCommandsFs.register(registry, {tr}) -> adds pwd, cd, ls, cat, stat, file, tree

// runtime/apps/store.js
LP.appSaves.read(id) -> Promise<{id,kv,schema,updated,bytes,app,exists}|null>
// awaits the pending kvFlush/flushKv, then a fresh doc read with AS.read; missing -> null;
// never writes; allowed while an app runs.

// runtime/apps/notes.js
LP.notes.list() -> Promise<[{id,title,day,updated,deleted,pinned,src}]>
LP.notes.read(id) -> Promise<{id,body,day,updated,created,pinned,src,deleted}|null>
// flushNote() first; read-only.

// runtime/apps/scripts.js
LP.scripts.list() -> Promise<[{id,name,updated,bodyLength}]>
// listScripts()/scripts items; metadata only, never body.
```

### 9.3 VFS map

| Path | Source | Caps |
|---|---|---|
| `/` | mounts: system, apps, saves, notes, scripts, users, tmp | list |
| `/system/info`, `/system/version`, `/system/storage` | generated from `LP.RUNTIME_VERSION`, `LP.S`, `navigator.storage` | read |
| `/system/config.json` | generated projection (runtime, lang, storage, apps, builtins) | read |
| `/apps/index.json`, `/apps/<id>/manifest.json` | installed metadata + built-ins; a projection, no source | read |
| `/saves/index.json`, `/saves/<id>.json` | `LP.appSaves.read` / list rows | read |
| `/notes/index.json`, `/notes/<id>.md` | `LP.notes.list/read`; deleted notes excluded | read |
| `/scripts/index.json` | `LP.scripts.list`; metadata only | read |
| `/users/preferences.json` | settings document projection | read |
| `/tmp/` | in-memory, per terminal session, capped | read/write/list/mkdir/remove |

`/system`, `/apps`, `/saves`, `/notes`, `/scripts`, `/users` reject writes with `EACCES`.
Redirection resolves the target with `fs.resolve(session.cwd,target)` before `fs.write`;
only `/tmp` accepts it. `/tmp` is cleared by `resetTmp()` on every `enter`.

### 9.4 M3 acceptance

- Paths: absolute/relative/`.`/`..`/`//`/trailing/Unicode, NUL, long input, never above root.
- VFS: longest mount, root list, read/list/stat/exists, read-only caps, tmp write/append,
  missing/ENOTDIR/EISDIR, provider errors.
- Providers with fakes: system info/version/config, apps index/manifest, saves index/file,
  notes index/file (deleted excluded), scripts metadata, users preferences, tmp.
- Native APIs: appSaves read (missing, pending flush, corrupt/newer behavior), notes list/read
  after a flush, scripts list before the Scripts app opened.
- Commands: `pwd`, `cd`, `ls`, `cat`, `stat`, `file`, `tree`; errors and exit codes.
- Engine: `echo hi > /tmp/a` works; `echo hi > /saves/x.json` is EACCES; no native write.
- e2e at 331×359: real `/system`, `/apps`, `/saves`, `/notes`, `/scripts`, `/tmp`; M1/M2 regressions.
- Independent reviewer approves; no native writes, no M4 utilities, no Python.

### 9.5 Notes

- `cat` of a JSON file returns a json chunk (the UI pretty-prints it); `json` utilities come in M4.
- The read APIs are built-in-only (`LP.*`), never `PAD`.
- `/tmp` is memory only and capped; it is not in the backup.
- The `/apps` manifest is a projection; `description`/`category` may be absent.
- The settings document stays read-only.

### 9.6 M3 implementation evidence (Coordinator-verified, 2026-12-04)

- Implementer session `ses_dbcbd7570ffeuWyfhhp999Jt3U`; Test Engineer session
  `ses_dbcbd7560ffeBF1A9dBfN8aCXS`; independent reviewer pending.
- New: `runtime/terminal/term-paths.js`, `term-vfs.js`, `term-providers.js`,
  `term-commands-fs.js`. Changed: `term-exec.js` (resolve redirect targets), `apps/terminal.js`
  (VFS wiring + `/tmp` reset), `apps/store.js` (`LP.appSaves.read`, `kvFlush`),
  `apps/notes.js` (`LP.notes.list/read`), `apps/scripts.js` (`LP.scripts.list`).
- Integration (Coordinator): script tags, `SHELL`, `RUNTIME_VERSION`/`VERSION` **1.13.0**,
  `term.cmd.*` summaries, `term.err.fs`, `term.err.usage`; `term.err.nofs` wording updated.
- `node --test tests/terminal-paths.test.mjs tests/terminal-vfs.test.mjs
  tests/terminal-providers.test.mjs tests/terminal-commands-fs.test.mjs
  tests/terminal-engine.test.mjs tests/terminal-strings.test.mjs` -> **112 pass, 0 fail**.
- `node --test tests/e2e-terminal.test.mjs` -> **18 pass, 0 fail, 1 intentional skip** (M1
  busy-command case). The M3 e2e seeds an app save, a note and a script in a throwaway profile,
  then checks `/system`, `/apps`, `/saves`, `/notes`, `/scripts`, `cd`/`pwd`, `/tmp` redirection
  and that a native write is refused; the native read APIs are checked directly too.
- `node --test tests/repo.test.mjs tests/strings.test.mjs tests/homeorder.test.mjs` -> **45 pass**;
  generic built-in first screen -> pass.
- Fixed during test development: `cd` to a file leaked ENOTDIR instead of exit 1; resolver
  `{ok:false,code}` was reported as EIO; `/system/version` stat called `.then` on a sync chunk;
  the providers test passed `{navigator:NAV}` instead of `NAV`. `/apps/<unknown>` id validation
  is being closed before the review.
- Coverage notes: the index wrapper is not frozen; `/tmp` cap is asserted as bounded, not exact;
  `stat`/`file`/`tree` prose is asserted by stable tokens; `/system/storage` and preferences are
  provider-level only.

### 9.7 M3 review findings and dispositions

Verdict: **APPROVED WITH CHANGES; no blockers.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | major | `/apps` listed internal built-in views (set-*, script-*, note, run, sensors, snap, home-order) because it iterated every `LP.builtin`; the /system built-in count was inflated too. | **Fixed:** only built-ins with a non-empty string `label` (the programs) are used for `/apps` and the counts; internal view registrations are excluded. Tests added. |
| 2 | minor | `/apps` provider mis-typed files/dirs: list of a manifest path fabricated a child, list of index.json was ENOENT, read of an app dir was ENOENT. | **Fixed:** ENOTDIR/EISDIR as appropriate; tests added. |
| 3 | minor | `LP.appSaves.read` returned the in-memory save after a rejected pending flush, showing bytes that never reached disk. | **Fixed:** a flush error is thrown before the memory branch; no writes. |
| 4 | minor | The M3 e2e omitted `/apps` and `/users`. | **Fixed:** e2e now checks `/apps` (programs only, no source) and `/users/preferences.json` (whitelist), plus corrupt/newer save reads. |
| 5 | minor | Native read safety (pending flush, corrupt/newer, notes dirty flush) was untested. | **Added:** corrupt/newer app-save reads; notes dirty flush remains code-reviewed (the notes editor path needs an open editor). |
| 6 | minor | `/users/preferences.json` cloned the raw settings document, so future fields would leak automatically. | **Fixed:** an explicit whitelist {sound, volume, ui, lang, homeTipDismissed}; test added. |
| 7 | minor | A save id `index` collides with the synthetic `/saves/index.json`. | Accepted and documented; ids are a flat namespace and `index` is unlikely. |
| 8 | nit | Stale `apps/terminal.js` header comment; duplicate §9.5 heading. | **Fixed:** header says M3; ledger headings renumbered. |

### 9.8 M3 final re-review and disposition of the remaining minor

The second review verified every first-round fix and left one minor read-only defect plus one test gap:

- `readAppSave` only rejected a pending `kvFlush` that *rejected*, but `flushKv` resolves `false` when `put()` fails
  (the quota path). A save that never reached disk could still be returned from `S.kv`.
  **Fixed:** a pending flush that resolves `false` now becomes `readfail` and is thrown before the memory branch.
  Missing → `null`, corrupt/newer unchanged; `appsaves` + `platform` 39 pass.
- No test covered that case. **Added:** `tests/e2e-terminal.test.mjs` runs a throwaway app whose save writes are made
  to fail, leaves it to trigger `flushKv`, and asserts `LP.appSaves.read` rejects with `readfail` and no document
  was created. The test fails against the old `readAppSave`.
- `/saves` id `index` collision remains accepted/documented (§9.7 #7).
- The stale evidence count (109) is corrected, then the fresh-preferences fix brings it to **112 unit / 18 e2e (1 skip)**.

Final coordinator verification: six M3 unit files **112 pass**, `e2e-terminal` **18 pass + 1 intentional skip**,
`appsaves` + `platform` + `scripts-revise` + `notetext` **79 pass**, repo/strings/homeorder **45 pass**,
generic built-in first screen pass, version **1.13.0**.

Final review verdict: **APPROVED, no blocker remains.** The store fix (`false` pending flush → `readfail`)
and the e2e regression test were verified against the old behaviour; the only residual is the accepted
`/saves` id `index` collision (§9.7 #7). M3 is ready for the owner's PR review.

### 9.9 M3 fresh-device preferences (owner testing, 2026-12-04)

On a fresh device the settings document does not exist until Settings is changed, but `/users` always
listed `preferences.json`; `cat` therefore answered `ENOENT` (the owner hit this on the PR preview,
after a typo in the filename). The provider now projects the **effective** settings: it starts from the
running runtime's defaults (`sound` from the volume, `volume`, `ui`, `lang`, `homeTipDismissed`) and
overlays only the five whitelisted fields when the document exists. A missing document, a `get()` that
reports ENOENT, or no storage all yield those defaults, so the listed file is always readable and stays
read-only. Tests: provider unit cases for an absent and a partial document; an e2e on a fresh page that
deletes the settings document, lists `/users`, reads the defaults and restores the prior document.
Suite: **112 unit, 18 e2e (1 intentional skip), 45 repo/strings/homeorder**; version **1.13.1**.
A misspelled path is still `ENOENT` — there is deliberately no fuzzy matching.

## 10. M4 — Utilities and hold-to-quit (IN PROGRESS)

Branch `terminal/m4`, from main `306357e0` (runtime 1.13.1); rebased onto 1.14.0. Version: **1.15.0**.
The M2 engine already has pipelines, `;`/`&&`, redirection, bounded output and cancellation; M4
adds the utility commands, the history/env hooks they need, and the owner's close guard. No native
write is added: `/tmp` remains the only writable mount.

### 10.1 Exact file ownership

Implementer:

- `runtime/terminal/term-commands-common.js` — shared input/option/error helpers (`LopdaTermCommandsCommon`).
- `runtime/terminal/term-commands-text.js` — `head`, `tail`, `wc`, `grep`, `sort`, `uniq`, `find`, `diff`.
- `runtime/terminal/term-commands-json.js` — `json`.
- `runtime/terminal/term-commands-util.js` — `date`, `sleep`, `count`, `history`, `whoami`, `env`, `version`, `man`, `tee`.
- `runtime/apps/terminal.js` — register the four modules, `session.history`, the hold guard.

Coordinator: `runtime/index.html`, `runtime/sw.js`, `runtime/core.js` (`LP.addLeaveGuard`),
`runtime/strings.js`, this ledger, `docs/decisions.md`, `CLAUDE.md`, version 1.15.0.

Test Engineer: `tests/terminal-commands-text.test.mjs`, `terminal-commands-json.test.mjs`,
`terminal-commands-util.test.mjs`, updates to `terminal-engine.test.mjs`/`terminal-strings.test.mjs`/
`e2e-terminal.test.mjs` (including unskipping the Ctrl+C case with `sleep`).

### 10.2 Frozen command contract

All commands register through `LopdaTermRegistry`; `{name, summary, usage, input, output, execute}`.
Summaries are `term.cmd.<name>.summary` keys in `runtime/strings.js`. Usage lines are literal syntax.
Errors: usage → `term.err.usage`, exit 2; missing filesystem → `term.err.nofs`, 1; provider error →
`term.err.fs`, 1; invalid JSON → `term.err.json`, 1; bad JSON path → `term.err.jsonpath`, 1; unknown
option → `term.err.option`, 2. Text is UTF-16 code-unit based except `wc -c`, which counts UTF-8 bytes. `wc -l` and `count` count records,
so a final line without a newline still counts (unlike GNU `wc -l`, which counts newline bytes).

Shared input rules: with file arguments, resolve each against `session.cwd` with `ctx.fs.resolve` and
read it; with no file arguments, read `ctx.stdin` (a command run from the prompt has none → usage).
`text` chunks concatenate, `lines` chunks keep their lines, `json` chunks stringify compactly — the
same conversions as `LopdaTermStream.reader.text()/lines()`. Output is `lines` for line commands and
`text` for scalars, so pipelines see real lines.

| Command | Usage | Behaviour |
|---|---|---|
| `head` | `head [-n N] [file...]` | First N lines (default 10); also accepts `-N`; stops reading stdin after N and closes the reader (producer gets EPIPE). |
| `tail` | `tail [-n N] [file...]` | Last N lines (default 10); reads all input. |
| `wc` | `wc [-l] [-w] [-c] [file...]` | Lines, whitespace-separated words and UTF-8 bytes; default all three. One input prints `L W C`; files add the path; multiple files add a `total` line. |
| `grep` | `grep [-i] [-n] [-v] pattern [file...]` | Literal substring (no regex engine). `-i` fold case, `-n` line numbers, `-v` invert. Exit 0 if a line matched, 1 if none; usage/unknown option 2; a provider error is the global `term.err.fs` + 1. |
| `sort` | `sort [-r] [-n] [file...]` | Line sort; `-n` numeric, `-r` reverse; stable. |
| `uniq` | `uniq [-c] [file...]` | Remove adjacent duplicate lines; `-c` prefixes the count and a space. |
| `find` | `find [path] [pattern] [-type f\|d]` | Recursive walk under `path` (default cwd), basename pattern with `*`/`?` (default `*`), absolute paths, sorted names, directories before/with files; `-type` filters. Cap 1000 results, then one `...` line. |
| `diff` | `diff file1 file2` | Line diff with `---`/`+++` headers and ` `/`-`/`+` lines; LCS up to 400 lines each, otherwise a whole-file replacement diff. Exit 0 same, 1 different; usage/unknown option 2; a provider error is `term.err.fs` + 1. |
| `json pretty` | `json pretty [file]` | Parse one JSON value, print 2-space indented text plus newline. |
| `json get` | `json get <path> [file]` | Path `a.b[0].c` / `0.id`; output the selected value as a json chunk; missing key/index is `term.err.jsonpath`. |
| `tee` | `tee [-a] [file...]` | Copy stdin to stdout and to every file through `ctx.fs.write` (append with `-a`); no stdin is usage (2); native mounts fail with their provider code, exit 1, reported once per target; stdout is still written. |
| `date` | `date` | Local `YYYY-MM-DD HH:MM:SS`. |
| `sleep` | `sleep <seconds>` | 0–3600, fractional allowed; abortable (`ctx.signal`) and returns 130 when aborted. |
| `count` | `count [file...]` | Number of lines, as a bare decimal; the pipeline-friendly `wc -l`. |
| `history` | `history` | Numbered command history, oldest first: `  1  command`; memory only, from `session.history`. |
| `whoami` | `whoami` | `player`. |
| `env` | `env` | `PWD=<cwd>`, `LANG=<ui language>`, then `session.env` keys sorted as `KEY=value`. |
| `version` | `version` | `Lo-PDA <RUNTIME_VERSION>`. |
| `man` | `man <command>` | Name, localized summary and usage of one registered command; unknown name → `term.err.notfound`, 1. |

Non-goals for M4: `-r` grep, regex, `cut`, `tr`, `base64`, `hexdump`, `glob`, `awk`/`sed`, persisted
history, and any native write.

### 10.3 Hold to quit (owner, 2026-12-04)

While `#v-terminal` is the visible view, HOME is a **hold-to-leave** key, like the language courses:
a tap shows the existing `run.hold.home` hint plus `term.hold.leave` ("The session and /tmp will be
lost"), and only a 0.6 s hold leaves. Core gains a small composed guard list:

```js
LP.addLeaveGuard(fn)   // fn(key) -> string | null; returns fn
```

`LP.leaveGuard` (the app runner's guard) stays as it is; `holdToLeave` asks it first, then each
registered built-in guard, and uses the first string. Terminal registers one guard that returns null
unless HOME is pressed while its view is visible. No other view is affected.

### 10.4 Acceptance

- The four spec examples: `ls /saves | grep gomoku`, `cat /saves/gomoku.json | json pretty`,
  `echo hello > /tmp/test.txt`, `cat /tmp/test.txt | wc -l`.
- `head` closes a live producer early (EPIPE, no hang); `sleep 5` is cancelled by Ctrl+C/Escape/Stop
  with exit 130, and the terminal is usable immediately after.
- `grep` exit 0/1/2, `diff` exit 0/1/2, `json get` missing path; `tee` writes `/tmp` and refuses a
  native mount without losing stdout.
- Hold HOME: tap and short hold stay, 0.6 s hold leaves; notes/settings still leave on one tap.
- 331×359, no page scroll, output textContent only, zh/en summaries, no emoji/URL; every new runtime
  file is in `index.html` and `SHELL`; `RUNTIME_VERSION` = `sw.js` VERSION = 1.15.0.

### 10.5 M4 implementation evidence (Coordinator-verified, 2026-12-04)

- Implementer `ses_dbbe5ecc3ffegOF1vvoEJxVTiY`; Test Engineer `ses_dbcbd7560ffeBF1A9dBfN8aCXS`;
  independent reviewer `ses_dbbd7346fffeFjRvoAhntAIvFB`.
- New: `runtime/terminal/term-commands-common.js` (shared input/options/errors),
  `term-commands-text.js` (head, tail, wc, grep, sort, uniq, find, diff), `term-commands-json.js`
  (json pretty/get), `term-commands-util.js` (date, sleep, count, history, whoami, env, version, man, tee).
- Changed: `runtime/apps/terminal.js` registers the four modules, passes `session.history`/`session.lang`,
  and registers the hold-HOME guard; `runtime/core.js` composes `LP.leaveGuards` through
  `LP.addLeaveGuard`; `runtime/index.html`/`sw.js` load the new files; strings zh/en; version **1.15.0**.
- `node --test tests/terminal-*.test.mjs` -> **199 pass, 0 fail** (includes the 21 e2e terminal tests).
- `node --test tests/repo.test.mjs tests/strings.test.mjs tests/homeorder.test.mjs` -> **45 pass**;
  `appsaves` + `platform` + `scripts-revise` + `notetext` -> **79 pass**; generic built-in first screen
  pass with a held HOME for the terminal.
- E2E: the four spec examples at 331×359, `find`, `history`, `man`, hold HOME (tap/250 ms stay,
  800 ms leaves, notes/settings still one tap), and Ctrl+C/Escape/Stop ending `sleep 5` (130).
- Fixed during review: `cat`/`ls`/`tree`/`diff` reported EPIPE as `term.err.fs` when `head` closed
  early (now silent, pipeline 0); `wc file` without storage said EINVAL instead of `term.err.nofs`;
  `tee` with no stdin created files (now usage 2); `tee` repeated a persistent target error per chunk
  (now once); stale terminal header. `common.lines([])` now emits nothing (no phantom blank line).
- Non-blocking notes: `wc -l`/`count` count records (a final unterminated line counts); `diff` emits
  `+` before `-` on ties; custom `--` handling is only in `parseOptions` (frozen usages do not need it).

### 10.6 M4 review findings and dispositions

Verdict: **APPROVED; no blockers.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | minor | `diff` converted EPIPE to `term.err.fs` when downstream hung up. | **Fixed:** EPIPE is rethrown by `fail`/`fsFail`; `diff | head -n 0` is silent. |
| 2 | minor | M3 `cat`/`ls` (and `tree`) did the same EPIPE conversion. | **Fixed:** `term-commands-fs.js` `fsFail` rethrows EPIPE; e2e covers `cat … | head -n 1`. |
| 3 | info | `wc -l` counts a final unterminated line (record semantics, not GNU newline bytes). | Documented in §10.2; `count`/`reader.lines()` agree. |
| 4 | info | `diff` puts `+` before `-` on ties. | Accepted; valid edit script, exit codes and headers correct. |
| 5 | minor | `--` is not accepted by the custom head/tail/find/diff parsers. | Accepted for the frozen usages; `parseOptions` supports it where used. |
| 6 | minor | `tee` with no stdin created/truncated files. | **Fixed:** usage 2, no writes; empty-but-present stdin still truncates. |
| 7 | minor | `tee` repeated a persistent target error per chunk. | **Fixed:** once per target; stdout continues, exit 1. |
| 8 | info | `diff` >400-line branch, `tee` stdout-EPIPE and guard composition lacked tests. | **Added:** diff replacement branch, tee stdout EPIPE/no-stdin/repeated failure, e2e pipeline EPIPE; guard covered by e2e. |
| 9 | nit | Stale `terminal.js` header ("HOME leaves as always"). | **Fixed.** |

## 11. M5 — Native system, apps and saves (IN PROGRESS)

Branch `terminal/m5`, from main `893f5409` (runtime 1.15.0). Version: **1.16.0**.
This is the first milestone allowed to write native data. The only writable resource is an existing
app save, through `LP.appSaves.write`; `/tmp` stays the only writable VFS mount. `/apps`, `/system`,
`/users`, `/notes` and `/scripts` remain read-only. Settings remains the authority for clearing saves
and the whole-device backup.

### 11.1 Exact file ownership

Implementer A (native API): `runtime/apps/store.js` — `LP.appSaves.write` only.

Implementer B (commands): `runtime/terminal/term-commands-system.js` (`system`, `apps`),
`runtime/terminal/term-commands-saves.js` (`saves`), and the registration lines in
`runtime/apps/terminal.js`.

Coordinator: `runtime/index.html`, `runtime/sw.js`, `runtime/strings.js`, this ledger,
`docs/decisions.md`, `CLAUDE.md`, version 1.16.0.

Test Engineer: `tests/terminal-commands-system.test.mjs`, `terminal-commands-saves.test.mjs`,
updates to `terminal-engine.test.mjs`/`terminal-strings.test.mjs`/`e2e-terminal.test.mjs`.

### 11.2 Frozen native API — `LP.appSaves.write`

```js
LP.appSaves.write(id, kv, {expectedUpdated?, schema?}) ->
  Promise<{ok:true, updated, bytes, schema}|{ok:false, code}>
```

Codes: `invalid` (bad id/kv), `nodb`, `running` (the app is running), `missing` (no document),
`corrupt`, `newer`, `too_big` (JSON > 256*1024 chars), `stale` (expectedUpdated mismatch),
`readfail`, `writefail` (the document write rejected). The promise resolves the result union; it
does not reject for these expected failures. Invariants:

- Refuse while `S.running.id === id`. Refuse without `S.db`.
- If `kvFlush[id]` is pending, await it first; a rejected flush or a resolved `false` is
  `readfail` and no write happens. If nothing is pending, do not rewrite or flush anything.
- Read the raw document with `S.refs.kv.doc(id).get()`; a missing document is `missing`.
  `AS.read` the document; `corrupt` and `newer` are refused and their bytes are never replaced.
- `kv` must be a plain object; its JSON form must be <= 256*1024 characters.
- `expectedUpdated` (when given) must equal the document's `updated`; otherwise `stale`.
- Write with `AS.record(id, kv, {schema: opts.schema ?? rec.schema, app: rec.app},
  installedOf(id), Date.now())` directly with `S.refs.kv.doc(id).set(rec)`, never through `LP.put`.
- Only after a successful write update `S.kv[id]`, `kvMeta[id]`, `kvLoaded[id]`, `kvSaved[id]`;
  a failed write leaves them untouched.
- Never create a save for an id that has none; never delete one (Settings owns clearing); never
  touch `apps/items` or `code/items`.
- Multi-tab is not solved: a write always re-reads the disk and `expectedUpdated` catches a stale
  editor; documented as the v1 assumption.

### 11.3 Frozen commands

All errors are `term.err.*`; usage/unknown option → 2; a native API code → 1 with its own message.
`system` and `apps` read through `ctx.fs` (the `/system` and `/apps` projections); `saves` uses
`LP.appSaves` and never writes through the VFS. No app source, HTML or secret is printed.

| Command | Behaviour |
|---|---|
| `system info` | `/system/info` text (runtime, language, app/built-in counts, storage). |
| `system version` | `/system/version` text. |
| `system storage` | `/system/storage` text (quota, usage, persisted). |
| `system status` | `runtime:`, `storage: ready|unavailable`, `language:`, `cwd:`, `running: <id>|none`. |
| `apps list [--json]` | Text: `id  name  version  builtin|installed`; `--json` is the `/apps/index.json` **array** of app objects, for `apps list --json | json get 0.id`. |
| `apps info <id>` | Text: id, name, version, builtin, permissions; no source. |
| `apps inspect <id>` | The manifest as a pretty-printed JSON document (same fields as info). |
| `apps saves <id>` | Save metadata from `LP.appSaves.read`: id, schema, updated, bytes; `no save` when null. |
| `saves list [--json]` | `LP.appSaves.list()` rows: id, name, size, updated, schema, bad; `--json` is the array. |
| `saves info <id>` | Metadata only (no kv): id, schema, updated, bytes, app. |
| `saves inspect <id>` | `{v:1, kv, schema?, updated, bytes?, app?}` as a JSON document. |
| `saves export <id>` | `LP.saveBlob` a re-importable JSON document named `lopda-save-<id>.json`; the platform's one-tap fallback handles iOS activation. No backup implementation. |
| `saves edit <id>` | Load `{id, base, working, updated}` into the session; print the metadata. Any previous edit is replaced. |
| `saves get <path>` | Print the working value as a json chunk; missing path → `term.err.jsonpath`. |
| `saves set <path> <json>` | Replace an **existing** value; the argument is JSON when it parses, else a bare string; missing path → `term.err.jsonpath`; invalid container → 1. |
| `saves unset <path>` | Remove an existing object key (array index splices); missing → `term.err.jsonpath`. |
| `saves diff` | Line diff of pretty base vs working; `no changes` when equal; exit 0 either way. |
| `saves commit` | Print the diff and the editing warning; **never writes**. |
| `saves commit --yes` | Call `LP.appSaves.write(id, working, {expectedUpdated})`; on success base=working, updated=new; print committed bytes. |
| `saves rollback` | Restore working=base (uncommitted only); print rolled back. |

Session state lives in `ctx.session.savesEdit`; `enter()` clears it with the rest of the session.
A JSON path is dot/bracket notation (`player.money`, `items[0].name`); `get`/`set`/`unset` require
the path to exist (v1 does not create keys). `saves get`/`set`/`unset`/`diff`/`commit`/`rollback`
without an edit are `term.err.saveedit` (1). Commit is the only native write; `--yes` is the
confirmation, same spirit as the language apps' hold.

Strings: summaries `term.cmd.{system,apps,saves}.summary`; errors `term.err.saveedit`,
`term.err.savemissing`, `term.err.savecorrupt`, `term.err.savenewer`, `term.err.saverunning`,
`term.err.savestale`, `term.err.savetobig`, `term.err.savewrite`, `term.err.export`,
`term.err.system`; warning `term.save.warning`; `term.save.nochanges`, `term.save.committed`,
`term.save.rolledback`, `term.save.nosave`.

### 11.4 Acceptance

- Real data: `system info|version|storage|status`, `apps list|info|inspect|saves`,
  `apps list --json | json get 0.id`.
- Save safety: missing/corrupt/newer/running/too-big/stale refuse without changing bytes; a valid
  edit changes only after `commit --yes`; `commit` alone changes nothing; rollback restores;
  Settings' clear still works; a run after commit loads the new value; a failed write reports it and
  leaves the old bytes and `S.kv` untouched.
- Export opens the platform save path (download in the test) with a re-importable JSON document.
- No source/HTML/secret in any output; no VFS native write; no `saves backup`/`restore`.
- 331×359, zh/en, no emoji/URL, every new runtime file in `index.html` and `SHELL`,
  `RUNTIME_VERSION` = `sw.js` VERSION = 1.16.0.

### 11.5 M5 implementation evidence (Coordinator-verified, 2026-12-05)

- Native API implementer `ses_dbb968420ffdS4X6pNufAu0L00`; commands implementer
  `ses_dbb9630b6ffe48Vpm5sORS63Yv`; Test Engineer `ses_dbcbd7560ffeBF1A9dBfN8aCXS`;
  independent reviewer `ses_dbb8298daffe8dDoXxniF9Obpo`.
- New: `runtime/terminal/term-commands-system.js` (`system`, `apps`),
  `term-commands-saves.js` (`saves`, the working copy and commit gate).
  Changed: `runtime/apps/store.js` (`LP.appSaves.write`), `runtime/apps/terminal.js` (registration,
  `savesEdit` cleared on enter), `runtime/index.html`/`sw.js`, strings zh/en, version **1.16.0**.
- `node --test tests/terminal-*.test.mjs` -> **224 pass, 0 fail** (23 e2e).
- `node --test tests/repo.test.mjs tests/strings.test.mjs tests/homeorder.test.mjs` -> **45 pass**;
  `appsaves` + `platform` + `backup` -> **60 pass**.
- Real IDB e2e: system/apps output, `apps list --json | json get 0.id`, saves list/info/inspect,
  edit→get→set→diff→commit (unchanged)→commit --yes (schema/app preserved, app sees the new value),
  stale refusal, export download, missing/corrupt/newer/too-big/invalid/running/writefail bytes
  untouched, `S.kv` untouched after a failed write.
- Review fixes: `writeAppSave` re-checks the parsed private copy is a plain object (Date/toJSON),
  flushes a timer-only pending save, and clears the warning on success; `apps saves` read errors and
  `saves` path safety (`__proto__`/`prototype`/`constructor`, array meta keys) hardened; unused
  `term.err.system` removed; commit --yes is a no-op when unchanged.

### 11.6 M5 review findings and dispositions

Verdict: **APPROVED; no blockers.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | minor | `writeAppSave` accepted a `Date`/`toJSON` object whose JSON parse is a primitive and could write a corrupt document. | **Fixed:** re-check the private parse is a non-null non-array object → `invalid`; e2e pins it. |
| 2 | minor | `apps saves` said "could not write the save" for a read failure. | **Fixed:** readfail/unknown → `term.err.saves`; corrupt/newer/running stay specific. |
| 3 | info | The API awaited only `kvFlush`, not a timer-only pending save, though the runner lifecycle made it safe. | **Fixed:** if no flush but `kvTimers[id]` exists, `flushKv(id)` and await it before the read/write. |
| 4 | nit | JSON paths could touch array meta-properties (`items.length`) or prototype keys. | **Fixed:** arrays accept numeric indices only; `__proto__`/`prototype`/`constructor` refused; tests added. |
| 5 | nit | No assertion that schema/app survive commit or that `S.kv` stays old after a failed write. | **Added** to the e2e/unit suites. |
| 6 | nit | Unused `term.err.system` string. | **Removed** from strings and tests. |

## 12. M8 — Polish (IN PROGRESS)

Branch `terminal/m8`, from main `d81b9ee6` (runtime 1.16.0), merged with main at 1.19.0 (Card Box took 1.17.0-1.19.0 and §§103-105). Version: **1.20.0**.
The owner chose the non-Python M8 slice: Tab completion, help polish and localized syntax errors.
No new commands, no new data writes, no persisted history (D10), no Python.

### 12.1 Exact file ownership

- Implementer A: `runtime/terminal/term-lexer.js`, `term-parser.js`, `term-engine.js` — error keys and
  localization.
- Implementer B: `runtime/terminal/term-commands-basic.js`, `runtime/apps/terminal.js` — sorted help,
  `help <command>`, Tab completion.
- Coordinator: `runtime/strings.js`, this ledger, `docs/decisions.md`, `CLAUDE.md`, version 1.20.0.
- Test Engineer: `tests/terminal-lexer.test.mjs`, `terminal-parser.test.mjs`, `terminal-engine.test.mjs`,
  `terminal-commands-basic.test.mjs`, `terminal-strings.test.mjs`, `e2e-terminal.test.mjs`.

### 12.2 Frozen behavior

**Tab completion (terminal.js only).** With the input focused, Tab replaces the word before the caret:

- first word (no whitespace before it): command names from the live registry, sorted;
- any later word: VFS paths in the session cwd (directories get a trailing `/`); the part before the
  last `/` is resolved through `ctx.fs.resolve`, the directory stat/list, the basename prefix filters;
- one candidate fills it; several candidates cycle in sorted order on repeated Tab; no candidate
  leaves the line alone. Tab never submits, never writes, and never runs a command. Any other key,
  submit or history navigation resets the cycle.
- It is a hardware-keyboard affordance (Bluetooth keyboards); the phone's chin pad and software
  keyboard get no new key. Quoted words and words starting with `-` are not completed in v1.

**Help.** `help` lists every registered command, sorted by name, one `name  summary` line.
`help <command>` prints that command's name, localized summary and usage (the same shape as `man`),
and an unknown name is `term.err.notfound` + 1. `man` is unchanged.

**Localized syntax errors.** Lexer/parser errors carry a `key` in addition to the existing
`code`/`message`/`at`: `newline`, `squote`, `dquote`, `escape`, `empty`, `redirect`,
`redirectpipe`, `separator`. `term-engine.js` asks for `term.syntax.<key>`; when the runtime has a
translation it uses it, otherwise it falls back to the English `message`, so old tests and fakes
still pass. `term.err.syntax` keeps its `{message}` shape and exit 2. The position is unchanged in
this slice.

### 12.3 Acceptance

- Tab: `sy<Tab>` → `system`; `s<Tab>` cycles saves/sleep/sort/stat/system; `cat /sys<Tab>` →
  `cat /system/`; `cat /system/<Tab>` cycles config.json/info/storage/version; a failed path leaves
  the line alone; Tab never runs anything.
- Help: sorted output; `help saves` shows summary + usage; unknown `help nope` is 1.
- Syntax: an unterminated quote in zh shows the Chinese message; in en it still shows the English
  one; fakes without the new keys keep the old message; exit 2 and the next command works.
- No new files, no writes, no Python, no persisted history; 331×359 and M1-M5 regressions;
  `RUNTIME_VERSION` = `sw.js` VERSION = 1.20.0.

### 12.4 M8 implementation evidence (Coordinator-verified, 2026-12-05)

- Implementer A `ses_dbbe5ecc3ffegOF1vvoEJxVTiY` (lexer/parser/engine error keys);
  Implementer B `ses_dbb9630b6ffe48Vpm5sORS63Yv` (help + Tab);
  Test Engineer `ses_dbcbd7560ffeBF1A9dBfN8aCXS`; reviewer `ses_dbb49b811ffeKvjqwejGk31GaN`.
- `runtime/terminal/term-lexer.js`, `term-parser.js`: every syntax error also carries a `key`
  (`newline`, `squote`, `dquote`, `escape`, `empty`, `redirect`, `redirectpipe`, `separator`).
- `term-engine.js`: uses `term.syntax.<key>` when the runtime translates it, otherwise the English
  `message`; `term.err.syntax` keeps `{message}` and exit 2.
- `term-commands-basic.js`: `help` sorted; `help <command>` shows name/summary/usage; unknown is 1;
  too many args is 2.
- `apps/terminal.js`: Tab completes the first word from the live registry and later words from the
  VFS cwd; one fills, several cycle and wrap; a second Tab after a unique directory descends;
  empty/whitespace prompts do nothing; quoted/`-` words and failed paths are untouched; Tab never
  submits or runs anything. No persisted history (D10).
- Integration: strings zh/en (8 syntax keys), version **1.20.0**; no new files, no writes, no Python.
- `node --test tests/terminal-*.test.mjs` -> **232 pass**; `tests/e2e-terminal.test.mjs` -> **25 pass**;
  `repo/strings/homeorder` -> **45 pass**.
- Review fixes: a single-item completion now recomputes at the new caret (directory descent instead
  of stopping); Tab on an empty/whitespace prompt no longer inserts a command. Tests pin descent,
  empty/whitespace, trailing-space path, quoted/`-` no-op, `../` from cwd and the English syntax
  fallback before zh.

### 12.5 M8 review findings and dispositions

Verdict: **APPROVED; no blockers.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | minor | A second Tab after a unique directory completion did not descend. | **Fixed:** single-item completions fall through and recompute; e2e covers `/sys<Tab><Tab>`. |
| 2 | minor | Tab on an empty prompt inserted the first command. | **Fixed:** empty/whitespace prompts do nothing; `cat ` still completes the cwd. |
| 3 | minor | A command after `|`/`;`/`&&` completes as a path. | Accepted by the frozen §12.2 rule; no change. |
| 4 | minor | Escaped spaces split the completion word. | Accepted conservative behavior; quoted contexts are skipped, not corrupted. |
| 5 | minor | Double-Tab during an async path lookup restarts the query. | Accepted; only very fast repeats, no corruption. |
| 6 | minor | Some Tab/help/syntax paths lacked explicit e2e assertions. | **Added:** descent, empty/whitespace, trailing-space path, quoted/`-`, `../`, English fallback. |
| 7 | process | Ledger still said IN PROGRESS; decisions section missing. | Closed in this evidence and `docs/decisions.md` §106. |

## 13. M9 — Scripting, `saves set --create` and app cheats

Branch `claude/project-thread-hu9azt`, from main `1c4bf48` (runtime 1.20.2). Version: **1.21.0**.
Owner, 2026-12-13: testing a game should not mean playing it to the end. The terminal gets a "hacker
way" (a small script language, and save paths that may be created) and an easy way (cheats an app
declares itself). Both end in the same native write, `LP.appSaves.write`, over a save that exists.
Not full bash: the subset below is all of it, and anything outside it is a syntax error, never a
guess.

### 13.1 Language subset (frozen)

```text
script    := list
list      := sep* and_or (sep+ and_or)* sep*      sep := ";" | NEWLINE (NEWLINE only in a file)
and_or    := command (("&&" | "||") command)*
command   := pipeline | for | if
pipeline  := call ("|" call)*
call      := ASSIGN+                                 (only assignments: set shell variables)
           | WORD (WORD | (">" | ">>") WORD)*
for       := "for" NAME "in" WORD* sep+ "do" list "done"
if        := "if" list "then" list ("elif" list "then" list)* ("else" list)? "fi"
```

- `NAME` is `[A-Za-z_][A-Za-z0-9_]*`. `ASSIGN` is an unquoted `NAME=` followed by any word text
  (`x=1`, `msg="a b"`, `x=`). A call that mixes assignments and a command (`x=1 echo`) is a
  syntax error (`assigncmd`); a later `a=b` argument is an ordinary word.
- Reserved words (`for in do done if then elif else fi`) are reserved only unquoted and only where
  a command starts (`in` right after the `for` name); `echo done` prints `done`, `'if'` is a word.
- `||` runs the next command only when the last code is not 0. `&&`/`||` bind left to right with
  `;` resetting, as before. A `for`/`if` cannot be piped or redirected (`compound`); the calls
  inside it can.
- Expansion happens when a call runs, never in the parser: `$NAME`, `${NAME}`, `$?` (the last
  code), `$#`, `$@`, `$1`…`$9`. Unset is empty. Single quotes and a backslash keep `$` literal;
  double quotes expand without splitting; an unquoted expansion is split on spaces/tabs/newlines,
  and an unquoted expansion that is empty leaves no word. `$@` gives one word per argument unquoted; inside double quotes it is the arguments joined by spaces, one word. A `$`
  that starts none of these stays a `$` (`json get $.x`, `grep a$`). No globbing, no `$(...)`, no
  arithmetic, no `~`.
- Variables live in `session.env` (the `env` command lists them); they last until the terminal
  is entered again, like the rest of the session. `$?` is `session.status`, updated after every
  command, including across lines.
- A redirect target must expand to exactly one word (`term.err.redirectword`, 1).
- `#` starts a comment only in a file read by `source`, at the start of a word. A file may continue
  a line with a trailing `\`, and quotes may span lines there. The prompt itself stays one line.

### 13.2 New commands

| Command | Behaviour |
|---|---|
| `source <file> [args...]`, `. <file>` | Read a VFS text file (`/tmp`, `/notes/<id>.md`, ...) and run it in this shell: variables it sets stay; `$1`… are its args. Code: its last command's. Max 64 KiB of text, nesting depth 8 (`term.err.depth`, 1). |
| `test <expr>`, `[ <expr> ]` | `-z s`, `-n s`, `s`, `s1 = s2`, `s1 != s2`, `n1 -eq/-ne/-lt/-le/-gt/-ge n2` (integers), `-e/-f/-d path` (through the VFS), `! expr`. 0 true, 1 false, 2 bad expression. No `-a`/`-o`. |
| `true`, `false` | 0 and 1. |
| `cheat <app>` | List the app's cheats: `name [arg]  description` in the player's language; none → `term.err.nocheats`, 1. |
| `cheat <app> <name> [value]` | Show the diff the cheat would make and the warning; never writes. |
| `cheat <app> <name> [value] --yes` | Apply it: read the save, apply the ops to a private copy, `LP.appSaves.write(id, kv, {expectedUpdated})`. It does not touch an open `saves edit` (that edit then commits as `stale`). |

Limits for one prompt line, its loops and its sourced files together: 10 000 loop iterations
(`term.err.loop`, 1). Ctrl-C / STOP / the pad still abort everything (130).

`saves set --create <path> <json>` writes a path that does not exist yet: missing objects on the
way are created, an array may only grow by its next index, and a path through a value that is not
an object or array is `term.err.jsonpath`. Without `--create`, `set` still refuses a missing path.
`__proto__`, `prototype` and `constructor` stay refused. It changes only the working copy; `saves
commit --yes` is still the one write.

### 13.3 App cheats (SPEC.md 2.1)

A store app may declare `"cheats"` in its manifest. `tools/check-app.mjs` checks them with
`runtime/cheats.js`; `tools/build-index.mjs` copies them into `registry/index.json`; the store keeps
them with the installed app; the terminal reads them from `/apps/<id>/manifest.json`. They are data,
never code: the runtime applies them, the app never runs. A cheat needs the app's save to exist
(`term.err.cheatnosave`: open the app once) and the app not to be running. `cheat` with no app lists
the installed apps that declare cheats; `--yes` may stand anywhere after `cheat`; a value like `-5`
is a value, not an option.

```json
"cheats": [
  {"id": "unlock-all", "zh": "解锁所有奖品", "en": "Unlock every prize",
   "ops": [{"op": "merge", "path": "save.owned", "value": {"fan": 1, "kite": 1}}]},
  {"id": "tickets", "zh": "票数设为 N", "en": "Set tickets to N",
   "arg": {"type": "int", "min": 0, "max": 99999},
   "ops": [{"op": "set", "path": "save.tix", "value": "$arg"}]}
]
```

- `id` `[a-z0-9-]{1,24}`, unique; `zh` and `en` 1-60 characters, no emoji; 1-32 `ops`; at most 16
  cheats; the whole `cheats` value at most 16 KB of JSON.
- `path` is a save path (`key.sub[0].x`) into the app's save, the object of `PAD.save` keys.
- `op`: `set` (write the value, creating the path), `merge` (shallow-copy an object's keys into the
  object at the path, creating it), `add` (add a number to the number at the path; missing is 0),
  `union` (append the array's items that the array at the path lacks, creating it).
- `arg` (optional): `{"type": "int", "min", "max"}` or `{"type": "choice", "choices": [strings]}`.
  A string value that is exactly `"$arg"`, anywhere inside an op's `value`, becomes the argument
  (an integer for `int`). A cheat without `arg` takes no value.
- Ops apply in order to a private copy; any failure (a path through a non-container, `add` on a
  non-number, `merge` on a non-object, `union` on a non-array) applies nothing (`term.err.cheatfail`).
- Older runtimes ignore the field (it is optional in `lopda/1`).

### 13.4 Built (1.21.0)

- `runtime/cheats.js` (new, loaded by index.html and in SHELL, pure): paths, validation, args, apply.
- `term-lexer.js`: `||`, word parts with their quoting (only when asked: `{parts:true}`), and file mode
  (`{script:true}`: newlines, `#`, `\` continuation). Without options the M2 token shape is unchanged.
- `term-parser.js`: the grammar above; keywords and assignments exist only over word parts, so the
  M2 AST and its tests stand.
- `term-exec.js`: expansion, assignments, `&&`/`||`, `for`, `if`, `session.status`, `ctx.shell.run`
  for `source`, with the loop, depth and size limits.
- `term-commands-shell.js` (new): `source`, `.`, `test`, `[`, `true`, `false`.
- `term-commands-cheat.js` (new): `cheat`. `term-commands-saves.js`: `set --create`.
- store.js keeps a valid `cheats` list with the installed app; the `/apps` provider shows it in the
  manifest; build-index copies it; check-app checks it with cheats.js in a vm.
- Tests: `tests/terminal-scripting.test.mjs` (end to end through the real engine, VFS and providers),
  `tests/cheats.test.mjs`, the lexer, parser and check-app cases.
- Scripts come from `/tmp` (built a line at a time with `echo ... >> /tmp/x.sh`) or from a note
  (`source /notes/<id>.md`; a Markdown `# title` line is a comment).
