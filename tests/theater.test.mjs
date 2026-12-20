// runtime/inktags.js and runtime/storypack.js: what the theater reads from an Ink story's tags and lines, and how it finds
// a story in what was imported (docs/design/theater.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runScript, ROOT } from "./helpers.mjs";

const T = runScript("runtime/inktags.js").LopdaInkTags;
const P = runScript("runtime/storypack.js").LopdaStoryPack;
const plainJSON = (x) => JSON.parse(JSON.stringify(x));

test("tags: Lo-PDA's own", () => {
  assert.deepEqual(plainJSON(T.parse("bg: 书房")), { kind: "bg", src: "书房" });
  assert.deepEqual(plainJSON(T.parse("bg: none")), { kind: "bg", src: null });
  assert.deepEqual(plainJSON(T.parse("show: 薛星文 left")), { kind: "show", who: "薛星文", at: "left", slide: false });
  assert.deepEqual(plainJSON(T.parse("show: 火车 right slide")), { kind: "show", who: "火车", at: "right", slide: true });
  assert.deepEqual(plainJSON(T.parse("show: \"Old Zhou\"")), { kind: "show", who: "Old Zhou", at: "center", slide: false });
  assert.deepEqual(plainJSON(T.parse("hide: 爸 slide")), { kind: "hide", who: "爸", slide: true });
  assert.deepEqual(plainJSON(T.parse("dim: 爸")), { kind: "dim", who: "爸" });
  assert.deepEqual(plainJSON(T.parse("fade: slow in")), { kind: "fade", mode: "slow-in" });
  assert.deepEqual(plainJSON(T.parse("music: tense")), { kind: "music", src: null, mood: "tense" });
  assert.deepEqual(plainJSON(T.parse("music: music/train.mp3")), { kind: "music", src: "music/train.mp3", mood: null });
  assert.deepEqual(plainJSON(T.parse("music: off")), { kind: "music", src: null, mood: null });
  assert.deepEqual(plainJSON(T.parse("sfx: hit")), { kind: "sfx", name: "hit", src: null });
  assert.deepEqual(plainJSON(T.parse("sfx: sounds/door.mp3")), { kind: "sfx", name: null, src: "sounds/door.mp3" });
  assert.deepEqual(plainJSON(T.parse("ambience: rain 0.7")), { kind: "ambience", name: "rain", level: 0.7 });
  assert.deepEqual(plainJSON(T.parse("ambience: rain 4")), { kind: "ambience", name: "rain", level: 1 });
  assert.deepEqual(plainJSON(T.parse("ambience: off")), { kind: "ambience", name: null, level: 0 });
  assert.deepEqual(plainJSON(T.parse("weather: rain 2")), { kind: "weather", name: "rain", level: 2 });
  assert.deepEqual(plainJSON(T.parse("weather: none")), { kind: "weather", name: null, level: 0 });
  assert.deepEqual(plainJSON(T.parse("sms")), { kind: "sms" });
  assert.deepEqual(plainJSON(T.parse("sms: 妈")), { kind: "sms", who: "妈" });
  assert.deepEqual(plainJSON(T.parse("chapter: 序章 / 晚点")), { kind: "chapter", title: "序章", sub: "晚点" });
  assert.deepEqual(plainJSON(T.parse("end: 天亮了")), { kind: "end", title: "天亮了" });
  assert.deepEqual(plainJSON(T.parse("speaker: Anna")), { kind: "speaker", who: "Anna" });
});

test("tags: Inky's web template and community aliases", () => {
  assert.deepEqual(plainJSON(T.parse("IMAGE: assets/portrait.png left 40% \"A face\" caption")), { kind: "image", src: "assets/portrait.png" });
  assert.deepEqual(plainJSON(T.parse("IMG: \"my pics/a b.jpg\"")), { kind: "image", src: "my pics/a b.jpg" });
  assert.equal(T.parse("PIC: x.gif").kind, "image");
  assert.equal(T.parse("PICTURE: x.gif").kind, "image");
  assert.deepEqual(plainJSON(T.parse("BACKGROUND: assets/castle.jpg")), { kind: "bg", src: "assets/castle.jpg" });
  assert.deepEqual(plainJSON(T.parse("BACKGROUND_IMAGE: none")), { kind: "bg", src: null });
  assert.deepEqual(plainJSON(T.parse("AUDIO: knock.mp3")), { kind: "sfx", name: null, src: "knock.mp3" });
  assert.deepEqual(plainJSON(T.parse("AUDIOLOOP: theme.ogg")), { kind: "music", src: "theme.ogg", mood: null });
  assert.equal(T.parse("CLEAR").kind, "clear");
  assert.equal(T.parse("RESTART").kind, "restart");
  assert.equal(T.parse("UNCLICKABLE").kind, "unclickable");
  assert.deepEqual(plainJSON(T.parse("CLASS: whisper")), { kind: "meta", name: "class", value: "whisper" });
  assert.deepEqual(plainJSON(T.parse("author: Someone")), { kind: "meta", name: "author", value: "Someone" });
  assert.deepEqual(plainJSON(T.parse("theme: dark")), { kind: "meta", name: "theme", value: "dark" });
});

