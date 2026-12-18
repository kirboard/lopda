/* 中年修炼手册 / MidLife: the light games. Most later hobbies are one small mechanic with its own picture and
   words: a marker to stop (bar), a pour to judge (fill), a question with three answers (pick), dots on a beat
   (beat), things to catch or dodge (catch), a key to press and press (mash), a time to keep still or keep holding
   (still), and a plane to keep up (fly). ML.light(id, spec) makes the round from one of them, so a hobby is
   mostly its picture and its lines. MIT License. Copyright (c) 2026 Haowei Wu.
   spec: kind, tip [zh, en], art(g, R) the picture, out [[lines for 1 star of 心得], [2], [3]] or lines(R, r),
   and the mechanic's own fields (n, zone, speed, band, qs, bpm, goal, ...). */
(function () {
  function L(p) { return t(p[0], p[1]); }
  ML.L = L;
  function one(a) { return a[Math.floor(ML.rnd.next() * a.length)]; }
  ML.one = one;
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(ML.rnd.next() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  var GOOD = [["好", "Nice"], ["稳", "Steady"], ["漂亮", "Lovely"]], BAD = [["偏了", "Off"], ["哎", "Oops"], ["差一点", "Close"]];
  function judge(R, ok, x, y) {
    if (ok) R.score++;
    ML.pop(L(one(ok ? R.s.good || GOOD : R.s.bad || BAD)), x, y);
    sfx(ok ? "ok" : "miss");
    R.last = ok; (R.marks = R.marks || []).push(ok); R.n++; R.wait = 0.75;
  }
  /* most mechanics: a share of the goes right gives 1 to 3 */
  function byShare(R) { var f = R.score / Math.max(1, R.N); return f >= 0.8 ? 3 : f >= 0.5 ? 2 : 1; }
  function byGoal(R) { var g = R.s.goal || [4, 8, 12]; return R.score >= g[2] ? 3 : R.score >= g[1] ? 2 : 1; }
  /* the wait after a go: when it runs out the next go starts, or the round ends */
  function waited(R, dt, next) {
    if (R.wait <= 0) return false;
    R.wait -= dt;
    if (R.wait <= 0) { if (R.n >= R.N) R.over = true; else next(R); }
    return true;
  }
  var M = {};

  /* ---- bar: a marker runs to and fro; A stops it; the light part is the right place ---- */
  function barNext(R) { R.c = 0.2 + ML.rnd.next() * 0.6; R.p = ML.rnd.next() < 0.5 ? 0 : 1; R.dir = R.p ? -1 : 1; }
  M.bar = {
    how: ["A 停在亮的那段，共 {n} 次。", "Stop it in the light part with A. {n} goes."],
    start: function (R, s) { R.N = s.n || 5; R.w = s.zone || 0.16; barNext(R); },
    update: function (R, dt, s) {
      if (waited(R, dt, barNext)) return;
      R.p += R.dir * dt * (s.speed || 0.8) * (1 + R.n * 0.06);
      if (R.p > 1) { R.p = 1; R.dir = -1; } else if (R.p < 0) { R.p = 0; R.dir = 1; }
      if (ML.hit()) judge(R, Math.abs(R.p - R.c) <= R.w / 2, 20 + R.p * 120, (s.y || 118) - 16);
    },
    draw: function (g, R, s) {
      var y = s.y || 118;
      g.rect(18, y - 2, 124, 12, INK); g.rect(20, y, 120, 8, DARK);
      g.rect(Math.round(20 + (R.c - R.w / 2) * 120), y, Math.round(R.w * 120), 8, PAPER);
      var x = Math.round(20 + R.p * 120);
      g.rect(x - 1, y - 4, 3, 16, R.wait > 0 ? (R.last ? PAPER : MID) : INK); g.frame(x - 2, y - 5, 5, 18, INK);
      for (var i = 0; i < R.N; i++) g.rect(80 - R.N * 4 + i * 8, y + 13, 5, 3, i < R.n ? (R.marks[i] ? PAPER : MID) : DARK);
      if (s.labels) g.text(L(s.labels[Math.min(R.n, R.N - 1) % s.labels.length]), 80, y - 17, { align: "center", color: PAPER, shadow: INK });
    },
    rate: byShare
  };

  /* ---- fill: hold A and it fills; let go between the two lines; past the top it spills ---- */
  function fillNext(R) {
    R.v = 0; R.held = false;
    var b = R.s.band || [0.6, 0.8], w = b[1] - b[0], lo = R.s.move ? 0.25 + ML.rnd.next() * (0.7 - w) : b[0];
    R.lo = lo; R.hi = lo + w;
  }
  M.fill = {
    how: ["按住 A，到两条线中间松开，共 {n} 次。", "Hold A; let go between the lines. {n} goes."],
    start: function (R, s) { R.N = s.n || 3; fillNext(R); },
    update: function (R, dt, s) {
      if (waited(R, dt, fillNext)) return;
      if (ML.holding()) {
        R.v += dt * (s.rate || 0.4) * (0.6 + R.v);
        R.held = true;
        if (R.v >= 1) { R.v = 1; R.spill = 1; judge(R, false, 120, 40); }
      } else if (R.held) judge(R, R.v >= R.lo && R.v <= R.hi, 120, 40);
    },
    draw: function (g, R) {
      g.rect(142, 28, 12, 84, INK); g.rect(144, 30, 8, 80, DARK);
      g.rect(144, Math.round(110 - R.v * 80), 8, Math.round(R.v * 80), PAPER);
      g.rect(140, Math.round(110 - R.hi * 80), 16, 1, INK); g.rect(140, Math.round(110 - R.lo * 80), 16, 1, INK);
      g.rect(139, Math.round(110 - R.hi * 80), 2, Math.round((R.hi - R.lo) * 80), PAPER);
    },
    rate: byShare
  };

  /* ---- pick: a question, three answers; some have a right one, some only a reply ----
     q: [[prompt], [[answer], [answer], [answer]], right (-1: any), [reply]] */
  M.pick = {
    how: ["上下选，A 回答。", "Up and down to choose, A to answer."],
    start: function (R, s) { R.qs = shuffle(s.qs).slice(0, s.n || 4); R.N = R.qs.length; R.c = 0; R.ans = -1; },
    update: function (R, dt) {
      if (waited(R, dt, function () { R.ans = -1; R.c = 0; })) return;
      var q = R.qs[R.n], k = q[1].length, d = game.dir().y || game.dir().x, go = game.pressed("a");
      if (d) { R.c = (R.c + d + k) % k; sfx("move"); }
      if (ML.worldTap()) {
        var p = game.pointer, row = Math.floor((p.y - (144 - k * 15)) / 15);
        if (row >= 0 && row < k) { if (row === R.c) go = true; else { R.c = row; sfx("move"); } }
      }
      if (go) { R.ans = R.c; judge(R, q[2] < 0 || q[2] === R.c, 80, 144 - k * 15 - 8); R.wait = 2.2; }
    },
    draw: function (g, R) {
      var q = R.qs[Math.min(R.n - (R.wait > 0 ? 1 : 0), R.N - 1)], k = q[1].length, top = 144 - k * 15;
      var text = R.wait > 0 && q[3] ? L(q[3]) : L(q[0]), ls = g.wrap(text, 134), h = ls.length * 12 + 8;
      g.window(4, HUD + 3, 152, h);
      ls.forEach(function (l, i) { g.text(l, 10, HUD + 7 + i * 12, { color: R.wait > 0 && q[3] ? DARK : INK }); });
      for (var i = 0; i < k; i++) {
        var y = top + i * 15, on = i === (R.wait > 0 ? R.ans : R.c), right = R.wait > 0 && (q[2] < 0 ? on : q[2] === i);
        g.rect(2, y, 156, 14, right ? PAPER : on ? MID : DARK); g.frame(2, y, 156, 14, INK);
        if (on) g.arrow(6, y + 4, "right", INK);
        g.text(L(q[1][i]), 14, y + 1, { color: right || on ? INK : PAPER });
      }
    },
    rate: byShare
  };

  /* ---- beat: dots come from the right; A as each one reaches the ring ---- */
  M.beat = {
    how: ["圆点到左边圈里时按 A。", "Press A as each dot reaches the ring."],
    start: function (R, s) {
      var gap = 60 / (s.bpm || 90), at = 1.6;
      R.notes = []; R.clock = 0;
      while (R.notes.length < (s.n || 12)) { if (ML.rnd.next() >= (s.rest || 0.2) || !R.notes.length) R.notes.push({ t: at, hit: null }); at += gap; }
      R.N = R.notes.length;
    },
    update: function (R, dt, s) {
      R.clock += dt;
      var y = s.y || 124, best = null;
      R.notes.forEach(function (n) {
        if (n.hit == null && R.clock - n.t > 0.2) { n.hit = false; R.n++; ML.pop(L(one(s.bad || BAD)), 28, y - 14); }
        if (n.hit == null && Math.abs(n.t - R.clock) <= 0.2 && (!best || Math.abs(n.t - R.clock) < Math.abs(best.t - R.clock))) best = n;
      });
      if (ML.hit()) {
        if (best) { best.hit = true; R.n++; R.score++; R.beat = R.clock; ML.pop(L(one(s.good || GOOD)), 28, y - 14); sfx(s.note || "click"); }
        else sfx("tick");
      }
      if (R.n >= R.N && R.clock > R.notes[R.N - 1].t + 0.6) R.over = true;
    },
    draw: function (g, R, s) {
      var y = s.y || 124, sp = s.px || 50;
      g.rect(0, y - 9, 160, 18, INK); g.rect(0, y - 8, 160, 1, DARK); g.rect(0, y + 7, 160, 1, DARK);
      g.circle(28, y, 7, R.clock - (R.beat || -9) < 0.15 ? PAPER : MID);
      R.notes.forEach(function (n) {
        var x = 28 + (n.t - R.clock) * sp;
        if (x > 170 || x < -8 || n.hit) return;
        g.circle(Math.round(x), y, 4, n.hit === false ? DARK : PAPER, true); g.circle(Math.round(x), y, 4, INK);
      });
    },
    rate: byShare
  };

  /* ---- catch: left and right under things that fall; or dodge what comes down the road ---- */
  M.catch = {
    how: ["左右移动，接住{w}。", "Left and right: catch {w}."],
    start: function (R, s) { R.x = 80; R.items = []; R.next = 0.6; R.hurt = 0; R.N = 0; },
    update: function (R, dt, s) {
      var sp = s.move || 90, d = game.btn("left") ? -1 : game.btn("right") ? 1 : 0;
      R.x += d * sp * dt;
      if (ML.worldTap(true)) R.x += clamp(game.pointer.x - R.x, -sp * dt * 1.5, sp * dt * 1.5);
      R.x = clamp(R.x, 12, 148);
      R.next -= dt;
      if (R.next <= 0) {
        R.next = (s.every || 0.9) * (1 - Math.min(0.4, R.t / 60));
        R.items.push({ x: s.lanes ? 32 + Math.floor(ML.rnd.next() * 3) * 48 : 12 + ML.rnd.next() * 136, y: HUD, bad: s.dodge || ML.rnd.next() < (s.bad || 0), k: Math.floor(ML.rnd.next() * 3) });
      }
      var cy = s.y || 116, wide = s.wide || 22;
      for (var i = R.items.length - 1; i >= 0; i--) {
        var it = R.items[i];
        it.y += (s.fall || 45) * (1 + R.t / 40) * dt;
        if (it.y >= cy - 6 && it.y < cy + 4 && Math.abs(it.x - R.x) < wide / 2 + 3) {
          R.items.splice(i, 1);
          if (it.bad) { R.hurt++; if (!s.dodge) R.score = Math.max(0, R.score - 1); ML.pop(L(one(s.bad2 || BAD)), R.x, cy - 20); sfx("miss"); ML.burst(R.x, cy, 6, PAPER, 40); }
          else { R.score++; ML.pop("+1", R.x, cy - 16); sfx(s.note || "coin"); }
        } else if (it.y > 144) { R.items.splice(i, 1); if (s.dodge) R.score++; }
      }
    },
    draw: function (g, R, s) { R.items.forEach(function (it) { s.item(g, it, R); }); s.me(g, R); },
    rate: function (R) { return R.s.dodge ? (R.hurt === 0 ? 3 : R.hurt <= 2 ? 2 : 1) : byGoal(R); }
  };

  /* ---- mash: press and press; the picture keeps up ---- */
  M.mash = {
    how: ["一直按 A。", "Keep pressing A."],
    start: function () {},
    update: function (R, dt, s) { if (ML.hit()) { R.score++; R.beat = R.t; sfx(s.note || "click"); if (s.each) s.each(R); } },
    draw: function (g, R) { g.text("×" + R.score, 156, HUD + 3, { align: "right", color: PAPER, shadow: INK }); },
    rate: byGoal
  };

  /* ---- still: press nothing, or keep A held; some have a moment when one press is right ---- */
  M.still = {
    how: ["什么都别按。", "Press nothing."],
    start: function (R, s) {
      R.mom = -1; R.got = 0; R.moms = [];
      for (var i = 0; i < (s.moments || 0); i++) R.moms.push(5 + i * (s.time - 8) / Math.max(1, s.moments) + ML.rnd.next() * 3);
    },
    update: function (R, dt, s) {
      R.score = Math.floor(R.t);
      R.mom = -1;
      R.moms.forEach(function (m, i) { if (R.t >= m && R.t < m + 1.2) R.mom = i; });
      if (s.hold) { if (R.t > 0.4 && !ML.holding()) { R.broke = R.t; R.over = true; sfx("miss"); } return; }
      if (ML.anyKey()) {
        if (R.mom >= 0) { R.got++; R.moms.splice(R.mom, 1); R.mom = -1; sfx("ok"); ML.pop(L(s.good[0]), 80, 50); }
        else { R.broke = R.t; R.over = true; sfx("err"); }
      }
    },
    draw: function () {},
    rate: function (R) {
      if (R.broke != null) return R.broke >= R.s.time * 0.6 ? 2 : 1;
      return R.s.moments && !R.got ? 2 : 3;
    }
  };

  /* ---- fly: hold A to climb, let go to sink; the ground and what stands on it end the flight ---- */
  M.fly = {
    how: ["按住 A 往上，松开往下，别碰地。", "Hold A to climb, let go to sink. Mind the ground."],
    start: function (R) { R.y = 60; R.vy = 0; R.obs = []; R.next = 1.5; R.crash = 0; },
    update: function (R, dt) {
      R.vy += (ML.holding() ? -150 : 110) * dt; R.vy = clamp(R.vy, -60, 70);
      R.y += R.vy * dt;
      R.next -= dt;
      if (R.next <= 0) { R.next = 1.6 + ML.rnd.next() * 1.2; R.obs.push({ x: 168, h: 14 + Math.floor(ML.rnd.next() * 40) }); }
      R.obs.forEach(function (o) { o.x -= 46 * dt; if (!o.past && o.x < 40) { o.past = 1; R.score++; } });
      R.obs = R.obs.filter(function (o) { return o.x > -12; });
      var hitTree = R.obs.some(function (o) { return Math.abs(o.x - 46) < 7 && R.y > 128 - o.h - 3; });
      if (R.y > 124 || R.y < HUD + 4 || hitTree) { R.crash = 1; R.over = true; sfx("miss"); ML.burst(46, R.y, 14, PAPER, 60); }
    },
    draw: function () {},
    rate: function (R) { return !R.crash ? 3 : R.t >= 10 ? 2 : 1; }
  };
  ML.MECH = M;

  ML.light = function (id, s) {
    var m = M[s.kind];
    ML.round(id, {
      time: s.time || 0, floor: s.floor,
      ambience: s.amb ? function () { return s.amb; } : null,
      tip: function () {
        var how = s.how || m.how;
        return [L(s.tip), t(how[0], how[1], { n: s.n || (s.kind === "fill" ? 3 : 5), w: s.what ? L(s.what) : "" }) + t(" A 开始", " A to start.")];
      },
      start: function (R) { R.s = s; R.score = 0; R.n = 0; R.wait = 0; m.start(R, s); },
      hud: s.hud,
      update: function (R, dt) { m.update(R, dt, s); },
      draw: function (g, R) { s.art(g, R); m.draw(g, R, s); },
      end: function (R) {
        var r = (s.rateBy || m.rate)(R), b = ML.S.best;
        b[id] = Math.max(b[id] || 0, R.score);
        return { xp: r, lines: s.lines ? s.lines(R, r) : s.out[r - 1].map(L) };
      }
    });
  };
})();
