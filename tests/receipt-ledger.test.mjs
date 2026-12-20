import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const source = readFileSync(new URL("../registry/apps/receipt-ledger/index.html", import.meta.url), "utf8").match(/<script>([\s\S]*?)<\/script>/)[1];

function node(tag) {
  return { tag, textContent: "", children: [], style: {}, listeners: {}, scrollTop: 0,
    append(...xs){this.children.push(...xs);}, replaceChildren(){this.children=[];},
    addEventListener(name,fn){this.listeners[name]=fn;},
    querySelector(name){return walk(this).find(n=>n.tag===name);},
  };
}
function walk(el){return [el,...el.children.flatMap(walk)];}
async function boot(saved=null, {loadFails=false, info=null}={}) {
  const ids={main:node("main"),status:node("div"),title:node("strong"),month:node("span")};
  const state={saved,writes:0,exported:null,imported:null};
  const PAD={lang:"en",load:async()=>{if(loadFails)throw Error("corrupt");return state.saved;},
    save(k,v){assert.equal(k,"ledger");state.saved=JSON.parse(JSON.stringify(v));state.writes++;},
    saveInfo:async()=>info,setSchema:n=>assert.equal(n,1),sfx(){},on(){},off(){},
    exportFile:async f=>{state.exported=f;return "saved";},importFile:async()=>state.imported};
  const c={PAD,document:{documentElement:{},getElementById:id=>ids[id],createElement:node},TextEncoder,setTimeout:()=>1,clearTimeout(){}};
  runInNewContext(source,c);
  await new Promise(resolve=>setImmediate(resolve));
  const find=(tag,text)=>walk(ids.main).find(n=>n.tag===tag&&(text===undefined||n.textContent===text));
  const click=async text=>{const b=find("button",text);assert.ok(b,text);await b.listeners.click();};
  const call=(expr)=>runInNewContext(expr,c);
  return {ids,state,find,click,call};
}
function makeEntry(id, amountMinor, type="expense", extra={}) {
  return {id,amountMinor,type,category:"food",day:"2026-12-20",note:"",created:1,updated:1,...extra};
}
test("validates exact decimal amounts and real local calendar dates",async()=>{
  const {call}=await boot();
  for(const [value,want] of [["0.01",1],["12.35",1235],["1",100],["0",null],["-1",null],["1e3",null],["0.001",null],["1000000",null]])assert.equal(call("minor("+JSON.stringify(value)+")"),want);
  assert.equal(call('validDay("2024-02-29")'),true);
  assert.equal(call('validDay("2026-02-29")'),false);
});
test("records income and expenses exactly, with append-only reversal",async()=>{
  const {call,state}=await boot();
  const append=e=>call("append("+JSON.stringify(e)+")");
  assert.equal(append(makeEntry("a",-1235)),true);
  assert.equal(append(makeEntry("b",2010,"income")),true);
  assert.equal(call('totals("2026-12").net'),775);
  assert.equal(append(makeEntry("c",1235,"expense",{reversalOf:"a"})),true);
  assert.equal(call('totals("2026-12").net'),2010);
  assert.equal(call('totals("2026-12").by.food'),0);
  assert.equal(append(makeEntry("d",1235,"expense",{reversalOf:"a"})),false);
  assert.equal(append(makeEntry("b",100,"income")),false);
  assert.equal(state.saved.entries.length,3);
  const reloaded=await boot(state.saved);
  assert.equal(reloaded.call('totals("2026-12").net'),2010);
});
test("CSV escaping, backup validation, explicit restore confirmation",async()=>{
  const {call,state,click,ids}=await boot();
  call("append("+JSON.stringify(makeEntry("a",-1235,"expense",{note:'tea, "test"'}))+")");
  await click("Open ledger");await click("Backup / export");await click("Export CSV");
  assert.match(state.exported.data,/tea, ""test""/);
  await click("Export backup");assert.equal(JSON.parse(state.exported.data).entries.length,1);
  state.imported={data:'{"schema":99}'};await click("Import backup");assert.match(ids.status.textContent,/Invalid/);
  state.imported={data:'{"schema":1,"currency":"CNY","entries":[]}'};await click("Import backup");await click("Cancel");assert.equal(state.saved.entries.length,1);
  await click("Import backup");await click("Replace ledger");assert.equal(state.saved.entries.length,0);
});
test("protects corrupt and newer saves from writes",async()=>{
  const newer={schema:2,currency:"CNY",entries:[]};
  for(const args of [[newer,{}],[null,{loadFails:true}],[null,{info:{schema:2}}],[{schema:1,currency:"CNY",entries:[{id:"x"}]},{}]]){
    const {call,state,find,ids}=await boot(...args);
    assert.ok(find("button","Open ledger").disabled);
    assert.ok(ids.status.textContent);
    assert.equal(call("append("+JSON.stringify(makeEntry("a",-100))+")"),false);
    assert.equal(state.writes,0);
  }
});
test("receipt form, reversal confirmation and cancel exercise the actual UI event handlers",async()=>{
  const {call,ids,find,click,state}=await boot();
  await click("Open ledger");await click("New receipt");
  const form=find("form"), fields=walk(form).filter(n=>n.tag==="input"), selects=walk(form).filter(n=>n.tag==="select");
  selects[0].value="expense";selects[1].value="food";fields[0].value="12.35";fields[1].value="2026-12-20";fields[2].value="Tea";
  form.listeners.submit({preventDefault(){}});
  assert.equal(state.saved.entries[0].amountMinor,-1235);
  await click("Done");
  const receipt=walk(ids.main).find(n=>n.tag==="button"&&n.textContent.includes("-¥12.35"));
  await receipt.listeners.click();await click("Reverse receipt");await click("Cancel");assert.equal(state.saved.entries.length,1);
  await click("Reverse receipt");await click("Print reversal");await click("Done");
  assert.equal(state.saved.entries.length,2);assert.equal(call('totals("2026-12").net'),0);
});
