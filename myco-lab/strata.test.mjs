import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeStrata} from './strata.mjs';
import {analyze} from './index.mjs';

function fixture(){
  const casePlan=['one','two','three','four'].map((key,i)=>({
    case:key,family:i<2?'short':'long',layout:String(i%2)
  }));
  return {casePlan,control:true,clock:'wall',unit:'ms',pairs:casePlan.flatMap((row,i)=>
    ['AB','BA'].map(order=>({case:row.case,order,a:100,b:i===3?125:80,copy:100,
      extraClocks:[{clock:'cpu',a:50,b:40,copy:50}],valid:true,sameOutput:true,
      copySameOutput:true,...(order==='BA'?{sameOutputAcrossOrders:true}:{})})))};
}
test('two orders and two clocks retain four cases and separate layouts',()=>{
  const a=fixture(), snapshot=structuredClone(a), s=summarizeStrata(a);
  assert.deepEqual(a,snapshot);
  assert.equal(s.state,analyze(a).state);
  assert.equal(s.cases,4);assert.equal(s.groups.length,4);
  const [x,,y]=s.groups;
  assert.equal(x.gainPercent,25);assert.ok(Math.abs(x.savedPercent-20)<1e-10);
  assert.equal(y.winningLayouts,1);assert.equal(y.p95ChangePercent,25);
  assert.equal(s.state,'inconclusive');
});
test('copy drift is visible and a reversal is not a winning layout',()=>{
  const a=fixture();a.pairs[0].copy=a.pairs[1].copy=50;
  const x=summarizeStrata(a).groups[0];
  assert.equal(x.layouts[0].copyDriftPercent,100);assert.equal(x.winningLayouts,1);
});
test('no roll-up for missing order or failed equivalence',()=>{
  const a=fixture();a.pairs.pop();assert.deepEqual(summarizeStrata(a).groups,[]);
  const b=fixture();b.pairs[0].sameOutput=false;
  assert.equal(summarizeStrata(b).state,'invalid');assert.equal(summarizeStrata(b).cases,0);
});
test('reject duplicate clock, duplicate case order and zero duration',()=>{
  for(const mutate of [a=>a.pairs[0].extraClocks[0].clock='wall',
    a=>a.pairs.push(a.pairs[0]),a=>a.pairs[0].a=0]){
    const a=fixture();mutate(a);assert.throws(()=>summarizeStrata(a));
  }
});
