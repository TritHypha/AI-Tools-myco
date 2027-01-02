import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {inventory,probe,watch} from './index.mjs';
import {observe} from '../myco-maths-domain-photonics/index.mjs';

test('all registered probes pass and an unknown tool cannot silently pass',()=>{
  const {names}=inventory();
  assert.ok(probe(names).every(r=>r.pass));
  assert.ok(probe([...names,'new-tool']).some(r=>!r.pass&&r.name==='new-tool'));
  assert.ok(probe([]).every(r=>!r.pass));
});
test('deliberate checker faults are detected',()=>{
  const {names}=inventory();
  for(const [name,bad] of Object.entries({
    robustness:{robustness:()=>({state:'protected'})},
    concentration:{concentration:()=>({peakRatio:'1'})},
    scaling:{scaling:()=>({state:'compatible',common:['6','6']})},
    compatibility:{assess:()=>({state:'ambiguous'})},
    simulation:{study:()=>({finalCentre:0,state:'within'})},
    theories:{evaluate:()=>({samples:401,results:[{failures:0},{failures:0}],state:'within'})},
    'quantum-correlations':{example:()=>({S:4,noSignalling:true})},
    'domain-photonics':{observe:c=>({...observe(c),sign:1})}
  })) assert.equal(probe(names,bad).find(r=>r.name===name).pass,false,name);
});
test('runtime and age guard, future timestamp and corruption',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'maths-watch-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const due=now=>watch(root,{ifDue:true,now}).reused;
  assert.equal(due(1000),false);
  assert.equal(due(2000),true);
  assert.equal(due(0),false);
  assert.equal(due(86400000),false);
  const dir=path.join(root,'.myco-hub/maths-watch');
  const file=path.join(dir,fs.readdirSync(dir).find(f=>f.endsWith('.json')));
  fs.writeFileSync(file,'{');
  assert.equal(due(86400010),false);
  const report=JSON.parse(fs.readFileSync(file));
  report.revision='changed';
  fs.writeFileSync(file,JSON.stringify(report));
  assert.equal(due(86400020),false);
});
test('domain rejects missing units of resolution and unnormalised photon tables',()=>{
  for(const c of [{kind:'analogue',amplitude:2},{kind:'analogue',amplitude:1e250,reference:1},
    {kind:'digital',value:0,step:0,gain:1,limit:1},{kind:'photon-number',probabilities:[1,1]}])
    assert.throws(()=>observe(c));
  assert.equal(observe({kind:'analogue',amplitude:2,reference:0}).sign,null);
  assert.equal(observe({kind:'photon-number',probabilities:[0,0,1]}).g2,.5);
});
