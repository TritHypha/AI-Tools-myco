import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {workspace,hash} from '../core.mjs';
import {observedWorkspace} from '../snapshot.mjs';
import {example} from '../example.mjs';
import {load} from '../hub.mjs';
import {environmentSnapshot} from '../../myco-review/environment.mjs';
import {decision} from '../../myco-review/decision.mjs';
import {audit,mapImpact} from '../../myco-review/index.mjs';

function temp(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hub-reliability-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return workspace(root);
}
test('snapshot detects a previously read file changing during a different read',t=>{
 const w=temp(t);fs.writeFileSync(w.local('a'),'before');fs.writeFileSync(w.local('b'),'stable');
 const observed=observedWorkspace({...w,read(file){const bytes=w.read(file);if(file==='b')fs.writeFileSync(w.local('a'),'after');return bytes;}});
 observed.read('a');observed.read('b');assert.throws(()=>observed.verify(),/changed during snapshot/);
});
test('cached records cannot conceal source drift and refresh does not publish a mixed snapshot',t=>{
 const w=temp(t);example(w.root);const hub=load(w.root);
 assert.equal(hub.byId('unit').state,'located');
 const cached=w.read('.myco-hub/evidence/latest.json');
 fs.writeFileSync(w.local('reference.txt'),'changed');
 assert.throws(()=>hub.byId('unit'),/changed during snapshot/);
 assert.throws(()=>hub.report(true),/changed during snapshot/);
 assert.deepEqual(w.read('.myco-hub/evidence/latest.json'),cached);
 assert.equal(load(w.root).byId('unit').state,'stale');
});
test('runtime snapshots detect selected dependency drift without collecting arbitrary environment values',t=>{
 const w=temp(t);fs.writeFileSync(w.local('lock.json'),'one');
 const old=process.env.MYCO_TEST_SECRET;process.env.MYCO_TEST_SECRET='private-do-not-collect';
 t.after(()=>{if(old===undefined)delete process.env.MYCO_TEST_SECRET;else process.env.MYCO_TEST_SECRET=old;});
 const a=environmentSnapshot(w.root,{files:['lock.json']});
 assert.match(a.executable,/^[0-9a-f]{64}$/);assert.equal(JSON.stringify(a).includes('private-do-not-collect'),false);
 assert.deepEqual(Object.keys(a.threads).sort(),['MKL_NUM_THREADS','NUMEXPR_NUM_THREADS','OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','VECLIB_MAXIMUM_THREADS'].sort());
 fs.writeFileSync(w.local('lock.json'),'two');
 const b=environmentSnapshot(w.root,{files:['lock.json']});
 assert.notEqual(a.dependencies[0].sha256,b.dependencies[0].sha256);
 assert.throws(()=>environmentSnapshot(w.root,{files:['../outside']}),/Unsafe/);
 assert.throws(()=>environmentSnapshot(w.root,{command:'echo'}),/Unknown/);
 assert.throws(()=>environmentSnapshot(w.root,{python:{executable:'python',packages:[]}}),/absolute/);
});
test('optional explicit Python metadata probe reports an absent package without importing it',t=>{
 const w=temp(t);
 const located=spawnSync(process.platform==='win32'?'py':'python3',process.platform==='win32'?['-3','-c','import sys;print(sys.executable)']:['-c','import sys;print(sys.executable)'],{encoding:'utf8',windowsHide:true,timeout:5000});
 if(located.status!==0){t.skip('No Python available for optional probe');return;}
 const result=environmentSnapshot(w.root,{python:{executable:located.stdout.trim(),packages:['myco-absent-test-package-82937']}});
 assert.match(result.python.version,/^\d+\.\d+\.\d+$/);
 assert.equal(result.python.packages['myco-absent-test-package-82937'],null);
 assert.match(result.python.executable,/^[0-9a-f]{64}$/);
});
test('combined decisions expose unknown axes and never average away a contradictory result',()=>{
 const hub={byId:key=>({state:key==='bad'?'invalid':'verified'})};
 const ref=record=>({record,expected:['verified']});
 assert.equal(decision(hub,{axes:{}}).state,'incomplete');
 const all=Object.fromEntries(['validity','execution','quality','timing','memory','environment'].map(x=>[x,[ref(x)]]));
 assert.equal(decision(hub,{axes:all,required:Object.keys(all)}).state,'ready for judgement');
 all.validity.push(ref('bad'));
 const result=decision(hub,{axes:all});assert.equal(result.state,'review');
 assert.equal(result.axes.find(x=>x.axis==='validity').observations[1].actual,'invalid');
 assert.throws(()=>decision(hub,{axes:{validity:[null]}}),/invalid/);
});
test('audit exposes combined decisions and impact reports observed omissions without claiming coverage',t=>{
 const w=temp(t);example(w.root);
 const target='working__main';fs.writeFileSync(w.local('part'),'x');
 w.save('.mycomap/targets/'+target,'index.json',{schemaVersion:6,token:target,status:'ok',plane:'X',worktree:w.root,
  files:[{path:'part',sha256:hash('x'),relations:{testedBy:[{target:'static-test'}]}}]});
 const spec={target,changed:['part'],observed:[['dynamic-test','part'],['static-test','part']]};
 const mapped=mapImpact(w,spec);assert.equal(mapped.validation.observedRecall,0.5);
 assert.deepEqual(mapped.observedOnly,['dynamic-test']);
 assert.equal(mapImpact(w,{...spec,observed:[]}).validation.observedRecall,null);
 w.save('.myco-records','checks.json',{schema:1,decisions:[{axes:{validity:[{record:'unit',expected:['located']}]}}]});
 assert.equal(audit(w.root).decisions[0].state,'incomplete');
});
