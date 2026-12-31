import test from 'node:test';
import assert from 'node:assert/strict';
import {renderVisual,example,comparison} from './index.mjs';
import {example as traces} from '../myco-numerics/stability.mjs';
test('three offline templates with deterministic embedded data',()=>{
 for(const cfg of [example,comparison,{...comparison,template:'trend'}]){
  const html=renderVisual(cfg,traces);
  assert.ok(html.includes('<!doctype html>'));assert.ok(!html.includes('@@DATA@@'));
  assert.equal(html,renderVisual(cfg,traces));assert.doesNotMatch(html,/<script src|fetch\(/);
 }
});
test('text never closes an embedded script or invokes string replacement',()=>{
 const title='</script><script>evil()</script> $&';
 const html=renderVisual({...comparison,title});
 assert.ok(!html.includes(title));assert.equal(JSON.parse(html.match(/id="source">(.*?)<\/script>/)[1]).title,title);
});
test('inconsistent or active configuration rejected',()=>{
 for(const patch of [{template:'custom'},{theme:'url'},{script:'bad'},{series:[]},{series:[{title:'x',labels:[],values:['1']}]},
  {series:[{title:'x',values:['1e999']}]},{series:[{title:'x',values:[0.1]}]}])
  assert.throws(()=>renderVisual({...comparison,...patch}));
 assert.throws(()=>renderVisual(example));
});
