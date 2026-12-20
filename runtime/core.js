/*
 * Lo-PDA runtime: the core. Utilities, storage helpers, clock, views, sound (music: chip.js), language, updates,
 * icons, the home screen and the chin pad. Built-in programs live in apps/*.js and talk to the
 * rest only through window.LP; boot.js starts the handheld once everything is loaded.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var $ = function(id){ return document.getElementById(id); };
/* runtime/strings.js: every word on screen, in zh and en */
var I18N = window.LopdaStrings, tr = I18N.t;

var S = {
  db:null, refs:{}, downloads:null,
  apps:[], notes:[],
  revealApp:null,         // the app an install/update should scroll into view on the next home render
  homeTipDismissed:null,
  devMode:false,          // Settings -> About -> 开发者模式: shows the experimental built-ins (dev:true) on the home screen
  kv:{},                  // appId -> {key:value}
  running:null, editing:null,
  registry:null           // last fetched registry/index.json
};

/* The shared object. Built-ins register with LP.builtin({...}); hooks are optional:
     id, label (string key), icon (key in ICONS, or a function returning 16 such rows), open(), tag() -> text under the icon,
     view, enter(), leave(), keepPad   the view it owns: called by show()
     dev                               experimental: its tile shows only in developer mode (decisions.md section 106);
                                       its place in the home order is kept while hidden
     lang()                            redraw after the language changes
     padLayout()                       the chin pad appeared or went away
     ready(), nostore(), pause(), resume()   storage opened / failed, page hidden / shown (boot.js)
     restore()                         a backup restore is about to replace everything: stop writes and reload
     clock()                           the status bar clock ticked (every 15 s): cheap checks only, no timers of its own
     audio()                           the AudioContext was replaced (the phone had stopped it): reconnect into LP.SND.app
     claim(who)                        another program starts music or the microphone (LP.claimAudio): the radio stops
     level()                           the volume step or the system-sound switch changed */
var LP = window.LP = {$:$, S:S, I18N:I18N, tr:tr, builtins:[]};
LP.builtin = function(b){ LP.builtins.push(b); return b; };
LP.each = function(hook){ var args=Array.prototype.slice.call(arguments,1); LP.builtins.forEach(function(b){ if(b[hook]) b[hook].apply(b,args); }); };
LP.softkeys = function(container,keys){
  var names=["select","start","b","a"], labels=["SELECT","START","B","A"];
  container.textContent="";
  container.classList.add("softkeys");
  container.onpointerdown=function(e){
    var target=document.elementFromPoint(e.clientX,e.clientY);
    var disabled=target && target.closest && target.closest(".sk:disabled");
    if(disabled && container.contains(disabled)) sfx("err");
  };
  names.forEach(function(name,i){
    var value=keys[name], empty=!value, disabled=empty || !!value.disabled || typeof value.fn!=="function";
    var button=document.createElement("button"), key=document.createElement("i"), label=document.createElement("span");
    button.className="sk sk-"+name; button.type="button"; button.disabled=disabled;
    key.textContent=labels[i]; label.textContent=empty ? "" : value.label;
    button.appendChild(key); button.appendChild(label);
    if(!disabled) button.onclick=value.fn;
    container.appendChild(button);
  });
};

/* ---------- small utils ---------- */
/* A regex the engine may not know: \p{...} and \u{...} need the u flag (Chrome 64+, Extended_Pictographic later). As a literal
   it is a syntax error there that kills the whole file, so it is built here and an older engine gets the rough fallback
   (decisions.md section 107). Modern engines get exactly the same regex as the literal. */
function reOr(src,flags,old,oldFlags){ try{ return new RegExp(src,flags); }catch(e){ return new RegExp(old,oldFlags); } }
var EMOJI=reOr("[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\u{FE0F}\\u{200D}\\u{20E3}]","gu","[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]|[\\u2600-\\u27BF\\uFE0F\\u200D\\u20E3]","g");
function noEmoji(v){ return String(v==null?"":v).replace(EMOJI,"").trim(); }
function glyphOf(a){ return noEmoji(a.glyph) || Array.from(noEmoji(a.name))[0] || "?"; }
/* store snapshots may hand back shared objects: always work on a private copy */
function own(snapData){ return snapData ? JSON.parse(JSON.stringify(snapData)) : null; }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
var toastTimer;
/* ms: how long it stays up, 2.6 s unless a longer message asks for more */
function toast(msg,ms){ var t=$("toast"); t.classList.remove("mid"); t.textContent=msg; t.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(function(){ t.hidden=true; },ms>0 ? ms : 2600); }
var chains={};
/* one write at a time per document; resolves true when it landed */
function put(ref,data){
  var k=ref.path;
  chains[k]=(chains[k]||Promise.resolve()).then(function(){ return ref.set(data); }).then(function(){ return true; },function(e){ toast(saveFail(e)); return false; });
  return chains[k];
}
/* a failed write in words the player can act on: a full phone says where to make room (issue #284) */
function saveFail(e){
  var c=e&&e.code;
  if(c==="quota_exceeded") return tr("common.savefull");
  if(c==="unavailable"||c==="timeout") return tr("common.savelater");
  return tr("common.savefail",{code:c||tr("common.unknown")});
}
function fmt(ts){ var d=new Date(ts||0); return (d.getMonth()+1)+"/"+d.getDate()+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); }
function pad2(n){ return String(n).padStart(2,"0"); }
/* the four LCD tones, and the 4x4 Bayer matrix every import and photo is dithered with (runtime/finder.js) */
var TONES=[[31,42,20],[74,90,50],[125,138,88],[163,173,126]];
var BAYER=window.LopdaFinder.BAYER;
function saveBlob(blob,name){
  return new Promise(function(resolve,reject){
    if(!S.downloads){ reject({code:"unavailable"}); return; }
    S.downloads.save({filename:name,data:blob}).then(resolve,reject);
  });
}
function saveCanvas(cv,name){
  return new Promise(function(resolve,reject){
    if(!S.downloads){ reject({code:"unavailable"}); return; }
    cv.toBlob(function(blob){
      if(!blob){ reject({code:"bad_request"}); return; }
      saveBlob(blob,name).then(resolve,reject);
    },"image/png");
  });
}
function saveErr(e){
  var c=e&&e.code;
  if(c==="declined") return tr("save.declined");
  if(c==="rate_limited") return tr("save.busy");
  if(c==="unavailable"||c==="not_granted") return tr("save.unavailable");
  return tr("save.failed",{code:c||tr("common.unknown")});
}
function sha256hex(buf){
  /* crypto.subtle only exists on HTTPS or localhost; over plain HTTP on a LAN address we
     fall back to a small pure-JS implementation so installs still verify the hash */
  if(window.crypto && crypto.subtle && crypto.subtle.digest){
    return crypto.subtle.digest("SHA-256",buf).then(hexOf);
  }
  return Promise.resolve(hexOf(sha256js(new Uint8Array(buf))));
}
function hexOf(h){ return Array.prototype.map.call(new Uint8Array(h),function(b){ return b.toString(16).padStart(2,"0"); }).join(""); }
function sha256js(bytes){
  var K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  var H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  var len=bytes.length, padded=new Uint8Array(((len+9+63)>>6)<<6);
  padded.set(bytes); padded[len]=0x80;
  var bits=len*8, dv=new DataView(padded.buffer);
  dv.setUint32(padded.length-4,bits>>>0); dv.setUint32(padded.length-8,Math.floor(bits/4294967296));
  var W=new Uint32Array(64), r=function(x,n){ return (x>>>n)|(x<<(32-n)); };
  for(var off=0;off<padded.length;off+=64){
    for(var i=0;i<16;i++) W[i]=dv.getUint32(off+i*4);
    for(i=16;i<64;i++){ var s0=r(W[i-15],7)^r(W[i-15],18)^(W[i-15]>>>3), s1=r(W[i-2],17)^r(W[i-2],19)^(W[i-2]>>>10); W[i]=(W[i-16]+s0+W[i-7]+s1)>>>0; }
    var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(i=0;i<64;i++){
      var t1=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[i]+W[i])>>>0, t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
      h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
    }
    H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0; H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
  }
  var out=new Uint8Array(32), odv=new DataView(out.buffer); for(i=0;i<8;i++) odv.setUint32(i*4,H[i]); return out.buffer;
}

