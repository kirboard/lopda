/*
 * Lo-PDA Terminal: the executor (M2).
 *
 * Walks the parser's AST, runs commands through the registry, connects pipeline stages with
 * bounded pipes, applies `;` / `&&`, and writes a redirect once at the end.
 *
 *   create({registry, session, fs, sys, tr}) ->
 *     {run(ast, io) -> Promise<{code, aborted}>, abort(why)}
 *   io = {out:Writer, err:Writer, clear}
 *
 * Per command the ctx is the frozen shape:
 *   {session:{cwd, env, clear}, registry, fs, stdin:Reader|null, stdout:Writer,
 *    stderr:Writer, signal:{aborted, onAbort, abort}, sys}
 * `fs` and `sys` are the M2 placeholders (null from the UI); only redirection looks at `fs`.
 *
 * Exit codes: 0 ok, 1 general/error, 2 usage/syntax, 126 cannot execute, 127 not found,
 * 130 interrupted. A pipeline's code is its last stage's; a skipped `&&` chain keeps the code that
 * failed until a `;` resets it. Every run gets a fresh signal; abort(why) reaches the running one.
 *
 * Stages run concurrently. A pipe writer closes when its stage finishes (EOF); a pipe reader closes
 * when its consumer finishes, so a producer parked on backpressure is let go (EPIPE, which is a
 * normal early close: silent, code 0). Redirection buffers the last stage's output up to 1 MiB and
 * calls fs.write once per target with a text chunk (the VFS Value, §4.3); a failed write is never
 * reported as success.
 *
 * M9 (terminal-progress.md 13): `||`, for and if, NAME=value, and the expansion of `$NAME`,
 * `${NAME}`, `$?`, `$#`, `$@`, `$1`..`$9` in words that carry parts (only those: an M2 AST without
 * parts runs exactly as before). Variables are session.env; `$?` is session.status. A command also
 * gets ctx.shell = {run(text, {args, name}) -> Promise<code>} so `source` can run a file in this
 * shell with the same signal and output. One prompt line, with its loops and files, may run at most
 * LOOP_MAX loop iterations; files nest at most DEPTH_MAX deep.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var HIGH_WATER=64*1024;
var OUT_CAP=1024*1024;
var LOOP_MAX=10000;
var DEPTH_MAX=8;
var SCRIPT_MAX=64*1024;
var NAME_START=/[A-Za-z_]/, NAME_CHAR=/[A-Za-z0-9_]/;

/* ---------- expansion (pure) ---------- */
/* scope = {env, status, args}; each $ form gives a string, $@ unquoted gives one field per arg */
function lookup(scope, name){
  var env=scope.env || {};
  return Object.prototype.hasOwnProperty.call(env, name) && env[name]!=null ? String(env[name]) : "";
}
/* split text into literal and expansion pieces: [{lit}] | [{val}] | [{args:true}] */
function pieces(text, scope){
  var out=[], i=0, n=text.length, lit="";
  function flush(){ if(lit){ out.push({lit:lit}); lit=""; } }
  while(i<n){
    var ch=text.charAt(i);
    if(ch!=="$" || i+1>=n){ lit+=ch; i++; continue; }
    var c=text.charAt(i+1);
    if(c==="{"){
      var close=text.indexOf("}", i+2);
      var name=close>0 ? text.slice(i+2, close) : "";
      if(close>0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)){ flush(); out.push({val:lookup(scope, name)}); i=close+1; continue; }
      lit+=ch; i++; continue;
    }
    if(NAME_START.test(c)){
      var j=i+2;
      while(j<n && NAME_CHAR.test(text.charAt(j))) j++;
      flush(); out.push({val:lookup(scope, text.slice(i+1, j))}); i=j; continue;
    }
    if(c==="?"){ flush(); out.push({val:String(scope.status==null ? 0 : scope.status)}); i+=2; continue; }
    if(c==="#"){ flush(); out.push({val:String((scope.args || []).length)}); i+=2; continue; }
    if(c==="@"){ flush(); out.push({args:true}); i+=2; continue; }
    if(/[1-9]/.test(c)){
      var a=scope.args || [], k=Number(c)-1;
      flush(); out.push({val:k<a.length ? String(a[k]) : ""}); i+=2; continue;
    }
    lit+=ch; i++;
  }
  flush();
  return out;
}
/* one word's parts -> fields. Quoted text never splits and always makes the word exist; an unquoted
   expansion splits on spaces, tabs and newlines and leaves nothing when it is empty. */
