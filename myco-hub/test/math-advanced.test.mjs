import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,plan} from '../../myco-math/index.mjs';
import {library,find} from '../../myco-math/library.mjs';
import {explore} from '../../myco-math/explore.mjs';
import {python,lean,certificate} from '../../myco-math/engines.mjs';
import {hash,workspace} from '../core.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const r={id:'ratio',tool:'math',title:'Input 12.a3',variables:{scale:'2',x:'3'},steps:[
 {name:'square',op:'power',args:['$x','2'],expected:'9'},
 {name:'value',op:'divide',args:['$square','$scale'],expected:'4.5'}]};
test('revisions skip independent branches and roll back exceptions',()=>{
 const p=plan(r);
 assert.deepEqual(p.parents.value,['square','scale']);
 assert.throws(()=>p.revise({scale:'0'}),/Division/);
 assert.throws(()=>p.revise({unknown:'1'}));
 assert.deepEqual(p.revise({scale:'2.0'}).recomputed,[]);
 const next=p.revise({scale:'3'});
 assert.deepEqual(next.recomputed,['value']);
 assert.deepEqual(next.result,analyze({...r,variables:{x:'3',scale:'3'}}));
 next.result.steps[0].actual='0';
 assert.equal(p.revise({}).result.steps[0].actual,'9');
 assert.deepEqual(p.revise({x:'4'}).recomputed,['square','value']);
});
test('local retrieval matches whole labels, checks stale bytes and retains missing terms',t=>{
 const root=mkdtempSync(join(tmpdir(),'math-library-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const w=workspace(root),file='notes.txt',anchor='Input 12.a3';
 writeFileSync(w.local(file),anchor);
 w.save('.myco-records','math-library.json',[{key:r.id,definition:'Ratio of a square to a scale',record:r,source:{file,anchor,sha256:hash(anchor)}}]);
 const lib=library(w);
 assert.equal(lib.length,5);
 assert.deepEqual(find(lib,'square 12.a4'),[]);
 assert.deepEqual(find(lib,'12.a3 missing')[0].missing,['missing']);
 assert.equal(find(lib,'triangle height')[0].key,'area');
 writeFileSync(w.local(file),anchor+'!');
 assert.throws(()=>library(w),/Stale/);
});
test('standalone explorer escapes titles and shows invalid cases',()=>{
 const html=explore({...r,title:'</script><script>bad()'},{variable:'scale',values:['0','3']});
 assert.ok(!html.includes('</script><script>'));
 assert.ok(html.includes('Division by zero'));
});
test('symbolic controls, intervals and independent mutations',{skip:!process.env.MYCO_MATH_PYTHON},()=>{
 const left=['power','$x',2];
 assert.ok(python('symbolic',{left,right:['product','$x','$x']}).equivalent);
 assert.equal(python('symbolic',{left,right:'0'}).equivalent,false);
 assert.throws(()=>python('symbolic',{left,right:'eval()'}));
 const bound=expression=>python('interval',{expression,digits:3});
 assert.equal(bound(['sqrt','2']).upper,'1.415');
 assert.equal(bound(['divide','-1','3']).lower,'-0.334');
 assert.equal(bound(['product',['range','-1','2'],['range','-3','2']]).lower,'-6.000');
 assert.throws(()=>bound(['divide','1',['range','-1','0']]));
 const result=analyze(r);
 result.steps[0].actual='10';
 assert.deepEqual(python('audit',{record:r,result}).differences,['square']);
});
test('offline tokenizer counts actual text',{skip:!process.env.TIKTOKEN_CACHE_DIR||!process.env.MYCO_MATH_PYTHON},()=>{
 assert.equal(python('tokens',{full:'hello world',compact:'hello'}).saved,1);
});
test('Lean checks deliberate disagreement and rejects a corrupted result',{skip:!process.env.MYCO_MATH_LEAN},()=>{
 const rec={...r,variables:{x:'4',scale:'2'}};
 const result=analyze(rec);
 assert.equal(lean(certificate(rec,result)).checks,4);
 result.steps[0].actual='10';
 assert.throws(()=>lean(certificate(rec,result)),/error/);
});
