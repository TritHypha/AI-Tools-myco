import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {minimize} from '../../myco-mutation/reduce.mjs';
import {boundaryCases} from '../../myco-lab/boundaries.mjs';
import {reduceTrial} from '../../myco-review/reduce-trial.mjs';
import {workspace,hash} from '../core.mjs';

test('reduction preserves validity and the same failure, then checks a repair',async()=>{
 const original={rows:[9,3,7,4,2],capacity:10};
 const evaluate=x=>({valid:Array.isArray(x?.rows)&&x.capacity===10&&x.rows.every(Number.isInteger),
   failure:Array.isArray(x?.rows)&&x.rows.includes(7)?'wrong-total':null});
 const r=await minimize(original,evaluate,{failure:'wrong-total',maxCalls:100});
 assert.equal(r.state,'reduced');assert.deepEqual(r.reduced,{rows:[7],capacity:10});
 assert.deepEqual(original,{rows:[9,3,7,4,2],capacity:10});
 assert.ok(r.history.every(x=>x.outcome!=='accepted'||x.failure==='wrong-total'));
});
test('a different failure, a timeout and invalid inputs cannot replace the witness',async()=>{
 const evaluate=x=>({valid:Array.isArray(x)&&x.length>0,failure:x.includes(8)?'target':'other'});
 const r=await minimize([1,8,2],evaluate,{failure:'target',maxCalls:40});
 assert.deepEqual(r.reduced,[8]);
 const flaky=await minimize([8],()=>({valid:true,failure:'other'}),{failure:'target',maxCalls:10});
 assert.equal(flaky.state,'inconclusive');
 const failed=await minimize([8],()=>{throw Error('timeout');},{failure:'target',maxCalls:10});
 assert.equal(failed.state,'inconclusive');
 for(const bad of [NaN,Infinity,{x:undefined},new Date()])await assert.rejects(()=>minimize(bad,evaluate,{failure:'target'}),/lossless/);
});
test('boundary generation respects inclusivity and returns no pretend coverage',()=>{
 const a=boundaryCases({id:'batch',field:['count'],operator:'>=',value:8,step:1,template:{count:0}});
 assert.deepEqual(a.map(x=>x.input.count),[7,8,9]);assert.deepEqual(a.map(x=>x.expected),[false,true,true]);
 const b=boundaryCases({id:'limit',field:['settings','size'],operator:'<',value:0,step:0.5,template:{settings:{size:1}}});
 assert.deepEqual(b.map(x=>x.expected),[true,false,false]);
 assert.throws(()=>boundaryCases({id:'x',field:['x'],operator:'>=',value:1e30,step:1,template:{x:0}}),/distinct/);
});
test('explicit trusted reduction preserves the source and durable witness after cache removal',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hub-reduce-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const w=workspace(root);fs.writeFileSync(w.local('input.json'),'[1,7,2]');
 fs.writeFileSync(w.local('adapter.mjs'),`export default x=>({valid:Array.isArray(x)&&x.every(Number.isInteger),failure:x.includes(7)?'unexpected-seven':null});
export const repair=x=>({valid:Array.isArray(x),failure:null});`);
 const source=w.read('adapter.mjs');
 const request={approve:'run trusted reduction',alias:'small',sha256:hash(source),input:{file:'input.json',sha256:hash(w.read('input.json'))},failure:'unexpected-seven',maxCalls:40,totalMs:15000};
 const result=await reduceTrial(root,'adapter.mjs',request);
 assert.equal(result.state,'reduced');assert.deepEqual(result.reduced,[7]);assert.equal(result.repair,'verified');
 assert.deepEqual(w.read('adapter.mjs'),source);
 const saved=w.read('.myco-records/reductions/small.json');
 fs.rmSync(w.local('.myco-hub'),{recursive:true,force:true});
 assert.deepEqual(w.read('.myco-records/reductions/small.json'),saved);
 await assert.rejects(()=>reduceTrial(root,'adapter.mjs',request),/exist/i);
});

test('a stalled child is terminated and retained as inconclusive rather than a reduced failure',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hub-reduce-stall-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const w=workspace(root);fs.writeFileSync(w.local('input.json'),'[7]');
 fs.writeFileSync(w.local('adapter.mjs'),'export default ()=>{while(true){}};');
 const result=await reduceTrial(root,'adapter.mjs',{approve:'run trusted reduction',alias:'stalled',
  sha256:hash(w.read('adapter.mjs')),input:{file:'input.json',sha256:hash(w.read('input.json'))},
  failure:'target',maxCalls:4,timeoutMs:100,totalMs:2000});
 assert.equal(result.state,'inconclusive');assert.equal(result.repair,'unverified');
 assert.equal(result.history[0].outcome,'error');
 assert.deepEqual(fs.readdirSync(w.local('.myco-hub/reductions')),[]);
});
