/*
 * Lo-PDA built-in: 终端 / Terminal (M4).
 *
 * A 1986 command screen: a small header, one scrollback, one input row. It is a normal built-in
 * (LP.builtin) with the chin pad kept; HOME is hold-to-leave while this view is open. The command
 * language itself lives in the frozen engine facade: LopdaTermRegistry, LopdaTermEngine,
 * LopdaTermCommandsBasic and LopdaTermCommandsFs. This file only draws the screen, handles the
 * keyboard and the pad, bounds what output may do, and hands the engine a read-only virtual
 * filesystem.
 *
 * M3 adds pwd, cd, ls, cat, stat, file and tree over existing Lo-PDA data (system, apps, saves,
 * notes, scripts, preferences) and a memory-only /tmp where redirection may write. Native data
 * stays read-only: there is no native write, no save edit and no app source. /tmp is cleared on
 * every enter, and command history lives in memory only.
 *
 * M4 adds the utility commands (head, tail, wc, grep, sort, uniq, find, diff, json, tee, date,
 * sleep, count, history, whoami, env, version, man) through term-commands-common/-text/-json/-util,
 * and makes HOME a hold-to-leave key while this view is open.
 *
 * M5 adds system, apps and saves. Saves are the only writable native data, and only through
 * LP.appSaves.write in `saves commit --yes`; the working copy lives in the session and is cleared
 * on every enter.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, tr=LP.tr;
var VIEW="v-terminal";
var MAX_LINES=5000, MAX_BYTES=1024*1024, MAX_DOM=1000, LINE_MAX=4096, HIST_MAX=200;
var ICON=[
  "................",
  "..000000000000..",
  "..033333333330..",
  "..031111111130..",
  "..031300000130..",
  "..031330000130..",
  "..031303000130..",
  "..031111111130..",
  "..033333333330..",
  "..000000000000..",
  "....00000000....",
  "....00000000....",
  "..000000000000..",
  "................",
  "................",
  "................"
];
var RAF=window.requestAnimationFrame || function(fn){ return setTimeout(fn,16); };
var CAF=window.cancelAnimationFrame || function(id){ clearTimeout(id); };
/* display only: the same class core.js strips, without its trim; the input and the history keep their text */
/* A regex the engine may not know: \p{...} and \u{...} need the u flag (Chrome 64+, Extended_Pictographic later). As a literal
   it is a syntax error there that kills the whole file, so it is built here and an older engine gets the rough fallback
   (decisions.md section 107). Modern engines get exactly the same regex as the literal. */
function reOr(src,flags,old,oldFlags){ try{ return new RegExp(src,flags); }catch(e){ return new RegExp(old,oldFlags); } }
var EMOJI=reOr("[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\u{FE0F}\\u{200D}\\u{20E3}]","gu","[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]|[\\u2600-\\u27BF\\uFE0F\\u200D\\u20E3]","g");
function stripEmoji(v){ return String(v).replace(EMOJI,""); }

var T={
  built:false, engine:null, registry:null, session:null, fs:null,
  busy:false, token:0, composing:false, nostoreShown:false,
  lines:[], bytes:0, queue:[], partial:"", dom:[], raf:0,
  hist:[], hpos:-1, draft:"", comp:null, compSeq:0
};

function el(id){ return document.getElementById(id); }
function coarse(){ return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); }
function make(tag,id,cls){ var n=document.createElement(tag); if(id) n.id=id; if(cls) n.className=cls; return n; }

/* ---------- the DOM: built once, from this file, with textContent only ---------- */
function buildAll(view){
  view.textContent="";

  var bar=make("div","term-bar","term-bar");
  var title=make("span","term-title","term-title");
  var state=make("span","term-state","term-state");
  state.setAttribute("aria-live","polite");
  var version=make("span","term-version","term-version");
  bar.appendChild(title); bar.appendChild(state); bar.appendChild(version);

  var out=make("div","term-out","term-out");
  out.setAttribute("role","log");
  out.setAttribute("aria-live","off");

  var form=make("form","term-form","term-row");
  form.setAttribute("autocomplete","off");
  var prompt=make("span","term-prompt","term-prompt");
  prompt.textContent="$";
  var input=make("input","term-input","term-input");
  input.type="text";
  input.setAttribute("autocapitalize","off");
  input.setAttribute("autocorrect","off");
  input.setAttribute("autocomplete","off");
  input.setAttribute("spellcheck","false");
  input.setAttribute("enterkeyhint","send");
  var stop=make("button","term-stop","term-key term-stop");
  stop.type="button"; stop.hidden=true; stop.disabled=true;
  var done=make("button","term-done","term-key term-done");
  done.type="button";
  form.appendChild(prompt); form.appendChild(input); form.appendChild(stop); form.appendChild(done);

  view.appendChild(bar); view.appendChild(out); view.appendChild(form);
}

