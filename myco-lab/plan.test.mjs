import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {init,load,records,cache} from '../myco-hub/hub.mjs';
import {serve} from '../myco-hub/server.mjs';
import {analyze} from './index.mjs';
import {measure} from './measure.mjs';
import {analyze as mutate} from '../myco-mutation/index.mjs';

const casePlan=[{case:'small',family:'short'},{case:'a',family:'long'},{case:'b',family:'long'}];
function pair(key,b,a=100){
  return ['AB','BA'].map(order=>({case:key,order,a,b,valid:true,sameOutput:true}));
}
function record(){
  return {tool:'lab',casePlan,unit:'ms',pairs:[...pair('small',130),...pair('a',80),...pair('b',80)]};
}
test('legacy paired records keep the original result shape for replay pins',()=>{
  assert.deepEqual(analyze({unit:'s',pairs:pair('x',75)}),
    {state:'measured',unit:'s',cases:1,medianSavingPercent:25,reversals:[]});
});
test('a planned comparison catches loss of both orders and equal-count substitutions',()=>{
  const r=record();
  for(const extra of [[],pair('unplanned',80)]){
    const result=analyze({...r,pairs:[...r.pairs.slice(2),...extra]});
    assert.equal(result.state,'inconclusive');
    assert.deepEqual(result.coverage.missingCases,['small']);
    assert.deepEqual(result.coverage.unexpectedCases,extra.length?['unplanned']:[]);
    assert.equal(result.medianSavingPercent,null);
    assert.deepEqual(result.families,[]);
  }
});
test('an empty observation set and a lost reverse order do not earn a score',()=>{
  const r=record();
  assert.deepEqual(analyze({...r,pairs:[]}).coverage.missingCases,['small','a','b']);
  const result=analyze({...r,pairs:r.pairs.slice(1)});
  assert.deepEqual(result.coverage.missingOrders,[{case:'small',order:'AB'}]);
  assert.equal(result.coverage.completeCases,2);
  assert.equal(result.medianSavingPercent,null);
});
test('opposing family directions stay visible despite a positive pooled median',()=>{
  const r=record(), result=analyze(r);
  assert.equal(result.state,'inconclusive');
  assert.equal(result.mixedDirections,true);
  assert.ok(Math.abs(result.medianSavingPercent-20)<1e-9);
  assert.deepEqual(result.families.map(f=>[f.family,f.cases,f.wins,f.losses,f.ties]),[['short',1,0,1,0],['long',2,2,0,0]]);
  assert.equal(result.families[0].worstCase,'small');
  assert.ok(Math.abs(result.families[0].worstSavingPercent+30)<1e-9);
  assert.deepEqual(analyze({...r,pairs:r.pairs.slice().reverse()}),result);
});
test('families give each case one paired cost ratio and retain the worst case',()=>{
  const r=record();
  r.casePlan=casePlan.map(x=>({...x,family:'one'}));
  r.pairs[2].a=300; r.pairs[2].b=150;
  r.pairs[3].b=90; // saved 40% of total cost in this case
  r.pairs[4].b=r.pairs[5].b=100;
  const [group]=analyze(r).families;
  assert.equal(group.worstCase,'small');
  assert.equal(group.ties,1);
  assert.equal(group.medianSavingPercent,0);
  const single=analyze({...r,casePlan:[r.casePlan[1]],pairs:r.pairs.slice(2,4)});
  assert.ok(Math.abs(single.families[0].medianSavingPercent-40)<1e-9);
});
test('no prototype keys, duplicate observations, invalid cases or changed orders bypass validation',()=>{
  const r=record();
  assert.throws(()=>analyze({...r,casePlan:[...casePlan,casePlan[0]]}),/Duplicate/);
  assert.throws(()=>analyze({...r,casePlan:[]}));
  assert.throws(()=>analyze({...r,casePlan:[{case:'a',family:' '}]}));
  assert.throws(()=>analyze({...r,pairs:r.pairs.concat(r.pairs[0])}),/Duplicate/);
  const a=analyze({...r,casePlan:[{case:'__proto__',family:'constructor'}],pairs:pair('__proto__',1,2)});
  assert.equal(a.state,'measured');
  r.pairs[0].b=95;
  assert.equal(analyze(r).state,'inconclusive');
  assert.deepEqual(analyze(r).reversals,['small']);
  r.pairs[0].valid=false;
  assert.equal(analyze(r).state,'invalid');
});
test('paired ratios remain finite at extreme cost scales',()=>{
  for(const cost of [Number.MAX_VALUE,Number.MIN_VALUE]){
    const r=analyze({unit:'s',casePlan:[{case:'x',family:'t'}],pairs:pair('x',cost,cost)});
    assert.equal(r.families[0].medianSavingPercent,0);
  }
});
test('a lost whole case is detected by the existing negative control mechanism',async()=>{
  const actual=await measure([{id:'a',input:1},{id:'b',input:2}],x=>x,x=>x,(x,y)=>x===y);
  const target={...record(),casePlan:casePlan.slice(1),pairs:actual.pairs.map(p=>({...p,a:2,b:1}))};
  const before=structuredClone(target);
  const check=mutate({target:'run',trials:[{field:'pairs',value:target.pairs.slice(2),expected:'inconclusive'}]},
    {source:()=>target,run:analyze});
  assert.equal(check.state,'detected');
  assert.deepEqual(target,before);
});
test('planned results respect a failed cross-order check even with missing cases',()=>{
  const r=record();
  r.pairs.length=2;
  r.pairs[1].sameOutputAcrossOrders=false;
  assert.equal(analyze(r).state,'invalid');
  r.pairs[1].sameOutputAcrossOrders='true';
  assert.throws(()=>analyze(r),/boolean/);
});
test('planned results survive loss of the disposable cache and agree across HTTP and replay',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lab-plan-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  init(root);
  const input=path.join(root,records,'project.json');
  const pin=path.join(root,records,'pins','checked.json');
  const config={schema:1,name:'Demo',records:[
    {id:'cost',title:'Cost',...record()},
    {id:'repeat',title:'Replay',tool:'replay',pin:'checked'}
  ]};
  fs.writeFileSync(input,JSON.stringify(config));
  load(root).pin('cost','checked');
  const saved=fs.readFileSync(pin), before=fs.readFileSync(input);
  const expected=load(root).report(true);
  assert.equal(expected.rows[1].result.state,'matched');
  fs.rmSync(path.join(root,cache),{recursive:true});
  assert.deepEqual(load(root).report(true),expected);
  assert.deepEqual(fs.readFileSync(input),before);
  assert.deepEqual(fs.readFileSync(pin),saved);
  const server=await serve(root);
  t.after(()=>server.close());
  const report=async()=> (await fetch('http://127.0.0.1:'+server.address().port+'/report')).json();
  assert.deepEqual(await report(),expected);
  config.records[0].pairs.splice(0,2);
  fs.writeFileSync(input,JSON.stringify(config));
  const [changed,replay]=(await report()).rows;
  assert.deepEqual(changed.result.coverage.missingCases,['small']);
  assert.equal(changed.result.medianSavingPercent,null);
  assert.equal(replay.result.state,'changed');
  assert.deepEqual(fs.readFileSync(pin),saved);
});
