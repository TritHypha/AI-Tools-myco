import test from "node:test";
import assert from "node:assert/strict";
import {promises as fs} from "node:fs";
import path from "node:path";
import os from "node:os";
import {referenceStatus} from "../src/reference-status.mjs";

test("unindexed local file, optional reference candidate, misses and exclusions", async t=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),"mycomap-refs-"));
  t.after(()=>fs.rm(base,{recursive:true,force:true}));
  const root=path.join(base,"project"), kb=path.join(base,"library");
  await fs.mkdir(root); await fs.mkdir(kb);
  await fs.writeFile(path.join(root,"large.json"),"{}");
  await fs.writeFile(path.join(kb,"article.md"),"unindexed");
  const rows=["large.json","article.md","missing.md","../library/article.md",".git/config","/article.md","a:b"]
    .map(target=>({kind:"broken-doc-ref",target}));
  const before=JSON.stringify(rows);
  const local=await referenceStatus(root,rows);
  assert.equal(local.counts["not-found"],2);
  const result=await referenceStatus(root,rows,kb);
  assert.deepEqual(result.counts,{"local-unindexed":1,"external-candidate":1,"not-found":1,blocked:4});
  assert.equal(JSON.stringify(rows),before);
  await assert.rejects(referenceStatus(root,rows,path.parse(base).root));
  await assert.rejects(referenceStatus(root,rows,""));
});
