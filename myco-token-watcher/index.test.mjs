import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';import fs from 'node:fs';import os from 'node:os';import {scan} from './index.mjs';
function dir(t){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'myco-tokens-'));
 t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
 return d;
}
test('strict cutoff, duplicates, persistent cache, changed input and excluded work',t=>{
 const p=dir(t);let calls=0;
 for(const [k,v] of [['a','hello'],['b','same!'],['c','same!'],['d','a']])fs.writeFileSync(path.join(p,k+'.txt'),v);
 fs.mkdirSync(path.join(p,'work'));fs.writeFileSync(path.join(p,'work','x.md'),'ignore');
 const opts={threshold:2,counter:rows=>rows.map(r=>{calls++;return r.file.endsWith('a.txt')?2:3})};
 const x=scan(p,opts);assert.equal(x.uniqueOver,1);assert.equal(x.pathsOver,2);assert.equal(x.smallByByteBound,1);
 assert.equal(scan(p,opts).fresh,0);assert.equal(calls,2);
 fs.writeFileSync(path.join(p,'b.txt'),'changed');assert.equal(scan(p,opts).fresh,1);assert.equal(calls,3);
});
test('explicit path containment and unknown coverage',t=>{
 const d=dir(t);fs.writeFileSync(path.join(d,'x.log'),'abc');
 assert.throws(()=>scan(d,{only:['../x.log']}));assert.throws(()=>scan(d,{threshold:-2}));
 assert.equal(scan(d,{threshold:1,counter:()=>['bad']}).state,'incomplete');
 assert.throws(()=>scan(d,{threshold:1,counter:()=>[]}));
});
