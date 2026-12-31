import test from 'node:test';
import assert from 'node:assert/strict';
import {solve} from './index.mjs';

const curve = {
  id: '17.a4', value: '0.38676993838778',
  powers: {W: 1, C: 1, R: 1, T: -2}, known: {C: '1', R: '1', T: '4'}
};

test('reconstruct a rounded input exactly and distinguish conditional answers', () => {
  const a = solve(curve);
  assert.equal(a.unknown, 'W');
  assert.equal(a.exact, '19338496919389/3125000000000');
  assert.equal(a.bounds, null);
  const b = solve({...curve, known: {...curve.known, C: '2'}});
  assert.equal(b.exact, '19338496919389/6250000000000');
  assert.equal(solve({...curve, known: {W: '6.18831901420448', C: '1', R: '1'}}).exact, '4');
});

test('engineering example, positive speed from dynamic pressure', () => {
  const result = solve({id: 'duct', value: '60',
    powers: {constant: 1, density: 1, speed: 2},
    known: {constant: '1/2', density: '1.20'}});
  assert.equal(result.exact, '10');
  assert.equal(result.radicand, '100');
  assert.equal(result.unknown, 'speed');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

function checkBounds(result, n, d) {
  assert.equal(result.exact, null);
  const {lower, upper, places} = result.bounds;
  const scale = 10n ** BigInt(places);
  const a = BigInt(lower.replace('.', ''));
  const b = BigInt(upper.replace('.', ''));
  assert.equal(lower.split('.')[1].length, places);
  assert.equal(upper.split('.')[1].length, places);
  assert.ok(a > 0n && b === a+1n);
  const k = BigInt(result.degree);
  assert.ok(a**k*d < n*scale**k && b**k*d > n*scale**k);
}

test('irrational and reciprocal roots have strict bounds by integer comparison', () => {
  const x = solve({id:'area', value:'2', powers:{side:2}, known:{}});
  assert.equal(x.expression, 'root(2, 2)');
  assert.ok(x.bounds.lower.startsWith('1.414213562373095'));
  checkBounds(x, 2n, 1n);
  const y = solve({id:'inverse', value:'6/4', powers:{size:-3}, known:{}});
  assert.equal(y.radicand, '2/3');
  assert.equal(y.power, -3);
  checkBounds(y, 2n, 3n);
  const denominator = 10n**160n;
  const tiny = solve({id:'tiny', value:'2/'+denominator, powers:{x:2}, known:{}});
  checkBounds(tiny, 2n, denominator);
});

test('every supported power, unreduced inputs and large integers', () => {
  for (let k=1; k<=16; k++) {
    const a=7n**BigInt(k), b=11n**BigInt(k);
    const common={id:'ratio',value:String(a*5n)+'/'+String(b*5n),known:{}};
    assert.equal(solve({...common,powers:{x:k}}).exact, '7/11');
    assert.equal(solve({...common,powers:{x:-k}}).exact, '11/7');
    if (k>1) {
      const top=10n**BigInt(k*3);
      for (const n of [top-1n,top+1n])
        checkBounds(solve({...common,powers:{x:k},value:String(n)}),n,1n);
    }
  }
  const x=2n**227n+7n;
  assert.equal(solve({id:'large',value:String(x*x),powers:{x:2},known:{}}).exact,String(x));
});

test('reject incomplete, ambiguous, invalid and excessive input', () => {
  const one = {id:'test',value:'3',powers:{x:1},known:{}};
  for (const value of ['0','1/0','0/1','+2','-1','3e-2','1.','3/2.0',' 1',2,null,'2'.repeat(257)])
    assert.throws(()=>solve({...one,value}));
  for (const x of [0,1.2,17,-17,'2',Infinity,NaN,null])
    assert.throws(()=>solve({...one,powers:{x}}));
  for (const patch of [{known:{x:'3'}},{known:{y:'1'}},{powers:{x:1,y:-1}},{known:[]},
      {id:''},{powers:{'foo bar':2}},{powers:{constructor:2}},{extra:true},{known:null},{powers:{}}])
    assert.throws(()=>solve({...one,...patch}));
  assert.throws(()=>solve({...curve,known:{...curve.known,T:'0'}}));
  assert.throws(()=>solve({id:'huge', value:'1', powers:{x:1,a:16,b:16},
    known:{a:'9'.repeat(256),b:'9'.repeat(256)}}));
});

test('inputs stay untouched and ordering does not affect results', () => {
  const before=JSON.stringify(curve);
  assert.deepEqual(solve(curve),solve({...curve,powers:{C:1,T:-2,R:1,W:1},known:{R:'1',T:'4',C:'1'}}));
  assert.equal(JSON.stringify(curve),before);
});
