# CLAUDE.md

Lo-PDA: a fictional 1986 four-tone handheld, built as a PWA that runs on a phone.
Built-in programs plus a community app store of small sandboxed HTML apps.
Owner: Haowei Wu. Repo: https://github.com/nowheremanx/lopda.
Design history and open questions: `docs/decisions.md`. Read it before changing behaviour.
Design drafts for work not yet merged: `docs/design/` (current: `terminal.md`, the built-in command environment
and its virtual filesystem, with `terminal-progress.md` as its project ledger (M0-M5 and M8 polish merged; 1.20.0, decisions.md section 106; M9 scripting (variables, for, if/test, source), `saves set --create` and app cheats in 1.21.0, section 109, ledger section 13; experimental, its tile shows only with Settings -> About -> 开发者模式, a built-in with `dev:true`);
`home-api.md`, the home tile API;
`cardbox.md`, 卡片盒 / Card Box, flashcards from .apkg decks (built in 1.17.0, decisions.md section 103);
`imported-files.md`, re-importable large files in their own store `LopdaPlatform.imports` and an optional, chunked backup (built in 1.14.0, decisions.md section 100);
`pet-room.md`, the pet's scene objects, spots and slots; `pet-souvenir-state.md`, the souvenir state hook
and its grow / match layers, with cycle deferred; `pet-souvenirs-100.md`, the souvenir catalogue, picking
and origin lines;
`metronome.md`, the Beat Grid metronome app (built as `registry/apps/metronome`);
`ear-drills.md`, 金耳朵 / Gold Ear, ear training: chords, intervals and scale degrees after a cadence (built as `registry/apps/ear-drills`);
`chord-book.md`, the guitar chord dictionary (version 1 built as `registry/apps/chord-book`; later versions: progressions with Tape4 export, naming an arpeggio by ear, tab phrases);
`english-travel.md`, the English travel course app and the shared learning kit `sdk/lo-learn.js`;
`algo-see.md`, 算法看得见 / Seeing Algorithms, the algorithms course (0.1.0 has units 0-7, 27 lessons; units 3-7 built from the brief kept in the doc);
`guitar-strum.md`, the guitar strumming course (0.1.0 is a judging prototype: three lessons, calibration, scored practice);
`tape4-import.md`, MIDI import into Tape4, after 1.0;
`tape4-music.md`, Tape4 songs in apps through `PAD.music.play(tape)`, album files and a built-in player, after 1.0;
`floor-market.md`, 地板夜市 / Night Market: the bigger market, its forum people and the shared people engine `registry/apps/night-market/src/60-people.js`;
`theater.md`, 剧场 / Theater, the built-in Ink story player (step 1 of 5 in 1.21.6: inkjs, tag rules, import checks; decisions.md section 115);
`midlife.md`, 中年修炼手册 / MidLife, a draft store game of middle-aged hobbies in five tiers, built in seven slices, decisions.md section 112).
Store app without a design draft: `registry/apps/kegel-crew`, 劲肛团 / KegelUp, a follow-along pelvic floor class to five original
four-on-the-floor songs on its own Web Audio sequencer, with Coach Lift and an endless office tower (decisions.md section 113).

## Layout

