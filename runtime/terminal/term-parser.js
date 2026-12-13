/*
 * Lo-PDA Terminal: the parser (M2, M9).
 *
 * Turns the lexer's tokens into a small, execution-free AST. It never looks anything up, never
 * expands anything and never runs a command; every problem it finds is a syntax error with the
 * position of the token that broke the grammar.
 *
 *   parse(tokens) -> {ok:true, ast} | {ok:false, error:{code:"syntax", message, at, key?}}
 *   Script   = {type:"script", items:[Item]}
 *   Item     = Pipeline | For | If, each with sep: null | ";" | "&&" | "||"
 *   Pipeline = {type:"pipeline", sep, calls:[Call]}
 *   Call     = {type:"call", argv:[string], redirs:[{op:">"|">>", target:string, parts?}], words?, assigns?}
 *   For      = {type:"for", sep, name, words:[Parts], body:Script, at}
 *   If       = {type:"if", sep, clauses:[{cond:Script, body:Script}], other:Script|null, at}
 *
 * `key` names the message for localization (term.syntax.<key>); message stays the English text.
 *
 * Grammar (terminal-progress.md 13.1):
 *   list     := sep* and_or (sep+ and_or)* sep*      sep is ";" or "\n" (a newline, files only)
 *   and_or   := command (("&&" | "||") command)*
 *   command  := pipeline | for | if
 *   pipeline := call ("|" call)*
 *   call     := ASSIGN+ | WORD (WORD | (">" | ">>") WORD)*
 *   for      := "for" NAME "in" WORD* sep+ "do" list "done"
 *   if       := "if" list "then" list ("elif" list "then" list)* ("else" list)? "fi"
 *
 * sep belongs to the item that follows it; a newline separator is stored as ";". On one prompt
 * line (no newline tokens) a `;` must still be followed by a command or by a word that closes a
 * block (`; done`), so `a ;` and `; a` stay the M2 syntax errors. A redirect on a call followed by
 * `|` is refused (`a | b > f` is the allowed form); a for/if cannot be piped or redirected.
 *
 * Keywords, assignments and `words` exist only for tokens that carry `parts` (the lexer's
 * opts.parts): a bare word is a keyword only unquoted and where a command starts, and NAME=... is
 * an assignment only when the `NAME=` is unquoted. Tokens without parts parse as in M2.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var KEYWORDS={"for":1, "in":1, "do":1, "done":1, "if":1, "then":1, "elif":1, "else":1, "fi":1};
var NAME_RE=/^[A-Za-z_][A-Za-z0-9_]*$/;
var ASSIGN_RE=/^([A-Za-z_][A-Za-z0-9_]*)=/;

function Fail(message, at, key){
  this.error={code:"syntax", message:message, at:at};
  if(key) this.error.key=key;
}
function bad(message, at, key){ throw new Fail(message, at, key); }

function bareWord(t){
  if(!t || t.type!=="word" || !t.parts) return null;
  for(var i=0;i<t.parts.length;i++) if(t.parts[i].q!=="") return null;
  return t.value;
}
function copyParts(parts){
  var out=[], i;
  for(i=0;i<parts.length;i++) out.push({t:String(parts[i].t), q:parts[i].q});
  return out;
}

function parse(tokens){
  var list=tokens || [];
  var n=list.length, i=0;
  var hasParts=false, k;
  for(k=0;k<n;k++) if(list[k].type==="word" && list[k].parts){ hasParts=true; break; }

  function endAt(){ return n ? list[n-1].at : 0; }
  function isOp(t, v){ return !!t && t.type==="op" && t.value===v; }
  function isNl(t){ return isOp(t, "\n"); }
  function skipNl(){ var any=false; while(i<n && isNl(list[i])){ i++; any=true; } return any; }
  function keywordAt(t){
    var b=bareWord(t);
    return b!==null && KEYWORDS[b] ? b : null;
  }

  function assignOf(t){
    if(!t || t.type!=="word" || !t.parts || !t.parts.length) return null;
    var first=t.parts[0];
    if(first.q!=="") return null;
    var m=ASSIGN_RE.exec(first.t);
    if(!m) return null;
    var rest=copyParts(t.parts);
    rest[0].t=rest[0].t.slice(m[0].length);
    if(!rest[0].t.length) rest.shift();
    return {name:m[1], parts:rest, value:t.value.slice(m[0].length)};
  }

  function parseCall(){
    var t=list[i];
    if(!t || t.type!=="word") bad("empty command", t ? t.at : endAt(), "empty");
    var assigns=[];
    while(i<n && list[i].type==="word"){
      var a=assignOf(list[i]);
      if(!a) break;
      assigns.push(a);
      i++;
    }
    if(assigns.length){
      var u=list[i];
      if(u && (u.type==="word" || u.value===">" || u.value===">>" || u.value==="|"))
        bad("an assignment stands alone", u.at, "assigncmd");
      return {type:"call", argv:[], redirs:[], assigns:assigns};
    }
    var argv=[t.value], redirs=[], words=hasParts ? [copyParts(t.parts || [])] : null;
    i++;
    while(i<n){
      var w=list[i];
      if(w.type==="word"){
        argv.push(w.value);
        if(words) words.push(copyParts(w.parts || []));
        i++;
        continue;
      }
      if(w.value===">" || w.value===">>"){
        var op=w.value, at=w.at;
        i++;
        var target=list[i];
        if(!target || target.type!=="word") bad("a redirect needs a target", at, "redirect");
        var r={op:op, target:target.value};
        if(hasParts) r.parts=copyParts(target.parts || []);
        redirs.push(r);
        i++;
        continue;
      }
      break;
    }
    var out={type:"call", argv:argv, redirs:redirs};
    if(words) out.words=words;
    return out;
  }

  function parsePipeline(){
    var calls=[];
    var call=parseCall();
    calls.push(call);
    while(i<n){
      var t=list[i];
      if(!isOp(t, "|")) break;
      if(call.redirs.length) bad("a redirect cannot be followed by a pipe", t.at, "redirectpipe");
      if(call.assigns) bad("an assignment stands alone", t.at, "assigncmd");
      var pipeAt=t.at;
      i++;
      if(i>=n) bad("empty command", pipeAt, "empty");
      if(hasParts && keywordAt(list[i])) bad("a for or if cannot be piped", list[i].at, "compound");
      call=parseCall();
      if(call.assigns) bad("an assignment stands alone", pipeAt, "assigncmd");
      calls.push(call);
    }
    return {type:"pipeline", sep:null, calls:calls};
  }

  function parseFor(){
    var at=list[i].at;
    i++;
    var nameTok=list[i];
    var name=bareWord(nameTok);
    if(name===null || !NAME_RE.test(name)) bad("for needs a variable name", nameTok ? nameTok.at : endAt(), "forname");
    i++;
    if(bareWord(list[i])!=="in") bad("expected in", list[i] ? list[i].at : endAt(), "forin");
    i++;
    var words=[];
    while(i<n && list[i].type==="word"){ words.push(copyParts(list[i].parts || [])); i++; }
    var t=list[i];
    if(isOp(t, ";")){ i++; skipNl(); }
    else if(!skipNl()) bad("expected ; before do", t ? t.at : endAt(), "fordo");
    if(bareWord(list[i])!=="do") bad("expected do", list[i] ? list[i].at : endAt(), "fordo");
    var doAt=list[i].at;
    i++;
    var body=parseList(["done"]);
    if(!body.items.length) bad("empty command", list[i] ? list[i].at : doAt, "empty");
    if(bareWord(list[i])!=="done") bad("expected done", list[i] ? list[i].at : endAt(), "fordone");
    i++;
    return {type:"for", sep:null, name:name, words:words, body:body, at:at};
  }

  function parseIf(){
    var at=list[i].at, clauses=[], other=null;
    i++;
    for(;;){
      var condAt=list[i] ? list[i].at : endAt();
      var cond=parseList(["then"]);
      if(!cond.items.length) bad("empty command", list[i] ? list[i].at : condAt, "empty");
      if(bareWord(list[i])!=="then") bad("expected then", list[i] ? list[i].at : endAt(), "ifthen");
      var thenAt=list[i].at;
      i++;
      var body=parseList(["elif", "else", "fi"]);
      if(!body.items.length) bad("empty command", list[i] ? list[i].at : thenAt, "empty");
      clauses.push({cond:cond, body:body});
      var kw=bareWord(list[i]);
      if(kw==="elif"){ i++; continue; }
      if(kw==="else"){
        var elseAt=list[i].at;
        i++;
        other=parseList(["fi"]);
        if(!other.items.length) bad("empty command", list[i] ? list[i].at : elseAt, "empty");
        kw=bareWord(list[i]);
      }
      if(kw!=="fi") bad("expected fi", list[i] ? list[i].at : endAt(), "iffi");
      i++;
      break;
    }
    return {type:"if", sep:null, clauses:clauses, other:other, at:at};
  }

  function parseCommand(stops){
    var t=list[i];
    if(hasParts){
      var kw=keywordAt(t);
      if(kw==="for") return parseFor();
      if(kw==="if") return parseIf();
      if(kw) bad("unexpected "+kw, t.at, "keyword");
    }
    return parsePipeline();
  }

  function isStop(stops){
    if(!stops || !hasParts || i>=n) return false;
    var kw=keywordAt(list[i]);
    return kw!==null && stops.indexOf(kw)>=0;
  }

  /* a list ends at the end of the tokens or at one of its stop keywords (where a command starts) */
  function parseList(stops){
    var items=[], sep=null;
    skipNl();
    while(i<n){
      if(isStop(stops)) break;
      var t=list[i];
      if(t.type==="op" && t.value!=="\n" && items.length===0 && sep===null) bad("empty command", t.at, "empty");
      var item=parseCommand(stops);
      item.sep=sep;
      items.push(item);
      sep=null;
      if(i>=n) break;
      t=list[i];
      if(item.type!=="pipeline" && t.type==="op" && (t.value==="|" || t.value===">" || t.value===">>"))
        bad("a for or if cannot be piped or redirected", t.at, "compound");
      if(isOp(t, "&&") || isOp(t, "||")){
        i++;
        skipNl();
        if(i>=n || list[i].type==="op" || isStop(stops)) bad("empty command", t.at, "empty");
        sep=t.value;
        continue;
      }
      if(isOp(t, ";")){
        i++;
        var nl=skipNl();
        if(i>=n){
          if(!nl && !stops) bad("empty command", t.at, "empty");
          break;
        }
        if(isStop(stops)) break;
        if(list[i].type==="op") bad("empty command", list[i].at, "empty");
        sep=";";
        continue;
      }
      if(isNl(t)){
        skipNl();
        if(i>=n || isStop(stops)) break;
        if(list[i].type==="op") bad("empty command", list[i].at, "empty");
        sep=";";
        continue;
      }
      if(t.type==="word" && item.type!=="pipeline") bad("put ; after done or fi before the next command", t.at, "aftercompound");
      bad("expected ;, && or ||", t.at, "separator");
    }
    return {type:"script", items:items};
  }

  try{
    if(!n) bad("empty command", 0, "empty");
    var ast=parseList(null);
    if(i<n){
      var t=list[i];
      var kw=keywordAt(t);
      if(kw) bad("unexpected "+kw, t.at, "keyword");
      bad("expected ;, && or ||", t.at, "separator");
    }
    if(!ast.items.length) bad("empty command", 0, "empty");
    return {ok:true, ast:ast};
  }catch(e){
    if(e instanceof Fail) return {ok:false, error:e.error};
    throw e;
  }
}

window.LopdaTermParser={parse:parse};
})();