/* ---------- apps and notes: local lists kept in step with the store ---------- */
var pending={notes:{},apps:{}}, removed={notes:{},apps:{}};
var dataHooks={notes:[],apps:[]};
function upsert(kind,obj){
  var arr=S[kind], i=arr.findIndex(function(x){ return x.id===obj.id; });
  if(i<0) arr.push(obj); else arr[i]=obj;
  /* removed only hides the stale copy of something deleted in this session; put back (reinstalled), it is live again (issue #323) */
  delete removed[kind][obj.id];
}
function dropLocal(kind,id){ S[kind]=S[kind].filter(function(x){ return x.id!==id; }); removed[kind][id]=true; }
function applyRemote(kind,docs){
  var fresh=docs.filter(function(d){ return !removed[kind][d.id]; }).map(function(d){ var o=own(d.data())||{}; o.id=d.id; return o; });
  var have={}; S[kind].forEach(function(o){ have[o.id]=o; });
  fresh.forEach(function(o){ if(kind==="apps" && !o.html && have[o.id] && have[o.id].html && have[o.id].sha256===o.sha256) o.html=have[o.id].html; });
  var seen={}; fresh.forEach(function(o){ seen[o.id]=true; });
  S[kind].forEach(function(o){ if(pending[kind][o.id] && !seen[o.id]) fresh.push(o); else if(pending[kind][o.id]) { for(var i=0;i<fresh.length;i++) if(fresh[i].id===o.id) fresh[i]=o; } });
  S[kind]=fresh;
  dataHooks[kind].forEach(function(fn){ fn(); });
}
/* a built-in redraws its list when fresh data for it arrives */
function onData(kind,fn){ dataHooks[kind].push(fn); }
onData("apps",function(){ if(!$("v-home").hidden) renderHome(); });
var readSeq={apps:0,notes:0};
function refresh(kind){
  if(!S.db) return;
  var mine=++readSeq[kind];
  S.refs[kind].get().then(function(q){
    if(mine!==readSeq[kind]) return;
    applyRemote(kind,q.docs);
  }).catch(function(e){
    setStatus("status.readfail");
    toast(tr("common.readfail",{msg:String((e&&e.code)||(e&&e.message)||e).slice(0,120)}));
  });
}

/* ---------- clock & status ---------- */
var statusKey="status.boot";
/* Saving normally says nothing: a status bar that always read 本机存档 / SAVED looked like "just saved" and was
   misread (v1.md 8). Only trouble writes words, inverted so it is seen: 未存档 (storage refused) and 读档失败. */
function setStatus(key){
  statusKey=key;
  var el=$("savestate"), bad=key==="status.unsaved" || key==="status.readfail";
  el.textContent=key==="status.saved" ? "" : tr(key);
  el.classList.toggle("bad",bad);
}
function tickClock(){ var d=new Date(); $("clock").textContent=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); LP.each("clock"); }

/* ---------- views ---------- */
/* how often a built-in was opened: the pet reads this to decide its adult form (design.md 6). One debounced
   read-modify-write of data/users/local/usage; a failed write is ignored and never holds up a view. */
var useCounts={}, useTimer=0;
function flushUsage(){
  if(!S.db) return;
  var inc=useCounts; useCounts={};
  var ref=S.db.doc("data/users/local/usage");
  ref.get().then(function(sn){
    var d=sn.exists ? (own(sn.data())||{}) : {};
    if(!d.counts || typeof d.counts!=="object") d.counts={};
    Object.keys(inc).forEach(function(k){ d.counts[k]=(+d.counts[k]||0)+inc[k]; });
    return ref.set(d);
  }).catch(function(){
    Object.keys(inc).forEach(function(k){ useCounts[k]=(useCounts[k]||0)+inc[k]; });
  });
}
function countUse(id){
  if(!id) return;
  useCounts[id]=(useCounts[id]||0)+1;
  if(!S.db || useTimer) return;
  useTimer=setTimeout(function(){ useTimer=0; flushUsage(); },800);
}
/* every view leaves first (the runner blanks its frame, the cartridge stops, the camera lets go
   of the lens), then the chin pad goes away unless the new view keeps it, then the view opens */
function show(name){
  Array.prototype.forEach.call(document.querySelectorAll("#screen > .view"),function(v){ v.hidden = v.id!=="v-"+name; });
  var target=null;
  LP.builtins.forEach(function(b){ if(!b.view) return; if(b.view===name) target=b; else if(b.leave) b.leave(); });
  if(!(target && target.keepPad)) showPad(false);
  if(target && target.id && target.id!=="run") countUse(target.id);
  if(name==="run") countUse("apps");   /* community app (and local script) runs */
  if(name==="home"){ renderHome(); refresh("apps"); }
  if(target && target.enter) target.enter();
}
/* Hold to leave (PAD.guard, runtime 1.9.0, SPEC.md 6.10, decisions.md section 90). While the running app guards its
   progress (a lesson half done), a key that would close it (HOME, and the runner's ◂ when the app does not take it as
   its own back) leaves only when held for HOLD_MS; the key fills up meanwhile. A tap only tells the player to hold, with
   the app's own line under it, so a thumb that brushes HOME on the way to 继续 costs nothing. No dialog: there is no
   second key to miss, and letting go is the "stay". A click with no pointer behind it (Enter on a focused key) cannot be
   held: the second one within a few seconds of the hint leaves. Nothing changes while no app or built-in guards. */
