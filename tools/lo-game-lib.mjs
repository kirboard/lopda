// Shared by tools/bundle-app.mjs (and its alias lo-game.mjs) and tools/check-app.mjs: builds the framework
// blocks of an app.
//   <script data-src="src/x.js"> a source file of the app, stripped </script>
//   <script data-lo-3d="VERSION"> sdk/lo-3d.js, stripped </script>
//   <script data-lo-game="VERSION"> sdk/lo-game.js, stripped </script>
//   <script data-lo-title="VERSION"> sdk/lo-title.js, stripped (the shared title screen) </script>
//   <script data-lo-learn="VERSION"> sdk/lo-learn.js, stripped (the shared learning kit) </script>
//   <script data-lo-course="VERSION"> sdk/lo-course.js, stripped (the shared scene-course player) </script>
//   <script data-lo-font="lopix12"> license notice + only the glyphs the app uses </script>
//     after whichever of the lo-game and lo-title blocks comes later in the file (LoGame.font and/or LoTitle.font);
//     with both, it feeds both. lo-learn draws its letters through LoTitle.fontData(), so an app that uses it also
//     needs a data-lo-title block; lo-learn's own block takes no part in placing the font block.
//     lo-course draws through lo-learn too; the few characters its own code puts on screen (the map's Chinese
//     numerals) are read from its GLYPHS line, like lo-learn's; it takes no part in placing the font block.
// "Stripped" is tools/strip-js.mjs: comments and spare whitespace out, every token kept, so the shipped copy is about a
// third smaller than the commented source while the repo keeps the readable one (docs/decisions.md section 87).
import { readFileSync, existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, basename, resolve } from "node:path";
import { createRequire } from "node:module";
import { strip } from "./strip-js.mjs";
export { strip };

const ROOT = join(import.meta.dirname, "..");
export const sha = (s) => createHash("sha256").update(s).digest("hex");
const VERSION_RE = /var VERSION = "([^"]+)"/;
export const LIB = readFileSync(join(ROOT, "sdk", "lo-game.js"), "utf8");
export const LIB_VERSION = (LIB.match(VERSION_RE) || [])[1];
export const LIB_BLOCK = /<script data-lo-game="([^"]*)">\n?([\s\S]*?)<\/script>/;
export const LIB3D = readFileSync(join(ROOT, "sdk", "lo-3d.js"), "utf8");
export const LIB3D_VERSION = (LIB3D.match(VERSION_RE) || [])[1];
export const LIB3D_BLOCK = /<script data-lo-3d="([^"]*)">\n?([\s\S]*?)<\/script>/;
export const LIBT = readFileSync(join(ROOT, "sdk", "lo-title.js"), "utf8");
export const LIBT_VERSION = (LIBT.match(VERSION_RE) || [])[1];
export const LIBT_BLOCK = /<script data-lo-title="([^"]*)">\n?([\s\S]*?)<\/script>/;
export const LIBL = readFileSync(join(ROOT, "sdk", "lo-learn.js"), "utf8");
export const LIBL_VERSION = (LIBL.match(VERSION_RE) || [])[1];
export const LIBL_BLOCK = /<script data-lo-learn="([^"]*)">\n?([\s\S]*?)<\/script>/;
/* sdk/lo-course.js may not be written yet: an empty string keeps the tools importing (nothing to fill) */
export const LIBC = existsSync(join(ROOT, "sdk", "lo-course.js")) ? readFileSync(join(ROOT, "sdk", "lo-course.js"), "utf8") : "";
export const LIBC_VERSION = (LIBC.match(VERSION_RE) || [])[1];
export const LIBC_BLOCK = /<script data-lo-course="([^"]*)">\n?([\s\S]*?)<\/script>/;
/* the characters lo-learn itself draws, read from its GLYPHS line */
const LIBL_GLYPHS = /GLYPHS: "([^"]*)"/;
export const SRC_BLOCK = /<script data-src="([^"]*)">\n?([\s\S]*?)<\/script>/g;
/* what the blocks carry: the stripped copies */
export const LIB_MIN = strip(LIB), LIB3D_MIN = strip(LIB3D), LIBT_MIN = strip(LIBT), LIBL_MIN = strip(LIBL), LIBC_MIN = strip(LIBC);
export const FONT_BLOCK = /\n?<script data-lo-font="[^"]*">[\s\S]*?<\/script>/;
const FONT = JSON.parse(readFileSync(join(ROOT, "sdk", "fonts", "lopix12.json"), "utf8"));
const FONT_NOTICE = readFileSync(join(ROOT, "sdk", "fonts", "LICENSE-lopix12.txt"), "utf8");

