/*
 * Lo-PDA built-in: the four-track tape machine (四轨机 / Tape4), step 1b-2: 64 patterns, the drums, bass,
 * chords, melody, song and mixer screens, the tape colour, and one player for a looped pattern or a whole song.
 * docs/design/studio.md sections 11, 12 and 12.14. One project at a time: its song is a LopdaSong document in
 * data/users/local/studio/items/<id>,
 * the current id and the little state around it in data/users/local/studio {current, toured, hushTip}. The format
 * stays v 1: the editing pattern, screen and selections live in memory only. A bad or too-new tape is never written
 * over.
 *
 * The screen: a top bar (play/stop, BPM, − and +, ?, ≡), the navigation row (the pattern letter and five screen tabs),
 * then that screen. Drums keeps 1a's four drum tabs and 4x4 grid. Bass and melody share the same 16 cells with the
 * pitch name in the cell and eight pitch keys below. Chords are two cells (the two halves of the bar) and six keys.
 * Song is the chain in fours (one row is a four-bar phrase) and add; a slot's letter is picked in the sheet that
 * opens on its second tap. On the song screen ▸ starts at the selected slot (the slot sheet's first row does the
 * same), so one bar can be heard without playing the whole tape from the top. A dot on a tab or a pattern letter means
 * that track or pattern has notes. On = ink; the step being heard is mid (empty) or dark (lit).
 *
 * The player: one scheduler over LopdaSong.chainEvents(), 0.1 s ahead every 25 ms into LP.SND.app through
 * LopdaStudioSynth. On a drum/note/chord screen it loops the edit pattern; on the song screen it plays the chain one
 * bar at a time. A pattern picked while a pattern is playing waits for the next bar boundary (the letter blinks for two
 * beats); the grid shows no playhead until the ears get there. A chain edit during song playback never touches the bar
 * being heard: its next-slot index is mapped like an array index, and the bar after it starts from that slot in the
 * edited chain at the boundary. A BPM change is re-anchored at the tick being heard, a rebuilt AudioContext carries on,
 * HOME or a hidden page stops. Changes save a second later, and at once on leave or pause.
 *
 * No UI click sounds anywhere here: the only sounds are the instruments. The play glyph is drawn in CSS. Keys (the
 * chin pad is hidden): arrows move the focus box, X = A taps that cell, Enter = START plays and stops, Shift = SELECT
 * picks the next drum (drums only), Z = B closes the tour, a sheet or a question. Every screen and sheet has an
 * on-screen way back. The tour framework is 1a's; 12.10 gives the note, chord and song screens their own step lists.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var LP=window.LP, $=LP.$, S=LP.S, tr=LP.tr, SONGS=window.LopdaSong, SYNTH=window.LopdaStudioSynth;
var own=LP.own, toast=LP.toast, show=LP.show, showPad=LP.showPad;

var BASE="data/users/local/studio", LOOKAHEAD=0.1, LOOP_MS=25, SAVE_MS=1000;
/* the synth's own tracks peak well below PAD.music's songs (the demo beat measured at 0.53-0.62 of the tune by rms),
   and the soft ceiling leaves room to push the whole mix up without clipping. 1.35 is about +2.6 dB: a tape now sits
   next to the runtime's music instead of under it, and the densest songs stop at the ceiling. */
var OUTPUT_GAIN=1.35;
/* 12.24: a live tap arrives one touch-to-handler delay after the finger, on top of the device's output latency */
var REC_TAP_LAG=0.02;
/* how long REC is held before it clears the track (12.24.1): long enough that a nervous tap never clears */
var REC_HOLD_MS=700;
/* the mixer's four instrument rows (12.14); the voice row joins them in step 2, when it can sound */
var MIX_TRACKS=["drums","bass","chords","melody"];
var TAPE=window.LopdaStudioTape, WAV=window.LopdaWav, MIDI=window.LopdaMidi, ZIP=window.LopdaZip;
var EDIT=window.LopdaStudioEdit, H=window.LopdaStudioHarness;
var SCORE_PAGES=window.LopdaScorePages, FINDER=window.LopdaFinder;

var T={
  song:null, id:"", meta:null,
  refs:null, loading:null, loaded:false, metaOk:false,
  dirty:false, saveTimer:0,
  /* the editor: which screen, which pattern, the focus box and the per-track selections (memory only) */
  drum:"kick", focus:0, kb:false, screen:"drums", pat:0, slot:0,
  noteSel:{bass:-1,melody:-1}, noteDeg:{bass:0,melody:0}, oct:{bass:0,melody:0}, chordSel:-1, chordDeg:0,
  sheet:"", copyTo:-1, built:false, exporting:false, wavJob:null, awake:false,
  /* 12.15: undo/redo (memory), persistent versions and the project library */
  history:[], redo:[], snap:null, historySilent:false,
  versions:[], versionsOk:false, versionsLoad:null, versionsFail:false, versionPick:0, projects:null, projectsLoading:false,
  projectFolder:"", templatePick:"", deletePick:"", importData:null, guidePage:0,
  /* 12.16: the assistant's one request and the preview waiting for 采用 */
  aiBusy:false, aiJob:null, aiPreview:null, tapeGen:0, aiNote:"", aiTrouble:null, scoreText:"", scoreNote:"", scorePages:[], scorePagePick:-1,
  aiCard:"", aiStage:"", aiSig:null, aiMark:false, aiT0:0, aiLast:0, aiTick:0,
  /* the player: one chain clock, chainPat is what is scheduled, playPat is what the ears hear */
  playing:false, mode:"", playPat:0, chainPat:0, pendingPat:-1, queued:-1, boundaryGlobal:0,
  loop:0, ctx:null, synth:null, tape:null,
  startAt:0, lastTick:0, heard:0, painted:null, navKey:"",
  /* 12.24: live recording. rec is "off" | "count" (the one-bar count-in) | "on"; recStartTick is the global tick
     writing begins at; metroNext is the next metronome beat still to be scheduled */
  rec:"off", recDown:null, recHold:0, recHeld:false, recStartTick:0, recBeat:-1, recLit:false, metroNext:0,
  repeats:[], tour:null,
  /* song mode's bar state (12.12): the bar being heard is frozen; a chain edit only moves where it sits in the
     edited chain, and the next bar is re-anchored from nextSlot at the boundary (h* = heard, ahead = scheduled) */
  hSlot:-1, hPat:-1, hStart:0, hTicks:0, nSlot:0, ahead:null
};
var scorePageEpoch=0, renderedSheet="";

function visible(){ return !$("v-studio").hidden; }
function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function patLabel(i){ return SONGS.patName(T.song,i); }
function clipName(s,n){ return Array.from(String(s==null?"":s)).slice(0,n).join(""); }
function noteTrack(){ return T.screen==="bass"||T.screen==="melody" ? T.screen : ""; }
function screenName(s){ return tr("studio.screen."+s); }

/* ---------- storage ---------- */
function refs(){
  if(!S.db) return null;
  if(!T.refs){
    var base=S.db.doc(BASE);
    T.refs={set:base, items:base.collection("items"), versions:base.collection("versions")};
  }
  return T.refs;
}
function saveMeta(){
  var r=refs();
  /* nothing has been read, or the read failed: writing here could erase the real meta */
  if(!r || !T.meta || !T.metaOk) return;
  /* started here and now: a HOME straight after a change still lands it (a deferred write can lose the race with the page) */
  r.set.set(T.meta).then(null,function(e){ toast(LP.saveFail(e)); });
}
function writeItem(data){
  var r=refs();
  if(!r || !T.id || !T.metaOk) return;
  r.items.doc(T.id).set(data).then(null,function(e){
    T.dirty=true;
    toast(LP.saveFail(e));
  });
}
function writeProject(id,song){
  var r=refs();
  if(!r || !id || !T.metaOk || !song) return Promise.resolve(false);
  var data=JSON.parse(JSON.stringify(song));
  data.updated=Date.now();
  song.updated=data.updated;
  return r.items.doc(id).set(data).then(function(){ return true; },function(e){
    toast(LP.saveFail(e));
    return false;
  });
}
function flush(){
  if(T.saveTimer){ clearTimeout(T.saveTimer); T.saveTimer=0; }
  if(!T.dirty || !T.song) return;
  var r=refs();
  if(!r || !T.metaOk) return;
  T.dirty=false;
  var data=JSON.parse(JSON.stringify(T.song));
  data.updated=Date.now();
  T.song.updated=data.updated;
  writeItem(data);
}
function touch(){
  /* a template copy stops being a demo copy the moment it is edited; the tag keeps it in 示例副本 */
  if(T.song && T.song.template){ delete T.song.template; }
  if(!T.historySilent) pushHistory();
  T.dirty=true;
  if(T.saveTimer) clearTimeout(T.saveTimer);
  T.saveTimer=setTimeout(flush,SAVE_MS);
}
/* ---------- undo, redo and versions (12.15) ----------
   Every touch() compares the song with the last snapshot; the first difference puts the snapshot before the edit on
   the undo stack. The stacks live in memory, are capped, and start again whenever a project is loaded. */
function snapSong(){ return T.song ? JSON.stringify(T.song) : null; }
function resetHistory(){
  T.history=[]; T.redo=[]; T.snap=snapSong(); T.historySilent=false;
}
function pushHistory(){
  if(!T.song) return;
  var cur=snapSong();
  if(T.snap===null){ T.snap=cur; return; }
  if(cur===T.snap) return;
  T.history.push(T.snap);
  if(T.history.length>30) T.history.shift();
  T.redo=[];
  T.snap=cur;
}
/* a restored or undone song may be shorter than the cursors: keep screen state inside it */
function clampCursors(){
  if(!T.song) return;
  if(!T.song.patterns || !T.song.patterns[T.pat]) T.pat=0;
  var n=T.song.song && T.song.song.length ? T.song.song.length : 1;
  if(!(T.slot>=0)) T.slot=0;
  if(T.slot>n-1) T.slot=n-1;
  var pat=T.song.patterns && T.song.patterns[T.pat];
  var last=pat && pat.len>0 ? pat.len-1 : SONGS.STEPS-1;
  if(T.noteSel){
    if(T.noteSel.bass>last) T.noteSel.bass=last;
    if(T.noteSel.melody>last) T.noteSel.melody=last;
  }
  if(T.chordSel>1) T.chordSel=1;
  if(T.focus<0) T.focus=0;
  if(T.focus>(T.screen==="song"?n-1:last)) T.focus=T.screen==="song"?n-1:last;
}
function keepSong(song,snap){
  T.song=song;
  T.projectFolder=folderOf(song);
  T.snap=snap!==undefined?snap:snapSong();
  T.dirty=true;
  clampCursors();
  T.painted=null;
}
function undo(){
  if(T.rec!=="off") stopRecording();
  if(!T.history.length || !T.song) return;
  if(T.playing) stopPlay();
  var cur=snapSong(), prev=T.history.pop();
  T.redo.push(cur);
  if(T.redo.length>30) T.redo.shift();
  T.historySilent=true;
  keepSong(JSON.parse(prev),prev);
  touch();
  T.historySilent=false;
  renderAll();
  toast(tr("studio.undo.done"));
}
function redo(){
  if(T.rec!=="off") stopRecording();
  if(!T.redo.length || !T.song) return;
  if(T.playing) stopPlay();
  var cur=snapSong(), next=T.redo.pop();
  T.history.push(cur);
  if(T.history.length>30) T.history.shift();
  T.historySilent=true;
  keepSong(JSON.parse(next),next);
  touch();
  T.historySilent=false;
  renderAll();
  toast(tr("studio.redo.done"));
}
/* a version is a whole song, stored outside the undo stack; restoring one keeps the current song undoable */
function restoreSong(song){
  if(!T.loaded || !T.song || !song) return;
  if(T.playing) stopPlay();
  T.historySilent=true;
  pushHistory();
  keepSong(song);
  touch();
  T.historySilent=false;
  renderAll();
  flush();
}
/* a tape for the handheld to play, saved under a new id (and pointed at) unless storage is off */
function freshSong(tell){
  T.id=LP.uid();
  setSong(SONGS.newSong(Date.now()));
  T.versions=[]; T.versionsOk=true;
  T.dirty=false;
  if(!T.meta) T.meta={toured:{},hushTip:false};
  T.meta.current=T.id;
  saveMeta();
  if(refs()){
    var data=JSON.parse(JSON.stringify(T.song));
    data.updated=Date.now();
    T.song.updated=data.updated;
    writeItem(data);
  }
  if(tell) toast(tr("studio.bad"));
}
function ensureLocal(){
  if(T.song) return;
  T.id=LP.uid();
  setSong(SONGS.newSong(Date.now()));
  T.versions=[]; T.versionsOk=true;
  if(!T.meta) T.meta={toured:{},hushTip:false};
  T.meta.current=T.id;
}
/* reads the one current tape through validate; a broken or too-new one is left alone.
   Once per session: open() must never replace a song that is already loaded. */
function loadStore(){
  if(T.loaded) return Promise.resolve();
  var r=refs();
  if(!r){ ensureLocal(); return Promise.resolve(); }
  if(T.loading) return T.loading;
  T.loading=r.set.get().then(function(sn){
    var m=sn.exists ? own(sn.data()) : null;
    T.meta=(m && typeof m==="object" && !Array.isArray(m)) ? m : {};
    T.metaOk=true;                 /* read OK (or showed none): meta can be written from here */
    if(!T.meta.toured || typeof T.meta.toured!=="object" || Array.isArray(T.meta.toured)) T.meta.toured={};
    T.meta.hushTip=T.meta.hushTip===true;
    T.meta.deep=T.meta.deep===true;   /* 12.20.5: the deep screens, off unless this device turned them on */
    if(!Array.isArray(T.meta.folders)) T.meta.folders=[];
    else {
      var rawFolders=T.meta.folders, cleanFolders=[], fi;
      T.meta.folders=cleanFolders;
      for(fi=0;fi<rawFolders.length;fi++){
        var fn=rawFolders[fi];
        if(typeof fn!=="string") continue;
        fn=clipName(fn.trim(),SONGS.NAME_MAX);
        if(!fn || reservedFolder(fn) || cleanFolders.indexOf(fn)>=0) continue;
        cleanFolders.push(fn);
      }
    }
    var cur=typeof T.meta.current==="string" ? T.meta.current : "";
    if(!cur){
      /* a song made before storage was ready is the one to keep */
      if(T.song && T.id){ T.meta.current=T.id; saveMeta(); T.dirty=true; flush(); }
      else freshSong(false);
      return;
    }
    return r.items.doc(cur).get().then(function(doc){
      var got=doc.exists ? SONGS.validate(own(doc.data())) : null;
      if(got && got.song){
        setSong(got.song); T.id=cur; T.dirty=false;
        T.versions=[]; T.versionsOk=false;
        loadVersions(cur);
      } else freshSong(true);
    });
  }).then(function(){
    T.loading=null;
    T.loaded=true;
    if(visible()) renderAll();
  },function(e){
    T.loading=null;
    T.loaded=true;
    T.metaOk=false;                /* a failed read: keep a local tape, but never write over anything */
    ensureLocal();
    toast(tr("common.readfail",{msg:String((e&&e.code)||(e&&e.message)||e).slice(0,120)}));
    if(visible()) renderAll();
  });
  return T.loading;
}

/* ---------- versions (12.15) ----------
   A version is a full song in data/users/local/studio/versions/<project id>, newest first, ten at most. The undo stack
   in memory is for the last few taps; versions survive a reload and are what an AI edit stores before it lands. */
function loadVersions(id){
  T.versions=[]; T.versionsOk=false; T.versionsFail=false;
  var r=refs();
  if(!r || !id){ T.versionsOk=true; T.versionsLoad=null; return Promise.resolve(); }
  return (T.versionsLoad=r.versions.doc(id).get().then(function(sn){
    if(T.id!==id) return;
    var data=sn.exists ? own(sn.data()) : null, list=data && Array.isArray(data.versions) ? data.versions : [], i, got, v;
    for(i=0;i<list.length && T.versions.length<10;i++){
      v=list[i];
      if(!v || typeof v.at!=="number" || !isFinite(v.at)) continue;
      got=SONGS.validate(v.song);
      if(got.song) T.versions.push({at:v.at,name:typeof v.name==="string"?v.name.slice(0,40):"",song:got.song});
    }
    T.versionsOk=true;
    if(T.sheet==="versions") renderSheet();
  },function(){
    if(T.id!==id) return;
    T.versions=[]; T.versionsOk=false; T.versionsFail=true;
    if(T.sheet==="versions") renderSheet();
  }));
}
function writeVersions(){
  var r=refs();
  if(!r || !T.id || !T.metaOk) return Promise.resolve(false);
  return r.versions.doc(T.id).set({v:1,versions:T.versions}).then(function(){ return true; },function(e){
    toast(LP.saveFail(e));
    return false;
  });
}
/* The stored list is written whole, so a save before the list has been read would replace up to ten versions with
   one (#448): the song is copied now, the write waits for the read, and a failed read saves nothing. */
function saveVersion(label){
  if(!T.loaded || !T.song || !T.id || !T.metaOk) return Promise.resolve(false);
  var id=T.id, entry={at:Date.now(),name:label||"",song:JSON.parse(JSON.stringify(T.song))};
  function put(){
    T.versions.unshift(entry);
    if(T.versions.length>10) T.versions.length=10;
    return writeVersions();
  }
  if(T.versionsOk) return put();
  return (T.versionsLoad||Promise.resolve()).then(function(){
    if(T.id!==id) return false;
    if(!T.versionsOk){ toast(tr("studio.version.unread")); return false; }
    return put();
  });
}

/* ---------- folders and the built-in demo folder (12.17) ---------- */
function templates(){
  return [
    /* only 夜色 ships (owner, 2026-11-18, decisions.md section 53): the pop, Saints and 茉莉花 tapes wait for a rewrite
       after Tape4 2.0. Their builders stay in studio-song.js; copies a player already made are their own tapes and stay. */
    {id:"night", label:"studio.demo.name", desc:"studio.demo.desc", make:SONGS.demoSong}
  ];
}
function templateById(id){
  var list=templates(), i;
  for(i=0;i<list.length;i++) if(list[i].id===id) return list[i];
  return null;
}
/* "demo" and "copies" are the two virtual folders (12.17, 12.18), never a user's: a tape that carries one of those names
   (an older rename, a workspace from elsewhere) lives in My tapes, where it can be seen and moved (#446) */
function reservedFolder(name){ return name==="demo" || name==="copies"; }
function folderOf(song){ return song && typeof song.folder==="string" && !reservedFolder(song.folder) ? song.folder : ""; }
function folderLabel(folder){
  if(folder==="demo") return tr("studio.folder.demo");
  if(folder==="copies") return tr("studio.folder.copies");
  if(!folder) return tr("studio.folder.mine");
  return folder;
}
function customFolders(){
  var list=T.meta && Array.isArray(T.meta.folders) ? T.meta.folders : [], out=[], i;
  for(i=0;i<list.length;i++) if(typeof list[i]==="string" && list[i]) out.push(list[i]);
  return out;
}
function demoCopies(){
  return (T.projects||[]).filter(function(p){ return !!(p.song && p.song.template); });
}
function folderRows(){
  var copies=demoCopies(), out=[{id:"demo",name:tr("studio.folder.demo"),count:templates().length,demo:true}], seen={}, i, p;
  out.push({id:"",name:tr("studio.folder.mine"),count:0});
  for(i=0;i<(T.projects||[]).length;i++){ p=T.projects[i]; if(!folderOf(p.song) && !p.song.template) out[1].count++; }
  if(copies.length) out.push({id:"copies",name:tr("studio.folder.copies"),count:copies.length});
  for(i=0;i<customFolders().length;i++){
    if(seen[customFolders()[i]]) continue;
    seen[customFolders()[i]]=1;
    out.push({id:customFolders()[i],name:customFolders()[i],count:0});
  }
  for(i=0;i<(T.projects||[]).length;i++){
    p=T.projects[i];
    if(p.song.template) continue;
    var f=folderOf(p.song);
    if(!f) continue;
    if(!seen[f]){ seen[f]=1; out.push({id:f,name:f,count:0}); }
    for(var j=0;j<out.length;j++) if(out[j].id===f) out[j].count++;
  }
  return out;
}

/* ---------- folders and the built-in demo folder (12.17) ----------
   Every tape is an item in the same collection the 1a build already used; the library only adds a list, a current
   pointer and the two edit actions. Opening a tape is the same reset as opening the program: drums, pattern A. */
function listProjects(){
  var r=refs();
  if(!r) return Promise.resolve([]);
  return r.items.get().then(function(res){
    var out=[], i, doc, got, id;
    for(i=0;i<res.docs.length;i++){
      doc=res.docs[i];
      id=doc.id;
      got=SONGS.validate(id===T.id && T.song ? T.song : doc.data());
      if(got.song) out.push({id:id,song:got.song});
    }
    out.sort(function(a,b){ return (b.song.updated||0)-(a.song.updated||0); });
    return out;
  });
}
function loadProjects(){
  if(!refs()){ T.projects=[]; T.projectsLoading=false; return Promise.resolve(); }
  T.projectsLoading=true;
  if(T.sheet==="projects"||T.sheet==="folder") renderSheet();
  return listProjects().then(function(list){
    T.projects=list; T.projectsLoading=false;
    if(T.sheet==="projects"||T.sheet==="folder") renderSheet();
  },function(){
    T.projects=[]; T.projectsLoading=false;
    if(T.sheet==="projects"||T.sheet==="folder") renderSheet();
  });
}
/* a tape picked from the library opens where its music is: a song (a chain of more than one slot) on the song
   screen, a one-pattern beat (a new tape) on the drums (owner, 2026-11-18, decisions.md section 53) */
function landingScreen(song){
  return song && Array.isArray(song.song) && song.song.length>1 ? "song" : "drums";
}
function installSong(song,id,versions){
  stopRepeatAll();
  if(T.playing) stopPlay();
  T.sheet="";
  screenTo(landingScreen(song));
  T.pat=0; T.focus=0; T.slot=0; T.kb=false;
  T.noteSel={bass:-1,melody:-1}; T.noteDeg={bass:0,melody:0}; T.oct={bass:0,melody:0}; T.chordSel=-1; T.chordDeg=0;
  setSong(song);
  T.id=id;
  T.projectFolder=folderOf(song);
  T.meta.current=id;
  T.versions=versions||[];
  T.versionsOk=true;
  T.dirty=false;
  saveMeta();
  renderAll();
  loadVersions(id);
}
function newProject(){
  var r=refs(), song, id;
  if(!r || !T.metaOk || !T.loaded) return;
  flush();
  song=SONGS.newSong(Date.now());
  song.folder=reservedFolder(T.projectFolder) ? "" : T.projectFolder;
  id=LP.uid();
  writeProject(id,song).then(function(ok){
    if(!ok) return;
    installSong(song,id,[]);
    toast(tr("studio.proj.new"));
  });
}
function openProject(id){
  var r=refs();
  if(!r || !T.loaded || !id) return;
  if(id===T.id){ T.sheet=""; renderSheet(); return; }
  flush();
  r.items.doc(id).get().then(function(doc){
    var got=doc.exists ? SONGS.validate(own(doc.data())) : null;
    if(!got || !got.song){ toast(tr("studio.bad")); return; }
    installSong(got.song,id,null);
    toast(tr("studio.proj.opened",{name:got.song.name||tr("studio.proj.unnamed")}));
  },function(e){
    toast(tr("common.readfail",{msg:String((e&&e.code)||(e&&e.message)||e).slice(0,120)}));
  });
}
function duplicateProject(){
  if(!T.loaded || !T.song || !T.metaOk) return;
  var song=JSON.parse(JSON.stringify(T.song)), id=LP.uid(), base=song.name||tr("studio.proj.unnamed");
  song.name=clipName(base+" "+tr("studio.proj.copy.suffix"),SONGS.NAME_MAX);
  writeProject(id,song).then(function(ok){
    if(!ok) return;
    installSong(song,id,[]);
    toast(tr("studio.proj.copied"));
  });
}
function openFolder(folder){
  T.projectFolder=folder||"";
  openSheet("folder");
}
function useTemplate(){
  var t=templateById(T.templatePick), song, id;
  if(!t || !T.loaded || !T.metaOk) return;
  song=t.make(Date.now());
  song.name=tr(t.label);
  song.template=t.id;
  song.folder=reservedFolder(T.projectFolder) ? "" : T.projectFolder;
  id=LP.uid();
  writeProject(id,song).then(function(ok){
    if(!ok) return;
    T.templatePick="";
    installSong(song,id,[]);
    toast(tr("studio.template.added",{name:song.name}));
  });
}
function addFolder(name){
  name=clipName(String(name||"").trim(),SONGS.NAME_MAX);
  if(!T.metaOk || !T.meta || !name || reservedFolder(name)) return false;
  T.meta.folders=T.meta.folders||[];
  if(T.meta.folders.indexOf(name)>=0) return false;
  T.meta.folders.push(name);
  saveMeta();
  T.projectFolder=name;
  return true;
}
function renameFolderTo(name){
  var old=T.projectFolder, next=clipName(String(name||"").trim(),SONGS.NAME_MAX), i, writes=[];
  if(!T.metaOk || !T.meta || !old || reservedFolder(old) || !next || reservedFolder(next) || next===old) return false;
  T.meta.folders=T.meta.folders||[];
  if(T.meta.folders.indexOf(next)>=0) return false;
  for(i=0;i<T.meta.folders.length;i++) if(T.meta.folders[i]===old) T.meta.folders[i]=next;
  if(T.meta.folders.indexOf(old)<0) T.meta.folders.push(next);
  saveMeta();
  for(i=0;i<(T.projects||[]).length;i++){
    if(folderOf(T.projects[i].song)===old){
      T.projects[i].song.folder=next;
      writes.push(writeProject(T.projects[i].id,T.projects[i].song));
    }
  }
  if(T.song && folderOf(T.song)===old) T.song.folder=next;
  T.projectFolder=next;
  Promise.all(writes).then(function(){ loadProjects(); openSheet("folder"); });
  return true;
}
function deleteFolder(){
  var old=T.projectFolder, i, writes=[];
  if(!T.metaOk || !T.meta || !old || reservedFolder(old)) return;
  T.meta.folders=(T.meta.folders||[]).filter(function(x){ return x!==old; });
  saveMeta();
  for(i=0;i<(T.projects||[]).length;i++){
    if(folderOf(T.projects[i].song)===old){
      T.projects[i].song.folder="";
      writes.push(writeProject(T.projects[i].id,T.projects[i].song));
    }
  }
  if(T.song && folderOf(T.song)===old) T.song.folder="";
  T.projectFolder="";
  Promise.all(writes).then(function(){ loadProjects(); openSheet("projects"); });
}
function adoptQuiet(song,id){
  stopRepeatAll();
  if(T.playing) stopPlay();
  setSong(song);
  T.id=id;
  T.projectFolder=folderOf(song);
  T.meta.current=id;
  T.versions=[]; T.versionsOk=true;
  T.dirty=false;
  saveMeta();
  loadVersions(id);
}
/* Delete one or several tapes from the library and stay in the library. If the current tape goes, another one is
   adopted silently so closing the library lands on a working music screen (12.18). */