var HOLD_MS=600;
LP.leaveGuard=null;   /* set by the runner: function(key) -> the app's line ("" for none) while it guards, else null */
LP.leaveGuards=[];    /* built-ins that ask for the same hold while their own view is visible */
LP.addLeaveGuard=function(fn){
  if(typeof fn==="function") LP.leaveGuards.push(fn);
  return fn;
};
function holdHint(msg){
  toast(msg,2600); $("toast").classList.add("mid");
}
function holdToLeave(el,key,go){
  var timer=0, done=false, hinted=0;
  var guarded=function(){
    var g=LP.leaveGuard ? LP.leaveGuard(key) : null;
    if(typeof g==="string") return g;
    for(var i=0;i<LP.leaveGuards.length;i++){
      var x;
      try{ x=LP.leaveGuards[i](key); }catch(e){ x=null; }
      if(typeof x==="string") return x;
    }
    return null;
  };
  var stop=function(){ if(timer){ clearTimeout(timer); timer=0; } el.classList.remove("holding"); };
  el.addEventListener("pointerdown",function(){
    stop(); done=false;
    if(guarded()===null) return;
    el.classList.add("holding");
    timer=setTimeout(function(){ timer=0; el.classList.remove("holding"); if(guarded()===null) return; done=true; go(); },HOLD_MS);
  });
  ["pointerup","pointercancel","pointerleave"].forEach(function(n){ el.addEventListener(n,stop); });
  el.addEventListener("contextmenu",function(e){ e.preventDefault(); });   /* a long press is ours, not the browser's menu */
  el.addEventListener("click",function(e){
    if(done){ done=false; return; }   /* the hold already left; this is the release's click */
    var g=guarded();
    if(g===null){ go(); return; }
    if(e.detail===0 && hinted && Date.now()-hinted<4000){ hinted=0; go(); return; }
    hinted=Date.now();
    holdHint(tr(key==="home" ? "run.hold.home" : "run.hold.back")+(g ? "\n"+g : ""));
  });
}
LP.holdToLeave=holdToLeave;
holdToLeave($("home-key"),"home",function(){ LP.flushNote(); show("home"); sfx("home"); });

/* ---------- keeping the screen on (Screen Wake Lock) ----------
   A view where the hands may rest while the eyes stay on the screen (a book page, a game, the viewfinder, a running app)
   asks for keepAwake(true) when it opens and keepAwake(false) when it closes; its leave hook covers HOME. The browser
   drops the lock when the page is hidden: it is asked for again when the page comes back, if still wanted. No setting
   and no message: where the request is refused (older iOS, some home-screen apps) the screen dims as it always did
   (decisions.md section 3) */
var AWAKE={want:false, lock:null, asking:false, calls:0};
function letGo(lock){ try{ var r=lock.release(); if(r && r.catch) r.catch(function(){}); }catch(e){} }
function askAwake(){
  var wl=navigator.wakeLock;
  if(!AWAKE.want || AWAKE.lock || AWAKE.asking || document.hidden || !wl || typeof wl.request!=="function") return;
  AWAKE.asking=true;
  var p; try{ p=wl.request("screen"); }catch(e){ AWAKE.asking=false; return; }
  Promise.resolve(p).then(function(lock){
    AWAKE.asking=false;
    if(!lock) return;
    /* the view closed while the browser was answering */
    if(!AWAKE.want || document.hidden){ letGo(lock); return; }
    AWAKE.lock=lock;
    if(lock.addEventListener) lock.addEventListener("release",function(){ if(AWAKE.lock===lock) AWAKE.lock=null; });
  },function(){ AWAKE.asking=false; });
}
function keepAwake(on){
  AWAKE.want=!!on; AWAKE.calls++;
  if(AWAKE.want){ askAwake(); return; }
  var lock=AWAKE.lock; AWAKE.lock=null;
  if(lock) letGo(lock);
}
document.addEventListener("visibilitychange",function(){
  if(!document.hidden){ askAwake(); return; }
  var lock=AWAKE.lock; AWAKE.lock=null;
  if(lock) letGo(lock);
});

/* ---------- sound: tiny chip sounds through Web Audio (the named sounds themselves are in chip.js) ---------- */
var RUNTIME_VERSION="1.21.6";   /* keep in step with VERSION in sw.js */
/* One volume, five steps, 0 is off (decisions.md section 10). It sets the master gain and nothing else does.
   Under the master: `ui` for the runtime's own clicks and the built-ins' prompts, held at a fraction so they stay as
   quiet as they always were (step 2 gives them 0.11, their level before 0.12.0), and `app` for apps, music and the
   cartridge at the full step. `uiOn` switches the `ui` bus off on its own (Settings → 系统声音), so the clicks can go
   while games and apps keep their sound; it changes nothing else (decisions.md section 41). */
/* `loud` (Settings → 静音时外放, on unless the player turns it off): the speaker plays with the phone's silent switch on,
   at the cost of stopping a podcast or music another app is playing (decisions.md section 114) */
var SND={ctx:null, vol:2, uiOn:true, gain:null, ui:null, app:null, stale:false, session:"ambient", hold:false, loud:true};
var VOL_GAIN=[0,0.12,0.25,0.42,0.6], VOL_MAX=4, UI_LEVEL=0.44;
function applyLevel(){
  if(SND.ui) SND.ui.gain.value=SND.uiOn?UI_LEVEL:0;
  if(SND.gain) SND.gain.gain.value=VOL_GAIN[SND.vol]||0;
  LP.each("level");
}
function audio(){
  if(SND.ctx) return SND.ctx;
  var AC=window.AudioContext||window.webkitAudioContext; if(!AC) return null;
  /* the session is set before the context exists: "playback" (the default, Settings → 静音时外放) or "ambient" (the
     speaker follows the ring/silent switch and mixes with a podcast instead of stopping it) */
  setSession(SND.session);
  var ac=SND.ctx=new AC();
  SND.gain=ac.createGain(); SND.gain.connect(ac.destination);
  SND.ui=ac.createGain(); SND.ui.gain.value=UI_LEVEL; SND.ui.connect(SND.gain);
  SND.app=ac.createGain(); SND.app.connect(SND.gain);
  SND.stale=false; applyLevel();
  return ac;
}
/* navigator.audioSession.type (iOS 16.4+): "ambient" at rest, except while an app has the microphone on, when iOS needs
   "play-and-record" (runtime/sensors.js sets that, and sets "ambient" back on every way out; decisions.md section 23).
   "ambient" is what the programs ask for; applySession turns it into "playback" when the player wants sound with the
   silent switch on (SND.loud) or the radio is playing (SND.hold). The type belongs to the whole page in Safari, so an
   app's own Web Audio inside its sandbox (劲肛团, the metronome) follows it too.
   Remembered, so a context made again meanwhile keeps the session the microphone needs */
