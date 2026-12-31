import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {indexProject, loadIndex} from '../src/index.mjs';
import {refreshForSearch} from '../src/refresh.mjs';

test('a nested project keeps working, branch and linked files on the same footing', async t=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'mycomap-nested-'));
  t.after(()=>fs.rm(base,{recursive:true,force:true}));
  const top=path.join(base,'repo'), rel='projects/with space', root=path.join(top,rel);
  const linked=path.join(base,'linked');
  const git=(...args)=>execFileSync('git',['-C',top,'-c','user.name=Tester',
    '-c','user.email=test@example.invalid',...args],{stdio:'pipe'});
  await fs.mkdir(root,{recursive:true});
  git('init','-b','main');
  await fs.writeFile(path.join(top,'sibling.js'),'export const unrelated=true');
  git('add','.'); git('commit','-m','sibling only'); git('branch','before');
  await fs.writeFile(path.join(root,'model.js'),'export const model=1');
  git('add','.'); git('commit','-m','project'); git('worktree','add','-b','copies',linked);
  await fs.writeFile(path.join(root,'model.js'),'export const model=2');
  await fs.writeFile(path.join(linked,rel,'other.js'),'export const other=3');
  await indexProject(root,{branches:true,worktrees:true});
  const {targets}=await loadIndex(root);
  assert.equal(targets.filter(t=>t.plane==='Z').length,1);
  for(const target of targets) {
    assert.equal(target.status,'ok');
    assert.deepEqual(target.files.map(f=>f.path).sort(),target.branch==='before'?[]:
      target.plane==='Z'?['model.js','other.js']:['model.js']);
  }
  assert.equal(targets.find(t=>t.plane==='X').files[0].uncommitted,true);
  const branch=targets.find(t=>t.plane==='Y'&&t.name==='main');
  const file=path.join(root,'.mycomap','targets',branch.token,'index.json');
  delete branch.projectPath;
  branch.files[0].path='sibling.js';
  await fs.writeFile(file,JSON.stringify(branch));
  await refreshForSearch(root,{allPlanes:true});
  assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')).files.map(f=>f.path),['model.js']);
});
