import test from 'node:test';
import assert from 'node:assert/strict';
import {identify} from './index.mjs';

test('a sales total and fixed price do not separate volume and conversion',()=>{
  const model={id:'revenue',equations:[{visitors:1,conversion:1,price:1}],known:['price']};
  const before=structuredClone(model),r=identify(model);
  assert.equal(r.free,1);
  assert.equal(r.rank,2);
  assert.equal(r.equationRank,1);
  assert.deepEqual(r.identifiable,['price']);
  assert.deepEqual(r.ambiguous,['visitors','conversion']);
  assert.deepEqual(r.directions,[{visitors:'-1',conversion:'1',price:'0'}]);
  assert.deepEqual(model,before);
  const duplicate=identify({...model,equations:[...model.equations,{visitors:2,conversion:2}]});
  assert.equal(duplicate.free,1);
  const solved=identify({...model,equations:[...model.equations,{visitors:1}]});
  assert.equal(solved.free,0);
  assert.deepEqual(solved.inferred,['visitors','conversion']);
});

test('a known factor and an independent observation leave one reciprocal pair',()=>{
  const r=identify({id:'ratio',equations:[{W:1,R:1,C:1,T:-2},{T:1}],known:['R']});
  assert.equal(r.rank,3);
  assert.deepEqual(r.identifiable,['R','T']);
  assert.deepEqual(r.inferred,['T']);
  assert.deepEqual(r.directions,[{W:'-1',R:'0',C:'1',T:'0'}]);
});

test('a pivot variable may still vary, and ratios can need nonunit powers',()=>{
  const r=identify({id:'ratio',equations:[{a:2,b:-3},{b:5,c:7}]});
  assert.deepEqual(r.identifiable,[]);
  assert.deepEqual(r.directions,[{a:'-21',b:'-14',c:'10'}]);
  assert.deepEqual(r,JSON.parse(JSON.stringify(r)));
});

test('zero columns, redundant observations and all fixed coordinates',()=>{
  const equations=[{x:0,y:1,z:0},{y:-2}];
  const r=identify({id:'zeros',equations});
  assert.equal(r.rank,1);
  assert.equal(r.free,2);
  assert.deepEqual(r.inferred,['y']);
  assert.deepEqual(identify({id:'fixed',equations,known:['x','y','z']}).directions,[]);
});

test('large exponents preserve one-unit differences and directions beyond safe integers',()=>{
  const r=identify({id:'near',equations:[{a:999999,b:999998},{a:1000000,b:999999}]});
  assert.equal(r.rank,2);
  const equations=Array.from({length:4},(_,i)=>({['x'+i]:1,['x'+(i+1)]:-1000000}));
  assert.equal(identify({id:'large',equations}).directions[0].x0,'1000000000000000000000000');
});

test('reject malformed matrices and missing or duplicate fixed names',()=>{
  for(const equations of [[],[{}],[{x:0.25}],[{x:'2'}],[{'x*':1}],[{x:-1000001}],Array(65).fill({x:1}),
    [Object.fromEntries(Array.from({length:33},(_,i)=>['x'+i,1]))]]){
    assert.throws(()=>identify({id:'bad',equations}));
  }
  for(const known of [['y'],['x','x'],null])
    assert.throws(()=>identify({id:'bad',equations:[{x:1}],known}));
});