function bind(){
  var form=el("term-form"), input=el("term-input"), stop=el("term-stop"), done=el("term-done");
  if(form) form.addEventListener("submit",function(e){
    e.preventDefault();
    if(T.composing) return;
    submitLine();
  });
  if(input){
    input.addEventListener("keydown",onKey);
    input.addEventListener("input",function(){
      /* editing a recalled line makes it the new draft: Up from here saves what is on screen */
      if(T.hpos!==-1){ T.hpos=-1; T.draft=input.value; }
      resetComp();
    });
    input.addEventListener("compositionstart",function(){ T.composing=true; });
    input.addEventListener("compositionend",function(){ T.composing=false; });
  }
  if(stop) stop.addEventListener("click",function(){ abortRun("user"); });
  if(done) done.addEventListener("click",function(){ if(input) input.blur(); });
}

function build(){
  if(T.built) return true;
  var view=el(VIEW);
  if(!view) return false;
  if(!el("term-out")) buildAll(view);
  bind();
  T.built=true;
  applyLang();
  return true;
}

/* ---------- words: the header and the input row, never the scrollback ---------- */
function applyLang(){
  if(!T.built) return;
  var title=el("term-title"), version=el("term-version"), out=el("term-out");
  var input=el("term-input"), stop=el("term-stop"), done=el("term-done"), state=el("term-state"), prompt=el("term-prompt");
  if(title) title.textContent=tr("term.title");
  if(version) version.textContent="v"+LP.RUNTIME_VERSION;
  if(out) out.setAttribute("aria-label",tr("term.title"));
  if(input){
    input.placeholder=tr("term.input.ph");
    input.setAttribute("aria-label",tr("term.input.label"));
  }
  if(stop) stop.textContent=tr("term.stop");
  if(done){
    done.textContent=tr("term.input.done");
    done.setAttribute("aria-label",tr("term.input.done"));
  }
  if(prompt) prompt.textContent="$";
  if(state) state.textContent=T.busy ? tr("term.busy") : "";
}

/* ---------- the output model, and the DOM rows that follow it ---------- */
function schedule(){
  if(T.raf) return;
  T.raf=RAF(flush);
}
function flushNow(){
  if(T.raf){ CAF(T.raf); T.raf=0; }
  flush();
}
function flush(){
  T.raf=0;
  var out=el("term-out");
  if(!out || !T.queue.length) return;
  var stick=out.scrollHeight-out.scrollTop-out.clientHeight<=24;
  var oldTop=out.scrollTop;
  var batch=T.queue;
  T.queue=[];
  /* the DOM only ever needs the newest rows: a burst cannot build a page-sized tree */
  var room=MAX_DOM-T.dom.length;
  if(room<1) room=MAX_DOM;
  if(batch.length>room) batch=batch.slice(batch.length-room);
  var frag=document.createDocumentFragment(), i;
  for(i=0;i<batch.length;i++){
    var row=document.createElement("div");
    row.className="term-line";
    row.textContent=batch[i];
    frag.appendChild(row);
    T.dom.push(row);
  }
  var removed=0;
  if(T.dom.length>MAX_DOM){
    var drop=T.dom.length-MAX_DOM;
    for(i=0;i<drop;i++){
      var r=T.dom[i];
      removed+=r.offsetHeight || 0;
      if(r.parentNode) r.parentNode.removeChild(r);
    }
    T.dom.splice(0,drop);
  }
  out.appendChild(frag);
  if(stick) out.scrollTop=out.scrollHeight;
  else if(removed) out.scrollTop=Math.max(0,oldTop-removed);
}
function trimModel(){
  if(T.lines.length<=MAX_LINES && T.bytes<=MAX_BYTES) return;
  var d=0;
  while(d<T.lines.length && (T.lines.length-d>MAX_LINES || T.bytes>MAX_BYTES)){
    T.bytes-=T.lines[d].length;
    d++;
  }
  if(!d) return;
  var start=T.lines.length-T.queue.length;   /* model index of the first line still queued for the DOM */
  T.lines.splice(0,d);
  /* only queued lines that were trimmed leave the queue; when the dropped lines were already rendered,
     start >= d and the newest pending output stays */
  var qd=Math.max(0,Math.min(T.queue.length,d-start));
  T.queue.splice(0,qd);
}
function addModel(line){
  line=stripEmoji(line);
  T.lines.push(line);
  T.bytes+=line.length;
  T.queue.push(line);
  trimModel();
  schedule();
}
function pushLine(line){
  var s=String(line==null ? "" : line);
  while(s.length>LINE_MAX){
    addModel(s.slice(0,LINE_MAX));
    s=s.slice(LINE_MAX);
  }
  addModel(s);
}
function flushPartial(){
  addModel(T.partial);
  T.partial="";
}
function feedText(text){
  var s=String(text==null ? "" : text);
  if(!s) return;
  var parts=s.split("\n");
  for(var i=0;i<parts.length;i++){
    if(i>0) flushPartial();
    if(parts[i]) T.partial+=parts[i];
    while(T.partial.length>=LINE_MAX){
      addModel(T.partial.slice(0,LINE_MAX));
      T.partial=T.partial.slice(LINE_MAX);
    }
  }
}
function feedLines(lines){
  if(!lines || !lines.length) return;
  if(T.partial) flushPartial();
  for(var i=0;i<lines.length;i++) pushLine(lines[i]);
}
function feedJson(value){
  var s;
  try{ s=JSON.stringify(value,null,2); }catch(e){ s=String(value); }
  if(s===undefined) s="null";
  feedText(s+"\n");
}
function clearOut(){
  T.lines=[]; T.bytes=0; T.queue=[]; T.partial="";
  if(T.raf){ CAF(T.raf); T.raf=0; }
  var out=el("term-out");
  if(out) out.textContent="";
  T.dom=[];
}

