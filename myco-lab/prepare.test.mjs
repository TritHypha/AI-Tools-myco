import test from 'node:test';
import assert from 'node:assert/strict';
import {builds,schedule} from './prepare.mjs';
import {hash} from '../myco-hub/core.mjs';
const binary=Buffer.from('complete object');
const sha256=hash(binary),textHash=hash(Buffer.from('instructions'));
const v={id:'x',context:'compiler-A ABI-1',role:'candidate',artifact:'obj',sha256,textHash};

test('only actual equal objects in one context may skip a candidate',()=>{
 const p=builds({variants:[v,{...v,id:'y'},{...v,id:'z',role:'control'},
   {...v,id:'w',context:'compiler-B ABI-1'},{...v,id:'q',artifact:'other',sha256:undefined}]},
   f=>f==='other'?Buffer.from('different relocations'):binary);
 assert.deepEqual(p.measure,['x','z','w','q']);
 assert.equal(p.rows[1].representative,'x');
 assert.equal(p.rows[1].action,'reuse');
});
test('reported digest matches require review and never suppress timing',()=>{
 const q={...v,artifact:undefined};
 const p=builds({variants:[q,{...q,id:'y'}]});
 assert.deepEqual(p.measure,['x','y']);
 assert.equal(p.rows[1].action,'review');
});
test('invalid and stale object evidence fails closed',()=>{
 for(const entry of [{...v,context:''},{...v,role:'other'},{...v,sha256:'x'},{...v,script:'no'}])
   assert.throws(()=>builds({variants:[entry]},()=>binary));
 assert.throws(()=>builds({variants:[v,v]},()=>binary));
 assert.throws(()=>builds({variants:[v]},()=>Buffer.from('modified')));
 assert.throws(()=>builds({variants:[v]},()=>Buffer.alloc(0)));
});
const p={inputs:['i'],outputs:['r','s'],steps:[
  {id:'load',reads:['i'],writes:['r']},{id:'use',reads:['r'],writes:['s']},
  {id:'overwrite',reads:['i'],writes:['r']},{id:'more',reads:['s'],writes:['s']}],
  order:['load','use','more','overwrite']};
test('independent reorder and in-place read before write preserve the graph',()=>{
 assert.deepEqual(schedule(p),{state:'preserved',steps:4,checked:6,issues:[]});
});
test('premature register reuse detects a changed read, and losing a final write is reported',()=>{
 const result=schedule({...p,order:['load','overwrite','use','more']});
 assert.deepEqual(result.issues,[{step:'use',resource:'r',expected:'load',actual:'overwrite'}]);
 const output=schedule({...p,order:['overwrite','load','use','more']});
 assert.deepEqual(output.issues,[{step:'@output',resource:'r',expected:'overwrite',actual:'load'}]);
 assert.equal(schedule({...p,order:['use','load','overwrite','more']}).issues[0].actual,null);
});
test('incomplete or ambiguous baselines and permutations cannot pass',()=>{
 for(const data of [{inputs:[]},{outputs:[]},{steps:p.steps.concat(p.steps[0])},
   {order:p.order.slice(1)},{order:['load','load','overwrite','more']},{order:['load','unknown','more','overwrite']}])
   assert.throws(()=>schedule({...p,...data}));
});
