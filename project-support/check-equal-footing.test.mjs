import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { compare } from './check-equal-footing.mjs';

const plan={I:['a','b'],P:{digits:3,gain:1},D:['x','y'],T:{future:false,start:0},U:'m',E:'0.025'};
const sample=()=>({plan,runs:['old','new'].map(method=>({method,conditions:structuredClone(plan)}))});
test('same conditions in different object order',()=>{
  const r=sample(); r.runs[0].conditions.P={gain:1,digits:3};
  assert.equal(compare(r).verdict,'matched');
});
for(const field of Object.keys(plan))test('reject changed or missing '+field,()=>{
  const r=sample();
  r.runs[1].conditions[field]='changed';
  assert.deepEqual(compare(r).differences,[{method:'new',changed:[field]}]);
  delete r.runs[1].conditions[field];
  assert.throws(()=>compare(r));
});
test('same incorrect data on both sides, duplicate names and empty data',()=>{
  const r=sample();
  for(const run of r.runs)run.conditions.I.reverse();
  assert.equal(compare(r).differences.length,2);
  r.runs[1].method='old';assert.throws(()=>compare(r));
  for(const value of [null,{},[],[' '],Number.MAX_SAFE_INTEGER+1]){
    const s=sample();s.runs[0].conditions.I=value;assert.throws(()=>compare(s));
  }
});
test('CLI and published example',()=>{
  const cli=fileURLToPath(new URL('check-equal-footing.mjs',import.meta.url));
  const md=readFileSync(new URL('EQUAL-FOOTING.md',import.meta.url),'utf8');
  const invoke=input=>spawnSync(process.execPath,[cli],{input,encoding:'utf8'}).status;
  assert.equal(invoke(md.split('~~~json')[1].split('~~~')[0]),0);
  const r=sample();r.runs[0].conditions.P.gain=2;
  assert.equal(invoke(JSON.stringify(r)),1);
  assert.equal(invoke('{'),2);
});
