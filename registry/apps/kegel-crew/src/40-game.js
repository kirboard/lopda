/* 劲肛团 / Kegel Crew: the app. Lo-PDA / lopda/1, lo-game.js 1.5.0, lo-title 0.3.1.
   A follow-along, not a game to win (the owner, 2026-12-19: "app机制是生活类，不是节奏游戏。只是让提肛变得有趣"):
   music plays, Coach Lift calls each squeeze like a spin-class instructor ("你就是提肛教练，类似动感单车教练"), two soft
   cue sounds mark squeeze and let-go, and the player just does it. Nothing is pressed and nothing is scored; a tap
   anywhere pauses. What keeps it going is the story in src/35-story.js: floor by floor the office tower joins the crew,
   and it never runs out.
   The world is 160 x 216: a ticker (0-13), the office (14-69), the lane the moves scroll along (72-99) and the cue
   (102-215). The canvas grows around it into the phone's stage, a ceiling above and the carpet below (sdk/UI.md 13). */
var W = 160, H = 216, OFF_Y = 14, LANE_Y = 72, CUE_Y = 102, HX = 24, PXB = 26;
var game = LoGame.create({ width: W, height: H, lang: "zh", fill: true,
  bands: function (s, st) { ART.bands(s, st); } });
var T = game.t;
document.documentElement.lang = game.lang === "zh" ? "zh-CN" : "en";
function L(zh, en) { return T({ zh: zh, en: en }); }

var TIPS = [
  { zh: "正常呼吸，别憋气", en: "Breathe normally" },
  { zh: "只收盆底，别夹屁股和大腿", en: "Pelvic floor only, not glutes" },
  { zh: "肚子放松", en: "Keep your belly soft" },
  { zh: "放松和收紧一样重要", en: "Letting go matters as much" },
  { zh: "坐着站着都能练", en: "Sitting or standing, both fine" }
];
/* Coach Lift's calls, picked by the move's number so they change as the class goes */
var CALL = {
  count: [{ zh: "准备好了吗！", en: "Ready?" }, { zh: "先跟我深呼吸", en: "First, a deep breath" }],
  quick: [{ zh: "收一下，马上松！", en: "Squeeze, let go!" }, { zh: "咚！收！", en: "On the kick!" }, { zh: "短短一下！", en: "Short and sharp!" },
    { zh: "就这个节奏！", en: "That's the rhythm!" }, { zh: "漂亮，跟上了！", en: "Nice, keep going!" }],
  lift: [{ zh: "慢慢往上提——", en: "Slowly lift..." }, { zh: "像坐电梯往上走", en: "Like a lift going up" }, { zh: "一点一点收紧", en: "Tighter, bit by bit" }],
  hold: [{ zh: "稳住！别憋气", en: "Steady! Keep breathing" }, { zh: "正常呼吸，保持住", en: "Breathe and hold" },
    { zh: "肩膀别耸，脸别用力", en: "Shoulders down, face soft" }, { zh: "坚持住，你可以的", en: "Hold it, you've got this" }],
  relax: [{ zh: "放——松，全部放掉", en: "Let it all go" }, { zh: "像融化一样松开", en: "Melt and let go" },
    { zh: "呼——松透了", en: "Breathe out, all loose" }, { zh: "松开和收紧一样重要", en: "Letting go counts too" }],
  last: [{ zh: "最后几个，冲！", en: "Last few, go!" }, { zh: "快到了，坚持！", en: "Almost there!" }]
};

