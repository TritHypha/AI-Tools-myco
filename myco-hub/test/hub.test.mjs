import {measure} from '../../myco-lab/measure.mjs';
import {analyze} from '../../myco-lab/index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init,load,records,cache} from '../hub.mjs';
import {example} from '../example.mjs';
import {workspace,hash} from '../core.mjs';
import {serve} from '../server.mjs';

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-hub-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}
function edit(root,fn){
  const w=workspace(root),config=w.json(records+'/project.json');
  fn(config.records);
  w.save(records,'project.json',config);
}
test('paired runner clones inputs, alternates order and checks outputs',async ()=>{
  const calls=[],input=[2,1];
  const a=x=>{calls.push('A');return x.sort()};
  const b=x=>{calls.push('B');return x.reverse()};
  const valid=(_,v)=>v[0]===1;
  const data=await measure([{id:'sort',input}],a,b,valid);
  assert.deepEqual(input,[2,1]);
  assert.equal(calls.join(''),'ABBA');
  assert.ok(data.pairs.every(p=>p.valid&&p.sameOutput));
  assert.equal(analyze(await measure([{id:'bad',input}],a,x=>x,valid)).state,'invalid');
});
async function orderDependentReceipt(){
  let calls=0;
  const format=input=>({text:input.text,revision:Math.floor(calls++/2)});
  return measure([{id:'report',input:{text:'fixed'}}],format,format,
    (input,result)=>result.text===input.text);
}
test('paired runner rejects a different valid output after reversing order',async ()=>{
  const data=await orderDependentReceipt();
  assert.ok(data.pairs.every(p=>p.valid&&p.sameOutput));
  assert.deepEqual(analyze(data),{state:'invalid',case:'report',reason:'output changed between execution orders'});

  const stable=await measure([{id:'first',input:1},{id:'second',input:2}],x=>x,x=>x,()=>true);
  for(const pair of stable.pairs){
    pair.a=10;
    pair.b=9;
  }
  assert.equal(analyze(stable).checkedAcrossOrders,2);
  const legacy={...stable,pairs:stable.pairs.map(({sameOutputAcrossOrders,...p})=>p)};
  assert.equal(analyze(legacy).state,'measured');
  assert.equal(Object.hasOwn(analyze(legacy),'checkedAcrossOrders'),false);
  stable.pairs[1].sameOutputAcrossOrders='false';
  assert.throws(()=>analyze(stable),/Cross-order/);
  stable.pairs[1].sameOutputAcrossOrders=true;
  assert.equal(Object.hasOwn(analyze({...stable,pairs:[stable.pairs[1]]}),'checkedAcrossOrders'),false);
});
test('context references one explicit diagnostics receipt',t=>{
  const root=fixture(t);example(root);
  workspace(root).save('.myco-diagnostics/runs','local.json',{id:'local',schema:1,functions:[{calls:1},{calls:0}],coverage:true});
  edit(root,rows=>rows.find(r=>r.id==='brief').runs=['local']);
  assert.equal(load(root).byId('brief').observations[0].called,1);
  edit(root,rows=>rows.find(r=>r.id==='brief').runs=['../secret']);
  assert.throws(()=>load(root).byId('brief'),/Invalid run/);
});
test('synthetic measurement project exercises every module',t=>{
  const root=fixture(t),report=example(root);
  assert.deepEqual(report.rows.map(r=>r.result.state),['located','recorded','different','within tolerance','detected','measured','mapped','ranked','prepared','matched','matched']);
  for(const tool of report.tools) assert.equal(workspace(root).json(cache+'/'+tool.key+'/latest.json').rows.length,1);
  assert.deepEqual(load(root).byId('scope').tests,['format-test']);
  assert.throws(()=>load(root).pin('unit','first'),/EEXIST/);
  init(root);
  assert.deepEqual(load(root).report(),report);
});
test('a text edit reopens a decision and invalidates replay across cache rebuilds',t=>{
  const a=fixture(t),b=fixture(t);
  example(a);example(b);
  fs.writeFileSync(path.join(a,'reference.txt'),'Unit: metres');
  fs.rmSync(path.join(a,cache),{recursive:true});
  assert.equal(load(a).byId('choice').state,'review');
  assert.equal(load(a).byId('repeat').state,'changed');
  assert.equal(load(b).byId('repeat').state,'matched');
  assert.equal(fs.existsSync(path.join(a,cache)),false);
  load(a).report(true);
  assert.equal(workspace(a).json(cache+'/evidence/latest.json').rows[0].result.state,'stale');
});
test('second project uses exact decimals without measurement records',t=>{
  const root=fixture(t);init(root);
  edit(root,rows=>rows.push({id:'a',title:'Cost',tool:'numerics',actual:'9007199254740993.01',expected:'9007199254740993',tolerance:'0.0099'}));
  assert.deepEqual(load(root).byId('a'),{state:'outside tolerance',differenceUnits:'100',scale:4});
  edit(root,rows=>rows[0].tolerance='-0.01');
  assert.throws(()=>load(root).byId('a'),/Negative/);
});
test('reject path escapes, invalid modules, duplicates and reference cycles',t=>{
  const root=fixture(t);example(root);
  for(const p of ['../secret','/secret','c:\\a','..\\a','file:stream'])assert.throws(()=>workspace(root).read(p),/Unsafe/);
  edit(root,rows=>rows.find(r=>r.id==='brief').include=['brief']);
  assert.throws(()=>load(root).byId('brief'),/Circular/);
  edit(root,rows=>rows.push(rows[0]));
  assert.throws(()=>load(root),/Duplicate/);
  edit(root,rows=>{rows.pop();rows[0].tool='constructor'});
  assert.throws(()=>load(root),/unknown module/);
});
test('cache junctions cannot redirect writes',t=>{
  const root=fixture(t),other=fixture(t);
  fs.symlinkSync(other,path.join(root,cache),'junction');
  assert.throws(()=>init(root),/Links/);
  assert.deepEqual(fs.readdirSync(other),[]);
});
test('unknown data, reversals and surviving controls remain visible',t=>{
  const root=fixture(t);example(root);
  edit(root,rows=>{
    rows.find(r=>r.id==='wrong').trials[0].value='1.0000';
    rows.find(r=>r.id==='timing').pairs[1].b=12;
    rows.find(r=>r.id==='unit').file='absent';
  });
  const data=load(root);
  assert.equal(data.byId('timing').state,'inconclusive');
  assert.equal(data.byId('wrong').state,'review');
  assert.equal(data.report().rows[0].result.state,'error');
});
test('single-project local viewer rejects writes and unrelated origins',async t=>{
  const root=fixture(t);example(root);
  const server=await serve(root);
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  assert.match(await (await fetch(base)).text(),/Myco Hub/);
  assert.equal((await (await fetch(base+'/report')).json()).rows.length,11);
  const receipt=await orderDependentReceipt();
  edit(root,rows=>Object.assign(rows.find(r=>r.id==='timing'),receipt));
  const report=await (await fetch(base+'/report')).json();
  assert.equal(report.rows.find(r=>r.id==='timing').result.reason,'output changed between execution orders');
  assert.equal((await fetch(base+'/report',{method:'POST'})).status,403);
  assert.equal((await fetch(base+'/report',{headers:{Origin:'https://example.org'}})).status,403);
  assert.equal((await fetch(base+'/project.json')).status,404);
});

