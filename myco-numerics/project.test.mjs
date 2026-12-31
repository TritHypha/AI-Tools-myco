import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {precision,boundaries,cancellation} from './precision.mjs';
import {project,latest,inventory} from './project.mjs';
import {analyze} from './index.mjs';
import {stress} from './stress.mjs';
import {init} from '../myco-hub/hub.mjs';
import {serve} from '../myco-hub/server.mjs';
import {hash} from '../myco-hub/core.mjs';

function setup(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-numeric-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const put=(name,data)=>{
    const p=path.join(root,name);
    fs.mkdirSync(path.dirname(p),{recursive:true});
    fs.writeFileSync(p,typeof data==='string'?data:JSON.stringify(data));
  };
  return {root,put};
}
const probe=(actual,expected=actual,tolerance='0')=>precision({actual,expected,tolerance});
const row={id:'secret-case',actual:'1',expected:'1',tolerance:'0'};
test('direct decimal rounding distinguishes ties, double rounding, underflow and overflow',()=>{
  assert.equal(probe('16777217','16777216').binary32.within,true);
  assert.equal(probe('16777219','16777220').binary32.within,true);
  assert.equal(probe('16777217.00000000000000001','16777218').binary32.within,true);
  assert.equal(probe('-9007199254740993','-9007199254740992').binary64.within,true);
  assert.equal(probe('0.5').binary32.state,'exact');
  assert.equal(probe('0.1').binary64.loss,true);
  assert.equal(probe('0.1','0.1','0.0000000001').binary64.loss,false);
  assert.equal(probe('0.1','0.1','0.0000000001').binary32.loss,true);
  assert.equal(probe('0.'+'0'.repeat(350)+'1').binary64.state,'underflow');
  assert.equal(probe('1'+'0'.repeat(320)).binary64.state,'overflow');
  assert.equal(probe('0.'+String(5n**149n).padStart(149,'0')).binary32.state,'exact');
});
test('inclusive boundary neighbours stay exact across both signs',()=>{
  for(const expected of ['-12','0.00001','987654321987654321.25']){
    const a=boundaries({expected,tolerance:'0.001'});
    assert.deepEqual(a.map(x=>x.got),[false,true,true,true,true,false]);
    assert.deepEqual(boundaries({expected,tolerance:'0'}).map(x=>x.got),[false,true,false]);
  }
});
test('a passing total does not imply cancellation without matching arithmetic',()=>{
  const c={...row,componentChecks:{a:{expected:'1',tolerance:'0'},b:{expected:'1',tolerance:'0'}},componentValues:{a:'0.5',b:'2'}};
  assert.deepEqual(cancellation(c,analyze(c)).matches,['product']);
  c.componentValues.b='4';
  assert.deepEqual(cancellation(c,analyze(c)).matches,[]);
  c.componentValues.b='1.5';c.actual=c.expected='2';
  assert.deepEqual(cancellation(c,analyze(c)).matches,['sum']);
});
test('discover nested suites and mutations without executing project code or following links',t=>{
  const {root,put}=setup(t);
  put('demo/.myco-records/project.json',{schema:1,records:[{...row,tool:'numerics'},
    {tool:'mutation',target:row.id,id:'control',trials:[{field:'actual',value:'0',expected:'outside tolerance'}]}]});
  put('sample.stress.json',{checks:[row]});
  put('node_modules/broken.stress.json','invalid');
  fs.symlinkSync(root,path.join(root,'loop'),'junction');
  assert.equal(inventory(root).suites.length,1);
  assert.equal(latest(root).state,'missing');
  const r=project(root);
  assert.equal(r.state,'matched');assert.equal(r.totals.decimal,3);
  assert.equal(r.totals.decimalFailed,1);
  assert.equal(latest(root).toolChanged,false);
  put('bad.stress.json','{}');
  assert.equal(project(root).state,'incomplete');
});
test('pinned vector reports retain full evidence and detect altered inputs',t=>{
  const {root,put}=setup(t);
  const suite={cases:[{id:'v',a:[16777216,1,-16777216],tolerance:'0',plans:[{id:'a',tree:3}]}]};
  const expected=stress(suite,{includeInputs:true});
  put('suite.json',suite);put('baseline.json',expected);
  put('.myco-records/numerics.json',{suites:[{file:'suite.json',baseline:'baseline.json',sha256:hash(JSON.stringify(expected))}]});
  assert.equal(project(root).state,'matched');
  suite.cases[0].a[1]=2;put('suite.json',suite);
  assert.match(project(root).gaps[0].error,/different suite/);
  put('baseline.json','{}');
  assert.match(project(root).gaps[0].error,/SHA-256/);
});
test('checksum audit identifies drift, duplicate entries, missing and unsafe paths',t=>{
  const {root,put}=setup(t);
  put('a.stress.json',{checks:[row]});put('notes','hi\n');
  const h=hash('hi\r\n');
  put('SHA256SUMS',[h+'  notes',h+'  missing',h+'  ../outside',h+'  notes'].join('\n'));
  const r=project(root);
  assert.equal(r.state,'integrity review');
  assert.deepEqual(r.manifests.issues.map(x=>x.state),['text encoding variation','missing','unsafe or unreadable','duplicate']);
  assert.equal(fs.readFileSync(path.join(root,'notes'),'utf8'),'hi\n');
});
test('CLI exit codes and Hub privacy, no execution on refresh',async t=>{
  const {root,put}=setup(t);
  init(root);
  const cli=fileURLToPath(new URL('project-cli.mjs',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,root,...args],{encoding:'utf8'}).status;
  put('private.stress.json',{checks:[row]});
  assert.equal(run('--discover'),0);assert.equal(latest(root).state,'missing');
  assert.equal(run(),0);
  put('private.stress.json',{checks:[{...row,actual:'2'}]});
  const server=await serve(root);t.after(()=>server.close());
  const get=(q,opts)=>fetch('http://127.0.0.1:'+server.address().port+q,opts);
  assert.equal((await (await get('/numerics')).json()).state,'matched');
  assert.equal((await get('/numerics',{method:'POST'})).status,403);
  assert.equal((await get('/numerics',{headers:{origin:'https://example.org'}})).status,403);
  assert.ok(!(await (await get('/report')).text()).includes('private.stress'));
  assert.equal(run(),1);assert.equal(latest(root).totals.unexpected,1);
  put('private.stress.json','invalid');
  assert.equal(run(),2);
});
