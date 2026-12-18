#!/usr/bin/env node
// Lo-PDA app checker. Usage: node tools/check-app.mjs registry/apps/<id> [more dirs...]
// Exit code 0 when every app passes, 1 otherwise. No dependencies.
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { sha, fontBlock, appIdOf, fillSrc, released, FONT_BLOCK, LIB_BLOCK, LIB3D_BLOCK, LIBT_BLOCK, LIBL_BLOCK, LIBC_BLOCK, SRC_BLOCK } from "./lo-game-lib.mjs";

const ROOT = join(import.meta.dirname, "..");
/* the runtime's own cheat rules (runtime/cheats.js), so the checker and the store never disagree */
let cheatRules = null;
function cheatsApi() {
  if (!cheatRules) {
    const sandbox = { window: {} };
    runInNewContext(readFileSync(join(ROOT, "runtime", "cheats.js"), "utf8"), sandbox);
    cheatRules = sandbox.window.LopdaCheats;
  }
  return cheatRules;
}
/* known releases of the framework libraries: sdk/<name>.versions.json plus the current sdk copy */
const LO_GAME = released("lo-game");
const LO_3D = released("lo-3d");
const LO_TITLE = released("lo-title");
const LO_LEARN = released("lo-learn");
const LO_COURSE = released("lo-course");

