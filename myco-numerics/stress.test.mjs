import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {stress,hunt} from './stress.mjs';
import {bits,fromBits,reference,evaluate,round32} from './binary32.mjs';
const f=x=>Math.fround(x);
const suite=c=>({cases:[{id:'a',tolerance:'0',plans:[{id:'x',tree:1}],a:[1],...c}]});
test('nearest even at both ties and the subnormal boundary',()=>{
  const x=1n<<149n, half=x>>1n;
  assert.equal(round32(half),0n);assert.equal(round32(-half),0n);
  assert.equal(round32(3n*half),2n*x);
  for(const a of [0,1,-1,2**-149,fromBits(0x7f7fffff),2**-126,-(2**0.5)].map(f)){
    assert.equal(fromBits(bits(a)),a);
    assert.equal(evaluate(reference([a]).products,1),reference([a]).exact);
  }
  for(const n of [1,1+2**-23]){
    const z=stress(suite({a:[n,2**-24],plans:[{id:'x',tree:2}]}));
    assert.equal(z.results[0].rows[0].actual,f(n+2**-24));
  }
});
test('single rounding differs from two roundings and exact tolerance is inclusive',()=>{
  const c=suite({a:[-1,1+2**-23],b:[1,1-2**-23],plans:[
    {id:'f',tree:2},{id:'s',tree:2,rounding:'separate'}]});
  assert.deepEqual(stress(c).results[0].rows.map(r=>r.passed),[true,false]);
  assert.equal(stress(suite({plans:[],tolerance:'0.01',scale:'100',observed:[{id:'y',value:2}]})).passed,true);
  assert.equal(stress(suite({plans:[],tolerance:'0.0099999999999999999',scale:'100',observed:[{id:'y',value:2}]})).passed,false);
  assert.equal(stress(suite({a:[2**100],b:[2**100]})).failures,1);
});
test('detect cancellation and reproduce a generated witness exactly',()=>{
  const c={cases:[{id:'c',tolerance:'0',generate:{length:3,pattern:'cancellation'},plans:[{id:'x',tree:3}]}]};
  assert.equal(stress(c).failures,1);
  const cfg={cap:1.1,tree:[7,9]};
  const v=hunt(cfg);
  assert.deepEqual(v,hunt(cfg));assert.equal(v.length,16);assert.ok(v.every(x=>x<=cfg.cap));
  const results=stress({cases:[{id:'w',tolerance:'0',search:cfg,plans:[{id:'t',tree:cfg.tree}]}]},{includeInputs:true});
  assert.deepEqual(results.results[0].input.a,v);assert.equal(results.failures,1);
});
test('seeded sums agree with independent fround at ordinary scales',()=>{
  for(const pattern of ['constant','random','cancellation','spike','alternating']){
    for(let seed=1;seed<=20;seed++){
      const suite={cases:[{id:'s',generate:{length:67,pattern,seed},tolerance:'0',plans:[{id:'x',tree:67}]}]};
      const [r]=stress(suite,{includeInputs:true}).results;
      assert.equal(r.rows[0].actual,r.input.a.reduce((x,y)=>f(x+y),0));
    }
  }
});
test('decimal component errors cannot hide in a correct total',()=>{
  const c={id:'d',actual:'7',expected:'7',tolerance:'0',componentChecks:{x:{expected:'6',tolerance:'0'}},componentValues:{x:'5'}};
  assert.equal(stress({checks:[c]}).failures,1);
});
test('invalid plans and malformed numbers fail closed',()=>{
  for(const c of [{a:[Infinity]},{a:[]},{b:[]},{scale:'0'},{plans:[{id:'p',tree:[1,1]}]},
      {plans:[{id:'x',tree:1,rounding:'quick'}]},{tolerance:-1},{a:[1e80]},{tolerence:'1'},
      {observed:[{id:'q',value:0.1}]},{observed:[{id:'x',value:1}]}])assert.throws(()=>stress(suite(c)));
  assert.throws(()=>hunt({tree:513,cap:1}));assert.throws(()=>stress({}));
});
test('CLI distinguishes failure, bad input and exclusive output',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'stress-'));t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  const src=join(tmp,'input.json'),out=join(tmp,'out.json');
  const cli=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('stress.mjs',import.meta.url)),...args]);
  writeFileSync(src,JSON.stringify(suite({})));assert.equal(cli(src,'--out',out).status,0);
  assert.equal(cli(src,'--out',out).status,2);
  writeFileSync(src,JSON.stringify(suite({observed:[{id:'other',value:0}]})));
  assert.equal(cli(src).status,1);assert.equal(JSON.parse(readFileSync(out)).passed,true);
  assert.equal(cli('--help').status,0);assert.equal(cli(src,'--bad').status,2);
});
