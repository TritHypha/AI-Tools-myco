import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {hash} from '../myco-hub/core.mjs';
import {trackSources} from './sources.mjs';
test('anchor ambiguity, source mutation and unavailability never bless a changed pin',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'source-plan-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const f=path.join(root,'a.md'),p=path.join(root,'plan.json');
 const plan={schema:1,sources:[{id:'s',file:'a.md',anchor:'ABC',sha256:hash('ABC'),claims:['a','b']}]};
 const save=()=>fs.writeFileSync(p,JSON.stringify(plan));
 const run=()=>trackSources(root,'plan.json');
 save();assert.equal(run().results[0].state,'missing');
 fs.writeFileSync(f,'ABC');assert.equal(run().state,'located');
 fs.writeFileSync(f,'ABC ABC');assert.equal(run().results[0].state,'stale');
 assert.deepEqual(run().review,['a','b']);assert.equal(JSON.parse(fs.readFileSync(p)).sources[0].sha256,hash('ABC'));
 plan.sources[0].sha256=hash('ABC ABC');save();assert.equal(run().results[0].state,'ambiguous');
 plan.sources[0].file='../a.md';save();assert.equal(run().results[0].state,'unavailable');
});
