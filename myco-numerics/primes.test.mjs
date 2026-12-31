import test from 'node:test';
import assert from 'node:assert/strict';
import {primeIndex} from './primes.mjs';
test('inclusive endpoints, repeated observations, squares, zero and one',()=>{
 const s=primeIndex({start:0,end:11,track:[0,1,2,4,9,11,11]});
 assert.deepEqual(s.primes,[2,3,5,7,11]);
 assert.deepEqual(s.observations.map(x=>x.status),['neither','neither','prime','composite','composite','prime','prime']);
 assert.equal(primeIndex({start:1,end:1}).count,0);
 assert.deepEqual(primeIndex({start:7,end:7}).primes,[7]);
});
test('trial division agrees on the first ten thousand samples',()=>{
 const s=primeIndex({end:10000});
 const a=[];
 for(let n=2;n<=10000;n++){
   let d=2;
   while(d*d<=n && n%d)d++;
   if(d*d>n)a.push(n);
 }
 assert.deepEqual(s.primes,a);assert.equal(s.count,1229);
});
test('invalid integer and range limits are enforced',()=>{
 for(const v of [{end:1.3},{end:1000001},{end:2,start:3},{end:3,track:[4]},{end:'10'}])assert.throws(()=>primeIndex(v));
});
