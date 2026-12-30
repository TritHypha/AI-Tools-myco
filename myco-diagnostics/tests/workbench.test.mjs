import test from "node:test";
import {consider,simulate,playbook} from "../src/simulator.mjs";
test("Break-even model keeps units and costs separate and treats uncertainty conservatively",()=>{
  const a={baseMs:100,calls:1000,sharePct:50,avoidPct:20,extraNs:2000,setupMs:3,uncertaintyPct:10};
  const z=simulate(a);
  assert.equal(z.estimateMs,95);assert.equal(z.breakEvenPct,10);
  assert.equal(z.verdict,"Faster in range");
  assert.equal(simulate({...a,avoidPct:10}).verdict,"Uncertain");
  assert.equal(simulate({...a,sharePct:0}).breakEvenPct,null);
  assert.equal(simulate({...a,uncertaintyPct:100}).verdict,"Uncertain");
  for(const bad of [{baseMs:0},{extraNs:NaN},{calls:1.5},{sharePct:105},{setupMs:-2},{avoidPct:null}])assert.throws(()=>simulate({...a,...bad}));
});
test("Idea prompts withhold rankings for missing coverage and never attach assumed gains",()=>{
  assert.equal(consider({fn:'thing.solve',calls:0}).shortlist.length,0);
  assert.equal(consider({fn:'wait',section:'supervisor',own:100,calls:3}).shortlist.length,0);
  const r=consider({fn:'model.solve',own:22,calls:4000});
  assert.equal(r.shortlist.length,3);assert.match(r.brief,/leaving it alone/);
  assert.equal(playbook.length,20);assert.ok(playbook.every(p=>p.test&&p.risk&&p.when&&!("avoidPct"in p)));
});
import {triage} from "../src/triage.mjs";
test("Follow-up never replaces matched coverage, duplicate receipts and stale data fail closed",()=>{
  const archive="b".repeat(64),hash="c".repeat(64);
  const baseline=["one","two"].map(task=>({archive,hash,task,fn:"lib.run",line:1,file:"lib.py",coverage:"missing"}));
  const one={archive,id:"direct",task:"one",receipt:hash,complete:true,replayed:true,mode:"direct",calls:[{fn:"lib.run",count:1}]};
  const two={...one,id:"normal",mode:"solve"};
  const a={baseline,archive,expected:2,probes:[one,two]};
  assert.deepEqual(triage(a).totals,{original:2,solve:1,direct:0,missing:1});
  assert.deepEqual(triage({...a,probes:[two,one]}).totals,triage(a).totals);
  assert.equal(baseline[0].coverage,"missing");
  assert.equal(triage({...a,probes:[one],expected:1}).totals.direct,1);
  for(const bad of [{complete:false},{archive:hash},{replayed:false},{id:"direct"},{calls:[]},{calls:[{fn:"x",count:0}]}])
    assert.throws(()=>triage({...a,probes:[one,{...two,...bad}]}));
  assert.throws(()=>triage({...a,probes:[two]}));
});
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {once} from "node:events";
import {problemReport} from "../src/problems.mjs";
import {inspectPanels,verifyBundle} from "../src/integrity.mjs";
import {sha} from "../src/core.mjs";
import {evidence,paired} from "../src/evidence.mjs";
import {audit} from "../src/audit.mjs";
import {serve} from "../src/report.mjs";
import {cache,save,atomic} from "../src/core.mjs";

