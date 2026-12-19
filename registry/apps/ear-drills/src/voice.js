/* 金耳朵 / Gold Ear: the piano. Each note is rendered once into a buffer and kept: a struck string as a sum of its
   partials, each a little sharp of a whole multiple (a real string is stiff), the high ones dying faster than the
   low, with two strings a hair apart for the slow beating a piano's unison has. A low note rings longer than a high
   one. It is the app's own AudioContext, made on the first tap: PAD.music has three tonal voices and a chord here has
   up to five, so the runtime's chip is only the fallback when no AudioContext can be made. It does not follow the
   runtime's volume (SPEC.md 4), so it stays quiet and has its own three levels.
   MIT License. Copyright (c) 2026 Haowei Wu. */
var Voice = (function () {
  "use strict";
  var ctx = null, master = null, cache = {}, playing = [], level = 1, fellBack = false, timers = [];
  var LEVELS = [0.35, 0.6, 0.9];
  var LEN = 3.2;                       /* seconds of each buffer; a note is cut with a release before that */
  var NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];

  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function wake() {
    if (!ctx || ctx.state === "closed") return false;
    if (ctx.state === "suspended" || ctx.state === "interrupted") {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { return false; }
    }
    return true;
  }
  function ensure() {
    if (ctx) return wake() ? ctx : null;
    var AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = LEVELS[level];
      master.connect(ctx.destination);
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
      ctx = null; master = null;
      return null;
    }
    return wake() ? ctx : null;
  }

  /* one note's samples: up to 12 partials under 6 kHz, each turned by a rotating phasor (no Math.sin per sample).
     Partial n is n f sqrt(1 + B n^2) with B growing up the keyboard; it starts at 1 / n^1.1 for a mellow hammer, and
     decays in t60 / (1 + 0.5 (n - 1)) seconds, t60 being 4 s at 100 Hz and shorter higher up. A 3 ms attack keeps
     the start from clicking; a 2 ms thump of the lowest partials doubled gives the strike. */
  function render(m, sr) {
    var n = Math.floor(LEN * sr), out = new Float32Array(n), f = freq(m);
    var t60 = Math.max(0.9, Math.min(5, 4 * Math.pow(100 / f, 0.45)));
    var B = 0.00012 * Math.pow(2, (m - 48) / 24);
    var att = Math.floor(0.003 * sr);
    [-0.8, 0.8].forEach(function (cents, s) {
      var fs = f * Math.pow(2, cents / 1200);
      for (var p = 1; p <= 12; p++) {
        var fp = fs * p * Math.sqrt(1 + B * p * p);
        if (fp > Math.min(6000, sr * 0.45)) break;
        var amp = 0.5 / Math.pow(p, 1.1) * (s ? 0.9 : 1);
        if (p === 1 && m < 48) amp *= 0.8;          /* low notes: less fundamental, more body */
        var tp = t60 / (1 + 0.5 * (p - 1)), dec = Math.pow(0.001, 1 / (tp * sr));
        var w = 2 * Math.PI * fp / sr, cr = Math.cos(w), ci = Math.sin(w), re = 1, im = 0, a = amp;
        /* each string starts at its own phase, so the two never cancel at the strike */
        var ph = (p * 0.37 + s * 0.5) * Math.PI;
        re = Math.cos(ph); im = Math.sin(ph);
        for (var i = 0; i < n; i++) {
          out[i] += a * im;
          var r2 = re * cr - im * ci;
          im = re * ci + im * cr; re = r2;
          a *= dec;
          if ((i & 1023) === 1023) { var g = Math.sqrt(re * re + im * im); re /= g; im /= g; }
        }
      }
    });
    var peak = 0, i;
    for (i = 0; i < n; i++) {
      if (i < att) out[i] *= i / att;
      if (Math.abs(out[i]) > peak) peak = Math.abs(out[i]);
    }
    /* the last 80 ms fade out, so a long-held note ends softly rather than cutting */
    var tail = Math.floor(0.08 * sr);
    for (i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
    if (peak > 0) for (i = 0; i < n; i++) out[i] /= peak;
    return out;
  }
  function bufferFor(m) {
    if (cache[m]) return cache[m];
    /* rendered at 22.05 kHz: every partial is under 6 kHz, and half the rate is half the work on a phone */
    var sr = 22050, buf;
    try { buf = ctx.createBuffer(1, Math.floor(LEN * sr), sr); } catch (e) { sr = ctx.sampleRate; buf = ctx.createBuffer(1, Math.floor(LEN * sr), sr); }
    buf.getChannelData(0).set(render(m, sr));
    cache[m] = buf;
    return buf;
  }

  function hush() {
    timers.forEach(clearTimeout);
    timers = [];
    if (fellBack) {
      fellBack = false;
      try { if (typeof PAD !== "undefined" && PAD.music && PAD.music.stop) PAD.music.stop(); } catch (e) {}
    }
    if (!ctx) { playing = []; return; }
    var t = ctx.currentTime;
    playing.forEach(function (p) {
      try { p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, 0.02); p.src.stop(t + 0.12); } catch (e) {}
    });
    playing = [];
  }

  /* no AudioContext: the chip's pulse plays the same notes one after another, quietly, so a tap still answers */
  function fallback(events) {
    if (typeof PAD === "undefined" || !PAD.music || !PAD.music.play) return false;
    var text = "@2 v5 l8";
    events.forEach(function (e) {
      e.notes.forEach(function (m) {
        if (m >= 12 && m <= 107) text += " o" + (Math.floor(m / 12) - 1) + " " + NAMES[m % 12];
      });
      text += " r";
    });
    try { PAD.music.play({ bpm: 240, p1: text }, { loop: false }); fellBack = true; return true; } catch (e) { return false; }
  }

  /* events: [{at, notes, dur, gap?}] in seconds from now; dur is how long the notes are held before the damper,
     gap spreads a chord's notes one after another (an arpeggio). Anything still sounding stops first. Returns the
     seconds until the last note is struck, or -1 when nothing could play. */
  function play(events) {
    hush();
    if (!ensure()) return fallback(events) ? 0 : -1;
    var t0 = ctx.currentTime + 0.04, last = 0;
    events.forEach(function (e) {
      var per = 0.3 / Math.sqrt(Math.max(1, e.notes.length));
      e.notes.forEach(function (m, k) {
        var at = t0 + e.at + (e.gap || 0) * k, end = t0 + e.at + e.dur;
        if (e.gap) end += e.gap * (e.notes.length - 1);
        var src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = bufferFor(m);
        g.gain.setValueAtTime(per, at);
        g.gain.setTargetAtTime(0, Math.max(at, end), 0.06);
        src.connect(g);
        g.connect(master);
        src.start(at);
        src.stop(Math.min(at + LEN, Math.max(at, end) + 0.5));
        playing.push({ src: src, g: g });
        last = Math.max(last, at - t0);
      });
    });
    return last;
  }
  /* render the buffers of these notes ahead, so the first tap on a new question does not wait on them */
  function warm(notes) {
    if (!ctx) return;
    notes.forEach(function (m) { bufferFor(m); });
  }
  function setLevel(n) {
    level = Math.max(0, Math.min(2, n | 0));
    if (master) master.gain.value = LEVELS[level];
  }
  /* timers that belong to a sequence (the cadence's answer prompt) are dropped with it */
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  if (typeof document !== "undefined") document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    hush();
    if (ctx && ctx.suspend) { try { ctx.suspend(); } catch (e) {} }
  });

  return { play: play, stop: hush, warm: warm, setLevel: setLevel, later: later, render: render,
    level: function () { return level; }, live: function () { return !!ctx; } };
})();