function deleteProjects(ids){
  var r=refs(), set={}, i, jobs=[], currentDeleted=false, currentId=T.id, viewFolder=T.projectFolder;
  if(!r || !T.metaOk || !ids || !ids.length) return Promise.resolve(false);
  for(i=0;i<ids.length;i++) set[ids[i]]=1;
  currentDeleted=!!set[currentId];
  for(i=0;i<ids.length;i++){
    jobs.push(r.items.doc(ids[i]).delete());
    jobs.push(r.versions.doc(ids[i]).delete());
  }
  return Promise.all(jobs).then(function(){ return listProjects(); }).then(function(list){
    T.projects=list; T.projectsLoading=false; T.deletePick="";
    if(currentDeleted){
      if(list.length){
        var keep=list.filter(function(p){ return !set[p.id]; })[0] || list[0];
        adoptQuiet(keep.song,keep.id);
      } else {
        var song=SONGS.newSong(Date.now()), nid=LP.uid();
        writeProject(nid,song).then(function(ok){
          if(!ok) return;
          T.projects=[{id:nid,song:song}];
          adoptQuiet(song,nid);
          T.sheet="folder";
          renderAll();
          toast(tr("studio.proj.deleted"));
        });
        return;
      }
    }
    if(viewFolder==="copies" && demoCopies().length) T.projectFolder="copies";
    else if(T.projectFolder==="copies" && !demoCopies().length) T.projectFolder="";
    T.sheet="folder";
    renderAll();
    toast(tr("studio.proj.deleted"));
  },function(e){
    toast(LP.saveFail(e));
  });
}


/* ---------- sound and the loop ---------- */
function makeSynth(){
  var ac=LP.SND.ctx;
  if(!ac) return null;
  if(T.synth && T.ctx===ac) return T.synth;
  dropSynth();
  T.ctx=ac;
  buildSynth(ac);
  return T.synth;
}
function buildSynth(ac){
  if(TAPE){
    T.tape=TAPE.create(ac,LP.SND.app);
    T.tape.set(T.song?T.song.tape:2);
    T.synth=SYNTH.create(ac,T.tape.input,OUTPUT_GAIN);
  } else T.synth=SYNTH.create(ac,LP.SND.app,OUTPUT_GAIN);
}
function ensureSynth(){
  var ac=LP.SND.ctx || LP.audio();
  if(!ac) return null;
  LP.wake();
  if(T.synth && T.ctx===LP.SND.ctx) return T.synth;
  return makeSynth();
}
function dropSynth(){
  if(T.synth){ try{ T.synth.dispose(); }catch(e){} }
  if(T.tape){ try{ T.tape.dispose(); }catch(e){} }
  T.synth=null;
  T.tape=null;
}
function patternTicks(p){
  var pat=T.song && T.song.patterns && T.song.patterns[p];
  return (pat && pat.len>0 ? pat.len : SONGS.STEPS)*SONGS.STEP;
}
/* What the ears are on. A pattern loop asks the chain for the tick; song mode answers from the bar it froze when
   that bar began, so a chain edit cannot change the heard pattern or its slot's pattern mid-bar (12.12). */
function heardAt(){
  if(!T.playing || !T.song) return null;
  if(T.mode==="song"){
    if(T.hSlot<0) return null;
    var t=T.heard-T.hStart;
    if(t<0) t=0;
    if(T.hTicks>0 && t>=T.hTicks) t=T.hTicks-1;
    return {p:T.hPat, slot:T.hSlot, t:t};
  }
  return SONGS.chainAt(T.song,[T.playPat],T.heard);
}
function playedPat(){
  var c=heardAt();
  return c ? c.p : -1;
}
function playedSlot(){
  if(T.mode!=="song") return -1;
  return T.hSlot>=0 ? T.hSlot : -1;
}
/* the tick the ears are at, on the one timeline that starts at T.startAt (global chain ticks) */
function heardTick(){
  var ac=T.ctx||LP.SND.ctx;
  if(!ac || !T.song) return T.heard||0;
  var sec=ac.currentTime-T.startAt;
  if(sec<0) sec=0;
  return Math.floor(sec*T.song.bpm*SONGS.TPB/60);
}
/* a swap keeps the ears' tick: startAt is rebuilt from it with the new tempo, and the scheduler never
   replays ticks it already passed or schedules from the old timeline */
function reanchor(bpm){
  if(!T.playing || !T.ctx || !T.song) return;
  var tick=heardTick();
  T.startAt=T.ctx.currentTime-SONGS.ticksToSec(tick,bpm);
  T.heard=tick;
  if(T.lastTick<tick+1) T.lastTick=tick+1;
  T.painted=null;
}
function setSong(song){
  if(!song) return;
  if(T.playing && T.ctx) reanchor(song.bpm);
  T.song=song;
  T.tapeGen=(T.tapeGen||0)+1;   /* a loaded, opened or cleared tape: an AI edit asked of the one before it no longer fits */
  if(T.tape) T.tape.set(song.tape);
  if(!T.song.patterns || !T.song.patterns[T.pat]) T.pat=0;
  /* a different tape may be shorter: keep every in-memory cursor inside it */
  var n=T.song.song && T.song.song.length ? T.song.song.length : 1;
  if(!(T.slot>=0)) T.slot=0;
  if(T.slot>n-1) T.slot=n-1;
  var pat=T.song.patterns && T.song.patterns[T.pat];
  var last=pat && pat.len>0 ? pat.len-1 : SONGS.STEPS-1;
  if(T.noteSel){
    if(T.noteSel.bass>last) T.noteSel.bass=last;
    if(T.noteSel.melody>last) T.noteSel.melody=last;
  }
  if(T.chordSel>1) T.chordSel=1;
  if(T.screen==="song"){ if(T.focus>n-1) T.focus=n-1; }
  else if(T.focus>last) T.focus=last;
  if(T.focus<0) T.focus=0;
  /* a whole different tape mid-song starts its own chain from where the ears are */
  if(T.playing && T.mode==="song") startSongPos(0,T.heard);
  resetHistory();
}
/* ---------- tracks and the mixer (12.14) ---------- */
function trackById(id){
  var tracks=(T.song&&T.song.tracks)||[], i;
  for(i=0;i<tracks.length;i++) if(tracks[i] && tracks[i].id===id) return tracks[i];
  return null;
}
function trackVol(id){
  var tr=trackById(id);
  return tr && typeof tr.vol==="number" ? tr.vol : 1;
}
function screenTrack(){
  if(T.screen==="drums") return "drums";
  if(T.screen==="bass"||T.screen==="melody") return T.screen;
  if(T.screen==="chords") return "chords";
  return "";
}
function clearCurrentTrack(){
  var track=screenTrack();
  if(!track || !T.loaded || !T.song) return;
  T.song=SONGS.clearTrack(T.song,T.pat,track);
  if(track==="bass"||track==="melody") T.noteSel[track]=-1;
  if(track==="chords") T.chordSel=-1;
  touch();
  T.sheet="";
  renderAll();
  toast(tr("studio.clear.done",{track:screenName(track)}));
}
function setTrackVol(id,vol){
  var tr=trackById(id);
  if(!T.loaded || !tr) return;
  if(typeof vol!=="number" || !isFinite(vol)) return;
  vol=Math.round(Math.max(0,Math.min(1,vol))*10)/10;
  if(tr.vol===vol) return;
  tr.vol=vol;
  touch();
  renderMixer();
}
function toggleMute(id){
  var tr=trackById(id);
  if(!T.loaded || !tr) return;
  tr.mute=!tr.mute;
  touch();
  renderMixer(); renderNav();
}
/* 12.20.3: a tap on a row's name cycles its voice (or the drum row its kit) as one undoable edit, then auditions
   it: bass and melody the tonic, chords chord 0, drums a kick and a snare. */
function cycleVoice(id){
  var choices=SONGS.VOICE_CHOICES[id], cur, i;
  if(!T.loaded || !T.song || !choices) return;
  cur=SONGS.voiceOf(T.song,id);
  i=(choices.indexOf(cur)+1)%choices.length;
  T.song=SONGS.setTrackVoice(T.song,id,choices[i]);
  touch();
  renderMixer();
  if(id==="chords") auditionChord(0);
  else auditionNote(id,0);
}
function cycleKit(){
  var cur, i;
  if(!T.loaded || !T.song) return;
  cur=SONGS.kitOf(T.song);
  i=(SONGS.KIT_CHOICES.indexOf(cur)+1)%SONGS.KIT_CHOICES.length;
  T.song.kit=SONGS.KIT_CHOICES[i];
  touch();
  renderMixer(); renderSheet();
  auditionKit();
}
function setKey(k){
  if(!T.loaded || !T.song || SONGS.NAMES[k]==null) return;
  T.song.key=k;
  touch();
  renderAll();
}
function setScale(s){
  if(!T.loaded || !T.song || !SONGS.SCALES[s]) return;
  T.song.scale=s;
  touch();
  renderAll();
}
function setTape(level){
  if(!T.loaded || !T.song) return;
  level=Math.max(0,Math.min(SONGS.TAPE_MAX,level|0));
  if(T.song.tape===level) return;
  T.song.tape=level;
  if(T.tape) T.tape.set(level);
  touch();
  renderSheet(); renderMixer();
}
function setSwing(v){
  if(!T.loaded || !T.song) return;
  v=Math.round(v*100)/100;
  v=Math.max(SONGS.SWING_MIN,Math.min(SONGS.SWING_MAX,v));
  if(T.song.swing===v) return;
  T.song.swing=v;
  touch();
  renderSoundValues(); renderMixer();
}
/* one note or hit on a synth: the drum kit, the voice of each track, the chord expanded (12.6, 12.7). Shared by the
   live player and the offline WAV render, so both hear the mixer's level. */
function soundEvent(song,e,at,bpm,synth,vol){
  var i, notes, midi, voice, strum, dur, opts;
  if(!synth || !song || !e.vel || !(vol>0)) return;
  if(e.track==="drums"){
    if(e.key) synth.hit(SONGS.kitOf(song),e.key,at,e.vel*vol);
  } else if(e.track==="chords"){
    notes=SONGS.chordNotes(song,e.deg,e.q,e.acc);
    if(!notes) return;
    voice=SONGS.voiceOf(song,"chords");
    dur=SONGS.ticksToSec(e.len,bpm)*(e.gate||1);
    /* 12.20.3: a strummed voice sweeps the chord low to high; a song without voices keeps one instant */
    strum=(SYNTH.STRUM && SYNTH.STRUM[voice]) || 0;
    notes=notes.slice().sort(function(a,b){ return a-b; });
    for(i=0;i<notes.length;i++) synth.note(voice,notes[i],at+i*strum,dur,e.vel*vol);
  } else if(e.track==="bass" || e.track==="melody"){
    midi=SONGS.noteMidi(song,e.track,e.deg,e.acc);
    if(midi==null) return;
    dur=SONGS.ticksToSec(e.len,bpm)*(e.gate||1);
    opts=e.orn==="slide" ? {slide:true} : e.orn==="vib" ? {vib:true} : undefined;
    synth.note(SONGS.voiceOf(song,e.track),midi,at,Math.max(0.05,dur),e.vel*vol,opts);
  }
}
function playEvent(e,at,bpm){
  /* a rest (12.12) is a note that does not sound: it holds the tie and paints the playhead, nothing more */
  if(!T.synth || !T.song || !e.vel) return;
  soundEvent(T.song,e,at,bpm,T.synth,trackVol(e.track));
}
/* ---------- the song player's bars (12.7, 12.12) ----------
   A song bar is scheduled from the pattern it started with, so the bar being heard can never change under a chain
   edit. The bar after it is started from nextSlot (the slot after the heard one) and is only re-read at its own
   boundary: every slot edit maps nextSlot like an array index instead of rewriting the bar being heard. */
function scheduleBarPart(pat,start,from,to){
  if(!(to>from)) return;
  var ev=SONGS.chainEvents(T.song,[pat],from-start,to-start), i, bpm=T.song.bpm;
  for(i=0;i<ev.length;i++) playEvent(ev[i],T.startAt+SONGS.ticksToSec(start+ev[i].tick,bpm),bpm);
}
function startAhead(){
  var chain=(T.song&&T.song.song)||[0], n=chain.length, slot=T.nSlot;
  if(!(slot>=0) || slot>=n) slot=0;
  T.ahead={slot:slot, pat:chain[slot], start:T.hStart+T.hTicks, ticks:patternTicks(chain[slot])};
}
function advanceAhead(){
  var chain=(T.song&&T.song.song)||[0], n=chain.length, slot=(T.ahead.slot+1)%n;
  T.ahead={slot:slot, pat:chain[slot], start:T.ahead.start+T.ahead.ticks, ticks:patternTicks(chain[slot])};
}
function scheduleSongRange(from,to){
  var guard=0, heardEnd=T.hStart+T.hTicks, stop;
  while(from<to && guard++<256){
    if(!(T.hTicks>0)) return;
    if(from<heardEnd){
      stop=Math.min(to,heardEnd);
      scheduleBarPart(T.hPat,T.hStart,from,stop);
      from=stop;
      continue;
    }
    if(!T.ahead || from>=T.ahead.start+T.ahead.ticks){
      if(!T.ahead) startAhead(); else advanceAhead();
      continue;
    }
    stop=Math.min(to,T.ahead.start+T.ahead.ticks);
    scheduleBarPart(T.ahead.pat,T.ahead.start,from,stop);
    from=stop;
  }
}
function scheduleRange(from,to){
  if(!T.song || to<=from) return;
  if(T.mode==="song"){ scheduleSongRange(from,to); return; }
  var bpm=T.song.bpm;
  var ev=SONGS.chainEvents(T.song,[T.chainPat],from,to), i;
  for(i=0;i<ev.length;i++) playEvent(ev[i],T.startAt+SONGS.ticksToSec(ev[i].tick,bpm),bpm);
}
/* Schedules forward across a queued pattern's bar boundary without cutting the bar: the old chain is scheduled
   up to the boundary, then the new one from it. The ears switch in loop() when they reach that tick, so the
   letter keeps blinking and data-play-pat keeps the old pattern meanwhile. */
function scheduleTo(to){
  var guard=0, b, p;
  /* a stalled main thread can leave the frontier behind the ears; scheduling those ticks now would play the
     whole missed stretch at once (synth hit() and note() clamp past times to now) */
  if(T.lastTick<T.heard) T.lastTick=T.heard;
  /* the same stall can leave a queued boundary behind the ears: move it to the next bar worth waiting for */
  if(T.mode==="pattern" && T.pendingPat>=0 && T.chainPat!==T.pendingPat){
    b=Math.max(T.lastTick,T.heard+1);
    p=patternTicks(T.chainPat);
    if(T.boundaryGlobal<b) T.boundaryGlobal=Math.ceil(b/p)*p;
  }
  while(T.lastTick<to && guard++<512){
    if(T.mode==="pattern" && T.pendingPat>=0 && T.chainPat!==T.pendingPat){
      b=T.boundaryGlobal;
      if(b<=T.lastTick){ T.chainPat=T.pendingPat; continue; }
      if(to<=b){ scheduleRange(T.lastTick,to); T.lastTick=to; return; }
      scheduleRange(T.lastTick,b);
      T.lastTick=b;
      T.chainPat=T.pendingPat;
      continue;
    }
    p=to;                        /* the song chain may change length between ticks; chainEvents wraps live */
    scheduleRange(T.lastTick,p);
    T.lastTick=p;
  }
}
/* the song chain position at play start (song mode): the selected slot is heard first (12.8), the slot after it is
   next, and the chain wraps back to slot 0 after the last one. atTick keeps the old timeline when a whole tape is
   swapped mid-song; a normal start begins at tick 0. */
function startSongPos(slot,atTick){
  var chain=(T.song&&T.song.song)||[0], n=chain.length;
  if(!(slot>=0) || slot>=n) slot=0;
  T.hSlot=slot;
  T.hPat=chain[slot];
  T.hStart=atTick||0;
  T.hTicks=patternTicks(chain[slot]);
  T.nSlot=n>1?(slot+1)%n:0;
  T.ahead=null;
}
/* the ears crossed a bar boundary: the bar the scheduler started ahead becomes the heard one, and the slot after
   it is next in the chain as it is now (an edit while the bar played mapped that index already) */
function advanceHeard(){
  var chain=(T.song&&T.song.song)||[0], n=chain.length, guard=0, start, bar, slot;
  while(T.hTicks>0 && T.heard>=T.hStart+T.hTicks && guard++<16){
    start=T.hStart+T.hTicks;
    bar=T.ahead && T.ahead.start===start ? T.ahead : null;
    if(bar){
      T.hSlot=bar.slot; T.hPat=bar.pat; T.hTicks=bar.ticks;
      /* the next bar was already scheduled when its slot was deleted: the following slot slid into its index, so
         the same index is next, not the one after it (nothing is skipped) */
      T.nSlot=bar.slide ? T.hSlot : (T.hSlot+1)%n;
      T.ahead=null;
    } else {
      slot=T.nSlot>=0 && T.nSlot<n ? T.nSlot : 0;
      T.hSlot=slot; T.hPat=chain[slot]; T.hTicks=patternTicks(chain[slot]);
      T.nSlot=(T.hSlot+1)%n;
    }
    T.hStart=start;
    T.painted=null;
  }
}
/* a slot edit maps an index like an array index; delete at the index itself leaves it pointing at the slot that
   slides in (12.12's next-slot rule) */
function mapIndex(idx,kind,i,n){
  if(idx<0) return idx;
  if(kind==="insert"){ if(i<=idx) idx++; }
  else if(i<idx) idx--;
  if(idx>n-1) idx=n-1;
  if(idx<0) idx=0;
  return idx;
}
function mapSongEdit(kind,i){
  if(!T.playing || T.mode!=="song" || !T.song) return;
  var chain=T.song.song||[0], n=chain.length;
  if(n<1) return;
  T.hSlot=mapIndex(T.hSlot,kind,i,n);
  T.nSlot=mapIndex(T.nSlot,kind,i,n);
  if(T.ahead){
    var a=T.ahead.slot;
    T.ahead.slot=mapIndex(a,kind,i,n);
    /* the scheduled next bar lost its own slot: its index now holds the following slot */
    if(kind==="delete" && i===a) T.ahead.slide=true;
  }
}
function loop(){
  if(!T.playing) return;
  var ac=LP.SND.ctx;
  if(!ac || !T.song) return;
  if(ac!==T.ctx){ onAudio(); return; }
  var bpm=T.song.bpm, now=ac.currentTime;
  var heard=Math.floor(Math.max(0,now-T.startAt)*bpm*SONGS.TPB/60);
  var to=Math.floor(Math.max(0,now+LOOKAHEAD-T.startAt)*bpm*SONGS.TPB/60)+1;
  T.heard=heard;
  /* the ears may have reached a new song bar before the scheduler: take the bar it started, then keep filling */
  if(T.mode==="song") advanceHeard();
  /* schedule first: if a timer stall made the ears jump past the boundary, scheduleTo still has to place the
     queued pattern at that boundary before the ears are said to be on it */
  scheduleTo(to);
  /* 12.24: the count-in becomes recording when the ears reach the first boundary; the REC glyph blinks on each beat */
  if(T.rec!=="off"){
    scheduleMetro(to);
    if(T.rec==="count" && heard>=T.recStartTick){
      T.rec="on";
      T.recLit=false;
      renderRec();
    }
    var recBeat=Math.floor(heard/SONGS.TPB);
    if(recBeat!==T.recBeat){
      T.recBeat=recBeat;
      T.recLit=!T.recLit;
      renderRec();
    }
  }
  if(T.mode==="pattern" && T.pendingPat>=0 && heard>=T.boundaryGlobal && T.chainPat===T.pendingPat){
    T.playPat=T.pendingPat;
    T.pendingPat=-1;
    T.queued=-1;
    T.boundaryGlobal=0;
    T.painted=null;
  }
  var key=stateKey();
  if(key!==T.navKey) renderNav();
  paintPlaying(false);
}
/* the player's two modes (12.7): pattern loops the edit pattern, song plays the live chain from the top */
function startPlay(){
  if(T.playing || !T.song) return;
  var ac=LP.audio();
  if(!ac) return;
  LP.claimAudio("studio");   /* the radio stops for the tape machine */
  ensureSynth();
  if(T.tape) T.tape.start();
  T.mode=T.screen==="song" ? "song" : "pattern";
  T.playPat=T.pat;
  T.chainPat=T.pat;
  T.pendingPat=-1;
  T.queued=-1;
  T.boundaryGlobal=0;
  T.playing=true;
  T.startAt=ac.currentTime+0.02;
  T.lastTick=0; T.heard=0; T.painted=null; T.navKey="";
  if(T.mode==="song") startSongPos(T.slot,0);
  else { T.ahead=null; T.hSlot=-1; T.hPat=-1; T.hTicks=0; T.nSlot=0; }
  T.loop=setInterval(loop,LOOP_MS);
  awake();
  renderPlay(); renderNav();
  paintPlaying(true);
  hushTip();
  loop();
  tourEvent("play");
}
function stopPlay(){
  if(T.rec!=="off") stopRecording();
  var was=T.playing;
  T.playing=false;
  T.mode="";
  T.pendingPat=-1;
  T.queued=-1;
  T.boundaryGlobal=0;
  T.ahead=null;
  T.hSlot=-1; T.hPat=-1; T.hTicks=0; T.nSlot=0;
  if(T.loop){ clearInterval(T.loop); T.loop=0; }
  dropSynth();                       /* silence the hits already scheduled in the look-ahead */
  T.painted=null;
  if(was) awake();
  if(T.built){
    clearPlaying();
    renderPlay(); renderNav();
  }
}
function togglePlay(){ if(T.playing) stopPlay(); else startPlay(); }
/* LP.keepAwake is one switch for the whole runtime: the transport, an AI request and a WAV render each want the screen
   on, so the switch follows all three, and none of them turns it off under another (issue #450). Off the screen the
   tape machine wants nothing, and it only ever turns off what it turned on: a job that ends after HOME must not take
   the lock from the program that has the screen now */
function awake(){
  var want=visible() && !!(T.playing || T.aiJob || T.wavJob);
  if(want===T.awake) return;
  T.awake=want;
  LP.keepAwake(want);
}
/* a new tempo keeps the place: the tick being heard stays on its scheduled sound */
function setBpm(bpm){
  if(!T.loaded || !T.song) return;
  var next=SONGS.clampBpm(bpm);
  if(next===T.song.bpm) return;
  reanchor(next);
  T.song.bpm=next;
  touch();
  renderBar();
  renderNav();
}
function hushTip(){
  /* only where the speaker follows the silent switch (Settings → 静音时外放 off) */
  if(LP.SND.loud) return;
  if(!T.meta) T.meta={toured:{},hushTip:false};
  if(T.meta.hushTip) return;
  T.meta.hushTip=true;
  saveMeta();
  toast(tr("studio.hush"));
}
/* once: point a first-time player at the cross-screen guide, after the first screen's own tour is over */
function guideTip(){
  if(!T.meta || T.meta.guideTip || T.tour) return;
  T.meta.guideTip=true;
  saveMeta();
  toast(tr("studio.guide.tip"));
}
function auditionDrum(){
  var synth=ensureSynth(), vol=trackVol("drums");
  if(!synth || !T.song) return;
  synth.hit(SONGS.kitOf(T.song),T.drum,LP.SND.ctx.currentTime+0.001,vol);
}
function auditionNote(track,deg,acc,gate,orn){
  var synth=ensureSynth(), midi, vol=trackVol(track), dur, opts;
  if(!synth || !T.song) return;
  midi=SONGS.noteMidi(T.song,track,deg,acc);
  if(midi==null) return;
  /* 12.20.5: a deep-mode preview keeps the note's length and ornament; a plain audition stays 0.4 s as before */
  dur=0.4*(typeof gate==="number" ? gate : 1);
  if(dur<0.05) dur=0.05;
  opts=orn==="slide" ? {slide:true} : orn==="vib" ? {vib:true} : null;
  synth.note(SONGS.voiceOf(T.song,track),midi,LP.SND.ctx.currentTime+0.001,dur,SONGS.NOTE_VEL*vol,opts||undefined);
}
function auditionChord(deg,acc,q){
  var synth=ensureSynth(), notes=SONGS.chordNotes(T.song,deg,q,acc), i, now, vol=trackVol("chords");
  var voice, strum;
  if(!synth || !notes) return;
  now=LP.SND.ctx.currentTime+0.001;
  voice=SONGS.voiceOf(T.song,"chords");
  strum=(SYNTH.STRUM && SYNTH.STRUM[voice]) || 0;
  notes=notes.slice().sort(function(a,b){ return a-b; });
  for(i=0;i<notes.length;i++) synth.note(voice,notes[i],now+i*strum,0.8,SONGS.NOTE_VEL*vol);
}
/* ---------- real-time recording (12.24) ----------
   REC arms a one-bar count-in; from the first bar boundary after arming every tap on the bass or melody keys (or a drum
   tab) lands on the nearest 16th of the pattern on screen. The maths is SONGS.recStep; this file only reads the audio
   clock, maps the global tick onto the pattern the ears are on, and decides whether the tap is written or merely heard. */
function recScreen(){
  return T.screen==="drums" || T.screen==="bass" || T.screen==="melody";
}
function recPatLen(){
  var pat=T.song && T.song.patterns && T.song.patterns[T.pat];
  return pat && pat.len>0 ? pat.len : SONGS.STEPS;
}
function tapLatency(){
  var ac=T.ctx || LP.SND.ctx;
  return (ac && (ac.outputLatency || ac.baseLatency || 0)) + REC_TAP_LAG;
}
/* the tap's global tick with the latency taken off; the count-in compares this, heardTick() is the ears' position */
function recTickAt(tapSec){
  var bpm=T.song ? T.song.bpm : SONGS.BPM_DEFAULT;
  return (tapSec-tapLatency()-T.startAt)*bpm*SONGS.TPB/60;
}
/* Writes go only to the pattern on screen, and only while the ears are on it: a queued pattern switch means the
   scheduler and the ears are on different bars, so the tap is auditioned and not written. */