function setSession(type){
  var was=SND.session;
  SND.session=type;
  applySession();
  /* the microphone and a radio stream do not go together (the link would hear the broadcast) */
  if(type==="play-and-record" && was!=="play-and-record") claimAudio("mic");
}
/* the radio (apps/tuner.js) holds "playback" while it plays, so the stream goes on with the screen locked and is not
   muted by the silent switch: "ambient" asked for meanwhile is "playback" (decisions.md section 69). With SND.loud on,
   "ambient" is always "playback": Web Audio in Safari is otherwise muted by the silent switch, and players took a
   silent app for a broken one (decisions.md section 114) */
function applySession(){
  var t=SND.session==="ambient" && (SND.hold || SND.loud) ? "playback" : SND.session;
  try{ if(navigator.audioSession) navigator.audioSession.type=t; }catch(e){}
}
function holdPlayback(on){ SND.hold=!!on; applySession(); }
function setLoud(on){ SND.loud=!!on; applySession(); }
/* another program is about to make music (Tape4's transport, an app's PAD.music or ambience, the cartridge) or open the
   microphone: the radio steps aside, like a real handheld with one speaker */
function claimAudio(who){ LP.each("claim",who); }
/* ask a context that is not running to run, whatever stopped it ("suspended", or Safari's "interrupted") */
function wake(){ var ac=SND.ctx; if(ac && ac.state!=="running" && ac.state!=="closed") try{ ac.resume(); }catch(e){} }
var APP_SFX=["tap","tick","move","ok","err","hit","miss","coin","win","lose"];
function playNamed(name,bus){
  if(window.LOPDA_DEBUG) window.LOPDA_DEBUG.sfxLog.push(name);
  if(!SND.vol || (bus==="ui" && !SND.uiOn)) return;
  if(!window.LopdaChip.hasNamed(name)) return;
  var ac=audio(); if(!ac) return;
  wake();
  try{ window.LopdaChip.named(ac,SND[bus],name); }catch(e){}
}
/* the runtime's own sounds */
function sfx(name){ playNamed(name,"ui"); }
/* a named sound an app asked for (PAD.sfx("coin")) */
function appSfx(name){ playNamed(name,"app"); }
/* ---------- music, made-to-order sounds and ambience for apps: runtime/chip.js (PAD.music, PAD.sfx({...}), PAD.ambience) ----------
   Into the `app` bus, under the same master. At volume 0 the song and the ambience keep going, silent, and are heard again
   from wherever they have got to, like turning a real handheld's volume down. */
var chip=window.LopdaChip.host({
  context:function(make){ return SND.ctx || (make ? audio() : null); },
  output:function(){ return SND.app; },
  level:applyLevel
  /* no claim here: built-ins use LP.chip too (the pet's weather bed, its hatch jingle), and a quiet room must not
     switch the radio off. store.js claims for apps, whose music is their own */
});
function sfxCustom(params){
  if(!SND.vol || !audio()) return;
  wake();
  try{ chip.sfx(params); }catch(e){}
}
/* Keeping sound alive. iOS stops the context behind the page's back: a call, Siri, another app taking or handing back
   the audio (a podcast paused from the headphones), a long stay in the background, headphones coming or going.
   Sometimes it says so ("suspended", "interrupted"); sometimes it still says "running" and its clock stands still.
   So on every touch or key: a context Safari calls interrupted, or one an earlier check found dead, is replaced at
   once, inside the touch, where iOS lets a new one start; one that is merely suspended is asked to run; and a check
   400 ms later marks it dead if its clock has not moved. The song goes on in the new context from where it was, the ambience
   with the same preset and level;
   built-ins that play into the context get the "audio" hook. */
function rebuild(){
  var old=SND.ctx; SND.ctx=null; SND.gain=SND.ui=SND.app=null;
  try{ old.close(); }catch(e){}
  if(!audio()) return;
  chip.rebuild();
  LP.each("audio");
}
/* The microphone going on: iOS changes the audio route, and the system prompt interrupts the audio session, so the
   context may be left stopped with nobody touching the screen (blowing at a candle). So a moment later a stopped one is asked
   to run, and only one whose clock still stands is made again. (While the microphone is on iOS plays everything quieter,
   whichever context: the system's doing, accepted; decisions.md section 23.)
   Going off: "ambient" is set back first, but iOS keeps the phone-call session (the volume keys show a receiver and the
   silent switch does nothing) for as long as the context that played beside the microphone lives. So that context is
   replaced at once; if iOS will not start the new one without a touch, the next touch does (checkLater, onGesture). */
function micRoute(on){
  var ac=SND.ctx; if(!ac) return;
  if(on===false){ rebuild(); wake(); checkLater(); return; }
  setTimeout(function(){
    if(ac!==SND.ctx || document.hidden) return;
    wake();
    var t=ac.currentTime;
    setTimeout(function(){
      if(ac!==SND.ctx || document.hidden) return;
      if(ac.state!=="running" || ac.currentTime<=t) rebuild();
    },400);
  },200);
}
function checkLater(){
  var ac=SND.ctx; if(!ac || document.hidden) return;
  var t=ac.currentTime;
  setTimeout(function(){
    if(ac!==SND.ctx || document.hidden) return;
    if(ac.state!=="running" || ac.currentTime<=t) SND.stale=true;
  },400);
}
function onGesture(){
  var ac=SND.ctx;
  if(ac){
    if(SND.stale || ac.state==="interrupted") rebuild();
    else wake();
  }else if((ac=audio())){
    /* the first touch makes the context and starts it inside the touch (iOS: an empty sample), even with the key clicks
       off. An app opened later can then sound at once: a tap inside its sandbox never reaches this page as a gesture,
       so a touch-only app (雨站) would otherwise wait for the chin pad (#393) */
    wake();
    try{ var b=ac.createBufferSource(); b.buffer=ac.createBuffer(1,1,22050); b.connect(ac.destination); b.start(0); }catch(e){}
  }
  /* a song or ambience asked for before the first touch starts on the first touch or key (iPhone keeps audio locked until then) */
  chip.unlock();
  checkLater();
}
["pointerdown","touchend","keydown"].forEach(function(t){ document.addEventListener(t,onGesture,true); });
document.addEventListener("visibilitychange",function(){
  if(document.hidden){ chip.pause(); return; }
  chip.resume(); setTimeout(checkLater,300);
});
/* ---------- speech: the phone's own voices (runtime/speech.js) for the dictionary's 发音 and PAD.say. As loud as the handheld's
   volume step, relative to the loudest (0.2, 0.42, 0.7, 1); step 0 is silence. An app's speech stops when the page is hidden
   (the dictionary stops its own) ---------- */
