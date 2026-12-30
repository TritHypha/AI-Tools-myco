import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {cache,sha,python} from '../src/core.mjs';
import {experiment,prepare,summary} from '../src/experiment.mjs';
import {feature} from '../src/features.mjs';
import {serve} from '../src/report.mjs';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-experiment-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'input.json'),'[3,1,2]');
  fs.writeFileSync(path.join(root,'worker.mjs'),`import fs from 'node:fs';
const x=JSON.parse(fs.readFileSync(process.argv[2]));
console.log(JSON.stringify({answer:x.toSorted(),work:x.length}));`);
  fs.writeFileSync(path.join(root,'verify.mjs'),`import fs from 'node:fs';
const a=JSON.parse(fs.readFileSync(process.argv[2]));
const b=JSON.parse(fs.readFileSync(process.argv[3]));
console.log(JSON.stringify({valid:JSON.stringify(b.answer)===JSON.stringify(a.toSorted()),value:b.answer.length,signature:JSON.stringify(b.answer),work:a.length}));`);
  const job=file=>({command:[process.execPath,file],files:{[file]:sha(fs.readFileSync(path.join(root,file)))}});
  return {store:cache(root),plan:{schema:1,label:'Sort',family:'sorting',basis:'fixed-work',direction:'minimise',
    timeoutMs:2000,repetitions:2,variants:{baseline:job('worker.mjs'),candidate:job('worker.mjs')},
    verifier:job('verify.mjs'),cases:[{id:'one',input:'input.json',sha256:sha('[3,1,2]')}]}};
}