/* ---------------- save ---------------- */
var SAVE = { v: 1, runs: {}, last: 0, floor: 1, cls: 0, members: 0, days: { last: "", streak: 0, today: 0, total: 0 } };
var loaded = false, saveNote = null, saveLocked = false;
function num(v, a, b, d) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : d; }
function cleanSave(v) {
  var out = { v: 1, runs: {}, last: num(v.last, 0, SONGS.length - 1, 0), floor: num(v.floor, 1, 9999999, 1),
    cls: num(v.cls, 0, STORY.CLASSES - 1, 0), members: num(v.members, 0, 99999999, 0),
    days: { last: "", streak: 0, today: 0, total: 0 } };
  if (v.runs && typeof v.runs === "object") SONGS.forEach(function (s) { var n = num(v.runs[s.id], 0, 999999, 0); if (n) out.runs[s.id] = n; });
  var d = v.days;
  if (d && typeof d === "object") {
    out.days.last = typeof d.last === "string" && /^\d{4}-\d\d-\d\d$/.test(d.last) ? d.last : "";
    out.days.streak = num(d.streak, 0, 99999, 0); out.days.today = num(d.today, 0, 9999, 0); out.days.total = num(d.total, 0, 999999, 0);
  }
  return out;
}
function persist() { if (loaded && !saveLocked) game.save("save", SAVE); }
game.load("save").then(function (v) {
  if (v && typeof v === "object") {
    if (+v.v > 1) { saveLocked = true; saveNote = L("存档来自新版本，这次不保存", "Save is from a newer version"); }
    SAVE = cleanSave(v);
  }
  loaded = true;
  if (typeof PAD !== "undefined" && PAD && PAD.setSchema && !saveLocked) { try { PAD.setSchema(1); } catch (e) {} }
  titleRefresh();
}).catch(function () {
  loaded = true; saveLocked = true;
  saveNote = L("存档读不出，这次不保存", "Save unreadable: not saving");
  titleRefresh();
});
function dayKey(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
/* one finished session: today's count and the run of days in a row */
function logPractice(now) {
  var today = dayKey(now), y = new Date(now.getTime()); y.setDate(y.getDate() - 1);
  var d = SAVE.days;
  if (d.last === today) d.today++;
  else { d.streak = d.last === dayKey(y) ? d.streak + 1 : 1; d.today = 1; d.last = today; }
  d.total++;
}
function isToday() { return SAVE.days.last === dayKey(new Date()); }
function todayLine() {
  var d = SAVE.days;
  if (!isToday()) return d.total ? L("今天还没练 · 共 " + d.total + " 次", "Not yet today · " + d.total + " in all") : L("不用按屏幕，跟着做", "No tapping, just follow");
  return L("今天 " + d.today + " 次 · 连续 " + d.streak + " 天", "Today " + d.today + " · " + d.streak + "-day streak");
}
function here() { return STORY.floor(SAVE.floor, game.lang); }
function crewLine() { return here().label + L(" · 团员 " + SAVE.members, " · crew " + SAVE.members); }

/* ---------------- sessions ---------------- */
var COMP = [];
/* a session: the song's notes with the cue sounds merged in, and its moves */
function session(i) {
  if (COMP[i]) return COMP[i];
  var song = SONGS[i], c = SCORE.compile(song), ch = SCORE.chart(song);
  c.events = c.events.concat(SCORE.cues(ch.moves)).sort(function (a, b) { return a.b - b.b; });
  return (COMP[i] = { comp: c, moves: ch.moves, rests: ch.rests, beats: ch.beats });
}
function mmss(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2); }
function countKinds(i) {
  var q = 0, h = 0;
  session(i).moves.forEach(function (m) { if (m.kind === "q") q++; else h++; });
  return { q: q, h: h };
}

/* ---------------- ◂ and HOME (SPEC.md 6.10) ---------------- */
var backFn = null;
function onBack() { if (backFn) backFn(); }
function leave(fn, guardText) {
  if (typeof PAD === "undefined" || !PAD || typeof PAD.guard !== "function") return;
  if (!fn !== !backFn) { if (fn) PAD.on("back", onBack); else PAD.off("back", onBack); }
  backFn = fn || null;
  PAD.guard(guardText || null);
}
function toTitle() { game.go("title"); }
function toSelect() { game.go("select"); }

/* ---------------- a session being followed ---------------- */
var P = null;
function newPlay(i) {
  var song = SONGS[i], ses = session(i), spb = 60 / song.bpm;
  P = { i: i, song: song, spb: spb, moves: ses.moves, rests: ses.rests, end: ses.beats * spb,
    phase: "ready", start: 0, silent: false, pops: [0, 0, 0, 0, 0], banner: null, bannerT: 0,
    stuckT: 0, lastNow: 0, resumeBeat: 0, holdT: 0, line: null, won: false,
    floor: here(), from: STORY.JOINED[SAVE.cls], to: STORY.JOINED[SAVE.cls + 1], cueKey: "", cueT: 0, sayT: 0, say: null };
  P.crew = P.from;
}
function begin(from) {
  var st = AU.play(session(P.i).comp, from, 4);
  P.silent = st === null;
  P.start = st === null ? performance.now() / 1000 + 0.25 + (4 - from) * P.spb : st;
  P.phase = "play"; P.stuckT = 0; P.lastNow = AU.now();
  leave(pausePlay, GUARD);
}
/* the song's time on screen. The picture runs a little ahead of what is heard (the owner, 2026-12-19: "图例可以稍微快一点点"):
   a cue is read before it is done, and a phone's speaker latency is often more than it reports. */