test('context withholds scoped coverage for another artifact or workload',t=>{
  const root=fixture(t);example(root);
  workspace(root).save('.myco-diagnostics/runs','scoped.json',{
    id:'scoped',schema:1,state:'finished',mode:'profile',archive:'old-build',workload:'small-input',
    functions:[{calls:1},{calls:0}],coverage:true});
  edit(root,rs=>rs.find(r=>r.id==='brief').runs=[{id:'scoped',expected:{archive:'new-build',workload:'large-input',mode:'profile'}}]);
  const result=load(root).byId('brief');
  assert.equal(result.state,'review');
  assert.equal(result.observations[0].identity.state,'mismatch');
  assert.equal(result.observations[0].called,1);
  assert.equal(result.observations[0].identity.checks.filter(c=>c.state==='mismatch').length,2);
});
test('second project detects unknown calibration data and failed captures',t=>{
  const root=fixture(t);init(root);
  workspace(root).save('.myco-diagnostics/runs','capture.json',{
    id:'capture',schema:1,state:'failed',mode:'run',functions:[],coverage:false});
  edit(root,rs=>rs.push({id:'brief',tool:'context',title:'Calibration inspection',objective:'Check sensor output',
    include:['limit'],next:'Collect matching input',runs:[{id:'capture',expected:{workload:'sensor-batch'}}]},
    {id:'limit',tool:'numerics',title:'Tolerance',actual:'0.101',expected:'0.1',tolerance:'0.001'}));
  const result=load(root).byId('brief');
  assert.equal(result.state,'review');assert.equal(result.observations[0].identity.state,'unknown');
  assert.equal(result.observations[0].completion,'failed');
});
test('matched scope survives cache deletion and legacy IDs remain explicitly unscoped',t=>{
  const root=fixture(t);example(root);
  const w=workspace(root);
  w.save('.myco-diagnostics/runs','match.json',{id:'match',schema:1,state:'finished',mode:'profile',
    archive:'build',workload:'input',coverage:true,functions:[{calls:2}]});
  edit(root,rs=>rs.find(r=>r.id==='brief').runs=[{id:'match',expected:{archive:'build',workload:'input',mode:'profile'},requireInventory:true}]);
  const before=load(root).byId('brief');assert.equal(before.state,'prepared');
  assert.equal(before.observations[0].identity.state,'matched');
  const pins=fs.readFileSync(w.local(records+'/pins/first.json'));
  fs.rmSync(w.local(cache),{recursive:true});
  assert.deepEqual(load(root).byId('brief'),before);
  assert.deepEqual(fs.readFileSync(w.local(records+'/pins/first.json')),pins);
  load(root).report(true);
  edit(root,rs=>rs.find(r=>r.id==='brief').runs=['match']);
  assert.equal(load(root).byId('brief').observations[0].identity.state,'unscoped');
});