test("tags: what is not known is reported, not guessed", () => {
  assert.deepEqual(plainJSON(T.parse("portrait: anna_happy")), { kind: "unknown", name: "portrait" });
  assert.deepEqual(plainJSON(T.parse("bg-forest")), { kind: "unknown", name: "bg-forest" });
  assert.deepEqual(plainJSON(T.parse("ambience: thunder 0.5")), { kind: "unknown", name: "ambience: thunder 0.5" });
  assert.deepEqual(plainJSON(T.parse("   ")), { kind: "empty" });
});

test("speaker ahead of the line", () => {
  assert.deepEqual(plainJSON(T.speaker("薛星文：方别你这个小畜生！")), { who: "薛星文", text: "方别你这个小畜生！" });
  assert.deepEqual(plainJSON(T.speaker("短信·妈：到了没")), { who: "短信·妈", text: "到了没" });
  assert.deepEqual(plainJSON(T.speaker("Anna: Hello there.")), { who: "Anna", text: "Hello there." });
  assert.deepEqual(plainJSON(T.speaker("Old Zhou: The train is late.")), { who: "Old Zhou", text: "The train is late." });
  /* narration that only looks like it */
  assert.equal(T.speaker("他说，这件事情说来话长：那年夏天").who, null, "a long lead-in with a comma is text");
  assert.equal(T.speaker("Note, she said: nothing").who, null);
  assert.equal(T.speaker("the end: or is it").who, null, "Latin names start with a capital");
  assert.equal(T.speaker("Time: 10:30").who, "Time", "a short capitalised label reads as a name; authors can use # speaker instead");
  assert.equal(T.speaker("八月底，雨下了一整天。").who, null);
});

test("inline HTML becomes plain runs, never markup", () => {
  assert.deepEqual(plainJSON(T.runs("He was <i>not</i> there.")), [{ t: "He was " }, { t: "not", em: true }, { t: " there." }]);
  assert.deepEqual(plainJSON(T.runs("a<br>b<br/>c")), [{ t: "a" }, { br: true }, { t: "b" }, { br: true }, { t: "c" }]);
  assert.deepEqual(plainJSON(T.runs("<b>Bold <i>both</i></b>")), [{ t: "Bold ", strong: true }, { t: "both", em: true, strong: true }]);
  assert.deepEqual(plainJSON(T.runs("<span style=\"color:red\">方别</span>回来了")), [{ t: "方别回来了" }]);
  assert.deepEqual(plainJSON(T.runs("x<script>alert(1)</script>y<!-- c -->z")), [{ t: "xyz" }]);
  assert.deepEqual(plainJSON(T.runs("Tom &amp; Jerry &lt;3 &#x4E2D;&#25991; &unknown;")), [{ t: "Tom & Jerry <3 中文 &unknown;" }]);
  assert.equal(T.plain("<p>one</p><p>two</p>"), "one\ntwo\n");
  assert.equal(T.plain("2 < 3 and 5 > 4"), "2 < 3 and 5 > 4", "a lone < is text");
});