test('serial comparison runs balanced order and a baseline copy, independently checked',async t=>{
  const {store,plan}=fixture(t);
  const run=await experiment(store,plan);
  assert.equal(run.state,'finished');
  assert.equal(run.experiment.rows.length,8);
  assert.deepEqual(run.experiment.rows.map(x=>x.variant),['baseline','candidate','control','baseline','control','candidate','baseline','control']);
  assert.equal(run.experiment.summary.eligible,true);
  assert.equal(run.experiment.summary.families[0].objectiveDifference,0);
  assert.equal(run.experiment.summary.controlPairs,2);
  assert.ok(fs.existsSync(path.join(store.runs,run.id+'.json')));
});
test('plan-only preparation executes nothing and catches stale input and source',t=>{
  const {store,plan}=fixture(t);
  assert.equal(prepare(store,plan).schedule.length,8);
  fs.writeFileSync(path.join(store.root,'input.json'),'[]');
  assert.throws(()=>prepare(store,plan),/input/i);
  fs.writeFileSync(path.join(store.root,'input.json'),'[3,1,2]');
  fs.appendFileSync(path.join(store.root,'worker.mjs'),'\n// edit');
  assert.throws(()=>prepare(store,plan),/source/i);
});
test('failed worker cannot borrow a valid answer from a previous row',async t=>{
  const {store,plan}=fixture(t);
  fs.writeFileSync(path.join(store.root,'bad.mjs'),"console.log('{}');process.exitCode=7");
  plan.variants.candidate={command:[process.execPath,'bad.mjs'],files:{'bad.mjs':sha(fs.readFileSync(path.join(store.root,'bad.mjs')))}};
  const run=await experiment(store,plan);
  assert.equal(run.state,'failed');
  assert.equal(run.experiment.rows.length,2);
  assert.equal(run.experiment.summary.eligible,false);
  assert.equal(run.experiment.rows[1].exit,7);
});
test('timeout preserves an incomplete receipt and stops remaining work',async t=>{
  const {store,plan}=fixture(t);
  fs.writeFileSync(path.join(store.root,'loop.mjs'),'setInterval(()=>{},50)');
  plan.variants.baseline={command:[process.execPath,'loop.mjs'],files:{'loop.mjs':sha(fs.readFileSync(path.join(store.root,'loop.mjs')))}};
  plan.timeoutMs=150;
  const run=await experiment(store,plan);
  assert.equal(run.state,'failed');
  assert.equal(run.experiment.rows[0].timedOut,true);
  assert.equal(run.experiment.rows.length,1);
});
test('summary withholds inference for changed identities, lost repetitions and unequal work',async t=>{
  const {store,plan}=fixture(t);const run=await experiment(store,plan);
  for(const edit of [r=>r.pop(),r=>r[1]={...r[0]},r=>r[1].input='other',r=>r[1].work=10,r=>r[1].valid=false]) {
    const rows=structuredClone(run.experiment.rows);edit(rows);
    assert.equal(summary(run.experiment.prepared,rows).eligible,false);
  }
});
test('worker claims cannot replace independent verification',async t=>{
  const {store,plan}=fixture(t);
  fs.writeFileSync(path.join(store.root,'wrong.mjs'),'console.log(JSON.stringify({answer:[9],valid:true,work:3}))');
  plan.variants.candidate={command:[process.execPath,'wrong.mjs'],files:{'wrong.mjs':sha(fs.readFileSync(path.join(store.root,'wrong.mjs')))}};
  const run=await experiment(store,plan);
  assert.equal(run.state,'failed');assert.equal(run.experiment.rows[1].valid,false);
  const correctRows=structuredClone(run.experiment.rows);
  assert.equal(summary(run.experiment.prepared,correctRows).eligible,false);
});
test('fixed-budget quality is directional; a missing feature trace still withholds attribution',async t=>{
  const {store,plan}=fixture(t);
  const run=await experiment(store,plan);
  const rows=structuredClone(run.experiment.rows);
  for(const row of rows)if(row.variant==='candidate')row.value=2;
  const p=structuredClone(run.experiment.prepared);p.plan.basis='fixed-budget';
  assert.equal(summary(p,rows).eligible,true);assert.equal(summary(p,rows).cases[0].objectiveDifference,1);
  p.plan.direction='maximise';assert.equal(summary(p,rows).cases[0].objectiveDifference,-1);
  p.plan.feature={path:'cache'};p.plan.cases[0].expect='use';
  assert.equal(summary(p,rows).eligible,false);
});
test('feature observer preserves skipped and rejected attempts and unfinished exceptions',async()=>{
  const skip=feature('cache',false,'different version');assert.equal(skip.finish(false).entered,false);
  const candidate=feature('cache',true);assert.equal(await candidate.run(()=>7),7);
  assert.equal(candidate.finish(false).completed,true);assert.equal(candidate.row.used,false);
  const fail=feature('cache',true);await assert.rejects(()=>fail.run(()=>{throw Error('worker');}));
  assert.equal(fail.row.entered,true);assert.equal(fail.row.completed,false);assert.equal(fail.row.traceComplete,false);
  assert.throws(()=>fail.finish(true));
});
test('Python feature context preserves failure and distinguishes eligibility from completion',()=>{
  const program=`import sys,importlib.util
spec=importlib.util.spec_from_file_location('probe',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
a=m.Feature('batch',False,'threshold');assert a.finish(False)['entered'] is False
b=m.Feature('batch',True)
with b.run(): pass
assert b.finish(False)['completed'] is True
c=m.Feature('batch',True)
try:
 with c.run(): raise RuntimeError('expected')
except RuntimeError: pass
assert c.row['entered'] and not c.row['completed'] and not c.row['traceComplete']
`;
  const result=spawnSync(python(),['-I','-B','-c',program,fileURLToPath(new URL('../src/feature_probe.py',import.meta.url))],{encoding:'utf8',timeout:8000});
  assert.equal(result.status,0,result.stderr);
});
test('hard cutoff terminates an inherited-output descendant as well as its parent',async t=>{
  const {store,plan}=fixture(t);
  fs.writeFileSync(path.join(store.root,'parent.mjs'),`import {spawn} from 'node:child_process';import fs from 'node:fs';
const child=spawn(process.execPath,['-e','setInterval(()=>{},100)'],{stdio:'inherit'});
fs.writeFileSync('child.pid',String(child.pid));setInterval(()=>{},100);`);
  plan.timeoutMs=800;
  plan.variants.baseline={command:[process.execPath,'parent.mjs'],files:{'parent.mjs':sha(fs.readFileSync(path.join(store.root,'parent.mjs')))}};
  const run=await experiment(store,plan);
  assert.equal(run.state,'failed');assert.equal(run.experiment.rows[0].timedOut,true);
  const pid=Number(fs.readFileSync(path.join(store.root,'child.pid'),'utf8'));
  assert.throws(()=>process.kill(pid,0));
});
test('runnable example has normal negative and boundary cases; HTTP keeps observations read only',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-example-parent-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const project=path.join(root,'example');
  const setup=spawnSync(process.execPath,[fileURLToPath(new URL('../examples/experiment/create.mjs',import.meta.url)),project],{encoding:'utf8'});
  assert.equal(setup.status,0,setup.stderr);
  const store=cache(project),plan=JSON.parse(fs.readFileSync(path.join(project,'plan.json'),'utf8'));
  const run=await experiment(store,plan);
  assert.equal(run.state,'finished',JSON.stringify(run.issues));
  const candidates=run.experiment.rows.filter(r=>r.variant==='candidate');
  assert.equal(candidates.length,6);
  assert.ok(candidates.every(r=>r.feature.cases[0].verdict==='verified'));
  const srv=serve(store,0);await once(srv,'listening');
  t.after(()=>new Promise(resolve=>srv.close(resolve)));
  const url='http://127.0.0.1:'+srv.address().port;
  const data=await (await fetch(url+'/experiments')).json();
  assert.equal(data.identity,sha(store.root));assert.equal(data.receipts[0].experiment.rows.length,24);
  const html=await (await fetch(url)).text();
  assert.match(html,/async function experimentView/);assert.match(html,/First gap or contradiction/);
  assert.equal((await fetch(url+'/experiments',{method:'POST'})).status,403);
});

