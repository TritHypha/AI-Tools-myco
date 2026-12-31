import test from 'node:test';
import assert from 'node:assert/strict';
import {piCheck} from './pi.mjs';
test('decimal rounding of pi uses exact interval endpoints',()=>{
 assert.equal(piCheck({places:50}).reference,'3.14159265358979323846264338327950288419716939937511');
 assert.equal(piCheck({places:0}).reference,'3');
 assert.equal(piCheck({places:10,numerator:2}).reference,'6.2831853072');
 assert.equal(piCheck({places:7,denominator:2}).reference,'1.5707963');
 assert.equal(piCheck({places:5,observed:'3.14159'}).state,'match');
 assert.equal(piCheck({places:5,observed:'3.14158'}).state,'different');
});
test('limits and exact input types',()=>{
 for(const bad of [{places:101},{denominator:0},{numerator:.5},{observed:3.14}])assert.throws(()=>piCheck(bad));
});
