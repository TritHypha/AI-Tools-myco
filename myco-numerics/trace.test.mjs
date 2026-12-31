import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {summarizeTrace,traceReview} from './trace.mjs';
const data={schema:1,columns:['energy'],rows:['1','0.9','1.1','1.100000000000000001','1','0.8','1','1.3'].map(x=>[x])};
const plan=[{column:'energy',target:'1',tolerance:'0.10'}];
test('exact edge, multiple exits and first return, unresolved ending',()=>{
  const {results:[a],state,window}=summarizeTrace(data,plan,4);
  assert.equal(state,'review');assert.equal(a.episodes,3);assert.equal(a.outside,3);assert.equal(a.firstOutside,4);
  assert.equal(a.firstReturn,5);assert.equal(a.lastOutside,8);assert.equal(a.worstRow,8);
  assert.equal(a.maxAbsoluteError,'0.3');assert.equal(a.endsOutside,true);assert.equal(window.rows.length,5);
});
test('within and boundary ties use earliest row, negative target and clipped windows',()=>{
  const q=summarizeTrace({...data,rows:[['-1.1'],['-0.9']]},[{...plan[0],target:'-1'}],1);
  assert.equal(q.state,'within');assert.equal(q.results[0].worstRow,1);assert.equal(q.results[0].firstReturn,null);
  assert.equal(q.window.first,1);assert.equal(q.window.rows.length,2);
});
test('reject missing, ambiguous or malformed readings',()=>{
  for(const v of [[],[['1','0']],[['na']],[[1]],[['1e10']],[['+1']]])assert.throws(()=>summarizeTrace({...data,rows:v},plan));
  for(const cfg of [[],[...plan,...plan],[{...plan[0],column:'bad'}],[{...plan[0],tolerance:'-1'}]])assert.throws(()=>summarizeTrace(data,cfg));
  assert.throws(()=>summarizeTrace(data,plan,0));assert.throws(()=>summarizeTrace({...data,columns:['energy','energy']},plan));
});
test('bounded output, stable source digests and failed pin preserves old cache',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myco-trace-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'.myco-records'));
  const put=(p,d)=>fs.writeFileSync(path.join(dir,p),JSON.stringify(d));
  const cfg={schema:1,file:'data.json',checks:plan};
  put('data.json',{...data,rows:Array(10000).fill(['1'])});put('.myco-records/trace.json',cfg);
  const r=traceReview(dir);assert.ok(JSON.stringify(r).length<1000);
  put('.myco-records/trace.json',{...cfg,sha256:r.inputs.at(-1).sha256});
  traceReview(dir);
  put('data.json',data);assert.throws(()=>traceReview(dir),/digest/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'.myco-hub/trace/latest.json'))).rows,10000);
  put('.myco-records/trace.json',{...cfg,file:'../data.json'});assert.throws(()=>traceReview(dir));
});