function recAt(tapSec){
  if(T.rec==="off" || !T.song || !T.playing || T.mode!=="pattern") return -1;
  var tick=recTickAt(tapSec);
  if(T.rec==="count" && tick>=T.recStartTick){ T.rec="on"; renderRec(); }
  if(T.rec!=="on" || T.chainPat!==T.pat || T.playPat!==T.pat) return -1;
  return SONGS.recStep(tapSec,T.startAt,T.song.bpm,recPatLen(),tapLatency());
}
/* the first bar boundary after arming, on the one timeline that starts at T.startAt */
function nextBarTick(){
  var p=patternTicks(T.playing && T.chainPat>=0 ? T.chainPat : T.pat);
  if(!(p>0)) p=SONGS.STEPS*SONGS.STEP;
  var b=Math.ceil((heardTick()+1)/p)*p;
  return b>0 ? b : p;
}
/* a short square click on the audio clock; beat 1 of the bar is louder. It goes to the app bus (so the volume setting
   applies) but never through the synth or the tape, so the WAV export (which renders its own offline synth) and the
   song data never see it. */
function metroClick(at,loud){
  var ac=T.ctx, o, g;
  if(!ac || !ac.createOscillator) return;
  o=ac.createOscillator();
  g=ac.createGain();
  o.type="square";
  o.frequency.value=loud ? 1500 : 1000;
  g.gain.setValueAtTime(0.0001,at);
  g.gain.exponentialRampToValueAtTime(loud ? 0.12 : 0.07,at+0.002);
  g.gain.exponentialRampToValueAtTime(0.0001,at+0.025);
  o.connect(g);
  g.connect(LP.SND.app || ac.destination);
  o.start(at);
  o.stop(at+0.03);
}
/* the look-ahead scheduler's metronome: one click a beat, from the arm to the stop, on the same audio clock as the notes */
function scheduleMetro(to){
  var bpm=T.song ? T.song.bpm : SONGS.BPM_DEFAULT;
  var p=patternTicks(T.chainPat>=0 ? T.chainPat : T.pat);
  if(!(p>0)) p=SONGS.STEPS*SONGS.STEP;
  if(!T.ctx) return;
  while(T.metroNext<to){
    metroClick(T.startAt+SONGS.ticksToSec(T.metroNext,bpm),(T.metroNext%p)===0);
    T.metroNext+=SONGS.TPB;
  }
}
function armRecording(){
  var ac=T.ctx || LP.SND.ctx;
  if(!T.song || !ac) return;
  T.rec="count";
  T.recStartTick=nextBarTick();
  T.recBeat=Math.floor(Math.max(0,heardTick())/SONGS.TPB);
  T.recLit=false;
  T.metroNext=Math.max(0,Math.ceil((ac.currentTime-T.startAt)*T.song.bpm*SONGS.TPB/60/SONGS.TPB)*SONGS.TPB);
  T.historySilent=true;
  renderRec();
}
/* stopping a take is one undo step, even after many written notes; T.snap still holds the song from before the arm */
function stopRecording(){
  if(T.rec==="off") return;
  T.rec="off";
  T.recStartTick=0;
  T.metroNext=0;
  T.recBeat=-1;
  T.recLit=false;
  if(T.historySilent){ T.historySilent=false; pushHistory(); }
  renderRec();
}
/* 12.24.1: hold REC to start again. The track on screen is emptied in this pattern only, then the count-in starts over
   (or REC arms if it was off). Inside a take the clear is part of the take's one undo step; outside it is its own. */
function clearAndRerecord(){
  var track=screenTrack();
  if(!recScreen() || !T.loaded || !T.song || !track) return;
  T.song=SONGS.clearTrack(T.song,T.pat,track);
  if(track==="bass"||track==="melody") T.noteSel[track]=-1;
  touch();
  if(T.rec==="off") toggleRec();
  else {
    T.rec="count";
    T.recStartTick=nextBarTick();
    renderRec();
  }
  renderGrid(); renderTabs(); renderNav();
  toast(tr("studio.rec.cleared",{track:screenName(track)}));
}
function toggleRec(){
  if(!recScreen() || !T.loaded || !T.song) return;
  if(T.rec!=="off"){ stopRecording(); return; }
  /* a song already playing is stopped first: REC records into the current pattern, so it needs pattern mode */
  if(T.playing && T.mode!=="pattern") stopPlay();
  if(!T.playing) startPlay();
  if(!T.playing) return;
  armRecording();
  renderNav();
  renderRec();
}

/* ---------- deep mode (12.20.5): a sixth column and a small sheet on the note and chord screens ----------
   The switch lives in the studio's own settings document (T.meta.deep), not in the tape and not in undo. With it off
   the screens are the ones above; only a note's acc and a chord's q/acc still show in the names they already carry. */
function deepOn(){ return !!(T.meta && T.meta.deep===true); }
function toggleDeep(){
  if(!T.meta) return;
  T.meta.deep=!T.meta.deep;
  saveMeta();
  renderAll();
}
function accValue(acc){ return acc===1?1:acc===-1?-1:0; }
/* the glyphs live here, escaped: tests/strings.test.mjs treats the musical signs as emoji in a string value */
function accLabel(acc){
  var a=accValue(acc);
  return a===1?"\u266f":a===-1?"\u266d":"\u266e";
}
function selectedNote(track){
  var sel=T.noteSel[track], note;
  if(!track || sel<0 || !T.song) return null;
  note=SONGS.noteAt(T.song,T.pat,track,sel*SONGS.STEP);
  return note && !SONGS.isRest(note) ? note : null;
}
function selectedChord(){
  var note;
  if(!T.song || T.chordSel<0 || T.chordSel>1) return null;
  note=SONGS.noteAt(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP);
  return note && !SONGS.isRest(note) ? note : null;
}
function removeEl(id){ var e=$(id); if(e && e.parentNode) e.parentNode.removeChild(e); }
function deepButton(cls,text,on,fn){
  var b=el("button",cls+(on?" on":""),text);
  b.type="button";
  b.setAttribute("aria-pressed",on?"true":"false");
  b.onclick=fn;
  return b;
}
function ensureNoteDeep(){
  var keys=$("studio-keys");
  if(!keys || $("studio-note-acc")) return;
  var acc=el("button","st-key st-deep-key st-key-acc");
  acc.type="button"; acc.id="studio-note-acc";
  acc.onclick=function(){ noteAccTap(); };
  var play=el("button","st-key st-deep-key st-key-play",tr("studio.note.play"));
  play.type="button"; play.id="studio-note-play";
  play.onclick=function(){ openSheet("noteplay"); };
  keys.appendChild(acc); keys.appendChild(play);
}
function ensureChordDeep(){
  var keys=$("studio-chord-keys");
  if(!keys || $("studio-chord-acc")) return;
  var acc=el("button","st-chord-key st-deep-key st-chord-acc");
  acc.type="button"; acc.id="studio-chord-acc";
  acc.onclick=function(){ chordAccTap(); };
  var type=el("button","st-chord-key st-deep-key st-chord-type",tr("studio.chord.type"));
  type.type="button"; type.id="studio-chord-type";
  type.onclick=function(){ openSheet("chordtype"); };
  keys.appendChild(acc); keys.appendChild(type);
}
function noteAccTap(){
  var track=noteTrack(), note=track?selectedNote(track):null, cur, next;
  if(!note || !T.song) return;
  cur=accValue(note.acc);
  next=cur===0?1:cur===1?-1:0;
  T.song=SONGS.setNoteExtra(T.song,T.pat,track,T.noteSel[track]*SONGS.STEP,{acc:next===0?null:next});
  touch();
  renderGrid(); renderKeys(); renderNav();
  auditionNote(track,note.deg,next,note.gate,note.orn);
}
function chordAccTap(){
  var note=selectedChord(), cur, next;
  if(!note || !T.song) return;
  cur=accValue(note.acc);
  next=cur===0?-1:cur===-1?1:0;
  T.song=SONGS.setNoteExtra(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP,{acc:next===0?null:next});
  touch();
  renderChords(); renderNav();
  auditionChord(note.deg,next,note.q);
}
function setNoteGate(gate){
  var track=noteTrack(), note=track?selectedNote(track):null;
  if(!note || !T.song) return;
  T.song=SONGS.setNoteExtra(T.song,T.pat,track,T.noteSel[track]*SONGS.STEP,{gate:gate===1?null:gate});
  touch();
  renderGrid(); renderKeys(); renderNav(); renderSheet();
  auditionNote(track,note.deg,note.acc,gate,note.orn);
}
function setNoteOrn(orn){
  var track=noteTrack(), note=track?selectedNote(track):null;
  if(!note || !T.song) return;
  T.song=SONGS.setNoteExtra(T.song,T.pat,track,T.noteSel[track]*SONGS.STEP,{orn:orn||null});
  touch();
  renderGrid(); renderKeys(); renderNav(); renderSheet();
  auditionNote(track,note.deg,note.acc,note.gate,orn||null);
}
function setChordQ(q){
  var note=selectedChord();
  if(!note || !T.song) return;
  T.song=SONGS.setNoteExtra(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP,{q:q||null});
  touch();
  closeSheet();                    /* a quality pick is one tap: the sheet closes */
  renderChords(); renderNav();
  auditionChord(note.deg,note.acc,q||null);
}
/* A confirms the focused option in the two deep sheets, like the other sheets' A; with no DOM focus it takes the
   marked one, so a keyboard player can confirm what they see. */
function sheetConfirm(){
  var sh=$("studio-sheet"), a=document.activeElement, pick;
  if(a && a.tagName==="BUTTON" && sh && sh.contains(a) && !a.disabled){ a.click(); return; }
  pick=sh && sh.querySelector("button.on:not(:disabled)");
  if(!pick) pick=sh && sh.querySelector("button:not(:disabled)");
  if(pick) pick.click();
}
/* 12.20.3: the drum row's preview, kick then snare 0.15 s later, so the kit's two most different drums are heard */
function auditionKit(){
  var synth=ensureSynth(), vol=trackVol("drums"), kit, now;
  if(!synth || !T.song) return;
  kit=SONGS.kitOf(T.song);
  now=LP.SND.ctx.currentTime+0.001;
  synth.hit(kit,"kick",now,SONGS.NOTE_VEL*vol);
  synth.hit(kit,"snare",now+0.15,SONGS.NOTE_VEL*vol);
}
/* the context was replaced (a call, Siri): the tape carries on from the same tick on the new one */
function onAudio(){
  var was=T.playing, tick=T.heard>0 ? T.heard : 0;
  if(was && T.mode==="pattern" && T.pendingPat>=0 && tick>=T.boundaryGlobal){
    T.playPat=T.pendingPat;
    T.pendingPat=-1;
    T.queued=-1;
    T.boundaryGlobal=0;
  }
  dropSynth();
  T.ctx=LP.SND.ctx;
  if(!T.ctx) return;
  if(!was && !visible()) return;
  buildSynth(T.ctx);
  if(was && T.tape) T.tape.start();
  if(!was) return;
  /* a switch that was scheduled ahead of the ears has to be taken back and scheduled again from here */
  T.chainPat=T.playPat;
  T.startAt=T.ctx.currentTime-SONGS.ticksToSec(tick,T.song.bpm);
  T.lastTick=tick+1;
  T.heard=tick;
  if(T.mode==="song") advanceHeard();
  T.painted=null;
  paintPlaying(true);
  renderNav();
  if(!T.loop) T.loop=setInterval(loop,LOOP_MS);
}
/* ---------- the playhead ---------- */
function clearPlaying(){
  var boxes=["studio-grid","studio-chord-cells","studio-chain"], sels=[".st-cell",".st-chord-cell",".st-chain-cell"];
  var i, j, box, nodes;
  for(i=0;i<boxes.length;i++){
    box=$(boxes[i]);
    if(!box) continue;
    nodes=box.querySelectorAll(sels[i]);
    for(j=0;j<nodes.length;j++) nodes[j].classList.remove("playing");
  }
}
/* the step / half / slot being heard, and only when the heard pattern is the one on screen (12.7) */
function paintPlaying(force){
  if(force) T.painted=null;
  var key="", c, node, nodes, step;
  if(T.playing && T.song){
    c=heardAt();
    if(c){
      if(T.screen==="song" && T.mode==="song"){
        key="song:"+c.slot;
      } else if(T.screen==="chords" && c.p===T.pat){
        key="chord:"+Math.floor(c.t/(SONGS.CHORD_STEPS[1]*SONGS.STEP));
      } else if((T.screen==="drums"||T.screen==="bass"||T.screen==="melody") && c.p===T.pat){
        step=Math.floor(c.t/SONGS.STEP);
        key="grid:"+(step%SONGS.STEPS);
      }
    }
  }
  if(key===T.painted) return;
  T.painted=key;
  clearPlaying();
  if(!key) return;
  var parts=key.split(":");
  var n=parseInt(parts[1],10);
  if(parts[0]==="grid"){
    node=$("studio-grid").children[n];
  } else if(parts[0]==="chord"){
    nodes=$("studio-chord-cells").children;
    node=nodes[n%2];
  } else {
    nodes=$("studio-chain").children;
    node=nodes[n];
  }
  if(node) node.classList.add("playing");
}

/* ---------- the screen ---------- */
function build(){
  if(T.built) return;
  T.built=true;
  var grid=$("studio-grid"), i;
  for(i=0;i<16;i++){
    (function(step){
      var b=el("button","st-cell"+(step%4===0?" beat":""));
      b.type="button";
      b.setAttribute("data-step",String(step));
      b.onclick=function(){ cellTap(step); };
      grid.appendChild(b);
    })(i);
  }
  var tabs=$("studio-tabs");
  for(i=0;i<SONGS.DRUMS.length;i++){
    (function(drum){
      var b=el("button","st-tab");
      b.type="button";
      b.setAttribute("data-drum",drum);
      b.appendChild(el("span","st-tab-name"));
      b.appendChild(el("i","st-dot"));
      b.onclick=function(){ if(T.rec!=="off") return; pickDrum(drum,true,true); };
      b.addEventListener("pointerdown",function(e){ recDrumDown(drum,e); });
      tabs.appendChild(b);
    })(SONGS.DRUMS[i]);
  }
  var defs=["drums","bass","chords","melody","song","mixer"], screens=$("studio-screens");
  for(i=0;i<defs.length;i++){
    (function(id){
      var b=el("button","st-scr");
      b.type="button";
      b.setAttribute("data-screen",id);
      b.appendChild(el("span","st-scr-name"));
      b.appendChild(el("i","st-dot"));
      b.onclick=function(){ setScreen(id); };
      screens.appendChild(b);
    })(defs[i]);
  }
  /* the mixer: a key/tape row and four track rows; the row's name is the voice button (12.20.3) */
  var rows=$("studio-mix-rows"), trk, name, minus, value, plus, mute;
  for(i=0;i<MIX_TRACKS.length;i++){
    (function(id){
      trk=el("div","st-mix-row");
      trk.setAttribute("data-track",id);
      name=el("button","st-mix-name"); name.type="button";
      name.appendChild(el("span","st-mix-track"));
      name.appendChild(el("span","st-mix-voice"));
      name.onclick=function(){ if(id==="drums") cycleKit(); else cycleVoice(id); };
      minus=el("button","st-mix-btn st-mix-minus","−"); minus.type="button";
      minus.setAttribute("aria-label",tr("studio.mix.down",{track:tr("studio.screen."+id)}));
      value=el("span","st-mix-vol");
      plus=el("button","st-mix-btn st-mix-plus","+"); plus.type="button";
      plus.setAttribute("aria-label",tr("studio.mix.up",{track:tr("studio.screen."+id)}));
      mute=el("button","st-mix-btn st-mix-mute",""); mute.type="button";
      mute.setAttribute("aria-label",tr("studio.mix.mute",{track:tr("studio.screen."+id)}));
      trk.appendChild(name); trk.appendChild(minus); trk.appendChild(value); trk.appendChild(plus); trk.appendChild(mute);
      rows.appendChild(trk);
      bindRepeatAction(minus,function(){ setTrackVol(id,trackVol(id)-0.1); });
      bindRepeatAction(plus,function(){ setTrackVol(id,trackVol(id)+0.1); });
      mute.onclick=function(){ toggleMute(id); };
    })(MIX_TRACKS[i]);
  }
  $("studio-mix-key").onclick=function(){ openSheet("key"); };
  $("studio-mix-sound").onclick=function(){ openSheet("sound"); };
  $("studio-import-file").addEventListener("change",function(){
    var f=this.files && this.files[0];
    this.value="";
    if(f) readWorkspace(f);
  });
  $("studio-import-json").addEventListener("change",function(){
    var f=this.files && this.files[0];
    this.value="";
    if(f) importJson(f);
  });
  var keys=$("studio-keys");
  for(i=0;i<8;i++){
    (function(deg){
      var b=el("button","st-key");
      b.type="button";
      b.setAttribute("data-deg",String(deg));
      b.appendChild(el("span","st-key-name"));
      b.appendChild(el("i","st-key-line"));
      b.onclick=function(){ if(T.rec!=="off") return; keyTap(deg); };
      b.addEventListener("pointerdown",function(e){ recPitchDown(deg,e); });
      ["pointerup","pointercancel","pointerleave"].forEach(function(ev){ b.addEventListener(ev,function(){ recPitchUp(); }); });
      keys.appendChild(b);
    })(i);
  }
  /* the rest key (12.12) sits in the fifth column above the octave key (12.23) */
  var restKey=el("button","st-rest-key");
  restKey.type="button";
  restKey.id="studio-note-rest";
  restKey.onclick=function(){ if(T.rec!=="off") return; restTap(); };
  restKey.addEventListener("pointerdown",function(e){ recRestDown(e); });
  keys.appendChild(restKey);
  var octKey=el("button","st-oct-key");
  octKey.type="button";
  octKey.id="studio-note-oct";
  octKey.onclick=function(){ octTap(); };
  keys.appendChild(octKey);
  var cells=$("studio-chord-cells");
  for(i=0;i<2;i++){
    (function(half){
      var b=el("button","st-chord-cell");
      b.type="button";
      b.setAttribute("data-half",String(half));
      b.appendChild(el("b","st-roman"));
      b.appendChild(el("small","st-name"));
      b.onclick=function(){ chordTap(half); };
      cells.appendChild(b);
    })(i);
  }
  var ck=$("studio-chord-keys");
  for(i=0;i<6;i++){
    (function(deg){
      var b=el("button","st-chord-key");
      b.type="button";
      b.setAttribute("data-deg",String(deg));
      b.appendChild(el("b"));
      b.appendChild(el("small"));
      b.onclick=function(){ chordKeyTap(deg); };
      ck.appendChild(b);
    })(i);
  }
  var chordRest=el("button","st-rest-key");
  chordRest.type="button";
  chordRest.id="studio-chord-rest";
  chordRest.onclick=function(){ restTap(); };
  ck.appendChild(chordRest);
  $("studio-pat").onclick=function(){ openSheet("pattern"); };
  $("studio-add").onclick=function(){ addSongSlot(); };
  bindRepeat($("studio-minus"),-SONGS.BPM_STEP);
  bindRepeat($("studio-plus"),SONGS.BPM_STEP);
  $("studio-play").onclick=function(){ togglePlay(); };
  /* a tap toggles REC; holding it clears this track in this pattern and starts a fresh take (12.24.1), like a looper's
     hold-to-clear. The hold fires once, and the click that follows the release is swallowed. */
  var recBtn=$("studio-rec");
  recBtn.onclick=function(){ if(T.recHeld){ T.recHeld=false; return; } toggleRec(); };
  recBtn.addEventListener("pointerdown",function(){
    T.recHeld=false;
    if(T.recHold) clearTimeout(T.recHold);
    T.recHold=setTimeout(function(){ T.recHold=0; T.recHeld=true; clearAndRerecord(); },REC_HOLD_MS);
  });
  ["pointerup","pointercancel","pointerleave"].forEach(function(ev){
    recBtn.addEventListener(ev,function(){ if(T.recHold){ clearTimeout(T.recHold); T.recHold=0; } });
  });
  $("studio-menu").onclick=function(){ openSheet("menu"); };
  if(window.ResizeObserver) new ResizeObserver(function(){ layout(); }).observe($("studio-board"));
  window.addEventListener("resize",layout);
}
function layout(){
  if(!visible()) return;
  fitBar();
  var board=$("studio-board"), grid=$("studio-grid"), view=$("v-studio");
  if(!board || !grid || board.hidden){ if(T.tour) tourPlace(); return; }
  /* below the normal 523 px there is not room for the bars, the pitch keys and four 56 px cells: tighten the
     chrome and the grid gaps, then scale the grid only as much as it still needs (never below 40 px cells on
     drums/notes). The 44 px rule stays for every button that is not a grid cell. */
  var short=view.clientHeight<523;
  view.classList.toggle("st-short",short);
  var cs=getComputedStyle(board);
  var w=board.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  var h=board.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
  if(w<=0 || h<=0) return;
  var gap=short?2:4, cell=Math.floor((Math.min(w,h)-gap*3)/4);
  if(cell<56) cell=56;
  var total=cell*4+gap*3;
  /* a grid step's bubble sits above the grid: shrink the grid just enough to keep the bubble
     clear of the bar, never below the 56 px cell floor (docs/design/studio.md 11.6) */
  var step=T.tour && T.tour.steps[T.tour.i], box=T.tour && T.tour.box;
  if(step && step.room && box && box.offsetHeight>0){
    var bar=view.querySelector(".st-bar");
    if(bar){
      var vr=view.getBoundingClientRect(), br=bar.getBoundingClientRect(), bd=board.getBoundingClientRect();
      var need=box.offsetHeight+14;      /* the 10 px gap above the grid and 4 px below the bar */
      var maxTotal=Math.floor(board.clientHeight-2*(br.bottom+need-bd.top));
      var floor=56*4+gap*3;
      if(maxTotal<total){
        cell=Math.floor((Math.max(floor,maxTotal)-gap*3)/4);
        if(cell<56) cell=56;
        total=cell*4+gap*3;
      }
    }
  }
  grid.style.width=total+"px";
  grid.style.height=total+"px";
  grid.style.gap=gap+"px";
  grid.style.gridTemplateColumns="repeat(4,"+cell+"px)";
  grid.style.gridTemplateRows="repeat(4,"+cell+"px)";
  /* the smallest phone (331x359) cannot hold four 56 px cells plus the bars and the keys; shrink the drawing
     to fit rather than let it spill, while normal screens keep the 56 px rule above */
  var scale=Math.min(1,w/total,h/total);
  grid.style.transform=scale<0.999 ? "scale("+scale.toFixed(3)+")" : "";
  if(T.tour) tourPlace();
}
function renderBar(){
  var bpm=T.song ? T.song.bpm : SONGS.BPM_DEFAULT, el=$("studio-bpm");
  /* the number and its unit in two spans: a narrow screen drops the unit (fitBar), the text stays "82 BPM" */
  var num=document.createElement("span"), unit=document.createElement("span");
  num.textContent=String(bpm);
  unit.className="st-bpm-u";
  unit.textContent=tr("studio.bpm",{n:bpm}).replace(String(bpm),"");
  el.textContent="";
  el.appendChild(num); el.appendChild(unit);
  el.setAttribute("aria-label",tr("studio.bpm",{n:bpm}));
  fitBar();
  renderPlay();
}
/* a 320 px window leaves the top bar about 276 px: tighter gaps and the bare number, so the menu key
   (the only way to the library, the guide and the AI) stays whole on screen (#334) */