var speech=window.LopdaSpeech.host({window:window, volume:function(){ return Math.min(1,(VOL_GAIN[SND.vol]||0)/VOL_GAIN[VOL_MAX]); }});
document.addEventListener("visibilitychange",function(){ if(document.hidden) speech.stop(); });
/* every button gets a key click, except the ones that make their own sound, and the tape machine's: a click over the
   music it plays (or a drum it auditions) is noise in a music program (owner 2026-10-25) */
document.addEventListener("pointerdown",function(e){
  var b=e.target.closest && e.target.closest("button,label.btn,.app");
  if(!b || b.disabled || b.id==="home-key" || b.closest(".gamepad") || b.closest(".cam-view") || b.closest("#v-studio")) return;
  sfx("tap");
},true);

/* ---------- language ---------- */
/* switching language redraws what is on screen in place; every other view builds its text when it opens */
function setLang(lang){
  if(lang===I18N.lang || !I18N.STR[lang]) return;
  I18N.set(lang); setStatus(statusKey);
  renderHome(); renderUpdate();
  LP.each("lang");
}

/* ---------- updates: the service worker keeps an offline copy; this swaps it for the newest one ---------- */
var UPD={ready:false, busy:false, latest:null};
function renderUpdate(){
  var b=$("set-update"); if(!b) return;
  $("upd-label").textContent=tr("upd.label")+" "+RUNTIME_VERSION+(UPD.latest && UPD.latest!==RUNTIME_VERSION ? " → "+UPD.latest : "");
  b.disabled=UPD.busy;
  b.className=UPD.ready?"btn":"btn ghost";
  b.textContent=tr(UPD.busy?"upd.busy":UPD.ready?"upd.restart":"upd.check");
}
function latestVersion(){
  return fetch("sw.js?fresh="+Date.now(),{cache:"no-store"}).then(function(r){ if(!r.ok) throw new Error("HTTP "+r.status); return r.text(); })
    .then(function(t){ var m=/VERSION\s*=\s*"lopda-v([^"]+)"/.exec(t); if(!m) throw new Error(tr("upd.noversion")); return m[1]; });
}
/* Resolves "ready" once the new worker is active, "slow" when it is still installing after 15 s (it carries on, and
   boot.js says so when it takes over); rejects when it failed (redundant) or never came. Only "ready" may say the new
   version is in: a failed or unfinished install must not offer 重启升级 (issue #324). */
function waitForNewWorker(reg){
  return new Promise(function(resolve,reject){
    var over=false, seen=false;
    var end=function(ok,why){ if(over) return; over=true; if(ok) resolve(why); else reject(new Error(tr(why))); };
    var watch=function(w){
      if(!w) return false;
      seen=true;
      if(w.state==="activated"){ end(true,"ready"); return true; }
      if(w.state==="redundant"){ end(false,"upd.notinstalled"); return true; }
      w.addEventListener("statechange",function(){
        if(w.state==="activated") end(true,"ready");
        else if(w.state==="redundant") end(false,"upd.notinstalled");
      });
      return true;
    };
    if(watch(reg.installing)||watch(reg.waiting)) { setTimeout(function(){ end(true,"slow"); },15000); return; }
    reg.addEventListener("updatefound",function(){ watch(reg.installing); });
    setTimeout(function(){ if(seen) end(true,"slow"); else end(false,"upd.nonew"); },15000);
  });
}
$("set-update").onclick=function(){
  if(UPD.ready){ sfx("ok"); LP.flushNote(); setTimeout(function(){ location.reload(); },150); return; }
  if(!("serviceWorker" in navigator) || !navigator.serviceWorker.controller){ toast(tr("upd.nosw")); return; }
  UPD.busy=true; renderUpdate(); sfx("modem");
  latestVersion().then(function(v){
    UPD.latest=v;
    if(v===RUNTIME_VERSION){ toast(tr("upd.latest",{v:v})); return; }
    return navigator.serviceWorker.getRegistration().then(function(reg){
      if(!reg) throw new Error(tr("upd.nocopy"));
      return reg.update().then(function(){ return waitForNewWorker(reg); });
    }).then(function(how){
      /* boot.js's controllerchange may have marked it ready meanwhile; a slow install leaves that to it */
      if(how==="slow" && !UPD.ready){ toast(tr("upd.slow",{v:v})); return; }
      UPD.ready=true; toast(tr("upd.ready",{v:v})); sfx("ok");
    });
  }).catch(function(e){ toast(tr("upd.failed",{msg:(e&&e.message)||tr("upd.offline")})); sfx("err"); })
    .then(function(){ UPD.busy=false; renderUpdate(); });
};

/* ---------- pixel icons: 16 rows of 16 chars, 0-3 = the four tones, "." = transparent ---------- */
var ICONS={"notes":["................","..0000000000....","..0333333330....","..0311111130....","..0333333330....","..0311111130....","..0333333330....","..0311111130....","..0333333330....","..0311113330000.","..0333333300330.","..0311110003300.","..0333330033000.","..033333003000..","..00000000000...","................"],
  "cart":["................","...000000000....","...03333333300..","...03333333330..","...030000000330.","...030111110330.","...030122210330.","...030122210330.","...030111110330.","...030000000330.","...033333333330.","...033333333330.","...031313131330.","...033333333330.","...000000000000.","................"],
  "camera":["................","................","....0000........","..000000000000..",".03333333333330.",".03300000333330.",".03011111033000.",".00112222103330.",".00122332103330.",".00122332103330.",".00112222103330.",".03011111033330.",".03300000333330.",".00000000000000.","................","................"],
  "store":["................","................","...0000000000...","...0322222230...","...0000000000...",".00000000000000.",".02332233223320.",".00000000000000.","...0000000000...","...0333333330...","...0333000330...","...0333000330...","...0333000330...","...0000000000...","................","................"],
  "settings":["................","......0000......","...00.0330.00...","..033033330330..","..033333333330..","...0333003330...",".000330..033000.",".03330....03330.",".03330....03330.",".000330..033000.","...0333003330...","..033333333330..","..033033330330..","...00.0330.00...","......0000......","................"],
  "scripts":["................","..000000000000..","..033333333330..","..030000000030..","..030333330030..","..030300030030..","..030300330030..","..030333000030..","..030000000030..","..030333300030..","..030000000030..","..033333333330..","..000000000000..","................","................","................"]};
