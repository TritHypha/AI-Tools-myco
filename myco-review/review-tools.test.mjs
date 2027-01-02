import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {hash} from '../myco-hub/core.mjs';
import {review} from './review-tools.mjs';

function setup(t,kind='geometry'){
  const dir=mkdtempSync(join(tmpdir(),'review-tools-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const write=(name,x)=>writeFileSync(join(dir,name),JSON.stringify(x));
  const plan={schema:1,kind,inputs:['input'],capture:'data',contexts:[{id:'wide',dpr:2},{id:'narrow',dpr:1}],
    cases:[{id:'first',group:'a',expected:[100,3],unit:'css-px',resolution:0.5,tolerance:0.01}]};
  const data={schema:1,inputs:{input:hash('1')},rows:plan.contexts.map(({id,dpr})=>
    ({context:id,dpr,id:'first',unit:'css-px',observed:[100,3]}))};
  function save(){
    write('input',1);
    write('plan',plan);
    data.planSha256=hash(JSON.stringify(plan));
    write('data',data);
  }
  const run=()=>{save();return review(dir,kind,'plan')};
  const cli=(...flags)=>spawnSync(process.execPath,[fileURLToPath(new URL('./'+kind+'-cli.mjs',import.meta.url)),dir,'--plan','plan',...flags],{encoding:'utf8'});
  return {dir,plan,data,save,run,write,cli};
}
test('no reviewer fields in the brief unless requested',t=>{
  const {plan,save,cli}=setup(t,'brief');
  Object.assign(plan,{title:'Blind',instructions:'Read',cases:[{id:'q',question:'Which?',answer:'SECRET',runner:'HIDDEN'}]});
  save();
  const result=cli();
  assert.equal(result.status,0);
  assert.match(result.stdout,/Which/);
  assert.doesNotMatch(result.stdout,/SECRET|HIDDEN/);
  assert.match(cli('--answers').stdout,/SECRET/);
  assert.equal(cli('--answer').status,2);
});
test('geometry separates noise floor and displacement from agreement',t=>{
  const {data,run,cli}=setup(t);
  assert.equal(run().issues,0);
  data.rows[0].observed[0]+=0.05;
  data.rows[1].observed[0]+=1;
  const r=run();
  assert.deepEqual(r.results.map(x=>x.status),['unresolved','displaced']);
  assert.equal(cli('--json').status,1);
  assert.equal(r.groups.a.issues.length,2);
});
test('missing everywhere and in one context, duplicates, unexpected cases',t=>{
  const {data,run}=setup(t);
  const first=data.rows[0];
  data.rows.pop();
  assert.equal(run().issues,1);
  data.rows=[];
  assert.equal(run().issues,2);
  data.rows=[first,first];
  assert.throws(run,/Duplicate/);
  data.rows=[{...first,id:'other'}];
  assert.throws(run,/Unplanned/);
});
test('stale plan and changed source are rejected',t=>{
  const {plan,save,write,cli}=setup(t);
  save();write('input',2);
  assert.match(cli().stderr,/Stale input/);
  save();write('plan',{...plan,cases:[{...plan.cases[0],id:'altered'}]});
  assert.match(cli().stderr,/Plan changed/);
});
test('bad units, unsafe paths and invalid values never pass',t=>{
  const {data,plan,run}=setup(t);
  data.rows[0].dpr=1;
  assert.throws(run,/pixel ratio/);
  data.rows[0].dpr=2;
  data.rows[0].unit='svg';
  assert.throws(run,/units/);
  plan.cases[0].tolerance=-1;
  assert.throws(run,/coordinate/);
  plan.capture='../data';
  assert.throws(run,/Unsafe/);
});
test('grouped outcomes retain escapes, reasons, missing checks and skips',t=>{
  const {plan,data,run,cli}=setup(t,'mutations');
  plan.cases=[{id:'first',group:'chart',checks:[{test:'text',reason:null},{test:'mark',reason:'shift'}]}];
  const [a,b]=data.rows;
  a.checks=[{test:'text',ran:true,reason:'other'},{test:'mark',ran:true,reason:'different'}];
  b.checks=[{test:'mark',ran:false,reason:null}];
  assert.deepEqual(run().results.flatMap(r=>r.checks.map(c=>c.status)),['unexpected-rejection','wrong-reason','missing','skipped']);
  b.checks[0].ran=true;
  assert.equal(run().results[1].checks[1].status,'escaped');
  for(const row of data.rows) row.checks=plan.cases[0].checks.map(c=>({...c,ran:true}));
  assert.equal(run().groups.chart.matched,2);
  assert.equal(cli().status,0);
  b.checks.push({...b.checks[0]});
  assert.throws(run,/Duplicate/);
});