function fitBar(){
  var v=$("v-studio"), bar=v && v.querySelector(".st-bar");
  if(!bar || !bar.clientWidth) return;
  v.classList.remove("st-narrow");
  if(bar.scrollWidth>bar.clientWidth+1) v.classList.add("st-narrow");
}
function renderPlay(){
  var v=$("v-studio"), b=$("studio-play");
  if(v) v.setAttribute("data-playing",T.playing?"true":"false");
  if(!b) return;
  b.setAttribute("data-playing",T.playing?"true":"false");
  var n=(T.slot>=0?T.slot:0)+1;
  b.setAttribute("aria-label",tr(T.playing?"studio.stop":(T.screen==="song"?"studio.song.playfrom":"studio.play"),{n:n}));
}
/* 12.24: REC is live only on the three editing screens; while recording it inverts, during the count-in its dot blinks */
function renderRec(){
  var v=$("v-studio"), b=$("studio-rec"), dot=$("studio-rec-dot");
  if(!T.built) return;
  if(v){
    if(T.rec==="off") v.removeAttribute("data-rec");
    else v.setAttribute("data-rec",T.rec);
  }
  if(!b) return;
  b.disabled=!(recScreen() && T.loaded && !!T.song);
  b.classList.toggle("on",T.rec==="on");
  b.classList.toggle("count",T.rec==="count");
  b.classList.toggle("lit",T.rec==="count" && T.recLit);
  b.setAttribute("aria-pressed",T.rec==="off"?"false":"true");
  b.setAttribute("aria-label",tr(T.rec==="on"?"studio.rec.on":"studio.rec"));
  if(dot) dot.classList.toggle("lit",T.rec==="count" && T.recLit);
}
function stateKey(){
  return T.screen+"|"+T.pat+"|"+(T.playing?T.mode:"")+"|"+(T.playing?playedPat():"")+
    "|"+(T.playing?playedSlot():"")+"|"+(T.queued>=0?"q":"")+"|"+(T.song?T.song.bpm:"");
}
function renderNav(){
  if(!T.built) return;
  var v=$("v-studio"), patBtn=$("studio-pat");
  if(v){
    v.setAttribute("data-screen",T.screen);
    v.setAttribute("data-pat",String(T.pat));
    v.setAttribute("data-mode",T.playing?T.mode:"");
    v.setAttribute("data-play-pat",T.playing?String(playedPat()):"");
    v.setAttribute("data-play-slot",T.playing&&T.mode==="song"?String(playedSlot()):"");
  }
  if(patBtn){
    patBtn.textContent=patLabel(T.pat);
    patBtn.setAttribute("aria-label",tr("studio.pat.label",{p:patLabel(T.pat)}));
    patBtn.classList.toggle("queued",T.queued>=0);
    patBtn.style.animationDuration=(120/(T.song?T.song.bpm:SONGS.BPM_DEFAULT))+"s";
  }
  var tabs=$("studio-screens").children, i, b, id, on;
  for(i=0;i<tabs.length;i++){
    b=tabs[i]; id=b.getAttribute("data-screen");
    b.classList.toggle("on",id===T.screen);
    b.setAttribute("aria-pressed",id===T.screen?"true":"false");
    b.querySelector(".st-scr-name").textContent=screenName(id);
    on=id!=="song" && id!=="mixer" && !!(T.song && SONGS.hasNotes(T.song,T.pat,id));
    b.querySelector(".st-dot").classList.toggle("on",on);
  }
  T.navKey=stateKey();
}
function renderScreens(){
  var drums=T.screen==="drums", notes=T.screen==="bass"||T.screen==="melody";
  $("studio-tabs").hidden=!drums;
  $("studio-board").hidden=!(drums||notes);
  $("studio-keys-wrap").hidden=!notes;
  $("studio-chord-board").hidden=T.screen!=="chords";
  $("studio-song").hidden=T.screen!=="song";
  $("studio-mixer").hidden=T.screen!=="mixer";
}
function renderTabs(){
  var tabs=$("studio-tabs").children, i, d, b, any, s;
  for(i=0;i<tabs.length;i++){
    b=tabs[i]; d=b.getAttribute("data-drum");
    b.classList.toggle("on",d===T.drum);
    b.setAttribute("aria-pressed",d===T.drum?"true":"false");
    var name=b.querySelector(".st-tab-name");
    if(name) name.textContent=tr("studio.drum."+d);
    any=false;
    if(T.song){
      for(s=0;s<SONGS.STEPS;s++) if(SONGS.has(T.song,T.pat,"drums",d,s)){ any=true; break; }
    }
    b.querySelector(".st-dot").classList.toggle("on",any);
  }
}
function renderGrid(){
  var cells=$("studio-grid").children, i, b, on, note, nm, rest, track=noteTrack();
  for(i=0;i<cells.length;i++){
    b=cells[i];
    b.classList.toggle("focus",T.kb && i===T.focus);
    if(track){
      note=T.song && SONGS.noteAt(T.song,T.pat,track,i*SONGS.STEP);
      rest=!!(note && SONGS.isRest(note));
      nm=note && !rest ? SONGS.noteName(SONGS.noteMidi(T.song,track,note.deg,note.acc)) : "";
      b.textContent=rest?"–":(nm||"");
      b.classList.toggle("on",!!note && !rest);
      b.classList.toggle("has-note",!!note && !rest);
      b.classList.toggle("rest",rest);
      b.classList.toggle("sel",T.noteSel[track]===i);
      b.setAttribute("aria-pressed",note?"true":"false");
      b.setAttribute("aria-label",rest?tr("studio.rest.cell",{n:i+1}):tr(note?"studio.note.cell":"studio.note.empty",
        {track:screenName(track),n:i+1,note:nm||""}));
    } else {
      b.textContent="";
      b.classList.remove("has-note","sel","rest");
      on=!!(T.song && SONGS.has(T.song,T.pat,"drums",T.drum,i));
      b.classList.toggle("on",on);
      b.setAttribute("aria-pressed",on?"true":"false");
      b.setAttribute("aria-label",tr("studio.cell",{drum:tr("studio.drum."+T.drum),n:i+1}));
    }
  }
  var rk=$("studio-note-rest");
  if(rk){ rk.textContent=tr("studio.rest"); rk.setAttribute("aria-label",tr("studio.rest")); }
}
function renderKeys(){
  var track=noteTrack();
  if(!track || !T.song) return;
  var keysEl=$("studio-keys"), deep=deepOn();
  if(deep) ensureNoteDeep();
  else { removeEl("studio-note-acc"); removeEl("studio-note-play"); }
  if(keysEl) keysEl.classList.toggle("deep",deep);
  var keys=keysEl.querySelectorAll(".st-key[data-deg]"), i, b, midi, name, note, sel=T.noteSel[track];
  note=sel>=0 ? SONGS.noteAt(T.song,T.pat,track,sel*SONGS.STEP) : null;
  if(note && SONGS.isRest(note)) note=null;
  var base=SONGS.tonic(track,T.song.key), shift=octShift(track), deg;
  for(i=0;i<keys.length;i++){
    b=keys[i];
    deg=i+shift;
    midi=SONGS.noteMidi(T.song,track,deg);
    name=SONGS.noteName(midi)||"";
    b.querySelector(".st-key-name").textContent=name;
    b.classList.toggle("on",!!(note && note.deg===deg));
    b.classList.toggle("oct",midi!=null && base!=null && midi>=base+12*(T.oct[track]+1));
    b.setAttribute("aria-label",tr("studio.key",{note:name}));
    b.setAttribute("aria-pressed",note && note.deg===deg?"true":"false");
  }
  var octKey=$("studio-note-oct");
  if(octKey){
    octKey.textContent=tr("studio.oct."+T.oct[track]);
    octKey.setAttribute("aria-label",tr("studio.oct.label",{oct:tr("studio.oct."+T.oct[track])}));
  }
  var accKey=$("studio-note-acc"), playKey=$("studio-note-play"), cur;
  if(deep && accKey){
    cur=note?accValue(note.acc):0;
    accKey.textContent=accLabel(cur);
    accKey.disabled=!note;
    accKey.classList.toggle("on",!!note && cur!==0);
    accKey.setAttribute("aria-pressed",note && cur!==0?"true":"false");
    accKey.setAttribute("aria-label",tr("studio.note.acc",{acc:accLabel(cur)}));
  }
  if(deep && playKey){
    playKey.textContent=tr("studio.note.play");
    playKey.disabled=!note;
    playKey.setAttribute("aria-label",tr("studio.note.play"));
  }
}
function renderChords(){
  var deep=deepOn(), ckeys=$("studio-chord-keys");
  if(deep) ensureChordDeep();
  else { removeEl("studio-chord-acc"); removeEl("studio-chord-type"); }
  if(ckeys) ckeys.classList.toggle("deep",deep);
  var cells=$("studio-chord-cells").children, i, b, tick, note, rest, ch, roman, name;
  for(i=0;i<2;i++){
    b=cells[i];
    tick=SONGS.CHORD_STEPS[i]*SONGS.STEP;
    note=T.song && SONGS.noteAt(T.song,T.pat,"chords",tick);
    rest=!!(note && SONGS.isRest(note));
    ch=note && !rest ? SONGS.chordName(T.song,note.deg,note.q,note.acc) : null;
    roman=b.querySelector(".st-roman");
    name=b.querySelector(".st-name");
    roman.textContent=rest?"–":(ch?ch.roman:"");
    name.textContent=rest?"":(ch?ch.name:"");
    b.classList.toggle("has-chord",!!ch);
    b.classList.toggle("rest",rest);
    b.classList.toggle("sel",T.chordSel===i);
    b.classList.toggle("focus",T.kb && T.focus===i);
    b.setAttribute("aria-pressed",note?"true":"false");
    b.setAttribute("aria-label",rest?tr("studio.rest.cell",{n:SONGS.CHORD_STEPS[i]+1}):
      tr(i===0?"studio.chord.half1":"studio.chord.half2")+(ch?" · "+ch.name:""));
  }
  var keys=ckeys.querySelectorAll(".st-chord-key[data-deg]"), k, kb, degNote;
  degNote=T.chordSel>=0 && T.song ? SONGS.noteAt(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP) : null;
  if(degNote && SONGS.isRest(degNote)) degNote=null;
  /* deep mode previews the selected chord's quality and root shift on every degree key; off keeps the automatic names */
  var keyQ=deep && degNote ? degNote.q : undefined, keyAcc=deep && degNote ? degNote.acc : undefined;
  for(i=0;i<keys.length;i++){
    k=keys[i];
    ch=T.song ? SONGS.chordName(T.song,i,keyQ,keyAcc) : null;
    k.querySelector("b").textContent=ch?ch.roman:"";
    k.querySelector("small").textContent=ch?ch.name:"";
    k.classList.toggle("on",!!(degNote && degNote.deg===i));
    k.setAttribute("aria-pressed",degNote && degNote.deg===i?"true":"false");
    k.setAttribute("aria-label",tr("studio.chord.key",{name:ch?ch.name:""}));
  }
  var accKey=$("studio-chord-acc"), typeKey=$("studio-chord-type"), cur;
  if(deep && accKey){
    cur=degNote?accValue(degNote.acc):0;
    accKey.textContent=accLabel(cur);
    accKey.disabled=!degNote;
    accKey.classList.toggle("on",!!degNote && cur!==0);
    accKey.setAttribute("aria-pressed",degNote && cur!==0?"true":"false");
    accKey.setAttribute("aria-label",tr("studio.chord.acc",{acc:accLabel(cur)}));
  }
  if(deep && typeKey){
    typeKey.textContent=tr("studio.chord.type");
    typeKey.disabled=!degNote;
    typeKey.setAttribute("aria-label",tr("studio.chord.type"));
  }
  var rk=$("studio-chord-rest");
  if(rk){ rk.textContent=tr("studio.rest"); rk.setAttribute("aria-label",tr("studio.rest")); }
}
function renderSong(){
  var chain=$("studio-chain"), s=T.song&&T.song.song?T.song.song:[0], i, same=s[T.slot];
  chain.textContent="";
  for(i=0;i<s.length;i++){
    (function(idx){
      var cell=el("button","st-chain-cell"+(idx===T.slot?" sel":"")+(T.kb&&idx===T.focus?" focus":"")+
        (idx!==T.slot && s[idx]===same?" same":""));
      cell.type="button";
      cell.setAttribute("data-slot",String(idx));
      var nm=patLabel(s[idx]);
      cell.textContent=nm;
      if(nm.length>1) cell.classList.add("two");
      cell.setAttribute("aria-label",tr("studio.song.slot",{n:idx+1,p:nm}));
      cell.onclick=function(){ selectSlot(idx); };
      chain.appendChild(cell);
    })(i);
  }
  $("studio-add").textContent=tr("studio.song.add");
  var info=$("studio-song-info");
  if(info){
    if(T.song){
      var sec=SONGS.ticksToSec(SONGS.chainTicks(T.song,s),T.song.bpm);
      info.textContent=tr("studio.song.len",{n:s.length,time:Math.floor(sec/60)+":"+LP.pad2(Math.round(sec%60))});
    } else info.textContent="";
  }
  /* the play button names the slot it will start from (12.8) */
  renderPlay();
  /* the chain cells are new nodes: put the playing slot back on them when the chain changes mid-song */
  if(T.playing) paintPlaying(true);
}
/* the mixer screen (12.14): key and tape/sound buttons, then one row per instrument */
function renderMixer(){
  if(!T.built) return;
  var keyBtn=$("studio-mix-key"), sndBtn=$("studio-mix-sound"), rows=$("studio-mix-rows");
  if(keyBtn && T.song) keyBtn.textContent=tr("studio.mix.key",{key:SONGS.NAMES[T.song.key],scale:tr("studio.scale."+T.song.scale)});
  if(sndBtn && T.song) sndBtn.textContent=tr("studio.mix.sound",{tape:T.song.tape,swing:Math.round(T.song.swing*100)});
  if(!rows) return;
  var i, row, id, trk, vol, mute, minus, plus, nm, label;
  for(i=0;i<rows.children.length;i++){
    row=rows.children[i];
    id=row.getAttribute("data-track");
    trk=trackById(id);
    vol=trk && typeof trk.vol==="number" ? trk.vol : 1;
    nm=row.querySelector(".st-mix-name");
    label=id==="drums" ? tr("studio.kit."+SONGS.kitOf(T.song)) : tr("studio.voice."+SONGS.voiceOf(T.song,id));
    row.querySelector(".st-mix-track").textContent=screenName(id);
    row.querySelector(".st-mix-voice").textContent=label;
    nm.setAttribute("aria-label",tr("studio.voice.change",{track:screenName(id),voice:label}));
    row.querySelector(".st-mix-vol").textContent=tr("studio.mix.vol",{n:Math.round(vol*10)});
    row.querySelector(".st-mix-vol").setAttribute("aria-label",tr("studio.mix.volume",{n:Math.round(vol*10)}));
    row.classList.toggle("muted",!!(trk && trk.mute));
    row.classList.toggle("focus",T.kb && T.screen==="mixer" && i===T.focus);
    mute=row.querySelector(".st-mix-mute");
    mute.textContent=tr("studio.mix.mute.short");
    mute.setAttribute("aria-pressed",trk && trk.mute?"true":"false");
    mute.classList.toggle("on",!!(trk && trk.mute));
    minus=row.querySelector(".st-mix-minus");
    plus=row.querySelector(".st-mix-plus");
    minus.disabled=vol<=0;
    plus.disabled=vol>=1;
  }
}
/* the sound sheet's swing value and tape buttons change without rebuilding the sheet, so a held − or + keeps its timer */
function renderSoundValues(){
  if(!T.song) return;
  var v=$("studio-swing-val"), i, btns=$("studio-tape-levels") ? $("studio-tape-levels").children : [];
  if(v) v.textContent=Math.round(T.song.swing*100)+"%";
  for(i=0;i<btns.length;i++){
    btns[i].classList.toggle("on",Number(btns[i].getAttribute("data-level"))===T.song.tape);
    btns[i].setAttribute("aria-pressed",Number(btns[i].getAttribute("data-level"))===T.song.tape?"true":"false");
  }
  var sh=$("studio-sheet"), slow=sh && sh.querySelector(".st-swing-minus"), fast=sh && sh.querySelector(".st-swing-plus");
  if(slow) slow.disabled=T.song.swing<=SONGS.SWING_MIN;
  if(fast) fast.disabled=T.song.swing>=SONGS.SWING_MAX;
}
function renderAll(){
  build();
  var v=$("v-studio"); if(v) v.setAttribute("data-loaded",T.loaded?"true":"false");
  renderBar(); renderNav(); renderScreens(); renderTabs(); renderGrid(); renderKeys(); renderChords(); renderSong(); renderMixer();
  renderPlay(); renderRec(); renderSheet();
  paintPlaying(true);
  layout();
}
/* ---------- the tour ----------
   Not an LP interface: only this program uses tour(); docs/design/studio.md 11.6. One step is
   {el:function(){ return element }, text:"studio.tour.x", done:"play"|"toggle"|"drum"|null, room?:true}. The screen
   reports the named event with tourEvent(); a null done shows a Next button (Done on the last step). Every step skips.
   room marks a step whose bubble needs space above the grid. Nothing is covered: the target gets an ink outline and
   a speech bubble beside it, and the rest of the screen keeps working. A tap elsewhere never ends the tour. */
function rhythmTour(){
  return [
    {el:function(){ return $("studio-play"); }, text:"studio.tour.play", done:"play"},
    {el:function(){ return $("studio-grid"); }, text:"studio.tour.grid", done:null, room:true},
    {el:function(){ return $("studio-grid"); }, text:"studio.tour.cell", done:"toggle", room:true},
    {el:function(){ return $("studio-tabs"); }, text:"studio.tour.drums", done:"drum"},
    {el:function(){ return $("studio-tempo"); }, text:"studio.tour.tempo", done:null}
  ];
}
/* 12.10: the note screens (bass and melody share one tour), the chord screen and the song screen */
function notesTour(){
  return [
    {el:function(){ return $("studio-grid"); }, text:"studio.tour.n1", done:"note", room:true, below:true},
    {el:function(){ return $("studio-keys-wrap"); }, text:"studio.tour.n2", done:"pitch"},
    {el:function(){ return $("studio-grid"); }, text:"studio.tour.n3", done:null, room:true, below:true}
  ];
}
function chordsTour(){
  return [
    {el:function(){ return $("studio-chord-cells"); }, text:"studio.tour.c1", done:"chord", chords:true, below:true},
    {el:function(){ return $("studio-chord-keys"); }, text:"studio.tour.c2", done:null}
  ];
}
function songTour(){
  return [
    {el:function(){ return $("studio-pat"); }, text:"studio.tour.s1", done:null},
    {el:function(){ return $("studio-chain"); }, text:"studio.tour.s2", done:"slot", chain:true, above:true},
    {el:function(){ return $("studio-add").parentNode; }, text:"studio.tour.s3", done:null}
  ];
}
/* 12.14: the mixer's short tour */
function mixerTour(){
  return [
    {el:function(){ return $("studio-mix-rows").children[0]; }, text:"studio.tour.m1", done:null, below:true},
    {el:function(){ return $("studio-mix-top"); }, text:"studio.tour.m2", done:null, below:true}
  ];
}
/* which tour a screen shows, and the key it is remembered under (bass and melody share "notes") */
function screenTour(s){
  if(s==="drums") return {key:"rhythm", steps:rhythmTour()};
  if(s==="bass"||s==="melody") return {key:"notes", steps:notesTour()};
  if(s==="chords") return {key:"chords", steps:chordsTour()};
  if(s==="song") return {key:"song", steps:songTour()};
  if(s==="mixer") return {key:"mixer", steps:mixerTour()};
  return null;
}
function startTour(){
  var tourDef=T.built ? screenTour(T.screen) : null;
  if(tourDef) tour(tourDef.key,tourDef.steps);
}
function maybeTour(){
  if(!visible() || T.tour || !T.built || !T.loaded || !T.meta) return;
  var tourDef=screenTour(T.screen);
  if(!tourDef) return;
  if(T.meta.toured && T.meta.toured[tourDef.key]) return;
  tour(tourDef.key,tourDef.steps);
}
function tour(screen,steps){
  tourEnd(false);
  if(!steps || !steps.length) return;
  var view=$("v-studio");
  var root=el("div","st-tour"), box=el("div","st-tour-box");
  var text=el("p","st-tour-text");
  var row=el("div","st-tour-btns");
  var skip=el("button","st-tour-skip"), next=el("button","st-tour-next");
  skip.type="button"; next.type="button";
  row.appendChild(skip); row.appendChild(next);
  box.appendChild(text); box.appendChild(row);
  root.appendChild(box);
  view.appendChild(root);
  document.body.classList.add("st-tour-on");
  T.tour={screen:screen, steps:steps, i:0, root:root, box:box, text:text, skip:skip, next:next, hi:null};
  skip.onclick=function(){ tourEnd(true); };
  next.onclick=function(){ tourNext(); };
  tourShow(0);
}
function tourShow(i){
  var t=T.tour;
  if(!t || !t.steps[i]) return;
  t.i=i;
  if(t.hi) t.hi.classList.remove("st-tour-hi");
  /* the kick grid is what steps 2 and 3 are about, so the kick tab is the one picked */
  if(i===2 && T.drum!=="kick") pickDrum("kick",false,false);
  var step=t.steps[i];
  var node=step.el ? step.el() : null;
  t.hi=node || null;
  if(node) node.classList.add("st-tour-hi");
  t.text.textContent=tr(step.text);
  t.skip.textContent=tr("studio.tour.skip");
  t.next.textContent=tr(i===t.steps.length-1 ? "studio.tour.done" : "studio.tour.next");
  /* an action already done when the step starts (playing when step 1 shows) offers Next instead */
  var met=step.done==="play" && T.playing;
  t.next.hidden=!!step.done && !met;
  t.box.style.maxWidth="";      /* the previous step may have narrowed it to clear the play button */
  layout();                     /* grid steps make room for the bubble; others take the normal size back */
  tourPlace();                  /* chord and song screens have no grid, so layout() returns before placing */
}
/* the song tour's chain step needs air above a tall scroll box: keep the chain's rows whole and let the bubble
   sit between the bar and the frame. Any other step, or no tour, gives the chain its normal size back. */
function tourFitChain(){
  var chain=$("studio-chain");
  if(!chain) return;
  chain.style.height="";
  chain.style.marginTop="";
  chain.style.flex="";
  var t=T.tour;
  if(!t || !t.steps[t.i] || !t.steps[t.i].chain) return;
  var view=$("v-studio"), bar=view.querySelector(".st-bar"), song=$("studio-song");
  if(!bar || !song || !t.box) return;
  var cr=chain.getBoundingClientRect(), br=bar.getBoundingClientRect();
  /* the bubble goes above the chain's top edge; the navigation row between the bar and the chain may be covered */
  var need=t.box.offsetHeight+10-(cr.top-br.bottom);
  if(need<=2) return;
  if(need>cr.height-44) need=cr.height-44;      /* keep at least one row of slots */
  if(need<=0) return;
  chain.style.flex="none";
  chain.style.height=(cr.height-need)+"px";
  chain.style.marginTop=need+"px";
}
/* the chord tour frames the two cells from below. Both demo halves are full and the cells fill the board, so
   give the step room under them: keep the cells at the top and push the six keys to the bottom, leaving the
   bubble's height in between. Any other step, or no tour, gives the cells their normal size back. */
function tourFitChords(){
  var cells=$("studio-chord-cells");
  if(!cells) return;
  cells.style.flex="";
  cells.style.height="";
  cells.style.marginBottom="";
  var t=T.tour;
  if(!t || !t.steps[t.i] || !t.steps[t.i].chords) return;
  var keys=$("studio-chord-keys"), board=$("studio-chord-board");
  if(!keys || !board || !t.box) return;
  var cr=cells.getBoundingClientRect(), kr=keys.getBoundingClientRect();
  var height=Math.floor(kr.top-cr.top-10-t.box.offsetHeight);
  if(height<56) height=56;
  cells.style.flex="none";
  cells.style.height=height+"px";
  cells.style.marginBottom="auto";
}
/* bubble above or below the target, against the side with more room inside the view; the triangle points
   at the target's centre and the bubble never sits over the target. A side that would jam the bubble against
   the top bar (or out of the view) gives way to the other side, so the play button stays reachable on the
   short 331x359 screen too. */
