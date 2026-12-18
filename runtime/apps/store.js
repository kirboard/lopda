/*
 * Lo-PDA built-in: the app store (community registry), the preinstalled apps, and the sandboxed runner
 * with its PAD bridge (storage, sounds, music and ambience, buttons, files behind the runtime's own confirm dialog, tilt and
 * the microphone through runtime/sensors.js, asked for on the same dialog, writing into notes on that dialog too, speech, one
 * photo at a time through the runtime's own viewfinder, apps/snap.js, read-only dictionary queries through
 * runtime/wordlist.js and the dictionary program's copy of the built-in ECDICT, and the player's own word book behind one
 * consent per app). The store searches names and descriptions in both languages, shows what an app may use as icons,
 * and confirms an app that asks for capabilities before downloading it (decisions.md section 42).
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, I18N=LP.I18N, tr=LP.tr;
var AS=window.LopdaAppSaves;
var REGISTRY = new URL("../registry/", location.href).href;
var own=LP.own, toast=LP.toast, put=LP.put, sfx=LP.sfx, show=LP.show, showPad=LP.showPad, sha256hex=LP.sha256hex,
  validIcon=LP.validIcon, fillTile=LP.fillTile, appName=LP.appName, appDesc=LP.appDesc, renderHome=LP.renderHome,
  upsert=LP.upsert, dropLocal=LP.dropLocal, pending=LP.pending, APP_SFX=LP.APP_SFX;
/* community apps that come installed, in this order on the home screen after the built-ins (docs/design/pad-files.md) */
var PREINSTALL=["calculator","paint"];
/* capabilities a manifest may ask for (SPEC.md section 2) */
var PERMISSIONS=["files","motion","mic","notes","camera","wordbook","link"];
/* a permission as one glance: 16 x 16 pixel icons, the same format as ICONS in core.js. The store's entry shows
   them instead of a line of text; the install dialog shows them with a one-word label (decisions.md section 42). */
var PERM_ICONS={
  files:["................","................","................","..000...........",".03330..........",".033330000000...",".0333333333330..",".00000000000000.","..0333333333330.","..0333333333330.","..0333333333330.","..0333333333330.","..0333333333330.","..0000000000000.","................","................"],
  motion:["................","................","................","................","..0000..........",".....000........",".......00.......","..000....0......",".....00...0.....","......00..00....","..000..00..0....","....00..0..00...","..11.00..0..0...","..11..0..0..0...","......0..0..0...","................"],
  mic:["................",".....0000.......","....033330......","...03333330.....","...03030330.....","...03333330.....","...03030330.....","...03333330.....","...00000000.....","....033330......","....033330......","....033330......","....033330......","...00000000.....","..0000000000....","................"],
  notes:["................","................","...........00...","..........0330..",".........0330...","........0330....",".......0330.....","......0330......",".....0330.......","....0330........","....000.........","...00...........","..00............","................","................","................"],
  camera:["................","................","....0000........","..000000000000..",".03333333333330.",".03300000333330.",".03011111033000.",".00112222103330.",".00122332103330.",".00122332103330.",".00112222103330.",".03011111033330.",".03300000333330.",".00000000000000.","................","................"],
  wordbook:["................","................","..000000000000..","..033330033330..","..031130031130..","..033330033330..","..031130031130..","..033330033330..","..031130031130..","..033330033330..","..033330033330..","..000000000000..",".......0220.....",".......0220.....","........00......","................"],
  link:["................",".......00.......","......0330......","......0330......","..0...0330...0..",".0....0330....0.","0.....0330.....0",".0....0330....0.","..0...0330...0..","......0330......","......0330......",".....033330.....","....03333330....","....00000000....","................","................"]
};
function permIcon(p,cls){
  var s=document.createElement("span"); s.className=cls||"perm"; s.title=tr("store.perm."+p); s.setAttribute("aria-label",tr("store.perm."+p));
  s.appendChild(LP.iconCanvas(PERM_ICONS[p]));
  return s;
}
/* one line of icons, at most; the row's accessible name carries the long text */
function permRow(perms){
  var row=document.createElement("span"); row.className="store-perms";
  row.setAttribute("role","img");
  row.setAttribute("aria-label",perms.map(function(p){ return tr("store.perm."+p); }).join(tr("set.sense.and")));
  perms.forEach(function(p){ row.appendChild(permIcon(p)); });
  return row;
}
/* store sections, in the order the catalogue shows them; an app without a known category goes last */
var CATEGORIES=["game","simulator","productivity","education","create","story","life"];
function validPerms(x){ return Array.isArray(x) ? PERMISSIONS.filter(function(p){ return x.indexOf(p)>=0; }) : []; }
function allowed(a,perm){ return !!(a && a.permissions && a.permissions.indexOf(perm)>=0); }
function categoryOf(r){ return r && CATEGORIES.indexOf(r.category)>=0 ? r.category : "other"; }
function catLabel(c){ return tr("store.cat."+c); }

/* ---------- store: the community registry ---------- */
function validI18n(x){
  if(!x || typeof x!=="object") return undefined;
  var out={}, n=0;
  I18N.LANGS.forEach(function(l){ var e=x[l]; if(e && typeof e==="object"){ var o={}; if(typeof e.name==="string") o.name=e.name.slice(0,16); if(typeof e.description==="string") o.description=e.description.slice(0,160); out[l]=o; n++; } });
  return n?out:undefined;
}
var regLoading=null;
function loadRegistry(force){
  if(regLoading && !force) return regLoading;
  $("store-state").textContent=tr("store.fetching");
  loadRoster();
  regLoading=fetch(REGISTRY+"index.json",{cache:"no-cache"}).then(function(r){
    if(!r.ok) throw new Error("HTTP "+r.status);
    return r.json();
  }).then(function(idx){
    if(!idx || (idx.spec!=="lopda/0" && idx.spec!=="lopda/1") || !Array.isArray(idx.apps)) throw errCode("badindex",tr("store.badindex"));
    S.registry=idx; $("store-state").textContent=tr("store.count",{n:idx.apps.length});
    /* icons, localized names and cheats are metadata: refresh them on installed apps whose code is unchanged
       (a manifest can gain cheats without its index.html changing, and then no update would ever be offered) */
    idx.apps.forEach(function(r){
      var a=installedOf(r.id); if(!a || a.sha256!==r.sha256) return;
      var icon=validIcon(r.icon)?r.icon:a.icon, i18n=validI18n(r.i18n), ch=cheatsOf(r), cheats=ch ? ch : undefined;
      if(JSON.stringify(a.icon)!==JSON.stringify(icon) || JSON.stringify(a.i18n)!==JSON.stringify(i18n) || JSON.stringify(a.cheats)!==JSON.stringify(cheats)){
        a.icon=icon; a.i18n=i18n; if(cheats) a.cheats=cheats; else delete a.cheats; saveApp(a);
      }
    });
    renderStore(true); if(!$("v-home").hidden) renderHome();
    checkCode();
    preinstall();
  }).catch(function(e){
    $("store-state").textContent=tr("store.offline");
    if(!$("v-store").hidden) toast(tr("store.cantreach",{msg:netMsg(e)}));
  }).then(function(){ regLoading=null; });
  return regLoading;
}
/* The forum residents' roster, registry/roster.json (SPEC.md 6.11, decisions.md section 111): read once a session
   and again with every new look at the store's index. The service worker answers from its copy at once and fetches
   the new one behind it, so an app start never waits on the network and new people arrive by the next one. */
var rosterDoc=null, rosterLoading=null;
function loadRoster(){
  if(rosterLoading) return rosterLoading;
  rosterLoading=fetch(REGISTRY+"roster.json").then(function(r){
    if(!r.ok) throw new Error("HTTP "+r.status);
    return r.json();
  }).then(function(d){ if(d && d.v===1 && Array.isArray(d.people)) rosterDoc=d; },function(){})
    .then(function(){ rosterLoading=null; return rosterDoc; });
  return rosterLoading;
}
/* go() once the roster is read, or after ROSTER_WAIT ms without it: an app starts with the people it may see */
var ROSTER_WAIT=2500;
function withRoster(go){
  if(rosterDoc){ go(); return; }
  var done=false, t=setTimeout(function(){ if(!done){ done=true; go(); } },ROSTER_WAIT);
  loadRoster().then(function(){ if(!done){ done=true; clearTimeout(t); go(); } });
}
/* a registry entry's cheats (SPEC.md 2.1) when every rule holds, else null */
function cheatsOf(r){
  var ch=r.spec==="lopda/1" && r.cheats!==undefined && window.LopdaCheats ? window.LopdaCheats.validate(r.cheats) : null;
  return ch && ch.ok ? ch.cheats : null;
}
function installedOf(id){ for(var i=0;i<S.apps.length;i++) if(S.apps[i].id===id) return S.apps[i]; return null; }
function registryApps(){ return (S.registry && S.registry.apps) || []; }
/* installed apps whose registry copy is a different build, or whose code is gone (checkCode), in catalogue order */
function outdatedApps(){
  return registryApps().filter(function(r){ var a=installedOf(r.id); return a && (a.sha256!==r.sha256 || a.missing); });
}
/* An installed app whose code document is gone (issue #322 left phones like that) must show 重新安装 and join
   全部更新 without the player opening it first to find out (issue #515). Each store app is looked up once a session,
   when the store opens; only whether the code is there is kept, not the code itself. */
var codeChecked={};
function checkCode(){
  if(!S.db) return;
  S.apps.forEach(function(a){
    if(a.local || a.html || a.missing || codeChecked[a.id]===a) return;
    codeChecked[a.id]=a;
    S.refs.code.doc(a.id).get().then(function(s){
      if(s.exists && own(s.data()).html) return;
      if(installedOf(a.id)!==a || a.html) return;   /* reinstalled or removed meanwhile */
      a.missing=true;
      if(!$("v-store").hidden) renderStore(true);
      if(!$("v-home").hidden) renderHome();
    }).catch(function(){ delete codeChecked[a.id]; });
  });
}
function updatesAvailable(){ return outdatedApps().length>0; }
/* the two dates in registry/index.json, both stamped by tools/build-index.mjs from git: released is the
   first commit of the app's index.html, updated the last. A first week wears NEW; a later version's first
   week wears UPDATED, but a new app shows only NEW (decisions.md section 42). */
function withinWeek(date){
  if(typeof date!=="string") return false;
  var t=Date.parse(date+"T00:00:00");
  if(isNaN(t)) return false;
  var age=Date.now()-t;
  return age>=0 && age<7*24*60*60*1000;
}
function isNew(r){ return withinWeek(r && r.released); }
function isUpdated(r){ return withinWeek(r && r.updated); }
/* the selected category stays while the store is open; "all" groups the list into sections */
var storeCat="all", updating=null, storeQuery="";
/* search: NFKC and lower case on both sides, a plain substring, every word must match; names beat descriptions.
   Written out in the manifest's languages, so "paper" and "纸塔" both find the same app. */
