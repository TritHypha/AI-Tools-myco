import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../../myco-lab/index.mjs';
import {analyze as memory} from '../../myco-memory/index.mjs';

function fixture(){
  const p=order=>({case:'one',order,valid:true,sameOutput:true,
    ...(order==='BA'?{sameOutputAcrossOrders:true}:{}),
    a:100,b:80,copy:101,copySameOutput:true,extraClocks:[{clock:'cpu',a:10,b:8,copy:10}]});
  return {unit:'ms',clock:'wall',control:true,casePlan:[{family:'render',case:'one',layout:'alternate'}],
    pairs:[p('AB'),p('BA')]};
}
test('two clocks are one case and time saved differs from throughput',()=>{
  const out=analyze(fixture());
  assert.equal(out.state,'measured');
  assert.equal(out.controls.cases,1);
  assert.equal(out.controls.results.length,2);
  const item=out.controls.results[0];
  assert.equal(item.layout,'alternate');
  assert.equal(item.original.throughputPercent,25);
  assert.ok(Math.abs(item.original.savingPercent-20)<1e-10);
  assert.equal(item.orders.length,2);
});
test('disagreement, placement noise and clock reversals stay visible',()=>{
  for(const edit of [p=>p.copy=79,p=>p.copy=121,p=>p.extraClocks[0].b=12]){
    const r=fixture();r.pairs.forEach(edit);
    const out=analyze(r);
    assert.equal(out.state,'inconclusive');
    assert.ok(out.controls.issues.length);
  }
});
test('missing or invalid controls never become positive evidence',()=>{
  const r=fixture();
  r.pairs[0].copySameOutput=false;
  assert.equal(analyze(r).state,'invalid');
  r.pairs.pop();
  assert.notEqual(analyze(r).state,'measured');
  for(const edit of [p=>delete p.copy,p=>p.copy=Infinity,p=>p.extraClocks=[],p=>p.extraClocks[0].clock='wall']){
    const s=fixture();edit(s.pairs[0]);assert.throws(()=>analyze(s));
  }
  const s=fixture();delete s.control;assert.throws(()=>analyze(s));
});
test('memory records decisions per workload and reopens changed evidence',()=>{
  const trial={workload:'sort',parent:'before',candidate:'after',outcome:'rejected',gates:['latency'],
    failures:['latency'],reason:'copy faster',retest:'different allocation',evidence:['input']};
  const r={decision:'keep',why:'mixed',reopen:'new data',evidence:['input'],trials:[trial,
    {...trial,workload:'render',outcome:'accepted',failures:[]}]};
  const evaluate=state=>memory(r,{byId:()=>({state})});
  assert.equal(evaluate('located').trials.length,2);
  assert.equal(evaluate('stale').state,'review');
  assert.equal(evaluate('stale').trials[0].review[0],'input');
  r.trials[1].failures=['latency'];assert.throws(()=>evaluate('located'));
  r.trials[1]=trial;assert.throws(()=>evaluate('located'));
});