test('fixed-input permits an objective change only with identical independently verified work and output',async t=>{
  const {store,plan}=fixture(t);
  const writeWorker=(name,cost)=>fs.writeFileSync(path.join(store.root,name),`import fs from 'node:fs';const x=JSON.parse(fs.readFileSync(process.argv[2]));console.log(JSON.stringify({answer:x.toSorted(),work:x.length,claimedCost:0,payload:'x'.repeat(${cost})}));`);
  writeWorker('baseline-cost.mjs',90);writeWorker('candidate-cost.mjs',80);
  fs.writeFileSync(path.join(store.root,'verify-cost.mjs'),`import fs from 'node:fs';const a=JSON.parse(fs.readFileSync(process.argv[2]));const b=JSON.parse(fs.readFileSync(process.argv[3]));console.log(JSON.stringify({valid:JSON.stringify(b.answer)===JSON.stringify(a.toSorted()),value:Buffer.byteLength(b.payload),signature:JSON.stringify(b.answer),work:a.length}));`);
  const job=file=>({command:[process.execPath,file],files:{[file]:sha(fs.readFileSync(path.join(store.root,file)))}});
  plan.variants={baseline:job('baseline-cost.mjs'),candidate:job('candidate-cost.mjs')};plan.verifier=job('verify-cost.mjs');plan.basis='fixed-input';
  const run=await experiment(store,plan);
  assert.equal(run.state,'finished',JSON.stringify(run.issues));
  assert.equal(run.experiment.summary.eligible,true);
  assert.equal(run.experiment.summary.cases[0].objectiveDifference,10);
  const original=run.experiment.rows;
  for(const field of ['work','signature']){
    const altered=structuredClone(original);altered.find(r=>r.variant==='candidate')[field]=field==='work'?99:'wrong';
    assert.equal(summary(run.experiment.prepared,altered).eligible,false,field);
  }
  const old=structuredClone(run.experiment.prepared);old.plan.basis='fixed-work';
  assert.equal(summary(old,original).eligible,false,'fixed-work equality is preserved');
});