function normText(s){ return String(s==null?"":s).normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim(); }
function i18nField(r,field){
  var out=[r[field]];
  I18N.LANGS.forEach(function(l){ var e=r.i18n && r.i18n[l]; if(e && e[field]) out.push(e[field]); });
  return normText(out.join(" "));
}
function searchScore(r,tokens){
  var name=i18nField(r,"name"), desc=i18nField(r,"description");
  var rest=normText([r.id,r.author,catLabel(categoryOf(r))].join(" "));
  var hay=name+" "+desc+" "+rest;
  for(var i=0;i<tokens.length;i++) if(hay.indexOf(tokens[i])<0) return -1;
  var q=tokens.join(" ");
  if(name===q) return 0;
  if(name.indexOf(q)===0) return 1;
  if(name.indexOf(q)>=0) return 2;
  if(desc.indexOf(q)>=0) return 3;
  return 4;
}
function searchApps(){
  var q=normText(storeQuery), tokens=q.split(" ").filter(function(x){ return x; });
  if(!tokens.length) return null;
  return registryApps().map(function(r){ return {r:r, s:searchScore(r,tokens)}; })
    .filter(function(x){ return x.s>=0; })
    .sort(function(a,b){ return (a.s-b.s) || appName(a.r).localeCompare(appName(b.r)); })
    .map(function(x){ return x.r; });
}
function renderFilters(){
  var box=$("store-filters"), counts={all:registryApps().length};
  registryApps().forEach(function(r){ var c=categoryOf(r); counts[c]=(counts[c]||0)+1; });
  if(storeCat!=="all" && !counts[storeCat]) storeCat="all";
  var scroll=box.scrollLeft;
  box.textContent="";
  var add=function(id,label,n){
    var b=document.createElement("button"); b.type="button"; b.className="store-filter";
    b.setAttribute("aria-pressed", storeCat===id ? "true" : "false");
    b.appendChild(document.createTextNode(label));
    var s=document.createElement("span"); s.textContent=n; b.appendChild(s);
    b.onclick=function(){ if(storeCat===id) return; storeCat=id; sfx("tick"); renderStore(); };
    box.appendChild(b);
  };
  add("all",tr("store.all"),counts.all);
  CATEGORIES.forEach(function(c){ if(counts[c]) add(c,catLabel(c),counts[c]); });
  if(counts.other) add("other",catLabel("other"),counts.other);
  box.scrollLeft=scroll;
}
/* "3 to update" and one button that does all of them, above the list */
function renderUpdates(){
  var box=$("store-updates"), todo=outdatedApps();
  box.textContent="";
  if(!todo.length && !updating){ box.hidden=true; return; }
  box.hidden=false;
  var text=document.createElement("span");
  text.textContent = updating
    ? tr("store.updating",{i:Math.min(updating.done+1,updating.total), n:updating.total})
    : tr("store.updates",{n:todo.length});
  var btn=document.createElement("button"); btn.type="button";
  /* while the updates run the button stops them: the one downloading is given up, the rest are left (issue #442) */
  if(updating){ btn.className="btn ghost"; btn.textContent=tr("store.updatestop"); btn.disabled=!!updating.stop; btn.onclick=stopUpdates; }
  else { btn.className="btn"; btn.textContent=tr("store.updateall"); btn.onclick=updateAll; }
  box.appendChild(text); box.appendChild(btn);
}
function storeItem(r){
  var li=document.createElement("li"); li.className="store-item";
  var tile=document.createElement("span"); tile.className="tile"; fillTile(tile,r);
  var body=document.createElement("div"); body.className="store-body";
  var t=document.createElement("b"); t.textContent=appName(r)+" v"+r.version;
  /* 更新 is a new version of an app on this phone; one never installed is at most 新 (issue #325) */
  var a=installedOf(r.id);
  var badge=a && isUpdated(r) ? "store.updatebadge" : (isNew(r) ? "store.new" : "");
  if(badge){ var nb=document.createElement("span"); nb.className="store-badge"; nb.textContent=tr(badge); nb.title=tr(badge+".title"); t.appendChild(document.createTextNode(" ")); t.appendChild(nb); }
  var d=document.createElement("span"); d.textContent=appDesc(r);
  var m=document.createElement("small"); m.textContent=(r.author||tr("store.anon"))+" · "+(r.license||"")+" · "+Math.max(1,Math.round((r.bytes||0)/1024))+" KB";
  body.appendChild(t); body.appendChild(d); body.appendChild(m);
  var perms=validPerms(r.permissions);
  if(perms.length) body.appendChild(permRow(perms));
  var btn=document.createElement("button"); btn.type="button";
  if(!a){ btn.className="btn"; btn.textContent=tr("store.install"); }
  else if(a.sha256!==r.sha256){ btn.className="btn"; btn.textContent=tr("store.update"); }
  /* its code was found missing when it was opened: the same version is downloaded again (issue #466) */
  else if(a.missing){ btn.className="btn"; btn.textContent=tr("store.reinstall"); }
  else { btn.className="btn ghost"; btn.textContent=tr("store.open"); }
  if(updating) btn.disabled=true;   /* one update at a time */
  else btn.onclick=function(){ if(a && a.sha256===r.sha256 && !a.missing) runApp(a); else install(r,btn); };
  li.appendChild(tile); li.appendChild(body); li.appendChild(btn);
  return li;
}
function categoryHead(c,n){
  var li=document.createElement("li"); li.className="store-cat";
  var b=document.createElement("b"); b.textContent=catLabel(c);
  var s=document.createElement("small"); s.textContent=n;
  li.appendChild(b); li.appendChild(s); return li;
}
/* keepScroll: preserve the view's position when the list is rebuilt after an install or an update;
   leaving the store or picking another category starts at the top */
function renderStore(keepScroll){
  var ul=$("store-list"), filters=$("store-filters"), view=$("v-store"), scroll=keepScroll ? view.scrollTop : 0;
  ul.textContent="";
  if(!S.registry){
    filters.textContent=""; filters.hidden=true;
    $("store-updates").textContent=""; $("store-updates").hidden=true;
    var e=document.createElement("li"); e.className="empty"; e.textContent=tr("store.waiting"); ul.appendChild(e);
  } else {
    var hits=searchApps();
    if(hits){
      filters.textContent=""; filters.hidden=true;
      renderUpdates();
      $("store-state").textContent=tr("store.results",{n:hits.length});
      if(!hits.length){
        var n=document.createElement("li"); n.className="empty"; n.textContent=tr("store.noresults",{q:storeQuery.trim()}); ul.appendChild(n);
      } else hits.forEach(function(r){ ul.appendChild(storeItem(r)); });
    } else {
      filters.hidden=false;
      $("store-state").textContent=tr("store.count",{n:registryApps().length});
      renderFilters(); renderUpdates();
      if(storeCat==="all"){
        CATEGORIES.concat(["other"]).forEach(function(c){
          var group=registryApps().filter(function(r){ return categoryOf(r)===c; });
          if(!group.length) return;
          ul.appendChild(categoryHead(c,group.length));
          group.forEach(function(r){ ul.appendChild(storeItem(r)); });
        });
      } else {
        registryApps().filter(function(r){ return categoryOf(r)===storeCat; }).forEach(function(r){ ul.appendChild(storeItem(r)); });
      }
    }
  }
  /* emptying the list clamps the view to the top: put it back after the rebuild */
  view.scrollTop=scroll;
}
/* the search field: typing starts at the top of the results, clearing restores the categories */
function setQuery(q,keepScroll){
  storeQuery=q;
  if($("store-q").value!==q) $("store-q").value=q;
  $("store-q-clear").hidden=!q;
  renderStore(!!keepScroll);
  if(!keepScroll) $("v-store").scrollTop=0;
}
/* one button for every update: one at a time, the catalogue order, a failed one does not stop the rest. Every download
   has a time limit (fetchApp), and 停止 gives up the one under way and leaves the rest, so the store can never be left
   with every button grey (issue #442). An app removed while its update downloads is skipped, not counted as failed. */
function updateAll(){
  if(updating || !S.registry) return;
  var todo=outdatedApps();
  if(!todo.length) return;
  var run=updating={done:0, total:todo.length, stop:false, ctl:null};
  renderStore(true);
  var i=0, ok=0, failed=0;
  var next=function(){
    if(i>=todo.length || run.stop){
      updating=null;
      toast(run.stop ? tr("store.updatestopped",{n:ok}) : failed ? tr("store.updatedsome",{n:ok,m:failed}) : tr("store.updatedall",{n:ok}));
      sfx(failed || run.stop ? "err" : "ok");
      renderStore(true); if(!$("v-home").hidden) renderHome();
      return;
    }
    var r=todo[i++];
    run.done=i-1; renderStore(true);
    run.ctl={abort:null};
    fetchApp(r,{ctl:run.ctl}).then(function(){ ok++; },function(e){ if(!(e && (e.code==="removed" || e.code==="stopped"))) failed++; }).then(function(){
      run.done=i; run.ctl=null; renderStore(true);
      next();
    });
  };
  next();
}
function stopUpdates(){
  if(!updating || updating.stop) return;
  updating.stop=true; sfx("tap");
  if(updating.ctl && updating.ctl.abort) updating.ctl.abort();
  renderStore(true);
}
/* install exactly the file the registry describes: the hash must match. Like Android, an app that asks for
   capabilities is confirmed before it is downloaded, and the capabilities it can be granted are remembered then;
   files and notes still ask on every use (decisions.md section 42). An older install, an update that adds a
   permission, or "update all" has no such grant, so the first use asks as before. */
var GRANTABLE=["motion","mic","camera","wordbook","link"];
function install(r,btn,then){
  if(updating) return;
  var a=installedOf(r.id), perms=validPerms(r.permissions);
  var added=a ? perms.filter(function(p){ return (a.permissions||[]).indexOf(p)<0; }) : perms;
  if(!added.length){ doInstall(r,btn,[],then); return; }
  var req={text:tr(a?"store.updateask":"store.installask",{name:appName(r)}), perms:added, install:true,
    okLabel:tr(a?"store.update":"store.install"), noLabel:tr("common.cancel")};
  req.ok=function(){ closeAsk(false); doInstall(r,btn,added,then); };
  if(ask) closeAsk(true);
  openAsk(req);
  sfx("tap");
}
/* btn: the store entry's button, which shows the download (none for a link, below); then: called once it is installed */
function doInstall(r,btn,added,then){
  var was=installedOf(r.id);
  if(btn){ btn.disabled=true; btn.textContent=tr("store.downloading"); }
  fetchApp(r).then(function(prev){
    added.filter(function(p){ return GRANTABLE.indexOf(p)>=0; }).forEach(function(p){ grant(r.id,p); });
    toast(tr(prev && !prev.missing ? "store.updated" : "store.installed",{name:appName(r)})); sfx("ok");
    S.revealApp=r.id;   /* the home screen scrolls this tile into view when it comes back */
    renderStore(true);
    if(!$("v-home").hidden) renderHome();
    if(then) then(installedOf(r.id));
  }).catch(function(e){
    if(e && e.code==="removed"){ toast(tr("store.removedmid",{name:appName(r)})); sfx("err"); renderStore(true); return; }
    /* an update that fails leaves the installed version as it was: say 更新失败, not 安装失败 (issue #443) */
    toast(tr(was && !was.missing ? "store.updatefailed" : "store.failed",{msg:netMsg(e)})); sfx("err");
    if(btn){ btn.disabled=false; btn.textContent=tr("store.retry"); }
  });
}
/* Each removal of an app counts here, so a download that started before a removal knows not to put the app back
   (issue #441): the player's 卸载 wins over an update still on its way. */
var removals={};
/* A download that takes longer than this is given up (issue #442): an app is at most 512 KB (SPEC.md), and a request
   that never answers must not hold the store. */
var FETCH_MS=60000;
function errCode(code,msg){ var e=new Error(msg); e.code=code; return e; }
/* the reason in the player's words: our own errors carry a code and a message already; what fetch throws
   ("Failed to fetch", "Load failed"...) is the browser's English and only ever means the network (issue #443) */
function netMsg(e){
  if(e && e.code) return e.message;
  var m=/^HTTP (\d+)/.exec((e && e.message) || "");
  if(m) return tr("store.http",{status:m[1]});
  if(e && e.name==="SyntaxError") return tr("store.badindex");
  return tr("store.nonet");
}
/* the app's file, given up after FETCH_MS or when extra.ctl.abort() is called (the store's 停止) */
function fetchFile(url,ctl){
  var ac=typeof AbortController==="function" ? new AbortController() : null, why="", timer=0;
  return new Promise(function(resolve,reject){
    function quit(code){
      if(why) return; why=code;
      if(ac) try{ ac.abort(); }catch(e){}
      reject(errCode(code,tr(code==="stopped" ? "store.stopped" : "store.timeout")));
    }
    timer=setTimeout(function(){ quit("timeout"); },FETCH_MS);
    if(ctl) ctl.abort=function(){ quit("stopped"); };
    fetch(url,{cache:"no-cache", signal:ac ? ac.signal : undefined}).then(function(res){
      if(!res.ok) throw new Error("HTTP "+res.status);
      return res.arrayBuffer();
    }).then(function(buf){ if(!why){ why="done"; resolve(buf); } },function(e){ if(!why){ why="failed"; reject(e); } })
      .then(function(){ clearTimeout(timer); });
  });
}
/* download, verify and store one registry entry; resolves with the version it replaced (or null).
   extra: {preinstalled} for the quiet first-start installs, {ctl} for a download the store can stop. */
