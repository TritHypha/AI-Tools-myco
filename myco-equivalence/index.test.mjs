import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareEquivalence as compare,preimage} from './index.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mark={id:'x',left:['0','-2'],right:['0','2'],keep:[0],
  actions:[{id:'y',map:[1,-2]},{id:'both',map:[-1,-2]}]};
const sample={id:'y',observed:['1',null],expectedIds:['a','b','c'],candidates:[
  {id:'a',values:['1','-1']},{id:'b',values:['1','1']},{id:'c',values:['0','0']}]};
test('signed permutations can overlap and projection hides a sign',()=>{
  const r=compare(mark);
  assert.deepEqual(r.matchingActions,['y','both']);
  assert.equal(r.difference.index,1);
  assert.ok(r.projectionHides&&!r.exact&&!r.quantizationHides);
  assert.ok(compare({...mark,right:mark.left}).exact);
});
test('binning uses floor including negatives and preserves long inputs',()=>{
  const bins=(a,b)=>compare({id:'z',left:[a],right:[b],step:'10'}).quantizationHides;
  assert.ok(bins('-10','-1')&&!bins('-1','0')&&!bins('9','10'));
  assert.ok(bins('10000000000000000001','10000000000000000002'));
});
test('reject invalid transformations, null coordinates and rounded JS numbers',()=>{
  for(const change of [{step:'0'},{left:[0,1]},{keep:[0,0]},{right:[null,'0']},
    {actions:[{id:'bad',map:[1,-1]}]},{step:'01'},{extra:1},{actions:null}])
    assert.throws(()=>compare({...mark,...change}));
});
test('preserve all inputs and expose missing or inconsistent readings',()=>{
  assert.deepEqual(preimage(sample).compatible,['a','b']);
  assert.equal(preimage({...sample,observed:[null,null]}).state,'unmeasured');
  assert.equal(preimage({...sample,observed:['1','0']}).state,'inconsistent');
  assert.equal(preimage({...sample,observed:[null,'1']}).state,'unique');
  assert.deepEqual(preimage({...sample,candidates:sample.candidates.toReversed()}),preimage(sample));
});
test('exhaust a grid against direct row selection',()=>{
  for(const a of [null,'-1','0','1','2'])for(const b of [null,'-1','0','1','2']){
    const pred=sample.candidates.filter(c=>(a===null||a===c.values[0])&&(b===null||b===c.values[1]));
    assert.deepEqual(preimage({...sample,observed:[a,b]}).compatible,pred.map(c=>c.id));
  }
});
test('missing cases, duplicate IDs, extras and wrong vector lengths fail',()=>{
  for(const patch of [{expectedIds:['a','c']},{expectedIds:['a','b','b']},{expectedIds:['a','b','x']},
     {candidates:[sample.candidates[0],...sample.candidates.slice(0,2)]},{observed:['1']}])
    assert.throws(()=>preimage({...sample,...patch}));
});
test('CLI preserves last complete evidence when the next plan fails',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-equivalence-'));
  try{
    fs.mkdirSync(path.join(root,'.myco-records'));
    for(const [k,r] of [['equivalence',mark],['preimage',sample]]){
      const cli=fileURLToPath(new URL('./'+k+'-cli.mjs',import.meta.url));
      const cfg=path.join(root,'.myco-records',k+'.json');
      const last=path.join(root,'.myco-hub',k,'latest.json');
      const run=records=>{
        fs.writeFileSync(cfg,JSON.stringify({schema:1,records}));
        return spawnSync(process.execPath,[cli,root,'--json'],{encoding:'utf8'});
      };
      const ok=run([r]);
      assert.equal(ok.status,0,ok.stderr);
      const bytes=fs.readFileSync(last);
      assert.deepEqual(JSON.parse(ok.stdout),JSON.parse(bytes));
      assert.equal(run([r,r]).status,2);
      assert.deepEqual(bytes,fs.readFileSync(last));
    }
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
