import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {hash} from '../myco-hub/core.mjs';
import {compareMath,mathDrift} from './drift.mjs';

const sample={id:'panel',tool:'math',variables:{width:'2',height:'4',same:'2.0'},steps:[
  {name:'area',op:'product',args:['$width','$height'],expected:'8'},
  {name:'price',op:'product',args:['$area','1/2'],expected:'4'}
]};
function edit(fn){
  const c=structuredClone(sample);fn(c);return c;
}
const kinds=r=>new Set(r.records[0].changes.map(x=>x.kind));
test('compares single worksheets, arrays, project collections and unchanged controls',()=>{
  const current={...sample,title:'A new title',variables:{same:'2.0',height:'4',width:'2'}};
  const r=compareMath({records:[sample,{id:'aux',tool:'compare'}]},[current]);
  assert.equal(r.state,'matched');
  assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
  assert.equal(r.records[0].final,'4');
  const bad=edit(x=>x.steps[1].expected='9');
  const drift=compareMath(bad,bad);
  assert.equal(drift.state,'matched');
  assert.deepEqual(drift.records[0].failed,['price']);
  const {id,tool,...bare}=sample;
  assert.equal(compareMath(bare,bare).state,'matched');
  assert.throws(()=>compareMath([sample,sample],sample),/duplicate/);
  assert.throws(()=>compareMath({records:[]},sample),/no math/);
});

test('input, expected and computed changes cannot cancel against revised expectations',()=>{
  const changed=edit(x=>{x.variables.width='2.00000000000000000001';x.steps[1].expected='4.00000000000000000002';});
  const r=compareMath(sample,changed);
  assert.equal(r.state,'drift');
  assert.equal(r.summary.changed,1);
  assert.deepEqual(kinds(r),new Set(['input','expected','computed']));
  assert.equal(r.records[0].final,'200000000000000000001/50000000000000000000');
  assert.deepEqual(r.records[0].failed,['area']);
  assert.equal(sample.variables.width,'2');
});

test('wrong references, equivalent literals, operator swaps and structural changes stay visible',()=>{
  const altered=edit(x=>{
    x.steps[0].args[0]='$same';
    x.steps[1].op='divide';x.steps[1].args[1]='2';
  });
  const r=compareMath(sample,altered);
  assert.deepEqual(kinds(r),new Set(['reference','operator','literal']));
  assert.equal(r.summary.hidden,1);
  assert.equal(r.records[0].outcome,'value-preserving');
  const spelling=compareMath(sample,edit(x=>x.steps[1].args[1]='0.500'));
  assert.deepEqual(kinds(spelling),new Set(['literal']));
  const shape=compareMath(sample,edit(x=>x.steps[0].args=['2','$height','1']));
  assert.ok(kinds(shape).has('shape'));
  assert.equal(shape.records[0].final,'4');
  const renamed=edit(x=>{x.steps[0].name='surface';x.steps[1].args[0]='$surface';});
  assert.deepEqual(kinds(compareMath(sample,renamed)),new Set(['added','missing','identifier','reference']));
});

test('matrix orientation changes are hidden by squaring',()=>{
  const a={id:'direction',steps:[
    {name:'det',op:'det',args:[['1','2'],['0','3']],expected:'3'},
    {name:'squared',op:'power',args:['$det','2'],expected:'9'}
  ]};
  const b=structuredClone(a);b.steps[0].args.reverse();
  const r=compareMath(a,b).records[0];
  assert.equal(r.outcome,'hidden at final');
  assert.equal(r.originalFinal,r.final);
  assert.deepEqual(r.failed,['det']);
  assert.ok(r.changes.some(c=>c.kind==='computed'&&c.after==='-3'));
  assert.ok(r.changes.some(c=>c.kind==='order'));
});

test('record coverage, record order, independent step order and dependency failures',()=>{
  const a={...sample,id:'other'};
  const r=compareMath([sample,a],[a,{...sample,id:'renamed'}]);
  assert.equal(r.summary.missing,1);assert.equal(r.summary.added,1);
  assert.equal(r.summary.matched,1);
  assert.deepEqual(kinds(compareMath([sample,a],[a,sample])),new Set(['order']));
  const b=edit(x=>x.steps[1].args[0]='8');
  assert.ok(kinds(compareMath(b,{...b,steps:[...b.steps].reverse()})).has('order'));
  const invalid=compareMath(sample,edit(x=>x.steps.reverse()));
  assert.equal(invalid.state,'invalid');
  assert.equal(invalid.records[0].final,null);
  assert.equal(invalid.summary.hidden,0);
  assert.ok(kinds(invalid).has('order'));
  assert.ok(kinds(invalid).has('invalid'));
  const op=compareMath(sample,edit(x=>x.steps[1].op='unknown'));
  assert.equal(op.state,'invalid');assert.ok(kinds(op).has('operator'));
  assert.equal(compareMath([sample],[]).summary.missing,1);
});

test('project CLI pins bytes, guards paths, reports drift and preserves the baseline',t=>{
  const root=mkdtempSync(join(tmpdir(),'myco-drift-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'.myco-records'));
  const write=(name,body)=>writeFileSync(join(root,name),JSON.stringify(body));
  const run=()=>spawnSync(process.execPath,[fileURLToPath(new URL('./drift-cli.mjs',import.meta.url)),root]).status;
  const pin={schema:1,baseline:'base.json',current:'new.json',sha256:hash(JSON.stringify(sample))};
  const config='.myco-records/math-drift.json';
  write(config,pin);write('base.json',sample);write('new.json',sample);
  assert.equal(run(),0);
  write('new.json',edit(x=>x.steps[0].args.reverse()));
  assert.equal(run(),1);
  const cache=join(root,'.myco-hub/math-drift/latest.json');
  assert.equal(JSON.parse(readFileSync(cache)).state,'drift');
  assert.equal(readFileSync(join(root,'.myco-hub/math-drift/.gitignore'),'utf8').trim(),'*');
  write('new.json',edit(x=>x.steps[0].args[0]='$missing'));
  assert.equal(run(),2);
  assert.equal(JSON.parse(readFileSync(cache)).state,'invalid');
  assert.equal(readFileSync(join(root,'base.json'),'utf8'),JSON.stringify(sample));
  for(const current of ['../file','base.json','.myco-hub/math-drift/latest.json']){
    write(config,{...pin,current});assert.throws(()=>mathDrift(root));
  }
  write(config,pin);write('base.json',{...sample,title:'amended'});
  assert.equal(run(),2);
  assert.throws(()=>mathDrift(root),/digest mismatch/);
  assert.deepEqual(JSON.parse(readFileSync(join(root,config))),pin);
});