/* ---------- writers: chunks become lines; a late chunk after leave is dropped ---------- */
function writer(token){
  return {
    write:function(chunk){
      if(token!==T.token || !chunk) return Promise.resolve();
      if(chunk.kind==="text") feedText(chunk.text);
      else if(chunk.kind==="lines") feedLines(chunk.lines);
      else if(chunk.kind==="json") feedJson(chunk.value);
      return Promise.resolve();
    },
    close:function(){ return Promise.resolve(); }
  };
}

/* ---------- running one line ---------- */
function remember(line){
  T.hist.push(line);
  if(T.hist.length>HIST_MAX) T.hist.shift();
}
function setBusy(on){
  T.busy=!!on;
  var stop=el("term-stop"), state=el("term-state"), out=el("term-out");
  if(stop){ stop.hidden=!on; stop.disabled=!on; }
  if(state) state.textContent=on ? tr("term.busy") : "";
  if(out) out.setAttribute("aria-busy",on ? "true" : "false");
}
function finishRun(){
  if(T.partial){ addModel(T.partial); T.partial=""; }
  flushNow();
  setBusy(false);
}
function runLine(line){
  if(T.busy) return;
  if(!T.engine){
    feedText(tr("term.err.failed",{name:"terminal", message:"engine"})+"\n");
    flushNow();
    return;
  }
  var text=String(line==null ? "" : line);
  var trimmed=text.replace(/^\s+|\s+$/g,"");
  if(trimmed) remember(trimmed);
  pushLine("$ "+text);
  setBusy(true);
  var token=++T.token;
  var io={out:writer(token), err:writer(token), clear:clearOut};
  var pending;
  try{ pending=T.engine.run(text,io); }
  catch(e){
    feedText(String(e && e.message || e)+"\n");
    pending=Promise.resolve({code:1,aborted:false});
  }
  Promise.resolve(pending).then(function(){
    if(token!==T.token) return;
    finishRun();
  },function(e){
    if(token!==T.token) return;
    feedText(String(e && e.message || e)+"\n");
    finishRun();
  });
}
function submitLine(){
  if(T.busy) return;
  resetComp();
  var input=el("term-input");
  if(!input) return;
  var line=input.value;
  input.value="";
  T.hpos=-1; T.draft="";
  /* a Bluetooth keyboard on a phone must keep the prompt: only the software keyboard's blur is wanted */
  if(coarse() && document.documentElement.classList.contains("kb")) input.blur(); else input.focus();
  runLine(line);
}
function abortRun(why){
  if(!T.busy || !T.engine) return;
  try{ T.engine.abort(why || "user"); }catch(e){}
}

