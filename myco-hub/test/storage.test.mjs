import test from 'node:test';
import assert from 'node:assert/strict';
import {isCachePath} from '../../mycomap/src/security.mjs';
import {isProjectCacheName} from '../../project-cache/src/exclusions.mjs';
import {blocked} from '../../lookup-cache/src/files.mjs';
import {sensitive} from '../../docgen/src/index.mjs';
test('shared discovery tools skip Hub records and disposable results',()=>{
  for(const dir of ['.myco-hub','.myco-records','.myco-diagnostics','.MYCO-DIAGNOSTICS','.MYCO-RECORDS','.Myco-Hub','.myco-space','.Myco-Space']){
    const path='data/'+dir+'/test.json';
    assert.ok(isProjectCacheName(dir));
    for(const fn of [isCachePath,blocked,sensitive]) assert.ok(fn(path),fn.name+' '+path);
  }
  assert.equal(isProjectCacheName('myco-hub'),false);
  assert.equal(isProjectCacheName('myco-space'),false);
  for(const fn of [isCachePath,blocked,sensitive]) assert.equal(fn('myco-space/index.mjs'),false);
});
