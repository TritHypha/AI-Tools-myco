import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {track,refresh} from './maintenance.mjs';
import {locate} from './windows.mjs';
test('metadata tracking, no-op refresh, full verification, changed files, lost cache, retired aliases',t=>{
 const p=fs.mkdtempSync(path.join(os.tmpdir(),'myco-maint-'));
 t.after(()=>fs.rmSync(p,{recursive:true,force:true}));
 const write=(f,data)=>fs.writeFileSync(path.join(p,f),data);
 const counter=rows=>rows.map(x=>x.bytes),run=()=>refresh(p,{threshold:10,counter});
 const prefix='.myco-hub/token-watcher/';
 assert.equal(track(p).state,'missing');assert.deepEqual(fs.readdirSync(p),[]);
 write('a.txt','one '.repeat(20));write('b.txt','two '.repeat(21));
 assert.equal(run().tokenized,2);assert.equal(track(p).state,'unchanged');
 assert.equal(track(p,{deep:true}).checked,2);
 assert.equal(run().hashed,0);assert.equal(run().windows.reused,2);
 write('a.txt','one '.repeat(21));write('z.txt','abc '.repeat(31));fs.unlinkSync(path.join(p,'b.txt'));
 assert.deepEqual(track(p).changes,{added:1,changed:1,removed:1,unavailable:0});
 assert.equal(run().hashed,2);
 for(const k of ['blocks.json','windows.json','latest.json','integrity.json','offsets.json']){
  write(prefix+k,'broken');
  assert.equal(track(p).state,'damaged');
  assert.ok(run().recovered.length);
  assert.equal(track(p,{deep:true}).state,'verified');
  assert.equal(locate(p,'a.txt',{find:'one'}).status,'HIT');
 }
 assert.equal(fs.readFileSync(path.join(p,'a.txt'),'utf8'),'one '.repeat(21));
});
