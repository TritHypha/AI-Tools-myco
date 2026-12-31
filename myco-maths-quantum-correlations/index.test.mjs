import test from 'node:test';
import assert from 'node:assert/strict';
import {localScores,analyse,example} from './index.mjs';
const run=(kind,v=1)=>example({id:'example',kind,visibility:v});
test('all deterministic sign assignments',()=>{
 const a=localScores();assert.equal(a.length,16);assert.ok(a.every(x=>Math.abs(x)===2));assert.equal(a.filter(x=>x>0).length,8);
});
test('squared amplitudes agree with cosine at different axes',()=>{
 for(const angles of [[0,90,45,-45],[-13,54,87,22],[0,0,0,0]]){
  const r=example({id:'test',kind:'bell',angles});
  assert.ok(r.noSignalling&&!r.aboveQuantum);
  r.E.forEach((e,i)=>assert.ok(Math.abs(e-Math.cos((angles[i>>1]-angles[2+i%2])*Math.PI/180))<1e-14));
 }
 assert.ok(Math.abs(run('bell').S-2*Math.SQRT2)<1e-14);
 assert.ok(!run('bell',.7).aboveLocal&&run('bell',.71).aboveLocal);
 assert.ok(!run('bell',Math.SQRT1_2).aboveLocal);
});
test('identical score with and without signalling',()=>{
 assert.equal(run('pr').S,4);assert.ok(run('pr').aboveQuantum&&run('pr').noSignalling);
 const bad=analyse([[1,0,0,0],[1,0,0,0],[1,0,0,0],[0,1,0,0]]);
 assert.equal(bad.S,4);assert.equal(bad.marginalGap,1);assert.ok(!bad.noSignalling);
});
test('reject invalid parameters and probabilities',()=>{
 for(const x of [-1,1.01,NaN,Infinity])assert.throws(()=>run('bell',x));
 for(const row of [[-1,1,1,0],[.25,.25,.25,.26],[NaN,0,0,1],[1,0,0]])assert.throws(()=>analyse(Array(4).fill(row)));
 assert.throws(()=>run('mystery'));
});