function expandFields(parts, scope){
  var fields=[], cur="", have=false, i, j, k;
  function boundary(){ if(have || cur.length) fields.push(cur); cur=""; have=false; }
  for(i=0;i<parts.length;i++){
    var p=parts[i];
    if(p.q==="'" || p.q==="\\"){ cur+=p.t; have=true; continue; }
    var list=pieces(p.t, scope), quoted=p.q==='"';
    if(quoted) have=true;
    for(j=0;j<list.length;j++){
      var x=list[j];
      if(x.lit!=null){ cur+=x.lit; have=true; continue; }
      if(x.args){
        var args=scope.args || [];
        if(quoted){ cur+=args.join(" "); continue; }
        for(k=0;k<args.length;k++){
          if(k>0) boundary();
          cur+=String(args[k]); have=true;
        }
        continue;
      }
      if(quoted){ cur+=x.val; continue; }
      var segs=x.val.split(/[ \t\n\r]+/);
      cur+=segs[0];
      if(segs[0].length) have=true;
      for(k=1;k<segs.length;k++){
        boundary();
        cur=segs[k];
        if(segs[k].length) have=true;
      }
    }
  }
  if(have || cur.length) fields.push(cur);
  return fields;
}
/* an assignment value: expanded, never split */
function expandString(parts, scope){
  var out="", i, j;
  for(i=0;i<parts.length;i++){
    var p=parts[i];
    if(p.q==="'" || p.q==="\\"){ out+=p.t; continue; }
    var list=pieces(p.t, scope);
    for(j=0;j<list.length;j++){
      var x=list[j];
      if(x.lit!=null) out+=x.lit;
      else if(x.args) out+=(scope.args || []).join(" ");
      else out+=x.val;
    }
  }
  return out;
}