```
runtime/        the PWA: index.html, bootguard.js (loaded first, ES3: if boot.js has not run by DOMContentLoaded, a bilingual "use another browser" page with the first error; decisions.md section 107), core.js (shared LP object: utils, views, sound, home, chin pad), apps/*.js (one file per
                built-in), boot.js (loaded last), strings.js (zh/en text), lopda.css, platform.js (IndexedDB store, file export,
                dumpAll / replaceAll of both databases for the backup, and `imports`: Blobs a re-import gives back, in `lopda-imports`, write-once (`putMany` for several in one transaction), optional in the backup, decisions.md section 100), backup.js (the whole-device backup zip: pack, check and unpack, Blobs a slice at a time, imported files only when switched on; pure functions),
                chip.js (sound chip: MML music, custom sound effects, ambience presets; shared with sdk/dev.html),
                speech.js (the phone's voices for the dictionary's 发音 and PAD.say; shared with sdk/dev.html),
                ai.js (the AI lines: a fixed table of five providers' chat completions (OpenRouter, DeepSeek, Kimi, Qwen, SiliconFlow), streamed with the user's own key, each key sent only to its own provider; decisions.md sections 34 and 61),
                ailines.js (the AI lines' document v:2: several keys like SIM cards, on/off, a default and one line per use, the upgrade from the single key; pure functions),
                sensors.js (tilt, shake, heading and the microphone's level and pitch for apps, the audio session; shared with sdk/dev.html),
                gamepad.js (Bluetooth controllers, remotes and keyboards as the chin pad's keys through LP.setButton; polled while the chin pad
                shows or its Settings page is open, keys only while the pad shows; default keys per kind, press-to-bind on Settings -> 手柄, `data/users/local/gamepad` {v:1, maps, keys, labels}; decisions.md section 78),
                lenses.js (which physical camera lenses a phone has, pure functions), finder.js (the viewfinder's look: luma, the Bayer dither,
                exposure and contrast; shared by the camera, the snap viewfinder, the reader and sdk/dev.html), textsel.js (the text selection shared by the reader and the dictionary entry page), negative.js (the negative PNG and its lpDa chunk, pure functions), exif.js (a single print's APP1 Exif segment, with a GPS IFD when the print has a place, pure functions),
                acoustic.js (the 4-FSK acoustic modem, M2: byte/symbol mapping, preamble, phase-continuous synth and
                known-sequence decode; pure functions), acoustic-rx.js (the incremental receiver: new samples only, 10/20/40 ms
                preambles at once; pure functions), acoustic-link.js (frame version 2: type, session, seq, ack, CRC-16, HELLO with
                port and proto; pure functions), acoustic-session.js (the link's session: symmetric pairing, quiet idle, piggybacked
                acks, retries, fragments, PING, BYE; pure functions, the clock passed in), link.js (`LP.link`: one mic stream for
                the whole link, muting our own bursts, the pairing overlay, `?linkfake` BroadcastChannel transport), geotag.js (a photo's place: picking a fix, the darkroom key's text, AES-GCM seal/open, merging key rings; pure functions),
                develop.js (developing a frame: the stocks' looks, grain, halation, leaks, date stamp; pure functions on RGBA),
                notetext.js (notes: tags, search and snippets, the diary title, the diaries by day, front matter, export names, the rules for app notes; pure functions),
                appsaves.js (an app save document: legacy/new shape, size, schema, damage and newer-format checks, the app snapshot kept after removal; pure functions),
                cheats.js (an app's declared cheats, SPEC.md 2.1: save paths, validation, args and the atomic apply; shared by the store, the Terminal's `cheat` and tools/check-app.mjs; pure functions),
                roster.js (the forum residents' roster, registry/roster.json: what one app may see as PAD.roster, those who said yes to other apps and those who signed up in it, key checked; shared by the store, sdk/dev.html and tools/lo-game-lib.mjs; pure functions, decisions.md section 111),
                homeorder.js (the home screen's order: `data/users/local/home-order` {v:1, order}, a default once, then new built-ins and installs only at the end, decisions.md section 71; pure functions),
                petsim.js (the built-in pet's rules: catch-up, sleep, hunger and joy, growth, the day's outing, souvenir checks; pure functions),
                petstate.js (a souvenir's item state: grow on the shelf, match by night / weather / season / lunar day / grow stage; pure functions),
                petsouv.js (the pet's souvenir catalogue: 16 x 16 grids, set, season and where, ids never reused; pure data),
                petart.js (the pet's species pack "chip": 32 x 32 sprite grids and frame builder, the standard front and side poses, props, icons, souvenirs and the 162 x 120 room painter into a tone buffer; pure functions),
                petplay.js (the pet's play packs: run and climb, deterministic 50 ms ticks over the standard 32 x 32 poses and the 162 x 120 tone buffer; pure functions),
                inflate.js (gzip and deflate-raw decoding for older Safari),
                sqlite-read.js (a read-only SQLite file reader, no SQL), apkg.js (flashcard packages in the .apkg format Anki exports, read a slice at a time; not affiliated with Anki),
                cardtext.js (a card's two faces from its note type's templates, cleaned to plain tags), inktags.js (the theater's Ink tags, speakers and inline text; pure functions), storypack.js (finding and checking an Ink story in an import, its compatibility report; pure functions), cardbox.js (the card box's Leitner schedule and re-import merge by guid; pure functions),
                zip.js (stored zips written, stored and deflated zips read, also from a Blob a slice at a time; pure functions, CRC from negative.js), wav.js (a mono 16-bit WAV writer for the tape machine's export; pure functions),
                stations.js (the tuner's station list: clean names and links, parse M3U / PLS / XSPF / JSON, merge without duplicates, export M3U; pure functions),
                studio-song.js (Tape4's song format, validate, swing scheduling, scale degrees, chords and the chain; pure functions), studio-synth.js (its drum kits and melodic voices), studio-tape.js (its tape colour: lowpass, crush, wow, hiss and crackle), studio-edit.js (the AI/local edit ops, validated atomically), studio-styles.js (style cards, grooves, bass rhythms), studio-tools.js (the AI's local tools: grooves, chords, bass, stops...), studio-theory.js (which chords and notes stay in the key), studio-critic.js (the AI melody's development moves and a critic), studio-prompts.js (each harness step's words), studio-ai.js (JSON extract, the song overview), studio-harness.js (the AI step runner: plan, lay, melodies, listen; the edit loop; retries), midi.js (one tape as a MIDI file),
                qr.js (the runtime's QR helper: text to a module matrix, drawn with putImageData on the share page), lunar.js (lunar calendar + solar term tables, 1900-2100), stardict.js (StarDict reader), wordlist.js (the word list and the entries behind PAD.dict: check/query/entry and one source, shared by apps/dict.js, sdk/dev.html and the tests, SPEC.md 6.7), bookparse.js (TXT/EPUB parser),
                books/ (the reader's two public-domain sample books), samples/ (Card Box's sample deck), sw.js (offline cache),
                fonts/ (DotGothic16, VT323, OFL), vendor/binjgb/ (Game Boy core, MIT), vendor/holiday-cn/ (China days off, MIT),
                vendor/ecdict/ (abridged ECDICT in StarDict format, MIT + WordNet licence),
                vendor/qrcode-generator/ (the share page's QR encoder, MIT), vendor/fzstd/ (zstd decoding for .apkg, MIT), vendor/inkjs/ (the Ink story engine and compiler, unchanged, MIT; loaded only by the theater)
sdk/            MIT. pad-shim.js (PAD bridge; reports an app's real error and stack where Safari masks it as "Script error.", decisions.md section 110), lo-game.js (game framework), LO-GAME.md, lo-3d.js (3D), LO-3D.md, lo-title.js (the shared title screen: the cover picture edge to edge, the menu as words over it; theme dark | light, base fog | short | band | plate | none, menu drum | list), LO-TITLE.md, PROMPT.md, UI.md (app layout rules),
                lo-course.js (the scene-course player on lo-learn: LoCourse.app with a language profile and per-course ext hooks; english-travel runs on it; decisions.md section 92), LO-COURSE.md,
                dev.html (app harness), template/, template-game/, template-vn/ (visual novel),
                examples/ (save-book, sound-board, sensor-desk, blow-candles: working examples kept out of the store, `dev.html?app=sdk/examples/<id>`; decisions.md section 72), fonts/ (lopix12, OFL)
registry/       index.json (generated; its order is the store order inside each category, from order.json, unlisted apps after by id) + apps/<id>/{manifest.json,index.html,src/ (optional sources)}
                + roster.json (the forum residents who signed up on a character page, by hand in join order: each reply as written plus `home` (the app they
                signed up in) and `floor`; one entry a line; an app that reads PAD.roster is bundled again after a change, the bundler adds their letters to its font)
tools/          check-app.mjs (also prints each app's size, warns over 450 KB), build-index.mjs (also stamps each app's released/updated dates from git), bundle-app.mjs (+ lo-game.mjs alias), lo-game-lib.mjs, strip-js.mjs (what the bundler ships: every block
                it fills loses comments and spare whitespace, tokens untouched, licence comments kept; decisions.md section 87), stamp-preview.mjs (Node 20+, no deps); e2e-split.mjs (the per-app browser tests in CI groups of about equal time, from tests/e2e-times.json);
                ai-review.mjs (the AI pre-review behind .github/workflows/ai-review.yml: the owner's `/review` on a PR; diff as text only,
                a fixed local scan with red/yellow levels per area, one chat completion with no tools whose rules are docs/ai-review.md,
                a comment headed by one badge (PASS / CHECK / BLOCK, the stricter of scan and model); OpenCode by OIDC with var OPENCODE_CLIENT_ID, or secret AI_REVIEW_KEY; vars AI_REVIEW_URL / AI_REVIEW_MODEL);
                readme-shots.mjs (the README pictures: docs/images/ in English, --lang=zh into docs/images/zh/ for README.zh.md; needs Playwright) with readme-scene.mjs (the lake the fake camera sees);
                readme-hero-gif.mjs (the README's moving hero: a tour on the handheld's screen in readme-hero.png, from launch-video.mjs's clips; needs ffmpeg);
                souvenir-sheet.mjs (contact sheets of the pet's souvenir catalogue; needs Playwright);
                kana16.mjs (DotGothic16's kana as the 16-dot bitmaps of registry/apps/kana-cards/src/kana16.js, OFL; needs Playwright;
                --app=japanese-travel writes that app's src/ja12.js, the letters lopix12 lacks, squeezed to its 12 dots);
                launch-video.mjs (the first launch film, about 34 s: records the runtime's scenes and cuts them with ffmpeg; needs Playwright and ffmpeg;
                also records the promo films' scenes, the AI ones only with DEEPSEEK_KEY in the environment, with --clock, --audio, --long, --hold and the other flags in its header);
                docs/video/ holds the landing page's two promo films as 720p copies with posters (intro-<lang> and first-app-<lang>,
                both tap to play); the 1080p masters stay out of the repo;
                gen-lunar.py (one-off generator of the lunar table, needs PyEphem); gen-ecdict.mjs (one-off, ECDICT csv ->
                vendor/ecdict/) with stardict-write.mjs (StarDict + dictzip writer, also used by tests); lao-zhang-sim.mjs
                (矿工老张's auto-player: solo haul, target headroom and whole-run difficulty, also used by the tests);
                make-cardbox-sample.py with cardbox-sample-art.mjs (Card Box's sample deck from the english-travel course; needs pip anki as a tool)
tests/          node:test suite (no deps): tools, strings, PAD shim, gamepad, app save documents, sensors, speech, platform store, backup, lo-game, negative, develop, notetext, zip, repo rules, petplay, lao-zhang;
                runtime-shots.mjs (before/after screenshots of the runtime), course-shots.mjs (the same for english-travel's 24 screens at two sizes; run it on every lo-course change), hko-compare.mjs (lunar table vs the HKO tables, manual)
events/         the events page (index.html, linked from the landing page): two ways in (a script on the phone, an app for the store
                with a coding agent), challenge cards and, once an event ends,
                a summary of what people made; all data in events.js ({en, zh} text), pictures in shots/<event>/<app>.png
                from tools/event-shots.mjs (needs Playwright)
gallery/        the app gallery (index.html, ?app=<id> for one app): the best store apps with a cover and a short film each;
                the list, its text and each film's scene in gallery.js, media in media/<id>/ from tools/gallery-shots.mjs (needs
                Playwright and ffmpeg; writes media.js); after them a 掌机自带 / Built in section (LOPDA_GALLERY_BUILTINS in
                gallery.js), media in media/builtin/<id>/ and builtin-icons.js from tools/gallery-builtins.mjs, cut from
                tools/launch-video.mjs's clips
site/           the top bar every page of the website shares (site.js writes it and keeps the page language, site.css)
special/        special projects (index.html lists them): floor-market/ is the character page for 地板夜市, drawing with
                registry/apps/night-market/src/60-people.js and checking text against sdk/fonts/lopix12.json
index.html      the landing page at the site root (English markup, Chinese table in its script; no third-party requests); the handheld is runtime/
SPEC.md         app spec lopda/1 (MIT)
README.md (English, the homepage) README.zh.md (Chinese) LICENSE NOTICE LICENSING.md CONTRIBUTING.md
```

