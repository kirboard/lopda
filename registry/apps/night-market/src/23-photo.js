/* 地板夜市 / Night Market: 合影, the group photo (owner, 2026-12-15). A camera stands on its tripod in the backyard
   every night. A at it and the photographer runs over: the author's forum ID, staff of the market (NM.staff,
   18-crowd.js), who otherwise walks the street like everyone. Yes calls everyone from the forum to the yard, where
   they line up in rows under a banner 《地板夜市合影留念 yyyy.mm.dd》 held up on two bamboo poles. You walk among them
   first: the name of whoever you stand next to shows over their head, A gets their line. Back at the tripod: the
   photographer sets the self-timer and, three, two, one, runs to the spot kept for him in the front row beside you; a
   flash, and the photo is saved to the phone as a PNG through PAD.exportFile (the "files" permission), with the names
   under the picture row by row, front row first, left to right, like a class photo, and who took it. Then everyone
   goes home and the night ends.
   Rows: as many as keep the photo about as wide as a photo (owner: few people can still stand in rows), front rows
   full, filled from the middle out; each row further back stands a little higher. MIT License. */
(function () {
  var SP = 14, UP = 13, HEAD = 13, SW = 27, SH = 40, VIEW_H = 144 - HUD;
  var lay = null, ppl = [], cam = { x: 0, y: 0 }, p = { x: 0, y: 0, face: "up", step: 0, moving: false };
  var phase = "", tm = 0, near = null, nearCam = false, said = null, flash = 0, grab = null;

  NM.photoTitle = function () {
    var d = NM.today(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    return t("地板夜市合影留念", "Night Market group photo") + " " + d.getFullYear() + "." + z(d.getMonth() + 1) + "." + z(d.getDate());
  };
  /* the spots: rows from the front, each row centred, a row further back half a step over and rise[r] pixels higher
     (UP when not given); slots sorted front row first, then from the middle out */
  NM.photoLayout = function (n, g, rise) {
    var rows = Math.max(1, Math.round(Math.sqrt(n / 4))), per = Math.ceil(n / rows), slots = [], left = n;
    var gw = (per - 1) * SP + SW + (rows > 1 ? SP / 2 : 0);
    var title = NM.photoTitle(), tw = g ? g.measure(title) : title.length * 8;
    var pw = Math.ceil(Math.max(gw + 32, tw + 44, 150)), cx = Math.round(pw / 2);
    var up = [0], r;
    for (r = 1; r < rows; r++) up.push(up[r - 1] + (rise && rise[r] ? rise[r] : UP));
    var top = 34, fy = top + up[rows - 1] + SH;
    for (r = 0; r < rows; r++) {
      var cnt = Math.min(per, left), off = r % 2 ? SP / 2 : 0;
      left -= cnt;
      for (var i = 0; i < cnt; i++) slots.push({ row: r, x: Math.round(cx + (i - (cnt - 1) / 2) * SP + off), y: fy - up[r], mid: Math.abs(i - (cnt - 1) / 2) });
    }
    slots.sort(function (a, b) { return a.row - b.row || a.mid - b.mid || a.x - b.x; });
    return { rows: rows, per: per, slots: slots, pw: pw, cx: cx, top: top, fy: fy, ph: fy + 12, title: title, tw: tw, sh: fy + 56 };
  };
  /* how far down a person's sprite their hair or hat starts: a smaller number is a taller person */
  function headTop(who) {
    var f = NM.walkFrames(who, 0)[0];
    for (var y = 0; y < f.h; y++) for (var x = 0; x < f.w; x++) if (f.px[y * f.w + x] !== 255) return y;
    return f.h;
  }
  /* who stands where, like a class photo: you front and centre with the photographer beside you, the shortest in
     front and the tallest at the back, the taller ones of each row towards its middle. Each row then stands just
     high enough that every head clears the heads in front (owner, 2026-12-15: faces at the back were hidden).
     The photographer waits at the tripod until the self-timer runs. */
  function gather(g) {
    var cam = NM.staff("photo"), first = [{ who: NM.me(), me: true }, { who: NM.photoWho(), cam: true }];
    var rest = NM.forumPeople().filter(function (w) { return !cam || w.id !== cam.id; }).map(function (w, i) { return { who: w, n: i }; });
    first.concat(rest).forEach(function (o) { o.top = headTop(o.who); });
    rest.sort(function (a, b) { return b.top - a.top || a.n - b.n; });   /* shortest first: they fill the front */
    var n = first.length + rest.length;
    lay = NM.photoLayout(n, g);
    var at = [], slots = lay.slots, k = first.length;
    first.forEach(function (o, i) { at[i] = o; });
    for (var r = 0; r < lay.rows; r++) {   /* a row's people, tallest to the middle spots */
      var idx = [], i;
      for (i = first.length; i < n; i++) if (slots[i].row === r) idx.push(i);
      var grp = rest.slice(k - first.length, k - first.length + idx.length).sort(function (a, b) { return a.top - b.top || a.n - b.n; });
      for (i = 0; i < idx.length; i++) at[idx[i]] = grp[i];
      k += idx.length;
    }
    var rise = [0];
    for (r = 1; r < lay.rows; r++) {   /* each back chin above the hair of whoever stands in front of it */
      var need = UP;
      for (var b = 0; b < n; b++) {
        if (slots[b].row !== r) continue;
        for (var f = 0; f < n; f++) if (slots[f].row === r - 1 && Math.abs(slots[f].x - slots[b].x) < SP) need = Math.max(need, at[b].top + HEAD - at[f].top);
      }
      rise.push(need);
    }
    lay = NM.photoLayout(n, g, rise);
    var list = at;
    ppl = list.map(function (o, i) {
      var s = lay.slots[i];
      o.sx = s.x; o.sy = s.y; o.row = s.row; o.say = 0;
      o.x0 = Math.round(s.x + rand(-60, 60)); o.y0 = lay.sh + 24; o.delay = Math.min(1.6, i * 0.04); o.x = o.x0; o.y = o.y0;
      if (o.cam) { o.x0 = o.x = lay.cx + 12; o.y0 = o.y = lay.fy + 34; o.delay = 99; }
      return o;
    });
  }
  /* A at the tripod in the yard: the photographer runs over from the left with a word, then asks */
  NM.photoAsk = async function (o) {
    NM.busy = true; sfx("tap");
    o.run = game.time; o.say = 2.4;
    await game.wait(0.9);
    var i = await game.choose([t("召集大家", "Call everyone"), t("再逛逛", "Not yet")], { title: t("拍大合照？拍完今晚就散场", "Photo? It ends the night") });
    NM.busy = false; o.run = null; o.say = 0;
    if (i === 0) { sfx("ok"); game.go("photo", {}); }
  };
  /* the tripod in the yard, and the photographer while he is there */
  NM.tripodYard = function (g, o, tt) {
    NM.tripod(g, o.x, o.y);
    if (o.run == null) return;
    var k = clamp((tt - o.run) / 0.6, 0, 1), fr = NM.walkFrames(NM.photoWho(), 2), x = Math.round(o.x - 60 + 46 * k);
    var spr = k < 1 ? fr[[1, 0, 2, 0][Math.floor(tt * 10) % 4]] : NM.walkFrames(NM.photoWho(), 0)[0];
    g.sprite(spr, x - fr[0].ax, Math.round(o.y + 2) - spr.h);
  };

  /* ---- the picture, in picture coordinates: the yard at night, the banner, the people in rows ---- */
  function drawBack(g, pw, ph) {
    g.rect(0, 0, pw, ph + 60, INK);
    for (var bx = -8; bx < pw; bx += 34) {
      var k = Math.floor((bx + 400) / 34), hh = 12 + ((k * 37) & 7) * 2, by = lay.top + 22;
      g.rect(bx + 2, by - hh, 30, hh, DARK);
      for (var wy = by - hh + 3; wy < by - 2; wy += 5) for (var wx = bx + 5; wx < bx + 29; wx += 7) if (((wx + wy + k * 3) & 5) === 1) g.rect(wx, wy, 2, 2, MID);
    }
    var gy = lay.top + 20;
    g.rect(0, gy, pw, ph + 60 - gy, DARK);
    for (var ey = gy + 2; ey < ph + 60; ey += 5) for (var ex = (ey * 7) & 15; ex < pw; ex += 19) g.pixel(ex, ey, (ex + ey) % 3 ? INK : MID);
    tree(g, 10, lay.fy - 4); tree(g, pw - 10, lay.fy - 4);
    /* the banner: red cloth in four tones is paper, ink letters, a scalloped hem, tied to two bamboo poles */
    var w = lay.tw + 16, x = Math.round(lay.cx - w / 2), y = 6;
    for (var s = 0; s < 2; s++) {
      var px = s ? x + w + 1 : x - 3;
      g.rect(px, y - 4, 2, lay.fy - y - 6, MID);
      for (var j = y; j < lay.fy - 10; j += 6) g.pixel(px + 1, j, DARK);
    }
    g.rect(x, y, w, 15, PAPER); g.rect(x, y, w, 1, MID);
    for (var h = 0; h < w; h += 4) g.rect(x + h, y + 15, 2, 1, MID);
    g.text(lay.title, lay.cx, y + 1, { align: "center" });
  }
  function tree(g, x, y) {
    g.rect(x - 2, y - 16, 4, 16, INK); NM.disc(g, x, y - 26, 12, 11, INK); NM.disc(g, x - 3, y - 29, 7, 6, DARK);
  }
  function standing(o) { return NM.walkFrames(o.who, 0)[0]; }
  function drawPerson(g, o, walking) {
    var fr = NM.walkFrames(o.who, walking || (o.cam && o.x === o.x0 && o.y === o.y0) ? 1 : 0), spr = walking ? fr[[1, 0, 2, 0][Math.floor(game.time * 6 + o.sx) % 4]] : fr[0];
    g.sprite(spr, Math.round(o.x - fr[0].ax), Math.round(o.y) - spr.h);
  }
  /* the people back to front; on the screen you walk among them and the tripod stands in front, not in the photo */
  function drawRows(g, withYou, withCam) {
    var list = ppl.filter(function (o) { return !o.me || !withYou; }).map(function (o) { return { y: o.y + (o.me ? 0.5 : 0), o: o }; });
    if (withYou) list.push({ y: p.y + 0.5, you: true });
    if (withCam) list.push({ y: lay.fy + 34.2, cam: true });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (e) {
      if (e.you) drawYou(g);
      else if (e.cam) NM.tripod(g, lay.cx, lay.fy + 34, phase === "count");
      else drawPerson(g, e.o, e.o.y !== e.o.sy || e.o.x !== e.o.sx);
    });
  }
  function drawYou(g) {
    var d = p.face === "down" ? 0 : p.face === "up" ? 1 : 2, fr = NM.walkFrames(NM.me(), d);
    var spr = fr[p.moving ? [1, 0, 2, 0][Math.floor(p.step * 6) % 4] : 0], flip = p.face === "left";
    g.sprite(spr, Math.round(p.x - (flip ? spr.w - 1 - fr[0].ax : fr[0].ax)), Math.round(p.y) - spr.h, { flip: flip });
  }
  /* the photographer: the author's forum ID, or a market hand when the forum list has none */
  var whoOf = null, whoFor = null;   /* one object while the forum list stays, so its frames are drawn once */
  NM.photoWho = function () {
    if (whoFor !== NM.FORUM) { whoFor = NM.FORUM; whoOf = NM.staff("photo") || { look: NMPeople.seeded(5340), lines: [] }; }
    return whoOf;
  };
  /* the camera on its tripod, its lens towards the rows; the self-timer's light blinks while it counts */
  NM.tripod = function (g, x, y, timer) {
    g.line(x, y - 18, x - 5, y, MID); g.line(x, y - 18, x + 5, y, MID); g.line(x, y - 18, x, y - 1, MID);
    g.rect(x - 5, y - 26, 11, 8, INK); g.frame(x - 5, y - 26, 11, 8, MID); g.rect(x - 2, y - 28, 5, 2, MID);
    if (timer && Math.floor(game.time * 4) % 2) g.rect(x + 3, y - 25, 2, 2, PAPER);
  };

  /* the whole photo: a paper border, the picture, the names under it */
  NM.photoRoster = function (g, width) {
    var out = [], names = ppl.slice();
    for (var r = 0; r < lay.rows; r++) {
      var row = names.filter(function (o) { return o.row === r; }).sort(function (a, b) { return a.sx - b.sx; });
      if (!row.length) continue;
      var head = r === 0 ? t("前排左起：", "Front row, from left: ") : t("第{n}排：", "Row {n}: ", { n: r + 1 });
      /* names whole: a line breaks between two names, never inside one */
      var sep = t("、", ", "), line = head;
      row.forEach(function (o, i) {
        var nm = (o.me ? t("我", "me") : o.who.id) + (i < row.length - 1 ? sep : "");
        if (line !== head && line !== "" && g.measure(line + nm) > width) { out.push(line); line = ""; }
        line += nm;
        if (g.measure(line) > width) { var w = g.wrap(line, width); out = out.concat(w.slice(0, -1)); line = w[w.length - 1]; }
      });
      if (line) out.push(line);
    }
    var ph = NM.staff("photo");
    if (ph) out.push(t("摄影：{n}（定时自拍）", "Photo: {n} (self-timer)", { n: ph.id }));
    return out;
  };
  /* two pictures, the photo and its name card, the same width (owner, 2026-12-15: with the names under it the photo
     ran long): the card is offered after the photo is saved */
  var B = 6;
  function drawPhoto(g, w, h) {
    g.rect(0, 0, w, h, PAPER);
    g.origin(gOx + B, gOy + B);
    drawBack(g, lay.pw, lay.ph);
    drawRows(g, false, false);
    g.origin(gOx, gOy);
    g.rect(0, B + lay.ph, w, h - B - lay.ph, PAPER);
    g.frame(B - 1, B - 1, lay.pw + 2, lay.ph + 2, INK);
  }
  function drawNames(g, w, h, lines) {
    g.rect(0, 0, w, h, PAPER);
    g.text(lay.title, B + 2, B, { color: INK });
    g.line(B, B + g.lineHeight + 2, w - B - 1, B + g.lineHeight + 2, MID);
    for (var i = 0; i < lines.length; i++) g.text(lines[i], B + 2, B + g.lineHeight + 6 + i * g.lineHeight, { color: DARK });
  }
  var gOx = 0, gOy = 0;
  /* a picture in tones, drawn 160 x 144 at a time into the world and read back (lo-game has one surface) */
  function tiles(g, w, h, draw) {
    var buf = new Uint8Array(w * h);
    for (var ty = 0; ty < h; ty += 144) for (var tx = 0; tx < w; tx += 160) {
      g.clip(); g.clear(PAPER);
      gOx = -tx; gOy = -ty; g.origin(gOx, gOy);
      draw();
      g.origin(0, 0);
      for (var y = 0; y < 144 && ty + y < h; y++) for (var x = 0; x < 160 && tx + x < w; x++) buf[(ty + y) * w + tx + x] = g.get(x, y);
    }
    gOx = 0; gOy = 0; g.origin(0, 0); g.clip();
    return { w: w, h: h, px: buf };
  }
  /* the photo, with its name card as .names */
  NM.photoTones = function (g) {
    var w = lay.pw + B * 2, h = B + lay.ph + B, lines = NM.photoRoster(g, w - B * 2 - 4);
    var ph = tiles(g, w, h, function () { drawPhoto(g, w, h); });
    var nh = B + g.lineHeight + 6 + lines.length * g.lineHeight + B;
    ph.names = tiles(g, w, nh, function () { drawNames(g, w, nh, lines); });
    return ph;
  };
  /* tones to a PNG at twice the size, written with putImageData only */
  function png(ph) {
    try {
      var k = 2, c = document.createElement("canvas"), x = c.getContext && c.getContext("2d");
      if (!x) return null;
      c.width = ph.w * k; c.height = ph.h * k;
      var im = x.createImageData(c.width, c.height), d = im.data, rgb = LoGame.TONES.map(function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
      for (var y = 0; y < c.height; y++) for (var xx = 0; xx < c.width; xx++) {
        var v = rgb[ph.px[Math.floor(y / k) * ph.w + Math.floor(xx / k)]] || rgb[3], o = (y * c.width + xx) * 4;
        d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      return c.toDataURL("image/png");
    } catch (e) { return null; }
  }
  NM.photoFile = function (what) {
    var d = NM.today(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    return "nightmkt-" + (what || "photo") + "-" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + ".png";
  };
  async function save(pic, what) {
    var data = png(pic);
    if (!data || typeof PAD === "undefined" || !PAD || typeof PAD.exportFile !== "function") return "none";
    try { return await PAD.exportFile({ name: NM.photoFile(what), type: "image/png", data: data }); } catch (e) { return "none"; }
  }
  async function deliver(ph) {
    var r = await save(ph, "photo"), rn = null;
    if (r === "saved" && ph.names) {
      var i = await game.choose([t("存名单", "Save names"), t("不用了", "No thanks")], { title: t("名单也存一张吗？", "Save the names too?") });
      if (i === 0) rn = await save(ph.names, "names");
    }
    var S = NM.S;
    S.coins = 0; S.endShown = S.night; NM.save();
    await game.say([
      r === "saved" ? (rn === "saved" ? t("照片和名单都存到手机里了。", "The photo and the names are saved.") : t("照片洗好了，存到手机里了。", "The photo is developed and saved."))
        : r === "cancelled" ? t("照片没有存。", "The photo was not saved.") : t("这台掌机存不了照片。", "This handheld cannot save the photo."),
      t("大家散了，今晚的夜市收摊了。想再来，去换币摊开下一晚。", "Everyone goes home. The market is closed for tonight. The coin booth starts a new night.")
    ]);
    NM.busy = false;
    game.go("street", {});
  }

  /* ---- the scene ---- */
  function camTo(x, y, snap) {
    var tx = lay.pw <= 160 ? Math.round((lay.pw - 160) / 2) : clamp(x - 80, 0, lay.pw - 160), ty = clamp(y - 96, 0, Math.max(0, lay.sh - VIEW_H));
    cam.x = snap ? tx : Math.round(LoGame.lerp(cam.x, tx, 0.18)); cam.y = snap ? ty : Math.round(LoGame.lerp(cam.y, ty, 0.18));
  }
  function nearOne() {
    var best = null, bd = 12;
    for (var i = 0; i < ppl.length; i++) {
      var o = ppl[i]; if (o.me || (o.cam && o.x === o.x0 && o.y === o.y0)) continue;
      var d = Math.abs(o.x - p.x) + Math.abs(o.y - p.y) * 1.5;
      if (Math.abs(o.x - p.x) < 9 && Math.abs(o.y - p.y) < 7 && d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function label(g, x, y, text) {
    var w = g.measure(text) + 8, lx = clamp(Math.round(x - w / 2), 2, 158 - w), ly = clamp(y - 16, HUD + 1, 128);
    g.window(lx, ly, w, 15, { thin: true }); g.text(text, lx + 4, ly + 1);
  }
  async function shoot() {
    NM.busy = true;
    var i = await game.choose([t("拍吧", "Take it"), t("再看看", "Not yet")], { title: t("人都齐了，拍吗？", "All here. Take it?") });
    if (i !== 0) { NM.busy = false; return; }
    var me = ppl.filter(function (o) { return o.me; })[0];
    p.x = me.sx; p.y = me.sy; p.face = "down"; p.moving = false; near = null; said = null;
    phase = "count"; tm = 3; sfx("ok");
  }
  game.scene("photo", {
    enter: function () {
      NM.leave(function () { if (!NM.busy) game.go("street", {}); });
      gather(null); phase = "gather"; tm = 0; flash = 0; grab = null; said = null;
      p.x = lay.cx - 20; p.y = lay.fy + 44; p.face = "up"; p.moving = false;
      camTo(lay.cx, lay.fy, true);
      game.music(NM.song("street"));
    },
    update: function (dt) {
      if (phase === "count") {   /* three, two, one: a tick on each, the shutter at nought */
        var c0 = Math.ceil(tm);
        tm -= dt;
        if (Math.ceil(tm) !== c0) sfx(tm > 0 ? "tick" : "pop");
        ppl.forEach(function (o) {   /* the photographer runs from the tripod to his spot, there before nought */
          if (!o.cam) return;
          var k = clamp((2.6 - tm) / 2, 0, 1);
          o.x = Math.round(o.x0 + (o.sx - o.x0) * k); o.y = Math.round(o.y0 + (o.sy - o.y0) * k);
        });
        if (tm <= 0) { phase = "flash"; flash = 0.6; grab = true; }
        camTo(lay.cx, lay.fy - 20, false);
        return;
      }
      tm += dt;
      ppl.forEach(function (o) {
        if (o.say > 0) o.say -= dt;
        if (o.cam) return;
        /* walking in only while they gather: after the shutter tm counts again from nought, and a phone that runs
           two ticks before a frame would otherwise send everyone back to the start before the photo is drawn */
        var k = phase === "gather" || phase === "walk" ? clamp((tm - o.delay) / 1.4, 0, 1) : 1;
        o.x = Math.round(o.x0 + (o.sx - o.x0) * k); o.y = Math.round(o.y0 + (o.sy - o.y0) * k);
      });
      if (phase === "gather") { if (tm > 3.2) phase = "walk"; camTo(lay.cx, lay.fy, false); if (game.pressed("b")) game.go("street", {}); return; }
      if (phase === "flash") {
        flash -= dt;
        if (flash <= 0 && phase === "flash" && grab && grab.w) { phase = "done"; deliver(grab); }
        return;
      }
      if (phase !== "walk" || NM.busy) return;
      if (game.pressed("b")) { sfx("tap"); game.go("street", {}); return; }
      var dx = (game.btn("right") ? 1 : 0) - (game.btn("left") ? 1 : 0), dy = (game.btn("down") ? 1 : 0) - (game.btn("up") ? 1 : 0);
      if (!dx && !dy && NM.worldTap(true)) {
        var tx = game.pointer.x + cam.x - p.x, ty = game.pointer.y - HUD + cam.y - p.y;
        dx = Math.abs(tx) > 4 ? (tx > 0 ? 1 : -1) : 0; dy = Math.abs(ty) > 4 ? (ty > 0 ? 1 : -1) : 0;
      }
      p.moving = !!(dx || dy);
      if (p.moving) {
        var len = Math.sqrt(dx * dx + dy * dy), sp = 46 * dt / len;
        p.x = clamp(p.x + dx * sp, 8, lay.pw - 8); p.y = clamp(p.y + dy * sp, lay.top + SH - 2, lay.sh - 4);
        p.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
        p.step += dt;
      }
      camTo(p.x, p.y, false);
      near = nearOne();
      nearCam = !near && Math.abs(p.x - (lay.cx + 6)) < 18 && Math.abs(p.y - (lay.fy + 34)) < 12;
      if (game.pressed("a")) {
        if (near) { near.say = 2.2; said = NM.nextLine(near.who); sfx("tap"); }
        else if (nearCam) shoot();
      }
    },
    draw: function (g) {
      if (grab === true) grab = NM.photoTones(g);   /* the shutter: the photo is taken from this frame */
      g.clear(INK);
      g.origin(-cam.x, HUD - cam.y); g.clip(cam.x, cam.y, 160, VIEW_H);
      drawBack(g, lay.pw, lay.sh);
      drawRows(g, phase === "gather" || phase === "walk", true);
      g.origin(0, 0); g.clip();
      var sx = function (x) { return Math.round(x - cam.x); }, sy = function (y) { return Math.round(y - cam.y + HUD); };
      if (phase === "walk" && !NM.busy) {
        if (near) label(g, sx(near.x), sy(near.y) - SH - 2, near.say > 0 && said ? said : near.who.id);
        else if (nearCam) label(g, sx(lay.cx + 12), sy(lay.fy + 34) - SH - 2, (NM.photoWho().id ? NM.photoWho().id + t("：", ": ") : "") + t("A 拍照", "A: take it"));
        if (tm < 7) { g.window(4, 126, 152, 16, { thin: true }); g.text(t("看看都有谁，好了找三脚架", "Look round, then tripod"), 80, 127, { align: "center" }); }
      }
      if (phase === "count") {
        var n = Math.max(1, Math.ceil(tm));
        g.window(126, HUD + 3, 30, 22); g.text(String(n), 141, HUD + 8, { align: "center" });
      }
      if (phase === "flash" || phase === "done") {
        var f = Math.max(0, flash);
        if (f > 0.35) g.rect(0, HUD, 160, VIEW_H, PAPER); else if (f > 0) g.dither(0, HUD, 160, VIEW_H, PAPER, f > 0.2 ? 3 : f > 0.1 ? 2 : 1);
      }
      NM.hud(g, t("合影", "Photo"));
    }
  });
  /* for the tests */
  NM.photoState = function () { return { lay: lay, ppl: ppl, phase: phase, p: p, near: near, grab: grab }; };
})();
