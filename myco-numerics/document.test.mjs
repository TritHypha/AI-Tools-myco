import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {hash} from '../myco-hub/core.mjs';
import {display,minimumPrecision as calc} from './printed.mjs';
import {checkDocument,documentReport} from './document.mjs';

test('sign, zeros and ties',()=>{
  assert.equal(display('-2.55',1),'-2.6');
  assert.equal(display('-2.45',1),'-2.4');
  assert.equal(display('-0.01',1),'0.0');
  assert.equal(display('99999999999999999999.5',0),'100000000000000000000');
  assert.throws(()=>display('1e3',0));
});
test('exact midpoint and smallest sufficient place count',()=>{
  const q={inputs:[{source:'1.54707975355112',printed:'1.547079754'}],answer:'0.386769938',denominator:'4'};
  const r=calc(q);
  assert.equal(r.stable,false);
  assert.equal(r.even,'0.386769938');
  assert.equal(r.halfUp,'0.386769939');
  assert.deepEqual(r.common,{places:10,values:['1.5470797536']});
  assert.equal(calc({...q,maxPlaces:9}).common,null);
  assert.throws(()=>calc({...q,denominator:'0'}));
});
test('signed range crossing zero and strict boundary',()=>{
  const inputs=['0','-2'].map(source=>({source,printed:source}));
  const {range}=calc({inputs,answer:'0'});
  assert.deepEqual(range,{lower:'-5',upper:'5',denominator:'4'});
  assert.equal(calc({inputs:[inputs[0]],answer:'0'}).stable,false);
});
const source={length:'2.0035',width:'3.0000',area:'6.01050'};
const plan={lines:['Panel {x} m × {y} m gives {z} m².'],
  fields:{x:{path:['length']},y:{path:['width']},z:{path:['area'],places:1}},
  products:[{id:'area',inputs:['x','y'],output:'z'}]};
const text='Panel 2.004 m × 3.000 m gives 6.0 m².';
test('engineering example checks fields separately from range',()=>{
  const run=t=>checkDocument(t,source,plan);
  assert.equal(run(text).state,'matched');
  assert.equal(run(text).products[0].common.places,2);
  assert.equal(run(text.replace('2.004','2.005')).state,'mismatch');
  assert.equal(run(text.replace('6.0','6')).state,'mismatch');
  assert.equal(run(text.replace('2.004','2.0')).state,'review');
  for(const t of [text+'\n'+text,'',text.replace('×','+'),text.replace('3.000','3e0')])assert.throws(()=>run(t));
});
test('private report, CLI states, pins and unsafe paths',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-printed-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const write=(file,s)=>fs.writeFileSync(path.join(root,file),s);
  const ref=JSON.stringify(source);
  const cfg={schema:1,source:'source.json',sha256:hash(ref),plans:{panel:plan},documents:[{id:'sheet',file:'panel.md',plan:'panel'}]};
  write('source.json',ref);write('plan.json',JSON.stringify(cfg));
  const run=()=>spawnSync(process.execPath,[fileURLToPath(new URL('./document-cli.mjs',import.meta.url)),root,'plan.json']).status;
  write('panel.md',text);assert.equal(run(),0);
  assert.equal(fs.readFileSync(path.join(root,'.myco-hub/document-precision/.gitignore'),'utf8').trim(),'*');
  write('panel.md',text.replace('6.0','7.0'));assert.equal(run(),1);
  write('source.json',ref+' ');assert.equal(run(),2);
  assert.throws(()=>documentReport(root,'../plan.json'));
});
