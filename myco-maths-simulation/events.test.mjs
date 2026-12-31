import test from 'node:test';
import assert from 'node:assert/strict';
import {distinguish,separatingColumns,crossingMonitor,intervals,study,example} from './index.mjs';
const eps={view:1e-9,position:1e-8,velocity:1e-7,acceleration:1e-6};
test('a projection, a velocity gap and an acceleration gap are distinct',()=>{
 const a={view:[0,0],position:[0,0,0],velocity:[0],acceleration:[1]};
 const compare=b=>distinguish(a,{...a,...b},eps).kind;
 assert.equal(compare({position:[0,0,1]}),'projection-only');
 assert.equal(compare({velocity:[.1]}),'velocity-separates');
 assert.equal(compare({acceleration:[-1]}),'acceleration-separates');
 assert.equal(compare({velocity:[1e-8]}),'unresolved');
 assert.throws(()=>compare({view:[NaN,0]}));
});
test('smallest discriminating measurements depend on the set',()=>{
 assert.deepEqual(separatingColumns([[0,0],[1,0],[1,1]],[0,0]),[[0,1]]);
 assert.deepEqual(separatingColumns([[0,0],[1,1]],[0,0]),[[0],[1]]);
 assert.deepEqual(separatingColumns([[0,0],[0,.001]],[0,.002]),[]);
});
test('detect all pairs, exact sample once, boundaries, truncation and ordered times',()=>{
 const m=crossingMonitor(3,{limit:2});
 m.step(0,[0,1,2],[1,0,-1]);m.step(1,[1,1,1],[1,0,-1]);m.step(2,[1,1,1],[0,0,0]);
 assert.equal(m.finish().total,3);assert.equal(m.finish().truncated,true);
 assert.throws(()=>m.step(2,[0,0,0],[0,0,0]));
 const z=crossingMonitor(2);
 z.step(0,[0,1],[2,0],[0,0]);z.step(1,[2,1],[2,0],[0,0]);
 assert.equal(z.finish().events[0].time,.5);
 assert.equal(z.finish().events[0].x,1);
});
test('short series withholds interval judgement and simulation opt-in is independent',()=>{
 assert.equal(intervals([1,2,3],.01).state,'insufficient');
 assert.equal(intervals([1,2,3,4],.01).state,'last-three-within');
 assert.equal(intervals([1,2,3,5],.01).state,'last-three-vary');
 const model={...example,force:[0],masses:[1,1],position:[-1,1],velocity:[1,-1],duration:2};
 assert.equal(study(model).crossings,undefined);
 const r=study(model,{crossings:true}).crossings;
 assert.equal(r.total,1);assert.ok(Math.abs(r.events[0].time-1)<1e-12);
});
