import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {planMeasurements as plan} from './measurement-plan.mjs';
import {equations} from '../myco-hub/equation-reports.mjs';

function example(){
  return {id:'machine',channels:[
    {id:'display',source:'sensor',cost:1},{id:'scaled',source:'sensor',cost:1},
    {id:'aux',source:'separate',cost:2},{id:'lab',source:'lab',cost:5}],
    hypotheses:[{id:'a',values:['0','0','0','0']},{id:'b',values:['1','2','1','1']}]};
}
test('shared derivations count once, costs and tied designs are exact',()=>{
  const p=example();
  const r=plan({...p,faults:1,observed:['0','0','1','1']});
  assert.equal(r.guaranteed,1);
  assert.deepEqual(r.minimum,{cost:8,size:3,choices:2,examples:[['display','aux','lab'],['scaled','aux','lab']]});
  assert.deepEqual(r.observation.compatible,['b']);
  assert.deepEqual(r.observation.conflicts.find(x=>x.id==='b').sources,['sensor']);
  const missing=plan({...p,faults:1,observed:['0','0','1',null]});
  assert.deepEqual(missing.observation.compatible,['a','b']);
  assert.equal(missing.observation.state,'ambiguous');
  p.channels[3].source='separate';
  const shared=plan({...p,faults:1});
  assert.equal(shared.guaranteed,0);
  assert.equal(shared.minimum,null);
  assert.equal(shared.unresolved,1);
});
test('unknown values and touching intervals never separate, absent input is explicit',()=>{
  const p=example();
  p.hypotheses[0].values=[['-4','1'],null,null,null];
  assert.equal(plan(p).unresolved,1);
  assert.equal(plan(p).observation,null);
  assert.equal(plan({...p,observed:[null,null,null,null]}).observation.state,'unmeasured');
  assert.deepEqual(plan({...p,observed:['1','2','1','1']}).observation.compatible,['a','b']);
  assert.equal(plan({...p,observed:['3',null,null,null]}).observation.state,'inconsistent');
});
test('large signed integers, thin intervals and incomplete coverage',()=>{
  const p=example();
  p.hypotheses[0].values=['9007199254740992',null,['-0.000002','-0.000001'],null];
  p.hypotheses[1].values=['9007199254740993',null,'0',null];
  p.hypotheses.push({id:'c',values:[null,null,null,null]});
  const r=plan(p);
  assert.equal(r.guaranteed,1);
  assert.equal(r.unresolved,2);
  assert.equal(r.separatesAll,false);
  assert.deepEqual(r.minimum.examples,[['display']]);
  assert.equal(r.single[2].distinguished,1);
});
test('compare every subset to an independent exhaustive binary fault experiment',()=>{
  const channels=['a','a','b','c','d'].map((source,i)=>({id:'m'+i,source,cost:[4,1,2,1,2][i]}));
  const inputs=['00000','11111','01110','00101','11011'];
  const hypotheses=inputs.map((s,i)=>({id:'r'+i,values:[...s]}));
  const words=Array.from({length:32},(_,i)=>i.toString(2).padStart(5,'0'));
  for(const faults of [0,1]){
    const allowed=(s,t,select)=>new Set(channels.filter((_,i)=>select[i]==='1'&&s[i]!==t[i]).map(c=>c.source)).size<=faults;
    const trials=words.map(select=>{
      const chosen=channels.filter((_,i)=>select[i]==='1');
      const compatible=words.map(t=>inputs.map(s=>allowed(s,t,select)));
      let distinguished=0;
      for(let i=0;i<inputs.length;i++)for(let j=0;j<i;j++)if(!compatible.some(x=>x[i]&&x[j]))distinguished++;
      return {distinguished,size:chosen.length,cost:chosen.reduce((v,c)=>v+c.cost,0)};
    });
    const max=trials.at(-1).distinguished;
    const best=trials.filter(t=>t.distinguished===max).sort((a,b)=>a.cost-b.cost||a.size-b.size);
    const r=plan({id:'exhaustive',channels,hypotheses,faults});
    assert.equal(r.guaranteed,max);
    assert.equal(r.minimum.cost,best[0].cost);
    assert.equal(r.minimum.size,best[0].size);
    assert.equal(r.minimum.choices,best.filter(b=>b.cost===best[0].cost&&b.size===best[0].size).length);
    for(const t of words){
      const result=plan({id:'received',channels,hypotheses,faults,observed:[...t]});
      assert.deepEqual(result.observation.compatible,hypotheses.filter((_,i)=>allowed(inputs[i],t,'11111')).map(x=>x.id));
    }
  }
});
test('reject invalid costs, repeated names, invalid inputs and false precision',()=>{
  for(const change of [p=>p.faults=-1,p=>p.channels[0].cost=0,p=>p.channels[0].source=' ',
    p=>p.channels[1].id=p.channels[0].id,p=>p.hypotheses[0].values[2]=1,
    p=>p.hypotheses[0].values[0]=['1','-1'],p=>p.hypotheses[1].id='a',
    p=>p.observed=['1'],p=>p.extra=true,p=>p.channels[0].cost=Number.MAX_SAFE_INTEGER]){
    const p=example(); change(p); assert.throws(()=>plan(p));
  }
});
test('CLI stores only a project-local report and preserves it on failure',t=>{
  const root=mkdtempSync(join(tmpdir(),'myco-measurement-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'.myco-records'));
  const file=join(root,'.myco-records','measurement-plan.json');
  const report=join(root,'.myco-hub','measurement-plan','latest.json');
  const cli=fileURLToPath(new URL('measurement-cli.mjs',import.meta.url));
  const run=()=>spawnSync(process.execPath,[cli,root,'--json'],{encoding:'utf8',timeout:15000});
  writeFileSync(file,JSON.stringify({schema:1,records:[example()]}));
  const ok=run();
  assert.equal(ok.status,0,ok.stderr);
  const before=readFileSync(report,'utf8');
  assert.deepEqual(JSON.parse(ok.stdout),JSON.parse(before));
  assert.equal(JSON.parse(before).inputs.length,1);
  assert.equal(equations(root).find(x=>x.kind==='measurement-plan').state,'complete');
  writeFileSync(file,JSON.stringify({schema:1,records:[example(),example()]}));
  assert.equal(run().status,2);
  assert.equal(readFileSync(report,'utf8'),before);
  assert.equal(equations(root).find(x=>x.kind==='measurement-plan').state,'outdated');
  writeFileSync(file,JSON.stringify({schema:1,records:[{...example(),observed:[null,null,null,null]}]}));
  assert.equal(run().status,0);
  assert.equal(equations(root).find(x=>x.kind==='measurement-plan').state,'review');
});