var VIS_LEAD = 0.12;
function songNow() { return AU.heard(performance.now()) - P.start + VIS_LEAD; }
var GUARD = L("这节课会从头开始", "This class would start over");
function pausePlay() {
  if (!P || P.phase !== "play") return;
  P.resumeBeat = Math.max(0, Math.floor(songNow() / P.spb) - 1);
  AU.stop();
  P.phase = "paused";
  game.push("pause");
}
function resumePlay() { if (P && P.phase === "paused") begin(P.resumeBeat); }
function finish() {
  if (P.phase !== "play") return;
  P.phase = "done";
  AU.stop();
  logPractice(new Date());
  SAVE.runs[P.song.id] = (SAVE.runs[P.song.id] || 0) + 1;
  SAVE.last = (P.i + 1) % SONGS.length;
  SAVE.members += P.to - P.from;
  var cls = SAVE.cls + 1;
  P.line = STORY.after(SAVE.floor, cls, game.lang);
  P.won = cls >= STORY.CLASSES;
  P.tower = P.won && P.floor.top;
  if (P.won) { SAVE.floor++; SAVE.cls = 0; } else SAVE.cls = cls;
  persist();
  game.go("results");
}
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { if (P && P.phase === "play") pausePlay(); AU.sleep(); }
    else AU.wake();
  });
}
if (typeof PAD !== "undefined" && PAD && PAD.on) PAD.on("help", function () { openHelp(); });

/* ---------------- drawing helpers ---------------- */
/* text at a whole-pixel scale: drawn once small, read back and drawn again in blocks */
function bigText(g, str, cx, y, scale, color) {
  var w = Math.min(W, g.measure(str)), h = 14, keep = [], xx, yy;
  for (yy = 0; yy < h; yy++) for (xx = 0; xx < w; xx++) keep.push(g.get(xx, yy));
  g.rect(0, 0, w, h, 3);
  g.text(str, 0, 0, { color: 0 });
  var on = [];
  for (yy = 0; yy < h; yy++) for (xx = 0; xx < w; xx++) if (g.get(xx, yy) === 0) on.push(xx, yy);
  for (yy = 0; yy < h; yy++) for (xx = 0; xx < w; xx++) g.pixel(xx, yy, keep[yy * w + xx]);
  var left = Math.round(cx - w * scale / 2);
  for (var i = 0; i < on.length; i += 2) g.rect(left + on[i] * scale, y + on[i + 1] * scale, scale, scale, color);
  return w * scale;
}
function ticker(g, left, mid, right) {
  g.rect(0, 0, W, 14, 0);
  if (left) g.text(left, 3, 1, { color: 3 });
  if (mid) g.text(mid, W / 2, 1, { align: "center", color: 3 });
  if (right) g.text(right, W - 3, 1, { align: "right", color: 3 });
}
function worldTap() {
  var p = game.pointer, st = game.stage;
  return p.pressed && p.stageX >= st.x && p.stageX < st.x + W && p.stageY >= st.y && p.stageY < st.y + H;
}
/* any tap at all, the bands too: used where a tap anywhere means the same thing */
function anyTap() { return game.pointer.pressed; }
function button(g, x, y, w, label, on) {
  g.rect(x, y, w, 20, 0);
  if (!on) g.rect(x + 1, y + 1, w - 2, 18, 3);
  g.text(label, x + w / 2, y + 3, { align: "center", color: on ? 3 : 0 });
}
function inBox(p, x, y, w, h) { return p.x >= x && p.x < x + w && p.y >= y && p.y < y + h; }

/* ---------------- title ---------------- */
var titleCanvas = null, titleMenu = null;
function titleItems() {
  var loading = L("读取中…", "Loading…");
  var start = { label: L("开练", "Start"), status: loaded ? todayLine() : loading };
  if (!loaded) { start.locked = true; start.reason = loading; }
  return [start, { label: L("说明", "How to"), status: L("怎么练，注意什么", "How it works") }];
}
function titleRefresh() {
  if (titleMenu) titleMenu.set({ items: titleItems(), note: saveNote || crewLine() });
}
function titleShow(on) {
  if (!titleCanvas) return;
  titleCanvas.style.display = on ? "block" : "none";
  titleCanvas.style.pointerEvents = on ? "auto" : "none";
}
function titleUnmount() {
  if (titleMenu && titleMenu.destroy) {
    if (typeof document.removeEventListener !== "function") document.removeEventListener = function () {};
    titleMenu.destroy();
  }
  titleMenu = null;
  if (titleCanvas && titleCanvas.parentNode) titleCanvas.parentNode.removeChild(titleCanvas);
  titleCanvas = null;
}
/* the title's picture is 160 x 240 but the world buffer it is drawn in is 160 x 216: rows 216-239 read back as null,
   which came out as a solid ink bar under the buttons (owner, 2026-12-19). So it is painted in passes, the origin
   moved up one world height each time, and each pass copies only the rows that landed in the buffer. */
