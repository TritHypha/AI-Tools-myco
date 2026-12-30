import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init,load} from '../hub.mjs';
import {hash,workspace} from '../core.mjs';
import {example} from '../example.mjs';
import {audit,appendReview,mutationTrial,compareRuns} from 'myco/review';
function temp(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'review-fixture-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return workspace(dir);
}
test('distinct editions, duplicate copies and conflicting reviewer revisions',t=>{
 const w=temp(t);example(w.root);
 const config=w.json('.myco-records/project.json');
 fs.copyFileSync(w.local('reference.txt'),w.local('copy'));
 config.records.push({...config.records[0],id:'mirror',file:'copy'});
 w.save('.myco-records','project.json',config);
 const report=audit(w.root);
 assert.deepEqual(report.reviews.sharedSources,[['unit','mirror']]);
 const {previous,identity}=report.reviews.rows[0];
 const req={previous,identity,decision:'support',reason:'fixture',reviewer:'demo'};
 const first=appendReview(w.root,'unit',req);
 assert.throws(()=>appendReview(w.root,'unit',req),/Reload/);
 const lock=w.local('.myco-records/reviews/unit/writer.lock');
 fs.writeFileSync(lock,'');
 assert.throws(()=>appendReview(w.root,'unit',{...req,previous:first.seal}),/EEXIST/);
 fs.unlinkSync(lock);
 appendReview(w.root,'unit',{...req,previous:first.seal,decision:'contradict'});
 assert.equal(audit(w.root).reviews.rows[0].state,'contradict');
 fs.rmSync(w.local('.myco-hub'),{recursive:true});
 assert.equal(audit(w.root).reviews.rows[0].events.length,2);
 const r=config.records[0];
 fs.writeFileSync(w.local(r.file),r.anchor+' edition');
 r.sha256=hash(w.read(r.file));w.save('.myco-records','project.json',config);
 assert.equal(audit(w.root).reviews.rows[0].state,'stale');
 fs.writeFileSync(w.local(r.file),r.anchor+' '+r.anchor);
 r.sha256=hash(w.read(r.file));w.save('.myco-records','project.json',config);
 const ambiguous=audit(w.root).reviews.rows[0];
 assert.equal(ambiguous.state,'unresolved');
 assert.throws(()=>appendReview(w.root,'unit',{...req,previous:ambiguous.previous,identity:ambiguous.identity}),/Resolve/);
 w.save('.myco-records/reviews/unit','00000001.json',{...first,reason:'altered'});
 assert.throws(()=>audit(w.root),/Damaged/);
});
test('project graph is augmented by observed dependencies, isolated from other projects',t=>{
 const w=temp(t),other=temp(t);init(w.root);example(other.root);
 const target='working__main';
 for(const f of ['a','copy','x'])fs.writeFileSync(w.local(f),f==='x'?'other':'source');
 w.save('.mycomap/targets/'+target,'index.json',{schemaVersion:6,token:target,status:'ok',plane:'X',worktree:w.root,
 files:[{path:'a',sha256:hash('source'),relations:{testedBy:[{target:'testA'}]}}]});
 const spec={schema:1,impact:[{target,changed:['a'],observed:[['dynamic','a']]}],copies:[['a','copy','x']]};
 w.save('.myco-records','checks.json',spec);
 const result=audit(w.root);
 assert.deepEqual(result.impact[0].tests,['testA','dynamic']);
 assert.deepEqual(result.impact[0].observedOnly,['dynamic']);
 assert.deepEqual(result.copies[0].map(x=>x.original),[null,'a',null]);
 assert.deepEqual(audit(other.root).impact,[]);
 fs.writeFileSync(w.local('a'),'changed');
 assert.deepEqual(audit(w.root).impact[0].changedBytes,['a']);
});
test('labelled briefing measures missed evidence without exporting source content',t=>{
 const w=temp(t);example(w.root);
 w.save('.myco-records','checks.json',{schema:1,briefings:[{record:'brief',expected:['unit','plan']}]});
 const result=audit(w.root).briefings[0];
 assert.deepEqual(result.missing,['plan']);assert.equal(result.precision,0.25);assert.equal(result.recall,0.5);
});
test('opposite order timings require four independent run receipts with clean exits',t=>{
 const w=temp(t);example(w.root);
 const config=w.json('.myco-records/project.json');
 const timing=config.records.find(r=>r.id==='timing');
 timing.casePlan=[{case:'sample',family:'demo'}];
 timing.pairs[1].sameOutputAcrossOrders=true;
 w.save('.myco-records','project.json',config);
 const hub=load(w.root),spec={a:'original',b:'candidate',record:'timing',runs:[]};
 function receipt(pair,side,exit=0){
  const id=pair.order+side;
  const file='.myco-diagnostics/runs/'+id+'.json';
  w.save('.myco-diagnostics/runs',id+'.json',{id,schema:1,mode:'run',state:'finished',exit,archive:spec[side],
    workload:pair.case,elapsed:pair[side]/1000,functions:[]});
  return {id,sha256:hash(w.read(file))};
 }
 for(const p of hub.source('timing').pairs)spec.runs.push({order:p.order,case:p.case,a:receipt(p,'a'),b:receipt(p,'b')});
 assert.equal(compareRuns(w,hub,spec).state,'consistent');
 timing.casePlan.push({case:'missing',family:'fast'});
 w.save('.myco-records','project.json',config);
 assert.equal(compareRuns(w,load(w.root),spec).state,'review');
 spec.runs[1].b=receipt(hub.source('timing').pairs[1],'b',1);
 assert.equal(compareRuns(w,hub,spec).state,'review');
 spec.runs[1].b=spec.runs[0].b;
 assert.throws(()=>compareRuns(w,hub,spec),/Reused/);
});
test('trusted disposable mutation with runtime match and clean replay',{skip:parseInt(process.versions.node)<24},t=>{
 const w=temp(t);init(w.root);
 const source='export default x=>x<=5;';
 fs.writeFileSync(w.local('limit.mjs'),source);
 const req={runtime:{node:process.version,platform:process.platform,arch:process.arch},sha256:hash(source),
   approve:'run trusted fixture',find:'<=',replace:'<',input:5,expected:true};
 const trial=()=>mutationTrial(w.root,'limit.mjs',req);
 assert.equal(trial().state,'detected');
 req.input=4;assert.equal(trial().state,'survived');
 req.replace='???';assert.equal(trial().state,'inconclusive');
 req.runtime.node='other';assert.throws(trial,/Runtime/);
 assert.equal(w.read('limit.mjs').toString(),source);
 assert.deepEqual(fs.readdirSync(w.local('.myco-hub/trials')),[]);
});
