/*
 * Lo-PDA Terminal: the app save commands (M5).
 *
 *   LopdaTermCommandsSaves.register(registry, {tr, LP}) -> undefined
 *
 * Saves are the only native data the Terminal may change. Everything here goes through
 * LP.appSaves.read/list/write; no VFS write is made and no save document is created or deleted.
 * `saves edit` keeps a private working copy in ctx.session.savesEdit; get/set/unset/diff/rollback
 * change only that copy, and `commit --yes` is the single native write.
 *
 * A JSON path is dot/bracket notation (player.money, items[0].name). get/set/unset require the
 * path to exist; `set --create` (M9, terminal-progress.md 13.2) may write a path that does not
 * exist yet, through LopdaCheats.setPath: missing objects are made, an array grows only by its next
 * index. It still changes only the working copy. Errors are term.err.*; a usage or unknown option is 2,
 * every native refusal is 1 with its own message.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var SAVES_USAGE="saves list [--json] | info <id> | inspect <id> | export <id> | edit <id> | "+
  "get <path> | set [--create] <path> <value> | unset <path> | diff | commit [--yes] | rollback";
var DIFF_MAX=400;

function has(obj, key){
  return Object.prototype.hasOwnProperty.call(obj, key);
}
function clone(v){
  if(v===undefined) return undefined;
  try{ return JSON.parse(JSON.stringify(v)); }
  catch(e){ return v; }
}
function cell(v){
  return v==null ? "-" : String(v);
}
function appLabel(app){
  if(app==null) return "-";
  if(typeof app==="string") return app;
  if(typeof app==="object"){
    if(app.id!=null) return String(app.id);
    if(app.name!=null) return String(app.name);
    return "-";
  }
  return String(app);
}

/* "a.b[0].c" and "0.id" become ["a","b","0","c"]; an invalid path is null */
function parsePath(path){
  if(typeof path!=="string" || !path.length) return null;
  var norm=path.replace(/\[(\d+)\]/g, ".$1");
  if(/[\[\]]/.test(norm)) return null;
  if(norm.charAt(0)===".") norm=norm.slice(1);
  if(!norm.length) return null;
  var parts=norm.split("."), i;
  for(i=0;i<parts.length;i++) if(!parts[i]) return null;
  return parts;
}
/* a path may only walk real data: no prototype keys, and an array is addressed by an index only */
function safeStep(cur, token){
  if(cur==null || typeof cur!=="object") return false;
  if(token==="__proto__" || token==="prototype" || token==="constructor") return false;
  if(Array.isArray(cur)) return /^\d+$/.test(token);
  return true;
}
function keyExists(parent, key){
  if(Array.isArray(parent)){
    if(!/^\d+$/.test(key)) return false;
    var n=Number(key);
    return n>=0 && n<parent.length && has(parent, key);
  }
  return has(parent, key);
}
function pick(value, tokens){
  var cur=value, i, t;
  for(i=0;i<tokens.length;i++){
    t=tokens[i];
    if(!safeStep(cur, t) || !has(cur, t)) return {ok:false};
    cur=cur[t];
  }
  return {ok:true, value:cur};
}
function parentOf(value, tokens){
  var cur=value, i, t;
  for(i=0;i<tokens.length-1;i++){
    t=tokens[i];
    if(!safeStep(cur, t) || !has(cur, t)) return {ok:false};
    cur=cur[t];
  }
  if(!safeStep(cur, tokens[tokens.length-1])) return {ok:false};
  return {ok:true, parent:cur, key:tokens[tokens.length-1]};
}
/* a save document as the provider presents it; the same shape inspect and export use */
function saveDoc(rec){
  var out={v:1, kv:clone(rec.kv)};
  if(rec.schema!=null) out.schema=rec.schema;
  out.updated=rec.updated||0;
  out.bytes=typeof rec.bytes==="number" ? rec.bytes : 0;
  if(rec.app) out.app=clone(rec.app);
  return out;
}
function prettyLines(value){
  var s;
  try{ s=JSON.stringify(value, null, 2); }catch(e){ s=String(value); }
  if(s===undefined) s="null";
  return s.split("\n");
}
function lcs(a, b){
  var m=a.length, n=b.length, dp=[], i, j, out=[];
  for(i=0;i<=m;i++){
    dp.push([]);
    for(j=0;j<=n;j++) dp[i].push(0);
  }
  for(i=m-1;i>=0;i--){
    for(j=n-1;j>=0;j--){
      dp[i][j]=a[i]===b[j] ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j], dp[i][j+1]);
    }
  }
  i=0; j=0;
  while(i<m || j<n){
    if(i<m && j<n && a[i]===b[j]){ out.push(" "+a[i]); i++; j++; continue; }
    if(j<n && (i>=m || dp[i][j+1]>=dp[i+1][j])){ out.push("+"+b[j]); j++; continue; }
    out.push("-"+a[i]); i++;
  }
  return out;
}
function replacement(a, b){
  var out=[], i;
  for(i=0;i<a.length;i++) out.push("-"+a[i]);
  for(i=0;i<b.length;i++) out.push("+"+b[i]);
  return out;
}
function diffLines(a, b){
  var same=a.length===b.length, i;
  if(same){
    for(i=0;i<a.length;i++) if(a[i]!==b[i]){ same=false; break; }
  }
  if(same) return null;
  return a.length>DIFF_MAX || b.length>DIFF_MAX ? replacement(a, b) : lcs(a, b);
}

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);
  var lp=(deps && deps.LP) || window.LP || {};

  function api(){
    return lp.appSaves && typeof lp.appSaves.read==="function" ? lp.appSaves : null;
  }
  function errLine(ctx, key, vars){
    return C.writeErr(ctx, tr(key, vars)+"\n").then(function(){ return 1; });
  }
  function savesUnavailable(ctx){
    return errLine(ctx, "term.err.saves");
  }
  function badPath(ctx, path){
    return errLine(ctx, "term.err.jsonpath", {path:String(path)});
  }
  function noEdit(ctx){
    return errLine(ctx, "term.err.saveedit");
  }
  function current(ctx){
    return ctx && ctx.session && ctx.session.savesEdit ? ctx.session.savesEdit : null;
  }
  function readSave(id){
    var a=api();
    if(!a) return Promise.reject({code:"saves"});
    return Promise.resolve().then(function(){ return a.read(id); });
  }
  /* a read refusal: missing is a null result; the store reports damage and flush failures as codes */
  function readFail(ctx, id, e){
    var code=e && e.code ? String(e.code) : "";
    if(code==="missing") return errLine(ctx, "term.err.savemissing", {id:id});
    if(code==="corrupt") return errLine(ctx, "term.err.savecorrupt", {id:id});
    if(code==="newer") return errLine(ctx, "term.err.savenewer", {id:id});
    if(code==="running") return errLine(ctx, "term.err.saverunning", {id:id});
    return savesUnavailable(ctx);
  }
  /* a write refusal keeps the working copy; the result union names the reason */
  function commitFail(ctx, id, code){
    code=code==null ? "" : String(code);
    if(code==="missing") return errLine(ctx, "term.err.savemissing", {id:id});
    if(code==="corrupt") return errLine(ctx, "term.err.savecorrupt", {id:id});
    if(code==="newer") return errLine(ctx, "term.err.savenewer", {id:id});
    if(code==="running") return errLine(ctx, "term.err.saverunning", {id:id});
    if(code==="stale") return errLine(ctx, "term.err.savestale", {id:id});
    if(code==="too_big") return errLine(ctx, "term.err.savetobig");
    if(code==="invalid") return errLine(ctx, "term.err.saveinvalid");
    if(code==="readfail" || code==="writefail") return errLine(ctx, "term.err.savewrite", {code:code});
    if(code==="nodb" || code==="saves" || !code) return savesUnavailable(ctx);
    return errLine(ctx, "term.err.savewrite", {code:code});
  }
  function editMeta(ctx, id, rec){
    var out=[
      "id: "+String(rec.id==null ? id : rec.id),
      "schema: "+cell(rec.schema),
      "updated: "+cell(rec.updated),
      "bytes: "+cell(rec.bytes)
    ];
    return C.lines(ctx, out).then(function(){ return 0; });
  }
  function printDiff(ctx, edit){
    var lines=diffLines(prettyLines(edit.base), prettyLines(edit.working));
    if(!lines) return C.text(ctx, tr("term.save.nochanges")+"\n");
    return C.lines(ctx, lines);
  }
  function exportErr(ctx, code){
    return C.writeErr(ctx, tr("term.err.export",{code:code==null ? "unavailable" : String(code)})+"\n")
      .then(function(){ return 1; });
  }

  function list(args, ctx){
    var json=false;
    if(args.length===1 && args[0]==="--json") json=true;
    else if(args.length===1 && String(args[0]).length>1 && String(args[0]).charAt(0)==="-") return C.optionErr(ctx, tr, args[0]);
    else if(args.length) return C.usage(ctx, tr, SAVES_USAGE);
    var a=api();
    if(!a || typeof a.list!=="function") return savesUnavailable(ctx);
    return Promise.resolve().then(function(){ return a.list(); }).then(function(rows){
      rows=Array.isArray(rows) ? rows : [];
      if(json) return C.write(ctx, {kind:"json", value:rows}).then(function(){ return 0; });
      var out=[], i;
      for(i=0;i<rows.length;i++){
        var r=rows[i] || {};
        out.push(cell(r.id)+"  "+cell(r.name)+"  "+cell(r.size)+"  "+
          cell(r.updated)+"  "+cell(r.schema)+"  "+cell(r.bad));
      }
      return C.lines(ctx, out).then(function(){ return 0; });
    }, function(){ return savesUnavailable(ctx); });
  }

  function info(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var id=String(args[0]);
    return readSave(id).then(function(rec){
      if(!rec) return errLine(ctx, "term.err.savemissing", {id:id});
      var out=[
        "id: "+String(rec.id==null ? id : rec.id),
        "schema: "+cell(rec.schema),
        "updated: "+cell(rec.updated),
        "bytes: "+cell(rec.bytes),
        "app: "+appLabel(rec.app)
      ];
      return C.lines(ctx, out).then(function(){ return 0; });
    }, function(e){ return readFail(ctx, id, e); });
  }

  function inspect(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var id=String(args[0]);
    return readSave(id).then(function(rec){
      if(!rec) return errLine(ctx, "term.err.savemissing", {id:id});
      return C.write(ctx, {kind:"json", value:saveDoc(rec)}).then(function(){ return 0; });
    }, function(e){ return readFail(ctx, id, e); });
  }

  function exportSave(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var id=String(args[0]);
    var name="lopda-save-"+id+".json";
    return readSave(id).then(function(rec){
      if(!rec) return errLine(ctx, "term.err.savemissing", {id:id});
      if(typeof lp.saveBlob!=="function" || typeof Blob==="undefined") return exportErr(ctx, "unavailable");
      var doc=saveDoc(rec), body;
      try{ body=JSON.stringify(doc, null, 2); }
      catch(e){ return exportErr(ctx, "invalid"); }
      if(body==null) body="null";
      var blob=new Blob([body], {type:"application/json"});
      return Promise.resolve().then(function(){ return lp.saveBlob(blob, name); }).then(function(){
        return C.text(ctx, tr("term.save.exported",{name:name})+"\n").then(function(){ return 0; });
      }, function(e){ return exportErr(ctx, e && e.code); });
    }, function(e){ return readFail(ctx, id, e); });
  }

  function edit(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var id=String(args[0]);
    return readSave(id).then(function(rec){
      if(!rec) return errLine(ctx, "term.err.savemissing", {id:id});
      /* only a successful read replaces an older working copy */
      ctx.session.savesEdit={
        id:id,
        base:clone(rec.kv),
        working:clone(rec.kv),
        updated:rec.updated||0
      };
      return editMeta(ctx, id, rec);
    }, function(e){ return readFail(ctx, id, e); });
  }

  function get(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    var path=String(args[0]), tokens=parsePath(path);
    if(!tokens) return badPath(ctx, path);
    var got=pick(e.working, tokens);
    if(!got.ok) return badPath(ctx, path);
    return C.write(ctx, {kind:"json", value:got.value}).then(function(){ return 0; });
  }

  function set(args, ctx){
    var create=false;
    if(args.length && String(args[0])==="--create"){ create=true; args=args.slice(1); }
    else if(args.length && String(args[0]).length>1 && String(args[0]).charAt(0)==="-" && String(args[0]).charAt(1)==="-")
      return C.optionErr(ctx, tr, args[0]);
    if(args.length<2) return C.usage(ctx, tr, SAVES_USAGE);
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    var path=String(args[0]), tokens=parsePath(path);
    if(!tokens) return badPath(ctx, path);
    var raw=args.slice(1).join(" "), value;
    try{ value=JSON.parse(raw); }
    catch(err){ value=raw; }
    if(create){
      var K=window.LopdaCheats;
      if(!K || !K.parsePath(path)) return badPath(ctx, path);
      /* a failed create leaves the working copy as it was: try it on a copy first */
      var trial=clone(e.working);
      if(!K.setPath(trial, tokens, value, {create:true}).ok) return badPath(ctx, path);
      e.working=trial;
      return C.text(ctx, tr("term.save.set",{path:path})+"\n").then(function(){ return 0; });
    }
    var at=parentOf(e.working, tokens);
    if(!at.ok || !keyExists(at.parent, at.key)) return badPath(ctx, path);
    at.parent[at.key]=value;
    return C.text(ctx, tr("term.save.set",{path:path})+"\n").then(function(){ return 0; });
  }

  function unset(args, ctx){
    if(args.length!==1) return C.usage(ctx, tr, SAVES_USAGE);
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    var path=String(args[0]), tokens=parsePath(path);
    if(!tokens) return badPath(ctx, path);
    var at=parentOf(e.working, tokens);
    if(!at.ok || !keyExists(at.parent, at.key)) return badPath(ctx, path);
    if(Array.isArray(at.parent)) at.parent.splice(Number(at.key), 1);
    else delete at.parent[at.key];
    return C.text(ctx, tr("term.save.unset",{path:path})+"\n").then(function(){ return 0; });
  }

  function diff(args, ctx){
    if(args.length){
      if(String(args[0]).length>1 && String(args[0]).charAt(0)==="-") return C.optionErr(ctx, tr, args[0]);
      return C.usage(ctx, tr, SAVES_USAGE);
    }
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    return printDiff(ctx, e).then(function(){ return 0; });
  }

  function commit(args, ctx){
    var yes=false;
    if(args.length===1 && args[0]==="--yes") yes=true;
    else if(args.length===1 && String(args[0]).length>1 && String(args[0]).charAt(0)==="-") return C.optionErr(ctx, tr, args[0]);
    else if(args.length) return C.usage(ctx, tr, SAVES_USAGE);
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    if(!yes){
      /* the first commit is the diff and the warning; it never writes */
      return printDiff(ctx, e).then(function(){
        return C.text(ctx, tr("term.save.warning")+"\n");
      }).then(function(){ return 0; });
    }
    /* nothing changed: do not bump the timestamp or spend a write (and never make a stale one) */
    if(!diffLines(prettyLines(e.base), prettyLines(e.working)))
      return C.text(ctx, tr("term.save.nochanges")+"\n").then(function(){ return 0; });
    var a=api();
    if(!a || typeof a.write!=="function") return savesUnavailable(ctx);
    return Promise.resolve().then(function(){
      return a.write(e.id, e.working, {expectedUpdated:e.updated});
    }).then(function(res){
      if(!res || res.ok!==true) return commitFail(ctx, e.id, res && res.code);
      e.base=clone(e.working);
      if(typeof res.updated==="number") e.updated=res.updated;
      var bytes=typeof res.bytes==="number" ? res.bytes : JSON.stringify(e.working).length;
      return C.text(ctx, tr("term.save.committed",{id:e.id, bytes:bytes})+"\nupdated: "+e.updated+"\n")
        .then(function(){ return 0; });
    }, function(err){
      return commitFail(ctx, e.id, err && err.code ? err.code : "writefail");
    });
  }

  function rollback(args, ctx){
    if(args.length) return C.usage(ctx, tr, SAVES_USAGE);
    var e=current(ctx);
    if(!e) return noEdit(ctx);
    e.working=clone(e.base);
    return C.text(ctx, tr("term.save.rolledback",{id:e.id})+"\n").then(function(){ return 0; });
  }

  registry.add({
    name:"saves", summary:"term.cmd.saves.summary", usage:SAVES_USAGE,
    input:null, output:"text",
    execute:function(argv, ctx){
      var sub=argv.length ? String(argv[0]) : "";
      var rest=argv.slice(1);
      if(sub==="list") return list(rest, ctx);
      if(sub==="info") return info(rest, ctx);
      if(sub==="inspect") return inspect(rest, ctx);
      if(sub==="export") return exportSave(rest, ctx);
      if(sub==="edit") return edit(rest, ctx);
      if(sub==="get") return get(rest, ctx);
      if(sub==="set") return set(rest, ctx);
      if(sub==="unset") return unset(rest, ctx);
      if(sub==="diff") return diff(rest, ctx);
      if(sub==="commit") return commit(rest, ctx);
      if(sub==="rollback") return rollback(rest, ctx);
      return C.usage(ctx, tr, SAVES_USAGE);
    }
  });
}

window.LopdaTermCommandsSaves={register:register, diffLines:diffLines, prettyLines:prettyLines};
})();
