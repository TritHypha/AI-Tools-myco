import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze as evidence} from '../../myco-evidence/index.mjs';
import {analyze as mutation} from '../../myco-mutation/index.mjs';
import {analyze as numeric} from '../../myco-numerics/index.mjs';
import {hash} from '../core.mjs';

function locate(text,fields){
  const bytes=Buffer.from(text);
  return evidence({file:'sample',anchor:'ref',sha256:hash(bytes),...fields},{read:()=>bytes});
}
test('unique anchors distinguish duplicate labels including overlapping matches',()=>{
  assert.equal(locate('ref ref',{unique:true}).state,'ambiguous');
  assert.equal(locate('aaa',{anchor:'aa',unique:true}).state,'ambiguous');
  assert.equal(locate('ref ref',{unique:true,sha256:'0'.repeat(64)}).state,'stale');
  assert.equal(locate('abc',{unique:true}).state,'missing anchor');
});
test('zero-based half-open byte range survives multibyte characters and CRLF',()=>{
  assert.deepEqual(locate('\u03bb\r\nref',{unique:true}),{...locate('\u03bb\r\nref',{}),startByte:4,endByte:7});
  assert.deepEqual(Object.keys(locate('ref ref',{})),['state','sha256','line']);
  assert.throws(()=>locate('ref',{unique:'true'}));
});
test('a malformed trial cannot hide a later survivor or be counted as detected',()=>{
  const original={tool:'numerics',actual:'12',expected:'12',tolerance:'1'};
  const trials=['invalid','13','14'].map(value=>({field:'actual',value,expected:'outside tolerance'}));
  const result=mutation({target:'cost',trials},{source:()=>original,run:numeric});
  assert.equal(result.state,'review');
  assert.deepEqual(result.trials.map(t=>t.state),['error','within tolerance','outside tolerance']);
  assert.deepEqual(result.trials.map(t=>t.detected),[false,false,true]);
  assert.equal(original.actual,'12');
  assert.throws(()=>mutation({target:'cost',trials},{source:()=>({...original,actual:'20'}),run:numeric}),/Baseline/);
});