test("Task ranking keeps worker mean, cumulative own time, case flags, wait and supervisor time separate",()=>{
 const r={id:"test",functions:[
  {fn:"outer",section:"supervisor",calls:1,own:200,mean:200},
  {fn:"rare",section:"worker",calls:1,own:6,mean:6,wait:1,inclusive:10},
  {fn:"busy",section:"worker",calls:1000,own:50,mean:.05,wait:2,worstInclusive:.95},
  {fn:"absent",section:"worker",calls:0,own:0,mean:null}
 ],cases:[{name:"x",cost:100}],issues:[]};
 const t=problemReport(r);
 assert.equal(t.leader.fn,"rare");assert.equal(t.topTotal[0].fn,"busy");
 assert.equal(t.topWait[0].fn,"busy");assert.equal(t.review,2);
 assert.equal(t.own,56);assert.equal(t.supervisor,200);
 assert.deepEqual(t.unmeasured,["absent"]);assert.equal(t.measured,2);
});
test("Panel checks detect tuning exposure, leakage, omissions, duplicate records, incomplete replay and stale identity",()=>{
  const expected=["score","blind","holdout"].map((panel,i)=>({panel,key:String(i),input:"case-"+i,task:"stock",priorUses:i===1?0:4,direction:-1}));
  const data={expected,archive:"b",baseline:"a",results:expected.map(({key,input,task},i)=>({key,input,task,before:5,after:[4,6,5][i],status:0,replayed:true,archive:"b",baseline:"a"}))};
  const ok=inspectPanels(data);
  assert.equal(ok.errors.length,0);
  assert.equal(ok.warnings.length,3);
  for(const edit of [q=>q.results.pop(),q=>q.results.push(q.results[0]),q=>q.expected.push(q.expected[0]),
      q=>q.expected[1].priorUses=1,q=>q.expected[1].input="case-0",q=>q.results[0].input="other",
      q=>q.results[0].status=1,q=>q.results[1].replayed=false,q=>q.results[1].archive="a",
      q=>q.results[1].task="other",q=>q.results[1].after=NaN]){
    const t=structuredClone(data);edit(t);assert.ok(inspectPanels(t).errors.length,String(edit));
  }
});
test("Recheck saved evidence after changed bytes, missing files, escaped paths and a replaced benchmark manifest",t=>{
 const store=cache(fs.mkdtempSync(path.join(os.tmpdir(),"myco-integrity-")));
 t.after(()=>fs.rmSync(store.root,{recursive:true,force:true}));
 const dir=store.root,p=path.join(dir,"file.txt"),manifest=path.join(dir,"plan.json");
 const row={key:"seed",task:"task",input:"case",panel:"score",priorUses:1,direction:1};
 const data={archive:"b",baseline:"a",expected:[row],results:[{...row,before:4,after:5,archive:"b",baseline:"a",status:0,replayed:true}],files:{"file.txt":sha("ok")}};
 atomic(p,"ok");atomic(manifest,JSON.stringify(data));
 const pin={file:"plan.json",sha:sha(JSON.stringify(data))};
 const run=()=>verifyBundle(store,pin,"b");
 assert.equal(run().errors.length,0);
 atomic(p,"no");assert.match(run().errors[0],/Changed/);
 fs.unlinkSync(p);assert.match(run().errors[0],/Missing/);
 data.files={"../unknown":sha("ok")};atomic(manifest,JSON.stringify(data));
 assert.throws(run,/manifest changed/);
 pin.sha=sha(JSON.stringify(data));assert.match(run().errors[0],/inaccessible/);
});

test("Trace quality keeps aggregate samples, child RSS and exception handling separate",()=>{
 const data=evidence({cases:[{name:"A",peak:7,childPeak:23,cost:0}],samples:[{memory_mib:7,cpu_s:.9},{memory_mib:3,cpu_s:.1}],
 issues:[{type:"TimeoutError",kind:"handled"},{type:"Incomplete trace"}]});
 assert.deepEqual(data.sources[0].notes,["Sparse memory samples","CPU total decreased"]);
 assert.equal(data.sources[0].child,23);
 assert.deepEqual(data.issues.map(x=>x.classification),["Handled","Observer"]);
});
test("Paired probe refuses missing observations, unequal work or different results. Swapping controls leaves spread identical",()=>{
 const rows=[1,2,2,1,2,1,1,2].map((build,i)=>({build,iterations:5,signature:"test",ms:build===1?2+i*.001:1.5}));
 const x=paired(rows);
 assert.equal(x.wins,4);
 const swapped=rows.map((x,i)=>rows[i^1]);
 assert.equal(paired(swapped).medianSpread,x.medianSpread);
 assert.equal(paired(swapped).losses,4);
 for(const patch of [{signature:"mutant"},{iterations:4},{ms:null},{ms:0},{build:2}])
   assert.throws(()=>paired([{...rows[0],...patch},...rows.slice(1)]));
 assert.throws(()=>paired(rows.slice(1)));
});