test("story pack: an Inky web export", () => {
  const js = 'var storyContent = {"inkVersion":21,"root":[["^Hi.","\\n",["done",{"#n":"g-0"}],null],"done",{"#f":1}],"listDefs":{}};';
  assert.equal(P.inkVersion(P.fromInkyJs(js)), 21);
  const pack = P.fromFiles([
    { path: "MyGame/index.html" }, { path: "MyGame/main.js", text: "(function(storyContent){})" },
    { path: "MyGame/ink.js", text: "!function(){}" }, { path: "MyGame/story.js", text: js },
    { path: "MyGame/style.css" }, { path: "MyGame/assets/Castle.JPG" }, { path: "MyGame/assets/theme.mp3" },
    { path: "__MACOSX/MyGame/._story.js", text: js }
  ]);
  assert.equal(pack.stories.any.path, "MyGame/story.js");
  assert.equal(pack.stories.any.kind, "json");
  assert.deepEqual([...pack.assets], ["MyGame/assets/Castle.JPG", "MyGame/assets/theme.mp3"]);
  assert.equal(P.resolve("MyGame/story.js", "assets/castle.jpg", pack.assets), "MyGame/assets/Castle.JPG", "case is forgiven");
  assert.equal(P.resolve("MyGame/story.js", "./assets/theme.mp3", pack.assets), "MyGame/assets/theme.mp3");
  assert.equal(P.resolve("story.js", "img/theme.mp3", pack.assets), "MyGame/assets/theme.mp3", "by file name when only one fits");
  assert.equal(P.resolve("story.js", "nope.png", pack.assets), null);
});

test("story pack: two languages, source and compiled, old ink", () => {
  const j = (v) => `{"inkVersion":${v},"root":[]}`;
  const pack = P.fromFiles([
    { path: "story.zh.json", text: j(21) }, { path: "story.en.ink", text: "INCLUDE parts/a.ink\nHello" },
    { path: "parts/a.ink", text: "== a ==\nA" }, { path: "old.json", text: j(11) }, { path: "pics/bg.png" }
  ]);
  assert.equal(pack.stories.zh.kind, "json");
  assert.equal(pack.stories.en.kind, "ink");
  assert.equal(pack.stories.any, undefined, "an included .ink is not a story of its own");
  assert.deepEqual(plainJSON(pack.issues), [{ code: "ink-old", path: "old.json", version: 11 }]);
  assert.equal(P.pick(pack, "zh").path, "story.zh.json");
  assert.equal(P.pick(pack, "en").path, "story.en.ink");
  const one = P.fromFiles([{ path: "story.zh.json", text: j(21) }]);
  assert.equal(P.pick(one, "en").path, "story.zh.json", "the other language rather than nothing");
  const none = P.fromFiles([{ path: "readme.txt" }]);
  assert.deepEqual(plainJSON(none.issues), [{ code: "no-story" }]);
  assert.equal(P.versionOk(17), "old");
  assert.equal(P.versionOk(21), "ok");
  assert.equal(P.versionOk(22), "new");
  assert.equal(P.langOf("en/story.json"), "en");
  assert.equal(P.langOf("chitu_zh.ink"), "zh");
  assert.equal(P.langOf("story.json"), "any");
});

test("story pack: scan and report a compiled story without running it", () => {
  const json = JSON.stringify({
    inkVersion: 21,
    root: [[
      "#", "^bg: pics/room.png", "/#", "^薛星文：方别你回来了。", "\n",
      "#", "^portrait: xue", "/#", "^She said <i>no</i>.", "\n",
      { "#": "AUDIOLOOP: theme.ogg" }, { "#": "IMAGE: missing.png" },
      "ev", { "x()": "getPlayerName", exArgs: 0 }, "out", "/ev", "^啰嗦", "\n",
      ["done", { "#n": "g-0" }], null
    ], "done", { "#f": 1 }],
    listDefs: {}
  });
  const sc = P.scan(json);
  assert.deepEqual([...sc.tags], ["bg: pics/room.png", "portrait: xue", "AUDIOLOOP: theme.ogg", "IMAGE: missing.png"]);
  assert.deepEqual([...sc.externals], ["getPlayerName"]);
  assert.equal(sc.chars["薛"], 1);
  assert.equal(sc.lines, 3);
  const rep = P.report(sc, {
    parse: T.parse, assets: ["pics/room.png", "theme.ogg"], from: "story.json",
    hasGlyph: (ch) => ch !== "啰"
  });
  assert.deepEqual(plainJSON(rep.tags), { bg: 1, music: 1, image: 1 });
  assert.deepEqual(plainJSON(rep.unknown), { portrait: 1 });
  assert.deepEqual([...rep.missing], ["missing.png"]);
  assert.deepEqual([...rep.noGlyph], ["啰"]);
  assert.deepEqual([...rep.warnings], ["ogg", "externals"]);
});