## Stack

- Plain HTML/CSS/JS. No npm dependencies, no framework. The runtime has no build step; an app may
  keep its source in `src/` and use `tools/bundle-app.mjs` to fill it into its single `index.html`.
- Runtime JS is ES5-style (`var`, `function`, one IIFE per file, no ES modules, no build step). No regex literal with the u or s flag, lookbehind or named groups: old Android engines reject the whole file; build it with `new RegExp` in a try with a fallback (`reOr`, decisions.md section 107). index.html loads
  core.js, then apps/*.js, then boot.js. Files talk only through `window.LP`. Tools are Node ESM.
- Storage: IndexedDB through `platform.js`, a small document store (`doc(path)`, `collection(path)`;
  doc paths have an even number of segments, base `data/users/local`), and `files` (get/put/del of Blobs and typed arrays,
  its own database `lopda-files`) for large binary data, and `imports` (database `lopda-imports`) for what a re-import gives back exactly
  (imported dictionaries; later deck media): Blobs only, written once, out of the backup unless the player switches it on, only ever
  added by a restore. Never put the player's own work there (decisions.md section 100).
- Built-ins, one file each in runtime/apps/: notes (记事本 2.0: the list opens on 今天, today's diary with 那年今日; other notes open to read (no keyboard) until a tap or A; search, tags read
  from `#words` with the 日记 and 摘抄 groups (and 来自 app once an app has written, PAD.notes.append), pins, a trash kept 30 days, 发送到… and a zip of .md files out and in through notetext.js
  and zip.js; `LP.notes.append(title, text, sep)` for other programs, which records `src`; `LP.notes.diaryDays`, `diariesOn` and
  `openDiary(day, onBack)` for the calendar, over an index of diaries by day (notetext.js `diaryIndex`, dropped when the notes change,
  never stored); docs `notes/<id>` {body, updated, created?, pinned?, day?, src?, deleted?}; decisions.md section 20),
  calendar (万年历; lunar.js, holiday-cn, the one built-in that may reach another site, decisions.md section 14; a folded corner
  on days with a diary and a read-only 日记 block on the day sheet, START opens or backfills that day's diary in notes, only through
  those three functions, section 21; `LP.calendar.upcoming(days)` -> bare `{in}` and `LP.calendar.open(day)` for the pet, no name
  or note, section 37), dict (词典; stardict.js, built-in ECDICT, imported StarDict books in
  `LopdaPlatform.imports` (moved there from files on start; a book whose text is missing says 要重新导入 and the same files fill it in again), `LP.dict.lookup(word)` for other programs, decisions.md section 15; its entry page selects text through textsel.js and looks words up level by level, section 18; A on an entry says the headword with the phone's English voice), reader (阅读器; bookparse.js, books, their dithered pictures and imported fonts in
  `LopdaPlatform.files`, layouts and an e-ink full refresh, long-press or SELECT selection that looks up through `LP.dict` and quotes (underline + `LP.notes.append`),
  decisions.md sections 16-17; `LP.reader.current()` -> `{id, pct, opened}` and `open(id)` for the pet, never a title or text,
  section 37), camera (viewfinder, film stocks, a colour latent image per frame in `LopdaPlatform.files`, SELECT cycles the
  physical lenses found by lenses.js; the menu's 地点 switch (`data/users/local/camera` {rolls, place}, on by default since 1.8.2, decisions.md section 83) follows the position only while the viewfinder runs and seals each shot's place as `geo` with the darkroom key, decisions.md section 40; shares its film helpers as `LP.film`, its dither in finder.js), snap (apps/snap.js: the viewfinder an app opens with
  `PAD.camera.snap` over the running app, `LP.snap`; keeps nothing; decisions.md section 28), darkroom (冲洗店: the film box of unloaded rolls,
  negative export and import through negative.js, developing through develop.js (once per roll, `dev` {v, seed, at} in the roll; pictures are
  never stored, every look and print develops them again), the colour viewer, single / all singles / contact sheet / film strip prints (only the single print, and each picture of all singles, opens a frame's `geo` and writes GPS into its EXIF; 抹掉地点 erases a roll's places); decisions.md sections 19 and 40), studio (四轨机 / Tape4: the four-track tape machine; drum, bass, chord, melody, song and mixer screens, 64 patterns (A-P, then A1-P3; renameable) and a 96-slot chain with a length/duplicate readout, the tape colour and swing, a folder-based tape library with a Demo folder (only 夜色 / neo-soul since 1.0.2, decisions.md section 53), a Demo-copies folder and per-row delete that stays in the library, undo and versions, real-time recording (REC, quantised to 16ths), a workspace zip, a five-page guide, WAV export through wav.js, and an AI co-editor over studio-edit.js/studio-ai.js; tapes in `data/users/local/studio/items` with a `folder` field, versions in `.../versions/<id>`, docs/design/studio.md sections 11-12.17), cart (GB; a speed knob 0.5x-1.5x in tenths under the screen, pitch follows, back to 1.0x on every start, decisions.md section 70), radio (电波台: 连线 / 说明 / 仪表 over `LP.link`; a log of text (≤ 60 characters) and 16 x 16 four-tone pictures,
  the last 30 in `data/users/local/radio` {log, txMode?}; the meter shows the four tones' dB and the noise floor, the M2
  known-sequence test and the 发送时关麦 switch (`LP.link.setTxMode`); decisions.md section 46), tuner (收音机 / Tuner: internet radio on a dial, decisions.md section 69; saved stations sit on the dial like frequencies, LEFT / RIGHT or a finger tune, hiss between stations;
  one `<audio>` element of the runtime page, so it plays on after HOME, locked or in other apps, with Media Session controls; `LP.holdPlayback(on)` keeps
  the audio session at "playback" meanwhile; it stops when another program calls `LP.claimAudio(who)` (Tape4's transport, an app's music or ambience
  through chip.js `o.claim`, the cartridge, the session going to "play-and-record") and on the SELECT sleep timer; my stations, edit, add a link,
  import / export .m3u through runtime/stations.js, Find over radio-browser.info; six stations seeded once; doc `data/users/local/tuner`
  {v:1, stations, last?, seeded}; never route a stream into Web Audio (no CORS: silence)), pet (宠物 / Pet: the built-in pet, petsim.js rules and petart.js art on one hardware screen (a 162 x 120 room at 2 css px, 32 x 32 sprites, five icons and a START menu, two-frame actions); it hatches in ~8 s, is named once at birth (fixed for life), sleeps lying in its bed at night and walks back to the rug in the morning, never dies and lives from boot, silent outside its screen (background catch-up, the day's date flag or word card, a room that shows what it saw (decisions.md section 63), the outing and one AI souvenir a day with a silent built-in fallback); souvenirs go on the room's one shelf, not into notes; a souvenir may keep a declarative item state (the seed grows only while on the shelf; the vane / snow globe / moon dial follow weather, season and lunar day) through petstate.js, docs `pet` and `pet/souvenirs/<id>` with `state` / `grownMs` / `plantedAt`, decisions.md sections 37 and 44), store (app store: categories from the manifest's `category` (missing goes to Other), category filters, search over names and descriptions in both languages, permission icons on each entry, a 新 / NEW badge for seven days from the index's `released` (first manifest commit) and 更新 / UPDATED from `updated` when the version changed (both stamped by build-index from git), a freshly installed or updated tile scrolled into view when HOME returns, one confirmation before installing an app that asks for capabilities (decisions.md section 42), single and "update all" installs, preinstalled apps, sandboxed runner, file dialog), scripts (local HTML/JS programs: copy an AI prompt, paste, run in the sandbox; every script has its own storage document; 改一改 sends the current code and one ask down the AI line, the answer replaces it only after the old code is safe as a version in `scripts/versions/<id>` (10 at most, 1,000,000 characters; each labelled with what made it, the one in use highlighted in 选项 → 版本; switching adds no row), the ask draft lives in `scripts/asks/<id>`, decisions.md section 60), cardbox (卡片盒 / Card Box: flashcards in a five-compartment Leitner box from imported .apkg decks; never named after Anki, a trademark; notes in `files` `cardbox/<id>/<gen>/`, media in `imports` `cardbox/<id>/m/`, progress in docs `cardbox/boxes/<id>/progress/`, the box document written last, re-imports matched by guid; an empty shelf offers the sample deck `runtime/samples/cardbox-sample.apkg` (tools/make-cardbox-sample.py from the english-travel course, fixed guids, section 105); a long press or ▲▼ selects a word on a card through textsel.js and A looks it up in `LP.dict`, section 104; docs/design/cardbox.md, decisions.md section 103), settings (also 备份 / 恢复: the whole
  device as one `lopda-backup-YYYYMMDD.zip` through backup.js, every check before a restore replaces everything, the old data
  written back if a write fails; `data/users/local/backup-meta` {last}; decisions.md section 24; app saves are listed and
  cleared on their own page (decisions.md section 43); the main page is a short menu,
  the permissions list, backup, the controller page (手柄: gamepad.js, decisions.md section 78), the darkroom key (暗房钥匙: `data/users/local/darkroom-key`, `LP.darkroomKey` for built-ins only, never through PAD; keys are only ever added, in the backup and kept on restore; decisions.md section 40), the share page (a QR code drawn on the device) and About have pages of their own; decisions.md section 39).
  Paint and the calculator are community apps (`registry/apps/paint`, `calculator`), installed on first start
  (`PREINSTALL` in store.js; their files are in sw.js SHELL). The LCD fonts ship in runtime/fonts/ (OFL). Each registers with
  `LP.builtin({id, label, icon, view, open, ...hooks})`; the home screen draws them in the stored order of
  homeorder.js (a default once, later ones at the end; decisions.md section 71). Hooks are listed at the top of core.js. `LP.keepAwake(on)` holds the screen wake lock
  (the reader's book page, a game, the viewfinder, a running app; decisions.md section 3).

## Run and test

```sh
python3 -m http.server 8086            # from the repo root; the runtime loads ../sdk and ../registry
# http://localhost:8086/runtime/       the handheld   (add ?debug for window.LOPDA_DEBUG)
# http://localhost:8086/sdk/dev.html?app=registry/apps/<id>   one app with buttons and a log
node tools/check-app.mjs registry/apps/*     # must pass
node tools/bundle-app.mjs registry/apps/<id>  # fill src/, lo-3d, lo-game + font blocks (after any src/ or text change)
node tools/build-index.mjs                   # after changing any registry app
node --test                                  # the test suite; must pass
```

- `node --test` runs `tests/*.test.mjs` with no dependencies. Browser scripts (strings.js, platform.js,
  pad-shim.js, lo-game.js) run in `node:vm` with small fakes (platform.test.mjs has an in-memory
  IndexedDB). It also guards repo rules: index.json in sync, RUNTIME_VERSION = sw.js VERSION,
  zh/en keys complete, lo-game hash released, SHELL files exist, every runtime/*.js is loaded by index.html and listed in SHELL (add new files to both).
- PR previews (`.github/workflows/pages.yml`, `pr/<n>/`) run `tools/stamp-preview.mjs`, which stamps RUNTIME_VERSION and the sw.js
  VERSION in the published copy as `<x>+<sha7>` of the PR head, so every push refreshes the phone's cache; the preview comment
  shows that version (compare it with Settings). Never commit stamped files; pushes to main are not stamped.
  `tests/stamp-preview.test.mjs` covers it.
- `tests/app-vm.mjs` runs a bundled app in Node with a fake DOM and a manual clock. `tests/frame-hashes.mjs`
  uses it to prove a change leaves every frame identical (VecDream, and zhenyao-tower's scripted scenes in
  `tests/zhenyao-play.js`); `tests/zhenyao-budget.test.mjs` checks the per-frame triangle and light budget
  (decisions.md 12.2); `tests/zhenyao-perf.mjs` measures frame times in Chromium.
- `tests/runtime-shots.mjs` proves a runtime change leaves the screen alone: `capture <repoRoot> <outDir>` drives every built-in
  in Chromium (fixed clock, seeded random, a generated fake camera) and saves screenshots plus the film/cut downloads;
  `compare <dirA> <dirB>` checks them pixel by pixel. Capture a worktree of main and your tree, then compare.
- `tests/e2e.test.mjs` boots the runtime and every registry app in headless Chromium; it skips unless
  Playwright is installed (`npm i --no-save playwright && npx playwright install chromium`).
  CI runs it in four shards, the per-app `tests/e2e-*.test.mjs` in time-balanced groups (`e2e (apps k/n)`, `tools/e2e-split.mjs`
  from `tests/e2e-times.json`) and `tests/studio-e2e.test.mjs` in `e2e (studio)`.
- CI runs `node --test` in three shards (`test (k/3)`, `--test-shard`) under a summary job named `test`.
- CI time budget: every job's tests finish in 10 minutes or less; when tests grow past that, split the job (add an `e2e-apps`
  group, shard, or split the file) instead of letting it grow. `tests/ci-budget.test.mjs` checks the app groups; CONTRIBUTING.md
  "CI time" has the steps.
- Browser tests start Chromium with `launchChromium(pw, options)` from `tests/helpers.mjs`, never `pw.chromium.launch`
  (tests/repo.test.mjs checks): it adds `--mute-audio --disable-audio-output` and stands in for `speechSynthesis.speak`
  (the system voice ignores both flags), so a run on a laptop is silent. A test's own speechSynthesis stub still sees every call.
- Deeper UI checks (camera, cartridge) have been Playwright scripts against
  Chromium (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` for the camera;
  `--disable-site-isolation-trials` or screenshots of sandboxed iframes come out blank), plus
  manual checks on an iPhone. iPhone Safari is the target that matters.
- Live camera, offline cache and the share sheet need HTTPS (or localhost).
- In e2e tests, tap inline text (a word, an underline) at the middle of one of its `getClientRects()`, never at the middle
  of its `boundingBox()`: text that wraps has a box whose middle falls between lines, and where lines break depends on the
  fonts of the machine running the test (a reader test passed in CI and failed elsewhere for exactly this reason).

## App spec (summary; SPEC.md is the source of truth)

- An app is one self-contained `index.html` (≤ 512 KB) plus `manifest.json`. Spec `lopda/1`, frozen as 1.0 with runtime 1.0.0
  (decisions.md section 51; `lopda/0` still accepted). Optional `"buttons": true` shows the chin pad.
- Runs in `<iframe sandbox="allow-scripts">` with CSP `default-src 'none'; script-src 'unsafe-inline';
  style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'`.
  No network, no eval, no storage APIs, no alert/confirm/prompt, no emoji.
- Four tones only: ink `#1f2a14`, dark `#4a5a32`, mid `#7d8a58`, paper `#a3ad7e`.
- Manifest `"permissions"`: any of `"files"` (`PAD.exportFile` / `PAD.importFile`, each call confirmed by the runtime's
  own dialog, one file ≤ 2 MB; registry/apps/paint is the example), `"motion"` and `"mic"` (runtime 0.24.0+, SPEC.md 6.4:
  `PAD.motion` {start, stop, zero} with `PAD.on("tilt" | "shake")` (tilt `flat` is the absolute tilt from lying flat,
  runtime 0.35.0+), `PAD.mic` {start, stop} with `PAD.on("sound")`; coarse
  readings only, the runtime's dialog on an app's first start(), allowed apps listed in Settings, keys must also work;
  the mic sets `navigator.audioSession.type` to "play-and-record" and every way out sets "ambient" back; decisions.md section 23),
  `"notes"` (runtime 0.26.0+, SPEC.md 6.5: `PAD.notes.append(title, text)` -> "saved" | "denied", the runtime's dialog on every
  call, only into a note the app made itself, src `app:<id>`, title ≤ 64 characters, text ≤ 4 KB; decisions.md section 25),
  `"camera"` (runtime 0.28.0+, SPEC.md 6.6: `PAD.camera.snap({size})` -> {w, h, px} | null, px a Uint8Array of tone indices 0-3,
  "small" 128×112 or "large" 256×224; the runtime's dialog on an app's first snap (granted with the sensors, Settings → 传感器与权限),
  then its own viewfinder for every shot, the player presses the shutter; the runtime keeps nothing; decisions.md section 28),
  `"wordbook"` (runtime 0.36.0+, SPEC.md 6.7: `PAD.dict.inBook(words)` -> boolean[] | null and `PAD.dict.addWord` /
  `removeWord(word)` -> "saved" | "denied" | "full" | null, over the player's own word book, the same one the dictionary and
  the reader use; the runtime's dialog on the first add or remove, one grant per app, listed with the sensors in Settings;
  reading needs the grant too; decisions.md section 35).
- `"link"` (runtime 0.58.0+, SPEC.md 6.8, experimental and not frozen with lopda/1: check `PAD.link` exists): `PAD.link.open({proto})` ->
  "open" | "cancelled" | "denied" | "none" | "busy" (the runtime's pairing screen; both handhelds press, no master),
  `send(data)` (a string or Uint8Array ≤ 200 bytes) -> "sent" | "lost" | "closed" | "busy" | "big", `close()`, `state`,
  `initiator`, `PAD.on("link", fn)` with {type:"message", data} | {type:"close", reason}; one link at a time, `PAD.mic` gives
  "none" meanwhile; the runtime's dialog on the first open, listed in Settings; registry/apps/gomoku is the example;
  decisions.md section 46.
- `PAD.on("back", fn)` and `PAD.guard(text | null)` (runtime 1.9.0+, SPEC.md 6.10, decisions.md section 90): the runtime's ◂ is the
  app's back key while it listens; while guarded, HOME (and a ◂ the app does not take) leaves only when held 0.6 s
  (core.js holdToLeave). `LoLearn.leave` (lo-learn 0.4.0) wires both for learning apps.
- `"cheats"` (runtime 1.21.0+, SPEC.md 2.1, optional): named changes to the app's own save (`set` / `merge` / `add` / `union` ops, an optional int or choice arg) that the Terminal's `cheat <app> <name> [value] --yes` applies; data, never code; checked by runtime/cheats.js.
- `PAD.roster` (runtime 1.21.3+, SPEC.md 6.11, experimental, no permission): a frozen array of forum residents' replies
  `{v, id, look, lines, npc?, k}` in join order, from `registry/roster.json`: everyone who signed up in this app and anyone who said
  yes to other apps (`npc: true`, inside the key); undefined on older runtimes. App-only data about a person stays in the app by id
  (the Night Market's stalls in `NM.EXTRA`). decisions.md section 111.
- `PAD.say(text, {lang})` (runtime 0.26.0+, no permission, SPEC.md 6.5): the phone's voice through `runtime/speech.js` (shared with
  the dictionary's 发音), follows the volume, ≤ 200 characters, once a second, stops on HOME or a hidden page.
- `PAD.dict` (runtime 0.36.0+, no permission, SPEC.md 6.7): `PAD.dict.words({len, pattern, letters, level, max, offset})` ->
  `{words, more}` | null and `PAD.dict.lookup(word)` -> `{word, form?, zh, en}` | null, over the built-in ECDICT only
  (`runtime/wordlist.js`; imported books are not visible, and the ECDICT off switch does not apply),
  words in commonness order, ≤ 10 calls a second together, a bad query rejects, an unreadable dictionary is null;
  version "ecdict-1", frozen with lopda/1. With `"permissions": ["wordbook"]`, `PAD.dict.inBook(words)` -> boolean[] | null
  and `PAD.dict.addWord` / `removeWord(word)` -> "saved" | "denied" | "full" | null use the player's word book (headwords
  only, 2000 at most, shared with the dictionary and the reader; the runtime's dialog on the first add or remove, one grant
  per app, reading needs it too; Settings revokes it).
- PAD API: `PAD.load/save/remove` (256 KB per app), `PAD.exit`, `PAD.TONES`, `PAD.spec`,
  `PAD.on("press"|"release", fn)`, `PAD.off`, `PAD.isDown`, `PAD.sfx(name)`,
  `PAD.lang` ("zh" | "en", undefined on runtimes before 0.4.0). Manifest may add `i18n.{zh,en}.{name,description}`.
- Buttons: `up down left right a b start select`. Keyboard: arrows, X=A, Z=B, Enter=START, Shift=SELECT.
- Sounds: `tap tick move ok err hit miss coin win lose`. Max 20 per second per app (named and custom together).
- Music and custom sounds (runtime 0.11.0+, `runtime/chip.js`, SPEC.md 6.3): `PAD.music.play(song, {loop})` / `stop()`,
  song = `{bpm, p1, p2, tri, noise}` in MML (≤ 8 KB); `PAD.sfx({wave, duty, from, to, ms, attack, decay, vol})`.
  `PAD.music` is undefined on older runtimes. The named sounds live in chip.js too (since 0.13.1; softened in 1.8.3, decisions.md section 84), so dev.html plays them.
  `PAD.sfx({... vibrato: {depth, rate}})` and `PAD.ambience(name, level)` / `PAD.ambience(null)` (runtime 0.13.0+): presets
  `rain waves waterfall wind fire stream`, level 0-1, one at a time under the music, about 1 s fades; music and ambience
  calls are each limited to 4 a second.
- Games may use `sdk/lo-game.js`: the app keeps an empty `<script data-lo-game="1.5.0">` block and
  `tools/bundle-app.mjs` fills it, plus a `data-lo-font` block with only the glyphs the app uses.
  The checker accepts only unmodified released copies (`sdk/lo-game.versions.json`: each version as written, "1.5.0", and
  stripped, "1.5.0 min"; the tool ships the stripped one). When you change lo-game.js: bump its VERSION, add both hashes
  from `node tools/bundle-app.mjs --hash` to versions.json, re-run the tool on apps.
- `data-lo-3d` (`sdk/lo-3d.js`, `sdk/LO-3D.md`, `sdk/lo-3d.versions.json`) and `data-lo-title` (`sdk/lo-title.js`, `sdk/LO-TITLE.md`,
  `sdk/lo-title.versions.json`; the font block follows it too) follow the same rules as lo-game.
  An app may keep sources in `src/` and include them with `<script data-src="src/x.js"></script>`;
  the checker requires index.html to match src/ (run bundle-app.mjs).

## License rules (do not break)

- The whole repo is MIT (Copyright (c) 2026 Haowei Wu). Earlier versions were PolyForm
  Noncommercial; the owner relicensed them as MIT too.
- The name "Lo-PDA" and its icons are not licensed: forks published for others need their own name.
- Registry apps: only `MIT 0BSD BSD-2-Clause BSD-3-Clause ISC Apache-2.0 CC0-1.0 Unlicense`.
- Third-party code or assets: permissive/OFL only, licence file kept next to them, listed in
  LICENSING.md and NOTICE. No GPL code (it would make the project GPL). No game ROMs anywhere.
- Never use other people's IP (names, characters, sprites, story) in apps, including "ports" of
  old games: make original homages.
- Music and sound effects must be original, or public domain (classical, folk) with the source named next to
  the score. No transcriptions, including old game music, however short. The platform supports formats; what users
  bring is up to them, but nothing the platform ships or the store lists may carry music it may not share.

## Code style and conventions

- Keep files dependency-free and readable; comment why, not what. UI text is short Chinese and English:
  every runtime string lives in `runtime/strings.js` (`tr(key, vars)` in the runtime scripts); add both languages.
  Only zh and en (see docs/decisions.md section 11).
- App screens (registry apps, test apps too) follow `sdk/UI.md`: one scrolling main area, 44 px targets, ink text on paper,
  no chin pad unless the app needs it. Design for 331×359, the smallest screen. Tools and anything with free text are
  HTML screens; a game's or story's screens (title, play, pause, results) are one canvas over the whole stage, in Safari
  too: lo-game's `fill: true` with scenery bands, or a drawn frame round a whole-pixel world, and the fog title of
  lo-title (UI.md sections 11 and 13, decisions.md section 79; lost-deck and zhenyao-tower are the examples).
- Every text input styles its placeholder too: `::placeholder{color:var(--ink-2)}` in the runtime, `#4a5a32` in an
  app. The browser's default light gray reads as a washed-out white box on the green LCD (owner, 2026-10-25).
- Every pixel the user sees on the LCD is one of the four tones. One exception (owner, 2026-10-15): the darkroom's photo
  viewer shows the developed picture in colour, "the print laid on the glass"; the rest of the darkroom, its menus and the
  develop animation stay four-tone (decisions.md section 19). Output images (prints, strips, contact sheets) are in colour.
  No emoji anywhere (the runtime strips them in apps).
- Write pixels with `putImageData` into ImageData. Do not `drawImage` a canvas onto another canvas
  after `putImageData`: Safari swaps red and blue on that path.
- On touch, `pointerdown` does not grant user activation. Anything that opens the share sheet
  or the system camera must run on release (`pointerup`) or from a real click.
- Views must fit one screen without scrolling when they are "hardware" (camera, cartridge).
- Bump `RUNTIME_VERSION` in core.js and `VERSION` in sw.js together on every runtime change;
  Settings → 检查更新 compares them.
- Buttons in built-ins: A confirms, B goes back or cancels, on every screen, menu, list and dialog. START is the
  screen's extra action (dictionary: add to the word book; calendar: go to a date; a text selection: the 摘抄 / 复制 menu), SELECT is free. Leaving a program is the
  HOME key's job. Games are different: during play an app maps A and B as it likes (SPEC.md section 4, decisions.md 3).
- Design rule: a change should remove a decision from the user, or at least not add one.
  Prefer realism (how the real device or film behaves) over convenience.
- Commits: end messages with the Co-Authored-By line the session asks for. Never push to `main`: work on a branch,
  the owner merges PRs. Cloud sessions push their own branch and open a PR; local sessions commit and leave pushing to the owner.
- Accounts: never create anything on the owner's accounts outside this repo's branches and PRs (no gists, repositories,
  issues or comments elsewhere) and never upload files to third-party hosts. If something can't be attached
  (screenshots, GIFs), say so in the PR description and keep the files out of the repo.