function paintCover(out) {
  var g = game.g, cw = ART.COVER_W, ch = ART.COVER_H;
  g.clip();
  for (var top = 0; top < ch; top += H) {
    g.origin(0, -top);
    ART.cover(g, game.time);
    for (var y = top; y < Math.min(ch, top + H); y++) for (var x = 0; x < cw; x++) out[y * cw + x] = 3 - g.get(x, y);
  }
  g.origin(0, 0);
}
function titleMount() {
  titleUnmount();
  if (typeof LoTitle === "undefined") return;
  titleCanvas = document.createElement("canvas");
  titleCanvas.className = "lotitle";
  document.body.appendChild(titleCanvas);
  var px = new Uint8Array(ART.COVER_W * ART.COVER_H);
  titleMenu = LoTitle.mount(titleCanvas, {
    menu: "buttons", theme: "light", base: "none",
    art: { w: ART.COVER_W, h: ART.COVER_H, px: px, fps: 12, focus: 110, calm: 160,
      paint: paintCover },
    title: { text: L("劲肛团", "KEGELUP"), sub: L("提教练带你悄悄提肛", "Coach Lift's desk class"), y: 14, w: 150 },
    items: titleItems(), index: 0, note: saveNote || crewLine(),
    hint: L("A 确定", "A picks"),
    onMove: function () { game.sfx("move"); },
    onPick: titlePick,
    onLocked: function () { game.sfx("err"); }
  });
}
function titlePick(i) {
  game.sfx("tap");
  if (i === 0) { if (loaded) game.go("select"); }
  else openHelp();
}
var titleScene = game.scene("title", {
  enter: function () { leave(null); P = null; AU.stop(); titleMount(); },
  update: function () {
    if (!titleMenu) return;
    var keys = ["up", "down", "left", "right", "a", "start"];
    for (var i = 0; i < keys.length; i++) if (game.pressed(keys[i])) { titleMenu.press(keys[i]); return; }
  },
  draw: function (g) { ART.cover(g, game.time); },
  exit: function () { titleUnmount(); }
});

/* ---------------- help ---------------- */
var helpOpen = false;
function helpPages() {
  return [
    L("劲肛团：提教练带你跟着音乐练提肛。不用按屏幕，听口令跟着做就行。", "KegelUp: Coach Lift calls pelvic floor squeezes to music. No tapping: just follow."),
    L("快收：咚的一声收一下，马上松开。", "Quick: squeeze on the kick drum, let go at once."),
    L("慢收：慢慢收紧往上提，保持到数完，再慢慢放松。", "Slow: squeeze and lift, hold to the end of the count, then let go."),
    L("放松：整个放松，和收紧一样重要。", "Relax: let go completely. It matters as much as squeezing."),
    L("戴耳机不看屏幕也行：两声往上是收，两声往下是松。", "With earphones you need not look: two notes up is squeeze, two down is let go."),
    L("你和教练在写字楼里发展劲肛团：一层一个部门，三节课全员入团，再上一层。楼一直往上盖。", "You and the coach spread the crew through the tower: three classes win a floor, then up you go. It never tops out."),
    L("正常呼吸，只用盆底，别夹屁股和大腿。点一下屏幕暂停。", "Breathe normally, pelvic floor only. Tap to pause."),
    L("这是跟着音乐的练习计时器，不是医疗建议。如有不适请停止。", "A practice timer to music, not medical advice. Stop if anything hurts.")
  ];
}
function openHelp() {
  if (helpOpen) return;
  if (P && P.phase === "play") { pausePlay(); return; }
  helpOpen = true;
  var onTitle = game.top() === titleScene;
  if (onTitle) titleShow(false);
  game.say(helpPages(), { name: L("说明", "How to") }).then(function () {
    helpOpen = false;
    if (onTitle) { titleShow(true); if (titleMenu) titleMenu.redraw(); }
  });
}

