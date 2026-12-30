import test from 'node:test';
import assert from 'node:assert/strict';
import {init,load,records} from '../hub.mjs';
import {workspace} from '../core.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function setup(t,problem,scoped=true){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brief-check-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  init(dir);
  const w=workspace(dir);
  const pair=(order,b)=>({case:'up',order,a:10,b,valid:true,sameOutput:true,
    ...(order==='BA'?{sameOutputAcrossOrders:true}:{})});
  const a={tool:'lab',id:'trial',title:'Scene export',unit:'ms',
    casePlan:[{case:'up',family:'export'}],
    pairs:[pair('AB',8),pair('BA',problem==='reversal'?11:8)]};
  if(problem==='missing')a.casePlan.push({case:'down',family:'export'});
  const b={tool:'context',id:'brief',title:'Report',objective:'Verify',next:'Review',include:['trial'],
    ...(scoped?{scopeFile:'.myco-records/expected.json'}:{})};
  w.save(records,'project.json',{schema:1,name:'Synthetic',records:[a,b,
    {tool:'replay',id:'check',title:'Check',pin:'before'}]});
  const set=ids=>w.save(records,'expected.json',{schema:1,required:ids});
  set(['trial']);
  return {dir,set};
}
for(const problem of ['reversal','missing'])test('flag an inconclusive Lab result in both briefings, '+problem,t=>{
  const {dir}=setup(t,problem,false);
  const hub=load(dir);
  assert.equal(hub.byId('trial').state,'inconclusive');
  const brief=hub.report().rows.find(r=>r.id==='brief');
  assert.equal(brief.result.state,'review');
  assert.equal(brief.share.state,'review');
});
test('include only the explicit scope and reopen the pin on scope drift',t=>{
  const {dir,set}=setup(t,'none');
  const hub=load(dir);
  assert.equal(hub.byId('brief').state,'prepared');
  hub.pin('brief','before');
  set(['trial','future-report']);
  const later=load(dir);
  assert.equal(later.byId('brief').state,'review');
  assert.deepEqual(later.byId('brief').missingRequired,['future-report']);
  assert.equal(later.byId('check').state,'changed');
  const brief=later.report().rows.find(r=>r.id==='brief');
  assert.ok(!JSON.stringify(brief.share).includes('future-report'));
});
test('reject duplicate, empty and malformed scope identifiers and missing file',t=>{
  const {dir,set}=setup(t,'none');
  for(const ids of [['trial','trial'],[],['../bad'],[123]]){
    set(ids);
    assert.throws(()=>load(dir).byId('brief'));
  }
  fs.unlinkSync(path.join(dir,records,'expected.json'));
  assert.throws(()=>load(dir).byId('brief'));
});
test('ordinary unscoped measured briefing keeps its original shape',t=>{
  const {dir}=setup(t,'none',false);
  const r=load(dir).byId('brief');
  assert.equal(r.state,'prepared');
  assert.ok(!('missingRequired' in r));
});
