import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash} from '../myco-hub/core.mjs';
import {reference,search} from './index.mjs';
import {language} from '../myco-language/index.mjs';
import {reviews} from '../myco-hub/private-reports.mjs';
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'myco-guide-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'.myco-records'));
  const write=(file,s)=>writeFileSync(join(root,file),typeof s==='string'?s:JSON.stringify(s));
  const entry={id:'sensor',publisher:'Example Lab',title:'Panel sensor',access:'private',locator:'Section 2',use:'internal',file:'source.txt',sha256:hash('Valve limits'),fragments:['limits']};
  const config={schema:1,documents:['manual.md'],entries:[entry],required:['sensor']};
  write('source.txt','Valve limits');write('manual.md','Read [limits](source.txt#limits).');
  const save=()=>write('.myco-records/reference.json',config);
  save();write('.myco-records/language.json',{schema:1,documents:['manual.md'],profile:'procedure'});
  return {root,entry,config,save,write};
}
test('offline lookup defaults to metadata and accepts approved pinned text',t=>{
  const {root,entry,save,write}=fixture(t);
  assert.equal(search(root,'sensor valve').length,0);
  assert.ok(search(root,'Intel floating').length);
  entry.indexText=true;save();assert.equal(search(root,'sensor valve')[0].line,1);
  write('source.txt','changed');assert.throws(()=>search(root,'sensor valve'));
  assert.equal(reference(root).state,'review');
});
test('missing link, altered location and required citation',t=>{
  const {root,write}=fixture(t);
  assert.equal(reference(root).state,'clear');
  write('manual.md','[limits](source.txt#wrong)');
  assert.match(reference(root).issues[0].message,/location/);
  write('manual.md','[unknown](https://example.com)');
  assert.equal(reference(root).issues.length,2);
});
test('private summary checks freshness without rewriting the reports',t=>{
  const {root,write}=fixture(t);
  reference(root);language(root);
  const cache=join(root,'.myco-hub/reference/latest.json');
  const raw=readFileSync(cache);
  assert.deepEqual(reviews(root).map(r=>r.state),['clear','clear','missing']);
  write('manual.md','New ABC.');
  assert.deepEqual(reviews(root).map(r=>r.state),['outdated','outdated','missing']);
  assert.deepEqual(readFileSync(cache),raw);
});
test('reject paths and duplicate IDs',t=>{
  const {root,entry,config,save}=fixture(t);
  config.entries.push(entry);save();assert.throws(()=>reference(root));
  config.entries.pop();entry.file='../source.txt';save();
  assert.equal(reference(root).state,'review');
});

test('language and reference exchange current evidence without trusting a cache',t=>{
  const {root,write,config,save}=fixture(t);
  config.languageTerms=true;save();
  write('.myco-records/language.json',{schema:1,documents:['manual.md'],profile:'procedure',
    terms:[{term:'pressure',definition:'force per unit area',reference:'sensor'}]});
  write('manual.md','Check pressure.\nSee [limits](source.txt#limits).');
  assert.equal(language(root).issues[0].reference.citedAt,2);
  write('manual.md','Check pressure.');
  assert.equal(reference(root).bindings[0].state,'missing citation');
  assert.equal(language(root).issues[0].reference.state,'missing citation');
  write('manual.md','Check pressure.\nSee [limits](source.txt#limits).');
  write('source.txt','Unapproved value');
  assert.equal(language(root).issues[0].reference.state,'check source');
});