function fetchApp(r,extra){
  var gone=removals[r.id]||0;
  return fetchFile(new URL(r.path,REGISTRY).href,extra && extra.ctl).then(function(buf){
    return sha256hex(buf).then(function(h){
      if(h!==r.sha256) throw errCode("badhash",tr("store.badhash"));
      return new TextDecoder().decode(buf);
    });
  }).then(function(html){
    if((removals[r.id]||0)!==gone) throw errCode("removed",tr("store.removedmid",{name:appName(r)}));
    var prev=installedOf(r.id);
    var app={id:r.id, name:r.name, glyph:r.glyph, icon: validIcon(r.icon) ? r.icon : undefined, i18n: validI18n(r.i18n), version:r.version, author:r.author, license:r.license,
      spec:r.spec||"lopda/0", buttons: r.spec==="lopda/1" && r.buttons===true, permissions: r.spec==="lopda/1" ? validPerms(r.permissions) : [],
      sha256:r.sha256, installed: prev ? prev.installed : Date.now(), updated: Date.now(), html:html};
    /* the app's declared cheats (SPEC.md 2.1): data for the Terminal's `cheat`, kept only when every rule holds */
    var ch=cheatsOf(r);
    if(ch) app.cheats=ch;
    /* a preinstalled app keeps its place on the home screen through updates */
    var pre=(extra && extra.preinstalled) || (prev && prev.preinstalled);
    if(pre) app.preinstalled=pre;
    return saveApp(app).then(function(ok){
      if(!ok) throw errCode("nostore",tr("store.nostore"));
      return prev;
    });
  });
}

/* ---------- preinstalled apps ----------
   On first start, and whenever PREINSTALL gains an id, install those apps from the registry quietly, exactly like
   the store would (hash-checked). The ids already handled are remembered, so an app the player removes stays removed.
   sw.js keeps their files in the offline cache, so this also works when the first start has no network. */
var preBusy=false;
function preinstall(){
  if(preBusy || !S.db || !S.registry) return;
  preBusy=true;
  var ref=S.db.doc("data/users/local/preinstall"), done;
  ref.get().then(function(sn){
    done=(sn.exists && own(sn.data()).ids) || [];
    var todo=PREINSTALL.filter(function(id){ return done.indexOf(id)<0; });
    if(!todo.length) return;
    return S.refs.apps.get().then(function(q){
      var have={}; q.docs.forEach(function(d){ have[d.id]=true; });
      /* one at a time, in list order, so the home screen order is the list order */
      return todo.reduce(function(chain,id){
        return chain.then(function(){
          var r=null; S.registry.apps.forEach(function(x){ if(x.id===id) r=x; });
          if(have[id]){ done.push(id); return; }            /* the player installed it already */
          if(!r) return;                                     /* not in this registry: try again later */
          return fetchApp(r,{preinstalled:PREINSTALL.indexOf(id)+1}).then(function(){ done.push(id); }, function(){});
        });
      },Promise.resolve()).then(function(){ return put(ref,{ids:done}); }).then(function(){ renderStore(true); if(!$("v-home").hidden) renderHome(); });
    });
  }).catch(function(){}).then(function(){ preBusy=false; });
}

function saveApp(app){
  upsert("apps",app);
  if(!S.db) return Promise.resolve(true);
  pending.apps[app.id]=true;
  var meta={}; for(var k in app) if(k!=="html") meta[k]=app[k];
  /* an app read back from storage carries no html until it runs: a metadata refresh (icon, names) must leave the
     stored code alone, not write {sha256} over it (issue #322) */
  var code=app.html ? put(S.refs.code.doc(app.id),{html:app.html, sha256:app.sha256}) : Promise.resolve(true);
  /* no code stored, no record either: a record without its code would show 打开 for an app that cannot start, and
     after a failed update the old record still matches the old code (issue #466) */
  return code.then(function(okCode){
    if(!okCode) return false;
    return put(S.refs.apps.doc(app.id),meta).then(function(ok){ if(ok) delete pending.apps[app.id]; return ok; });
  });
}
function loadHtml(a){
  if(a.html || !S.db) return Promise.resolve(a.html||"");
  return S.refs.code.doc(a.id).get().then(function(s){
    var h = s.exists ? (own(s.data()).html||"") : "";
    if(h) a.html=h;
    return h;
  });
}
/* removing a program is not removing its save (decisions.md section 43). The code, the manifest and
   the sensor grants go; data/users/local/appdata/items/<id> stays, so installing the same id again
   carries on. The save is cleared separately, in Settings -> App saves. */
function deleteApp(id){
  /* snapshot the name/version before the app leaves S.apps: leave() flushes the last saves after this */
  if(S.kv[id]!==undefined) kvMeta[id]=AS.record(id, S.kv[id], kvMeta[id], installedOf(id), Date.now());
  dropLocal("apps",id);
  removals[id]=(removals[id]||0)+1;
  revokeSense(id);
  delete kvWarned[id];   /* a reinstall should warn about a damaged save again */
  if(S.db){
    S.refs.apps.doc(id).delete().catch(function(){ toast(tr("store.removefail")); });
    S.refs.code.doc(id).delete().catch(function(){});
  }
  /* keep S.kv[id] as well: a reinstall in this session starts from the same data, and leave() may
     still flush the last 500 ms of saves after this call */
}

/* ---------- a link straight to one program: runtime/?app=<id> (decisions.md section 66) ----------
   For telling someone about an app: the link skips the home screen and starts it, in the phone's language as
   always. A community app that is not installed in this browser is installed from the registry first, exactly as
   the store would (hash-checked, and an app that asks for capabilities gets the same confirmation, so a link never
   grants anything by itself). An installed copy runs as it is: a link never updates, replaces or removes anything.
   A built-in id (pet, camera, studio...) opens that program. The parameter leaves the address bar at once, so a
   reload or a home-screen install from this page starts at home. On iPhone a link always opens in Safari, never in
   the home-screen app, and the two keep separate saves: a link in a browser tab says so once, on the way in. */
function linkUrl(id){ return location.origin+location.pathname+"?app="+encodeURIComponent(id); }
function shareLink(r){
  sfx("tap");
  var url=linkUrl(r.id);
  /* the share sheet and the clipboard need a real click, never pointerdown (CLAUDE.md) */
  if(navigator.share){
    try{
      var sp=navigator.share({title:appName(r), url:url});
      if(sp && sp.catch) sp.catch(function(e){ if(!(e && e.name==="AbortError") && window.console) console.error("Lo-PDA share failed",e); });
      return;
    }catch(e){}
  }
  var p=null;
  try{ if(navigator.clipboard && navigator.clipboard.writeText) p=navigator.clipboard.writeText(url); }catch(e){ p=null; }
  if(!p){ toast(url); return; }
  p.then(function(){ toast(tr("store.share.copied")); sfx("ok"); },function(){ toast(url); });
}
var linkId=(function(){
  var id=null;
  try{
    var u=new URL(location.href);
    if(!u.searchParams.has("app")) return null;
    id=String(u.searchParams.get("app")||"").trim().toLowerCase();
    /* ?debug, ?linkfake and the rest stay as they were written */
    var rest=location.search.slice(1).split("&").filter(function(x){ return x && !/^app(=|$)/.test(x); }).join("&");
    history.replaceState(history.state,"",location.pathname+(rest?"?"+rest:"")+location.hash);
  }catch(e){ return null; }
  return id;
})();
function inBrowserTab(){ return !(navigator.standalone===true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches)); }
function startLinked(a){
  if(!a || $("v-home").hidden) return;   /* the player has gone somewhere else meanwhile: leave them there */
  runApp(a);
  if(inBrowserTab()) toast(tr("link.trial"));
}
/* tools/stamp-preview.mjs stamps a PR preview's RUNTIME_VERSION as "<x>+<sha7>"; a release never has the "+".
   Only a preview may replace an installed app from its registry when a link opens it (decisions.md section 68). */
function isPreviewBuild(){ return String(LP.RUNTIME_VERSION||"").indexOf("+")>=0; }
/* In a preview an installed app may be an earlier push: compare it with the preview's registry and update it exactly
   as the store's update does (hash check, saves kept, a grown permission list confirmed), then run it. The registry
   cannot be read, the app left it, or the hashes match: run the installed copy, as always (decisions.md section 68). */
function previewLink(id){
  (S.registry ? Promise.resolve() : loadRegistry()).then(function(){
    var now=installedOf(id), r=null;
    registryApps().forEach(function(x){ if(x.id===id) r=x; });
    if(!now || !r || now.sha256===r.sha256 || $("v-home").hidden){ startLinked(now); return; }
    install(r,null,startLinked);
  });
}
function openLink(){
  var id=linkId; linkId=null;
  if(id===null) return;
  if(!/^[a-z0-9-]{3,32}$/.test(id)){ toast(tr("link.unknown")); return; }
  var bi=null; LP.builtins.forEach(function(b){ if(b.id===id && b.icon && b.open) bi=b; });
  if(bi){ bi.open(); return; }
  var a=installedOf(id);
  if(a){ if(isPreviewBuild()) previewLink(id); else startLinked(a); return; }
  toast(tr("link.fetching"));
  (S.registry ? Promise.resolve() : loadRegistry()).then(function(){
    if(!$("v-home").hidden && !installedOf(id)){
      if(!S.registry){ toast(tr("link.offline")); sfx("err"); return; }
      var r=null; registryApps().forEach(function(x){ if(x.id===id) r=x; });
      if(!r){ toast(tr("link.unknown")); sfx("err"); return; }
      install(r,null,startLinked);
    } else startLinked(installedOf(id));
  });
}
/* the link waits for the installed apps to be read, so an installed copy is found and never fetched again */
var linkWait=!!linkId;
LP.onData("apps",function(){ if(linkWait){ linkWait=false; openLink(); } });

/* ---------- runner: sandboxed iframe + PAD bridge (sdk/pad-shim.js) ---------- */
var KV_BUDGET=256*1024;
var dictLimit=null;   /* PAD.dict's 10 calls a second: a new limiter for every app start */
/* A new iframe for every page it shows: the app, the 载入中… card before it, nothing after HOME. Desktop Chrome can
   leave a reused sandboxed frame unpainted or half painted (scripts run, the screen shows the page before, or buttons
   without their text); the owner saw both after quick runs (decisions.md section 67). So a frame never navigates
   twice: its srcdoc is set before it joins the page. A fresh one also means no state carries over between apps. */
