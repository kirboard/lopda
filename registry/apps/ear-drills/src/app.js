/* 金耳朵 / Gold Ear: the screens. The menu lists the five drills; a drill's page picks a level (and, for intervals,
   which way they are played); a round is ten questions; the result shows the score, the confusions and a line to
   share. HTML screens (sdk/UI.md 2), tap-driven, so no chin pad; A and B still work from a keyboard or controller.
   MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  "use strict";
  var EN = PAD.lang === "en";
  var ROUND = 10;
  var T = EN ? {
    app: "Gold Ear", sub: "Chords, intervals and scale degrees",
    drills: {
      chordHear: ["Hear a chord", "Listen, then name it"],
      chordSee: ["Find the chord", "See a name, pick the sound"],
      ivHear: ["Hear an interval", "Two notes: name the distance"],
      ivSee: ["Find the interval", "See a name, pick the sound"],
      degree: ["Hear the degree", "A cadence sets the key, then one note"]
    },
    lastBest: "{lv} {b}/10",
    help: "Help", sound: "Sound", vol: ["Low", "Mid", "High"], back: "Back", start: "Start", titleNote: "Chords · intervals · degrees",
    level: "Level", dir: "Played", dirs: { up: "Up", down: "Down", together: "Together", mix: "Mixed" },
    best: "best {b}/10",
    again: "Again", spread: "Spread", whole: "Again", noteOnly: "Note only",
    pickName: "Pick its name", pickSound: "Tap each to hear, then choose", choose: "Choose", next: "Next", results: "Results",
    right: "Right: {a}", wrong: "It was {a}", compare: "Tap the others to compare", count: "{i}/{n}", streak: "streak {s}",
    whichChord: "Which one is", whichIv: "Which one is", keyLine: "{k}", major: "{k} major", minor: "{k} minor",
    up: "up", down: "down", together: "together",
    score: "{s} / {n}", longest: "Longest streak {s}", newBest: "New best", misses: "Mixed up", heardAs: "{a} heard as {b}",
    share: "{app} · {drill} · {lv}: {s}/{n}, streak {k}", again2: "Again", menu: "Menu",
    quitQ: "End this round?", keep: "Keep going", quit: "End it", guard: "This round isn't finished",
    noSound: "No sound here: this phone has no Web Audio.",
    helpTitle: "Help",
    stats: "Stats", statsOf: "Stats · {lv}", weak: "Weak spots", weakLv: "Weak spots of {lv}", reset: "Reset",
    statLine: "{ok}/{n} · {p}%", notYet: "not asked yet", heardMost: "heard as {b} x{c}",
    statsNote: "Weakest first. Tap one to hear it. Weak spots drills the worst few of this level.",
    needMore: "Play a round or two of this level first, then Weak spots knows what to drill.",
    resetQ: "Clear the stats and best scores of {drill}, every level?", cancel: "Cancel", clear: "Clear",
    cleared: "Stats cleared."
  } : {
    app: "金耳朵", sub: "Ear training · 和弦、音程、级数",
    drills: {
      chordHear: ["听和弦", "听一个和弦，选它的名字"],
      chordSee: ["找和弦", "看名字，在几个声音里找它"],
      ivHear: ["听音程", "听两个音，选它们的距离"],
      ivSee: ["找音程", "看名字，在几个声音里找它"],
      degree: ["听级数", "先听和弦定调，再猜一个音"]
    },
    lastBest: "{lv} {b}/10",
    help: "说明", sound: "声音", vol: ["小", "中", "大"], back: "返回", start: "开始", titleNote: "和弦 · 音程 · 级数",
    level: "难度", dir: "怎么弹", dirs: { up: "上行", down: "下行", together: "同时", mix: "混合" },
    best: "最好 {b}/10",
    again: "再听", spread: "分解", whole: "再听", noteOnly: "只听音",
    pickName: "选它的名字", pickSound: "逐个点开听，再选定", choose: "选定", next: "下一题", results: "看结果",
    right: "对！{a}", wrong: "是 {a}", compare: "点其他按钮对比", count: "{i}/{n}", streak: "连对 {s}",
    whichChord: "哪个是", whichIv: "哪个是", keyLine: "{k}", major: "{k} 大调", minor: "{k} 小调",
    up: "上行", down: "下行", together: "同时",
    score: "{s} / {n}", longest: "最长连对 {s}", newBest: "新纪录", misses: "听混了", heardAs: "{a} 听成 {b}",
    share: "{app} · {drill} · {lv}：{s}/{n}，连对 {k}", again2: "再来一轮", menu: "回菜单",
    quitQ: "结束这一轮？", keep: "继续", quit: "结束", guard: "这一轮还没做完",
    noSound: "这台手机没有 Web Audio，放不出声音。",
    helpTitle: "说明",
    stats: "统计", statsOf: "统计 · {lv}", weak: "练最弱的", weakLv: "{lv} · 最弱的", reset: "重置",
    statLine: "{ok}/{n} · {p}%", notYet: "还没出过", heardMost: "常听成 {b} x{c}",
    statsNote: "最弱的排在前面，点一行听它。「练最弱的」只考这一级里最弱的几个。",
    needMore: "先在这一级练一两轮，「练最弱的」才知道该练什么。",
    resetQ: "清空「{drill}」所有难度的统计和最好成绩？", cancel: "取消", clear: "清空",
    cleared: "统计已清空。"
  };
  var HELP = EN ? [
    ["The drills", "Hear a chord: one chord, name its quality. Find the chord: a name, four sounds on the same root. Hear an interval and Find the interval do the same with two notes. Hear the degree: I IV V7 I sets a key, then one note; name its degree. Each answer button shows the note's name in that key too."],
    ["A round", "Ten questions. After you answer, every button plays its own sound, so you can hear what you mixed up. The result lists what you confused."],
    ["Chords", "Triads and sixths and sevenths are played close, from the root. Jazz chords are played as a pianist does: the root low, the rest an octave and more above. Spread plays the notes one by one."],
    ["Intervals", "Up plays the low note first, Down the high note first, Together both at once. Mixed picks up or down each time. The tritone is one sound, whether it is written A4 or d5."],
    ["Degrees", "1 is the key's tonic. b3, b6 and b7 are the minor key's notes; in the twelve-note level, b2 and #4 are in it too. Note only plays the note again without the chords."],
    ["Stats", "On a drill's page, Stats lists every chord, interval or degree of that level, weakest first: how often you got it right and what you most often heard it as. Weak spots plays a round of only the worst few (their score is not a best). Reset clears that drill's stats and best scores."],
    ["Listening", "Sing the notes back before you answer. A chord: is it bright or dark (the third), is it tense (a seventh, a tritone)? A degree: which way does the note want to go?"],
    ["Sound", "The app plays its own piano, which does not follow the handheld's volume: use Sound on the menu and the phone's buttons."]
  ] : [
    ["五种练法", "听和弦：听一个和弦，选它的性质。找和弦：给一个名字，在同一个根音上的四个声音里找它。听音程、找音程是同样的练法，换成两个音。听级数：先弹 I IV V7 I 定调，再弹一个音，选它是第几级；按钮上也写着这个音在这个调里的音名。"],
    ["一轮", "十题。答完以后，每个按钮都会放它自己的声音，可以对比刚才听混的那两个。结果页列出听混了哪些。"],
    ["和弦", "三和弦、六和弦和七和弦从根音密集排列。爵士和弦按钢琴手的弹法：根音在低音，其他音在高一个八度以上。分解：一个一个音弹出来。"],
    ["音程", "上行先弹低音，下行先弹高音，同时两个音一起弹。混合每题随机上行或下行。三全音写作增四度（A4）或减五度（d5）都是同一个声音。"],
    ["级数", "1 是调的主音。b3、b6、b7 是小调里的音；十二个半音那一级还有 b2、#4。只听音：不弹和弦，只把那个音再弹一遍。"],
    ["统计", "在一种练法的页面上点「统计」：这一级的每个和弦、音程或级数，最弱的排在前面，写着答对几次、最常听成什么。「练最弱的」一轮只考最弱的几个（这一轮不算最好成绩）。「重置」清空这种练法的统计和最好成绩。"],
    ["怎么听", "答之前先把音唱出来。和弦：亮还是暗（三音），紧不紧（七音、三全音）？级数：这个音想往哪边走？"],
    ["声音", "这个 app 用自己的钢琴音色，不跟随掌机的音量：用菜单上的「声音」和手机的音量键调。"]
  ];
  var DRILLS = ["chordHear", "chordSee", "ivHear", "ivSee", "degree"];

  function t(k, vars) {
    var s = T[k];
    if (vars) for (var v in vars) s = s.split("{" + v + "}").join(vars[v]);
    return s;
  }
  function fill(s, vars) { for (var v in vars) s = s.split("{" + v + "}").join(vars[v]); return s; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function sfx(n) { try { PAD.sfx(n); } catch (e) {} }
  var rnd = Math.random;

  /* ---------------- the save ---------------- */
  var save = { v: 1, lv: {}, dir: "up", vol: 1, best: {}, last: null, stats: {} };
  var saveTimer = 0;
  function store() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { PAD.save("ear", save); }, 200); }
  function adopt(s) {
    if (!s || s.v !== 1) return;
    DRILLS.forEach(function (d) {
      var n = s.lv && s.lv[d];
      if (typeof n === "number" && n === Math.floor(n) && n >= 0 && n < Theory.levels(d).length) save.lv[d] = n;
    });
    if (T.dirs[s.dir]) save.dir = s.dir;
    if (s.vol === 0 || s.vol === 1 || s.vol === 2) save.vol = s.vol;
    if (s.best && typeof s.best === "object") for (var k in s.best) {
      var b = s.best[k];
      if (typeof b === "number" && b >= 0 && b <= ROUND) save.best[k] = Math.floor(b);
    }
    if (DRILLS.indexOf(s.last) >= 0) save.last = s.last;
    /* stats (0.2.0): per drill, per item key, [asked, right, {the wrong answer: how often}]; anything else is dropped */
    if (s.stats && typeof s.stats === "object") DRILLS.forEach(function (d) {
      var src = s.stats[d];
      if (!src || typeof src !== "object") return;
      var out = {};
      for (var k in src) {
        var r = src[k];
        if (!Array.isArray(r) || typeof r[0] !== "number" || typeof r[1] !== "number" || r[0] < 1 || r[1] < 0 || r[1] > r[0]) continue;
        var as = {};
        if (r[2] && typeof r[2] === "object") for (var w in r[2]) if (typeof r[2][w] === "number" && r[2][w] > 0) as[w] = Math.floor(r[2][w]);
        out[k] = [Math.floor(r[0]), Math.floor(r[1]), as];
      }
      save.stats[d] = out;
    });
  }
  function statsOf(d) { return save.stats[d] || {}; }
  function lvOf(d) { return save.lv[d] || 0; }
  function isIv(d) { return d === "ivHear" || d === "ivSee"; }
  function bestKey(d, lv, dir) { return d + ":" + lv + (isIv(d) ? ":" + dir : ""); }
  function lvName(d, lv) { var L = Theory.levels(d)[lv]; return EN ? L.en : L.zh; }

  /* ---------------- names on buttons ---------------- */
  /* an answer as [big, small]: the English symbol first and the Chinese (or English) name under it */
  function label(q, id) {
    if (q.drill === "chordHear" || q.drill === "chordSee") { var c = Theory.qual(id); return [c.btn, EN ? c.en : c.zh]; }
    if (q.drill === "degree") return [id, q.names[id]];
    var v = Theory.iv(id);
    return [id, EN ? v.en : v.zh];
  }
  /* the answer spelt out in the feedback line: the chord with its root, "Dm7 · 小七"; the degree with its note */
  function answerText(q, id) {
    if (q.drill === "chordHear" || q.drill === "chordSee") return Theory.chordName(id, q.root) + " · " + label(q, id)[1];
    if (q.drill === "degree") return id + " · " + q.names[id];
    var l = label(q, id);
    return l[0] + " · " + l[1];
  }

  /* ---------------- sound ---------------- */
  /* what a question sounds like: a chord block or spread, an interval up, down or together, a cadence then a note */
  function events(q, id, how) {
    var n = q.notes[id];
    if (q.drill === "chordHear" || q.drill === "chordSee")
      return how === "spread" ? [{ at: 0, notes: n, dur: 1.4, gap: 0.32 }] : [{ at: 0, notes: n, dur: 1.8 }];
    if (q.drill === "degree") {
      if (how === "note") return [{ at: 0, notes: n, dur: 1.6 }];
      var ev = q.cadence.map(function (c, k) { return { at: k * 0.62, notes: c, dur: 0.58 }; });
      ev.push({ at: 4 * 0.62 + 0.55, notes: n, dur: 1.6 });
      return ev;
    }
    if (q.dir === "together") return [{ at: 0, notes: n, dur: 1.8 }];
    return [{ at: 0, notes: [n[0]], dur: 0.72 }, { at: 0.78, notes: [n[1]], dur: 1.4 }];
  }
  function sound(q, id, how) {
    if (Voice.play(events(q, id, how)) < 0) note(t("noSound"));
  }

  /* ---------------- the runtime's ◂ and HOME (UI.md 8.1) ---------------- */
  var backOn = false, guarded = false;
  function syncKeys() {
    if (typeof PAD.guard !== "function") return;
    var want = !titleUp;
    if (want !== backOn) { backOn = want; if (want) PAD.on("back", onBack); else PAD.off("back", onBack); }
    var g = screen === "quiz" && R && !R.done;
    if (g !== guarded) { guarded = g; PAD.guard(g ? t("guard") : null); }
  }
  function onBack() {
    if (helpOpen) { closeHelp(); return; }
    if (pauseOpen) { closePause(); return; }
    if (screen === "quiz") { openPause(); return; }
    if (screen === "menu") { toTitle(); return; }
    toMenu();
  }

  /* ---------------- the title (0.2.0) ----------------
     The owner's cover framed on paper, the name in its sky and one Start under it (lo-title's "card" + "buttons", the
     card the store's courses open on). It lies over the menu, which is drawn under it first, so Start only has to
     take the cover away, in one cut, and ◂ on the menu puts it back. No slide: moving the whole screen dragged the
     title's bottom bar up across the menu (owner, 2026-12-19). The menu is made each time the title shows and
     destroyed once it is gone, so a hidden canvas keeps no resize listener or frame loop. */
  var titleUp = true, titleMenu = null, cutId = 0;
  var titleEl = $("title");
  function mountTitle() {
    if (titleMenu || typeof LoTitle === "undefined" || typeof EAR_COVER === "undefined") return;
    titleMenu = LoTitle.mount($("tcv"), {
      layout: "card", menu: "buttons",
      art: { w: EAR_COVER.W, h: EAR_COVER.H, px: EAR_COVER.pixels() },
      title: { text: T.app, y: 3, scale: 3 },
      items: [{ label: T.start }],
      note: T.titleNote,
      onPick: function () { sfx("tap"); enter(170); }
    });
  }
  function dropTitleMenu() { if (titleMenu && titleMenu.destroy) titleMenu.destroy(); titleMenu = null; }
  function cut() { cutId++; titleEl.classList.add("gone"); dropTitleMenu(); }
  /* Start: the menu is already under the cover; the cover goes. A pick on the title flashes its button for 160 ms
     (lo-title's FLASH_MS); the cut waits for that, so the press is seen */
  function enter(wait) {
    if (!titleUp) return;
    titleUp = false;
    toMenu();
    var id = ++cutId;
    setTimeout(function () { if (id === cutId) cut(); }, wait || 0);
  }
  /* a screen opened some other way (the test hooks) while the cover is up: it simply goes */
  function hideTitle() {
    if (!titleUp) return;
    titleUp = false;
    cut();
  }
  function toTitle() {
    Voice.stop();
    cutId++;
    titleUp = true;
    titleEl.classList.remove("gone");
    mountTitle();
    syncKeys();
  }

  /* ---------------- screens ---------------- */
  var screen = "menu", drill = null, R = null, helpOpen = false, pauseOpen = false;
  var hd = $("hd"), main = $("main"), ft = $("ft");
  function clear() { hd.innerHTML = ""; main.innerHTML = ""; ft.innerHTML = ""; main.scrollTop = 0; }
  function button(text, cls, fn) {
    var b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  var noteEl = null, gridEl = null, goEl = null, cntEl = null;
  function note(text) { if (noteEl) noteEl.textContent = text; }

  function toMenu() {
    Voice.stop();
    screen = "menu"; R = null;
    clear();
    var h = el("div", "ttl");
    h.appendChild(el("b", "", T.app));
    h.appendChild(el("span", "sub", T.sub));
    hd.appendChild(h);
    DRILLS.forEach(function (d) {
      var row = button("", "drill", function () { sfx("tap"); toSetup(d); });
      row.setAttribute("data-drill", d);
      var top = el("span", "dtop"), lv = lvOf(d), b = save.best[bestKey(d, lv, save.dir)];
      top.appendChild(el("b", "", T.drills[d][0]));
      if (b !== undefined) top.appendChild(el("i", "", fill(T.lastBest, { lv: lvName(d, lv), b: b })));
      row.appendChild(top);
      row.appendChild(el("span", "", T.drills[d][1]));
      if (save.last === d) row.classList.add("last");
      main.appendChild(row);
    });
    ft.appendChild(button(T.help, "", function () { sfx("tap"); openHelp(); }));
    var vb = button(T.sound + " " + T.vol[save.vol], "", function () {
      save.vol = (save.vol + 1) % 3; Voice.setLevel(save.vol); store();
      vb.textContent = T.sound + " " + T.vol[save.vol];
      Voice.play([{ at: 0, notes: [60, 64, 67], dur: 0.6 }]);
    });
    vb.id = "vol";
    ft.appendChild(vb);
    syncKeys();
  }

  function toSetup(d) {
    hideTitle();
    Voice.stop();
    drill = d; screen = "setup"; R = null;
    clear();
    hd.appendChild(el("b", "ttl1", T.drills[d][0]));
    main.appendChild(el("h2", "", T.level));
    var Ls = Theory.levels(d);
    Ls.forEach(function (L, i) {
      var row = button("", "lv" + (i === lvOf(d) ? " sel" : ""), function () {
        save.lv[d] = i; store(); sfx("tick"); toSetup(d);
      });
      row.setAttribute("data-lv", i);
      var top = el("span", "lvtop");
      top.appendChild(el("b", "", EN ? L.en : L.zh));
      var b = save.best[bestKey(d, i, save.dir)];
      if (b !== undefined) top.appendChild(el("i", "", fill(T.best, { b: b })));
      row.appendChild(top);
      row.appendChild(el("span", "pool", preview(d, L)));
      main.appendChild(row);
    });
    if (isIv(d)) {
      main.appendChild(el("h2", "", T.dir));
      var seg = el("div", "seg");
      ["up", "down", "together", "mix"].forEach(function (k) {
        seg.appendChild(button(T.dirs[k], save.dir === k ? "sel" : "", function () { save.dir = k; store(); sfx("tick"); toSetup(d); }));
      });
      main.appendChild(seg);
    }
    var sb = button(T.stats, "", function () { sfx("tap"); toStats(); });
    sb.id = "stats";
    ft.appendChild(sb);
    var go = button(T.start, "primary", function () { startRound(); });
    go.id = "go";
    ft.appendChild(go);
    syncKeys();
  }

  /* ---------------- stats (0.2.0) ---------------- */
  /* a stats key as [big, small] for a row: the item's own label, with the direction or the mode after it */
  function keyLabel(d, k) {
    var p = k.split("|"), id = p[0];
    if (d === "chordHear" || d === "chordSee") { var c = Theory.qual(id); return [c.btn, EN ? c.en : c.zh]; }
    if (d === "degree") return [id, ""];
    var v = Theory.iv(id);
    return [id + " " + (p[1] === "down" ? "\u2193" : p[1] === "together" ? "=" : "\u2191"), EN ? v.en : v.zh];
  }
  function wrongLabel(d, id) { return d === "chordHear" || d === "chordSee" ? Theory.qual(id).btn : id; }
  /* one item's sound, on a fresh root, for a tap on its stats row */
  function sample(d, k) {
    var q = Theory.question(d, lvOf(d), rnd, null, save.dir, [k]);
    sound(q, q.answer, d === "degree" ? "first" : "block");
  }
  /* reset: this drill's stats and best scores at every level and direction; the other drills keep theirs */
  function askReset() {
    confirmPanel(fill(T.resetQ, { drill: T.drills[drill][0] }), T.cancel, T.clear, function () {
      delete save.stats[drill];
      for (var k in save.best) if (k.split(":")[0] === drill) delete save.best[k];
      store(); toStats(); note(T.cleared);
    });
  }
  function toStats() {
    Voice.stop();
    screen = "stats"; R = null;
    clear();
    var lv = lvOf(drill), st = statsOf(drill), keys = Theory.statKeys(drill, lv, save.dir);
    hd.appendChild(el("b", "ttl1", T.drills[drill][0] + " · " + fill(T.statsOf, { lv: lvName(drill, lv) })));
    var sc = function (k) { var r = st[k]; return r ? (r[1] + 1) / (r[0] + 2) : 2; };
    keys.sort(function (a, b) { return sc(a) - sc(b) || keys.indexOf(a) - keys.indexOf(b); });
    noteEl = el("p", "snote", T.statsNote);
    main.appendChild(noteEl);
    keys.forEach(function (k) {
      var r = st[k], l = keyLabel(drill, k);
      var b = button("", "srow", function () { sample(drill, k); });
      b.setAttribute("data-key", k);
      var top = el("span", "stop");
      top.appendChild(el("b", "", l[0]));
      if (l[1]) top.appendChild(el("span", "sname", l[1]));
      top.appendChild(el("i", "", r ? fill(T.statLine, { ok: r[1], n: r[0], p: Math.round(100 * r[1] / r[0]) }) : T.notYet));
      b.appendChild(top);
      var bar = el("span", "bar"), fillEl = el("span", "fill");
      fillEl.style.width = (r ? Math.round(100 * r[1] / r[0]) : 0) + "%";
      bar.appendChild(fillEl);
      b.appendChild(bar);
      var worst = null;
      if (r) for (var w in r[2]) if (!worst || r[2][w] > r[2][worst]) worst = w;
      if (worst) b.appendChild(el("span", "smiss", fill(T.heardMost, { b: wrongLabel(drill, worst), c: r[2][worst] })));
      main.appendChild(b);
    });
    var rs = button(T.reset, "", function () { sfx("tap"); askReset(); });
    rs.id = "reset";
    ft.appendChild(rs);
    var weak = Theory.weakest(keys, st);
    var wb = button(T.weak, "primary", function () {
      if (!weak.length) { sfx("err"); note(T.needMore); return; }
      startRound(weak);
    });
    wb.id = "weak";
    if (!weak.length) wb.classList.add("off");
    ft.appendChild(wb);
    syncKeys();
  }
  function preview(d, L) {
    if (d === "degree") return L.degs.map(function (x) { return x[0]; }).join(" ");
    return L.pool.map(function (id) { return d === "chordHear" || d === "chordSee" ? Theory.qual(id).btn : id; }).join(" ");
  }

  /* ---------------- a round ---------------- */
  /* weak: stats keys to ask instead of the whole level (a weak-spots round); its score is not a best */
  function startRound(weak) {
    hideTitle();
    save.last = drill; store();
    R = { i: 0, ok: 0, streak: 0, longest: 0, misses: {}, q: null, answered: false, sel: null, done: false,
      lv: lvOf(drill), dir: save.dir, prev: null, weak: weak && weak.length ? weak.slice() : null };
    nextQ();
  }
  function nextQ() {
    R.q = Theory.question(drill, R.lv, rnd, R.prev, R.dir, R.weak);
    R.prev = R.weak ? R.q.key : R.q.answer;
    R.answered = false; R.sel = null;
    screen = "quiz";
    drawQuiz();
    if (drill === "chordHear" || drill === "ivHear" || drill === "degree") sound(R.q, R.q.answer, "first");
    syncKeys();
  }
  function roundName() { return R.weak ? fill(T.weakLv, { lv: lvName(drill, R.lv) }) : lvName(drill, R.lv); }
  function seeMode() { return drill === "chordSee" || drill === "ivSee"; }

  function drawQuiz() {
    var q = R.q;
    clear();
    var h = el("div", "qh");
    h.appendChild(el("b", "", T.drills[drill][0] + " · " + roundName()));
    cntEl = el("span", "cnt", t("count", { i: R.i + 1, n: ROUND }) + "  " + t("streak", { s: R.streak }));
    h.appendChild(cntEl);
    hd.appendChild(h);

    var top = el("div", "prompt");
    if (seeMode()) {
      var big = el("div", "target");
      var small;
      if (drill === "chordSee") { big.textContent = q.name; small = label(q, q.answer)[1]; }
      else { big.textContent = q.answer + " " + (q.dir === "down" ? "\u2193" : q.dir === "together" ? "" : "\u2191"); small = label(q, q.answer)[1] + " · " + T[q.dir]; }
      top.appendChild(el("div", "which", drill === "chordSee" ? T.whichChord : T.whichIv));
      top.appendChild(big);
      top.appendChild(el("div", "tsmall", small));
    } else {
      if (drill === "degree") top.appendChild(el("div", "key", fill(q.minor ? T.minor : T.major, { k: q.key.name })));
      if (drill === "ivHear") top.appendChild(el("div", "key", T[q.dir]));
      var row = el("div", "replay");
      if (drill === "degree") {
        row.appendChild(button(T.whole, "", function () { sound(q, q.answer, "first"); }));
        row.appendChild(button(T.noteOnly, "", function () { sound(q, q.answer, "note"); }));
      } else {
        var a = button(T.again, "", function () { sound(q, q.answer, "block"); });
        a.id = "again";
        row.appendChild(a);
        if (drill === "chordHear") row.appendChild(button(T.spread, "", function () { sound(q, q.answer, "spread"); }));
      }
      top.appendChild(row);
    }
    noteEl = el("div", "note", seeMode() ? T.pickSound : T.pickName);
    noteEl.id = "note";
    top.appendChild(noteEl);
    main.appendChild(top);

    var grid = gridEl = el("div", "grid " + (seeMode() ? "g2" : q.choices.length > 9 ? "g4" : "g3"));
    grid.id = "grid";
    q.choices.forEach(function (id, k) {
      var b = el("button", "ans");
      b.type = "button";
      b.setAttribute("data-id", id);
      var l = label(q, id);
      b.appendChild(el("b", "", seeMode() ? String(k + 1) : l[0]));
      b.small = b.appendChild(el("span", "", seeMode() ? "" : l[1]));
      b.addEventListener("click", function () { tapAnswer(id); });
      grid.appendChild(b);
    });
    main.appendChild(grid);

    goEl = button(seeMode() ? T.choose : T.next, "primary", function () { onGo(); });
    goEl.id = "go";
    ft.appendChild(goEl);
    paintQuiz();
  }
  /* the answer grid's state: the pick, and after answering the right one and a wrong pick */
  function paintQuiz() {
    var q = R.q;
    [].forEach.call(gridEl.children, function (b) {
      var id = b.getAttribute("data-id");
      b.classList.toggle("sel", !R.answered && R.sel === id);
      b.classList.toggle("right", R.answered && id === q.answer);
      b.classList.toggle("wrong", R.answered && id === R.picked && id !== q.answer);
      if (seeMode() && R.answered) b.small.textContent = label(q, id)[0] + " " + label(q, id)[1];
    });
    var go = goEl;
    if (R.answered) { go.textContent = R.i + 1 >= ROUND ? T.results : T.next; go.disabled = false; go.style.visibility = ""; }
    else if (seeMode()) { go.textContent = T.choose; go.disabled = !R.sel; go.style.visibility = ""; }
    else go.style.visibility = "hidden";
  }
  function tapAnswer(id) {
    var q = R.q;
    if (R.answered) { sound(q, id, drill === "degree" ? "note" : "block"); return; }
    if (seeMode()) { R.sel = id; sound(q, id, "block"); paintQuiz(); return; }
    answer(id);
  }
  function onGo() {
    if (R.answered) {
      Voice.stop();
      R.i++;
      if (R.i >= ROUND) { finish(); return; }
      sfx("tap"); nextQ(); return;
    }
    if (seeMode() && R.sel) answer(R.sel);
    else sfx("err");
  }
  function answer(id) {
    var q = R.q, ok = id === q.answer;
    R.answered = true; R.picked = id;
    var st = save.stats[drill] || (save.stats[drill] = {}), row = st[q.key] || (st[q.key] = [0, 0, {}]);
    row[0]++;
    if (ok) row[1]++; else row[2][id] = (row[2][id] || 0) + 1;
    if (ok) { R.ok++; R.streak++; if (R.streak > R.longest) R.longest = R.streak; }
    else {
      R.streak = 0;
      var k = q.answer + ">" + id;
      R.misses[k] = (R.misses[k] || 0) + 1;
    }
    sfx(ok ? "ok" : "err");
    paintQuiz();
    note((ok ? t("right", { a: answerText(q, q.answer) }) : t("wrong", { a: answerText(q, q.answer) })) + "\n" + T.compare);
    if (cntEl) cntEl.textContent = t("count", { i: R.i + 1, n: ROUND }) + "  " + t("streak", { s: R.streak });
    /* in a see drill a wrong pick leaves the right sound unheard: play it now, so the ear learns the pair */
    if (!ok && seeMode()) sound(q, q.answer, "block");
    syncKeys();
  }

  function finish() {
    R.done = true;
    var k = bestKey(drill, R.lv, R.dir), was = save.best[k], fresh = !R.weak && (was === undefined || R.ok > was);
    if (fresh) save.best[k] = R.ok;
    store();
    screen = "result";
    clear();
    hd.appendChild(el("b", "ttl1", T.drills[drill][0] + " · " + roundName()));
    var box = el("div", "result");
    box.appendChild(el("div", "score", t("score", { s: R.ok, n: ROUND })));
    box.appendChild(el("div", "", t("longest", { s: R.longest }) + (fresh && R.ok > 0 ? " · " + T.newBest : "")));
    var ms = Object.keys(R.misses).sort(function (a, b) { return R.misses[b] - R.misses[a]; }).slice(0, 4);
    if (ms.length) {
      box.appendChild(el("h2", "", T.misses));
      ms.forEach(function (m) {
        var p = m.split(">"), q = R.q;
        var A = q.drill === "degree" ? p[0] : label(q, p[0])[0], B = q.drill === "degree" ? p[1] : label(q, p[1])[0];
        box.appendChild(el("div", "miss", t("heardAs", { a: A, b: B }) + (R.misses[m] > 1 ? " x" + R.misses[m] : "")));
      });
    }
    var line = fill(T.share, { app: T.app, drill: T.drills[drill][0], lv: roundName() + (isIv(drill) && !R.weak ? " " + T.dirs[R.dir] : ""),
      s: R.ok, n: ROUND, k: R.longest });
    var sh = el("div", "share", line);
    sh.id = "share";
    box.appendChild(sh);
    main.appendChild(box);
    ft.appendChild(button(T.menu, "", function () { sfx("tap"); toMenu(); }));
    var again = R.weak ? Theory.weakest(Theory.statKeys(drill, R.lv, R.dir), statsOf(drill)) : null;
    var ag = button(T.again2, "primary", function () { startRound(again); });
    ag.id = "go";
    ft.appendChild(ag);
    sfx(R.ok >= 8 ? "win" : "coin");
    syncKeys();
  }

  /* ---------------- the pause panel and help ---------------- */
  /* a small panel with two choices, the safe one first and selected (UI.md 8): ending a round, clearing the stats */
  function confirmPanel(text, safe, risky, onRisky) {
    pauseOpen = true;
    Voice.stop();
    var p = $("pause");
    p.innerHTML = "";
    var card = el("div", "card");
    card.appendChild(el("p", "", text));
    var row = el("div", "row");
    var keep = button(safe, "primary", function () { sfx("tap"); closePause(); });
    keep.id = "keep";
    row.appendChild(keep);
    var q = button(risky, "", function () { sfx("tap"); closePause(); onRisky(); });
    q.id = "quit";
    row.appendChild(q);
    card.appendChild(row);
    p.appendChild(card);
    p.classList.add("open");
    pendingRisky = onRisky;
  }
  var pendingRisky = null;
  function openPause() { confirmPanel(T.quitQ, T.keep, T.quit, toMenu); }
  function closePause() { pauseOpen = false; $("pause").classList.remove("open"); }
  function openHelp() {
    helpOpen = true;
    var hp = $("help");
    hp.innerHTML = "";
    var head = el("header");
    head.appendChild(el("b", "ttl1", T.helpTitle));
    hp.appendChild(head);
    var body = el("div", "hbody");
    HELP.forEach(function (s) { body.appendChild(el("h2", "", s[0])); body.appendChild(el("p", "", s[1])); });
    hp.appendChild(body);
    var f = el("footer");
    f.appendChild(button(T.back, "", function () { sfx("tap"); closeHelp(); }));
    hp.appendChild(f);
    hp.classList.add("open");
    if (typeof PAD.guard === "function" && !backOn) { backOn = true; PAD.on("back", onBack); }
  }
  function closeHelp() { helpOpen = false; $("help").classList.remove("open"); syncKeys(); }
  PAD.on("help", function () { if (!helpOpen && !pauseOpen && !titleUp) openHelp(); });

  /* keys from a keyboard or a controller: A plays again or goes on, B goes back */
  PAD.on("press", function (k) {
    if (titleUp) { if (titleMenu && k !== "b") titleMenu.press(k); return; }
    if (k === "b") { onBack(); return; }
    if (k !== "a" || helpOpen || pauseOpen) return;
    if (screen === "setup" || screen === "stats") { if (screen === "setup") startRound(); return; }
    if (screen === "result") { startRound(); return; }
    if (screen !== "quiz") return;
    if (R.answered || (seeMode() && R.sel)) { onGo(); return; }
    if (!seeMode()) sound(R.q, R.q.answer, "first");
  });

  document.documentElement.lang = EN ? "en" : "zh";
  document.title = T.app;
  /* for the tests: the round and the screen, and the taps a player makes */
  window.__ear = { round: function () { return R; }, screen: function () { return screen; }, save: function () { return save; },
    open: function (d) { toSetup(d); }, level: function (i) { save.lv[drill] = i; toSetup(drill); }, dir: function (k) { save.dir = k; toSetup(drill); },
    start: function () { startRound(); }, tap: function (id) { tapAnswer(id); }, go: function () { onGo(); }, back: onBack,
    pauseOpen: function () { return pauseOpen; }, quit: function () { var f = pendingRisky; closePause(); if (f) f(); },
    stats: function () { toStats(); }, weak: function () { var k = Theory.weakest(Theory.statKeys(drill, lvOf(drill), save.dir), statsOf(drill)); if (k.length) startRound(k); return k; },
    askReset: function () { askReset(); }, title: function () { return titleUp; }, enter: function () { enter(); }, note: function () { return noteEl && noteEl.textContent; } };
  mountTitle();
  function begin(s) { adopt(s); Voice.setLevel(save.vol); toMenu(); }
  PAD.load("ear").then(begin, function () { begin(null); });
})();
