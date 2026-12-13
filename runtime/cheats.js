/*
 * Lo-PDA: app cheats and save paths (runtime 1.21.0, SPEC.md 2.1, terminal-progress.md 13).
 *
 * Pure functions, shared by the store (keeps a valid `cheats` list with the installed app), the
 * Terminal (`cheat`, `saves set --create`) and tools/check-app.mjs (loaded in a vm). A cheat is
 * data, never code: a list of ops over the app's save object, applied by the runtime.
 *
 *   LopdaCheats.parsePath("a.b[0].c")        -> ["a","b","0","c"] | null
 *   LopdaCheats.setPath(root, tokens, value, {create}) -> {ok:true} | {ok:false}
 *   LopdaCheats.validate(list)               -> {ok:true, cheats} | {ok:false, errors:[string]}
 *   LopdaCheats.find(cheats, id)             -> cheat | null
 *   LopdaCheats.argOf(cheat, raw)            -> {ok:true, value} | {ok:false, code:"needarg"|"noarg"|"badarg"}
 *   LopdaCheats.apply(kv, cheat, argValue)   -> {ok:true, kv} | {ok:false, op, code}
 *
 * apply never changes kv: it works on a JSON copy and returns it only when every op succeeded.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var MAX_CHEATS=16, MAX_OPS=32, MAX_JSON=16*1024, MAX_TEXT=60, MAX_CHOICES=32;
var OPS=["set","merge","add","union"];
var ID_RE=/^[a-z0-9-]{1,24}$/;
/* the same rough emoji test the checker uses for names, as ranges an ES5 engine reads */
var EMOJI_RE=/[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF]/;

