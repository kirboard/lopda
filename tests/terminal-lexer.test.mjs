// runtime/terminal/term-lexer.js (M2): the command line as words and operators.
// The frozen contract (docs/design/terminal-progress.md 4.3 / 8.2):
//   LopdaTermLexer.lex(line) ->
//     {ok:true, tokens:[Token]} | {ok:false, error:{code:"syntax", message, at}}
//   Token = {type:"word", value, at} | {type:"op", value:"|"|";"|"&&"|">"|">>", at}
// Quotes may start mid-word, single quotes are literal, backslash escapes outside single quotes,
// an unterminated quote or escape is an error, newlines are not allowed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, runScript } from "./helpers.mjs";

/* The M2 modules may not have landed when this suite is written: say so instead of a bare ENOENT. */
function need(file) {
  try { read(file); } catch (e) {
    if (e && e.code === "ENOENT") throw new Error("M2 module missing: " + file + " (the implementer has not landed it yet)");
    throw e;
  }
}
need("runtime/terminal/term-lexer.js");
const ctx = runScript("runtime/terminal/term-lexer.js", {});
const L = ctx.LopdaTermLexer;
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const lex = (line) => plain(L.lex(line));

/* the vm realm makes its own objects; these host-side expectations compare after plain() */
const w = (value, at) => ({ type: "word", value, at });
const o = (value, at) => ({ type: "op", value, at });
const ok = (tokens) => ({ ok: true, tokens });

test("create exposes lex", () => {
  assert.equal(typeof L.lex, "function");
});

test("words, whitespace and positions", () => {
  const cases = [
    ["", []],
    ["   ", []],
    ["\t\t", []],
    ["echo", [w("echo", 0)]],
    ["echo hi", [w("echo", 0), w("hi", 5)]],
    ["  echo   hi  ", [w("echo", 2), w("hi", 9)]],
    ["echo a b", [w("echo", 0), w("a", 5), w("b", 7)]],
    ["a\tb", [w("a", 0), w("b", 2)]],
    ["  x", [w("x", 2)]],
  ];
  for (const [line, tokens] of cases) assert.deepEqual(lex(line), ok(tokens), JSON.stringify(line));
});

test("single and double quotes, including empty and mid-word quotes", () => {
  const cases = [
    ['echo "hello world"', [w("echo", 0), w("hello world", 5)]],
    ["echo 'hello world'", [w("echo", 0), w("hello world", 5)]],
    ['echo ""', [w("echo", 0), w("", 5)]],
    ["echo ''", [w("echo", 0), w("", 5)]],
    ['""', [w("", 0)]],
    ["''", [w("", 0)]],
    ['"" x', [w("", 0), w("x", 3)]],
    ['a"b c"d', [w("ab cd", 0)]],
    ["a'b c'd", [w("ab cd", 0)]],
    ['echo a"b"c', [w("echo", 0), w("abc", 5)]],
    ["echo a''b", [w("echo", 0), w("ab", 5)]],
    ['echo "a  b"', [w("echo", 0), w("a  b", 5)]],
    ['echo "" ""', [w("echo", 0), w("", 5), w("", 8)]],
    ['echo "it\'s"', [w("echo", 0), w("it's", 5)]],
    ["echo 'say \"hi\"'", [w("echo", 0), w('say "hi"', 5)]],
  ];
  for (const [line, tokens] of cases) assert.deepEqual(lex(line), ok(tokens), JSON.stringify(line));
});

test("backslash escapes outside single quotes", () => {
  const cases = [
    [String.raw`echo a\ b`, [w("echo", 0), w("a b", 5)]],
    [String.raw`echo a\|b`, [w("echo", 0), w("a|b", 5)]],
    [String.raw`echo a\;b`, [w("echo", 0), w("a;b", 5)]],
    [String.raw`echo a\&\&b`, [w("echo", 0), w("a&&b", 5)]],
    [String.raw`echo a\>b`, [w("echo", 0), w("a>b", 5)]],
    [String.raw`echo \"quoted\"`, [w("echo", 0), w('"quoted"', 5)]],
    [String.raw`echo a\\b`, [w("echo", 0), w("a\\b", 5)]],
    [String.raw`echo "a\"b"`, [w("echo", 0), w('a"b', 5)]],
    [String.raw`echo "a\\b"`, [w("echo", 0), w("a\\b", 5)]],
    /* inside single quotes a backslash is just a character */
    [String.raw`echo 'a\|b'`, [w("echo", 0), w("a\\|b", 5)]],
    [String.raw`echo 'a\ b'`, [w("echo", 0), w("a\\ b", 5)]],
  ];
  for (const [line, tokens] of cases) assert.deepEqual(lex(line), ok(tokens), JSON.stringify(line));
});

test("all five operators, with >> matched as the longest token", () => {
  const cases = [
    ["a|b", [w("a", 0), o("|", 1), w("b", 2)]],
    ["a;b", [w("a", 0), o(";", 1), w("b", 2)]],
    ["a&&b", [w("a", 0), o("&&", 1), w("b", 3)]],
    ["a>b", [w("a", 0), o(">", 1), w("b", 2)]],
    ["a>>b", [w("a", 0), o(">>", 1), w("b", 3)]],
    ["a > b >> c ; d && e | f", [
      w("a", 0), o(">", 2), w("b", 4), o(">>", 6), w("c", 9),
      o(";", 11), w("d", 13), o("&&", 15), w("e", 18), o("|", 20), w("f", 22),
    ]],
    ["|", [o("|", 0)]],
    [";", [o(";", 0)]],
    ["&&", [o("&&", 0)]],
    [">", [o(">", 0)]],
    [">>", [o(">>", 0)]],
    /* the lexer emits operators even where the parser will refuse them */
    ["| a", [o("|", 0), w("a", 2)]],
    ["a |", [w("a", 0), o("|", 2)]],
    /* M9: || is one operator (it was two pipes, a parse error, before 1.21.0) */
    ["a||b", [w("a", 0), o("||", 1), w("b", 3)]],
    ["a|||b", [w("a", 0), o("||", 1), o("|", 3), w("b", 4)]],
  ];
  for (const [line, tokens] of cases) assert.deepEqual(lex(line), ok(tokens), JSON.stringify(line));
});

