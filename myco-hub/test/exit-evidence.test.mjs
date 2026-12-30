import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnostics} from '../diagnostics.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init,load} from '../hub.mjs';
import {workspace} from '../core.mjs';
import {serve} from '../server.mjs';

function brief(data) {
  return diagnostics(()=>data,data.id);
}
test('requested resource coverage needs real memory and a CPU interval even after a clean exit',()=>{
  const ref={id:'job',expected:{mode:'run'},requireSuccessfulExit:true,requireResources:true};
  const run=samples=>diagnostics(()=>({schema:1,id:'job',mode:'run',state:'finished',exit:0,functions:[],samples}),ref);
  const first={elapsed:0,cpu_s:0,memory_mib:10}, last={elapsed:1,cpu_s:0.1,memory_mib:11};
  for(const samples of [[],[first],[first,first],[last,first],[first,{...last,cpu_s:-1}],[{...first,memory_mib:null},{...last,memory_mib:null}]]){
    assert.equal(run(samples).review,true);
  }
  assert.equal(run([first,last]).review,false);
  assert.equal(run([first,last]).resources.peakMiB,11);
  assert.throws(()=>diagnostics(()=>({schema:1,id:'job',mode:'run',functions:[]}),{...ref,requireResources:'yes'}));
});
test('attached observations do not imply the target exited',()=>{
  const row=brief({schema:1,id:'watch',mode:'watch',state:'finished',elapsed:2,
    functions:[],issues:[],observation:{ended:'duration_elapsed',targetExit:'unobserved'}});
  assert.deepEqual(row.exitEvidence,{status:'unobserved',reason:'duration_elapsed'});
  assert.ok(row.warnings.some(s=>s.includes('exit')));
  const old=brief({schema:1,id:'old',mode:'watch',state:'finished',functions:[]});
  assert.deepEqual(old.exitEvidence,{status:'unobserved',reason:'unknown'});
  assert.equal(old.issueCount,null);
});
test('spawned worker failures remain visible in a second project',()=>{
  const row=brief({schema:1,id:'job',mode:'run',state:'failed',elapsed:4,
    exit:7,functions:[],issues:[{type:'worker failure'}]});
  assert.deepEqual(row.exitEvidence,{status:'exited',code:7});
  assert.equal(row.issueCount,1);
  assert.equal(row.review,true);
});
test('ambiguous profiler exit and malformed or untrusted values remain unknown',()=>{
  for(const data of [
    {mode:'profile',exit:2},
    {mode:'run',exit:'0'},
    {mode:'run',exit:-1},
    {mode:'stream',exit:0}
  ]){
    const row=brief({schema:1,id:'x',state:'finished',functions:[],...data});
    assert.equal(row.exitEvidence.status,'unobserved');
  }
  const signal=brief({schema:1,id:'signal',mode:'run',state:'failed',signal:'SIGTERM',exit:1,functions:[]});
  assert.deepEqual(signal.exitEvidence,{status:'signaled',signal:'SIGTERM'});
  const invalid=brief({schema:1,id:'bad',mode:'run',state:'failed',signal:'private payload',exit:0,functions:[]});
  assert.equal(invalid.exitEvidence.status,'unobserved');
});
test('browser report preserves exit evidence and isolates two projects',async t=>{
  const roots=['codec','routing'].map(name=>fs.mkdtempSync(path.join(os.tmpdir(),'hub-'+name+'-')));
  const servers=[];
  t.after(async ()=>{
    await Promise.all(servers.map(s=>new Promise(resolve=>s.close(resolve))));
    for(const root of roots)fs.rmSync(root,{recursive:true,force:true});
  });
  for(let i=0;i<roots.length;i++){
    const root=roots[i],w=workspace(root);
    init(root);
    w.save('.myco-records','project.json',{schema:1,name:'project-'+i,records:[
      {id:'num',title:'check',tool:'numerics',actual:'1',expected:'1',tolerance:'0'},
      {id:'brief',title:'summary',tool:'context',objective:'review',include:['num'],runs:['trace'],next:'verify'}
    ]});
    w.save('.myco-diagnostics/runs','trace.json',i===0
      ? {id:'trace',schema:1,mode:'watch',state:'finished',functions:[],issues:[],observation:{ended:'target_unavailable'}}
      : {id:'trace',schema:1,mode:'run',state:'failed',exit:7,functions:[],issues:[{}]});
    const server=await serve(root);servers.push(server);
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/report');
    assert.equal(response.status,200);
    const data=await response.json();
    const observation=data.rows.find(r=>r.id==='brief').result.observations[0];
    assert.equal(data.name,'project-'+i);
    assert.deepEqual(observation.exitEvidence,i===0
      ? {status:'unobserved',reason:'target_unavailable'}
      : {status:'exited',code:7});
    assert.equal(observation.issueCount,i);
    assert.deepEqual(load(root).byId('brief').observations[0].exitEvidence,observation.exitEvidence);
  }
});