/* ---------------- choosing a session ---------------- */
var SEL = { i: -1 };
var ROW_Y = 16, ROW_H = 40;
game.scene("select", {
  enter: function () { leave(toTitle); P = null; if (SEL.i < 0) SEL.i = SAVE.last; },
  update: function () {
    var n = SONGS.length;
    if (game.pressed("up")) { SEL.i = (SEL.i + n - 1) % n; game.sfx("move"); }
    if (game.pressed("down")) { SEL.i = (SEL.i + 1) % n; game.sfx("move"); }
    if (game.pressed("b")) { game.sfx("tap"); toTitle(); return; }
    var go = game.pressed("a") || game.pressed("start");
    if (worldTap()) {
      var row = Math.floor((game.pointer.y - ROW_Y) / ROW_H);
      if (row >= 0 && row < n) { SEL.i = row; go = true; }
    }
    if (go) { game.sfx("ok"); newPlay(SEL.i); game.go("play"); }
  },
  draw: function (g) {
    g.clear(3);
    ticker(g, L("选一首", "Pick a track"), null, here().where);
    for (var i = 0; i < SONGS.length; i++) {
      var s = SONGS[i], y = ROW_Y + i * ROW_H, sel = i === SEL.i, fg = sel ? 3 : 0, runs = SAVE.runs[s.id] || 0;
      var k = countKinds(i);
      if (sel) g.rect(0, y, W, ROW_H - 1, 0);
      else g.rect(0, y + ROW_H - 1, W, 1, 2);
      g.text((i + 1) + " " + T(s), 4, y + 5, { color: fg });
      g.text(mmss(SCORE.seconds(s)), W - 4, y + 5, { align: "right", color: fg });
      g.text(L("快收 " + k.q + " · 慢收 " + k.h, k.q + " quick · " + k.h + " slow"), 14, y + 21, { color: fg });
      if (runs) g.text(L("练过 " + runs, "x" + runs), W - 4, y + 21, { align: "right", color: fg });
    }
  }
});

