import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {init} from '../hub.mjs';
import {serve} from '../server.mjs';
import {hash} from '../core.mjs';
import {equations} from '../equation-reports.mjs';
import {mathDrift} from '../../myco-math/drift.mjs';
import {saveReview} from '../private-reports.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'myco-eq-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  init(dir);
  const write=(file,data)=>fs.writeFileSync(join(dir,file),JSON.stringify(data));
  return {dir,write};
}

test('equation panel flags hidden drift, rejects foreign requests and keeps the normal report separate',async t=>{
  const {dir,write}=fixture(t);
  const model={id:'private-orientation',steps:[{name:'signed',op:'product',args:['2','1'],expected:'2'},
    {name:'squared',op:'power',args:['$signed','2'],expected:'4'}]};
  write('base.json',model);
  const sha256=hash(JSON.stringify(model));
  model.steps[0].args[0]='-2';
  write('current.json',model);
  write('.myco-records/math-drift.json',{schema:1,baseline:'base.json',current:'current.json',sha256});
  mathDrift(dir);
  const cache=join(dir,'.myco-hub/math-drift/latest.json'),original=fs.readFileSync(cache);
  const server=await serve(dir,0);
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(base+'/equations',{headers:{Origin:'https://example.org'}})).status,403);
  assert.equal((await fetch(base+'/equations',{method:'POST'})).status,403);
  assert.doesNotMatch(await (await fetch(base+'/report')).text(),/private-orientation/);
  const rows=await (await fetch(base+'/equations')).json();
  assert.equal(rows[0].state,'drift');
  assert.match(rows[0].text,/Changes with unchanged final value: 1/);
  assert.match(rows[0].items[0],/hidden at final/);
  assert.deepEqual(rows.slice(1).map(x=>x.state),['missing','missing','missing']);
  write('current.json',{});
  assert.deepEqual(equations(dir)[0],{kind:'math-drift',state:'outdated'});
  assert.deepEqual(fs.readFileSync(cache),original);
});

test('summaries avoid raw equation values and isolate broken or changed inputs',t=>{
  const {dir,write}=fixture(t);
  for(const [kind,result] of Object.entries({
    inverse:{exact:'123456789'},
    identifiability:{free:1},
    'mutation-stages':{tests:7,summary:{'hidden at final':1,'same arithmetic':1,rejected:2}}
  })){
    write('.myco-records/'+kind+'.json',{schema:1,records:[]});
    saveReview(dir,kind,()=>({kind,results:[result]}));
  }
  const records=equations(dir);
  assert.deepEqual(records.map(x=>x.state),['missing','complete','review','review']);
  assert.doesNotMatch(JSON.stringify(records),/123456789/);
  write('.myco-records/inverse.json',{});
  write('.myco-hub/identifiability/latest.json',{});
  assert.deepEqual(equations(dir).map(x=>x.state),['missing','outdated','unavailable','review']);
});
