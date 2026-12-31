import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {inspect,stamp} from './pass.mjs';
import {recheck,compact} from './recheck.mjs';

function setup(t) {
 const dir=mkdtempSync(join(tmpdir(),'impact-maths-'));
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const put=(p,v)=>writeFileSync(join(dir,p),typeof v==='string'?v:JSON.stringify(v));
 mkdirSync(join(dir,'.myco-records'));
 const records=[];
 put('library','dependency');put('unbound.js','x=y+1');
 for(const [name,sizes] of [['one',[2]],['two',[2,3]],['three',[3]]]){
   put(name+'.js','x=y+1');
   put(name+'.json',{cases:sizes.map(n=>({id:'case'+n,a:Array(n).fill(2),tolerance:'0',plans:[{id:'sum',tree:n}]}))});
   records.push({id:name,type:'stress',assumptions:'exact integer sum',source:name+'.js',anchor:'x=',
     evidence:name+'.json',dependencies:name==='one'?[]:['library']});
 }
 put('.myco-records/math-pass.json',{records,scan:['unbound.js']});
 const r=inspect(dir);stamp(dir,r);
 return {dir,key:r.stamp,r,put};
}
test('changing a source follows the shared expression, without unrelated fan-out',t=>{
 const {dir,key,put}=setup(t);
 assert.equal(recheck(dir,key).state,'unchanged');
 put('one.js','x=y+2');
 const p=recheck(dir,key);
 assert.deepEqual(p.jobs.map(j=>[j.id,j.cases]),[['one',['case2']],['two',['case2']]]);
 assert.equal(p.checks,2);assert.equal(p.total,4);assert.deepEqual(p.drift,['one.js']);
});
test('shared library drift, manifest change and missing input require different actions',t=>{
 const {dir,key,put}=setup(t);
 put('library','new');
 assert.equal(recheck(dir,key).checks,3);
 put('.myco-records/math-pass.json','{}');
 assert.equal(recheck(dir,key).checks,4);
 rmSync(join(dir,'three.json'));
 assert.equal(recheck(dir,key).state,'review-required');
});
test('explicit family, scan-only change and substitution leave the approved record intact',t=>{
 const {dir,key,r,put}=setup(t);
 const family=r.records[0].rows[0].familyHash;
 assert.equal(recheck(dir,key,{equations:[family]}).checks,2);
 assert.equal(recheck(dir,key,{changed:['unbound.js']}).state,'reindex');
 put('other.js','x=y+1');
 const candidates=[{id:'one',file:'other.js'}];
 assert.equal(recheck(dir,key,{candidates}).checks,0);
 put('other.js','x=y-1');
 assert.equal(compact(recheck(dir,key,{candidates})).jobs[1].cases,1);
 assert.equal(recheck(dir,key).checks,0);
 assert.equal(recheck(dir,key,{all:true}).checks,4);
});
test('reject unknown selectors, escaped paths and altered ledgers',t=>{
 const {dir,key,put}=setup(t);
 for(const bad of [{changed:['unknown']},{equations:['0'.repeat(64)]},{candidates:[{id:'one',file:'../outside'}]}])
   assert.throws(()=>recheck(dir,key,bad));
 put('.myco-records/math-passes/'+key+'.json',{stamp:key});
 assert.throws(()=>recheck(dir,key),/integrity/);
});
