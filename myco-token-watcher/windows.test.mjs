import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {scan,locate} from './index.mjs';

function example(t){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'myco-window-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const dir=path.join(folder,'.myco-hub/token-watcher');
  const put=(f,b)=>fs.writeFileSync(path.join(folder,f),b);
  const find='München🔭β',data='a'.repeat(8190)+find+'z'.repeat(50000);
  put('a.json',data);put('b.txt',data);put('c.md','é'.repeat(50000));
  const survey=(extra={})=>scan(folder,{counter:files=>files.map(()=>101),threshold:100,...extra});
  const lookup=(opts={},rel='a.json')=>locate(folder,rel,{find,bytes:96,...opts});
  return {folder,dir,find,data,put,survey,lookup};
}
test('duplicate paths share offsets, distinct path locators, no source or literal in the maps',t=>{
 const {survey,dir,data,lookup,find}=example(t);
 assert.deepEqual(survey().windows,{paths:3,built:2,reused:0,skipped:0,blockBytes:8192});
 const a=lookup(),b=lookup({read:true},'b.txt');
 assert.equal(a.status,'HIT');assert.equal(a.position,8190);assert.equal(a.sourceBytes,Buffer.byteLength(data));
 assert.equal(a.content,undefined);assert.notEqual(a.envelope.owner.sourceLocator,b.envelope.owner.sourceLocator);
 assert.equal(b.content,Buffer.from(data).subarray(b.start,b.end).toString());
 assert.equal(b.sourceBytes,16384);assert.equal(b.fromCache,true);
 assert.deepEqual(lookup().envelope.records,a.envelope.records);
 assert.equal(lookup({force:true}).fromCache,false);
 for(const file of ['windows.json','blocks.json','offsets.json']){
   const text=fs.readFileSync(path.join(dir,file),'utf8');
   assert.ok(!text.includes(find)&&!text.includes('a.json')&&!text.includes('aaaaa'.repeat(8)));
 }
 assert.equal(survey().windows.reused,2);
 survey({only:['a.json']});assert.equal(lookup({},'b.txt').status,'HIT');
});
test('stale, changed, missing, repeated and same-size replacements',t=>{
 const {survey,put,lookup,data,folder}=example(t);
 survey();lookup();put('a.json',data.replace('München','Münchex'));
 const stale=lookup({read:true});
 assert.equal(stale.status,'STALE');assert.equal(stale.content,undefined);
 assert.equal(lookup({},'b.txt').status,'HIT');
 assert.equal(survey().windows.built,1);
 assert.equal(lookup().status,'MISS');assert.equal(lookup().fromCache,false);
 fs.unlinkSync(path.join(folder,'b.txt'));
 assert.throws(()=>lookup({},'b.txt'));
 assert.throws(()=>lookup({},'../b.txt'));
});
test('changed hint or damaged map never returns an unverified window',t=>{
 const {survey,dir,lookup}=example(t);
 survey();lookup();
 const file=path.join(dir,'offsets.json'),obj=JSON.parse(fs.readFileSync(file));
 obj.items[0][1]=0;fs.writeFileSync(file,JSON.stringify(obj));
 assert.equal(lookup().position,8190);
 fs.writeFileSync(path.join(dir,'blocks.json'),'"truncated"');
 assert.equal(lookup().fromCache,false);assert.equal(survey().windows.built,2);assert.equal(lookup().fromCache,true);
});
test('empty queries, oversized windows, exact threshold and multibyte boundaries',t=>{
 const {survey,folder}=example(t);
 survey();const at=(pos,n)=>locate(folder,'c.md',{at:pos,bytes:n,read:true});
 assert.equal(at(8191,17).content,'é'.repeat(8));
 assert.equal(at(99998,16).content,'é');
 for(const x of [-1,100000,1.5])assert.throws(()=>at(x,34));
 for(const x of [0,5,4097])assert.throws(()=>at(0,x));
 for(const x of ['', 'z'.repeat(18)])assert.throws(()=>locate(folder,'c.md',{find:x,bytes:16}));
 assert.equal(survey({threshold:101}).windows.paths,0);assert.throws(()=>at(0,34));
});
test('CLI requires an explicit read and a selected path',t=>{
 const {folder,survey}=example(t);survey();
 const cli=fileURLToPath(new URL('./cli.mjs',import.meta.url));
 const run=(...a)=>spawnSync(process.execPath,[cli,folder,...a],{encoding:'utf8'});
 const args=['--file','a.json','--find','München','--bytes','64'];
 const a=run(...args,'--json');
 assert.equal(a.status,0);assert.equal(JSON.parse(a.stdout).status,'HIT');assert.ok(!a.stdout.includes('München'));
 const b=run(...args,'--read');assert.equal(b.status,0);assert.ok(b.stdout.includes('München'));assert.ok(Buffer.byteLength(b.stdout)<=64);
 assert.equal(run('--file','a.json','--find','no-such-marker').status,1);
 assert.equal(run('--find','a').status,2);assert.equal(run(...args,'--read','--json').status,2);
});