test("Audit recomputes matched changes, reports missing or stale evidence and prioritises confirmed failures", t=>{
  const store=cache(fs.mkdtempSync(path.join(os.tmpdir(),"myco-audit-")));
  t.after(()=>fs.rmSync(store.root,{recursive:true,force:true}));
  const make=(id,cost)=>save(store,{schema:1,id,archive:id,state:"finished",workload:"work",slug:"example",cases:[{cost}],issues:[],coverage:true,functions:[{fn:"x",section:"worker",calls:1,triggers:[]}]});
  make("a",10);make("b",10);
  const project={reference:1,base:2,builds:[{build:1,archive:"a"},{build:2,archive:"b",passed:true,verified:true}],guards:[{name:"test",passed:true}],coverage:{example:{normal:1,direct:0,missing:0}},comparison:{example:{profile:"b",baseline:"a",matched:true,changes:0}}};
  const check=(n=2)=>{atomic(path.join(store.base,"engineering.json"),JSON.stringify(project));return audit(store,n).status;};
  assert.equal(check(),"clear");
  assert.equal(check(3),"incomplete");
  make("b",11);
  assert.equal(check(),"incomplete");
  project.comparison.example.changes=1;
  assert.equal(check(),"review");
  project.guards[0].passed=false;
  assert.equal(check(),"failed");
  project.guards[0].passed=null;
  assert.equal(check(),"incomplete");
  project.guards[0].passed=true;
  project.builds[1].archive="other";
  assert.equal(check(),"incomplete");
});

test("Local workbench presents measurements, refreshes project evidence and disallows writes", async t=>{
  const store=cache(fs.mkdtempSync(path.join(os.tmpdir(),"myco-workbench-")));
  const srv=serve(store,0);
  await once(srv,"listening");
  t.after(async()=>{await new Promise(resolve=>srv.close(resolve));fs.rmSync(store.root,{recursive:true,force:true});});
  const home="http://127.0.0.1:"+srv.address().port;
  const get=(url,opts)=>fetch(home+url,opts);
  for(const url of ["/","/workbench","/monitor"]){
    const response=await get(url);
    assert.equal(response.status,200);
    assert.match(response.headers.get("content-security-policy"),/connect-src 'self'/);
    if(url!=="/monitor")assert.match(await response.text(),/Engineering workbench/);
  }
  const read=async url=>(await get(url)).json();
  assert.equal((await read("/catalog")).runs.length,0);
  save(store,{schema:1,id:"import-a",label:"baseline",state:"finished",cases:[{}],functions:[{calls:1},{calls:0}],issues:[],regressions:{events:[{}]}});
  const first=await read("/catalog");
  assert.equal(first.runs[0].measured,1);
  assert.equal(first.runs[0].regressions,1);
  assert.equal((await read("/data/import-a")).run.label,"baseline");
  const runtime={version:"3.12.13",selection:"explicit",virtualEnvironment:true};
  const observation={ended:"duration_elapsed",targetExit:"unobserved"};
  const base={schema:1,state:"finished",cases:[],functions:[],issues:[]};
  save(store,{...base,id:"runtime-a",mode:"profile",runtime});
  save(store,{...base,id:"watch-a",mode:"watch",observation});
  const rows=(await read("/catalog")).runs;
  assert.deepEqual(rows.find(r=>r.id==="runtime-a").runtime,runtime);
  assert.deepEqual(rows.find(r=>r.id==="watch-a").observation,observation);
  const bridge=path.join(store.base,"engineering.json");
  atomic(bridge,JSON.stringify({name:"Local",guards:[{passed:false}]}));
  const next=await read("/catalog");
  assert.notEqual(first.key,next.key);
  assert.equal(next.project.guards[0].passed,false);
  atomic(bridge,"{");
  assert.equal((await get("/catalog")).status,422);
  assert.equal((await get("/catalog",{method:"POST"})).status,403);
  assert.equal((await get("/",{headers:{origin:"https://example.invalid"}})).status,403);
  for(const url of ["/data/missing","/data/%2Fexample","/anything"])assert.equal((await get(url)).status,404);
});