function validIcon(rows){
  return Array.isArray(rows) && rows.length===16 && rows.every(function(r){ return typeof r==="string" && /^[.0-3]{16}$/.test(r); });
}
function iconCanvas(rows){
  var n=rows.length, c=document.createElement("canvas"); c.width=n; c.height=n; c.className="icon";
  var x=c.getContext("2d"), im=x.createImageData(n,n), d=im.data;
  rows.forEach(function(r,y){ for(var i=0;i<n;i++){ var ch=r.charAt(i), o=(y*n+i)*4; if(ch==="."){ d[o+3]=0; continue; } var t=TONES[+ch]; d[o]=t[0]; d[o+1]=t[1]; d[o+2]=t[2]; d[o+3]=255; } });
  x.putImageData(im,0,0);
  return c;
}
/* fill a tile with the app's pixel icon, or its glyph when it has none */
function fillTile(tile,app,builtinIcon){
  var rows = builtinIcon ? (typeof builtinIcon==="function" ? builtinIcon() : ICONS[builtinIcon]) : (validIcon(app.icon) ? app.icon : null);
  if(rows){ tile.classList.add("has-icon"); tile.appendChild(iconCanvas(rows)); }
  else tile.textContent=glyphOf(app);
}

/* ---------- home ---------- */
/* manifest name and description in the current language, when the app has them (manifest "i18n") */
function appName(a){ return noEmoji(I18N.field(a,"name"))||tr("app.unnamed"); }
function appDesc(a){ return noEmoji(I18N.field(a,"description")); }
function showAddHomeTip(){
  var ua=navigator.userAgent||"";
  var ios=/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints>1);
  var safari=/Safari/.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA)/.test(ua);
  var standalone=navigator.standalone===true || !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  return ios && safari && !standalone && S.homeTipDismissed===false;
}
var homeTipSaving=false;
function dismissAddHomeTip(){
  if(homeTipSaving || S.homeTipDismissed || !S.refs.settings) return;
  homeTipSaving=true;
  var button=$("home-tip-dismiss");
  if(button) button.disabled=true;
  S.refs.settings.get().then(function(sn){
    var data=sn.exists ? own(sn.data())||{} : {};
    data.homeTipDismissed=true;
    return put(S.refs.settings,data);
  }).then(function(ok){
    homeTipSaving=false;
    if(ok){ S.homeTipDismissed=true; if(!$("v-home").hidden) renderHome(); }
    else if(button) button.disabled=false;
  },function(e){
    homeTipSaving=false;
    toast(tr("common.readfail",{msg:String((e&&e.code)||(e&&e.message)||e)}));
    if(button) button.disabled=false;
  });
}
/* ---------- the order of the tiles (runtime/homeorder.js, decisions.md section 71) ----------
   data/users/local/home-order keeps the order once it has been written: new built-ins and new installs go last,
   an uninstall takes away only its own tile. It is written only after both the document and the installed apps
   have been read, so a slow read never stores half a home screen. */
var HO=window.LopdaHomeOrder;
var H={stored:null, loaded:false, appsKnown:false, restoring:false, newer:false};
/* an experimental built-in (dev:true) has no tile until developer mode is on; its key stays in the stored order
   (homeorder.js keeps every built-in key), so switching it on brings the tile back where it was */
function homeBuiltins(){ return LP.builtins.filter(function(b){ return b.icon && (!b.dev || S.devMode); }); }
function homeArrange(){
  return HO.arrange(H.stored, homeBuiltins().map(function(b){ return b.id; }), S.apps, H.appsKnown);
}
function syncHome(){
  if(!H.loaded || !H.appsKnown || H.restoring || H.newer || !S.refs.home) return;
  var r=homeArrange();
  if(!r.changed) return;
  H.stored=r.order;
  put(S.refs.home,HO.doc(r.order));
}
function loadHome(){
  S.refs.home.get().then(function(sn){
    var d=sn.exists ? own(sn.data()) : null;
    H.stored=HO.read(d); H.newer=HO.newer(d);
    H.loaded=true;
    syncHome();
    if(!$("v-home").hidden) renderHome();
  }).catch(function(e){ console.error("Lo-PDA home order read failed",e); });   /* the default order is drawn meanwhile, and nothing is written */
}
onData("apps",function(){ H.appsKnown=true; syncHome(); });
LP.builtin({id:"home-order", ready:loadHome,
  /* the restore is about to replace every document: the old order must not be written over the restored one.
     A successful restore reloads at once; a failed one writes the old data back, so writes may resume. */
  restore:function(){ H.restoring=true; setTimeout(function(){ H.restoring=false; },60000); }});
/* the tiles in the stored order; until it is read, the same order a new phone would get */
function renderHome(){
  var h=$("home"); h.textContent="";
  if(showAddHomeTip()){
    var card=document.createElement("aside"); card.className="home-tip"; card.id="home-add-tip";
    var title=document.createElement("strong"); title.textContent=tr("home.add.title");
    var how=document.createElement("span"); how.textContent=tr("home.add.how");
    var dismiss=document.createElement("button"); dismiss.type="button"; dismiss.className="btn home-tip-dismiss";
    dismiss.id="home-tip-dismiss"; dismiss.textContent=tr("home.add.dismiss"); dismiss.onclick=dismissAddHomeTip;
    card.appendChild(title); card.appendChild(how); card.appendChild(dismiss); h.appendChild(card);
  }
  function add(cls,app,label,tag,onclick,builtinIcon){
    var b=document.createElement("button"); b.type="button"; b.className="app "+cls;
    var tile=document.createElement("span"); tile.className="tile"; fillTile(tile,app,builtinIcon);
    var l=document.createElement("span"); l.className="label"; l.textContent=label;
    b.appendChild(tile); b.appendChild(l);
    if(tag){ var t=document.createElement("span"); t.className="tag"; t.textContent=tag; b.appendChild(t); }
    b.onclick=onclick; h.appendChild(b);
    return b;
  }
  syncHome();
  var byKey={}, reveal=null;
  homeBuiltins().forEach(function(bi){ byKey[HO.bkey(bi.id)]={bi:bi}; });
  S.apps.forEach(function(a){ byKey[HO.akey(a.id)]={app:a}; });
  homeArrange().keys.forEach(function(k){
    var it=byKey[k];
    if(it.bi){ var bi=it.bi; add("builtin",{},tr(bi.label),bi.tag?bi.tag():"",function(){ bi.open(); },bi.icon); return; }
    var a=it.app, b=add("",a,appName(a),"v"+(a.version||"?"),function(){ LP.runApp(a); });
    if(a.id===S.revealApp) reveal=b;
  });
  /* a freshly installed or updated app sits at the end of the grid, often below the fold: bring its tile into
     view when the home screen comes back. One reveal only; a missing app (removed before HOME) just clears it. */
  if(S.revealApp){
    if(reveal){ try{ reveal.scrollIntoView({block:"nearest"}); }catch(e){} }
    S.revealApp=null;
  }
}

