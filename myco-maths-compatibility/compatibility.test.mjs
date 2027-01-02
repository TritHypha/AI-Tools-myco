import test from 'node:test';
import assert from 'node:assert/strict';
import {assess} from './index.mjs';

function example(){
  return {id:'instrument',variables:['rate','bias'],alternatives:[
    {id:'falling',box:[['-3','-1'],['-10','10']]},
    {id:'rising',box:[['1','3'],['-10','10']]}
  ],readings:[
    {id:'early',weights:['1','1'],range:['-4','-4']},
    {id:'late',weights:['2','1'],range:['-2','-2']}
  ]};
}
test('a single bias and rate must explain both readings',()=>{
  const p=example();
  for(const r of p.readings)assert.equal(assess({...p,readings:[r]}).state,'ambiguous');
  const result=assess(p);
  assert.equal(result.state,'single');
  assert.deepEqual(result.compatible,['rising']);
  assert.deepEqual(result.cases[1].ranges,[['2','2'],['-6','-6']]);
  assert.deepEqual(result.cases[1].witness,['2','-6']);
  assert.deepEqual(result.cases[0].conflict.sort(),['@x','early','late']);
});
test('inconsistent readings, touching boundaries and zero coefficients',()=>{
  const p=example();
  p.readings=[{id:'flat',weights:['0','0'],range:['1','2']}];
  assert.equal(assess(p).state,'incompatible');
  p.readings=[{id:'bound',weights:['-3','0'],range:['-3','3']}];
  assert.deepEqual(assess(p).cases.map(c=>c.ranges[0]),[['-1','-1'],['1','1']]);
  p.readings.push({id:'offset',weights:['0','-3'],range:['1','1']});
  assert.equal(assess(p).cases[0].witness[1],'-1/3');
});
test('exact values above 2^53, constraints are invariant under reversal and scaling',()=>{
  const p=example();
  p.readings=[{id:'odd',weights:['9007199254740993','0'],range:['9007199254740993','9007199254740993']}];
  assert.deepEqual(assess(p).cases[1].ranges[0],['1','1']);
  p.readings[0].range=['9007199254740992','9007199254740992'];
  assert.equal(assess(p).state,'incompatible');
  const q=example();
  q.readings.reverse();
  q.readings[0]={id:'late',weights:['-6','-3'],range:['6','6']};
  assert.deepEqual(assess(q).cases[1].witness,['2','-6']);
});
test('reject malformed declarations',()=>{
  for(const edit of [p=>p.readings=[],p=>p.alternatives[0].box[0].reverse(),
    p=>p.variables[1]='rate',p=>p.readings[1].id='early',p=>p.alternatives[1].id='falling',
    p=>p.readings[0].weights[0]=1,p=>p.readings[0].range=['0','1/0'],p=>p.readings[0].assumed=true]){
    const p=example();edit(p);assert.throws(()=>assess(p));
  }
});
