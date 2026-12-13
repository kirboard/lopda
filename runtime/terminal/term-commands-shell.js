/*
 * Lo-PDA Terminal: the script commands (M9, terminal-progress.md 13.2).
 *
 *   LopdaTermCommandsShell.register(registry, {tr}) -> undefined
 *
 * source / . run a VFS text file in this shell through ctx.shell.run (the executor's; same signal,
 * same output, the variables it sets stay). test / [ evaluate one small expression: 0 true, 1
 * false, 2 a bad expression. true and false are 0 and 1. None of them writes anything.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var SOURCE_USAGE="source <file> [args...]";
var TEST_USAGE="test <expr> | [ <expr> ]";
var INT_RE=/^-?\d+$/;
var NUM_OPS={"-eq":1, "-ne":1, "-lt":1, "-le":1, "-gt":1, "-ge":1};

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  if(!C) return;
  var tr=C.makeTr(deps);

  function baseName(path){
    var s=String(path), k=s.lastIndexOf("/");
    return k>=0 ? s.slice(k+1) : s;
  }
  function source(argv, ctx){
    if(!argv.length) return C.usage(ctx, tr, SOURCE_USAGE);
    if(!ctx.shell || typeof ctx.shell.run!=="function")
      return C.writeErr(ctx, tr("term.err.noshell")+"\n").then(function(){ return 1; });
    var file=String(argv[0]);
    return C.readFileText(ctx, file).then(function(text){
      return ctx.shell.run(text, {args:argv.slice(1), name:baseName(file)});
    }, function(e){ return C.fail(ctx, tr, e); });
  }
  registry.add({name:"source", summary:"term.cmd.source.summary", usage:SOURCE_USAGE,
    input:null, output:"text", execute:source});
  registry.add({name:".", summary:"term.cmd.source.summary", usage:". <file> [args...]",
    input:null, output:"text", execute:source});

  /* ---------- test ---------- */
  function Bad(){}
  function statOf(ctx, arg){
    var r=C.resolveIn(ctx, arg);
    if(!r || r.ok!==true) return Promise.resolve(null);
    return Promise.resolve().then(function(){ return ctx.fs.stat(r.path); }).then(function(st){
      return st || null;
    }, function(){ return null; });
  }
  function unary(op, arg, ctx){
    if(op==="-z") return Promise.resolve(arg.length===0);
    if(op==="-n") return Promise.resolve(arg.length>0);
    if(op==="-e" || op==="-f" || op==="-d"){
      if(!C.fsOf(ctx)) return Promise.resolve(false);
      return statOf(ctx, arg).then(function(st){
        if(!st) return false;
        if(op==="-e") return true;
        return op==="-d" ? st.type==="dir" : st.type!=="dir";
      });
    }
    throw new Bad();
  }
  function binary(a, op, b){
    if(op==="=" || op==="==") return a===b;
    if(op==="!=") return a!==b;
    if(NUM_OPS[op]){
      if(!INT_RE.test(a) || !INT_RE.test(b)) throw new Bad();
      var x=Number(a), y=Number(b);
      if(op==="-eq") return x===y;
      if(op==="-ne") return x!==y;
      if(op==="-lt") return x<y;
      if(op==="-le") return x<=y;
      if(op==="-gt") return x>y;
      return x>=y;
    }
    throw new Bad();
  }
  function evaluate(args, ctx){
    var n=args.length;
    if(n===0) return Promise.resolve(false);
    if(args[0]==="!" && n>1) return evaluate(args.slice(1), ctx).then(function(v){ return !v; });
    if(n===1) return Promise.resolve(args[0].length>0);
    if(n===2) return unary(args[0], args[1], ctx);
    if(n===3) return Promise.resolve(binary(args[0], args[1], args[2]));
    throw new Bad();
  }
  function runTest(args, ctx){
    var p;
    try{ p=evaluate(args, ctx); }
    catch(e){
      if(e instanceof Bad) return C.writeErr(ctx, tr("term.err.testexpr")+"\n").then(function(){ return 2; });
      throw e;
    }
    return p.then(function(v){ return v ? 0 : 1; }, function(e){
      if(e instanceof Bad) return C.writeErr(ctx, tr("term.err.testexpr")+"\n").then(function(){ return 2; });
      throw e;
    });
  }
  registry.add({name:"test", summary:"term.cmd.test.summary", usage:TEST_USAGE,
    input:null, output:"text",
    execute:function(argv, ctx){ return runTest(argv.map(String), ctx); }});
  registry.add({name:"[", summary:"term.cmd.test.summary", usage:"[ <expr> ]",
    input:null, output:"text",
    execute:function(argv, ctx){
      if(!argv.length || String(argv[argv.length-1])!=="]")
        return C.writeErr(ctx, tr("term.err.testclose")+"\n").then(function(){ return 2; });
      return runTest(argv.slice(0, -1).map(String), ctx);
    }});

  registry.add({name:"true", summary:"term.cmd.true.summary", usage:"true",
    input:null, output:"text", execute:function(){ return Promise.resolve(0); }});
  registry.add({name:"false", summary:"term.cmd.false.summary", usage:"false",
    input:null, output:"text", execute:function(){ return Promise.resolve(1); }});
}

window.LopdaTermCommandsShell={register:register};
})();
