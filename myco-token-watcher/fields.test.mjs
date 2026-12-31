import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fields,selectField} from './fields.mjs';
import {scan} from './index.mjs';
test('bounded projections, own keys, no code execution',()=>{
  assert.equal(selectField('const A={"a/b":[1,2]};','/a~1b/1').value,2);
  assert.equal(selectField('[1,2]','',1).more,true);
  assert.equal(selectField('{"a":"'+ 'x'.repeat(300)+'"}','/a').value.prefix.length,140);
  assert.ok(selectField('1234567890123456789').value.warning);
  for(const text of ['const A = [1];foo();', 'const A = func()', 'not-json'])
    assert.throws(()=>selectField(text));
  for(const pointer of ['/constructor','/toString','/~2','missing'])
    assert.throws(()=>selectField('{}',pointer));
});
test('group by digest and refuse a stale file', t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fields-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const name of ['a','b'])fs.writeFileSync(path.join(dir,name+'.json'),'{"a":[1,2,3]}');
  scan(dir,{threshold:1,counter:rows=>rows.map(()=>8)});
  assert.equal(fields(dir).repeated,8);
  assert.equal(fields(dir,'a.json','/a/2').value,3);
  fs.writeFileSync(path.join(dir,'a.json'),'{"a":[1,2,4]}');
  assert.throws(()=>fields(dir,'a.json','/a'),/Changed/);
});