import {runInNewContext} from "node:vm";
function reviewModel() {
  const html=fs.readFileSync(new URL("../src/workbench.html",import.meta.url),"utf8");
  const script=html.split('<script id="review-model">')[1].split("</script>")[0];
  return runInNewContext(script+"\n({reviewEvidence,reviewText})");
}
test("Review distinguishes missing profiles, partial coverage and measured inventory",()=>{
  const {reviewEvidence}=reviewModel();
  const run={state:"finished",id:"example",mode:"run",functions:0};
  assert.match(reviewEvidence({runs:[]}).gaps[0],/Capture/);
  assert.match(reviewEvidence({runs:[run]}).gaps[0],/Profile/);
  const profile={...run,id:"earlier",mode:"profile",functions:5,measured:2,coverage:false};
  assert.match(reviewEvidence({runs:[profile]}).coverage,/unknown/);
  const data=reviewEvidence({runs:[run,{...profile,coverage:true}]});
  assert.match(data.coverage,/2 of 5/);
  assert.match(data.gaps.join(" "),/3 unmeasured/);
  assert.match(data.gaps.join(" "),/earlier receipt/);
});
test("Review excludes private metadata by default and distinguishes matched adapter comparisons",()=>{
  const {reviewEvidence,reviewText}=reviewModel();
  const data=reviewEvidence({name:"private-name",project:{description:"private-description",builds:[{}],comparison:{a:{matched:true},b:{matched:false}}},
    runs:[{id:"r-check",mode:"profile",state:"finished",label:"private-label",coverage:true,functions:2,measured:2,peak:0,elapsed:0},{state:"invalid"}]});
  const prompt=reviewText(data);
  assert.equal(data.builds,1);
  assert.equal(data.matched,1);
  assert.doesNotMatch(prompt,/private-|supply a project adapter/);
  assert.match(prompt,/1 of 2 adapter comparisons/);
  assert.match(prompt,/0.0 MiB/);
  assert.match(prompt,/unreadable/);
  assert.match(prompt,/r-check/);
});

test("Review separates ended watches and states which Python produced function data",()=>{
  const {reviewEvidence,reviewText}=reviewModel();
  const watch={state:"finished",mode:"watch",id:"watched",observation:{ended:"duration_elapsed",targetExit:"unobserved"}};
  const legacy={state:"finished",mode:"watch",id:"older-watch"};
  const profile={state:"finished",mode:"profile",id:"profiled",functions:2,measured:1,coverage:true,
    runtime:{version:"3.12.13",selection:"explicit",virtualEnvironment:true,path:"private-interpreter"}};
  const onlyWatch=reviewEvidence({runs:[watch]});
  assert.equal(onlyWatch.done,0);
  assert.equal(onlyWatch.watches,1);
  assert.match(onlyWatch.watchStatus,/time limit reached.*target exit unobserved/);
  assert.match(reviewEvidence({runs:[legacy]}).watchStatus,/stop reason unavailable.*target exit unobserved/);
  const mixed=reviewEvidence({runs:[watch,profile,legacy]});
  assert.equal(mixed.done,1);
  const prompt=reviewText(mixed);
  assert.match(prompt,/Latest completed capture .*profiled/);
  assert.match(prompt,/Latest ended watch .*watched/);
  assert.match(prompt,/Python 3\.12\.13 .*selected interpreter .*virtual environment/);
  assert.doesNotMatch(prompt,/private-interpreter/);
});