/* known releases of a library: sdk/<name>.versions.json plus the current sdk copy, as {version: hash}. Each version
   has two entries: "1.5.0" the file as written, "1.5.0 min" its stripped copy (what tools/bundle-app.mjs ships since
   section 87); an app's block may hold either. */
export function released(name) {
  const known = {};
  try { Object.assign(known, JSON.parse(readFileSync(join(ROOT, "sdk", name + ".versions.json"), "utf8"))); } catch {}
  try {
    const cur = readFileSync(join(ROOT, "sdk", name + ".js"), "utf8");
    const v = (cur.match(VERSION_RE) || [])[1];
    known[v + " (sdk)"] = sha(cur);
    known[v + " min (sdk)"] = sha(strip(cur));
  } catch {}
  return known;
}

/* The forum residents' roster (registry/roster.json, SPEC.md 6.11): an app that reads PAD.roster draws those people's IDs
   and lines in its own pixel font, so the characters of everyone it may see go into its font block. A new person with a
   new character means bundling the app again; check-app catches an app left behind. */
export function rosterText(appId) {
  const lib = join(ROOT, "runtime", "roster.js"), file = join(ROOT, "registry", "roster.json");
  if (!existsSync(lib) || !existsSync(file)) return "";   /* a copy of the tools without the runtime: no roster */
  let doc;
  try { doc = JSON.parse(readFileSync(file, "utf8")); } catch { return ""; }
  return createRequire(import.meta.url)(lib).forApp(doc, appId).map((e) => e.id + e.lines.join("")).join("");
}
/* an app's id from its folder, registry/apps/<id> */
export function appIdOf(dir) { return dir === undefined ? undefined : basename(resolve(dir)); }

/* the app with the framework blocks emptied: what the font subset is computed from */
export function appText(html) { return html.replace(FONT_BLOCK, "").replace(LIB_BLOCK, "").replace(LIB3D_BLOCK, "").replace(LIBT_BLOCK, "").replace(LIBL_BLOCK, "").replace(LIBC_BLOCK, ""); }

export function fontBlock(html, appId) {
  const text = appText(html);
  const want = new Set(Array.from(text));
  if (appId && /PAD\.roster/.test(text)) for (const ch of rosterText(appId)) want.add(ch);
  /* lo-learn draws a few characters of its own (the word space, the wrapping ellipsis, START); they are not in
     appText because that leaves the library's code out, so read them from the library's GLYPHS line */
  if (LIBL_BLOCK.test(html)) {
    const own = LIBL.match(LIBL_GLYPHS);
    if (own) for (const ch of own[1]) want.add(ch);
  }
  /* lo-course likewise: the numerals of its map's lesson names */
  if (LIBC_BLOCK.test(html)) {
    const own = LIBC.match(LIBL_GLYPHS);
    if (own) for (const ch of own[1]) want.add(ch);
  }
  for (let c = 32; c < 127; c++) want.add(String.fromCharCode(c));   /* numbers and letters for any score or name */
  const glyphs = {};
  [...want].sort().forEach((ch) => { if (FONT.glyphs[ch]) glyphs[ch] = FONT.glyphs[ch]; });
  const data = { name: FONT.name, cell: FONT.cell, line: FONT.line, glyphs };
  /* the call: LoGame.font for a lo-game app (as it has always been), LoTitle.font for an app with only the title
     screen, and one shared value for both when an app has the two */
  const game = LIB_BLOCK.test(html), title = LIBT_BLOCK.test(html), json = JSON.stringify(data);
  const call = game && title ? `var LO_FONT = ${json};\nLoGame.font(LO_FONT);\nLoTitle.font(LO_FONT);` : `${game ? "LoGame" : "LoTitle"}.font(${json});`;
  return `<script data-lo-font="${FONT.name}">\n/*\n${FONT_NOTICE}*/\n${call}\n</script>`;
}

