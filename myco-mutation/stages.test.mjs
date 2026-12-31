import assert from 'node:assert/strict';
import test from 'node:test';
import {mutateStages} from './stages.mjs';

const invoice={
  id:'invoice',tool:'math',
  variables:{units:'3',rate:'2.50',alternate:'5/2',discount:'0.50'},
  steps:[
    {name:'cost',op:'product',args:['$units','$rate'],expected:'7.50'},
    {name:'total',op:'difference',args:['$cost','$discount'],expected:'7'}
  ]
};
function find(report,stage,kind,index=0){
  return report.results.find(r=>r.stage===stage&&r.kind===kind&&(!r.operand||r.operand[0]===index));
}

test('invoice differentiates source aliases, input errors, broken dependencies and unchanged totals',()=>{
  const copy=structuredClone(invoice);
  const r=mutateStages(invoice);
  assert.deepEqual(invoice,copy);
  assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
  assert.deepEqual(mutateStages(copy),r);
  assert.equal(r.id,'invoice');
  assert.equal(r.stages,2);
  assert.equal(r.tests,Object.values(r.summary).reduce((a,b)=>a+b));
  assert.equal(find(r,'cost','number').originalValue,'15/2');
  assert.equal(find(r,'cost','number').actual,'10');
  assert.equal(find(r,'cost','number').originalFinal,'7');
  assert.equal(find(r,'cost','number').final,'19/2');
  assert.deepEqual(find(r,'cost','number').diffs,['cost','total']);
  assert.equal(find(r,'cost','equal existing identifier',1).to,'$alternate');
  assert.equal(find(r,'cost','equal existing identifier',1).outcome,'same arithmetic');
  assert.equal(find(r,'cost','swapped identifier',1).outcome,'final changed');
  assert.equal(find(r,'cost','renamed step').outcome,'rejected');
  assert.equal(find(r,'total','renamed step').outcome,'same arithmetic');
  assert.equal(find(r,'total','operator').actual,'8');
  assert.equal(find(r,'total','missing identifier').reason,'Unknown or forward reference');
});

test('repeated references are mutated by occurrence and reserved probe names cannot collide',()=>{
  const r=mutateStages({variables:{probe:'9007199254740993',unknownInput:'7'},
    steps:[{name:'renamedStage',op:'difference',args:['$probe','$probe'],expected:'0'}]});
  assert.equal(find(r,'renamedStage','number',0).actual,'1');
  assert.equal(find(r,'renamedStage','number',1).actual,'-1');
  const same=find(r,'renamedStage','same-value identifier');
  assert.equal(same.to,'$probe1');
  assert.deepEqual(same.extra,{probe1:'9007199254740993'});
  assert.equal(find(r,'renamedStage','missing identifier').to,'$unknownInput1');
  assert.equal(find(r,'renamedStage','renamed step').to,'renamedStage1');
});

test('row swap is invisible after squaring, while a matrix operand in a scalar sum is rejected',()=>{
  const r=mutateStages({steps:[
    {name:'orientation',op:'det',args:[['0','-2'],['1','-1']],expected:'2'},
    {name:'area2',op:'power',args:['$orientation','2'],expected:'4'}
  ]});
  const swap=find(r,'orientation','row exchange');
  assert.equal(swap.outcome,'hidden at final');
  assert.deepEqual(swap.diffs,['orientation']);
  assert.equal(swap.originalValue,'2');
  assert.equal(swap.actual,'-2');
  assert.equal(swap.final,'4');
  assert.deepEqual(swap.failed,['orientation']);
  assert.equal(find(r,'orientation','operator').outcome,'rejected');
  assert.equal(find(r,'area2','operator').outcome,'same arithmetic');
  assert.deepEqual(r.results.filter(x=>x.kind==='number'&&x.stage==='orientation').map(x=>x.operand),
    [[0,0],[0,1],[1,0],[1,1]]);
});

test('existing failure remains visible even when a mutation repairs it',()=>{
  const r=mutateStages({steps:[{name:'amount',op:'sum',args:['1/3','1/3','1/3'],expected:'2'}]});
  const m=find(r,'amount','number');
  assert.deepEqual(m.originalFailed,['amount']);
  assert.deepEqual(m.failed,[]);
  assert.equal(m.outcome,'final changed');
  assert.equal(find(r,'amount','operator').actual,'1/27');
});

test('domain errors are distinct from harmless coincidences',()=>{
  const r=mutateStages({steps:[
    {name:'scale',op:'factorial',args:['0'],expected:'1'},
    {name:'ratio',op:'divide',args:['$scale','-1'],expected:'-1'}
  ]});
  assert.equal(find(r,'scale','number').outcome,'same arithmetic');
  const bad=find(r,'ratio','number',1);
  assert.equal(bad.outcome,'rejected');
  assert.equal(bad.reason,'Division by zero');
  assert.equal(bad.final,null);
  assert.equal(bad.failed,null);
});

test('unsupported or oversized baselines fail before returning partial results',()=>{
  assert.throws(()=>mutateStages({...invoice,tool:'other'}),/math record/);
  assert.throws(()=>mutateStages({steps:Array(65).fill(invoice.steps[0])}),/64 steps/);
  const many={name:'m',op:'sum',args:Array(64).fill('1'),expected:'64'};
  assert.throws(()=>mutateStages({steps:Array(4).fill(many)}),/budget/);
  const big={name:'m',op:'det',args:Array.from({length:12},()=>Array(12).fill('0')),expected:'0'};
  assert.throws(()=>mutateStages({steps:[big]}),/budget/);
  assert.throws(()=>mutateStages({steps:[invoice.steps[0]]}),/Unknown or forward/);
  assert.throws(()=>mutateStages({steps:[{name:'huge',op:'sum',args:['9'.repeat(500)],expected:'0'}]}),/too large/);
});
