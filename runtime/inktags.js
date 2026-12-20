/*
 * Lo-PDA runtime: what the theater (剧场) reads from an Ink story's tags and lines. Pure functions on strings, no DOM.
 *
 * Ink (inkle, MIT) runs the story: text, choices, variables. It hands every tag to the player as a plain string and
 * leaves pictures, sound and styling to it. Stories found online follow a few conventions, so the theater reads them
 * all (docs/design/theater.md section 4):
 *   - Lo-PDA's own tags: bg, show, hide, dim, fade, music, sfx, ambience, weather, sms, chapter, end, speaker
 *   - Inky's web export template: IMAGE, BACKGROUND, AUDIO, AUDIOLOOP, CLASS, CLEAR, RESTART, UNCLICKABLE (on a choice),
 *     and the story-wide author, theme
 *   - community templates' aliases: IMG, PICTURE, PIC, BG, BACKGROUND_IMAGE
 * A tag it does not know is kept as {kind: "unknown"} so the import report can say what was left out.
 *
 *   LopdaInkTags.parse(tag) -> {kind, ...}                       one tag
 *   LopdaInkTags.speaker(line) -> {who, text}                    "薛星文：台词" / "Anna: Hello." -> who; else who null
 *   LopdaInkTags.runs(text) -> [{t, em?, strong?, u?} | {br: true}]   the few inline tags kept; everything else is text
 *   LopdaInkTags.plain(text) -> string                           runs without styling, for measuring and the backlog
 *   LopdaInkTags.MOODS                                           the theater's built-in chip-tune moods
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function (root) {
  "use strict";

  var MOODS = ["calm", "tense", "sad", "night", "spy", "warm"];
  var POSITIONS = { left: "left", l: "left", center: "center", centre: "center", middle: "center", c: "center", right: "right", r: "right" };
  var AMBIENCES = ["rain", "waves", "waterfall", "wind", "fire", "stream"];

  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }
  function words(s) { s = trim(s); return s ? s.split(/\s+/) : []; }
  function num(s, lo, hi, dflt) {
    var n = parseFloat(s);
    if (!isFinite(n)) return dflt;
    return Math.max(lo, Math.min(hi, n));
  }
  function isOff(v) { return /^(off|none|stop|null|-)$/i.test(trim(v)); }

  /* the first path-like token of a value: Inky template's IMAGE takes "path left 40% "alt" caption"; a quoted path keeps its spaces */
  function firstPath(v) {
    v = trim(v);
    var q = /^"([^"]*)"/.exec(v) || /^'([^']*)'/.exec(v);
    if (q) return q[1];
    return words(v)[0] || "";
  }
  function isFile(v) { return /\.(png|jpe?g|gif|webp|bmp|mp3|m4a|aac|wav|ogg|oga|opus|mml|txt)$/i.test(trim(v)); }

  /* "名字 left slide" / "name at right" -> {who, at, slide}; the name may hold spaces when quoted */
  function figure(v) {
    v = trim(v);
    var who, rest;
    var q = /^"([^"]+)"\s*(.*)$/.exec(v) || /^'([^']+)'\s*(.*)$/.exec(v);
    if (q) { who = q[1]; rest = words(q[2]); }
    else { var w = words(v); who = w.shift() || ""; rest = w; }
    var out = { who: who, at: null, slide: false };
    for (var i = 0; i < rest.length; i++) {
      var k = rest[i].toLowerCase();
      if (POSITIONS[k]) out.at = POSITIONS[k];
      else if (k === "slide" || k === "slides") out.slide = true;
    }
    return out;
  }

  function parse(tag) {
    var raw = trim(tag);
    if (!raw) return { kind: "empty" };
    var colon = raw.indexOf(":");
    var prop = (colon >= 0 ? raw.slice(0, colon) : raw).replace(/\s+/g, "_").toLowerCase();
    var val = colon >= 0 ? trim(raw.slice(colon + 1)) : "";
    if (colon < 0) {
      /* bare words */
      if (prop === "clear") return { kind: "clear" };
      if (prop === "restart") return { kind: "restart" };
      if (prop === "unclickable") return { kind: "unclickable" };
      if (prop === "sms") return { kind: "sms" };
      /* "bg-forest" style and the like: unknown, reported */
      return { kind: "unknown", name: raw };
    }
    switch (prop) {
      case "bg": case "background": case "background_image":
        return { kind: "bg", src: isOff(val) ? null : firstPath(val) };
      case "image": case "img": case "picture": case "pic":
        return { kind: "image", src: firstPath(val) };
      case "show": {
        var f = figure(val);
        return f.who ? { kind: "show", who: f.who, at: f.at || "center", slide: f.slide } : { kind: "unknown", name: raw };
      }
      case "hide": {
        var h = figure(val);
        return h.who ? { kind: "hide", who: h.who, slide: h.slide } : { kind: "hide", who: null, slide: false };
      }
      case "dim":
        return { kind: "dim", who: figure(val).who || null };
      case "fade": {
        var m = val.toLowerCase().replace(/\s+/g, "-");
        if (m === "out" || m === "in" || m === "slow-out" || m === "slow-in") return { kind: "fade", mode: m };
        return { kind: "fade", mode: "out" };
      }
      case "music": case "audioloop": case "bgm":
        if (isOff(val)) return { kind: "music", src: null, mood: null };
        if (prop === "music" && MOODS.indexOf(val.toLowerCase()) >= 0) return { kind: "music", src: null, mood: val.toLowerCase() };
        return { kind: "music", src: firstPath(val), mood: null };
      case "sfx": case "audio": case "sound": case "se": {
        var s = firstPath(val);
        if (prop !== "audio" && !isFile(s)) return { kind: "sfx", name: s.toLowerCase(), src: null };
        return { kind: "sfx", name: null, src: s };
      }
      case "ambience": case "ambient": {
        var a = words(val);
        if (!a.length || isOff(a[0])) return { kind: "ambience", name: null, level: 0 };
        var name = a[0].toLowerCase();
        if (AMBIENCES.indexOf(name) < 0) return { kind: "unknown", name: raw };
        return { kind: "ambience", name: name, level: num(a[1], 0, 1, 0.5) };
      }
      case "weather": {
        var wv = words(val);
        if (!wv.length || isOff(wv[0])) return { kind: "weather", name: null, level: 0 };
        var wn = wv[0].toLowerCase();
        if (wn !== "rain" && wn !== "snow") return { kind: "unknown", name: raw };
        return { kind: "weather", name: wn, level: Math.round(num(wv[1], 1, 3, 2)) };
      }
      case "chapter": {
        var parts = val.split(/\s*[\/|｜]\s*/);
        return { kind: "chapter", title: trim(parts[0]), sub: trim(parts.slice(1).join(" / ")) };
      }
      case "end": case "ending":
        return { kind: "end", title: val };
      case "speaker": case "who": case "name":
        return { kind: "speaker", who: val || null };
      case "sms": case "text_message":
        return { kind: "sms", who: val || null };
      case "class": case "theme": case "author": case "title": case "lang": case "language":
        return { kind: "meta", name: prop, value: val };
      default:
        return { kind: "unknown", name: prop };
    }
  }

  /* A speaker name ahead of the line: CJK names before a full-width colon, Latin names of at most three words before ": ".
     Kept short and free of sentence punctuation, so "注意：前方施工" with a long lead-in, or "Note, she said: ..." stay text. */
  var CJK_NAME = /^([^\s:：,，。.!！?？"“”'‘’()（）\[\]【】]{1,10})：\s*([\s\S]+)$/;
  var LATIN_NAME = /^([A-Z][A-Za-z0-9'\-]*(?: [A-Za-z0-9'\-]+){0,2}): ([\s\S]+)$/;
  function speaker(line) {
    var s = String(line == null ? "" : line);
    var lead = /^\s*/.exec(s)[0];
    var body = s.slice(lead.length);
    var m = CJK_NAME.exec(body) || LATIN_NAME.exec(body);
    if (!m) return { who: null, text: s };
    return { who: m[1], text: m[2] };
  }

  /* ---------- inline text ---------- */
  var NAMED = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’" };
  function entities(s) {
    return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, function (all, e) {
      if (e.charAt(0) === "#") {
        var n = e.charAt(1) === "x" || e.charAt(1) === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        if (!isFinite(n) || n <= 0 || n > 0x10FFFF) return "";
        try { return String.fromCodePoint ? String.fromCodePoint(n) : String.fromCharCode(n); } catch (er) { return ""; }
      }
      var v = NAMED[e.toLowerCase()];
      return v == null ? all : v;
    });
  }
  var DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|svg|math|template|noscript)\b[\s\S]*?<\/\1\s*>/gi;
  var STYLE = { i: "em", em: "em", cite: "em", b: "strong", strong: "strong", u: "u", ins: "u" };

  /* Story text may carry HTML because Inky's web template shows it as HTML. Only <br>, <p> breaks and a few styles are
     kept; every other tag goes, its text stays. Nothing is ever set as HTML: the result is plain runs. */
  function runs(text) {
    var s = String(text == null ? "" : text).replace(DROP_WITH_CONTENT, "");
    var out = [], depth = { em: 0, strong: 0, u: 0 };
    var re = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)[^>]*?(\/?)\s*>|<!--[\s\S]*?-->/g, last = 0, m;
    function push(t) {
      if (!t) return;
      t = entities(t);
      var r = { t: t };
      if (depth.em) r.em = true;
      if (depth.strong) r.strong = true;
      if (depth.u) r.u = true;
      var prev = out[out.length - 1];
      if (prev && !prev.br && !!prev.em === !!r.em && !!prev.strong === !!r.strong && !!prev.u === !!r.u) prev.t += t;
      else out.push(r);
    }
    while ((m = re.exec(s))) {
      push(s.slice(last, m.index));
      last = re.lastIndex;
      if (!m[2]) continue; /* a comment */
      var name = m[2].toLowerCase(), closing = !!m[1];
      if (name === "br") { out.push({ br: true }); continue; }
      if (name === "p" || name === "div") { if (closing && out.length && !out[out.length - 1].br) out.push({ br: true }); continue; }
      var st = STYLE[name];
      if (st) depth[st] = Math.max(0, depth[st] + (closing ? -1 : (m[3] ? 0 : 1)));
    }
    push(s.slice(last));
    return out;
  }
  function plain(text) {
    var r = runs(text), s = "";
    for (var i = 0; i < r.length; i++) s += r[i].br ? "\n" : r[i].t;
    return s;
  }

  root.LopdaInkTags = { parse: parse, speaker: speaker, runs: runs, plain: plain, MOODS: MOODS, AMBIENCES: AMBIENCES };
})(typeof self !== "undefined" ? self : this);