function fallbackTr(key, vars){
  return String(key).replace(/\{(\w+)\}/g,function(m,k){ return vars && vars[k]!=null ? String(vars[k]) : ""; });
}
function makeTr(opts){
  if(opts && typeof opts.tr==="function") return opts.tr;
  var lp=window.LP;
  if(lp && typeof lp.tr==="function") return lp.tr;
  return fallbackTr;
}
function messageOf(e){
  if(e==null) return "";
  if(typeof e==="string") return e;
  if(e.message!=null) return String(e.message);
  try{ return String(e); }catch(x){ return "error"; }
}
function isEpipe(e){
  return !!(e && e.code==="EPIPE");
}
/* an error line is best effort: if the error writer itself is broken, the exit code still stands */
function writeErr(errWriter, text){
  try{
    if(!errWriter || typeof errWriter.write!=="function") return Promise.resolve();
    return Promise.resolve(errWriter.write({kind:"text", text:text})).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}
function closeQuietly(writerOrReader){
  try{
    if(!writerOrReader || typeof writerOrReader.close!=="function") return Promise.resolve();
    return Promise.resolve(writerOrReader.close()).then(function(){}, function(){});
  }catch(e){ return Promise.resolve(); }
}
/* the stderr a command sees: once the run is aborted, a late write (a timer, a lingering promise)
   must not reach the screen; the executor's own errors do not use this gate. */
function gatedErr(errWriter, sig){
  return {
    write:function(chunk){
      if(sig.aborted) return Promise.resolve();
      if(!errWriter || typeof errWriter.write!=="function") return Promise.resolve();
      try{ return Promise.resolve(errWriter.write(chunk)); }catch(e){ return Promise.reject(e); }
    },
    close:function(){ return Promise.resolve(); }
  };
}

function create(opts){
  opts=opts||{};
  var registry=opts.registry || null;
  var session=opts.session || {cwd:"/", env:{}, clear:function(){}};
  var fs=opts.fs==null ? null : opts.fs;
  var sys=opts.sys==null ? null : opts.sys;
  var tr=makeTr(opts);
  var current=null;

  function stream(){
    var s=window.LopdaTermStream;
    if(!s) throw new Error("the terminal stream module is not loaded");
    return s;
  }

  function signal(){
    var s={
      aborted:false,
      handlers:[],
      onAbort:function(fn){
        if(typeof fn!=="function") return;
        if(s.aborted) fn(); else s.handlers.push(fn);
      },
      abort:function(why){
        if(s.aborted) return;
        s.aborted=true;
        s.why=why || "abort";
        var list=s.handlers;
        s.handlers=[];
        for(var i=0;i<list.length;i++){ try{ list[i](); }catch(e){} }
      }
    };
    return s;
  }

  function runCall(call, stdin, stdout, sig, io, frame){
    var errWriter=io && io.err;
    var argv=call && call.xargv ? call.xargv : (call && call.argv ? call.argv : []);
    var name=argv.length ? String(argv[0]) : "";
    if(sig.aborted) return Promise.resolve(130);

    var spec=null;
    try{ spec=registry && typeof registry.get==="function" ? registry.get(name) : null; }catch(e){ spec=null; }

    if(!spec){
      return writeErr(errWriter, tr("term.err.notfound",{name:name})+"\n").then(function(){
        return sig.aborted ? 130 : 127;
      });
    }

    var ctx={
      session:session,
      registry:registry,
      fs:fs,
      stdin:stdin || null,
      stdout:stdout,
      stderr:gatedErr(errWriter, sig),
      signal:sig,
      sys:sys,
      shell:shellFor(sig, io, stdout, frame)
    };

    /* a command that ignores ctx.signal must still settle: race its promise with the abort, and
       keep handlers on its promise so a later rejection is observed rather than unhandled */
    var abortedResolve=null;
    var aborted=new Promise(function(resolve){ abortedResolve=resolve; });
    sig.onAbort(function(){ if(abortedResolve) abortedResolve(130); });

    var result;
    try{ result=spec.execute(argv.slice(1), ctx); }
    catch(e){ result=Promise.reject(e); }

    var done=Promise.resolve(result).then(function(code){
      if(sig.aborted) return 130;
      return typeof code==="number" && isFinite(code) ? code : 0;
    }, function(e){
      if(sig.aborted) return 130;
      if(isEpipe(e)) return 0;
      return writeErr(errWriter, tr("term.err.failed",{name:name, message:messageOf(e)})+"\n").then(function(){
        return sig.aborted ? 130 : 1;
      });
    });
    return Promise.race([done, aborted]);
  }

  /* the last stage of a non-redirected pipeline: pass chunks to the screen until the pipeline has
     produced OUT_CAP code units, then drop the crossing chunk and say so once. Same whole-chunk
     truncation as the redirect buffer; the exit code is still the command's. Once the run is
     aborted nothing more reaches io.out, even from a timer the command left behind. */
  function cappedOutput(io, sig){
    var total=0, truncated=false, noticed=false, closed=false;
    function sizeOf(chunk){
      var i, n=0;
      if(!chunk) return 0;
      if(chunk.kind==="text") return String(chunk.text==null ? "" : chunk.text).length;
      if(chunk.kind==="lines"){
        if(!chunk.lines || typeof chunk.lines.length!=="number") return 0;
        /* every line is shown with its newline, the same count as LopdaTermStream's lines() */
        for(i=0;i<chunk.lines.length;i++) n+=String(chunk.lines[i]==null ? "" : chunk.lines[i]).length+1;
        return n;
      }
      if(chunk.kind==="json"){
        /* the UI prints a json chunk pretty-printed with two spaces and a newline */
        try{
          var pretty=JSON.stringify(chunk.value, null, 2);
          return pretty==null ? 0 : pretty.length+1;
        }catch(e){ return 0; }
      }
      return 0;
    }
    function notice(){
      if(noticed) return Promise.resolve();
      noticed=true;
      return writeErr(io && io.err, tr("term.err.truncated")+"\n");
    }
    sig.onAbort(function(){ closed=true; });
    return {
      write:function(chunk){
        if(closed || truncated) return Promise.resolve();
        var n=sizeOf(chunk);
        if(n>0 && total+n>OUT_CAP){
          truncated=true;
          return notice();
        }
        total+=n;
        var out=io && io.out;
        if(!out || typeof out.write!=="function")
          return Promise.reject(new TypeError("the terminal has no output writer"));
        try{ return Promise.resolve(out.write(chunk)); }catch(e){ return Promise.reject(e); }
      },
      close:function(){ closed=true; return Promise.resolve(); }
    };
  }

  function writeRedirects(redirs, outText, sig, io){
    if(!redirs.length) return Promise.resolve(true);
    if(fs==null){
      return writeErr(io && io.err, tr("term.err.nofs")+"\n").then(function(){ return false; });
    }
    function failed(target, e){
      return writeErr(io && io.err, tr("term.err.failed",{name:target, message:messageOf(e)})+"\n").then(function(){
        return false;
      });
    }
    /* the frozen VFS write contract takes a Value, which is a Chunk (§4.3), not a bare string */
    var S=window.LopdaTermStream;
    var value=S && typeof S.text==="function" ? S.text(outText) : {kind:"text", text:outText};
    /* every target is resolved against the session's cwd first: a provider only ever sees a
       normalized absolute path. When the injected fs has no resolve (the M2 fake shape), the
       target is handed over as written, which is the M2 behavior. */
    function targetOf(target){
      if(fs && typeof fs.resolve==="function"){
        var r;
        try{ r=fs.resolve(session.cwd, target); }
        catch(e){ return {ok:false, error:e}; }
        if(!r || !r.ok) return {ok:false, error:r || {code:"EINVAL", message:"invalid path"}};
        return {ok:true, path:r.path};
      }
      return {ok:true, path:target};
    }
    var p=Promise.resolve(true);
    redirs.forEach(function(r){
      p=p.then(function(ok){
        if(!ok || sig.aborted) return ok;
        var resolved=targetOf(r.target);
        if(!resolved.ok) return failed(r.target, resolved.error);
        var written;
        try{ written=fs.write(resolved.path, value, {append:r.op===">>"}); }
        catch(e){ return failed(r.target, e); }
        return Promise.resolve(written).then(function(res){
          if(res===false) return failed(r.target, new Error("write failed"));
          return true;
        }, function(e){
          return failed(r.target, e);
        });
      });
    });
    return p;
  }

  function scopeOf(frame){
    return {env:session.env || {}, status:session.status, args:frame ? frame.args : []};
  }
  /* NAME=value calls set session variables; the values see the variables set before them */
  function runAssign(call, frame){
    if(!session.env || typeof session.env!=="object") session.env={};
    for(var i=0;i<call.assigns.length;i++){
      var a=call.assigns[i];
      session.env[a.name]=a.parts ? expandString(a.parts, scopeOf(frame)) : String(a.value==null ? "" : a.value);
    }
    return Promise.resolve(0);
  }
  /* a call with parts runs on its expanded words; a call without them is the M2 call as written */
  function expandCall(call, frame){
    if(!call.words) return {ok:true, call:call};
    var scope=scopeOf(frame), argv=[], i, redirs=[];
    for(i=0;i<call.words.length;i++) argv=argv.concat(expandFields(call.words[i], scope));
    for(i=0;i<(call.redirs || []).length;i++){
      var r=call.redirs[i];
      if(!r.parts){ redirs.push(r); continue; }
      var f=expandFields(r.parts, scope);
      if(f.length!==1) return {ok:false, target:r.target};
      redirs.push({op:r.op, target:f[0]});
    }
    return {ok:true, call:{type:"call", argv:call.argv, xargv:argv, redirs:redirs}};
  }

  function runPipeline(pipeline, io, sig, frame){
    var raw=pipeline && pipeline.calls ? pipeline.calls : [];
    if(!raw.length) return Promise.resolve(0);
    if(raw.length===1 && raw[0].assigns) return runAssign(raw[0], frame);
    var calls=[], k;
    for(k=0;k<raw.length;k++){
      var ex=expandCall(raw[k], frame);
      if(!ex.ok) return writeErr(io && io.err, tr("term.err.redirectword",{target:ex.target})+"\n").then(function(){ return 1; });
      calls.push(ex.call);
    }
    /* a single call whose words all expanded to nothing runs nothing, like an empty line */
    if(calls.length===1 && calls[0].xargv && !calls[0].xargv.length && !(calls[0].redirs || []).length) return Promise.resolve(0);
    for(k=0;k<calls.length;k++){
      if(calls[k].xargv && !calls[k].xargv.length) calls[k].xargv=[""];
    }
    var S=stream();
    var lastIdx=calls.length-1;
    var last=calls[lastIdx];
    var redirs=last.redirs || [];
    var buf=redirs.length ? S.buffer(OUT_CAP) : null;
    var capped=redirs.length ? null : cappedOutput(io, sig);
    var pipes=[], i;

    for(i=0;i<lastIdx;i++) pipes.push(S.pipe(HIGH_WATER));

    /* cancellation reaches every pipe at once, so no stage can stay parked forever */
    sig.onAbort(function(){
      for(var k=0;k<pipes.length;k++){
        closeQuietly(pipes[k].reader);
        closeQuietly(pipes[k].writer);
      }
      if(buf){
        closeQuietly(buf.reader);
        closeQuietly(buf.writer);
      }
    });

    var stages=[];
    function startStage(idx){
      var call=calls[idx];
      var stdin=idx>0 ? pipes[idx-1].reader : null;
      var stdout=idx<lastIdx ? pipes[idx].writer : (buf ? buf.writer : capped);
      var p=runCall(call, stdin, stdout, sig, io, frame);
      return p.then(function(code){
        var waits=[];
        if(idx<lastIdx) waits.push(closeQuietly(pipes[idx].writer));
        if(idx>0) waits.push(closeQuietly(pipes[idx-1].reader));
        return Promise.all(waits).then(function(){ return code; });
      });
    }
    for(i=0;i<calls.length;i++) stages.push(startStage(i));

    return Promise.all(stages).then(function(codes){
      if(sig.aborted) return 130;
      var code=codes[lastIdx];
      if(!buf) return code;
      return closeQuietly(buf.writer).then(function(){
        return buf.reader.text();
      }).then(function(outText){
        if(sig.aborted) return 130;
        /* the cap kept only a prefix: say so once, but the command's code stands (a warning, not a failure) */
        var notice=buf.truncated ? writeErr(io && io.err, tr("term.err.truncated")+"\n") : Promise.resolve();
        return notice.then(function(){
          return writeRedirects(redirs, outText, sig, io);
        }).then(function(ok){
          if(sig.aborted) return 130;
          return ok ? code : 1;
        });
      });
    }, function(){
      return sig.aborted ? 130 : 1;
    });
  }

  /* ---------- lists, for and if ---------- */
  function runItem(item, io, sig, frame){
    if(item.type==="for") return runFor(item, io, sig, frame);
    if(item.type==="if") return runIf(item, io, sig, frame);
    return runPipeline(item, io, sig, frame);
  }
  function setStatus(code){ try{ session.status=code; }catch(e){} }

  function runList(script, io, sig, frame){
    var items=script && script.items ? script.items : [];
    function next(idx, lastCode){
      /* a skipped && / || chain is walked in this loop, not by recursion, so a very long failing
         chain cannot overflow the stack */
      while(idx<items.length){
        if(sig.aborted) return Promise.resolve(lastCode);
        var item=items[idx];
        if(item.sep==="&&" && lastCode!==0){ idx++; continue; }
        if(item.sep==="||" && lastCode===0){ idx++; continue; }
        var at=idx;
        return runItem(item, io, sig, frame).then(function(code){
          setStatus(code);
          if(sig.aborted) return code;
          return next(at+1, code);
        });
      }
      return Promise.resolve(lastCode);
    }
    return next(0, 0);
  }

  function runFor(item, io, sig, frame){
    var scope=scopeOf(frame), values=[], i;
    for(i=0;i<item.words.length;i++) values=values.concat(expandFields(item.words[i], scope));
    if(!session.env || typeof session.env!=="object") session.env={};
    function step(idx, code){
      if(sig.aborted) return Promise.resolve(130);
      if(idx>=values.length) return Promise.resolve(code);
      if(frame.budget.loops>=LOOP_MAX){
        return writeErr(io && io.err, tr("term.err.loop",{max:LOOP_MAX})+"\n").then(function(){ return 1; });
      }
      frame.budget.loops++;
      session.env[item.name]=values[idx];
      return runList(item.body, io, sig, frame).then(function(c){ return step(idx+1, c); });
    }
    return step(0, 0);
  }

  function runIf(item, io, sig, frame){
    function clause(idx){
      if(sig.aborted) return Promise.resolve(130);
      if(idx>=item.clauses.length){
        return item.other ? runList(item.other, io, sig, frame) : Promise.resolve(0);
      }
      var c=item.clauses[idx];
      return runList(c.cond, io, sig, frame).then(function(code){
        setStatus(code);
        if(sig.aborted) return 130;
        return code===0 ? runList(c.body, io, sig, frame) : clause(idx+1);
      });
    }
    return clause(0);
  }

  /* `source`: a file's text run in this shell, same signal, its output to the command's stdout */
  function shellFor(sig, io, stdout, frame){
    return {
      run:function(text, o){
        o=o||{};
        var depth=frame ? frame.depth : 0;
        if(depth+1>DEPTH_MAX)
          return writeErr(io && io.err, tr("term.err.depth",{max:DEPTH_MAX})+"\n").then(function(){ return 1; });
        var body=String(text==null ? "" : text);
        if(body.length>SCRIPT_MAX)
          return writeErr(io && io.err, tr("term.err.scriptbig",{max:SCRIPT_MAX})+"\n").then(function(){ return 1; });
        var L=window.LopdaTermLexer, P=window.LopdaTermParser;
        if(!L || !P) return Promise.reject(new Error("the terminal parser is not loaded"));
        var lexed=L.lex(body, {parts:true, script:true});
        if(!lexed.ok) return syntaxErr(io, lexed.error, o.name, body);
        var only=true, i;
        for(i=0;i<lexed.tokens.length;i++) if(lexed.tokens[i].value!=="\n" || lexed.tokens[i].type!=="op"){ only=false; break; }
        if(only) return Promise.resolve(0);
        var parsed=P.parse(lexed.tokens);
        if(!parsed.ok) return syntaxErr(io, parsed.error, o.name, body);
        var sub={args:(o.args || []).map(String), depth:depth+1, budget:frame ? frame.budget : {loops:0}};
        var subIo={out:stdout, err:io && io.err, clear:io && io.clear};
        return runList(parsed.ast, subIo, sig, sub);
      }
    };
  }
  function syntaxErr(io, error, name, body){
    var message=error && error.message ? String(error.message) : "syntax error";
    if(error && error.key){
      var key="term.syntax."+String(error.key);
      var localized=tr(key);
      if(typeof localized==="string" && localized && localized!==key) message=localized;
    }
    var line=1;
    if(body && error && typeof error.at==="number"){
      for(var i=0;i<error.at && i<body.length;i++) if(body.charAt(i)==="\n") line++;
    }
    var where=name ? tr("term.err.scriptat",{name:name, line:line}) : "";
    return writeErr(io && io.err, (where ? where+" " : "")+tr("term.err.syntax",{message:message})+"\n").then(function(){ return 2; });
  }

  function run(ast, io){
    var sig=signal();
    current=sig;
    var frame={args:[], depth:0, budget:{loops:0}};

    function settle(code){
      var aborted=sig.aborted;
      if(current===sig) current=null;
      setStatus(aborted ? 130 : code);
      return {code:aborted ? 130 : code, aborted:aborted};
    }

    return runList(ast, io, sig, frame).then(function(code){
      return settle(code);
    }, function(e){
      if(sig.aborted) return settle(130);
      return writeErr(io && io.err, tr("term.err.failed",{name:"", message:messageOf(e)})+"\n").then(function(){
        return settle(1);
      });
    });
  }

  function abort(why){ if(current) current.abort(why); }

  return {run:run, abort:abort};
}

window.LopdaTermExec={create:create};
})();
