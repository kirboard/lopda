/*
 * Lo-PDA Terminal: the virtual filesystem providers (M3).
 *
 * Each provider presents one part of the handheld as files. They are projections, not copies: a
 * read asks the built-in that owns the data, so /saves shows the store's bytes and no second
 * storage exists. Everything is read-only except /tmp, which lives in this module's memory only.
 *
 *   LopdaTermProviders.create({LP, S, db}) -> [system, apps, saves, notes, scripts, users, tmp]
 *
 * A provider is {id, mount, caps:{read,write,remove,mkdir,list}, list, read, stat, write, remove,
 * mkdir}. `db` is S.db at creation and may be null (storage not open yet); every call falls back to
 * the current S.db, so a provider made before boot still works once storage opens.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var MAX_TMP=1024*1024;

function fsError(code, message){
  var e=new Error(message || code);
  e.code=code;
  return e;
}
function clone(v){
  if(v==null || typeof v!=="object") return v;
  try{ return JSON.parse(JSON.stringify(v)); }catch(e){ return v; }
}
function textChunk(text){ return {kind:"text", text:String(text==null ? "" : text)}; }
function jsonChunk(value){ return {kind:"json", value:value}; }
function chunkText(value){
  if(typeof value==="string") return value;
  if(!value) return "";
  if(value.kind==="text") return String(value.text==null ? "" : value.text);
  if(value.kind==="lines"){
    var lines=value.lines || [];
    return lines.map(function(l){ return String(l==null ? "" : l); }).join("\n")+(lines.length ? "\n" : "");
  }
  if(value.kind==="json"){
    try{ return JSON.stringify(value.value); }catch(e){ return ""; }
  }
  if(value.text!=null) return String(value.text);
  return "";
}
function chunkSize(value){
  if(!value) return 0;
  if(value.kind==="json"){
    try{ var s=JSON.stringify(value.value); return s==null ? 0 : s.length+1; }catch(e){ return 0; }
  }
  return chunkText(value).length;
}
function entry(path, type, size, mtime, readonly, provider){
  var i=path.lastIndexOf("/");
  return {
    name:i<0 ? path : path.slice(i+1),
    path:path,
    type:type,
    size:type==="dir" ? 0 : (size||0),
    mtime:mtime||0,
    readonly:!!readonly,
    provider:provider
  };
}
function basename(path){
  var i=String(path).lastIndexOf("/");
  return i<0 ? String(path) : String(path).slice(i+1);
}
function parentPath(path){
  var i=String(path).lastIndexOf("/");
  return i<=0 ? "/" : String(path).slice(0,i);
}
function joinPath(parent, name){
  return parent==="/" ? "/"+name : parent+"/"+name;
}
function relUnder(path, mount){
  if(path===mount) return "";
  if(path.indexOf(mount+"/")===0) return path.slice(mount.length+1);
  throw fsError("ENOENT","no such path: "+path);
}
function configError(e){
  if(e && e.code==="ENOENT") return e;
  var code=e && e.code ? String(e.code) : "EIO";
  return fsError("EIO", code==="nodb" ? "storage is not available" : code);
}

function create(deps){
  deps=deps || {};
  var LP=deps.LP || window.LP || {};
  var S=deps.S || LP.S || {};
  var fixedDb=deps.db || null;
  function dbNow(){ return fixedDb || S.db || null; }
  function tr(key){ return typeof LP.tr==="function" ? LP.tr(key) : String(key); }
  function version(){ return LP.RUNTIME_VERSION==null ? "" : String(LP.RUNTIME_VERSION); }
  function lang(){ return LP.I18N && LP.I18N.lang ? String(LP.I18N.lang) : ""; }
  function builtins(){
    /* internal view-only registrations (note, run, set-*, script-*, sensors, snap, home-order)
       carry no label and are not programs: /apps and the counts show programs only */
    return (Array.isArray(LP.builtins) ? LP.builtins : []).filter(function(b){
      return b && typeof b.label==="string" && b.label;
    });
  }
  function apps(){ return Array.isArray(S.apps) ? S.apps : []; }

  /* ---------- /system ---------- */
  function storageInfo(){
    var out={quota:null, usage:null, persisted:null};
    var nav=typeof navigator!=="undefined" ? navigator : null;
    var st=nav && nav.storage ? nav.storage : null;
    var work=[];
    if(!st) return Promise.resolve(out);
    /* the browser's API is estimate() and persisted(); a test or an older shim may hand a plain
       object instead, so both shapes are read */
    if(typeof st.estimate==="function"){
      work.push(Promise.resolve().then(function(){ return st.estimate(); }).then(function(e){
        if(e){
          if(typeof e.quota==="number") out.quota=e.quota;
          if(typeof e.usage==="number") out.usage=e.usage;
        }
      },function(){}));
    } else if(st.estimate && typeof st.estimate==="object"){
      if(typeof st.estimate.quota==="number") out.quota=st.estimate.quota;
      if(typeof st.estimate.usage==="number") out.usage=st.estimate.usage;
    }
    if(typeof st.quota==="number") out.quota=st.quota;
    if(typeof st.usage==="number") out.usage=st.usage;
    if(typeof st.persisted==="function"){
      work.push(Promise.resolve().then(function(){ return st.persisted(); }).then(function(v){
        out.persisted=!!v;
      },function(){}));
    } else if(typeof st.persisted==="boolean"){
      out.persisted=st.persisted;
    }
    return Promise.all(work).then(function(){ return out; });
  }
  function infoText(st){
    var lines=[
      "Device:         Lo-PDA",
      "Runtime:        "+version(),
      "Language:       "+lang(),
      "Applications:   "+apps().length,
      "Built-in:       "+builtins().length,
      "Storage:        "+(dbNow() ? "IndexedDB" : "unavailable"),
      "Persistence:    "+(st.persisted==null ? "unknown" : String(st.persisted))
    ];
    return lines.join("\n")+"\n";
  }
  function storageText(st){
    var lines=[
      "quota: "+st.quota,
      "usage: "+st.usage,
      "persisted: "+st.persisted
    ];
    return lines.join("\n")+"\n";
  }
  function configValue(st){
    return {
      runtime:version(),
      lang:lang(),
      storage:{quota:st.quota, usage:st.usage, persisted:st.persisted},
      apps:apps().length,
      builtins:builtins().length,
      shell:{version:version()}
    };
  }
  function systemValue(name){
    if(name==="version") return textChunk(version()+"\n");
    if(name==="storage") return storageInfo().then(function(st){ return textChunk(storageText(st)); });
    if(name==="info") return storageInfo().then(function(st){ return textChunk(infoText(st)); });
    if(name==="config.json") return storageInfo().then(function(st){ return jsonChunk(configValue(st)); });
    return Promise.reject(fsError("ENOENT","no such file: /system/"+name));
  }
  var system={
    id:"system", mount:"/system",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path!=="/system") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return Promise.resolve([
        entry("/system/info","file",0,0,true,"system"),
        entry("/system/version","file",0,0,true,"system"),
        entry("/system/storage","file",0,0,true,"system"),
        entry("/system/config.json","file",0,0,true,"system")
      ]);
    },
    read:function(path){
      if(path==="/system") return Promise.reject(fsError("EISDIR","is a directory: "+path));
      if(path.indexOf("/system/")!==0) return Promise.reject(fsError("ENOENT","no such file: "+path));
      return systemValue(path.slice("/system/".length));
    },
    stat:function(path){
      if(path==="/system") return Promise.resolve(entry("/system","dir",0,0,true,"system"));
      return Promise.resolve(systemValue(path.slice("/system/".length))).then(function(chunk){
        return entry(path,"file",chunkSize(chunk),0,true,"system");
      });
    },
    write:function(){ return Promise.reject(fsError("EACCES","/system is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/system is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/system is read-only")); }
  };

  /* ---------- /apps ---------- */
  function appManifest(a, builtin){
    var out={id:String(a.id)};
    if(typeof a.name==="string" && a.name) out.name=a.name;
    if(a.i18n && typeof a.i18n==="object") out.i18n=clone(a.i18n);
    if(typeof a.description==="string" && a.description) out.description=a.description;
    if(typeof a.version==="string" && a.version) out.version=a.version;
    if(typeof a.author==="string" && a.author) out.author=a.author;
    if(typeof a.category==="string" && a.category) out.category=a.category;
    if(Array.isArray(a.permissions)) out.permissions=a.permissions.slice();
    if(Array.isArray(a.icon)) out.icon=clone(a.icon);
    if(a.buttons===true) out.buttons=true;
    if(Array.isArray(a.cheats) && a.cheats.length) out.cheats=clone(a.cheats);
    out.builtin=!!builtin;
    return out;
  }
  function appMap(){
    var map={}, order=[];
    builtins().forEach(function(b){
      if(!b || typeof b.id!=="string" || !b.id) return;
      if(!map[b.id]) order.push(b.id);
      map[b.id]=appManifest({id:b.id, name:tr(b.label)}, true);
    });
    apps().forEach(function(a){
      if(!a || typeof a.id!=="string" || !a.id) return;
      if(!map[a.id]) order.push(a.id);
      map[a.id]=appManifest(a, false);
    });
    order.sort();
    return order.map(function(id){ return map[id]; });
  }
  function appIndexValue(){ return {v:1, apps:appMap()}; }
  function appId(path){
    var m=/^\/apps\/([^\/]+)\/manifest\.json$/.exec(path);
    return m ? m[1] : null;
  }
  function appDirId(path){
    var m=/^\/apps\/([^\/]+)$/.exec(path);
    return m ? m[1] : null;
  }
  function findApp(id){
    var found=null;
    appMap().forEach(function(a){ if(a.id===id) found=a; });
    return found;
  }
  var appsProvider={
    id:"apps", mount:"/apps",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path==="/apps"){
        var out=[entry("/apps/index.json","file",0,0,true,"apps")];
        appMap().forEach(function(a){ out.push(entry(joinPath("/apps",a.id),"dir",0,0,true,"apps")); });
        return Promise.resolve(out);
      }
      if(path==="/apps/index.json") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      var fileId=appId(path);
      if(fileId!==null){
        if(findApp(fileId)) return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
        return Promise.reject(fsError("ENOENT","no such app: "+fileId));
      }
      var dirId=appDirId(path);
      if(dirId!==null){
        if(findApp(dirId)) return Promise.resolve([entry(path+"/manifest.json","file",0,0,true,"apps")]);
        return Promise.reject(fsError("ENOENT","no such app: "+dirId));
      }
      return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
    },
    read:function(path){
      if(path==="/apps") return Promise.reject(fsError("EISDIR","is a directory: /apps"));
      if(path==="/apps/index.json") return Promise.resolve(jsonChunk(clone(appIndexValue())));
      var id=appId(path);
      if(id!==null){
        var found=findApp(id);
        if(found) return Promise.resolve(jsonChunk(clone(found)));
        return Promise.reject(fsError("ENOENT","no such file: "+path));
      }
      var dirId=appDirId(path);
      if(dirId!==null){
        if(findApp(dirId)) return Promise.reject(fsError("EISDIR","is a directory: "+path));
        return Promise.reject(fsError("ENOENT","no such entry: "+path));
      }
      return Promise.reject(fsError("ENOENT","no such file: "+path));
    },
    stat:function(path){
      if(path==="/apps") return Promise.resolve(entry("/apps","dir",0,0,true,"apps"));
      if(path==="/apps/index.json"){
        var v=appIndexValue();
        return Promise.resolve(entry(path,"file",JSON.stringify(v).length,0,true,"apps"));
      }
      var id=appId(path);
      if(id!==null){
        var found=findApp(id);
        if(found) return Promise.resolve(entry(path,"file",JSON.stringify(found).length,0,true,"apps"));
        return Promise.reject(fsError("ENOENT","no such file: "+path));
      }
      if(path.indexOf("/apps/")===0 && path.split("/").length===3){
        var dirId=appDirId(path);
        if(dirId!==null && findApp(dirId))
          return Promise.resolve(entry(path,"dir",0,0,true,"apps"));
      }
      return Promise.reject(fsError("ENOENT","no such entry: "+path));
    },
    write:function(){ return Promise.reject(fsError("EACCES","/apps is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/apps is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/apps is read-only")); }
  };

  /* ---------- /saves ---------- */
  function savesApi(){
    if(!LP.appSaves) throw fsError("EIO","the app saves API is not loaded");
    return LP.appSaves;
  }
  function saveRows(){
    return Promise.resolve().then(function(){ return savesApi().list(); }).then(function(rows){
      return Array.isArray(rows) ? rows : [];
    }, function(e){ throw configError(e); });
  }
  function saveId(path){
    var m=/^\/saves\/([^\/]+)\.json$/.exec(path);
    return m ? m[1] : null;
  }
  function saveIndexValue(rows){ return {v:1, saves:rows}; }
  function saveDoc(rec){
    var out={v:1, kv:rec.kv};
    if(rec.schema!=null) out.schema=rec.schema;
    out.updated=rec.updated||0;
    out.bytes=typeof rec.bytes==="number" ? rec.bytes : 0;
    if(rec.app) out.app=rec.app;
    return out;
  }
  var savesProvider={
    id:"saves", mount:"/saves",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path!=="/saves") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return saveRows().then(function(rows){
        var out=[entry("/saves/index.json","file",0,0,true,"saves")];
        rows.forEach(function(r){
          out.push(entry(joinPath("/saves",String(r.id)+".json"),"file",r.size||0,r.updated||0,true,"saves"));
        });
        return out;
      });
    },
    read:function(path){
      if(path==="/saves") return Promise.reject(fsError("EISDIR","is a directory: /saves"));
      if(path==="/saves/index.json"
        ) return saveRows().then(function(rows){ return jsonChunk(clone(saveIndexValue(rows))); });
      var id=saveId(path);
      if(id===null) return Promise.reject(fsError("ENOENT","no such file: "+path));
      return Promise.resolve().then(function(){ return savesApi().read(id); }).then(function(rec){
        if(!rec) throw fsError("ENOENT","no such save: "+id);
        return jsonChunk(saveDoc(rec));
      }, function(e){ throw configError(e); });
    },
    stat:function(path){
      if(path==="/saves") return Promise.resolve(entry("/saves","dir",0,0,true,"saves"));
      if(path==="/saves/index.json"){
        return saveRows().then(function(rows){
          return entry(path,"file",JSON.stringify(saveIndexValue(rows)).length,0,true,"saves");
        });
      }
      var id=saveId(path);
      if(id===null) return Promise.reject(fsError("ENOENT","no such entry: "+path));
      return saveRows().then(function(rows){
        var row=null;
        rows.forEach(function(r){ if(String(r.id)===id) row=r; });
        if(!row) throw fsError("ENOENT","no such save: "+id);
        return entry(path,"file",row.size||0,row.updated||0,true,"saves");
      });
    },
    write:function(){ return Promise.reject(fsError("EACCES","/saves is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/saves is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/saves is read-only")); }
  };

  /* ---------- /notes ---------- */
  function notesApi(){
    if(!LP.notes) throw fsError("EIO","the notes API is not loaded");
    return LP.notes;
  }
  function noteRows(){
    return Promise.resolve().then(function(){ return notesApi().list(); }).then(function(rows){
      return (Array.isArray(rows) ? rows : []).filter(function(n){ return !n.deleted; });
    }, function(e){ throw configError(e); });
  }
  function noteId(path){
    var m=/^\/notes\/([^\/]+)\.md$/.exec(path);
    return m ? m[1] : null;
  }
  function noteIndexValue(rows){
    return {v:1, notes:rows.map(function(n){
      return {id:n.id, title:n.title||"", day:n.day==null ? null : n.day,
        updated:n.updated||0, pinned:!!n.pinned, src:n.src==null ? null : n.src};
    })};
  }
  var notesProvider={
    id:"notes", mount:"/notes",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path!=="/notes") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return noteRows().then(function(rows){
        var out=[entry("/notes/index.json","file",0,0,true,"notes")];
        rows.forEach(function(n){
          out.push(entry(joinPath("/notes",String(n.id)+".md"),"file",0,n.updated||0,true,"notes"));
        });
        return out;
      });
    },
    read:function(path){
      if(path==="/notes") return Promise.reject(fsError("EISDIR","is a directory: /notes"));
      if(path==="/notes/index.json")
        return noteRows().then(function(rows){ return jsonChunk(noteIndexValue(rows)); });
      var id=noteId(path);
      if(id===null) return Promise.reject(fsError("ENOENT","no such file: "+path));
      return Promise.resolve().then(function(){ return notesApi().read(id); }).then(function(n){
        if(!n || n.deleted) throw fsError("ENOENT","no such note: "+id);
        return textChunk(n.body==null ? "" : n.body);
      }, function(e){ throw configError(e); });
    },
    stat:function(path){
      if(path==="/notes") return Promise.resolve(entry("/notes","dir",0,0,true,"notes"));
      if(path==="/notes/index.json"){
        return noteRows().then(function(rows){
          return entry(path,"file",JSON.stringify(noteIndexValue(rows)).length,0,true,"notes");
        });
      }
      var id=noteId(path);
      if(id===null) return Promise.reject(fsError("ENOENT","no such entry: "+path));
      return Promise.resolve().then(function(){ return notesApi().read(id); }).then(function(n){
        if(!n || n.deleted) throw fsError("ENOENT","no such note: "+id);
        return entry(path,"file",String(n.body==null ? "" : n.body).length,n.updated||0,true,"notes");
      }, function(e){ throw configError(e); });
    },
    write:function(){ return Promise.reject(fsError("EACCES","/notes is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/notes is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/notes is read-only")); }
  };

  /* ---------- /scripts ---------- */
  function scriptsApi(){
    if(!LP.scripts) throw fsError("EIO","the scripts API is not loaded");
    return LP.scripts;
  }
  function scriptRows(){
    return Promise.resolve().then(function(){ return scriptsApi().list(); }).then(function(rows){
      return Array.isArray(rows) ? rows : [];
    }, function(e){ throw configError(e); });
  }
  function scriptIndexValue(rows){ return {v:1, scripts:rows}; }
  var scriptsProvider={
    id:"scripts", mount:"/scripts",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path!=="/scripts") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return scriptRows().then(function(rows){
        return [entry("/scripts/index.json","file",JSON.stringify(scriptIndexValue(rows)).length,0,true,"scripts")];
      });
    },
    read:function(path){
      if(path==="/scripts") return Promise.reject(fsError("EISDIR","is a directory: /scripts"));
      if(path!=="/scripts/index.json") return Promise.reject(fsError("ENOENT","no such file: "+path));
      return scriptRows().then(function(rows){ return jsonChunk(scriptIndexValue(rows)); });
    },
    stat:function(path){
      if(path==="/scripts") return Promise.resolve(entry("/scripts","dir",0,0,true,"scripts"));
      if(path!=="/scripts/index.json") return Promise.reject(fsError("ENOENT","no such entry: "+path));
      return scriptRows().then(function(rows){
        return entry(path,"file",JSON.stringify(scriptIndexValue(rows)).length,0,true,"scripts");
      });
    },
    write:function(){ return Promise.reject(fsError("EACCES","/scripts is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/scripts is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/scripts is read-only")); }
  };

  /* ---------- /users ---------- */
  function settingsRef(){
    if(S.refs && S.refs.settings) return S.refs.settings;
    var db=dbNow();
    return db && typeof db.doc==="function" ? db.doc("data/users/local/settings") : null;
  }
  /* the effective settings exist even before Settings has written its document: build them from
     the runtime's own values, then let the stored document override its whitelisted fields */
  function settingsDefaults(){
    var snd=LP.SND || null;
    var hasVol=!!snd && typeof snd.vol==="number";
    return {
      sound:hasVol ? snd.vol>0 : true,
      volume:hasVol ? snd.vol : 2,
      ui:!snd || snd.uiOn!==false,
      lang:lang() || "en",
      homeTipDismissed:!!S.homeTipDismissed
    };
  }
  function preferences(){
    var out=settingsDefaults(), ref=settingsRef();
    if(!ref) return Promise.resolve(out);
    return Promise.resolve().then(function(){ return ref.get(); }).then(function(sn){
      if(!sn || !sn.exists) return out;
      var d=sn.data() || {}, keys=["sound","volume","ui","lang","homeTipDismissed"];
      keys.forEach(function(k){
        if(d[k]!==undefined) out[k]=clone(d[k]);
      });
      return out;
    }, function(e){
      if(e && e.code==="ENOENT") return out;
      throw configError(e);
    });
  }
  var usersProvider={
    id:"users", mount:"/users",
    caps:{read:true, write:false, remove:false, mkdir:false, list:true},
    list:function(path){
      if(path!=="/users") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return Promise.resolve([entry("/users/preferences.json","file",0,0,true,"users")]);
    },
    read:function(path){
      if(path==="/users") return Promise.reject(fsError("EISDIR","is a directory: /users"));
      if(path!=="/users/preferences.json") return Promise.reject(fsError("ENOENT","no such file: "+path));
      return preferences().then(function(prefs){ return jsonChunk(prefs); });
    },
    stat:function(path){
      if(path==="/users") return Promise.resolve(entry("/users","dir",0,0,true,"users"));
      if(path!=="/users/preferences.json") return Promise.reject(fsError("ENOENT","no such entry: "+path));
      return preferences().then(function(prefs){
        return entry(path,"file",JSON.stringify(prefs).length,0,true,"users");
      });
    },
    write:function(){ return Promise.reject(fsError("EACCES","/users is read-only")); },
    remove:function(){ return Promise.reject(fsError("EACCES","/users is read-only")); },
    mkdir:function(){ return Promise.reject(fsError("EACCES","/users is read-only")); }
  };

  /* ---------- /tmp: memory only, capped ---------- */
  var tmpEntries=Object.create(null);
  function tmpStat(path){
    if(path==="/tmp") return entry("/tmp","dir",0,0,false,"tmp");
    var rel=relUnder(path,"/tmp");
    var e=tmpEntries[rel];
    if(!e) throw fsError("ENOENT","no such file or directory: "+path);
    return entry(path,e.type,e.type==="file" ? String(e.data||"").length : 0,e.mtime||0,false,"tmp");
  }
  function tmpParent(rel){
    var i=rel.lastIndexOf("/");
    return i<0 ? "" : rel.slice(0,i);
  }
  function tmpSizeWithout(rel){
    var total=0;
    Object.keys(tmpEntries).forEach(function(k){
      var e=tmpEntries[k];
      if(k!==rel && e && e.type==="file") total+=String(e.data||"").length;
    });
    return total;
  }
  var tmpProvider={
    id:"tmp", mount:"/tmp",
    caps:{read:true, write:true, remove:true, mkdir:true, list:true},
    resetTmp:function(){ tmpEntries=Object.create(null); },
    list:function(path){
      if(path==="/tmp") return Promise.resolve(children(""));
      var rel=relUnder(path,"/tmp"), e=tmpEntries[rel];
      if(!e) return Promise.reject(fsError("ENOENT","no such directory: "+path));
      if(e.type!=="dir") return Promise.reject(fsError("ENOTDIR","not a directory: "+path));
      return Promise.resolve(children(rel));
    },
    read:function(path){
      if(path==="/tmp") return Promise.reject(fsError("EISDIR","is a directory: /tmp"));
      var rel=relUnder(path,"/tmp"), e=tmpEntries[rel];
      if(!e) return Promise.reject(fsError("ENOENT","no such file: "+path));
      if(e.type==="dir") return Promise.reject(fsError("EISDIR","is a directory: "+path));
      return Promise.resolve(textChunk(e.data||""));
    },
    stat:function(path){
      try{ return Promise.resolve(tmpStat(path)); }
      catch(e){ return Promise.reject(e); }
    },
    write:function(path, value, opts){
      if(path==="/tmp") return Promise.reject(fsError("EISDIR","is a directory: /tmp"));
      var rel=relUnder(path,"/tmp"), e=tmpEntries[rel];
      if(e && e.type==="dir") return Promise.reject(fsError("EISDIR","is a directory: "+path));
      var parent=tmpParent(rel), pe=parent==="" ? {type:"dir"} : tmpEntries[parent];
      if(!pe) return Promise.reject(fsError("ENOENT","no such directory: "+parentPath(path)));
      if(pe.type!=="dir") return Promise.reject(fsError("ENOTDIR","not a directory: "+parentPath(path)));
      var add=chunkText(value);
      var data=(opts && opts.append ? String((e && e.data)||"") : "")+add;
      if(tmpSizeWithout(rel)+data.length>MAX_TMP)
        return Promise.reject(fsError("EIO","/tmp is full"));
      tmpEntries[rel]={type:"file", data:data, mtime:Date.now()};
      return Promise.resolve(true);
    },
    remove:function(path){
      if(path==="/tmp") return Promise.reject(fsError("EACCES","cannot remove /tmp"));
      var rel=relUnder(path,"/tmp"), e=tmpEntries[rel];
      if(!e) return Promise.reject(fsError("ENOENT","no such entry: "+path));
      if(e.type==="dir"){
        var hasChild=Object.keys(tmpEntries).some(function(k){ return tmpParent(k)===rel; });
        if(hasChild) return Promise.reject(fsError("EACCES","directory not empty: "+path));
      }
      delete tmpEntries[rel];
      return Promise.resolve(true);
    },
    mkdir:function(path){
      if(path==="/tmp") return Promise.reject(fsError("EEXIST","already exists: /tmp"));
      var rel=relUnder(path,"/tmp");
      if(tmpEntries[rel]) return Promise.reject(fsError("EEXIST","already exists: "+path));
      var parent=tmpParent(rel), pe=parent==="" ? {type:"dir"} : tmpEntries[parent];
      if(!pe) return Promise.reject(fsError("ENOENT","no such directory: "+parentPath(path)));
      if(pe.type!=="dir") return Promise.reject(fsError("ENOTDIR","not a directory: "+parentPath(path)));
      tmpEntries[rel]={type:"dir", mtime:Date.now()};
      return Promise.resolve(true);
    }
  };
  function children(rel){
    var out=[];
    Object.keys(tmpEntries).forEach(function(k){
      if(tmpParent(k)!==rel) return;
      var e=tmpEntries[k], name=basename(k);
      out.push(entry(joinPath("/tmp",k),"file",0,0,false,"tmp"));
      out[out.length-1].name=name;
      out[out.length-1].type=e.type;
      out[out.length-1].size=e.type==="file" ? String(e.data||"").length : 0;
      out[out.length-1].mtime=e.mtime||0;
    });
    out.sort(function(a,b){ return a.name<b.name ? -1 : a.name>b.name ? 1 : 0; });
    return out;
  }

  return [system, appsProvider, savesProvider, notesProvider, scriptsProvider, usersProvider, tmpProvider];
}

window.LopdaTermProviders={create:create};
})();