/* ---------- history and the caret ---------- */
function caretEnd(){
  var input=el("term-input");
  if(!input) return;
  try{ input.setSelectionRange(input.value.length,input.value.length); }catch(e){}
}
function histPrev(){
  resetComp();
  if(!T.hist.length) return;
  if(T.hpos===-1){
    T.draft=el("term-input") ? el("term-input").value : "";
    T.hpos=T.hist.length-1;
  }else if(T.hpos>0){
    T.hpos--;
  }else return;
  var input=el("term-input");
  if(input) input.value=T.hist[T.hpos];
  caretEnd();
}
function histNext(){
  resetComp();
  if(T.hpos===-1) return;
  var input=el("term-input");
  if(!input) return;
  if(T.hpos<T.hist.length-1){
    T.hpos++;
    input.value=T.hist[T.hpos];
  }else{
    T.hpos=-1;
    input.value=T.draft;
    T.draft="";
  }
  caretEnd();
}
function moveCaret(d){
  var input=el("term-input");
  if(!input || document.activeElement!==input) return;
  resetComp();
  var p=input.selectionStart;
  if(typeof p!=="number") p=input.value.length;
  p=Math.max(0,Math.min(input.value.length,p+d));
  try{ input.setSelectionRange(p,p); }catch(e){}
}

/* ---------- Tab completion: hardware keyboards only, one word at a time ---------- */
function resetComp(){
  T.comp=null;
  T.compSeq++;
}
function insideQuote(text){
  var q="", esc=false, i, c;
  for(i=0;i<text.length;i++){
    c=text.charAt(i);
    if(q==="'"){ if(c==="'") q=""; continue; }
    if(esc){ esc=false; continue; }
    if(c==="\\"){ esc=true; continue; }
    if(c==="'"){ if(!q) q="'"; continue; }
    if(c==='"'){ if(q==='"') q=""; else if(!q) q='"'; }
  }
  return q!=="";
}
function wordBefore(value, pos){
  var i=pos;
  while(i>0 && !/\s/.test(value.charAt(i-1))) i--;
  return {start:i, text:value.slice(i,pos)};
}
function commandCandidates(prefix){
  if(!T.registry || typeof T.registry.names!=="function") return [];
  var names=T.registry.names(), out=[], i;
  for(i=0;i<names.length;i++){
    if(String(names[i]).indexOf(prefix)===0) out.push(String(names[i]));
  }
  out.sort();
  return out;
}
function pathCandidates(word){
  if(!T.fs || typeof T.fs.resolve!=="function" || typeof T.fs.stat!=="function" || typeof T.fs.list!=="function")
    return Promise.resolve([]);
  var slash=word.lastIndexOf("/"), dirPart, base;
  if(slash<0){ dirPart="."; base=word; }
  else if(slash===0){ dirPart="/"; base=word.slice(1); }
  else { dirPart=word.slice(0,slash); base=word.slice(slash+1); }
  var r;
  try{ r=T.fs.resolve((T.session && T.session.cwd) || "/", dirPart); }
  catch(e){ return Promise.resolve([]); }
  if(!r || r.ok!==true || !r.path) return Promise.resolve([]);
  var prefix=slash<0 ? "" : word.slice(0,slash+1);
  return Promise.resolve().then(function(){ return T.fs.stat(r.path); }).then(function(entry){
    if(!entry || entry.type!=="dir") return [];
    return Promise.resolve().then(function(){ return T.fs.list(r.path); });
  }).then(function(entries){
    var out=[], i, entry, name;
    entries=entries || [];
    for(i=0;i<entries.length;i++){
      entry=entries[i];
      name=entry && entry.name!=null ? String(entry.name) : String(entry==null ? "" : entry);
      if(!name || name.indexOf(base)!==0) continue;
      out.push(prefix+name+(entry && entry.type==="dir" ? "/" : ""));
    }
    out.sort();
    return out;
  }, function(){ return []; });
}
function applyComp(input, comp, candidate){
  var value=comp.base+candidate+comp.suffix;
  var caret=comp.base.length+candidate.length;
  input.value=value;
  try{ input.setSelectionRange(caret,caret); }catch(e){}
  comp.expected=value;
  comp.caret=caret;
}
function startComp(input, value, pos, start, items, candidate){
  var comp={base:value.slice(0,start), suffix:value.slice(pos), items:items, index:0,
    expected:value, caret:pos};
  T.comp=comp;
  applyComp(input, comp, candidate);
}
function completeInput(){
  var input=el("term-input");
  if(!input || document.activeElement!==input) return;
  var value=input.value;
  var pos=input.selectionStart;
  if(typeof pos!=="number") pos=value.length;
  if(pos<0) pos=0;
  if(pos>value.length) pos=value.length;
  /* an empty or whitespace-only prompt has no word to complete */
  if(!/\S/.test(value)) return;
  var comp=T.comp;
  /* repeated Tab on the line the last completion left cycles a real list; a single item falls
     through so a unique directory can be entered and then listed by the next Tab */
  if(comp && value===comp.expected && pos===comp.caret && comp.items.length>1){
    comp.index=(comp.index+1)%comp.items.length;
    applyComp(input, comp, comp.items[comp.index]);
    return;
  }
  T.comp=null;
  var seq=++T.compSeq;
  var w=wordBefore(value, pos), word=w.text;
  if(word.charAt(0)==="-") return;
  if(word.indexOf('"')>=0 || word.indexOf("'")>=0) return;
  if(insideQuote(value.slice(0,pos))) return;
  if(!/\S/.test(value.slice(0, w.start))){
    var items=commandCandidates(word);
    if(!items.length) return;
    startComp(input, value, pos, w.start, items, items[0]);
    return;
  }
  pathCandidates(word).then(function(items){
    if(seq!==T.compSeq || !items.length) return;
    if(input.value!==value) return;
    var at=input.selectionStart;
    if(typeof at!=="number") at=input.value.length;
    if(at!==pos) return;
    startComp(input, value, pos, w.start, items, items[0]);
  });
}