test("an operator inside quotes is an ordinary character", () => {
  assert.deepEqual(lex('echo "a|b;c>d&&e"'), ok([w("echo", 0), w("a|b;c>d&&e", 5)]));
  assert.deepEqual(lex("echo 'a|b;c>d&&e'"), ok([w("echo", 0), w("a|b;c>d&&e", 5)]));
  assert.deepEqual(lex('echo a"b|c"d'), ok([w("echo", 0), w("ab|cd", 5)]));
});

test("Unicode words keep their string positions", () => {
  assert.deepEqual(lex("echo 你好 世界"), ok([w("echo", 0), w("你好", 5), w("世界", 8)]));
  assert.deepEqual(lex("é x"), ok([w("é", 0), w("x", 2)]));
  assert.deepEqual(lex('echo "你好 世界"'), ok([w("echo", 0), w("你好 世界", 5)]));
});

test("long input lexes without truncation", () => {
  const word = "x".repeat(20000);
  let r = lex("echo " + word);
  assert.equal(r.ok, true);
  assert.equal(r.tokens.length, 2);
  assert.equal(r.tokens[1].value, word);
  assert.equal(r.tokens[1].at, 5);

  const words = Array.from({ length: 5000 }, (_, i) => "w" + i);
  const line = words.join(" ");
  r = lex(line);
  assert.equal(r.ok, true);
  assert.equal(r.tokens.length, 5000);
  assert.equal(r.tokens[0].value, "w0");
  assert.equal(r.tokens[4999].value, "w4999");
  assert.equal(r.tokens[4999].at, line.length - "w4999".length);
});

test("an unterminated quote or a trailing escape is a syntax error with a position", () => {
  const cases = [
    'echo "abc',
    "echo 'abc",
    "echo abc\\",
    'echo "a\\"',
    'a "b" "c',
  ];
  for (const line of cases) {
    const r = lex(line);
    assert.equal(r.ok, false, JSON.stringify(line));
    assert.equal(r.error.code, "syntax", JSON.stringify(line));
    assert.equal(typeof r.error.message, "string", JSON.stringify(line));
    assert.ok(r.error.message.length > 0, JSON.stringify(line));
    assert.equal(typeof r.error.at, "number", JSON.stringify(line));
    assert.ok(r.error.at >= 0 && r.error.at <= line.length, JSON.stringify(line) + " at " + r.error.at);
  }
});

test("error positions point at the quote or escape that has no end", () => {
  const cases = [
    ["echo 'abc", 5],
    ['echo "abc', 5],
    ["echo abc\\", 8],
    ['echo "abc\\', 9],
  ];
  for (const [line, at] of cases) {
    const r = lex(line);
    assert.equal(r.ok, false, JSON.stringify(line));
    assert.equal(r.error.code, "syntax", JSON.stringify(line));
    assert.equal(r.error.at, at, JSON.stringify(line) + " at " + r.error.at);
  }
});

test("a newline is not allowed, even inside a quote", () => {
  for (const line of ["echo a\nb", "echo 'a\nb'", 'echo "a\nb"', "\n"]) {
    const r = lex(line);
    assert.equal(r.ok, false, JSON.stringify(line));
    assert.equal(r.error.code, "syntax", JSON.stringify(line));
    assert.equal(typeof r.error.at, "number", JSON.stringify(line));
  }
});

test("syntax errors carry a localization key besides code, message and position", () => {
  const cases = [
    ['echo "abc', "dquote"],
    ["echo 'abc", "squote"],
    ["echo abc\\", "escape"],
    ['echo "a\\"', "dquote"],
    ["echo a\nb", "newline"],
    ["echo 'a\nb'", "newline"],
    ['echo "a\nb"', "newline"],
    ["\n", "newline"],
  ];
  for (const [line, key] of cases) {
    const r = lex(line);
    assert.equal(r.ok, false, JSON.stringify(line));
    assert.equal(r.error.code, "syntax", JSON.stringify(line));
    assert.equal(r.error.key, key, JSON.stringify(line) + " has key " + key);
    assert.equal(typeof r.error.message, "string", JSON.stringify(line));
    assert.ok(r.error.message.length > 0, JSON.stringify(line));
    assert.equal(typeof r.error.at, "number", JSON.stringify(line));
  }
});

/* M9 (terminal-progress.md 13.1): word parts and file mode, only when asked */
test("parts keep each piece of a word with its quoting", () => {
  const r = plain(L.lex("a'b c'\"$x\"\\$ ''", { parts: true }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.tokens.map((t) => t.parts), [
    [{ t: "a", q: "" }, { t: "b c", q: "'" }, { t: "$x", q: "\"" }, { t: "$", q: "\\" }],
    [{ t: "", q: "'" }],
  ]);
  assert.equal(plain(L.lex("a b")).tokens[0].parts, undefined, "without options the M2 shape is unchanged");
});

test("file mode: newlines, comments, continuation and quotes across lines", () => {
  const r = plain(L.lex("a # note\r\nb \\\nc 'x\ny' d#e", { parts: true, script: true }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.tokens.map((t) => t.value), ["a", "\n", "b", "c", "x\ny", "d#e"]);
  assert.equal(plain(L.lex("a\nb")).ok, false, "the prompt stays one line");
});