function tourPlace(){
  var t=T.tour;
  if(!t || !t.hi) return;
  tourFitChain();
  tourFitChords();
  var view=$("v-studio"), v=view.getBoundingClientRect(), r=t.hi.getBoundingClientRect();
  if(!v.width || !v.height || !r.width) return;
  var box=t.box, w=box.offsetWidth, h=box.offsetHeight, margin=4, gap=10;
  if(!w || !h) return;
  var bar=view.querySelector(".st-bar"), play=$("studio-play");
  var barBottom=bar ? bar.getBoundingClientRect().bottom-v.top : 0;
  var cx=r.left-v.left+r.width/2;
  var left=Math.round(cx-w/2);
  if(left<margin) left=margin;
  if(left>v.width-margin-w) left=Math.round(v.width-margin-w);
  var top=r.top-v.top, bottom=r.bottom-v.top;
  var yAbove=top-gap-h, yBelow=bottom+gap;
  function fits(y){ return y>=margin && y+h<=v.height-margin; }
  var step=t.steps[t.i];
  var above=step && step.above ? true : (step && step.below ? false : top > v.height-bottom);
  var y=above ? yAbove : yBelow;
  /* a step that must keep the navigation row clear never flips sides; a target below the bar never gets
     a bubble on top of the bar if the other side has room */
  if(!(step && (step.above || step.below)) && top>=barBottom && y<barBottom+margin && fits(above ? yBelow : yAbove)){
    above=!above;
    y=above ? yAbove : yBelow;
  } else if(!(step && (step.above || step.below)) && !fits(y) && fits(above ? yBelow : yAbove)){
    above=!above;
    y=above ? yAbove : yBelow;
  }
  if(y<margin) y=margin;
  if(y+h>v.height-margin) y=v.height-margin-h;
  /* if the clamp pushed it over the target, take the other side */
  if(!(step && step.below) && y<bottom && y+h>top){
    var alt=above ? yBelow : yAbove;
    if(alt>=margin && alt+h<=v.height-margin && (alt+h<=top || alt>=bottom)){
      y=alt;
      above=!above;
    }
  }
  y=Math.round(y);
  /* last resort on the tiny screen: slide off the play button rather than sit over it */
  if(play && top>=barBottom){
    var pr=play.getBoundingClientRect();
    var bl=v.left+left, bt=v.top+y;
    if(bl<pr.right && bl+w>pr.left && bt<pr.bottom && bt+h>pr.top){
      var nl=Math.round(pr.right-v.left+6);
      var room=v.width-margin-nl;
      if(nl+w<=v.width-margin){
        left=nl;
      } else if(room>=80){
        /* a narrower bubble rewraps and grows; put it back on the side it came from */
        box.style.maxWidth=room+"px";
        left=nl;
        w=box.offsetWidth;
        h=box.offsetHeight;
        if(y+h>top && y<bottom){
          y=above ? top-gap-h : bottom+gap;
          if(y<margin) y=margin;
          if(y+h>v.height-margin) y=v.height-margin-h;
        }
      }
    }
  }
  box.classList.toggle("st-tour-above",y+h<=top);
  box.classList.toggle("st-tour-below",y>=bottom);
  box.style.left=left+"px";
  box.style.top=y+"px";
  /* the triangle sits on the padding box, hence the 3 px border; 14 px keeps it off the rounded corners */
  var tri=Math.round(cx-left-3), max=w-6-14;
  if(tri<14) tri=14;
  if(tri>max) tri=max;
  box.style.setProperty("--st-tour-tip",tri+"px");
}
function tourNext(){
  var t=T.tour;
  if(!t) return;
  if(t.i>=t.steps.length-1){ tourEnd(true); return; }
  tourShow(t.i+1);
}
function tourEvent(name){
  var t=T.tour;
  if(!t) return;
  var step=t.steps[t.i];
  if(step && step.done===name) tourNext();
}
function tourEnd(seen){
  var t=T.tour;
  if(!t) return;
  T.tour=null;
  if(t.hi) t.hi.classList.remove("st-tour-hi");
  document.body.classList.remove("st-tour-on");
  if(t.root.parentNode) t.root.parentNode.removeChild(t.root);
  tourFitChain();                 /* the song chain takes its normal height back */
  tourFitChords();                /* the chord cells take their normal height back */
  if(seen && T.meta && t.screen){
    T.meta.toured=T.meta.toured || {};
    T.meta.toured[t.screen]=true;
    saveMeta();
  }
  if(visible()) layout();        /* the grid takes its normal size back */
}
/* ---------- sheets: the menu, the new-tape question and the pattern sheet ---------- */
function openSheet(name){
  if(T.sheet==="score" && name!=="score") clearScorePages();
  if(name==="guide") T.guidePage=0;
  T.sheet=name;
  renderSheet();
}
function clearScorePages(){
  scorePageEpoch++;
  T.scorePages=[];
  T.scorePagePick=-1;
}
function appendScorePage(page,epoch){
  if(epoch!=null && epoch!==scorePageEpoch) return false;
  var pages=SCORE_PAGES.appendPage(T.scorePages,page);
  if(!pages){ toast(tr("studio.score.maxpages")); return false; }
  T.scorePages=pages; T.scorePagePick=pages.length-1;
  renderSheet();
  return true;
}
/* a page in four tones, long side at most maxLong; kept on the page (memory only) so a re-render does not dither again */
function scoreTones(page,maxLong,key){
  if(page[key]) return page[key];
  var small=SCORE_PAGES.scaleLuma(page.gray,page.w,page.h,maxLong), lum=new Float32Array(small.gray.length), i;
  for(i=0;i<lum.length;i++) lum[i]=small.gray[i]/255;
  var tones=FINDER.ditherLuma(lum,small.w,small.h,0,0), cv=document.createElement("canvas");
  cv.width=small.w; cv.height=small.h;
  var ctx=cv.getContext("2d"), image=ctx.createImageData(small.w,small.h), data=image.data;
  for(i=0;i<tones.length;i++){
    var tone=LP.TONES[tones[i]];
    data[i*4]=tone[0]; data[i*4+1]=tone[1]; data[i*4+2]=tone[2]; data[i*4+3]=255;
  }
  page[key]={w:small.w,h:small.h,image:image};
  return page[key];
}
/* a fresh canvas each render (a canvas is never drawn onto another one: Safari swaps red and blue on that path) */
function scoreCanvas(page,maxLong,key,cls){
  var t=scoreTones(page,maxLong,key), cv=el("canvas",cls);
  cv.width=t.w; cv.height=t.h; cv.getContext("2d").putImageData(t.image,0,0);
  return cv;
}
function scoreThumb(page){ return scoreCanvas(page,96,"thumb","st-score-thumb-canvas"); }
/* the picked page, big enough to check the framing; the hint while the tray is empty */
function scorePreview(){
  var box=el("div","st-score-preview"); box.id="studio-score-preview";
  var page=T.scorePages[T.scorePagePick];
  if(page) box.appendChild(scoreCanvas(page,720,"big","st-score-preview-canvas"));
  else box.appendChild(el("p","st-score-hint",tr("studio.score.hint")));
  return box;
}
function renderScoreTray(sh){
  var tray=el("div","st-score-tray"), pages=el("div","st-score-pages");
  T.scorePages.forEach(function(page,i){
    var b=el("button","st-score-thumb"+(i===T.scorePagePick?" on":""));
    b.type="button"; b.setAttribute("aria-label",tr("studio.score.page",{n:i+1}));
    b.setAttribute("aria-pressed",i===T.scorePagePick?"true":"false"); b.appendChild(scoreThumb(page));
    b.onclick=function(){ T.scorePagePick=i; renderSheet(); };
    pages.appendChild(b);
  });
  tray.appendChild(pages);
  var actions=el("div","st-score-actions"), top=el("div","st-score-action-row"), shoot=el("button","st-sheet-btn",tr("studio.score.shoot")), imp=el("button","st-sheet-btn",tr("studio.score.import"));
  shoot.type=imp.type="button"; shoot.id="studio-score-shoot"; imp.id="studio-score-import-button";
  shoot.disabled=imp.disabled=T.aiBusy||T.scorePages.length>=SCORE_PAGES.MAX_PAGES;
  shoot.onclick=shootScorePage;
  imp.onclick=function(){ $("studio-score-import").click(); };
  top.appendChild(shoot); top.appendChild(imp); actions.appendChild(top);
  if(T.scorePagePick>=0 && T.scorePagePick<T.scorePages.length){
    var bottom=el("div","st-score-action-row st-score-reorder-row"), left=el("button","st-sheet-btn","‹"), right=el("button","st-sheet-btn","›"), del=el("button","st-sheet-btn",tr("common.delete"));
    left.type=right.type=del.type="button";
    left.id="studio-score-left"; right.id="studio-score-right"; del.id="studio-score-delete";
    left.setAttribute("aria-label",tr("studio.score.left")); right.setAttribute("aria-label",tr("studio.score.right"));
    left.disabled=T.aiBusy||T.scorePagePick===0; right.disabled=T.aiBusy||T.scorePagePick===T.scorePages.length-1; del.disabled=T.aiBusy;
    left.onclick=function(){ moveScorePage(-1); }; right.onclick=function(){ moveScorePage(1); };
    del.onclick=deleteScorePage;
    bottom.appendChild(left); bottom.appendChild(right); bottom.appendChild(del); actions.appendChild(bottom);
  }
  tray.appendChild(actions); sh.appendChild(tray);
}
function moveScorePage(delta){
  T.scorePages=SCORE_PAGES.movePage(T.scorePages,T.scorePagePick,delta);
  T.scorePagePick=SCORE_PAGES.moveIndex(T.scorePagePick,delta,T.scorePages.length);
  renderSheet();
}
function deleteScorePage(){
  if(T.scorePagePick<0 || T.aiBusy) return;
  T.scorePages=T.scorePages.slice(); T.scorePages.splice(T.scorePagePick,1);
  T.scorePagePick=T.scorePages.length?Math.min(T.scorePagePick,T.scorePages.length-1):-1;
  renderSheet();
}
function scoreJpegs(){
  return T.scorePages.map(function(page){
    var cv=document.createElement("canvas"); cv.width=page.w; cv.height=page.h;
    var ctx=cv.getContext("2d"), image=ctx.createImageData(page.w,page.h);
    image.data.set(SCORE_PAGES.grayRgba(page.gray));
    ctx.putImageData(image,0,0);
    var url=cv.toDataURL("image/jpeg",0.8);
    cv.width=cv.height=1;
    return url;
  });
}
function scoreImageFile(file){
  return new Promise(function(resolve,reject){
    if(file.type && file.type.indexOf("image/")!==0){ reject(new Error("not an image")); return; }
    var url;
    try{ url=URL.createObjectURL(file); }catch(e){ reject(e); return; }
    var image=new Image();
    function revoke(){ try{ URL.revokeObjectURL(url); }catch(e){} }
    image.onerror=function(){ revoke(); reject(new Error("image decode failed")); };
    image.onload=function(){
      try{
        var size=SCORE_PAGES.scaleSize(image.naturalWidth||image.width,image.naturalHeight||image.height,1600);
        var cv=document.createElement("canvas"); cv.width=size.w; cv.height=size.h;
        var ctx=cv.getContext("2d",{willReadFrequently:true});
        ctx.drawImage(image,0,0,size.w,size.h);
        var rgba=ctx.getImageData(0,0,size.w,size.h).data;
        resolve({w:size.w,h:size.h,gray:SCORE_PAGES.rgbaLuma(rgba)});
      }catch(e){ reject(e); }
      finally{ revoke(); }
    };
    image.src=url;
  });
}
function importScorePages(){
  var input=$("studio-score-import"), files=Array.prototype.slice.call(input.files||[]), epoch=scorePageEpoch, maxToast=false, imageToast=false;
  input.value="";
  files.reduce(function(chain,file){
    return chain.then(function(){
      if(epoch!==scorePageEpoch || T.sheet!=="score") return;
      if(T.scorePages.length>=SCORE_PAGES.MAX_PAGES){ if(!maxToast){ toast(tr("studio.score.maxpages")); maxToast=true; } return; }
      return scoreImageFile(file).then(function(page){ appendScorePage(page,epoch); },function(){
        if(epoch===scorePageEpoch && T.sheet==="score" && !imageToast){ toast(tr("studio.score.imagefail")); imageToast=true; }
      });
    });
  },Promise.resolve());
}
function shootScorePage(){
  if(!LP.snap || !LP.snap.supported()){ toast(tr("snap.none")); return; }
  var epoch=scorePageEpoch;
  LP.snap.open({name:tr("studio.score.finder"),size:"large",keep:true,
    owner:function(){ return visible() && T.sheet==="score" && epoch===scorePageEpoch; },
    done:function(result,frame){
      if(!result || !frame || T.sheet!=="score" || epoch!==scorePageEpoch) return;
      appendScorePage(frame,epoch);
    }});
}
$("studio-score-import").onchange=importScorePages;
function closeSheet(){
  if(T.sheet==="score"){ clearScorePages(); T.sheet="ai"; renderSheet(); return; }
  if(T.sheet==="new"||T.sheet==="demo"||T.sheet==="pop"){ T.sheet="menu"; renderSheet(); return; }
  if(T.sheet==="editmenu"||T.sheet==="filemenu"){ T.sheet="menu"; renderSheet(); return; }
  if(T.sheet==="copyask"){ T.sheet="copy"; renderSheet(); return; }
  if(T.sheet==="patname"){ T.sheet="pattern"; renderSheet(); return; }
  if(T.sheet==="rename"||T.sheet==="projdel"||T.sheet==="templateask"||T.sheet==="renamefolder"||T.sheet==="folderdel"||T.sheet==="copiesdel"){ T.sheet="folder"; renderSheet(); return; }
  if(T.sheet==="folder"){ T.sheet="projects"; renderSheet(); return; }
  if(T.sheet==="newfolder"){ T.sheet="projects"; renderSheet(); return; }
  if(T.sheet==="versionask"){ T.sheet="versions"; renderSheet(); return; }
  if(T.sheet==="importask"){ T.importData=null; T.sheet=""; renderSheet(); return; }
  if(T.sheet){ T.sheet=""; renderSheet(); }
}
/* the five pages of the cross-screen guide (12.15); each page is one idea and one thing to try */
function guidePages(){
  return [
    {title:"studio.guide.1.t",body:"studio.guide.1.b"},
    {title:"studio.guide.2.t",body:"studio.guide.2.b"},
    {title:"studio.guide.3.t",body:"studio.guide.3.b"},
    {title:"studio.guide.4.t",body:"studio.guide.4.b"},
    {title:"studio.guide.5.t",body:"studio.guide.5.b"}
  ];
}
function sheetRow(ul,label,small,onclick){
  var li=el("li");
  li.appendChild(el("span","",label));
  if(small) li.appendChild(el("small","",small));
  li.onclick=onclick;
  ul.appendChild(li);
  return li;
}
function sheetHead(text){
  var head=el("p","sheet-title st-sheet-head");
  head.appendChild(el("span","",text));
  $("studio-sheet").appendChild(head);
  sheetClose(head);
  return head;
}
function sheetClose(head){
  var b=el("button","st-sheet-close","");
  b.type="button";
  b.textContent=tr("studio.back");
  b.setAttribute("aria-label",tr("studio.back"));
  b.onclick=closeSheet;
  head.appendChild(b);
  return b;
}
function patternHasNotes(p){
  return !!(T.song && !SONGS.patternEmpty(T.song,p));
}
/* the existing patterns plus the next empty one, the one being shown (or the slot's own) inverted, a dot when the
   pattern has notes. Six columns; the grid scrolls inside the sheet. Shared by the pattern sheet, its copy question
   and the slot sheet. */
function patternButtons(click,current){
  var grid=el("div","st-pat-grid"), i, b, at=current==null ? T.pat : current;
  var existing=T.song && Array.isArray(T.song.patterns) ? T.song.patterns.length : 0;
  var count=Math.min(SONGS.PATTERNS_MAX, existing+1);
  for(i=0;i<count;i++){
    (function(p){
      b=el("button","st-pat-btn"+(p===at?" on":""));
      b.type="button";
      b.setAttribute("data-pat",String(p));
      b.appendChild(el("span","",patLabel(p)));
      if(patternHasNotes(p)) b.appendChild(el("i","st-dot on"));
      b.onclick=function(){ click(p); };
      grid.appendChild(b);
    })(i);
  }
  return grid;
}
/* 12.16: the assistant sheet. The quick commands work with no key; a longer request goes to the AI line and comes
   back as a preview, never straight into the song. */
function aiState(){
  return LP.ai && LP.ai.on("studio") ? tr("studio.ai.on",{line: LP.ai.line("studio").name}) : tr("studio.ai.off");
}
/* the progress under the input (12.19.7): the stage in plain words, the card once it is drawn, and the same line of
   communication as the scripts page. One clock for the whole job; a 1 s interval only rewrites these three text nodes,
   so the input never loses focus to a re-render. */