/* two-tap confirm: the page builds its own confirmation instead of confirm().
   `confirm` is the second button's words when the first label alone would not say what will happen
   (removing an app keeps its saves, so the question says so).
   `onArm(on)`, when given, is told when the question opens (true) and when 取消 closes it (false), so a page can put the
   longer question next to it where a button has no room (settings: which save, how much, issue #281). */
function resetConfirm(wrapId,btnId,label,onYes,confirm,onArm){
  var w=$(wrapId); w.textContent="";
  var b=document.createElement("button"); b.className="btn ghost"; b.type="button"; b.id=btnId; b.textContent=label||tr("common.delete");
  w.appendChild(b); b.onclick=function(){ armConfirm(wrapId,btnId,label,onYes,confirm,onArm); };
}
function armConfirm(wrapId,btnId,label,onYes,confirm,onArm){
  var w=$(wrapId); w.textContent="";
  var yes=document.createElement("button"); yes.className="btn"; yes.type="button"; yes.textContent=confirm||tr("common.confirm",{what:label||tr("common.delete")});
  var no=document.createElement("button"); no.className="btn ghost"; no.type="button"; no.textContent=tr("common.cancel");
  w.appendChild(yes); w.appendChild(no);
  no.onclick=function(){ if(onArm) onArm(false); resetConfirm(wrapId,btnId,label,onYes,confirm,onArm); };
  yes.onclick=onYes;
  if(onArm) onArm(true);
}

/* ---------- chin game pad: D-pad, A, B, START, SELECT ----------
   Routed to the viewfinder an app opened (PAD.camera.snap) or the file dialog while they are open, then the cartridge player when it runs, then the camera, the darkroom, the calendar, the dictionary, the reader, notes, otherwise to the running app (PAD.on).
   A route returns true when it took the button. */
var PADB={up:false,down:false,left:false,right:false,a:false,b:false,start:false,select:false};
var PADKEYS={ArrowUp:"up",ArrowDown:"down",ArrowLeft:"left",ArrowRight:"right",x:"a",X:"a",z:"b",Z:"b",Enter:"start",Shift:"select"};
var PAD_ORDER=["home","link","snap","file","cart","cam","dark","cal","dict","reader","notes","pet","radio","tuner","terminal","cardbox","run"], padRoutes={};   /* "link": the pairing screen (link.js), "snap": an app's viewfinder (apps/snap.js), "file": the runtime's file dialog, while they are open */
function padRoute(name,fn){ padRoutes[name]=fn; }
padRoute("home",function(b,down){
  if(b!=="a" || !down || $("v-home").hidden || !$("home-add-tip")) return false;
  dismissAddHomeTip(); return true;
});
function padOn(){ return !$("gamepad").hidden; }
/* A key can be held by more than one thing at once: a thumb on the chin pad, a keyboard key and a Bluetooth controller.
   Keep one pressed flag per source and route only the effective state, so letting go of one source does not release
   the key while another still holds it (the touch and controller A used to steal each other's release). */
var PADSRC={touch:{},key:{},pad:{},bind:{}};
function padSource(name){ if(!PADSRC[name]) PADSRC[name]={}; return PADSRC[name]; }
function padEmit(b,down,src){
  PADB[b]=down;
  var el=document.querySelector('.gamepad [data-b="'+b+'"]'); if(el) el.classList.toggle("on",down);
  var arm=document.querySelector(".dpad ."+({up:"u",down:"d",left:"l",right:"r"}[b]||"x")); if(arm) arm.classList.toggle("on",down);
  /* a controller has its own feel: the phone must not buzz for every button of a pad lying next to it */
  if(down && src!=="pad" && navigator.vibrate) try{ navigator.vibrate(6); }catch(e){}
  for(var i=0;i<PAD_ORDER.length;i++){ var fn=padRoutes[PAD_ORDER[i]]; if(fn && fn(b,down)) return; }
}
function setButton(b,down,src){
  if(!(b in PADB)) return;
  src=src||"touch";
  var mine=padSource(src);
  if(down){ if(mine[b]) return; mine[b]=true; }
  else { if(!mine[b]) return; mine[b]=false; }
  var on=false;
  for(var s in PADSRC){ if(PADSRC[s][b]){ on=true; break; } }
  if(on!==PADB[b]) padEmit(b,on,src);
}
/* one source lets go (blur, a keyboard keyup): other sources on the same key stay down */
function releaseSource(src){
  var m=PADSRC[src]; if(!m) return;
  Object.keys(m).forEach(function(b){ if(m[b]) setButton(b,false,src); });
}
/* everything lets go (the chin pad hides, the cartridge pauses): clear every source and route the releases */
function releaseButtons(){
  Object.keys(PADB).forEach(function(b){
    if(!PADB[b]) return;
    for(var s in PADSRC) PADSRC[s][b]=false;
    padEmit(b,false);
  });
}
function showPad(on){
  if(!on) releaseButtons();
  $("gamepad").hidden=!on;
  LP.each("padLayout");
}
Array.prototype.forEach.call(document.querySelectorAll(".gamepad .pk"),function(el){
  var b=el.getAttribute("data-b");
  el.addEventListener("pointerdown",function(e){ e.preventDefault(); try{ el.setPointerCapture(e.pointerId); }catch(x){} setButton(b,true,"touch"); });
  ["pointerup","pointercancel","lostpointercapture"].forEach(function(t){ el.addEventListener(t,function(){ setButton(b,false,"touch"); }); });
  el.addEventListener("contextmenu",function(e){ e.preventDefault(); });
});
/* iOS Safari ignores user-scalable=no and zooms on a quick double tap on anything that is not a button, which the cross
   (a div with <i> arms) and the gaps between keys are. The pad runs on pointer events and needs no clicks, so cancelling
   touchend over the whole pad stops the zoom and changes nothing else. */
