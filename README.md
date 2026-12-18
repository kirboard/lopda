# Lo-PDA

A four-tone handheld from a 1986 that never was. It lives in your phone's browser.

**[中文介绍 / 中文截图 →](README.zh.md)**

**Try it:** https://nowheremanx.github.io/lopda/ — open it on a phone and "Add to Home Screen". On a computer, the arrow keys, X and Z are the D-pad, A and B.

**Gallery:** [the best store apps, a cover and a short film each](https://nowheremanx.github.io/lopda/gallery/)

![Lo-PDA on its home screen, playing a short tour (the home screen, Fake Yu, Tape4, a roll developed in colour, the pet), beside the title screens of eight store apps: LostDeck, Fake Yu, Kana, Oracle, Mole Bop, Tune Up, Pagoda and DailyBox](docs/images/readme-hero.gif)

- **Open a link, add it to the home screen, done.** No install, no account, no ads, no tracking. It works offline and
  keeps everything on the phone.
- **A handheld's worth of programs.** 32 small store apps (games, language courses, music tools, a short story) and the
  built-ins: a four-track tape machine, a diary, a calendar, a dictionary, a book reader, flashcards, a pet, internet radio,
  a film camera and a darkroom. Pair a Bluetooth controller and its buttons become the handheld's.
- **An app is one HTML file.** Up to 512 KB, sandboxed with no network, talking to the handheld through a small `PAD`
  object. The spec is frozen at 1.0, the docs are written so a coding agent can follow them, and on the phone itself
  Scripts lets your own AI write a program from one sentence.

Lo-PDA is a Progressive Web App styled as a fictional 1986 handheld: a green LCD with four tones, a D-pad, A and B,
SELECT and START, and a HOME key. Constraints are part of the charm: four tones and nothing else, rolls of film with no
preview, chip music, saves of 256 KB. Every change to it should take a decision away from you, not add one.

## What's inside

![Six built-ins: Notes on today's diary, the calendar, a dictionary entry, a page of Alice in Wonderland, the pet in its room, and Tape4's melody grid](docs/images/readme-builtins.png)

| Built-in | 内置 | What it does |
|---|---|---|
| Notes | 记事本 | Opens on today's diary, with "on this day" from earlier years. Tags from `#words`, search, pins, a trash kept 30 days, a zip of Markdown files out and back in. |
| Calendar | 万年历 | 1900–2100. In English it shows US holidays, worked out offline, with the federal days off marked; in Chinese, the lunar calendar, solar terms, China's public holidays and days off. Your own anniversaries; days with a diary get a folded corner. |
| Dictionary | 词典 | English–Chinese, built in and offline (abridged ECDICT). Import StarDict dictionaries; a word book for review; A says the word aloud. |
| Card Box | 卡片盒 | Flashcards in a five-compartment Leitner box. Import .apkg decks; pictures in four tones, sounds on the card; two answers, Forgot and Knew it, at most 20 new cards a day. Hold a word on a card to look it up. An empty shelf offers a sample deck; the same [sample .apkg](https://nowheremanx.github.io/lopda/runtime/samples/cardbox-sample.apkg) is here to try importing. |
| Reader | 阅读器 | TXT and EPUB books, your own fonts, an e-ink style full refresh. Select text to look it up or quote it into Notes. Two public-domain books included. |
| Pet | 宠物 | A small creature that hatches once, gets a name for life and lives in a room on the screen. It eats, plays, sleeps at night, grows up, and some days comes home with a souvenir for its shelf. It never dies. |
| Tape4 | 四轨机 | A four-track tape machine: drums, bass, chords and melody, 64 patterns chained into a song, swing and tape colour, a mixer, a tape library with a demo tune, WAV export. |
| Camera | 点阵相机 | Live dithered viewfinder, rolls of film, seven stocks, every lens on the phone. |
| Darkroom | 冲洗店 | The film box: develop, view in colour, print, export and import negatives. |
| Cartridge | 卡带机 | Plays black-and-white Game Boy files you supply. Bring your own ROMs; no games are included. Saves can be exported and imported. |
| Tuner | 收音机 | Internet radio on a dial: turn it with LEFT / RIGHT or a finger, hiss between stations. Keeps playing when you leave it or lock the phone, with lock-screen controls and a sleep timer. Find stations in the radio-browser.info directory, add a link, import and export .m3u. Six stations to start. |
| Radio | 电波台 | Experimental. Two handhelds talk over sound, like a 1986 modem: both press Link, then send short text and 16 × 16 pictures. Slow on purpose. |
| Terminal | 终端 | Experimental, in Developer Mode. |
| Store | 应用商店 | Install, update and run community apps, by category, with search. |
| Scripts | 脚本 | Your own small HTML/JS programs: one line to an AI line and it writes the program (or copy the prompt into any AI chat and paste the code back), then run it in the sandbox. Revise changes it with one more sentence; the old code is kept first, ten versions per script. |
| Settings | 设置 | Sound, volume, language (中文 / English), app permissions and saves, whole-device backup and restore (imported files are optional), AI lines, controller keys, updates. |

**Controllers.** A Bluetooth controller (Joy-Con, Pro Controller, Xbox, PlayStation), a page turner or a keyboard paired to the phone presses the same keys as the chin buttons, in the built-ins and in store games that use the chin buttons: play with real buttons, or turn the reader's pages with a remote from across the room. Settings → Controller lets you choose which button is which.

## The app store

![Four store apps in use: a fight in LostDeck, kana pairs matched in Kana, Tune Up on an in-tune low E, and the day's almanac in Oracle](docs/images/readme-apps.png)

Thirty-two apps today, all open source and made for Lo-PDA. Names below match the store:

| Kind | Apps |
|---|---|
| Tools | Calc (business calculator), Paint (four-tone pixel canvas), Tune Up (instrument tuner), Oracle (almanac, fortune slip and compass), VecDream (hand-made 3D renderer) |
| Games | NightMkt (a night market: stalls, a train, a backyard, fireworks), MidLife (a middle-age hobby simulator), GOLD DIG (hook-and-haul mine), LostDeck (first-person maze shooter), Mole Bop, Pagoda (3D prologue), Foothill (mountain diner), Fake Yu (rhythm story), Paper (tower climb), Cogfall (clocktower tower defense), Sisyphus, DailyBox, Klotski, SnapTile (photo puzzle), Gomoku, Crossing (word crossword), Marble (tilt maze) |
| Learning | Kana (hiragana and katakana), EN Trip (English), CN Trip (Chinese), JP Trip (Japanese, trial 0.1.0), FR Trip (French, trial 0.1.0), Strum (guitar lessons), Algo See (algorithms and data structures) |
| Music | Chords (guitar chord dictionary), BeatGrid (metronome) |
| Reading | Rain Stn (short visual novel) |

The [gallery](https://nowheremanx.github.io/lopda/gallery/) shows the best of them with a cover and a short film each, and opens one on your phone with a tap.

Preinstalled apps are ordinary store apps: remove them and they stay removed; the store has them again.

## Shot on Lo-PDA

The camera behaves like a film camera. You load a roll of 8, 12 or 16 frames in one of seven film stocks
(Portrait 400, Sunny 200, Verde 400, Pastel 400, Tungsten 800T, Noir 400, Expired). The viewfinder is a live
four-tone dither and there is no preview: you don't see what you shot until the roll is developed. A finished
roll goes into the darkroom's film box.

In the darkroom each roll is developed once, in colour, with the stock's look, grain, halation, the odd light leak
and a date stamp in the corner. The photo viewer is the only place where the LCD shows colour, like a print laid
on the glass. Prints leave the handheld as a single print, a contact sheet or a film strip; a roll can also leave
as a four-tone negative PNG that carries the colour originals inside, and come back in later.

The seven stocks on one photo, same roll and same development, only the stock changes (the first is the original):

![One autumn valley with a lake, eight times: the original, then Portrait, Sunny, Verde, Pastel, Tungsten, Noir and Expired](docs/images/stocks/sheet.jpg)

## Make an app

An app is one HTML file of up to 512 KB and a `manifest.json`. It runs in a sandboxed iframe with no network
and no storage of its own, and talks to the handheld through a small `PAD` object:

| | What an app can use |
|---|---|
| Always | The buttons, 256 KB of saved data, named sounds, chip music in MML, custom sound effects, ambience (rain, waves, fire…), the language, `PAD.say` to speak a line, `PAD.dict` (words and meanings from the built-in English dictionary) |
| With a permission | `files` (export and import one file), `motion` (tilt and shake), `mic` (loudness and pitch, never the recording), `notes` (write into Notes), `camera` (one four-tone photo through the handheld's own viewfinder), `wordbook` (the player's own word book), and the experimental `link` (messages to the same app on another handheld, over sound; Gomoku's match is the example) |

Every permission is asked by the handheld itself, not by the app, and the player can say no; apps must still work
with the keys. The full rules are in [`SPEC.md`](SPEC.md) (spec `lopda/1`, frozen as 1.0: everything in it except `link` will
not change in a way that breaks an app); the screen layout rules are in
[`sdk/UI.md`](sdk/UI.md).

```sh
cp -r sdk/template registry/apps/my-app       # then edit manifest.json: "id": "my-app"
python3 -m http.server 8086                   # from the repository root
# open http://localhost:8086/sdk/dev.html?app=registry/apps/my-app
node tools/check-app.mjs registry/apps/my-app
node tools/build-index.mjs
```

- Writing with an AI assistant: [`sdk/PROMPT.md`](sdk/PROMPT.md) is a ready-made prompt.
- Not sure what to make? The [events page](https://nowheremanx.github.io/lopda/events/) has challenge cards, each with a
  one-line idea to try on the phone in ten minutes and a starter prompt for a coding agent.
- Games: [`sdk/lo-game.js`](sdk/LO-GAME.md) has a pixel font, dialogue boxes, menus and tile maps; start from
  `sdk/template-game/`, or `sdk/template-vn/` for a visual novel. 3D: [`sdk/lo-3d.js`](sdk/LO-3D.md).
- The online harness loads any registry app with buttons and a log, nothing to install:
  `https://nowheremanx.github.io/lopda/sdk/dev.html?app=registry/apps/<id>`.
- Working examples to copy, one part of `PAD` each: [`sdk/examples/`](sdk/examples/README.md) has
  [saves and migration](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/save-book),
  [every sound with its code](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/sound-board) and
  [tilt and the microphone](https://nowheremanx.github.io/lopda/sdk/dev.html?app=sdk/examples/sensor-desk), each in the harness.
- To submit, open a pull request; [`CONTRIBUTING.md`](CONTRIBUTING.md) has the steps in English and Chinese, and
  [`docs/REVIEW.md`](docs/REVIEW.md) says what a review looks for.

## Your data

Everything stays in the phone's browser storage. Settings → Backup writes the whole device (notes, rolls and their
colour originals, books, dictionaries, cartridge saves, app data) into one `lopda-backup-YYYYMMDD.zip`, and Restore
puts it back after checking it first. Removing an app keeps its saves; Settings → App saves lists them and clears
them, and a reinstall of the same app carries on.

Three things go online, and only these three. The tuner plays the stations you pick from their own servers, and
its Find page sends the words you search for to the radio-browser.info directory; it keeps only links, never audio. The calendar fetches next year's table of China's holidays from jsDelivr
when it is missing (the tables up to now ship with the app). And if you add your own key in Settings → AI line (off
until you do; DeepSeek, Kimi, Qwen, SiliconFlow or OpenRouter, and each key goes only to its own provider), Scripts
can write and revise a program for you, Tape4 can edit a tape with you and the pet can bring home a souvenir it made up. Each request carries only what it needs (the script you asked for, the tape being edited, the
pet's mood and the season), never your notes or photos, and the key is not in the backup. Apps cannot reach the network at all.

Imported dictionaries and other re-importable files have their own store. Whole-device backups can include them in
optional, chunked form; the default backup leaves them out.

## Run it locally

Any static file server at the repository root works, because the runtime loads `../sdk/` and `../registry/`:

```sh
cd lopda
python3 -m http.server 8086
# open http://localhost:8086/runtime/
```

On a phone, open the runtime over **HTTPS** and use "Add to Home Screen". Plain `http://<your-computer-ip>:8086`
works for a quick look, but browsers disable the live camera, offline mode and the share sheet on insecure origins.
Two easy ways to get HTTPS while developing:

```sh
# a temporary public https URL, no account needed
brew install cloudflared
cloudflared tunnel --url http://localhost:8086
# then open https://<random>.trycloudflare.com/runtime/ on the phone
```

or publish the repository with GitHub Pages.

`node --test` runs the test suite (no dependencies). `node tools/readme-shots.mjs` makes the pictures in this README
(it needs Playwright).

## Layout

```
runtime/     the PWA: index.html, core.js, apps/ (one file per built-in), boot.js, strings.js, platform.js, sw.js, fonts, vendor
sdk/         MIT: PAD bridge, lo-game.js, lo-3d.js, templates, dev harness, AI prompts
registry/    index.json + apps/<id>/{manifest.json,index.html}
tools/       check-app.mjs, build-index.mjs, bundle-app.mjs (Node 20+, no dependencies), readme-shots.mjs (needs Playwright)
tests/       run with `node --test`
docs/        decisions.md (why things are the way they are), design notes, review rules
SPEC.md      app specification lopda/1
```

## Design rule

Every change should take a decision away from the user, or at least not add one. Four tones, fixed frame counts,
no previews, one development per roll, frames you can't edit. The limits are the point.
Why things are the way they are: [`docs/decisions.md`](docs/decisions.md).

<sub>The screenshots were made in a desktop browser by `tools/readme-shots.mjs` (`--lang=zh` for the Chinese ones). The store apps' title screens and moments of play come from the gallery's films (`tools/gallery-shots.mjs`); the tuner there hears a note sent in code, not a microphone.</sub>

## License

[MIT](LICENSE). Copyright (c) 2026 Haowei Wu.

Every registry app uses a permissive license of its author's choice. Third-party parts (fonts, the Game Boy core,
the dictionary data, the holiday table) keep their own permissive licences, listed in `LICENSING.md` and `NOTICE`.
The name "Lo-PDA" and its icons are not covered by the license: forks published for others need their own name.
