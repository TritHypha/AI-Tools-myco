import {test} from 'node:test';
import assert from 'node:assert/strict';
import {robustness,concentration,scaling} from './index.mjs';

test('combined errors spend one budget, with a strict endpoint',()=>{
  const p={id:'load',margin:'1',terms:[{id:'clock',gain:'2',radius:'0.3'},{id:'bias',gain:'1',radius:'0.4'}]};
  const r=robustness(p);
  assert.equal(r.state,'boundary');
  assert.equal(r.terms[0].limit,'3/10');
  p.terms[0].radius='299999999999999999999/1000000000000000000000';
  assert.equal(robustness(p).state,'protected');
  p.terms[0].radius='0.301';
  assert.equal(robustness(p).state,'unresolved');
  p.terms[1].gain='0';
  assert.equal(robustness(p).terms.find(t=>t.id==='bias').limit,null);
});
test('unequal measure, tie, scaling, zero field and a concentrated spike',()=>{
  const p={id:'field',samples:[{id:'a',weight:'1',value:'-3'},{id:'b',weight:'3',value:'0'}]};
  const result=concentration(p);
  assert.equal(result.meanSquare,'9/4');
  assert.equal(result.peakRatio,'4');
  assert.equal(result.effectiveFraction,'1/4');
  p.samples[1].value='3';
  assert.deepEqual(concentration(p).peaks,['a','b']);
  assert.equal(concentration(p).effectiveFraction,'1');
  for(const x of p.samples)x.value='0';
  assert.equal(concentration(p).peakRatio,null);
  assert.equal(concentration(p).effectiveFraction,null);
});
test('common scaling detects the wrong power, touching ranges and zero powers',()=>{
  const p={id:'time',power:-1,rows:[{id:'a',factor:'1',range:['9','10']},{id:'b',factor:'2',range:['5','6']}]};
  assert.deepEqual(scaling(p).common,['10','10']);
  assert.equal(scaling({...p,power:1}).state,'incompatible');
  assert.equal(scaling({...p,power:0}).common,null);
  p.rows[1].range=['9.5','10.5'];
  assert.equal(scaling({...p,power:0}).state,'compatible');
});
test('reject invalid intervals, negative bounds, missing weights and duplicate IDs',()=>{
  assert.throws(()=>robustness({id:'a',margin:'1',terms:[{id:'a',gain:'1',radius:'-2'}]}));
  const sample={id:'v',weight:'1',value:'2'};
  for(const samples of [[{id:'v',value:'2'}],[sample,sample],[{...sample,weight:'0'}],[]])
    assert.throws(()=>concentration({id:'test',samples}));
  const row={id:'y',factor:'1',range:['1','2']};
  for(const bad of [{factor:'0'},{range:['3','2']},{factor:1},{extra:true},{id:'y'}])
    assert.throws(()=>scaling({id:'trial',power:1,rows:[row,{...row,id:'b',...bad}]}));
});
