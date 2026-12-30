import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {init,load} from '../hub.mjs';
import {workspace,hash,digest} from '../core.mjs';
import {history} from '../../myco-impact/git-history.mjs';
import {prioritize} from '../../myco-impact/history.mjs';
import {summary} from '../../myco-context/private.mjs';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
function project(t){
 const p=fs.mkdtempSync(path.join(os.tmpdir(),'hub-research-'));
 t.after(()=>fs.rmSync(p,{recursive:true,force:true}));
 init(p);
 const w=workspace(p);
 const save=records=>w.save('.myco-records','project.json',{schema:1,name:'PRIVATE',records});
 return {p,w,save};
}
const num={id:'value',title:'PRIVATE',tool:'numerics',actual:'10',expected:'10',tolerance:'0'};
const replay={id:'again',title:'Check',tool:'replay',pin:'base'};
const plan={id:'plan',tool:'research',title:'Plan',watch:['again'],
 questions:[{question:'q',test:'t',impact:1,cost:1,uncertainty:1}]};
test('identical outputs do not mask new rules, ordered steps or changed files',t=>{
 const {p,w,save}=project(t);
 fs.writeFileSync(w.local('data'),'first');
 const r={...num,inputs:['data'],rules:['round','add']};
 save([r,replay,plan]);
 load(p).pin('value','base');
 save([Object.fromEntries(Object.entries(r).reverse()),replay,plan]);
 assert.equal(load(p).byId('again').state,'matched');
 r.rules.reverse();
 save([r,replay,plan]);
 assert.deepEqual(load(p).byId('again').changes,['definition']);
 assert.equal(load(p).byId('plan').state,'review');
 fs.writeFileSync(w.local('data'),'second');
 assert.deepEqual(load(p).byId('again').changes,['definition','inputs']);
 const pin=w.json('.myco-records/pins/base.json');
 pin.identity.runtime='bad';
 w.save('.myco-records/pins','base.json',pin);
 assert.throws(()=>load(p).byId('again'),/Damaged/);
});
test('nested dependencies invalidate unchanged decision outputs and propagate to research',t=>{
 const {p,w,save}=project(t);
 fs.writeFileSync(w.local('doc'),'a b');
 const doc={id:'doc',title:'doc',tool:'evidence',file:'doc',anchor:'a',sha256:hash('a b')};
 const choice={id:'choice',title:'choice',tool:'memory',decision:'a',why:'b',reopen:'c',evidence:['doc']};
 const records=[doc,choice,replay,plan];
 save(records);
 load(p).pin('choice','base');
 doc.anchor='b';save(records);
 assert.deepEqual(load(p).byId('again').changes,['dependencies']);
 assert.deepEqual(load(p).byId('plan').review,['again']);
 choice.watch=['plan'];save(records);
 assert.throws(()=>load(p).byId('choice'),/Circular/);
});
test('schema one replay remains output only',t=>{
 const {p,w,save}=project(t);
 save([num,replay]);const result=load(p).byId('value');
 w.save('.myco-records/pins','base.json',{schema:1,target:'value',result,digest:digest(result)});
 assert.equal(load(p).byId('again').state,'matched');
});
test('pinned paired fixtures check direction, both outcomes and frozen controls',t=>{
 const {p,w,save}=project(t);
 function fixture(name,data){
  w.save('fixtures',name,data);
  const file='fixtures/'+name;
  return {file,sha256:hash(w.read(file))};
 }
 const a=fixture('a',{actual:'5'}),b=fixture('b',{actual:'10'});
 const r={id:'pair',title:'repair',tool:'replay',evaluator:'numerics',failure:'outside tolerance',
  controls:{expected:'10',tolerance:'0'},before:a,after:b};
 save([r]);assert.equal(load(p).byId('pair').state,'reproduced');
 save([{...r,before:b,after:a}]);assert.equal(load(p).byId('pair').state,'review');
 save([{...r,before:fixture('override',{actual:'5',expected:'5'})}]);
 assert.throws(()=>load(p).byId('pair'),/overrides/);
 save([r]);fixture('a',{actual:'7'});
 assert.throws(()=>load(p).byId('pair'),/digest/);
});
test('private briefing exports no user text, IDs, paths, diagnostic values or raw errors',t=>{
 const {p,save}=project(t);
 const brief={id:'brief',title:'PRIVATE',tool:'context',include:['secret-id'],objective:'PRIVATE',next:'PRIVATE',extra:{nested:'PRIVATE'}};
 save([{...num,id:'secret-id'},brief]);
 const data=summary(load(p),'brief');
 assert.deepEqual(data,{schema:1,state:'prepared',items:[{tool:'numerics',state:'within tolerance'}],observations:0,requiringReview:0});
 const output=execFileSync(process.execPath,[cli,'summary',p,'brief'],{encoding:'utf8'});
 assert.deepEqual(JSON.parse(output),data);
 save([{...brief,include:['PRIVATE']}]);
 const run=spawnSync(process.execPath,[cli,'summary',p,'brief'],{encoding:'utf8'});
 assert.equal(run.status,1);assert.equal(run.stderr.trim(),'Summary unavailable');
});
test('history ranks recent work, excludes future changes and does not shrink test scope',t=>{
 const {p,w,save}=project(t);
 const sample={asOf:86400,halfLifeDays:1,changes:[{commit:'a',time:0,files:['a','a']},{commit:'b',time:86400,files:['b']}]};
 w.save('fixtures','history.json',sample);
 save([{id:'scope',title:'Review',tool:'impact',changed:['a'],edges:[['b','a'],['test','b']],tests:['test'],history:'fixtures/history.json'}]);
 const r=load(p).byId('scope');
 assert.deepEqual(r.tests,['test']);
 assert.deepEqual(r.priorities.map(x=>x.score),[1,0.5]);
 assert.throws(()=>prioritize({...sample,asOf:0},new Set()),/future/);
});
test('Git import stores only bounded file history in the selected project',t=>{
 const {p,w}=project(t);
 const git=(...args)=>execFileSync('git',['-C',p,...args],{stdio:'pipe'});
 git('init','-q');fs.writeFileSync(w.local('file name'),'change');
 git('add','--','file name');
 git('-c','user.name=TEST','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-qm','PRIVATE');
 const data=history(p,'sample');
 assert.deepEqual(w.json(data.file).changes[0].files,['file name']);
 assert.ok(!w.read(data.file).toString().includes('PRIVATE'));
 assert.throws(()=>history(p,'sample'),/EEXIST/);
});