$("gamepad").addEventListener("touchend",function(e){ if(e.cancelable) e.preventDefault(); },{passive:false});
(function(){
  var dp=$("dpad"), id=null;
  function aim(e){
    var r=dp.getBoundingClientRect(), dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
    var want={up:false,down:false,left:false,right:false};
    if(dx*dx+dy*dy > (r.width*0.12)*(r.width*0.12)){
      /* eight sectors, so a thumb on a corner presses two arms like the real cross */
      var sec=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;
      if(sec===7||sec===0||sec===1) want.right=true;
      if(sec>=1&&sec<=3) want.down=true;
      if(sec>=3&&sec<=5) want.left=true;
      if(sec>=5&&sec<=7) want.up=true;
    }
    Object.keys(want).forEach(function(k){ setButton(k,want[k],"touch"); });
  }
  function end(e){ if(e.pointerId!==id) return; id=null; ["up","down","left","right"].forEach(function(k){ setButton(k,false,"touch"); }); }
  dp.addEventListener("pointerdown",function(e){ e.preventDefault(); id=e.pointerId; try{ dp.setPointerCapture(id); }catch(x){} aim(e); });
  dp.addEventListener("pointermove",function(e){ if(e.pointerId===id) aim(e); });
  ["pointerup","pointercancel","lostpointercapture"].forEach(function(t){ dp.addEventListener(t,end); });
})();
document.addEventListener("keydown",function(e){
  var b=PADKEYS[e.key], homeTip=b==="a" && !$("v-home").hidden && $("home-add-tip");
  if(!b || (!padOn() && !homeTip) || /INPUT|TEXTAREA/.test(e.target.nodeName)) return;
  e.preventDefault(); if(!e.repeat) setButton(b,true,"key");
});
document.addEventListener("keyup",function(e){ var b=PADKEYS[e.key]; if(b) setButton(b,false,"key"); });
/* losing the window can lose the keyboard keyup; fingers get pointercancel. A controller is polled, so it stays. */
window.addEventListener("blur",function(){ releaseSource("key"); releaseSource("touch"); });

if(/[?&]debug\b/.test(location.search)) window.LOPDA_DEBUG={setButton:setButton, sfxLog:[]};

/* what the built-ins and boot.js use */
var share={
  noEmoji:noEmoji, glyphOf:glyphOf, own:own, uid:uid, toast:toast, put:put, fmt:fmt, pad2:pad2,
  TONES:TONES, BAYER:BAYER, saveCanvas:saveCanvas, saveBlob:saveBlob, saveErr:saveErr, saveFail:saveFail, sha256hex:sha256hex,
  upsert:upsert, dropLocal:dropLocal, pending:pending, refresh:refresh, onData:onData,
  setStatus:setStatus, tickClock:tickClock, show:show, keepAwake:keepAwake,
  /* {want, calls}: what was asked last and how many asks so far, so an overlay that borrows the lock (the snap
     viewfinder over a built-in) can hand back what it found, unless the view under it asked meanwhile */
  awakeState:function(){ return {want:AWAKE.want, calls:AWAKE.calls}; },
  RUNTIME_VERSION:RUNTIME_VERSION, SND:SND, VOL_MAX:VOL_MAX, VOL_GAIN:VOL_GAIN, audio:audio, wake:wake, setSession:setSession, holdPlayback:holdPlayback, setLoud:setLoud, claimAudio:claimAudio, micRoute:micRoute, sfx:sfx, appSfx:appSfx, APP_SFX:APP_SFX, chip:chip, sfxCustom:sfxCustom, applyLevel:applyLevel, speech:speech,
  setLang:setLang, UPD:UPD, renderUpdate:renderUpdate,
  validIcon:validIcon, iconCanvas:iconCanvas, fillTile:fillTile, appName:appName, appDesc:appDesc, renderHome:renderHome,
  resetConfirm:resetConfirm, padRoute:padRoute, setButton:setButton, releaseButtons:releaseButtons, showPad:showPad
};
for(var k in share) LP[k]=share[k];

/* ---------- a phone turned sideways in a browser tab (issue #335). Installed to the home screen the manifest keeps it
   upright; in a tab Safari turns the page, the LCD is left about 266 px tall and the hardware screens lose their keys.
   The handheld has no landscape layout, so it asks to be held upright, as the device was. Only a phone counts: the screen
   itself is landscape (a keyboard that shortens the page is not), its short side is phone-sized and it is touch. ---------- */
(function(){
  var note=$("rotate"); if(!note) return;
  function sideways(){
    var o=screen.orientation && screen.orientation.type;
    var land=o ? o.indexOf("landscape")===0 : Math.abs(window.orientation||0)===90;
    var touch=!!(window.matchMedia && window.matchMedia("(pointer:coarse)").matches);
    var side=Math.min(screen.width||0,screen.height||0);
    return land && touch && side>0 && side<500 && window.innerWidth>window.innerHeight;
  }
  function check(){
    var on=sideways();
    if(note.hidden===!on) return;
    note.hidden=!on;
    if(on) releaseButtons();   /* a finger on a key when the phone turned must not hold it down */
  }
  window.addEventListener("resize",check);
  window.addEventListener("orientationchange",function(){ setTimeout(check,250); });
  if(screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener("change",check);
  check();
})();

/* ---------- the phone's keyboard. iOS does not shrink the page for it: the keyboard and its bar cover the bottom of the
   screen, and the whole handheld can be dragged up under the finger. While a text field has the keyboard, the device is
   cut to the visible height (--vvh): the LCD fills it, the brand line, the chin pad and HOME step aside (they are under
   the keyboard anyway), the page is kept at the top, and only things that scroll can be dragged ---------- */
(function(){
  var vv=window.visualViewport, root=document.documentElement;
  if(!vv) return;
  function field(){
    var a=document.activeElement;
    return !!a && (a.tagName==="TEXTAREA" || (a.tagName==="INPUT" && !/^(button|checkbox|radio|range|file|submit)$/i.test(a.type)));
  }
  function fit(){
    /* the layout viewport (clientHeight) keeps its height when the keyboard opens; the visual one loses the keyboard's */
    var kb=field() && vv.height<root.clientHeight-100;
    root.classList.toggle("kb",kb);
    if(kb){
      root.style.setProperty("--vvh",Math.round(vv.height)+"px");
      if(window.scrollY || vv.offsetTop) window.scrollTo(0,0);
    } else root.style.removeProperty("--vvh");
  }
  vv.addEventListener("resize",fit);
  vv.addEventListener("scroll",fit);
  document.addEventListener("focusin",function(){ setTimeout(fit,60); });
  document.addEventListener("focusout",function(){ setTimeout(fit,60); });
  function scrolls(e){
    for(;e && e!==document.body;e=e.parentElement){
      var o=getComputedStyle(e).overflowY;
      if((o==="auto" || o==="scroll") && e.scrollHeight>e.clientHeight+1) return true;
      if(e.tagName==="TEXTAREA" && e.scrollHeight>e.clientHeight+1) return true;
    }
    return false;
  }
  document.addEventListener("touchmove",function(ev){
    if(root.classList.contains("kb") && !scrolls(ev.target)) ev.preventDefault();
  },{passive:false});
})();
})();