function aiClock(ms){ var t=Math.floor(Math.max(0,ms)/1000); return Math.floor(t/60)+":"+LP.pad2(t%60); }
function setAiText(id,text){
  var e=$(id);
  if(e && e.textContent!==text) e.textContent=text;
}
function aiSignalLine(){
  var now=Date.now(), q=T.aiSig, t=aiClock(now-T.aiT0), quiet=Math.floor((now-T.aiLast)/1000);
  var line=!q ? tr("scripts.gen.dial",{t:t})
    : q.phase==="write" ? tr("scripts.gen.busy",{n:q.text,t:t})
    : q.phase==="think" ? tr("scripts.gen.think",{n:q.think,t:t})
    : tr("scripts.gen.wait",{t:t});
  if(q && quiet>=10) line+=" · "+tr("scripts.gen.quiet",{s:quiet});
  return (T.aiMark ? "▮ " : "▯ ")+line;
}
function aiStageText(st){
  var v=st.vars||{};
  if(st.id==="score") return tr(st.n===2?"studio.score.stage2":"studio.score.stage");
  if(st.id==="card") return tr("studio.ai.stage.card");
  if(st.id==="plan") return tr("studio.ai.stage.plan");
  if(st.id==="lay") return tr("studio.ai.stage.lay");
  if(st.id==="melody") return tr("studio.ai.stage.melody",{section:tr("studio.ai.sec."+(v.section||"verse")),n:st.n,of:st.of});
  if(st.id==="listen") return tr("studio.ai.stage.listen");
  if(st.id==="read") return tr("studio.ai.stage.read");
  if(st.id==="edit") return tr("studio.ai.stage.edit",{turn:v.turn!=null?v.turn:st.n});
  if(st.id==="check") return tr("studio.ai.stage.check");
  if(st.id==="retry") return tr("studio.ai.stage.retry",{n:st.n,of:st.of});
  if(st.id==="trouble") return tr("studio.ai.stage.trouble");
  return "";
}
function paintAiProgress(){
  setAiText("studio-ai-card",T.aiCard);
  setAiText("studio-ai-stage",T.aiStage);
  if(T.aiBusy) setAiText("studio-ai-link",aiSignalLine());
}
function aiStage(st){
  var v=st.vars||{};
  if(st.id==="card") T.aiCard=tr(v.own ? "studio.ai.style" : "studio.ai.card",{card:v.card,key:v.key,scale:tr("studio.scale."+v.scale),bpm:v.bpm});
  T.aiStage=aiStageText(st);
  paintAiProgress();
}
function aiTroubleAnswer(yes){
  var t=T.aiTrouble;
  if(!t) return;
  T.aiTrouble=null;
  if(yes) T.aiLast=Date.now();
  t.resolve(yes);
  renderSheet();
}
function aiStopJob(){
  if(T.aiTrouble) aiTroubleAnswer(false);
  if(T.aiJob && T.aiJob.stop) T.aiJob.stop();
}
function isAiDraft(pv){
  return !!(pv && (pv.song || pv.draft || (pv.ops && pv.ops.some(function(o){ return o && o.op==="replaceSong"; }))));
}
function scoreLostText(code){
  var m;
  if((m=/^beat:(\d+)\.(\d+)$/.exec(code))) return tr("studio.score.lost.beat",{bar:m[1],beat:m[2]});
  if((m=/^chord:(.*)>none$/.exec(code))) return tr("studio.score.lost.skip",{from:m[1]});
  if((m=/^chord:(.*)>(.*)$/.exec(code))) return tr("studio.score.lost.chord",{from:m[1],to:m[2]});
  if((m=/^bars:(\d+)$/.exec(code))) return tr("studio.score.lost.bars",{n:Math.max(0,Number(m[1])-1)});
  if(code==="nochords") return tr("studio.score.lost.nochords");
  if((m=/^note:capo:(\d+)$/.exec(code))) return tr("studio.score.note.capo",{n:m[1]});
  if((m=/^note:shift:([+-]\d+)$/.exec(code))) return tr("studio.score.note.shift",{n:m[1]});
  if(code==="note:arp") return tr("studio.score.note.arp");
  return "";
}
function renderAiSheet(sh){
  var head=sheetHead(tr("studio.ai.title")), i;
  head.className+=" st-sheet-head";
  if(aiPreviewStale(T.aiPreview)) T.aiPreview=null;
  if(T.aiPreview){
    var pr=el("div","st-ai-preview");
    pr.appendChild(el("p","st-ai-reply",T.aiPreview.reply||tr("studio.ai.done")));
    if(T.aiPreview.card) pr.appendChild(el("p","st-ai-card",T.aiPreview.card));
    if(Array.isArray(T.aiPreview.lost)){
      var lost=T.aiPreview.lost, shown=0, li;
      for(i=0;i<lost.length&&shown<3;i++){
        li=scoreLostText(lost[i]);
        if(li){ pr.appendChild(el("p","st-ai-card",li)); shown++; }
      }
      if(lost.length>shown) pr.appendChild(el("p","st-ai-card",tr("studio.score.lost.more",{n:lost.length-shown})));
    }
    pr.appendChild(el("p","st-sheet-label",isAiDraft(T.aiPreview)?tr("studio.ai.newtape"):tr("studio.ai.ops",{n:(T.aiPreview.ops||[]).length})));
    sh.appendChild(pr);
    var arow=el("div","st-sheet-row");
    if((T.aiPreview.ops&&T.aiPreview.ops.length) || isAiDraft(T.aiPreview)){
      var apply=el("button","st-sheet-btn",""); apply.type="button"; apply.textContent=tr("studio.ai.apply");
      apply.onclick=function(){ applyAiPreview(true); };
      arow.appendChild(apply);
    }
    var drop=el("button","st-sheet-btn",""); drop.type="button"; drop.textContent=tr("studio.ai.drop");
    drop.onclick=function(){ T.aiPreview=null; renderSheet(); };
    arow.appendChild(drop);
    sh.appendChild(arow);
    var brow=el("div","st-sheet-row");
    var back=el("button","st-sheet-btn",""); back.type="button"; back.textContent=tr("studio.ai.retry");
    back.onclick=function(){ T.aiPreview=null; renderSheet(); };
    brow.appendChild(back);
    sh.appendChild(brow);
    return;
  }
  /* the user says which way a request goes by the button they press: edit this tape, or write a new one (decisions.md
     section 57) */
  if(!T.aiBusy) sh.appendChild(el("p","st-sheet-label",tr("studio.ai.hint")));
  /* a few lines that scroll inside: a request can be a paragraph (owner, 2026-10-31). Return makes a new line; the
     send button sends, and Ctrl/Cmd+Return too on a keyboard. */
  var input=el("textarea","st-name st-ai-input");
  input.rows=3;
  input.maxLength=600;
  input.id="studio-ai-input";
  input.placeholder=tr("studio.ai.placeholder");
  input.value=T.aiNote||"";
  input.disabled=T.aiBusy;
  /* Ctrl/Cmd+Return does what the first button does: edit this tape */
  input.onkeydown=function(e){ if(e.key==="Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); askAi(input.value,"edit"); } };
  sh.appendChild(input);
  if(T.aiBusy){
    var prog=el("div","st-ai-progress");
    var cardLine=el("p","st-ai-card",T.aiCard); cardLine.id="studio-ai-card";
    var stageLine=el("p","st-ai-stage",T.aiStage); stageLine.id="studio-ai-stage";
    var linkLine=el("p","st-ai-link",""); linkLine.id="studio-ai-link";
    prog.appendChild(cardLine); prog.appendChild(stageLine); prog.appendChild(linkLine);
    prog.appendChild(el("p","st-ai-stay",tr("studio.ai.stay")));
    sh.appendChild(prog);
    paintAiProgress();
    /* the line stayed down after the automatic retries: the user chooses, and what is done so far waits (12.20.7) */
    if(T.aiTrouble){
      var tb=el("div","st-ai-trouble");
      tb.appendChild(el("p","st-sheet-label",tr("studio.ai.trouble",{why:T.aiTrouble.why})));
      var trow=el("div","st-sheet-row");
      var again=el("button","st-sheet-btn",""); again.type="button"; again.id="studio-ai-again"; again.textContent=tr("studio.ai.trouble.again");
      again.onclick=function(){ aiTroubleAnswer(true); };
      var quit=el("button","st-sheet-btn",""); quit.type="button"; quit.id="studio-ai-quit"; quit.textContent=tr("studio.ai.trouble.stop");
      quit.onclick=function(){ aiTroubleAnswer(false); };
      trow.appendChild(again); trow.appendChild(quit);
      tb.appendChild(trow);
      sh.appendChild(tb);
    }
  }
  var row=el("div","st-sheet-row");
  var sendBtn=function(id,label,mode){
    var b=el("button","st-sheet-btn",""); b.type="button"; b.id=id; b.textContent=tr(label);
    b.onclick=function(){ askAi(input.value,mode); };
    row.appendChild(b);
  };
  /* while the AI works only 停 stays in the row: three buttons would not fit 331 px in English */
  if(!T.aiBusy){
    sendBtn("studio-ai-edit","studio.ai.send.edit","edit");
    sendBtn("studio-ai-new","studio.ai.send.new","new");
  }
  if(T.aiBusy){
    var stop=el("button","st-sheet-btn",""); stop.type="button"; stop.textContent=tr("studio.ai.stop");
    stop.onclick=aiStopJob;
    row.appendChild(stop);
  }
  sh.appendChild(row);
  if(LP.ai && LP.ai.on("studio")){
    var readRow=el("div","st-sheet-row"), read=el("button","st-sheet-btn","");
    read.type="button"; read.textContent=tr("studio.score.row"); read.disabled=T.aiBusy;
    read.onclick=function(){ openSheet("score"); };
    readRow.appendChild(read); sh.appendChild(readRow);
  }
  var chips=el("div","st-ai-chips");
  var chip=function(label,text,mode){
    var b=el("button","st-ai-chip",label); b.type="button";
    b.disabled=T.aiBusy;
    b.onclick=function(){ askAi(text,mode); };
    chips.appendChild(b);
  };
  chip(tr("studio.ai.chip.faster"),tr("studio.ai.chip.faster"),"edit");
  chip(tr("studio.ai.chip.swing"),tr("studio.ai.chip.swing"),"edit");
  chip(tr("studio.ai.chip.skeleton"),tr("studio.ai.chip.skeleton"),"new");
  sh.appendChild(chips);
  if(!T.aiBusy){
    var state=el("p","st-sheet-label st-ai-state",aiState());
    state.id="studio-ai-state";
    sh.appendChild(state);
  }
}
function renderScoreSheet(sh){
  sheetHead(tr("studio.score.title"));
  var body=el("div","st-score-content");
  body.appendChild(scorePreview());
  renderScoreTray(body);
  /* the user's notes on this score (decisions.md section 73): typed, or said through the phone keyboard's own dictation;
     kept while the program runs so a second reading has them, never stored */
  var note=el("textarea","st-name st-ai-input st-score-note");
  note.rows=2; note.maxLength=300; note.id="studio-score-note";
  note.placeholder=tr("studio.score.note.placeholder");
  note.setAttribute("aria-label",tr("studio.score.note"));
  note.value=T.scoreNote||""; note.disabled=T.aiBusy;
  note.oninput=function(){ T.scoreNote=note.value; };
  body.appendChild(note);
  if(T.aiBusy){
    var prog=el("div","st-ai-progress");
    var cardLine=el("p","st-ai-card",""); cardLine.id="studio-ai-card";
    var stageLine=el("p","st-ai-stage",T.aiStage); stageLine.id="studio-ai-stage";
    var linkLine=el("p","st-ai-link",""); linkLine.id="studio-ai-link";
    prog.appendChild(cardLine); prog.appendChild(stageLine); prog.appendChild(linkLine);
    prog.appendChild(el("p","st-ai-stay",tr("studio.ai.stay")));
    body.appendChild(prog);
    if(T.aiTrouble){
      var tb=el("div","st-ai-trouble"), trow=el("div","st-sheet-row");
      tb.appendChild(el("p","st-sheet-label",tr("studio.ai.trouble",{why:T.aiTrouble.why})));
      var again=el("button","st-sheet-btn",tr("studio.ai.trouble.again")); again.type="button"; again.onclick=function(){ aiTroubleAnswer(true); };
      var quit=el("button","st-sheet-btn",tr("studio.ai.trouble.stop")); quit.type="button"; quit.onclick=function(){ aiTroubleAnswer(false); };
      trow.appendChild(again); trow.appendChild(quit); tb.appendChild(trow); body.appendChild(tb);
    }
  }
  sh.appendChild(body);
  if(T.aiBusy) paintAiProgress();
  var row=el("div","st-sheet-row"), read=el("button","st-sheet-btn","");
  read.type="button"; read.id="studio-score-read"; read.textContent=tr("studio.score.read"); read.disabled=T.aiBusy||!T.scorePages.length;
  read.onclick=function(){ askScore("",note.value); };
  if(T.aiBusy){
    var stop=el("button","st-sheet-btn",""); stop.type="button"; stop.textContent=tr("studio.ai.stop");
    stop.onclick=aiStopJob; row.appendChild(stop);
  }
  var back=el("button","st-sheet-btn",""); back.type="button"; back.textContent=tr("studio.score.back");
  back.onclick=function(){ closeSheet(); };
  row.insertBefore(read,row.firstChild); row.appendChild(back); sh.appendChild(row);
}
/* an edit preview belongs to the tape it was asked of; after another tape was opened, or this one cleared, its changes
   would land on the wrong music (#444). A draft is a new tape of its own and fits any time. */
function aiPreviewStale(pv){
  return !!(pv && !isAiDraft(pv) && pv.gen!==T.tapeGen);
}
function applyAiPreview(play){
  var pv=T.aiPreview;
  if(!pv || !T.loaded || !T.song) return;
  if(aiPreviewStale(pv)){ T.aiPreview=null; toast(tr("studio.ai.stale")); renderSheet(); return; }
  if(!(pv.ops&&pv.ops.length) && !isAiDraft(pv)){ toast(pv.reply||tr("studio.ai.done")); return; }
  var out=pv.song ? {song:pv.song} : EDIT.applyAll(T.song,pv.ops||[]);
  if(out.error){ toast(tr("studio.ai.bad")); return; }
  if(isAiDraft(pv)){
    var song=out.song, id=LP.uid();
    writeProject(id,song).then(function(ok){
      if(!ok) return;
      T.aiPreview=null;
      T.aiNote="";
      installSong(song,id,[]);
      toast(tr("studio.ai.newdone"));
      if(play) listenFromTop();
    });
    return;
  }
  saveVersion(tr("studio.ai.before"));
  T.aiPreview=null;
  T.aiNote="";
  /* the whole song changes, as with undo or a restored version: the transport stops first, so a new tempo or tape
     colour is never played against the old timeline and 采用并试听 starts from the top (#449) */
  if(T.rec!=="off") stopRecording();
  if(T.playing) stopPlay();
  T.song=out.song;
  clampCursors();
  T.painted=null;
  touch();
  T.sheet="";
  renderAll();
  toast(tr("studio.ai.applied"));
  if(play) listenFromTop();
}
/* "Use and listen" plays the whole song from its first bar on the song screen, not the one pattern the user happened to
   be on (owner, 2026-10-30). The screen's tour is skipped: it would cover the song as it starts. */
function listenFromTop(){
  T.slot=0;
  screenTo("song");
  renderAll();
  startPlay();
}
/* mode: "edit" changes the open tape (undoable, a version before it), "new" writes a new tape as a draft; the button
   the user pressed decides, never the words (decisions.md section 57) */
function askAi(text,mode){
  text=String(text==null?"":text).trim();
  if(mode!=="edit") mode="new";
  if(!text || T.aiBusy) return;
  T.aiNote=text;
  /* every request goes to the AI: the local phrase matcher read "a 12-bar blues in E major" as "change the key to E
     major" and did it (owner, 2026-10-31), so it was removed */
  if(!LP.ai || !LP.ai.on("studio")){
    if(mode==="new") toast(tr("studio.ai.nokey.template"));
    else toast(tr("studio.ai.nokey"));
    renderSheet();
    return;
  }
  T.aiBusy=true;
  T.aiPreview=null;
  T.aiCard=""; T.aiStage=""; T.aiSig=null; T.aiMark=false;
  T.aiT0=T.aiLast=Date.now();
  var gen=T.tapeGen;
  renderSheet();
  function onSignal(s){
    T.aiSig=s; T.aiLast=Date.now(); T.aiMark=!T.aiMark;
    paintAiProgress();
  }
  function ask(messages){ return LP.ai.ask({messages:messages,onSignal:onSignal,use:"studio"}); }
  function onStage(st){ aiStage(st); }
  function onTrouble(e){
    return new Promise(function(resolve){
      T.aiTrouble={resolve:resolve, why:LP.ai.err?LP.ai.err(e,"studio"):""};
      LP.sfx("err");
      if(T.sheet==="ai"||T.sheet==="score") renderSheet();
      else toast(tr("studio.ai.trouble.toast"));
    });
  }
  var job=mode==="new"
    ? H.skeleton({text:text,ask:ask,onStage:onStage,onTrouble:onTrouble})
    : H.edit({song:T.song,focus:{screen:T.screen,pattern:T.pat,slot:T.slot},text:text,ask:ask,onStage:onStage,onTrouble:onTrouble});
  T.aiJob=job;
  if(T.aiTick) clearInterval(T.aiTick);
  T.aiTick=setInterval(paintAiProgress,1000);
  awake();
  function end(){
    if(T.aiTick){ clearInterval(T.aiTick); T.aiTick=0; }
    T.aiJob=null;
    T.aiBusy=false;
    awake();
  }
  job.then(function(res){
    end();
    T.aiPreview={reply:res.reply||tr("studio.ai.done"),ops:res.ops||[],draft:!!res.draft,card:T.aiCard,gen:gen};
    T.aiNote=text;
    /* another tape was opened while the AI worked: its edit is for the tape that is gone */
    if(aiPreviewStale(T.aiPreview)){ T.aiPreview=null; toast(tr("studio.ai.stale")); renderSheet(); return; }
    /* the sheet may have been closed while the AI worked: the preview waits in it */
    if(T.sheet!=="ai") toast(tr("studio.ai.ready"));
    renderSheet();
  },function(e){
    var code=e && e.code;
    end();
    T.aiNote=text;
    toast(code==="stopped" ? tr("studio.ai.stopped")
      : code==="unreadable" ? tr("studio.ai.unread")
      : code==="tools" ? tr("studio.ai.bad")
      : tr("studio.ai.fail",{why:LP.ai.err?LP.ai.err(e,"studio"):""}));
    renderSheet();
  });
}
function askScore(text,note){
  text=String(text==null?"":text).trim();
  note=String(note==null?"":note).trim();
  if((!text && !T.scorePages.length) || T.aiBusy) return;
  var images=[];
  try{ if(T.scorePages.length) images=scoreJpegs(); }
  catch(e){ toast(tr("studio.score.fail")); return; }
  /* pictures need a line that can see; words can go down the studio line */
  var use=images.length ? "score" : "studio";
  if(!LP.ai || !LP.ai.on(use)){ toast(tr(use==="score" ? "ai.novision" : "studio.ai.nokey")); return; }
  T.scoreText=text; T.scoreNote=note; T.aiBusy=true; T.aiPreview=null; T.aiCard=""; T.aiStage=""; T.aiSig=null; T.aiMark=false;
  T.aiTrouble=null; T.aiT0=T.aiLast=Date.now();
  renderSheet();
  function onSignal(s){ T.aiSig=s; T.aiLast=Date.now(); T.aiMark=!T.aiMark; paintAiProgress(); }
  function ask(messages){
    return LP.ai.ask({messages:messages,onSignal:onSignal,use:use});
  }
  function onStage(st){ aiStage(st); }
  function onTrouble(e){
    return new Promise(function(resolve){
      T.aiTrouble={resolve:resolve,why:LP.ai.err?LP.ai.err(e,use):""};
      LP.sfx("err");
      if(T.sheet==="ai"||T.sheet==="score") renderSheet();
      else toast(tr("studio.ai.trouble.toast"));
    });
  }
  var job=H.readScore({text:text,images:images,note:note,ask:ask,onStage:onStage,onTrouble:onTrouble,now:Date.now()});
  T.aiJob=job;
  if(T.aiTick) clearInterval(T.aiTick);
  T.aiTick=setInterval(paintAiProgress,1000); awake();
  function end(){ if(T.aiTick){clearInterval(T.aiTick);T.aiTick=0;} T.aiJob=null; T.aiBusy=false; T.aiTrouble=null; awake(); }
  job.then(function(res){
    end();
    clearScorePages();
    T.aiPreview={reply:tr("studio.score.done",{n:res.bars}),song:res.song,lost:res.lost||[],bars:res.bars,draft:true,ops:[]};
    if(T.sheet==="score") T.sheet="ai";
    else if(T.sheet!=="ai") toast(tr("studio.ai.ready"));
    renderSheet();
  },function(e){
    var code=e&&e.code; end();
    toast(code==="stopped"?tr("studio.ai.stopped"):code==="unreadable"?tr("studio.score.fail"):
      tr("studio.ai.fail",{why:LP.ai.err?LP.ai.err(e,use):""}));
    renderSheet();
  });
}
function renderSheet(){
  if(!T.built) return;
  if(renderedSheet==="score" && T.sheet!=="score" && T.scorePages.length) clearScorePages();
  renderedSheet=T.sheet;
  var sh=$("studio-sheet"), i;
  sh.hidden=!T.sheet;
  /* a sheet owns the screen while it is open: the bubble and the frame step aside, then come back */
  var view=$("v-studio");
  if(view) view.classList.toggle("st-sheet-open",!!T.sheet);
  if(T.tour) layout();
  sh.textContent="";
  if(!T.sheet) return;
  if(T.sheet==="menu"){
    sheetHead(tr("studio.title"));
    var ul=el("ul","lcd-menu st-menu");
    var undoRow=sheetRow(ul,tr("studio.undo"),"",function(){ undo(); });
    if(!T.history.length){ undoRow.className="disabled"; undoRow.setAttribute("aria-disabled","true"); undoRow.onclick=null; }
    var redoRow=sheetRow(ul,tr("studio.redo"),"",function(){ redo(); });
    if(!T.redo.length){ redoRow.className="disabled"; redoRow.setAttribute("aria-disabled","true"); redoRow.onclick=null; }
    if(T.loaded) sheetRow(ul,tr("studio.proj.library"),T.song&&T.song.name?T.song.name:tr("studio.proj.unnamed"),function(){ openSheet("projects"); loadProjects(); });
    if(T.loaded) sheetRow(ul,tr("studio.menu.edit"),"",function(){ openSheet("editmenu"); });
    if(T.loaded) sheetRow(ul,tr("studio.menu.file"),"",function(){ openSheet("filemenu"); });
    sheetRow(ul,tr("studio.guide"),"",function(){ openSheet("guide"); });
    sheetRow(ul,tr("studio.tour.replay"),"",function(){ closeSheet(); startTour(); });
    if(T.loaded) sheetRow(ul,tr("studio.ai.open"),"",function(){ openSheet("ai"); });
    sh.appendChild(ul);
    return;
  }
  if(T.sheet==="editmenu"){
    var eh=sheetHead(tr("studio.menu.edit"));
    eh.className+=" st-sheet-head";
    var eul=el("ul","lcd-menu");
    if(T.meta) sheetRow(eul,tr(T.meta.deep?"studio.deep.on":"studio.deep.off"),"",function(){ toggleDeep(); });
    if(T.loaded) sheetRow(eul,tr("studio.versions"),String(T.versions.length),function(){
      if(T.versionsFail && T.id) loadVersions(T.id);      /* a failed read is tried again, not left on 读取中 */
      openSheet("versions");
    });
    var clearTrackNow=screenTrack();
    if(T.song && T.loaded && clearTrackNow) sheetRow(eul,tr("studio.clear.track",{track:screenName(clearTrackNow)}),"",function(){ clearCurrentTrack(); });
    if(T.loaded) sheetRow(eul,tr("studio.clear.tape"),"",function(){ openSheet("new"); });
    sh.appendChild(eul);
    return;
  }
  if(T.sheet==="filemenu"){
    var fh2=sheetHead(tr("studio.menu.file"));
    fh2.className+=" st-sheet-head";
    var ful=el("ul","lcd-menu");
    if(T.song && T.loaded) sheetRow(ful,tr("studio.export.json"),"JSON",function(){ exportJson(); });
    if(T.song && T.loaded) sheetRow(ful,tr("studio.export.midi"),"MIDI",function(){ exportMidi(); });
    if(T.song && T.loaded) sheetRow(ful,tr("studio.export"),"WAV",function(){ exportWav(); });
    if(T.loaded && T.metaOk) sheetRow(ful,tr("studio.import.json"),"JSON",function(){ $("studio-import-json").click(); });
    if(T.loaded) sheetRow(ful,tr("studio.workspace.export"),"ZIP",function(){ exportWorkspace(); });
    if(T.loaded) sheetRow(ful,tr("studio.workspace.import"),"ZIP",function(){ $("studio-import-file").click(); });
    sh.appendChild(ful);
    return;
  }
  if(T.sheet==="new"){
    sheetHead(tr("studio.title"));
    var ask=el("div","st-ask");
    ask.appendChild(el("p","",tr("studio.new.ask")));
    var row=el("div","row");
    var yes=el("button","btn","");
    yes.type="button";
    yes.textContent=tr("studio.confirm");
    yes.onclick=function(){ newTape(); };
    var no=el("button","btn ghost","");
    no.type="button";
    no.textContent=tr("common.cancel");
    no.onclick=function(){ closeSheet(); };
    row.appendChild(yes); row.appendChild(no);
    ask.appendChild(row);
    sh.appendChild(ask);
    return;
  }
  if(T.sheet==="demo"){
    sheetHead(tr("studio.title"));
    var askDemo=el("div","st-ask");
    askDemo.appendChild(el("p","",tr("studio.demo.ask")));
    var drow=el("div","row");
    var dyes=el("button","btn","");
    dyes.type="button";
    dyes.textContent=tr("studio.confirm");
    dyes.onclick=function(){ demoTape(); };
    var dno=el("button","btn ghost","");
    dno.type="button";
    dno.textContent=tr("common.cancel");
    dno.onclick=function(){ closeSheet(); };
    drow.appendChild(dyes); drow.appendChild(dno);
    askDemo.appendChild(drow);
    sh.appendChild(askDemo);
    return;
  }
  if(T.sheet==="pop"){
    sheetHead(tr("studio.pop"));
    var askPop=el("div","st-ask");
    askPop.appendChild(el("p","",tr("studio.pop.ask")));
    var prow=el("div","row");
    var pyes=el("button","btn","");
    pyes.type="button";
    pyes.textContent=tr("studio.confirm");
    pyes.onclick=function(){ popTape(); };
    var pno=el("button","btn ghost","");
    pno.type="button";
    pno.textContent=tr("common.cancel");
    pno.onclick=function(){ closeSheet(); };
    prow.appendChild(pyes); prow.appendChild(pno);
    askPop.appendChild(prow);
    sh.appendChild(askPop);
    return;
  }
  if(T.sheet==="pattern"){
    sheetHead(tr("studio.pat.label",{p:patLabel(T.pat)}));
    sh.appendChild(patternButtons(function(p){
      T.sheet="";
      if(!setPat(p)) renderSheet();       /* before the read lands this is not an edit: just close the sheet */
    }));
    var copy=el("button","st-sheet-btn","");
    copy.type="button";
    copy.textContent=tr("studio.pat.copy",{p:patLabel(T.pat)});
    copy.onclick=function(){ openSheet("copy"); };
    var rename=el("button","st-sheet-btn","");
    rename.type="button";
    rename.textContent=tr("studio.pat.rename");
    rename.onclick=function(){ openSheet("patname"); };
    var brow=el("div","st-sheet-row");
    brow.appendChild(copy);
    brow.appendChild(rename);
    sh.appendChild(brow);
    var back=el("button","st-sheet-btn","");
    back.type="button";
    back.textContent=tr("studio.back");
    back.onclick=function(){ closeSheet(); };
    var brow2=el("div","st-sheet-row");
    brow2.appendChild(back);
    sh.appendChild(brow2);
    return;
  }
  if(T.sheet==="patname"){
    sheetHead(tr("studio.pat.name.title"));
    var pn=el("input","st-name");
    pn.type="text";
    pn.maxLength=2;
    pn.value=patLabel(T.pat);
    pn.setAttribute("autocapitalize","characters");
    pn.setAttribute("autocomplete","off");
    pn.setAttribute("autocorrect","off");
    pn.setAttribute("spellcheck","false");
    pn.setAttribute("aria-label",tr("studio.pat.name.title"));
    pn.placeholder=tr("studio.pat.name.ph");
    sh.appendChild(pn);
    sh.appendChild(el("p","st-sheet-label",tr("studio.pat.name.help")));
    var patNameValue=function(){ return String(pn.value||"").toUpperCase(); };
    var confirmPatName=function(){
      var name=patNameValue(), why=T.song ? SONGS.nameOk(T.song,T.pat,name) : "bad";
      if(why==="bad"){ toast(tr("studio.pat.name.bad")); return; }
      if(why==="taken"){ toast(tr("studio.pat.name.taken",{p:name})); return; }
      T.song=SONGS.renamePattern(T.song,T.pat,name);
      touch();
      T.sheet="";
      renderAll();
      toast(tr("studio.pat.renamed",{p:name}));
    };
    pn.oninput=function(){
      var at=pn.selectionStart;
      pn.value=patNameValue();
      try{ pn.setSelectionRange(at,at); }catch(e){}
    };
    pn.onkeydown=function(e){
      if(e.key==="Enter"){ e.preventDefault(); confirmPatName(); }
    };
    var prow=el("div","st-sheet-row");
    var pok=el("button","st-sheet-btn",""); pok.type="button"; pok.textContent=tr("studio.confirm");
    pok.onclick=confirmPatName;
    var pback=el("button","st-sheet-btn",""); pback.type="button"; pback.textContent=tr("studio.back");
    pback.onclick=function(){ openSheet("pattern"); };
    prow.appendChild(pok); prow.appendChild(pback);
    sh.appendChild(prow);
    setTimeout(function(){ try{ pn.focus(); }catch(e){} },0);
    return;
  }
  if(T.sheet==="copy"){
    sheetHead(tr("studio.pat.copyask",{p:patLabel(T.pat)}));
    sh.appendChild(patternButtons(function(p){
      if(p===T.pat) return;
      if(T.song && SONGS.patternEmpty(T.song,p)) copyTo(p);
      else { T.copyTo=p; openSheet("copyask"); }
    }));
    var cback=el("button","st-sheet-btn","");
    cback.type="button";
    cback.textContent=tr("studio.back");
    cback.onclick=function(){ openSheet("pattern"); };
    var crow=el("div","st-sheet-row");
    crow.appendChild(cback);
    sh.appendChild(crow);
    return;
  }
  if(T.sheet==="slot"){
    var chain=(T.song&&T.song.song)||[0], at=T.slot, own=chain[at]==null?0:chain[at];
    var head=sheetHead(tr("studio.song.slot",{n:at+1,p:patLabel(own)}));
    /* 12.8: the title row's play button starts the chain at this slot */
    head.className+=" st-slot-title";
    var playBtn=el("button","st-slot-play");
    playBtn.type="button";
    playBtn.setAttribute("aria-label",tr("studio.song.play"));
    playBtn.title=tr("studio.song.play");
    playBtn.onclick=function(){ playFromSlot(at); };
    head.appendChild(playBtn);
    /* first the letters: one tap sets the slot and closes; then the edits that keep the slot where it is */
    sh.appendChild(patternButtons(function(p){ slotLetter(p); },own));
    var sul=el("ul","lcd-menu st-slot-actions");
    sheetRow(sul,tr("studio.song.insert"),"",function(){ insertSlotBefore(); });
    sheetRow(sul,tr("studio.song.copy"),"",function(){ copySlotAfter(); });
    var delRow=sheetRow(sul,tr("studio.song.del"),"",function(){ deleteSlotAt(); });
    if(chain.length<=1){ delRow.className="disabled"; delRow.setAttribute("aria-disabled","true"); delRow.onclick=null; }
    sheetRow(sul,tr("studio.back"),"",function(){ closeSheet(); });
    sh.appendChild(sul);
    return;
  }
  if(T.sheet==="projects"){
    var phead=sheetHead(tr("studio.proj.library"));
    phead.className+=" st-sheet-head";
    var plist=el("ul","lcd-menu st-proj-list"), i2, row, rows;
    if(T.projectsLoading){
      plist.appendChild(el("li","disabled",tr("common.reading")));
    } else {
      rows=folderRows();
      for(i2=0;i2<rows.length;i2++){
        (function(f){
          row=el("li",f.id===T.projectFolder?"on":"");
          row.appendChild(el("span","",f.name));
          row.appendChild(el("small","",String(f.count)));
          row.onclick=function(){ openFolder(f.id); };
          plist.appendChild(row);
        })(rows[i2]);
      }
    }
    sh.appendChild(plist);
    var pacts=el("ul","lcd-menu st-proj-actions");
    sheetRow(pacts,tr("studio.folder.new"),"",function(){ openSheet("newfolder"); });
    sh.appendChild(pacts);
    return;
  }
  if(T.sheet==="folder"){
    var fhead=sheetHead(folderLabel(T.projectFolder));
    fhead.className+=" st-sheet-head";
    var flist=el("ul","lcd-menu st-proj-list"), f, k;
    if(T.projectFolder==="demo"){
      var tpls=templates();
      for(k=0;k<tpls.length;k++){
        (function(t){
          f=el("li");
          f.appendChild(el("span","",tr(t.label)));
          f.appendChild(el("small","",tr(t.desc)));
          f.onclick=function(){ T.templatePick=t.id; openSheet("templateask"); };
          flist.appendChild(f);
        })(tpls[k]);
      }
    } else {
      var mine;
      if(T.projectFolder==="copies") mine=demoCopies();
      else mine=(T.projects||[]).filter(function(p){ return folderOf(p.song)===T.projectFolder && !p.song.template; });
      if(!mine.length) flist.appendChild(el("li","disabled",tr("studio.proj.none")));
      for(k=0;k<mine.length;k++){
        (function(item){
          f=el("li","st-proj-row"+(item.id===T.id?" on":""));
          f.appendChild(el("span","",item.song.name||tr("studio.proj.unnamed")));
          f.appendChild(el("small","",item.song.template?tr("studio.proj.demo"):LP.fmt(item.song.updated)));
          var del=el("button","st-row-del","");
          del.type="button";
          del.textContent=tr("studio.proj.del.short");
          del.setAttribute("aria-label",tr("studio.proj.del.ask",{name:item.song.name||tr("studio.proj.unnamed")}));
          del.onclick=function(e){ if(e&&e.stopPropagation) e.stopPropagation(); T.deletePick=item.id; openSheet("projdel"); };
          f.appendChild(del);
          f.onclick=function(){ openProject(item.id); };
          flist.appendChild(f);
        })(mine[k]);
      }
    }
    sh.appendChild(flist);
    var facts=el("ul","lcd-menu st-proj-actions");
    if(T.projectFolder==="copies"){
      if(demoCopies().length) sheetRow(facts,tr("studio.copies.clear"),String(demoCopies().length),function(){ openSheet("copiesdel"); });
    } else if(T.projectFolder!=="demo"){
      sheetRow(facts,tr("studio.proj.new"),"",function(){ newProject(); });
      sheetRow(facts,tr("studio.proj.rename"),"",function(){ openSheet("rename"); });
      sheetRow(facts,tr("studio.proj.dup"),"",function(){ duplicateProject(); });
      sheetRow(facts,tr("studio.clear.tape"),"",function(){ openSheet("new"); });
      if(T.projectFolder){
        sheetRow(facts,tr("studio.folder.rename"),"",function(){ openSheet("renamefolder"); });
        sheetRow(facts,tr("studio.folder.del"),"",function(){ openSheet("folderdel"); });
      }
    }
    sh.appendChild(facts);
    return;
  }
  if(T.sheet==="templateask"){
    var tpl=templateById(T.templatePick);
    sheetHead(tr("studio.folder.demo"));
    var task=el("div","st-ask");
    task.appendChild(el("p","",tr("studio.template.ask",{name:tpl?tr(tpl.label):""})));
    var trow=el("div","row");
    var tyes=el("button","btn",""); tyes.type="button"; tyes.textContent=tr("studio.confirm");
    tyes.onclick=function(){ useTemplate(); };
    var tno=el("button","btn ghost",""); tno.type="button"; tno.textContent=tr("common.cancel");
    tno.onclick=function(){ openSheet("folder"); };
    trow.appendChild(tyes); trow.appendChild(tno);
    task.appendChild(trow);
    sh.appendChild(task);
    return;
  }
  if(T.sheet==="newfolder"||T.sheet==="renamefolder"){
    var isRename=T.sheet==="renamefolder";
    var fh=sheetHead(tr(isRename?"studio.folder.rename":"studio.folder.new"));
    fh.className+=" st-sheet-head";
    var fin=el("input","st-name");
    fin.type="text";
    fin.maxLength=SONGS.NAME_MAX;
    fin.value=isRename?T.projectFolder:"";
    fin.placeholder=tr("studio.folder.name");
    sh.appendChild(fin);
    var frow=el("div","st-sheet-row");
    var fsave=el("button","st-sheet-btn",""); fsave.type="button"; fsave.textContent=tr("studio.confirm");
    fsave.onclick=function(){
      var ok=isRename?renameFolderTo(fin.value):addFolder(fin.value);
      if(!ok){ toast(tr("studio.folder.bad")); return; }
      if(isRename){ loadProjects(); openSheet("folder"); }
      else { T.sheet="folder"; renderSheet(); }
    };
    var fback=el("button","st-sheet-btn",""); fback.type="button"; fback.textContent=tr("common.cancel");
    fback.onclick=function(){ openSheet(isRename?"folder":"projects"); };
    frow.appendChild(fsave); frow.appendChild(fback);
    sh.appendChild(frow);
    setTimeout(function(){ try{ fin.focus(); }catch(e){} },0);
    return;
  }
  if(T.sheet==="folderdel"){
    sheetHead(tr("studio.folder.del"));
    var fdask=el("div","st-ask");
    fdask.appendChild(el("p","",tr("studio.folder.del.ask",{name:T.projectFolder})));
    var fdrow=el("div","row");
    var fdyes=el("button","btn",""); fdyes.type="button"; fdyes.textContent=tr("studio.folder.del.yes");
    fdyes.onclick=function(){ deleteFolder(); };
    var fdno=el("button","btn ghost",""); fdno.type="button"; fdno.textContent=tr("common.cancel");
    fdno.onclick=function(){ openSheet("folder"); };
    fdrow.appendChild(fdyes); fdrow.appendChild(fdno);
    fdask.appendChild(fdrow);
    sh.appendChild(fdask);
    return;
  }
  if(T.sheet==="rename"){
    var rhead=sheetHead(tr("studio.proj.rename"));
    rhead.className+=" st-sheet-head";
    var inp=el("input","st-name");
    inp.type="text";
    inp.maxLength=SONGS.NAME_MAX;
    inp.value=(T.song&&T.song.name)||"";
    inp.setAttribute("aria-label",tr("studio.proj.name"));
    inp.placeholder=tr("studio.proj.unnamed");
    sh.appendChild(inp);
    var rrow=el("div","st-sheet-row");
    var saveName=el("button","st-sheet-btn",""); saveName.type="button"; saveName.textContent=tr("studio.confirm");
    saveName.onclick=function(){
      if(!T.loaded||!T.song) return;
      T.song.name=clipName(String(inp.value||"").trim(),SONGS.NAME_MAX);
      touch();
      T.sheet="folder";
      renderAll();
      writeProject(T.id,T.song).then(function(ok){
        if(ok){ T.dirty=false; loadProjects(); }
      });
    };
    var cancelName=el("button","st-sheet-btn",""); cancelName.type="button"; cancelName.textContent=tr("common.cancel");
    cancelName.onclick=function(){ openSheet("folder"); };
    rrow.appendChild(saveName); rrow.appendChild(cancelName);
    sh.appendChild(rrow);
    setTimeout(function(){ try{ inp.focus(); }catch(e){} },0);
    return;
  }
  if(T.sheet==="projdel"){
    sheetHead(tr("studio.proj.del"));
    var did=T.deletePick||T.id, ditem=(T.projects||[]).filter(function(p){ return p.id===did; })[0];
    var dname=ditem ? (ditem.song.name||tr("studio.proj.unnamed")) : ((T.song&&T.song.name)||tr("studio.proj.unnamed"));
    var dask=el("div","st-ask");
    dask.appendChild(el("p","",tr("studio.proj.del.ask",{name:dname})));
    var drow2=el("div","row");
    var dyes=el("button","btn",""); dyes.type="button"; dyes.textContent=tr("studio.proj.del.yes");
    dyes.onclick=function(){ deleteProjects([did]); };
    var dno=el("button","btn ghost",""); dno.type="button"; dno.textContent=tr("common.cancel");
    dno.onclick=function(){ T.deletePick=""; openSheet("folder"); };
    drow2.appendChild(dyes); drow2.appendChild(dno);
    dask.appendChild(drow2);
    sh.appendChild(dask);
    return;
  }
  if(T.sheet==="copiesdel"){
    sheetHead(tr("studio.copies.clear"));
    var cask=el("div","st-ask");
    cask.appendChild(el("p","",tr("studio.copies.clear.ask",{n:demoCopies().length})));
    var crow=el("div","row");
    var cyes=el("button","btn",""); cyes.type="button"; cyes.textContent=tr("studio.proj.del.yes");
    cyes.onclick=function(){ deleteProjects(demoCopies().map(function(p){ return p.id; })); };
    var cno=el("button","btn ghost",""); cno.type="button"; cno.textContent=tr("common.cancel");
    cno.onclick=function(){ openSheet("folder"); };
    crow.appendChild(cyes); crow.appendChild(cno);
    cask.appendChild(crow);
    sh.appendChild(cask);
    return;
  }
  if(T.sheet==="versions"){
    var vhead=sheetHead(tr("studio.versions"));
    vhead.className+=" st-sheet-head";
    var vlist=el("ul","lcd-menu st-proj-list"), v, vr, vi;
    vr=el("li");
    vr.appendChild(el("span","",tr("studio.version.save")));
    vr.onclick=function(){ saveVersion("").then(function(ok){ if(ok){ toast(tr("studio.version.saved")); renderSheet(); } }); };
    vlist.appendChild(vr);
    if(!T.versionsOk){
      vlist.appendChild(el("li","disabled",tr("common.reading")));
    } else if(T.versions.length){
      for(vi=0;vi<T.versions.length;vi++){
        (function(n){
          v=el("li");
          v.appendChild(el("span","",LP.fmt(T.versions[n].at)));
          v.appendChild(el("small","",T.versions[n].name||tr("studio.version.auto")));
          v.onclick=function(){ T.versionPick=n; openSheet("versionask"); };
          vlist.appendChild(v);
        })(vi);
      }
    } else {
      vlist.appendChild(el("li","disabled",tr("studio.version.none")));
    }
    sh.appendChild(vlist);
    var vacts=el("ul","lcd-menu st-proj-actions");
    sheetRow(vacts,tr("studio.back"),"",function(){ closeSheet(); });
    sh.appendChild(vacts);
    return;
  }
  if(T.sheet==="versionask"){
    var ver=T.versions[T.versionPick||0];
    sheetHead(tr("studio.version.restore"));
    var vask=el("div","st-ask");
    vask.appendChild(el("p","",tr("studio.version.ask",{time:ver?LP.fmt(ver.at):""})));
    var vrow=el("div","row");
    var vyes=el("button","btn",""); vyes.type="button"; vyes.textContent=tr("studio.confirm");
    vyes.onclick=function(){
      if(!ver) return;
      saveVersion(tr("studio.version.before"));
      T.sheet="";
      restoreSong(JSON.parse(JSON.stringify(ver.song)));
      renderSheet();
      toast(tr("studio.version.restored"));
    };
    var vno=el("button","btn ghost",""); vno.type="button"; vno.textContent=tr("common.cancel");
    vno.onclick=function(){ openSheet("versions"); };
    vrow.appendChild(vyes); vrow.appendChild(vno);
    vask.appendChild(vrow);
    sh.appendChild(vask);
    return;
  }
  if(T.sheet==="importask"){
    sheetHead(tr("studio.workspace.import"));
    var iask=el("div","st-ask");
    iask.appendChild(el("p","",tr("studio.workspace.ask")));
    var irow=el("div","row");
    var iyes=el("button","btn",""); iyes.type="button"; iyes.textContent=tr("studio.confirm");
    iyes.onclick=function(){ applyWorkspaceImport(); };
    var ino=el("button","btn ghost",""); ino.type="button"; ino.textContent=tr("common.cancel");
    ino.onclick=function(){ T.importData=null; T.sheet=""; renderSheet(); };
    irow.appendChild(iyes); irow.appendChild(ino);
    iask.appendChild(irow);
    sh.appendChild(iask);
    return;
  }
  if(T.sheet==="guide"){
    var pages=guidePages();
    if(T.guidePage<0) T.guidePage=0;
    if(T.guidePage>=pages.length) T.guidePage=pages.length-1;
    var ghead=sheetHead(tr("studio.guide.page",{n:T.guidePage+1,total:pages.length}));
    ghead.className+=" st-sheet-head";
    var g=el("div","st-guide");
    g.appendChild(el("h4","",tr(pages[T.guidePage].title)));
    var gp=el("p","st-guide-text",tr(pages[T.guidePage].body));
    g.appendChild(gp);
    sh.appendChild(g);
    var grow=el("div","st-sheet-row");
    var prevB=el("button","st-sheet-btn",""); prevB.type="button"; prevB.textContent=tr("studio.guide.prev");
    prevB.disabled=T.guidePage<=0;
    prevB.onclick=function(){ if(T.guidePage>0){ T.guidePage--; renderSheet(); } };
    var nextB=el("button","st-sheet-btn",""); nextB.type="button";
    nextB.textContent=tr(T.guidePage>=pages.length-1?"studio.guide.done":"studio.guide.next");
    nextB.onclick=function(){ if(T.guidePage>=pages.length-1) closeSheet(); else { T.guidePage++; renderSheet(); } };
    grow.appendChild(prevB); grow.appendChild(nextB);
    sh.appendChild(grow);
    return;
  }
  if(T.sheet==="ai"){
    renderAiSheet(sh);
    return;
  }
  if(T.sheet==="score"){
    renderScoreSheet(sh);
    return;
  }
  if(T.sheet==="noteplay"){
    var npTrack=noteTrack(), npNote=npTrack?selectedNote(npTrack):null;
    if(!npNote){ T.sheet=""; sh.hidden=true; return; }
    sheetHead(tr("studio.note.play"));
    var npGate=npNote.gate===0.5?0.5:npNote.gate===0.25?0.25:1;
    var npOrn=npNote.orn==="slide"?"slide":npNote.orn==="vib"?"vib":"";
    sh.appendChild(el("p","st-sheet-label",tr("studio.gate")));
    var grow=el("div","st-deep-row"), gi, gv, gb;
    var gates=[[1,"studio.gate.normal"],[0.5,"studio.gate.short"],[0.25,"studio.gate.tiny"]];
    for(gi=0;gi<gates.length;gi++){
      (function(gv,label){
        gb=deepButton("st-deep-btn",tr(label),npGate===gv,function(){ setNoteGate(gv); });
        gb.setAttribute("data-gate",String(gv));
        grow.appendChild(gb);
      })(gates[gi][0],gates[gi][1]);
    }
    sh.appendChild(grow);
    sh.appendChild(el("p","st-sheet-label",tr("studio.orn")));
    var orow=el("div","st-deep-row"), oi, olist;
    /* the bass has no vibrato (12.20.5): its row shows 无 and 滑音 only */
    olist=npTrack==="bass" ? [[ "", "studio.orn.none"],["slide","studio.orn.slide"]]
      : [["","studio.orn.none"],["slide","studio.orn.slide"],["vib","studio.orn.vib"]];
    for(oi=0;oi<olist.length;oi++){
      (function(orn,label){
        var ob=deepButton("st-deep-btn",tr(label),npOrn===orn,function(){ setNoteOrn(orn); });
        ob.setAttribute("data-orn",orn);
        orow.appendChild(ob);
      })(olist[oi][0],olist[oi][1]);
    }
    sh.appendChild(orow);
    return;
  }
  if(T.sheet==="chordtype"){
    var ctNote=selectedChord();
    if(!ctNote){ T.sheet=""; sh.hidden=true; return; }
    var cth=sheetHead(tr("studio.chord.type"));
    cth.className+=" st-sheet-head";
    var qgrid=el("div","st-q-grid"), qi, curQ;
    curQ=typeof ctNote.q==="string" && Object.prototype.hasOwnProperty.call(SONGS.QUALITIES,ctNote.q) ? ctNote.q : "";
    var auto=deepButton("st-q-btn",tr("studio.chord.auto"),curQ==="",function(){ setChordQ(""); });
    auto.setAttribute("data-q","");
    qgrid.appendChild(auto);
    for(qi=0;qi<SONGS.QUALITY_ORDER.length;qi++){
      (function(q){
        var qb=deepButton("st-q-btn",q,curQ===q,function(){ setChordQ(q); });
        qb.setAttribute("data-q",q);
        qgrid.appendChild(qb);
      })(SONGS.QUALITY_ORDER[qi]);
    }
    sh.appendChild(qgrid);
    return;
  }
  if(T.sheet==="key"){
    var kh=sheetHead(tr("studio.key.title"));
    kh.className+=" st-sheet-head";
    /* twelve keys, four to a row; the scale below is the grid's own (12.14) */
    var kg=el("div","st-key-grid"), k;
    for(k=0;k<SONGS.NAMES.length;k++){
      (function(n){
        var b=el("button","st-key-btn"+(T.song&&n===T.song.key?" on":""),SONGS.NAMES[n]);
        b.type="button";
        b.setAttribute("data-key",String(n));
        b.setAttribute("aria-pressed",T.song&&n===T.song.key?"true":"false");
        b.onclick=function(){ setKey(n); };
        kg.appendChild(b);
      })(k);
    }
    sh.appendChild(kg);
    var sg=el("div","st-scale-grid"), scales=Object.keys(SONGS.SCALES), s;
    for(k=0;k<scales.length;k++){
      (function(name){
        s=el("button","st-scale-btn"+(T.song&&name===T.song.scale?" on":""),tr("studio.scale."+name));
        s.type="button";
        s.setAttribute("data-scale",name);
        s.setAttribute("aria-pressed",T.song&&name===T.song.scale?"true":"false");
        s.onclick=function(){ setScale(name); };
        sg.appendChild(s);
      })(scales[k]);
    }
    sh.appendChild(sg);
    return;
  }
  if(T.sheet==="sound"){
    var shd=sheetHead(tr("studio.sound.title"));
    shd.className+=" st-sheet-head";
    sh.appendChild(el("p","st-sheet-label",tr("studio.tape.label")));
    var levels=el("div","st-tape-levels");
    levels.id="studio-tape-levels";
    for(k=0;k<=SONGS.TAPE_MAX;k++){
      (function(n){
        var b=el("button","st-tape-btn"+(T.song&&n===T.song.tape?" on":""),String(n));
        b.type="button";
        b.setAttribute("data-level",String(n));
        b.setAttribute("aria-pressed",T.song&&n===T.song.tape?"true":"false");
        b.onclick=function(){ setTape(n); };
        levels.appendChild(b);
      })(k);
    }
    sh.appendChild(levels);
    var srow=el("div","st-swing-row");
    srow.appendChild(el("span","st-swing-name",tr("studio.swing")));
    var slow=el("button","st-mix-btn st-swing-minus","−"); slow.type="button";
    slow.setAttribute("aria-label",tr("studio.swing.slower"));
    var val=el("span","st-swing-val",Math.round(T.song.swing*100)+"%");
    val.id="studio-swing-val";
    var fast=el("button","st-mix-btn st-swing-plus","+"); fast.type="button";
    fast.setAttribute("aria-label",tr("studio.swing.faster"));
    bindRepeatAction(slow,function(){ setSwing(T.song.swing-0.01); });
    bindRepeatAction(fast,function(){ setSwing(T.song.swing+0.01); });
    srow.appendChild(slow); srow.appendChild(val); srow.appendChild(fast);
    sh.appendChild(srow);
    renderSoundValues();
    return;
  }
  /* copyask: the target already has notes, so the overwrite needs an answer (A / 确认, B / 取消) */
  var ask2=el("div","st-copy-ask");
  ask2.appendChild(el("p","",tr("studio.pat.over",{p:patLabel(T.copyTo)})));
  var row2=el("div","row");
  var yes2=el("button","btn","");
  yes2.type="button";
  yes2.textContent=tr("studio.confirm");
  yes2.onclick=function(){ copyTo(T.copyTo); };
  var no2=el("button","btn ghost","");
  no2.type="button";
  no2.textContent=tr("common.cancel");
  no2.onclick=function(){ openSheet("copy"); };
  row2.appendChild(yes2); row2.appendChild(no2);
  ask2.appendChild(row2);
  sh.appendChild(ask2);
}
/* copies all four tracks and switches the edit view to the target; while a pattern plays this queues the switch */
function copyTo(target){
  if(!T.loaded || !T.song || target<0 || target>=SONGS.PATTERNS_MAX || target===T.pat) return;
  T.song=SONGS.copyPattern(T.song,T.pat,target);
  T.sheet="";
  touch();                 /* the target may be a pattern this song did not have yet */
  setPat(target);
  toast(tr("studio.pat.copied",{p:patLabel(target)}));
}
/* a new or demo tape: same path as a tab tap, drums screen, pattern A, keeps the beat if one is playing (12.9).
   It is the same tape cleared, not a new one (12.15.1): it stays in its folder and keeps its versions, and what it held
   is saved first as one more version, like a restore (#445). */
function swapTape(song){
  if(T.song) song.folder=folderOf(T.song);
  saveVersion(tr("studio.clear.before"));
  stopRepeatAll();
  if(T.rec!=="off") stopRecording();      /* the take belongs to the tape being replaced (12.24) */
  screenTo("drums");            /* the same path as a tab tap: an unfinished tour ends unseen */
  T.pat=0; T.focus=0; T.slot=0; T.kb=false;
  T.noteSel={bass:-1,melody:-1}; T.noteDeg={bass:0,melody:0}; T.oct={bass:0,melody:0}; T.chordSel=-1; T.chordDeg=0;
  T.queued=-1; T.pendingPat=-1; T.boundaryGlobal=0; T.chainPat=0; T.playPat=0;
  setSong(song);
  T.projectFolder=folderOf(song);
  if(T.playing){ T.lastTick=Math.max(T.lastTick,T.heard+1); T.painted=null; }
  T.dirty=true;
  T.sheet="";
  flush();
  renderAll();
  maybeTour();
}
function newTape(){
  if(!T.loaded) return;
  swapTape(SONGS.newSong(Date.now()));
}
function demoTape(){
  if(!T.loaded) return;
  swapTape(SONGS.demoSong(Date.now()));
}
function popTape(){
  var song;
  if(!T.loaded) return;
  song=SONGS.popSong(Date.now());
  song.name=tr("studio.pop.name");
  swapTape(song);
}
/* ---------- WAV export (12.14) ----------
   One full pass of the chain, rendered offline through the same synth and tape chain as the live player, then written
   as mono 16-bit 22.05 kHz by the pure wav.js writer. A snapshot of the song is rendered, so an edit during the render
   cannot change what is being written. */
function exportName(ext){
  var d=new Date();
  return "tape4-"+d.getFullYear()+LP.pad2(d.getMonth()+1)+LP.pad2(d.getDate())+"-"+LP.pad2(d.getHours())+LP.pad2(d.getMinutes())+"."+ext;
}
function wavName(){ return exportName("wav"); }
function renderWav(){
  var OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!OC || !WAV || !TAPE || !SYNTH || !T.song) return Promise.reject(new Error("unavailable"));
  var song=JSON.parse(JSON.stringify(T.song)), chain=song.song||[0];
  var ticks=SONGS.chainTicks(song,chain);
  if(!(ticks>0)) return Promise.reject(new Error("empty"));
  var bpm=song.bpm, lead=0.05, tail=2.5, seconds=lead+SONGS.ticksToSec(ticks,bpm)+tail;
  var frames=Math.max(1,Math.ceil(seconds*22050));
  var oc, tape, synth, ev, vols={}, i, tr;

  try{ oc=new OC(1,frames,22050); }catch(e){ return Promise.reject(e); }
  tape=TAPE.create(oc,oc.destination);
  tape.set(song.tape);
  tape.start(0,seconds);
  synth=SYNTH.create(oc,tape.input,OUTPUT_GAIN);
  for(i=0;i<song.tracks.length;i++){
    tr=song.tracks[i];
    vols[tr.id]=typeof tr.vol==="number" ? tr.vol : 1;
  }
  ev=SONGS.chainEvents(song,chain,0,ticks);
  for(i=0;i<ev.length;i++){
    soundEvent(song,ev[i],lead+SONGS.ticksToSec(ev[i].tick,bpm),bpm,synth,vols[ev[i].track]);
  }
  return oc.startRendering().then(function(buffer){
    try{ synth.dispose(); }catch(e){}
    try{ tape.dispose(); }catch(e){}
    return new Blob([WAV.encode(buffer.getChannelData(0),22050)],{type:"audio/wav"});
  });
}
function exportWav(){
  if(T.exporting || !T.loaded || !T.song) return;
  if(!(window.OfflineAudioContext||window.webkitOfflineAudioContext) || !WAV || !TAPE || !LP.S.downloads){
    toast(tr("studio.export.fail"));
    return;
  }
  T.sheet="";
  if(T.built) renderSheet();
  if(T.playing) stopPlay();
  T.exporting=true;
  /* a long tape renders for many seconds on a phone, longer than a toast stays: the line is shown again every second
     with the time so far until the render ends (owner, 2026-11-21: the toast went and the share sheet came much later) */
  /* the render is the program's: leaving it (HOME, another program) drops the job, so no progress line and no share
     sheet turn up over whatever is on the screen then (issue #451); the render itself cannot be stopped and is
     thrown away when it ends */
  var t0=Date.now(), job={timer:0}, tick=function(){ if(T.wavJob===job) toast(tr("studio.exporting",{s:Math.floor((Date.now()-t0)/1000)})); };
  job.timer=setInterval(tick,1000);
  T.wavJob=job;
  awake();
  tick();
  renderWav().then(function(blob){
    if(T.wavJob!==job) return;
    clearInterval(job.timer);
    return LP.S.downloads.save({filename:wavName(),data:blob}).then(function(res){
      if(res && res.status==="saved") toast(tr("studio.exported"));
    },function(e){
      if(!(e && e.code==="declined")){ toast(LP.saveErr(e)); }
    });
  }).then(function(){ endWav(job); },function(){
    if(T.wavJob!==job) return;
    endWav(job);
    toast(tr("studio.export.fail"));
  });
}
function endWav(job){
  if(!job || T.wavJob!==job) return;
  clearInterval(job.timer);
  T.wavJob=null;
  T.exporting=false;
  awake();
}
/* ---------- a tape as JSON or MIDI ----------
   Two one-shot exports, no render: the stored v1 song exactly as the library saves it, and the chain through the pure
   midi.js writer (format 1, one track per instrument). The sheet closes on the tap, like 导出 WAV. */
function closeForExport(){
  T.sheet="";
  if(T.built) renderSheet();
}
function exportJson(){
  if(T.exporting || !T.loaded || !T.song) return;
  if(!LP.S.downloads){ toast(tr("studio.export.json.fail")); return; }
  var text;
  try{ text=JSON.stringify(T.song,null,1); }
  catch(e){ toast(tr("studio.export.json.fail")); return; }
  closeForExport();
  T.exporting=true;
  LP.S.downloads.save({filename:exportName("json"),data:new Blob([text],{type:"application/json"})}).then(function(res){
    if(res && res.status==="saved") toast(tr("studio.export.json.done"));
  }).then(function(){ T.exporting=false; },function(e){
    T.exporting=false;
    if(!(e && e.code==="declined")) toast(LP.saveErr ? LP.saveErr(e) : tr("studio.export.json.fail"));
  });
}
function exportMidi(){
  if(T.exporting || !T.loaded || !T.song) return;
  if(!MIDI || !LP.S.downloads){ toast(tr("studio.export.midi.fail")); return; }
  var bytes;
  try{ bytes=MIDI.write(T.song); }
  catch(e){ toast(tr("studio.export.midi.fail")); return; }
  closeForExport();
  T.exporting=true;
  LP.S.downloads.save({filename:exportName("mid"),data:new Blob([bytes],{type:"audio/midi"})}).then(function(res){
    if(res && res.status==="saved") toast(tr("studio.export.midi.done"));
  }).then(function(){ T.exporting=false; },function(e){
    T.exporting=false;
    if(!(e && e.code==="declined")) toast(LP.saveErr ? LP.saveErr(e) : tr("studio.export.midi.fail"));
  });
}
/* ---------- the workspace zip (12.15) ----------
   This is the tape machine's own backup, not the whole-device one in Settings: workspace.json, every project and every
   project's versions. It is stored (not deflated) by zip.js, so a Node test can read it and a phone can import it
   without an inflate implementation. */
function workspaceName(){
  var d=new Date();
  return "tape4-workspace-"+d.getFullYear()+LP.pad2(d.getMonth()+1)+LP.pad2(d.getDate())+".zip";
}
function utf8Decode(bytes){ return new TextDecoder().decode(bytes); }
function workspaceEntries(){
  var r=refs();
  if(!r || !T.metaOk) return Promise.reject(new Error("unavailable"));
  return r.items.get().then(function(items){
    return r.versions.get().then(function(versions){
      var entries=[], i, id, data, vers, doc;
      entries.push({name:"workspace.json",data:JSON.stringify({v:1,current:T.id,
        meta:{toured:T.meta.toured||{},hushTip:!!T.meta.hushTip,guideTip:!!T.meta.guideTip,deep:!!T.meta.deep,folders:T.meta.folders||[]}})});
      for(i=0;i<items.docs.length;i++){
        doc=items.docs[i];
        id=doc.id;
        data=id===T.id ? JSON.parse(JSON.stringify(T.song)) : doc.data();
        entries.push({name:"items/"+id+".json",data:JSON.stringify(data)});
      }
      if(!items.docs.some(function(d){ return d.id===T.id; })){
        entries.push({name:"items/"+T.id+".json",data:JSON.stringify(T.song)});
      }
      for(i=0;i<versions.docs.length;i++){
        doc=versions.docs[i];
        id=doc.id;
        if(id===T.id){
          /* the in-memory list may be ahead of the stored one (a save is in flight): keep both, newest first */
          var seen={}, merged=[], stored=doc.data().versions || [], j;
          for(j=0;j<T.versions.length;j++) if(T.versions[j] && !seen[T.versions[j].at]){ seen[T.versions[j].at]=1; merged.push(T.versions[j]); }
          for(j=0;j<stored.length;j++) if(stored[j] && !seen[stored[j].at]){ seen[stored[j].at]=1; merged.push(stored[j]); }
          merged.sort(function(a,b){ return b.at-a.at; });
          data={v:1,versions:merged.slice(0,10)};
        } else data=doc.data();
        entries.push({name:"versions/"+id+".json",data:JSON.stringify(data)});
      }
      /* the current tape may not have been read into the collection yet (the first save is in flight) */
      if(!versions.docs.some(function(d){ return d.id===T.id; })) entries.push({name:"versions/"+T.id+".json",data:JSON.stringify({v:1,versions:T.versions})});
      return entries;
    });
  });
}
function exportWorkspace(){
  if(T.exporting || !T.loaded || !T.song) return;
  if(!ZIP || !LP.S.downloads){ toast(tr("studio.export.fail")); return; }
  T.sheet="";
  if(T.built) renderSheet();
  T.exporting=true;
  toast(tr("studio.workspace.exporting"));
  workspaceEntries().then(function(entries){
    var parts=ZIP.writeParts(entries);
    return LP.S.downloads.save({filename:workspaceName(),data:new Blob(parts,{type:"application/zip"})});
  }).then(function(res){
    T.exporting=false;
    if(res && res.status==="saved") toast(tr("studio.workspace.exported"));
  },function(e){
    T.exporting=false;
    if(!(e && e.code==="declined")) toast(e && e.message==="unavailable" ? tr("studio.export.fail") : (LP.saveErr ? LP.saveErr(e) : tr("studio.export.fail")));
  });
}
/* One tape back from its JSON export: the file goes through the same validate as storage, then becomes a new tape in the
   folder being browsed (its own folder name belongs to the machine it came from), like 复制这一盘. Nothing on this machine
   is replaced, so there is nothing to confirm. */
var IMPORT_JSON_MAX=4*1024*1024;
function importJson(file){
  if(!file || !T.loaded || !T.metaOk) return;
  if(!file.text || file.size>IMPORT_JSON_MAX){ toast(tr("studio.import.bad")); return; }
  file.text().then(function(text){
    var doc, got, song, id;
    try{ doc=JSON.parse(text); }catch(e){ toast(tr("studio.import.bad")); return; }
    got=SONGS.validate(doc);
    if(!got.song){
      /* a hand-written or AI-written tape most often breaks the 16-pattern limit; say so instead of "can't read" */
      if(got.error==="patterns" && doc && Array.isArray(doc.patterns) && doc.patterns.length>SONGS.PATTERNS_MAX)
        toast(tr("studio.import.toomany",{n:doc.patterns.length,max:SONGS.PATTERNS_MAX}));
      else toast(tr(got.error==="newer" ? "studio.import.newer" : "studio.import.bad"));
      return;
    }
    song=got.song;
    song.folder=reservedFolder(T.projectFolder) ? "" : T.projectFolder;
    delete song.template;          /* a demo copy from elsewhere is the user's own tape here */
    flush();
    id=LP.uid();
    writeProject(id,song).then(function(ok){
      if(!ok) return;
      installSong(song,id,[]);
      setScreen("song");             /* an imported tape opens on its whole song, not on pattern A's drums */
      toast(tr("studio.import.done",{name:song.name||tr("studio.proj.unnamed")}));
    });
  },function(e){
    toast(tr("common.readfail",{msg:String((e&&e.message)||e).slice(0,120)}));
  });
}
function readWorkspace(file){
  if(!ZIP || !file) return;
  if(!file.arrayBuffer){ toast(tr("studio.workspace.bad")); return; }
  file.arrayBuffer().then(function(buf){
    var u8=new Uint8Array(buf), list, i, name, plan={meta:null,items:[],versions:[],current:""}, entry;
    try{ list=ZIP.list(u8); }catch(e){ toast(tr("studio.workspace.bad")); return; }
    function read(name){
      var e=list.filter(function(x){ return x.name===name; })[0];
      if(!e) return null;
      return ZIP.read(u8,e).then(function(bytes){ return utf8Decode(bytes); });
    }
    var wjob=read("workspace.json");
    if(!wjob){ toast(tr("studio.workspace.bad")); return; }
    wjob.then(function(text){
      var w;
      try{ w=JSON.parse(text); }catch(e){ throw new Error("workspace"); }
      if(!w || !w.meta) throw new Error("workspace");
      plan.meta=w.meta; plan.current=typeof w.current==="string" ? w.current : "";
      var jobs=[];
      for(i=0;i<list.length;i++){
        name=list[i].name;
        if(/^items\/[^/]+\.json$/.test(name)){
          (function(n){
            jobs.push(read(n).then(function(t){
              var doc=JSON.parse(t), got=SONGS.validate(doc);
              if(!got.song) throw new Error("item");
              plan.items.push({id:n.slice(6,-5),song:got.song});
            }));
          })(name);
        } else if(/^versions\/[^/]+\.json$/.test(name)){
          (function(n){
            jobs.push(read(n).then(function(t){
              var doc=JSON.parse(t), list2=doc&&Array.isArray(doc.versions)?doc.versions:[], out=[], j, got;
              for(j=0;j<list2.length && out.length<10;j++){
                if(!list2[j] || typeof list2[j].at!=="number") continue;
                got=SONGS.validate(list2[j].song);
                if(!got.song) throw new Error("version");
                out.push({at:list2[j].at,name:typeof list2[j].name==="string"?list2[j].name.slice(0,40):"",song:got.song});
              }
              plan.versions.push({id:n.slice(9,-5),versions:out});
            }));
          })(name);
        }
      }
      return Promise.all(jobs);
    }).then(function(){
      if(!plan.items.length) throw new Error("empty");
      if(!plan.current || !plan.items.some(function(x){ return x.id===plan.current; })) plan.current=plan.items[0].id;
      T.importData=plan;
      openSheet("importask");
    },function(){
      T.importData=null;
      toast(tr("studio.workspace.bad"));
    });
  },function(e){
    toast(tr("common.readfail",{msg:String((e&&e.message)||e).slice(0,120)}));
  });
}
/* Replace, not merge (12.15.3): every tape and version here is deleted, then the zip's are written. What was here is
   read first and kept in memory; if any delete or write fails, the zip's documents are taken out again and the old ones
   written back, like a restore in Settings, so a failed import never leaves half of each (#447). */
function applyWorkspaceImport(){
  var plan=T.importData, r=refs(), i, jobs=[], old={items:[],versions:[]};
  if(!plan || !r || !T.metaOk) return;
  if(T.playing) stopPlay();
  stopRepeatAll();
  tourEnd(false);
  T.importData=null;
  T.sheet="";
  renderSheet();
  T.exporting=true;
  function rollback(){
    var undo=[], had={items:{},versions:{}}, k;
    function quiet(p){ return p.then(null,function(){}); }
    for(k=0;k<old.items.length;k++) had.items[old.items[k].id]=1;
    for(k=0;k<old.versions.length;k++) had.versions[old.versions[k].id]=1;
    for(k=0;k<plan.items.length;k++) if(!had.items[plan.items[k].id]) undo.push(quiet(r.items.doc(plan.items[k].id).delete()));
    for(k=0;k<plan.versions.length;k++) if(!had.versions[plan.versions[k].id]) undo.push(quiet(r.versions.doc(plan.versions[k].id).delete()));
    return Promise.all(undo).then(function(){
      var back=[];
      for(k=0;k<old.items.length;k++) back.push(r.items.doc(old.items[k].id).set(old.items[k].data));
      for(k=0;k<old.versions.length;k++) back.push(r.versions.doc(old.versions[k].id).set(old.versions[k].data));
      return Promise.all(back);
    });
  }
  var reading=true;
  r.items.get().then(function(items){
    for(i=0;i<items.docs.length;i++){
      /* the open tape may be ahead of its stored copy (a save is waiting): keep what is on screen */
      old.items.push({id:items.docs[i].id,data:items.docs[i].id===T.id && T.song ? JSON.parse(JSON.stringify(T.song)) : items.docs[i].data()});
    }
    return r.versions.get();
  }).then(function(versions){
    for(i=0;i<versions.docs.length;i++) old.versions.push({id:versions.docs[i].id,data:versions.docs[i].data()});
    reading=false;
    for(i=0;i<old.items.length;i++) jobs.push(r.items.doc(old.items[i].id).delete());
    for(i=0;i<old.versions.length;i++) jobs.push(r.versions.doc(old.versions[i].id).delete());
    return Promise.all(jobs);
  }).then(function(){
    var writes=[];
    for(i=0;i<plan.items.length;i++){
      (function(item){ writes.push(r.items.doc(item.id).set(item.song)); })(plan.items[i]);
    }
    for(i=0;i<plan.versions.length;i++){
      (function(v){ writes.push(r.versions.doc(v.id).set({v:1,versions:v.versions})); })(plan.versions[i]);
    }
    return Promise.all(writes).then(null,function(e){
      return rollback().then(function(){ throw e; },function(){ throw e; });
    });
  },function(e){
    /* nothing was deleted yet if the read failed; a failed delete puts back what is already gone */
    if(reading) throw e;
    return rollback().then(function(){ throw e; },function(){ throw e; });
  }).then(function(){
    T.meta={toured:plan.meta.toured||{},hushTip:!!plan.meta.hushTip,guideTip:!!plan.meta.guideTip,deep:plan.meta.deep===true,
      folders:Array.isArray(plan.meta.folders)?plan.meta.folders.filter(function(x){return typeof x==="string";}):[],current:plan.current};
    saveMeta();
    T.loaded=false; T.loading=null; T.song=null; T.id=""; T.metaOk=false; T.versions=[]; T.versionsOk=false;
    T.history=[]; T.redo=[]; T.snap=null;
    return loadStore();
  }).then(function(){
    T.exporting=false;
    renderAll();
    toast(tr("studio.workspace.imported"));
  },function(e){
    T.exporting=false;
    toast(LP.saveFail(e));
  });
}

/* ---------- taps and keys ---------- */
/* the one screen switch: leaving a screen mid-tour ends that tour unseen (it shows again next time) */
function screenTo(s){
  var changed=s!==T.screen;
  if(changed && T.tour) tourEnd(false);
  T.screen=s;
  T.focus=0;
  T.kb=false;
  T.painted=null;
  return changed;
}
function setScreen(s){
  if(["drums","bass","chords","melody","song","mixer"].indexOf(s)<0) return;
  var changed=screenTo(s);
  /* 12.24: REC lives on the drums, bass and melody screens; going to another screen ends the take but keeps the music */
  if(changed && T.rec!=="off" && !recScreen()) stopRecording();
  renderAll();
  if(changed) maybeTour();
}
function setPat(i){
  if(!T.loaded || !T.song || i<0 || i>=SONGS.PATTERNS_MAX) return false;
  if(!T.song.patterns[i]){ T.song=SONGS.ensurePattern(T.song,i); touch(); }
  if(T.pat!==i){
    T.pat=i;
    T.focus=0;
    T.noteSel={bass:-1,melody:-1};
    T.chordSel=-1;
  }
  if(T.playing && T.mode==="pattern") queuePat(i);
  T.painted=null;
  renderAll();
  return true;
}
/* A pattern picked while a pattern plays waits for the next bar of what was already scheduled (12.3).
   The latch rule: if the scheduler has already put the last look-ahead (~0.1 s) into the next bar, lastTick is
   past that boundary, so ceil() sends the pick one bar later, like a real sequencer. */
function queuePat(i){
  if(!T.playing || T.mode!=="pattern") return;
  /* Picking the pattern the ears are hearing cancels a queue the scheduler has not crossed yet (no blink).
     Once the scheduler has crossed the boundary the switch is latched: B's bar is already being scheduled, so
     picking A now queues it for the next boundary instead (it blinks until then). */
  if(i===T.playPat && T.chainPat===T.playPat){
    T.pendingPat=-1; T.queued=-1; T.boundaryGlobal=0;
    renderNav();
    return;
  }
  if(T.pendingPat===i) return;                 /* the same pattern is already the queued one */
  var p=patternTicks(T.chainPat);
  var heard=T.heard>0 ? T.heard : 0;
  var min=Math.max(T.lastTick,heard+1);
  var b=Math.ceil(min/p)*p;
  if(T.pendingPat>=0 && T.chainPat===T.pendingPat){
    /* latched: the scheduler is already inside the queued pattern's bar, so this pick gets the following bar */
    b=Math.max(T.boundaryGlobal+p,b);
  }
  T.pendingPat=i;
  T.queued=i;
  T.boundaryGlobal=b;
  renderNav();
}
function cellTap(step){
  if(T.screen==="bass"||T.screen==="melody"){ noteTap(T.screen,step); return; }
  if(T.screen!=="drums") return;
  if(!T.loaded || !T.song) return;
  T.focus=step;
  T.song=SONGS.toggle(T.song,T.pat,"drums",T.drum,step);
  touch();
  renderTabs(); renderGrid(); renderNav();
  auditionDrum();
  tourEvent("toggle");
}
function noteTap(track,step){
  if(!T.loaded || !T.song) return;
  var tick=step*SONGS.STEP, note=SONGS.noteAt(T.song,T.pat,track,tick), deg, rest;
  T.focus=step;
  if(note){
    rest=SONGS.isRest(note);
    if(T.noteSel[track]===step){
      T.song=SONGS.removeNote(T.song,T.pat,track,tick);
      T.noteSel[track]=-1;
      touch();
      renderGrid(); renderKeys(); renderNav();
      return;
    }
    T.noteSel[track]=step;
    octFollow(track,note);
    renderGrid(); renderKeys();
    if(!rest) auditionNote(track,note.deg);
    return;
  }
  deg=T.noteDeg[track]||0;
  T.song=SONGS.setNote(T.song,T.pat,track,tick,deg,SONGS.NOTE_VEL);
  T.noteSel[track]=step;
  touch();
  renderGrid(); renderKeys(); renderNav();
  auditionNote(track,deg);
  tourEvent("note");
}
/* the rest key (12.12): the selected cell becomes a rest; it never changes the track's last-used degree and never
   auditions. With no selection it does nothing. */
function restTap(){
  if(T.rec!=="off") return;
  var track=noteTrack();
  if(track){ restNote(track); return; }
  if(T.screen==="chords") restChord();
}
function restNote(track){
  var sel=T.noteSel[track];
  if(!T.loaded || !T.song || sel<0) return;
  T.song=SONGS.setRest(T.song,T.pat,track,sel*SONGS.STEP);
  touch();
  renderGrid(); renderKeys(); renderNav();
}
function restChord(){
  if(!T.loaded || !T.song || T.chordSel<0) return;
  T.song=SONGS.setRest(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP);
  touch();
  renderChords(); renderNav();
}
/* 12.23: the eight keys show one octave of the scale at a time; the octave key steps the window low, middle, high and
   round again, and selecting a note moves the window to the note's own octave, so the key it sounds is always lit.
   The window lives in memory per track, like the selection. */
var OCTS=[-1,0,1];
function scaleLen(){
  var steps=T.song && SONGS.SCALES[T.song.scale];
  return steps ? steps.length : 7;
}
function octShift(track){ return (T.oct[track]||0)*scaleLen(); }
function octFollow(track,note){
  if(!note || SONGS.isRest(note)) return;
  var n=scaleLen(), o=Math.floor(note.deg/n);
  /* the top key is the next octave's tonic, so a tonic one up stays in this window when it is lit */
  if(note.deg-octShift(track)>=0 && note.deg-octShift(track)<8) return;
  T.oct[track]=Math.max(OCTS[0],Math.min(OCTS[OCTS.length-1],o));
}
function octTap(){
  var track=noteTrack();
  if(!track || !T.song) return;
  var i=OCTS.indexOf(T.oct[track]||0);
  T.oct[track]=OCTS[(i+1)%OCTS.length];
  renderKeys();
  auditionNote(track,octShift(track));
}
/* 12.24: during recording the touch, not the release, is the tap. A pitch key writes a note at the quantised step (no
   selection changes), the rest key writes a rest, and a drum tab writes a hit at velocity 1; all of them audition. */
function recPitchDown(deg,e){
  if(T.rec==="off") return;
  if(e && e.preventDefault) e.preventDefault();
  recPitch(deg);
}
function recPitch(deg){
  var track=noteTrack(), ac=T.ctx || LP.SND.ctx, at;
  if(!track || !T.song || !ac) return;
  deg+=octShift(track);
  T.noteDeg[track]=deg;
  at=recAt(ac.currentTime);
  T.recDown=null;
  if(at>=0){
    T.song=SONGS.setNote(T.song,T.pat,track,at*SONGS.STEP,deg,SONGS.NOTE_VEL);
    touch();
    renderGrid(); renderNav();
    T.recDown={track:track, pat:T.pat, step:at, sec:ac.currentTime};
  }
  auditionNote(track,deg);
}
/* 12.24.2: the release ends the note. The hold is measured on the audio clock (both ends carry the same touch lag),
   rounded to 16ths, at least one; SONGS.releaseRest writes the rest only where no other note already ends it. */
function recPitchUp(){
  var d=T.recDown, ac=T.ctx || LP.SND.ctx, held;
  T.recDown=null;
  if(!d || T.rec!=="on" || !T.song || !ac || d.pat!==T.pat) return;
  held=Math.max(1,Math.round((ac.currentTime-d.sec)/SONGS.ticksToSec(SONGS.STEP,T.song.bpm)));
  var next=SONGS.releaseRest(T.song,d.pat,d.track,d.step,held);
  if(next===T.song) return;
  T.song=next;
  touch();
  renderGrid(); renderNav();
}
function recRestDown(e){
  if(T.rec==="off") return;
  if(e && e.preventDefault) e.preventDefault();
  recRest();
}
function recRest(){
  var track=noteTrack(), ac=T.ctx || LP.SND.ctx, at;
  if(!track || !T.song || !ac) return;
  at=recAt(ac.currentTime);
  if(at<0) return;
  T.song=SONGS.setRest(T.song,T.pat,track,at*SONGS.STEP);
  touch();
  renderGrid(); renderNav();
}
function recDrumDown(drum,e){
  if(T.rec==="off") return;
  if(e && e.preventDefault) e.preventDefault();
  recDrum(drum);
}
function recDrum(drum){
  var ac=T.ctx || LP.SND.ctx, at;
  if(SONGS.DRUMS.indexOf(drum)<0 || !T.song || !ac) return;
  T.drum=drum;
  renderTabs(); renderGrid();
  auditionDrum();
  at=recAt(ac.currentTime);
  if(at>=0){
    T.song=SONGS.setDrum(T.song,T.pat,drum,at,true,1);
    touch();
    renderTabs(); renderGrid(); renderNav();
  }
}
function keyTap(deg){
  if(T.rec!=="off") return;
  var track=noteTrack(), sel, note;
  if(!track || !T.song) return;
  deg+=octShift(track);
  T.noteDeg[track]=deg;
  sel=T.noteSel[track];
  if(sel>=0){
    note=SONGS.noteAt(T.song,T.pat,track,sel*SONGS.STEP);
    if(note){
      T.song=SONGS.setNote(T.song,T.pat,track,sel*SONGS.STEP,deg,SONGS.NOTE_VEL);
      touch();
      renderGrid(); renderNav();
      tourEvent("pitch");          /* only a key that actually changed a selected note moves the tour on */
    }
  }
  renderKeys();
  auditionNote(track,deg);
}
function chordTap(half){
  if(!T.loaded || !T.song) return;
  var tick=SONGS.CHORD_STEPS[half]*SONGS.STEP, note=SONGS.noteAt(T.song,T.pat,"chords",tick), deg, rest;
  T.focus=half;
  if(note){
    rest=SONGS.isRest(note);
    if(T.chordSel===half){
      T.song=SONGS.removeNote(T.song,T.pat,"chords",tick);
      T.chordSel=-1;
      touch();
      renderChords(); renderNav();
      return;
    }
    T.chordSel=half;
    renderChords();
    if(!rest) auditionChord(note.deg);
    tourEvent("chord");            /* selecting any occupied cell, a rest too, follows step 1 (12.10) */
    return;
  }
  deg=T.chordDeg||0;
  T.song=SONGS.setNote(T.song,T.pat,"chords",tick,deg,SONGS.NOTE_VEL);
  T.chordSel=half;
  touch();
  renderChords(); renderNav();
  auditionChord(deg);
  tourEvent("chord");
}
function chordKeyTap(deg){
  if(!T.song) return;
  T.chordDeg=deg;
  if(T.chordSel>=0){
    T.song=SONGS.setNote(T.song,T.pat,"chords",SONGS.CHORD_STEPS[T.chordSel]*SONGS.STEP,deg,SONGS.NOTE_VEL);
    touch();
    renderChords(); renderNav();
  }
  auditionChord(deg);
}
function selectSlot(i){
  if(!T.loaded || !T.song) return;
  var s=T.song.song||[0];
  i=Math.max(0,Math.min(s.length-1,i));
  /* tapping the slot already selected opens its sheet (12.12); another slot just selects it */
  if(i===T.slot){ T.focus=i; openSheet("slot"); return; }
  T.slot=i;
  T.focus=T.slot;
  renderSong(); renderNav();
}
/* the song screen's ▸ and the slot sheet's first row (12.8): play the chain from this slot to its end, then wrap
   back to the top. A song already playing restarts here, so this is also the way to jump to another bar. */
function playFromSlot(i){
  if(!T.loaded || !T.song) return;
  var s=T.song.song||[0];
  if(!(i>=0) || i>=s.length) i=0;
  T.slot=i;
  T.focus=i;
  T.sheet="";
  renderSong(); renderNav(); renderSheet();
  scrollSlotIntoView();
  if(T.playing) stopPlay();
  startPlay();
}
/* "+" selects the new last slot; the chain is the only scroller, so nudge just its scrollTop */
function scrollSlotIntoView(){
  var chain=$("studio-chain"), cell=chain && chain.children[T.slot];
  if(!chain || !cell) return;
  var cr=chain.getBoundingClientRect(), r=cell.getBoundingClientRect();
  if(r.top<cr.top) chain.scrollTop-=cr.top-r.top;
  else if(r.bottom>cr.bottom) chain.scrollTop+=r.bottom-cr.bottom;
}
/* the slot sheet's letters (12.13): one tap sets the slot, closes the sheet and counts as the tour's letter change.
   The player reads the live chain, so a letter picked while the song plays is heard from the next bar. */
function slotLetter(p){
  if(!T.song || !T.loaded) return;
  T.song=SONGS.setSlot(T.song,T.slot,p);
  touch();
  T.sheet="";
  renderSong(); renderNav(); renderTabs(); renderSheet();
  scrollSlotIntoView();
  tourEvent("slot");
}
function addSongSlot(){
  if(!T.loaded || !T.song) return;
  var s=T.song.song||[0];
  if(s.length>=SONGS.SONG_MAX){ toast(tr("studio.song.full")); return; }
  T.song=SONGS.addSlot(T.song,T.pat);
  T.slot=T.song.song.length-1;
  T.focus=T.slot;
  touch();
  renderSong(); renderNav(); renderTabs();
  scrollSlotIntoView();
}
/* the slot sheet's three edits (12.12): insert the slot's letter before it, copy it after it, or delete it. All three
   close the sheet and save like any other slot edit; the player reads the live chain, so they work while it plays. */
function insertSlotAt(i,p,sel){
  if(!T.loaded || !T.song) return;
  var s=T.song.song||[0];
  if(s.length>=SONGS.SONG_MAX){ toast(tr("studio.song.full")); return; }
  T.song=SONGS.insertSlot(T.song,i,p);
  mapSongEdit("insert",i);
  T.slot=Math.max(0,Math.min(T.song.song.length-1,sel));
  T.focus=T.slot;
  touch();
  T.sheet="";
  renderSong(); renderNav(); renderTabs(); renderSheet();
  scrollSlotIntoView();
}
function insertSlotBefore(){
  var s=(T.song&&T.song.song)||[0], i=T.slot;
  if(i<0 || i>=s.length) return;
  insertSlotAt(i,s[i],i);
}
function copySlotAfter(){
  var s=(T.song&&T.song.song)||[0], i=T.slot;
  if(i<0 || i>=s.length) return;
  insertSlotAt(i+1,s[i],i+1);
}
function deleteSlotAt(){
  var s=(T.song&&T.song.song)||[0], i=T.slot;
  if(!T.loaded || !T.song || s.length<=1 || i<0 || i>=s.length) return;
  T.song=SONGS.removeSlot(T.song,i);
  mapSongEdit("delete",i);
  T.slot=Math.min(i,T.song.song.length-1);
  T.focus=T.slot;
  touch();
  T.sheet="";
  renderSong(); renderNav(); renderTabs(); renderSheet();
  scrollSlotIntoView();
}
function pickDrum(drum,play,byUser){
  if(SONGS.DRUMS.indexOf(drum)<0) return;
  T.drum=drum;
  renderTabs(); renderGrid();
  if(play) auditionDrum();
  if(byUser) tourEvent("drum");
}
function nextDrum(){
  var i=SONGS.DRUMS.indexOf(T.drum);
  pickDrum(SONGS.DRUMS[(i+1)%SONGS.DRUMS.length],true,true);
}
function stopRepeatAll(){
  for(var i=0;i<T.repeats.length;i++) T.repeats[i]();
}
function bindRepeatAction(btn,act){
  var wait=0, every=0;
  function end(){ if(wait){ clearTimeout(wait); wait=0; } if(every){ clearInterval(every); every=0; } }
  btn.addEventListener("pointerdown",function(e){
    e.preventDefault();
    try{ btn.setPointerCapture(e.pointerId); }catch(x){}
    end();
    act();
    wait=setTimeout(function(){ every=setInterval(act,80); },400);
  });
  ["pointerup","pointercancel","lostpointercapture"].forEach(function(t){ btn.addEventListener(t,end); });
  T.repeats.push(end);
}
function bindRepeat(btn,delta){
  bindRepeatAction(btn,function(){ if(T.song) setBpm(T.song.bpm+delta); });
}
function moveFocus(key){
  var i=T.focus, s, tr;
  if(T.screen==="mixer"){
    if(key==="ArrowUp") i=Math.max(0,i-1);
    else if(key==="ArrowDown") i=Math.min(MIX_TRACKS.length-1,i+1);
    else if(key==="ArrowLeft"||key==="ArrowRight"){
      tr=trackById(MIX_TRACKS[Math.max(0,Math.min(MIX_TRACKS.length-1,i))]);
      if(tr) setTrackVol(tr.id,(tr.vol||0)+(key==="ArrowRight"?0.1:-0.1));
      T.kb=true;
      return;
    }
    T.focus=i;
    T.kb=true;
    renderMixer();
    return;
  }
  if(T.screen==="chords"){
    i=i===0 ? 1 : 0;
    if(i!==0 && i!==1) i=0;
  } else if(T.screen==="song"){
    s=(T.song&&T.song.song)||[0];
    if(key==="ArrowLeft") i=Math.max(0,i-1);
    else if(key==="ArrowRight") i=Math.min(s.length-1,i+1);
    else if(key==="ArrowUp") i=Math.max(0,i-4);
    else i=Math.min(s.length-1,i+4);
    if(i>=s.length) i=s.length-1;
  } else {
    if(key==="ArrowLeft") i=i%4===0 ? i+3 : i-1;
    else if(key==="ArrowRight") i=i%4===3 ? i-3 : i+1;
    else if(key==="ArrowUp") i=i<4 ? i+12 : i-4;
    else i=i>=12 ? i-4 : i+4;
  }
  T.focus=i;
  T.kb=true;
  if(T.screen==="chords") renderChords();
  else if(T.screen==="song") renderSong();
  else renderGrid();
}
function tapFocus(){
  if(T.screen==="drums") cellTap(T.focus);
  else if(noteTrack()) noteTap(noteTrack(),T.focus);
  else if(T.screen==="chords") chordTap(T.focus===1?1:0);
  else if(T.screen==="song") selectSlot(T.focus);
  else if(T.screen==="mixer") toggleMute(MIX_TRACKS[Math.max(0,Math.min(MIX_TRACKS.length-1,T.focus))]);
}
/* a question sheet (delete, restore, import, use a template...) is an .st-ask with its yes button first in the row:
   A is that button, as on every other dialog (issue #452) */
function askOpen(){ var sh=$("studio-sheet"); return !!(T.sheet && sh && sh.querySelector(".st-ask")); }
function askYes(){
  var sh=$("studio-sheet"), yes=sh && sh.querySelector(".st-ask .row .btn:not(.ghost)");
  if(yes && !yes.disabled) yes.click();
}
function confirmCopy(){
  if(T.copyTo>=0 && T.copyTo<SONGS.PATTERNS_MAX) copyTo(T.copyTo);
}
document.addEventListener("keydown",function(e){
  if(!visible()) return;
  /* the chin pad is hidden here, so a key core.js already took is the score viewfinder's (LP.snap shows the pad) */
  if(e.defaultPrevented || (LP.snap && LP.snap.isOpen())) return;
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.nodeName)) return;
  var key=e.key, done=true;
  if(key==="ArrowUp"||key==="ArrowDown"||key==="ArrowLeft"||key==="ArrowRight"){ if(!T.sheet) moveFocus(key); }
  else if(key==="x"||key==="X"){
    if(e.repeat) return;
    if(T.sheet==="new") newTape();
    else if(T.sheet==="demo") demoTape();
    else if(T.sheet==="copyask") confirmCopy();
    else if(T.sheet==="slot") insertSlotBefore();   /* A is the sheet's first row, like the other questions' 确认 */
    else if(T.sheet==="patname"){
      var pnb=$("studio-sheet").querySelector(".st-sheet-btn");
      if(pnb) pnb.click();
    }
    else if(T.sheet==="score"){
      var sa=document.activeElement, ss=$("studio-sheet"), sr=$("studio-score-read");
      if(sa && sa.tagName==="BUTTON" && ss && ss.contains(sa) && !sa.disabled) sa.click();
      else if(sr && !sr.disabled) sr.click();
    }
    else if(T.sheet==="noteplay"||T.sheet==="chordtype") sheetConfirm();
    else if(T.sheet) askYes();
    else tapFocus();
  }
  /* START plays and stops (design 12.2), but not under a question: the answer comes first (issue #452) */
  else if(key==="Enter"){ if(e.repeat) return; if(!askOpen()) togglePlay(); }
  else if(key==="Shift"){ if(e.repeat) return; if(!T.sheet && T.screen==="drums") nextDrum(); }
  else if((e.metaKey||e.ctrlKey) && (key==="z"||key==="Z")){ if(e.repeat) return; if(e.shiftKey) redo(); else undo(); }
  else if((e.metaKey||e.ctrlKey) && (key==="y"||key==="Y")){ if(e.repeat) return; redo(); }
  else if(key==="z"||key==="Z"){ if(e.repeat) return; if(T.sheet) closeSheet(); else if(T.tour) tourEnd(true); }
  else done=false;
  if(done) e.preventDefault();
});
/* boot.js only watches visibility once storage opened, so watch it here too: a hidden page never keeps sounding */
document.addEventListener("visibilitychange",function(){
  if(!document.hidden || !visible()) return;
  /* the AI job stays: iOS may drop its line while hidden, and the harness asks again or asks the user (12.20.7) */
  stopRepeatAll();
  stopPlay();
  flush();
});

