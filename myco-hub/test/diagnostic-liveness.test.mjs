import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnostics} from '../diagnostics.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init,load} from '../hub.mjs';
import {workspace} from '../core.mjs';
import {serve} from '../server.mjs';

const receipt={schema:1,id:'task',mode:'watch',state:'finished',elapsed:3,functions:[],issues:[],archive:'binary-a',observation:{ended:'duration_elapsed'}};
const reference={id:'task',expected:{archive:'binary-a'},liveness:{asOf:10000,staleAfter:1000,checkpoint:9500,
  expected:{pid:12,start:'hostA:boot1:10'},observed:{pid:12,start:'hostA:boot1:10',state:'present',at:9900}}};
const run=r=>diagnostics(()=>receipt,r);
test('matched process and fresh checkpoint are scoped to supplied observation only',()=>{
 const result=run(reference);
 assert.deepEqual(result.liveness,{checkpoint:'fresh',checkpointAgeMs:500,process:'matched-present-at-observation',observationAgeMs:100});
 assert.equal(result.exitEvidence.status,'unobserved');
 assert.equal(result.review,false);
});
test('stale or future checkpoints remain review without inferring process exit',()=>{
 for(const [checkpoint,status] of [[8000,'stale'],[10001,'future']]){
  const ref=structuredClone(reference);ref.liveness.checkpoint=checkpoint;const result=run(ref);
  assert.equal(result.liveness.checkpoint,status);assert.equal(result.liveness.checkpointAgeMs,status==='stale'?2000:null);assert.equal(result.review,true);
  assert.equal(result.exitEvidence.status,'unobserved');
 }
});
test('same PID with changed start identity is not the same process',()=>{
 const ref=structuredClone(reference);ref.liveness.observed.start='hostA:boot2:10';
 const result=run(ref);assert.equal(result.liveness.process,'identity-mismatch');assert.equal(result.review,true);
});
test('missing observations and missing checkpoint remain unknown',()=>{
 const ref=structuredClone(reference);delete ref.liveness.checkpoint;delete ref.liveness.observed;
 const result=run(ref);assert.equal(result.liveness.process,'unknown');assert.equal(result.liveness.checkpoint,'unknown');assert.equal(result.review,true);
});
test('a missing process snapshot is not an exit record',()=>{
 const ref=structuredClone(reference);ref.liveness.observed={state:'missing',at:9900};
 const result=run(ref);assert.equal(result.liveness.process,'missing-at-observation');assert.equal(result.exitEvidence.status,'unobserved');assert.equal(result.review,true);
});
test('stale, malformed or future-dated process observations cannot establish current presence',()=>{
 for(const observed of [{state:'present',pid:12,start:'hostA:boot1:10',at:8000},{state:'present',pid:12,start:'hostA:boot1:10',at:10001},{state:'present',pid:12,at:9900}]){
  const ref=structuredClone(reference);ref.liveness.observed=observed;const result=run(ref);
  assert.notEqual(result.liveness.process,'matched-present-at-observation');assert.equal(result.review,true);
 }
});
test('legacy record has no synthetic current-state assertion',()=>{
 const result=run('task');assert.equal(Object.hasOwn(result,'liveness'),false);assert.equal(result.exitEvidence.status,'unobserved');
});

test('two isolated projects preserve liveness through the HTTP briefing',async t=>{
 const roots=['codec','routing'].map(s=>fs.mkdtempSync(path.join(os.tmpdir(),'hub-live-'+s+'-'))),servers=[];
 t.after(async()=>{await Promise.all(servers.map(s=>new Promise(resolve=>s.close(resolve))));for(const root of roots)fs.rmSync(root,{recursive:true,force:true});});
 for(let i=0;i<roots.length;i++){
  const root=roots[i],w=workspace(root);init(root);const ref=structuredClone(reference);
  if(i)ref.liveness.observed={state:'missing',at:9900};
  w.save('.myco-records','project.json',{schema:1,name:'project-'+i,records:[
   {id:'number',title:'number',tool:'numerics',actual:'1',expected:'1',tolerance:'0'},
   {id:'brief',title:'brief',tool:'context',objective:'review',include:['number'],runs:[ref],next:'verify'}]});
  w.save('.myco-diagnostics/runs','task.json',receipt);
  const server=await serve(root);servers.push(server);
  const report=await (await fetch('http://127.0.0.1:'+server.address().port+'/report')).json();
  const brief=report.rows.find(r=>r.id==='brief').result;
  assert.equal(brief.state,i?'review':'prepared');
  assert.equal(brief.observations[0].liveness.process,i?'missing-at-observation':'matched-present-at-observation');
  assert.deepEqual(load(root).byId('brief').observations[0].liveness,brief.observations[0].liveness);
 }
});

test('freshness boundary is inclusive; invalid clocks fail rather than guessing',()=>{
 const ref=structuredClone(reference);ref.liveness.checkpoint=9000;ref.liveness.observed.at=9000;
 assert.equal(run(ref).liveness.checkpoint,'fresh');assert.equal(run(ref).liveness.process,'matched-present-at-observation');
 ref.liveness.checkpoint=8999;assert.equal(run(ref).liveness.checkpoint,'stale');
 for(const bad of [0,-1,1.5,'1000']){const x=structuredClone(reference);x.liveness.staleAfter=bad;assert.throws(()=>run(x),/freshness interval/);}
});

test('optional successful-exit requirement distinguishes observation from worker completion',()=>{
 const wanted={...reference,requireSuccessfulExit:true};
 assert.equal(run(wanted).review,true,'watch cannot satisfy a worker exit');
 const completed={...receipt,mode:'run',exit:0};
 assert.equal(diagnostics(()=>completed,wanted).review,false);
 for(const bad of [{exit:7},{signal:'SIGTERM'},{exit:'0'},{}]){
  const result=diagnostics(()=>({...receipt,mode:'run',...bad}),wanted);
  assert.equal(result.review,true);
 }
 assert.throws(()=>run({...reference,requireSuccessfulExit:'true'}),/boolean/);
});

test('whitespace process identity cannot establish a match',()=>{
 const ref=structuredClone(reference);ref.liveness.expected.start='  ';ref.liveness.observed.start='  ';
 const result=run(ref);assert.equal(result.liveness.process,'unknown');assert.equal(result.review,true);
});
