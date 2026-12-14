/* 地板夜市 / Night Market: 我的形象 / My look, from the street's START menu or the title screen. Three ways to change
   how you look: paste a look code or a reply from the character page (special/floor-market), spin through random people,
   or go back to the default. A new look shows in full first; A keeps it, B leaves it. The look is kept in the
   save as its code (save.me). MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var P = NMPeople;

  /* pasted text -> {look, code} or {err: words to show}. A reply's JSON is read only for its look, so a reply
     whose lines were edited after it was made still gives its look. */
  NM.parseLook = function (text) {
    var s = String(text || "").trim(), code = s;
    if (!s) return { err: t("先贴上代码", "Paste a code first") };
    if (s.charAt(0) === "{") {
      var o = null;
      try { o = JSON.parse(s); } catch (e) { try { o = JSON.parse(s.replace(/[“”„‟″＂]/g, '"')); } catch (e2) { o = null; } }
      if (!o || typeof o.look !== "string") return { err: t("这段 JSON 里没有 look", "No look in this JSON") };
      code = o.look;
    }
    var d = P.decode(code);
    if (d.look) return { look: d.look, code: P.encode(d.look) };
    var why = {
      prefix: t("代码要以 N1 开头", "A code starts with N1"),
      length: t("代码长度不对", "The code is the wrong length"),
      letter: t("代码里有认不出的字", "The code has a letter it can't read"),
      check: t("有个字抄错了", "A letter is copied wrong"),
      range: t("这个代码超出了范围", "The code is out of range")
    };
    return { err: why[d.err] || why.check };
  };
  /* keep a look (null: back to the default) */
  NM.setMe = function (look) {
    NM.S.me = look ? P.encode(look) : null;
    NM.save();
  };

  var MENU = [
    { id: "paste", zh: "贴代码", en: "Paste code" },
    { id: "spin", zh: "摇一个", en: "Spin one" },
    { id: "reset", zh: "换回默认", en: "Default" },
    { id: "back", zh: "返回", en: "Back" }
  ];
  var ROW_Y = 22, ROW_H = 20, MENU_X = 74;
  var sel = 0, mode = "menu", tryLook = null, tryPic = null, seed = 0, note = 0, noteText = "", sheet = null;

  function picOf(look) { return P.render(look, { size: "full", dir: 0, frame: 0 }); }
  function say(text) { noteText = text; note = 2; }
  var from = null;                 /* "title" when it was opened from the title screen, else the street's START menu */
  function leaveMe() { game.go(from === "title" ? "title" : "street", {}); }
  function goBack() {
    if (sheet) { closeSheet(); return; }
    if (mode !== "menu") { mode = "menu"; sfx("tap"); return; }
    sfx("tap"); leaveMe();
  }

  /* trying a look: A keeps it, B goes back to the menu */
  function tryOn(look) { tryLook = look; tryPic = picOf(look); }
  function startSpin() { mode = "spin"; seed = 1000 + Math.floor(NM.rnd.next() * 900000); tryOn(P.seeded(seed)); }
  function spin(d) { seed += d; tryOn(P.seeded(seed)); sfx("move"); }
  function keep() {
    NM.setMe(tryLook); mode = "menu"; sfx("ok");
    say(t("换好了", "Done"));
  }
  function pick(i) {
    var id = MENU[i].id;
    if (id === "paste") { sfx("tap"); openSheet(); }
    else if (id === "spin") { sfx("tap"); startSpin(); }
    else if (id === "reset") {
      if (!NM.S.me) { sfx("nope"); say(t("已经是默认的了", "Already the default")); return; }
      NM.setMe(null); sfx("ok"); say(t("换回默认了", "Back to the default"));
    } else { sfx("tap"); leaveMe(); }
  }

  /* ---- the paste sheet: free text is an HTML screen over the game (sdk/UI.md), four tones ---- */
  function closeSheet() {
    if (!sheet) return;
    try { sheet.box.parentNode.removeChild(sheet.box); } catch (e) {}
    sheet = null;
  }
  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }
  function openSheet() {
    if (typeof document === "undefined" || !document.body) return;
    closeSheet();
    var ink = "#1f2a14", dark = "#4a5a32", paper = "#a3ad7e";
    var box = el("div", "position:fixed;left:0;top:0;right:0;bottom:0;z-index:30;background:" + paper + ";color:" + ink +
      ";display:flex;flex-direction:column;gap:10px;padding:16px;box-sizing:border-box;overflow:auto;font:16px/1.4 sans-serif");
    var st = el("style");
    st.textContent = ".nm-me-paste::placeholder{color:" + dark + "}";
    box.appendChild(st);
    box.appendChild(el("div", "font-weight:bold", t("贴上形象代码", "Paste a look code")));
    box.appendChild(el("div", "color:" + dark, t("代码像 N1-2N4852B5PG2180。特别企划页面导出的 JSON 也行，只用里面的形象。",
      "A code looks like N1-2N4852B5PG2180. A reply's JSON from the character page works too; only its look is used.")));
    var area = el("textarea", "width:100%;box-sizing:border-box;min-height:96px;font:16px/1.4 monospace;padding:8px;border:2px solid " + ink +
      ";background:" + paper + ";color:" + ink + ";border-radius:0;resize:vertical");
    area.className = "nm-me-paste";
    area.placeholder = "N1-...";
    area.setAttribute("autocapitalize", "characters");
    area.setAttribute("autocorrect", "off");
    area.setAttribute("spellcheck", "false");
    box.appendChild(area);
    var err = el("div", "min-height:22px;font-weight:bold");
    box.appendChild(err);
    var row = el("div", "display:flex;gap:10px");
    var ok = el("button", "flex:1;min-height:44px;font:16px sans-serif;background:" + ink + ";color:" + paper + ";border:2px solid " + ink + ";border-radius:0", t("看看", "Preview"));
    var no = el("button", "flex:1;min-height:44px;font:16px sans-serif;background:" + paper + ";color:" + ink + ";border:2px solid " + ink + ";border-radius:0", t("算了", "Cancel"));
    row.appendChild(ok); row.appendChild(no);
    box.appendChild(row);
    /* typing stays in the box: the game's keys (X, Z, Enter, arrows) must not take the letters */
    ["keydown", "keyup", "keypress"].forEach(function (k) {
      box.addEventListener(k, function (e) {
        e.stopPropagation();
        if (k === "keydown" && e.key === "Escape") { e.preventDefault(); closeSheet(); }
      });
    });
    ok.addEventListener("click", function () {
      var r = NM.parseLook(area.value);
      if (r.err) { err.textContent = r.err; sfx("nope"); return; }
      closeSheet(); mode = "try"; tryOn(r.look); sfx("ok");
    });
    no.addEventListener("click", function () { closeSheet(); sfx("tap"); });
    document.body.appendChild(box);
    sheet = { box: box, area: area };
    try { area.focus(); } catch (e) {}
  }

  /* ---- the screen ---- */
  function arrowLeft(g, x, y) { for (var i = 0; i < 5; i++) g.rect(x + i, y + 4 - i, 1, 1 + i * 2, INK); }
  function arrowRight(g, x, y) { for (var i = 0; i < 5; i++) g.rect(x + 4 - i, y + 4 - i, 1, 1 + i * 2, INK); }
  function button(g, x, y, w, text, on) {
    g.window(x, y, w, 16, { thin: true });
    if (on) g.rect(x + 1, y + 1, w - 2, 14, INK);
    g.text(text, x + w / 2, y + 1, { align: "center", color: on ? PAPER : INK });
  }
  var BTN_Y = 127;
  function hit(x, y, w, h) { var q = game.pointer; return q.x >= x && q.x < x + w && q.y >= y && q.y < y + h; }

  game.scene("me", {
    enter: function (args) {
      from = args && args.from || null; NM.current = "me";
      sel = 0; mode = "menu"; note = 0; closeSheet();
      NM.leave(goBack);
    },
    exit: function () { closeSheet(); },
    update: function (dt) {
      note = Math.max(0, note - dt);
      if (sheet) return;
      if (mode === "menu") {
        var d = game.dir();
        if (d.y) { sel = (sel + d.y + MENU.length) % MENU.length; sfx("move"); }
        if (game.pressed("a")) { pick(sel); return; }
        if (game.pressed("b")) { goBack(); return; }
        if (NM.worldTap()) {
          for (var i = 0; i < MENU.length; i++) if (hit(MENU_X - 2, ROW_Y + i * ROW_H, 160 - MENU_X, ROW_H)) { sel = i; pick(i); return; }
        }
        return;
      }
      /* try / spin: A keeps, B goes back, left and right spin */
      if (mode === "spin") {
        var s = game.dir();
        if (s.x) spin(s.x);
      }
      if (game.pressed("a")) { keep(); return; }
      if (game.pressed("b")) { goBack(); return; }
      if (NM.worldTap()) {
        if (hit(8, BTN_Y, 70, 16)) { keep(); return; }
        if (hit(82, BTN_Y, 70, 16)) { goBack(); return; }
        if (mode === "spin" && game.pointer.y > HUD && game.pointer.y < BTN_Y) spin(game.pointer.x < 80 ? -1 : 1);
      }
    },
    draw: function (g) {
      g.clear(PAPER);
      NM.hud(g, t("我的形象", "My look"));
      if (mode === "menu") {
        var me = NM.me(), pic = picOf(me.look);
        g.sprite(pic, 36 - pic.ax, 124 - pic.h);
        for (var i = 0; i < MENU.length; i++) {
          var y = ROW_Y + i * ROW_H;
          if (i === sel) g.arrow(MENU_X, y + 4, "right");
          g.text(T(MENU[i]), MENU_X + 8, y);
        }
        g.rect(0, 128, 160, 16, DARK);
        if (note > 0) g.text(noteText, 4, 129, { color: PAPER });
        else g.text(NM.S.me ? P.encode(me.look) : t("默认的样子", "The default look"), 4, 129, { color: PAPER });
        return;
      }
      g.sprite(tryPic, 80 - tryPic.ax, 125 - tryPic.h);
      if (mode === "spin") { arrowLeft(g, 30, 66); arrowRight(g, 125, 66); }
      g.text(P.encode(tryLook), 80, HUD + 1, { align: "center", color: DARK });
      button(g, 8, BTN_Y, 70, t("A 就要这个", "A Keep"), true);
      button(g, 82, BTN_Y, 70, t("B 算了", "B Back"), false);
    }
  });
})();
