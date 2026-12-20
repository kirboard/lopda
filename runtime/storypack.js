/*
 * Lo-PDA runtime: a story pack for the theater (剧场), found in whatever the player imported. Pure functions, no DOM.
 *
 * Stories come in several shapes (docs/design/theater.md section 5):
 *   - a .lostory or .zip: story.json (compiled Ink), or story.zh.json + story.en.json, or story.ink and the .ink files it
 *     INCLUDEs, with pictures and sounds in folders beside it
 *   - an Inky "export for web" folder zipped: story.js holds `var storyContent = {...};`, pictures where its tags say
 *   - a lone .json (compiled Ink) or .ink file: a story with no pictures
 * This file only finds and checks things. The Ink engine (runtime/vendor/inkjs, MIT) compiles and runs; the theater
 * dithers pictures and stores everything.
 *
 *   LopdaStoryPack.fromFiles(files) -> pack      files: [{path, text?}] with text read for .json/.ink/.js only
 *     pack = {stories: {zh?, en?, any?}: {kind: "json"|"ink", path, text}, inks: {path: text}, assets: [path], issues: [{code, ...}]}
 *   LopdaStoryPack.pick(pack, lang) -> the story for that language, else the other one, else any
 *   LopdaStoryPack.fromInkyJs(text) -> JSON text | null      Inky's story.js
 *   LopdaStoryPack.inkVersion(jsonText) -> number | null     read from the header without parsing it all
 *   LopdaStoryPack.versionOk(v) -> "ok" | "old" | "new"      inkjs 2.4 reads format 18 to 21
 *   LopdaStoryPack.resolve(fromPath, ref, assets) -> path | null   a tag's path, relative to the story file
 *   LopdaStoryPack.scan(jsonText) -> {chars, longest, lines, externals, tags}   what a compiled story says and calls
 *   LopdaStoryPack.report(scan, opts) -> {tags: {kind: n}, unknown: {name: n}, missing: [paths], noGlyph: [ch], warnings: [code]}
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  var INK_MIN = 18, INK_MAX = 21;
  var PICTURE = /\.(png|jpe?g|gif|webp|bmp)$/i, SOUND = /\.(mp3|m4a|aac|wav|ogg|oga|opus)$/i;

  function norm(p) {
    var parts = String(p || "").replace(/\\/g, "/").split("/"), out = [];
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i];
      if (!s || s === ".") continue;
      if (s === "..") { if (out.length) out.pop(); continue; }
      out.push(s);
    }
    return out.join("/");
  }
  function dir(p) { var n = norm(p), i = n.lastIndexOf("/"); return i < 0 ? "" : n.slice(0, i); }
  function base(p) { var n = norm(p), i = n.lastIndexOf("/"); return n.slice(i + 1); }
  function junk(p) { return /(^|\/)(__MACOSX|\.DS_Store|\.git)(\/|$)/.test(p) || /(^|\/)\._/.test(p); }

  function fromInkyJs(text) {
    var m = /^\s*(?:var|let|const)\s+storyContent\s*=\s*/.exec(String(text || ""));
    if (!m) return null;
    var body = String(text).slice(m[0].length).replace(/;\s*$/, "");
    var first = body.replace(/^\s+/, "").charAt(0);
    return first === "{" ? body : null;
  }

  function inkVersion(jsonText) {
    var m = /"inkVersion"\s*:\s*(\d+)/.exec(String(jsonText || "").slice(0, 200));
    return m ? +m[1] : null;
  }
  function versionOk(v) { return v == null ? "old" : v < INK_MIN ? "old" : v > INK_MAX ? "new" : "ok"; }

  /* which language a story file is for: story.zh.json, chitu_en.ink, en/story.json */
  function langOf(path) {
    var n = norm(path).toLowerCase(), b = base(n);
    var m = /[._-](zh|en)(?:[._-][a-z]+)?\.(json|ink|js)$/.exec(b);
    if (m) return m[1];
    var d = dir(n).split("/");
    for (var i = d.length - 1; i >= 0; i--) if (d[i] === "zh" || d[i] === "en") return d[i];
    return "any";
  }

  /* An .ink that some other .ink INCLUDEs is not a story of its own */
  function includes(text) {
    var out = [], re = /^\s*INCLUDE\s+(.+?)\s*$/gm, m;
    while ((m = re.exec(text))) out.push(m[1]);
    return out;
  }

  function fromFiles(files) {
    var pack = { stories: {}, inks: {}, assets: [], issues: [] };
    var jsons = [], inkPaths = [], included = {};
    for (var i = 0; i < files.length; i++) {
      var f = files[i], p = norm(f.path);
      if (!p || junk(p)) continue;
      if (/\.ink$/i.test(p) && f.text != null) {
        pack.inks[p] = f.text; inkPaths.push(p);
        var inc = includes(f.text);
        for (var j = 0; j < inc.length; j++) included[norm(dir(p) + "/" + inc[j])] = true;
      } else if (/\.json$/i.test(p) && f.text != null) {
        if (inkVersion(f.text) != null) jsons.push({ path: p, text: f.text });
      } else if (/\.js$/i.test(p) && f.text != null) {
        var j2 = fromInkyJs(f.text);
        if (j2) jsons.push({ path: p, text: j2 });
      } else if (PICTURE.test(p) || SOUND.test(p) || /\.(mml|txt)$/i.test(p)) {
        pack.assets.push(p);
      }
    }
    /* a compiled story wins over its source; a source is compiled on import (the theater loads the compiler then) */
    function put(lang, s) {
      var have = pack.stories[lang];
      if (!have || (have.kind === "ink" && s.kind === "json") || (have.kind === s.kind && s.path.length < have.path.length)) pack.stories[lang] = s;
    }
    for (var k = 0; k < jsons.length; k++) {
      var v = inkVersion(jsons[k].text), ok = versionOk(v);
      if (ok !== "ok") { pack.issues.push({ code: "ink-" + ok, path: jsons[k].path, version: v }); continue; }
      put(langOf(jsons[k].path), { kind: "json", path: jsons[k].path, text: jsons[k].text, version: v });
    }
    for (var n = 0; n < inkPaths.length; n++) {
      if (included[inkPaths[n]]) continue;
      put(langOf(inkPaths[n]), { kind: "ink", path: inkPaths[n], text: pack.inks[inkPaths[n]] });
    }
    if (!pack.stories.zh && !pack.stories.en && !pack.stories.any) pack.issues.push({ code: "no-story" });
    return pack;
  }

  function pick(pack, lang) {
    var s = pack.stories;
    var other = lang === "zh" ? "en" : "zh";
    return s[lang] || s.any || s[other] || null;
  }

  /* A tag's path, relative to the story file, then from the pack's top, then by file name alone (people zip folders
     one level deeper than they wrote the paths). Case is ignored as a last try: Windows authors, phones that are not. */
  function resolve(fromPath, ref, assets) {
    if (!ref) return null;
    var r = String(ref).replace(/^\w+:\/\/[^\/]*\//, "").replace(/[?#].*$/, "");
    try { r = decodeURIComponent(r); } catch (e) { /* keep it */ }
    var tries = [norm(dir(fromPath) + "/" + r), norm(r)], i, k;
    for (i = 0; i < tries.length; i++) if (assets.indexOf(tries[i]) >= 0) return tries[i];
    var lower = [];
    for (k = 0; k < assets.length; k++) lower.push(assets[k].toLowerCase());
    for (i = 0; i < tries.length; i++) { var at = lower.indexOf(tries[i].toLowerCase()); if (at >= 0) return assets[at]; }
    var b = base(r).toLowerCase(), hits = [];
    for (k = 0; k < assets.length; k++) if (base(assets[k]).toLowerCase() === b) hits.push(assets[k]);
    return hits.length === 1 ? hits[0] : null;
  }

  /* What a compiled story shows and calls, read from the JSON alone, without running it: text is "^..." strings,
     tags are {"#": "..."} (and, since ink 1.1, text between "#" and "/#" markers), external calls are {"x()": name}. */
  function scan(jsonText) {
    var data = JSON.parse(jsonText);
    var chars = {}, longest = 0, lines = 0, externals = {}, tags = [];
    var inTag = false, tagBuf = "";
    function text(t) {
      lines++;
      if (t.length > longest) longest = t.length;
      for (var i = 0; i < t.length; i++) {
        var c = t.charCodeAt(i), ch = t.charAt(i);
        if (c >= 0xD800 && c <= 0xDBFF && i + 1 < t.length) { ch = t.slice(i, i + 2); i++; }
        chars[ch] = (chars[ch] || 0) + 1;
      }
    }
    function walk(x) {
      if (typeof x === "string") {
        if (x === "#") { inTag = true; tagBuf = ""; return; }
        if (x === "/#") { inTag = false; tags.push(tagBuf); return; }
        if (x.charAt(0) === "^") { if (inTag) tagBuf += x.slice(1); else text(x.slice(1)); }
        return;
      }
      if (!x || typeof x !== "object") return;
      if (Object.prototype.toString.call(x) === "[object Array]") { for (var i = 0; i < x.length; i++) walk(x[i]); return; }
      if (typeof x["#"] === "string") tags.push(x["#"]);
      if (typeof x["x()"] === "string") externals[x["x()"]] = true;
      for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k) && k !== "#") walk(x[k]);
    }
    walk(data.root);
    if (data.listDefs) walk(data.listDefs);
    return { chars: chars, longest: longest, lines: lines, externals: Object.keys(externals), tags: tags };
  }

  /* The import report: what the theater will show, what it skips, what is missing.
     opts {parse: LopdaInkTags.parse, hasGlyph(ch) -> bool, assets, from: the story's path} */
  function report(sc, opts) {
    var out = { tags: {}, unknown: {}, missing: [], noGlyph: [], warnings: [], externals: sc.externals.slice() };
    var seenMissing = {};
    for (var i = 0; i < sc.tags.length; i++) {
      var t = opts.parse(sc.tags[i]);
      if (t.kind === "unknown") { out.unknown[t.name] = (out.unknown[t.name] || 0) + 1; continue; }
      out.tags[t.kind] = (out.tags[t.kind] || 0) + 1;
      var src = t.src;
      if (src && opts.assets) {
        if (!resolve(opts.from || "", src, opts.assets) && !seenMissing[src]) { seenMissing[src] = true; out.missing.push(src); }
        else if (/\.(ogg|oga|opus)$/i.test(src) && out.warnings.indexOf("ogg") < 0) out.warnings.push("ogg");
      }
    }
    if (opts.hasGlyph) {
      for (var ch in sc.chars) {
        if (!Object.prototype.hasOwnProperty.call(sc.chars, ch)) continue;
        if (/^\s$/.test(ch) || ch.charCodeAt(0) < 32) continue;
        if (!opts.hasGlyph(ch)) out.noGlyph.push(ch);
      }
      out.noGlyph.sort();
    }
    if (sc.longest > 400) out.warnings.push("long-lines");
    if (out.externals.length) out.warnings.push("externals");
    return out;
  }

  root.LopdaStoryPack = {
    fromFiles: fromFiles, pick: pick, fromInkyJs: fromInkyJs, inkVersion: inkVersion, versionOk: versionOk,
    resolve: resolve, scan: scan, report: report, langOf: langOf, norm: norm, INK_MIN: INK_MIN, INK_MAX: INK_MAX
  };
})(typeof self !== "undefined" ? self : this);
