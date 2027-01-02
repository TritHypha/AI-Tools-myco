import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {observationMap,observationDrift} from './index.mjs';

function fixture(){
  const series=['early','late'].map((id,k)=>({id,cohort:'meter',channels:['direction','scale'],
    rows:['a','b','c','d'].map((id,i)=>({id,base:(k?['x','y','y','z']:['x','x','y','z'])[i],
      values:[String(i%2),String(i>>1)]}))}));
  return {schema:1,series};
}
test('base, single and paired scores, exact string identities',()=>{
  const data=fixture();
  assert.deepEqual(observationMap(data)[0].layouts.map(x=>x.unique),[2,4,4,2]);
  const s=data.series[0];
  s.rows.forEach(r=>r.base='same');
  assert.deepEqual(observationMap(data)[0].layouts.map(x=>x.unique),[0,0,4,0]);
  s.rows[0].values[0]='9007199254740992';
  s.rows[2].values[0]='9007199254740993';
  assert.equal(observationMap(data)[0].layouts[1].unique,2);
});
test('equal counts can hide a different partition',()=>{
  const input=fixture();
  const [r]=observationDrift(input);
  assert.deepEqual(r.gained,['a']);
  assert.deepEqual(r.lost,['c']);
  assert.deepEqual(r.split,{pairs:1,witness:['a','b']});
  assert.deepEqual(r.merged,{pairs:1,witness:['b','c']});
  const first=observationMap(input);
  input.series[0].rows.reverse();
  assert.deepEqual(observationMap(input),first);
});
test('reject missing IDs, duplicate rows, mismatched keys and numeric inputs',()=>{
  for(const change of [s=>s.rows.pop(),s=>s.rows[0].id='b',s=>s.rows[1].values=[1,2],s=>s.rows[1].base=null,s=>s.channels[0]='scale']){
    const f=fixture();
    change(f.series[0]);
    assert.throws(()=>observationDrift(f));
  }
});
test('consecutive within a cohort, including pair changes without singleton changes',()=>{
  const f=fixture();
  for(const s of f.series) s.rows.forEach((r,i)=>r.base=String(s.id==='early'?i%2:i>>1));
  f.series.splice(1,0,{...f.series[0],cohort:'other',id:'other'});
  const [r]=observationDrift(f);
  assert.equal(r.split.pairs,2);
  assert.equal(r.merged.pairs,2);
  assert.deepEqual(r.gained,[]);
});
test('CLI writes only project reports, rejects traversal and retains last good result',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myco-observations-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=path.join(dir,'project');
  fs.mkdirSync(root);
  for(const name of ['map','drift']){
    const run=input=>spawnSync(process.execPath,[fileURLToPath(new URL('./'+name+'.mjs',import.meta.url)),root,'--input',input,'--json'],{encoding:'utf8'});
    fs.writeFileSync(path.join(root,'rows.json'),JSON.stringify(fixture()));
    const ok=run('rows.json');
    assert.equal(ok.status,0,ok.stderr);
    const dest=path.join(root,'.myco-hub','observations',name+'.json');
    assert.equal(ok.stdout.trim(),fs.readFileSync(dest,'utf8').trim());
    assert.equal(run('../rows.json').status,1);
    fs.writeFileSync(path.join(root,'rows.json'),'{}');
    assert.equal(run('rows.json').status,1);
    assert.equal(ok.stdout.trim(),fs.readFileSync(dest,'utf8').trim());
  }
});