/* why a data-src path is not allowed, or null */
export function srcPathError(p) {
  if (!p) return "data-src is empty";
  if (p.startsWith("/") || /^[a-z]+:/i.test(p) || p.includes("\\")) return `data-src "${p}" must be a relative path`;
  if (p.split("/").includes("..")) return `data-src "${p}" must not contain ..`;
  if (!p.startsWith("src/")) return `data-src "${p}" must start with src/`;
  if (!p.endsWith(".js")) return `data-src "${p}" must end in .js`;
  return null;
}

/* fill every data-src block from dir; returns {html, errors, paths}. Rule violations leave the block as it is. */
export function fillSrc(html, dir) {
  const errors = [], paths = [];
  const out = html.replace(SRC_BLOCK, (m, p) => {
    paths.push(p);
    const bad = srcPathError(p);
    if (bad) { errors.push(bad); return m; }
    const file = join(dir, p);
    if (!existsSync(file) || !statSync(file).isFile()) { errors.push(`${p} does not exist`); return m; }
    let body = readFileSync(file, "utf8");
    if (/<\/script/i.test(body)) { errors.push(`${p} must not contain </script`); return m; }
    try { body = strip(body); } catch (e) { errors.push(`${p}: ${e.message}`); return m; }
    return `<script data-src="${p}">\n${body}</script>`;
  });
  return { html: out, errors, paths };
}

/* does the app ask for anything the tool builds? */
export function wantsBuild(html) {
  return new RegExp(SRC_BLOCK.source).test(html) || LIB3D_BLOCK.test(html) || LIB_BLOCK.test(html) || LIBT_BLOCK.test(html) || LIBL_BLOCK.test(html) || LIBC_BLOCK.test(html);
}

/* fill data-src blocks (needs dir), then the lo-3d, lo-learn, lo-course, lo-game and lo-title blocks, and (re)build the
   font block after whichever framework block comes later (it calls both font functions when an app has both).
   Returns null when the app asks for none of them; throws when a data-src rule fails. */
export function build(html, dir) {
  if (!wantsBuild(html)) return null;
  let out = html;
  if (dir !== undefined) {
    const r = fillSrc(out, dir);
    if (r.errors.length) throw new Error(r.errors.join("; "));
    out = r.html;
  }
  if (LIB3D_BLOCK.test(out)) out = out.replace(LIB3D_BLOCK, () => `<script data-lo-3d="${LIB3D_VERSION}">\n${LIB3D_MIN}</script>`);
  if (LIBL_BLOCK.test(out)) out = out.replace(LIBL_BLOCK, () => `<script data-lo-learn="${LIBL_VERSION}">\n${LIBL_MIN}</script>`);
  if (LIBC_BLOCK.test(out)) out = out.replace(LIBC_BLOCK, () => `<script data-lo-course="${LIBC_VERSION}">\n${LIBC_MIN}</script>`);
  if (LIB_BLOCK.test(out) || LIBT_BLOCK.test(out)) {
    out = out.replace(FONT_BLOCK, "");
    if (LIB_BLOCK.test(out)) out = out.replace(LIB_BLOCK, () => `<script data-lo-game="${LIB_VERSION}">\n${LIB_MIN}</script>`);
    if (LIBT_BLOCK.test(out)) out = out.replace(LIBT_BLOCK, () => `<script data-lo-title="${LIBT_VERSION}">\n${LIBT_MIN}</script>`);
    const font = fontBlock(out, appIdOf(dir));
    /* the font block names both LoGame.font and LoTitle.font, so it has to sit after the block that is later in
       the file: with lo-title after lo-game the old "after lo-game" rule called LoTitle.font before LoTitle existed */
    const afterTitle = LIBT_BLOCK.test(out) && (!LIB_BLOCK.test(out) || out.search(LIBT_BLOCK) > out.search(LIB_BLOCK));
    out = out.replace(afterTitle ? LIBT_BLOCK : LIB_BLOCK, (m) => m + "\n" + font);
  }
  return out;
}