function freshRunFrame(doc){
  var old=$("run-frame"), f=document.createElement("iframe");
  f.id="run-frame"; f.setAttribute("sandbox","allow-scripts"); f.title=old.title;
  if(doc!=null) f.srcdoc=doc;
  old.parentNode.replaceChild(f,old);
  void f.offsetHeight;   /* lay the page out now: the frame has its real size before the app's first line runs */
  /* Desktop Chrome can run an app's first lines before its own page is laid out: the viewport is right, but the
     body is still 0 px tall, and as the viewport never changes no resize comes later. Paint then kept its smallest
     canvas until the window was resized (owner, measured in his Chrome: body 0 px at start, 713 px a moment later).
     So once the app has loaded, the frame is made 1 px shorter for two frames and given back: the app hears two
     resizes, the last one at its real size, as if the window had been nudged. An app that sizes itself already
     listens for resize: a desktop window and a phone turning sideways change the size too. */
  if(doc) f.addEventListener("load",function(){
    if($("run-frame")!==f) return;
    f.style.marginBottom="1px";
    var raf=window.requestAnimationFrame || function(fn){ return setTimeout(fn,16); };
    raf(function(){ raf(function(){ f.style.marginBottom=""; }); });
  },{once:true});
}
function runApp(a){
  closeAsk(false);
  LP.snap.cancel();   /* the old app's viewfinder closes with its frame */
  LP.speech.stop();   /* and its speech */
  closeLink(S.running);   /* and its link, if the link belongs to it */
  sensors.stopAll();   /* the old app's tilt and microphone end with its frame */
  LP.chip.stop();   /* the old app's song and ambience end with its frame */
  S.running=a;
  dictLimit=window.LopdaWordList ? window.LopdaWordList.limiter() : null;
  $("run-title").textContent=a.local ? appName(a) : appName(a)+" · v"+(a.version||"?");
  closeRunMenu();
  S.runHelp=false; $("run-help").hidden=true;   /* 说明 waits for the new app's PAD.on("help") */
  S.runBack=false; S.runGuard=null;   /* ◂ closes and HOME leaves at once until the new app asks otherwise */
  /* local scripts are removed in the scripts app and have no link: no 分享 or 卸载, and no ⋯ unless they offer 说明 */
  $("run-share").hidden=!!a.local; $("run-del-wrap").hidden=!!a.local;
  $("run-more").hidden=!!a.local;
  if(!a.local) LP.resetConfirm("run-del-wrap","run-del",tr("run.remove"),removeRunning,tr("run.remove.confirm",{name:appName(a)}));
  $("run-err").hidden=true; S.runErrShown=false;
  show("run");
  showPad(!!a.buttons);
  LP.keepAwake(true);   /* a running app keeps the screen on */
  /* PAD.roster: the forum people this app may show, everyone who said yes to other apps and those who signed up in it */
  var start=function(h){ withRoster(function(){
    if(S.running!==a) return;
    var people=window.LopdaRoster ? window.LopdaRoster.forApp(rosterDoc,a.id) : [];
    freshRunFrame(lopdaWrapApp(h,{lang:I18N.lang, music:true, ambience:true, sensors:true, notes:true, say:true, camera:true, dict:true, link:true, roster:people}));
  }); };
  if(a.html){ start(a.html); return; }
  freshRunFrame('<body style="margin:0;height:100%;display:flex;align-items:center;justify-content:center;background:#a3ad7e;color:#1f2a14;font:16px monospace">'+tr("run.loading")+'</body>');
  loadHtml(a).then(function(h){
    if(S.running!==a) return;
    if(h){ start(h); return; }
    /* the store offers 重新安装 for it from now on (issue #466) */
    a.missing=true; toast(tr("run.missing"));
  }).catch(function(e){ if(S.running===a) toast(tr("run.loadfail",{code:(e&&e.code)||tr("common.unknown")})); });
}
/* ◂: closes the app, unless the app takes it as its own back key (PAD.on("back"), runtime 1.9.0, SPEC.md 6.10,
   decisions.md section 90): then it goes one step back inside the app, as B does, and the app closes itself from its
   top screen by not listening there. While the app guards its progress (PAD.guard) a ◂ that would close it is held,
   like HOME (core.js holdToLeave). */
LP.holdToLeave($("run-back"),"back",function(){
  var f=$("run-frame");
  if(S.runBack && f.contentWindow){ closeRunMenu(); if($("toast").classList.contains("mid")) $("toast").hidden=true; f.contentWindow.postMessage({pad:1,op:"back"},"*"); try{ f.focus(); }catch(e){} return; }
  show(S.running && S.running.back || "home");
});
LP.leaveGuard=function(key){
  if(!S.running || $("v-run").hidden || typeof S.runGuard!=="string") return null;
  if(key==="back" && S.runBack) return null;   /* the app's own back: it asks its own question, if any */
  return S.runGuard;
};
/* ⋯: the running app's own menu, 分享 (the same link as the store's) and 卸载 (still a second tap to confirm).
   Touch only; the chin pad stays the app's. It closes on a second ⋯, on a tap anywhere else, and when the app takes the focus. */
function closeRunMenu(){
  if($("run-menu").hidden) return;
  $("run-menu").hidden=true; $("run-more").setAttribute("aria-expanded","false");
  if(S.running && !S.running.local) LP.resetConfirm("run-del-wrap","run-del",tr("run.remove"),removeRunning,tr("run.remove.confirm",{name:appName(S.running)}));
}
function removeRunning(){ if(S.running){ var n=appName(S.running); deleteApp(S.running.id); show("home"); toast(tr("run.removed",{name:n})); } }
$("run-more").onclick=function(){
  if(!$("run-menu").hidden){ closeRunMenu(); return; }
  sfx("tap");
  $("run-menu").hidden=false; $("run-more").setAttribute("aria-expanded","true");
};
/* 说明 / Help (runtime 1.8.0, SPEC.md 6.9, decisions.md section 81): shown only while the app listens to PAD.on("help");
   the runtime draws nothing itself, it asks the app to open its own help screen, in the app's own look. */
function setRunHelp(has){
  S.runHelp=!!has; $("run-help").hidden=!S.runHelp;
  if(S.running && S.running.local) $("run-more").hidden=!S.runHelp;
  if(!S.runHelp) closeRunMenu();
}
$("run-help").onclick=function(){
  closeRunMenu();
  var f=$("run-frame");
  if(S.runHelp && f.contentWindow){ f.contentWindow.postMessage({pad:1,op:"help"},"*"); try{ f.focus(); }catch(e){} }
};
$("run-share").onclick=function(){ var a=S.running; closeRunMenu(); if(a && !a.local) shareLink(a); };
document.addEventListener("pointerdown",function(e){ if(!$("run-menu").hidden && !$("run-menu").contains(e.target) && e.target!==$("run-more")) closeRunMenu(); },true);
window.addEventListener("blur",closeRunMenu);
$("run-err-close").onclick=function(){ $("run-err").hidden=true; S.runErrShown=false; };

/* Local scripts live in the scripts app but have their own storage document, one per script.
   The iframe never names the script: the runner decides from S.running.scriptId. */
function localScriptId(appId){
  return S.running && S.running.local && S.running.id===appId ? S.running.scriptId : null;
}
var kvTimers={}, kvFlush={}, kvMeta={}, kvWarned={}, kvLoaded={}, kvSaved={};
/* read the save once per run. A document that cannot be read is not turned into {} any more: the
   app gets a rejected PAD.load and the player gets a notice; the bytes stay until Settings clears
   them (decisions.md section 43). */
function getKv(appId){
  if(S.kv[appId]!==undefined) return Promise.resolve(S.kv[appId]);
  var sid=localScriptId(appId);
  if(sid && LP.scripts){
    return LP.scripts.loadData(sid).then(function(kv){ S.kv[appId]=kv||{}; kvLoaded[appId]=true; delete kvWarned[appId]; return S.kv[appId]; });
  }
  if(!S.db){ S.kv[appId]={}; kvLoaded[appId]=true; kvSaved[appId]=false; return Promise.resolve(S.kv[appId]); }
  return S.refs.kv.doc(appId).get().then(function(s){
    if(!s.exists){ S.kv[appId]={}; kvMeta[appId]={loaded:true, existed:false, schema:null, updated:0, bytes:0, app:null}; kvLoaded[appId]=true; kvSaved[appId]=false; delete kvWarned[appId]; return S.kv[appId]; }
    var rec=AS.read(own(s.data()), appId);
    if(rec.code) throw AS.error(rec.code);
    rec.existed=true; S.kv[appId]=rec.kv; kvMeta[appId]=rec; kvLoaded[appId]=true; kvSaved[appId]=true; delete kvWarned[appId]; return S.kv[appId];
  },function(){ throw AS.error("readfail"); });
}
function saveKvSoon(appId){
  if(!S.db) return;
  kvLoaded[appId]=true; kvSaved[appId]=true;
  clearTimeout(kvTimers[appId]);
  var sid=localScriptId(appId);
  if(sid && LP.scripts){ kvTimers[appId]=setTimeout(function(){ delete kvTimers[appId]; LP.scripts.saveData(sid, S.kv[appId]); },500); return; }
  kvMeta[appId]=AS.record(appId, S.kv[appId], kvMeta[appId], installedOf(appId), Date.now());
  kvTimers[appId]=setTimeout(function(){ delete kvTimers[appId]; put(S.refs.kv.doc(appId), kvMeta[appId]); },500);
}
/* leaving a run must not lose the last 500 ms of saves. The promise is kept as kvFlush so a native
   read (LP.appSaves.read) can wait for the bytes actually to land. */
function flushKv(appId){
  clearTimeout(kvTimers[appId]); delete kvTimers[appId];
  if(!S.db || !Object.prototype.hasOwnProperty.call(S.kv,appId)) return Promise.resolve(true);
  var sid=localScriptId(appId), p;
  try{
    if(sid && LP.scripts) p=LP.scripts.saveData(sid, S.kv[appId]);
    else {
      kvMeta[appId]=AS.record(appId, S.kv[appId], kvMeta[appId], installedOf(appId), Date.now());
      kvSaved[appId]=true;
      p=put(S.refs.kv.doc(appId), kvMeta[appId]);
    }
  }catch(e){ p=Promise.reject(e); }
  var waiting=Promise.resolve(p).then(function(ok){
    if(kvFlush[appId]===waiting) delete kvFlush[appId];
    return ok;
  }, function(e){
    if(kvFlush[appId]===waiting) delete kvFlush[appId];
    throw e;
  });
  kvFlush[appId]=waiting;
  return waiting;
}
/* one notice per run, not one per PAD.load call */
function warnSave(appId,e){
  var code=(e && e.code) || "readfail";
  if(kvWarned[appId]===code) return;
  kvWarned[appId]=code;
  var a=S.running && S.running.id===appId ? S.running : installedOf(appId);
  var name=a ? appName(a) : appId;
  if(code==="corrupt") toast(tr("run.savecorrupt",{name:name}));
  else if(code==="newer") toast(tr("run.savenewer",{name:name}));
  else toast(tr("run.savereadfail",{name:name,code:code}));
}
/* the document's metadata without loading its keys into a running app */
function saveInfo(appId){
  var sid=localScriptId(appId);
  if(sid && LP.scripts && LP.scripts.info) return LP.scripts.info(sid);
  if(kvLoaded[appId] && kvMeta[appId]){
    if(!kvSaved[appId] && !Object.keys(S.kv[appId]||{}).length) return Promise.resolve(null);
    var m=kvMeta[appId];
    return Promise.resolve(AS.info({schema:m.schema, app:m.app, updated:m.updated, bytes:AS.size(S.kv[appId])}));
  }
  if(!S.db) return Promise.resolve(null);
  return S.refs.kv.doc(appId).get().then(function(s){
    if(!s.exists) return null;
    var rec=AS.read(own(s.data()), appId);
    if(rec.code) throw AS.error(rec.code);
    kvMeta[appId]=rec;
    return AS.info(rec);
  },function(){ throw AS.error("readfail"); });
}

/* Settings -> App saves: every save on the device, installed or not. A removed app's save is the
   point of this list; an installed app's save is here so it can be cleared without removing the app. */
