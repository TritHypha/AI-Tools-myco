import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../../myco-lab/index.mjs';

function pair(workload='sort'){
  const mk=(order)=>({case:workload,order,a:100,b:98,valid:true,sameOutput:true,
    ...(order==='BA'?{sameOutputAcrossOrders:true}:{}),
    probe:{total:101,source:'a',stages:[{name:'read',elapsed:20},{name:'process',elapsed:78}],counters:{loads:0}}});
  return {unit:'ms',casePlan:[{case:workload,family:'test'}],pairs:['AB','BA'].map(mk),
    profile:{source:'a',maxDisturbancePercent:2,stages:['read','process'],counters:['loads']}};
}
test('complete comparable probes distinguish unavailable events from zero readings',()=>{
  const r=pair();
  const good=analyze(r);
  assert.equal(good.state,'measured');
  assert.equal(good.profile.observations[0].unallocated,3);
  assert.equal(good.profile.observations[0].counters.loads,0);
  r.pairs[1].probe.counters.loads=null;
  assert.equal(analyze(r).state,'inconclusive');
});
test('disturbance greater than the measured change, reversed boundaries and missing probes block attribution',()=>{
  for(const mutate of [p=>p.total=104.45,p=>p.stages.reverse(),p=>p.source='b',p=>p.total=102.5]){
    const r=pair('convert');mutate(r.pairs[0].probe);
    assert.equal(analyze(r).state,'inconclusive');
  }
  const r=pair();delete r.pairs[0].probe;
  assert.equal(analyze(r).state,'inconclusive');
  r.pairs[1].probe.stages[0].elapsed=-1;
  assert.throws(()=>analyze(r));
});
test('reject double-counted intervals, malformed plans and unplanned probes',()=>{
  const r=pair();r.pairs[1].probe.stages[0].elapsed=50;
  assert.equal(analyze(r).state,'inconclusive');
  r.profile.stages=['read','read'];assert.throws(()=>analyze(r));
  delete r.profile;assert.throws(()=>analyze(r));
});
