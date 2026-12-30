import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init,load,records} from '../hub.mjs';
import {workspace,hash} from '../core.mjs';
import {claimEvidence} from '../../myco-diagnostics/src/workbench.mjs';
import {summary} from '../../myco-context/private.mjs';
import {audit,appendReview} from '../../myco-review/index.mjs';

test('Hub claims, replay, mutations, diagnostics projection and sharing',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myco-claim-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  init(root);
  const w=workspace(root);
  w.save(records,'observed.json',{fixture:'internal observation'});
  w.save(records,'truth.json',{fixture:'private reference'});
  const pinned=file=>({file,sha256:hash(w.read(file))});
  const shared={claim:true,unit:'item',source:pinned(records+'/observed.json'),
    reference:pinned(records+'/truth.json'),plan:[{case:'a',total:10},{case:'b',total:5}]};
  const first={case:'a',observed:9,labelled:8,decided:4,correct:3};
  const second={case:'b',observed:5,labelled:4,decided:2,correct:1};
  const complete={observations:[first,second],checks:{control:true}};
  const incomplete={...complete,observations:[first]};
  w.save(records,'before.json',incomplete);
  w.save(records,'after.json',complete);
  const rows=[
    {id:'quality',tool:'evidence',title:'Private quality claim',...shared,...complete},
    {id:'review',tool:'mutation',title:'Controls',target:'quality',trials:[
      {field:'observations',value:[first],expected:'incomplete'},
      {field:'checks',value:{control:false},expected:'control failed'},
      {field:'reference',value:{...shared.reference,sha256:'0'.repeat(64)},expected:'stale'},
      {field:'observations',value:[{...first,decided:0,correct:0},{...second,decided:0,correct:0}],expected:'abstained'}]},
    {id:'historical',tool:'replay',title:'Historical coverage',evaluator:'evidence',
      before:pinned(records+'/before.json'),after:pinned(records+'/after.json'),controls:shared,failure:'incomplete'},
    {id:'brief',tool:'context',title:'Private title',objective:'Hidden goal',next:'Hidden action',include:['quality'],
      publicSources:[{kind:'paper',url:'https://example.com/work',privateNote:'Hidden note'}]},
  ];
  const save=()=>w.save(records,'project.json',{schema:1,name:'Private project',records:rows});
  save();
  const hub=load(root);
  const result=hub.byId('quality');
  assert.deepEqual([result.total,result.observed,result.labelled,result.decided,result.correct],[15,14,12,6,4]);
  assert.equal(result.accuracyWhenDecided,4/6);
  assert.equal(result.decisionCoverage,0.5);
  assert.equal(hub.byId('review').state,'detected');
  assert.equal(hub.byId('historical').state,'reproduced');
  assert.equal(claimEvidence(root).rows[0].accuracyWhenDecided,4/6);
  const initial=audit(root).reviews.rows.find(row=>row.key==='quality');
  assert.equal(initial.state,'pending');
  assert.equal(initial.count,null);
  appendReview(root,'quality',{identity:initial.identity,previous:initial.previous,decision:'support',
    reviewer:'fixture',reason:'Verified independent labels'});
  assert.equal(audit(root).reviews.rows.find(row=>row.key==='quality').state,'support');
  const safe=summary(hub,'brief');
  assert.deepEqual(safe.publicSources,[{kind:'paper',url:'https://example.com/work'}]);
  assert.doesNotMatch(JSON.stringify(safe),/Private|Hidden|observed.json/);
  rows[3].publicSources=[{kind:'dataset',url:'https://example.com/work?token=private'}];
  save();
  assert.throws(()=>load(root).byId('brief'),/without credentials, query or fragment/);
  rows[0].observations=[{...first,observed:11},second];
  save();
  assert.throws(()=>load(root).byId('quality'),/exceeds planned population/);
  assert.equal(claimEvidence(root).rows[0].state,'unavailable');
  rows[0].observations=[{...first,labelled:0,decided:0,correct:0},{...second,labelled:0,decided:0,correct:0}];
  delete rows[0].reference;
  save();
  const unknown=load(root).byId('quality');
  assert.equal(unknown.state,'unlabelled');
  assert.equal(unknown.accuracyWhenDecided,null);
  const unresolved=audit(root).reviews.rows.find(row=>row.key==='quality');
  assert.equal(unresolved.state,'unresolved');
  assert.throws(()=>appendReview(root,'quality',{identity:unresolved.identity,previous:unresolved.previous,
    decision:'support',reviewer:'fixture',reason:'Missing label test'}),/Resolve evidence/);
});