const SPECS = ["lopda/0", "lopda/1"];
const LANGS = ["zh", "en"];
const SOUNDS = ["tap", "tick", "move", "ok", "err", "hit", "miss", "coin", "win", "lose"];
const AMBIENCES = ["rain", "waves", "waterfall", "wind", "fire", "stream"];
const MAX_BYTES = 512 * 1024;
const WARN_BYTES = 450 * 1024;      /* room left for a fix or a translation before the limit */
const PERMISSIONS = ["files", "motion", "mic", "notes", "camera", "wordbook", "link"];
const CATEGORIES = ["game", "simulator", "productivity", "education", "create", "story", "life"];
const LICENSES = ["MIT", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Apache-2.0", "CC0-1.0", "Unlicense"];
const PALETTE = [[0x1f, 0x2a, 0x14], [0x4a, 0x5a, 0x32], [0x7d, 0x8a, 0x58], [0xa3, 0xad, 0x7e]];
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u;

// [pattern, message]. Matched against the HTML with comments removed.
const FORBIDDEN = [
  [/\bfetch\s*\(/, "network: fetch()"],
  [/\bXMLHttpRequest\b/, "network: XMLHttpRequest"],
  [/\bWebSocket\b/, "network: WebSocket"],
  [/\bEventSource\b/, "network: EventSource"],
  [/\bsendBeacon\b/, "network: navigator.sendBeacon"],
  [/\bRTCPeerConnection\b/, "network: WebRTC"],
  [/\bimport\s*\(/, "dynamic import()"],
  [/\beval\s*\(/, "eval()"],
  [/\bnew\s+Function\s*\(/, "new Function()"],
  [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|document\.cookie/, "storage: use PAD.save/PAD.load instead"],
  [/(?<![\w.$])(?:window\.)?(?:alert|confirm|prompt)\s*\(/, "alert/confirm/prompt are unavailable"],
  [/<script[^>]*\bsrc\s*=/i, "external script"],
  [/<link[^>]*\bhref\s*=\s*["']?(?:https?:)?\/\//i, "external stylesheet or resource"],
  [/<(?:img|audio|video|source|iframe|embed|object)[^>]*\bsrc\s*=\s*["']?(?:https?:)?\/\//i, "external media"],
  [/@import\s+(?:url\()?["']?(?:https?:)?\/\//i, "external CSS @import"],
  [/url\(\s*["']?(?:https?:)?\/\//i, "external url() in CSS"],
  [/\bwindow\.open\s*\(|\btop\.location\b|\bparent\.location\b/, "navigation outside the app"],
];

const kb = (n) => Math.round(n / 1024);

function stripComments(s) {
  return s.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
}

function colorErrors(src) {
  const bad = new Set();
  const ok = (r, g, b) => PALETTE.some(([R, G, B]) => R === r && G === g && B === b);
  /* a colour is a hex code standing on its own ("#abc", #abc;) — not part of a tile-map row like "#bbb..." */
  for (const m of src.matchAll(/(?<![\w#.])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?=["'`;\s),}\]]|$)/g)) {
    let h = m[1];
    // skip things that are clearly not colors (e.g. "#123" in text is rare in code; accept the risk)
    if (h.length <= 4) h = h.slice(0, 3).split("").map((c) => c + c).join("");
    else h = h.slice(0, 6);
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    if (!ok(r, g, b)) bad.add("#" + m[1]);
  }
  for (const m of src.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
    if (!ok(+m[1], +m[2], +m[3])) bad.add(m[0] + ")");
  }
  for (const m of src.matchAll(/\b(?:hsla?)\(/g)) bad.add(m[0] + "...)");
  const named = src.match(/(?:color|background(?:-color)?|fill|stroke|border(?:-[a-z]+)?)\s*:\s*[^;"'{}]*\b(red|green|blue|white|black|gray|grey|yellow|orange|purple|pink|brown|cyan|magenta)\b/gi);
  if (named) named.forEach((n) => bad.add(n.trim()));
  return [...bad];
}

/* a framework block must be filled, and be byte-identical to a released copy. Returns the matching release or null. */
function verifyBlock(label, block, known, dir, errors) {
  const body = block[2];
  const hit = Object.entries(known).find(([, h]) => h === sha(body));
  if (!body.trim()) errors.push(`the ${label} block is empty: run node tools/bundle-app.mjs ${dir}`);
  else if (!hit) errors.push(`the ${label} copy differs from every released version: do not edit it, run node tools/bundle-app.mjs ${dir}`);
  return hit || null;
}

/* .js files under src/, as paths like "src/a/b.js" */
function srcFiles(dir) {
  const out = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk(rel + "/" + e.name);
      else if (e.name.endsWith(".js")) out.push(rel + "/" + e.name);
    }
  };
  if (existsSync(join(dir, "src"))) walk("src");
  return out;
}

export function checkApp(dir) {
  const errors = [], warnings = [], info = [];
  const id = basename(resolve(dir));
  const mPath = join(dir, "manifest.json"), hPath = join(dir, "index.html");
  if (!existsSync(mPath)) errors.push("missing manifest.json");
  if (!existsSync(hPath)) errors.push("missing index.html");
  if (errors.length) return { id, errors, warnings };

  const extra = readdirSync(dir).filter((f) => !["manifest.json", "index.html", "README.md", "LICENSE", "src"].includes(f) && !f.startsWith("."));
  if (extra.length) warnings.push("extra files are not shipped: " + extra.join(", "));

  let m;
  try { m = JSON.parse(readFileSync(mPath, "utf8")); } catch (e) { return { id, errors: ["manifest.json is not valid JSON: " + e.message], warnings }; }
  if (!SPECS.includes(m.spec)) errors.push(`spec must be one of ${SPECS.join(", ")}`);
  if (typeof m.id !== "string" || !/^[a-z0-9-]{3,32}$/.test(m.id)) errors.push("id must be 3-32 chars of a-z, 0-9, -");
  else if (m.id !== id) errors.push(`id "${m.id}" must match the folder name "${id}"`);
  const chars = (s) => Array.from(String(s || ""));
  if (!m.name || chars(m.name).length > 8) errors.push("name must be 1-8 characters");
  if (chars(m.glyph).length !== 1) errors.push("glyph must be exactly one character");
  if (m.category !== undefined) {
    if (typeof m.category !== "string" || !CATEGORIES.includes(m.category)) errors.push(`category must be one of ${CATEGORIES.join(", ")}`);
  } else info.push("no category: the store files it under Other");
  if (m.icon !== undefined) {
    const okIcon = Array.isArray(m.icon) && m.icon.length === 16 && m.icon.every((r) => typeof r === "string" && /^[.0-3]{16}$/.test(r));
    if (!okIcon) errors.push('icon must be 16 strings of 16 characters, each one of ".0123"');
  }
  for (const f of ["name", "glyph", "description"]) if (EMOJI.test(String(m[f] || ""))) errors.push(`${f} contains emoji`);
  /* optional localized store text: {"en": {"name", "description"}, "zh": {...}}, same rules as the defaults */
  if (m.i18n !== undefined) {
    if (!m.i18n || typeof m.i18n !== "object" || Array.isArray(m.i18n)) errors.push('i18n must be an object like {"en": {"name": "...", "description": "..."}}');
    else for (const [lang, v] of Object.entries(m.i18n)) {
      if (!LANGS.includes(lang)) { errors.push(`i18n.${lang}: only ${LANGS.join(", ")} are supported`); continue; }
      if (!v || typeof v !== "object" || Array.isArray(v)) { errors.push(`i18n.${lang} must be an object`); continue; }
      for (const k of Object.keys(v)) if (!["name", "description"].includes(k)) errors.push(`i18n.${lang}.${k}: only name and description can be localized`);
      if (v.name !== undefined && (typeof v.name !== "string" || !v.name || chars(v.name).length > 8)) errors.push(`i18n.${lang}.name must be 1-8 characters`);
      if (v.description !== undefined && (typeof v.description !== "string" || !v.description || chars(v.description).length > 80)) errors.push(`i18n.${lang}.description must be 1-80 characters`);
      for (const f of ["name", "description"]) if (EMOJI.test(String(v[f] || ""))) errors.push(`i18n.${lang}.${f} contains emoji`);
    }
  } else info.push("no i18n in the manifest: zh + en names are recommended (SPEC.md)");
  if (typeof m.version !== "string" || !/^\d+\.\d+\.\d+$/.test(m.version)) errors.push("version must be MAJOR.MINOR.PATCH");
  if (!m.description || chars(m.description).length > 80) errors.push("description must be 1-80 characters");
  if (!m.author) errors.push("author is required");
  if (!LICENSES.includes(m.license)) errors.push(`license must be one of ${LICENSES.join(", ")}`);
  if (!Array.isArray(m.permissions)) errors.push("permissions must be an array");
  else {
    for (const p of m.permissions) if (!PERMISSIONS.includes(p)) errors.push(`unknown permission ${JSON.stringify(p)}: allowed are ${PERMISSIONS.join(", ")}`);
    if (new Set(m.permissions).size !== m.permissions.length) errors.push("permissions lists the same one twice");
    if (m.permissions.length && m.spec !== "lopda/1") errors.push('permissions need spec "lopda/1"');
  }
  if (m.released !== undefined || m.updated !== undefined) errors.push("released and updated are computed by tools/build-index.mjs from git; do not put them in the manifest");
  if (m.buttons !== undefined) {
    if (m.spec !== "lopda/1") errors.push('buttons needs spec "lopda/1"');
    else if (typeof m.buttons !== "boolean") errors.push("buttons must be true or false");
  }
  /* optional cheats for players and testers (SPEC.md 2.1): data the Terminal applies to the save */
  if (m.cheats !== undefined) {
    if (m.spec !== "lopda/1") errors.push('cheats need spec "lopda/1"');
    else {
      const r = cheatsApi().validate(m.cheats);
      if (!r.ok) for (const e of r.errors) errors.push(e);
    }
  }

  const size = statSync(hPath).size;
  const sizeKb = Math.round(size / 1024);
  info.push(`index.html ${sizeKb} KB`);
  if (size > 450 * 1024) warnings.push(`index.html is ${sizeKb} KB, over the 450 KB advice`);
  if (size > MAX_BYTES) errors.push(`index.html is ${size} bytes; the limit is ${MAX_BYTES}`);
  else if (size > WARN_BYTES) warnings.push(`index.html is ${kb(size)} KB, close to the ${kb(MAX_BYTES)} KB limit: move code into src/ (the bundler strips it), drop unused art or split the app`);
  info.push(`size ${kb(size)} KB of ${kb(MAX_BYTES)} KB`);
  let html = readFileSync(hPath, "utf8");
  /* src/ files bundled into data-src blocks: index.html must hold exactly the current files */
  const filled = fillSrc(html, dir);
  filled.errors.forEach((e) => errors.push(e));
  if (!filled.errors.length && filled.html !== html) errors.push("index.html is out of date with src/: run node tools/bundle-app.mjs " + dir);
  else if (filled.paths.length) info.push(`src bundled (${filled.paths.length} file${filled.paths.length > 1 ? "s" : ""})`);
  for (const f of srcFiles(dir)) if (!filled.paths.includes(f)) warnings.push(`${f} is not referenced by any data-src block`);
  /* a verified lo-3d.js / lo-game.js copy is reviewed once, upstream; only the app's own code is scanned */
  const block3d = html.match(LIB3D_BLOCK);
  const block = html.match(LIB_BLOCK);
  const hit3d = block3d && verifyBlock("lo-3d", block3d, LO_3D, dir, errors);
  const hit = block && verifyBlock("lo-game", block, LO_GAME, dir, errors);
  const blockT = html.match(LIBT_BLOCK);
  const hitT = blockT && verifyBlock("lo-title", blockT, LO_TITLE, dir, errors);
  const blockL = html.match(LIBL_BLOCK);
  const hitL = blockL && verifyBlock("lo-learn", blockL, LO_LEARN, dir, errors);
  /* lo-learn takes its letters from LoTitle.fontData(): with no title block there is no font block, and every
     letter it draws would be blank, so this is an error, not advice */
  if (hitL && !hitT) errors.push("the lo-learn block needs a data-lo-title block for its font: add an empty one and run the bundler");
  const blockC = html.match(LIBC_BLOCK);
  const hitC = blockC && verifyBlock("lo-course", blockC, LO_COURSE, dir, errors);
  /* lo-course is built on lo-learn (its rules, its buttons, its letters) and takes its font from the title block:
     without either block the app would break or draw blank letters, so both are errors, not advice */
  if (blockC && !blockL) errors.push("the lo-course block needs a data-lo-learn block: add an empty one and run the bundler");
  if (blockC && !blockT) errors.push("the lo-course block needs a data-lo-title block for its font: add an empty one and run the bundler");
  /* LoCourse reads LoLearn while the page loads, so its block has to be the later one */
  if (blockC && blockL && html.search(LIBC_BLOCK) < html.search(LIBL_BLOCK)) errors.push("the lo-course block must come after the data-lo-learn block");
  /* the font block must be exactly what the tool builds from this app's text: data, no code */
  const fb = html.match(FONT_BLOCK);
  if ((hit || hitT) && fb) {
    if (fb[0].replace(/^\n/, "") !== fontBlock(html, appIdOf(dir))) errors.push("the lo-font block is out of date or was edited: run node tools/bundle-app.mjs " + dir);
    else info.push("lo-font verified (" + (fb[0].match(/"glyphs":\{/) ? Object.keys(JSON.parse(fb[0].match(/(?:LoGame\.font\(|LO_FONT = |LoTitle\.font\()(\{.*\})\)?;/)[1]).glyphs).length : 0) + " glyphs)");
  }
  /* "1.5.0 min (sdk)" -> "1.5.0 verified (stripped)" */
  const said = (name, h) => `${name} ${h[0].replace(" (sdk)", "").replace(" min", "")} verified${/ min\b/.test(h[0]) ? " (stripped)" : ""}`;
  if (hit3d) info.push(said("lo-3d", hit3d));
  if (hit) info.push(said("lo-game", hit));
  if (hitT) info.push(said("lo-title", hitT));
  if (hitL) info.push(said("lo-learn", hitL));
  if (hitC) info.push(said("lo-course", hitC));
  if (hit3d) html = html.replace(block3d[0], "<script></script>");
  if ((hit || hitT) && fb) html = html.replace(fb[0], "");
  if (hit) html = html.replace(block[0], "<script></script>");
  if (hitT) html = html.replace(blockT[0], "<script></script>");
  if (hitL) html = html.replace(blockL[0], "<script></script>");
  if (hitC) html = html.replace(blockC[0], "<script></script>");
  /* a data-src opener is not an external script */
  html = html.replace(new RegExp(SRC_BLOCK.source, "g"), (m, p, body) => "<script>\n" + body + "</script>");
  const code = stripComments(html);
  for (const [re, msg] of FORBIDDEN) if (re.test(code)) errors.push("forbidden: " + msg);
  const colors = colorErrors(code);
  if (colors.length) errors.push("colors outside the palette: " + colors.slice(0, 8).join(", ") + (colors.length > 8 ? ` (+${colors.length - 8})` : ""));
  /* lo-game sets up the page and PAD; a lo-3d app is a framework app too (it paints a canvas the same way) */
  const usesFramework = Boolean(hit || hit3d);
  if (!usesFramework && !/height\s*:\s*100%/.test(code)) warnings.push("html/body should use height:100%");
  if (EMOJI.test(html)) warnings.push("contains emoji; the runtime will strip them");
  if (!usesFramework && !/\bPAD\./.test(code)) warnings.push("does not use PAD; fine if the app saves nothing");
  for (const mm of code.matchAll(/PAD\.sfx\(\s*["']([^"']*)["']/g)) if (!SOUNDS.includes(mm[1])) errors.push(`PAD.sfx("${mm[1]}") is not a known sound: ${SOUNDS.join(", ")}`);
  for (const mm of code.matchAll(/(PAD|game)\.ambience\(\s*["']([^"']*)["']/g)) if (!AMBIENCES.includes(mm[2])) errors.push(`${mm[1]}.ambience("${mm[2]}") is not a known ambience: ${AMBIENCES.join(", ")}`);
  /* PAD.on("tilt" | "shake" | "sound" | "link" | "help") is not a button: only press/release (or an unknown event name) counts;
     PAD.BUTTONS (the list of button names, lopda/1) means the app reads buttons too */
  const usesButtons = /PAD\.isDown\s*\(/.test(code) || /PAD\.BUTTONS\b/.test(code) || /PAD\.on\s*\(\s*(?!["'](?:tilt|shake|sound|link|help)["'])/.test(code);
  if (m.spec === "lopda/0" && /PAD\.(on|off|isDown|sfx)\s*\(|PAD\.(music|ambience|say|dict|BUTTONS)\b/.test(code)) errors.push('PAD.on/isDown/BUTTONS/sfx/music/ambience/say/dict need spec "lopda/1"');
  const usesFiles = /PAD\.(exportFile|importFile)\b/.test(code);
  if (usesFiles && !(Array.isArray(m.permissions) && m.permissions.includes("files"))) errors.push('PAD.exportFile/importFile need "permissions": ["files"] in manifest.json');
  if (!usesFiles && Array.isArray(m.permissions) && m.permissions.includes("files")) warnings.push('"files" is declared but PAD.exportFile/importFile are never used: drop it');
  /* tilt and the microphone (SPEC.md 6.4): PAD.motion / PAD.on("tilt"|"shake") need "motion", PAD.mic / PAD.on("sound") need "mic" */
  const perms = Array.isArray(m.permissions) ? m.permissions : [];
  const SENSE = { motion: [/PAD\.motion\b/, /PAD\.on\(\s*["'](tilt|shake)["']/], mic: [/PAD\.mic\b/, /PAD\.on\(\s*["']sound["']/] };
  for (const [perm, res] of Object.entries(SENSE)) {
    const uses = res.some((re) => re.test(code));
    const what = perm === "motion" ? 'PAD.motion and the "tilt" / "shake" events' : 'PAD.mic and the "sound" event';
    if (uses && !perms.includes(perm)) errors.push(`${what} need "permissions": ["${perm}"] in manifest.json`);
    if (!uses && perms.includes(perm)) warnings.push(`"${perm}" is declared but ${what} are never used: drop it`);
  }
  /* notes (SPEC.md 6.5): PAD.notes needs "notes" */
  const usesNotes = /PAD\.notes\b/.test(code);
  if (usesNotes && !perms.includes("notes")) errors.push('PAD.notes.append needs "permissions": ["notes"] in manifest.json');
  if (!usesNotes && perms.includes("notes")) warnings.push('"notes" is declared but PAD.notes.append is never used: drop it');
  /* the camera (SPEC.md 6.6): PAD.camera needs "camera" */
  const usesCamera = /PAD\.camera\b/.test(code);
  if (usesCamera && !perms.includes("camera")) errors.push('PAD.camera.snap needs "permissions": ["camera"] in manifest.json');
  if (!usesCamera && perms.includes("camera")) warnings.push('"camera" is declared but PAD.camera.snap is never used: drop it');
  /* the player's word book (SPEC.md 6.7): PAD.dict.addWord / removeWord / inBook need "wordbook" */
  const usesWordbook = /PAD\.dict\.(addWord|removeWord|inBook)\b/.test(code);
  if (usesWordbook && !perms.includes("wordbook")) errors.push('PAD.dict.addWord/removeWord/inBook need "permissions": ["wordbook"] in manifest.json');
  if (!usesWordbook && perms.includes("wordbook")) warnings.push('"wordbook" is declared but PAD.dict.addWord/removeWord/inBook are never used: drop it');
  /* the link (SPEC.md 6.8): PAD.link needs "link" */
  const usesLink = /PAD\.link\b/.test(code);
  if (usesLink && !perms.includes("link")) errors.push('PAD.link needs "permissions": ["link"] in manifest.json');
  if (!usesLink && perms.includes("link")) warnings.push('"link" is declared but PAD.link is never used: drop it');
  if (usesButtons && m.buttons !== true) warnings.push('uses PAD.on but "buttons" is not true, so the chin buttons stay hidden (keyboard still works)');
  return { id, errors, warnings, info };
}

/* what the command line prints for these folders, and its exit code; the tests call this in their own process,
   since starting a process costs a few seconds of tools/lo-game-lib.mjs setup each time (CONTRIBUTING.md, "CI time") */
export function report(dirs) {
  let failed = 0;
  const lines = [];
  for (const d of dirs) {
    const r = checkApp(d);
    const ok = r.errors.length === 0;
    if (!ok) failed++;
    lines.push(`${ok ? "PASS" : "FAIL"}  ${r.id}`);
    r.errors.forEach((e) => lines.push(`  error: ${e}`));
    r.warnings.forEach((w) => lines.push(`  warn:  ${w}`));
    (r.info || []).forEach((w) => lines.push(`  info:  ${w}`));
  }
  return { code: failed ? 1 : 0, out: lines.length ? lines.join("\n") + "\n" : "" };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2);
  if (!dirs.length) { console.error("usage: node tools/check-app.mjs registry/apps/<id> [...]"); process.exit(2); }
  const r = report(dirs);
  process.stdout.write(r.out);
  process.exit(r.code);
}
