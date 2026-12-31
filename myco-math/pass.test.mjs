import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash} from '../myco-hub/core.mjs';
import {inspect,trace,coverage,stamp,verify} from './pass.mjs';
import {occurrences} from './occurrences.mjs';

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'math-pass-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const put=(name,content)=>writeFileSync(join(dir,name),typeof content==='string'?content:JSON.stringify(content));
  const path='.myco-records/math-pass.json';
  mkdirSync(join(dir,'.myco-records'));
  put('main.c','return x*y;');put('other.c','// return x*y;\nreturn p*q;');put('empty.c','return 0;');
  const e={id:'cost',variables:{x:'2',y:'3'},steps:[{name:'value',op:'product',args:['$x','$y'],expected:'6'}]};
  put('good.json',e);put('bad.json',{...e,variables:{x:'3',y:'3'}});
  const plan={scan:['main.c','other.c','empty.c'],records:['good','bad'].map((v,i)=>({
    id:v,type:'rational',assumptions:'units',anchor:'return',source:i?'other.c':'main.c',evidence:v+'.json'}))};
  put(path,plan);return {dir,put,plan,path};
}
test('same equation across contexts still has different check status and receipts',t=>{
  const {dir}=fixture(t),r=inspect(dir);
  assert.equal(r.records[0].state,'checked');assert.equal(r.records[1].state,'failed');
  assert.notEqual(r.records[0].stamp,r.records[1].stamp);
  const x=coverage(r,'checked expression')[0];
  assert.equal(x.uses,2);assert.equal(x.failures,1);
  assert.deepEqual(coverage(r,'unchecked')[0].noMatch,['empty.c']);
  assert.equal(trace(r,'unchecked')[0].uses.length,2);
  assert.equal(stamp(dir,r),stamp(dir,inspect(dir)));
  assert.deepEqual(verify(dir,r.stamp),{current:true,changed:[],failed:['bad']});
});
test('source changes, wrong anchors, unsafe paths and receipt edits are detected',t=>{
  const {dir,put,path,plan}=fixture(t),r=inspect(dir);
  const file=stamp(dir,r);
  put('main.c','return x+y;');assert.deepEqual(verify(dir,r.stamp).changed,['main.c']);
  put(file,{...r,files:[]});assert.throws(()=>verify(dir,r.stamp),/changed/);
  put('main.c','nothing');assert.throws(()=>inspect(dir),/anchor/);
  plan.records[0].source='../a';put(path,plan);assert.throws(()=>inspect(dir),/path/i);
});
test('pin observations to the actual source and suite, preserve rounding order',t=>{
  const {dir,put,path,plan}=fixture(t);
  const item=plan.records[0];plan.records=[item];item.type='stress';
  const c={id:'sample',a:[1,2,3],plans:[{id:'a',tree:[1,2]},{id:'b',tree:[2,1]}],
    observed:[{id:'x',value:6}],tolerance:'0'};
  put(item.evidence,{cases:[c]});put(path,plan);
  assert.throws(()=>inspect(dir),/pins/);
  item.pins=Object.fromEntries([item.source,item.evidence].map(k=>[k,hash(readFileSync(join(dir,k)))]));
  item.bindings=[{prefix:'sam',anchor:'return'}];put(path,plan);
  const x=inspect(dir).records[0];assert.equal(x.rows.length,3);
  assert.notEqual(x.rows[0].equationHash,x.rows[1].equationHash);
  assert.equal(x.rows[0].familyHash,x.rows[2].familyHash);
  put('main.c','return x/y;');assert.throws(()=>inspect(dir),/Stale/);
});
test('lexer ignores comments, strings, and distinguishes repeated arguments and constants',()=>{
  const r=occurrences('/* z=x+y; */\na=x*x; b=x*y; c=x*2; d=x*3; char*s="y=a+b";','demo.c');
  assert.equal(new Set(r.map(x=>x.patternHash)).size,4);
  assert.equal(occurrences('# a=x+y\ns="y=a+b"\na=p*q','demo.py').length,1);
  assert.deepEqual(occurrences('for(int j=0;j<n;j+=16){\nfor(i=0;i<8;i+=2)x[i]=a[i]*b[i];\n}', 'loop.c').map(x=>x.expression),['a[i]*b[i]']);
});
