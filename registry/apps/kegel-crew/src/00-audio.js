/* 劲肛团 / Kegel Crew: the app's own sound.
   The cues to squeeze and to let go have to land on the beat the player hears, so the music is this file's own Web Audio
   sequencer (as the metronome and the strum course do), not PAD.music: every note and every cue is scheduled on the
   AudioContext clock, and the screen follows that same clock. The cost is that the runtime's volume does not reach it; the phone's own volume does.
   The context is made on the first real tap or key in the app (a key that reaches the app as a message from the runtime is
   not a gesture to the browser), and it is suspended whenever the page hides.
   Every instrument is synthesized here: sine, triangle and a filtered pulse, noise for the drums. No samples. */
var AU = (function () {
  "use strict";
  var ctx = null, master = null, bus = null, noiseBuf = null, echo = null, echoIn = null, revIn = null, revBuf = null;
  var timer = null, events = [], cursor = 0, start = 0, spb = 0.5, swing8 = 0, swing16 = 0, endBeat = 0;
  var LOOK = 0.16;   /* seconds of music scheduled ahead of the clock */

  function AC() { return typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext); }
  function make() {
    if (ctx) return ctx;
    var C = AC();
    if (!C) return null;
    try {
      ctx = new C();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = 0.62;
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
      ctx = null; master = null;
    }
    return ctx;
  }
  /* called from a real gesture: make the context, wake it and play one silent sample, which is what iOS wants */
  function unlock() {
    var c = make();
    if (!c) return false;
    try {
      if (c.state !== "running" && c.resume) { var p = c.resume(); if (p && p.catch) p.catch(function () {}); }
      var b = c.createBuffer(1, 1, c.sampleRate), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) {}
    return true;
  }
  function ready() { return !!ctx && ctx.state === "running"; }
  function now() { return ctx ? ctx.currentTime : 0; }
  /* what the phone says sits between the clock and the speaker */
  function latency() { return ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0; }
  /* the clock time being heard at performance.now() time `perf`: the output timestamp when the browser gives one,
     else the clock minus the latency it reports */
  function heard(perf) {
    if (!ctx) return perf / 1000;
    if (ctx.getOutputTimestamp) {
      try {
        var ts = ctx.getOutputTimestamp();
        if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (perf - ts.performanceTime) / 1000;
      } catch (e) {}
    }
    return ctx.currentTime - latency() + (perf - performance.now()) / 1000;
  }
  function has() { return !!ctx; }
  function sleep() { if (ctx && ctx.state === "running" && ctx.suspend) { try { ctx.suspend(); } catch (e) {} } }
  function wake() {
    if (ctx && ctx.state !== "running" && ctx.state !== "closed" && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  }

  function noise() {
    if (noiseBuf) return noiseBuf;
    var n = Math.floor(ctx.sampleRate * 0.5);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 12345;
    for (var i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 2147483648) - 1; }
    return noiseBuf;
  }
  /* a small room: 1.6 s of stereo noise falling away, a little darker as it goes */
  function room() {
    if (revBuf) return revBuf;
    var n = Math.floor(ctx.sampleRate * 1.6), seed = 777;
    revBuf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = revBuf.getChannelData(c), last = 0;
      for (var i = 0; i < n; i++) {
        seed = (seed * 1103515245 + 12345) >>> 0;
        var x = (seed / 2147483648) - 1, k = i / n;
        last = last + (x - last) * (0.9 - 0.6 * k);
        d[i] = last * Math.pow(1 - k, 2.6) * 0.5;
      }
    }
    return revBuf;
  }
  /* where a voice goes: placed left or right, and a share sent to the room and the echo */
  function route(g, out, o) {
    var last = g;
    if (o.pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); last = p; }
    last.connect(out);
    if (o.rev && revIn) { var r = ctx.createGain(); r.gain.value = o.rev; last.connect(r); r.connect(revIn); }
    if (o.echo && echoIn) { var e = ctx.createGain(); e.gain.value = o.echo; last.connect(e); e.connect(echoIn); }
    return last;
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function done(nodes) { return function () { nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} }); }; }
  function osc(type, f, t, stop, out) {
    var o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    o.connect(out); o.start(t); o.stop(stop);
    return o;
  }
  function noiseHit(t, type, f, q, peak, d, out) {
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise();
    fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    env(g, t, peak, 0.002, d);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.3); s.stop(t + d + 0.03);
    s.onended = done([s, fl, g]);
  }

  /* the electric piano behind "ep" (chords, a little left) and "epl" (a melody, in the middle) */
  function epAt(t, m, len, v, out, pan) {
    var g = ctx.createGain(), f = hz(m), d = Math.max(0.25, Math.min(1.8, len));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075 * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.03 * v, t + d * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    route(g, out, { pan: pan, rev: 0.35 });
    var a = osc("sine", f, t, t + d + 0.1, g);
    var g2 = ctx.createGain(); env(g2, t, 0.35, 0.003, d * 0.35); g2.connect(g);
    var b = osc("sine", f * 2, t, t + d + 0.1, g2);
    var g3 = ctx.createGain(); env(g3, t, 0.22, 0.001, 0.05); g3.connect(g);
    var c = osc("sine", f * 5.02, t, t + 0.08, g3);
    a.onended = done([a, b, c, g, g2, g3]);
  }

  /* ---- the instruments: (t seconds, midi, length seconds, velocity 0-1, out) ---- */
  var INS = {
    kick: function (t, m, len, v, out) {
      var g = ctx.createGain(), o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.07);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.3);
      env(g, t, 1.0 * v, 0.002, 0.32);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.36);
      o.onended = done([o, g]);
      noiseHit(t, "lowpass", 3000, 0.7, 0.14 * v, 0.01, out);
    },
    snare: function (t, m, len, v, out) {
      noiseHit(t, "bandpass", 1900, 0.8, 0.42 * v, 0.15, out);
      var g = ctx.createGain(), o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      env(g, t, 0.3 * v, 0.002, 0.09);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
      o.onended = done([o, g]);
    },
    clap: function (t, m, len, v, out) {
      for (var i = 0; i < 3; i++) noiseHit(t + i * 0.011, "bandpass", 1200, 1.4, 0.3 * v, i === 2 ? 0.13 : 0.012, out);
    },
    hat: function (t, m, len, v, out) { noiseHit(t, "highpass", 7200, 0.7, 0.16 * v, 0.032, out); },
    open: function (t, m, len, v, out) { noiseHit(t, "highpass", 6800, 0.7, 0.13 * v, 0.14, out); },
    shaker: function (t, m, len, v, out) { noiseHit(t, "bandpass", 5200, 1.1, 0.1 * v, 0.05, out); },
    /* the bass: a sawtooth behind a lowpass with a sine under it, short and punchy on the off-beats */
    bass: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.Q.value = 4;
      fl.frequency.setValueAtTime(1500, t); fl.frequency.exponentialRampToValueAtTime(380, t + Math.max(0.06, len * 0.8));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.005);
      g.gain.setValueAtTime(0.28 * v, Math.max(t + 0.01, end - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.02);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f, t, end + 0.05, fl);
      var sg = ctx.createGain(); sg.gain.value = 1.2; sg.connect(g);
      var b = osc("sine", f, t, end + 0.05, sg);
      a.onended = done([a, b, sg, fl, g]);
    },
    /* the pumping chord: three detuned saws that duck on every kick and swell back, as on a dance floor */
    pump: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len, peak = 0.035 * v;
      fl.type = "lowpass"; fl.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t);
      for (var k = 0; t + k * spb < end - 0.02; k++) {
        var tb = t + k * spb;
        g.gain.setValueAtTime(peak * 0.12, tb);
        g.gain.linearRampToValueAtTime(peak, tb + spb * 0.55);
      }
      g.gain.setValueAtTime(peak, end - 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
      fl.connect(g); g.connect(out);
      var os = [0.994, 1, 1.006].map(function (d) { return osc("sawtooth", f * d, t, end + 0.1, fl); });
      os[0].onended = done(os.concat([fl, g]));
    },
    /* an off-beat chord stab, bright and short */
    stab: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), d = Math.min(0.22, len);
      fl.type = "lowpass"; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(900, t + d);
      env(g, t, 0.05 * v, 0.003, d);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f * 0.997, t, t + d + 0.05, fl), b = osc("square", f * 1.003, t, t + d + 0.05, fl);
      a.onended = done([a, b, fl, g]);
    },
    /* a soft pad for the breaks and the cool-down */
    pad: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 1600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.045 * v, t + 0.3);
      g.gain.setValueAtTime(0.045 * v, Math.max(t + 0.31, end - 0.1));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.4);
      fl.connect(g); g.connect(out);
      var a = osc("sawtooth", f * 1.004, t, end + 0.45, fl), b = osc("triangle", f * 0.996, t, end + 0.45, fl);
      a.onended = done([a, b, fl, g]);
    },
    crash: function (t, m, len, v, out) { noiseHit(t, "highpass", 4500, 0.5, 0.16 * v, 1.3, out); },
    riser: function (t, m, len, v, out) {
      var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), d = Math.min(len, 4);
      s.buffer = noise(); s.loop = true;
      fl.type = "bandpass"; fl.Q.value = 2; fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(6000, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 * v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.02);
      s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.05);
      s.onended = done([s, fl, g]);
    },
    pluck: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m);
      fl.type = "lowpass"; fl.frequency.setValueAtTime(4000, t); fl.frequency.exponentialRampToValueAtTime(800, t + 0.15);
      env(g, t, 0.07 * v, 0.002, 0.18);
      fl.connect(g); g.connect(out);
      if (echoIn) g.connect(echoIn);
      var a = osc("square", f, t, t + 0.22, fl);
      a.onended = done([a, fl, g]);
    },
    /* the lead: three detuned saws and a square an octave down, a little vibrato on long notes, and a send to the echo */
    lead: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 3800; fl.Q.value = 1;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.008);
      g.gain.setValueAtTime(0.042 * v, Math.max(t + 0.02, end - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
      fl.connect(g); g.connect(out);
      if (echoIn) g.connect(echoIn);
      var os = [0.993, 1, 1.007].map(function (d) { return osc("sawtooth", f * d, t, end + 0.1, fl); });
      var lg = ctx.createGain(); lg.gain.value = 0.5; lg.connect(fl);
      os.push(osc("square", f / 2, t, end + 0.1, lg));
      var lfo = ctx.createOscillator(), dg = ctx.createGain();
      lfo.frequency.value = 5.8; dg.gain.setValueAtTime(0, t);
      if (len > 0.3) dg.gain.linearRampToValueAtTime(f * 0.006, t + 0.3);
      lfo.connect(dg); os.forEach(function (o) { dg.connect(o.frequency); }); lfo.start(t); lfo.stop(end + 0.1);
      os[0].onended = done(os.concat([lfo, dg, lg, fl, g]));
    },
    /* ---- the second palette: rounder, cleaner, made for songs rather than for a sound check ---- */
    /* an electric piano: a sine with its octave fading faster, a short bell on the strike, a slow wobble in the room */
    ep: function (t, m, len, v, out) { epAt(t, m, len, v, out, -0.25); },
    /* the same electric piano in the middle, for a melody */
    epl: function (t, m, len, v, out) { epAt(t, m, len, v, out, 0); },
    /* a house piano: five partials, each higher one quieter and shorter, slightly bright on the strike */
    piano: function (t, m, len, v, out) {
      var g = ctx.createGain(), f = hz(m), d = Math.max(0.2, Math.min(1.4, len)), nodes = [g];
      g.gain.value = 0.055 * v;
      route(g, out, { pan: -0.15, rev: 0.25 });
      [[1, 1, 1], [2, 0.45, 0.6], [3, 0.25, 0.45], [4, 0.12, 0.3], [5, 0.07, 0.2]].forEach(function (p) {
        var pg = ctx.createGain(); env(pg, t, p[1], 0.002, d * p[2] + 0.05); pg.connect(g);
        nodes.push(pg, osc(p[0] === 1 ? "triangle" : "sine", f * p[0] * (1 + p[0] * 0.0004), t, t + d + 0.1, pg));
      });
      nodes[2].onended = done(nodes);
    },
    /* a string section: two saws behind a soft lowpass, a slow bow and a late vibrato; in the room, wide */
    strings: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 1900; fl.Q.value = 0.3;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.024 * v, t + 0.18);
      g.gain.setValueAtTime(0.024 * v, Math.max(t + 0.19, end - 0.05));
      g.gain.linearRampToValueAtTime(0.0001, end + 0.3);
      fl.connect(g); route(g, out, { pan: (m % 2 ? 0.35 : -0.35), rev: 0.6 });
      var a = osc("sawtooth", f * 1.003, t, end + 0.35, fl), b = osc("sawtooth", f * 0.997, t, end + 0.35, fl);
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.004, t + 0.6);
      lfo.connect(lg); lg.connect(a.frequency); lg.connect(b.frequency); lfo.start(t); lfo.stop(end + 0.35);
      a.onended = done([a, b, lfo, lg, fl, g]);
    },
    /* a round bass: a sine for the weight, a triangle for the note and a little filtered square for the bite, plucked */
    bass2: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + Math.max(0.08, len);
      fl.type = "lowpass"; fl.Q.value = 2;
      fl.frequency.setValueAtTime(1100, t); fl.frequency.exponentialRampToValueAtTime(320, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.26 * v, t + 0.09);
      g.gain.setValueAtTime(0.26 * v, Math.max(t + 0.1, end - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.03);
      fl.connect(g); g.connect(out);
      var a = osc("sine", f, t, end + 0.05, g), b = osc("triangle", f, t, end + 0.05, fl);
      var sg = ctx.createGain(); sg.gain.value = 0.18; sg.connect(fl);
      var c = osc("square", f, t, end + 0.05, sg);
      a.onended = done([a, b, c, sg, fl, g]);
    },
    /* a clean lead: a square behind a lowpass with a sine an octave up, vibrato only on held notes */
    lead2: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len;
      fl.type = "lowpass"; fl.frequency.value = 2400; fl.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06 * v, t + 0.01);
      g.gain.setValueAtTime(0.05 * v, Math.max(t + 0.02, end - 0.04));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
      fl.connect(g); route(g, out, { rev: 0.25, echo: 0.5 });
      var a = osc("square", f, t, end + 0.1, fl);
      var sg = ctx.createGain(); sg.gain.value = 0.25; sg.connect(fl);
      var b = osc("sine", f * 2, t, end + 0.1, sg);
      var lfo = ctx.createOscillator(), dg = ctx.createGain();
      lfo.frequency.value = 5.6; dg.gain.setValueAtTime(0, t);
      if (len > 0.35) { dg.gain.setValueAtTime(0, t + 0.2); dg.gain.linearRampToValueAtTime(f * 0.007, t + 0.45); }
      lfo.connect(dg); dg.connect(a.frequency); dg.connect(b.frequency); lfo.start(t); lfo.stop(end + 0.1);
      a.onended = done([a, b, sg, lfo, dg, fl, g]);
    },
    /* a bell for the answers: a sine and a slightly sharp third partial, gone in half a second */
    bell: function (t, m, len, v, out) {
      var g = ctx.createGain(), f = hz(m);
      env(g, t, 0.05 * v, 0.002, 0.5);
      route(g, out, { pan: 0.4, rev: 0.4, echo: 0.6 });
      var a = osc("sine", f, t, t + 0.55, g);
      var g2 = ctx.createGain(); env(g2, t, 0.4, 0.001, 0.18); g2.connect(g);
      var b = osc("sine", f * 3.01, t, t + 0.25, g2);
      a.onended = done([a, b, g, g2]);
    },
    /* a guitar-like chop for the off-beat chords: a muted pluck, bright for a moment */
    chop: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), d = Math.min(0.14, len);
      fl.type = "bandpass"; fl.frequency.value = 1800; fl.Q.value = 0.9;
      env(g, t, 0.07 * v, 0.002, d);
      fl.connect(g); route(g, out, { pan: 0.3, rev: 0.15 });
      var a = osc("sawtooth", f, t, t + d + 0.03, fl);
      a.onended = done([a, fl, g]);
    },
    tamb: function (t, m, len, v, out) {
      var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise(); fl.type = "highpass"; fl.frequency.value = 6500;
      env(g, t, 0.11 * v, 0.003, 0.09);
      s.connect(fl); fl.connect(g); route(g, out, { pan: -0.4 });
      s.start(t, Math.random() * 0.3); s.stop(t + 0.12);
      s.onended = done([s, fl, g]);
    },
    /* ---- the third palette: bigger, for the drop and the anthem (the owner, 2026-12-19: "最差的是音色") ---- */
    /* a supersaw: seven saws spread a little apart in pitch and across the stereo field, behind a soft lowpass */
    saw7: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + len, nodes = [g, fl];
      fl.type = "lowpass"; fl.Q.value = 0.5;
      fl.frequency.setValueAtTime(7500, t); fl.frequency.exponentialRampToValueAtTime(4200, t + 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03 * v, t + 0.012);
      g.gain.setValueAtTime(0.026 * v, Math.max(t + 0.03, end - 0.04));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.14);
      fl.connect(g); route(g, out, { rev: 0.3, echo: 0.35 });
      var lfo = ctx.createOscillator(), dg = ctx.createGain();
      lfo.frequency.value = 5.4; dg.gain.setValueAtTime(0, t);
      if (len > 0.4) { dg.gain.setValueAtTime(0, t + 0.25); dg.gain.linearRampToValueAtTime(f * 0.005, t + 0.5); }
      lfo.connect(dg); lfo.start(t); lfo.stop(end + 0.2); nodes.push(lfo, dg);
      [-0.021, -0.013, -0.006, 0, 0.006, 0.013, 0.021].forEach(function (d, k) {
        var dest = fl;
        if (d && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = (k < 3 ? -1 : 1) * (0.3 + Math.abs(d) * 25); p.connect(fl); dest = p; nodes.push(p); }
        var o = osc("sawtooth", f * (1 + d), t, end + 0.2, dest); dg.connect(o.frequency); nodes.push(o);
      });
      nodes[nodes.length - 1].onended = done(nodes);
    },
    /* the drop's pluck: five spread saws through a lowpass that shuts within a quarter of a second */
    splk: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), d = Math.max(0.2, Math.min(0.45, len)), nodes = [g, fl];
      fl.type = "lowpass"; fl.Q.value = 2;
      fl.frequency.setValueAtTime(6500, t); fl.frequency.exponentialRampToValueAtTime(450, t + 0.26);
      env(g, t, 0.06 * v, 0.003, d);
      fl.connect(g); route(g, out, { rev: 0.35, echo: 0.45 });
      [-0.012, -0.005, 0, 0.005, 0.012].forEach(function (dt, k) {
        var dest = fl;
        if (dt && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = k < 2 ? -0.5 : 0.5; p.connect(fl); dest = p; nodes.push(p); }
        nodes.push(osc("sawtooth", f * (1 + dt), t, t + d + 0.05, dest));
      });
      nodes[nodes.length - 1].onended = done(nodes);
    },
    /* brass: saws whose filter opens as the note speaks, a small scoop up into the pitch, a square an octave down */
    brass: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), end = t + Math.max(0.15, len), nodes = [g, fl];
      fl.type = "lowpass"; fl.Q.value = 1.4;
      fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(2600, t + 0.07);
      fl.frequency.exponentialRampToValueAtTime(1500, t + 0.35);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.045);
      g.gain.setValueAtTime(0.042 * v, Math.max(t + 0.06, end - 0.05));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.16);
      fl.connect(g); route(g, out, { rev: 0.5 });
      [0.996, 1, 1.004].forEach(function (d) {
        var o = osc("sawtooth", f * d * 0.985, t, end + 0.2, fl);
        o.frequency.exponentialRampToValueAtTime(f * d, t + 0.06); nodes.push(o);
      });
      var sg = ctx.createGain(); sg.gain.value = 0.35; sg.connect(fl);
      nodes.push(sg, osc("square", f / 2, t, end + 0.2, sg));
      nodes[2].onended = done(nodes);
    },
    /* a string section playing short, bowed hard on every stroke */
    stac: function (t, m, len, v, out) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(), f = hz(m), d = Math.min(0.17, Math.max(0.08, len));
      fl.type = "lowpass"; fl.frequency.value = 3200; fl.Q.value = 0.6;
      env(g, t, 0.04 * v, 0.006, d);
      fl.connect(g); route(g, out, { pan: m % 2 ? 0.3 : -0.3, rev: 0.45 });
      var a = osc("sawtooth", f * 1.003, t, t + d + 0.05, fl), b = osc("sawtooth", f * 0.997, t, t + d + 0.05, fl);
      var c = osc("triangle", f, t, t + d + 0.05, fl);
      a.onended = done([a, b, c, fl, g]);
    },
    /* a big low drum, a timpani in the hall: a sine falling into its note and a thump of noise */
    boom: function (t, m, len, v, out) {
      var g = ctx.createGain(), s = ctx.createOscillator();
      s.type = "sine"; s.frequency.setValueAtTime(120, t); s.frequency.exponentialRampToValueAtTime(52, t + 0.22);
      env(g, t, 0.34 * v, 0.004, 0.5);
      s.connect(g); route(g, out, { rev: 0.5 }); s.start(t); s.stop(t + 0.6);
      s.onended = done([s, g]);
      noiseHit(t, "lowpass", 380, 0.7, 0.12 * v, 0.07, out);
    },
    /* the cues for practising without looking: two soft notes up where a squeeze starts, down where a hold lets go */
    cueup: function (t, m, len, v, out) {
      [[880, 0], [1319, 0.07]].forEach(function (n) {
        var g = ctx.createGain(); env(g, t + n[1], 0.2 * v, 0.003, 0.12); g.connect(out);
        var a = osc("triangle", n[0], t + n[1], t + n[1] + 0.16, g); a.onended = done([a, g]);
      });
    },
    cuedown: function (t, m, len, v, out) {
      [[1175, 0], [784, 0.08]].forEach(function (n) {
        var g = ctx.createGain(); env(g, t + n[1], 0.17 * v, 0.003, 0.14); g.connect(out);
        var a = osc("triangle", n[0], t + n[1], t + n[1] + 0.18, g); a.onended = done([a, g]);
      });
    },
    click: function (t, m, len, v, out) {
      var g = ctx.createGain();
      env(g, t, 0.35 * v, 0.001, 0.05);
      g.connect(out);
      var a = osc("sine", m ? 1568 : 1047, t, t + 0.08, g);
      a.onended = done([a, g]);
    }
  };

  /* one shot outside the song (a hit, a calibration click) */
  function shot(name, m, v, when) {
    if (!ready()) return;
    var t = Math.max(when || 0, ctx.currentTime + 0.002);
    try { INS[name](t, m || 0, 0.1, v == null ? 1 : v, master); } catch (e) {}
  }

  /* beat -> seconds on the clock, with swing on the off-beats */
  function timeOf(b) {
    var f = b - Math.floor(b), d = 0;
    if (swing8 && Math.abs(f - 0.5) < 1e-6) d = swing8 * spb * 0.5;
    else if (swing16 && (Math.abs(f - 0.25) < 1e-6 || Math.abs(f - 0.75) < 1e-6)) d = swing16 * spb * 0.25;
    return start + (b + 0) * spb + d;
  }
  function pump() {
    if (!ctx || !bus) return;
    var until = ctx.currentTime + LOOK;
    while (cursor < events.length) {
      var e = events[cursor], t = timeOf(e.b);
      if (t > until) break;
      cursor++;
      if (t < ctx.currentTime - 0.05) continue;   /* a stalled pump drops what it missed rather than stacking it */
      try { INS[e.i](Math.max(t, ctx.currentTime + 0.001), e.m, e.d * spb, e.v, bus); } catch (x) {}
    }
  }
  /* play(compiled song, from beat, count-in beats): clicks on the count-in, music from `from`. Returns the clock time of
     beat 0 (the song's own beat 0, which lies in the past when resuming). */
  function play(song, from, countIn) {
    stop();
    if (!make()) return null;
    wake();
    spb = 60 / song.bpm; swing8 = song.swing8 || 0; swing16 = song.swing16 || 0;
    events = song.events; endBeat = song.beats;
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    /* each song sets its own echo ({beats, fb, wet}; the party track keeps its dotted eighth) and how much room */
    var ec = song.echo || { beats: 0.75, fb: 0.32, wet: 0.28 };
    try {
      echoIn = ctx.createGain(); echoIn.gain.value = ec.wet;
      echo = ctx.createDelay(1.5); echo.delayTime.value = Math.min(1.4, spb * ec.beats);
      var fb = ctx.createGain(); fb.gain.value = ec.fb;
      var tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 2600;
      echoIn.connect(echo); echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(bus);
    } catch (e) { echoIn = null; }
    revIn = null;
    if (song.room) {
      try {
        var cv = ctx.createConvolver(), rg = ctx.createGain();
        cv.buffer = room(); rg.gain.value = song.room;
        revIn = ctx.createGain(); revIn.connect(cv); cv.connect(rg); rg.connect(bus);
      } catch (e) { revIn = null; }
    }
    start = ctx.currentTime + 0.25 + countIn * spb - from * spb;
    for (var i = 0; i < countIn; i++) {
      var b = from - countIn + i;
      INS.click(timeOf(b), i === 0 ? 1 : 0, 0.1, i === 0 ? 1 : 0.7, bus);
    }
    cursor = 0;
    while (cursor < events.length && events[cursor].b < from - 1e-6) cursor++;
    pump();
    timer = setInterval(pump, 25);
    return start;
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (bus) {
      var b = bus; bus = null;
      try {
        b.gain.setValueAtTime(b.gain.value, ctx.currentTime);
        b.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.06);
        setTimeout(function () { try { b.disconnect(); } catch (e) {} }, 200);
      } catch (e) { try { b.disconnect(); } catch (e2) {} }
    }
  }
  /* calibration: n clicks at bpm, the first at `lead` seconds from now; returns the clock time of the first */
  function clicks(n, bpm, lead) {
    stop();
    if (!make()) return null;
    wake();
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    var t0 = ctx.currentTime + lead, s = 60 / bpm;
    for (var i = 0; i < n; i++) INS.click(t0 + i * s, i % 4 === 0 ? 1 : 0, 0.1, i % 4 === 0 ? 1 : 0.7, bus);
    return t0;
  }

  if (typeof document !== "undefined" && document.addEventListener) {
    ["pointerup", "touchend", "keydown", "click"].forEach(function (t) {
      document.addEventListener(t, function () { unlock(); }, true);
    });
  }
  return { unlock: unlock, ready: ready, now: now, latency: latency, heard: heard, has: has, sleep: sleep, wake: wake,
    play: play, stop: stop, shot: shot, clicks: clicks, hz: hz, INS: INS };
})();
