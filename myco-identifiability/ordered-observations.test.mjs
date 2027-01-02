import test from 'node:test';
import assert from 'node:assert/strict';
import {compareObservations} from './observations.mjs';

const channels = ['before','split','overlap','return'];
const fixture = {
  id:'ordered-case', mode:'observations', channels,
  hypotheses:[
    {id:'a',values:['0','1',['1','2'],'3']},
    {id:'b',values:['0','0',['2','3'],'4']}
  ]
};

test('ordered readings distinguish accumulated evidence from a temporary split', () => {
  const baseline = compareObservations(fixture);
  assert.equal(baseline.ordered,undefined);
  const result = compareObservations({...fixture,orderedChannels:true});
  assert.deepEqual(result.ordered.map(r => [
    r.separatedHere,r.newlySeparated,r.gainedSeparation,r.lostSeparation,r.separatedSoFar,r.unresolvedSoFar
  ]),[[0,0,0,0,0,1],[1,1,1,0,1,0],[0,0,0,1,1,0],[1,0,1,0,1,0]]);
  const {ordered,...rest} = result;
  assert.deepEqual(rest,baseline);
  assert.equal(compareObservations({...fixture,orderedChannels:false}).ordered,undefined);
  assert.throws(() => compareObservations({...fixture,orderedChannels:'true'}), /Boolean/);
});

test('ordered counts exclude alternatives within the same target group', () => {
  const hypotheses = [
    {id:'a',group:'alpha',values:['0','2']},
    {id:'b',group:'alpha',values:['5','5']},
    {id:'c',group:'beta',values:['0','2']}
  ];
  const r = compareObservations({...fixture,channels:['first','second'],hypotheses,orderedChannels:true});
  assert.equal(r.compared,2);
  assert.equal(r.ordered[0].newlySeparated,1);
  assert.equal(r.ordered[1].separatedSoFar,1);
  assert.equal(r.ordered[1].unresolvedSoFar,1);
});

test('sampling and precision can jointly expose a pair that either change misses', () => {
  // Reference values in thousandths. Derive both displays from the same source.
  const readings = [[0,121,121,121,121],[0,124,124,131,131]];
  function splitSteps(steps, digits) {
    const scale = 10 ** digits;
    const channels = steps.map(t=>'step '+t);
    const hypotheses = readings.map((row,i)=>({id:String(i),values:steps.map(t=>
      (Math.floor((row[t]*scale+500)/1000)/scale).toFixed(digits))}));
    const result = compareObservations({...fixture,channels,hypotheses,orderedChannels:true});
    return result.ordered.filter(r=>r.separatedHere).map(r=>r.channel);
  }
  const even = [0,2,4], all = [0,1,2,3,4];
  assert.deepEqual(splitSteps(even,2),['step 4']);
  assert.deepEqual(splitSteps(all,2),['step 3','step 4']);
  assert.deepEqual(splitSteps(even,3),['step 2','step 4']);
  assert.deepEqual(splitSteps(all,3),['step 1','step 2','step 3','step 4']);
});