/* ---------------- follow along ---------------- */
function callOf(list, k) { return T(list[k % list.length]); }
/* what the coach calls at song time s: {big, line, pose, key} */
function cueFor(s) {
  var spb = P.spb, beat = s / spb;
  if (s < 0) {
    var n = Math.min(4, Math.ceil(-beat - 0.001));
    return { big: String(n), line: n >= 3 ? P.floor.intro : callOf(CALL.count, n), pose: "idle", key: "c" + n };
  }
  if (s > P.end) return { big: L("下课", "DONE"), line: "", pose: "relax", key: "end" };
  /* the warm-up: one slow breath while only the drums play; the squeezes start with the tune */
  var br = SCORE.breathAt(P.rests, beat);
  if (br) return br.inn
    ? { big: L("吸气", "IN"), line: L("用鼻子慢慢吸，肚子鼓起来", "Slowly in through the nose"), pose: "idle", key: "bi" }
    : { big: L("呼气", "OUT"), line: L("慢慢呼出来，全身放松，音乐来了就开始", "Slowly out, all loose; we start with the tune"), pose: "relax", key: "bo" };
  var at = SCORE.moveAt(P.moves, beat), last = s > P.end * 0.86;
  if (at && at.now) {
    var m = at.m, d = beat - m.b, k = at.i;
    if (m.kind === "q") return { big: L("收！", "UP!"), line: last && k % 2 ? callOf(CALL.last, k) : callOf(CALL.quick, k), pose: "up", key: "q" + k };
    if (d < SCORE.ramp(m)) return { big: L("慢收", "LIFT"), line: callOf(CALL.lift, k), pose: "up", key: "l" + k };
    return { big: L("保持 ", "HOLD ") + Math.max(1, Math.ceil(m.len - d - 0.02)), line: callOf(CALL.hold, k), pose: "hold", key: "h" + k };
  }
  var i = at ? at.i : P.moves.length, prev = P.moves[i - 1];
  if (prev && prev.kind === "h" && beat - (prev.b + prev.len) < 2.5) return { big: L("放松", "RELAX"), line: callOf(CALL.relax, i), pose: "relax", key: "r" + i };
  var line = T(TIPS[Math.floor(beat / 32) % TIPS.length]);
  if (at && at.m.b - beat <= 1.5) line = at.m.kind === "q" ? L("下一个：快收", "Next: quick") : L("下一个：慢收 " + at.m.len + " 拍", "Next: slow, " + at.m.len + " beats");
  return { big: L("放松", "RELAX"), line: line, pose: "idle", key: "i" + i };
}
function drawLane(g, beat) {
  g.rect(0, LANE_Y, W, 28, 0);
  g.rect(0, LANE_Y + 3, W, 22, 3);
  var first = Math.floor(beat - HX / PXB) - 1, last = Math.ceil(beat + (W - HX) / PXB) + 1;
  for (var b = Math.max(0, first); b <= last; b++) {
    var x = Math.round(HX + (b - beat) * PXB);
    if (x < HX) continue;
    if (b % 4 === 0) g.rect(x, LANE_Y + 3, 1, 22, 2);
    else g.rect(x, LANE_Y + 22, 1, 3, 2);
  }
  var y0 = LANE_Y + 6;
  P.rests.forEach(function (r) {
    if (r.len < 3) return;
    var xa = HX + (r.b - beat) * PXB, xb = xa + r.len * PXB;
    if (xb < HX || xa > W) return;
    /* the warm-up breath: a soft hill in the middle tone, rising while breathing in and falling while breathing out,
       each half with its own word sliding in like any other */
    if (r.breath) {
      for (var bx = Math.max(Math.round(xa), HX); bx < Math.min(Math.round(xb), W); bx++) {
        var bh = Math.round(3 + 13 * Math.sin(Math.PI * (bx - xa) / (xb - xa)));
        g.rect(bx, y0 + 16 - bh, 1, bh, 2);
      }
      [[xa, (xa + xb) / 2, L("吸气", "in")], [(xa + xb) / 2, xb, L("呼气", "out")]].forEach(function (h) {
        var hw = g.measure(h[2]);
        if (h[1] < HX + hw + 8 || h[0] > W) return;
        var hx = Math.max(HX + 4 + hw / 2, Math.min(h[1] - hw / 2 - 2, (Math.max(h[0], HX) + h[1]) / 2));
        g.text(h[2], Math.round(hx), y0 + 1, { align: "center", color: 0 });
      });
      return;
    }
    var label = L("放松", "relax"), w = g.measure(label);
    if (xb < HX + w + 8) return;
    var cx = Math.max(HX + 4 + w / 2, Math.min(xb - w / 2 - 2, (Math.max(xa, HX) + xb) / 2));
    g.text(label, Math.round(cx), y0 + 1, { align: "center", color: 0 });
  });
  for (var k = 0; k < P.moves.length; k++) {
    var m = P.moves[k], xs = HX + (m.b - beat) * PXB, xe = HX + (m.b + m.len - beat) * PXB;
    if (xs > W) break;
    if (xe < HX) continue;
    if (m.kind === "q") {
      var qx = Math.round(xs);
      if (qx < HX - 8) continue;
      for (var cx2 = Math.max(qx, HX); cx2 < qx + 16; cx2++) g.rect(cx2, y0, 1, 16, 0);
      if (qx >= HX) {
        for (var c = 0; c < 4; c++) { g.rect(qx + 4 + c, y0 + 9 - c, 1, 2, 3); g.rect(qx + 11 - c, y0 + 9 - c, 1, 2, 3); }
        g.rect(qx + 7, y0 + 4, 2, 2, 3);
      }
    } else {
      var xr = HX + (m.b + SCORE.ramp(m) - beat) * PXB;
      for (var x2 = Math.max(Math.round(xs), HX); x2 < Math.round(xe); x2++) {
        if (x2 >= W) break;
        if (x2 < xr) {
          var hh = Math.round(4 + 12 * (x2 - xs) / (xr - xs)), top = y0 + Math.floor((16 - hh) / 2);
          g.rect(x2, top, 1, hh, 1); g.pixel(x2, top, 0); g.pixel(x2, top + hh - 1, 0);
        } else g.rect(x2, y0, 1, 16, 0);
      }
      var label = L("保持", "HOLD"), lw = g.measure(label), lx = Math.max(xr, HX);
      if (xe - lx > lw + 6) g.text(label, Math.round(lx + 3), y0 + 1, { color: 3 });
      if (xe < W) g.rect(Math.round(xe) - 1, LANE_Y + 3, 2, 22, 0);
    }
  }
  /* the line where a move is done; it thickens while the figure squeezes */
  var on = SCORE.squeezeAt(P.moves, beat) > 0.5;
  g.rect(HX - (on ? 2 : 1), LANE_Y, on ? 4 : 2, 28, 0);
}
function drawPlay(g) {
  var s = P.phase === "ready" ? -4 * P.spb : (P.phase === "paused" ? P.resumeBeat * P.spb : songNow());
  var beat = s / P.spb, sq = P.phase === "play" ? SCORE.squeezeAt(P.moves, beat) : 0;
  g.clear(3);
  ticker(g, mmss(P.end - Math.max(0, s)), P.floor.dept, P.crew + "/5");
  ART.office(g, OFF_Y, { t: game.time, sq: sq, crew: P.crew, crewSq: sq, pops: P.pops, holdT: P.holdT, seed: P.floor.n,
    clock: Math.max(0, s) / Math.max(1, P.end) });
  if (P.bannerT > 0 && P.banner) {
    var bw = g.measure(P.banner) + 10;
    g.window(W / 2 - bw / 2, OFF_Y + 2, bw, 18);
    g.text(P.banner, W / 2, OFF_Y + 5, { align: "center", color: 0 });
  }
  drawLane(g, beat);
  g.rect(0, CUE_Y, W, H - CUE_Y, 3);
  progressBar(g, Math.max(0, Math.min(1, s / P.end)));
  if (P.phase === "ready") {
    g.window(6, OFF_Y + 4, W - 12, 64);
    g.text(P.floor.label, W / 2, OFF_Y + 9, { align: "center", color: 0 });
    g.text(P.floor.intro, 12, OFF_Y + 24, { align: "center", color: 0, width: W - 24 });
    g.text(T(P.song) + " · " + mmss(P.end), W / 2, OFF_Y + 52, { align: "center", color: 1 });
    ART.coach(g, 4, CUE_Y + 6, "idle", false);
    bigText(g, L("准备", "READY"), 102, CUE_Y + 12, 3, 0);
    bubble(g, L("不用按屏幕，听我口令。点一下开始！", "No tapping, just follow me. Tap to start!"));
    return;
  }
  var cue = cueFor(s);
  if (cue.key !== P.cueKey) { P.cueKey = cue.key; P.cueT = game.time; }
  var w = g.measure(cue.big), sc = w * 3 <= 100 ? 3 : 2;
  ART.coach(g, 4, CUE_Y + 6, cue.pose, game.time - P.cueT < 0.35 || (cue.pose === "hold" && Math.floor(game.time * 2) % 2 === 0));
  bigText(g, cue.big, 103, CUE_Y + 7 + (sc === 2 ? 6 : 0), sc, 0);
  var at = s >= 0 ? SCORE.moveAt(P.moves, beat) : null;
  if (at && at.now && at.m.kind === "h") {
    var f = Math.max(0, Math.min(1, (beat - at.m.b) / at.m.len));
    g.frame(52, CUE_Y + 49, 100, 7, 0);
    g.rect(53, CUE_Y + 50, Math.round(98 * f), 5, 1);
  }
  bubble(g, P.sayT > 0 && P.say ? P.say : cue.line);
  if (P.stuckT > 0.7) {
    g.window(14, CUE_Y + 8, W - 28, 30);
    g.text(L("轻点屏幕放出声音", "Tap the screen for sound"), W / 2, CUE_Y + 16, { align: "center", color: 0 });
  }
}
/* the coach's speech bubble under the cue */
function bubble(g, text) {
  var y = CUE_Y + 60;
  g.rect(4, y, W - 8, 34, 0);
  g.rect(5, y + 1, W - 10, 32, 3);
  for (var i = 0; i < 4; i++) g.rect(20 - i, y - 1 - i, 1 + i * 2, 1, 0);
  g.rect(19, y - 1, 3, 2, 3);
  if (text) g.text(text, 8, y + 3 + (g.wrap(text, W - 16).length > 1 ? 0 : 7), { align: "center", color: 0, width: W - 16 });
}
/* the session's progress, with a mark where each coworker joins */
function progressBar(g, f) {
  var x = 10, y = H - 10, w = 140, joins = P.to - P.from;
  g.frame(x, y, w, 7, 0);
  g.rect(x + 1, y + 1, Math.round((w - 2) * f), 5, 1);
  for (var i = 1; i <= joins; i++) {
    var mx = x + Math.round(w * i / (joins + 1)), on = f >= i / (joins + 1);
    ART.disc(g, mx, y - 6, 3, 0);
    if (!on) ART.disc(g, mx, y - 6, 2, 3);
  }
}
function tick(dt) {
  var s = songNow(), beat = s / P.spb;
  var joins = P.to - P.from, n = s < 0 ? P.from : Math.min(P.to, P.from + Math.floor(s / P.end * (joins + 1)));
  if (n > P.crew) {
    P.pops[n - 1] = 0.9;
    P.say = n === SCORE.CREW_MAX ? L(P.floor.dept + "全员到齐！", "All of " + P.floor.dept + " is in!")
      : L(P.floor.dept + "又跟上一个！", "Another one from " + P.floor.dept + "!");
    P.sayT = 2.2;
    if (n === SCORE.CREW_MAX) { P.banner = L("劲肛团 成团！", "FULL CREW!"); P.bannerT = 1.8; }
  }
  P.crew = Math.max(P.crew, n);
  if (P.sayT > 0) P.sayT -= dt;
  P.holdT = SCORE.squeezeAt(P.moves, beat) > 0.9 ? P.holdT + dt : 0;
  for (var i = 0; i < 5; i++) if (P.pops[i] > 0) P.pops[i] -= dt;
  if (P.bannerT > 0) P.bannerT -= dt;
  /* a context that never woke (no real tap yet) leaves the clock standing; a tap is what it needs */
  var c = AU.now();
  P.stuckT = !P.silent && c === P.lastNow ? P.stuckT + dt : 0;
  P.lastNow = c;
  if (s > P.end + 0.8 + VIS_LEAD) finish();
}
var playScene = game.scene("play", {
  enter: function () { leave(toSelect); },
  update: function (dt) {
    if (!P) return;
    var tap = anyTap(), key = game.pressed("a") || game.pressed("b") || game.pressed("start");
    if (P.phase === "ready") {
      if (tap || key) { AU.unlock(); begin(0); }
      return;
    }
    if (P.phase === "play") {
      if (tap && P.stuckT > 0.7) { AU.unlock(); return; }
      if (tap || key) { game.sfx("tap"); pausePlay(); return; }
      tick(dt);
    }
  },
  draw: function (g) { if (P) drawPlay(g); },
  exit: function () { if (P && P.phase === "play") AU.stop(); }
});

