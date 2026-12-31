import test from 'node:test';import assert from 'node:assert/strict';
import {example} from '../myco-maths-simulation/index.mjs';import {evaluate} from './index.mjs';
const t={id:'force',lhs:'meanA',rhs:['mul',-1,'meanX'],tolerance:1e-12};
test('harmonic relation passes and wrong sign fails',()=>{
 const r=evaluate(example,[t,{...t,id:'wrong',rhs:'meanX',tolerance:.01}]);
 assert.equal(r.results[0].failures,0);assert.equal(r.results[1].firstFailure,0);assert.ok(r.results[1].firstReturn>0);assert.equal(r.samples,2401);assert.equal(r.state,'review');
});
test('no code, unknown variables, unsafe division, duplicate checks or silent skips',()=>{
 for(const rhs of ['value()',null,['div',1,0],['pow','meanX',2],['constructor',0,0]])assert.throws(()=>evaluate(example,[{...t,rhs}]));
 assert.throws(()=>evaluate(example,[t,t]));assert.throws(()=>evaluate(example,[]));
});
