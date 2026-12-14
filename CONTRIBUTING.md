# Contributing

There are two ways to contribute, and they have different rules.

## 做一个 app / Make an app in 10 minutes

1. Copy `sdk/template/` (or `sdk/template-game/` or `sdk/template-vn/`) to
   `registry/apps/<id>/`. [把模板复制到 app 文件夹。]
2. Or give [`sdk/PROMPT.md`](sdk/PROMPT.md) to an AI assistant and ask it to
   make an app. [也可以把提示词交给 AI 助手，让它写一个 app。]
3. Try it locally: run `python3 -m http.server 8086` from the repo root, then
   open `http://localhost:8086/sdk/dev.html?app=registry/apps/<id>`.
   You can also try it online at
   [nowheremanx.github.io/lopda/sdk/dev.html](https://nowheremanx.github.io/lopda/sdk/dev.html)
   with `?app=registry/apps/<id>` added to the URL.
   [本地试用：在仓库根目录运行 `python3 -m http.server 8086`，再打开上面的链接。
   线上试用：在 GitHub Pages 开发台链接后加上 `?app=registry/apps/<id>`。]
4. Run `node tools/check-app.mjs registry/apps/<id>`, then
   `node tools/build-index.mjs`, and open a PR using the checklist.
   [检查 app、更新目录，再按投稿清单提 PR。]

Looking for an idea? The [events page](https://nowheremanx.github.io/lopda/events/) has challenge
cards with a starter prompt each; name the card you picked in the PR.
[不知道做什么？活动页有挑战卡，每张带起手 prompt；PR 里写上你选的卡。]

Reviewers use [`docs/REVIEW.md`](docs/REVIEW.md).

## A. Submit an app to the registry

1. Copy `sdk/template/` to `registry/apps/<your-app-id>/`.
   The id is lowercase letters, digits and hyphens, 3 to 32 characters.
2. Write your app in `index.html` (one self-contained file) and fill in
   `manifest.json`. Read `SPEC.md` first. Using an AI to write it is fine;
   `sdk/PROMPT.md` is a ready-made prompt.
3. Test it locally with `sdk/dev.html` (open it from a local web server and
   pick your app).
   Larger apps may keep their code in `src/*.js` and include each file with
   `<script data-src="src/x.js"></script>`; run `node tools/bundle-app.mjs
   registry/apps/<your-app-id>` to copy the files into `index.html`. Reviewers
   read `src/`; the checker fails when `index.html` is out of date.
4. Run the checker and fix every error:

   ```sh
   node tools/check-app.mjs registry/apps/<your-app-id>
   ```

5. Open a pull request. A maintainer reviews it for content and whether it
   works. Security comes from the sandbox, so reviewers do not need to audit
   every line, but obvious abuse is rejected.
   The maintainer may also run an AI pre-review (`/review`, `.github/workflows/ai-review.yml`):
   it reads your diff as text, never runs your code, and only posts advice; a person decides.
6. After merge, `node tools/build-index.mjs` regenerates `registry/index.json`.

Your app keeps its own license (one of the permissive licenses in
`LICENSING.md`). You keep your copyright.

What gets rejected:

- Anything the checker flags (network access, external resources, colors
  outside the palette, oversized files, a non-permissive license).
- Content that is hateful, sexual, harassing, or that imitates a real brand.
- Apps that are a copy of another registry app with a new name.

## B. Change the runtime, tools or docs

- Open an issue first for anything larger than a bug fix.
- Contributions are licensed under the MIT License, like the rest of the project.

- Keep the design rule in mind: a change should remove a decision from the user
  or keep the count the same. Changes that add options need a strong reason.

## CI time

Every CI job should finish its tests in **10 minutes or less** (the time after setup, such as installing
Chromium). When tests grow past that, split the job; do not let one job grow.

- The per-app browser tests (`tests/e2e-*.test.mjs`) run in groups of about equal time:
  `tools/e2e-split.mjs` balances them from `tests/e2e-times.json`, and `tests/ci-budget.test.mjs` fails when a group
  is expected to pass the budget. Then add a group to `e2e-apps` in `.github/workflows/test.yml` (`1/4` ... `4/4`).
- Each group's log ends with `e2e-time <file> <seconds>` lines. After adding or growing a browser test, refresh the
  times from a CI log: `node tools/e2e-split.mjs times <log>`. A new file counts as 20 s until then.
- One file over the budget on its own is split into two files (by language, screen size or part of the app).
- The other jobs follow the same rule: `tests/e2e.test.mjs` runs in four shards (`E2E_SHARD`), and the plain
  `node --test` job in three (`test (k/3)`, `--test-shard`, every third file; a summary job named `test` is the check
  main requires). When a shard passes 10 minutes, add a shard, or make its slowest tests cheaper (a tool that starts
  a process per app is the usual cause: the checker tests call `tools/check-app.mjs` in their own process through
  `checker()` in tests/helpers.mjs, which took one file from 12 minutes to under one).