/* ---------------- pause ---------------- */
var PZ = { i: 0 };
var PZ_ITEMS = [{ zh: "继续", en: "Resume" }, { zh: "重来", en: "Restart" }, { zh: "换一首", en: "Tracks" }];
function pauseAct(i) {
  game.sfx("tap");
  if (i === 0) { game.pop(); AU.unlock(); resumePlay(); }
  else if (i === 1) { newPlay(P.i); game.go("play"); }
  else toSelect();
}
game.scene("pause", {
  enter: function () { PZ.i = 0; leave(toSelect, GUARD); },
  update: function () {
    if (game.pressed("up")) { PZ.i = (PZ.i + 2) % 3; game.sfx("move"); }
    if (game.pressed("down")) { PZ.i = (PZ.i + 1) % 3; game.sfx("move"); }
    if (game.pressed("b")) { pauseAct(0); return; }
    var act = game.pressed("a") || game.pressed("start");
    if (worldTap()) {
      var p = game.pointer, row = Math.floor((p.y - 84) / 24);
      if (inBox(p, 24, 84, 112, 72) && row >= 0 && row < 3) { PZ.i = row; act = true; }
    }
    if (act) pauseAct(PZ.i);
  },
  draw: function (g) {
    g.window(16, 58, 128, 104);
    g.text(L("暂停", "PAUSED"), W / 2, 64, { align: "center", color: 0 });
    for (var i = 0; i < 3; i++) button(g, 24, 84 + i * 24, 112, T(PZ_ITEMS[i]), i === PZ.i);
  }
});

