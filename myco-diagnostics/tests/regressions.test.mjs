import test from 'node:test';
import assert from 'node:assert/strict';
import {regressions,workload} from '../src/regressions.mjs';
import {alertFor} from '../src/notify.mjs';
const job={slug:"demo",mode:"solve",input_hash:"a",image:"b",seconds:15,instrument:"p"};
const example={workload:workload([job]),slug:"demo",state:"finished",id:"old",
  functions:[{fn:"tour",section:"worker",calls:5,mean:.8,triggers:[]}],
  cases:[{name:"demo",saved:1,cost:12,peak:45}],issues:[],analysis:{entries:[],counters:{}}};
test("unmatched, incomplete and different-budget inputs do not clear a regression",()=>{
  for(const key of ["seconds","slug","image","input_hash","mode","instrument"]){
    const other={...example,workload:workload([{...job,[key]:"other"}])};
    assert.equal(regressions(example,other).matched,false);
  }
  assert.equal(workload([{...job,mode:"direct"}]),null);
  assert.equal(regressions(example,{...example,state:"failed"}).matched,false);
  assert.equal(regressions(example,example).events.length,0);
});
test("coverage loss, missing function, timing, cost, checkpoints, memory and new exceptions produce local alerts",()=>{
  for(const [kind,mutate] of [
    ["coverage lost",x=>x.functions[0].calls=0],["function absent",x=>x.functions=[]],
    ["mean time increase",x=>x.functions[0].mean=1.2],["new threshold",x=>x.functions[0].triggers=["Own ≥ 0.9 ms"]],
    ["checkpoint missing",x=>x.cases[0].saved=0],["objective changed",x=>x.cases[0].cost++],
    ["memory increase",x=>x.cases[0].peak=88],
    ["exception count increase",x=>x.issues.push({type:"Failure",source:"main @ 22",count:1})]
  ]){
    const altered=structuredClone(example); mutate(altered);
    const result=regressions(example,altered);
    assert.deepEqual(result.events.map(e=>e.kind),[kind]);
    assert.match(alertFor({...altered,regressions:result}),/changes against baseline/);
  }
});