function has(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
function isObj(v){ return v!=null && typeof v==="object" && !Array.isArray(v); }
function copy(v){ return v===undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function chars(s){ return String(s).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "_").length; }

/* "a.b[0].c" and "0.id" become ["a","b","0","c"]; an invalid path is null (the saves command's rule) */
function parsePath(path){
  if(typeof path!=="string" || !path.length) return null;
  var norm=path.replace(/\[(\d+)\]/g, ".$1");
  if(/[\[\]]/.test(norm)) return null;
  if(norm.charAt(0)===".") norm=norm.slice(1);
  if(!norm.length) return null;
  var parts=norm.split("."), i;
  for(i=0;i<parts.length;i++){
    if(!parts[i]) return null;
    if(parts[i]==="__proto__" || parts[i]==="prototype" || parts[i]==="constructor") return null;
  }
  return parts;
}
function badKey(t){ return t==="__proto__" || t==="prototype" || t==="constructor"; }

/* Walk to the parent of the last token. With create, a missing step becomes {} and an array may
   only grow by its next index; a step through anything that is not an object or array fails. */
function walk(root, tokens, create){
  var cur=root, i, t;
  if(!tokens || !tokens.length) return {ok:false};
  for(i=0;i<tokens.length-1;i++){
    t=tokens[i];
    if(badKey(t) || cur==null || typeof cur!=="object") return {ok:false};
    if(Array.isArray(cur)){
      if(!/^\d+$/.test(t)) return {ok:false};
      var n=Number(t);
      if(n<cur.length){ cur=cur[n]; continue; }
      if(!create || n!==cur.length) return {ok:false};
      cur.push({});
      cur=cur[n];
      continue;
    }
    if(!has(cur, t)){
      if(!create) return {ok:false};
      cur[t]={};
    }
    cur=cur[t];
  }
  t=tokens[tokens.length-1];
  if(badKey(t) || cur==null || typeof cur!=="object") return {ok:false};
  if(Array.isArray(cur)){
    if(!/^\d+$/.test(t)) return {ok:false};
    var k=Number(t);
    if(k>cur.length || (k===cur.length && !create)) return {ok:false};
  }else if(!create && !has(cur, t)) return {ok:false};
  return {ok:true, parent:cur, key:t};
}
function setPath(root, tokens, value, opts){
  var at=walk(root, tokens, !!(opts && opts.create));
  if(!at.ok) return {ok:false};
  if(Array.isArray(at.parent)) at.parent[Number(at.key)]=value;
  else at.parent[at.key]=value;
  return {ok:true};
}
function getAt(at){
  if(Array.isArray(at.parent)){
    var n=Number(at.key);
    return n<at.parent.length ? {exists:true, value:at.parent[n]} : {exists:false};
  }
  return has(at.parent, at.key) ? {exists:true, value:at.parent[at.key]} : {exists:false};
}

/* ---------- validation ---------- */
function textOk(s){
  return typeof s==="string" && s.length>0 && chars(s)<=MAX_TEXT && !EMOJI_RE.test(s);
}
function hasArgRef(v){
  if(v==="$arg") return true;
  if(Array.isArray(v)){ for(var i=0;i<v.length;i++) if(hasArgRef(v[i])) return true; return false; }
  if(isObj(v)){ for(var k in v) if(has(v,k) && hasArgRef(v[k])) return true; }
  return false;
}
function validateArg(a, where, errors){
  if(!isObj(a)){ errors.push(where+".arg must be an object"); return; }
  if(a.type==="int"){
    var okMin=typeof a.min==="number" && Math.floor(a.min)===a.min && isFinite(a.min);
    var okMax=typeof a.max==="number" && Math.floor(a.max)===a.max && isFinite(a.max);
    if(!okMin || !okMax || a.min>a.max) errors.push(where+".arg: an int needs whole min <= max");
    for(var k in a) if(has(a,k) && k!=="type" && k!=="min" && k!=="max") errors.push(where+".arg."+k+" is not a field");
    return;
  }
  if(a.type==="choice"){
    var c=a.choices;
    if(!Array.isArray(c) || !c.length || c.length>MAX_CHOICES) errors.push(where+".arg: a choice needs 1-"+MAX_CHOICES+" choices");
    else for(var i=0;i<c.length;i++){
      if(typeof c[i]!=="string" || !ID_RE.test(c[i])) errors.push(where+".arg.choices["+i+"] must match [a-z0-9-]{1,24}");
      else if(c.indexOf(c[i])!==i) errors.push(where+".arg.choices lists "+c[i]+" twice");
    }
    for(var j in a) if(has(a,j) && j!=="type" && j!=="choices") errors.push(where+".arg."+j+" is not a field");
    return;
  }
  errors.push(where+".arg.type must be int or choice");
}
function validate(list){
  var errors=[], i, j;
  if(!Array.isArray(list)) return {ok:false, errors:["cheats must be an array"]};
  if(!list.length || list.length>MAX_CHEATS) errors.push("cheats must list 1-"+MAX_CHEATS+" cheats");
  var size;
  try{ size=JSON.stringify(list).length; }catch(e){ return {ok:false, errors:["cheats must be JSON"]}; }
  if(size>MAX_JSON) errors.push("cheats are "+size+" characters of JSON, at most "+MAX_JSON);
  var seen={};
  for(i=0;i<list.length && i<MAX_CHEATS;i++){
    var c=list[i], where="cheats["+i+"]";
    if(!isObj(c)){ errors.push(where+" must be an object"); continue; }
    for(var k in c) if(has(c,k) && ["id","zh","en","arg","ops"].indexOf(k)<0) errors.push(where+"."+k+" is not a field");
    if(typeof c.id!=="string" || !ID_RE.test(c.id)) errors.push(where+".id must match [a-z0-9-]{1,24}");
    else if(seen[c.id]) errors.push(where+".id "+c.id+" is used twice");
    else seen[c.id]=true;
    if(!textOk(c.zh)) errors.push(where+".zh must be 1-"+MAX_TEXT+" characters, no emoji");
    if(!textOk(c.en)) errors.push(where+".en must be 1-"+MAX_TEXT+" characters, no emoji");
    if(c.arg!==undefined) validateArg(c.arg, where, errors);
    if(!Array.isArray(c.ops) || !c.ops.length || c.ops.length>MAX_OPS){ errors.push(where+".ops must list 1-"+MAX_OPS+" ops"); continue; }
    var usesArg=false;
    for(j=0;j<c.ops.length;j++){
      var o=c.ops[j], ow=where+".ops["+j+"]";
      if(!isObj(o)){ errors.push(ow+" must be an object"); continue; }
      for(var ok in o) if(has(o,ok) && ok!=="op" && ok!=="path" && ok!=="value") errors.push(ow+"."+ok+" is not a field");
      if(OPS.indexOf(o.op)<0) errors.push(ow+".op must be one of "+OPS.join(", "));
      if(!parsePath(o.path)) errors.push(ow+".path is not a save path");
      if(!has(o,"value")) { errors.push(ow+".value is missing"); continue; }
      if(hasArgRef(o.value)) usesArg=true;
      if(o.op==="merge" && !isObj(o.value)) errors.push(ow+": merge needs an object value");
      if(o.op==="union" && !Array.isArray(o.value)) errors.push(ow+": union needs an array value");
      if(o.op==="add" && !(typeof o.value==="number" && isFinite(o.value)) && o.value!=="$arg") errors.push(ow+": add needs a number value or \"$arg\"");
      if(o.op==="add" && o.value==="$arg" && !(c.arg && c.arg.type==="int")) errors.push(ow+": add with \"$arg\" needs an int arg");
    }
    if(c.arg!==undefined && !usesArg) errors.push(where+" has an arg that no op uses (\"$arg\")");
    if(c.arg===undefined && usesArg) errors.push(where+" uses \"$arg\" but declares no arg");
  }
  if(errors.length) return {ok:false, errors:errors};
  return {ok:true, cheats:copy(list)};
}

function find(cheats, id){
  if(!Array.isArray(cheats)) return null;
  for(var i=0;i<cheats.length;i++) if(cheats[i] && cheats[i].id===id) return cheats[i];
  return null;
}
function argOf(cheat, raw){
  var a=cheat && cheat.arg;
  if(!a) return raw==null ? {ok:true, value:undefined} : {ok:false, code:"noarg"};
  if(raw==null) return {ok:false, code:"needarg"};
  var s=String(raw);
  if(a.type==="int"){
    if(!/^-?\d+$/.test(s)) return {ok:false, code:"badarg"};
    var n=Number(s);
    if(!isFinite(n) || n<a.min || n>a.max) return {ok:false, code:"badarg"};
    return {ok:true, value:n};
  }
  if(a.type==="choice") return a.choices.indexOf(s)>=0 ? {ok:true, value:s} : {ok:false, code:"badarg"};
  return {ok:false, code:"badarg"};
}
function fill(v, arg){
  if(v==="$arg") return arg;
  if(Array.isArray(v)){ var out=[], i; for(i=0;i<v.length;i++) out.push(fill(v[i], arg)); return out; }
  if(isObj(v)){ var o={}, k; for(k in v) if(has(v,k)) o[k]=fill(v[k], arg); return o; }
  return v;
}
function sameJson(a, b){
  try{ return JSON.stringify(a)===JSON.stringify(b); }catch(e){ return false; }
}
function apply(kv, cheat, arg){
  if(!isObj(kv) || !cheat || !Array.isArray(cheat.ops)) return {ok:false, op:-1, code:"invalid"};
  var work=copy(kv), i;
  for(i=0;i<cheat.ops.length;i++){
    var o=cheat.ops[i];
    var tokens=parsePath(o.path);
    if(!tokens) return {ok:false, op:i, code:"path"};
    var value=fill(copy(o.value), arg);
    var at=walk(work, tokens, true);
    if(!at.ok) return {ok:false, op:i, code:"path"};
    var cur=getAt(at), next;
    if(o.op==="set") next=value;
    else if(o.op==="merge"){
      if(cur.exists && !isObj(cur.value)) return {ok:false, op:i, code:"type"};
      next=cur.exists ? cur.value : {};
      for(var k in value) if(has(value,k) && !badKey(k)) next[k]=value[k];
    }else if(o.op==="add"){
      var base=cur.exists ? cur.value : 0;
      if(typeof base!=="number" || !isFinite(base) || typeof value!=="number") return {ok:false, op:i, code:"type"};
      next=base+value;
    }else if(o.op==="union"){
      if(cur.exists && !Array.isArray(cur.value)) return {ok:false, op:i, code:"type"};
      next=cur.exists ? cur.value : [];
      for(var j=0;j<value.length;j++){
        var dup=false;
        for(var m=0;m<next.length;m++) if(sameJson(next[m], value[j])){ dup=true; break; }
        if(!dup) next.push(value[j]);
      }
    }else return {ok:false, op:i, code:"invalid"};
    if(Array.isArray(at.parent)) at.parent[Number(at.key)]=next;
    else at.parent[at.key]=next;
  }
  return {ok:true, kv:work};
}

var api={parsePath:parsePath, setPath:setPath, validate:validate, find:find, argOf:argOf, apply:apply,
  LIMITS:{cheats:MAX_CHEATS, ops:MAX_OPS, json:MAX_JSON, text:MAX_TEXT}};
if(typeof window!=="undefined") window.LopdaCheats=api;
})();