function appSaveRows(){
  /* no storage is not "no saves": Settings says the storage cannot be opened (issue #280) */
  if(!S.db) return Promise.reject({code:"nodb"});
  return S.refs.kv.get().then(function(q){
    var out=q.docs.map(function(d){
      var raw=own(d.data())||{};
      var rec=AS.read(raw,d.id);
      var a=installedOf(d.id);
      var app=a || rec.app || {id:d.id};
      var name=(a || (rec.app && rec.app.name)) ? appName(app) : d.id;
      var bytes=rec.bytes;
      if(rec.code){ try{ bytes=JSON.stringify(raw).length; }catch(e){ bytes=0; } }
      return {id:d.id, name:name, installed:!!a, size:bytes, updated:rec.updated, schema:rec.schema, bad:rec.code, version:(app && app.version)||null};
    });
    out.sort(function(a,b){ return (b.updated||0)-(a.updated||0) || (a.name<b.name?-1:a.name>b.name?1:0); });
    return out;
  });
}
function clearAppSave(id){
  if(S.running && S.running.id===id) return Promise.reject({code:"running"});
  clearTimeout(kvTimers[id]); delete kvTimers[id];
  delete S.kv[id]; delete kvMeta[id]; delete kvWarned[id]; delete kvLoaded[id]; delete kvSaved[id];
  if(!S.db) return Promise.resolve(true);
  return S.refs.kv.doc(id).delete().then(function(){ return true; },function(){ return false; });
}
function clearAllAppSaves(){
  if(S.running) return Promise.reject({code:"running"});
  if(!S.db) return Promise.resolve(true);
  return S.refs.kv.get().then(function(q){
    return Promise.all(q.docs.map(function(d){
      return clearAppSave(d.id);
    })).then(function(ok){ return ok.every(function(x){ return x!==false; }); });
  });
}
/* A read for other built-ins (the Terminal, M3): the save as it stands now, never a write.
   If the store already holds it, that copy is the freshest one (a run writes into S.kv and the
   disk 500 ms later), so wait for a pending flush and return a private copy. Otherwise read the
   raw document and AS.read it, so corrupt and newer saves keep their codes. Missing is null. */
function readAppSave(id){
  if(typeof id!=="string" || !id) return Promise.reject(AS.error("invalid"));
  var pending=kvFlush[id];
  var wait=pending ? Promise.resolve(pending).then(function(ok){ return ok===false ? AS.error("readfail") : null; }, function(e){ return e || AS.error("readfail"); }) : Promise.resolve(null);
  return wait.then(function(flushError){
    if(flushError) throw AS.error(flushError.code || "readfail");
    if(kvLoaded[id] && kvMeta[id] && S.kv[id]!==undefined){
      var m=kvMeta[id];
      if(m.code) throw AS.error(m.code);
      var kv=own(S.kv[id])||{};
      var exists=!!kvSaved[id] || !!m.existed || Object.keys(kv).length>0;
      if(!exists) return null;
      return {id:id, kv:kv, schema:m.schema==null ? null : m.schema, updated:m.updated||0,
        bytes:AS.size(kv), app:m.app || null, exists:true};
    }
    var ref=S.refs.kv;
    if(!ref && S.db) ref=S.db.doc("data/users/local/appdata").collection("items");
    if(!ref) return null;
    return ref.doc(id).get().then(function(sn){
      if(!sn || !sn.exists) return null;
      var rec=AS.read(own(sn.data()), id);
      if(rec.code) throw AS.error(rec.code);
      return {id:id, kv:rec.kv, schema:rec.schema, updated:rec.updated, bytes:rec.bytes,
        app:rec.app, exists:true};
    },function(){ throw AS.error("readfail"); });
  });
}
/* A write for other built-ins (the Terminal, M5): the only native write in v1, and only over a save
   that already exists. S.kv may be 500 ms ahead of the disk, so a pending flush is awaited first and
   the document read fresh; corrupt and newer saves are never replaced. Every expected failure
   resolves {ok:false, code} (core's LP.put would only toast and resolve false) and the store's
   in-memory copy changes only after the bytes have landed. */
function writeAppSave(id, kv, opts){
  opts=opts||{};
  if(typeof id!=="string" || !id) return Promise.resolve({ok:false, code:"invalid"});
  if(!kv || typeof kv!=="object" || Array.isArray(kv)) return Promise.resolve({ok:false, code:"invalid"});
  if(!S.db) return Promise.resolve({ok:false, code:"nodb"});
  if(S.running && S.running.id===id) return Promise.resolve({ok:false, code:"running"});
  var pending=kvFlush[id];
  /* a scheduled 500 ms save must land (or fail) before we read and overwrite its document */
  if(!pending && kvTimers[id]) pending=flushKv(id);
  var wait=pending ? Promise.resolve(pending).then(function(ok){
    return ok===false ? {ok:false, code:"readfail"} : null;
  },function(){ return {ok:false, code:"readfail"}; }) : Promise.resolve(null);
  return wait.then(function(failed){
    if(failed) return failed;
    var ref=S.refs && S.refs.kv;
    if(!ref) ref=S.db.doc("data/users/local/appdata").collection("items");
    if(!ref) return {ok:false, code:"readfail"};
    var doc;
    try{ doc=ref.doc(id); }catch(e){ return {ok:false, code:"invalid"}; }
    return doc.get().then(function(sn){
      if(!sn || !sn.exists) return {ok:false, code:"missing"};
      var raw;
      try{ raw=own(sn.data()); }catch(e){ return {ok:false, code:"readfail"}; }
      var rec=AS.read(raw, id);
      if(rec.code) return {ok:false, code:rec.code};
      var text;
      try{ text=JSON.stringify(kv); }catch(e){ return {ok:false, code:"invalid"}; }
      if(typeof text!=="string") return {ok:false, code:"invalid"};
      if(text.length>KV_BUDGET) return {ok:false, code:"too_big"};
      if(opts.expectedUpdated!=null && opts.expectedUpdated!==rec.updated) return {ok:false, code:"stale"};
      /* a private parse, not the caller's working copy: it may be mutated while the set is in flight.
         The entry guard cannot see a toJSON: kv={toJSON:...} passes it but parses to a primitive. */
      var frozen=JSON.parse(text);
      if(!frozen || typeof frozen!=="object" || Array.isArray(frozen)) return {ok:false, code:"invalid"};
      var next=AS.record(id, frozen, {schema:opts.schema!=null ? opts.schema : rec.schema, app:rec.app}, installedOf(id), Date.now());
      var write;
      try{ write=doc.set(next); }catch(e){ return {ok:false, code:"writefail"}; }
      return Promise.resolve(write).then(function(){
        S.kv[id]=frozen;
        kvMeta[id]=AS.read(next, id);
        kvMeta[id].kv=frozen;
        kvMeta[id].existed=true;
        kvLoaded[id]=true; kvSaved[id]=true; delete kvWarned[id];
        return {ok:true, updated:next.updated, bytes:next.bytes, schema:next.schema!=null ? next.schema : null};
      },function(){ return {ok:false, code:"writefail"}; });
    },function(){ return {ok:false, code:"readfail"}; });
  });
}
LP.appSaves={
  list:appSaveRows,
  read:readAppSave,
  write:writeAppSave,
  clear:clearAppSave,
  clearAll:clearAllAppSaves,
  info:saveInfo
};
window.addEventListener("message",function(e){
  var f=$("run-frame");
  if(!S.running || e.source!==f.contentWindow) return;
  var d=e.data; if(!d || !d.pad) return;
  var appId=S.running.id;
  if(d.op==="load"){
    getKv(appId).then(function(kv){
      var v=Object.prototype.hasOwnProperty.call(kv,d.k)?kv[d.k]:null;
      f.contentWindow.postMessage({pad:1,op:"loaded",i:d.i,v:v},"*");
    },function(e){
      warnSave(appId,e);
      f.contentWindow.postMessage({pad:1,op:"loaded",i:d.i,error:(e && e.code) || "readfail"},"*");
    });
  } else if(d.op==="save" || d.op==="remove"){
    getKv(appId).then(function(kv){
      var next=Object.assign({},kv);
      if(d.op==="remove") delete next[d.k];
      else { try{ next[d.k]=JSON.parse(JSON.stringify(d.v)); }catch(err){ return; } }
      if(JSON.stringify(next).length>KV_BUDGET){ $("run-err-msg").textContent=tr("run.toobig"); $("run-err").hidden=false; return; }
      S.kv[appId]=next; delete kvWarned[appId]; saveKvSoon(appId);
    },function(e){ warnSave(appId,e); });
  } else if(d.op==="schema"){
    /* the app says which data schema it writes; PAD.saveInfo tells the next run what is on disk */
    if(typeof d.n!=="number" || !isFinite(d.n) || d.n<0 || d.n>AS.MAX_SCHEMA) return;
    var schema=Math.floor(d.n), sid=localScriptId(appId);
    if(sid && LP.scripts && LP.scripts.setSchema){ LP.scripts.setSchema(sid,schema).catch(function(){}); return; }
    getKv(appId).then(function(kv){
      kvMeta[appId]=kvMeta[appId]||{loaded:true, existed:false};
      kvMeta[appId].schema=schema;
      /* no data yet: keep the schema in memory, it rides with the first save. Do not create an empty save. */
      if(kvMeta[appId].existed || Object.keys(kv).length) saveKvSoon(appId);
    },function(e){ warnSave(appId,e); });
  } else if(d.op==="info"){
    saveInfo(appId).then(function(v){ f.contentWindow.postMessage({pad:1,op:"infoed",i:d.i,v:v},"*"); },function(e){
      warnSave(appId,e);
      f.contentWindow.postMessage({pad:1,op:"infoed",i:d.i,error:(e && e.code) || "readfail"},"*");
    });
  } else if(d.op==="error"){
    /* the first error stays on the panel until it is closed: it is usually the cause, and the ones after it its echoes
       (a script that failed to parse shows up later as "X is not defined") */
    if(S.runErrShown) return;
    S.runErrShown=true;
    var msg=String(d.msg||tr("common.unknown")).slice(0,300);
    if(d.line) msg+="\n" + tr("run.line",{line:d.line,col:d.col||0});
    if(d.stack){
      var frames=String(d.stack).split("\n").slice(0,4).join("\n");
      msg+="\n"+frames.slice(0,500);
    }
    $("run-err-msg").textContent=msg;
    $("run-err").hidden=false;
  } else if(d.op==="exit"){
    show(S.running && S.running.back || "home");
  } else if(d.op==="help"){
    setRunHelp(d.has===true);
  } else if(d.op==="back"){
    S.runBack=d.has===true;
  } else if(d.op==="guard"){
    /* the line under 按住 HOME 离开: the app's own words, one short line, no markup (textContent) */
    S.runGuard=typeof d.text==="string" ? LP.noEmoji(d.text).replace(/[\u0000-\u001f]/g," ").trim().slice(0,60) : null;
  } else if(d.op==="file"){
    fileRequest(S.running,f.contentWindow,d);
  } else if(d.op==="sense"){
    senseRequest(S.running,f.contentWindow,d);
  } else if(d.op==="notes"){
    notesRequest(S.running,f.contentWindow,d);
  } else if(d.op==="say"){
    sayRequest(S.running,f.contentWindow,d);
  } else if(d.op==="dict"){
    dictRequest(S.running,f.contentWindow,d);
  } else if(d.op==="snap"){
    snapRequest(S.running,f.contentWindow,d);
  } else if(d.op==="link"){
    linkRequest(S.running,f.contentWindow,d);
  } else if(d.op==="sfx"){
    var named=APP_SFX.indexOf(d.name)>=0, custom=!named && d.params && typeof d.params==="object";
    if(!named && !custom) return;
    var now=Date.now(); if(now-sfxWindow.t>1000){ sfxWindow.t=now; sfxWindow.n=0; }
    if(++sfxWindow.n>20) return;   /* at most 20 sounds a second per app, named and custom together */
    if(named) LP.appSfx(d.name); else LP.sfxCustom(d.params);
  } else if(d.op==="music"){
    /* at most 4 calls a second (chip.js drops the rest); a score that does not parse is shown like any app error */
    /* an app's song takes the speaker: the tuner stops (decisions.md section 69) */
    if(d.action==="play") LP.claimAudio("app");
    var r=LP.chip.music(d);
    if(r && r.error){ $("run-err-msg").textContent=tr("run.music",{msg:String(r.error).slice(0,240)}); $("run-err").hidden=false; }
  } else if(d.op==="ambience"){
    /* 4 calls a second (over that, the newest waits its turn); an unknown preset is shown like any app error */
    if(d.name) LP.claimAudio("app");
    var ra=LP.chip.ambience(d);
    if(ra && ra.error){ $("run-err-msg").textContent=tr("run.ambience",{msg:String(ra.error).slice(0,240)}); $("run-err").hidden=false; }
  }
});
var sfxWindow={t:0,n:0};

