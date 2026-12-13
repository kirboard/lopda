/*
 * Lo-PDA Terminal: `cheat`, the cheats an app declares in its manifest (M9, runtime 1.21.0).
 *
 *   LopdaTermCommandsCheat.register(registry, {tr, LP}) -> undefined
 *
 *   cheat                            the installed apps that declare cheats
 *   cheat <app>                      that app's cheats, in the player's language
 *   cheat <app> <name> [value]       what the cheat would change: the save diff and the warning
 *   cheat <app> <name> [value] --yes apply it: one write through LP.appSaves.write
 *
 * A cheat is data (SPEC.md 2.1, runtime/cheats.js), never app code: the runtime reads the save,
 * applies the ops to a copy and writes it with the `updated` it read, so a save the app changed
 * meanwhile is refused as stale. The cheat never touches an open `saves edit`; that working copy
 * then fails its own commit as stale, which is the safe outcome. Like `saves commit`, nothing is
 * written without --yes, and a running app's save is refused by the store.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

var CHEAT_USAGE="cheat [<app> [<name> [value]] [--yes]]";

function register(registry, deps){
  var C=window.LopdaTermCommandsCommon;
  var S=window.LopdaTermCommandsSaves;
  if(!C) return;
  var tr=C.makeTr(deps);
  var lp=(deps && deps.LP) || window.LP || {};

  function rules(){ return window.LopdaCheats || null; }
  function saves(){ return lp.appSaves && typeof lp.appSaves.read==="function" ? lp.appSaves : null; }
  function errLine(ctx, key, vars){
    return C.writeErr(ctx, tr(key, vars)+"\n").then(function(){ return 1; });
  }
  function langOf(ctx){
    return ctx && ctx.session && ctx.session.lang==="zh" ? "zh" : "en";
  }
  function appName(a, lang){
    var n=a && a.i18n && a.i18n[lang] && a.i18n[lang].name;
    return String(n || (a && a.name) || (a && a.id) || "-");
  }
  function fsRead(ctx, path){
    if(!ctx.fs || typeof ctx.fs.read!=="function") return Promise.reject({code:"NOFS"});
    return Promise.resolve().then(function(){ return ctx.fs.read(path); }).then(function(chunk){
      return chunk && chunk.kind==="json" ? chunk.value : null;
    });
  }
  /* the cheats the runtime kept with the installed app, checked once more before use */
  function cheatsOf(manifest){
    var K=rules();
    if(!K || !manifest || manifest.cheats===undefined) return [];
    var v=K.validate(manifest.cheats);
    return v.ok ? v.cheats : [];
  }
  function argHint(c){
    if(!c.arg) return "";
    if(c.arg.type==="int") return " <"+c.arg.min+"-"+c.arg.max+">";
    return " <"+c.arg.choices.join("|")+">";
  }
  function failKey(code){
    code=code==null ? "" : String(code);
    if(code==="missing") return "term.err.cheatnosave";
    if(code==="corrupt") return "term.err.savecorrupt";
    if(code==="newer") return "term.err.savenewer";
    if(code==="running") return "term.err.saverunning";
    if(code==="stale") return "term.err.cheatstale";
    if(code==="too_big") return "term.err.savetobig";
    if(code==="invalid") return "term.err.saveinvalid";
    if(code==="nodb" || code==="saves" || !code) return "term.err.saves";
    return "term.err.savewrite";
  }
  function pretty(v){
    if(S && typeof S.prettyLines==="function") return S.prettyLines(v);
    return JSON.stringify(v, null, 2).split("\n");
  }
  function diff(a, b){
    if(S && typeof S.diffLines==="function") return S.diffLines(pretty(a), pretty(b));
    var x=pretty(a).join("\n"), y=pretty(b).join("\n");
    return x===y ? null : ["-"+x, "+"+y];
  }

  function listApps(ctx){
    var lang=langOf(ctx);
    return fsRead(ctx, "/apps/index.json").then(function(idx){
      var apps=idx && Array.isArray(idx.apps) ? idx.apps : [], out=[], i;
      for(i=0;i<apps.length;i++){
        var n=cheatsOf(apps[i]).length;
        if(n) out.push(String(apps[i].id)+"  "+appName(apps[i], lang)+"  "+tr("term.cheat.count",{n:n}));
      }
      if(!out.length) return C.text(ctx, tr("term.cheat.none")+"\n").then(function(){ return 0; });
      return C.lines(ctx, out).then(function(){ return 0; });
    }, function(e){ return C.fail(ctx, tr, e); });
  }
  function readManifest(ctx, id){
    if(!/^[a-z0-9-]{1,32}$/.test(id)) return Promise.resolve(null);
    return fsRead(ctx, "/apps/"+id+"/manifest.json").then(null, function(e){
      if(e && e.code==="ENOENT") return null;
      throw e;
    });
  }
  function listCheats(ctx, id){
    var lang=langOf(ctx);
    return readManifest(ctx, id).then(function(m){
      if(!m) return errLine(ctx, "term.err.app", {id:id});
      var list=cheatsOf(m);
      if(!list.length) return errLine(ctx, "term.err.nocheats", {id:id});
      var out=[], i;
      for(i=0;i<list.length;i++) out.push(list[i].id+argHint(list[i])+"  "+(list[i][lang] || list[i].en));
      return C.lines(ctx, out).then(function(){ return 0; });
    }, function(e){ return C.fail(ctx, tr, e); });
  }

  function run(ctx, id, name, raw, yes){
    var K=rules();
    if(!K) return errLine(ctx, "term.err.saves");
    return readManifest(ctx, id).then(function(m){
      if(!m) return errLine(ctx, "term.err.app", {id:id});
      var list=cheatsOf(m);
      if(!list.length) return errLine(ctx, "term.err.nocheats", {id:id});
      var cheat=K.find(list, name);
      if(!cheat) return errLine(ctx, "term.err.cheatunknown", {id:id, name:name});
      var arg=K.argOf(cheat, raw);
      if(!arg.ok){
        if(arg.code==="noarg") return C.usage(ctx, tr, "cheat "+id+" "+name+" [--yes]");
        return C.writeErr(ctx, tr("term.err.cheatarg", {name:name, hint:argHint(cheat).replace(/^ /,"")})+"\n")
          .then(function(){ return 2; });
      }
      var a=saves();
      if(!a) return errLine(ctx, "term.err.saves");
      return Promise.resolve().then(function(){ return a.read(id); }).then(function(rec){
        if(!rec) return errLine(ctx, "term.err.cheatnosave", {id:id});
        var res=K.apply(rec.kv, cheat, arg.value);
        if(!res.ok) return errLine(ctx, "term.err.cheatfail", {name:name, n:res.op+1});
        var lines=diff(rec.kv, res.kv);
        if(!lines) return C.text(ctx, tr("term.save.nochanges")+"\n").then(function(){ return 0; });
        if(!yes){
          /* the first run is the diff and the warning; it never writes */
          return C.lines(ctx, lines).then(function(){
            return C.text(ctx, tr("term.cheat.warning")+"\n");
          }).then(function(){ return 0; });
        }
        if(typeof a.write!=="function") return errLine(ctx, "term.err.saves");
        return Promise.resolve().then(function(){
          return a.write(id, res.kv, {expectedUpdated:rec.updated||0});
        }).then(function(w){
          if(!w || w.ok!==true) return errLine(ctx, failKey(w && w.code), {id:id, code:w && w.code});
          return C.text(ctx, tr("term.cheat.applied", {id:id, name:name})+"\n").then(function(){ return 0; });
        }, function(err){
          return errLine(ctx, failKey(err && err.code ? err.code : "writefail"), {id:id, code:err && err.code || "writefail"});
        });
      }, function(e){
        return errLine(ctx, failKey(e && e.code), {id:id, code:e && e.code});
      });
    }, function(e){ return C.fail(ctx, tr, e); });
  }

  registry.add({
    name:"cheat", summary:"term.cmd.cheat.summary", usage:CHEAT_USAGE,
    input:null, output:"text",
    execute:function(argv, ctx){
      var yes=false, args=[], i;
      for(i=0;i<argv.length;i++){
        var s=String(argv[i]);
        if(s==="--yes"){ yes=true; continue; }
        if(s.length>1 && s.charAt(0)==="-" && !/^-\d+$/.test(s)) return C.optionErr(ctx, tr, s);
        args.push(s);
      }
      if(!args.length) return yes ? C.usage(ctx, tr, CHEAT_USAGE) : listApps(ctx);
      if(args.length===1) return yes ? C.usage(ctx, tr, CHEAT_USAGE) : listCheats(ctx, args[0]);
      if(args.length>3) return C.usage(ctx, tr, CHEAT_USAGE);
      return run(ctx, args[0], args[1], args.length===3 ? args[2] : null, yes);
    }
  });
}

window.LopdaTermCommandsCheat={register:register};
})();
