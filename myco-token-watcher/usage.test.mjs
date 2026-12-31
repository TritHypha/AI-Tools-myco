import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {usage} from './usage.mjs';
test('sum per task, strict first crossing, reject bad deltas and repeated event IDs',t=>{
 const p=fs.mkdtempSync(path.join(os.tmpdir(),'token-usage-'));
 t.after(()=>fs.rmSync(p,{recursive:true,force:true}));
 const call=rows=>{fs.writeFileSync(path.join(p,'e.json'),JSON.stringify(rows));return usage(p,'e.json')};
 const x={task:'a',event:'one',input:90000,output:10000},y={...x,event:'two',task:'b'};
 const r=call([x,y,{...x,input:0,output:1,event:'three'}]);
 assert.equal(r.over,1);assert.equal(r.records[0].firstOver,'three');assert.equal(r.records[1].firstOver,null);
 for(const rows of [[x,x],[{...x,input:-1}],[{...x,output:1.2}],[{...x,text:'no'}],[{...x,input:Number.MAX_SAFE_INTEGER}]])assert.throws(()=>call(rows));
});
