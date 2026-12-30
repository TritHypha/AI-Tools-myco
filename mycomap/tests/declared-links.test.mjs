import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import { indexProject, loadIndex } from '../src/index.mjs';
import { mapImpact } from '../../myco-review/analysis.mjs';
import { workspace } from '../../myco-hub/core.mjs';

test('project declarations supplement static discovery and disappear on refresh', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dynamic-links-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  for (const name of ['calculation.py','verify.py','table.csv']) {
    await fs.writeFile(path.join(dir,name), 'x = 2\n');
  }
  const manifest = path.join(dir, 'mycomap.links.json');
  const refresh = async () => {
    await indexProject(dir,{branches:false,worktrees:false});
    return (await loadIndex(dir)).targets.find(x => x.plane === 'X');
  };
  const review = target => mapImpact(workspace(dir), {
    target:target.token, changed:['table.csv'], observed:[['verify.py','table.csv']]
  });
  const original = await refresh();
  assert.equal(review(original).state, 'review');
  await fs.writeFile(manifest, JSON.stringify({schema:1,
    dependencies:[['calculation.py','table.csv']],
    tests:[['verify.py','calculation.py']]
  }));
  assert.deepEqual(review(original).changedBytes,['mycomap.links.json']);
  const withLinks = await refresh();
  const file = name => withLinks.files.find(f=>f.path===name);
  assert.deepEqual(file('calculation.py').relations.testedBy,[{target:'verify.py',basis:'DECLARED'}]);
  assert.equal(file('calculation.py').wiring,'test-only');
  assert.ok(file('table.csv').relations.dependents.includes('calculation.py'));
  const report = review(withLinks);
  assert.equal(report.state,'mapped');
  assert.deepEqual(report.declaredOnly,['verify.py']);
  assert.equal(report.validation.staticObservedRecall,0);
  assert.equal(report.validation.observedRecall,1);
  await fs.writeFile(manifest,JSON.stringify({schema:1,tests:[['verify.py','missing.json']]}));
  assert.equal(review(withLinks).state,'review');
  assert.equal(review(await refresh()).unresolvedDeclarations,1);
  await fs.unlink(manifest);
  assert.equal(review(await refresh()).state,'review');
  await fs.writeFile(manifest,JSON.stringify({schema:1,tests:[['verify.py','../outside']]}));
  await assert.rejects(refresh(),/project-relative/);
});

test('declarations are scoped to their working tree, branch and worktree',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'scoped-links-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const repo=path.join(dir,'repo'),other=path.join(dir,'other');
  await fs.mkdir(repo);
  const git=(...args)=>execFileSync('git',['-c','user.name=Tests','-c','user.email=tests@example.invalid',
    '-c','commit.gpgsign=false',...args],{cwd:repo,stdio:'pipe'});
  const declare=(root,file)=>fs.writeFile(path.join(root,'mycomap.links.json'),
    JSON.stringify({schema:1,tests:[['verify.py',file]]}));
  git('init','-b','main');
  for(const name of ['verify.py','a.py','b.py','c.py'])await fs.writeFile(path.join(repo,name),'pass\n');
  await declare(repo,'a.py');
  git('add','.');
  git('commit','-m','fixture');
  git('worktree','add','-b','alternate',other);
  await declare(repo,'b.py');
  await declare(other,'c.py');
  for(let pass=0;pass<2;pass++){
    await indexProject(repo,{branches:true,worktrees:true});
    const {targets}=await loadIndex(repo);
    for(const [plane,file] of [['X','b.py'],['Y','a.py'],['Z','c.py']]){
      const matches=targets.filter(t=>t.plane===plane);
      assert.ok(matches.length,plane);
      for(const target of matches){
        const test=target.files.find(f=>f.path==='verify.py');
        assert.deepEqual(test.relations.testsTarget,[{target:file,basis:'DECLARED'}]);
      }
    }
  }
});