/* ---------- home icon: a cassette, open window, two reels ---------- */
var ICON=["................","................",".00000000000000.",".03333333333330.",".03111111111130.",
  ".03100000000130.",".03103300330130.",".03103300330130.",".03103300330130.",".03100000000130.",
  ".03111111111130.",".03000000000030.",".03333333333330.",".00000000000000.","................","................"];

function open(){
  stopRepeatAll();
  T.sheet="";
  T.kb=false;
  /* opening always lands on the drums screen, pattern A (12.2) */
  T.screen="drums";
  T.pat=0;
  T.focus=0;
  T.slot=0;
  T.noteSel={bass:-1,melody:-1}; T.noteDeg={bass:0,melody:0}; T.oct={bass:0,melody:0};
  T.chordSel=-1; T.chordDeg=0;
  T.painted=null;
  T.rec="off"; T.recStartTick=0; T.metroNext=0; T.recBeat=-1; T.recLit=false;
  build();
  show("studio");
  showPad(false);
  ensureLocal();               /* the demo is visible while the one read is in flight; edits wait for T.loaded */
  renderAll();
  layout();
  setTimeout(layout,0);
  if(T.loaded){ maybeTour(); guideTip(); }
  else if(S.db) loadStore().then(function(){ if(visible()){ maybeTour(); guideTip(); } });
}
function leave(){
  endWav(T.wavJob);
  aiStopJob();
  clearScorePages();
  stopRepeatAll();
  stopPlay();
  tourEnd(false);
  flush();
  T.sheet="";
  if(T.built) renderSheet();
  awake();                           /* lets go of the screen if the tape machine held it (the next program asks after) */
  var a=document.activeElement;
  if(a && a.blur && $("v-studio").contains(a)) a.blur();
}

LP.builtin({id:"studio", label:"app.studio", icon:function(){ return ICON; }, view:"studio",
  open:open,
  leave:leave,
  lang:function(){ if(visible()){ renderAll(); if(T.tour) tourShow(T.tour.i); } },
  pause:function(){ stopRepeatAll(); stopPlay(); flush(); },
  resume:function(){},
  audio:function(){ onAudio(); },
  ready:function(){
    if(!S.db) return;
    refs();
    if(visible()) loadStore().then(function(){ if(visible()){ maybeTour(); guideTip(); } });
  },
  nostore:function(){
    ensureLocal();
    T.loaded=true;
    T.metaOk=false;            /* no store: a local tape, playable but never saved */
    if(visible()){ renderAll(); maybeTour(); guideTip(); }
  }});
})();