test("inkjs is the published file, unchanged", async () => {
  const { createHash } = await import("node:crypto");
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { ROOT } = await import("./helpers.mjs");
  const buf = readFileSync(join(ROOT, "runtime/vendor/inkjs/ink-full.js"));
  /* npm inkjs 2.4.0, dist/ink-full.js */
  assert.equal(createHash("sha256").update(buf).digest("hex"), "23d707b76e9b759a25803c193da8e32e04f727dd13a54ed1df8a6a59dd909b9e");
});

/* ---------- with the engine itself ---------- */
const INK = () => runScript("runtime/vendor/inkjs/ink-full.js", {}).inkjs;
function compile(ink, src) {
  const c = new ink.Compiler(src);
  try { return c.Compile().ToJson(); } catch (e) { throw new Error(c.errors.join("\n") || String(e)); }
}

test("inkjs compiles and plays; tags come through as plain strings; the scan sees what the engine shows", () => {
  const ink = INK();
  const json = compile(ink, [
    "VAR trust = 0",
    "# title: Test",
    "# bg: pics/room.png",
    "薛星文：方别，你回来了。 # show: 薛星文 center",
    "* [老师，不是我！ # UNCLICKABLE]",
    "  ~ trust = trust + 1",
    "  好。",
    "* [……]",
    "- {trust >= 1: 你先坐下。|走。} # end: 回家",
    "-> END"
  ].join("\n"));
  assert.equal(P.versionOk(P.inkVersion(json)), "ok");
  const s = new ink.Story(json);
  /* every tag ahead of the first text counts as the story's own (ink's rule), and rides on the first line as well:
     the player reads meta (title, author) from globalTags and acts only on each line's currentTags */
  assert.deepEqual([...s.globalTags], ["title: Test", "bg: pics/room.png"]);
  const line = s.Continue();
  assert.deepEqual(plainJSON(T.speaker(line.trim())), { who: "薛星文", text: "方别，你回来了。" });
  /* the story's own tags at the top ride on its first line too; a tag on a line of its own goes with the next line */
  assert.deepEqual([...s.currentTags].map((t) => T.parse(t).kind), ["meta", "bg", "show"]);
  assert.deepEqual(plainJSON(s.currentChoices.map((c) => c.text)), ["老师，不是我！", "……"]);
  assert.deepEqual([...s.currentChoices[0].tags].map((t) => T.parse(t).kind), ["unclickable"]);
  s.ChooseChoiceIndex(0);
  assert.equal(s.ContinueMaximally().trim(), "好。\n你先坐下。");
  assert.equal(s.variablesState.$("trust"), 1);
  /* a save is the engine's own state; loading it into a fresh story lands in the same place */
  const saved = s.state.toJson(), again = new ink.Story(json);
  again.state.LoadJson(saved);
  assert.equal(again.variablesState.$("trust"), 1);
  const sc = P.scan(json);
  assert.deepEqual([...sc.tags].sort(), ["UNCLICKABLE", "bg: pics/room.png", "end: 回家", "show: 薛星文 center", "title: Test"]);
  for (const ch of "薛星文方别回来老师你先坐下走") assert.ok(sc.chars[ch], ch + " is in the scan");
});

test("a published story: The Intercept (inkle, MIT) compiles from its source and plays to a choice", () => {
  const ink = INK();
  const src = readFileSync(join(ROOT, "tests/fixtures/ink/TheIntercept.ink"), "utf8").replace(/^\uFEFF/, "");
  const json = compile(ink, src);
  const sc = P.scan(json);
  assert.ok(sc.lines > 1000, "about 1,400 lines of text");
  assert.ok(sc.longest > 400, "long paragraphs, as web stories have: the book page layout is for these");
  assert.deepEqual([...sc.externals], []);
  const rep = P.report(sc, { parse: T.parse, hasGlyph: () => true, assets: [], from: "TheIntercept.ink" });
  assert.deepEqual([...rep.warnings], ["long-lines"]);
  const s = new ink.Story(json);
  let shown = 0;
  for (let round = 0; round < 5; round++) {
    while (s.canContinue) { const t = s.Continue(); if (t.trim()) shown++; }
    if (!s.currentChoices.length) break;
    s.ChooseChoiceIndex(0);
  }
  assert.ok(shown > 10);
  /* the copy shipped in its repo is ink format 11, too old for this engine; the pack check says so */
  assert.equal(P.versionOk(11), "old");
  assert.throws(() => new ink.Story('{"inkVersion":11,"root":[]}'), /too old/);
});