/* ---------- the keyboard inside the input ---------- */
function onKey(e){
  if(e.isComposing || e.keyCode===229) return;
  if(e.key==="Tab"){ e.preventDefault(); completeInput(); return; }
  resetComp();
  if(e.key==="Enter"){ e.preventDefault(); submitLine(); return; }
  if(e.key==="ArrowUp"){ e.preventDefault(); histPrev(); return; }
  if(e.key==="ArrowDown"){ e.preventDefault(); histNext(); return; }
  if(T.busy && (e.key==="Escape" || (e.ctrlKey && (e.key==="c" || e.key==="C")))){
    e.preventDefault();
    abortRun("user");
  }
}

/* ---------- the chin pad ---------- */
function pad(b,down){
  var view=el(VIEW);
  if(!view || view.hidden) return false;
  if(!down) return true;
  var input=el("term-input");
  if(b==="a"){
    if(!T.busy){
      if(input && document.activeElement!==input) input.focus();
      submitLine();
    }
    return true;
  }
  if(b==="b"){
    if(T.busy) abortRun("pad");
    else if(input){ input.value=""; T.hpos=-1; T.draft=""; resetComp(); }
    return true;
  }
  if(b==="start"){
    if(!T.busy) runLine("help");
    return true;
  }
  if(b==="up"){ histPrev(); return true; }
  if(b==="down"){ histNext(); return true; }
  if(b==="left"){ moveCaret(-1); return true; }
  if(b==="right"){ moveCaret(1); return true; }
  return true;
}
LP.padRoute("terminal",pad);

/* The owner's close guard: while this view is the visible one, HOME is held, not tapped, so a
   session and its /tmp are never lost by a brushed thumb. The hint is the same hold the language
   courses use; every other view still leaves on one tap. */
if(typeof LP.addLeaveGuard==="function") LP.addLeaveGuard(function(key){
  if(key!=="home") return null;
  var v=el(VIEW);
  return v && !v.hidden ? tr("term.hold.leave") : null;
});