/* ---------- files: PAD.exportFile / PAD.importFile ----------
   Only apps whose manifest has "permissions": ["files"]. Every request opens the runtime's own dialog on the
   screen; its OK button acts on release (pointerup) or from a real click, so the share sheet and the file picker
   are opened by a tap on the outer page (iPhone Safari would refuse a gesture that started inside the sandbox).
   The chin pad works too: a fresh A press confirms, B cancels. One file at most 2 MB. */
var FILE_MAX=2*1024*1024, ask=null;
function fileReply(req,v,error){
  /* the app may have closed meanwhile: answer only the frame that asked */
  if(S.running!==req.app || $("run-frame").contentWindow!==req.win) return;
  req.win.postMessage(error ? {pad:1,op:"filed",i:req.i,error:error} : {pad:1,op:"filed",i:req.i,v:v},"*");
}
function dataBlob(data,type){
  var m=/^data:([^,;]*)((?:;[^,;]*)*?)(;base64)?,/.exec(data);
  if(!m) return new Blob([data],{type:type||"text/plain"});
  var body=data.slice(m[0].length);
  if(!m[3]) return new Blob([decodeURIComponent(body)],{type:type||m[1]});
  var bin=atob(body), u8=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
  return new Blob([u8],{type:type||m[1]});
}
/* a file name from an app: no folders, no control characters, no emoji, not too long */
function cleanName(n){ var x=LP.noEmoji(n).replace(/[\/\\:*?"<>|\u0000-\u001f]/g,"").replace(/^\.+/,"").slice(-64); return x||"lopda.txt"; }
function fileRequest(app,win,d){
  var req={app:app, win:win, i:d.i, kind:d.kind};
  req.ok=function(){ fileOk(req); };
  req.cancel=function(){ fileReply(req,req.kind==="export"?"cancelled":null); };
  if(!allowed(app,"files")){ fileReply(req,null,'this app has no "files" permission'); return; }
  if(d.kind==="export"){
    if(typeof d.data!=="string" || typeof d.name!=="string"){ fileReply(req,null,"bad request"); return; }
    try{ req.blob=dataBlob(d.data,typeof d.type==="string"?d.type:""); }catch(e){ fileReply(req,null,"bad data"); return; }
    if(req.blob.size>FILE_MAX){ fileReply(req,null,"file too large (2 MB at most)"); return; }
    req.name=cleanName(d.name);
    req.text=tr("file.export",{name:req.name}); req.okLabel=tr("file.ok");
  } else if(d.kind==="import"){
    req.accept=Array.isArray(d.accept) ? d.accept.filter(function(a){ return typeof a==="string" && /^[\w.+\/*-]{1,64}$/.test(a); }).slice(0,16) : [];
    req.text=tr("file.import"); req.okLabel=tr("file.pick");
  } else { fileReply(req,null,"bad request"); return; }
  if(ask) closeAsk(true);
  openAsk(req);
}
/* The runtime's dialog over a running app: req.text, req.note (optional), req.okLabel, req.noLabel; req.ok() runs inside the
   tap (or the A release) that confirms, req.cancel() answers no. req.bar: a one-line bar to tap instead of a dialog */
function openAsk(req){
  ask=req;
  askA=false;   /* an A held from an earlier dialog must not confirm this one */
  /* the app lets go of every button: the dialog has the pad now (a store dialog has no app behind it) */
  if(req.win) req.win.postMessage({pad:1,op:"release-all"},"*");
  var scrim=document.createElement("div"); scrim.className="file-ask"+(req.bar?" bar":""); scrim.id="file-ask";
  req.el=scrim;
  if(req.bar){
    var tap=document.createElement("button"); tap.className="btn sense-bar"; tap.type="button"; tap.id="sense-tap"; tap.textContent=req.text;
    scrim.appendChild(tap); $("screen").appendChild(scrim);
    onRelease(tap,function(){ askOk(); });
    return;
  }
  /* a modal for VoiceOver too: it reads the question first and stays inside the box; the focus goes to the box itself, not
     to OK, so nothing is confirmed by accident, and returns where it was when the dialog closes (issue #167) */
  var box=document.createElement("div"); box.className="box"; box.setAttribute("role","dialog");
  box.setAttribute("aria-modal","true"); box.setAttribute("aria-labelledby","file-ask-q"); box.tabIndex=-1;
  var p=document.createElement("p"); p.id="file-ask-q"; p.textContent=req.text;
  /* the notes dialog's line names an app and a note: keep each name whole on its line */
  if(req.quote) p.className="names";
  box.appendChild(p);
  /* the words an app wants to write, as they will read (PAD.notes.append) */
  if(req.quote){ var q=document.createElement("p"); q.className="quote"; q.id="file-quote"; q.textContent=req.quote; box.appendChild(q); }
  if(req.note){ var n=document.createElement("p"); n.className="note"; n.textContent=req.note; box.appendChild(n); }
  /* what an app asks for, as icons with one-word labels (the store's install dialog) */
  if(req.perms && req.perms.length){
    var pr=document.createElement("div"); pr.className="ask-perms"; pr.id="ask-perms";
    req.perms.forEach(function(p){
      var it=document.createElement("span"); it.className="ask-perm";
      it.appendChild(permIcon(p,"ask-perm-ico"));
      var l=document.createElement("small"); l.textContent=tr("store.perm.short."+p); it.appendChild(l);
      pr.appendChild(it);
    });
    box.appendChild(pr);
  }
  var row=document.createElement("div"); row.className="row";
  var ok=document.createElement("button"); ok.className="btn"; ok.type="button"; ok.id="file-ok"; ok.textContent=req.okLabel;
  var no=document.createElement("button"); no.className="btn ghost"; no.type="button"; no.id="file-no"; no.textContent=req.noLabel||tr("common.cancel");
  row.appendChild(ok); row.appendChild(no); box.appendChild(row);
  /* Left / Right pick a button, A presses the picked one; it starts on OK, so A alone does what it always did */
  req.pick=0; req.okBtn=ok; req.noBtn=no;
  if(S.running && S.running.buttons){ var k=document.createElement("small"); k.textContent=tr("file.keys"); box.appendChild(k); }
  scrim.appendChild(box); $("screen").appendChild(scrim);
  req.focusWas=document.activeElement;
  try{ box.focus({preventScroll:true}); }catch(e){}
  onRelease(ok,function(){ askOk(); });
  onRelease(no,function(){ closeAsk(true); });
}
/* act when the finger lifts off the button it went down on, or on a keyboard click */
function onRelease(btn,fn){
  var down=false;
  btn.addEventListener("pointerdown",function(){ down=true; });
  btn.addEventListener("pointerleave",function(){ down=false; });
  btn.addEventListener("pointercancel",function(){ down=false; });
  btn.addEventListener("pointerup",function(){ if(down){ down=false; fn(); } });
  btn.addEventListener("click",function(e){ if(e.detail===0) fn(); });
}
/* answer: true sends "cancelled" / null; false closes without an answer (the app is gone) */
function closeAsk(answer){
  var req=ask; if(!req) return;
  ask=null;
  /* the tap that closed it may still turn into a click: keep the empty scrim a moment so it can't reach the app */
  var el=req.el; el.textContent=""; setTimeout(function(){ el.remove(); },400);
  var was=req.focusWas; if(was && was.focus && document.contains(was)) try{ was.focus({preventScroll:true}); }catch(e){}
  if(answer && req.cancel) req.cancel();
}
function askOk(){ var req=ask; if(req) req.ok(); }
function fileOk(req){
  if(req.kind==="export"){
    closeAsk(false);
    LP.S.downloads.save({filename:req.name, data:req.blob}).then(function(r){
      fileReply(req,r && r.status==="saved" ? "saved" : "cancelled");
    }).catch(function(e){
      if(!(e && e.code==="declined")) toast(LP.saveErr(e));
      fileReply(req,"cancelled");
    });
    return;
  }
  /* the picker must open inside this tap */
  var input=document.createElement("input"); input.type="file"; input.className="file-in";
  if(req.accept.length) input.accept=req.accept.join(",");
  var settled=false, finish=function(v){ if(settled) return; settled=true; input.remove(); fileReply(req,v); };
  input.addEventListener("change",function(){
    var f=input.files && input.files[0];
    if(!f){ finish(null); return; }
    readPicked(f,req.accept).then(finish,function(e){ toast(tr(e && e.message==="toobig"?"file.toobig":e && e.message==="badtype"?"file.badtype":"file.readfail")); sfx("err"); finish(null); });
  });
  input.addEventListener("cancel",function(){ finish(null); });
  $("screen").appendChild(input);
  closeAsk(false);
  input.click();
}
function accepts(accept,f){
  if(!accept.length) return true;
  var type=(f.type||"").toLowerCase(), name=(f.name||"").toLowerCase();
  return accept.some(function(a){
    a=a.toLowerCase();
    if(a.charAt(0)===".") return name.slice(-a.length)===a;
    if(/\/\*$/.test(a)) return type.indexOf(a.slice(0,-1))===0;
    return type===a;
  });
}
/* -> {name, type, data}: text as a string, anything else as a data: URL */
function readPicked(f,accept){
  if(!accepts(accept,f)) return Promise.reject(new Error("badtype"));
  var big=f.size>FILE_MAX;
  /* a phone photo is often over 2 MB: pictures are scaled down to fit instead of refused */
  if(big && /^image\/(png|jpeg|webp|gif|heic|heif)$/.test(f.type)) return shrinkImage(f);
  if(big) return Promise.reject(new Error("toobig"));
  return new Promise(function(resolve,reject){
    var text=/^text\/|^application\/json$/.test(f.type), r=new FileReader();
    r.onload=function(){ resolve({name:f.name, type:f.type, data:r.result}); };
    r.onerror=function(){ reject(new Error("read")); };
    if(text) r.readAsText(f); else r.readAsDataURL(f);
  });
}
function shrinkImage(f){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(f), img=new Image();
    img.onerror=function(){ URL.revokeObjectURL(url); reject(new Error("read")); };
    img.onload=function(){
      URL.revokeObjectURL(url);
      var type=f.type==="image/png"?"image/png":"image/jpeg", side=2048;
      var attempt=function(){
        var k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));
        var c=document.createElement("canvas"); c.width=Math.max(1,Math.round(img.naturalWidth*k)); c.height=Math.max(1,Math.round(img.naturalHeight*k));
        /* an <img> onto a canvas, never a canvas onto a canvas (Safari swaps red and blue on that path) */
        c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        var url2=c.toDataURL(type,0.9), bytes=Math.floor((url2.length-url2.indexOf(",")-1)*3/4);
        if(bytes<=FILE_MAX) resolve({name:f.name.replace(/\.(heic|heif)$/i,".jpg"), type:type, data:url2});
        else if(side>256){ side=side/2; attempt(); }
        else reject(new Error("toobig"));
      };
      attempt();
    };
    img.src=url;
  });
}
/* ---------- tilt and the microphone: PAD.motion / PAD.mic (runtime/sensors.js, decisions.md section 23) ----------
   Only apps whose manifest has "motion" or "mic". The first start() of an app opens the runtime's dialog; A (on release) or
   the OK tap allows it and opens the system prompt inside that same tap. An allowed app is remembered (Settings lists
   them and revokes). iOS may ask again after a relaunch, and its prompt needs a tap on the runtime itself: a start()
   without one shows a one-line bar to tap. Readings go only to the app in front; every way out stops them, and the
   microphone's way out always sets the audio session back to "ambient". */
function frontWin(){ var f=$("run-frame"); return S.running && !$("v-run").hidden && f ? f.contentWindow : null; }
var micMark=$("mic-mark");
var sensors=window.LopdaSensors.host({
  window:window, document:document, navigator:navigator,
  context:function(make){ return make ? LP.audio() : LP.SND.ctx; },
  session:function(type){ LP.setSession(type); },
  owner:frontWin,
  send:function(win,msg){ msg.pad=1; try{ win.postMessage(msg,"*"); }catch(e){} },
  mic:function(on){ micMark.hidden=!on; LP.micRoute(on); },
  resume:function(win,kinds){
    if(!S.running || frontWin()!==win) return;
    ["motion","mic"].forEach(function(k){ if(kinds[k]) begin({app:S.running, win:win, sense:k, reply:function(){}}); });
  }
});
/* the status bar's "listening" mark: a small microphone in paper on an ink square, drawn once */
(function(){
  var rows=["..000..",".00000.",".00000.",".00000.",".00000.","0.000.0","0.....0",".00000.","...0...",".00000."];
  var c=document.createElement("canvas"); c.width=7; c.height=10;
  var x=c.getContext("2d"), im=x.createImageData(7,10), t=LP.TONES[3];
  rows.forEach(function(r,y){ for(var i=0;i<7;i++){ var o=(y*7+i)*4; if(r.charAt(i)==="0"){ im.data[o]=t[0]; im.data[o+1]=t[1]; im.data[o+2]=t[2]; im.data[o+3]=255; } } });
  x.putImageData(im,0,0); micMark.appendChild(c);
})();
/* allowed apps: {apps: {id: {motion: true, mic: true, camera: true, wordbook: true, link: true}}} (the camera's grant:
   PAD.camera.snap below; the word book's: dictRequest; the link's: linkRequest) */
var grants={}, grantsRef=null;
function granted(id,kind){ return !!(grants[id] && grants[id][kind]); }
function saveGrants(){ if(grantsRef) put(grantsRef,{apps:grants}); }
function grant(id,kind){ var g=grants[id]||(grants[id]={}); if(!g[kind]){ g[kind]=true; saveGrants(); } }
function revokeSense(id){ if(grants[id]){ delete grants[id]; saveGrants(); } }
LP.sensorGrants={
  list:function(){
    /* a local script's grant ("local:<id>") is named after the script; one whose script is gone is dropped (issue #409) */
    Object.keys(grants).forEach(function(id){
      var sid=id.indexOf("local:")===0 ? id.slice(6) : null;
      if(sid && LP.scripts && LP.scripts.exists && LP.scripts.exists(sid)===false) revokeSense(id);
    });
    return Object.keys(grants).map(function(id){
      var a=installedOf(id), sid=id.indexOf("local:")===0 ? id.slice(6) : null;
      var name=a ? appName(a) : sid ? tr("set.sense.script",{name:(LP.scripts && LP.scripts.nameOf && LP.scripts.nameOf(sid)) || tr("set.sense.noname")}) : id;
      return {id:id, name:name, kinds:["motion","mic","camera","wordbook","link"].filter(function(k){ return granted(id,k); })};
    }).filter(function(g){ return g.kinds.length; });
  },
  revoke:revokeSense
};
function senseRequest(app,win,d){
  var kind=d.kind==="motion" || d.kind==="mic" ? d.kind : null;
  if(!kind) return;
  var reply=function(v){ if(S.running===app && $("run-frame").contentWindow===win) win.postMessage({pad:1,op:"sensed",i:d.i,v:v},"*"); };
  if(d.action==="zero"){ sensors.zero(win); return; }
  if(d.action==="stop"){
    if(ask && ask.sense===kind && ask.win===win) closeAsk(true);
    if(sensors.live[kind]===win){ if(kind==="motion") sensors.stopMotion(); else sensors.stopMic(); }
    return;
  }
  if(d.action!=="start") return;
  /* one microphone: while a link is open (or pairing) PAD.mic gets nothing to open */
  if(kind==="mic" && LP.link && LP.link.busy()){ reply("none"); return; }
  if(!allowed(app,kind)){ reply("denied"); return; }
  if(!(kind==="motion" ? sensors.motionSupported() : sensors.micSupported())){ reply("none"); return; }
  if(sensors.live[kind]===win){ reply("on"); return; }
  var req={app:app, win:win, i:d.i, sense:kind, reply:reply};
  if(granted(app.id,kind)){ begin(req); return; }
  req.text=tr("sense."+kind,{name:appName(app)}); req.note=kind==="mic" ? tr("sense.micnote") : "";
  req.okLabel=tr("sense.allow"); req.noLabel=tr("sense.deny");
  req.ok=function(){ closeAsk(false); grant(app.id,kind); turnOn(req); };
  req.cancel=function(){ reply("denied"); };
  if(ask) closeAsk(true);
  openAsk(req);
}
/* an allowed app: on at once when no system prompt can come (passed already since the page opened, or none on this phone);
   on at once too right after a tap in the app, which Chromium and Safari 16.4+ pass up to this page as an activation
   (navigator.userActivation), so the app's own "turn the mic on" button is the one tap (owner, 1.7.0; decisions.md
   section 75). Otherwise, or when that try is refused, the bar, and the prompt in its tap */
function begin(req){
  var mayAsk=req.sense==="motion" ? sensors.motionNeedsAsk() && !sensors.systemOk.motion : !sensors.systemOk.mic;
  if(!mayAsk){ turnOn(req); return; }
  var ua=navigator.userActivation;
  if(ua && ua.isActive){
    var reply=req.reply;
    turnOn({app:req.app, win:req.win, sense:req.sense, reply:function(v){
      if(v==="denied" && S.running===req.app && $("run-frame").contentWindow===req.win) bar(req); else reply(v);
    }});
    return;
  }
  bar(req);
}
function bar(req){
  req.bar=true; req.text=tr("sense.tap."+req.sense);
  req.ok=function(){ closeAsk(false); turnOn(req); };
  req.cancel=function(){ req.reply("denied"); };
  if(ask) closeAsk(true);
  openAsk(req);
}
/* runs inside the tap: the system prompt, if any, opens here */
function turnOn(req){
  var p=req.sense==="motion"
    ? sensors.askMotion().then(function(r){ return r==="granted" ? sensors.startMotion(req.win) : r==="none" ? "none" : "denied"; })
    : sensors.startMic(req.win);
  p.then(req.reply,function(){ req.reply("none"); });
}
/* ---------- notes: PAD.notes.append (decisions.md section 25) ----------
   Only apps whose manifest has "notes". Every call opens the runtime's dialog with the app's name, the note's title and the
   text (its first lines); A (on release) or the OK tap writes, B or the other button refuses. Writing is never silent.
   The app writes only into a note it made itself (LP.notes.appendApp). One dialog at a time per app: a call while its
   dialog is open is refused. Refusals and anything that cannot be written answer "denied" */
function notesRequest(app,win,d){
  var reply=function(v){ if(S.running===app && $("run-frame").contentWindow===win) win.postMessage({pad:1,op:"noted",i:d.i,v:v},"*"); };
  var NT=window.LopdaNoteText;
  if(!allowed(app,"notes") || NT.appCheck(d.title,d.text) || !S.db || !LP.notes){ reply("denied"); return; }
  if(ask && ask.notes && ask.app===app){ reply("denied"); return; }
  var title=LP.noEmoji(d.title), text=LP.noEmoji(d.text);
  if(!title || !text){ reply("denied"); return; }
  var req={app:app, win:win, notes:true};
  req.text=tr("notes.ask",{name:appName(app), title:title}); req.quote=NT.preview(text);
  req.okLabel=tr("notes.askok"); req.noLabel=tr("notes.askno");
  req.ok=function(){
    closeAsk(false);
    LP.notes.appendApp(app.id,title,text).then(function(){
      toast(tr("notes.asked",{title:title})); reply("saved");
    },function(e){ toast((e && e.message) || tr("notes.savefail")); sfx("err"); reply("denied"); });
  };
  req.cancel=function(){ reply("denied"); };
  if(ask) closeAsk(true);
  openAsk(req);
}

/* ---------- the camera: PAD.camera.snap (apps/snap.js, decisions.md section 28) ----------
   Only apps whose manifest has "camera". The first snap() of an app opens the runtime's dialog; A (on release) or the OK tap
   allows it, and the viewfinder opens inside that same tap so the phone's own prompt can come. An allowed app is remembered
   with the sensors (Settings lists and revokes it). iOS may ask again after a relaunch: without a camera opened since the page
   opened, the one-line bar comes first. Every snap() opens the viewfinder; the player shoots (A) or cancels (B). The app gets
   {w, h, px} (px: w*h tone indices 0-3, its buffer transferred) or null: refused, cancelled, no camera, or a snap already open */
function snapRequest(app,win,d){
  var reply=function(v){
    if(S.running!==app || $("run-frame").contentWindow!==win) return;
    if(v) win.postMessage({pad:1,op:"snapped",i:d.i,v:v},"*",[v.px.buffer]);
    else win.postMessage({pad:1,op:"snapped",i:d.i,v:null},"*");
  };
  if(!allowed(app,"camera") || LP.snap.isOpen() || (ask && ask.snap)){ reply(null); return; }
  if(!LP.snap.supported()){ toast(tr("snap.none")); reply(null); return; }
  var req={app:app, win:win, snap:true, size:d.size==="large" ? "large" : "small", reply:reply};
  req.cancel=function(){ reply(null); };
  if(granted(app.id,"camera")){ snapBegin(req); return; }
  req.text=tr("snap.ask",{name:appName(app)}); req.note=tr("snap.asknote");
  req.okLabel=tr("sense.allow"); req.noLabel=tr("sense.deny");
  req.ok=function(){ closeAsk(false); grant(app.id,"camera"); snapOpen(req); };
  if(ask) closeAsk(true);
  openAsk(req);
}
/* an allowed app: the finder at once when the phone has let the runtime use a camera since the page opened; otherwise the bar,
   and the finder (with the phone's prompt) in its tap */
function snapBegin(req){
  if(LP.snap.systemOk()){ snapOpen(req); return; }
  req.bar=true; req.text=tr("snap.tap");
  req.ok=function(){ closeAsk(false); snapOpen(req); };
  if(ask) closeAsk(true);
  openAsk(req);
}
function snapOpen(req){
  /* askOk already answers once (closeAsk clears ask first); this keeps a second OK from opening a second finder all the same */
  if(req.opened) return; req.opened=true;
  /* the app lets go of every button: the viewfinder has the pad now */
  req.win.postMessage({pad:1,op:"release-all"},"*");
  LP.snap.open({name:appName(req.app), size:req.size, owner:function(){ return frontWin()===req.win; }, done:req.reply});
}

/* ---------- the link: PAD.link (runtime/link.js, SPEC.md 6.8) ----------
   Only apps whose manifest has "link". The runtime draws its own pairing screen over the app, carries the messages and
   keeps the microphone; the app gets only messages, a result and close reasons. The first open() shows the runtime's
   dialog once per app (as the microphone's does); an allowed app is remembered in Settings. One link at a time: the app
   in front owns it, its messages go back only while it is still in front, and every way out closes it with "home". */
var linkOwner=null, linkPending=null;
function linkReply(app,win,d,v,initiator){
  if(S.running!==app || $("run-frame").contentWindow!==win) return;
  var m={pad:1,op:"linked",i:d.i,v:v};
  if(v==="open") m.initiator=!!initiator;
  win.postMessage(m,"*");
}
function linkForward(ev){
  if(!ev) return;
  /* runtime/link.js empties its listener list on every close: keep the store's forwarder for the next link */
  if(ev.type==="close") LP.link.on(linkForward);
  /* during pairing the app that asked is the one that should hear a close with a reason (timeout, other-app) */
  var o=linkOwner || linkPending;
  if(!o) return;
  if(S.running!==o.app || frontWin()!==o.win) return;
  if(ev.type==="message") o.win.postMessage({pad:1,op:"link",event:"message",data:ev.data},"*");
  else if(ev.type==="close"){
    if(linkOwner===o) linkOwner=null;
    if(linkPending===o) linkPending=null;
    o.win.postMessage({pad:1,op:"link",event:"close",reason:String(ev.reason||"other")},"*");
  }
}
if(LP.link && LP.link.on) LP.link.on(linkForward);
/* HOME, the app leaving, another app, or a new frame: the link ends with its app */
function closeLink(app){
  if(!LP.link || !LP.link.close) return;
  if(linkPending && (!app || linkPending.app===app)){ linkPending=null; LP.link.close("home"); return; }
  if(linkOwner && (!app || linkOwner.app===app)){ linkOwner=null; LP.link.close("home"); }
}
function linkRequest(app,win,d){
  var reply=function(v,initiator){ linkReply(app,win,d,v,initiator); };
  var front=frontWin()===win, may=allowed(app,"link");
  if(d.action==="close"){
    /* the owner keeps the link until LP.link says close: the shim needs that close event too; a pairing is cancelled */
    if(front && may && linkOwner && linkOwner.app===app && linkOwner.win===win) LP.link.close("home");
    else if(front && may && linkPending && linkPending.app===app && linkPending.win===win) LP.link.close("home");
    return;
  }
  if(d.action==="send"){
    if(!front || !may || !LP.link || !LP.link.send){ reply("closed"); return; }
    var data=d.data;
    if(typeof data!=="string" && !(data instanceof Uint8Array)){ reply("closed"); return; }
    LP.link.send(data).then(function(v){ reply(v); },function(){ reply("closed"); });
    return;
  }
  if(d.action!=="open") return;
  if(!front || !may){ reply("denied"); return; }
  if(!LP.link || !LP.link.open || !window.LopdaAcousticLink || !window.LopdaAcousticLink.port){ reply("none"); return; }
  if(linkPending || linkOwner || LP.link.busy()){ reply("busy"); return; }
  var proto=d.proto==null?"":String(d.proto);
  if(proto.length>16 || !/^[\x00-\x7f]*$/.test(proto)){ reply("denied"); return; }
  var req={app:app, win:win, i:d.i, link:true, proto:proto};
  req.ok=function(){ closeAsk(false); grant(app.id,"link"); linkBegin(req); };
  req.cancel=function(){ reply("denied"); };
  if(granted(app.id,"link")){ linkBegin(req); return; }
  req.text=tr("link.ask",{name:appName(app)});
  req.okLabel=tr("sense.allow"); req.noLabel=tr("sense.deny");
  if(ask) closeAsk(true);
  openAsk(req);
}
/* allowed: one microphone, so the sensors' mic goes first; then the runtime's pairing screen, which answers open() */
function linkBegin(req){
  var app=req.app, win=req.win, reply=function(v,initiator){ linkReply(app,win,req,v,initiator); };
  if(S.running!==app || frontWin()!==win){ reply("cancelled"); return; }
  if(linkPending || linkOwner || LP.link.busy()){ reply("busy"); return; }
  if(sensors.live.mic) sensors.stopMic();
  linkPending={app:app, win:win};
  LP.link.open({port:window.LopdaAcousticLink.port(app.id), proto:req.proto, label:appName(app)}).then(function(v){
    var mine=linkPending;
    if(mine && mine.app===app && mine.win===win) linkPending=null;
    if(v==="open" && (S.running!==app || frontWin()!==win || LP.link.state!=="open")){
      /* the app went away, or the peer left inside the same tick: the link has no owner now */
      LP.link.close("home");
      reply("cancelled");
      return;
    }
    if(v==="open") linkOwner={app:app, win:win};
    reply(v,v==="open" ? LP.link.initiator : false);
  },function(){
    if(linkPending && linkPending.app===app && linkPending.win===win) linkPending=null;
    reply("none");
  });
}

/* ---------- speech: PAD.say (runtime/speech.js, decisions.md sections 25 and 29). No permission: the voice follows the volume
   (step 0 says nothing), an app speaks once a second at most, 200 characters, a new call stops the one speaking, and HOME,
   another app or the page going away stops it ---------- */
function sayRequest(app,win,d){
  var lang=d.lang==="zh" || d.lang==="en" || d.lang==="ja" || d.lang==="fr" ? d.lang : I18N.lang;
  LP.speech.say(app.id,typeof d.text==="string" ? LP.noEmoji(d.text) : "",lang).then(function(v){
    if(S.running===app && $("run-frame").contentWindow===win) win.postMessage({pad:1,op:"said",i:d.i,v:v},"*");
  });
}

/* ---------- the dictionary: PAD.dict (runtime/wordlist.js, SPEC.md 6.7, decisions.md section 35). The word list and the
   built-in ECDICT are public and the same on every phone, so words() and lookup() need no permission and no dialog. Only the
   word list is read for words(); lookup() shares the copy the dictionary program already loads. At most 10 calls a second
   per app, words, lookup and the word book together; past that, null. A bad query comes back as {error} and the app's promise
   rejects; a file that cannot be read answers null.
   The player's word book is their own data: it needs "wordbook" in the manifest, and the first add or remove shows the
   runtime's own dialog once per app (as the camera's first snap does), because a dialog per word would stop the game.
   inBook() needs that grant too, so an app cannot read the book before the player knows. addWord stores the ECDICT headword. */
function dictBookReply(app,win,d,v,error){
  /* the app may have closed meanwhile: answer only the frame that asked */
  if(S.running!==app || $("run-frame").contentWindow!==win) return;
  win.postMessage(error ? {pad:1,op:"dicted",i:d.i,error:error} : {pad:1,op:"dicted",i:d.i,v:v},"*");
}
/* the first add or remove of an app: one dialog, then the grant is remembered (Settings lists and revokes it). B or the
   cancel tap denies this call only; the next one asks again. One dialog at a time: the caller checks that no other runtime
   dialog or viewfinder is open, so this never closes another program's dialog */
function wordbookAsk(app,win,d,reply,word,on){
  /* the app may have closed while the lookup ran: never open a dialog for a frame that is gone */
  if(S.running!==app || $("run-frame").contentWindow!==win){ reply(null); return; }
  var req={app:app, win:win, i:d.i, wordbook:true, reply:reply, word:word, on:on};
  req.text=tr("dict.ask",{name:appName(app)});
  req.okLabel=tr("sense.allow"); req.noLabel=tr("sense.deny");
  req.ok=function(){
    closeAsk(false); grant(app.id,"wordbook");
    reply(LP.dict.setWord(word,on));
  };
  req.cancel=function(){ reply("denied"); };
  openAsk(req);
}
function dictRequest(app,win,d){
  var reply=function(v,error){ dictBookReply(app,win,d,v,error); };
  var api=LP.dict && LP.dict.apps, kind=d.kind;
  var book=kind==="inBook" || kind==="add" || kind==="remove";
  if(!api || (kind!=="words" && kind!=="lookup" && !book)){ reply(null); return; }
  if(!dictLimit){ if(!window.LopdaWordList){ reply(null); return; } dictLimit=window.LopdaWordList.limiter(); }
  if(!dictLimit(Date.now())){ reply(null); return; }
  if(book){
    if(!allowed(app,"wordbook")){ reply(kind==="inBook" ? null : "denied"); return; }
    var W=window.LopdaWordList;
    if(kind==="inBook"){
      if(!W || !Array.isArray(d.words) || d.words.length<1 || d.words.length>20){ reply(null); return; }
      var words=[];
      for(var i=0;i<d.words.length;i++){
        var w=W.wordOf(d.words[i]);
        if(!w){ reply(null); return; }
        words.push(w);
      }
      if(!granted(app.id,"wordbook") || !LP.dict.inBookMany){ reply(null); return; }
      reply(LP.dict.inBookMany(words));
      return;
    }
    if(!W || !LP.dict.setWord || !LP.dict.apps){ reply(null); return; }
    var word=W.wordOf(d.word);
    if(!word){ reply(null); return; }
    /* the word book dialog must never close another runtime dialog or open over the snap viewfinder: while either is up,
       no word book call */
    if(LP.snap.isOpen() || ask){ reply(null); return; }
    if(kind==="add"){
      /* store the headword; a word ECDICT does not know has nothing to store, so the player is never asked for it */
      LP.dict.apps.lookup(word).then(function(e){
        /* the app may have closed while the lookup ran: stop before touching the book or asking */
        if(S.running!==app || $("run-frame").contentWindow!==win){ reply(null); return; }
        if(!e || !e.word){ reply(null); return; }
        /* a dialog or the viewfinder may have opened while the lookup ran */
        if(LP.snap.isOpen() || ask){ reply(null); return; }
        if(granted(app.id,"wordbook")){ reply(LP.dict.setWord(e.word,true)); return; }
        wordbookAsk(app,win,d,reply,e.word,true);
      },function(){ reply(null); });
      return;
    }
    if(granted(app.id,"wordbook")){ reply(LP.dict.setWord(word,false)); return; }
    wordbookAsk(app,win,d,reply,word,false);
    return;
  }
  var p=kind==="words" ? api.words(d.q) : api.lookup(d.word);
  p.then(function(v){
    if(v && v.error) reply(null,String(v.error));
    else reply(v==null ? null : v);
  },function(){ reply(null); });
}

/* the AudioContext was made again: the microphone goes into the new one */
LP.builtin({id:"sensors", audio:function(){ sensors.rewire(); },
  ready:function(){
    grantsRef=S.db.doc("data/users/local/sensors");
    grantsRef.get().then(function(sn){ var d=sn.exists && own(sn.data()); if(d && d.apps && typeof d.apps==="object"){ Object.keys(grants).forEach(function(id){ d.apps[id]=grants[id]; }); grants=d.apps; } }).catch(function(){});
  }});

$("store-refresh").onclick=function(){ loadRegistry(true); };
$("store-q").addEventListener("input",function(){ setQuery(this.value,false); });
$("store-q-clear").onclick=function(){ setQuery("",false); $("store-q").focus(); };

LP.runApp=runApp;
LP.onData("apps",function(){ if(!$("v-store").hidden) renderStore(true); });
/* the chin pad reaches a running app only when its manifest asks for buttons */
/* while the file dialog is open it has the pad: a fresh A press confirms on release, B cancels */
var askA=false;
function askPick(i){
  var req=ask; if(!req || !req.okBtn) return;
  req.pick=i;
  /* the picked button is drawn solid, the other as an outline */
  req.okBtn.classList.toggle("ghost",i!==0); req.noBtn.classList.toggle("ghost",i!==1);
  sfx("move");
}
LP.padRoute("file",function(b,down){
  if(!ask){ askA=false; return false; }
  if(ask.bar && b!=="a" && b!=="b") return false;   /* the bar takes A and B only */
  if(b==="a"){ if(down) askA=true; else if(askA){ askA=false; if(ask.pick===1) closeAsk(true); else askOk(); } }
  else if(b==="b" && !down) closeAsk(true);
  else if(b==="left" && down) askPick(0);
  else if(b==="right" && down) askPick(1);
  return true;
});
LP.padRoute("run",function(b,down){
  var f=$("run-frame");
  if(S.running && S.running.buttons && f.contentWindow) f.contentWindow.postMessage({pad:1,op:"button",b:b,down:down},"*");
  return true;
});
LP.builtin({id:"store", label:"app.store", icon:"store", view:"store",
  open:function(){ show("store"); },
  tag:function(){ return updatesAvailable()?tr("home.updates"):""; },
  enter:function(){ storeCat="all"; setQuery("",false); loadRegistry(); checkCode(); },
  leave:function(){ if(ask && ask.install) closeAsk(false); },
  ready:function(){ loadRegistry(); },
  nostore:function(){ if(linkWait){ linkWait=false; openLink(); } }});
/* the runner owns the run view but has no icon of its own: apps appear on the home screen */
LP.builtin({id:"run", view:"run", keepPad:true,
  leave:function(){
    if(S.running) flushKv(S.running.id);
    closeRunMenu(); closeAsk(false); LP.snap.cancel(); LP.speech.stop(); closeLink(S.running); sensors.stopAll(); LP.chip.stop(); LP.keepAwake(false); freshRunFrame(); S.running=null;
    S.runBack=false; S.runGuard=null;
  },
  /* the page going to the background may be its last moment: iOS freezes the 500 ms timer and may then end the page,
     so a save still waiting is written now (issue #440). Nothing waiting, nothing written. */
  pause:function(){ if(S.running && kvTimers[S.running.id]) flushKv(S.running.id); },
  lang:function(){
    /* apps read PAD.lang once at start: a running app is started again in the new language */
    if(S.running && !$("v-run").hidden) runApp(S.running);
  }});
})();