/* ---------------- done ---------------- */
/* the finished class, kept apart from P: "下一节" starts a new P while this screen is still fading out, and drawing that
   one here flashed its empty line as "null" (the owner, 2026-12-19) */
var R = null;
game.scene("results", {
  enter: function () {
    leave(toSelect);
    R = { i: P.i, line: P.line, won: P.won, tower: P.tower, where: P.floor.where, n: P.floor.n, to: P.to };
  },
  update: function () {
    var again = game.pressed("a") || game.pressed("start"), back = game.pressed("b");
    if (worldTap()) {
      var p = game.pointer;
      if (inBox(p, 12, 172, 66, 20)) again = true;
      else if (inBox(p, 82, 172, 66, 20)) back = true;
    }
    if (again) { game.sfx("tap"); newPlay(R.i); game.go("play"); return; }
    if (back) { game.sfx("tap"); toSelect(); }
  },
  draw: function (g) {
    var d = SAVE.days, sq = 0.5 + 0.5 * Math.sin(game.time * 3), next = here();
    g.clear(3);
    ticker(g, R.where, null, L("团员 ", "crew ") + SAVE.members);
    ART.office(g, OFF_Y, { t: game.time, sq: sq, crew: R.to, crewSq: sq, pops: [0, 0, 0, 0, 0], clock: 1, seed: R.n });
    g.window(6, 24, W - 12, 176);
    bigText(g, R.won ? L("入团！", "JOINED!") : L("下课", "CLASS OVER"), W / 2, 30, R.won || game.lang === "zh" ? 3 : 2, 0);
    g.text(R.line, 14, 72, { align: "center", color: 0, width: W - 28 });
    g.text(L("今天第 " + d.today + " 节 · 连续 " + d.streak + " 天", "Today " + d.today + " · " + d.streak + "-day streak"),
      W / 2, 116, { align: "center", color: 0 });
    g.text(R.tower ? L("整栋楼都入团了！下一栋。", "The whole tower is in! Next tower.") : L("下一节：", "Next: ") + next.label,
      14, 132, { align: "center", color: 1, width: W - 28 });
    button(g, 12, 172, 66, L("下一节", "Next"), true);
    button(g, 82, 172, 66, L("换一首", "Tracks"), false);
  }
});

game.start("title");