/* ---------- the session and the built-in's life ---------- */
function ensureEngine(){
  if(T.engine) return;
  T.registry=window.LopdaTermRegistry.create();
  window.LopdaTermCommandsBasic.register(T.registry,{tr:LP.tr});
  /* the read-only VFS: a projection of the handheld's own data, plus memory-only /tmp. A missing
     module or a provider failure must never stop the shell from starting: fs stays null and the
     filesystem commands say so cleanly. */
  T.fs=null;
  try{
    if(window.LopdaTermProviders && window.LopdaTermVFS)
      T.fs=window.LopdaTermVFS.create({providers:window.LopdaTermProviders.create({LP:LP,S:LP.S,db:LP.S.db})});
  }catch(e){ T.fs=null; }
  if(window.LopdaTermCommandsFs) window.LopdaTermCommandsFs.register(T.registry,{tr:LP.tr});
  /* M4 utilities: they share term-commands-common.js and each guards itself when that file is absent,
     so an older cached shell still starts the terminal with the commands it has. */
  if(window.LopdaTermCommandsText) window.LopdaTermCommandsText.register(T.registry,{tr:LP.tr});
  if(window.LopdaTermCommandsJson) window.LopdaTermCommandsJson.register(T.registry,{tr:LP.tr});
  if(window.LopdaTermCommandsUtil) window.LopdaTermCommandsUtil.register(T.registry,{tr:LP.tr});
  /* M5: native system/app information and the save editor. They share term-commands-common.js and
     guard themselves when it is absent, like the utilities. */
  if(window.LopdaTermCommandsSystem) window.LopdaTermCommandsSystem.register(T.registry,{tr:LP.tr, LP:LP});
  if(window.LopdaTermCommandsSaves) window.LopdaTermCommandsSaves.register(T.registry,{tr:LP.tr, LP:LP});
  /* M9: the scripting commands (source, test, true, false) and the app cheats */
  if(window.LopdaTermCommandsShell) window.LopdaTermCommandsShell.register(T.registry,{tr:LP.tr});
  if(window.LopdaTermCommandsCheat) window.LopdaTermCommandsCheat.register(T.registry,{tr:LP.tr, LP:LP});
  T.session={cwd:"/", env:{}, status:0, clear:clearOut, history:T.hist, lang:(LP.I18N&&LP.I18N.lang)||"en"};
  T.engine=window.LopdaTermEngine.create({registry:T.registry, session:T.session, fs:T.fs, sys:null, tr:LP.tr});
}
function welcome(){
  T.nostoreShown=false;
  pushLine(tr("term.welcome.title"));
  pushLine(tr("term.welcome.version",{v:LP.RUNTIME_VERSION}));
  pushLine("");
  pushLine(tr("term.welcome.hint"));
  if(!LP.S.db){
    pushLine("");
    pushLine(tr("term.nostore"));
    T.nostoreShown=true;
  }
}
function enter(){
  if(!build()) return;
  ensureEngine();
  T.token++;
  if(T.engine){ try{ T.engine.abort("enter"); }catch(e){} }
  setBusy(false);
  T.session.cwd="/";
  T.session.env={};
  T.session.status=0;
  T.session.clear=clearOut;
  T.session.lang=(LP.I18N&&LP.I18N.lang)||"en";
  delete T.session.savesEdit;
  if(T.fs && typeof T.fs.resetTmp==="function") T.fs.resetTmp();
  var input=el("term-input");
  if(input) input.value="";
  T.hpos=-1; T.draft=""; T.composing=false;
  resetComp();
  applyLang();
  clearOut();
  welcome();
  flushNow();
  LP.showPad(true);
}
function leave(){
  T.token++;
  T.composing=false;
  resetComp();
  if(T.engine){ try{ T.engine.abort("leave"); }catch(e){} }
  setBusy(false);
  if(T.built){
    var input=el("term-input");
    if(input) input.blur();
    if(T.raf){ CAF(T.raf); T.raf=0; }
  }
}
/* storage opened after the welcome said it was missing: say so, keep what the user already has */
function ready(){
  if(!T.built) return;
  var view=el(VIEW);
  if(!view || view.hidden || !T.nostoreShown) return;
  T.nostoreShown=false;
  pushLine(tr("term.storage.ready"));
  flushNow();
}
/* storage failed while the screen is open: say so once; the next welcome says it too */
function nostore(){
  if(!T.built || T.nostoreShown) return;
  var view=el(VIEW);
  if(!view || view.hidden) return;
  T.nostoreShown=true;
  pushLine(tr("term.nostore"));
  flushNow();
}
function open(){
  LP.show("terminal");
  LP.showPad(true);
}

LP.builtin({id:"terminal", label:"app.terminal", icon:function(){ return ICON; }, view:"terminal", keepPad:true,
  dev:true,   /* experimental: on the home screen only in developer mode (decisions.md section 106) */
  open:open,
  enter:enter,
  leave:leave,
  ready:ready,
  nostore:nostore,
  lang:function(){ if(T.built) applyLang(); }});
})();