test('receipt pins, required inventories and malformed expectations produce distinct evidence',t=>{
  const root=fixture(t);example(root);const w=workspace(root);
  const file='.myco-diagnostics/runs/pinned.json';
  w.save('.myco-diagnostics/runs','pinned.json',{id:'pinned',schema:1,state:'finished',mode:'profile',
    workload:'batch',archive:'build',coverage:false,functions:[]});
  const digest=hash(w.read(file));
  const use=ref=>edit(root,rs=>rs.find(r=>r.id==='brief').runs=[ref]);
  use({id:'pinned',expected:{sha256:digest}});
  assert.equal(load(root).byId('brief').state,'prepared');
  use({id:'pinned',expected:{sha256:digest},requireInventory:true});
  assert.equal(load(root).byId('brief').state,'review');
  use({id:'pinned',expected:{sha256:digest}});
  const altered=JSON.parse(w.read(file));altered.label='edited';w.save('.myco-diagnostics/runs','pinned.json',altered);
  assert.equal(load(root).byId('brief').observations[0].identity.state,'mismatch');
  for(const reference of [{id:'pinned',expected:{}},{id:'pinned',expected:{worklaod:'batch'}},
    {id:'pinned',expected:{sha256:'short'}},{id:'../pinned',expected:{archive:'build'}},
    {id:'pinned',expected:{archive:'build'},requireInventory:'true'}]){
    use(reference);assert.throws(()=>load(root).byId('brief'));
  }
  edit(root,rs=>rs.find(r=>r.id==='brief').runs=['pinned','pinned']);
  assert.throws(()=>load(root).byId('brief'),/Duplicate diagnostic/);
  use('pinned');altered.functions=[{calls:-1}];w.save('.myco-diagnostics/runs','pinned.json',altered);
  assert.throws(()=>load(root).byId('brief'),/call count/);
});
