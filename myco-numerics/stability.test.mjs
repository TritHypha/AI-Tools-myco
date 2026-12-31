import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTraces,example,inspectTrace} from './stability.mjs';
const r=example.records[0];
test('first agreement, departure, return, and supplied bound are distinct',()=>{
 const t=inspectTrace(r);
 assert.deepEqual(t.episodes,[{matched:2,lost:3,returned:4}]);
 assert.deepEqual([t.firstMatch,t.observedSuffix,t.firstBoundedMatch,t.returns],[2,4,5,1]);
 assert.equal(t.samples[1].bound,'unresolved');
});
test('multiple losses and unmatched final samples do not invent returns',()=>{
 const t=inspectTrace({id:'many',places:0,reference:'2',values:['2','1','1','2','3','2','4']});
 assert.equal(t.episodes.length,3);assert.equal(t.returns,2);assert.equal(t.observedSuffix,null);
 assert.equal(t.episodes[2].returned,null);assert.equal(t.firstBoundedMatch,null);
});
test('exact ties, known conflicts and missing evidence after a bounded match',()=>{
 const t=inspectTrace({id:'ties',places:1,reference:'-0.2',values:['-0.25','-0.24','-0.35'],
  intervals:[['-0.25','-0.22'],null,['-0.35','-0.35']]});
 assert.equal(t.samples[0].rounded,'-0.2');assert.equal(t.samples[2].rounded,'-0.4');
 assert.equal(t.lostBound,2);assert.equal(t.conflicts,1);
});
test('precision beyond binary64 and explicitly retrospective comparisons',()=>{
 const a='1.00000000000000000009',b='1.00000000000000000010';
 const t=inspectTrace({id:'fine',places:20,values:[a,b,a],compare:'last'});
 assert.equal(Number(a),Number(b));assert.equal(t.returns,1);assert.equal(t.basis,'last observation');
 assert.equal(t.firstBoundedMatch,null);
});
test('ambiguous plans, duplicate ids and reversed bounds are rejected',()=>{
 for(const patch of [{values:[1]},{intervals:[]},{places:-1},{compare:'last'},{intervals:[null,null,null,null,['1.251','1.25']]}])
  assert.throws(()=>inspectTrace({...r,...patch}));
 assert.throws(()=>analyzeTraces({...example,records:[r,r]}));
 assert.equal(analyzeTraces(example).state,'review');
});
